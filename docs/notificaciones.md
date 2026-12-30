# Notificaciones push: cómo funcionan e instalación

Stack manda notificaciones Web Push estándar (claves VAPID) al iPhone, con iOS 16.4 o posterior y la app abierta desde la pantalla de inicio. El plan de la fase está en `docs/fase6-plan.md`.

> **El repo es público.** La clave privada VAPID, el token del cron, el ref del proyecto y la URL de la función nunca se escriben en archivos del repo. Viven en los secretos de Supabase, en Supabase Vault y, la clave pública, en `.env.local` y en Vercel.

## Qué avisa y cuándo

| Aviso | Cuándo | Al tocarlo abre |
| --- | --- | --- |
| Movimiento por revisar | Al importar un correo de Gmail, o recibir un pago de Wallet, que crea un movimiento en "Por revisar" (no si ya existía) | Por revisar |
| Correo no reconocido | La primera vez que un correo falla (no reconocido o sin cuenta) | Correos de Gmail |
| Presupuesto | La primera hora (de 8:00 a 21:59) en que Te costó + fijos por pagar llega al 80 % o pasa el 100 % de "Puedes gastar"; una vez por umbral y por mes | Presupuesto |
| Mañana corta tu tarjeta | Desde las 19:00 del día anterior al corte | Detalle de la tarjeta |
| Hoy toca pagar tu tarjeta | Desde las 9:00 del día después del corte, con el saldo al corte (no avisa si es $0) | Detalle de la tarjeta |
| Resumen semanal | Domingo desde las 18:00: lo que te costó de lunes a domingo y lo que te queda del mes | Presupuesto |
| Inicio de mes | El día 1 desde las 9:00: "Tu presupuesto de {mes} está listo · puedes gastar $X" | Presupuesto |

- Todas las horas son de Ciudad de México. Los avisos automáticos nunca salen entre las 22:00 y las 8:00; los de importación salen en cuanto llega el correo o el pago de Wallet.
- Cada tipo tiene su interruptor en Más → Notificaciones, y "Ocultar montos en notificaciones" quita las cantidades de todos los textos.
- El texto exacto de cada aviso está en `supabase/functions/_shared/notifications/messages.ts`.

## Cómo funciona

```
pg_cron (cada hora) ──net.http_post──▶ notify ──Web Push──▶ Apple / Google ──▶ service worker ──▶ notificación
import-email (al importar) ─────────────────┘
App (Más → Notificaciones) ──"Enviar notificación de prueba"──▶ notify
```

- **Service worker** (`src/sw.ts`, con `vite-plugin-pwa` en modo `injectManifest`): mantiene el mismo precache y la misma navegación sin conexión de antes, muestra la notificación al recibir el push y, al tocarla, enfoca la app y la lleva a la ruta (o la abre).
- **Suscripciones** (`push_subscriptions`): una por usuario y dispositivo. La app la guarda al activar y otra vez cada vez que se abre, porque Safari puede cambiarla sin avisar. "Desactivar en este dispositivo" la borra y evita que se vuelva a crear sola.
- **Preferencias** (`notification_preferences`): una fila por usuario. Mientras no existe, todo está encendido y con montos.
- **Registro** (`notification_log`): los avisos de umbral, tarjeta, semanal e inicio de mes se reservan aquí antes de mandarse (llave única por tipo y periodo), así que nunca se repiten aunque el cron corra dos veces.
- **Función `notify`** (`supabase/functions/notify/`): el cron la llama cada hora con el encabezado `x-cron-token`, y ella decide qué toca a esa hora en Ciudad de México (`_shared/notifications/schedule.ts`). Las cuentas usan el mismo código que la app (`_shared/budget.ts`, `dates.ts`, `money.ts`, `balances.ts`; `src/lib` los reexporta). La app la llama con la sesión del usuario solo para la notificación de prueba.
- **Cifrado** (`_shared/webpush.ts`): RFC 8291 (aes128gcm) y VAPID RFC 8292 con WebCrypto, probado contra el vector del RFC.
- Las suscripciones que el servicio de push da por muertas (404 o 410) se borran solas.

## Instalación

### 0. Antes de empezar

Las dos migraciones de la fase 6 están aplicadas (`npx supabase db push --remote --dry-run` no muestra pendientes):

- `20261215130000_push_notifications.sql`
- `20261215140000_notify_cron.sql`

### 1. Generar las claves y el token

En tu terminal, desde la carpeta del proyecto:

