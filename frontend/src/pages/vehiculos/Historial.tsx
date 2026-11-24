import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Form } from 'react-bootstrap';
import { FiArrowLeft } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EtiquetaAlerta, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { apellidoNombre, fecha, km, pesos } from '../../utils/formato';
import type { Servicio } from '../../types';

interface Registro {
  id: number;
  fecha: string;
  km: number;
  servicios: string;
  insumos: string;
  realizadoPor: string;
  observaciones: string | null;
  total: number;
  kmProximoService: number | null;
  fechaProximoService: string | null;
  pendienteRegularizacion: boolean;
}
interface Respuesta {
  vehiculo: { id: number; patente: string; marca: string; modelo: string; cliente: { id: number; nombre: string; apellido: string } };
  registros: Registro[];
}

/** CU-SER-02 Consultar Historial de Servicios (más reciente primero, filtros por fecha y servicio). */
export function Historial() {
  const { id } = useParams();
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [servicioId, setServicioId] = useState('');
  const rangoInvalido = Boolean(desde && hasta && desde > hasta);
  const params = new URLSearchParams();
  if (!rangoInvalido) {
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
  }
  if (servicioId) params.set('servicioId', servicioId);
  const { data, loading, error } = useFetch<Respuesta>(`/servicios-realizados/vehiculo/${id}?${params}`);
  const servicios = useFetch<Servicio[]>('/servicios');

  if (loading && !data) return <Cargando />;
  if (error && !data) return <div className="page"><ErrorCarga mensaje={error} /></div>;
  const v = data!.vehiculo;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="HISTORIAL DE SERVICIOS"
        titulo={`${v.marca} ${v.modelo}`}
        texto={<><Patente patente={v.patente} /> <span className="ms-2">{apellidoNombre(v.cliente)}</span></>}
        acciones={<Link to={`/vehiculos/${v.id}`} className="btn-sgi-ghost"><FiArrowLeft /> Volver a la ficha</Link>}
      />
      <div className="card-sgi">
        <div className="filtros">
          <div>
            <Form.Label htmlFor="h-desde">Desde</Form.Label>
            <Form.Control id="h-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} isInvalid={rangoInvalido} />
          </div>
          <div>
            <Form.Label htmlFor="h-hasta">Hasta</Form.Label>
            <Form.Control id="h-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} isInvalid={rangoInvalido} />
          </div>
          <div>
            <Form.Label htmlFor="h-servicio">Servicio</Form.Label>
            <Form.Select id="h-servicio" value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
              <option value="">Todos</option>
              {(servicios.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </Form.Select>
          </div>
          {(desde || hasta || servicioId) && <button type="button" className="btn-sgi-ghost" onClick={() => { setDesde(''); setHasta(''); setServicioId(''); }}>Limpiar filtros</button>}
          {rangoInvalido && <div className="campo-error w-100">La fecha "desde" no puede ser posterior a "hasta"</div>}
        </div>
        <Grilla
          titulo="Historial de servicios"
          filas={data!.registros}
          clave={(r) => r.id}
          vacio="Sin historial disponible"
          ordenInicial={{ columna: 0, sentido: 'desc' }}
          expandir={(r) => (
            <div className="small">
              <div><strong>Insumos:</strong> {r.insumos || '—'}</div>
              <div><strong>Observaciones:</strong> {r.observaciones || '—'}</div>
              <div><strong>Próximo service estimado:</strong> {[r.kmProximoService && km(r.kmProximoService), r.fechaProximoService && fecha(r.fechaProximoService)].filter(Boolean).join(' o ') || '—'}</div>
            </div>
          )}
          columnas={[
            { titulo: 'Fecha', celda: (r) => fecha(r.fecha), orden: (r) => `${r.fecha}-${String(r.id).padStart(8, '0')}` },
            { titulo: 'Servicios', celda: (r) => <>{r.servicios} {r.pendienteRegularizacion && <EtiquetaAlerta>Stock a regularizar</EtiquetaAlerta>}</> },
            { titulo: 'Km', celda: (r) => km(r.km), orden: (r) => r.km },
            { titulo: 'Realizado por', celda: (r) => r.realizadoPor, ocultarMovil: true },
            { titulo: 'Total', className: 'text-end', celda: (r) => pesos(r.total), orden: (r) => r.total },
          ]}
        />
        <p className="small text-muted px-3 py-2 mb-0">Hacé clic en una fila para ver insumos y observaciones.</p>
      </div>
    </div>
  );
}
