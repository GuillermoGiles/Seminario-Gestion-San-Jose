import { Router } from "express";
import { CRON_SECRET } from "../config/env";
import { ejecutarTareas } from "../services/tareas.service";

const router = Router();

// Protegida con CRON_SECRET (encabezado "Authorization: Bearer <secreto>", como Vercel Cron)
router.all("/tareas", async (req, res) => {
  if (!CRON_SECRET || req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
    res.status(401).json({ error: "No autorizado" });
    return;
  }
  res.json(await ejecutarTareas());
});

export default router;
