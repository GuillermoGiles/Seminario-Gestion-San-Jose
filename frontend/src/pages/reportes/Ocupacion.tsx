import { useState } from 'react';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EncabezadoPagina } from '../../components/Formulario';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { Kpi } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { hoyAR, MESES } from '../../utils/formato';

interface Estadisticas {
  anio: number;
  mes: number;
  totalTurnos: number;
  ocupacion: number;
  horasReservadas: number;
  horasDisponibles: number;
  servicioMasSolicitado: string | null;
  horarioPico: string | null;
  porFranja: { franja: string; turnos: number }[];
  serviciosMasVendidos: { servicio: string; turnos: number }[];
  porDia: { dia: number; fecha: string; turnos: number }[];
  representativo: boolean;
}

const TEAL = '#1f6e6c';
const TERRACOTA = '#d95a3e';

/** CU-REP-02 Visualizar Estadísticas de Ocupación (mensual, con gráficos). */
export function Ocupacion() {
  const [anio, setAnio] = useState(Number(hoyAR().slice(0, 4)));
  const [mes, setMes] = useState(Number(hoyAR().slice(5, 7)));
  const { data: e, loading, error } = useFetch<Estadisticas>(`/reportes/ocupacion?anio=${anio}&mes=${mes}`);
  // Meses disponibles: desde enero de hace 2 años hasta diciembre del año que viene
  const anioActual = Number(hoyAR().slice(0, 4));
  const meses = Array.from({ length: 4 * 12 }, (_, i) => ({ anio: anioActual - 2 + Math.floor(i / 12), mes: (i % 12) + 1 }));
  const indice = meses.findIndex((m) => m.anio === anio && m.mes === mes);
  const irA = (i: number) => {
    const m = meses[i];
    if (!m) return;
    setAnio(m.anio);
    setMes(m.mes);
  };
  const pico = e?.porFranja.reduce((m, f) => Math.max(m, f.turnos), 0) ?? 0;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="REPORTES"
        titulo="Estadísticas de ocupación"
        acciones={
          <div className="selector-mes" role="group" aria-label="Mes del reporte">
            <button type="button" className="btn-tema" onClick={() => irA(indice - 1)} disabled={indice <= 0} aria-label="Mes anterior"><FiChevronLeft aria-hidden /></button>
            <Form.Select aria-label="Mes y año" value={indice} onChange={(ev) => irA(Number(ev.target.value))}>
              {meses.map((m, i) => <option key={i} value={i}>{MESES[m.mes - 1]} {m.anio}</option>)}
            </Form.Select>
            <button type="button" className="btn-tema" onClick={() => irA(indice + 1)} disabled={indice >= meses.length - 1} aria-label="Mes siguiente"><FiChevronRight aria-hidden /></button>
          </div>
        }
      />
      {loading && !e ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : e && (
        <>
          {!e.representativo && (
            <Alert variant="warning">
              {e.totalTurnos === 0 ? 'No hay turnos en el período seleccionado.' : `Datos insuficientes: el mes tiene ${e.totalTurnos} turno(s) (menos de 30). Las estadísticas pueden no ser representativas.`}
            </Alert>
          )}
          <Row className="g-3 mb-3">
            <Col xs={6} lg={3}><div className="card-sgi h-100"><Kpi etiqueta="OCUPACIÓN" valor={`${e.ocupacion.toLocaleString('es-AR')} %`} nota={`${e.horasReservadas.toLocaleString('es-AR')} h de ${e.horasDisponibles.toLocaleString('es-AR')} h`} /></div></Col>
            <Col xs={6} lg={3}><div className="card-sgi h-100"><Kpi etiqueta="TURNOS DEL MES" valor={e.totalTurnos} nota="Sin contar cancelados" /></div></Col>
            <Col xs={6} lg={3}><div className="card-sgi h-100"><Kpi etiqueta="HORARIO PICO" valor={<span className="fs-4">{e.horarioPico ?? '—'}</span>} /></div></Col>
            <Col xs={6} lg={3}><div className="card-sgi h-100"><Kpi etiqueta="MÁS SOLICITADO" valor={<span className="fs-5">{e.servicioMasSolicitado ?? '—'}</span>} /></div></Col>
          </Row>

          <Row className="g-3">
            <Col lg={6}>
              <div className="card-sgi h-100">
                <div className="card-sgi-header"><h5>Turnos por franja horaria</h5></div>
                <div className="card-sgi-body">
                  <div className="grafico" role="img" aria-label="Gráfico de barras: turnos por franja horaria">
                    <ResponsiveContainer>
                      <BarChart data={e.porFranja}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="franja" tick={{ fontSize: 11 }} tickFormatter={(v: string) => v.slice(0, 5)} />
                        <YAxis allowDecimals={false} />
                        <Tooltip formatter={(v) => [v, 'Turnos']} />
                        <Bar dataKey="turnos" radius={[6, 6, 0, 0]}>
                          {e.porFranja.map((f) => <Cell key={f.franja} fill={f.turnos === pico ? TERRACOTA : TEAL} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </Col>
            <Col lg={6}>
              <div className="card-sgi h-100">
                <div className="card-sgi-header"><h5>Top 5 servicios</h5></div>
                <div className="card-sgi-body">
                  <div className="grafico" role="img" aria-label="Gráfico de barras: servicios más solicitados">
                    <ResponsiveContainer>
                      <BarChart data={e.serviciosMasVendidos} layout="vertical" margin={{ left: 40 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis type="category" dataKey="servicio" width={130} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => [v, 'Turnos']} />
                        <Bar dataKey="turnos" fill={TEAL} radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </Col>
            <Col xs={12}>
              <div className="card-sgi">
                <div className="card-sgi-header"><h5>Turnos por día — {MESES[e.mes - 1]} {e.anio}</h5></div>
                <div className="card-sgi-body">
                  <div className="grafico" role="img" aria-label="Gráfico de líneas: turnos por día del mes">
                    <ResponsiveContainer>
                      <LineChart data={e.porDia}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="dia" />
                        <YAxis allowDecimals={false} />
                        <Tooltip labelFormatter={(d) => `Día ${d}`} formatter={(v) => [v, 'Turnos']} />
                        <Line type="monotone" dataKey="turnos" stroke={TERRACOTA} strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
}
