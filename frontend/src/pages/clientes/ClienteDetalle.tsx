import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert, Col, Row } from 'react-bootstrap';
import { FiCalendar, FiEdit2, FiPlus } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EstadoTurnoBadge, EtiquetaActivo, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { fecha, km, nombresServicios, TEXTO_TIPO_VEHICULO } from '../../utils/formato';
import type { Cliente } from '../../types';

/** Ficha del cliente: datos, vehículos y próximos turnos. */
export function ClienteDetalle() {
  const { id } = useParams();
  const { state } = useLocation();
  const { tieneRol } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const { data: c, loading, error } = useFetch<Cliente>(`/clientes/${id}`);

  if (loading) return <Cargando />;
  if (error || !c) return <div className="page"><ErrorCarga mensaje={error ?? 'Cliente no encontrado'} /></div>;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="FICHA DEL CLIENTE"
        titulo={`${c.apellido}, ${c.nombre}`}
        texto={`DNI ${c.dni}`}
        acciones={
          <>
            {esAdmin && <Link to={`/clientes/${c.id}/editar`} className="btn-sgi-outline"><FiEdit2 /> Editar datos</Link>}
            <Link to={`/turnos/asignar?clienteId=${c.id}`} className="btn-sgi-outline"><FiCalendar /> Asignar turno</Link>
            <Link to={`/vehiculos/nuevo?clienteId=${c.id}`} className="btn-sgi"><FiPlus /> Agregar vehículo</Link>
          </>
        }
      />
      {(state as { aviso?: string } | null)?.aviso && <Alert variant="success">{(state as { aviso: string }).aviso}</Alert>}

      <Row className="g-3 mb-3">
        <Col lg={4}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Contacto</h5></div>
            <div className="card-sgi-body">
              <dl className="mb-0">
                <dt className="small text-muted">Teléfono</dt><dd>{c.telefono}</dd>
                <dt className="small text-muted">Correo</dt><dd className="text-break">{c.email}</dd>
                <dt className="small text-muted">Cuenta en el sistema</dt>
                <dd>{c.usuario ? <EtiquetaActivo activo={c.usuario.activo} textos={['Habilitada', 'Deshabilitada']} /> : 'Sin cuenta (alta presencial)'}</dd>
                <dt className="small text-muted">Cliente desde</dt><dd className="mb-0">{fecha(c.createdAt)}</dd>
              </dl>
            </div>
          </div>
        </Col>
        <Col lg={8}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Vehículos</h5></div>
            <Grilla
              titulo="Vehículos del cliente"
              filas={c.vehiculos}
              clave={(v) => v.id}
              vacio="El cliente no tiene vehículos registrados"
              columnas={[
                { titulo: 'Patente', celda: (v) => <Patente patente={v.patente} a={`/vehiculos/${v.id}`} />, orden: (v) => v.patente },
                { titulo: 'Vehículo', celda: (v) => `${v.marca} ${v.modelo} (${v.anio})`, orden: (v) => `${v.marca} ${v.modelo}` },
                { titulo: 'Tipo', celda: (v) => TEXTO_TIPO_VEHICULO[v.tipo], ocultarMovil: true },
                { titulo: 'Km', celda: (v) => km(v.km), orden: (v) => v.km, ocultarMovil: true },
                { titulo: 'Estado', celda: (v) => <EtiquetaActivo activo={v.activo} /> },
              ]}
            />
          </div>
        </Col>
      </Row>

      <div className="card-sgi">
        <div className="card-sgi-header"><h5>Próximos turnos</h5></div>
        <Grilla
          titulo="Próximos turnos"
          filas={c.turnos ?? []}
          clave={(t) => t.id}
          vacio="Sin turnos pendientes"
          columnas={[
            { titulo: 'Fecha', celda: (t) => <Link to={`/turnos/${t.id}`}>{fecha(t.fecha)}</Link>, orden: (t) => `${t.fecha} ${t.hora}` },
            { titulo: 'Hora', celda: (t) => t.hora },
            { titulo: 'Servicio', celda: (t) => nombresServicios(t.servicios) },
            { titulo: 'Patente', celda: (t) => (t.vehiculo ? <Patente patente={t.vehiculo.patente} /> : '—') },
            { titulo: 'Estado', celda: (t) => <EstadoTurnoBadge estado={t.estado} /> },
          ]}
        />
      </div>
    </div>
  );
}
