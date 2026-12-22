# Deploy: Vercel + Supabase

Arquitectura, según la Actividad N.º 6 (justificación de herramientas):

```
Navegador ──► Vercel ── frontend/dist (estático, SPA)
                 └──── /api/*  ──► función serverless api/index.ts (Express)
                                         │ DATABASE_URL (pooler)
                                         ▼
                                 Supabase · PostgreSQL
GitHub Actions (programado) ──► /api/cron/tareas   (recordatorios y reintentos de correo)
```

## 1. Base de datos en Supabase

1. Creá un proyecto en <https://supabase.com>. Elegí la región más cercana, por ejemplo São Paulo, y guardá la contraseña de la base.
2. Entrá a **Project Settings → Database → Connection string** y copiá dos URLs:
   - **Transaction pooler** (puerto `6543`). Va en `DATABASE_URL` y es la que usa la app en Vercel.
   - **Session pooler** o conexión directa (puerto `5432`). Va en `DIRECT_URL` y es la que usan las migraciones.
3. Desde tu máquina, con esas variables, creá las tablas y cargá los datos iniciales:

   ```bash
   cd backend
   DIRECT_URL="<session pooler>" DATABASE_URL="<session pooler>" npx prisma migrate deploy
   DATABASE_URL="<session pooler>" npx prisma db seed     # opcional: datos de demostración
   ```

   Cada vez que se agregue una migración nueva, se vuelve a correr `migrate deploy`.

## 2. Proyecto en Vercel

1. En <https://vercel.com>, entrá a **Add New → Project** e importá el repositorio de GitHub.
2. **Root Directory:** la raíz del repo. `vercel.json` ya define:
   - la instalación;
   - el build (`prisma generate` y el build del frontend);
   - la salida (`frontend/dist`);
   - las reescrituras de `/api/*` y de la SPA.
3. Cargá las **variables de entorno** (Settings → Environment Variables):

| Variable | Valor |
| :--- | :--- |
| `DATABASE_URL` | Transaction pooler de Supabase (6543) |
| `JWT_SECRET` | cadena larga aleatoria |
| `CRON_SECRET` | otra cadena aleatoria |
| `FRONTEND_URL` | URL pública de Vercel, sin `/` al final |
| `NODE_ENV` | `production` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | opcionales, para enviar correos reales |

4. Hacé el deploy. El frontend usa `/api` en el mismo dominio, así que no hace falta `VITE_API_URL`.

## 3. Tareas programadas (GitHub Actions)

El plan gratuito de Vercel solo permite cron diario. Por eso `.github/workflows/cron.yml` llama a `/api/cron/tareas`, que envía los recordatorios entre 72 y 48 h antes del turno (antes de que venza el plazo para cancelar o reprogramar en línea) y reintenta los correos fallidos. Está programado cada 5 minutos, pero GitHub suele demorar varias horas entre corridas: por eso el recordatorio tiene 24 h de margen.

En GitHub, entrá a **Settings → Secrets and variables → Actions** y cargá:

- `APP_URL`: la URL de Vercel, sin `/` al final.
- `CRON_SECRET`: el mismo valor que en Vercel.

Para probarlo, andá a **Actions → Tareas programadas → Run workflow**.

### Migraciones automáticas

`.github/workflows/migraciones.yml` aplica `prisma migrate deploy` a Supabase cada vez que llega a `main` una
migración nueva (también se puede correr a mano en **Actions → Migrar base → Run workflow**). Necesita el secret
`DIRECT_URL` con la conexión **Session pooler** (puerto 5432) de Supabase.

## 4. Integración continua

`.github/workflows/ci.yml` corre en cada push y pull request:

- **Backend:** compilación, migraciones, seed y pruebas, sobre un PostgreSQL temporal.
- **Frontend:** lint, pruebas y build.

## Problemas frecuentes

| Síntoma | Causa probable |
| :--- | :--- |
| `prisma migrate deploy` se queda colgado | Se usó el Transaction pooler (6543). Las migraciones necesitan la conexión directa o el Session pooler (5432). |
| La API responde 500 con *too many connections* | `DATABASE_URL` no es la del pooler. |
| Error de CORS | `FRONTEND_URL` no coincide exactamente con la URL pública. |
| F5 en `/agenda` devuelve 404 | Falta la reescritura de la SPA en `vercel.json`. |
| Los correos figuran como *Simulado* | Falta la configuración SMTP. |
