// Función serverless de Vercel: expone la app de Express (backend/src/app.ts).
// vercel.json reescribe /api/* hacia esta función; Express recibe la URL original
// y resuelve la ruta (/api/turnos, /api/auth/login, ...).
// Las tareas programadas (recordatorios y reintentos de correo) no corren acá:
// las dispara .github/workflows/cron.yml llamando a /api/cron/tareas.
import app from "../backend/src/app";

export default app;
