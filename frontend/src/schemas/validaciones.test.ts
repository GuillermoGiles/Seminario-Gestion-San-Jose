import { describe, expect, it } from 'vitest';
import { anio, dni, email, hora, kilometraje, monto, nombrePersona, password, patente, telefono } from './validaciones';
import { validarRango } from '../utils/formato';

// V-01..V-11 en el navegador (RN-09: se avisa antes de enviar; la API vuelve a validar)
const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => s.safeParse(v).success;

describe('Validaciones del formulario (V-01..V-11)', () => {
  it('V-01 correo', () => {
    expect(ok(email, 'ana@mail.com')).toBe(true);
    expect(ok(email, 'ana@')).toBe(false);
    expect(ok(email, '')).toBe(false);
  });

  it('V-02 DNI admite puntos al escribir', () => {
    expect(ok(dni, '30.123.456')).toBe(true);
    expect(ok(dni, '123')).toBe(false);
  });

  it('V-03 teléfono', () => {
    expect(ok(telefono, '+54 221 456-7890')).toBe(true);
    expect(ok(telefono, '1234')).toBe(false);
  });

  it('V-04 contraseña', () => {
    expect(ok(password, 'Clave1234')).toBe(true);
    expect(ok(password, 'clave1234')).toBe(false);
    expect(ok(password, 'Clave')).toBe(false);
  });

  it('V-05 patente en ambos formatos', () => {
    expect(ok(patente, 'abc123')).toBe(true);
    expect(ok(patente, 'AB 123 CD')).toBe(true);
    expect(ok(patente, 'A1')).toBe(false);
  });

  it('V-06 nombre', () => {
    expect(ok(nombrePersona(), 'María José')).toBe(true);
    expect(ok(nombrePersona(), 'M4ría')).toBe(false);
  });

  it('V-07 año, V-08 km, V-10 hora, V-11 monto', () => {
    expect(ok(anio, 1949)).toBe(false);
    expect(ok(anio, 2020)).toBe(true);
    expect(ok(kilometraje, -1)).toBe(false);
    expect(ok(hora, '25:00')).toBe(false);
    expect(ok(monto, 0)).toBe(false);
    expect(ok(monto, 1500.5)).toBe(true);
  });
});

describe('Rango de fechas de los reportes (máximo 12 meses)', () => {
  it('acepta rangos válidos', () => {
    expect(validarRango('2026-01-01', '2026-12-31')).toBeNull();
  });
  it('rechaza desde > hasta y más de 12 meses', () => {
    expect(validarRango('2026-05-01', '2026-04-01')).toMatch(/anterior/);
    expect(validarRango('2025-01-01', '2026-02-01')).toMatch(/12 meses/);
    expect(validarRango('', '2026-01-01')).toMatch(/Indicá/);
  });
});
