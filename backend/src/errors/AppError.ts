/**
 * Error de negocio con su status HTTP. Los services lo lanzan cuando una regla
 * del dominio no se cumple (horario ocupado, vehículo de otro cliente, etc.) y el
 * errorHandler lo traduce a { error: mensaje, ...datos } con ese status.
 *
 * `datos` lleva información extra para la pantalla: por ejemplo, los turnos afectados
 * que hay que listar antes de pedir confirmación (CU-CLI-06 A1, CU-AGE-06 A1, CU-REP-05 A1)
 * o el campo al que corresponde el error (CU-AUT-01 A1: "bajo el campo afectado").
 */
export class AppError extends Error {
  readonly status: number;
  readonly datos?: Record<string, unknown>;

  constructor(status: number, message: string, datos?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.datos = datos;
  }
}
