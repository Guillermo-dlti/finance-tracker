/**
 * Gmail → Supabase: sends Santander notification emails to the import-email
 * function. It only moves emails; all parsing lives in the function.
 *
 * Script properties (Project settings → Script properties), never in code:
 *   FUNCTION_URL  https://<project-ref>.supabase.co/functions/v1/import-email
 *   IMPORT_TOKEN  the same secret configured in the function
 *   START_DATE    YYYY-MM-DD, emails received before this day are ignored
 *
 * Gmail groups emails with the same subject and sender in one thread, and
 * labels apply to whole threads. So the search does not exclude labelled
 * threads: each message is decided on its own, using the list of message ids
 * already sent (plus the function, which answers "duplicate" for repeats).
 * The labels "procesado" and "santander-error" are only a visual reference.
 *
 * Setup instructions: docs/importacion-gmail.md
 */

var LABEL_SOURCE = 'santander';
var LABEL_OK = 'procesado';
var LABEL_ERROR = 'santander-error';
var TIME_ZONE = 'America/Mexico_City';

var LOOKBACK_DAYS = 3; // Each run looks at the last 3 days.
var REPROCESS_DAYS = 30; // How far back reprocess() looks. Edit if needed.
var MAX_PER_RUN = 50; // Messages sent per run (Apps Script runs max 6 min).
var MAX_PER_REPROCESS = 300;
var SENT_KEY = 'SENT_IDS';
var SENT_RETENTION_DAYS = 7;
var SENT_MAX_ENTRIES = 200; // ~35 bytes each; a property holds at most 9 KB.

var DAY_MS = 24 * 60 * 60 * 1000;

/** Run by the trigger every 10 minutes. */
function processSantanderEmails() {
  run_(LOOKBACK_DAYS, MAX_PER_RUN, false);
}

/**
 * Sends again every email of the last REPROCESS_DAYS days. Use it after the
 * parser was fixed (to import emails that failed) or if the script was
 * stopped for more than 3 days. Already imported emails answer "duplicate".
 */
function reprocess() {
  run_(REPROCESS_DAYS, MAX_PER_REPROCESS, true);
}

/** Creates the labels and the 10-minute trigger. Safe to run again. */
function setup() {
  getConfig_();
  [LABEL_SOURCE, LABEL_OK, LABEL_ERROR].forEach(getOrCreateLabel_);

  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'processSantanderEmails') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('processSantanderEmails').timeBased().everyMinutes(10).create();
  Logger.log('Listo: etiquetas creadas y activador cada 10 minutos.');
}

/** Checks the URL and token without importing anything. */
function testConnection() {
  var config = getConfig_();
  var response = UrlFetchApp.fetch(config.url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-import-token': config.token },
    payload: JSON.stringify({ ping: true }),
    muteHttpExceptions: true,
  });
  var code = response.getResponseCode();
  if (code === 200) {
    Logger.log('Conexión correcta: ' + response.getContentText());
  } else if (code === 401) {
    Logger.log('Token rechazado (401). Revisa IMPORT_TOKEN aquí y en la función.');
  } else {
    Logger.log('Respuesta inesperada ' + code + ': ' + response.getContentText());
  }
}

// ---------------------------------------------------------------------------

function run_(lookbackDays, maxMessages, clearSent) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // Another run is still going.
  try {
    var config = getConfig_();
    var sent = clearSent ? {} : loadSent_();
    var since = new Date(Math.max(config.startDate.getTime(), Date.now() - lookbackDays * DAY_MS));
    // Gmail's after: works by day; one extra day of margin, then filter exactly.
    var query =
      'label:' + LABEL_SOURCE + ' after:' + Utilities.formatDate(new Date(since.getTime() - DAY_MS), TIME_ZONE, 'yyyy/MM/dd');

    var threads = GmailApp.search(query, 0, 200);
    var outcomes = []; // { thread, ok, error }
    var count = 0;

    for (var t = 0; t < threads.length && count < maxMessages; t++) {
      var thread = threads[t];
      var outcome = { thread: thread, ok: false, error: false };
      var messages = thread.getMessages();

      for (var m = 0; m < messages.length && count < maxMessages; m++) {
        var message = messages[m];
        if (message.getDate().getTime() < config.startDate.getTime()) continue;
        var id = message.getId();
        if (sent[id]) continue;

        count++;
        var result = send_(config, message);
        if (result === 'unauthorized') {
          throw new Error('Token rechazado (401): revisa IMPORT_TOKEN. No se marcó ningún correo.');
        }
        if (result === 'retry') continue; // Server or network error: next run.

        sent[id] = Date.now();
        if (result === 'ok') outcome.ok = true;
        else outcome.error = true;
      }
      if (outcome.ok || outcome.error) outcomes.push(outcome);
    }

    saveSent_(sent);
    applyLabels_(outcomes);
    if (count > 0) Logger.log('Correos enviados: ' + count);
  } finally {
    lock.releaseLock();
  }
}

