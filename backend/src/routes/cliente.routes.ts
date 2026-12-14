import { Router } from "express";
import * as clienteController from "../controllers/cliente.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, authorize, personal } from "../middleware/auth.middleware";
import { clienteCreateSchema, clienteFiltroSchema, clienteUpdateSchema, idParamSchema } from "../validations/cliente.validation";

const router = Router();
router.use(authenticate);

router.get("/", personal, validateQuery(clienteFiltroSchema), clienteController.getAll);
router.get("/mio", authorize("CLIENTE"), clienteController.miFicha);
router.get("/:id", validateParams(idParamSchema), clienteController.getById); // RN-01 en el service
// CU-CLI-01: actores Cliente y Administrador
router.post("/", authorize("ADMIN", "EMPLEADO", "CLIENTE"), validate(clienteCreateSchema), clienteController.create);
// CU-CLI-03
router.put("/:id", authorize("ADMIN", "CLIENTE"), validateParams(idParamSchema), validate(clienteUpdateSchema), clienteController.update);

export default router;
