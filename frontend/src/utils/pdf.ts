import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fecha } from './formato';

/**
 * Exportación a PDF de los reportes (CU-REP-01 / CU-REP-03): encabezado con el nombre del
 * local, el período, la tabla y una fila de totales.
 */
export function exportarPDF(opciones: {
  titulo: string;
  desde: string;
  hasta: string;
  columnas: string[];
  filas: (string | number)[][];
  totales?: (string | number)[];
  resumen?: string[];
  archivo: string;
  horizontal?: boolean;
}) {
  const doc = new jsPDF({ orientation: opciones.horizontal ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text('Lavadero y Lubricentro San José', 14, 16);
  doc.setFontSize(12);
  doc.text(opciones.titulo, 14, 24);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Período: ${fecha(opciones.desde)} al ${fecha(opciones.hasta)} · Generado: ${new Date().toLocaleString('es-AR')}`, 14, 30);
  let y = 36;
  for (const linea of opciones.resumen ?? []) {
    doc.text(linea, 14, y);
    y += 5;
  }
  doc.setTextColor(0);
  autoTable(doc, {
    startY: y + 2,
    head: [opciones.columnas],
    body: opciones.filas.map((f) => f.map(String)),
    foot: opciones.totales ? [opciones.totales.map(String)] : undefined,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [46, 37, 32] },
    footStyles: { fillColor: [244, 238, 230], textColor: 20, fontStyle: 'bold' },
  });
  doc.save(opciones.archivo);
}
