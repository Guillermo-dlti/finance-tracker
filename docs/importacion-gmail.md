# Importación desde Gmail: instalación paso a paso

Cómo dejar funcionando la importación de los avisos de Santander. El flujo completo está en `docs/proyecto.md` ("Flujo de importación desde Gmail") y los formatos de correo en `docs/santander-emails.md`.

Resumen: un filtro de Gmail etiqueta los avisos con `santander`; cada 10 minutos un Apps Script los manda a la función `import-email` de Supabase, que los lee y los deja en la pestaña "Por revisar" de la app.

> **El repo es público.** El token, tu `user_id`, el ref del proyecto y tus terminaciones nunca se escriben en archivos del repo, ni en commits ni en issues. Viven en los secretos de Supabase, en las propiedades del Apps Script y, si quieres, en `.env.local`, que git ignora.

## 0. Antes de empezar

- La migración `20261213120000_gmail_import.sql` ya está aplicada: `npx supabase db push --remote --dry-run` no muestra pendientes.
- En la app, en Ajustes → Cuentas, cada cuenta tiene sus terminaciones:
  - la tarjeta de crédito: la terminación de la tarjeta;
  - la cuenta de débito: **las dos**, la de la tarjeta física (compras) y la del número de cuenta (SPEI y transferencias).
- La TDC tiene su día de corte. Se usa para sugerir el monto del pago.

## 1. Crear el token y guardar los secretos de la función

En la terminal, desde la carpeta del proyecto:

```sh
# Genera el token en una variable: no queda en el historial del shell.
IMPORT_TOKEN=$(openssl rand -hex 32)

# Tu user_id: Supabase → Authentication → Users → tu usuario → "User UID".
read -r "IMPORT_USER_ID?user_id: "     # en bash: read -rp "user_id: " IMPORT_USER_ID

npx supabase secrets set IMPORT_TOKEN="$IMPORT_TOKEN" IMPORT_USER_ID="$IMPORT_USER_ID"

# Muestra el token una vez para copiarlo al Apps Script (paso 4).
echo "$IMPORT_TOKEN"
```

Para revisar que quedaron guardados, sin ver sus valores: `npx supabase secrets list`.

Para cambiar el token, repite el paso y actualiza la propiedad `IMPORT_TOKEN` del Apps Script. El token anterior deja de funcionar en cuanto lo cambias.

## 2. Publicar la función

```sh
npx supabase functions deploy import-email --no-verify-jwt
```

`--no-verify-jwt` es necesario porque el Apps Script no inicia sesión en Supabase: se autentica con el token, en el header `x-import-token`. También está declarado en `supabase/config.jsonc`.

La URL de la función es `https://<ref-del-proyecto>.supabase.co/functions/v1/import-email`. El ref está en Supabase → Project Settings → General.

Cada vez que cambie el código de `supabase/functions/import-email/`, por ejemplo al corregir el lector, se vuelve a publicar con el mismo comando.

### Probar la función con los ejemplos

Los ejemplos de prueba usan terminaciones inventadas (`1111` TDC, `2222` tarjeta de débito, `3333` cuenta de débito, `5555` cuenta de un tercero). El script `scripts/send-test-email.mjs` las cambia **en memoria** por las tuyas, que pasas como argumentos, y manda el correo a la función. No escribe ningún archivo ni muestra el texto.

```sh
# Una sola vez: agrega a .env.local (git lo ignora) las dos variables.
#   FUNCTION_URL=https://<ref>.supabase.co/functions/v1/import-email
#   IMPORT_TOKEN=<el token del paso 1>

npm run import:test -- credit-purchase.txt 1111=<terminación de tu TDC>
npm run import:test -- debit-purchase.txt  2222=<terminación de tu tarjeta de débito>
npm run import:test -- spei-in.txt         3333=<terminación de tu cuenta de débito>
npm run import:test -- spei-in.html        3333=<terminación de tu cuenta de débito>  # correo solo en HTML
npm run import:test -- transfer-out.txt    3333=<terminación de tu cuenta de débito>
npm run import:test -- card-payment.txt    1111=<terminación de tu TDC>
npm run import:test -- promo.txt           # debe responder "ignored"
```

Qué esperar:

