import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { Rol } from "@prisma/client";
import { JWT_SECRET } from "../config/env";
import { prisma } from "../config/prisma";
import type { PayloadToken } from "../services/auth.service";

/**
 * Verifica el token y, contra la base, que la cuenta siga habilitada y que la sesión
 * no se haya cerrado (CU-AUT-03: cerrar sesión incrementa versionSesion).
 * RN-07: el token vence a los N minutos sin renovarse → "Sesión expirada".
 * Si la cuenta tiene contraseña temporal solo se permiten las rutas de /auth.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Iniciá sesión para continuar" });
  }

  let payload: PayloadToken;
  try {
    payload = jwt.verify(header.slice(7), JWT_SECRET) as PayloadToken;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: "La sesión expiró por inactividad. Iniciá sesión de nuevo", codigo: "SESION_EXPIRADA" });
    }
    return res.status(401).json({ error: "Sesión inválida. Iniciá sesión de nuevo", codigo: "SESION_INVALIDA" });
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id: payload.id },
    select: { id: true, rol: true, activo: true, versionSesion: true, debeCambiarPassword: true },
  });
  if (!usuario || usuario.versionSesion !== payload.v) {
    return res.status(401).json({ error: "La sesión fue cerrada. Iniciá sesión de nuevo", codigo: "SESION_INVALIDA" });
  }
  if (!usuario.activo) {
    return res.status(401).json({ error: "Tu cuenta no está habilitada. Contactá al local", codigo: "SESION_INVALIDA" });
  }
  if (usuario.debeCambiarPassword && !req.originalUrl.startsWith("/api/auth/")) {
    return res.status(403).json({ error: "Tenés que cambiar la contraseña temporal antes de continuar", codigo: "DEBE_CAMBIAR_PASSWORD" });
  }

  req.usuario = { id: usuario.id, rol: usuario.rol };
  next();
}

export function authorize(...roles: Rol[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({ error: "Iniciá sesión para continuar" });
    }
    if (!roles.includes(req.usuario.rol)) {
      return res.status(403).json({ error: "No tenés permiso para esta operación" });
    }
    next();
  };
}

/** Atajo para las rutas internas (Administrador y Empleado). */
export const personal = authorize("ADMIN", "EMPLEADO");
export const soloAdmin = authorize("ADMIN");
