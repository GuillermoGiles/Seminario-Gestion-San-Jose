-- El "Combo service completo" es solo mecánico: no incluye lavado (aceite y filtro + filtro de aire)
DELETE FROM "ComboServicio"
WHERE "comboId" IN (SELECT "id" FROM "Servicio" WHERE "nombre" = 'Combo service completo')
  AND "servicioId" IN (SELECT "id" FROM "Servicio" WHERE "esLavado");

UPDATE "Servicio"
SET "duracionMin" = 60, "descripcion" = 'Cambio de aceite y filtro + filtro de aire.'
WHERE "nombre" = 'Combo service completo' AND "duracionMin" = 90;
