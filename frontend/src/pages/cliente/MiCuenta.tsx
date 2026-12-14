import { Link, useLocation } from 'react-router-dom';
import { Alert, Col, Row } from 'react-bootstrap';
import { FiCalendar, FiFileText, FiPlus } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EstadoTurnoBadge, Patente, SinDatos } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { diaYFecha, fecha, km, nombresServicios } from '../../utils/formato';
import type { EstadoTurno, ServicioDeTurno, Vehiculo } from '../../types';

interface PanelCliente {
  proximosTurnos: { id: number; fecha: string; hora: string; estado: EstadoTurno; vehiculo: { patente: string }; servicios: ServicioDeTurno[] }[];
  vehiculos: Vehiculo[];
}

/** Portal del cliente: próximos turnos, vehículos con su próximo service y accesos rápidos. */
export function MiCuenta() {
  const { usuario } = useAuth();
  const { state } = useLocation();
  const aviso = (state as { aviso?: string } | null)?.aviso;
  const { data, loading, error } = useFetch<PanelCliente>('/reportes/panel-cliente');

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="MI CUENTA"
        titulo={`Hola, ${usuario?.nombre}`}
        texto="Tus próximos turnos y el estado de tus vehículos."
        acciones={<Link to="/reservar" className="btn-sgi"><FiCalendar /> Reservar turno</Link>}
      />
      {aviso && <Alert variant="success">{aviso}</Alert>}
      {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : data && (
        <Row className="g-3">
          <Col lg={7}>
            <div className="card-sgi h-100">
              <div className="card-sgi-header">
                <h5>Próximos turnos</h5>
                <Link to="/mis-turnos" className="small fw-semibold">Ver todos</Link>
              </div>
              {data.proximosTurnos.length === 0 ? (
                <SinDatos>No tenés turnos pendientes. <Link to="/reservar">Reservá uno</Link></SinDatos>
              ) : data.proximosTurnos.map((t) => (
                <div key={t.id} className="fila">
                  <div className="hora-box">{t.hora}</div>
                  <div className="flex-grow-1">
                    <div className="fila-titulo">{nombresServicios(t.servicios)}</div>
                    <div className="fila-sub text-capitalize">{diaYFecha(t.fecha)} · {t.vehiculo.patente}</div>
                  </div>
                  <EstadoTurnoBadge estado={t.estado} />
                  <Link to={`/turnos/${t.id}/comprobante`} className="btn-sgi-ghost" title="Comprobante" aria-label={`Comprobante del turno ${t.id}`}><FiFileText /></Link>
                </div>
              ))}
              {data.proximosTurnos.some((t) => t.estado === 'A_REPROGRAMAR') && (
                <Alert variant="warning" className="m-3">Tenés turnos que el local necesita reprogramar. Elegí un nuevo horario desde "Mis turnos".</Alert>
              )}
            </div>
          </Col>
          <Col lg={5}>
            <div className="card-sgi h-100">
              <div className="card-sgi-header">
                <h5>Mis vehículos</h5>
                <Link to="/vehiculos/nuevo" className="small fw-semibold"><FiPlus /> Agregar</Link>
              </div>
              {data.vehiculos.length === 0 ? (
                <SinDatos>Todavía no registraste vehículos. <Link to="/vehiculos/nuevo">Agregá uno</Link> para reservar.</SinDatos>
              ) : data.vehiculos.map((v) => (
                <Link key={v.id} to={`/vehiculos/${v.id}`} className="fila">
                  <Patente patente={v.patente} />
                  <div className="flex-grow-1">
                    <div className="fila-titulo">{v.marca} {v.modelo}</div>
                    <div className="fila-sub">
                      {km(v.km)}
                      {(v.kmProximoService || v.fechaProximoService) && ` · próximo service: ${[v.kmProximoService && km(v.kmProximoService), v.fechaProximoService && fecha(v.fechaProximoService)].filter(Boolean).join(' o ')}`}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </Col>
        </Row>
      )}
    </div>
  );
}
