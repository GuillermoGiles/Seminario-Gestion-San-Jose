import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { FiCheckCircle } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando } from '../../components/Estado';
import { SelectorFranja, type FranjaElegida } from '../../components/SelectorFranja';
import { BotonCarga } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch } from '../../services/api';
import { datosDeError, diaYFecha, mensajeDeError, pesos } from '../../utils/formato';
import type { Cliente, Servicio, Turno, Vehiculo } from '../../types';

/**
 * CU-AGE-02 Reservar Turno (Cliente, canal web) y CU-AGE-07 Asignar Turno Manualmente
 * (Administrador, canal teléfono o presencial). Ambos consultan la disponibilidad (CU-AGE-01)
 * y al confirmar se envía el comprobante (CU-AGE-05).
 */
export function NuevoTurno({ modo }: { modo: 'cliente' | 'admin' }) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const esAdmin = modo === 'admin';

  const [clienteId, setClienteId] = useState<number | null>(query.get('clienteId') ? Number(query.get('clienteId')) : null);
  const [filtroCliente, setFiltroCliente] = useState('');
  const [vehiculoId, setVehiculoId] = useState<number | null>(query.get('vehiculoId') ? Number(query.get('vehiculoId')) : null);
  const [servicioId, setServicioId] = useState<number | null>(null);
  const [canal, setCanal] = useState<'TELEFONO' | 'PRESENCIAL'>('TELEFONO');
  const [franja, setFranja] = useState<FranjaElegida | null>(null);
  const [observaciones, setObservaciones] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recargarFranjas, setRecargarFranjas] = useState(0);

  const clientes = useFetch<Cliente[]>(esAdmin ? '/clientes' : null);
  const cliente = useFetch<Cliente>(esAdmin && clienteId ? `/clientes/${clienteId}` : null);
  const misVehiculos = useFetch<Vehiculo[]>(esAdmin ? null : '/vehiculos?activo=true');
  const servicios = useFetch<Servicio[]>('/servicios?activo=true');

  const vehiculos = esAdmin ? (cliente.data?.vehiculos ?? []).filter((v) => v.activo) : misVehiculos.data ?? [];
  const servicio = servicios.data?.find((s) => s.id === servicioId) ?? null;
  const vehiculo = vehiculos.find((v) => v.id === vehiculoId) ?? null;
  const opcionesClientes = useMemo(() => {
    const f = filtroCliente.trim().toLowerCase();
    return (clientes.data ?? []).filter((c) => !f || `${c.apellido} ${c.nombre} ${c.dni}`.toLowerCase().includes(f) || c.id === clienteId);
  }, [clientes.data, filtroCliente, clienteId]);

  const confirmar = async () => {
    const e: Record<string, string> = {};
    if (esAdmin && !clienteId) e.clienteId = 'Elegí el cliente';
    if (!vehiculoId) e.vehiculoId = 'Elegí el vehículo';
    if (!servicioId) e.servicioId = 'Elegí el servicio';
    if (!franja) e.franja = 'Elegí el día y el horario';
    if (observaciones.length > 250) e.observaciones = 'Máximo 250 caracteres';
    setErrores(e);
    if (Object.keys(e).length) return;

    setError(null);
    setEnviando(true);
    try {
      const cuerpo = { vehiculoId, servicioId, fecha: franja!.fecha, hora: franja!.hora, observaciones: observaciones.trim() || undefined, ...(esAdmin ? { clienteId, canal } : {}) };
      const t = await apiFetch<Turno>(esAdmin ? '/turnos/manual' : '/turnos', { method: 'POST', body: JSON.stringify(cuerpo) });
      navigate(`/turnos/${t.id}/comprobante`, { replace: true, state: { aviso: 'Turno confirmado. Enviamos el comprobante por correo.' } });
    } catch (err) {
      const d = datosDeError(err);
      if (d?.codigo === 'HORARIO_NO_DISPONIBLE') {
        setFranja(null);
        setRecargarFranjas((n) => n + 1);
      }
      if (d?.campo) setErrores({ [d.campo]: d.error ?? mensajeDeError(err) });
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (servicios.loading || (!esAdmin && misVehiculos.loading)) return <Cargando />;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow={esAdmin ? 'AGENDA Y TURNOS' : 'MI CUENTA'}
        titulo={esAdmin ? 'Asignar turno' : 'Reservar turno'}
        texto={esAdmin ? 'Turno pedido por teléfono o en el local.' : 'Elegí tu vehículo, el servicio y un horario disponible.'}
      />
      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {!esAdmin && vehiculos.length === 0 && (
        <Alert variant="info">
          Para reservar necesitás tener un vehículo registrado. <Link to="/vehiculos/nuevo" className="fw-bold">Agregar vehículo</Link>
        </Alert>
      )}
      <LeyendaObligatorios />

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">1</span>{esAdmin ? 'Cliente, vehículo y servicio' : 'Vehículo y servicio'}</h5>
          <Row>
            {esAdmin && (
              <Col lg={12}>
                <Campo id="t-cliente" label="Cliente" obligatorio error={errores.clienteId}>
                  <Row className="g-2">
                    <Col md={4}><Form.Group controlId="t-cliente-filtro"><Form.Control placeholder="Filtrar por apellido o DNI" value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)} aria-label="Filtrar clientes" /></Form.Group></Col>
                    <Col md={8}>
                      <Form.Select value={clienteId ?? ''} isInvalid={!!errores.clienteId} onChange={(e) => { setClienteId(e.target.value ? Number(e.target.value) : null); setVehiculoId(null); }}>
                        <option value="">Elegí el cliente...</option>
                        {opcionesClientes.map((c) => <option key={c.id} value={c.id}>{c.apellido}, {c.nombre} · DNI {c.dni}</option>)}
                      </Form.Select>
                    </Col>
                  </Row>
                  <Form.Text>¿No está registrado? <Link to="/clientes/nuevo">Dar de alta el cliente</Link></Form.Text>
                </Campo>
              </Col>
            )}
            <Col md={esAdmin ? 4 : 6}>
              <Campo id="t-vehiculo" label="Vehículo" obligatorio error={errores.vehiculoId}>
                <Form.Select value={vehiculoId ?? ''} isInvalid={!!errores.vehiculoId} disabled={esAdmin && !clienteId} onChange={(e) => setVehiculoId(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">{esAdmin && clienteId && vehiculos.length === 0 ? 'El cliente no tiene vehículos activos' : 'Elegí el vehículo...'}</option>
                  {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.patente} · {v.marca} {v.modelo}</option>)}
                </Form.Select>
              </Campo>
            </Col>
            <Col md={esAdmin ? 4 : 6}>
              <Campo id="t-servicio" label="Servicio" obligatorio error={errores.servicioId}>
                <Form.Select value={servicioId ?? ''} isInvalid={!!errores.servicioId} onChange={(e) => setServicioId(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Elegí el servicio...</option>
                  {(servicios.data ?? []).filter((s) => s.precio !== null).map((s) => (
                    <option key={s.id} value={s.id}>{s.nombre} · {s.duracionMin} min · {pesos(s.precio)}</option>
                  ))}
                </Form.Select>
              </Campo>
            </Col>
            {esAdmin && (
              <Col md={4}>
                <Campo id="t-canal" label="Canal" obligatorio>
                  <Form.Select value={canal} onChange={(e) => setCanal(e.target.value as 'TELEFONO' | 'PRESENCIAL')}>
                    <option value="TELEFONO">Teléfono</option>
                    <option value="PRESENCIAL">Presencial</option>
                  </Form.Select>
                </Campo>
              </Col>
            )}
          </Row>
          {servicio?.descripcion && <p className="small text-muted mb-0">{servicio.descripcion}</p>}
        </div>
      </div>

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">2</span>Día y horario</h5>
          <SelectorFranja key={recargarFranjas} servicioId={servicioId} valor={franja} onChange={setFranja} />
          {errores.franja && <div className="campo-error mt-2">{errores.franja}</div>}
        </div>
      </div>

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">3</span>Observaciones</h5>
          <Campo id="t-obs" label="Observaciones" error={errores.observaciones} ayuda={`${observaciones.length}/250`} className="mb-0">
            <Form.Control as="textarea" rows={2} maxLength={250} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
          </Campo>
        </div>
      </div>

      <div className="resumen-turno">
        <div>
          <small>RESUMEN</small>
          <h4>{servicio?.nombre ?? 'Elegí el servicio'}</h4>
          <div>
            {vehiculo ? `${vehiculo.patente} · ${vehiculo.marca} ${vehiculo.modelo}` : 'Sin vehículo'}
            {franja && <> · <span className="text-capitalize">{diaYFecha(franja.fecha)}</span> {franja.hora} hs</>}
          </div>
        </div>
        <div className="text-end">
          <div className="resumen-total">{pesos(servicio?.precio ?? null)}</div>
          <BotonCarga type="button" className="btn-sgi mt-2" cargando={enviando} onClick={confirmar}>
            <FiCheckCircle /> Confirmar turno
          </BotonCarga>
        </div>
      </div>
    </div>
  );
}
