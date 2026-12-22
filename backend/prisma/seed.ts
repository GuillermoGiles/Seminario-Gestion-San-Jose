import "dotenv/config";
import bcrypt from "bcrypt";
import { prisma } from "../src/config/prisma";
import { CONFIG_POR_DEFECTO, HORARIOS_POR_DEFECTO } from "../src/config/negocio";
import { diaSemana, hoyAR, sumarDias, sumarMeses } from "../src/utils/fechas";

// ─────────────────────────────────────────────────────────────────────────────
// Datos de prueba del Sistema de Gestión Integral San José (Seminario Integrador).
// Idempotente para usuarios, clientes, vehículos, servicios e insumos (upsert por
// campos únicos). Los turnos e historiales se crean solo si la tabla está vacía,
// con fechas relativas a "hoy" para que la agenda y los reportes tengan datos.
// ─────────────────────────────────────────────────────────────────────────────

const usuarios = [
  { email: "admin@sanjose.test", nombre: "Marta", apellido: "Giménez", rol: "ADMIN" as const, legajo: "A001", password: "Admin1234" },
  { email: "empleado@sanjose.test", nombre: "Julián", apellido: "Pereyra", rol: "EMPLEADO" as const, legajo: "E001", password: "Empleado1234" },
  { email: "cliente@sanjose.test", nombre: "Lucía", apellido: "Fernández", rol: "CLIENTE" as const, legajo: null, password: "Cliente1234" },
];

const clientes = [
  {
    nombre: "Lucía", apellido: "Fernández", dni: "32999888", telefono: "2215551234", email: "cliente@sanjose.test", cuenta: "cliente@sanjose.test",
    vehiculos: [
      { patente: "AB123CD", marca: "Toyota", modelo: "Hilux 2.8 TDI", anio: 2021, tipo: "CAMIONETA" as const, km: 58900 },
      { patente: "AC987ZX", marca: "Ford", modelo: "Fiesta Kinetic", anio: 2018, tipo: "AUTO" as const, km: 77000 },
    ],
  },
  {
    nombre: "Blas", apellido: "Telechea", dni: "28456921", telefono: "1112345678", email: "blas@mail.test", cuenta: null,
    vehiculos: [{ patente: "FGH452", marca: "Fiat", modelo: "Duna", anio: 1998, tipo: "AUTO" as const, km: 182500 }],
  },
  {
    nombre: "Lautaro", apellido: "Diguilmi", dni: "35111222", telefono: "1198765432", email: "lautaro@mail.test", cuenta: null,
    vehiculos: [{ patente: "XTZ987", marca: "Toyota", modelo: "Corolla", anio: 2015, tipo: "AUTO" as const, km: 96300 }],
  },
  {
    nombre: "Federico", apellido: "Corbalán", dni: "40123456", telefono: "1145678901", email: "federico@mail.test", cuenta: null,
    vehiculos: [
      { patente: "EF456GH", marca: "Volkswagen", modelo: "Gol Trend", anio: 2021, tipo: "AUTO" as const, km: 41000 },
      { patente: "AD321KL", marca: "Renault", modelo: "Kangoo", anio: 2019, tipo: "UTILITARIO" as const, km: 120400 },
    ],
  },
  {
    nombre: "Sofía", apellido: "Ramírez", dni: "38555777", telefono: "2214447788", email: "sofia@mail.test", cuenta: null,
    vehiculos: [{ patente: "AE654MN", marca: "Honda", modelo: "CB 190R", anio: 2022, tipo: "MOTO" as const, km: 15200 }],
  },
];

// Insumos críticos (aceites y filtros) con el intervalo del próximo service de cada uno
const insumos = [
  { nombre: "Aceite 5W30 sintético", marca: "Shell Helix", unidad: "L" as const, stock: 48, umbral: 12, intervaloKm: 10000, intervaloMeses: 12 },
  { nombre: "Aceite 10W40 semisintético", marca: "YPF Elaion", unidad: "L" as const, stock: 30, umbral: 12, intervaloKm: 7500, intervaloMeses: 6 },
  { nombre: "Aceite 15W40 mineral", marca: "Total", unidad: "L" as const, stock: 8, umbral: 10, intervaloKm: 5000, intervaloMeses: 6 },
  { nombre: "Filtro de aceite", marca: "Fram", unidad: "UNIDAD" as const, stock: 14, umbral: 5, intervaloKm: 10000, intervaloMeses: 12 },
  { nombre: "Filtro de aire", marca: "Mann", unidad: "UNIDAD" as const, stock: 3, umbral: 4, intervaloKm: 20000, intervaloMeses: null },
  { nombre: "Shampoo para lavado", marca: "Meguiars", unidad: "L" as const, stock: 20, umbral: 5, intervaloKm: null, intervaloMeses: null },
  { nombre: "Cera líquida", marca: "Turtle Wax", unidad: "L" as const, stock: 6, umbral: 2, intervaloKm: null, intervaloMeses: null },
];

