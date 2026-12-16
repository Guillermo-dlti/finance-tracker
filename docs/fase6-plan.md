# Fase 6: notificaciones push (plan)

## Contexto

Stack ya importa compras, calcula el presupuesto y conoce el corte de la tarjeta, pero solo te enteras si abres la app. La Fase 6 agrega notificaciones Web Push (iOS 16.4+ con la app en la pantalla de inicio): movimiento por revisar, correo no reconocido, presupuesto al 80 % y al 100 %, corte y pago de la tarjeta, resumen semanal e inicio de mes. Cada tipo tiene su interruptor en Más → Notificaciones.

Mismo método que las fases 4 y 5: este plan va en `docs/fase6-plan.md` con casillas, un commit por etapa que marca su casilla y sin push hasta revisarlo. Las migraciones van con `db push --dry-run` y confirmación antes de aplicarlas. Las pruebas pgTAP usan el método sin Docker de CLAUDE.md. Se respeta `docs/diseno.md`.

Para seguir en una conversación nueva: "Continúa con la siguiente etapa de docs/fase6-plan.md".

## Modo de ejecución (aprobado)

- Las 8 etapas van seguidas, sin detenerse entre ellas. Cada una lleva código, pruebas, build, lint y su commit.
- **No se toca producción:** las migraciones y sus pruebas pgTAP se escriben pero no se aplican ni se corren contra el proyecto (nada de `db push`, `test db` ni `db query --remote`), y no se publica ninguna función. `npm run db:types` tampoco se corre, porque lee del proyecto remoto; los tipos de las tablas nuevas se agregan a mano en `src/lib/database.types.ts`, con el mismo formato que genera la CLI, y se vuelven a generar después de aplicar.
- Sin push a `main`.
- Al final: la lista de commits y, en orden, los pendientes. Primero los pasos de producción que haré yo con tu confirmación (dry-run, db push, pgTAP, db:types y deploys). Luego tus pasos manuales (claves VAPID, secretos, Vault y Vercel).

## Decisiones tomadas (dime si alguna no te sirve)

- **Service worker: de `generateSW` a `injectManifest`.** Hoy `vite.config.ts` usa `generateSW` (workbox con `globPatterns` y `navigateFallback: '/index.html'`). Paso a `strategies: 'injectManifest'` con `src/sw.ts`, que reproduce lo mismo: `precacheAndRoute(self.__WB_MANIFEST)`, `cleanupOutdatedCaches()`, `NavigationRoute` hacia `index.html`, y `skipWaiting()` + `clientsClaim()` para que `registerType: 'autoUpdate'` siga igual. A eso se suman los manejadores `push` y `notificationclick`. Así el código del SW queda en TypeScript, con pruebas y en el repo. Para no romper el precache, comparo la lista de archivos precacheados de `dist/sw.js` antes y después (debe ser idéntica) y reviso que la navegación sin conexión siga sirviendo `index.html`. Dependencias nuevas: `workbox-precaching`, `workbox-routing` y `workbox-core`.
- **Un solo programador que corre cada hora.** pg_cron corre en UTC y no se puede cambiar su zona en Supabase, así que el cron llama a la función `notify` cada hora (`0 * * * *`). La función calcula la hora de America/Mexico_City (con `Intl`, sin depender del UTC−6 fijo) y decide qué toca. La lógica de horarios es una función pura con pruebas:
  - Presupuesto: cada hora de 8:00 a 21:59.
  - "Mañana corta tu tarjeta": desde las 19:00 del día anterior al corte.
  - "Hoy toca pagar tu tarjeta": desde las 9:00 del día después del corte.
  - Inicio de mes: desde las 9:00 del día 1.
  - Resumen semanal: desde las 18:00 del domingo.
  - Cada aviso tiene una ventana hasta las 21:59 de su día. Si una corrida falla, la siguiente hora lo manda, y el registro evita que se repita. Nada sale entre las 22:00 y las 8:00.
