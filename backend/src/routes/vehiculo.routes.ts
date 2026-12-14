import { Router } from "express";
import * as vehiculoController from "../controllers/vehiculo.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, authorize, personal, soloAdmin } from "../middleware/auth.middleware";
import {
  buscarPatenteSchema,
  idParamSchema,
  vehiculoBajaSchema,
  vehiculoCreateSchema,
  vehiculoFiltroSchema,
  vehiculoUpdateSchema,
} from "../validations/vehiculo.validation";

const router = Router();
router.use(authenticate);

router.get("/", validateQuery(vehiculoFiltroSchema), vehiculoController.getAll); // cliente: solo los suyos (RN-01)
router.get("/buscar", personal, validateQuery(buscarPatenteSchema), vehiculoController.buscar); // CU-CLI-05
router.get("/:id", validateParams(idParamSchema), vehiculoController.ficha); // CU-CLI-04
router.post("/", authorize("ADMIN", "EMPLEADO", "CLIENTE"), validate(vehiculoCreateSchema), vehiculoController.create); // CU-CLI-02
router.put("/:id", authorize("ADMIN", "CLIENTE"), validateParams(idParamSchema), validate(vehiculoUpdateSchema), vehiculoController.update); // CU-CLI-03
router.get("/:id/baja", soloAdmin, validateParams(idParamSchema), vehiculoController.previaBaja); // CU-CLI-06 paso 2
router.post("/:id/desactivar", soloAdmin, validateParams(idParamSchema), validate(vehiculoBajaSchema), vehiculoController.desactivar);

export default router;
