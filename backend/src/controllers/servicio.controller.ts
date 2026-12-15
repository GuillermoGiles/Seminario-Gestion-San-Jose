import { Request, Response } from "express";
import * as servicioService from "../services/servicio.service";
import * as detalleService from "../services/detalle.service";

const id = (req: Request) => Number(req.params.id);

// ── CU-SER-03 Catálogo ──
export async function getAll(req: Request, res: Response) {
  res.json(await servicioService.findAll(req.query as never));
}
export async function publicos(_req: Request, res: Response) {
  const servicios = await servicioService.findAll({ activo: true });
  res.json(
    servicios
      .filter((s) => s.precio !== null)
      .map((s) => ({ id: s.id, nombre: s.nombre, descripcion: s.descripcion, tipo: s.tipo, duracionMin: s.duracionMin, precio: s.precio, esLavado: s.esLavado, incluye: s.incluye.map((i) => i.servicio.nombre) })),
  );
}
export async function getById(req: Request, res: Response) {
  res.json(await servicioService.findById(id(req)));
}
export async function create(req: Request, res: Response) {
  res.status(201).json(await servicioService.create(req.body, req.usuario!.id));
}
export async function update(req: Request, res: Response) {
  res.json(await servicioService.update(id(req), req.body));
}
export async function cambiarEstado(req: Request, res: Response) {
  res.json(await servicioService.cambiarEstado(id(req), req.body.activo, req.body.confirmar));
}

// ── CU-SER-04 Precios ──
export async function grillaPrecios(_req: Request, res: Response) {
  res.json(await servicioService.grillaPrecios());
}
export async function actualizarPrecio(req: Request, res: Response) {
  res.status(201).json(await servicioService.actualizarPrecio(req.body, req.usuario!.id));
}
export async function ajustePorcentual(req: Request, res: Response) {
  res.status(201).json(await servicioService.ajustePorcentual(req.body, req.usuario!.id));
}

// ── CU-SER-01 / CU-SER-02 Servicios realizados ──
export async function empleados(_req: Request, res: Response) {
  res.json(await detalleService.empleados());
}
export async function preparar(req: Request, res: Response) {
  res.json(await detalleService.preparar(Number(req.params.vehiculoId)));
}
export async function registrar(req: Request, res: Response) {
  res.status(201).json(await detalleService.registrar(req.body, req.usuario!));
}
export async function historial(req: Request, res: Response) {
  res.json(await detalleService.historial(Number(req.params.vehiculoId), req.query as never, req.usuario!));
}