/** Returns 'ok', 'error', 'retry' or 'unauthorized'. Never logs the body. */
function send_(config, message) {
  var response;
  try {
    response = UrlFetchApp.fetch(config.url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-import-token': config.token },
      payload: JSON.stringify({
        messageId: message.getId(),
        receivedAt: message.getDate().toISOString(),
        subject: message.getSubject(),
        body: message.getPlainBody(),
      }),
      muteHttpExceptions: true,
    });
  } catch (e) {
    Logger.log('Error de red con ' + message.getId() + ': ' + e);
    return 'retry';
  }

  var code = response.getResponseCode();
  if (code === 401) return 'unauthorized';
  if (code >= 500 || code === 429) {
    Logger.log('Error del servidor ' + code + ' con ' + message.getId());
    return 'retry';
  }
  if (code !== 200) {
    Logger.log('Rechazado ' + code + ' con ' + message.getId());
    return 'error';
  }

  var status = JSON.parse(response.getContentText()).status;
  // ignored: a Santander notice that is not a transaction (promotion, statement).
  if (status === 'imported' || status === 'duplicate' || status === 'ignored') return 'ok';
  Logger.log('No importado (' + status + '): ' + message.getId());
  return 'error';
}

/** santander-error wins over procesado, so a failure in a thread is noticed. */
function applyLabels_(outcomes) {
  if (outcomes.length === 0) return;
  var okLabel = getOrCreateLabel_(LABEL_OK);
  var errorLabel = getOrCreateLabel_(LABEL_ERROR);

  outcomes.forEach(function (outcome) {
    var thread = outcome.thread;
    var hasError = thread.getLabels().some(function (label) {
      return label.getName() === LABEL_ERROR;
    });
    if (outcome.error) {
      thread.addLabel(errorLabel);
      thread.removeLabel(okLabel);
    } else if (!hasError) {
      thread.addLabel(okLabel);
    }
  });
}

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('FUNCTION_URL');
  var token = props.getProperty('IMPORT_TOKEN');
  var start = props.getProperty('START_DATE');
  if (!url || !token || !start) {
    throw new Error('Faltan propiedades del script: FUNCTION_URL, IMPORT_TOKEN y START_DATE.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    throw new Error('START_DATE debe tener el formato AAAA-MM-DD.');
  }
  // Midnight in Mexico City (UTC-6, no daylight saving time since 2022).
  var startDate = new Date(start + 'T00:00:00-06:00');
  if (isNaN(startDate.getTime())) throw new Error('START_DATE no es una fecha válida.');
  return { url: url, token: token, startDate: startDate };
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function loadSent_() {
  var raw = PropertiesService.getScriptProperties().getProperty(SENT_KEY);
  try {
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

/** Keeps the ids of the last 7 days, at most SENT_MAX_ENTRIES (newest). */
function saveSent_(sent) {
  var limit = Date.now() - SENT_RETENTION_DAYS * DAY_MS;
  var entries = Object.keys(sent)
    .map(function (id) {
      return [id, sent[id]];
    })
    .filter(function (entry) {
      return entry[1] >= limit;
    })
    .sort(function (a, b) {
      return b[1] - a[1];
    })
    .slice(0, SENT_MAX_ENTRIES);
  var kept = {};
  entries.forEach(function (entry) {
    kept[entry[0]] = entry[1];
  });
  PropertiesService.getScriptProperties().setProperty(SENT_KEY, JSON.stringify(kept));
}
