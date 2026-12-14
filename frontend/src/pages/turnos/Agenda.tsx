import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Col, Form, Modal, Row } from 'react-bootstrap';
import { FiChevronLeft, FiChevronRight, FiLock, FiTrash2 } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, ModalConfirmacion, TablaTurnosAfectados } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { datosDeError, diaYFecha, fecha, hoyAR, lunesDe, mensajeDeError, nombresServicios, sumarDias } from '../../utils/formato';
import type { Bloqueo, EstadoTurno, ServicioDeTurno, TurnoAfectado } from '../../types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

interface Semana {
  desde: string;
  hasta: string;
  capacidad: number;
  dias: { fecha: string; cerrado: boolean; abre: string | null; cierra: string | null }[];
  turnos: { id: number; fecha: string; hora: string; duracionMin: number; estado: EstadoTurno; vehiculo: { patente: string }; servicios: ServicioDeTurno[]; cliente: { nombre: string; apellido: string } }[];
  bloqueos: Bloqueo[];
}

const MOTIVO = { FERIADO: 'Feriado', MANTENIMIENTO: 'Mantenimiento', OTRO: 'Otro' };

function bloqueosDelDia(bloqueos: Bloqueo[], f: string) {
  return bloqueos.filter((b) => b.fechaDesde <= f && b.fechaHasta >= f);
}

/** CU-AGE-06 Gestionar Agenda: vista semanal con turnos y bloqueos; el Administrador bloquea y desbloquea. */
export function Agenda() {
  const { tieneRol } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const [desde, setDesde] = useState(lunesDe(hoyAR()));
  const semana = useFetch<Semana>(`/agenda/semana?desde=${desde}`);
  const bloqueos = useFetch<Bloqueo[]>('/agenda/bloqueos');
  const [nuevoBloqueo, setNuevoBloqueo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aBorrar, setABorrar] = useState<Bloqueo | null>(null);
  const hoy = hoyAR();

  const recargarTodo = () => {
    semana.recargar();
    bloqueos.recargar();
  };

  const desbloquear = async () => {
    if (!aBorrar) return;
    try {
      await apiFetch(`/agenda/bloqueos/${aBorrar.id}`, { method: 'DELETE' });
      setAviso('Bloqueo eliminado: las franjas vuelven a estar disponibles');
      recargarTodo();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setABorrar(null);
    }
  };

  const s = semana.data;

  return (
    <div className="page" style={{ maxWidth: 1600 }}>
      <EncabezadoPagina
        eyebrow="AGENDA Y TURNOS"
        titulo="Agenda semanal"
        texto={s ? `Semana del ${fecha(s.desde)} al ${fecha(s.hasta)} · capacidad ${s.capacidad} vehículo(s) por franja` : undefined}
        acciones={
          <>
            <button type="button" className="btn-sgi-ghost" onClick={() => setDesde(sumarDias(desde, -7))} aria-label="Semana anterior"><FiChevronLeft /></button>
            <button type="button" className="btn-sgi-ghost" onClick={() => setDesde(lunesDe(hoy))}>Hoy</button>
            <button type="button" className="btn-sgi-ghost" onClick={() => setDesde(sumarDias(desde, 7))} aria-label="Semana siguiente"><FiChevronRight /></button>
            {esAdmin && <button type="button" className="btn-sgi" onClick={() => setNuevoBloqueo(true)}><FiLock /> Bloquear horario</button>}
          </>
        }
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}

      {semana.loading && !s ? <Cargando /> : semana.error ? <ErrorCarga mensaje={semana.error} /> : s && (
        <div className="semana mb-4">
          {s.dias.map((d) => {
            const turnos = s.turnos.filter((t) => t.fecha === d.fecha);
            const bloq = bloqueosDelDia(s.bloqueos, d.fecha);
            return (
              <section key={d.fecha} className={`semana-dia${d.fecha === hoy ? ' hoy' : ''}${d.cerrado ? ' cerrado' : ''}`} aria-label={diaYFecha(d.fecha)}>
                <div className="semana-cab text-capitalize">
                  {diaYFecha(d.fecha)}
                  <div className="small text-muted fw-normal">{d.cerrado ? 'Cerrado' : `${d.abre} a ${d.cierra} · ${turnos.length} turno(s)`}</div>
                </div>
                {bloq.map((b) => (
                  <div key={b.id} className="semana-bloqueo">
                    <FiLock aria-hidden /> {b.horaDesde ? `${b.horaDesde}–${b.horaHasta}` : 'Día completo'} · {MOTIVO[b.motivo]}
                    {b.descripcion && <div className="fw-normal">{b.descripcion}</div>}
                  </div>
                ))}
                {turnos.map((t) => (
                  <Link key={t.id} to={`/turnos/${t.id}`} className={`semana-turno ${t.estado}`}>
                    <strong>{t.hora}</strong> · {nombresServicios(t.servicios)}
                    <div>{t.vehiculo.patente} · {t.cliente.apellido}</div>
                  </Link>
                ))}
                {!d.cerrado && turnos.length === 0 && bloq.length === 0 && <div className="text-muted small p-2">Sin turnos</div>}
              </section>
            );
          })}
        </div>
      )}

      <div className="card-sgi">
        <div className="card-sgi-header"><h5>Bloqueos vigentes</h5></div>
        {bloqueos.loading && !bloqueos.data ? <Cargando /> : (
          <Grilla
            titulo="Bloqueos"
            filas={bloqueos.data ?? []}
            clave={(b) => b.id}
            vacio="No hay bloqueos programados"
            columnas={[
              { titulo: 'Desde', celda: (b) => fecha(b.fechaDesde), orden: (b) => b.fechaDesde },
              { titulo: 'Hasta', celda: (b) => fecha(b.fechaHasta), orden: (b) => b.fechaHasta },
              { titulo: 'Horario', celda: (b) => (b.horaDesde ? `${b.horaDesde} a ${b.horaHasta}` : 'Día completo') },
              { titulo: 'Motivo', celda: (b) => MOTIVO[b.motivo] },
              { titulo: 'Descripción', celda: (b) => b.descripcion ?? '—', ocultarMovil: true },
              ...(esAdmin ? [{ titulo: '', className: 'text-end', celda: (b: Bloqueo) => <button type="button" className="btn-sgi-ghost btn-sgi-danger" onClick={() => setABorrar(b)}><FiTrash2 /> Desbloquear</button> }] : []),
            ]}
          />
        )}
      </div>

      {nuevoBloqueo && (
        <ModalBloqueo
          onCerrar={() => setNuevoBloqueo(false)}
          onHecho={(msj) => { setNuevoBloqueo(false); setAviso(msj); recargarTodo(); }}
        />
      )}
      <ModalConfirmacion
        abierto={aBorrar !== null}
        titulo="Desbloquear horario"
        mensaje={aBorrar ? `¿Eliminar el bloqueo del ${fecha(aBorrar.fechaDesde)}${aBorrar.fechaHasta !== aBorrar.fechaDesde ? ` al ${fecha(aBorrar.fechaHasta)}` : ''}? Las franjas vuelven a estar disponibles para reservar.` : ''}
        textoConfirmar="Desbloquear"
        onCancelar={() => setABorrar(null)}
        onConfirmar={desbloquear}
      />
    </div>
  );
}