- **Los avisos de importación son inmediatos.** "Nuevo movimiento por revisar" y "Correo no reconocido" salen al importar, aunque sea de noche, porque responden a algo que acabas de hacer. Solo se avisa una vez por correo: un correo que se reprocesa y vuelve a fallar no avisa de nuevo. El envío no detiene la importación: va con `EdgeRuntime.waitUntil` y sus errores solo se registran.
- **Presupuesto con la misma cuenta que la app.** Se usa el nivel de `budgetTicket` (`src/lib/budget.ts`): Te costó + fijos por pagar contra Puedes gastar, 80 % y 100 %. Solo se revisa el mes en curso. Hay una notificación por umbral y por mes. Si en la misma corrida se cruzan los dos umbrales, solo sale la del 100 % y quedan registrados ambos. El aviso puede llegar hasta 1 hora después de confirmar el movimiento.
- **Código de cálculo compartido.** Las funciones de Supabase no pueden importar de `src/` con seguridad, así que los módulos puros (`budget.ts`, `dates.ts`, `money.ts`, `creditPeriodCharges` de `balances.ts` y `fixedCategoryIds`) pasan a `supabase/functions/_shared/`, con extensiones `.ts`. Los archivos de `src/lib/` quedan como `export * from '…/_shared/…'`, para que ningún import de la app ni ninguna prueba cambie. El servidor saca "hoy" con la hora de Ciudad de México y no con `new Date()` en UTC.
- **Envío Web Push** con código propio sobre WebCrypto (`supabase/functions/_shared/webpush.ts`): cifrado RFC 8291 (aes128gcm) y firma VAPID RFC 8292 (JWT ES256). Corre igual en Edge Runtime y en Node, así que se prueba con vitest: viaje completo de cifrado y descifrado, y los valores intermedios del vector del Apéndice A del RFC. *Cambio durante la etapa 4:* el plan decía `jsr:@negrel/webpush`, pero sin Deno local no se podía probar aquí. Las claves usan el formato habitual de web-push (pública de 65 bytes y privada de 32, en base64url). `scripts/generate-vapid-keys.mjs` las imprime junto con un token para el cron; no escribe nada en disco. Lo corres tú, para que la clave privada nunca pase por mí.
- **La función `notify`** se publica con `--no-verify-jwt` y acepta dos llamadas:
  - **Del cron:** encabezado `x-cron-token`, que se compara contra el secreto `NOTIFY_CRON_TOKEN` en tiempo constante, como `import-email/auth.ts`. Recorre a los usuarios que tienen suscripciones.
  - **De la app:** `Authorization: Bearer <jwt>`, validado con `auth.getUser`. Solo sirve para `{ action: 'test' }`, la notificación de prueba a tus dispositivos.
  - Las suscripciones que responden 404 o 410 se borran.
- **El cron lee sus datos de Supabase Vault.** La migración crea el job con `net.http_post`, y la URL y el token los lee de `vault.decrypted_secrets` (`notify_url` y `notify_cron_token`). Así ningún secreto queda en la migración ni en el repo.
- **Textos** (con "Ocultar montos", los montos se quitan o se cambian por una frase sin cifras):

  | Tipo | Título | Cuerpo | Abre |
  | --- | --- | --- | --- |
  | Por revisar (gasto) | Nueva compra | $185.00 en CAFETERIA · Toca para revisar | `/por-revisar` |
  | Por revisar (ingreso) | Nuevo ingreso | $X de REMITENTE · Toca para revisar | `/por-revisar` |
  | Por revisar (pago de TDC sin monto) | Pago de tarjeta por revisar | Toca para confirmar el monto | `/por-revisar` |
  | Correo no reconocido | Correo no reconocido | Un correo de Santander no se pudo leer · Toca para verlo | `/mas/correos` |
  | Presupuesto 80 % | Llevas el 80 % de lo que puedes gastar | Te quedan $X · $Y por día | `/presupuesto` |
  | Presupuesto 100 % | Te pasaste del presupuesto | Te pasaste por $X (o "Con los fijos por pagar te pasarías por $X") | `/presupuesto` |
  | Corte | Mañana corta tu tarjeta | {Cuenta} · llevas $X en este periodo | `/cuentas/:id` |
  | Pago | Hoy toca pagar tu tarjeta · $X | {Cuenta} · saldo al corte | `/cuentas/:id` |
  | Semanal | Tu semana | Te costó $X · te quedan $Y del mes | `/presupuesto` |
  | Inicio de mes | Tu presupuesto de enero está listo | Puedes gastar $X | `/presupuesto` |
  | Prueba | Notificación de prueba | Así se verán los avisos de Stack | `/mas/notificaciones` |

  - **Pago:** "Saldo al corte" es lo mismo que la fila "Al corte" del detalle de cuenta, es decir, `creditPeriodCharges` del periodo anterior. Si es $0 o menos, no se avisa.
  - **Semanal:** la semana va de lunes a domingo por fecha del movimiento. Te costó = gastos confirmados − reembolsos confirmados de esa semana. "Te quedan" es el `leftCents` del mes.
  - **Inicio de mes:** primero copia la configuración del mes anterior, como hace la app. Si no hay configuración, no se avisa.
