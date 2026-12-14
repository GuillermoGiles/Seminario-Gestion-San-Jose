import { useEffect, useState } from 'react';
import { Alert } from 'react-bootstrap';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { useFetch } from '../hooks/useFetch';
import { Cargando, ErrorCarga } from './Estado';
import type { DiaMes, Disponibilidad } from '../types';
import { diaYFecha, fecha as fmtFecha, hoyAR, MESES } from '../utils/formato';

export interface FranjaElegida {
  fecha: string;
  hora: string;
}

function mesDe(f: string) {
  return f.slice(0, 7);
}
function moverMes(mes: string, delta: number) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * CU-AGE-01 Consultar Disponibilidad: calendario mensual (días sin lugar atenuados) y
 * franjas del día elegido (disponible / ocupado / bloqueado). A1: sin horarios, sugiere
 * las próximas 3 fechas. Se usa en la reserva, la asignación manual y la reprogramación.
 */
export function SelectorFranja({
  servicioIds, valor, onChange, actual,
}: {
  /** Servicios del turno: la duración de la franja es la suma de todos. */
  servicioIds: number[];
  valor: FranjaElegida | null;
  onChange: (v: FranjaElegida | null) => void;
  /** Turno que se está reprogramando (se marca como "actual"). */
  actual?: FranjaElegida;
}) {
  // Al reprogramar, el calendario abre en el mes del turno actual (si todavía no pasó)
  const [mes, setMes] = useState(mesDe(valor?.fecha ?? (actual && actual.fecha > hoyAR() ? actual.fecha : hoyAR())));
  const [dia, setDia] = useState<string | null>(valor?.fecha ?? null);
  const ids = servicioIds.join(',');
  const calendario = useFetch<{ mes: string; dias: DiaMes[] }>(ids ? `/agenda/disponibilidad/mes?servicioIds=${ids}&mes=${mes}` : null);
  const franjas = useFetch<Disponibilidad>(ids && dia ? `/agenda/disponibilidad?servicioIds=${ids}&fecha=${dia}` : null);

  // Si cambian los servicios, se descarta el horario elegido (la duración cambia las franjas)
  useEffect(() => {
    onChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  if (!ids) return <p className="text-muted mb-0">Elegí primero al menos un servicio para ver los horarios.</p>;

  const dias = calendario.data?.dias ?? [];
  const primerDia = dias.length ? new Date(`${dias[0].fecha}T12:00:00Z`).getUTCDay() : 0;
  const huecos = (primerDia + 6) % 7; // la semana empieza el lunes
  const hayAnterior = mes > mesDe(hoyAR());
  const hayPosterior = dias.some((d) => d.estado !== 'FUERA_DE_RANGO') && dias[dias.length - 1]?.estado !== 'FUERA_DE_RANGO';
  const [anio, nroMes] = mes.split('-').map(Number);

  const elegirDia = (f: string) => {
    setDia(f);
    onChange(null);
  };

  return (
    <div className="row g-4">
      <div className="col-lg-6">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <button type="button" className="btn-sgi-ghost" onClick={() => setMes(moverMes(mes, -1))} disabled={!hayAnterior} aria-label="Mes anterior"><FiChevronLeft /></button>
          <strong>{MESES[nroMes - 1]} {anio}</strong>
          <button type="button" className="btn-sgi-ghost" onClick={() => setMes(moverMes(mes, 1))} disabled={!hayPosterior} aria-label="Mes siguiente"><FiChevronRight /></button>
        </div>
        {calendario.loading && !calendario.data ? <Cargando /> : calendario.error ? <ErrorCarga mensaje={calendario.error} /> : (
          <div className="calendario" role="grid" aria-label="Calendario de disponibilidad">
            {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d) => <div key={d} className="calendario-dia-semana">{d}</div>)}
            {Array.from({ length: huecos }, (_, i) => <div key={`h${i}`} />)}
            {dias.map((d) => {
              const habilitado = d.estado === 'DISPONIBLE';
              const clases = ['calendario-dia', habilitado && 'disponible', d.estado === 'SIN_DISPONIBILIDAD' && 'sin-lugar', dia === d.fecha && 'elegido'].filter(Boolean).join(' ');
              return (
                <button
                  key={d.fecha}
                  type="button"
                  className={clases}
                  disabled={!habilitado && d.estado !== 'SIN_DISPONIBILIDAD'}
                  onClick={() => elegirDia(d.fecha)}
                  aria-label={`${fmtFecha(d.fecha)}: ${habilitado ? `${d.disponibles} horarios libres` : d.estado === 'CERRADO' ? 'cerrado' : d.estado === 'SIN_DISPONIBILIDAD' ? 'sin disponibilidad' : 'fuera de rango'}`}
                  aria-pressed={dia === d.fecha}
                >
                  {Number(d.fecha.slice(8))}
                  {habilitado && <small>{d.disponibles}</small>}
                </button>
              );
            })}
          </div>
        )}
        <div className="leyenda mt-3">
          <span className="l-disp">Con lugar (n.º de horarios)</span>
          <span className="l-ocup">Sin disponibilidad</span>
          <span className="l-bloq">Cerrado o fuera de rango</span>
        </div>
      </div>

      <div className="col-lg-6">
        {!dia ? (
          <p className="text-muted">Elegí un día en el calendario.</p>
        ) : franjas.loading && !franjas.data ? <Cargando /> : franjas.error ? <ErrorCarga mensaje={franjas.error} /> : franjas.data && (
          <>
            <h6 className="text-capitalize mb-3">{diaYFecha(dia)}</h6>
            {franjas.data.cerrado ? (
              <Alert variant="info">El local está cerrado ese día.</Alert>
            ) : franjas.data.disponibles === 0 ? (
              <Alert variant="warning">
                No hay horarios disponibles ese día.
                {franjas.data.sugerencias.length > 0 && (
                  <div className="mt-2 d-flex flex-wrap gap-2">
                    Próximas fechas con lugar:
                    {franjas.data.sugerencias.map((s) => (
                      <button key={s.fecha} type="button" className="btn-sgi-ghost" onClick={() => { setMes(mesDe(s.fecha)); elegirDia(s.fecha); }}>
                        {fmtFecha(s.fecha)} ({s.horarios})
                      </button>
                    ))}
                  </div>
                )}
              </Alert>
            ) : null}
            {!franjas.data.cerrado && (
              <div className="franjas" role="radiogroup" aria-label="Horarios">
                {franjas.data.franjas.map((f) => {
                  const esActual = actual && actual.fecha === dia && actual.hora === f.hora;
                  const elegida = valor?.fecha === dia && valor.hora === f.hora;
                  return (
                    <button
                      key={f.hora}
                      type="button"
                      role="radio"
                      aria-checked={elegida}
                      className={`franja${elegida ? ' elegida' : ''}`}
                      disabled={f.estado !== 'DISPONIBLE'}
                      onClick={() => onChange({ fecha: dia, hora: f.hora })}
                      title={f.estado === 'DISPONIBLE' ? 'Disponible' : f.estado === 'OCUPADO' ? 'Ocupado' : 'Bloqueado'}
                    >
                      {f.hora}
                      {f.estado !== 'DISPONIBLE' && <small>{esActual ? 'Actual' : f.estado === 'OCUPADO' ? 'Ocupado' : 'Bloqueado'}</small>}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="small text-muted mt-3 mb-0">Duración {franjas.data.servicios.length > 1 ? 'total de los servicios' : 'del servicio'}: {franjas.data.duracionMin} min.</p>
          </>
        )}
      </div>
    </div>
  );
}
