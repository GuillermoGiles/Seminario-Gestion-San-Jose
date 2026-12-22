# Backend — SGI San José (Lavadero y Lubricentro)

API REST con **Express 5 + TypeScript**, **Prisma 7** sobre **PostgreSQL 16**, validación con **Zod**,
autenticación **JWT** y contraseñas con **bcrypt**. En producción corre como función serverless en Vercel
con la base en Supabase (ver [Deploy.md](../Documentación/07%20-%20Deploy/Deploy.md)).

## Puesta en marcha local

```bash
cp backend/.env.example backend/.env    # desde la raíz; cambiar JWT_SECRET y POSTGRES_PASSWORD
docker compose up -d --build            # API + PostgreSQL
docker compose exec api npm run setup   # prisma generate + migrate deploy + seed
```

Sin Docker, con un PostgreSQL propio: completar `DATABASE_URL` y correr `npm install`, `npm run setup` y `npm run dev` dentro de `backend/`.

La API queda en `http://localhost:3000`. Usuarios del seed: `admin@sanjose.test` / `Admin1234`,
`empleado@sanjose.test` / `Empleado1234`, `cliente@sanjose.test` / `Cliente1234`.

| Script | Qué hace |
| :--- | :--- |
| `npm run dev` | API con recarga automática |
| `npm run build` / `npm start` | Compila y levanta sin recarga |
| `npm run setup` | Genera el cliente, aplica las migraciones del repo y carga el seed |
| `npm run test:sin-db` / `npm test` | Tests (ver abajo) |
| `npx prisma migrate dev --name <x>` | **Solo al cambiar el schema:** crea una migración nueva |
| `npx prisma studio` | Ver la base en el navegador (puerto 5555) |

## Estructura

```text
backend/
├── prisma/
│   ├── schema.prisma         # Usuario, Cliente, Vehiculo, Turno, TurnoServicio, Bloqueo, Notificacion, Servicio,
│   │                         # PrecioServicio, ComboServicio, ServicioInsumo, DetalleServicio, Insumo, MovimientoStock,
│   │                         # Configuracion, HorarioAtencion, CodigoRecuperacion
│   ├── migrations/           # init + turnos con varios servicios / recuperación por enlace (migra los datos existentes)
│   └── seed.ts               # Idempotente; fechas relativas a hoy
├── src/
│   ├── app.ts                # Express: CORS, JSON, rutas, 404 y errorHandler (sin listen, para Supertest)
│   ├── index.ts              # listen(PORT) + tareas programadas cada 5 min (solo fuera de Vercel)
│   ├── config/               # env, prisma, mail (SMTP) y negocio (valores por defecto y SEGURIDAD fija)
│   ├── routes/               # URL + middlewares (authenticate, authorize, validate)
│   ├── controllers/          # Leen req, llaman al service, eligen el status
│   ├── services/             # Lógica de negocio y Prisma. Reglas que necesitan la base → AppError
│   ├── validations/          # Zod de body, params y query (V-01 a V-11)
│   ├── middleware/           # auth, validate/validateParams/validateQuery, errorHandler
│   ├── errors/AppError.ts    # Error de negocio con status
│   └── utils/                # Fechas en hora de Argentina, patentes, unidades de insumos, servicios del turno
├── api.http                  # Ejemplos de todos los módulos con sus casos de error, en orden
└── Dockerfile
```

## Endpoints

El contrato completo está en
[`Operaciones.md`](../Documentación/05%20-%20Diseño%20de%20API/Operaciones.md) y los permisos por rol en
[`Matriz_Permisos.md`](../Documentación/05%20-%20Diseño%20de%20API/Matriz_Permisos.md). Resumen:

| Recurso | Para qué | Quién |
| :--- | :--- | :--- |
| `/api/auth` | Registro, login, logout, renovar sesión, cambiar contraseña, recuperación por enlace | Público / logueado |
| `/api/usuarios` | Gestión del personal | ADMIN |
| `/api/clientes` | Directorio, ficha, alta y edición; `/mio` para el cliente | Personal; el cliente, lo suyo |
| `/api/vehiculos` | Alta, edición, búsqueda por patente, ficha técnica, baja | Personal; el cliente, los suyos |
| `/api/agenda` | Disponibilidad (día y mes), semana, bloqueos, historial de correos | Ver matriz |
| `/api/turnos` | Reserva del cliente, asignación manual del personal, cancelar, reprogramar, iniciar, comprobante | Ver matriz |
| `/api/servicios` | Catálogo, combos, recetas y precios con vigencia | Lectura logueados; escritura ADMIN |
| `/api/servicios-realizados` | Registro de servicios realizados e historial del vehículo | Personal; el cliente ve su historial |
| `/api/insumos` | Stock, ingresos (personal), alta y ajustes (ADMIN) | Personal |
| `/api/reportes` | Panel, turnos, ocupación, stock (CSV) | ADMIN; `/panel-cliente` el cliente |
| `/api/configuracion` | Datos del local, horarios, capacidad y anticipaciones | `/publica` todos; el resto ADMIN |
| `/api/cron/tareas` | Recordatorios y reintentos de correos | Solo con `CRON_SECRET` |

## Reglas de negocio principales

- Un turno incluye de 1 a 5 servicios; duración y precio son la suma (precio vigente al reservar). No se puede pedir un servicio que ya está dentro de un combo elegido.
- La capacidad por franja y los horarios salen de la configuración; un horario lleno o un vehículo con otro turno en esa franja → `409`.
- El cliente cancela o reprograma solo con la anticipación configurada (48 h por defecto); el personal no tiene esa restricción.
- Correos: confirmación, cancelación y reprogramación al momento; un recordatorio entre 72 y 48 h antes, último aviso para cancelar en línea. Sin SMTP quedan registrados como simulados.
- Al registrar un servicio realizado se descuentan los insumos y el próximo service del vehículo se calcula con el menor intervalo (km y meses) de los insumos usados.
- Los insumos por `UNIDAD` solo admiten cantidades enteras.
- Seguridad fija en `config/negocio.ts`: 30 min de inactividad, bloqueo de 15 min tras 5 intentos fallidos. La recuperación usa un enlace de un solo uso que vence a los 30 min.

## Errores

Siempre JSON: `{ "error": "..." }`, con `detalles: [{ campo, mensaje }]` en los 400 de Zod (mensajes en español).

| Status | Cuándo |
| :---: | :--- |
| 400 | Zod (body, params, query) o regla de negocio |
| 401 | Sin token, token adulterado, vencido o de una sesión cerrada |
| 403 | Rol sin permiso o registro de otro cliente |
| 404 | No existe (registro o ruta) |
| 409 | Dato único repetido, horario ocupado o confirmación requerida |
| 500 | Error no controlado (se loguea en el servidor) |

## Correo

Variables opcionales en `.env` (ver `.env.example`): `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
Con Gmail: activar la verificación en 2 pasos y crear una contraseña de aplicación. Sin ellas, cada correo
queda registrado como simulado y se ve en la pantalla Notificaciones. `FRONTEND_URL` se usa para armar los
enlaces del comprobante y de recuperación de contraseña.

## CORS

`FRONTEND_URL` acepta uno o varios orígenes separados por coma. Nunca `*`.

## Testing

Vitest + Supertest:

```bash
npm run test:sin-db    # 32 tests, no necesita base
npm test               # 56 tests, incluye api.db.test.ts contra PostgreSQL (DATABASE_URL_TEST con el seed)
```
