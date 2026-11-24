import { Router } from "express";
import * as c from "../controllers/insumo.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, personal, soloAdmin } from "../middleware/auth.middleware";
import { ajusteSchema, idParamSchema, ingresoSchema, insumoCreateSchema, insumoFiltroSchema, insumoUpdateSchema } from "../validations/insumo.validation";

// CU-SER-06 / CU-SER-07. El Empleado consulta el stock y registra ingresos (actualizarStock()).
const router = Router();
router.use(authenticate, personal);
router.get("/", validateQuery(insumoFiltroSchema), c.getAll);
router.get("/:id", validateParams(idParamSchema), c.getById);
router.get("/:id/movimientos", validateParams(idParamSchema), c.movimientos);
router.post("/", soloAdmin, validate(insumoCreateSchema), c.create);
router.put("/:id", soloAdmin, validateParams(idParamSchema), validate(insumoUpdateSchema), c.update);
router.post("/:id/ajuste", soloAdmin, validateParams(idParamSchema), validate(ajusteSchema), c.ajustar);
router.post("/:id/ingreso", validateParams(idParamSchema), validate(ingresoSchema), c.ingreso);

export default router;
