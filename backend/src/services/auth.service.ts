import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { Usuario } from "@prisma/client";
import { prisma } from "../config/prisma";
import { JWT_SECRET, SALT_ROUNDS } from "../config/env";
import { CODIGO_BLOQUEO_MIN, CODIGO_MAX_INTENTOS, CODIGO_VIGENCIA_MIN } from "../config/negocio";
import { AppError } from "../errors/AppError";
import type { CambiarPasswordInput, LoginInput, RegistroInput, RestablecerInput } from "../validations/auth.validation";
import { validarCredenciales } from "./credenciales.service";
import * as configuracion from "./configuracion.service";
import { registrarYEnviar } from "./notificacion.service";

export interface PayloadToken {
  id: number;
  rol: Usuario["rol"];
  v: number; // versión de sesión: cerrar sesión la incrementa e invalida el token (CU-AUT-03)
}

/** Datos del usuario que ve el frontend (nunca el hash ni los contadores). */
export async function perfil(id: number) {
  const u = await prisma.usuario.findUnique({
    where: { id },
    include: { cliente: { select: { id: true, nombre: true, apellido: true, dni: true, telefono: true, email: true } } },
  });
  if (!u) return null;
  return {
    id: u.id,
    nombre: u.nombre,
    apellido: u.apellido,
    email: u.email,
    rol: u.rol,
    legajo: u.legajo,
    debeCambiarPassword: u.debeCambiarPassword,
    cliente: u.cliente,
    // CU-CLI-01 (actor Cliente): un CLIENTE creado por el administrador completa su ficha en el primer ingreso
    debeCompletarFicha: u.rol === "CLIENTE" && !u.cliente,
  };
}

/** RN-07: el token vence a los N minutos de inactividad; el frontend lo renueva mientras haya actividad. */
async function firmar(u: Pick<Usuario, "id" | "rol" | "versionSesion">) {
  const { inactividadMin } = await configuracion.obtener();
  const payload: PayloadToken = { id: u.id, rol: u.rol, v: u.versionSesion };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: `${inactividadMin}m` });
  return { token, expiraEnMin: inactividadMin };
}

// ── CU-AUT-01 Registrar Cuenta ───────────────────────────────────────────────
export async function registrar(datos: RegistroInput) {
  // A1: correo ya registrado
  if (await prisma.usuario.findUnique({ where: { email: datos.email } })) {
    throw new AppError(409, "Ya existe una cuenta con ese correo electrónico", { campo: "email" });
  }
  // A2: DNI ya registrado. Si el local ya tenía la ficha cargada (sin cuenta), se vincula.
  const fichaExistente = await prisma.cliente.findUnique({ where: { dni: datos.dni } });
  if (fichaExistente?.usuarioId) {
    throw new AppError(409, "Ya existe una cuenta asociada a ese DNI", { campo: "dni" });
  }

  const passwordHash = await bcrypt.hash(datos.password, SALT_ROUNDS);
  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.create({
      data: { nombre: datos.nombre, apellido: datos.apellido, email: datos.email, passwordHash, rol: "CLIENTE" },
    });
    if (fichaExistente) {
      await tx.cliente.update({
        where: { id: fichaExistente.id },
        data: { usuarioId: u.id, email: datos.email, telefono: datos.telefono },
      });
    } else {
      await tx.cliente.create({
        data: {
          nombre: datos.nombre,
          apellido: datos.apellido,
          dni: datos.dni,
          telefono: datos.telefono,
          email: datos.email,
          usuarioId: u.id,
        },
      });
    }
    return u;
  });

  // Postcondición: la cuenta queda activa y con sesión iniciada
  return { ...(await firmar(usuario)), usuario: await perfil(usuario.id), vinculada: Boolean(fichaExistente) };
}

// ── CU-AUT-02 Iniciar Sesión (incluye CU-AUT-06) ─────────────────────────────
export async function login(datos: LoginInput) {
  const r = await validarCredenciales(datos.email, datos.password);
  if (r.motivo === "BLOQUEADA") {
    throw new AppError(
      423,
      `Cuenta bloqueada temporalmente por intentos fallidos. Probá de nuevo en ${r.minutosRestantes} minuto${r.minutosRestantes === 1 ? "" : "s"}`,
      { motivo: "BLOQUEADA", minutosRestantes: r.minutosRestantes },
    );
  }
  if (r.motivo === "DESHABILITADA") {
    throw new AppError(403, "Tu cuenta no está habilitada. Contactá al local", { motivo: "DESHABILITADA" });
  }
  if (!r.valido || !r.usuario) {
    throw new AppError(401, "Correo o contraseña incorrectos", { motivo: "CREDENCIALES", intentosRestantes: r.intentosRestantes });
  }
  return { ...(await firmar(r.usuario)), usuario: await perfil(r.usuario.id) };
}

// ── CU-AUT-03 Cerrar Sesión ──────────────────────────────────────────────────
export async function logout(usuarioId: number) {
  await prisma.usuario.update({ where: { id: usuarioId }, data: { versionSesion: { increment: 1 } } });
}

/** RN-07: renueva el token mientras el usuario sigue activo. */
export async function renovar(usuarioId: number) {
  const u = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  return firmar(u);
}

// ── CU-AUT-04 Recuperar Contraseña ───────────────────────────────────────────
const MENSAJE_GENERICO = "Si el correo está registrado, vas a recibir un código de 6 dígitos para restablecer tu contraseña";