type Uso = [string, number];
const servicios: { nombre: string; descripcion: string; duracionMin: number; precio: number; insumos: Uso[] }[] = [
  { nombre: "Cambio de aceite y filtro", descripcion: "Reemplazo de aceite de motor y filtro de aceite.", duracionMin: 45, precio: 45000,
    insumos: [["Aceite 5W30 sintético", 4], ["Filtro de aceite", 1]] },
  { nombre: "Cambio de filtro de aire", descripcion: "Reemplazo del filtro de aire del motor.", duracionMin: 15, precio: 12000, insumos: [["Filtro de aire", 1]] },
  { nombre: "Lavado básico", descripcion: "Lavado exterior con espuma activa, enjuague y secado.", duracionMin: 30, precio: 8000, insumos: [["Shampoo para lavado", 0.3]] },
  { nombre: "Lavado premium", descripcion: "Lavado exterior e interior con aspirado y encerado.", duracionMin: 60, precio: 15000,
    insumos: [["Shampoo para lavado", 0.5], ["Cera líquida", 0.2]] },
  { nombre: "Alineación y balanceo", descripcion: "Alineación del tren delantero y balanceo computarizado.", duracionMin: 60, precio: 25000, insumos: [] },
];

const combos = [
  { nombre: "Combo service completo", descripcion: "Cambio de aceite y filtro + filtro de aire.", duracionMin: 60, precio: 58000,
    incluye: ["Cambio de aceite y filtro", "Cambio de filtro de aire"] },
  { nombre: "Combo lavado + aceite", descripcion: "Cambio de aceite y filtro + lavado premium.", duracionMin: 105, precio: 55000,
    incluye: ["Cambio de aceite y filtro", "Lavado premium"] },
];

