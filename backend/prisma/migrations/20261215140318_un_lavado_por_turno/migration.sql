-- Marca qué servicios son lavados: un turno admite uno solo (también contando los de un combo)
ALTER TABLE "Servicio" ADD COLUMN "esLavado" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Servicio" SET "esLavado" = true WHERE "tipo" = 'SERVICIO' AND "nombre" ILIKE 'lavado%';
