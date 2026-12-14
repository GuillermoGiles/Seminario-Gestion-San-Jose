import { Request, Response } from "express";
import * as turnoService from "../services/turno.service";
import * as agendaService from "../services/agenda.service";
import * as notificacionService from "../services/notificacion.service";

const id = (req: Request) => Number(req.params.id);
const q = <T>(req: Request) => req.query as unknown as T;

// ── Agenda ──
export async function disponibilidad(req: Request, res: Response) {
  const { servicioIds, fecha } = q<{ servicioIds: number[]; fecha: string }>(req);
  res.json(await agendaService.disponibilidad(servicioIds, fecha));
}

export async function disponibilidadMes(req: Request, res: Response) {
  const { servicioIds, mes } = q<{ servicioIds: number[]; mes: string }>(req);
  res.json(await agendaService.disponibilidadMes(servicioIds, mes));
}

export async function semana(req: Request, res: Response) {
  res.json(await agendaService.semana(q<{ desde: string }>(req).desde));
}

export async function listarBloqueos(_req: Request, res: Response) {
  res.json(await agendaService.listarBloqueos());
}

export async function crearBloqueo(req: Request, res: Response) {
  res.status(201).json(await agendaService.crearBloqueo(req.body));
}

export async function eliminarBloqueo(req: Request, res: Response) {
  await agendaService.eliminarBloqueo(id(req));
  res.status(204).send();
}

export async function notificaciones(req: Request, res: Response) {
  res.json(await notificacionService.listado(q<{ resultado?: never }>(req)));
}

// ── Turnos ──
export async function getAll(req: Request, res: Response) {
  res.json(await turnoService.findAll(q(req), req.usuario!));
}

export async function delDia(req: Request, res: Response) {
  res.json(await turnoService.delDia(q<{ fecha?: string }>(req).fecha));
}

export async function getById(req: Request, res: Response) {
  res.json(await turnoService.findById(id(req), req.usuario!));
}

export async function comprobante(req: Request, res: Response) {
  res.json(await turnoService.comprobanteDe(id(req), req.usuario!));
}

export async function reservar(req: Request, res: Response) {
  res.status(201).json(await turnoService.reservar(req.body, req.usuario!));
}

export async function asignarManual(req: Request, res: Response) {
  res.status(201).json(await turnoService.asignarManual(req.body));
}

export async function cancelar(req: Request, res: Response) {
  res.json(await turnoService.cancelar(id(req), req.body.motivo, req.usuario!));
}

export async function reprogramar(req: Request, res: Response) {
  res.json(await turnoService.reprogramar(id(req), req.body, req.usuario!));
}

export async function iniciar(req: Request, res: Response) {
  res.json(await turnoService.iniciar(id(req)));
}
