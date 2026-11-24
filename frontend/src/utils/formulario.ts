import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { datosDeError } from './formato';

/**
 * Si la API rechazó el pedido por un campo puntual ({ campo, error }) o por la
 * validación ({ detalles: [{ campo, mensaje }] }), marca esos campos en el formulario.
 * Devuelve true si pudo asociarlo a algún campo.
 */
export function marcarErroresDelServidor<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>): boolean {
  const d = datosDeError<{ detalles?: { campo: string; mensaje: string }[] }>(err);
  if (!d) return false;
  let marcado = false;
  if (d.campo && d.error) {
    setError(d.campo as Path<T>, { message: d.error });
    marcado = true;
  }
  for (const x of d.detalles ?? []) {
    if (x.campo) {
      setError(x.campo as Path<T>, { message: x.mensaje });
      marcado = true;
    }
  }
  return marcado;
}
