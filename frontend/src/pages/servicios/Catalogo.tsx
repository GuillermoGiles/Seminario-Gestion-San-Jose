import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Form } from 'react-bootstrap';
import { FiEdit2, FiPlus, FiToggleLeft, FiToggleRight } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EtiquetaActivo, ModalConfirmacion } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { apiFetch } from '../../services/api';
import { datosDeError, mensajeDeError, pesos } from '../../utils/formato';
import type { Servicio } from '../../types';

/** CU-SER-03 Gestionar Catálogo de Servicios y Combos (Administrador). */
export function Catalogo() {
  const { state } = useLocation();
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const t = useDebounce(texto.trim(), 300);
  const params = new URLSearchParams();
  if (t) params.set('texto', t);
  if (tipo) params.set('tipo', tipo);
  if (estado) params.set('activo', estado);
  const { data, loading, error, recargar } = useFetch<Servicio[]>(`/servicios?${params}`);
  const [aviso, setAviso] = useState<string | null>((state as { aviso?: string } | null)?.aviso ?? null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<{ servicio: Servicio; mensaje: string } | null>(null);

  const cambiarEstado = async (s: Servicio, conf = false) => {
    setErrorAccion(null);
    try {
      await apiFetch(`/servicios/${s.id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo: !s.activo, confirmar: conf }) });
      setConfirmar(null);
      setAviso(`${s.nombre}: ${s.activo ? 'desactivado' : 'activado'}`);
      recargar();
    } catch (err) {
      if (datosDeError(err)?.codigo === 'TURNOS_FUTUROS') setConfirmar({ servicio: s, mensaje: mensajeDeError(err) });
      else setErrorAccion(mensajeDeError(err));
    }
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="SERVICIOS"
        titulo="Catálogo de servicios"
        texto="Servicios simples y combos que se ofrecen para reservar."
        acciones={<Link to="/catalogo/nuevo" className="btn-sgi"><FiPlus /> Nuevo servicio</Link>}
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {errorAccion && <Alert variant="danger" dismissible onClose={() => setErrorAccion(null)}>{errorAccion}</Alert>}
      <div className="card-sgi">
        <div className="filtros">
          <div className="flex-grow-1">
            <Form.Label htmlFor="cat-texto">Buscar</Form.Label>
            <Form.Control id="cat-texto" placeholder="Nombre del servicio" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div>
            <Form.Label htmlFor="cat-tipo">Tipo</Form.Label>
            <Form.Select id="cat-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Todos</option><option value="SERVICIO">Servicio</option><option value="COMBO">Combo</option>
            </Form.Select>
          </div>
          <div>
            <Form.Label htmlFor="cat-estado">Estado</Form.Label>
            <Form.Select id="cat-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option><option value="true">Activos</option><option value="false">Inactivos</option>
            </Form.Select>
          </div>
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Servicios"
            filas={data ?? []}
            clave={(s) => s.id}
            ordenInicial={{ columna: 0, sentido: 'asc' }}
            columnas={[
              {
                titulo: 'Servicio',
                celda: (s) => (
                  <>
                    <strong>{s.nombre}</strong>
                    {s.tipo === 'COMBO' && <div className="small text-muted">Incluye: {s.incluye.map((i) => i.servicio.nombre).join(' + ')}</div>}
                  </>
                ),
                orden: (s) => s.nombre,
              },
              { titulo: 'Tipo', celda: (s) => (s.tipo === 'COMBO' ? 'Combo' : 'Servicio'), orden: (s) => s.tipo },
              { titulo: 'Duración', celda: (s) => `${s.duracionMin} min`, orden: (s) => s.duracionMin },
              { titulo: 'Precio vigente', className: 'text-end', celda: (s) => pesos(s.precio), orden: (s) => Number(s.precio ?? 0) },
              { titulo: 'Insumos habituales', celda: (s) => s.insumos.map((i) => i.insumo.nombre).join(', ') || '—', ocultarMovil: true },
              { titulo: 'Estado', celda: (s) => <EtiquetaActivo activo={s.activo} />, orden: (s) => (s.activo ? 1 : 0) },
              {
                titulo: 'Acciones',
                className: 'text-end',
                celda: (s) => (
                  <div className="d-flex gap-1 justify-content-end">
                    <Link to={`/catalogo/${s.id}/editar`} className="btn-sgi-ghost" aria-label={`Editar ${s.nombre}`} title="Editar"><FiEdit2 /></Link>
                    <button type="button" className="btn-sgi-ghost" onClick={() => cambiarEstado(s)} title={s.activo ? 'Desactivar' : 'Activar'} aria-label={s.activo ? 'Desactivar' : 'Activar'}>
                      {s.activo ? <FiToggleRight /> : <FiToggleLeft />}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
      <ModalConfirmacion
        abierto={confirmar !== null}
        titulo="El servicio tiene turnos futuros"
        mensaje={confirmar?.mensaje}
        textoConfirmar="Desactivar"
        peligro
        onCancelar={() => setConfirmar(null)}
        onConfirmar={() => confirmar && cambiarEstado(confirmar.servicio, true)}
      />
    </div>
  );
}
