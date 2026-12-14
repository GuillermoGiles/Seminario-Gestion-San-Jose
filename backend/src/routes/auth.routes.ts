import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { validate } from "../middleware/validate.middleware";
import { authenticate } from "../middleware/auth.middleware";
import {
  cambiarPasswordSchema,
  loginSchema,
  registroSchema,
  restablecerSchema,
  solicitarEnlaceSchema,
  validarEnlaceSchema,
} from "../validations/auth.validation";

const router = Router();

router.post("/registro", validate(registroSchema), authController.registrar); // CU-AUT-01
router.post("/login", validate(loginSchema), authController.login); // CU-AUT-02
router.post("/logout", authenticate, authController.logout); // CU-AUT-03
router.post("/renovar", authenticate, authController.renovar); // RN-07
router.get("/yo", authenticate, authController.yo);
router.post("/recuperar/solicitar", validate(solicitarEnlaceSchema), authController.solicitarEnlace); // CU-AUT-04 P1
router.post("/recuperar/validar", validate(validarEnlaceSchema), authController.validarEnlace);
router.post("/recuperar/restablecer", validate(restablecerSchema), authController.restablecer); // CU-AUT-04 P2
router.post("/cambiar-password", authenticate, validate(cambiarPasswordSchema), authController.cambiarPassword);

export default router;
