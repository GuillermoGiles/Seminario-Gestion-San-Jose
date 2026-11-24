import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Modal } from 'react-bootstrap';
import { FiClock } from 'react-icons/fi';
import type { Sesion, Usuario } from '../types';
import { apiFetch, EVENTO_SESION_EXPIRADA } from '../services/api';
import { borrarToken, guardarToken, obtenerToken } from '../services/sesion';
import { AuthContext } from '../hooks/useAuth';

const CLAVE_EXPIRA = 'sesionMin';
const AVISO_SEG = 60; // el aviso "Seguir conectado" aparece un minuto antes del cierre

/**
 * Sesión del usuario.
 * RN-07: la sesión se cierra a los N minutos de inactividad (parametrizable en CU-REP-05).
 * El token vence a los N minutos; mientras el usuario usa la aplicación se renueva
 * (POST /auth/renovar). Sin actividad, un minuto antes se muestra el aviso y al llegar
 * a 0 se cierra la sesión (CU-AUT-02 A1).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState<boolean>(obtenerToken() !== null);
  const [salioPorSuCuenta, setSalioPorSuCuenta] = useState(false);
  const [segundosAviso, setSegundosAviso] = useState<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const ultimaActividad = useRef(0);
  const ultimaRenovacion = useRef(0);
  const minutos = useRef(Number(localStorage.getItem(CLAVE_EXPIRA) ?? 30));

  const guardarSesion = useCallback((s: Sesion) => {
    guardarToken(s.token);
    minutos.current = s.expiraEnMin;
    localStorage.setItem(CLAVE_EXPIRA, String(s.expiraEnMin));
    ultimaRenovacion.current = Date.now();
    ultimaActividad.current = Date.now();
  }, []);

  const limpiar = useCallback(() => {
    borrarToken();
    setUsuario(null);
    setSegundosAviso(null);
  }, []);

  const iniciarSesion = useCallback(
    (s: Sesion) => {
      guardarSesion(s);
      setSalioPorSuCuenta(false);
      setUsuario(s.usuario);
    },
    [guardarSesion],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const s = await apiFetch<Sesion>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      iniciarSesion(s);
      return s.usuario;
    },
    [iniciarSesion],
  );

  // CU-AUT-03: invalida el token en el servidor y limpia la sesión local
  const logout = useCallback(async () => {
    setSalioPorSuCuenta(true);
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      /* si el token ya venció no hay nada que invalidar */
    }
    limpiar();
  }, [limpiar]);

  const refrescarUsuario = useCallback(async () => {
    setUsuario(await apiFetch<Usuario>('/auth/yo'));
  }, []);

  // Rehidratación al recargar la página
  useEffect(() => {
    if (!obtenerToken()) return;
    apiFetch<Usuario>('/auth/yo')
      .then(setUsuario)
      .catch(() => borrarToken())
      .finally(() => setCargando(false));
  }, []);

  // Cierre por inactividad o token inválido (401 desde cualquier pedido)
  const expirar = useCallback(
    (mensaje?: string) => {
      setSalioPorSuCuenta(false);
      limpiar();
      navigate('/login', { replace: true, state: { desde: location.pathname, sesionExpirada: true, mensaje } });
    },
    [limpiar, navigate, location.pathname],
  );

  useEffect(() => {
    const manejar = (e: Event) => {
      if (location.pathname === '/login') return;
      expirar((e as CustomEvent).detail?.mensaje);
    };
    window.addEventListener(EVENTO_SESION_EXPIRADA, manejar);
    return () => window.removeEventListener(EVENTO_SESION_EXPIRADA, manejar);
  }, [expirar, location.pathname]);

  // Registro de actividad del usuario
  useEffect(() => {
    if (!usuario) return;
    if (!ultimaActividad.current) ultimaActividad.current = Date.now();
    if (!ultimaRenovacion.current) ultimaRenovacion.current = Date.now();
    const actividad = () => {
      ultimaActividad.current = Date.now();
    };
    const eventos = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    eventos.forEach((ev) => window.addEventListener(ev, actividad, { passive: true }));
    return () => eventos.forEach((ev) => window.removeEventListener(ev, actividad));
  }, [usuario]);

  // Reloj de la sesión: renueva con actividad, avisa y cierra por inactividad
  useEffect(() => {
    if (!usuario) return;
    const id = window.setInterval(async () => {
      const ahora = Date.now();
      const limiteMs = minutos.current * 60_000;
      const inactivo = ahora - ultimaActividad.current;
      const restante = Math.ceil((limiteMs - inactivo) / 1000);

      if (restante <= 0) {
        window.clearInterval(id);
        try {
          await apiFetch('/auth/logout', { method: 'POST' });
        } catch {
          /* ya vencido */
        }
        expirar('La sesión se cerró por inactividad');
        return;
      }
      if (restante <= AVISO_SEG) {
        setSegundosAviso(restante);
        return;
      }
      setSegundosAviso(null);
      // Hubo actividad desde la última renovación y pasó al menos un minuto: renovar
      if (ultimaActividad.current > ultimaRenovacion.current && ahora - ultimaRenovacion.current > 60_000) {
        try {
          guardarSesion({ ...(await apiFetch<Omit<Sesion, 'usuario'>>('/auth/renovar', { method: 'POST' })), usuario });
        } catch {
          /* el 401 ya dispara el cierre */
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [usuario, expirar, guardarSesion]);

  const seguirConectado = async () => {
    ultimaActividad.current = Date.now();
    setSegundosAviso(null);
    try {
      guardarSesion({ ...(await apiFetch<Omit<Sesion, 'usuario'>>('/auth/renovar', { method: 'POST' })), usuario: usuario! });
    } catch {
      /* el 401 ya dispara el cierre */
    }
  };

  // Contraseña temporal (CU-AUT-05) y ficha de cliente pendiente (CU-CLI-01)
  useEffect(() => {
    if (!usuario) return;
    if (usuario.debeCambiarPassword && location.pathname !== '/cambiar-password') {
      navigate('/cambiar-password', { replace: true });
    } else if (!usuario.debeCambiarPassword && usuario.debeCompletarFicha && location.pathname !== '/mis-datos') {
      navigate('/mis-datos', { replace: true });
    }
  }, [usuario, location.pathname, navigate]);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        cargando,
        estaAutenticado: usuario !== null,
        tieneRol: (...roles) => (usuario ? roles.includes(usuario.rol) : false),
        login,
        iniciarSesion,
        logout,
        refrescarUsuario,
        salioPorSuCuenta,
      }}
    >
      {children}
      <Modal show={segundosAviso !== null} centered backdrop="static" keyboard={false}>
        <Modal.Body className="p-4 text-center">
          <FiClock size={32} className="text-warning mb-2" aria-hidden />
          <h5 className="display fs-5">Tu sesión está por cerrarse</h5>
          <p className="text-muted mb-3" aria-live="assertive">
            Por inactividad, la sesión se cerrará en <strong>{segundosAviso}</strong> segundos.
          </p>
          <button type="button" className="btn-sgi" onClick={seguirConectado} autoFocus>Seguir conectado</button>
        </Modal.Body>
      </Modal>
    </AuthContext.Provider>
  );
}
