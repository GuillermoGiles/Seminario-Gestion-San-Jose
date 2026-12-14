# Sistema de Gestión Integral "San José"

**Seminario Integrador 2026 · UTN FRLP · Grupo 10** · Demo: <https://gestion-san-jose.vercel.app>

Sistema web para el lavadero y lubricentro "San José" (La Plata): turnos online, ficha técnica e historial de cada vehículo, registro de servicios con descuento automático de insumos, control de stock, notificaciones por correo y reportes para la administración.

La especificación funcional es la **Actividad N.º 6 – Análisis y Diseño** aprobada por la cátedra: casos de uso, reglas de negocio, validaciones y modelo Entidad-Relación. El sistema parte del proyecto hecho en Desarrollo de Software (repo `UTN-DS26-Grupo-4`), adaptado a esa especificación.

## Integrantes

- Lafitte, Franco
- Giles, Guillermo
- Martínez, Baltazar
- Puertas, Bautista
- Olivan, Jeremías

## Alcance implementado (Act. 6)

| Módulo | Casos de uso |
| :--- | :--- |
| 1 · Autenticación y usuarios | CU-AUT-01 Registrar cliente · 02 Iniciar sesión (bloqueo por intentos) · 03 Cerrar sesión · 04 Recuperar contraseña (enlace por correo) · 05 Gestionar usuarios · 06 Configurar el sistema |
| 2 · Clientes y vehículos | CU-CLI-01 Gestionar clientes · 02 Registrar vehículo · 03 Modificar vehículo · 04 Ficha técnica · 05 Buscar por patente · 06 Desactivar vehículo |
| 3 · Agenda y turnos | CU-AGE-01 Consultar disponibilidad · 02 Reservar turno · 03 Cancelar · 04 Reprogramar · 05 Notificaciones · 06 Gestionar agenda (bloqueos) · 07 Asignar turno manualmente |
| 4 · Servicios e historial | CU-SER-01 Registrar servicio realizado · 02 Historial del vehículo · 03 Catálogo de servicios y combos · 04 Precios (individual y porcentual) · 05 a 07 Stock de insumos (alta, ajustes, ingresos, movimientos) |
| 5 · Reportes | CU-REP-01 Turnos y servicios (CSV y PDF) · 02 Ocupación (gráficos) · 03 Stock · 04 Panel del administrador · 05 Historial de notificaciones |

Además:
- un turno puede incluir varios servicios (hasta 5): se suman la duración y el precio;
- al reservar se puede dar de alta el vehículo sin salir de la pantalla;
- el empleado también asigna, cancela y reprograma turnos, y da de alta clientes y vehículos;
- correos de confirmación, cancelación, reprogramación y recordatorio 48 h antes (último momento para cancelar en línea);
- los insumos que se cuentan por unidad (filtros, etc.) solo aceptan cantidades enteras;
- tema claro / oscuro (se recuerda en el navegador).

Reglas de negocio RN-01 a RN-09:
- permisos por rol;
- 48 h de anticipación para cancelar o reprogramar;
- capacidad por franja;
- sesión que vence por inactividad (30 min) y bloqueo tras 5 intentos fallidos durante 15 min, fijos en `backend/src/config/negocio.ts`;
- grillas con orden, paginación de 10 filas y filtros;
- campos obligatorios marcados.

Las validaciones V-01 a V-11 se aplican igual en el navegador y en la API, con los mismos esquemas Zod.

| Rol | Accede a |
| :--- | :--- |
| **Cliente** | Reservar, cancelar y reprogramar sus turnos, ver sus vehículos con el próximo service y el historial, y editar sus datos. |
| **Empleado** | Agenda, turnos del día, clientes y vehículos, registro de servicios y consulta de stock. |
| **Administrador** | Todo lo anterior, más el panel, la asignación manual de turnos, el catálogo, los precios, el stock, los reportes, los usuarios, las notificaciones y la configuración. |

## Tecnologías

- **Frontend:** React 19, TypeScript, Vite, React Bootstrap, React Hook Form + Zod, Recharts, jsPDF.
- **Backend:** Node.js 20, Express 5, TypeScript, Prisma 7 (adaptador `pg`), Zod, JWT + bcrypt, Nodemailer.
- **Base de datos:** PostgreSQL en **Supabase**.
- **Hosting:** **Vercel**. El frontend se sirve como estático y la API como función serverless desde `api/index.ts`.
- **Pruebas:** Vitest, Supertest y Testing Library. La integración continua corre en GitHub Actions.

```
├── api/index.ts           función serverless de Vercel (expone backend/src/app.ts)
├── backend/               API REST (Express + Prisma)
│   ├── prisma/            schema.prisma, migraciones y seed
│   └── src/               routes → controllers → services, validations, middleware
├── frontend/              SPA (React)
├── .github/workflows/     ci.yml (pruebas) y cron.yml (tareas cada 5 min)
└── vercel.json
```

## Cómo levantarlo en local

Requisitos: Node 20 y un PostgreSQL. Puede ser uno local, `docker compose up -d db`, o un proyecto de Supabase.

```bash
# 1. Variables de entorno
cp backend/.env.example backend/.env    # DATABASE_URL, JWT_SECRET, etc.

# 2. Backend
cd backend
npm install
npx prisma migrate deploy               # crea las tablas
npx prisma db seed                      # datos de demostración
npm run dev                             # http://localhost:3000/api

# 3. Frontend (en otra terminal)
cd frontend
npm install
npm run dev                             # http://localhost:5173 (redirige /api al backend)
```

Usuarios de demostración que crea el seed:

| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| Administrador | `admin@sanjose.test` | `Admin1234` |
| Empleado | `empleado@sanjose.test` | `Empleado1234` |
| Cliente | `cliente@sanjose.test` | `Cliente1234` |

Sin configuración SMTP los correos no se envían. Quedan registrados como *simulados* y se ven en **Notificaciones**.

## Pruebas

```bash
cd backend && npm test      # validaciones, fechas, API y casos de uso con base de prueba
cd frontend && npm test     # validaciones de formularios y grilla (RN-08)
```

Las pruebas de integración del backend (`*.db.test.ts`) usan una base aparte, indicada en `DATABASE_URL_TEST`, para no modificar los datos de desarrollo. Si esa variable no está definida, esas pruebas se saltean. Los pasos para crear la base están en `backend/vitest.config.mts`.

## Deploy (Vercel + Supabase)

Paso a paso en [Documentación/07 - Deploy/Deploy.md](./Documentación/07%20-%20Deploy/Deploy.md).

La documentación de Desarrollo de Software (visión, modelado, backlog, wireframes) se conserva en [`Documentación/`](./Documentación) como antecedente. Las entregas del Seminario (Actividades 1 a 9) son los documentos aprobados por la cátedra.
