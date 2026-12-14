import { useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { FiMenu } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import { BarraSuperior } from './Header';
import { Sidebar } from './Sidebar';
import { Footer } from './Footer';
import { BotonTema } from '../BotonTema';

const RUTAS_SIN_MARCO = ['/login', '/registro', '/recuperar', '/restablecer'];

function fechaDeHoy() {
  return new Date().toLocaleDateString('es-AR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires',
  });
}

export function Layout({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const { pathname } = useLocation();
  // El menú (celulares) queda abierto solo en la ruta donde se abrió: al navegar se cierra
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const menuAbierto = abiertoEn === pathname;
  const setMenuAbierto = (v: boolean | ((x: boolean) => boolean)) => {
    const nuevo = typeof v === 'function' ? v(menuAbierto) : v;
    setAbiertoEn(nuevo ? pathname : null);
  };

  if (RUTAS_SIN_MARCO.includes(pathname)) {
    return (
      <>
        <BotonTema className="btn-tema-flotante no-imprimir" />
        {children}
      </>
    );
  }

  // Personal (Administrador y Empleado): barra lateral
  if (usuario && usuario.rol !== 'CLIENTE' && !usuario.debeCambiarPassword) {
    return (
      <div className="shell">
        <Sidebar abierta={menuAbierto} />
        {menuAbierto && <div className="sidebar-fondo" onClick={() => setMenuAbierto(false)} aria-hidden="true" />}
        <div className="shell-main">
          <header className="topbar no-imprimir">
            <button type="button" className="btn-menu" onClick={() => setMenuAbierto((v) => !v)} aria-label="Abrir menú">
              <FiMenu size={20} />
            </button>
            <div>
              <div className="topbar-titulo">Sistema de Gestión Integral</div>
              <div className="topbar-sub">Lavadero y lubricentro San José</div>
            </div>
            <div className="topbar-fecha">{fechaDeHoy()}</div>
            <BotonTema />
          </header>
          <main className="flex-grow-1">{children}</main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-vh-100 d-flex flex-column">
      <BarraSuperior />
      <main className="flex-grow-1">{children}</main>
      <Footer />
    </div>
  );
}
