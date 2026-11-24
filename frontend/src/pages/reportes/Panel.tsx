import { Link } from 'react-router-dom';
import { Col, Row } from 'react-bootstrap';
import { FiAlertTriangle, FiBell, FiCalendar, FiClock, FiDollarSign, FiPackage } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EstadoTurnoBadge, Kpi, Patente, SinDatos } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { diaYFecha, pesos } from '../../utils/formato';
import type { EstadoTurno } from '../../types';

interface DatosPanel {
  fecha: string;
  turnosHoy: number;
  turnosPendientesHoy: number;
  insumosBajoUmbral: number;
  insumosPendientesRegularizacion: number;
  ingresosMes: number;
  notificacionesConError: number;
  proximosTurnos: { id: number; hora: string; patente: string; cliente: string; servicio: string; estado: EstadoTurno }[];
}

/** CU-REP-04 Consultar Panel General (Administrador): indicadores del día con acceso al detalle. */
export function Panel() {
  const { data: d, loading, error } = useFetch<DatosPanel>('/reportes/panel');

  if (loading && !d) return <Cargando />;
  if (error || !d) return <div className="page"><ErrorCarga mensaje={error ?? 'No se pudo cargar el panel'} /></div>;

  return (
    <div className="page">
      <EncabezadoPagina eyebrow="PANEL GENERAL" titulo="Resumen del día" texto={<span className="text-capitalize">{diaYFecha(d.fecha)}</span>} />
      <Row className="g-3 mb-4">
        <Col sm={6} xl={4}><div className="card-sgi h-100"><Kpi etiqueta="TURNOS DE HOY" valor={d.turnosHoy} nota={`${d.turnosPendientesHoy} pendiente(s) de atender`} icono={<FiCalendar />} a="/agenda" /></div></Col>
        <Col sm={6} xl={4}><div className="card-sgi h-100"><Kpi etiqueta="INGRESOS DEL MES" valor={pesos(d.ingresosMes)} nota="Turnos realizados" icono={<FiDollarSign />} a="/reportes/turnos" /></div></Col>
        <Col sm={6} xl={4}>
          <div className="card-sgi h-100">
            <Kpi
              etiqueta="INSUMOS BAJO UMBRAL"
              valor={d.insumosBajoUmbral}
              nota={d.insumosPendientesRegularizacion ? `${d.insumosPendientesRegularizacion} pendiente(s) de regularización` : 'Reponer stock'}
              icono={d.insumosBajoUmbral ? <FiAlertTriangle className="text-warning" /> : <FiPackage />}
              a="/stock"
            />
          </div>
        </Col>
        {d.notificacionesConError > 0 && (
          <Col sm={6} xl={4}><div className="card-sgi h-100"><Kpi etiqueta="NOTIFICACIONES CON ERROR" valor={d.notificacionesConError} nota="Revisar envíos" icono={<FiBell className="text-danger" />} a="/notificaciones" /></div></Col>
        )}
      </Row>

      <div className="card-sgi">
        <div className="card-sgi-header">
          <h5>Próximos turnos de hoy</h5>
          <Link to="/turnos" className="small fw-semibold">Ver todos</Link>
        </div>
        {d.proximosTurnos.length === 0 ? <SinDatos>No quedan turnos pendientes hoy</SinDatos> : d.proximosTurnos.map((t) => (
          <Link key={t.id} to={`/turnos/${t.id}`} className="fila">
            <div className="hora-box"><FiClock size={12} className="me-1" aria-hidden />{t.hora}</div>
            <div className="flex-grow-1">
              <div className="fila-titulo">{t.servicio}</div>
              <div className="fila-sub">{t.cliente}</div>
            </div>
            <Patente patente={t.patente} />
            <EstadoTurnoBadge estado={t.estado} />
          </Link>
        ))}
      </div>
    </div>
  );
}
