import { Request, Response } from "express";
import * as authService from "../services/auth.service";
import * as configuracion from "../services/configuracion.service";

export async function registrar(req: Request, res: Response) {
  res.status(201).json(await authService.registrar(req.body));
}

export async function login(req: Request, res: Response) {
  res.json(await authService.login(req.body));
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.usuario!.id);
  res.json({ mensaje: "Sesión cerrada" });
}

export async function renovar(req: Request, res: Response) {
  res.json(await authService.renovar(req.usuario!.id));
}

export async function yo(req: Request, res: Response) {
  const usuario = await authService.perfil(req.usuario!.id);
  if (!usuario) {
    res.status(404).json({ error: "Usuario no encontrado" });
    return;
  }
  res.json(usuario);
}

export async function solicitarEnlace(req: Request, res: Response) {
  res.json(await authService.solicitarEnlace(req.body.email));
}

export async function validarEnlace(req: Request, res: Response) {
  res.json(await authService.validarEnlace(req.body.token));
}

export async function restablecer(req: Request, res: Response) {
  res.json(await authService.restablecer(req.body));
}

export async function cambiarPassword(req: Request, res: Response) {
  res.json(await authService.cambiarPassword(req.usuario!.id, req.body));
}

export async function configPublica(_req: Request, res: Response) {
  res.json(await configuracion.publica());
}
