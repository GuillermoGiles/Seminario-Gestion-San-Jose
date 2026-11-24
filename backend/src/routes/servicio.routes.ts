import { Router } from "express";
import { z } from "zod";
import * as c from "../controllers/servicio.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, personal, soloAdmin } from "../middleware/auth.middleware";
import {
  detalleServicioSchema,
  historialFiltroSchema,
  idParamSchema,
  precioIndividualSchema,
  precioPorcentualSchema,
  servicioCreateSchema,
  servicioEstadoSchema,
  servicioFiltroSchema,
  servicioUpdateSchema,
} from "../validations/servicio.validation";

const vehiculoParam = z.object({ vehiculoId: z.coerce.number().int().positive() });

// ── /api/servicios (catálogo; lo consultan todos para reservar) ──
const router = Router();
// Catálogo público (página de inicio): solo servicios activos con su precio vigente
router.get("/publicos", c.publicos);
router.use(authenticate);
router.get("/", validateQuery(servicioFiltroSchema), c.getAll);
router.get("/precios", soloAdmin, c.grillaPrecios); // CU-SER-04
router.post("/precios", soloAdmin, validate(precioIndividualSchema), c.actualizarPrecio);
router.post("/precios/porcentual", soloAdmin, validate(precioPorcentualSchema), c.ajustePorcentual);
router.get("/:id", validateParams(idParamSchema), c.getById);
router.post("/", soloAdmin, validate(servicioCreateSchema), c.create); // CU-SER-03
router.put("/:id", soloAdmin, validateParams(idParamSchema), validate(servicioUpdateSchema), c.update);
router.patch("/:id/estado", soloAdmin, validateParams(idParamSchema), validate(servicioEstadoSchema), c.cambiarEstado);

// ── /api/servicios-realizados ──
export const realizadosRouter = Router();
realizadosRouter.use(authenticate);
realizadosRouter.get("/empleados", personal, c.empleados);
realizadosRouter.get("/preparar/:vehiculoId", personal, validateParams(vehiculoParam), c.preparar);
realizadosRouter.post("/", personal, validate(detalleServicioSchema), c.registrar); // CU-SER-01
realizadosRouter.get("/vehiculo/:vehiculoId", validateParams(vehiculoParam), validateQuery(historialFiltroSchema), c.historial); // CU-SER-02 (RN-01)

export default router;