- **Clic en la notificación:** si la app está abierta, el SW la enfoca y le manda `postMessage({ type: 'navigate', url })`. La app escucha ese mensaje y navega con react-router, sin recargar. Si no está abierta, `clients.openWindow(url)`.
- **Suscripción por dispositivo:** al abrir la app, si el permiso está concedido, la suscripción actual se vuelve a guardar (Safari puede cambiarla y no dispara `pushsubscriptionchange`). Si el permiso está concedido pero no hay suscripción, se crea de nuevo sin pedir nada.
- **Pantalla Más → Notificaciones** (`/mas/notificaciones`, fila nueva en la sección Ajustes de Más; Próximamente se queda):
  - **Estados:**
    - Sin soporte: iOS anterior a 16.4 → "Tu iPhone necesita iOS 16.4 o posterior".
    - Abierta en Safari y no desde la pantalla de inicio → "Para recibir notificaciones, agrega Stack a tu pantalla de inicio: en Safari toca Compartir → Agregar a pantalla de inicio y ábrela desde el ícono".
    - Permiso denegado → "Las notificaciones están bloqueadas. Actívalas en Ajustes → Notificaciones → Stack".
    - Sin activar → botón principal "Activar notificaciones", que pide el permiso dentro del toque.
    - Activadas.
  - **Ya activadas:** sección "Avisos" con un interruptor por tipo y su descripción, sección "Privacidad" con "Ocultar montos en notificaciones", la acción "Enviar notificación de prueba" (con estado "Enviando…" / "Enviada") y "Desactivar en este dispositivo". Esta última borra la suscripción; no la pediste, pero sin ella no hay forma de quitar un aparato.
  - **Interruptor:** componente nuevo tipo iOS (`Switch`): 51×31, pista gris (`--track`), encendido en acento, perilla blanca con sombra y resorte. Es `role="switch"` con `aria-checked` y se apaga con `prefers-reduced-motion`. Se documenta en `docs/diseno.md`.
- **Preferencias:** todas encendidas por defecto, "Ocultar montos" apagado. Si un usuario aún no tiene fila, se usan esos valores.

## Modelo de datos (una migración)

- `push_subscriptions`: id, user_id, endpoint, p256dh, auth, device (p. ej. "iPhone", sacado del user agent), created_at, last_seen_at. Único `(user_id, endpoint)`. RLS: el dueño puede leer, insertar, actualizar y borrar.
- `notification_preferences`: user_id (PK), new_review, unrecognized_email, budget, card, weekly, month_start, hide_amounts, updated_at. RLS: el dueño puede leer, insertar y actualizar.
- `notification_log`: id, user_id, kind (`budget_80`, `budget_100`, `card_cut`, `card_payment`, `weekly`, `month_start`), period_key (mes, fecha o `cuenta:fecha`), sent_at. Único `(user_id, kind, period_key)`. RLS: el dueño solo lee; la escritura es solo con service_role. Para reservar un aviso se usa `insert … on conflict do nothing returning`: solo envía quien logra insertar.
- `ensure_budget_month_for_user(p_user uuid, p_month date)`: la misma copia que `ensure_budget_month(date)`, para un usuario dado y ejecutable solo por service_role. `ensure_budget_month` no se toca: si la llamara, `authenticated` necesitaría permiso de ejecutar la nueva, que confía en `p_user`.
- Una segunda migración (etapa 6) con `pg_cron`, `pg_net` y el job `notify-hourly`.

