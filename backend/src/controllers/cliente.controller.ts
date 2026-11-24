import { Request, Response } from "express";
import * as clienteService from "../services/cliente.service";

const id = (req: Request) => Number(req.params.id);

export async function getAll(req: Request, res: Response) {
  res.json(await clienteService.findAll(req.query as { texto?: string }));
}

export async function miFicha(req: Request, res: Response) {
  res.json(await clienteService.miFicha(req.usuario!));
}

export async function getById(req: Request, res: Response) {
  res.json(await clienteService.findById(id(req), req.usuario!));
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await clienteService.create(req.body, req.usuario!));
}

export async function update(req: Request, res: Response) {
  res.json(await clienteService.update(id(req), req.body, req.usuario!));
}
