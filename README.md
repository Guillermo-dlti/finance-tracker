<p align="center">
  <img src="docs/brand/icon-1024.png" alt="Ícono de Stack" width="128" height="128">
</p>

<h1 align="center">Stack</h1>

<p align="center">App personal de finanzas: gastos, ingresos, presupuesto mensual y gráficas.</p>

PWA de un solo usuario que se instala en el iPhone desde Safari ("Agregar a pantalla de inicio"). Las compras de Santander se importan solas desde los correos de notificación en Gmail.

- Frontend: React + TypeScript + Vite, PWA con `vite-plugin-pwa`
- Backend: Supabase (Auth, Postgres con RLS, Edge Functions)
- Hosting: Vercel
- Importación de correos: Google Apps Script

## Documentación

- [Definición del proyecto](docs/proyecto.md)
- [Diseño](docs/diseno.md)
- [Importación desde Gmail](docs/importacion-gmail.md)

## Comandos

```sh
npm run dev                  # servidor local
npm run build                # build de producción
npm test                     # pruebas
npm run generate-pwa-assets  # regenerar íconos desde public/icon.svg
```
