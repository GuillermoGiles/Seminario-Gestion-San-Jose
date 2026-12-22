import { Link, Navigate } from 'react-router-dom';
import { Col, Container, Row } from 'react-bootstrap';
import { FiBell, FiCalendar, FiClock, FiMapPin, FiPhone, FiTool } from 'react-icons/fi';
import foto from '../assets/taller.jpg';
import { useAuth } from '../hooks/useAuth';
import { useFetch } from '../hooks/useFetch';
import { DIAS_SEMANA, pesos } from '../utils/formato';
import { inicioPorRol } from '../utils/inicioPorRol';
import type { ConfigPublica } from '../types';

interface ServicioPublico {
  id: number;
  nombre: string;
  descripcion: string | null;
  tipo: 'SERVICIO' | 'COMBO';
  duracionMin: number;
  precio: number;
  incluye: string[];
}

/** Página pública: presentación del local, servicios con precios y horarios. */
export function Home() {
  const { usuario } = useAuth();
  const servicios = useFetch<ServicioPublico[]>('/servicios/publicos');
  const config = useFetch<ConfigPublica>('/configuracion/publica');

  if (usuario) return <Navigate to={inicioPorRol(usuario.rol)} replace />;

  return (
    <Container className="py-4">
      <section className="hero mb-5" style={{ backgroundImage: `url(${foto})` }}>
        <span className="chip mb-3" style={{ alignSelf: 'flex-start' }}>LAVADERO Y LUBRICENTRO</span>
        <h1>Tu auto, en buenas manos.</h1>
        <p>Reservá online tu lavado o cambio de aceite, elegí el horario que te quede cómodo y recibí el comprobante por correo.</p>
        <div className="d-flex flex-wrap gap-2 mt-3">
          <Link to="/registro" className="btn-sgi">Crear cuenta y reservar</Link>
          <Link to="/login" className="btn-sgi-outline">Ya tengo cuenta</Link>
        </div>
      </section>

      <Row className="g-3 mb-5">
        {[
          { icono: <FiCalendar />, titulo: 'Turnos online', texto: 'Ves la disponibilidad real y reservás en minutos.' },
          { icono: <FiBell />, titulo: 'Avisos por correo', texto: 'Confirmación, cambios y recordatorio antes del turno.' },
          { icono: <FiTool />, titulo: 'Historial del vehículo', texto: 'Cada servicio queda registrado con el próximo service estimado.' },
        ].map((x) => (
          <Col md={4} key={x.titulo}>
            <div className="card-sgi p-4 h-100 d-flex gap-3">
              <span className="icon-circle">{x.icono}</span>
              <div>
                <h5 className="mb-1">{x.titulo}</h5>
                <p className="text-muted mb-0">{x.texto}</p>
              </div>
            </div>
          </Col>
        ))}
      </Row>

      <h2 className="mb-3">Servicios</h2>
      <Row className="g-3 mb-5">
        {(servicios.data ?? []).map((s) => (
          <Col md={6} lg={4} key={s.id}>
            <div className="card-sgi p-4 h-100 d-flex flex-column">
              {s.tipo === 'COMBO' && <span className="eyebrow">COMBO</span>}
              <h5>{s.nombre}</h5>
              <p className="text-muted small flex-grow-1">{s.descripcion ?? (s.incluye.length ? `Incluye: ${s.incluye.join(' + ')}` : '')}</p>
              <div className="d-flex justify-content-between align-items-end">
                <span className="small text-muted"><FiClock aria-hidden /> {s.duracionMin} min</span>
                <span className="opcion-precio">{pesos(s.precio)}</span>
              </div>
            </div>
          </Col>
        ))}
        {servicios.data?.length === 0 && <p className="text-muted">Pronto publicaremos los servicios.</p>}
      </Row>

      {config.data && (
        <Row className="g-3">
          <Col md={6}>
            <div className="card-sgi p-4 h-100">
              <h5>{config.data.nombre}</h5>
              <p className="mb-1"><FiMapPin aria-hidden /> {config.data.direccion}</p>
              <p className="mb-1"><FiPhone aria-hidden /> {config.data.telefono}</p>
              {config.data.emailContacto && <p className="mb-0">{config.data.emailContacto}</p>}
            </div>
          </Col>
          <Col md={6}>
            <div className="card-sgi p-4 h-100">
              <h5>Horarios de atención</h5>
              <ul className="list-unstyled mb-0">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                  const h = config.data!.horarios.find((x) => x.diaSemana === d);
                  return (
                    <li key={d} className="d-flex justify-content-between">
                      <span>{DIAS_SEMANA[d]}</span>
                      <span className="text-muted">{!h || h.cerrado ? 'Cerrado' : `${h.abre} a ${h.cierra}`}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Col>
        </Row>
      )}
    </Container>
  );
}
