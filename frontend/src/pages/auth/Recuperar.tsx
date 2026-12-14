import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Form } from 'react-bootstrap';
import { FiMail } from 'react-icons/fi';
import { AuthSplit } from '../../components/AuthSplit';
import { Campo } from '../../components/Campo';
import { BotonCarga } from '../../components/Ui';
import { apiFetch } from '../../services/api';
import { email } from '../../schemas/validaciones';
import { mensajeDeError } from '../../utils/formato';

const schema = z.object({ email });

/**
 * CU-AUT-04 Recuperar Contraseña · P1: pide el correo y envía un enlace para crear una
 * contraseña nueva (vence a los 30 minutos y sirve una sola vez). P2 está en /restablecer.
 */
export function Recuperar() {
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const solicitar = async (d: { email: string }) => {
    setError(null);
    try {
      const r = await apiFetch<{ mensaje: string }>('/auth/recuperar/solicitar', { method: 'POST', body: JSON.stringify(d) });
      setEnviadoA(d.email);
      setAviso(r.mensaje);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  return (
    <AuthSplit titulo="Recuperá tu acceso." texto="Te enviamos por correo un enlace para crear una contraseña nueva. Vence a los 30 minutos.">
      <h2>Recuperar contraseña</h2>
      {error && <Alert variant="danger">{error}</Alert>}

      {enviadoA ? (
        <div className="text-center">
          <FiMail size={36} className="text-primary mb-3" aria-hidden />
          <Alert variant="info" className="text-start">{aviso}</Alert>
          <p className="small text-muted">
            Abrí el enlace desde <strong>{enviadoA}</strong>. Si no te llega en unos minutos, revisá la carpeta de spam o pedí uno nuevo.
          </p>
          <BotonCarga type="button" className="btn-sgi-outline" cargando={f.formState.isSubmitting} onClick={() => f.handleSubmit(solicitar)()}>
            Reenviar enlace
          </BotonCarga>
          <button type="button" className="btn btn-link w-100 mt-2 small" onClick={() => { setEnviadoA(null); setAviso(null); }}>
            Usar otro correo
          </button>
        </div>
      ) : (
        <Form noValidate onSubmit={f.handleSubmit(solicitar)}>
          <p className="text-muted small">Ingresá el correo de tu cuenta y te mandamos un enlace para restablecer la contraseña.</p>
          <Campo id="email" label="Correo electrónico" obligatorio error={f.formState.errors.email?.message}>
            <Form.Control type="email" autoComplete="email" autoFocus isInvalid={!!f.formState.errors.email} {...f.register('email')} />
          </Campo>
          <BotonCarga type="submit" cargando={f.formState.isSubmitting}>Enviar enlace</BotonCarga>
        </Form>
      )}
      <p className="text-center mt-3 mb-0 small"><Link to="/login">Volver a ingresar</Link></p>
    </AuthSplit>
  );
}
