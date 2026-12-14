import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Col, Form, InputGroup, Row } from 'react-bootstrap';
import { FiPlus, FiSearch, FiTrash2 } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando } from '../../components/Estado';
import { BotonCarga, EtiquetaAlerta, ModalConfirmacion, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { apellidoNombre, cantidad as conUnidad, datosDeError, esEntera, fecha, hoyAR, km, mensajeDeError, nombresServicios, normalizarPatente, pasoCantidad, pesos, TEXTO_UNIDAD } from '../../utils/formato';
import type { Insumo, Servicio, ServicioDeTurno, Vehiculo } from '../../types';

interface Preparacion {
  vehiculo: Vehiculo & { cliente: { nombre: string; apellido: string } };
  turnos: { id: number; hora: string; servicios: ServicioDeTurno[] }[];
}
interface Empleado { id: number; nombre: string; apellido: string; legajo: string }
interface Resultado {
  detalle: { id: number; total: string | number; kmProximoService: number | null; fechaProximoService: string | null };
  insumosCriticos: string[];
}
type ItemInsumo = { insumoId: number | ''; cantidad: string };

/** CU-SER-01 Registrar Servicio Realizado (incluye CU-SER-05 Descontar Insumos). */
export function RegistrarServicio() {
  const { usuario } = useAuth();
  const [query, setQuery] = useSearchParams();
  const vehiculoId = query.get('vehiculoId') ? Number(query.get('vehiculoId')) : null;

  const [patente, setPatente] = useState('');
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  const prep = useFetch<Preparacion>(vehiculoId ? `/servicios-realizados/preparar/${vehiculoId}` : null);
  const servicios = useFetch<Servicio[]>('/servicios?activo=true');
  const insumos = useFetch<Insumo[]>('/insumos?activo=true');
  const empleados = useFetch<Empleado[]>('/servicios-realizados/empleados');

  const [turnoId, setTurnoId] = useState<number | null>(query.get('turnoId') ? Number(query.get('turnoId')) : null);
  const [fechaReal, setFechaReal] = useState(hoyAR());
  const [kmEditado, setKmActual] = useState<string | null>(null);
  const [servicioIds, setServicioIds] = useState<number[]>([]);
  const [items, setItems] = useState<ItemInsumo[]>([]);
  const [empleadoElegido, setEmpleadoId] = useState<number | '' | null>(null);
  const [observaciones, setObservaciones] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [advertencias, setAdvertencias] = useState<{ codigo: string; mensaje: string }[] | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  /** Insumos sugeridos: los habituales de los servicios elegidos (incluye los de los combos). */
  const sugerirInsumos = (ids: number[], actuales: ItemInsumo[]): ItemInsumo[] => {
    const lista = servicios.data ?? [];
    const sugeridos = new Map<number, number>();
    const agregar = (sv: Servicio | undefined) => sv?.insumos.forEach((i) => sugeridos.set(i.insumoId, (sugeridos.get(i.insumoId) ?? 0) + Number(i.cantidad)));
    for (const id of ids) {
      const sv = lista.find((x) => x.id === id);
      agregar(sv);
      sv?.incluye.forEach((c) => agregar(lista.find((x) => x.id === c.servicioId)));
    }
    const manuales = actuales.filter((i) => i.insumoId === '' || !sugeridos.has(i.insumoId));
    return [...[...sugeridos].map(([insumoId, cantidad]) => ({ insumoId, cantidad: String(cantidad) })), ...manuales];
  };

  const elegirServicios = (ids: number[]) => {
    setServicioIds(ids);
    setItems((actuales) => sugerirInsumos(ids, actuales));
  };

  // Al cargar el vehículo: si viene de un turno (o tiene uno solo hoy) se preselecciona con su servicio.
  // Sincroniza el formulario con datos recién traídos de la API (no hay evento de usuario al que asociarlo).
  useEffect(() => {
    if (!prep.data || !servicios.data) return;
    const t = prep.data.turnos.find((x) => x.id === turnoId) ?? (prep.data.turnos.length === 1 ? prep.data.turnos[0] : null);
    if (!t) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTurnoId(t.id);
    elegirServicios(t.servicios.map((s) => s.servicioId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prep.data, servicios.data]);

  const kmActual = kmEditado ?? (prep.data ? String(prep.data.vehiculo.km) : '');
  // Empleado responsable: por defecto el usuario de la sesión, si tiene legajo
  const empleadoId = empleadoElegido ?? (usuario && empleados.data?.some((e) => e.id === usuario.id) ? usuario.id : '');

  const total = useMemo(
    () => servicioIds.reduce((acc, id) => acc + Number(servicios.data?.find((s) => s.id === id)?.precio ?? 0), 0),
    [servicioIds, servicios.data],
  );

  const buscar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBusqueda(null);
    const p = normalizarPatente(patente);
    if (!/^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/.test(p)) return setErrorBusqueda('La patente debe tener el formato AAA123 o AB123CD');
    setBuscando(true);
    try {
      const v = await apiFetch<Vehiculo>(`/vehiculos/buscar?patente=${p}`);
      if (!v.activo) return setErrorBusqueda('El vehículo está inactivo');
      setResultado(null);
      setQuery({ vehiculoId: String(v.id) });
    } catch (err) {
      setErrorBusqueda(datosDeError(err)?.codigo === 'NO_REGISTRADO' ? `Vehículo no registrado: ${p}` : mensajeDeError(err));
    } finally {
      setBuscando(false);
    }
  };

  const alternarServicio = (id: number) => elegirServicios(servicioIds.includes(id) ? servicioIds.filter((x) => x !== id) : [...servicioIds, id]);

  const guardar = async (confirmar = false) => {
    const e: Record<string, string> = {};
    const kmNum = Number(kmActual);
    if (!fechaReal) e.fechaRealizacion = 'La fecha es obligatoria';
    else if (fechaReal > hoyAR()) e.fechaRealizacion = 'La fecha de realización no puede ser posterior a hoy';
    if (kmActual === '' || !Number.isInteger(kmNum) || kmNum < 0) e.kmAlMomento = 'El kilometraje debe ser un número entero mayor o igual a 0';
    if (servicioIds.length === 0) e.servicioIds = 'Seleccioná al menos un servicio';
    if (!empleadoId) e.empleadoId = 'Elegí el empleado responsable';
    const usados = items.filter((i) => i.insumoId !== '');
    if (usados.some((i) => !(Number(i.cantidad) > 0))) e.insumos = 'La cantidad de cada insumo debe ser mayor a 0';
    const fraccionado = usados.map((i) => (insumos.data ?? []).find((x) => x.id === i.insumoId)).find((x, k) => x && esEntera(x.unidad) && !Number.isInteger(Number(usados[k].cantidad)));
    if (fraccionado) e.insumos = `${fraccionado.nombre} se cuenta por unidades: la cantidad debe ser un número entero`;
    if (new Set(usados.map((i) => i.insumoId)).size !== usados.length) e.insumos = 'Hay insumos repetidos';
    if (observaciones.length > 500) e.observaciones = 'Máximo 500 caracteres';
    setErrores(e);
    if (Object.keys(e).length) return;

    setError(null);
    setEnviando(true);
    try {
      const r = await apiFetch<Resultado>('/servicios-realizados', {
        method: 'POST',
        body: JSON.stringify({
          vehiculoId,
          turnoId: turnoId ?? undefined,
          fechaRealizacion: fechaReal,
          kmAlMomento: kmNum,
          servicioIds,
          insumos: usados.map((i) => ({ insumoId: i.insumoId, cantidad: Number(i.cantidad) })),
          empleadoId,
          observaciones: observaciones.trim() || undefined,
          confirmar,
        }),
      });
      setAdvertencias(null);
      setResultado(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const d = datosDeError<{ advertencias?: { codigo: string; mensaje: string }[] }>(err);
      if (d?.codigo === 'ADVERTENCIAS') setAdvertencias(d.advertencias ?? []);
      else {
        setAdvertencias(null);
        if (d?.campo) setErrores({ [d.campo]: d.error ?? mensajeDeError(err) });
        setError(mensajeDeError(err));
      }
    } finally {
      setEnviando(false);
    }
  };

  const nuevo = () => {
    setResultado(null);
    setServicioIds([]);
    setItems([]);
    setObservaciones('');
    setTurnoId(null);
    setKmActual(null);
    setQuery({});
    setPatente('');
  };

  const v = prep.data?.vehiculo;

  return (
    <div className="page">
      <EncabezadoPagina eyebrow="SERVICIOS" titulo="Registrar servicio realizado" texto="Se descuentan los insumos del stock y se actualiza el kilometraje del vehículo." />

      {resultado && (
        <Alert variant="success">
          <strong>Servicio registrado (#{resultado.detalle.id}).</strong> Total {pesos(Number(resultado.detalle.total))}.
          {(resultado.detalle.kmProximoService || resultado.detalle.fechaProximoService) && (
            <> Próximo service estimado: {[resultado.detalle.kmProximoService && km(resultado.detalle.kmProximoService), resultado.detalle.fechaProximoService && fecha(resultado.detalle.fechaProximoService)].filter(Boolean).join(' o ')}.</>
          )}
          {resultado.insumosCriticos.length > 0 && (
            <div className="mt-2"><EtiquetaAlerta>Stock bajo el umbral mínimo</EtiquetaAlerta> {resultado.insumosCriticos.join(', ')}. <Link to="/stock">Ver stock</Link></div>
          )}
          <div className="mt-2 d-flex gap-2">
            {v && <Link to={`/vehiculos/${v.id}/historial`} className="btn-sgi-ghost">Ver historial</Link>}
            <button type="button" className="btn-sgi-ghost" onClick={nuevo}>Registrar otro</button>
          </div>
        </Alert>
      )}
      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}

      <div className="card-sgi mb-3">
        <div className="card-sgi-body">
          <h5 className="mb-3"><span className="paso">1</span>Vehículo</h5>
          {!vehiculoId ? (
            <Form noValidate onSubmit={buscar}>
              <Form.Label htmlFor="rs-patente">Patente <span className="obligatorio">*</span></Form.Label>
              <InputGroup style={{ maxWidth: 420 }}>
                <Form.Control id="rs-patente" placeholder="AAA123 o AB123CD" value={patente} onChange={(e) => setPatente(e.target.value.toUpperCase())} isInvalid={!!errorBusqueda} autoFocus />
                <BotonCarga type="submit" cargando={buscando}><FiSearch /> Buscar</BotonCarga>
              </InputGroup>
              {errorBusqueda && <div className="campo-error">{errorBusqueda}</div>}
            </Form>
          ) : prep.loading ? <Cargando /> : prep.error ? <Alert variant="danger">{prep.error}</Alert> : v && (
            <div className="d-flex flex-wrap align-items-center gap-3">
              <Patente patente={v.patente} a={`/vehiculos/${v.id}`} />
              <div>
                <strong>{v.marca} {v.modelo} ({v.anio})</strong>
                <div className="small text-muted">{apellidoNombre(v.cliente)} · último km registrado {km(v.km)}</div>
              </div>
              {!resultado && <button type="button" className="btn-sgi-ghost ms-auto" onClick={nuevo}>Cambiar vehículo</button>}
              {!v.activo && <Alert variant="warning" className="w-100 mb-0">El vehículo está inactivo: no se pueden registrar servicios.</Alert>}
            </div>
          )}
        </div>
      </div>

      {v && v.activo && !resultado && (
        <>
          <LeyendaObligatorios />
          <div className="card-sgi mb-3">
            <div className="card-sgi-body">
              <h5 className="mb-3"><span className="paso">2</span>Datos del servicio</h5>
              <Row>
                <Col md={4}>
                  <Campo id="rs-turno" label="Turno asociado" ayuda={prep.data!.turnos.length === 0 ? 'Sin turnos hoy (servicio sin turno)' : undefined}>
                    <Form.Select value={turnoId ?? ''} onChange={(e) => {
                      const id = e.target.value ? Number(e.target.value) : null;
                      setTurnoId(id);
                      const t = prep.data!.turnos.find((x) => x.id === id);
                      if (t) elegirServicios([...new Set([...servicioIds, ...t.servicios.map((s) => s.servicioId)])]);
                    }}>
                      <option value="">Sin turno</option>
                      {prep.data!.turnos.map((t) => <option key={t.id} value={t.id}>#{t.id} · {t.hora} · {nombresServicios(t.servicios)}</option>)}
                    </Form.Select>
                  </Campo>
                </Col>
                <Col md={4}>
                  <Campo id="rs-fecha" label="Fecha de realización" obligatorio error={errores.fechaRealizacion}>
                    <Form.Control type="date" max={hoyAR()} value={fechaReal} onChange={(e) => setFechaReal(e.target.value)} isInvalid={!!errores.fechaRealizacion} />
                  </Campo>
                </Col>
                <Col md={4}>
                  <Campo id="rs-km" label="Kilometraje actual" obligatorio error={errores.kmAlMomento}>
                    <Form.Control type="number" min={0} inputMode="numeric" value={kmActual} onChange={(e) => setKmActual(e.target.value)} isInvalid={!!errores.kmAlMomento} />
                  </Campo>
                </Col>
                <Col md={6}>
                  <Campo id="rs-empleado" label="Empleado responsable" obligatorio error={errores.empleadoId}>
                    <Form.Select value={empleadoId} onChange={(e) => setEmpleadoId(e.target.value ? Number(e.target.value) : '')} isInvalid={!!errores.empleadoId}>
                      <option value="">Elegí...</option>
                      {(empleados.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.apellido}, {x.nombre} · {x.legajo}</option>)}
                    </Form.Select>
                  </Campo>
                </Col>
              </Row>

              <fieldset className="mb-3">
                <legend className="form-label">Servicios realizados <span className="obligatorio">*</span></legend>
                {servicios.loading ? <Cargando /> : (
                  <Row className="g-2">
                    {(servicios.data ?? []).map((s) => (
                      <Col md={6} lg={4} key={s.id}>
                        <button type="button" className={`opcion${servicioIds.includes(s.id) ? ' elegida' : ''}`} onClick={() => alternarServicio(s.id)} aria-pressed={servicioIds.includes(s.id)}>
                          <div className="fw-bold">{s.nombre}</div>
                          <div className="small text-muted">{s.tipo === 'COMBO' ? 'Combo · ' : ''}{s.duracionMin} min · {pesos(s.precio)}</div>
                        </button>
                      </Col>
                    ))}
                  </Row>
                )}
                {errores.servicioIds && <div className="campo-error">{errores.servicioIds}</div>}
              </fieldset>
            </div>
          </div>

          <div className="card-sgi mb-3">
            <div className="card-sgi-body">
              <h5 className="mb-1"><span className="paso">3</span>Insumos utilizados</h5>
              <p className="small text-muted">Se sugieren los insumos habituales de los servicios elegidos. Ajustá las cantidades reales.</p>
              {items.map((it, i) => {
                const ins = insumos.data?.find((x) => x.id === it.insumoId);
                const insuficiente = ins && Number(it.cantidad) > Number(ins.stockActual);
                return (
                  <Row key={i} className="g-2 align-items-center mb-2">
                    <Col md={6}>
                      <Form.Select aria-label="Insumo" value={it.insumoId} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, insumoId: e.target.value ? Number(e.target.value) : '' } : x)))}>
                        <option value="">Elegí el insumo...</option>
                        {(insumos.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.marca ? ` ${x.marca}` : ''} · stock {conUnidad(x.stockActual, x.unidad)}</option>)}
                      </Form.Select>
                    </Col>
                    <Col xs={8} md={3}>
                      <InputGroup>
                        <Form.Control type="number" min={0} step={ins ? pasoCantidad(ins.unidad) : '0.01'} aria-label="Cantidad" value={it.cantidad} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, cantidad: e.target.value } : x)))} />
                        {ins && <InputGroup.Text>{TEXTO_UNIDAD[ins.unidad]}</InputGroup.Text>}
                      </InputGroup>
                    </Col>
                    <Col xs={4} md={3} className="d-flex align-items-center gap-2">
                      <button type="button" className="btn-sgi-ghost" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Quitar insumo"><FiTrash2 /></button>
                      {insuficiente && <EtiquetaAlerta>Stock insuficiente</EtiquetaAlerta>}
                    </Col>
                  </Row>
                );
              })}
              {errores.insumos && <div className="campo-error mb-2">{errores.insumos}</div>}
              <button type="button" className="btn-sgi-ghost" onClick={() => setItems([...items, { insumoId: '', cantidad: '1' }])}><FiPlus /> Agregar insumo</button>
            </div>
          </div>

          <div className="card-sgi mb-3">
            <div className="card-sgi-body">
              <Campo id="rs-obs" label="Observaciones" error={errores.observaciones} ayuda={`${observaciones.length}/500`} className="mb-0">
                <Form.Control as="textarea" rows={2} maxLength={500} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </Campo>
            </div>
          </div>

          <div className="resumen-turno">
            <div>
              <small>TOTAL ESTIMADO</small>
              <h4>{servicioIds.length} servicio(s) · {items.filter((i) => i.insumoId !== '').length} insumo(s)</h4>
              <small>Si hay turno asociado, se respeta el precio pactado.</small>
            </div>
            <div className="text-end">
              <div className="resumen-total">{pesos(total)}</div>
              <BotonCarga type="button" className="btn-sgi mt-2" cargando={enviando} onClick={() => guardar(false)}>Guardar servicio</BotonCarga>
            </div>
          </div>
        </>
      )}

      <ModalConfirmacion
        abierto={advertencias !== null}
        titulo="Revisá antes de guardar"
        textoConfirmar="Guardar igualmente"
        cargando={enviando}
        onCancelar={() => setAdvertencias(null)}
        onConfirmar={() => guardar(true)}
      >
        <ul className="mb-0">
          {(advertencias ?? []).map((a, i) => <li key={i}>{a.mensaje}</li>)}
        </ul>
      </ModalConfirmacion>
    </div>
  );
}
