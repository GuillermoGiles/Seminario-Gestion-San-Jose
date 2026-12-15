import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Col, Form, InputGroup, Row } from 'react-bootstrap';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { MarcoFormulario } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando } from '../../components/Estado';
import { BotonCarga, ModalConfirmacion } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch } from '../../services/api';
import { datosDeError, esEntera, mensajeDeError, pasoCantidad, TEXTO_UNIDAD } from '../../utils/formato';
import type { Insumo, Servicio, TipoServicio } from '../../types';

type Item = { insumoId: number | ''; cantidad: string };

/** CU-SER-03: alta y modificación de servicios y combos. */
export function ServicioForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const edicion = Boolean(id);
  const servicios = useFetch<Servicio[]>('/servicios?tipo=SERVICIO');
  const insumos = useFetch<Insumo[]>('/insumos?activo=true');
  const [cargando, setCargando] = useState(edicion);

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [tipo, setTipo] = useState<TipoServicio>('SERVICIO');
  const [duracion, setDuracion] = useState('');
  const [precio, setPrecio] = useState('');
  const [incluye, setIncluye] = useState<number[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [activo, setActivo] = useState(true);
  const [esLavado, setEsLavado] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    apiFetch<Servicio>(`/servicios/${id}`)
      .then((s) => {
        setNombre(s.nombre);
        setDescripcion(s.descripcion ?? '');
        setTipo(s.tipo);
        setDuracion(String(s.duracionMin));
        setIncluye(s.incluye.map((i) => i.servicioId));
        setItems(s.insumos.map((i) => ({ insumoId: i.insumoId, cantidad: String(Number(i.cantidad)) })));
        setActivo(s.activo);
        setEsLavado(s.esLavado);
      })
      .catch((err) => setError(mensajeDeError(err)))
      .finally(() => setCargando(false));
  }, [id]);

  const guardar = async (conf = false) => {
    const e: Record<string, string> = {};
    if (nombre.trim().length < 3 || nombre.trim().length > 60) e.nombre = 'El nombre debe tener entre 3 y 60 caracteres';
    if (descripcion.length > 300) e.descripcion = 'Máximo 300 caracteres';
    const dur = Number(duracion);
    if (!Number.isInteger(dur) || dur < 5 || dur > 480) e.duracionMin = 'La duración debe ser un entero entre 5 y 480 minutos';
    if (!edicion && !(Number(precio) > 0 && /^\d+(\.\d{1,2})?$/.test(precio))) e.precio = 'El precio debe ser mayor a 0 (máx. 2 decimales)';
    if (tipo === 'COMBO' && incluye.length < 2) e.incluye = 'Un combo debe incluir al menos 2 servicios';
    const usados = items.filter((i) => i.insumoId !== '');
    if (usados.some((i) => !(Number(i.cantidad) > 0))) e.insumos = 'La cantidad de cada insumo debe ser mayor a 0';
    const fraccionado = usados.map((i) => (insumos.data ?? []).find((x) => x.id === i.insumoId)).find((x, k) => x && esEntera(x.unidad) && !Number.isInteger(Number(usados[k].cantidad)));
    if (fraccionado) e.insumos = `${fraccionado.nombre} se cuenta por unidades: la cantidad debe ser un número entero`;
    if (new Set(usados.map((i) => i.insumoId)).size !== usados.length) e.insumos = 'Hay insumos repetidos';
    setErrores(e);
    if (Object.keys(e).length) return;

    setError(null);
    setEnviando(true);
    const cuerpo = {
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || undefined,
      tipo,
      duracionMin: dur,
      incluye: tipo === 'COMBO' ? incluye : [],
      insumos: usados.map((i) => ({ insumoId: i.insumoId, cantidad: Number(i.cantidad) })),
      activo,
      esLavado: tipo === 'SERVICIO' && esLavado,
      confirmar: conf,
      ...(edicion ? {} : { precio: Number(precio) }),
    };
    try {
      await apiFetch(edicion ? `/servicios/${id}` : '/servicios', { method: edicion ? 'PUT' : 'POST', body: JSON.stringify(cuerpo) });
      navigate('/catalogo', { state: { aviso: edicion ? 'Servicio actualizado' : 'Servicio creado' } });
    } catch (err) {
      const d = datosDeError<{ detalles?: { campo: string; mensaje: string }[] }>(err);
      if (d?.codigo === 'TURNOS_FUTUROS') return setConfirmar(mensajeDeError(err));
      const porCampo: Record<string, string> = {};
      if (d?.campo) porCampo[d.campo] = d.error ?? mensajeDeError(err);
      d?.detalles?.forEach((x) => (porCampo[x.campo] = x.mensaje));
      setErrores(porCampo);
      if (!Object.keys(porCampo).length) setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (cargando) return <Cargando />;
  const simples = (servicios.data ?? []).filter((s) => String(s.id) !== id && (s.activo || incluye.includes(s.id)));

  return (
    <MarcoFormulario titulo={edicion ? 'Editar servicio' : 'Nuevo servicio'} subtitulo={edicion ? 'El precio se modifica desde "Precios".' : undefined} error={error} onCerrarError={() => setError(null)} ancho={760}>
      <LeyendaObligatorios />
      <Row>
        <Col md={8}><Campo id="sv-nombre" label="Nombre" obligatorio error={errores.nombre}><Form.Control maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} isInvalid={!!errores.nombre} /></Campo></Col>
        <Col md={4}>
          <Campo id="sv-tipo" label="Tipo" obligatorio error={errores.tipo}>
            <Form.Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoServicio)}>
              <option value="SERVICIO">Servicio simple</option>
              <option value="COMBO">Combo</option>
            </Form.Select>
          </Campo>
        </Col>
        <Col md={12}><Campo id="sv-desc" label="Descripción" error={errores.descripcion} ayuda={`${descripcion.length}/300`}><Form.Control as="textarea" rows={2} maxLength={300} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></Campo></Col>
        <Col md={4}><Campo id="sv-dur" label="Duración (min)" obligatorio error={errores.duracionMin}><Form.Control type="number" min={5} max={480} step={5} value={duracion} onChange={(e) => setDuracion(e.target.value)} isInvalid={!!errores.duracionMin} /></Campo></Col>
        {!edicion && (
          <Col md={4}>
            <Campo id="sv-precio" label="Precio" obligatorio error={errores.precio}>
              <InputGroup><InputGroup.Text>$</InputGroup.Text><Form.Control type="number" min={0} step="0.01" value={precio} onChange={(e) => setPrecio(e.target.value)} isInvalid={!!errores.precio} /></InputGroup>
            </Campo>
          </Col>
        )}
        <Col md={4} className="d-flex align-items-center"><Form.Check type="switch" id="sv-activo" label="Activo (disponible para reservar)" checked={activo} onChange={(e) => setActivo(e.target.checked)} /></Col>
        {tipo === 'SERVICIO' && (
          <Col md={8} className="d-flex align-items-center">
            <Form.Check type="checkbox" id="sv-lavado" label="Es un lavado (un turno admite un solo lavado, también si viene dentro de un combo)" checked={esLavado} onChange={(e) => setEsLavado(e.target.checked)} />
          </Col>
        )}
      </Row>

      {tipo === 'COMBO' && (
        <fieldset className="mb-3">
          <legend className="form-label">Servicios incluidos <span className="obligatorio">*</span></legend>
          <Row className="g-2">
            {simples.map((s) => (
              <Col md={6} key={s.id}>
                <Form.Check
                  type="checkbox"
                  id={`inc-${s.id}`}
                  label={`${s.nombre} (${s.duracionMin} min)`}
                  checked={incluye.includes(s.id)}
                  onChange={() => setIncluye((xs) => (xs.includes(s.id) ? xs.filter((x) => x !== s.id) : [...xs, s.id]))}
                />
              </Col>
            ))}
          </Row>
          {errores.incluye && <div className="campo-error">{errores.incluye}</div>}
        </fieldset>
      )}

      <fieldset className="mb-3">
        <legend className="form-label">Insumos habituales</legend>
        <p className="small text-muted">Se sugieren al registrar el servicio realizado.</p>
        {items.map((it, i) => {
          const ins = insumos.data?.find((x) => x.id === it.insumoId);
          return (
            <Row key={i} className="g-2 mb-2">
              <Col md={7}>
                <Form.Select aria-label="Insumo" value={it.insumoId} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, insumoId: e.target.value ? Number(e.target.value) : '' } : x)))}>
                  <option value="">Elegí el insumo...</option>
                  {(insumos.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.nombre} {x.marca}</option>)}
                </Form.Select>
              </Col>
              <Col xs={9} md={4}>
                <InputGroup>
                  <Form.Control type="number" min={0} step={ins ? pasoCantidad(ins.unidad) : '0.01'} aria-label="Cantidad" value={it.cantidad} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, cantidad: e.target.value } : x)))} />
                  {ins && <InputGroup.Text>{TEXTO_UNIDAD[ins.unidad]}</InputGroup.Text>}
                </InputGroup>
              </Col>
              <Col xs={3} md={1}><button type="button" className="btn-sgi-ghost" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Quitar insumo"><FiTrash2 /></button></Col>
            </Row>
          );
        })}
        {errores.insumos && <div className="campo-error mb-2">{errores.insumos}</div>}
        <button type="button" className="btn-sgi-ghost" onClick={() => setItems([...items, { insumoId: '', cantidad: '1' }])}><FiPlus /> Agregar insumo</button>
      </fieldset>

      {error && <Alert variant="danger">{error}</Alert>}
      <div className="d-flex gap-2 justify-content-end">
        <button type="button" className="btn-sgi-ghost" onClick={() => navigate('/catalogo')}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={() => guardar(false)}>Guardar</BotonCarga>
      </div>

      <ModalConfirmacion
        abierto={confirmar !== null}
        titulo="El servicio tiene turnos futuros"
        mensaje={confirmar}
        textoConfirmar="Guardar igualmente"
        onCancelar={() => setConfirmar(null)}
        onConfirmar={() => { setConfirmar(null); guardar(true); }}
      />
    </MarcoFormulario>
  );
}