async function main() {
  const hoy = hoyAR();

  // 1. Configuración general y horarios (CU-REP-05)
  await prisma.configuracion.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...CONFIG_POR_DEFECTO } });
  for (const h of HORARIOS_POR_DEFECTO) {
    await prisma.horarioAtencion.upsert({ where: { diaSemana: h.diaSemana }, update: {}, create: h });
  }

  // 2. Usuarios (contraseñas hasheadas)
  const usuarioId = new Map<string, number>();
  for (const { password, ...u } of usuarios) {
    const passwordHash = await bcrypt.hash(password, 10);
    const r = await prisma.usuario.upsert({
      where: { email: u.email },
      update: { nombre: u.nombre, apellido: u.apellido, rol: u.rol, legajo: u.legajo, passwordHash, activo: true, intentosFallidos: 0, bloqueadoHasta: null },
      create: { ...u, passwordHash },
    });
    usuarioId.set(u.email, r.id);
  }
  const adminId = usuarioId.get("admin@sanjose.test")!;
  const empleadoId = usuarioId.get("empleado@sanjose.test")!;

  // 3. Clientes y vehículos
  for (const { vehiculos, cuenta, ...c } of clientes) {
    const datos = { ...c, usuarioId: cuenta ? usuarioId.get(cuenta)! : null };
    const cliente = await prisma.cliente.upsert({ where: { dni: c.dni }, update: datos, create: datos });
    for (const v of vehiculos) {
      await prisma.vehiculo.upsert({ where: { patente: v.patente }, update: {}, create: { ...v, clienteId: cliente.id } });
    }
  }

  // 4. Insumos (el stock inicial queda como movimiento de ingreso)
  const hace60 = sumarDias(hoy, -60);
  const insumoId = new Map<string, number>();
  for (const i of insumos) {
    const existente = await prisma.insumo.findUnique({ where: { nombre_marca: { nombre: i.nombre, marca: i.marca } } });
    const r =
      existente ??
      (await prisma.insumo.create({
        data: {
          nombre: i.nombre, marca: i.marca, unidad: i.unidad, stockActual: i.stock, umbralMinimo: i.umbral,
          intervaloKm: i.intervaloKm, intervaloMeses: i.intervaloMeses,
          movimientos: {
            create: {
              tipo: "INGRESO", cantidad: i.stock, stockResultante: i.stock, observacion: "Stock inicial",
              fechaIngreso: hace60, usuarioId: adminId, fecha: new Date(`${hace60}T07:00:00-03:00`),
            },
          },
        },
      }));
    insumoId.set(i.nombre, r.id);
  }

  // 5. Servicios y combos con su historial de precios (CU-SER-03 / CU-SER-04)
  const servicioId = new Map<string, number>();
  for (const s of servicios) {
    const r =
      (await prisma.servicio.findUnique({ where: { nombre: s.nombre } })) ??
      (await prisma.servicio.create({
        data: {
          nombre: s.nombre, descripcion: s.descripcion, duracionMin: s.duracionMin, esLavado: s.nombre.startsWith("Lavado"),
          precios: {
            create: [
              { precio: Math.round(s.precio * 0.85), vigenteDesde: sumarDias(hoy, -120), usuarioId: adminId },
              { precio: s.precio, vigenteDesde: sumarDias(hoy, -30), usuarioId: adminId },
            ],
          },
          insumos: { create: s.insumos.map(([n, cantidad]) => ({ insumoId: insumoId.get(n)!, cantidad })) },
        },
      }));
    servicioId.set(s.nombre, r.id);
  }
  for (const c of combos) {
    const r =
      (await prisma.servicio.findUnique({ where: { nombre: c.nombre } })) ??
      (await prisma.servicio.create({
        data: {
          nombre: c.nombre, descripcion: c.descripcion, tipo: "COMBO", duracionMin: c.duracionMin,
          precios: {
            create: [
              { precio: Math.round(c.precio * 0.85), vigenteDesde: sumarDias(hoy, -120), usuarioId: adminId },
              { precio: c.precio, vigenteDesde: sumarDias(hoy, -30), usuarioId: adminId },
            ],
          },
          incluye: { create: c.incluye.map((n) => ({ servicioId: servicioId.get(n)! })) },
        },
      }));
    servicioId.set(c.nombre, r.id);
  }

  // 6. Turnos e historial (solo con la tabla vacía)
  if ((await prisma.turno.count()) > 0) {
    console.log("Seed: ya había turnos, no se generan de nuevo");
    return;
  }
  const vehiculos = await prisma.vehiculo.findMany({ orderBy: { id: "asc" } });
  const lista = [...servicioId.entries()];
  const abierto = (f: string) => diaSemana(f) !== 0;
  const horasSemana = ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00"];
  const horasSabado = ["08:00", "09:00", "10:00", "10:30"];
  const precioEn = async (id: number, fecha: string) =>
    (
      (await prisma.precioServicio.findFirst({ where: { servicioId: id, vigenteDesde: { lte: fecha } }, orderBy: { vigenteDesde: "desc" } })) ??
      (await prisma.precioServicio.findFirstOrThrow({ where: { servicioId: id }, orderBy: { vigenteDesde: "asc" } }))
    ).precio;

  let n = 0;
  for (let d = -60; d <= 14; d++) {
    const fecha = sumarDias(hoy, d);
    if (!abierto(fecha)) continue;
    const porDia = d === 0 ? 4 : 1 + (n % 3 === 0 ? 1 : 0);
    const horas = diaSemana(fecha) === 6 ? horasSabado : horasSemana;
    for (let k = 0; k < porDia; k++, n++) {
      const v = vehiculos[n % vehiculos.length];
      const [nombre, sid] = lista[n % lista.length];
      const s = await prisma.servicio.findUniqueOrThrow({ where: { id: sid }, include: { incluye: true } });
      const pasado = d < 0;
      const cancelado = pasado && n % 9 === 0;
      const cierre = diaSemana(fecha) === 6 ? 12 * 60 : 17 * 60;
      const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
      // Si el servicio no termina antes del cierre, se adelanta el horario
      let i = (n + k * 2) % horas.length;
      while (i > 0 && minutos(horas[i]) + s.duracionMin > cierre) i--;
      const hora = horas[i];
      // Algunos turnos futuros llevan además un lavado (un turno admite varios servicios)
      const lavado = servicioId.get("Lavado básico")!;
      const [hh, mm] = hora.split(":").map(Number);
      const entra = hh * 60 + mm + s.duracionMin + 30 <= cierre; // el lavado dura 30 min
      const extra = d > 0 && n % 4 === 0 && entra && sid !== lavado && !s.incluye.some((x) => x.servicioId === lavado)
        ? await prisma.servicio.findUniqueOrThrow({ where: { id: lavado } })
        : null;
      const items = [
        { servicioId: sid, precio: await precioEn(sid, fecha), duracionMin: s.duracionMin, orden: 0 },
        ...(extra ? [{ servicioId: extra.id, precio: await precioEn(extra.id, fecha), duracionMin: extra.duracionMin, orden: 1 }] : []),
      ];
      const turno = await prisma.turno.create({
        data: {
          fecha, hora,
          duracionMin: items.reduce((acc, i) => acc + i.duracionMin, 0),
          precio: items.reduce((acc, i) => acc + Number(i.precio), 0),
          estado: cancelado ? "CANCELADO" : pasado ? "REALIZADO" : d === 0 && k === 0 ? "EN_CURSO" : "CONFIRMADO",
          canal: n % 3 === 0 ? "TELEFONO" : "WEB",
          motivoCancelacion: cancelado ? "El cliente no puede asistir" : null,
          fechaCancelacion: cancelado ? new Date(`${fecha}T07:30:00-03:00`) : null,
          clienteId: v.clienteId, vehiculoId: v.id,
          servicios: { create: items },
        },
      });
      if (!pasado || cancelado) continue;

      // Registro técnico (CU-SER-01) con descuento de insumos (CU-SER-05)
      const componentes = s.tipo === "COMBO" ? s.incluye.map((x) => x.servicioId) : [sid];
      const usos = await prisma.servicioInsumo.findMany({ where: { servicioId: { in: componentes } }, include: { insumo: true } });
      const km = v.km + d * 25; // d es negativo: cuanto más viejo el servicio, menos km
      const kms = usos.map((u) => u.insumo.intervaloKm).filter((x): x is number => x !== null);
      const meses = usos.map((u) => u.insumo.intervaloMeses).filter((x): x is number => x !== null);
      const detalle = await prisma.detalleServicio.create({
        data: {
          fechaRealizacion: fecha, kmAlMomento: km, total: turno.precio,
          kmProximoService: kms.length ? km + Math.min(...kms) : null,
          fechaProximoService: meses.length ? sumarMeses(fecha, Math.min(...meses)) : null,
          vehiculoId: v.id, empleadoId: n % 2 ? empleadoId : adminId, turnoId: turno.id,
          observaciones: n % 4 === 0 ? `Se realizó ${nombre.toLowerCase()} sin novedades.` : null,
          items: { create: { servicioId: sid, precio: turno.precio } },
        },
      });
      for (const u of usos) {
        const ins = await prisma.insumo.update({ where: { id: u.insumoId }, data: { stockActual: { decrement: u.cantidad } } });
        await prisma.movimientoStock.create({
          data: {
            insumoId: u.insumoId, tipo: "EGRESO", cantidad: u.cantidad.negated(), stockResultante: ins.stockActual,
            detalleId: detalle.id, usuarioId: detalle.empleadoId, fecha: new Date(`${fecha}T${hora}:00-03:00`),
          },
        });
        await prisma.detalleInsumo.create({ data: { detalleId: detalle.id, insumoId: u.insumoId, cantidad: u.cantidad } });
      }
      if (kms.length || meses.length) {
        await prisma.vehiculo.update({
          where: { id: v.id },
          data: { kmProximoService: detalle.kmProximoService, fechaProximoService: detalle.fechaProximoService },
        });
      }
    }
  }

  // Reposición de stock (CU-SER-07). Se dejan dos insumos bajo el umbral para la demo.
  const hace10 = sumarDias(hoy, -10);
  for (const i of await prisma.insumo.findMany()) {
    if (["Aceite 15W40 mineral", "Filtro de aire"].includes(i.nombre)) continue;
    if (Number(i.stockActual) >= Number(i.umbralMinimo) * 2) continue;
    const cantidad = Math.ceil(Number(i.umbralMinimo) * 3 - Number(i.stockActual));
    const r = await prisma.insumo.update({ where: { id: i.id }, data: { stockActual: { increment: cantidad } } });
    await prisma.movimientoStock.create({
      data: {
        insumoId: i.id, tipo: "INGRESO", cantidad, stockResultante: r.stockActual, proveedor: "Distribuidora La Plata",
        remito: "R-0001-000123", costoUnitario: 9000, fechaIngreso: hace10, usuarioId: adminId, fecha: new Date(`${hace10}T07:00:00-03:00`),
      },
    });
  }

  // Un feriado bloqueado más adelante (CU-AGE-06)
  const feriado = Array.from({ length: 30 }, (_, i) => sumarDias(hoy, 20 + i)).find(abierto)!;
  await prisma.bloqueo.create({ data: { fechaDesde: feriado, fechaHasta: feriado, motivo: "FERIADO", descripcion: "Feriado nacional" } });

  console.log(`Seed: ${await prisma.turno.count()} turnos, ${await prisma.detalleServicio.count()} servicios realizados`);
}

main()
  .then(() => console.log("Seed completo"))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