## Avance

- [x] Etapa 1: Service worker con injectManifest, push y clic
- [x] Etapa 2: Migración de suscripciones, preferencias y registro
- [x] Etapa 3: Código compartido, textos y horarios
- [x] Etapa 4: Función notify y claves VAPID
- [x] Etapa 5: Avisos de importación en import-email
- [x] Etapa 6: Programador con pg_cron
- [x] Etapa 7: Pantalla Notificaciones
- [x] Etapa 8: Documentación

## Etapas (un commit por etapa, sin push)

Ciclo de cada etapa: código → `npm test` → `npm run build` → `npm run lint` → revisar en el diff que no haya datos privados → commit en inglés con Co-Authored-By.

### 1. Service worker con injectManifest, push y clic
- Se guarda este plan en `docs/fase6-plan.md`.
- `vite.config.ts`: `strategies: 'injectManifest'`, `srcDir: 'src'`, `filename: 'sw.ts'` e `injectManifest.globPatterns` igual que hoy.
- `src/sw.ts`:
  - Precache y fallback de navegación.
  - `push`: lee `{ title, body, url, tag }` y llama a `showNotification` con el ícono 192 y un `badge`. Si no llega payload, muestra un texto genérico, porque iOS castiga los push que no muestran nada.
  - `notificationclick`: enfoca la app y le manda la ruta, o abre una ventana nueva.
- `src/pwa/notificationTarget.ts` (puro, con pruebas): valida que la URL sea una ruta interna (empieza con `/` y no con `//`). Si no, usa `/`.
- `src/pwa/useServiceWorkerNavigation.ts`, dentro de `BrowserRouter`: escucha `navigate` y llama a `navigate(url)`.
- Verificación: la lista de precache de `dist/sw.js` es igual a la de antes, y `npm run preview` sin conexión sigue abriendo la app.

### 2. Migración de suscripciones, preferencias y registro
- `supabase/migrations/<ts>_push_notifications.sql`: las tres tablas, RLS, índices, `set_updated_at` y `ensure_budget_month_for_user`.
- `supabase/tests/database/push_notifications.test.sql`:
  - RLS en las tres tablas, con dos usuarios inventados.
  - Un usuario no puede escribir en `notification_log`.
  - La reserva funciona solo una vez.
  - `ensure_budget_month` sigue igual.
  - `ensure_budget_month_for_user` no se puede ejecutar como `authenticated`.
- `db push --dry-run` → **te pido confirmación** → `db push --remote` → pgTAP sin Docker (copia temporal, **con tu confirmación**) → `npm run db:types`.

### 3. Código compartido, textos y horarios
- Se mueven los módulos puros a `supabase/functions/_shared/` y quedan reexportados desde `src/lib/`. Las pruebas actuales no cambian y deben seguir en verde.
- `_shared/notifications/messages.ts`: arma el título, el cuerpo y la URL de cada tipo, con y sin montos.
- `_shared/notifications/schedule.ts`: `mexicoCityNow(date)` → `{ date, hour, weekday }`, y `dueJobs(now, cardDays)` → qué toca a esa hora.
- `isCutDate` (en `schedule.ts`): el corte cae en el día de corte, o en el último día si el mes es más corto; la víspera y el día de pago se sacan de ahí.
- Pruebas: cada texto con y sin montos; horarios en las orillas (7:59, 8:00, 21:59, 22:00, domingo 18:00); corte el 31 en febrero; cambio de año el 1 de enero; semana lunes–domingo.

### 4. Función notify y claves VAPID
- `supabase/functions/_shared/push.ts`: `sendToUser(db, userId, kind, message)`.
  - Lee las preferencias (con los valores por defecto si no hay fila) y las suscripciones.
  - Manda con TTL de 1 día y `urgency: 'normal'`.
  - Borra las suscripciones que responden 404 o 410.
  - El envío real va detrás de una interfaz, para poder probarlo con un falso.
