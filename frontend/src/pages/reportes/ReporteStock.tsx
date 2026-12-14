import { useState } from 'react';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { FiDownload, FiFileText, FiSearch } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo, EtiquetaAlerta } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch, descargar } from '../../services/api';
import { decimal, hoyAR, mensajeDeError, numeroSegunUnidad, TEXTO_UNIDAD, validarRango } from '../../utils/formato';
import { exportarPDF } from '../../utils/pdf';
import type { Insumo, Unidad } from '../../types';

interface Fila {
  id: number;
  insumo: string;
  marca: string;
  unidad: Unidad;
  stockInicial: number;
  ingresos: number;
  consumo: number;
  ajustes: number;
  stockActual: number;
  umbral: number;
  estado: 'OK' | 'BAJO_UMBRAL';
  pendienteRegularizacion: boolean;
}
interface Reporte {
  desde: string;
  hasta: string;
  filas: Fila[];
  totales: { stockInicial: number; ingresos: number; consumo: number; ajustes: number; stockActual: number };
  criticos: number;
}

/** CU-REP-03 Generar Reporte de Stock: movimientos del período por insumo (CSV y PDF). */
export function ReporteStock() {
  const [desde, setDesde] = useState(`${hoyAR().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(hoyAR());
  const [insumoId, setInsumoId] = useState('');
  const [soloBajo, setSoloBajo] = useState(false);
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const insumos = useFetch<Insumo[]>('/insumos');

  const query = () => {
    const p = new URLSearchParams({ desde, hasta });
    if (insumoId) p.set('insumoId', insumoId);
    if (soloBajo) p.set('soloBajoUmbral', 'true');
    return p;
  };

  const generar = async () => {
    const e = validarRango(desde, hasta);
    if (e) return setError(e);
    setError(null);
    setCargando(true);
    try {
      setReporte(await apiFetch<Reporte>(`/reportes/stock?${query()}`));
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setCargando(false);
    }
  };

  const csv = async () => {
    try {
      const p = query();
      p.set('formato', 'csv');
      await descargar(`/reportes/stock?${p}`, `stock_${desde}_${hasta}.csv`);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const pdf = () => {
    if (!reporte) return;
    const t = reporte.totales;
    exportarPDF({
      titulo: 'Reporte de stock de insumos',
      desde: reporte.desde,
      hasta: reporte.hasta,
      columnas: ['Insumo', 'Unidad', 'Stock inicial', 'Ingresos', 'Consumo', 'Ajustes', 'Stock actual', 'Umbral', 'Estado'],
      filas: reporte.filas.map((f) => [`${f.insumo} ${f.marca}`.trim(), TEXTO_UNIDAD[f.unidad], ...[f.stockInicial, f.ingresos, f.consumo, f.ajustes, f.stockActual, f.umbral].map((v) => numeroSegunUnidad(v, f.unidad)), f.estado === 'BAJO_UMBRAL' ? 'Bajo umbral' : 'OK']),
      totales: ['Totales', '', decimal(t.stockInicial), decimal(t.ingresos), decimal(t.consumo), decimal(t.ajustes), decimal(t.stockActual), '', `${reporte.criticos} crítico(s)`],
      archivo: `stock_${reporte.desde}_${reporte.hasta}.pdf`,
      horizontal: true,
    });
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="REPORTES"
        titulo="Reporte de stock"
        texto="Stock inicial, ingresos, consumo y ajustes de cada insumo en el período."
        acciones={reporte && reporte.filas.length > 0 && (
          <>
            <button type="button" className="btn-sgi-outline" onClick={csv}><FiDownload /> CSV</button>
            <button type="button" className="btn-sgi-outline" onClick={pdf}><FiFileText /> PDF</button>
          </>
        )}
      />
      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <Row className="g-3 align-items-end">
            <Col sm={6} md={3}><Form.Label htmlFor="rs-desde">Desde <span className="obligatorio">*</span></Form.Label><Form.Control id="rs-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Col>
            <Col sm={6} md={3}><Form.Label htmlFor="rs-hasta">Hasta <span className="obligatorio">*</span></Form.Label><Form.Control id="rs-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Col>
            <Col md={3}>
              <Form.Label htmlFor="rs-insumo">Insumo</Form.Label>
              <Form.Select id="rs-insumo" value={insumoId} onChange={(e) => setInsumoId(e.target.value)}>
                <option value="">Todos</option>
                {(insumos.data ?? []).map((i) => <option key={i.id} value={i.id}>{i.nombre} {i.marca}</option>)}
              </Form.Select>
            </Col>
            <Col md={3}><BotonCarga type="button" className="btn-sgi w-100" cargando={cargando} onClick={generar}><FiSearch /> Generar</BotonCarga></Col>
            <Col xs={12}><Form.Check type="switch" id="rs-bajo" label="Solo insumos bajo el umbral mínimo" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} /></Col>
          </Row>
          {error && <div className="campo-error mt-2">{error}</div>}
        </div>
      </div>

      {cargando && <Cargando texto="Generando reporte..." />}
      {reporte && !cargando && (
        reporte.filas.length === 0 ? <Alert variant="info">Sin datos para el período seleccionado.</Alert> : (
          <div className="card-sgi">
            {reporte.criticos > 0 && <div className="p-3 pb-0"><EtiquetaAlerta>{reporte.criticos} insumo(s) bajo el umbral mínimo</EtiquetaAlerta></div>}
            <Grilla
              titulo="Reporte de stock"
              filas={reporte.filas}
              clave={(f) => f.id}
              porPagina={20}
              claseFila={(f) => (f.estado === 'BAJO_UMBRAL' ? 'fila-aviso' : undefined)}
              columnas={[
                { titulo: 'Insumo', celda: (f) => <><strong>{f.insumo}</strong> <span className="text-muted small">{f.marca}</span></>, orden: (f) => f.insumo },
                { titulo: 'Unidad', celda: (f) => TEXTO_UNIDAD[f.unidad] },
                { titulo: 'Stock inicial', className: 'text-end', celda: (f) => numeroSegunUnidad(f.stockInicial, f.unidad), orden: (f) => f.stockInicial },
                { titulo: 'Ingresos', className: 'text-end', celda: (f) => numeroSegunUnidad(f.ingresos, f.unidad), orden: (f) => f.ingresos },
                { titulo: 'Consumo', className: 'text-end', celda: (f) => numeroSegunUnidad(f.consumo, f.unidad), orden: (f) => f.consumo },
                { titulo: 'Ajustes', className: 'text-end', celda: (f) => numeroSegunUnidad(f.ajustes, f.unidad), orden: (f) => f.ajustes },
                { titulo: 'Stock actual', className: 'text-end', celda: (f) => <strong>{numeroSegunUnidad(f.stockActual, f.unidad)}</strong>, orden: (f) => f.stockActual },
                { titulo: 'Umbral', className: 'text-end', celda: (f) => numeroSegunUnidad(f.umbral, f.unidad) },
                { titulo: 'Estado', celda: (f) => (f.estado === 'BAJO_UMBRAL' ? <EtiquetaAlerta>Bajo umbral</EtiquetaAlerta> : <EtiquetaActivo activo textos={['OK', '']} />), orden: (f) => f.estado },
              ]}
              pie={
                <tr>
                  <td colSpan={2}>Totales</td>
                  <td className="text-end">{decimal(reporte.totales.stockInicial)}</td>
                  <td className="text-end">{decimal(reporte.totales.ingresos)}</td>
                  <td className="text-end">{decimal(reporte.totales.consumo)}</td>
                  <td className="text-end">{decimal(reporte.totales.ajustes)}</td>
                  <td className="text-end">{decimal(reporte.totales.stockActual)}</td>
                  <td colSpan={2} />
                </tr>
              }
            />
          </div>
        )
      )}
    </div>
  );
}
