import { useCallback, useSyncExternalStore } from 'react';

export type Tema = 'claro' | 'oscuro';
const CLAVE = 'sgi-tema';
const EVENTO = 'sgi-tema';

/** Tema actual: lo fija index.html al cargar (preferencia guardada o la del sistema). */
function leer(): Tema {
  return document.documentElement.getAttribute('data-tema') === 'oscuro' ? 'oscuro' : 'claro';
}

function aplicar(t: Tema) {
  document.documentElement.setAttribute('data-tema', t);
  document.documentElement.setAttribute('data-bs-theme', t === 'oscuro' ? 'dark' : 'light');
  try {
    localStorage.setItem(CLAVE, t);
  } catch {
    // modo privado: el tema dura lo que dura la pestaña
  }
  window.dispatchEvent(new Event(EVENTO));
}

function suscribir(cb: () => void) {
  window.addEventListener(EVENTO, cb);
  return () => window.removeEventListener(EVENTO, cb);
}

/** Tema claro / oscuro (accesibilidad). La elección queda guardada en el navegador. */
export function useTema() {
  const tema = useSyncExternalStore(suscribir, leer, () => 'claro' as Tema);
  const alternar = useCallback(() => aplicar(leer() === 'oscuro' ? 'claro' : 'oscuro'), []);
  return { tema, alternar };
}
