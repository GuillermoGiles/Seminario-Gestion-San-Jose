import bcrypt from "bcrypt";
import type { Usuario } from "@prisma/client";
import { prisma } from "../config/prisma";
import * as configuracion from "./configuracion.service";

/**
 * CU-AUT-06 Validar Credenciales (caso de uso incluido por CU-AUT-02 y de extensión de CU-AUT-04).
 * Verifica que las credenciales coincidan con las almacenadas (hash) y que la cuenta
 * esté habilitada. Lleva el contador de intentos fallidos y el bloqueo temporal (RN-05).
 *
 * Salidas (especificación de datos): valido, motivo (OK, CREDENCIALES, BLOQUEADA,
 * DESHABILITADA) e intentosRestantes. La contraseña nunca se registra en logs.
 */
export type MotivoValidacion = "OK" | "CREDENCIALES" | "BLOQUEADA" | "DESHABILITADA";

export interface ResultadoValidacion {
  valido: boolean;
  motivo: MotivoValidacion;
  intentosRestantes?: number;
  minutosRestantes?: number;
  usuario?: Usuario;
}

// Hash de una contraseña cualquiera: se compara igual cuando la cuenta no existe,
// así el tiempo de respuesta no revela si el correo está registrado.
let hashFalso: string | null = null;
const HASH_FALSO = () => (hashFalso ??= bcrypt.hashSync("cuenta-inexistente", 10));

export async function validarCredenciales(email: string, password: string): Promise<ResultadoValidacion> {
  const config = await configuracion.obtener();
  // 1-2. Busca la cuenta y verifica que no esté bloqueada
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario) {
    await bcrypt.compare(password, HASH_FALSO());
    return { valido: false, motivo: "CREDENCIALES" }; // A1: sin diferenciar el motivo
  }

  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
    const minutosRestantes = Math.ceil((usuario.bloqueadoHasta.getTime() - Date.now()) / 60_000);
    return { valido: false, motivo: "BLOQUEADA", minutosRestantes }; // A2
  }

  // 3. Compara el hash
  const coincide = await bcrypt.compare(password, usuario.passwordHash);
  if (!coincide) {
    const intentos = usuario.intentosFallidos + 1;
    if (intentos >= config.intentosLogin) {
      // A2: al superar el límite se bloquea temporalmente
      const bloqueadoHasta = new Date(Date.now() + config.minutosBloqueo * 60_000);
      await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosFallidos: 0, bloqueadoHasta } });
      return { valido: false, motivo: "BLOQUEADA", minutosRestantes: config.minutosBloqueo };
    }
    await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosFallidos: intentos } });
    return { valido: false, motivo: "CREDENCIALES", intentosRestantes: config.intentosLogin - intentos }; // A1
  }

  // A3: cuenta deshabilitada
  if (!usuario.activo) return { valido: false, motivo: "DESHABILITADA" };

  // 4. Reinicia el contador y retorna "válido"
  if (usuario.intentosFallidos > 0 || usuario.bloqueadoHasta) {
    await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosFallidos: 0, bloqueadoHasta: null } });
  }
  return { valido: true, motivo: "OK", usuario };
}
