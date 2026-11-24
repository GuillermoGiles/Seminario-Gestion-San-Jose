import { describe, expect, it } from "vitest";
import { aHora, aMinutos, diasDelMes, diasEntre, esDomingo, fechaDMA, horasHasta, hoyAR, sumarDias, sumarMeses, yaPaso } from "./fechas";
import { normalizarPatente } from "./patente";

describe("fechas (zona horaria de Argentina)", () => {
  it("hoyAR usa la hora de Argentina y no la del servidor", () => {
    // 24/11 01:30 UTC = 23/11 22:30 en Argentina
    expect(hoyAR(new Date("2026-11-24T01:30:00Z"))).toBe("2026-11-23");
  });

  it("suma días y meses cruzando meses y años", () => {
    expect(sumarDias("2026-11-30", 1)).toBe("2026-12-01");
    expect(sumarDias("2026-01-01", -1)).toBe("2025-12-31");
    expect(sumarMeses("2026-11-24", 12)).toBe("2027-11-24");
  });

  it("convierte horas y minutos", () => {
    expect(aMinutos("08:30")).toBe(510);
    expect(aHora(510)).toBe("08:30");
  });

  it("RN-02: horas que faltan hasta un turno", () => {
    const ahora = new Date("2026-11-24T12:00:00-03:00");
    expect(horasHasta("2026-11-26", "12:00", ahora)).toBe(48);
    expect(horasHasta("2026-11-26", "11:00", ahora)).toBe(47);
  });

  it("yaPaso compara día y horario en Argentina", () => {
    const ahora = new Date("2026-11-24T10:00:00-03:00");
    expect(yaPaso("2026-11-24", "09:30", ahora)).toBe(true);
    expect(yaPaso("2026-11-24", "10:30", ahora)).toBe(false);
    expect(yaPaso("2026-11-23", "18:00", ahora)).toBe(true);
  });

  it("utilidades de calendario", () => {
    expect(esDomingo("2026-11-29")).toBe(true);
    expect(esDomingo("2026-11-28")).toBe(false);
    expect(diasDelMes(2026, 2)).toBe(28);
    expect(diasDelMes(2028, 2)).toBe(29);
    expect(diasEntre("2026-11-01", "2026-12-01")).toBe(30);
    expect(fechaDMA("2026-11-24")).toBe("24/11/2026");
  });
});

describe("normalizarPatente (V-05)", () => {
  it("quita espacios y guiones y pasa a mayúsculas", () => {
    expect(normalizarPatente(" ab-123 cd ")).toBe("AB123CD");
  });
});
