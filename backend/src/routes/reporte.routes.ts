import { Router } from "express";
import * as c from "../controllers/reporte.controller";
import { configPublica } from "../controllers/auth.controller";
import { validate, validateQuery } from "../middleware/validate.middleware";
import { authenticate, authorize, soloAdmin } from "../middleware/auth.middleware";
import { ocupacionSchema, reporteStockSchema, reporteTurnosSchema } from "../validations/reporte.validation";
import { configuracionSchema } from "../validations/configuracion.validation";

// ── /api/reportes ──
const router = Router();
router.use(authenticate);
router.get("/panel", soloAdmin, c.panel); // CU-REP-04
router.get("/panel-cliente", authorize("CLIENTE"), c.panelCliente);
router.get("/turnos", soloAdmin, validateQuery(reporteTurnosSchema), c.turnos); // CU-REP-01
router.get("/ocupacion", soloAdmin, validateQuery(ocupacionSchema), c.ocupacion); // CU-REP-02
router.get("/stock", soloAdmin, validateQuery(reporteStockSchema), c.stock); // CU-REP-03

// ── /api/configuracion ──
export const configRouter = Router();
configRouter.get("/publica", configPublica);
configRouter.get("/", authenticate, soloAdmin, c.obtenerConfig); // CU-REP-05
configRouter.put("/", authenticate, soloAdmin, validate(configuracionSchema), c.guardarConfig);

export default router;
