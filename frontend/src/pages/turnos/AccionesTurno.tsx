import { useState } from 'react';
import { Alert, Form, Modal } from 'react-bootstrap';
import { Campo } from '../../components/Campo';
import { BotonCarga } from '../../components/Ui';
import { apiFetch } from '../../services/api';
import { fecha, mensajeDeError, nombresServicios } from '../../utils/formato';
import type { Turno } from '../../types';

/** CU-AGE-03 Cancelar Turno: pide el motivo y confirma. */
export function ModalCancelar({ turno, onCerrar, onHecho }: { turno: Turno; onCerrar: () => void; onHecho: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [errorCampo, setErrorCampo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const confirmar = async () => {
    if (motivo.trim().length < 3) return setErrorCampo('Indicá el motivo de la cancelación');
    setErrorCampo(null);
    setError(null);
    setEnviando(true);
    try {
      await apiFetch(`/turnos/${turno.id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo: motivo.trim() }) });
      onHecho();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal show onHide={onCerrar} centered>
      <Modal.Header closeButton><Modal.Title className="fs-5">Cancelar turno #{turno.id}</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <p>
          {nombresServicios(turno.servicios)} · {turno.vehiculo.patente} · {fecha(turno.fecha)} {turno.hora} hs.
          <br />
          <span className="text-muted small">La franja queda libre y se envía el aviso de cancelación por correo.</span>
        </p>
        <Campo id="motivo-cancelacion" label="Motivo" obligatorio error={errorCampo ?? undefined} ayuda={`${motivo.length}/250`} className="mb-0">
          <Form.Control as="textarea" rows={2} maxLength={250} value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus isInvalid={!!errorCampo} />
        </Campo>
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Volver</button>
        <BotonCarga type="button" className="btn-sgi-danger btn-sgi" cargando={enviando} onClick={confirmar}>Cancelar turno</BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}
