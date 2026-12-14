import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Form, InputGroup } from 'react-bootstrap';
import { FiPlus, FiSearch } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { BotonCarga, EtiquetaActivo, Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { apellidoNombre, datosDeError, fecha, km, mensajeDeError, normalizarPatente, TEXTO_TIPO_VEHICULO } from '../../utils/formato';
import type { Vehiculo } from '../../types';

const PATENTE = /^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;

/**
 * Personal: CU-CLI-05 Buscar Vehículo por Patente + listado general.
 * Cliente ("Mis vehículos"): solo los propios (RN-01).
 */
export function Vehiculos() {
  const { tieneRol } = useAuth();
  const esCliente = tieneRol('CLIENTE');
  const esPersonal = tieneRol('ADMIN', 'EMPLEADO');
  const navigate = useNavigate();

  const [patente, setPatente] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [noRegistrada, setNoRegistrada] = useState<string | null>(null);

  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState('true');
  const t = useDebounce(texto.trim(), 300);
  const params = new URLSearchParams();
  if (t) params.set('texto', t);
  if (estado) params.set('activo', estado);
  const { data, loading, error } = useFetch<Vehiculo[]>(`/vehiculos?${params}`);

  const buscar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBusqueda(null);
    setNoRegistrada(null);
    const p = normalizarPatente(patente);
    if (!PATENTE.test(p)) return setErrorBusqueda('La patente debe tener el formato AAA123 o AB123CD');
    setBuscando(true);
    try {
      const v = await apiFetch<Vehiculo>(`/vehiculos/buscar?patente=${p}`);
      navigate(`/vehiculos/${v.id}`);
    } catch (err) {
      if (datosDeError(err)?.codigo === 'NO_REGISTRADO') setNoRegistrada(p);
      else setErrorBusqueda(mensajeDeError(err));
    } finally {
      setBuscando(false);
    }
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow={esCliente ? 'MI CUENTA' : 'CLIENTES Y VEHÍCULOS'}
        titulo={esCliente ? 'Mis vehículos' : 'Vehículos'}
        texto={esCliente ? 'Tus vehículos registrados y su próximo service estimado.' : 'Buscá un vehículo por su patente o recorré el listado.'}
        acciones={(esCliente || esPersonal) && <Link to="/vehiculos/nuevo" className="btn-sgi"><FiPlus /> Agregar vehículo</Link>}
      />

      {!esCliente && (
        <div className="card-sgi mb-3">
          <div className="card-sgi-body">
            <Form noValidate onSubmit={buscar}>
              <Form.Label htmlFor="patente-buscar">Buscar por patente</Form.Label>
              <InputGroup style={{ maxWidth: 460 }}>
                <Form.Control
                  id="patente-buscar"
                  placeholder="AAA123 o AB123CD"
                  value={patente}
                  onChange={(e) => setPatente(e.target.value.toUpperCase())}
                  maxLength={9}
                  isInvalid={!!errorBusqueda}
                  autoFocus
                />
                <BotonCarga type="submit" cargando={buscando} className="btn-sgi"><FiSearch /> Buscar</BotonCarga>
              </InputGroup>
              {errorBusqueda && <div className="campo-error">{errorBusqueda}</div>}
            </Form>
            {noRegistrada && (
              <Alert variant="warning" className="mt-3 mb-0">
                Vehículo no registrado: <strong>{noRegistrada}</strong>.{' '}
                {esPersonal && <Link to={`/vehiculos/nuevo?patente=${noRegistrada}`} className="fw-bold">Registrarlo</Link>}
              </Alert>
            )}
          </div>
        </div>
      )}

      <div className="card-sgi">
        <div className="filtros">
          <div className="flex-grow-1">
            <Form.Label htmlFor="v-texto">Filtrar</Form.Label>
            <Form.Control id="v-texto" placeholder={esCliente ? 'Patente, marca o modelo' : 'Patente, marca, modelo o apellido del propietario'} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div>
            <Form.Label htmlFor="v-estado">Estado</Form.Label>
            <Form.Select id="v-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
              <option value="">Todos</option>
            </Form.Select>
          </div>
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Vehículos"
            filas={data ?? []}
            clave={(v) => v.id}
            ordenInicial={{ columna: 0, sentido: 'asc' }}
            vacio={esCliente ? 'Todavía no registraste vehículos' : 'Sin resultados'}
            columnas={[
              { titulo: 'Patente', celda: (v) => <Patente patente={v.patente} a={`/vehiculos/${v.id}`} />, orden: (v) => v.patente },
              { titulo: 'Vehículo', celda: (v) => `${v.marca} ${v.modelo} (${v.anio})`, orden: (v) => `${v.marca} ${v.modelo}` },
              { titulo: 'Tipo', celda: (v) => TEXTO_TIPO_VEHICULO[v.tipo], ocultarMovil: true },
              ...(esCliente ? [] : [{ titulo: 'Propietario', celda: (v: Vehiculo) => apellidoNombre(v.cliente), orden: (v: Vehiculo) => v.cliente?.apellido ?? '' }]),
              { titulo: 'Km', celda: (v) => km(v.km), orden: (v) => v.km, ocultarMovil: true },
              {
                titulo: 'Próximo service',
                celda: (v) => (v.kmProximoService || v.fechaProximoService ? `${v.kmProximoService ? km(v.kmProximoService) : ''}${v.kmProximoService && v.fechaProximoService ? ' o ' : ''}${v.fechaProximoService ? fecha(v.fechaProximoService) : ''}` : '—'),
                orden: (v) => v.fechaProximoService,
                ocultarMovil: true,
              },
              { titulo: 'Estado', celda: (v) => <EtiquetaActivo activo={v.activo} />, orden: (v) => (v.activo ? 1 : 0) },
            ]}
          />
        )}
      </div>
    </div>
  );
}
