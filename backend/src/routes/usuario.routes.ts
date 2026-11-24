import { Router } from "express";
import * as usuarioController from "../controllers/usuario.controller";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware";
import { authenticate, soloAdmin } from "../middleware/auth.middleware";
import {
  idParamSchema,
  usuarioCreateSchema,
  usuarioEstadoSchema,
  usuarioFiltroSchema,
  usuarioUpdateSchema,
} from "../validations/usuario.validation";

const router = Router();

// CU-AUT-05: exclusivo del Administrador
router.use(authenticate, soloAdmin);

router.get("/", validateQuery(usuarioFiltroSchema), usuarioController.getAll);
router.get("/:id", validateParams(idParamSchema), usuarioController.getById);
router.post("/", validate(usuarioCreateSchema), usuarioController.create);
router.put("/:id", validateParams(idParamSchema), validate(usuarioUpdateSchema), usuarioController.update);
router.patch("/:id/estado", validateParams(idParamSchema), validate(usuarioEstadoSchema), usuarioController.cambiarEstado);
router.delete("/:id", validateParams(idParamSchema), usuarioController.remove);

export default router;
