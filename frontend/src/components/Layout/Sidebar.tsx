import { NavLink, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import {
  FiBarChart2, FiBell, FiCalendar, FiClipboard, FiDollarSign, FiGrid, FiList, FiLogOut, FiPackage, FiPieChart,
  FiPlusCircle, FiSettings, FiTool, FiUserCheck, FiUsers,
} from 'react-icons/fi';
import { BsCarFront } from 'react-icons/bs';
import { useAuth } from '../../hooks/useAuth';
import { Marca } from './Marca';
import { iniciales, TEXTO_ROL } from '../../utils/formato';

function Enlace({ to, icono, children }: { to: string; icono: ReactNode; children: ReactNode }) {
  return (
    <NavLink to={to} end className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
      {icono}
      <span>{children}</span>
    </NavLink>
  );
}

/** Menú del personal. Cada rol ve solo lo que puede usar (la API igual valida con 403). */
export function Sidebar({ abierta }: { abierta: boolean }) {
  const { usuario, logout, tieneRol } = useAuth();
  const navigate = useNavigate();
  const esAdmin = tieneRol('ADMIN');

  const salir = async () => {
    navigate('/', { replace: true });
    await logout();
  };

  return (
    <aside className={`sidebar${abierta ? ' abierta' : ''}`}>
      <Marca a={esAdmin ? '/panel' : '/agenda'} />
      <nav aria-label="Menú principal">
        <div className="sidebar-seccion">AGENDA Y TURNOS</div>
        {esAdmin && <Enlace to="/panel" icono={<FiGrid />}>Panel general</Enlace>}
        <Enlace to="/agenda" icono={<FiCalendar />}>Agenda semanal</Enlace>
        <Enlace to="/turnos" icono={<FiList />}>Turnos</Enlace>
        {esAdmin && <Enlace to="/turnos/asignar" icono={<FiPlusCircle />}>Asignar turno</Enlace>}

        <div className="sidebar-seccion">CLIENTES Y VEHÍCULOS</div>
        <Enlace to="/clientes" icono={<FiUsers />}>Clientes</Enlace>
        <Enlace to="/vehiculos" icono={<BsCarFront />}>Vehículos</Enlace>

        <div className="sidebar-seccion">SERVICIOS</div>
        <Enlace to="/servicios-realizados/nuevo" icono={<FiClipboard />}>Registrar servicio</Enlace>
        <Enlace to="/stock" icono={<FiPackage />}>Stock de insumos</Enlace>
        {esAdmin && <Enlace to="/catalogo" icono={<FiTool />}>Catálogo</Enlace>}
        {esAdmin && <Enlace to="/precios" icono={<FiDollarSign />}>Precios</Enlace>}

        {esAdmin && (
          <>
            <div className="sidebar-seccion">REPORTES</div>
            <Enlace to="/reportes/turnos" icono={<FiBarChart2 />}>Turnos y servicios</Enlace>
            <Enlace to="/reportes/ocupacion" icono={<FiPieChart />}>Ocupación</Enlace>
            <Enlace to="/reportes/stock" icono={<FiPackage />}>Reporte de stock</Enlace>

            <div className="sidebar-seccion">ADMINISTRACIÓN</div>
            <Enlace to="/usuarios" icono={<FiUserCheck />}>Usuarios</Enlace>
            <Enlace to="/notificaciones" icono={<FiBell />}>Notificaciones</Enlace>
            <Enlace to="/configuracion" icono={<FiSettings />}>Configuración</Enlace>
          </>
        )}
      </nav>

      <div className="sidebar-pie">
        {usuario && (
          <NavLink to="/cambiar-password" className="sidebar-usuario text-decoration-none" title="Cambiar contraseña">
            <span className="avatar">{iniciales(usuario.nombre, usuario.apellido)}</span>
            <div className="lh-sm">
              <div className="fw-bold small" style={{ color: '#fff' }}>{usuario.nombre} {usuario.apellido}</div>
              <small style={{ color: '#a59a94' }}>{TEXTO_ROL[usuario.rol]}{usuario.legajo ? ` · ${usuario.legajo}` : ''}</small>
            </div>
          </NavLink>
        )}
        <button type="button" className="sidebar-salir" onClick={salir}>
          <FiLogOut /> Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
