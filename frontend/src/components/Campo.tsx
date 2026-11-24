import type { ReactNode } from 'react';
import { Form } from 'react-bootstrap';
import { FiAlertCircle } from 'react-icons/fi';

/**
 * Campo de formulario (RN-09): los obligatorios se marcan con *, y el error se muestra
 * en rojo debajo del campo con texto e ícono (nunca solo color).
 */
export function Campo({
  id, label, obligatorio = false, error, ayuda, children, className = 'mb-3',
}: {
  id: string; label: string; obligatorio?: boolean; error?: string; ayuda?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <Form.Group controlId={id} className={className}>
      <Form.Label>
        {label}
        {obligatorio && <span className="obligatorio" aria-hidden="true"> *</span>}
        {obligatorio && <span className="visually-hidden"> (obligatorio)</span>}
      </Form.Label>
      {children}
      {error ? (
        <div className="campo-error" role="alert">
          <FiAlertCircle aria-hidden="true" /> {error}
        </div>
      ) : (
        ayuda && <Form.Text>{ayuda}</Form.Text>
      )}
    </Form.Group>
  );
}

export function LeyendaObligatorios() {
  return (
    <p className="small text-muted mb-3">
      Los campos marcados con <span className="obligatorio">*</span> son obligatorios.
    </p>
  );
}
