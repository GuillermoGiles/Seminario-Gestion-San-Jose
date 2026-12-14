import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Form } from 'react-bootstrap';
import { FiFileText, FiPlayCircle, FiPlus, FiRefreshCw, FiXCircle } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EstadoTurnoBadge, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { apellidoNombre, fecha, hoyAR, mensajeDeError, nombresServicios, pesos, sumarDias, TEXTO_ESTADO } from '../../utils/formato';
import type { EstadoTurno, Turno } from '../../types';
import { ModalCancelar } from './AccionesTurno';

/**
 * Grilla de turnos (CU-AGE-03 Cancelar y CU-AGE-04 Reprogramar).
 * Personal: todos los turnos con filtros. Cliente ("Mis turnos"): solo los propios (RN-01) y
 * RN-02: fuera del plazo mínimo debe comunicarse con el local.
 */
export function Turnos() {
  const { tieneRol } = useAuth();
  const esCliente = tieneRol('CLIENTE');
  // El personal (Administrador y Empleado) asigna, cancela y reprograma turnos
  const esAdmin = tieneRol('ADMIN', 'EMPLEADO');
  const navigate = useNavigate();
  const { state } = useLocation();
  const [aviso, setAviso] = useState<string | null>((state as { aviso?: string } | null)?.aviso ?? null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const [desde, setDesde] = useState(esCliente ? '' : hoyAR());
  const [hasta, setHasta] = useState(esCliente ? '' : sumarDias(hoyAR(), 30));
  const [estado, setEstado] = useState('');
  const [texto, setTexto] = useState('');
  const t = useDebounce(texto.trim(), 300);
  const rangoInvalido = Boolean(desde && hasta && desde > hasta);
  const params = new URLSearchParams();
  if (!rangoInvalido) {
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
  }
  if (estado) params.set('estado', estado);
  if (t) params.set('texto', t);
  const { data, loading, error, recargar } = useFetch<Turno[]>(`/turnos?${params}`);
  const [aCancelar, setACancelar] = useState<Turno | null>(null);

  const iniciar = async (turno: Turno) => {
    setErrorAccion(null);
    try {
      await apiFetch(`/turnos/${turno.id}/iniciar`, { method: 'POST' });
      setAviso(`Turno #${turno.id} en curso`);
      recargar();
    } catch (err) {
      setErrorAccion(mensajeDeError(err));
    }
  };

  const filas = esCliente
    ? [...(data ?? [])].sort((a, b) => {
        // Próximos primero, luego el historial del más reciente al más antiguo
        const fa = ['CONFIRMADO', 'A_REPROGRAMAR', 'EN_CURSO'].includes(a.estado) ? 0 : 1;
        const fb = ['CONFIRMADO', 'A_REPROGRAMAR', 'EN_CURSO'].includes(b.estado) ? 0 : 1;
        if (fa !== fb) return fa - fb;
        const ka = `${a.fecha} ${a.hora}`;
        const kb = `${b.fecha} ${b.hora}`;
        return fa === 0 ? ka.localeCompare(kb) : kb.localeCompare(ka);
      })
    : data ?? [];

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow={esCliente ? 'MI CUENTA' : 'AGENDA Y TURNOS'}
        titulo={esCliente ? 'Mis turnos' : 'Turnos'}
        texto={esCliente ? 'Tus próximos turnos y el historial. Podés cancelar o reprogramar con anticipación.' : 'Consultá, cancelá o reprogramá los turnos.'}
        acciones={
          esCliente ? <Link to="/reservar" className="btn-sgi"><FiPlus /> Reservar turno</Link>
            : esAdmin ? <Link to="/turnos/asignar" className="btn-sgi"><FiPlus /> Asignar turno</Link> : null
        }
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {errorAccion && <Alert variant="danger" dismissible onClose={() => setErrorAccion(null)}>{errorAccion}</Alert>}

      <div className="card-sgi">
        <div className="filtros">
          <div>
            <Form.Label htmlFor="t-desde">Desde</Form.Label>
            <Form.Control id="t-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} isInvalid={rangoInvalido} />
          </div>
          <div>
            <Form.Label htmlFor="t-hasta">Hasta</Form.Label>
            <Form.Control id="t-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} isInvalid={rangoInvalido} />
          </div>
          <div>
            <Form.Label htmlFor="t-estado">Estado</Form.Label>
            <Form.Select id="t-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option>
              {(Object.keys(TEXTO_ESTADO) as EstadoTurno[]).map((e) => <option key={e} value={e}>{TEXTO_ESTADO[e]}</option>)}
            </Form.Select>
          </div>
          {!esCliente && (
            <div className="flex-grow-1">
              <Form.Label htmlFor="t-texto">Cliente o patente</Form.Label>
              <Form.Control id="t-texto" placeholder="Apellido, nombre, DNI o patente" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </div>
          )}
          {rangoInvalido && <div className="campo-error w-100">La fecha "desde" no puede ser posterior a "hasta"</div>}
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Turnos"
            filas={filas}
            clave={(x) => x.id}
            ordenInicial={esCliente ? undefined : { columna: 1, sentido: 'asc' }}
            vacio={esCliente ? 'No tenés turnos' : 'Sin resultados'}
            claseFila={(x) => (x.estado === 'A_REPROGRAMAR' ? 'fila-aviso' : undefined)}
            columnas={[
              { titulo: 'N.º', celda: (x) => <Link to={`/turnos/${x.id}`}>#{x.id}</Link>, orden: (x) => x.id, ocultarMovil: true },
              { titulo: 'Fecha', celda: (x) => fecha(x.fecha), orden: (x) => `${x.fecha} ${x.hora}` },
              { titulo: 'Hora', celda: (x) => x.hora },
              ...(esCliente ? [] : [{ titulo: 'Cliente', celda: (x: Turno) => apellidoNombre(x.cliente), orden: (x: Turno) => `${x.cliente.apellido} ${x.cliente.nombre}` }]),
              { titulo: 'Vehículo', celda: (x) => <Patente patente={x.vehiculo.patente} /> },
              { titulo: 'Servicios', celda: (x) => nombresServicios(x.servicios), orden: (x) => nombresServicios(x.servicios) },
              { titulo: 'Precio', celda: (x) => pesos(x.precio), ocultarMovil: true },
              { titulo: 'Estado', celda: (x) => <EstadoTurnoBadge estado={x.estado} />, orden: (x) => x.estado },
              {
                titulo: 'Acciones',
                className: 'text-end',
                celda: (x) => (
                  <div className="d-flex gap-1 justify-content-end flex-wrap">
                    {!esCliente && x.estado === 'CONFIRMADO' && x.fecha <= hoyAR() && (
                      <button type="button" className="btn-sgi-ghost" onClick={() => iniciar(x)} title="Marcar ingreso del vehículo"><FiPlayCircle /> Iniciar</button>
                    )}
                    {x.puedeReprogramar && (esCliente || esAdmin) && (
                      <button type="button" className="btn-sgi-ghost" onClick={() => navigate(`/turnos/${x.id}/reprogramar`)}><FiRefreshCw /> Reprogramar</button>
                    )}
                    {x.puedeCancelar && (esCliente || esAdmin) && (
                      <button type="button" className="btn-sgi-ghost btn-sgi-danger" onClick={() => setACancelar(x)}><FiXCircle /> Cancelar</button>
                    )}
                    {x.fueraDePlazo && <span className="small text-muted" title="RN-02">Comunicate con el local para modificarlo</span>}
                    <Link to={`/turnos/${x.id}/comprobante`} className="btn-sgi-ghost" title="Comprobante" aria-label={`Comprobante del turno ${x.id}`}><FiFileText /></Link>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      {aCancelar && (
        <ModalCancelar
          turno={aCancelar}
          onCerrar={() => setACancelar(null)}
          onHecho={() => { setAviso(`Turno #${aCancelar.id} cancelado. Se envió el aviso por correo.`); setACancelar(null); recargar(); }}
        />
      )}
    </div>
  );
}
