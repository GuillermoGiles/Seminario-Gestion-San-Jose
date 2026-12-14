import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Col, Form, Modal, Row } from 'react-bootstrap';
import { FiCalendar, FiClipboard, FiEdit2, FiList, FiSlash } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Campo } from '../../components/Campo';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo, Patente, TablaTurnosAfectados } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { apellidoNombre, datosDeError, fecha, km, mensajeDeError, nombresServicios, TEXTO_TIPO_VEHICULO } from '../../utils/formato';
import type { FichaVehiculo as Ficha, TurnoAfectado } from '../../types';

const MOTIVOS = { VENDIDO: 'Vendido', BAJA_DEFINITIVA: 'Baja definitiva', ERROR_DE_CARGA: 'Error de carga', OTRO: 'Otro' } as const;

/** CU-CLI-04 Consultar Ficha de Vehículo (+ CU-CLI-06 Desactivar, Administrador). */
export function FichaVehiculo() {
  const { id } = useParams();
  const { state } = useLocation();
  const { tieneRol } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const esCliente = tieneRol('CLIENTE');
  const esPersonal = !esCliente;
  const [aviso, setAviso] = useState<string | null>((state as { aviso?: string } | null)?.aviso ?? null);
  const [bajaAbierta, setBajaAbierta] = useState(false);
  const { data: v, loading, error, recargar } = useFetch<Ficha>(`/vehiculos/${id}`);

  if (loading && !v) return <Cargando />;
  if (error || !v) return <div className="page"><ErrorCarga mensaje={error ?? 'Vehículo no registrado'} /></div>;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="FICHA DEL VEHÍCULO"
        titulo={`${v.marca} ${v.modelo}`}
        texto={<><Patente patente={v.patente} /> <span className="ms-2"><EtiquetaActivo activo={v.activo} /></span></>}
        acciones={
          <>
            <Link to={`/vehiculos/${v.id}/historial`} className="btn-sgi-outline"><FiList /> Historial completo</Link>
            {v.activo && (esAdmin || esCliente) && <Link to={`/vehiculos/${v.id}/editar`} className="btn-sgi-outline"><FiEdit2 /> Editar</Link>}
            {v.activo && esPersonal && <Link to={`/servicios-realizados/nuevo?vehiculoId=${v.id}`} className="btn-sgi-outline"><FiClipboard /> Registrar servicio</Link>}
            {v.activo && esCliente && <Link to={`/reservar?vehiculoId=${v.id}`} className="btn-sgi"><FiCalendar /> Reservar turno</Link>}
            {v.activo && esAdmin && <button type="button" className="btn-sgi-danger btn-sgi-ghost" onClick={() => setBajaAbierta(true)}><FiSlash /> Desactivar</button>}
          </>
        }
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {!v.activo && (
        <Alert variant="warning">
          Vehículo inactivo desde el {fecha(v.fechaBaja)} · Motivo: {v.motivoBaja ? MOTIVOS[v.motivoBaja as keyof typeof MOTIVOS] : '—'}
          {v.observacionBaja ? ` (${v.observacionBaja})` : ''}. La ficha es de solo lectura y se conserva el historial.
        </Alert>
      )}

      <Row className="g-3 mb-3">
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Datos del vehículo</h5></div>
            <div className="card-sgi-body">
              <Row as="dl" className="mb-0">
                <Col xs={6} as="dt" className="small text-muted">Año</Col><Col xs={6} as="dd">{v.anio}</Col>
                <Col xs={6} as="dt" className="small text-muted">Tipo</Col><Col xs={6} as="dd">{TEXTO_TIPO_VEHICULO[v.tipo]}</Col>
                <Col xs={6} as="dt" className="small text-muted">Kilometraje</Col><Col xs={6} as="dd">{km(v.km)}</Col>
                <Col xs={6} as="dt" className="small text-muted">Próximo service</Col>
                <Col xs={6} as="dd">
                  {v.kmProximoService || v.fechaProximoService
                    ? [v.kmProximoService && km(v.kmProximoService), v.fechaProximoService && fecha(v.fechaProximoService)].filter(Boolean).join(' o ')
                    : '—'}
                </Col>
                <Col xs={6} as="dt" className="small text-muted">Servicios realizados</Col><Col xs={6} as="dd">{v.totalServicios}</Col>
                <Col xs={6} as="dt" className="small text-muted">Observaciones</Col><Col xs={6} as="dd" className="mb-0">{v.observaciones || '—'}</Col>
              </Row>
            </div>
          </div>
        </Col>
        <Col lg={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Propietario</h5></div>
            <div className="card-sgi-body">
              <div className="fw-bold fs-5 mb-1">
                {esPersonal ? <Link to={`/clientes/${v.cliente.id}`}>{apellidoNombre(v.cliente)}</Link> : apellidoNombre(v.cliente)}
              </div>
              <div className="text-muted">DNI {v.cliente.dni}</div>
              <div>{v.cliente.telefono}</div>
              <div className="text-break">{v.cliente.email}</div>
            </div>
          </div>
        </Col>
      </Row>

      <Row className="g-3">
        <Col lg={7}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Últimos servicios</h5></div>
            <Grilla
              titulo="Últimos servicios"
              filas={v.ultimosServicios}
              clave={(s) => s.id}
              vacio="Sin historial disponible"
              columnas={[
                { titulo: 'Fecha', celda: (s) => fecha(s.fecha) },
                { titulo: 'Servicio', celda: (s) => s.servicio },
                { titulo: 'Km', celda: (s) => km(s.km), ocultarMovil: true },
                { titulo: 'Realizado por', celda: (s) => s.realizadoPor, ocultarMovil: true },
              ]}
            />
          </div>
        </Col>
        <Col lg={5}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Turnos futuros</h5></div>
            <Grilla
              titulo="Turnos futuros"
              filas={v.turnosFuturos}
              clave={(t) => t.id}
              vacio="Sin turnos pendientes"
              columnas={[
                { titulo: 'Fecha', celda: (t) => <Link to={`/turnos/${t.id}`}>{fecha(t.fecha)}</Link> },
                { titulo: 'Hora', celda: (t) => t.hora },
                { titulo: 'Servicio', celda: (t) => nombresServicios(t.servicios) },
              ]}
            />
          </div>
        </Col>
      </Row>

      {bajaAbierta && (
        <ModalBaja
          vehiculoId={v.id}
          patente={v.patente}
          onCerrar={() => setBajaAbierta(false)}
          onHecho={(msj) => { setBajaAbierta(false); setAviso(msj); recargar(); }}
        />
      )}
    </div>
  );
}

