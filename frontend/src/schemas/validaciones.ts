import { z } from 'zod';

// Catálogo de validaciones V-01 a V-11 (Actividad N.º 6, sección 4.0.1).
// Son las mismas reglas que aplica la API; acá se validan en el navegador para avisar
// antes de enviar (RN-09). La API vuelve a validar siempre.

/** V-01 */
export const email = z
  .string()
  .trim()
  .min(1, 'El correo electrónico es obligatorio')
  .max(254, 'El correo no puede superar los 254 caracteres')
  .email('El formato del correo no es válido (usuario@dominio.ext)');

/** V-02 */
export const dni = z
  .string()
  .trim()
  .min(1, 'El DNI es obligatorio')
  .refine((v) => /^\d{7,8}$/.test(v.replace(/[.\s]/g, '')), 'El DNI debe tener 7 u 8 dígitos');

/** V-03 */
export const telefono = z
  .string()
  .trim()
  .min(1, 'El teléfono es obligatorio')
  .refine((v) => /^\+?\d{8,15}$/.test(v.replace(/[\s\-()]/g, '')), 'El teléfono debe tener entre 8 y 15 dígitos (se admite + inicial)');

/** V-04 */
export const password = z
  .string()
  .min(1, 'La contraseña es obligatoria')
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(64, 'La contraseña no puede superar los 64 caracteres')
  .refine((v) => /[A-Z]/.test(v), 'La contraseña debe tener al menos una mayúscula')
  .refine((v) => /[a-z]/.test(v), 'La contraseña debe tener al menos una minúscula')
  .refine((v) => /\d/.test(v), 'La contraseña debe tener al menos un número');

export const AYUDA_PASSWORD = 'Entre 8 y 64 caracteres, con al menos una mayúscula, una minúscula y un número.';

/** V-05 */
export const patente = z
  .string()
  .trim()
  .min(1, 'La patente es obligatoria')
  .refine((v) => /^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/.test(v.replace(/[\s-]/g, '').toUpperCase()), 'La patente debe tener el formato AAA123 o AB123CD');

/** V-06 */
export const nombrePersona = (campo = 'El nombre') =>
  z
    .string()
    .trim()
    .min(1, `${campo} es obligatorio`)
    .min(2, `${campo} debe tener al menos 2 caracteres`)
    .max(50, `${campo} no puede superar los 50 caracteres`)
    .refine((v) => /^[\p{L}\s'-]+$/u.test(v), `${campo} solo admite letras, espacios, apóstrofe y guion`);

/** V-07 */
const ANIO_MAX = new Date().getFullYear() + 1;
export const anio = z
  .number({ message: 'El año es obligatorio' })
  .int('El año debe ser un número entero')
  .min(1950, `El año debe estar entre 1950 y ${ANIO_MAX}`)
  .max(ANIO_MAX, `El año debe estar entre 1950 y ${ANIO_MAX}`);

/** V-08 */
export const kilometraje = z
  .number({ message: 'El kilometraje es obligatorio' })
  .int('El kilometraje debe ser un número entero')
  .min(0, 'El kilometraje no puede ser negativo');

/** V-09 */
export const fecha = z.string().min(1, 'La fecha es obligatoria').regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha no es válida');

/** V-10 */
export const hora = z.string().min(1, 'La hora es obligatoria').regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:mm (24 h)');

/** V-11 */
export const monto = z
  .number({ message: 'El monto es obligatorio' })
  .positive('El monto debe ser mayor a 0')
  .max(99_999_999.99, 'El monto es demasiado grande')
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(String(v)), 'Máximo dos decimales');

/** Convierte el valor de un input numérico vacío en undefined (para que z.number avise "obligatorio"). */
export const numeroDeInput = { setValueAs: (v: string) => (v === '' || v === null ? undefined : Number(v)) };

/** Texto opcional con máximo de caracteres. */
export const textoOpcional = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).optional();

/** Datos técnicos de un vehículo (CU-CLI-02 / CU-CLI-03). */
export const datosTecnicosVehiculo = {
  marca: z.string().trim().min(2, 'La marca debe tener entre 2 y 30 caracteres').max(30, 'La marca debe tener entre 2 y 30 caracteres'),
  modelo: z.string().trim().min(1, 'El modelo es obligatorio').max(40, 'El modelo no puede superar los 40 caracteres'),
  anio,
  tipo: z.enum(['AUTO', 'CAMIONETA', 'UTILITARIO', 'MOTO', 'OTRO'], { message: 'Elegí el tipo de vehículo' }),
  km: kilometraje,
  observaciones: textoOpcional(250),
};

/** Alta de vehículo (CU-CLI-02). */
export const vehiculoAltaSchema = z.object({ patente, ...datosTecnicosVehiculo });
