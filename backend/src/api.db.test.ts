import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "./app";
import { prisma } from "./config/prisma";
import { hoyAR, sumarDias } from "./utils/fechas";

// Pruebas de integración contra una base de prueba sembrada (prisma db seed).
// Recorren los casos de uso principales y verifican las reglas de negocio (RN) de la Act. 6.
const hayBase = Boolean(process.env.DATABASE_URL_TEST);

const sufijo = String(Date.now()).slice(-6);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function login(email: string, password: string) {
  const r = await request(app).post("/api/auth/login").send({ email, password });
  expect(r.status).toBe(200);
  return r.body.token as string;
}

/** Primer día hábil (lunes a viernes) a partir de "dias" días desde hoy. */
function diaHabil(dias: number) {
  let f = sumarDias(hoyAR(), dias);
  while ([0, 6].includes(new Date(`${f}T12:00:00Z`).getUTCDay())) f = sumarDias(f, 1);
  return f;
}

describe.skipIf(!hayBase)("API con base de datos (casos de uso y reglas de negocio)", () => {
  let admin: string;
  let cliente: string;
  let vehiculoId: number;
  const servicioId = 3; // Lavado básico (seed)

  beforeAll(async () => {
    admin = await login("admin@sanjose.test", "Admin1234");
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("CU-AUT · Autenticación", () => {
    it("CU-AUT-01 registra un cliente nuevo y RN de unicidad de correo", async () => {
      const datos = {
        nombre: "prueba",
        apellido: "automática",
        dni: `9${sufijo}`.padEnd(8, "0").slice(0, 8),
        telefono: "2214000000",
        email: `prueba${sufijo}@mail.test`,
        password: "Prueba1234",
        confirmarPassword: "Prueba1234",
      };
      const r = await request(app).post("/api/auth/registro").send(datos);
      expect(r.status).toBe(201);
      expect(r.body.usuario.rol).toBe("CLIENTE");
      expect(r.body.usuario.nombre).toBe("Prueba"); // V-06 capitaliza
      cliente = r.body.token;

      const repetido = await request(app).post("/api/auth/registro").send(datos);
      expect(repetido.status).toBe(409);
    });

    it("CU-AUT-02 informa los intentos restantes ante una contraseña incorrecta", async () => {
      const r = await request(app).post("/api/auth/login").send({ email: `prueba${sufijo}@mail.test`, password: "Incorrecta1" });
      expect(r.status).toBe(401);
      expect(typeof r.body.intentosRestantes).toBe("number");
    });

    it("CU-AUT-03 cerrar sesión invalida el token", async () => {
      const token = await login(`prueba${sufijo}@mail.test`, "Prueba1234");
      expect((await request(app).post("/api/auth/logout").set(auth(token))).status).toBeLessThan(300);
      const r = await request(app).get("/api/auth/yo").set(auth(token));
      expect(r.status).toBe(401);
      cliente = await login(`prueba${sufijo}@mail.test`, "Prueba1234");
    });
  });

  describe("RN-01 · Permisos por rol", () => {
    it("un cliente no accede a la gestión de usuarios ni a los reportes", async () => {
      expect((await request(app).get("/api/usuarios").set(auth(cliente))).status).toBe(403);
      expect((await request(app).get(`/api/reportes/turnos?desde=${hoyAR()}&hasta=${hoyAR()}`).set(auth(cliente))).status).toBe(403);
    });

    it("un cliente solo ve sus propios turnos", async () => {
      const r = await request(app).get("/api/turnos").set(auth(cliente));
      expect(r.status).toBe(200);
      expect(r.body).toEqual([]);
    });
  });

  describe("CU-CLI · Vehículos", () => {
    it("CU-CLI-02 registra un vehículo normalizando la patente (V-05)", async () => {
      const patente = `ZZ${sufijo.slice(0, 3)}QA`;
      const r = await request(app)
        .post("/api/vehiculos")
        .set(auth(cliente))
        .send({ patente: patente.toLowerCase(), marca: "Fiat", modelo: "Cronos", anio: 2022, tipo: "AUTO", km: 15000 });
      expect(r.status).toBe(201);
      expect(r.body.patente).toBe(patente);
      vehiculoId = r.body.id;

      const repetida = await request(app)
        .post("/api/vehiculos")
        .set(auth(cliente))
        .send({ patente, marca: "Fiat", modelo: "Cronos", anio: 2022, tipo: "AUTO", km: 15000 });
      expect(repetida.status).toBe(409);
    });
  });

  describe("CU-AGE · Agenda y turnos", () => {
    const fecha = diaHabil(10);
    let turnoId: number;

    it("CU-AGE-01 consulta la disponibilidad del día", async () => {
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioId=${servicioId}&fecha=${fecha}`).set(auth(cliente));
      expect(r.status).toBe(200);
      expect(r.body.cerrado).toBe(false);
      expect(r.body.franjas.length).toBeGreaterThan(0);
    });

    it("CU-AGE-01 A2 rechaza fechas pasadas", async () => {
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioId=${servicioId}&fecha=${sumarDias(hoyAR(), -1)}`).set(auth(cliente));
      expect(r.status).toBe(400);
    });

    it("CU-AGE-02 reserva un turno y no permite superponer el mismo vehículo", async () => {
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioId=${servicioId}&fecha=${fecha}`).set(auth(cliente));
      const hora = dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE").hora;

      const r = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioId, fecha, hora });
      expect(r.status).toBe(201);
      expect(r.body.estado).toBe("CONFIRMADO");
      turnoId = r.body.id;

      const otra = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioId, fecha, hora });
      expect(otra.status).toBe(409);
      expect(otra.body.codigo).toBe("VEHICULO_SUPERPUESTO");
    });

    it("CU-AGE-04 reprograma el turno conservando el número", async () => {
      const nueva = diaHabil(12);
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioId=${servicioId}&fecha=${nueva}`).set(auth(cliente));
      const hora = dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE").hora;
      const r = await request(app).post(`/api/turnos/${turnoId}/reprogramar`).set(auth(cliente)).send({ fecha: nueva, hora });
      expect(r.status).toBe(200);
      expect(r.body.id).toBe(turnoId);
      expect(r.body.fecha).toBe(nueva);
    });

    it("CU-AGE-03 exige el motivo y cancela el turno", async () => {
      const sinMotivo = await request(app).post(`/api/turnos/${turnoId}/cancelar`).set(auth(cliente)).send({});
      expect(sinMotivo.status).toBe(400);

      const r = await request(app).post(`/api/turnos/${turnoId}/cancelar`).set(auth(cliente)).send({ motivo: "Prueba automática" });
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe("CANCELADO");
    });

    it("RN-02 no deja al cliente cancelar con menos de 48 h de anticipación", async () => {
      const fechaCercana = sumarDias(hoyAR(), 1);
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioId=${servicioId}&fecha=${fechaCercana}`).set(auth(cliente));
      const libre = dispo.status === 200 && dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE");
      if (!libre) return; // mañana cerrado o completo: la regla no se puede ejercitar hoy
      const t = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioId, fecha: fechaCercana, hora: libre.hora });
      expect(t.status).toBe(201);

      const r = await request(app).post(`/api/turnos/${t.body.id}/cancelar`).set(auth(cliente)).send({ motivo: "Fuera de plazo" });
      expect(r.status).toBe(400);
      expect(r.body.codigo).toBe("FUERA_DE_PLAZO");

      // El administrador sí puede cancelarlo (A1: se solicita al local)
      const porAdmin = await request(app).post(`/api/turnos/${t.body.id}/cancelar`).set(auth(admin)).send({ motivo: "Pedido por teléfono" });
      expect(porAdmin.status).toBe(200);
    });
  });

  describe("CU-REP · Reportes", () => {
    it("CU-REP-01 genera el reporte de turnos del período", async () => {
      const r = await request(app).get(`/api/reportes/turnos?desde=${sumarDias(hoyAR(), -30)}&hasta=${hoyAR()}`).set(auth(admin));
      expect(r.status).toBe(200);
      expect(r.body.totales).toHaveProperty("totalTurnos");
    });

    it("A2 rechaza rangos de más de 12 meses", async () => {
      const r = await request(app).get(`/api/reportes/turnos?desde=2024-01-01&hasta=2026-01-01`).set(auth(admin));
      expect(r.status).toBe(400);
    });

    it("exporta el reporte en CSV", async () => {
      const r = await request(app).get(`/api/reportes/turnos?desde=${sumarDias(hoyAR(), -30)}&hasta=${hoyAR()}&formato=csv`).set(auth(admin));
      expect(r.status).toBe(200);
      expect(r.headers["content-type"]).toMatch(/text\/csv/);
    });
  });
});
