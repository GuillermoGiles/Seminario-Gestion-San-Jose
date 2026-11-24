import { Request, Response } from "express";
import * as vehiculoService from "../services/vehiculo.service";

const id = (req: Request) => Number(req.params.id);

export async function getAll(req: Request, res: Response) {
  res.json(await vehiculoService.findAll(req.query as never, req.usuario!));
}

export async function buscar(req: Request, res: Response) {
  res.json(await vehiculoService.buscarPorPatente((req.query as unknown as { patente: string }).patente, req.usuario!));
}

export async function ficha(req: Request, res: Response) {
  res.json(await vehiculoService.ficha(id(req), req.usuario!));
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await vehiculoService.create(req.body, req.usuario!));
}

export async function update(req: Request, res: Response) {
  res.json(await vehiculoService.update(id(req), req.body, req.usuario!));
}

export async function previaBaja(req: Request, res: Response) {
  res.json(await vehiculoService.previaBaja(id(req)));
}

export async function desactivar(req: Request, res: Response) {
  res.json(await vehiculoService.desactivar(id(req), req.body, req.usuario!));
}
