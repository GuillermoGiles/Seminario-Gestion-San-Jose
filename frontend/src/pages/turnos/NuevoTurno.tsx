import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { FiCheckCircle, FiPlus } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando } from '../../components/Estado';
import { SelectorFranja, type FranjaElegida } from '../../components/SelectorFranja';
import { ModalVehiculo } from '../../components/ModalVehiculo';
import { BotonCarga } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch } from '../../services/api';
import { datosDeError, diaYFecha, mensajeDeError, pesos } from '../../utils/formato';
import type { Cliente, Servicio, Turno, Vehiculo } from '../../types';

/** Máximo de servicios por turno (igual que la API). */
const MAX_SERVICIOS = 5;

/**
 * CU-AGE-02 Reservar Turno (Cliente, canal web) y CU-AGE-07 Asignar Turno Manualmente
 * (Administrador o Empleado, canal teléfono o presencial). Un turno puede incluir varios
 * servicios: la duración y el precio son la suma. Ambos consultan la disponibilidad
 * (CU-AGE-01) y al confirmar se envía el comprobante (CU-AGE-05).
 */
export function NuevoTurno({ modo }: { modo: 'cliente' | 'admin' }) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const esAdmin = modo === 'admin'; // "admin" = personal del local (Administrador o Empleado)
  const { tieneRol } = useAuth();
  const puedeAltaCliente = tieneRol('ADMIN', 'EMPLEADO');

  const [clienteId, setClienteId] = useState<number | null>(query.get('clienteId') ? Number(query.get('clienteId')) : null);
  const [filtroCliente, setFiltroCliente] = useState('');
  const [vehiculoId, setVehiculoId] = useState<number | null>(query.get('vehiculoId') ? Number(query.get('vehiculoId')) : null);
  const [servicioIds, setServicioIds] = useState<number[]>([]);
  const [modalVehiculo, setModalVehiculo] = useState(false);
  const [vehiculosNuevos, setVehiculosNuevos] = useState<Vehiculo[]>([]);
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

  const vehiculosBase = esAdmin ? (cliente.data?.vehiculos ?? []).filter((v) => v.activo) : misVehiculos.data ?? [];
  // Los agregados desde el modal se muestran sin recargar la página
  const vehiculos = [
    ...vehiculosBase,
    ...vehiculosNuevos.filter((n) => !vehiculosBase.some((v) => v.id === n.id) && (!esAdmin || n.clienteId === clienteId)),
  ];
  const disponibles = (servicios.data ?? []).filter((s) => s.precio !== null);
  const elegidos = servicioIds.map((id) => disponibles.find((s) => s.id === id)).filter((s): s is Servicio => Boolean(s));
  const total = elegidos.reduce((acc, s) => acc + Number(s.precio ?? 0), 0);
  const duracionTotal = elegidos.reduce((acc, s) => acc + s.duracionMin, 0);
  const vehiculo = vehiculos.find((v) => v.id === vehiculoId) ?? null;

  /** Un combo ya incluye ciertos servicios: no se pueden elegir los dos. */
  const incluidoEn = (id: number) => elegidos.find((c) => c.tipo === 'COMBO' && c.incluye.some((i) => i.servicioId === id)) ?? null;
  /** Un solo lavado por turno: el suelto o el que trae un combo. */
  const traeLavado = (s: Servicio) => s.esLavado || s.incluye.some((i) => i.servicio.esLavado);
  const bloqueo = (s: Servicio): string | null => {
    if (servicioIds.includes(s.id)) return null;
    const combo = incluidoEn(s.id);
    if (combo) return `Ya está incluido en "${combo.nombre}"`;
    if (!traeLavado(s)) return null;
    const comboConLavado = elegidos.find((x) => x.tipo === 'COMBO' && traeLavado(x));
    if (comboConLavado) return `"${comboConLavado.nombre}" ya incluye un lavado`;
    if (s.esLavado && elegidos.some((x) => x.esLavado)) return 'Ya elegiste un lavado (básico o premium, uno solo)';
    return null;
  };
  const alternarServicio = (s: Servicio) => {
    setErrores((e) => ({ ...e, servicioIds: '' }));
    if (servicioIds.includes(s.id)) return setServicioIds(servicioIds.filter((x) => x !== s.id));
    if (servicioIds.length >= MAX_SERVICIOS) return setErrores((e) => ({ ...e, servicioIds: `Podés elegir hasta ${MAX_SERVICIOS} servicios por turno` }));
    // Al elegir un combo se quitan los servicios sueltos que ya incluye (y el lavado suelto, si el combo trae uno)
    const quitar = s.tipo === 'COMBO' ? [...s.incluye.map((i) => i.servicioId), ...(traeLavado(s) ? elegidos.filter((x) => x.esLavado).map((x) => x.id) : [])] : [];
    setServicioIds([...servicioIds.filter((x) => !quitar.includes(x)), s.id]);
  };

  const vehiculoAgregado = (v: Vehiculo) => {
    setVehiculosNuevos((xs) => [...xs, v]);
    setVehiculoId(v.id);
    setModalVehiculo(false);
    setErrores((e) => ({ ...e, vehiculoId: '' }));
  };
  const opcionesClientes = useMemo(() => {
    const f = filtroCliente.trim().toLowerCase();
    return (clientes.data ?? []).filter((c) => !f || `${c.apellido} ${c.nombre} ${c.dni}`.toLowerCase().includes(f) || c.id === clienteId);
  }, [clientes.data, filtroCliente, clienteId]);

  const confirmar = async () => {
    const e: Record<string, string> = {};
    if (esAdmin && !clienteId) e.clienteId = 'Elegí el cliente';
    if (!vehiculoId) e.vehiculoId = 'Elegí el vehículo';
    if (servicioIds.length === 0) e.servicioIds = 'Elegí al menos un servicio';
    if (!franja) e.franja = 'Elegí el día y el horario';
    if (observaciones.length > 250) e.observaciones = 'Máximo 250 caracteres';
    setErrores(e);
    if (Object.keys(e).length) return;

    setError(null);
    setEnviando(true);
    try {
      const cuerpo = { vehiculoId, servicioIds, fecha: franja!.fecha, hora: franja!.hora, observaciones: observaciones.trim() || undefined, ...(esAdmin ? { clienteId, canal } : {}) };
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
        texto={esAdmin ? 'Turno pedido por teléfono o en el local.' : 'Elegí tu vehículo, uno o más servicios y un horario disponible.'}
      />
      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {!esAdmin && vehiculos.length === 0 && (
        <Alert variant="info" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span>Para reservar necesitás tener un vehículo registrado.</span>
          <button type="button" className="btn-sgi" onClick={() => setModalVehiculo(true)}><FiPlus /> Agregar mi vehículo</button>
        </Alert>
      )}
      <LeyendaObligatorios />

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">1</span>{esAdmin ? 'Cliente y vehículo' : 'Vehículo'}</h5>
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
                  {puedeAltaCliente && <Form.Text>¿No está registrado? <Link to="/clientes/nuevo">Dar de alta el cliente</Link></Form.Text>}
                </Campo>
              </Col>
            )}
            <Col md={esAdmin ? 8 : 12}>
              <Campo id="t-vehiculo" label="Vehículo" obligatorio error={errores.vehiculoId}>
                <div className="d-flex flex-wrap gap-2">
                  <Form.Select className="flex-grow-1 w-auto" value={vehiculoId ?? ''} isInvalid={!!errores.vehiculoId} disabled={esAdmin && !clienteId} onChange={(e) => setVehiculoId(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">{esAdmin && clienteId && vehiculos.length === 0 ? 'El cliente no tiene vehículos activos' : 'Elegí el vehículo...'}</option>
                    {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.patente} · {v.marca} {v.modelo}</option>)}
                  </Form.Select>
                  <button type="button" className="btn-sgi-outline text-nowrap" disabled={esAdmin && !clienteId} onClick={() => setModalVehiculo(true)}>
                    <FiPlus /> {esAdmin ? 'Agregar vehículo' : 'Agregar mi vehículo'}
                  </button>
                </div>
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
        </div>
      </div>

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-1"><span className="paso">2</span>Servicios</h5>
          <p className="small text-muted mb-3">Podés elegir más de uno (hasta {MAX_SERVICIOS}). La duración y el precio del turno son la suma.</p>
          <fieldset aria-describedby={errores.servicioIds ? 't-servicios-error' : undefined}>
            <legend className="visually-hidden">Servicios del turno</legend>
            <Row className="g-2">
              {disponibles.map((s) => {
                const elegido = servicioIds.includes(s.id);
                const motivo = bloqueo(s);
                return (
                  <Col md={6} lg={4} key={s.id}>
                    <button
                      type="button"
                      className={`opcion${elegido ? ' elegida' : ''}`}
                      onClick={() => alternarServicio(s)}
                      aria-pressed={elegido}
                      disabled={motivo !== null}
                      title={motivo ?? s.descripcion ?? undefined}
                    >
                      <div className="d-flex justify-content-between align-items-start gap-2">
                        <span className="fw-bold">{s.nombre}</span>
                        <Form.Check type="checkbox" readOnly tabIndex={-1} aria-hidden checked={elegido} className="m-0" />
                      </div>
                      <div className="small text-muted">
                        {s.tipo === 'COMBO' ? 'Combo · ' : ''}{s.duracionMin} min · {pesos(s.precio)}
                        {motivo && <><br /><span className="d-inline-block fst-italic">{motivo}</span></>}
                      </div>
                    </button>
                  </Col>
                );
              })}
            </Row>
          </fieldset>
          {errores.servicioIds && <div id="t-servicios-error" className="campo-error mt-2">{errores.servicioIds}</div>}
        </div>
      </div>

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">3</span>Día y horario</h5>
          <SelectorFranja key={recargarFranjas} servicioIds={servicioIds} valor={franja} onChange={setFranja} />
          {errores.franja && <div className="campo-error mt-2">{errores.franja}</div>}
        </div>
      </div>

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">4</span>Observaciones</h5>
          <Campo id="t-obs" label="Observaciones" error={errores.observaciones} ayuda={`${observaciones.length}/250`} className="mb-0">
            <Form.Control as="textarea" rows={2} maxLength={250} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
          </Campo>
        </div>
      </div>

      <div className="resumen-turno">
        <div>
          <small>RESUMEN</small>
          <h4>{elegidos.length ? elegidos.map((s) => s.nombre).join(' + ') : 'Elegí al menos un servicio'}</h4>
          <div>
            {vehiculo ? `${vehiculo.patente} · ${vehiculo.marca} ${vehiculo.modelo}` : 'Sin vehículo'}
            {franja && <> · <span className="text-capitalize">{diaYFecha(franja.fecha)}</span> {franja.hora} hs</>}
            {duracionTotal > 0 && <> · {duracionTotal} min</>}
          </div>
        </div>
        <div className="text-end">
          <div className="resumen-total">{pesos(elegidos.length ? total : null)}</div>
          <BotonCarga type="button" className="btn-sgi mt-2" cargando={enviando} onClick={confirmar}>
            <FiCheckCircle /> Confirmar turno
          </BotonCarga>
        </div>
      </div>

      <ModalVehiculo
        abierto={modalVehiculo}
        clienteId={esAdmin ? clienteId : undefined}
        onCerrar={() => setModalVehiculo(false)}
        onCreado={vehiculoAgregado}
      />
    </div>
  );
}
