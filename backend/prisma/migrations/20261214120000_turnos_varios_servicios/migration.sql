-- Turnos con uno o más servicios (TurnoServicio), parámetros de seguridad fijos en el
-- código y recuperación de contraseña por enlace.

-- 1) Tabla de servicios por turno
CREATE TABLE "TurnoServicio" (
    "turnoId" INTEGER NOT NULL,
    "servicioId" INTEGER NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "duracionMin" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TurnoServicio_pkey" PRIMARY KEY ("turnoId","servicioId")
);

CREATE INDEX "TurnoServicio_servicioId_idx" ON "TurnoServicio"("servicioId");

ALTER TABLE "TurnoServicio" ADD CONSTRAINT "TurnoServicio_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Turno"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TurnoServicio" ADD CONSTRAINT "TurnoServicio_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2) Los turnos existentes pasan a tener su único servicio en la tabla nueva
INSERT INTO "TurnoServicio" ("turnoId", "servicioId", "precio", "duracionMin", "orden")
SELECT "id", "servicioId", "precio", "duracionMin", 0 FROM "Turno";

ALTER TABLE "Turno" DROP CONSTRAINT "Turno_servicioId_fkey";
ALTER TABLE "Turno" DROP COLUMN "servicioId";

-- 3) Seguridad (RN-05, RN-07): pasa a constantes del código
ALTER TABLE "Configuracion" DROP COLUMN "inactividadMin",
DROP COLUMN "intentosLogin",
DROP COLUMN "minutosBloqueo";

-- 4) Recuperación por enlace: los códigos pendientes se descartan
DELETE FROM "CodigoRecuperacion";
ALTER TABLE "CodigoRecuperacion" DROP COLUMN "codigoHash",
ADD COLUMN "tokenHash" TEXT NOT NULL;
CREATE UNIQUE INDEX "CodigoRecuperacion_tokenHash_key" ON "CodigoRecuperacion"("tokenHash");

ALTER TABLE "Usuario" DROP COLUMN "intentosCodigo",
DROP COLUMN "recuperacionBloqueadaHasta";