const schemaBloqueo = z
  .object({
    fechaDesde: z.string().min(1, 'La fecha desde es obligatoria'),
    fechaHasta: z.string().min(1, 'La fecha hasta es obligatoria'),
    diaCompleto: z.boolean(),
    horaDesde: z.string(),
    horaHasta: z.string(),
    motivo: z.enum(['FERIADO', 'MANTENIMIENTO', 'OTRO'], { message: 'Elegí el motivo' }),
    descripcion: z.string().trim().max(100, 'Máximo 100 caracteres'),
  })
  .superRefine((b, ctx) => {
    if (b.fechaDesde && b.fechaDesde < hoyAR()) ctx.addIssue({ code: 'custom', path: ['fechaDesde'], message: 'No se pueden bloquear fechas pasadas' });
    if (b.fechaHasta && b.fechaHasta < b.fechaDesde) ctx.addIssue({ code: 'custom', path: ['fechaHasta'], message: 'La fecha hasta debe ser igual o posterior a la fecha desde' });
    if (!b.diaCompleto) {
      if (!b.horaDesde) ctx.addIssue({ code: 'custom', path: ['horaDesde'], message: 'Indicá la hora desde' });
      if (!b.horaHasta) ctx.addIssue({ code: 'custom', path: ['horaHasta'], message: 'Indicá la hora hasta' });
      if (b.horaDesde && b.horaHasta && b.horaHasta <= b.horaDesde) ctx.addIssue({ code: 'custom', path: ['horaHasta'], message: 'La hora hasta debe ser posterior a la hora desde' });
    }
  });
type DatosBloqueo = z.infer<typeof schemaBloqueo>;

