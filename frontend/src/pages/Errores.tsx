import { Link } from 'react-router-dom';
import { FiLock, FiMap } from 'react-icons/fi';
import { useAuth } from '../hooks/useAuth';
import { inicioPorRol } from '../utils/inicioPorRol';

function Pantalla({ icono, titulo, texto }: { icono: React.ReactNode; titulo: string; texto: string }) {
  const { usuario } = useAuth();
  return (
    <div className="page text-center py-5">
      <span className="icon-circle terracota mb-3" style={{ width: 64, height: 64 }}>{icono}</span>
      <h1>{titulo}</h1>
      <p className="text-muted">{texto}</p>
      <Link to={usuario ? inicioPorRol(usuario.rol) : '/'} className="btn-sgi">Volver al inicio</Link>
    </div>
  );
}

export function NoEncontrada() {
  return <Pantalla icono={<FiMap size={28} />} titulo="Página no encontrada" texto="La dirección no existe o fue movida." />;
}

/** RN-01: el usuario no tiene permiso para esa pantalla (equivale al 403 de la API). */
export function SinPermiso() {
  return <Pantalla icono={<FiLock size={28} />} titulo="Sin permiso" texto="No tenés permiso para acceder a esta sección." />;
}
