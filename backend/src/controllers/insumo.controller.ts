import { Request, Response } from "express";
import * as insumoService from "../services/insumo.service";

const id = (req: Request) => Number(req.params.id);

export async function getAll(req: Request, res: Response) {
  res.json(await insumoService.findAll(req.query as never));
}
export async function getById(req: Request, res: Response) {
  res.json(await insumoService.findById(id(req)));
}
export async function create(req: Request, res: Response) {
  res.status(201).json(await insumoService.create(req.body, req.usuario!.id));
}
export async function update(req: Request, res: Response) {
  res.json(await insumoService.update(id(req), req.body));
}
export async function ajustar(req: Request, res: Response) {
  res.json(await insumoService.ajustar(id(req), req.body, req.usuario!.id));
}
export async function ingreso(req: Request, res: Response) {
  res.status(201).json(await insumoService.ingreso(id(req), req.body, req.usuario!.id));
}
export async function movimientos(req: Request, res: Response) {
  res.json(await insumoService.movimientos(id(req)));
}
