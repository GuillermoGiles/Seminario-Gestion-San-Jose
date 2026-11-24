import { createContext, useContext } from 'react';
import type { Rol, Sesion, Usuario } from '../types';

export interface AuthContextType {
  usuario: Usuario | null; // null = nadie logueado
  cargando: boolean; // true mientras se averigua quién sos (/auth/yo)
  estaAutenticado: boolean;
  tieneRol: (...roles: Rol[]) => boolean;
  login: (email: string, password: string) => Promise<Usuario>;
  /** Guarda una sesión ya obtenida (registro, cambio de contraseña). */
  iniciarSesion: (sesion: Sesion) => void;
  logout: () => Promise<void>; // CU-AUT-03
  refrescarUsuario: () => Promise<void>;
  salioPorSuCuenta: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return context;
}