- `{"status":"imported"}`: el movimiento aparece en "Por revisar".
- Repetir con `--message-id <el messageId que imprimió>` responde `duplicate`, sin crear otro.
- `ignored`: el correo no es un movimiento (promoción, estado de cuenta, aviso). Ver "Correos ignorados" abajo.
- `no_account`: alguna terminación no está en tus cuentas, o no la reemplazaste.
- `HTTP 401`: el token de `.env.local` no coincide con el secreto.

> **Al terminar, descarta los movimientos de prueba** en "Por revisar" (botón Descartar) y marca como resueltos los correos de prueba en "Correos no reconocidos". Su `messageId` empieza con `test-`. No los confirmes: moverían tus saldos.

## 3. Filtro de Gmail

1. En Gmail (en la computadora): ⚙️ → Ver todos los ajustes → Filtros y direcciones bloqueadas → Crear un filtro nuevo.
2. En **De** escribe `santander.com.mx` y pulsa "Crear filtro".
3. Marca **Aplicar la etiqueta** → Nueva etiqueta… → `santander`.
4. Opcional: marca "Aplicar el filtro también a las conversaciones que coincidan". Los correos anteriores a `START_DATE` (paso 4) se ignoran, así que no se duplica lo que ya capturaste a mano.
5. Crear filtro.

## 4. Instalar el Apps Script

1. Abre <https://script.google.com> con la misma cuenta de Gmail → **Nuevo proyecto**. Ponle un nombre, por ejemplo "Finanzas — importar Santander".
2. Borra el contenido de `Código.gs` y pega el de `apps-script/Code.gs` del repo.
3. Ve a ⚙️ **Configuración del proyecto**, marca "Mostrar el archivo de manifiesto appsscript.json en el editor", vuelve al editor y reemplaza `appsscript.json` con el del repo. La zona horaria debe quedar `America/Mexico_City`.
4. En ⚙️ **Configuración del proyecto → Propiedades de la secuencia de comandos**, agrega:

   | Propiedad | Valor |
   | --- | --- |
   | `FUNCTION_URL` | `https://<ref>.supabase.co/functions/v1/import-email` |
   | `IMPORT_TOKEN` | el token del paso 1 |
   | `START_DATE` | el día siguiente a tu última captura manual, en formato `AAAA-MM-DD` |

5. Guarda (💾).

## 5. Autorizar, probar y activar

1. En el editor elige la función **`testConnection`** y pulsa **Ejecutar**.
2. Google pide permisos. Como el script es tuyo y no está publicado, muestra "Google no verificó esta app". Entra en Configuración avanzada → Ir a "Finanzas — importar Santander" → Permitir. Pide leer y modificar Gmail (para las etiquetas) y conectarse a servicios externos (para llamar a la función).
3. El registro de ejecución debe decir `Conexión correcta: {"status":"pong"}`. Si dice 401, revisa `IMPORT_TOKEN`.
4. Elige la función **`setup`** y pulsa Ejecutar. Crea las etiquetas `santander`, `procesado` y `santander-error`, y el activador.
5. Revisa en ⏰ **Activadores** que exista uno de `processSantanderEmails`, por tiempo, cada 10 minutos. Si corres `setup` otra vez, no se duplica.
6. Opcional: ejecuta `processSantanderEmails` a mano una vez para no esperar.

Listo: una compra con tarjeta debe aparecer en "Por revisar" en menos de 15 minutos.

## Cómo funciona el día a día

- **Cada 10 minutos** el script busca `label:santander` de los últimos 3 días, sin pasar de `START_DATE`. Gmail junta en un mismo hilo los correos con el mismo asunto, así que la búsqueda no excluye hilos ya etiquetados: decide **mensaje por mensaje**. Para eso guarda la lista de mensajes ya enviados de los últimos 7 días, y la función responde `duplicate` si alguno se repite.
- **Etiquetas** (solo referencia visual):
  - `procesado`: todos los mensajes del hilo se importaron;
  - `santander-error`: al menos uno no se pudo leer. Esta gana: si un hilo tiene mensajes buenos y uno malo, queda con `santander-error`. No se quita sola.
