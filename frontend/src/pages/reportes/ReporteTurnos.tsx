import { useState } from 'react';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { FiDownload, FiFileText, FiSearch } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando } from '../../components/Estado';
import { BotonCarga, EstadoTurnoBadge, Kpi, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch, descargar } from '../../services/api';
import { fecha, hoyAR, mensajeDeError, pesos, sumarDias, TEXTO_ESTADO, validarRango } from '../../utils/formato';
import { exportarPDF } from '../../utils/pdf';
import type { EstadoTurno, Servicio } from '../../types';

interface Reporte {
  desde: string;
  hasta: string;
  totales: { totalTurnos: number; realizados: number; cancelados: number; serviciosRealizados: number; ingresosEstimados: number };
  filas: { id: number; fecha: string; hora: string; cliente: string; patente: string; servicio: string; estado: EstadoTurno; importe: number }[];
}


/** CU-REP-01 Generar Reporte de Turnos y Servicios (grilla de 20 filas, exportación a CSV y PDF). */
export function ReporteTurnos() {
  const [desde, setDesde] = useState(`${hoyAR().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(hoyAR());
  const [estados, setEstados] = useState<EstadoTurno[]>([]);
  const [servicioId, setServicioId] = useState('');
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const servicios = useFetch<Servicio[]>('/servicios');

  const query = () => {
    const p = new URLSearchParams({ desde, hasta });
    if (estados.length) p.set('estados', estados.join(','));
    if (servicioId) p.set('servicioId', servicioId);
    return p;
  };

  const generar = async () => {
    const e = validarRango(desde, hasta);
    if (e) return setError(e);
    setError(null);
    setCargando(true);
    try {
      setReporte(await apiFetch<Reporte>(`/reportes/turnos?${query()}`));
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
      await descargar(`/reportes/turnos?${p}`, `turnos_${desde}_${hasta}.csv`);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const pdf = () => {
    if (!reporte) return;
    const t = reporte.totales;
    exportarPDF({
      titulo: 'Reporte de turnos y servicios',
      desde: reporte.desde,
      hasta: reporte.hasta,
      columnas: ['N.º', 'Fecha', 'Hora', 'Cliente', 'Patente', 'Servicio', 'Estado', 'Importe'],
      filas: reporte.filas.map((f) => [f.id, fecha(f.fecha), f.hora, f.cliente, f.patente, f.servicio, TEXTO_ESTADO[f.estado], pesos(f.importe)]),
      totales: ['', '', '', `${t.totalTurnos} turnos`, '', `${t.serviciosRealizados} servicios`, `${t.realizados} realizados`, pesos(t.ingresosEstimados)],
      resumen: [`Turnos: ${t.totalTurnos} · Realizados: ${t.realizados} · Cancelados: ${t.cancelados} · Ingresos estimados: ${pesos(t.ingresosEstimados)}`],
      archivo: `turnos_${reporte.desde}_${reporte.hasta}.pdf`,
      horizontal: true,
    });
  };

  const alternarEstado = (e: EstadoTurno) => setEstados((xs) => (xs.includes(e) ? xs.filter((x) => x !== e) : [...xs, e]));

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="REPORTES"
        titulo="Turnos y servicios"
        texto="Período de hasta 12 meses, filtrado por estado y servicio."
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
            <Col sm={6} md={3}><Form.Label htmlFor="r-desde">Desde <span className="obligatorio">*</span></Form.Label><Form.Control id="r-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Col>
            <Col sm={6} md={3}><Form.Label htmlFor="r-hasta">Hasta <span className="obligatorio">*</span></Form.Label><Form.Control id="r-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Col>
            <Col md={3}>
              <Form.Label htmlFor="r-servicio">Servicio</Form.Label>
              <Form.Select id="r-servicio" value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
                <option value="">Todos</option>
                {(servicios.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </Form.Select>
            </Col>
            <Col md={3}><BotonCarga type="button" className="btn-sgi w-100" cargando={cargando} onClick={generar}><FiSearch /> Generar</BotonCarga></Col>
            <Col xs={12}>
              <div className="d-flex flex-wrap gap-3">
                <span className="form-label mb-0">Estados:</span>
                {(Object.keys(TEXTO_ESTADO) as EstadoTurno[]).map((e) => (
                  <Form.Check key={e} inline type="checkbox" id={`r-e-${e}`} label={TEXTO_ESTADO[e]} checked={estados.includes(e)} onChange={() => alternarEstado(e)} />
                ))}
                <span className="small text-muted">(sin marcar = todos)</span>
              </div>
            </Col>
          </Row>
          {error && <div className="campo-error mt-2">{error}</div>}
          <div className="d-flex gap-2 mt-3">
            <button type="button" className="btn-sgi-ghost" onClick={() => { setDesde(sumarDias(hoyAR(), -6)); setHasta(hoyAR()); }}>Últimos 7 días</button>
            <button type="button" className="btn-sgi-ghost" onClick={() => { setDesde(`${hoyAR().slice(0, 7)}-01`); setHasta(hoyAR()); }}>Este mes</button>
          </div>
        </div>
      </div>

      {cargando && <Cargando texto="Generando reporte..." />}
      {reporte && !cargando && (
        reporte.filas.length === 0 ? <Alert variant="info">Sin datos para el período seleccionado.</Alert> : (
          <>
            <Row className="g-3 mb-3">
              <Col xs={6} lg={3}><div className="card-sgi"><Kpi etiqueta="TURNOS" valor={reporte.totales.totalTurnos} /></div></Col>
              <Col xs={6} lg={3}><div className="card-sgi"><Kpi etiqueta="REALIZADOS" valor={reporte.totales.realizados} nota={`${reporte.totales.cancelados} cancelado(s)`} /></div></Col>
              <Col xs={6} lg={3}><div className="card-sgi"><Kpi etiqueta="SERVICIOS REGISTRADOS" valor={reporte.totales.serviciosRealizados} /></div></Col>
              <Col xs={6} lg={3}><div className="card-sgi"><Kpi etiqueta="INGRESOS ESTIMADOS" valor={pesos(reporte.totales.ingresosEstimados)} /></div></Col>
            </Row>
            <div className="card-sgi">
              <Grilla
                titulo="Reporte de turnos"
                filas={reporte.filas}
                clave={(f) => f.id}
                porPagina={20}
                ordenInicial={{ columna: 1, sentido: 'desc' }}
                columnas={[
                  { titulo: 'N.º', celda: (f) => `#${f.id}`, orden: (f) => f.id },
                  { titulo: 'Fecha', celda: (f) => fecha(f.fecha), orden: (f) => `${f.fecha} ${f.hora}` },
                  { titulo: 'Hora', celda: (f) => f.hora },
                  { titulo: 'Cliente', celda: (f) => f.cliente, orden: (f) => f.cliente },
                  { titulo: 'Patente', celda: (f) => <Patente patente={f.patente} /> },
                  { titulo: 'Servicio', celda: (f) => f.servicio, orden: (f) => f.servicio },
                  { titulo: 'Estado', celda: (f) => <EstadoTurnoBadge estado={f.estado} />, orden: (f) => f.estado },
                  { titulo: 'Importe', className: 'text-end', celda: (f) => pesos(f.importe), orden: (f) => f.importe },
                ]}
                pie={
                  <tr>
                    <td colSpan={7}>Total ({reporte.totales.totalTurnos} turnos) · ingresos de los realizados</td>
                    <td className="text-end">{pesos(reporte.totales.ingresosEstimados)}</td>
                  </tr>
                }
              />
            </div>
          </>
        )
      )}
    </div>
  );
}
