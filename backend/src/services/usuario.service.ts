import bcrypt from "bcrypt";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { SALT_ROUNDS } from "../config/env";
import { AppError } from "../errors/AppError";
import type { UsuarioCreate, UsuarioFiltro, UsuarioUpdate } from "../validations/usuario.validation";

// ─────────────────────────────────────────────────────────────────────────────
// CU-AUT-05 Gestionar Usuarios (Administrador)
//   Alta con contraseña temporal (debe cambiarla en el primer ingreso), modificación,
//   habilitar/deshabilitar y baja. No puede deshabilitarse ni borrarse a sí mismo
//   ni dejar el sistema sin administradores activos.
// ─────────────────────────────────────────────────────────────────────────────

// Nunca se devuelve passwordHash ni los contadores internos
const selectPublico = {
  id: true,
  nombre: true,
  apellido: true,
  email: true,
  rol: true,
  legajo: true,
  activo: true,
  debeCambiarPassword: true,
  bloqueadoHasta: true,
  createdAt: true,
} satisfies Prisma.UsuarioSelect;

export async function findAll(f: UsuarioFiltro) {
  const where: Prisma.UsuarioWhereInput = {
    rol: f.rol,
    activo: f.estado ? f.estado === "activo" : undefined,
  };
  if (f.texto) {
    where.OR = [
      { nombre: { contains: f.texto, mode: "insensitive" } },
      { apellido: { contains: f.texto, mode: "insensitive" } },
      { email: { contains: f.texto, mode: "insensitive" } },
      { legajo: { contains: f.texto, mode: "insensitive" } },
    ];
  }
  return prisma.usuario.findMany({ where, select: selectPublico, orderBy: [{ apellido: "asc" }, { nombre: "asc" }] });
}

export async function findById(id: number) {
  const u = await prisma.usuario.findUnique({ where: { id }, select: selectPublico });
  if (!u) throw new AppError(404, "Usuario no encontrado");
  return u;
}

async function verificarUnicos(datos: { email?: string; legajo?: string | null }, excluirId?: number) {
  if (datos.email) {
    const e = await prisma.usuario.findUnique({ where: { email: datos.email } });
    if (e && e.id !== excluirId) throw new AppError(409, "Ya existe un usuario con ese correo electrónico", { campo: "email" });
  }
  if (datos.legajo) {
    const l = await prisma.usuario.findUnique({ where: { legajo: datos.legajo } });
    if (l && l.id !== excluirId) throw new AppError(409, "Ya existe un usuario con ese legajo", { campo: "legajo" });
  }
}

export async function create(datos: UsuarioCreate) {
  await verificarUnicos(datos);
  return prisma.usuario.create({
    data: {
      nombre: datos.nombre,
      apellido: datos.apellido,
      email: datos.email,
      rol: datos.rol,
      legajo: datos.rol === "CLIENTE" ? null : (datos.legajo ?? null),
      passwordHash: await bcrypt.hash(datos.password, SALT_ROUNDS),
      debeCambiarPassword: true, // contraseña temporal: se exige cambiarla en el primer ingreso
      activo: datos.activo,
    },
    select: selectPublico,
  });
}

async function adminsActivosSin(id: number) {
  return prisma.usuario.count({ where: { rol: "ADMIN", activo: true, id: { not: id } } });
}

export async function update(id: number, datos: UsuarioUpdate, adminId: number) {
  const actual = await findById(id);
  if (actual.rol === "ADMIN" && datos.rol !== "ADMIN") {
    if (id === adminId) throw new AppError(400, "No podés quitarte el rol de administrador a vos mismo");
    if ((await adminsActivosSin(id)) === 0) throw new AppError(400, "Tiene que quedar al menos un administrador activo");
  }
  if (actual.rol === "CLIENTE" && datos.rol !== "CLIENTE") {
    const ficha = await prisma.cliente.findUnique({ where: { usuarioId: id } });
    if (ficha) throw new AppError(400, "La cuenta está vinculada a una ficha de cliente: no se puede cambiar el rol");
  }
  await verificarUnicos({ legajo: datos.legajo }, id);
  if (datos.activo !== undefined && datos.activo !== actual.activo) await cambiarEstado(id, datos.activo, adminId);
  return prisma.usuario.update({
    where: { id },
    data: {
      nombre: datos.nombre,
      apellido: datos.apellido,
      rol: datos.rol,
      legajo: datos.rol === "CLIENTE" ? null : (datos.legajo ?? null),
      versionSesion: datos.rol !== actual.rol ? { increment: 1 } : undefined, // cambio de rol → nueva sesión
    },
    select: selectPublico,
  });
}

/** Habilitar / deshabilitar. Deshabilitar cierra las sesiones abiertas. */
export async function cambiarEstado(id: number, activo: boolean, adminId: number) {
  const actual = await findById(id);
  if (!activo) {
    if (id === adminId) throw new AppError(400, "No podés deshabilitar tu propia cuenta");
    if (actual.rol === "ADMIN" && (await adminsActivosSin(id)) === 0) {
      throw new AppError(400, "Tiene que quedar al menos un administrador activo");
    }
  }
  return prisma.usuario.update({
    where: { id },
    data: activo
      ? { activo: true, intentosFallidos: 0, bloqueadoHasta: null }
      : { activo: false, versionSesion: { increment: 1 } },
    select: selectPublico,
  });
}

/** Baja física solo si no tiene historial; si lo tiene se ofrece deshabilitar (RN-03). */
export async function remove(id: number, adminId: number) {
  if (id === adminId) throw new AppError(400, "No podés borrar tu propio usuario");
  const u = await prisma.usuario.findUnique({
    where: { id },
    include: {
      cliente: { include: { _count: { select: { turnos: true, vehiculos: true } } } },
      _count: { select: { servicios: true, movimientos: true, precios: true } },
    },
  });
  if (!u) throw new AppError(404, "Usuario no encontrado");
  if (u.rol === "ADMIN" && u.activo && (await adminsActivosSin(id)) === 0) {
    throw new AppError(400, "Tiene que quedar al menos un administrador activo");
  }
  // A1: turnos o servicios asociados (como cliente o como empleado que los registró)
  const comoCliente = u.cliente ? u.cliente._count.turnos + u.cliente._count.vehiculos : 0;
  const tieneHistorial = comoCliente + u._count.servicios + u._count.movimientos + u._count.precios > 0;
  if (tieneHistorial) {
    throw new AppError(409, "El usuario tiene historial registrado y no se puede eliminar. Podés deshabilitarlo", {
      codigo: "TIENE_HISTORIAL",
    });
  }
  await prisma.$transaction([
    prisma.codigoRecuperacion.deleteMany({ where: { usuarioId: id } }),
    prisma.usuario.delete({ where: { id } }),
  ]);
}
