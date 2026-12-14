import { useState } from 'react';
import { Alert, Col, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { FiArchive, FiEdit2, FiList, FiPlus, FiSliders, FiTruck } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo, EtiquetaAlerta } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { cantidad as conUnidad, datosDeError, esEntera, fecha, fechaHora, hoyAR, mensajeDeError, numeroSegunUnidad, pasoCantidad, pesos, TEXTO_UNIDAD } from '../../utils/formato';
import type { Insumo, Unidad } from '../../types';

type Modo = 'nuevo' | 'editar' | 'ajuste' | 'ingreso' | 'movimientos';

/** CU-SER-06 Gestionar Stock de Insumos (Administrador) y CU-SER-07 Registrar Ingreso (personal). */
export function Stock() {
  const { tieneRol } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const [texto, setTexto] = useState('');
  const [criticos, setCriticos] = useState(false);
  const [estado, setEstado] = useState('true');
  const t = useDebounce(texto.trim(), 300);
  const params = new URLSearchParams();
  if (t) params.set('texto', t);
  if (criticos) params.set('criticos', 'true');
  if (estado) params.set('activo', estado);
  const { data, loading, error, recargar } = useFetch<Insumo[]>(`/insumos?${params}`);
  const [accion, setAccion] = useState<{ modo: Modo; insumo: Insumo | null } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const bajos = (data ?? []).filter((i) => i.estado === 'BAJO_UMBRAL' && i.activo).length;

  const hecho = (msj: string) => {
    setAccion(null);
    setAviso(msj);
    recargar();
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="SERVICIOS"
        titulo="Stock de insumos"
        texto="Los servicios registrados descuentan del stock. Los insumos bajo el umbral mínimo se resaltan."
        acciones={esAdmin && <button type="button" className="btn-sgi" onClick={() => setAccion({ modo: 'nuevo', insumo: null })}><FiPlus /> Nuevo insumo</button>}
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {bajos > 0 && !criticos && (
        <Alert variant="warning" className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span><strong>{bajos} insumo(s)</strong> bajo el umbral mínimo.</span>
          <button type="button" className="btn-sgi-ghost" onClick={() => setCriticos(true)}>Ver solo críticos</button>
        </Alert>
      )}
      <div className="card-sgi">
        <div className="filtros">
          <div className="flex-grow-1">
            <Form.Label htmlFor="s-texto">Buscar</Form.Label>
            <Form.Control id="s-texto" placeholder="Nombre o marca" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div>
            <Form.Label htmlFor="s-estado">Estado</Form.Label>
            <Form.Select id="s-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
              <option value="">Todos</option>
            </Form.Select>
          </div>
          <Form.Check type="switch" id="s-criticos" label="Solo bajo umbral" checked={criticos} onChange={(e) => setCriticos(e.target.checked)} className="mb-2" />
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Insumos"
            filas={data ?? []}
            clave={(i) => i.id}
            ordenInicial={{ columna: 0, sentido: 'asc' }}
            claseFila={(i) => (i.pendienteRegularizacion ? 'fila-critica' : i.estado === 'BAJO_UMBRAL' ? 'fila-aviso' : undefined)}
            columnas={[
              { titulo: 'Insumo', celda: (i) => <><strong>{i.nombre}</strong>{i.marca && <div className="small text-muted">{i.marca}</div>}</>, orden: (i) => `${i.nombre} ${i.marca}` },
              { titulo: 'Stock', className: 'text-end', celda: (i) => conUnidad(i.stockActual, i.unidad), orden: (i) => Number(i.stockActual) },
              { titulo: 'Umbral', className: 'text-end', celda: (i) => conUnidad(i.umbralMinimo, i.unidad), ocultarMovil: true },
              {
                titulo: 'Estado',
                celda: (i) => (
                  <div className="d-flex flex-wrap gap-1">
                    {!i.activo ? <EtiquetaActivo activo={false} /> : i.pendienteRegularizacion ? <EtiquetaAlerta tipo="peligro">Pendiente de regularización</EtiquetaAlerta> : i.estado === 'BAJO_UMBRAL' ? <EtiquetaAlerta>Bajo umbral</EtiquetaAlerta> : <EtiquetaActivo activo textos={['OK', '']} />}
                  </div>
                ),
                orden: (i) => (i.pendienteRegularizacion ? 0 : i.estado === 'BAJO_UMBRAL' ? 1 : 2),
              },
              { titulo: 'Próximo service', celda: (i) => [i.intervaloKm && `${i.intervaloKm.toLocaleString('es-AR')} km`, i.intervaloMeses && `${i.intervaloMeses} meses`].filter(Boolean).join(' / ') || '—', ocultarMovil: true },
              {
                titulo: 'Acciones',
                className: 'text-end',
                celda: (i) => (
                  <div className="d-flex gap-1 justify-content-end flex-wrap">
                    <button type="button" className="btn-sgi-ghost" title="Registrar ingreso" onClick={() => setAccion({ modo: 'ingreso', insumo: i })}><FiTruck /> Ingreso</button>
                    {esAdmin && <button type="button" className="btn-sgi-ghost" title="Ajustar stock" aria-label="Ajustar stock" onClick={() => setAccion({ modo: 'ajuste', insumo: i })}><FiSliders /></button>}
                    {esAdmin && <button type="button" className="btn-sgi-ghost" title="Editar umbral e intervalos" aria-label="Editar" onClick={() => setAccion({ modo: 'editar', insumo: i })}><FiEdit2 /></button>}
                    <button type="button" className="btn-sgi-ghost" title="Movimientos" aria-label="Movimientos" onClick={() => setAccion({ modo: 'movimientos', insumo: i })}><FiList /></button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      {accion?.modo === 'nuevo' && <ModalInsumo onCerrar={() => setAccion(null)} onHecho={hecho} />}
      {accion?.modo === 'editar' && accion.insumo && <ModalInsumo insumo={accion.insumo} onCerrar={() => setAccion(null)} onHecho={hecho} />}
      {accion?.modo === 'ajuste' && accion.insumo && <ModalAjuste insumo={accion.insumo} onCerrar={() => setAccion(null)} onHecho={hecho} />}
      {accion?.modo === 'ingreso' && accion.insumo && <ModalIngreso insumo={accion.insumo} onCerrar={() => setAccion(null)} onHecho={hecho} />}
      {accion?.modo === 'movimientos' && accion.insumo && <ModalMovimientos insumo={accion.insumo} onCerrar={() => setAccion(null)} />}
    </div>
  );
}

/** Formulario con validación simple campo a campo; devuelve los errores encontrados. */
function useErrores() {
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const manejar = (err: unknown) => {
    const d = datosDeError<{ detalles?: { campo: string; mensaje: string }[] }>(err);
    const porCampo: Record<string, string> = {};
    if (d?.campo) porCampo[d.campo] = d.error ?? mensajeDeError(err);
    d?.detalles?.forEach((x) => (porCampo[x.campo] = x.mensaje));
    setErrores(porCampo);
    if (!Object.keys(porCampo).length) setError(mensajeDeError(err));
  };
  return { errores, setErrores, error, setError, manejar };
}

const esDecimal = (v: string) => v !== '' && Number(v) >= 0 && /^\d+([.,]\d{1,2})?$/.test(v);
/** Cantidad válida para la unidad: entera si se cuenta por unidades (un filtro no se fracciona). */
const esCantidad = (v: string, u: Unidad) => (esEntera(u) ? /^\d+$/.test(v) : esDecimal(v));
const ERROR_CANTIDAD = (u: Unidad) => (esEntera(u) ? 'Ingresá un número entero mayor o igual a 0 (se cuenta por unidades)' : 'Ingresá un número mayor o igual a 0 (máx. 2 decimales)');
const aNumero = (v: string) => Number(v.replace(',', '.'));

function ModalInsumo({ insumo, onCerrar, onHecho }: { insumo?: Insumo; onCerrar: () => void; onHecho: (m: string) => void }) {
  const [nombre, setNombre] = useState(insumo?.nombre ?? '');
  const [marca, setMarca] = useState(insumo?.marca ?? '');
  const [unidad, setUnidad] = useState<Unidad>(insumo?.unidad ?? 'L');
  const [stockInicial, setStockInicial] = useState('0');
  const [umbral, setUmbral] = useState(insumo ? String(Number(insumo.umbralMinimo)) : '');
  const [intKm, setIntKm] = useState(insumo?.intervaloKm ? String(insumo.intervaloKm) : '');
  const [intMeses, setIntMeses] = useState(insumo?.intervaloMeses ? String(insumo.intervaloMeses) : '');
  const [activo, setActivo] = useState(insumo?.activo ?? true);
  const [enviando, setEnviando] = useState(false);
  const { errores, setErrores, error, setError, manejar } = useErrores();

  const guardar = async () => {
    const e: Record<string, string> = {};
    if (!insumo) {
      if (nombre.trim().length < 2 || nombre.trim().length > 60) e.nombre = 'El nombre debe tener entre 2 y 60 caracteres';
      if (marca.length > 40) e.marca = 'La marca no puede superar los 40 caracteres';
      if (!esCantidad(stockInicial, unidad)) e.stockInicial = ERROR_CANTIDAD(unidad);
    }
    if (!esCantidad(umbral, unidad)) e.umbralMinimo = ERROR_CANTIDAD(unidad);
    if (intKm && (!/^\d+$/.test(intKm) || Number(intKm) <= 0 || Number(intKm) > 100000)) e.intervaloKm = 'Entero entre 1 y 100.000';
    if (intMeses && (!/^\d+$/.test(intMeses) || Number(intMeses) <= 0 || Number(intMeses) > 36)) e.intervaloMeses = 'Entero entre 1 y 36';
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    setEnviando(true);
    const comunes = { umbralMinimo: aNumero(umbral), intervaloKm: intKm ? Number(intKm) : null, intervaloMeses: intMeses ? Number(intMeses) : null };
    try {
      if (insumo) {
        await apiFetch(`/insumos/${insumo.id}`, { method: 'PUT', body: JSON.stringify({ ...comunes, activo }) });
        onHecho('Insumo actualizado');
      } else {
        await apiFetch('/insumos', { method: 'POST', body: JSON.stringify({ ...comunes, nombre: nombre.trim(), marca: marca.trim(), unidad, stockInicial: aNumero(stockInicial) }) });
        onHecho('Insumo creado');
      }
    } catch (err) {
      manejar(err);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered>
      <Modal.Header closeButton><Modal.Title className="fs-5">{insumo ? `Editar ${insumo.nombre}` : 'Nuevo insumo'}</Modal.Title></Modal.Header>
      <Modal.Body>
        <LeyendaObligatorios />
        {error && <Alert variant="danger">{error}</Alert>}
        {!insumo && (
          <Row>
            <Col sm={7}><Campo id="i-nombre" label="Nombre" obligatorio error={errores.nombre}><Form.Control value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} isInvalid={!!errores.nombre} /></Campo></Col>
            <Col sm={5}><Campo id="i-marca" label="Marca" error={errores.marca}><Form.Control value={marca} maxLength={40} onChange={(e) => setMarca(e.target.value)} /></Campo></Col>
            <Col sm={6}>
              <Campo id="i-unidad" label="Unidad de medida" obligatorio>
                <Form.Select value={unidad} onChange={(e) => setUnidad(e.target.value as Unidad)}>
                  <option value="L">Litros</option><option value="UNIDAD">Unidades</option><option value="KG">Kilogramos</option>
                </Form.Select>
              </Campo>
            </Col>
            <Col sm={6}><Campo id="i-stock" label="Stock inicial" obligatorio error={errores.stockInicial}><Form.Control type="number" min={0} step={pasoCantidad(unidad)} inputMode={esEntera(unidad) ? 'numeric' : 'decimal'} value={stockInicial} onChange={(e) => setStockInicial(e.target.value)} isInvalid={!!errores.stockInicial} /></Campo></Col>
          </Row>
        )}
        <Campo id="i-umbral" label="Umbral mínimo" obligatorio error={errores.umbralMinimo} ayuda="Por debajo de este valor el insumo se marca como crítico">
          <Form.Control type="number" min={0} step={pasoCantidad(unidad)} inputMode={esEntera(unidad) ? 'numeric' : 'decimal'} value={umbral} onChange={(e) => setUmbral(e.target.value)} isInvalid={!!errores.umbralMinimo} />
        </Campo>
        <Row>
          <Col sm={6}><Campo id="i-km" label="Intervalo de service (km)" error={errores.intervaloKm}><Form.Control type="number" min={1} value={intKm} onChange={(e) => setIntKm(e.target.value)} isInvalid={!!errores.intervaloKm} /></Campo></Col>
          <Col sm={6}><Campo id="i-meses" label="Intervalo (meses)" error={errores.intervaloMeses}><Form.Control type="number" min={1} value={intMeses} onChange={(e) => setIntMeses(e.target.value)} isInvalid={!!errores.intervaloMeses} /></Campo></Col>
        </Row>
        <p className="small text-muted">Los intervalos se usan para estimar el próximo service del vehículo (aceites y filtros).</p>
        {insumo && <Form.Check type="switch" id="i-activo" label="Insumo activo" checked={activo} onChange={(e) => setActivo(e.target.checked)} />}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={guardar}>Guardar</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}

const MOTIVO_AJUSTE = { INVENTARIO_FISICO: 'Inventario físico', MERMA: 'Merma', CORRECCION: 'Corrección' };

function ModalAjuste({ insumo, onCerrar, onHecho }: { insumo: Insumo; onCerrar: () => void; onHecho: (m: string) => void }) {
  const [nuevo, setNuevo] = useState(String(Number(insumo.stockActual)));
  const [motivo, setMotivo] = useState('');
  const [obs, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { errores, setErrores, error, setError, manejar } = useErrores();

  const guardar = async () => {
    const e: Record<string, string> = {};
    if (!esCantidad(nuevo, insumo.unidad)) e.nuevoStock = ERROR_CANTIDAD(insumo.unidad);
    else if (aNumero(nuevo) === Number(insumo.stockActual)) e.nuevoStock = 'El nuevo stock es igual al actual';
    if (!motivo) e.motivo = 'Elegí el motivo del ajuste';
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    setEnviando(true);
    try {
      await apiFetch(`/insumos/${insumo.id}/ajuste`, { method: 'POST', body: JSON.stringify({ nuevoStock: aNumero(nuevo), motivo, observacion: obs.trim() || undefined }) });
      onHecho(`Stock de ${insumo.nombre} ajustado`);
    } catch (err) {
      manejar(err);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered>
      <Modal.Header closeButton><Modal.Title className="fs-5">Ajustar stock · {insumo.nombre} {insumo.marca}</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <p>Stock actual: <strong>{conUnidad(insumo.stockActual, insumo.unidad)}</strong></p>
        <Campo id="aj-nuevo" label="Nuevo stock" obligatorio error={errores.nuevoStock}>
          <InputGroup>
            <Form.Control type="number" min={0} step={pasoCantidad(insumo.unidad)} value={nuevo} onChange={(e) => setNuevo(e.target.value)} isInvalid={!!errores.nuevoStock} />
            <InputGroup.Text>{TEXTO_UNIDAD[insumo.unidad]}</InputGroup.Text>
          </InputGroup>
        </Campo>
        <Campo id="aj-motivo" label="Motivo" obligatorio error={errores.motivo}>
          <Form.Select value={motivo} onChange={(e) => setMotivo(e.target.value)} isInvalid={!!errores.motivo}>
            <option value="">Elegí el motivo...</option>
            {Object.entries(MOTIVO_AJUSTE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Form.Select>
        </Campo>
        <Campo id="aj-obs" label="Observación" className="mb-0"><Form.Control maxLength={250} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={guardar}>Ajustar</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}

function ModalIngreso({ insumo, onCerrar, onHecho }: { insumo: Insumo; onCerrar: () => void; onHecho: (m: string) => void }) {
  const [cantidad, setCantidad] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState(hoyAR());
  const [proveedor, setProveedor] = useState('');
  const [remito, setRemito] = useState('');
  const [costo, setCosto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { errores, setErrores, error, setError, manejar } = useErrores();

  const guardar = async () => {
    const e: Record<string, string> = {};
    if (!esCantidad(cantidad, insumo.unidad) || aNumero(cantidad) <= 0) {
      e.cantidad = esEntera(insumo.unidad) ? 'La cantidad debe ser un número entero mayor a 0 (se cuenta por unidades)' : 'La cantidad debe ser mayor a 0 (máx. 2 decimales)';
    }
    if (!fechaIngreso) e.fechaIngreso = 'La fecha es obligatoria';
    else if (fechaIngreso > hoyAR()) e.fechaIngreso = 'La fecha de ingreso no puede ser posterior a hoy';
    if (costo && !esDecimal(costo)) e.costoUnitario = 'Ingresá un importe válido (máx. 2 decimales)';
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    setEnviando(true);
    try {
      await apiFetch(`/insumos/${insumo.id}/ingreso`, {
        method: 'POST',
        body: JSON.stringify({ cantidad: aNumero(cantidad), fechaIngreso, proveedor: proveedor.trim() || undefined, remito: remito.trim() || undefined, costoUnitario: costo ? aNumero(costo) : null }),
      });
      onHecho(`Ingreso registrado: ${conUnidad(aNumero(cantidad), insumo.unidad)} de ${insumo.nombre}`);
    } catch (err) {
      manejar(err);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered>
      <Modal.Header closeButton><Modal.Title className="fs-5">Registrar ingreso · {insumo.nombre} {insumo.marca}</Modal.Title></Modal.Header>
      <Modal.Body>
        <LeyendaObligatorios />
        {error && <Alert variant="danger">{error}</Alert>}
        <Row>
          <Col sm={6}>
            <Campo id="in-cant" label="Cantidad recibida" obligatorio error={errores.cantidad}>
              <InputGroup>
                <Form.Control type="number" min={0} step={pasoCantidad(insumo.unidad)} value={cantidad} onChange={(e) => setCantidad(e.target.value)} isInvalid={!!errores.cantidad} autoFocus />
                <InputGroup.Text>{TEXTO_UNIDAD[insumo.unidad]}</InputGroup.Text>
              </InputGroup>
            </Campo>
          </Col>
          <Col sm={6}><Campo id="in-fecha" label="Fecha de ingreso" obligatorio error={errores.fechaIngreso}><Form.Control type="date" max={hoyAR()} value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} isInvalid={!!errores.fechaIngreso} /></Campo></Col>
          <Col sm={6}><Campo id="in-prov" label="Proveedor"><Form.Control maxLength={60} value={proveedor} onChange={(e) => setProveedor(e.target.value)} /></Campo></Col>
          <Col sm={6}><Campo id="in-remito" label="N.º de remito"><Form.Control maxLength={30} value={remito} onChange={(e) => setRemito(e.target.value)} /></Campo></Col>
          <Col sm={6}><Campo id="in-costo" label="Costo unitario" error={errores.costoUnitario} className="mb-0"><InputGroup><InputGroup.Text>$</InputGroup.Text><Form.Control type="number" min={0} step="0.01" value={costo} onChange={(e) => setCosto(e.target.value)} isInvalid={!!errores.costoUnitario} /></InputGroup></Campo></Col>
        </Row>
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={guardar}><FiArchive /> Registrar ingreso</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}

interface Movimiento {
  id: number;
  tipo: 'INGRESO' | 'EGRESO' | 'AJUSTE';
  cantidad: string;
  stockResultante: string;
  motivoAjuste: keyof typeof MOTIVO_AJUSTE | null;
  observacion: string | null;
  proveedor: string | null;
  remito: string | null;
  costoUnitario: string | null;
  fecha: string;
  fechaIngreso: string | null;
  usuario: { nombre: string; apellido: string } | null;
  detalle: { id: number; vehiculo: { patente: string } } | null;
}

function ModalMovimientos({ insumo, onCerrar }: { insumo: Insumo; onCerrar: () => void }) {
  const { data, loading, error } = useFetch<Movimiento[]>(`/insumos/${insumo.id}/movimientos`);
  const TIPO = { INGRESO: 'Ingreso', EGRESO: 'Egreso (servicio)', AJUSTE: 'Ajuste' };
  return (
    <Modal show onHide={onCerrar} centered size="xl">
      <Modal.Header closeButton><Modal.Title className="fs-5">Movimientos · {insumo.nombre} {insumo.marca}</Modal.Title></Modal.Header>
      <Modal.Body className="p-0">
        {loading ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Movimientos de stock"
            filas={data ?? []}
            clave={(m) => m.id}
            vacio="Sin movimientos"
            columnas={[
              { titulo: 'Fecha', celda: (m) => (m.fechaIngreso ? fecha(m.fechaIngreso) : fechaHora(m.fecha)), orden: (m) => m.fecha },
              { titulo: 'Tipo', celda: (m) => TIPO[m.tipo], orden: (m) => m.tipo },
              { titulo: 'Cantidad', className: 'text-end', celda: (m) => `${Number(m.cantidad) > 0 ? '+' : ''}${numeroSegunUnidad(m.cantidad, insumo.unidad)}` },
              { titulo: 'Stock resultante', className: 'text-end', celda: (m) => numeroSegunUnidad(m.stockResultante, insumo.unidad) },
              {
                titulo: 'Detalle',
                celda: (m) =>
                  [
                    m.motivoAjuste && MOTIVO_AJUSTE[m.motivoAjuste],
                    m.detalle && `Servicio #${m.detalle.id} (${m.detalle.vehiculo.patente})`,
                    m.proveedor && `Proveedor: ${m.proveedor}`,
                    m.remito && `Remito ${m.remito}`,
                    m.costoUnitario && `Costo ${pesos(Number(m.costoUnitario))}`,
                    m.observacion,
                  ].filter(Boolean).join(' · ') || '—',
              },
              { titulo: 'Usuario', celda: (m) => (m.usuario ? `${m.usuario.nombre} ${m.usuario.apellido}` : '—'), ocultarMovil: true },
            ]}
          />
        )}
      </Modal.Body>
    </Modal>
  );
}
