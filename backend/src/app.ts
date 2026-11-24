import express from "express";
import { z } from "zod";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import usuarioRoutes from "./routes/usuario.routes";
import clienteRoutes from "./routes/cliente.routes";
import vehiculoRoutes from "./routes/vehiculo.routes";
import turnoRoutes, { agendaRouter } from "./routes/turno.routes";
import servicioRoutes, { realizadosRouter } from "./routes/servicio.routes";
import insumoRoutes from "./routes/insumo.routes";
import reporteRoutes, { configRouter } from "./routes/reporte.routes";
import cronRoutes from "./routes/cron.routes";
import { errorHandler } from "./middleware/errorHandler";

// Arma la app de Express (middlewares, rutas y errorHandler) SIN escuchar en un puerto.
// La usan index.ts (servidor local), api/index.ts (función serverless de Vercel) y los tests.
z.config(z.locales.es());

const app = express();

// FRONTEND_URL admite varios orígenes separados por coma. Nunca "*".
const origenesPermitidos = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({ origin: origenesPermitidos }));
app.use(express.json({ limit: "200kb" }));

app.get("/api", (_req, res) => {
  res.json({ mensaje: "API · Sistema de Gestión Integral San José" });
});

// Módulo 1 · Autenticación y Gestión de Usuarios
app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuarioRoutes);
// Módulo 2 · Clientes y Vehículos
app.use("/api/clientes", clienteRoutes);
app.use("/api/vehiculos", vehiculoRoutes);
// Módulo 3 · Agenda y Turnos
app.use("/api/agenda", agendaRouter);
app.use("/api/turnos", turnoRoutes);
// Módulo 4 · Servicios e Historial
app.use("/api/servicios", servicioRoutes);
app.use("/api/servicios-realizados", realizadosRouter);
app.use("/api/insumos", insumoRoutes);
// Módulo 5 · Administrador y Reportes
app.use("/api/reportes", reporteRoutes);
app.use("/api/configuracion", configRouter);
// Tareas programadas
app.use("/api/cron", cronRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

app.use(errorHandler);

export default app;