- **En la app**, la pestaña "Por revisar" muestra un contador con los movimientos pendientes y los correos no reconocidos. En cada movimiento:
  - **Confirmar**: cuenta en saldos, presupuesto y gráficas.
  - Corregir **monto** o **categoría** antes de confirmar. La categoría viene sugerida con la última que usaste para ese mismo comercio.
  - **Descartar**: no cuenta en nada.
  - **Posible duplicado**: si ya capturaste a mano un movimiento con la misma cuenta, monto y fecha, aparece un aviso con el botón "Es duplicado, descartar".
  - **Pago de TDC**: el correo no trae monto. Se sugiere lo gastado en el periodo cerrado de la tarjeta, contando solo lo ya confirmado. Confirma primero las compras pendientes de ese periodo para que la sugerencia salga completa.

## Correos ignorados

Santander también manda promociones, avisos de estado de cuenta y otros correos que no son movimientos. Cuando el lector no reconoce un correo, la función lo marca como **ignorado** (y no como "no reconocido") si:

- el asunto es de un aviso conocido (`estado de cuenta`, `promoción`), o
- el texto no trae ninguna terminación de cuenta o tarjeta (`terminación 1234`, `**1234`).

Todos los movimientos de Santander vistos hasta ahora traen terminación, así que un tipo nuevo de movimiento (por ejemplo, un retiro en cajero) sigue apareciendo en "Correos no reconocidos" para corregir el lector. La regla vive en `supabase/functions/import-email/notMovement.ts`.

- De un correo ignorado solo se guardan el asunto y la fecha, nunca el cuerpo.
- El Apps Script lo trata como procesado (etiqueta `procesado`).
- En la app, "Por revisar → Ver correos ignorados" lista sus asuntos para comprobar que no se ignoró nada importante.

> **Al actualizar a esta versión**, vuelve a pegar `apps-script/Code.gs` en el editor de Apps Script y guarda. Con la versión anterior, un correo ignorado quedaría con la etiqueta `santander-error`. Los "no reconocidos" que ya tenías no cambian: márcalos como resueltos.

## Cuando un correo no se reconoce

1. El hilo queda con la etiqueta `santander-error`, y en la app aparece en "Por revisar → Correos no reconocidos" con el motivo:
   - **Formato no reconocido**: el lector no entiende ese correo. Puede ser un tipo nuevo o un cambio de Santander.
     Si el correo no trae parte de texto, `getPlainBody()` devuelve el HTML: la función lo convierte a texto antes del lector, y la app muestra el texto convertido (con el botón **Ver HTML original**).
   - **Sin cuenta para la terminación**: el correo se leyó, pero ninguna cuenta tiene esa terminación. Agrégala en Ajustes → Cuentas.
2. Si fue un movimiento real, captúralo a mano o espera a corregir el lector.
3. Para corregir el lector, toca **Copiar texto** y pégalo en una sesión de Claude Code pidiendo agregar el formato.
   > **Antes de guardarlo como ejemplo de prueba** (`parsers/fixtures/santander/`), cambia **todos** los datos reales por inventados: comercio, montos, fechas, terminaciones, nombres, referencias y claves de rastreo. Conserva solo la redacción y el orden de los campos.
4. Publica la función otra vez (paso 2).
5. En el Apps Script ejecuta **`reprocess`**. Vuelve a mandar los correos de los últimos 30 días (`REPROCESS_DAYS` en el código). Los ya importados responden `duplicate`, y los que fallaron ahora se importan.
6. Quita a mano la etiqueta `santander-error` del hilo y marca el error como resuelto en la app. Si se importó bien, desaparece solo de la lista.

`reprocess` también sirve si el activador estuvo detenido más de 3 días.

## Problemas comunes

| Síntoma | Qué revisar |
| --- | --- |
| Nada llega a "Por revisar" | ¿El correo tiene la etiqueta `santander`? ¿Es posterior a `START_DATE`? En el Apps Script, ⏰ Ejecuciones muestra los errores de cada corrida. |
| Error "Token rechazado (401)" en las ejecuciones | `IMPORT_TOKEN` del script distinto del secreto de la función. No se marca ningún correo; al corregirlo se procesan solos. |
| Errores 500 en las ejecuciones | Supabase → Edge Functions → import-email → Logs. Los mensajes se reintentan solos en la siguiente corrida. |
| Un movimiento salió en la cuenta equivocada | Revisa las terminaciones de cada cuenta en Ajustes → Cuentas. |
