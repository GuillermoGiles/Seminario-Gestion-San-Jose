import { Router } from "express";
import { z } from "zod";
import * as turnoController from "../controllers/turno.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, authorize, personal, soloAdmin } from "../middleware/auth.middleware";
import { fechaSchema } from "../validations/common.validation";
import {
  bloqueoSchema,
  cancelarSchema,
  disponibilidadMesQuerySchema,
  disponibilidadQuerySchema,
  idParamSchema,
  reprogramarSchema,
  reservaSchema,
  semanaQuerySchema,
  turnoFiltroSchema,
  turnoManualSchema,
} from "../validations/turno.validation";

// ── /api/agenda ──
export const agendaRouter = Router();
agendaRouter.use(authenticate);
agendaRouter.get("/disponibilidad", validateQuery(disponibilidadQuerySchema), turnoController.disponibilidad); // CU-AGE-01
agendaRouter.get("/disponibilidad/mes", validateQuery(disponibilidadMesQuerySchema), turnoController.disponibilidadMes);
agendaRouter.get("/semana", personal, validateQuery(semanaQuerySchema), turnoController.semana); // CU-AGE-06
agendaRouter.get("/bloqueos", personal, turnoController.listarBloqueos);
agendaRouter.post("/bloqueos", soloAdmin, validate(bloqueoSchema), turnoController.crearBloqueo);
agendaRouter.delete("/bloqueos/:id", soloAdmin, validateParams(idParamSchema), turnoController.eliminarBloqueo);
agendaRouter.get(
  "/notificaciones",
  soloAdmin,
  validateQuery(z.object({ resultado: z.enum(["PENDIENTE", "ENVIADO", "ERROR", "OMITIDO"]).optional() })),
  turnoController.notificaciones,
);

// ── /api/turnos ──
const router = Router();
router.use(authenticate);
router.get("/", validateQuery(turnoFiltroSchema), turnoController.getAll); // grilla CU-AGE-03/04 (RN-01)
router.get("/hoy", personal, validateQuery(z.object({ fecha: fechaSchema.optional() })), turnoController.delDia);
router.get("/:id", validateParams(idParamSchema), turnoController.getById);
router.get("/:id/comprobante", validateParams(idParamSchema), turnoController.comprobante);
router.post("/", authorize("CLIENTE"), validate(reservaSchema), turnoController.reservar); // CU-AGE-02
router.post("/manual", personal, validate(turnoManualSchema), turnoController.asignarManual); // CU-AGE-07 (Administrador o Empleado)
router.post("/:id/cancelar", authorize("ADMIN", "EMPLEADO", "CLIENTE"), validateParams(idParamSchema), validate(cancelarSchema), turnoController.cancelar);
router.post("/:id/reprogramar", authorize("ADMIN", "EMPLEADO", "CLIENTE"), validateParams(idParamSchema), validate(reprogramarSchema), turnoController.reprogramar);
router.post("/:id/iniciar", personal, validateParams(idParamSchema), turnoController.iniciar);

export default router;
