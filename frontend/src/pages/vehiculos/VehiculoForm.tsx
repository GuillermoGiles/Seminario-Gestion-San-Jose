import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Col, Form, Row } from 'react-bootstrap';
import { MarcoFormulario } from '../../components/Formulario';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { Cargando } from '../../components/Estado';
import { BotonCarga, ModalConfirmacion } from '../../components/Ui';
import { useAuth } from '../../hooks/useAuth';
import { useFetch } from '../../hooks/useFetch';
import { apiFetch } from '../../services/api';
import { anio, kilometraje, numeroDeInput, patente, textoOpcional } from '../../schemas/validaciones';
import { datosDeError, mensajeDeError, normalizarPatente, TEXTO_TIPO_VEHICULO } from '../../utils/formato';
import type { Cliente, FichaVehiculo, TipoVehiculo, Vehiculo } from '../../types';

const tecnicos = {
  marca: z.string().trim().min(2, 'La marca debe tener entre 2 y 30 caracteres').max(30, 'La marca debe tener entre 2 y 30 caracteres'),
  modelo: z.string().trim().min(1, 'El modelo es obligatorio').max(40, 'El modelo no puede superar los 40 caracteres'),
  anio,
  tipo: z.enum(['AUTO', 'CAMIONETA', 'UTILITARIO', 'MOTO', 'OTRO'], { message: 'Elegí el tipo de vehículo' }),
  km: kilometraje,
  observaciones: textoOpcional(250),
};
const schemaAlta = z.object({ patente, clienteId: z.number().optional(), ...tecnicos });
const schemaEdicion = z.object({ patente: z.string(), clienteId: z.number().optional(), ...tecnicos });
type Datos = z.infer<typeof schemaAlta>;

