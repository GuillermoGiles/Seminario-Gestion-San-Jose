import { obtenerToken } from './sesion';

export const EVENTO_SESION_EXPIRADA = 'sesion-expirada';

export class ApiError extends Error {
  readonly status: number;
  readonly data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

// En Vercel el frontend y la API comparten dominio: por defecto se usa /api
const BASE = import.meta.env.VITE_API_URL ?? '/api';

export async function apiFetch<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const token = obtenerToken();
  const tieneHeaderAuth = Boolean(
    opciones.headers && (
      opciones.headers instanceof Headers
        ? opciones.headers.has('Authorization')
        : Array.isArray(opciones.headers)
        ? opciones.headers.some(([k]) => k.toLowerCase() === 'authorization')
        : 'Authorization' in (opciones.headers as Record<string, unknown>)
    )
  );
  const seEnvioToken = Boolean(token) || tieneHeaderAuth;
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...opciones.headers,
  };

  const res = await fetch(`${BASE}${ruta}`, {
    ...opciones,
    headers,
  });

  const cuerpo = await res.json().catch(() => null);

  if (!res.ok) {
    // Si el backend responde 401 y se había enviado un token, la sesión venció o no es válida
    if (res.status === 401 && seEnvioToken && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(EVENTO_SESION_EXPIRADA, {
          detail: {
            status: res.status,
            mensaje: cuerpo?.error ?? 'Sesión expirada',
          },
        })
      );
    }

    const mensaje = cuerpo?.error ?? `Error ${res.status}`;
    throw new ApiError(res.status, mensaje, cuerpo);
  }

  return cuerpo as T;
}


/** Descarga un archivo de la API (ej. CSV de los reportes) con el token de la sesión. */
export async function descargar(ruta: string, nombre: string): Promise<void> {
  const token = obtenerToken();
  const res = await fetch(`${BASE}${ruta}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const cuerpo = await res.json().catch(() => null);
    throw new ApiError(res.status, cuerpo?.error ?? `Error ${res.status}`, cuerpo);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