- `supabase/functions/notify/index.ts`:
  - `auth.ts`: token del cron o JWT del usuario.
  - `jobs.ts`: presupuesto, tarjeta, semanal e inicio de mes. Lee `monthly_totals`, `budget_*`, `categories`, `accounts` y `transactions` con service_role, siempre filtrando por `user_id`, y reserva en `notification_log` antes de enviar.
  - Acción `test`.
- Pruebas (vitest, con una base y un emisor falsos):
  - Cada job manda o no según el nivel, las preferencias y el registro.
  - El 80 % y el 100 % en la misma corrida mandan solo uno.
  - Sin suscripciones no se reserva nada.
  - Un 410 borra la suscripción.
  - Un token o JWT inválido responde 401.
- `_shared/webpush.ts` con sus pruebas, `scripts/generate-vapid-keys.mjs` y `.env.example` con `VITE_VAPID_PUBLIC_KEY=` vacío.
- Publicar con `npx supabase functions deploy notify --no-verify-jwt`, después de que guardes los secretos (ver pasos manuales). **Te pido confirmación antes de publicar.**

### 5. Avisos de importación en import-email
- `index.ts`:
  - Cuando el resultado es `imported`, se avisa "Por revisar" con tipo, monto y comercio.
  - Cuando un correo es `unrecognized` o `no_account` y no estaba ya registrado como fallido, se avisa "Correo no reconocido".
  - Las dos van con `waitUntil` y un `try/catch` que solo registra el error.
- Pruebas: la decisión de cuándo avisar es una función pura, `importNotice(previousStatus, status, imported)` en `import-email/notice.ts`.
- Volver a publicar `import-email` (**con tu confirmación**) y probar con `npm run import:test` usando un fixture inventado.

### 6. Programador con pg_cron
- `supabase/migrations/<ts>_notify_cron.sql`: `create extension if not exists pg_cron` y `pg_net`, y `cron.schedule('notify-hourly', '0 * * * *', …)` con `net.http_post`, que lee la URL y el token de Vault. Si faltan los secretos de Vault, el job no hace nada (sin error ruidoso).
- pgTAP: el job existe con ese horario y no lleva secretos en su comando.
- `db push --dry-run` → **confirmación** → aplicar → pgTAP → `npm run db:types`.

### 7. Pantalla Notificaciones
- `src/components/Switch.tsx` y su CSS en `components.css`.
- `src/pwa/pushSupport.ts` (puro, con pruebas): detecta el estado de soporte (`unsupported-ios`, `needs-install`, `denied`, `default`, `granted`) a partir de `navigator`, `matchMedia('(display-mode: standalone)')`, `navigator.standalone` y `Notification.permission`.
- `src/data/notifications.ts`:
  - `usePushSubscription()`: estado y acciones para activar o desactivar. La clave se convierte de base64url a `Uint8Array`.
  - `useNotificationPreferences()` / `useSavePreferences()`: con upsert optimista.
  - `useSendTestNotification()`: llama a `supabase.functions.invoke('notify', { body: { action: 'test' } })`.
- `src/screens/settings/NotificationsScreen.tsx` con `BackHeader` ("‹ Más"), los estados de arriba, y las secciones Avisos, Privacidad y Prueba. Ruta en `App.tsx` y fila en `MoreScreen`.
- Sincronizar la suscripción al abrir la app (en `TabLayout`).
- Pruebas:
  - Cada estado muestra su texto.
  - "Activar notificaciones" pide el permiso dentro del clic y guarda la suscripción.
  - Los interruptores guardan.
  - Ocultar montos.
  - El botón de prueba llama a la función.
- Capturas en claro y oscuro a 390×844 (método de la memoria de la fase 4).

