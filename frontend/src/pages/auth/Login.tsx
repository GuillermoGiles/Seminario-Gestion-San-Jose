import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Form } from 'react-bootstrap';
import { AuthSplit } from '../../components/AuthSplit';
import { CampoPassword } from '../../components/CampoPassword';
import { Campo } from '../../components/Campo';
import { BotonCarga } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { email } from '../../schemas/validaciones';
import { datosDeError, mensajeDeError } from '../../utils/formato';
import { inicioPorRol } from '../../utils/inicioPorRol';

const schema = z.object({ email, password: z.string().min(1, 'La contraseña es obligatoria') });
type Datos = z.infer<typeof schema>;

/** CU-AUT-02 Iniciar Sesión */
export function Login() {
  const { login, usuario } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const estado = location.state as { desde?: string; sesionExpirada?: boolean; mensaje?: string; aviso?: string } | null;
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Datos>({ resolver: zodResolver(schema) });

  if (usuario) return <Navigate to={inicioPorRol(usuario.rol)} replace />;

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      const u = await login(d.email, d.password);
      if (u.debeCambiarPassword) return navigate('/cambiar-password', { replace: true });
      const desde = estado?.desde && estado.desde !== '/login' ? estado.desde : null;
      navigate(desde ?? inicioPorRol(u.rol), { replace: true });
    } catch (err) {
      const datos = datosDeError<{ intentosRestantes?: number }>(err);
      let msj = mensajeDeError(err);
      if (datos?.intentosRestantes !== undefined && datos.intentosRestantes > 0 && datos.intentosRestantes <= 2) {
        msj += `. Te quedan ${datos.intentosRestantes} intento${datos.intentosRestantes === 1 ? '' : 's'} antes del bloqueo temporal.`;
      }
      setError(msj);
    }
  };

  return (
    <AuthSplit titulo="Tu auto, en buenas manos." texto="Reservá turnos de lavado y lubricación, seguí el historial de tus vehículos y recibí los avisos por correo.">
      <h2>Ingresar</h2>
      <p className="text-center text-muted mb-4">Accedé con tu correo y contraseña</p>
      {estado?.sesionExpirada && <Alert variant="warning">{estado.mensaje ?? 'Tu sesión expiró. Ingresá nuevamente.'}</Alert>}
      {estado?.aviso && <Alert variant="success">{estado.aviso}</Alert>}
      {error && <Alert variant="danger" role="alert">{error}</Alert>}
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Campo id="email" label="Correo electrónico" obligatorio error={errors.email?.message}>
          <Form.Control type="email" autoComplete="email" autoFocus isInvalid={!!errors.email} {...register('email')} />
        </Campo>
        <Campo id="password" label="Contraseña" obligatorio error={errors.password?.message}>
          <CampoPassword autoComplete="current-password" {...register('password')} />
        </Campo>
        <div className="text-end mb-3">
          <Link to="/recuperar" className="small fw-semibold">¿Olvidaste tu contraseña?</Link>
        </div>
        <BotonCarga type="submit" cargando={isSubmitting}>Ingresar</BotonCarga>
      </Form>
      <p className="text-center mt-4 mb-0 small">
        ¿No tenés cuenta? <Link to="/registro" className="fw-semibold">Registrate</Link>
      </p>
      <p className="text-center mt-2 mb-0 small"><Link to="/">Volver al inicio</Link></p>
    </AuthSplit>
  );
}