const schemaBaja = z
  .object({
    motivo: z.enum(['VENDIDO', 'BAJA_DEFINITIVA', 'ERROR_DE_CARGA', 'OTRO'], { message: 'Elegí el motivo de la baja' }),
    observacion: z.string().trim().max(250, 'Máximo 250 caracteres').optional(),
  })
  .refine((d) => d.motivo !== 'OTRO' || !!d.observacion, { path: ['observacion'], message: 'La observación es obligatoria cuando el motivo es "Otro"' });
type DatosBaja = z.infer<typeof schemaBaja>;

/** CU-CLI-06 Desactivar Vehículo: motivo, confirmación y aviso de turnos futuros que se cancelan. */
function ModalBaja({ vehiculoId, patente, onCerrar, onHecho }: { vehiculoId: number; patente: string; onCerrar: () => void; onHecho: (msj: string) => void }) {
  const previa = useFetch<{ cantidadTurnosFuturos: number; turnosFuturos: TurnoAfectado[] }>(`/vehiculos/${vehiculoId}/baja`);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<DatosBaja>({ resolver: zodResolver(schemaBaja) });
  const motivo = watch('motivo');

  const enviar = async (d: DatosBaja) => {
    setError(null);
    try {
      const r = await apiFetch<{ mensaje: string; turnosCancelados: number }>(`/vehiculos/${vehiculoId}/desactivar`, {
        method: 'POST',
        body: JSON.stringify({ ...d, confirmar: true }),
      });
      onHecho(r.turnosCancelados ? `${r.mensaje}. Se cancelaron ${r.turnosCancelados} turno(s) y se notificó al cliente.` : r.mensaje);
    } catch (err) {
      setError(datosDeError(err)?.error ?? mensajeDeError(err));
    }
  };

  return (
    <Modal show onHide={onCerrar} centered size="lg">
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Modal.Header closeButton><Modal.Title className="fs-5">Desactivar vehículo {patente}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <p className="text-muted">El vehículo deja de estar disponible para nuevos turnos. Su historial se conserva (baja lógica).</p>
          {previa.loading ? <Cargando /> : previa.data && previa.data.cantidadTurnosFuturos > 0 && (
            <Alert variant="warning">
              <strong>El vehículo tiene {previa.data.cantidadTurnosFuturos} turno(s) futuro(s).</strong> Si confirmás, se cancelan y se avisa al cliente por correo.
              <div className="mt-2 bg-white rounded"><TablaTurnosAfectados turnos={previa.data.turnosFuturos} /></div>
            </Alert>
          )}
          <Campo id="b-motivo" label="Motivo" obligatorio error={errors.motivo?.message}>
            <Form.Select isInvalid={!!errors.motivo} {...register('motivo')} defaultValue="">
              <option value="" disabled>Elegí el motivo...</option>
              {Object.entries(MOTIVOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </Form.Select>
          </Campo>
          <Campo id="b-obs" label="Observación" obligatorio={motivo === 'OTRO'} error={errors.observacion?.message}>
            <Form.Control as="textarea" rows={2} maxLength={250} isInvalid={!!errors.observacion} {...register('observacion')} />
          </Campo>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
          <BotonCarga type="submit" className="btn-sgi-danger btn-sgi" cargando={isSubmitting}>Confirmar baja</BotonCarga>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
