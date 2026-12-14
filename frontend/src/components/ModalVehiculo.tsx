import { useState } from 'react';
import { Alert, Col, Form, Modal, Row } from 'react-bootstrap';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { FiTruck } from 'react-icons/fi';
import { Campo, LeyendaObligatorios } from './Campo';
import { BotonCarga } from './Ui';
import { apiFetch } from '../services/api';
import { numeroDeInput, vehiculoAltaSchema } from '../schemas/validaciones';
import { marcarErroresDelServidor } from '../utils/formulario';
import { mensajeDeError, normalizarPatente, TEXTO_TIPO_VEHICULO } from '../utils/formato';
import type { TipoVehiculo, Vehiculo } from '../types';

type Datos = z.infer<typeof vehiculoAltaSchema>;

/**
 * CU-CLI-02 Registrar Vehículo sin salir de la reserva: el cliente agrega "mi vehículo"
 * (o el personal, el del cliente elegido) y queda seleccionado en el turno.
 */
export function ModalVehiculo({
  abierto, clienteId, onCerrar, onCreado,
}: {
  abierto: boolean;
  /** Propietario, cuando lo registra el personal. El cliente registra uno propio. */
  clienteId?: number | null;
  onCerrar: () => void;
  onCreado: (v: Vehiculo) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError: marcar, formState: { errors, isSubmitting } } = useForm<Datos>({
    resolver: zodResolver(vehiculoAltaSchema),
    defaultValues: { patente: '', tipo: 'AUTO' },
  });

  const cerrar = () => {
    reset();
    setError(null);
    onCerrar();
  };

  const guardar = async (d: Datos) => {
    setError(null);
    try {
      const v = await apiFetch<Vehiculo>('/vehiculos', {
        method: 'POST',
        body: JSON.stringify({ ...d, patente: normalizarPatente(d.patente), clienteId: clienteId ?? undefined }),
      });
      reset();
      onCreado(v);
    } catch (err) {
      if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  return (
    <Modal show={abierto} onHide={cerrar} centered size="lg">
      <Form noValidate onSubmit={handleSubmit(guardar)}>
        <Modal.Header closeButton>
          <Modal.Title className="d-flex align-items-center gap-2 fs-5"><FiTruck aria-hidden /> {clienteId ? 'Agregar vehículo del cliente' : 'Agregar mi vehículo'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <LeyendaObligatorios />
          <Row>
            <Col md={4}>
              <Campo id="mv-patente" label="Patente" obligatorio error={errors.patente?.message} ayuda="AAA123 o AB123CD">
                <Form.Control className="text-uppercase" maxLength={9} isInvalid={!!errors.patente} autoFocus {...register('patente')} />
              </Campo>
            </Col>
            <Col md={4}>
              <Campo id="mv-marca" label="Marca" obligatorio error={errors.marca?.message}>
                <Form.Control isInvalid={!!errors.marca} {...register('marca')} />
              </Campo>
            </Col>
            <Col md={4}>
              <Campo id="mv-modelo" label="Modelo" obligatorio error={errors.modelo?.message}>
                <Form.Control isInvalid={!!errors.modelo} {...register('modelo')} />
              </Campo>
            </Col>
            <Col md={4}>
              <Campo id="mv-anio" label="Año" obligatorio error={errors.anio?.message}>
                <Form.Control type="number" inputMode="numeric" isInvalid={!!errors.anio} {...register('anio', numeroDeInput)} />
              </Campo>
            </Col>
            <Col md={4}>
              <Campo id="mv-tipo" label="Tipo" obligatorio error={errors.tipo?.message}>
                <Form.Select {...register('tipo')}>
                  {(Object.keys(TEXTO_TIPO_VEHICULO) as TipoVehiculo[]).map((t) => <option key={t} value={t}>{TEXTO_TIPO_VEHICULO[t]}</option>)}
                </Form.Select>
              </Campo>
            </Col>
            <Col md={4}>
              <Campo id="mv-km" label="Kilometraje" obligatorio error={errors.km?.message}>
                <Form.Control type="number" inputMode="numeric" min={0} isInvalid={!!errors.km} {...register('km', numeroDeInput)} />
              </Campo>
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn-sgi-ghost" onClick={cerrar}>Cancelar</button>
          <BotonCarga type="submit" cargando={isSubmitting}>Guardar y elegir</BotonCarga>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
