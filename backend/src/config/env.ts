import "dotenv/config";
function obligatorio(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre} en el .env`);
  }
  return valor;
}

export const JWT_SECRET = obligatorio("JWT_SECRET");
export const SALT_ROUNDS = 10;

/** Clave que deben enviar las tareas programadas (Vercel Cron / GitHub Actions). */
export const CRON_SECRET = process.env.CRON_SECRET ?? "";

/** URL pública del frontend (para los enlaces de los correos). */
export const URL_FRONTEND = (process.env.FRONTEND_URL ?? "http://localhost:5173").split(",")[0].trim();
