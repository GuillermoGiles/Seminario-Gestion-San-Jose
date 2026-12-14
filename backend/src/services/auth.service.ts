import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { Usuario } from "@prisma/client";
import { prisma } from "../config/prisma";
import { JWT_SECRET, SALT_ROUNDS, URL_FRONTEND } from "../config/env";
import { ENLACE_RECUPERACION_ESPERA_SEG, ENLACE_RECUPERACION_VIGENCIA_MIN, SEGURIDAD } from "../config/negocio";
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
  const { inactividadMin } = SEGURIDAD;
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

// ── CU-AUT-04 Recuperar Contraseña (enlace por correo) ───────────────────────
const MENSAJE_GENERICO = "Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña. Revisá tu casilla (y la carpeta de spam)";

/** El token viaja solo en el correo; en la base queda su SHA-256 (no se puede reconstruir). */
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/**
 * P1: genera un enlace de un solo uso que vence a los 30 minutos (RN-06) y lo envía por correo.
 * A1: si el correo no está registrado o la cuenta está deshabilitada responde lo mismo, para no
 * revelar qué correos existen.
 */
export async function solicitarEnlace(email: string) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.activo) return { mensaje: MENSAJE_GENERICO };

  // Un pedido por minuto como máximo: evita que alguien llene la casilla de otra persona
  const reciente = await prisma.codigoRecuperacion.findFirst({
    where: { usuarioId: usuario.id, createdAt: { gt: new Date(Date.now() - ENLACE_RECUPERACION_ESPERA_SEG * 1000) } },
  });
  if (reciente) return { mensaje: MENSAJE_GENERICO };

  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.$transaction([
    // Un enlace nuevo invalida los anteriores
    prisma.codigoRecuperacion.updateMany({ where: { usuarioId: usuario.id, usado: false }, data: { usado: true } }),
    prisma.codigoRecuperacion.create({
      data: { usuarioId: usuario.id, tokenHash: hashToken(token), expiraEn: new Date(Date.now() + ENLACE_RECUPERACION_VIGENCIA_MIN * 60_000) },
    }),
  ]);

  const local = await configuracion.obtener();
  const texto = (enlace: string) =>
    [
      `Hola ${usuario.nombre},`,
      "",
      "Recibimos un pedido para restablecer la contraseña de tu cuenta.",
      "Para crear una nueva, abrí este enlace:",
      "",
      enlace,
      "",
      `El enlace vence en ${ENLACE_RECUPERACION_VIGENCIA_MIN} minutos y se puede usar una sola vez.`,
      "Si no lo pediste, ignorá este correo: tu contraseña actual sigue funcionando.",
      "",
      local.nombre,
    ].join("\n");
  const enlace = `${URL_FRONTEND}/restablecer?token=${token}`;

  await registrarYEnviar({
    tipo: "RECUPERACION",
    destinatario: usuario.email,
    asunto: "Restablecé tu contraseña",
    cuerpo: texto(`${URL_FRONTEND}/restablecer?token=********`), // el enlace real nunca queda escrito en la base
    cuerpoReal: texto(enlace),
  });
  if (process.env.NODE_ENV !== "production" && process.env.MOSTRAR_CODIGO === "1") {
    console.log(`[recuperación] enlace para ${usuario.email}: ${enlace}`);
  }
  return { mensaje: MENSAJE_GENERICO };
}

async function enlaceVigente(token: string) {
  const registro = await prisma.codigoRecuperacion.findUnique({ where: { tokenHash: hashToken(token) }, include: { usuario: true } });
  if (!registro || registro.usado || registro.expiraEn <= new Date() || !registro.usuario.activo) {
    throw new AppError(400, "El enlace no es válido o ya venció. Pedí uno nuevo", { codigo: "ENLACE_INVALIDO" });
  }
  return registro;
}

/** Antes de mostrar el formulario: confirma que el enlace sigue vigente. */
export async function validarEnlace(token: string) {
  const r = await enlaceVigente(token);
  return { valido: true, email: r.usuario.email };
}

/** P2: con el enlace vigente define la nueva contraseña y cierra las sesiones abiertas. */
export async function restablecer(datos: RestablecerInput) {
  const registro = await enlaceVigente(datos.token);
  const passwordHash = await bcrypt.hash(datos.password, SALT_ROUNDS);
  await prisma.$transaction([
    prisma.codigoRecuperacion.update({ where: { id: registro.id }, data: { usado: true } }),
    prisma.usuario.update({
      where: { id: registro.usuarioId },
      data: {
        passwordHash,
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
