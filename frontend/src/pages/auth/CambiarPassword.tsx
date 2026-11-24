import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Form } from 'react-bootstrap';
import { MarcoFormulario } from '../../components/Formulario';
import { CampoPassword } from '../../components/CampoPassword';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { BotonCarga } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { AYUDA_PASSWORD, password } from '../../schemas/validaciones';
import { mensajeDeError } from '../../utils/formato';
import { inicioPorRol } from '../../utils/inicioPorRol';
import type { Sesion } from '../../types';

const schema = z
  .object({
    actual: z.string().min(1, 'Ingresá tu contraseña actual'),
    password,
    confirmarPassword: z.string().min(1, 'Confirmá la contraseña'),
  })
  .refine((d) => d.password === d.confirmarPassword, { path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' })
  .refine((d) => d.actual !== d.password, { path: ['password'], message: 'La nueva contraseña debe ser distinta de la actual' });
type Datos = z.infer<typeof schema>;

/** CU-AUT-04 A3 (cambio con sesión activa) y cambio obligatorio de la contraseña temporal (CU-AUT-05). */
export function CambiarPassword() {
  const { usuario, iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const { register, handleSubmit, reset, setError: marcar, formState: { errors, isSubmitting } } = useForm<Datos>({ resolver: zodResolver(schema) });
  const obligatorio = usuario?.debeCambiarPassword;

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      const s = await apiFetch<Sesion>('/auth/cambiar-password', { method: 'POST', body: JSON.stringify(d) });
      iniciarSesion(s);
      reset();
      if (obligatorio) navigate(inicioPorRol(s.usuario.rol), { replace: true });
      else setOk(true);
    } catch (err) {
      if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  return (
    <MarcoFormulario
      titulo="Cambiar contraseña"
      subtitulo={obligatorio ? 'Tu cuenta tiene una contraseña temporal. Definí una nueva para continuar.' : 'Las demás sesiones abiertas se cerrarán.'}
      error={error}
      onCerrarError={() => setError(null)}
      ancho={480}
    >
      {ok && <Alert variant="success">Contraseña actualizada.</Alert>}
      <LeyendaObligatorios />
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Campo id="actual" label={obligatorio ? 'Contraseña temporal' : 'Contraseña actual'} obligatorio error={errors.actual?.message}>
          <CampoPassword autoComplete="current-password" autoFocus {...register('actual')} />
        </Campo>
        <Campo id="password" label="Nueva contraseña" obligatorio error={errors.password?.message} ayuda={AYUDA_PASSWORD}>
          <CampoPassword autoComplete="new-password" {...register('password')} />
        </Campo>
        <Campo id="confirmarPassword" label="Confirmar contraseña" obligatorio error={errors.confirmarPassword?.message}>
          <CampoPassword autoComplete="new-password" {...register('confirmarPassword')} />
        </Campo>
        <BotonCarga type="submit" cargando={isSubmitting} className="btn-sgi w-100">Guardar contraseña</BotonCarga>
      </Form>
    </MarcoFormulario>
  );
}
