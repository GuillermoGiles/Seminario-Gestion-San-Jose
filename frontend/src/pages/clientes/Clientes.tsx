import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Form } from 'react-bootstrap';
import { FiPlus, FiSearch } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { Patente } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../hooks/useAuth';
import type { Cliente } from '../../types';

/** Listado de clientes (personal). Alta presencial: CU-CLI-01 (Administrador). */
export function Clientes() {
  const { tieneRol } = useAuth();
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const buscado = useDebounce(texto.trim(), 300);
  const { data, loading, error } = useFetch<Cliente[]>(`/clientes${buscado ? `?texto=${encodeURIComponent(buscado)}` : ''}`);

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow="CLIENTES Y VEHÍCULOS"
        titulo="Clientes"
        texto="Fichas de los clientes del local, con y sin cuenta en el sistema."
        acciones={tieneRol('ADMIN', 'EMPLEADO') && <Link to="/clientes/nuevo" className="btn-sgi"><FiPlus /> Nuevo cliente</Link>}
      />
      <div className="card-sgi">
        <div className="filtros">
          <div className="flex-grow-1">
            <Form.Label htmlFor="buscar-cliente"><FiSearch /> Buscar</Form.Label>
            <Form.Control id="buscar-cliente" placeholder="Nombre, apellido, DNI, correo, teléfono o patente" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Clientes"
            filas={data ?? []}
            clave={(c) => c.id}
            ordenInicial={{ columna: 0, sentido: 'asc' }}
            claseFila={() => 'fila-expandible'}
            columnas={[
              { titulo: 'Apellido y nombre', celda: (c) => <Link to={`/clientes/${c.id}`} className="fw-bold text-reset">{c.apellido}, {c.nombre}</Link>, orden: (c) => `${c.apellido} ${c.nombre}` },
              { titulo: 'DNI', celda: (c) => c.dni, orden: (c) => c.dni },
              { titulo: 'Teléfono', celda: (c) => c.telefono, ocultarMovil: true },
              { titulo: 'Correo', celda: (c) => c.email, orden: (c) => c.email, ocultarMovil: true },
              {
                titulo: 'Vehículos',
                celda: (c) => (c.vehiculos.length ? <div className="d-flex flex-wrap gap-1">{c.vehiculos.map((v) => <Patente key={v.id} patente={v.patente} a={`/vehiculos/${v.id}`} />)}</div> : <span className="text-muted">—</span>),
                orden: (c) => c.vehiculos.length,
              },
              { titulo: 'Cuenta', celda: (c) => (c.tieneCuenta ? 'Sí' : 'No'), orden: (c) => (c.tieneCuenta ? 1 : 0), ocultarMovil: true },
              { titulo: '', className: 'text-end', celda: (c) => <button type="button" className="btn-sgi-ghost" onClick={() => navigate(`/clientes/${c.id}`)}>Ver ficha</button> },
            ]}
          />
        )}
      </div>
    </div>
  );
}
