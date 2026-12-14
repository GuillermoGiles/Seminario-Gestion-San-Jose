import { useEffect, useState } from 'react';
import { Alert, Col, Form, Row, Table } from 'react-bootstrap';
import { FiSave } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, ModalConfirmacion, TablaTurnosAfectados } from '../../components/Ui';
import { apiFetch } from '../../services/api';
import { datosDeError, DIAS_SEMANA, mensajeDeError } from '../../utils/formato';
import type { Configuracion as Config, HorarioAtencion, TurnoAfectado } from '../../types';

// Orden de la tabla: lunes a domingo
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

const RANGOS = {
  capacidad: [1, 20],
  anticipacionMaxDias: [1, 180],
  anticipacionMinCancelHoras: [0, 168],
} as const;
type CampoNumerico = keyof typeof RANGOS;

/** CU-REP-05 Configurar Parámetros del Sistema (Administrador). */
export function Configuracion() {
  const [c, setC] = useState<Config | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [afectados, setAfectados] = useState<{ mensaje: string; turnos: TurnoAfectado[] } | null>(null);

  useEffect(() => {
    apiFetch<Config>('/configuracion')
      .then((x) => setC({ ...x, emailContacto: x.emailContacto ?? '' }))
      .catch((err) => setErrorCarga(mensajeDeError(err)))
      .finally(() => setCargando(false));
  }, []);

  if (cargando) return <Cargando />;
  if (errorCarga || !c) return <div className="page"><ErrorCarga mensaje={errorCarga ?? 'No se pudo cargar la configuración'} /></div>;

  const set = <K extends keyof Config>(k: K, v: Config[K]) => setC({ ...c, [k]: v });
  const setHorario = (dia: number, cambios: Partial<HorarioAtencion>) =>
    setC({ ...c, horarios: c.horarios.map((h) => (h.diaSemana === dia ? { ...h, ...cambios } : h)) });

  const validar = () => {
    const e: Record<string, string> = {};
    if (c.nombre.trim().length < 3 || c.nombre.trim().length > 80) e.nombre = 'Entre 3 y 80 caracteres';
    if (!c.direccion.trim()) e.direccion = 'La dirección es obligatoria';
    if (!/^\+?\d{8,15}$/.test(c.telefono.replace(/[\s\-()]/g, ''))) e.telefono = 'El teléfono debe tener entre 8 y 15 dígitos (se admite + inicial)';
    if (c.emailContacto && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.emailContacto)) e.emailContacto = 'El formato del correo no es válido';
    for (const [k, [min, max]] of Object.entries(RANGOS)) {
      const v = c[k as CampoNumerico];
      if (!Number.isInteger(v) || v < min || v > max) e[k] = `Entre ${min} y ${max}`;
    }
    for (const h of c.horarios) {
      if (h.cerrado) continue;
      if (!h.abre || !h.cierra) e[`h${h.diaSemana}`] = 'Indicá apertura y cierre';
      else if (h.cierra <= h.abre) e[`h${h.diaSemana}`] = 'El cierre debe ser posterior a la apertura';
    }
    setErrores(e);
    return Object.keys(e).length === 0;
  };

  const guardar = async (confirmar = false) => {
    if (!validar()) return;
    setError(null);
    setGuardando(true);
    try {
      const r = await apiFetch<{ configuracion: Config; turnosAfectados: TurnoAfectado[] }>('/configuracion', {
        method: 'PUT',
        body: JSON.stringify({ ...c, emailContacto: c.emailContacto || null, confirmar }),
      });
      setAfectados(null);
      setC({ ...r.configuracion, emailContacto: r.configuracion.emailContacto ?? '' });
      setAviso(r.turnosAfectados.length ? `Configuración guardada. ${r.turnosAfectados.length} turno(s) quedaron fuera del nuevo horario o capacidad: revisalos en la agenda.` : 'Configuración guardada');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const d = datosDeError<{ turnos?: TurnoAfectado[]; detalles?: { campo: string; mensaje: string }[] }>(err);
      if (d?.codigo === 'TURNOS_AFECTADOS') setAfectados({ mensaje: mensajeDeError(err), turnos: d.turnos ?? [] });
      else {
        const porCampo: Record<string, string> = {};
        d?.detalles?.forEach((x) => (porCampo[x.campo.startsWith('horarios.') ? `h${c.horarios[Number(x.campo.split('.')[1])]?.diaSemana}` : x.campo] = x.mensaje));
        setErrores(porCampo);
        setError(mensajeDeError(err));
      }
    } finally {
      setGuardando(false);
    }
  };

  const numero = (k: CampoNumerico, label: string, ayuda: string, sufijo?: string) => (
    <Campo id={`cfg-${k}`} label={label} obligatorio error={errores[k]} ayuda={`${ayuda} (${RANGOS[k][0]} a ${RANGOS[k][1]}${sufijo ? ` ${sufijo}` : ''})`}>
      <Form.Control type="number" min={RANGOS[k][0]} max={RANGOS[k][1]} value={Number.isNaN(c[k]) ? '' : c[k]} onChange={(e) => set(k, e.target.value === '' ? NaN : Number(e.target.value))} isInvalid={!!errores[k]} />
    </Campo>
  );

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="ADMINISTRACIÓN"
        titulo="Configuración"
        texto="Datos del establecimiento, horarios de atención y parámetros de la agenda."
        acciones={<BotonCarga type="button" cargando={guardando} onClick={() => guardar(false)}><FiSave /> Guardar cambios</BotonCarga>}
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      <LeyendaObligatorios />

      <Row className="g-3">
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Establecimiento</h5></div>
            <div className="card-sgi-body">
              <Campo id="cfg-nombre" label="Nombre" obligatorio error={errores.nombre}><Form.Control maxLength={80} value={c.nombre} onChange={(e) => set('nombre', e.target.value)} isInvalid={!!errores.nombre} /></Campo>
              <Campo id="cfg-dir" label="Dirección" obligatorio error={errores.direccion}><Form.Control maxLength={120} value={c.direccion} onChange={(e) => set('direccion', e.target.value)} isInvalid={!!errores.direccion} /></Campo>
              <Row>
                <Col sm={6}><Campo id="cfg-tel" label="Teléfono" obligatorio error={errores.telefono}><Form.Control type="tel" value={c.telefono} onChange={(e) => set('telefono', e.target.value)} isInvalid={!!errores.telefono} /></Campo></Col>
                <Col sm={6}><Campo id="cfg-mail" label="Correo de contacto" error={errores.emailContacto}><Form.Control type="email" value={c.emailContacto ?? ''} onChange={(e) => set('emailContacto', e.target.value)} isInvalid={!!errores.emailContacto} /></Campo></Col>
              </Row>
            </div>
          </div>
        </Col>
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Horarios de atención</h5></div>
            <Table className="table-sgi mb-0" size="sm" responsive>
              <thead><tr><th>Día</th><th>Cerrado</th><th>Abre</th><th>Cierra</th></tr></thead>
              <tbody>
                {ORDEN_DIAS.map((dia) => {
                  const h = c.horarios.find((x) => x.diaSemana === dia)!;
                  return (
                    <tr key={dia}>
                      <td className="fw-semibold">
                        {DIAS_SEMANA[dia]}
                        {errores[`h${dia}`] && <div className="campo-error">{errores[`h${dia}`]}</div>}
                      </td>
                      <td><Form.Check aria-label={`${DIAS_SEMANA[dia]} cerrado`} checked={h.cerrado} onChange={(e) => setHorario(dia, { cerrado: e.target.checked, abre: e.target.checked ? null : h.abre ?? '08:00', cierra: e.target.checked ? null : h.cierra ?? '18:00' })} /></td>
                      <td><Form.Control type="time" size="sm" aria-label={`${DIAS_SEMANA[dia]} apertura`} disabled={h.cerrado} value={h.abre ?? ''} onChange={(e) => setHorario(dia, { abre: e.target.value })} isInvalid={!!errores[`h${dia}`]} /></td>
                      <td><Form.Control type="time" size="sm" aria-label={`${DIAS_SEMANA[dia]} cierre`} disabled={h.cerrado} value={h.cierra ?? ''} onChange={(e) => setHorario(dia, { cierra: e.target.value })} isInvalid={!!errores[`h${dia}`]} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        </Col>
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Agenda</h5></div>
            <div className="card-sgi-body">
              <Row>
                <Col sm={6}>{numero('capacidad', 'Capacidad por franja', 'Vehículos atendidos a la vez')}</Col>
                <Col sm={6}>
                  <Campo id="cfg-intervalo" label="Intervalo de turnos" obligatorio ayuda="Separación entre franjas">
                    <Form.Select value={c.intervaloMin} onChange={(e) => set('intervaloMin', Number(e.target.value) as 15 | 30 | 60)}>
                      <option value={15}>15 minutos</option><option value={30}>30 minutos</option><option value={60}>60 minutos</option>
                    </Form.Select>
                  </Campo>
                </Col>
                <Col sm={6}>{numero('anticipacionMaxDias', 'Anticipación máxima', 'Días hacia adelante para reservar', 'días')}</Col>
                <Col sm={6}>{numero('anticipacionMinCancelHoras', 'Plazo para cancelar', 'Horas mínimas antes del turno (RN-02)', 'h')}</Col>
              </Row>
            </div>
          </div>
        </Col>
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Seguridad</h5></div>
            <div className="card-sgi-body">
              <p className="small text-muted">
                Las políticas de seguridad son fijas del sistema y no se pueden modificar desde esta pantalla:
                así nadie puede debilitarlas por error. Para cambiarlas hace falta una nueva versión del sistema.
              </p>
              <ul className="lista-seguridad mb-0">
                <li><strong>Cierre por inactividad:</strong> 30 minutos sin actividad (RN-07)</li>
                <li><strong>Intentos de ingreso:</strong> 5 fallidos antes del bloqueo (RN-05)</li>
                <li><strong>Bloqueo temporal:</strong> 15 minutos (RN-05)</li>
                <li><strong>Recuperar contraseña:</strong> enlace por correo, válido 30 minutos y de un solo uso (RN-06)</li>
              </ul>
            </div>
          </div>
        </Col>
      </Row>

      <ModalConfirmacion
        abierto={afectados !== null}
        titulo="Turnos afectados por el cambio"
        mensaje={afectados?.mensaje}
        textoConfirmar="Guardar igualmente"
        peligro
        cargando={guardando}
        onCancelar={() => setAfectados(null)}
        onConfirmar={() => guardar(true)}
      >
        <TablaTurnosAfectados turnos={afectados?.turnos ?? []} />
      </ModalConfirmacion>
    </div>
  );
}
