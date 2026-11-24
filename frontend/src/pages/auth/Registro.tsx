import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { AuthSplit } from '../../components/AuthSplit';
import { CampoPassword } from '../../components/CampoPassword';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { BotonCarga } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { AYUDA_PASSWORD, dni, email, nombrePersona, password, telefono } from '../../schemas/validaciones';
import { mensajeDeError } from '../../utils/formato';
import { inicioPorRol } from '../../utils/inicioPorRol';
import type { Sesion } from '../../types';

const schema = z
  .object({
    nombre: nombrePersona('El nombre'),
    apellido: nombrePersona('El apellido'),
    dni,
    telefono,
    email,
    password,
    confirmarPassword: z.string().min(1, 'Confirmá la contraseña'),
  })
  .refine((d) => d.password === d.confirmarPassword, { path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' });
type Datos = z.infer<typeof schema>;

/** CU-AUT-01 Registrar Cuenta (siempre crea un Cliente) */
export function Registro() {
  const { iniciarSesion, usuario } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setError: marcar, formState: { errors, isSubmitting } } = useForm<Datos>({ resolver: zodResolver(schema) });

  if (usuario) return <Navigate to={inicioPorRol(usuario.rol)} replace />;

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      const s = await apiFetch<Sesion & { vinculada: boolean }>('/auth/registro', { method: 'POST', body: JSON.stringify(d) });
      iniciarSesion(s);
      navigate('/mi-cuenta', {
        replace: true,
        state: { aviso: s.vinculada ? 'Cuenta creada. La vinculamos con tu ficha de cliente y tus vehículos.' : '¡Bienvenido! Tu cuenta fue creada.' },
      });
    } catch (err) {
      if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  return (
    <AuthSplit titulo="Creá tu cuenta." texto="Con tu cuenta reservás turnos online, ves el historial de servicios de tus vehículos y recibís los recordatorios.">
      <h2>Registrarse</h2>
      <p className="text-center text-muted mb-3">Completá tus datos para crear una cuenta de cliente</p>
      <LeyendaObligatorios />
      {error && <Alert variant="danger">{error}</Alert>}
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Row>
          <Col sm={6}>
            <Campo id="nombre" label="Nombre" obligatorio error={errors.nombre?.message}>
              <Form.Control autoComplete="given-name" isInvalid={!!errors.nombre} {...register('nombre')} />
            </Campo>
          </Col>
          <Col sm={6}>
            <Campo id="apellido" label="Apellido" obligatorio error={errors.apellido?.message}>
              <Form.Control autoComplete="family-name" isInvalid={!!errors.apellido} {...register('apellido')} />
            </Campo>
          </Col>
          <Col sm={6}>
            <Campo id="dni" label="DNI" obligatorio error={errors.dni?.message} ayuda="Sin puntos ni espacios">
              <Form.Control inputMode="numeric" isInvalid={!!errors.dni} {...register('dni')} />
            </Campo>
          </Col>
          <Col sm={6}>
            <Campo id="telefono" label="Teléfono" obligatorio error={errors.telefono?.message}>
              <Form.Control type="tel" autoComplete="tel" isInvalid={!!errors.telefono} {...register('telefono')} />
            </Campo>
          </Col>
        </Row>
        <Campo id="email" label="Correo electrónico" obligatorio error={errors.email?.message}>
          <Form.Control type="email" autoComplete="email" isInvalid={!!errors.email} {...register('email')} />
        </Campo>
        <Campo id="password" label="Contraseña" obligatorio error={errors.password?.message} ayuda={AYUDA_PASSWORD}>
          <CampoPassword autoComplete="new-password" {...register('password')} />
        </Campo>
        <Campo id="confirmarPassword" label="Confirmar contraseña" obligatorio error={errors.confirmarPassword?.message}>
          <CampoPassword autoComplete="new-password" {...register('confirmarPassword')} />
        </Campo>
        <BotonCarga type="submit" cargando={isSubmitting}>Crear cuenta</BotonCarga>
      </Form>
      <p className="text-center mt-4 mb-0 small">
        ¿Ya tenés cuenta? <Link to="/login" className="fw-semibold">Ingresá</Link>
      </p>
    </AuthSplit>
  );
}