```sh
node scripts/generate-vapid-keys.mjs
```

El script imprime tres cosas y no guarda nada en disco:

- la línea `VITE_VAPID_PUBLIC_KEY=…`;
- el comando `npx supabase secrets set …` con la clave pública, la privada y un token nuevo para el cron;
- el `select vault.create_secret(…)` con ese mismo token.

Si lo vuelves a correr, salen claves nuevas. Al cambiar las claves, las suscripciones anteriores dejan de servir y hay que activar otra vez en cada dispositivo.

### 2. Clave pública en la app

- Agrega la línea `VITE_VAPID_PUBLIC_KEY=…` a `.env.local`.
- En Vercel → Settings → Environment Variables, crea `VITE_VAPID_PUBLIC_KEY` con el mismo valor para Production y Preview. Va a la app compilada porque es pública.

### 3. Secretos de la función

Corre el comando que imprimió el script, cambiando `<dominio>` por el dominio de la app en Vercel:

```sh
npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://<dominio> NOTIFY_CRON_TOKEN=…
```

`VAPID_SUBJECT` es el contacto que ven Apple y Google. Una URL https evita poner un correo. Para revisar que quedaron, sin ver los valores: `npx supabase secrets list`.

### 4. Datos del cron en Vault

En Supabase → SQL Editor, cambiando `<ref>` por el ref del proyecto y usando el token del paso 1:

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/notify', 'notify_url');
select vault.create_secret('<el mismo NOTIFY_CRON_TOKEN>', 'notify_cron_token');
```

Mientras falte alguno de los dos, el job corre pero no hace nada. Para cambiar uno, usa `vault.update_secret` con su id (`select id, name from vault.secrets;`).

### 5. Publicar las funciones

```sh
npx supabase functions deploy notify --no-verify-jwt
npx supabase functions deploy import-email --no-verify-jwt
```

`--no-verify-jwt` hace falta porque el cron no trae sesión de usuario. La función revisa ella misma el token del cron o la sesión de la app.

### 6. Activar en el iPhone

1. Después del deploy en Vercel, abre Stack **desde el ícono** de la pantalla de inicio.
2. Más → Notificaciones → "Activar notificaciones" → Permitir.
3. "Enviar notificación de prueba": debe llegar en segundos y, al tocarla, abrir Notificaciones.

Si la app se agregó a la pantalla de inicio antes de este cambio y no aparece el permiso, quítala y agrégala otra vez desde Safari.

## Probar

- **Importación:** `npm run import:test -- <fixture> 1111=XXXX` con un fixture de compra produce "Nueva compra". Un fixture que el lector no reconozca produce "Correo no reconocido". Un correo repetido no avisa otra vez.
- **Automáticos:** se puede simular la hora con `at` (solo con el token del cron). Ojo: manda avisos reales y los deja registrados, así que esa hora simulada ya no se repite.

  ```sh
  curl -sS -X POST "https://<ref>.supabase.co/functions/v1/notify" \
    -H "content-type: application/json" -H "x-cron-token: $NOTIFY_CRON_TOKEN" \
    -d '{"at":"2026-12-13T18:30:00-06:00"}'
  ```

  La respuesta trae cada job con su resultado: `sent`, `disabled`, `no_devices`, `already_sent`, `nothing_to_send` o `error`.

## Diagnóstico

- **Corridas del cron:** `select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'notify-hourly') order by start_time desc limit 20;`
- **Respuestas HTTP del cron:** `select status_code, content, created from net._http_response order by created desc limit 20;`
- **Logs de la función:** Supabase → Edge Functions → notify → Logs. Nunca registran textos ni montos.
- **Avisos ya mandados:** `select kind, period_key, sent_at from notification_log order by sent_at desc;`

## Problemas comunes

- **"Falta configurar la clave pública" en la pantalla:** la versión publicada no tiene `VITE_VAPID_PUBLIC_KEY`. Agrégala en Vercel y vuelve a desplegar.
- **No aparece "Activar notificaciones" sino "Agrega Stack a tu pantalla de inicio":** la app está abierta en Safari. Ábrela desde el ícono.
- **La prueba dice "No se pudo entregar":** la suscripción ya no sirve (por ejemplo, porque cambiaron las claves). Desactiva y vuelve a activar.
- **`notify` responde 500 con "VAPID_… secret missing":** falta un secreto del paso 3.
- **No llega nada automático:** revisa Vault (paso 4), `cron.job_run_details` y que la hora esté dentro de la ventana del aviso.
