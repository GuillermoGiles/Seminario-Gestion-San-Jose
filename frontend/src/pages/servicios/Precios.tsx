import { useState } from 'react';
import { Alert, Col, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { FiDollarSign, FiPercent } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Campo } from '../../components/Campo';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch } from '../../services/api';
import { datosDeError, fecha, hoyAR, mensajeDeError, pesos } from '../../utils/formato';

interface FilaPrecio {
  id: number;
  nombre: string;
  tipo: 'SERVICIO' | 'COMBO';
  activo: boolean;
  precioVigente: number | null;
  vigenteDesde: string | null;
  programado: { precio: number; vigenteDesde: string } | null;
  historial: { id: number; precio: string; vigenteDesde: string; createdAt: string; usuario: { nombre: string; apellido: string } | null }[];
}

const redondear = (v: number) => Math.round(v * 100) / 100;

/** CU-SER-04 Actualizar Precios: individual o porcentual, con fecha de vigencia (RN-04: los turnos ya reservados mantienen su precio). */
export function Precios() {
  const { data, loading, error, recargar } = useFetch<FilaPrecio[]>('/servicios/precios');
  const [individual, setIndividual] = useState<FilaPrecio | null>(null);
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [porcentual, setPorcentual] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const alternar = (id: number) => setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const conPrecio = (data ?? []).filter((f) => f.precioVigente !== null);

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="SERVICIOS"
        titulo="Precios"
        texto="Los cambios rigen desde la fecha de vigencia. Los turnos ya reservados conservan el precio pactado."
        acciones={
          <button type="button" className="btn-sgi" disabled={seleccion.length === 0} onClick={() => setPorcentual(true)}>
            <FiPercent /> Ajuste porcentual ({seleccion.length})
          </button>
        }
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      <div className="card-sgi">
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <>
            <div className="filtros">
              <Form.Check
                type="checkbox"
                id="sel-todos"
                label="Seleccionar todos los que tienen precio"
                checked={conPrecio.length > 0 && seleccion.length === conPrecio.length}
                onChange={(e) => setSeleccion(e.target.checked ? conPrecio.map((f) => f.id) : [])}
              />
            </div>
            <Grilla
              titulo="Precios de los servicios"
              filas={data ?? []}
              clave={(f) => f.id}
              ordenInicial={{ columna: 1, sentido: 'asc' }}
              expandir={(f) => (
                <div className="small">
                  <strong>Historial de precios</strong>
                  <ul className="mb-0">
                    {f.historial.map((h) => (
                      <li key={h.id}>
                        {pesos(Number(h.precio))} desde {fecha(h.vigenteDesde)}
                        {h.usuario ? ` · cargado por ${h.usuario.nombre} ${h.usuario.apellido}` : ''} el {fecha(h.createdAt)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              columnas={[
                {
                  titulo: '',
                  celda: (f) => (
                    <Form.Check
                      aria-label={`Seleccionar ${f.nombre}`}
                      checked={seleccion.includes(f.id)}
                      disabled={f.precioVigente === null}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => alternar(f.id)}
                    />
                  ),
                },
                { titulo: 'Servicio', celda: (f) => <><strong>{f.nombre}</strong> <span className="small text-muted">{f.tipo === 'COMBO' ? 'Combo' : ''}</span></>, orden: (f) => f.nombre },
                { titulo: 'Precio vigente', className: 'text-end', celda: (f) => pesos(f.precioVigente), orden: (f) => f.precioVigente },
                { titulo: 'Desde', celda: (f) => fecha(f.vigenteDesde), ocultarMovil: true },
                { titulo: 'Programado', celda: (f) => (f.programado ? `${pesos(f.programado.precio)} desde ${fecha(f.programado.vigenteDesde)}` : '—'), ocultarMovil: true },
                { titulo: 'Estado', celda: (f) => <EtiquetaActivo activo={f.activo} />, ocultarMovil: true },
                {
                  titulo: '',
                  className: 'text-end',
                  celda: (f) => (
                    <button type="button" className="btn-sgi-ghost" onClick={(e) => { e.stopPropagation(); setIndividual(f); }}>
                      <FiDollarSign /> Cambiar
                    </button>
                  ),
                },
              ]}
            />
            <p className="small text-muted px-3 py-2 mb-0">Hacé clic en una fila para ver el historial de precios.</p>
          </>
        )}
      </div>

      {individual && (
        <ModalIndividual
          fila={individual}
          onCerrar={() => setIndividual(null)}
          onHecho={(m) => { setIndividual(null); setAviso(m); recargar(); }}
        />
      )}
      {porcentual && data && (
        <ModalPorcentual
          filas={data.filter((f) => seleccion.includes(f.id))}
          onCerrar={() => setPorcentual(false)}
          onHecho={(m) => { setPorcentual(false); setSeleccion([]); setAviso(m); recargar(); }}
        />
      )}
    </div>
  );
}

function ModalIndividual({ fila, onCerrar, onHecho }: { fila: FilaPrecio; onCerrar: () => void; onHecho: (m: string) => void }) {
  const [precio, setPrecio] = useState('');
  const [vigencia, setVigencia] = useState(hoyAR());
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const guardar = async () => {
    const e: Record<string, string> = {};
    const n = Number(precio);
    if (!(n > 0) || !/^\d+(\.\d{1,2})?$/.test(precio)) e.precio = 'El precio debe ser mayor a 0 (máx. 2 decimales)';
    else if (n > 9_999_999.99) e.precio = 'Máximo $ 9.999.999,99';
    else if (fila.precioVigente !== null && n === fila.precioVigente && vigencia <= hoyAR()) e.precio = 'El precio es igual al vigente: no hay cambios';
    if (!vigencia) e.vigenteDesde = 'La fecha de vigencia es obligatoria';
    else if (vigencia < hoyAR()) e.vigenteDesde = 'La fecha de vigencia no puede ser anterior a hoy';
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    setEnviando(true);
    try {
      await apiFetch('/servicios/precios', { method: 'POST', body: JSON.stringify({ servicioId: fila.id, precio: n, vigenteDesde: vigencia }) });
      onHecho(`${fila.nombre}: ${pesos(n)} desde el ${fecha(vigencia)}`);
    } catch (err) {
      const d = datosDeError(err);
      if (d?.campo) setErrores({ [d.campo]: d.error ?? mensajeDeError(err) });
      else setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered>
      <Modal.Header closeButton><Modal.Title className="fs-5">Cambiar precio · {fila.nombre}</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <p>Precio vigente: <strong>{pesos(fila.precioVigente)}</strong></p>
        <Campo id="p-precio" label="Nuevo precio" obligatorio error={errores.precio}>
          <InputGroup><InputGroup.Text>$</InputGroup.Text><Form.Control type="number" min={0} step="0.01" value={precio} onChange={(e) => setPrecio(e.target.value)} isInvalid={!!errores.precio} autoFocus /></InputGroup>
        </Campo>
        <Campo id="p-vig" label="Vigente desde" obligatorio error={errores.vigenteDesde} className="mb-0">
          <Form.Control type="date" min={hoyAR()} value={vigencia} onChange={(e) => setVigencia(e.target.value)} isInvalid={!!errores.vigenteDesde} />
        </Campo>
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={guardar}>Guardar precio</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}

function ModalPorcentual({ filas, onCerrar, onHecho }: { filas: FilaPrecio[]; onCerrar: () => void; onHecho: (m: string) => void }) {
  const [porcentaje, setPorcentaje] = useState('');
  const [vigencia, setVigencia] = useState(hoyAR());
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const pct = Number(porcentaje);
  const valido = pct > 0 && pct <= 200;

  const guardar = async () => {
    const e: Record<string, string> = {};
    if (!(pct > 0)) e.porcentaje = 'El porcentaje debe ser mayor a 0';
    else if (pct > 200) e.porcentaje = 'El porcentaje no puede superar el 200 %';
    if (!vigencia) e.vigenteDesde = 'La fecha de vigencia es obligatoria';
    else if (vigencia < hoyAR()) e.vigenteDesde = 'La fecha de vigencia no puede ser anterior a hoy';
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    setEnviando(true);
    try {
      const r = await apiFetch<{ cambios: unknown[] }>('/servicios/precios/porcentual', {
        method: 'POST',
        body: JSON.stringify({ servicioIds: filas.map((f) => f.id), porcentaje: pct, vigenteDesde: vigencia }),
      });
      onHecho(`Se actualizaron ${r.cambios.length} precio(s) un ${pct} % desde el ${fecha(vigencia)}`);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered size="lg">
      <Modal.Header closeButton><Modal.Title className="fs-5">Ajuste porcentual</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <Row>
          <Col sm={6}>
            <Campo id="pp-pct" label="Aumento" obligatorio error={errores.porcentaje}>
              <InputGroup><Form.Control type="number" min={0} max={200} step="0.1" value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} isInvalid={!!errores.porcentaje} autoFocus /><InputGroup.Text>%</InputGroup.Text></InputGroup>
            </Campo>
          </Col>
          <Col sm={6}>
            <Campo id="pp-vig" label="Vigente desde" obligatorio error={errores.vigenteDesde}>
              <Form.Control type="date" min={hoyAR()} value={vigencia} onChange={(e) => setVigencia(e.target.value)} isInvalid={!!errores.vigenteDesde} />
            </Campo>
          </Col>
        </Row>
        <h6>Vista previa</h6>
        <Grilla
          titulo="Comparación de precios"
          filas={filas}
          clave={(f) => f.id}
          porPagina={8}
          columnas={[
            { titulo: 'Servicio', celda: (f) => f.nombre },
            { titulo: 'Actual', className: 'text-end', celda: (f) => pesos(f.precioVigente) },
            { titulo: 'Nuevo', className: 'text-end fw-bold', celda: (f) => (valido && f.precioVigente !== null ? pesos(redondear(f.precioVigente * (1 + pct / 100))) : '—') },
          ]}
        />
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
        <BotonCarga type="button" cargando={enviando} onClick={guardar}>Aplicar ajuste</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}
