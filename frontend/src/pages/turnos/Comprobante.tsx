import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert } from 'react-bootstrap';
import { FiArrowLeft, FiPrinter } from 'react-icons/fi';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { Marca } from '../../components/Layout/Marca';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { diaYFecha, fecha, pesos } from '../../utils/formato';

interface DatosComprobante {
  numero: number;
  cliente: string;
  patente: string;
  servicio: string;
  servicios: { nombre: string; duracionMin: number; precio: number }[];
  fecha: string;
  hora: string;
  duracionMin: number;
  precio: number;
  estado: string;
  motivo: string | null;
  local: { nombre: string; direccion: string; telefono: string };
}

/** Comprobante del turno (CU-AGE-05 A1: siempre disponible para el cliente; se puede imprimir). */
export function Comprobante() {
  const { id } = useParams();
  const { state } = useLocation();
  const { tieneRol } = useAuth();
  const { data: c, loading, error } = useFetch<DatosComprobante>(`/turnos/${id}/comprobante`);
  const aviso = (state as { aviso?: string } | null)?.aviso;

  if (loading) return <Cargando />;
  if (error || !c) return <div className="page"><ErrorCarga mensaje={error ?? 'Turno no encontrado'} /></div>;

  return (
    <div className="page">
      {aviso && <Alert variant="success" className="no-imprimir">{aviso}</Alert>}
      <div className="d-flex gap-2 justify-content-center no-imprimir">
        <Link to={tieneRol('CLIENTE') ? '/mis-turnos' : `/turnos/${c.numero}`} className="btn-sgi-ghost"><FiArrowLeft /> Volver</Link>
        <button type="button" className="btn-sgi" onClick={() => window.print()}><FiPrinter /> Imprimir</button>
      </div>
      <article className="comprobante" aria-label="Comprobante del turno">
        <div className="d-flex justify-content-between align-items-start mb-4">
          <Marca />
          <div className="text-end">
            <div className="small text-muted">Comprobante de turno</div>
            <div className="display fs-3">#{c.numero}</div>
          </div>
        </div>
        <dl>
          <dt>Estado</dt><dd>{c.estado}</dd>
          <dt>Cliente</dt><dd>{c.cliente}</dd>
          <dt>Vehículo</dt><dd><span className="patente">{c.patente}</span></dd>
          {c.servicios.length > 1 ? (
            <>
              <dt>Servicios</dt>
              <dd>
                <ul className="list-unstyled mb-0">
                  {c.servicios.map((s) => <li key={s.nombre}>{s.nombre} · {s.duracionMin} min · {pesos(s.precio)}</li>)}
                </ul>
                <small className="text-muted">Duración total: {c.duracionMin} min</small>
              </dd>
            </>
          ) : (
            <><dt>Servicio</dt><dd>{c.servicio} ({c.duracionMin} min)</dd></>
          )}
          <dt>Fecha</dt><dd><span className="text-capitalize">{diaYFecha(c.fecha)}</span> · {fecha(c.fecha)}</dd>
          <dt>Hora</dt><dd>{c.hora} hs</dd>
          <dt>{c.servicios.length > 1 ? 'Total' : 'Precio'}</dt><dd>{pesos(c.precio)}</dd>
          {c.motivo && <><dt>Motivo</dt><dd>{c.motivo}</dd></>}
        </dl>
        <hr />
        <p className="small text-muted mb-0">
          {c.local.nombre} · {c.local.direccion} · Tel. {c.local.telefono}
          <br />
          Presentá este comprobante al llegar. Si no podés asistir, cancelalo o reprogramalo desde "Mis turnos" con anticipación.
        </p>
      </article>
    </div>
  );
}
