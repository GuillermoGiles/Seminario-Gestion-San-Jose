import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { MarcoFormulario } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { Cargando } from '../../components/Estado';
import { BotonCarga } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { dni, email, nombrePersona, telefono } from '../../schemas/validaciones';
import { datosDeError, mensajeDeError } from '../../utils/formato';
import type { Cliente } from '../../types';

const schema = z.object({ nombre: nombrePersona('El nombre'), apellido: nombrePersona('El apellido'), dni, telefono, email });
type Datos = z.infer<typeof schema>;

/**
 * CU-CLI-01 Registrar Datos de Cliente y CU-CLI-03 Editar Datos.
 * Rutas: /clientes/nuevo y /clientes/:id/editar (Administrador), /mis-datos (Cliente).
 */
export function ClienteForm() {
  const { id } = useParams();
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const { usuario, refrescarUsuario } = useAuth();
  const esMisDatos = pathname === '/mis-datos';
  const [clienteId, setClienteId] = useState<number | null>(id ? Number(id) : null);
  const [cargando, setCargando] = useState(Boolean(id) || esMisDatos);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>((state as { aviso?: string } | null)?.aviso ?? null);
  const [dniExistente, setDniExistente] = useState<number | null>(null);

  const { register, handleSubmit, reset, setError: marcar, formState: { errors, isSubmitting } } = useForm<Datos>({
    resolver: zodResolver(schema),
    defaultValues: esMisDatos && usuario ? { nombre: usuario.nombre, apellido: usuario.apellido, email: usuario.email, dni: '', telefono: '' } : undefined,
  });

  useEffect(() => {
    const ruta = esMisDatos ? '/clientes/mio' : id ? `/clientes/${id}` : null;
    if (!ruta) return;
    apiFetch<Cliente | null>(ruta)
      .then((c) => {
        if (c) {
          setClienteId(c.id);
          reset({ nombre: c.nombre, apellido: c.apellido, dni: c.dni, telefono: c.telefono, email: c.email });
        }
      })
      .catch((err) => setError(mensajeDeError(err)))
      .finally(() => setCargando(false));
  }, [id, esMisDatos, reset]);

  const edicion = clienteId !== null;

  const enviar = async (d: Datos) => {
    setError(null);
    setOk(null);
    setDniExistente(null);
    try {
      if (edicion) {
        const { dni: _dni, ...resto } = d;
        void _dni;
        await apiFetch(`/clientes/${clienteId}`, { method: 'PUT', body: JSON.stringify(resto) });
        if (esMisDatos) {
          await refrescarUsuario();
          setOk('Tus datos fueron actualizados');
        } else navigate(`/clientes/${clienteId}`, { state: { aviso: 'Datos del cliente actualizados' } });
      } else {
        const c = await apiFetch<Cliente>('/clientes', { method: 'POST', body: JSON.stringify(d) });
        if (esMisDatos) {
          await refrescarUsuario();
          setClienteId(c.id);
          navigate('/mi-cuenta', { replace: true, state: { aviso: 'Tus datos quedaron registrados. Ya podés cargar tus vehículos y reservar turnos.' } });
        } else navigate(`/clientes/${c.id}`, { state: { aviso: 'Cliente registrado' } });
      }
    } catch (err) {
      const datos = datosDeError<{ clienteId?: number }>(err);
      if (datos?.codigo === 'DNI_EXISTENTE' && datos.clienteId) setDniExistente(datos.clienteId);
      if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  if (cargando) return <Cargando />;

  return (
    <MarcoFormulario
      titulo={esMisDatos ? 'Mis datos' : edicion ? 'Editar cliente' : 'Nuevo cliente'}
      subtitulo={
        esMisDatos && !edicion
          ? 'Antes de continuar, completá tus datos de cliente.'
          : edicion
            ? 'El DNI no se puede modificar.'
            : 'Alta presencial o telefónica: la ficha queda sin cuenta de acceso.'
      }
      error={error}
      onCerrarError={() => setError(null)}
    >
      {ok && <Alert variant="success" dismissible onClose={() => setOk(null)}>{ok}</Alert>}
      {dniExistente && (
        <Alert variant="warning">
          Ya existe un cliente con ese DNI. <Link to={`/clientes/${dniExistente}`} className="fw-bold">Ver la ficha existente</Link>
        </Alert>
      )}
      <LeyendaObligatorios />
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Row>
          <Col md={6}>
            <Campo id="c-nombre" label="Nombre" obligatorio error={errors.nombre?.message}>
              <Form.Control isInvalid={!!errors.nombre} {...register('nombre')} />
            </Campo>
          </Col>
          <Col md={6}>
            <Campo id="c-apellido" label="Apellido" obligatorio error={errors.apellido?.message}>
              <Form.Control isInvalid={!!errors.apellido} {...register('apellido')} />
            </Campo>
          </Col>
          <Col md={6}>
            <Campo id="c-dni" label="DNI" obligatorio={!edicion} error={errors.dni?.message} ayuda={edicion ? 'Solo lectura' : 'Sin puntos ni espacios'}>
              <Form.Control inputMode="numeric" readOnly={edicion} isInvalid={!!errors.dni} {...register('dni')} />
            </Campo>
          </Col>
          <Col md={6}>
            <Campo id="c-telefono" label="Teléfono" obligatorio error={errors.telefono?.message}>
              <Form.Control type="tel" isInvalid={!!errors.telefono} {...register('telefono')} />
            </Campo>
          </Col>
        </Row>
        <Campo id="c-email" label="Correo electrónico" obligatorio error={errors.email?.message} ayuda="Se usa para enviar los comprobantes y recordatorios">
          <Form.Control type="email" isInvalid={!!errors.email} {...register('email')} />
        </Campo>
        <div className="d-flex gap-2 justify-content-end">
          {!esMisDatos && <button type="button" className="btn-sgi-ghost" onClick={() => navigate(-1)}>Cancelar</button>}
          <BotonCarga type="submit" cargando={isSubmitting}>Guardar</BotonCarga>
        </div>
      </Form>
    </MarcoFormulario>
  );
}
