import app from "./app";
import { ejecutarTareas } from "./services/tareas.service";

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});

// Fuera de Vercel (desarrollo local / Docker) las tareas programadas corren en el mismo
// proceso cada 5 minutos. En Vercel las dispara GitHub Actions (ver .github/workflows/cron.yml).
const CINCO_MIN = 5 * 60 * 1000;
async function tareas() {
  try {
    const r = await ejecutarTareas();
    if (r.reintentos.procesados || r.recordatorios.enviados) console.log("[tareas]", JSON.stringify(r));
  } catch (e) {
    console.error("[tareas]", e);
  }
}
setTimeout(tareas, 10_000);
setInterval(tareas, CINCO_MIN);
