import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Form } from 'react-bootstrap';
import { AuthSplit } from '../../components/AuthSplit';
import { CampoPassword } from '../../components/CampoPassword';
import { Campo } from '../../components/Campo';
import { Cargando } from '../../components/Estado';
import { BotonCarga } from '../../components/Ui';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { apiFetch } from '../../services/api';
import { AYUDA_PASSWORD, password } from '../../schemas/validaciones';
import { mensajeDeError } from '../../utils/formato';

const schema = z
  .object({
    password,
    confirmarPassword: z.string().min(1, 'Confirmá la contraseña'),
  })
  .refine((d) => d.password === d.confirmarPassword, { path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' });

/** CU-AUT-04 Recuperar Contraseña · P2: desde el enlace del correo se define la contraseña nueva. */
export function Restablecer() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const token = query.get('token') ?? '';
  const [estado, setEstado] = useState<'validando' | 'valido' | 'invalido'>(token ? 'validando' : 'invalido');
  const [cuenta, setCuenta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!token) return;
    apiFetch<{ email: string }>('/auth/recuperar/validar', { method: 'POST', body: JSON.stringify({ token }) })
      .then((r) => {
        setCuenta(r.email);
        setEstado('valido');
      })
      .catch(() => setEstado('invalido'));
  }, [token]);

  const restablecer = async (d: z.infer<typeof schema>) => {
    setError(null);
    try {
      const r = await apiFetch<{ mensaje: string }>('/auth/recuperar/restablecer', { method: 'POST', body: JSON.stringify({ ...d, token }) });
      navigate('/login', { replace: true, state: { aviso: r.mensaje } });
    } catch (err) {
      if (!marcarErroresDelServidor(err, f.setError)) setError(mensajeDeError(err));
    }
  };

  return (
    <AuthSplit titulo="Nueva contraseña." texto="Elegí una contraseña que no uses en otros sitios.">
      <h2>Restablecer contraseña</h2>
      {estado === 'validando' && <Cargando texto="Verificando el enlace..." />}
      {estado === 'invalido' && (
        <>
          <Alert variant="warning">El enlace no es válido o ya venció (dura 30 minutos y se puede usar una sola vez).</Alert>
          <Link to="/recuperar" className="btn-sgi w-100 justify-content-center">Pedir un enlace nuevo</Link>
        </>
      )}
      {estado === 'valido' && (
        <Form noValidate onSubmit={f.handleSubmit(restablecer)}>
          {cuenta && <p className="text-center text-muted small mb-3">Cuenta: <strong>{cuenta}</strong></p>}
          {error && <Alert variant="danger">{error}</Alert>}
          <Campo id="password" label="Nueva contraseña" obligatorio error={f.formState.errors.password?.message} ayuda={AYUDA_PASSWORD}>
            <CampoPassword autoComplete="new-password" autoFocus {...f.register('password')} />
          </Campo>
          <Campo id="confirmarPassword" label="Confirmar contraseña" obligatorio error={f.formState.errors.confirmarPassword?.message}>
            <CampoPassword autoComplete="new-password" {...f.register('confirmarPassword')} />
          </Campo>
          <BotonCarga type="submit" cargando={f.formState.isSubmitting}>Guardar contraseña</BotonCarga>
        </Form>
      )}
      <p className="text-center mt-3 mb-0 small"><Link to="/login">Volver a ingresar</Link></p>
    </AuthSplit>
  );
}
