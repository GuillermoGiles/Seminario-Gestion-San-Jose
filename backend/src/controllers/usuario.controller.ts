import { Request, Response } from "express";
import * as usuarioService from "../services/usuario.service";

const id = (req: Request) => Number(req.params.id);

export async function getAll(req: Request, res: Response) {
  res.json(await usuarioService.findAll(req.query as never));
}

export async function getById(req: Request, res: Response) {
  res.json(await usuarioService.findById(id(req)));
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await usuarioService.create(req.body));
}

export async function update(req: Request, res: Response) {
  res.json(await usuarioService.update(id(req), req.body, req.usuario!.id));
}

export async function cambiarEstado(req: Request, res: Response) {
  res.json(await usuarioService.cambiarEstado(id(req), req.body.activo, req.usuario!.id));
}

export async function remove(req: Request, res: Response) {
  await usuarioService.remove(id(req), req.usuario!.id);
  res.status(204).send();
}
