import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Col, Form, Modal, Row } from 'react-bootstrap';
import { FiEdit2, FiPlus, FiTrash2, FiUserCheck, FiUserX } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Campo, LeyendaObligatorios } from '../../components/Campo';
import { marcarErroresDelServidor } from '../../utils/formulario';
import { CampoPassword } from '../../components/CampoPassword';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo, EtiquetaAlerta, ModalConfirmacion } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { AYUDA_PASSWORD, email, nombrePersona, password } from '../../schemas/validaciones';
import { datosDeError, fecha, mensajeDeError, TEXTO_ROL } from '../../utils/formato';
import type { Rol, UsuarioAdmin } from '../../types';

const base = {
  nombre: nombrePersona('El nombre'),
  apellido: nombrePersona('El apellido'),
  rol: z.enum(['ADMIN', 'EMPLEADO', 'CLIENTE']),
  legajo: z.string().trim().toUpperCase().refine((v) => v === '' || /^[A-Z0-9]{3,10}$/.test(v), 'El legajo debe ser alfanumérico de 3 a 10 caracteres'),
  activo: z.boolean(),
};
const legajoEmpleado = (d: { rol: Rol; legajo: string }) => d.rol !== 'EMPLEADO' || d.legajo !== '';
const msjLegajo = { path: ['legajo'], message: 'El legajo es obligatorio para un empleado' };
const schemaAlta = z.object({ ...base, email, password }).refine(legajoEmpleado, msjLegajo);
const schemaEdicion = z.object({ ...base, email: z.string(), password: z.string() }).refine(legajoEmpleado, msjLegajo);
type Datos = z.infer<typeof schemaAlta>;

const VACIO: Datos = { nombre: '', apellido: '', email: '', rol: 'EMPLEADO', legajo: '', password: '', activo: true };