### 8. Documentación
- `docs/notificaciones.md`: cómo funciona, la instalación paso a paso (claves, secretos, Vault, publicar, activar en el iPhone), cómo probar y cómo diagnosticar (logs de la función, `cron.job_run_details`).
- `docs/proyecto.md`:
  - Fase 6 en las fases.
  - Las tres tablas en el modelo de datos (ya no son "siete tablas").
  - `notify` y el cron en la arquitectura.
  - Notificaciones en Pantallas y en Más.
- `docs/diseno.md`: el interruptor y la pantalla Notificaciones.
- `CLAUDE.md`: los comandos `functions deploy notify --no-verify-jwt` y `node scripts/generate-vapid-keys.mjs`.

## Pasos manuales que te tocan

1. **Generar las claves:** `node scripts/generate-vapid-keys.mjs` (en tu terminal, no conmigo).
2. **Clave pública:** `VITE_VAPID_PUBLIC_KEY=…` en `.env.local` y en Vercel → Settings → Environment Variables (Production y Preview).
3. **Secretos de la función:** `npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://<tu-dominio-de-vercel> NOTIFY_CRON_TOKEN=…`. El script imprime el comando completo. El subject es una URL https para no poner un correo.
4. **Vault, en el SQL Editor de Supabase:** `select vault.create_secret('https://<ref>.supabase.co/functions/v1/notify', 'notify_url');` y `select vault.create_secret('<el mismo token>', 'notify_cron_token');`.
5. **Confirmar** cada `db push` y cada `functions deploy` cuando te lo pida.
6. **En el iPhone,** después del push a `main`: abrir Stack desde el ícono → Más → Notificaciones → Activar → permitir → Enviar notificación de prueba. Si la app se instaló antes de este cambio y no aparece el permiso, quítala de la pantalla de inicio y agrégala otra vez.

## Verificación

- En cada etapa: `npm test`, `npm run build` y `npm run lint` en verde. Las pruebas de cálculo existentes no cambian.
- El precache de `dist/sw.js` es idéntico al de antes y la app abre sin conexión en `npm run preview`.
- pgTAP de las dos migraciones con el método sin Docker, sin dejar datos.
- **De punta a punta:**
  - Con la función publicada, "Enviar notificación de prueba" llega al iPhone y al tocarla abre Notificaciones.
  - `npm run import:test` con un fixture produce "Nueva compra" y abre `/por-revisar`.
  - Un fixture no reconocido produce "Correo no reconocido" y abre Correos de Gmail.
  - Para los automáticos, una llamada manual a `notify` con el token del cron y un parámetro `at` (fecha y hora simuladas, solo aceptado con el token del cron) fuerza cada job. Así se ve cada aviso una vez, y la segunda llamada no repite.
- Revisar `cron.job_run_details` después de la primera hora.
- Al final: lista de commits y un resumen para que lo revises en el iPhone. Sin push.

## Pendiente después de las 8 etapas (en orden)

El código, las pruebas y la documentación están hechos. Faltan los pasos que tocan producción y los manuales. Detalle de cada paso en `docs/notificaciones.md`.

1. Claves y token: el usuario corre `node scripts/generate-vapid-keys.mjs`.
2. `VITE_VAPID_PUBLIC_KEY` en `.env.local` y en Vercel (Production y Preview).
3. `npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://<dominio> NOTIFY_CRON_TOKEN=…`
4. Migraciones: `npx supabase db push --remote --dry-run` (deben salir solo `20261215130000_push_notifications.sql` y `20261215140000_notify_cron.sql`) → confirmación → `npx supabase db push --remote`.
5. pgTAP sin Docker de `push_notifications.test.sql` y `notify_cron.test.sql`, con confirmación.
6. `npm run db:types` y commit del resultado; debe coincidir con los tipos escritos a mano.
7. Vault: `notify_url` y `notify_cron_token` desde el SQL Editor.
8. `npx supabase functions deploy notify --no-verify-jwt` y `npx supabase functions deploy import-email --no-verify-jwt`, con confirmación.
9. Revisión y push a `main` (Vercel publica).
10. En el iPhone: activar, notificación de prueba, `npm run import:test` con un fixture y una llamada con `at` para los automáticos. Revisar `cron.job_run_details` después de la primera hora.
