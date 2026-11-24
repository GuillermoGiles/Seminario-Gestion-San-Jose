import { describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "./app";

// Pruebas de la API que no necesitan base de datos: rutas, validación (V-xx) y autenticación.
// Las validaciones y el token se resuelven antes de llegar a Prisma.

describe("API sin base de datos", () => {
  it("GET /api responde el estado del servicio", async () => {
    const r = await request(app).get("/api");
    expect(r.status).toBe(200);
    expect(r.body.mensaje).toMatch(/San José/);
  });

  it("una ruta inexistente devuelve 404", async () => {
    const r = await request(app).get("/api/no-existe");
    expect(r.status).toBe(404);
  });

  it("JSON mal formado devuelve 400", async () => {
    const r = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{mal");
    expect(r.status).toBe(400);
  });

  describe("CU-AUT-01 Registrar cliente: validaciones", () => {
    it("devuelve 400 con el detalle por campo (V-01, V-02, V-04)", async () => {
      const r = await request(app).post("/api/auth/registro").send({
        nombre: "Ana",
        apellido: "Gómez",
        dni: "123",
        telefono: "2214567890",
        email: "no-es-email",
        password: "corta",
      });
      expect(r.status).toBe(400);
      const campos = r.body.detalles.map((d: { campo: string }) => d.campo);
      expect(campos).toEqual(expect.arrayContaining(["dni", "email", "password"]));
    });
  });

  describe("CU-AUT-02 Iniciar sesión: validaciones", () => {
    it("exige correo y contraseña", async () => {
      const r = await request(app).post("/api/auth/login").send({});
      expect(r.status).toBe(400);
      expect(r.body.detalles.length).toBeGreaterThan(0);
    });
  });

  describe("Rutas protegidas", () => {
    it("sin token responde 401", async () => {
      const r = await request(app).get("/api/turnos");
      expect(r.status).toBe(401);
    });

    it("con token inválido responde 401 SESION_INVALIDA", async () => {
      const r = await request(app).get("/api/turnos").set("Authorization", "Bearer abc.def.ghi");
      expect(r.status).toBe(401);
      expect(r.body.codigo).toBe("SESION_INVALIDA");
    });

    it("RN-07: con token vencido responde 401 SESION_EXPIRADA", async () => {
      const token = jwt.sign({ id: 1, rol: "ADMIN", v: 0 }, process.env.JWT_SECRET!, { expiresIn: -10 });
      const r = await request(app).get("/api/turnos").set("Authorization", `Bearer ${token}`);
      expect(r.status).toBe(401);
      expect(r.body.codigo).toBe("SESION_EXPIRADA");
    });
  });

  describe("Tareas programadas", () => {
    it("/api/cron/tareas exige CRON_SECRET", async () => {
      const r = await request(app).get("/api/cron/tareas");
      expect(r.status).toBe(401);
    });
  });
});