/** CU-AUT-05 Gestionar Usuarios (solo Administrador) */
export function Usuarios() {
  const { usuario: yo } = useAuth();
  const [texto, setTexto] = useState('');
  const [rol, setRol] = useState('');
  const [estado, setEstado] = useState('');
  const buscado = useDebounce(texto.trim(), 300);
  const params = new URLSearchParams();
  if (buscado.length >= 3) params.set('texto', buscado);
  if (rol) params.set('rol', rol);
  if (estado) params.set('estado', estado);
  const { data, loading, error, recargar } = useFetch<UsuarioAdmin[]>(`/usuarios?${params}`);

  const [editando, setEditando] = useState<UsuarioAdmin | 'nuevo' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [aBorrar, setABorrar] = useState<UsuarioAdmin | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [tieneHistorial, setTieneHistorial] = useState(false);

  const cambiarEstado = async (u: UsuarioAdmin) => {
    setErrorAccion(null);
    try {
      await apiFetch(`/usuarios/${u.id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo: !u.activo }) });
      setAviso(`Usuario ${u.activo ? 'deshabilitado' : 'habilitado'}: ${u.nombre} ${u.apellido}`);
      recargar();
    } catch (err) {
      setErrorAccion(mensajeDeError(err));
    }
  };

  const borrar = async () => {
    if (!aBorrar) return;
    setBorrando(true);
    try {
      await apiFetch(`/usuarios/${aBorrar.id}`, { method: 'DELETE' });
      setAviso('Usuario eliminado');
      setABorrar(null);
      recargar();
    } catch (err) {
      if (datosDeError(err)?.codigo === 'TIENE_HISTORIAL') setTieneHistorial(true);
      else {
        setErrorAccion(mensajeDeError(err));
        setABorrar(null);
      }
    } finally {
      setBorrando(false);
    }
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="ADMINISTRACIÓN"
        titulo="Usuarios"
        texto="Cuentas del personal y de los clientes. Las altas reciben una contraseña temporal."
        acciones={<button type="button" className="btn-sgi" onClick={() => setEditando('nuevo')}><FiPlus /> Nuevo usuario</button>}
      />
      {aviso && <Alert variant="success" dismissible onClose={() => setAviso(null)}>{aviso}</Alert>}
      {errorAccion && <Alert variant="danger" dismissible onClose={() => setErrorAccion(null)}>{errorAccion}</Alert>}

      <div className="card-sgi">
        <div className="filtros">
          <div className="flex-grow-1">
            <Form.Label htmlFor="f-texto">Buscar</Form.Label>
            <Form.Control id="f-texto" placeholder="Nombre, apellido, correo o legajo (mín. 3 caracteres)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div>
            <Form.Label htmlFor="f-rol">Rol</Form.Label>
            <Form.Select id="f-rol" value={rol} onChange={(e) => setRol(e.target.value)}>
              <option value="">Todos</option>
              <option value="ADMIN">Administrador</option>
              <option value="EMPLEADO">Empleado</option>
              <option value="CLIENTE">Cliente</option>
            </Form.Select>
          </div>
          <div>
            <Form.Label htmlFor="f-estado">Estado</Form.Label>
            <Form.Select id="f-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </Form.Select>
          </div>
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Usuarios"
            filas={data ?? []}
            clave={(u) => u.id}
            ordenInicial={{ columna: 0, sentido: 'asc' }}
            columnas={[
              { titulo: 'Apellido y nombre', celda: (u) => <strong>{u.apellido}, {u.nombre}</strong>, orden: (u) => `${u.apellido} ${u.nombre}` },
              { titulo: 'Correo', celda: (u) => u.email, orden: (u) => u.email, ocultarMovil: true },
              { titulo: 'Rol', celda: (u) => TEXTO_ROL[u.rol], orden: (u) => u.rol },
              { titulo: 'Legajo', celda: (u) => u.legajo ?? '—', orden: (u) => u.legajo, ocultarMovil: true },
              {
                titulo: 'Estado',
                celda: (u) => (
                  <div className="d-flex flex-wrap gap-1">
                    <EtiquetaActivo activo={u.activo} textos={['Habilitado', 'Deshabilitado']} />
                    {u.bloqueadoHasta && new Date(u.bloqueadoHasta) > new Date() && <EtiquetaAlerta tipo="peligro">Bloqueado</EtiquetaAlerta>}
                    {u.debeCambiarPassword && <EtiquetaAlerta>Contraseña temporal</EtiquetaAlerta>}
                  </div>
                ),
                orden: (u) => (u.activo ? 1 : 0),
              },
              { titulo: 'Alta', celda: (u) => fecha(u.createdAt), orden: (u) => u.createdAt, ocultarMovil: true },
              {
                titulo: 'Acciones',
                className: 'text-end',
                celda: (u) => (
                  <div className="d-flex gap-1 justify-content-end">
                    <button type="button" className="btn-sgi-ghost" onClick={() => setEditando(u)} title="Editar" aria-label={`Editar a ${u.nombre} ${u.apellido}`}><FiEdit2 /></button>
                    {u.id !== yo?.id && (
                      <>
                        <button type="button" className="btn-sgi-ghost" onClick={() => cambiarEstado(u)} title={u.activo ? 'Deshabilitar' : 'Habilitar'} aria-label={u.activo ? 'Deshabilitar' : 'Habilitar'}>
                          {u.activo ? <FiUserX /> : <FiUserCheck />}
                        </button>
                        <button type="button" className="btn-sgi-danger btn-sgi-ghost" onClick={() => { setTieneHistorial(false); setABorrar(u); }} title="Eliminar" aria-label="Eliminar"><FiTrash2 /></button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      {editando && (
        <FormularioUsuario
          usuario={editando === 'nuevo' ? null : editando}
          esYo={editando !== 'nuevo' && editando.id === yo?.id}
          onCerrar={() => setEditando(null)}
          onGuardado={(msj) => { setEditando(null); setAviso(msj); recargar(); }}
        />
      )}

      <ModalConfirmacion
        abierto={aBorrar !== null}
        titulo={tieneHistorial ? 'No se puede eliminar' : 'Eliminar usuario'}
        peligro
        cargando={borrando}
        textoConfirmar={tieneHistorial ? 'Deshabilitar' : 'Eliminar'}
        mensaje={
          tieneHistorial
            ? `${aBorrar?.nombre} ${aBorrar?.apellido} tiene historial asociado (turnos o servicios registrados). Podés deshabilitar la cuenta para impedir el ingreso.`
            : `¿Eliminar definitivamente la cuenta de ${aBorrar?.nombre} ${aBorrar?.apellido}? Esta acción no se puede deshacer.`
        }
        onCancelar={() => setABorrar(null)}
        onConfirmar={async () => {
          if (tieneHistorial && aBorrar) {
            if (aBorrar.activo) await cambiarEstado(aBorrar);
            setABorrar(null);
          } else await borrar();
        }}
      />
    </div>
  );
}

function FormularioUsuario({ usuario, esYo, onCerrar, onGuardado }: { usuario: UsuarioAdmin | null; esYo: boolean; onCerrar: () => void; onGuardado: (msj: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch, setError: marcar, formState: { errors, isSubmitting } } = useForm<Datos>({
    resolver: zodResolver(usuario ? schemaEdicion : schemaAlta),
    defaultValues: usuario ? { ...VACIO, ...usuario, legajo: usuario.legajo ?? '', password: '' } : VACIO,
  });
  const rol = watch('rol');

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      if (usuario) {
        const { nombre, apellido, rol, legajo, activo } = d;
        await apiFetch(`/usuarios/${usuario.id}`, { method: 'PUT', body: JSON.stringify({ nombre, apellido, rol, legajo, activo }) });
        onGuardado('Usuario actualizado');
      } else {
        await apiFetch('/usuarios', { method: 'POST', body: JSON.stringify(d) });
        onGuardado(`Usuario creado. Deberá cambiar la contraseña temporal en su primer ingreso.`);
      }
    } catch (err) {
      if (!marcarErroresDelServidor(err, marcar)) setError(mensajeDeError(err));
    }
  };

  return (
    <Modal show onHide={onCerrar} centered size="lg">
      <Form noValidate onSubmit={handleSubmit(enviar)}>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">{usuario ? 'Editar usuario' : 'Nuevo usuario'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <LeyendaObligatorios />
          {error && <Alert variant="danger">{error}</Alert>}
          <Row>
            <Col md={6}>
              <Campo id="u-nombre" label="Nombre" obligatorio error={errors.nombre?.message}>
                <Form.Control isInvalid={!!errors.nombre} {...register('nombre')} />
              </Campo>
            </Col>
            <Col md={6}>
              <Campo id="u-apellido" label="Apellido" obligatorio error={errors.apellido?.message}>
                <Form.Control isInvalid={!!errors.apellido} {...register('apellido')} />
              </Campo>
            </Col>
            <Col md={6}>
              <Campo id="u-email" label="Correo electrónico" obligatorio={!usuario} error={errors.email?.message} ayuda={usuario ? 'El correo identifica la cuenta y no se modifica' : undefined}>
                <Form.Control type="email" readOnly={!!usuario} plaintext={!!usuario} isInvalid={!!errors.email} {...register('email')} />
              </Campo>
            </Col>
            <Col md={3}>
              <Campo id="u-rol" label="Rol" obligatorio error={errors.rol?.message}>
                <Form.Select disabled={esYo} {...register('rol')}>
                  <option value="ADMIN">Administrador</option>
                  <option value="EMPLEADO">Empleado</option>
                  <option value="CLIENTE">Cliente</option>
                </Form.Select>
              </Campo>
            </Col>
            <Col md={3}>
              <Campo id="u-legajo" label="Legajo" obligatorio={rol === 'EMPLEADO'} error={errors.legajo?.message}>
                <Form.Control isInvalid={!!errors.legajo} maxLength={10} {...register('legajo')} />
              </Campo>
            </Col>
            {!usuario && (
              <Col md={6}>
                <Campo id="u-password" label="Contraseña temporal" obligatorio error={errors.password?.message} ayuda={AYUDA_PASSWORD}>
                  <CampoPassword autoComplete="new-password" {...register('password')} />
                </Campo>
              </Col>
            )}
            <Col md={6} className="d-flex align-items-center">
              <Form.Check type="switch" id="u-activo" label="Cuenta habilitada" disabled={esYo} {...register('activo')} />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn-sgi-ghost" onClick={onCerrar}>Cancelar</button>
          <BotonCarga type="submit" cargando={isSubmitting}>Guardar</BotonCarga>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
