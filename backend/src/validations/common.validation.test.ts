import { describe, expect, it } from "vitest";
import {
  anioSchema,
  dniSchema,
  emailSchema,
  fechaSchema,
  horaSchema,
  kmSchema,
  montoSchema,
  nombrePersonaSchema,
  passwordSchema,
  patenteSchema,
  telefonoSchema,
} from "./common.validation";

// Catálogo de validaciones V-01..V-11 (Actividad N.º 6, sección 4.0.1)

const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => s.safeParse(v).success;

describe("V-01 Email", () => {
  it("normaliza a minúsculas y sin espacios", () => {
    expect(emailSchema.parse("  Juan.Perez@Mail.COM ")).toBe("juan.perez@mail.com");
  });
  it("rechaza formatos inválidos y más de 254 caracteres", () => {
    expect(ok(emailSchema, "juan@")).toBe(false);
    expect(ok(emailSchema, "sin-arroba.com")).toBe(false);
    expect(ok(emailSchema, `${"a".repeat(250)}@x.com`)).toBe(false);
  });
});

describe("V-02 DNI", () => {
  it("acepta 7 u 8 dígitos y quita puntos y espacios", () => {
    expect(dniSchema.parse("30.123.456")).toBe("30123456");
    expect(dniSchema.parse("1234567")).toBe("1234567");
  });
  it("rechaza longitudes y caracteres inválidos", () => {
    expect(ok(dniSchema, "123456")).toBe(false);
    expect(ok(dniSchema, "123456789")).toBe(false);
    expect(ok(dniSchema, "30A23456")).toBe(false);
  });
});

describe("V-03 Teléfono", () => {
  it("acepta 8 a 15 dígitos con + inicial y quita separadores", () => {
    expect(telefonoSchema.parse("+54 221 456-7890")).toBe("+542214567890");
    expect(telefonoSchema.parse("22145678")).toBe("22145678");
  });
  it("rechaza menos de 8 o más de 15 dígitos", () => {
    expect(ok(telefonoSchema, "1234567")).toBe(false);
    expect(ok(telefonoSchema, "1234567890123456")).toBe(false);
  });
});

describe("V-04 Contraseña", () => {
  it("exige 8 a 64 caracteres con mayúscula, minúscula y número", () => {
    expect(ok(passwordSchema, "Clave1234")).toBe(true);
    expect(ok(passwordSchema, "Corta1")).toBe(false);
    expect(ok(passwordSchema, "sinmayuscula1")).toBe(false);
    expect(ok(passwordSchema, "SINMINUSCULA1")).toBe(false);
    expect(ok(passwordSchema, "SinNumeroAca")).toBe(false);
    expect(ok(passwordSchema, `Aa1${"x".repeat(62)}`)).toBe(false);
  });
});

describe("V-05 Patente", () => {
  it("acepta AAA123 y AB123CD normalizando mayúsculas, espacios y guiones", () => {
    expect(patenteSchema.parse("abc 123")).toBe("ABC123");
    expect(patenteSchema.parse("ab-123-cd")).toBe("AB123CD");
  });
  it("rechaza otros formatos", () => {
    expect(ok(patenteSchema, "AB1234")).toBe(false);
    expect(ok(patenteSchema, "A123BCD")).toBe(false);
  });
});

describe("V-06 Nombre / Apellido", () => {
  const nombre = nombrePersonaSchema("El nombre");
  it("capitaliza y colapsa espacios", () => {
    expect(nombre.parse("  juan   carlos ")).toBe("Juan Carlos");
    expect(nombre.parse("o'brien")).toBe("O'Brien");
  });
  it("rechaza números, símbolos y longitudes fuera de 2..50", () => {
    expect(ok(nombre, "J")).toBe(false);
    expect(ok(nombre, "Juan2")).toBe(false);
    expect(ok(nombre, "a".repeat(51))).toBe(false);
  });
});

describe("V-07 Año", () => {
  it("acepta entre 1950 y el año siguiente", () => {
    const siguiente = new Date().getFullYear() + 1;
    expect(ok(anioSchema, 1950)).toBe(true);
    expect(ok(anioSchema, siguiente)).toBe(true);
    expect(ok(anioSchema, 1949)).toBe(false);
    expect(ok(anioSchema, siguiente + 1)).toBe(false);
  });
});

describe("V-08 Kilometraje", () => {
  it("acepta enteros ≥ 0", () => {
    expect(ok(kmSchema, 0)).toBe(true);
    expect(ok(kmSchema, -1)).toBe(false);
    expect(ok(kmSchema, 10.5)).toBe(false);
  });
});

describe("V-09 Fecha y V-10 Hora", () => {
  it("fecha en formato AAAA-MM-DD", () => {
    expect(ok(fechaSchema, "2026-11-24")).toBe(true);
    expect(ok(fechaSchema, "24/11/2026")).toBe(false);
  });
  it("hora HH:mm de 24 h", () => {
    expect(ok(horaSchema, "08:30")).toBe(true);
    expect(ok(horaSchema, "23:59")).toBe(true);
    expect(ok(horaSchema, "24:00")).toBe(false);
    expect(ok(horaSchema, "8:30")).toBe(false);
  });
});

describe("V-11 Monto", () => {
  it("decimal > 0 redondeado a 2 decimales", () => {
    expect(montoSchema.parse(1234.567)).toBe(1234.57);
    expect(ok(montoSchema, 0)).toBe(false);
    expect(ok(montoSchema, -5)).toBe(false);
    expect(ok(montoSchema, 100_000_000)).toBe(false);
  });
});
