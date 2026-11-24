import { Request, Response } from "express";
import * as reporteService from "../services/reporte.service";
import * as configuracion from "../services/configuracion.service";
import { clienteDelActor } from "../services/alcance.service";

const q = <T>(req: Request) => req.query as unknown as T;

function enviarCSV(res: Response, nombre: string, contenido: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${nombre}"`);
  res.send(contenido);
}

export async function turnos(req: Request, res: Response) {
  const f = q<Parameters<typeof reporteService.turnos>[0] & { formato: "json" | "csv" }>(req);
  const r = await reporteService.turnos(f);
  if (f.formato === "csv") return enviarCSV(res, `turnos_${f.desde}_${f.hasta}.csv`, reporteService.turnosCSV(r));
  res.json(r);
}

export async function ocupacion(req: Request, res: Response) {
  const { anio, mes } = q<{ anio: number; mes: number }>(req);
  res.json(await reporteService.ocupacion(anio, mes));
}

export async function stock(req: Request, res: Response) {
  const f = q<Parameters<typeof reporteService.stock>[0] & { formato: "json" | "csv" }>(req);
  const r = await reporteService.stock(f);
  if (f.formato === "csv") return enviarCSV(res, `stock_${f.desde}_${f.hasta}.csv`, reporteService.stockCSV(r));
  res.json(r);
}

export async function panel(_req: Request, res: Response) {
  res.json(await reporteService.panel());
}

export async function panelCliente(req: Request, res: Response) {
  const clienteId = await clienteDelActor(req.usuario!);
  res.json(await reporteService.panelCliente(clienteId!));
}

// ── CU-REP-05 Administrar Configuración General ──
export async function obtenerConfig(_req: Request, res: Response) {
  res.json(await configuracion.obtener());
}

export async function guardarConfig(req: Request, res: Response) {
  const { confirmar, ...datos } = req.body;
  res.json(await configuracion.guardar(datos, Boolean(confirmar)));
}