/** CU-CLI-02 Registrar Vehículo y CU-CLI-03 Editar Datos (Administrador y Cliente). */
export function VehiculoForm() {
  const { id } = useParams();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const { tieneRol } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const edicion = Boolean(id);
  const [cargando, setCargando] = useState(edicion);
  const [error, setError] = useState<string | null>(null);
  const [confirmarKm, setConfirmarKm] = useState<{ mensaje: string; datos: Datos } | null>(null);
  const [filtroCliente, setFiltroCliente] = useState('');
  const clientes = useFetch<Cliente[]>(esAdmin && !edicion ? '/clientes' : null);

  const clienteInicial = query.get('clienteId') ? Number(query.get('clienteId')) : undefined;
  const { register, handleSubmit, reset, setError: marcar, setValue, watch, formState: { errors, isSubmitting } } = useForm<Datos>({
    resolver: zodResolver(edicion ? schemaEdicion : schemaAlta),
    defaultValues: { patente: query.get('patente') ?? '', tipo: 'AUTO', clienteId: clienteInicial },
  });
  const clienteId = watch('clienteId');

  useEffect(() => {
    if (!id) return;
    apiFetch<FichaVehiculo>(`/vehiculos/${id}`)
      .then((v) => {
        if (!v.activo) setError('El vehículo está inactivo: su ficha es de solo lectura');
        reset({ patente: v.patente, marca: v.marca, modelo: v.modelo, anio: v.anio, tipo: v.tipo, km: v.km, observaciones: v.observaciones ?? '' });
      })
      .catch((err) => setError(mensajeDeError(err)))
      .finally(() => setCargando(false));
  }, [id, reset]);

  const opcionesClientes = useMemo(() => {
    const f = filtroCliente.trim().toLowerCase();
    return (clientes.data ?? []).filter((c) => !f || `${c.apellido} ${c.nombre} ${c.dni}`.toLowerCase().includes(f) || c.id === clienteId);
  }, [clientes.data, filtroCliente, clienteId]);

  const guardar = async (d: Datos, confirmar = false) => {
    setError(null);
    try {
      if (edicion) {
        const { patente: _p, clienteId: _c, ...resto } = d;
        void _p; void _c;
        await apiFetch(`/vehiculos/${id}`, { method: 'PUT', body: JSON.stringify({ ...resto, confirmar }) });
        navigate(`/vehiculos/${id}`, { replace: true, state: { aviso: 'Datos del vehículo actualizados' } });
      } else {
        if (esAdmin && !d.clienteId) return marcar('clienteId', { message: 'Indicá el propietario' });
        const v = await apiFetch<Vehiculo>('/vehiculos', {
          method: 'POST',
          body: JSON.stringify({ ...d, patente: normalizarPatente(d.patente), clienteId: esAdmin ? d.clienteId : undefined }),
        });
        navigate(`/vehiculos/${v.id}`, { replace: true, state: { aviso: 'Vehículo registrado' } });
      }
    } catch (err) {
      if (datosDeError(err)?.codigo === 'KM_MENOR') setConfirmarKm({ mensaje: mensajeDeError(err), datos: d });
      else if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  if (cargando) return <Cargando />;

  return (
    <MarcoFormulario
      titulo={edicion ? 'Editar vehículo' : 'Registrar vehículo'}
      subtitulo={edicion ? 'La patente identifica al vehículo y no se modifica.' : undefined}
      error={error}
      onCerrarError={() => setError(null)}
      ancho={720}
    >
      <LeyendaObligatorios />
      <Form noValidate onSubmit={handleSubmit((d) => guardar(d))}>
        {esAdmin && !edicion && (
          <Campo id="v-cliente" label="Propietario" obligatorio error={errors.clienteId?.message}>
            {clientes.loading ? <Cargando texto="Cargando clientes..." /> : (
              <Row className="g-2">
                <Col md={5}>
                  <Form.Group controlId="v-cliente-filtro"><Form.Control placeholder="Filtrar por apellido o DNI" value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)} aria-label="Filtrar clientes" /></Form.Group>
                </Col>
                <Col md={7}>
                  <Form.Select
                    value={clienteId ?? ''}
                    isInvalid={!!errors.clienteId}
                    onChange={(e) => setValue('clienteId', e.target.value ? Number(e.target.value) : undefined, { shouldValidate: true })}
                  >
                    <option value="">Elegí el cliente...</option>
                    {opcionesClientes.map((c) => <option key={c.id} value={c.id}>{c.apellido}, {c.nombre} · DNI {c.dni}</option>)}
                  </Form.Select>
                </Col>
              </Row>
            )}
          </Campo>
        )}
        <Row>
          <Col md={4}>
            <Campo id="v-patente" label="Patente" obligatorio={!edicion} error={errors.patente?.message} ayuda={edicion ? 'Solo lectura' : 'AAA123 o AB123CD'}>
              <Form.Control readOnly={edicion} className="text-uppercase" maxLength={9} isInvalid={!!errors.patente} {...register('patente')} />
            </Campo>
          </Col>
          <Col md={4}>
            <Campo id="v-marca" label="Marca" obligatorio error={errors.marca?.message}>
              <Form.Control isInvalid={!!errors.marca} {...register('marca')} />
            </Campo>
          </Col>
          <Col md={4}>
            <Campo id="v-modelo" label="Modelo" obligatorio error={errors.modelo?.message}>
              <Form.Control isInvalid={!!errors.modelo} {...register('modelo')} />
            </Campo>
          </Col>
          <Col md={4}>
            <Campo id="v-anio" label="Año" obligatorio error={errors.anio?.message}>
              <Form.Control type="number" inputMode="numeric" isInvalid={!!errors.anio} {...register('anio', numeroDeInput)} />
            </Campo>
          </Col>
          <Col md={4}>
            <Campo id="v-tipo" label="Tipo" obligatorio error={errors.tipo?.message}>
              <Form.Select {...register('tipo')}>
                {(Object.keys(TEXTO_TIPO_VEHICULO) as TipoVehiculo[]).map((t) => <option key={t} value={t}>{TEXTO_TIPO_VEHICULO[t]}</option>)}
              </Form.Select>
            </Campo>
          </Col>
          <Col md={4}>
            <Campo id="v-km" label="Kilometraje" obligatorio error={errors.km?.message}>
              <Form.Control type="number" inputMode="numeric" min={0} isInvalid={!!errors.km} {...register('km', numeroDeInput)} />
            </Campo>
          </Col>
        </Row>
        <Campo id="v-obs" label="Observaciones" error={errors.observaciones?.message} ayuda="Máximo 250 caracteres">
          <Form.Control as="textarea" rows={2} maxLength={250} isInvalid={!!errors.observaciones} {...register('observaciones')} />
        </Campo>
        <div className="d-flex gap-2 justify-content-end">
          <button type="button" className="btn-sgi-ghost" onClick={() => navigate(-1)}>Cancelar</button>
          <BotonCarga type="submit" cargando={isSubmitting}>Guardar</BotonCarga>
        </div>
      </Form>

      <ModalConfirmacion
        abierto={confirmarKm !== null}
        titulo="Kilometraje menor al registrado"
        mensaje={confirmarKm?.mensaje}
        textoConfirmar="Sí, confirmar"
        onCancelar={() => setConfirmarKm(null)}
        onConfirmar={async () => {
          const d = confirmarKm!.datos;
          setConfirmarKm(null);
          await guardar(d, true);
        }}
      />
    </MarcoFormulario>
  );
}
