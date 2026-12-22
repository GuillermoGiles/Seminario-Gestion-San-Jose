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
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${fecha}`).set(auth(cliente));
      expect(r.status).toBe(200);
      expect(r.body.cerrado).toBe(false);
      expect(r.body.franjas.length).toBeGreaterThan(0);
    });

    it("CU-AGE-01 A2 rechaza fechas pasadas", async () => {
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${sumarDias(hoyAR(), -1)}`).set(auth(cliente));
      expect(r.status).toBe(400);
    });

    it("CU-AGE-02 reserva un turno y no permite superponer el mismo vehículo", async () => {
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${fecha}`).set(auth(cliente));
      const hora = dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE").hora;

      const r = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [servicioId], fecha, hora });
      expect(r.status).toBe(201);
      expect(r.body.estado).toBe("CONFIRMADO");
      turnoId = r.body.id;

      const otra = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [servicioId], fecha, hora });
      expect(otra.status).toBe(409);
      expect(otra.body.codigo).toBe("VEHICULO_SUPERPUESTO");
    });

    it("CU-AGE-04 reprograma el turno conservando el número", async () => {
      const nueva = diaHabil(12);
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${nueva}`).set(auth(cliente));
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
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${fechaCercana}`).set(auth(cliente));
      const libre = dispo.status === 200 && dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE");
      if (!libre) return; // mañana cerrado o completo: la regla no se puede ejercitar hoy
      const t = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [servicioId], fecha: fechaCercana, hora: libre.hora });
      expect(t.status).toBe(201);

      const r = await request(app).post(`/api/turnos/${t.body.id}/cancelar`).set(auth(cliente)).send({ motivo: "Fuera de plazo" });
      expect(r.status).toBe(400);
      expect(r.body.codigo).toBe("FUERA_DE_PLAZO");

      // El administrador sí puede cancelarlo (A1: se solicita al local)
      const porAdmin = await request(app).post(`/api/turnos/${t.body.id}/cancelar`).set(auth(admin)).send({ motivo: "Pedido por teléfono" });
      expect(porAdmin.status).toBe(200);
    });
  });

  describe("Turnos con varios servicios", () => {
    const fecha = diaHabil(15);
    const cambioAceite = 1; // Cambio de aceite y filtro (seed)

    it("consulta la disponibilidad con la duración sumada", async () => {
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${cambioAceite},${servicioId}&fecha=${fecha}`).set(auth(cliente));
      expect(r.status).toBe(200);
      expect(r.body.servicios).toHaveLength(2);
      expect(r.body.duracionMin).toBe(r.body.servicios[0].duracionMin + r.body.servicios[1].duracionMin);
    });

    it("reserva un turno con dos servicios: suma precio y duración", async () => {
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${cambioAceite},${servicioId}&fecha=${fecha}`).set(auth(cliente));
      const hora = dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE").hora;
      const r = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [cambioAceite, servicioId], fecha, hora });
      expect(r.status).toBe(201);
      expect(r.body.servicios.map((s: { servicioId: number }) => s.servicioId)).toEqual([cambioAceite, servicioId]);
      const suma = r.body.servicios.reduce((acc: number, s: { precio: string }) => acc + Number(s.precio), 0);
      expect(Number(r.body.precio)).toBeCloseTo(suma);
      expect(r.body.duracionMin).toBe(dispo.body.duracionMin);

      const c = await request(app).get(`/api/turnos/${r.body.id}/comprobante`).set(auth(cliente));
      expect(c.body.servicios).toHaveLength(2);
      expect(c.body.servicio).toContain(" + ");
    });

    it("rechaza servicios repetidos y un combo junto con un servicio que ya incluye", async () => {
      const repetidos = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [servicioId, servicioId], fecha, hora: "09:00" });
      expect(repetidos.status).toBe(400);

      const combo = await prisma.servicio.findFirst({ where: { tipo: "COMBO" }, include: { incluye: true } });
      if (!combo) return;
      const r = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${combo.id},${combo.incluye[0].servicioId}&fecha=${fecha}`).set(auth(cliente));
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/ya está incluido/);
    });

    it("admite un solo lavado por turno, también contando el que trae un combo", async () => {
      const premium = 4; // Lavado premium (seed)
      const dos = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId},${premium}&fecha=${fecha}`).set(auth(cliente));
      expect(dos.status).toBe(400);
      expect(dos.body.error).toMatch(/un solo lavado/);

      // "Combo lavado + aceite" trae el premium: tampoco admite el básico
      const combo = await prisma.servicio.findFirst({ where: { tipo: "COMBO", incluye: { some: { servicioId: premium } } } });
      if (!combo) return;
      const r = await request(app).post("/api/turnos").set(auth(cliente)).send({ vehiculoId, servicioIds: [combo.id, servicioId], fecha, hora: "09:00" });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/ya incluye un lavado/);
    });
  });

  describe("Empleado: asigna turnos como el administrador", () => {
    it("CU-AGE-07 el empleado asigna un turno telefónico", async () => {
      const empleado = await login("empleado@sanjose.test", "Empleado1234");
      const v = await prisma.vehiculo.findUniqueOrThrow({ where: { id: vehiculoId } });
      const fecha = diaHabil(17); // el seed bloquea un feriado a partir del día 20
      const dispo = await request(app).get(`/api/agenda/disponibilidad?servicioIds=${servicioId}&fecha=${fecha}`).set(auth(empleado));
      const libre = dispo.body.franjas.find((f: { estado: string }) => f.estado === "DISPONIBLE");
      const r = await request(app)
        .post("/api/turnos/manual")
        .set(auth(empleado))
        .send({ clienteId: v.clienteId, vehiculoId, servicioIds: [servicioId], fecha, hora: libre.hora, canal: "TELEFONO" });
      expect(r.status).toBe(201);
      expect(r.body.canal).toBe("TELEFONO");

      const c = await request(app).post(`/api/turnos/${r.body.id}/cancelar`).set(auth(empleado)).send({ motivo: "Prueba del empleado" });
      expect(c.status).toBe(200);
    });

    it("el cliente no puede usar la asignación manual", async () => {
      const r = await request(app).post("/api/turnos/manual").set(auth(cliente)).send({});
      expect(r.status).toBe(403);
    });
  });

  describe("Recordatorio previo al turno", () => {
    // Se crea directo en la base, con el recordatorio pendiente
    const crearTurnoEn = async (horas: number) => {
      const v = await prisma.vehiculo.findUniqueOrThrow({ where: { id: vehiculoId } });
      const instante = new Date(Date.now() + horas * 3_600_000);
      const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(instante);
      const p = (t: string) => partes.find((x) => x.type === t)!.value;
      return prisma.turno.create({
        data: {
          fecha: `${p("year")}-${p("month")}-${p("day")}`, hora: `${p("hour").replace("24", "00")}:${p("minute")}`, duracionMin: 30, precio: 1000,
          clienteId: v.clienteId, vehiculoId, servicios: { create: { servicioId, precio: 1000, duracionMin: 30 } },
        },
      });
    };

    it("avisa con margen antes de que venza el plazo de 48 h, pero no antes de las 72 h", async () => {
      const { enviarRecordatorios } = await import("./services/notificacion.service");
      const cercano = await crearTurnoEn(70);
      const lejano = await crearTurnoEn(75);
      await enviarRecordatorios();
      const avisos = (turnoId: number) => prisma.notificacion.count({ where: { turnoId, tipo: "RECORDATORIO" } });
      expect(await avisos(cercano.id)).toBe(1);
      expect(await avisos(lejano.id)).toBe(0);
      await prisma.turno.updateMany({ where: { id: { in: [cercano.id, lejano.id] } }, data: { estado: "CANCELADO" } });
    });

    it("avisa una sola vez por turno", async () => {
      const { enviarRecordatorios } = await import("./services/notificacion.service");
      const t = await crearTurnoEn(47);
      await enviarRecordatorios();
      const avisos = () => prisma.notificacion.count({ where: { turnoId: t.id, tipo: "RECORDATORIO" } });
      expect(await avisos()).toBe(1);
      const n = await prisma.notificacion.findFirstOrThrow({ where: { turnoId: t.id, tipo: "RECORDATORIO" } });
      expect(n.cuerpo).toMatch(/antes del/);
      await enviarRecordatorios();
      expect(await avisos()).toBe(1);
      await prisma.turno.update({ where: { id: t.id }, data: { estado: "CANCELADO" } });
    });
  });

  describe("CU-AUT-04 Recuperar contraseña por enlace", () => {
    const email = `recupero${sufijo}@mail.test`;

    it("envía un enlace de un solo uso y permite definir la nueva contraseña", async () => {
      const alta = await request(app).post("/api/auth/registro").send({
        nombre: "Recupero", apellido: "Prueba", dni: `8${sufijo}`.padEnd(8, "0").slice(0, 8), telefono: "2214000001",
        email, password: "Original1234", confirmarPassword: "Original1234",
      });
      expect(alta.status).toBe(201);

      const pedido = await request(app).post("/api/auth/recuperar/solicitar").send({ email });
      expect(pedido.status).toBe(200);
      // El enlace real solo viaja en el correo; en la base queda enmascarado
      const n = await prisma.notificacion.findFirstOrThrow({ where: { destinatario: email, tipo: "RECUPERACION" }, orderBy: { id: "desc" } });
      expect(n.cuerpo).toContain("token=********");

      // Para la prueba se genera un token conocido y se guarda su hash como lo haría el servicio
      const crypto = await import("node:crypto");
      const token = crypto.randomBytes(32).toString("base64url");
      const u = await prisma.usuario.findUniqueOrThrow({ where: { email } });
      await prisma.codigoRecuperacion.create({
        data: { usuarioId: u.id, tokenHash: crypto.createHash("sha256").update(token).digest("hex"), expiraEn: new Date(Date.now() + 60_000) },
      });

      const valida = await request(app).post("/api/auth/recuperar/validar").send({ token });
      expect(valida.status).toBe(200);
      expect(valida.body.email).toBe(email);

      const r = await request(app).post("/api/auth/recuperar/restablecer").send({ token, password: "Nueva12345", confirmarPassword: "Nueva12345" });
      expect(r.status).toBe(200);
      await login(email, "Nueva12345");

      const otraVez = await request(app).post("/api/auth/recuperar/restablecer").send({ token, password: "Otra123456", confirmarPassword: "Otra123456" });
      expect(otraVez.status).toBe(400);
      expect(otraVez.body.codigo).toBe("ENLACE_INVALIDO");
    });

    it("responde lo mismo para un correo que no existe (no revela cuentas)", async () => {
      const r = await request(app).post("/api/auth/recuperar/solicitar").send({ email: "nadie-registrado@mail.test" });
      expect(r.status).toBe(200);
      expect(r.body.mensaje).toMatch(/Si el correo está registrado/);
    });
  });

  describe("Insumos por unidad: cantidades enteras", () => {
    it("no acepta fracciones en un insumo que se cuenta por unidades", async () => {
      const filtro = await prisma.insumo.findFirstOrThrow({ where: { unidad: "UNIDAD" } });
      const r = await request(app).post(`/api/insumos/${filtro.id}/ingreso`).set(auth(admin)).send({ cantidad: 1.5, fechaIngreso: hoyAR() });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/entero/);

      const alta = await request(app).post("/api/insumos").set(auth(admin)).send({ nombre: `Lamparita ${sufijo}`, unidad: "UNIDAD", stockInicial: 2.5, umbralMinimo: 1 });
      expect(alta.status).toBe(400);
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