/** P1: genera un código de 6 dígitos (RN-06: vence a los 15 min, un solo uso, se guarda hasheado). */
export async function solicitarCodigo(email: string) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  // A1: correo no registrado o cuenta deshabilitada → mismo mensaje, no revela si existe
  if (!usuario || !usuario.activo) return { mensaje: MENSAJE_GENERICO };
  if (usuario.recuperacionBloqueadaHasta && usuario.recuperacionBloqueadaHasta > new Date()) {
    return { mensaje: MENSAJE_GENERICO };
  }

  const codigo = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codigoHash = await bcrypt.hash(codigo, SALT_ROUNDS);
  await prisma.$transaction([
    // Un código nuevo invalida los anteriores
    prisma.codigoRecuperacion.updateMany({ where: { usuarioId: usuario.id, usado: false }, data: { usado: true } }),
    prisma.codigoRecuperacion.create({
      data: { usuarioId: usuario.id, codigoHash, expiraEn: new Date(Date.now() + CODIGO_VIGENCIA_MIN * 60_000) },
    }),
    prisma.usuario.update({ where: { id: usuario.id }, data: { intentosCodigo: 0 } }),
  ]);

  const local = await configuracion.obtener();
  const texto = (c: string) =>
    [
      `Hola ${usuario.nombre},`,
      "",
      `Tu código para restablecer la contraseña es: ${c}`,
      `Vence en ${CODIGO_VIGENCIA_MIN} minutos y se puede usar una sola vez.`,
      "Si no lo pediste, ignorá este correo.",
      "",
      local.nombre,
    ].join("\n");

  await registrarYEnviar({
    tipo: "RECUPERACION",
    destinatario: usuario.email,
    asunto: "Código para restablecer tu contraseña",
    cuerpo: texto("******"), // el código nunca queda escrito en la base
    cuerpoReal: texto(codigo),
  });
  if (process.env.NODE_ENV !== "production" && process.env.MOSTRAR_CODIGO === "1") {
    console.log(`[recuperación] código para ${usuario.email}: ${codigo}`);
  }
  return { mensaje: MENSAJE_GENERICO };
}

/** P2: valida el código y define la nueva contraseña. */
export async function restablecer(datos: RestablecerInput) {
  const invalido = () => new AppError(400, "El código es incorrecto o venció. Pedí uno nuevo", { campo: "codigo" });
  const usuario = await prisma.usuario.findUnique({ where: { email: datos.email } });
  if (!usuario || !usuario.activo) throw invalido();

  // A4: demasiados códigos incorrectos → bloqueo temporal del recupero
  if (usuario.recuperacionBloqueadaHasta && usuario.recuperacionBloqueadaHasta > new Date()) {
    const min = Math.ceil((usuario.recuperacionBloqueadaHasta.getTime() - Date.now()) / 60_000);
    throw new AppError(423, `Demasiados intentos. Probá de nuevo en ${min} minuto${min === 1 ? "" : "s"}`, { minutosRestantes: min });
  }

  const vigente = await prisma.codigoRecuperacion.findFirst({
    where: { usuarioId: usuario.id, usado: false, expiraEn: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  const coincide = vigente ? await bcrypt.compare(datos.codigo, vigente.codigoHash) : false;

  if (!vigente || !coincide) {
    const intentos = usuario.intentosCodigo + 1;
    if (intentos >= CODIGO_MAX_INTENTOS) {
      await prisma.$transaction([
        prisma.usuario.update({
          where: { id: usuario.id },
          data: { intentosCodigo: 0, recuperacionBloqueadaHasta: new Date(Date.now() + CODIGO_BLOQUEO_MIN * 60_000) },
        }),
        prisma.codigoRecuperacion.updateMany({ where: { usuarioId: usuario.id, usado: false }, data: { usado: true } }),
      ]);
      throw new AppError(423, `Demasiados intentos. Probá de nuevo en ${CODIGO_BLOQUEO_MIN} minutos`, {
        minutosRestantes: CODIGO_BLOQUEO_MIN,
      });
    }
    await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosCodigo: intentos } });
    throw invalido(); // A2 / A3
  }

  const passwordHash = await bcrypt.hash(datos.password, SALT_ROUNDS);
  await prisma.$transaction([
    prisma.codigoRecuperacion.update({ where: { id: vigente.id }, data: { usado: true } }),
    prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        passwordHash,
        intentosCodigo: 0,
        intentosFallidos: 0,
        bloqueadoHasta: null,
        debeCambiarPassword: false,
        versionSesion: { increment: 1 }, // cierra las sesiones abiertas
      },
    }),
  ]);
  return { mensaje: "Contraseña actualizada. Ya podés iniciar sesión" };
}

/** A3 de CU-AUT-04 y cambio obligatorio de la contraseña temporal (CU-AUT-05). */
export async function cambiarPassword(usuarioId: number, datos: CambiarPasswordInput) {
  const u = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  const r = await validarCredenciales(u.email, datos.actual);
  if (r.motivo === "BLOQUEADA") {
    throw new AppError(423, `Cuenta bloqueada temporalmente. Probá de nuevo en ${r.minutosRestantes} minutos`);
  }
  if (!r.valido) throw new AppError(400, "La contraseña actual es incorrecta", { campo: "actual" });

  const passwordHash = await bcrypt.hash(datos.password, SALT_ROUNDS);
  const actualizado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: { passwordHash, debeCambiarPassword: false, versionSesion: { increment: 1 } },
  });
  // Se invalidan las otras sesiones y se entrega un token nuevo para esta
  return { ...(await firmar(actualizado)), usuario: await perfil(usuarioId) };
}
