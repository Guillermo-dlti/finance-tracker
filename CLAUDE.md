# App de finanzas personales

PWA personal (un solo usuario) para registrar gastos e ingresos, controlar un presupuesto mensual y ver gráficas. Se instala en el iPhone desde Safari ("Agregar a pantalla de inicio"). Las compras de Santander se importan desde Gmail.

La definición completa del proyecto está en `docs/proyecto.md`. Léela antes de cualquier tarea grande y no salgas de su alcance sin preguntar.

## Stack

- Frontend: React + TypeScript + Vite, PWA con `vite-plugin-pwa`
- Backend: Supabase (Auth, Postgres con RLS, Edge Functions)
- Hosting: Vercel, despliegue automático desde la rama `main`
- Importación de correos: Google Apps Script (código en `apps-script/`)

## Estructura

- `src/` app React
- `supabase/migrations/` cambios de base de datos, siempre como migraciones SQL
- `supabase/functions/import-email/` función que recibe correos del Apps Script
- `supabase/functions/notify/` función que manda las notificaciones push
- `supabase/functions/ingest-event/` función que recibe los movimientos de los Atajos de iPhone (un lector por fuente en `sources/`)
- `supabase/functions/_shared/` código compartido por las funciones y la app (cálculos de presupuesto, fechas, montos, Web Push, textos de los avisos); `src/lib` lo reexporta
- `supabase/functions/import-email/parsers/` un lector por banco (`santander.ts`) con sus pruebas
- `apps-script/` código del Apps Script de Gmail
- `docs/` documentación del proyecto

## Reglas

- Interfaz y textos de la app en español (México). Código, nombres de variables y commits en inglés.
- Diseño mobile-first para iPhone: navegación por pestañas abajo, botones grandes, respetar safe areas (notch y barra inferior).
- Toda pantalla nueva usa el contenedor de pantalla con rebote elástico arriba y abajo, sin excepción: se agrega como ruta hija de `TabLayout` en `src/routes.tsx` (que la envuelve en `PullToRefresh`), nunca fuera de él ni con su propio scroll. El rebote funciona aunque el contenido sea más corto que la pantalla. Recargar al jalar solo en las pestañas raíz (`REFRESHABLE` en `TabLayout`). `src/routes.test.tsx` falla si una ruta queda fuera. Una `Sheet` bloquea el rebote mientras está abierta y lo devuelve al cerrarse la última.
- Montos guardados como enteros en centavos. Moneda única: MXN.
- Tipos de movimiento: `expense`, `income`, `transfer`. Las transferencias no cuentan como gasto ni ingreso.
- Solo los movimientos con estado `confirmed` cuentan en saldos, presupuestos y gráficas.
- Toda tabla lleva `user_id` y políticas RLS. Nunca desactivar RLS.
- Variables de entorno en `.env.local` (nunca se sube a git). En el frontend solo va la URL de Supabase y la clave pública; la clave `service_role` jamás va en el frontend ni en el repo.
- El repo es PÚBLICO. Nunca escribir en código, docs, pruebas ni commits: secretos (claves, tokens, contraseñas), terminaciones reales de tarjetas o cuentas, nombres, correos personales ni movimientos reales. Esos datos viven solo en la base de datos o en `.env.local`.
- Los correos de prueba de los lectores (`parsers/**/fixtures`) usan el formato real del banco con datos inventados: comercios, montos, fechas y terminaciones ficticias.
- Antes de cada commit, revisar que no se cuele ninguno de esos datos.
- Login con correo y contraseña, no con magic link: en iOS la PWA instalada no comparte sesión con Safari y el enlace del correo abriría Safari.
- Antes de cambios grandes, proponer un plan y esperar aprobación.
- Trabajar por fases (ver `docs/proyecto.md`). No adelantar funciones de fases siguientes.

## Comandos

- `npm run dev` servidor local
- `npm run build` build de producción
- `npm test` pruebas
- `npx supabase db push --remote --dry-run` ver qué migraciones faltan por aplicar al proyecto enlazado
- `npx supabase db push --remote` aplicar las migraciones pendientes (la CLI registra las aplicadas y no las repite)
- `npx supabase functions deploy import-email --no-verify-jwt` publicar la función que recibe los correos (instalación completa en `docs/importacion-gmail.md`)
- `npx supabase functions deploy ingest-event --no-verify-jwt` publicar la función que reciben los Atajos de iPhone (pasos del atajo en `docs/atajos.md`)
- `npx supabase functions deploy notify --no-verify-jwt` publicar la función de notificaciones push (instalación en `docs/notificaciones.md`; el cron la llama cada hora)
- `node scripts/generate-vapid-keys.mjs` generar las claves VAPID y el token del cron. Solo imprime; lo corre el usuario, nunca se versiona su salida
- `npm run import:test -- <fixture> 1111=XXXX` mandar un fixture a la función publicada, cambiando en memoria las terminaciones inventadas por reales (lee `FUNCTION_URL` e `IMPORT_TOKEN` de `.env.local`)
- `npx supabase test db --remote` correr las pruebas pgTAP de `supabase/tests/database/` contra el proyecto enlazado (cada archivo hace rollback; pedir confirmación antes, es producción)
- Pruebas pgTAP sin Docker (`test db --remote` lo necesita): `npx supabase db query --remote -f <copia>.sql` (pedir confirmación antes; en modo agente lleva `--yes`). La respuesta solo trae la última fila, así que se corre una copia temporal (fuera del repo) de cada archivo de `supabase/tests/database/`: crear `create temp table _tap(line text); grant all on _tap to public;` después del `set local search_path`; cambiar cada `select plan/is/ok/throws_ok/lives_ok/results_eq/… ;` y `select * from finish();` por `insert into _tap(line) select …`; y cambiar el `rollback;` final por `reset role;` y un `do $$ … raise exception …` con un resumen (plan, cuántas `ok`, cuántas `not ok` y sus líneas). El error fuerza el rollback, así que no queda nada en producción. El mensaje de error se corta cerca de 1000 caracteres: devolver el resumen, no todas las líneas.
- `npm run db:types` regenerar `src/lib/database.types.ts` desde el proyecto enlazado (`supabase gen types typescript --remote`); correrlo después de cada migración y versionar el resultado
- Configuración única por máquina: `npx supabase login` y `npx supabase link --project-ref <ref>`. El token y el ref quedan fuera del repo (`supabase/.temp` está ignorado).
- Las migraciones ya aplicadas no se editan: cada cambio va en una migración nueva.
