import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Form } from 'react-bootstrap';
import { AuthSplit } from '../../components/AuthSplit';
import { CampoPassword } from '../../components/CampoPassword';
import { Campo } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { BotonCarga } from '../../components/Ui';
import { apiFetch } from '../../services/api';
import { AYUDA_PASSWORD, email, password } from '../../schemas/validaciones';
import { mensajeDeError } from '../../utils/formato';

const schemaSolicitud = z.object({ email });
const schemaRestablecer = z
  .object({
    codigo: z.string().trim().regex(/^\d{6}$/, 'El código debe tener 6 dígitos'),
    password,
    confirmarPassword: z.string().min(1, 'Confirmá la contraseña'),
  })
  .refine((d) => d.password === d.confirmarPassword, { path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' });

/** CU-AUT-04 Recuperar Contraseña: P1 pide el código, P2 lo valida y define la nueva. */
export function Recuperar() {
  const navigate = useNavigate();
  const [paso, setPaso] = useState<1 | 2>(1);
  const [correo, setCorreo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const f1 = useForm<z.infer<typeof schemaSolicitud>>({ resolver: zodResolver(schemaSolicitud) });
  const f2 = useForm<z.infer<typeof schemaRestablecer>>({ resolver: zodResolver(schemaRestablecer) });

  const solicitar = async (d: { email: string }) => {
    setError(null);
    try {
      const r = await apiFetch<{ mensaje: string }>('/auth/recuperar/solicitar', { method: 'POST', body: JSON.stringify(d) });
      setCorreo(d.email);
      setAviso(r.mensaje);
      setPaso(2);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const restablecer = async (d: z.infer<typeof schemaRestablecer>) => {
    setError(null);
    try {
      const r = await apiFetch<{ mensaje: string }>('/auth/recuperar/restablecer', {
        method: 'POST',
        body: JSON.stringify({ ...d, email: correo }),
      });
      navigate('/login', { replace: true, state: { aviso: r.mensaje } });
    } catch (err) {
      if (!marcarErroresDelServidor(err, f2.setError)) setError(mensajeDeError(err));
    }
  };

  return (
    <AuthSplit titulo="Recuperá tu acceso." texto="Te enviamos un código de 6 dígitos a tu correo. Vence a los 15 minutos.">
      <h2>Recuperar contraseña</h2>
      <p className="text-center text-muted mb-4">Paso {paso} de 2</p>
      {error && <Alert variant="danger">{error}</Alert>}

      {paso === 1 ? (
        <Form noValidate onSubmit={f1.handleSubmit(solicitar)}>
          <Campo id="email" label="Correo electrónico" obligatorio error={f1.formState.errors.email?.message}>
            <Form.Control type="email" autoComplete="email" autoFocus isInvalid={!!f1.formState.errors.email} {...f1.register('email')} />
          </Campo>
          <BotonCarga type="submit" cargando={f1.formState.isSubmitting}>Enviar código</BotonCarga>
        </Form>
      ) : (
        <Form noValidate onSubmit={f2.handleSubmit(restablecer)}>
          {aviso && <Alert variant="info">{aviso}</Alert>}
          <Campo id="codigo" label="Código recibido" obligatorio error={f2.formState.errors.codigo?.message}>
            <Form.Control inputMode="numeric" maxLength={6} autoComplete="one-time-code" autoFocus isInvalid={!!f2.formState.errors.codigo} {...f2.register('codigo')} />
          </Campo>
          <Campo id="password" label="Nueva contraseña" obligatorio error={f2.formState.errors.password?.message} ayuda={AYUDA_PASSWORD}>
            <CampoPassword autoComplete="new-password" {...f2.register('password')} />
          </Campo>
          <Campo id="confirmarPassword" label="Confirmar contraseña" obligatorio error={f2.formState.errors.confirmarPassword?.message}>
            <CampoPassword autoComplete="new-password" {...f2.register('confirmarPassword')} />
          </Campo>
          <BotonCarga type="submit" cargando={f2.formState.isSubmitting}>Cambiar contraseña</BotonCarga>
          <button type="button" className="btn btn-link w-100 mt-2 small" onClick={() => f1.handleSubmit(solicitar)()} disabled={f1.formState.isSubmitting}>
            Reenviar código
          </button>
        </Form>
      )}
      <p className="text-center mt-3 mb-0 small"><Link to="/login">Volver a ingresar</Link></p>
    </AuthSplit>
  );
}