/** CU-AGE-06 pasos 2-5 y A1: si hay turnos confirmados se listan y, al confirmar, pasan a "a reprogramar". */
function ModalBloqueo({ onCerrar, onHecho }: { onCerrar: () => void; onHecho: (msj: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [afectados, setAfectados] = useState<{ mensaje: string; turnos: TurnoAfectado[]; datos: DatosBloqueo } | null>(null);
  const { register, handleSubmit, watch, setError: marcar, formState: { errors, isSubmitting } } = useForm<DatosBloqueo>({
    resolver: zodResolver(schemaBloqueo),
    defaultValues: { fechaDesde: hoyAR(), fechaHasta: hoyAR(), diaCompleto: true, horaDesde: '', horaHasta: '', descripcion: '' },
  });
  const diaCompleto = watch('diaCompleto');

  const guardar = async (d: DatosBloqueo, confirmar = false) => {
    setError(null);
    try {
      const cuerpo = {
        fechaDesde: d.fechaDesde,
        fechaHasta: d.fechaHasta,
        horaDesde: d.diaCompleto ? undefined : d.horaDesde,
        horaHasta: d.diaCompleto ? undefined : d.horaHasta,
        motivo: d.motivo,
        descripcion: d.descripcion || undefined,
        confirmar,
      };
      const r = await apiFetch<{ turnosAReprogramar: number }>('/agenda/bloqueos', { method: 'POST', body: JSON.stringify(cuerpo) });
      onHecho(r.turnosAReprogramar ? `Bloqueo creado. ${r.turnosAReprogramar} turno(s) pasaron a "a reprogramar" y se avisó a los clientes.` : 'Bloqueo creado');
    } catch (err) {
      const datos = datosDeError<{ turnos?: TurnoAfectado[] }>(err);
      if (datos?.codigo === 'TURNOS_AFECTADOS') setAfectados({ mensaje: mensajeDeError(err), turnos: datos.turnos ?? [], datos: d });
      else if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  if (afectados) {
    return (
      <ModalConfirmacion
        abierto
        titulo="Hay turnos confirmados en ese horario"
        mensaje={afectados.mensaje}
        textoConfirmar="Bloquear igualmente"
        peligro
        cargando={isSubmitting}
        onCancelar={() => setAfectados(null)}
        onConfirmar={() => guardar(afectados.datos, true)}
      >
        <TablaTurnosAfectados turnos={afectados.turnos} />
      </ModalConfirmacion>
    );
  }

  return (
    <Modal show onHide={onCerrar} centered>
      <Form noValidate onSubmit={handleSubmit((d) => guardar(d))}>
        <Modal.Header closeButton><Modal.Title className="fs-5">Bloquear horario</Modal.Title></Modal.Header>
        <Modal.Body>
          <LeyendaObligatorios />
          {error && <Alert variant="danger">{error}</Alert>}
          <Row>
            <Col sm={6}>
              <Campo id="bq-desde" label="Fecha desde" obligatorio error={errors.fechaDesde?.message}>
                <Form.Control type="date" min={hoyAR()} isInvalid={!!errors.fechaDesde} {...register('fechaDesde')} />
              </Campo>
            </Col>
            <Col sm={6}>
              <Campo id="bq-hasta" label="Fecha hasta" obligatorio error={errors.fechaHasta?.message}>
                <Form.Control type="date" min={hoyAR()} isInvalid={!!errors.fechaHasta} {...register('fechaHasta')} />
              </Campo>
            </Col>
          </Row>
          <Form.Check type="switch" id="bq-dia" label="Día completo" className="mb-3" {...register('diaCompleto')} />
          {!diaCompleto && (
            <Row>
              <Col sm={6}>
                <Campo id="bq-hd" label="Hora desde" obligatorio error={errors.horaDesde?.message}>
                  <Form.Control type="time" step={900} isInvalid={!!errors.horaDesde} {...register('horaDesde')} />
                </Campo>
              </Col>
              <Col sm={6}>
                <Campo id="bq-hh" label="Hora hasta" obligatorio error={errors.horaHasta?.message}>
                  <Form.Control type="time" step={900} isInvalid={!!errors.horaHasta} {...register('horaHasta')} />
                </Campo>
              </Col>
            </Row>
          )}
          <Campo id="bq-motivo" label="Motivo" obligatorio error={errors.motivo?.message}>
            <Form.Select isInvalid={!!errors.motivo} defaultValue="" {...register('motivo')}>
              <option value="" disabled>Elegí el motivo...</option>
              <option value="FERIADO">Feriado</option>
              <option value="MANTENIMIENTO">Mantenimiento</option>
              <option value="OTRO">Otro</option>
            </Form.Select>
          </Campo>
          <Campo id="bq-desc" label="Descripción" error={errors.descripcion?.message} className="mb-0">
            <Form.Control maxLength={100} isInvalid={!!errors.descripcion} {...register('descripcion')} />
          </Campo>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
          <BotonCarga type="submit" cargando={isSubmitting}>Bloquear</BotonCarga>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
