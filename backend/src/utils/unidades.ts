import type { UnidadInsumo } from "@prisma/client";
import { AppError } from "../errors/AppError";

/**
 * Los insumos que se cuentan por unidad (filtros, lamparitas, etc.) solo admiten cantidades
 * enteras: no existe "1,5 filtros". Litros y kilos admiten hasta 2 decimales.
 */
export function cantidadValida(unidad: UnidadInsumo, valor: number) {
  return unidad !== "UNIDAD" || Number.isInteger(valor);
}

export function exigirCantidadValida(unidad: UnidadInsumo, valor: number, campo: string, etiqueta = "La cantidad", insumo?: string) {
  if (!cantidadValida(unidad, valor)) {
    const de = insumo ? ` de ${insumo}` : "";
    throw new AppError(400, `${etiqueta}${de} debe ser un número entero: se cuenta por unidades`, { campo });
  }
}
