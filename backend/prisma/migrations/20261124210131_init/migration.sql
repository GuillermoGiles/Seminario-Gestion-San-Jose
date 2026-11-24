-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'EMPLEADO', 'CLIENTE');

-- CreateEnum
CREATE TYPE "EstadoTurno" AS ENUM ('CONFIRMADO', 'EN_CURSO', 'REALIZADO', 'CANCELADO', 'A_REPROGRAMAR');

-- CreateEnum
CREATE TYPE "CanalTurno" AS ENUM ('WEB', 'TELEFONO', 'PRESENCIAL');

-- CreateEnum
CREATE TYPE "TipoVehiculo" AS ENUM ('AUTO', 'CAMIONETA', 'UTILITARIO', 'MOTO', 'OTRO');

-- CreateEnum
CREATE TYPE "MotivoBajaVehiculo" AS ENUM ('VENDIDO', 'BAJA_DEFINITIVA', 'ERROR_DE_CARGA', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoServicio" AS ENUM ('SERVICIO', 'COMBO');

-- CreateEnum
CREATE TYPE "UnidadInsumo" AS ENUM ('L', 'UNIDAD', 'KG');

-- CreateEnum
CREATE TYPE "TipoMovimiento" AS ENUM ('INGRESO', 'EGRESO', 'AJUSTE');

-- CreateEnum
CREATE TYPE "MotivoAjuste" AS ENUM ('INVENTARIO_FISICO', 'MERMA', 'CORRECCION');

-- CreateEnum
CREATE TYPE "MotivoBloqueo" AS ENUM ('FERIADO', 'MANTENIMIENTO', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoNotificacion" AS ENUM ('CONFIRMADO', 'REPROGRAMADO', 'CANCELADO', 'A_REPROGRAMAR', 'RECORDATORIO', 'RECUPERACION');

-- CreateEnum
CREATE TYPE "ResultadoEnvio" AS ENUM ('PENDIENTE', 'ENVIADO', 'ERROR', 'OMITIDO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'CLIENTE',
    "legajo" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT false,
    "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueadoHasta" TIMESTAMP(3),
    "intentosCodigo" INTEGER NOT NULL DEFAULT 0,
    "recuperacionBloqueadaHasta" TIMESTAMP(3),
    "versionSesion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodigoRecuperacion" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "usado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodigoRecuperacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "dni" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" INTEGER,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehiculo" (
    "id" SERIAL NOT NULL,
    "patente" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "tipo" "TipoVehiculo" NOT NULL,
    "km" INTEGER NOT NULL DEFAULT 0,
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "motivoBaja" "MotivoBajaVehiculo",
    "observacionBaja" TEXT,
    "fechaBaja" TIMESTAMP(3),
    "kmProximoService" INTEGER,
    "fechaProximoService" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clienteId" INTEGER NOT NULL,

    CONSTRAINT "Vehiculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Turno" (
    "id" SERIAL NOT NULL,
    "fecha" TEXT NOT NULL,
    "hora" TEXT NOT NULL,
    "duracionMin" INTEGER NOT NULL,
    "estado" "EstadoTurno" NOT NULL DEFAULT 'CONFIRMADO',
    "precio" DECIMAL(10,2) NOT NULL,
    "canal" "CanalTurno" NOT NULL DEFAULT 'WEB',
    "observaciones" TEXT,
    "motivoCancelacion" TEXT,
    "fechaCancelacion" TIMESTAMP(3),
    "reprogramado" BOOLEAN NOT NULL DEFAULT false,
    "recordatorioEnviado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clienteId" INTEGER NOT NULL,
    "vehiculoId" INTEGER NOT NULL,
    "servicioId" INTEGER NOT NULL,

    CONSTRAINT "Turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bloqueo" (
    "id" SERIAL NOT NULL,
    "fechaDesde" TEXT NOT NULL,
    "fechaHasta" TEXT NOT NULL,
    "horaDesde" TEXT,
    "horaHasta" TEXT,
    "motivo" "MotivoBloqueo" NOT NULL,
    "descripcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bloqueo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" SERIAL NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL,
    "destinatario" TEXT,
    "asunto" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "resultado" "ResultadoEnvio" NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "proximoIntento" TIMESTAMP(3),
    "observacion" TEXT,
    "fechaEnvio" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "turnoId" INTEGER,

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Servicio" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "tipo" "TipoServicio" NOT NULL DEFAULT 'SERVICIO',
    "duracionMin" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Servicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrecioServicio" (
    "id" SERIAL NOT NULL,
    "servicioId" INTEGER NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "vigenteDesde" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" INTEGER,

    CONSTRAINT "PrecioServicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComboServicio" (
    "comboId" INTEGER NOT NULL,
    "servicioId" INTEGER NOT NULL,

    CONSTRAINT "ComboServicio_pkey" PRIMARY KEY ("comboId","servicioId")
);

-- CreateTable
CREATE TABLE "ServicioInsumo" (
    "servicioId" INTEGER NOT NULL,
    "insumoId" INTEGER NOT NULL,
    "cantidad" DECIMAL(8,2) NOT NULL,

    CONSTRAINT "ServicioInsumo_pkey" PRIMARY KEY ("servicioId","insumoId")
);

-- CreateTable
CREATE TABLE "DetalleServicio" (
    "id" SERIAL NOT NULL,
    "fechaRealizacion" TEXT NOT NULL,
    "kmAlMomento" INTEGER NOT NULL,
    "observaciones" TEXT,
    "total" DECIMAL(10,2) NOT NULL,
    "kmProximoService" INTEGER,
    "fechaProximoService" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vehiculoId" INTEGER NOT NULL,
    "empleadoId" INTEGER NOT NULL,
    "turnoId" INTEGER,

    CONSTRAINT "DetalleServicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DetalleServicioItem" (
    "detalleId" INTEGER NOT NULL,
    "servicioId" INTEGER NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "DetalleServicioItem_pkey" PRIMARY KEY ("detalleId","servicioId")
);

-- CreateTable
CREATE TABLE "DetalleInsumo" (
    "detalleId" INTEGER NOT NULL,
    "insumoId" INTEGER NOT NULL,
    "cantidad" DECIMAL(8,2) NOT NULL,
    "pendienteRegularizacion" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DetalleInsumo_pkey" PRIMARY KEY ("detalleId","insumoId")
);

-- CreateTable
CREATE TABLE "Insumo" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "marca" TEXT NOT NULL DEFAULT '',
    "unidad" "UnidadInsumo" NOT NULL,
    "stockActual" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "umbralMinimo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "intervaloKm" INTEGER,
    "intervaloMeses" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Insumo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoStock" (
    "id" SERIAL NOT NULL,
    "tipo" "TipoMovimiento" NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL,
    "stockResultante" DECIMAL(10,2) NOT NULL,
    "motivoAjuste" "MotivoAjuste",
    "observacion" TEXT,
    "proveedor" TEXT,
    "remito" TEXT,
    "costoUnitario" DECIMAL(10,2),
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaIngreso" TEXT,
    "insumoId" INTEGER NOT NULL,
    "detalleId" INTEGER,
    "usuarioId" INTEGER,

    CONSTRAINT "MovimientoStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Configuracion" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "emailContacto" TEXT,
    "capacidad" INTEGER NOT NULL DEFAULT 2,
    "intervaloMin" INTEGER NOT NULL DEFAULT 30,
    "anticipacionMaxDias" INTEGER NOT NULL DEFAULT 60,
    "anticipacionMinCancelHoras" INTEGER NOT NULL DEFAULT 48,
    "inactividadMin" INTEGER NOT NULL DEFAULT 30,
    "intentosLogin" INTEGER NOT NULL DEFAULT 5,
    "minutosBloqueo" INTEGER NOT NULL DEFAULT 15,

    CONSTRAINT "Configuracion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HorarioAtencion" (
    "diaSemana" INTEGER NOT NULL,
    "abre" TEXT,
    "cierra" TEXT,
    "cerrado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "HorarioAtencion_pkey" PRIMARY KEY ("diaSemana")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_legajo_key" ON "Usuario"("legajo");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_dni_key" ON "Cliente"("dni");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_usuarioId_key" ON "Cliente"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Vehiculo_patente_key" ON "Vehiculo"("patente");

-- CreateIndex
CREATE INDEX "Turno_fecha_idx" ON "Turno"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "Servicio_nombre_key" ON "Servicio"("nombre");

-- CreateIndex
CREATE INDEX "PrecioServicio_servicioId_vigenteDesde_idx" ON "PrecioServicio"("servicioId", "vigenteDesde");

-- CreateIndex
CREATE UNIQUE INDEX "DetalleServicio_turnoId_key" ON "DetalleServicio"("turnoId");

-- CreateIndex
CREATE UNIQUE INDEX "Insumo_nombre_marca_key" ON "Insumo"("nombre", "marca");

-- CreateIndex
CREATE INDEX "MovimientoStock_insumoId_fecha_idx" ON "MovimientoStock"("insumoId", "fecha");

-- AddForeignKey
ALTER TABLE "CodigoRecuperacion" ADD CONSTRAINT "CodigoRecuperacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cliente" ADD CONSTRAINT "Cliente_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehiculo" ADD CONSTRAINT "Vehiculo_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "Vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacion" ADD CONSTRAINT "Notificacion_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Turno"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrecioServicio" ADD CONSTRAINT "PrecioServicio_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrecioServicio" ADD CONSTRAINT "PrecioServicio_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboServicio" ADD CONSTRAINT "ComboServicio_comboId_fkey" FOREIGN KEY ("comboId") REFERENCES "Servicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboServicio" ADD CONSTRAINT "ComboServicio_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServicioInsumo" ADD CONSTRAINT "ServicioInsumo_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServicioInsumo" ADD CONSTRAINT "ServicioInsumo_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "Insumo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleServicio" ADD CONSTRAINT "DetalleServicio_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "Vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleServicio" ADD CONSTRAINT "DetalleServicio_empleadoId_fkey" FOREIGN KEY ("empleadoId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleServicio" ADD CONSTRAINT "DetalleServicio_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Turno"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleServicioItem" ADD CONSTRAINT "DetalleServicioItem_detalleId_fkey" FOREIGN KEY ("detalleId") REFERENCES "DetalleServicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleServicioItem" ADD CONSTRAINT "DetalleServicioItem_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleInsumo" ADD CONSTRAINT "DetalleInsumo_detalleId_fkey" FOREIGN KEY ("detalleId") REFERENCES "DetalleServicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetalleInsumo" ADD CONSTRAINT "DetalleInsumo_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "Insumo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "Insumo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_detalleId_fkey" FOREIGN KEY ("detalleId") REFERENCES "DetalleServicio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
