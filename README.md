<div align="center">

# Gestión San José

**Sistema web para un lavadero y lubricentro: turnos online, historial de cada vehículo, stock de insumos y reportes.**

[![CI](https://github.com/GuillermoGiles/Seminario-Gestion-San-Jose/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/GuillermoGiles/Seminario-Gestion-San-Jose/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Node.js y Express 5](https://img.shields.io/badge/Node.js_·_Express_5-339933?logo=nodedotjs&logoColor=white)
![Prisma 7](https://img.shields.io/badge/Prisma_7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

### [Ver la demo →](https://gestion-san-jose.vercel.app)

[Capturas](#capturas) · [Decisiones técnicas](#decisiones-técnicas) · [Arquitectura](#arquitectura) · [Correrlo en local](#correrlo-en-local) · [Equipo](#equipo)

<img src="docs/capturas/inicio.png" alt="Página de inicio de Gestión San José" width="900">

</div>

## El problema

"San José" es un lavadero y lubricentro de La Plata que llevaba los turnos, los clientes y los services en cuadernos. Este sistema reúne todo en un solo lugar:

- **El cliente** reserva, cancela y reprograma sus turnos, y ve el historial y el próximo service de sus vehículos.
- **El empleado** maneja la agenda y registra cada trabajo. Los insumos usados se descuentan solos del stock.
- **El administrador** controla precios, catálogo, stock, usuarios y reportes.

> **In English:** full-stack booking and management system for a car wash and lube shop in La Plata, Argentina. It covers online appointments, vehicle service history, automatic stock deduction, email notifications and reports. Built with React, Express, Prisma and PostgreSQL by a five-person university team. I was in charge of the backend and the data model.

## Capturas

| Reserva de turno (cliente) | Agenda semanal (personal) |
| :---: | :---: |
| <img src="docs/capturas/reserva.png" alt="Reserva de un turno con dos servicios, calendario y horarios libres"> | <img src="docs/capturas/agenda.png" alt="Agenda semanal con los turnos de cada día"> |
| **Estadísticas de ocupación** | **Stock con alertas** |
| <img src="docs/capturas/ocupacion.png" alt="Gráficos de turnos por franja horaria y servicios más pedidos"> | <img src="docs/capturas/stock.png" alt="Listado de insumos con los que están bajo el umbral mínimo resaltados"> |

<div align="center">
<img src="docs/capturas/panel-oscuro.png" alt="Panel del administrador en tema oscuro" width="700"><br>
<sub>Panel del administrador, en tema oscuro. Las capturas usan datos de demostración.</sub>
</div>

## Decisiones técnicas

- **Dos personas no pueden quedarse con el último lugar.** La reserva toma un *advisory lock* de PostgreSQL por fecha y vuelve a revisar la capacidad dentro de la transacción. → [`agenda.service.ts`](backend/src/services/agenda.service.ts)
- **El stock siempre cuadra con lo que se hizo.** Registrar un servicio descuenta los insumos, guarda cada movimiento, actualiza el kilometraje y cierra el turno en una sola transacción. → [`detalle.service.ts`](backend/src/services/detalle.service.ts)
- **Los precios no cambian hacia atrás.** Cada precio tiene fecha de vigencia y el turno guarda el valor pactado al reservar. → [`schema.prisma`](backend/prisma/schema.prisma)
- **Cerrar sesión invalida el token.** Los JWT llevan una versión de sesión que se compara con la base en cada pedido. También hay vencimiento por inactividad y bloqueo por intentos fallidos. → [`auth.middleware.ts`](backend/src/middleware/auth.middleware.ts)
- **La recuperación de contraseña no filtra cuentas.** Usa un enlace de un solo uso, guardado con hash, y responde lo mismo exista o no el correo.
- **Los permisos se validan en la API.** La interfaz oculta lo que no corresponde a cada rol, pero la regla real está en el backend. → [Matriz de permisos](./Documentación/05%20-%20Diseño%20de%20API/Matriz_Permisos.md)

## Arquitectura

```mermaid
flowchart LR
    U([Navegador]) --> F["Frontend<br/>React + Vite"]
    F -->|"/api"| A["API REST<br/>Express en función serverless"]
    A -->|Prisma| D[("PostgreSQL<br/>Supabase")]
    A -->|SMTP| M[/Correos/]
    G["GitHub Actions"] -->|"recordatorios y reintentos"| A
    G -->|migraciones| D
    subgraph Vercel
        F
        A
    end
```

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, React Bootstrap, React Hook Form, Zod, Recharts, jsPDF |
| **Backend** | Node.js, Express 5, TypeScript, Prisma 7, Zod, JWT, bcrypt, Nodemailer |
| **Base de datos** | PostgreSQL en Supabase ([modelo de 19 tablas](./Documentación/02%20-%20Modelado%20de%20Dominio/Entidades.md)) |
| **Infraestructura** | Vercel, GitHub Actions (CI, migraciones y tareas programadas), Docker Compose |

```text
├── api/              entrada serverless de Vercel (usa backend/src/app.ts)
├── backend/
│   ├── prisma/       esquema, migraciones y datos de demostración
│   └── src/          routes → controllers → services, más validaciones y middleware
├── frontend/src/     páginas por módulo, componentes, hooks y esquemas Zod
├── Documentación/    análisis, modelo de dominio, API y deploy
└── .github/workflows CI, migraciones y tareas programadas
```

## Funcionalidades

| Módulo | Qué incluye |
| :--- | :--- |
| **Usuarios** | Registro, inicio de sesión, recuperación por correo, tres roles y configuración del local |
| **Clientes y vehículos** | Ficha técnica, búsqueda por patente, historial y cálculo del próximo service |
| **Agenda** | Disponibilidad según duración y capacidad, hasta 5 servicios por turno, reprogramación, bloqueos y avisos por correo |
| **Servicios y stock** | Catálogo, combos, ajuste de precios individual o porcentual, ingresos, ajustes y alertas de insumos |
| **Reportes** | Panel diario, turnos y servicios (CSV y PDF), ocupación con gráficos y stock |

<details>
<summary><b>Casos de uso y reglas de negocio (Actividad N.º 6 del Seminario)</b></summary>

<br>

| Módulo | Casos de uso |
| :--- | :--- |
| 1 · Autenticación y usuarios | CU-AUT-01 Registrar cliente · 02 Iniciar sesión · 03 Cerrar sesión · 04 Recuperar contraseña · 05 Gestionar usuarios · 06 Configurar el sistema |
| 2 · Clientes y vehículos | CU-CLI-01 Gestionar clientes · 02 Registrar vehículo · 03 Modificar vehículo · 04 Ficha técnica · 05 Buscar por patente · 06 Desactivar vehículo |
| 3 · Agenda y turnos | CU-AGE-01 Consultar disponibilidad · 02 Reservar turno · 03 Cancelar · 04 Reprogramar · 05 Notificaciones · 06 Gestionar agenda (bloqueos) · 07 Asignar turno manualmente |
| 4 · Servicios e historial | CU-SER-01 Registrar servicio realizado · 02 Historial del vehículo · 03 Catálogo de servicios y combos · 04 Precios · 05 a 07 Stock de insumos |
| 5 · Reportes | CU-REP-01 Turnos y servicios · 02 Ocupación · 03 Stock · 04 Panel del administrador · 05 Historial de notificaciones |

Reglas de negocio RN-01 a RN-09:

- permisos por rol;
- 48 h de anticipación para que el cliente cancele o reprograme en línea;
- capacidad por franja horaria;
- sesión que vence a los 30 minutos de inactividad y bloqueo de 15 minutos tras 5 intentos fallidos;
- grillas con orden, filtros y páginas de 10 filas;
- campos obligatorios marcados.

Las validaciones V-01 a V-11 se aplican con Zod en el navegador y de nuevo en la API.

</details>

## Pruebas

**71 pruebas automatizadas** con Vitest, Supertest y Testing Library: 58 en el backend y 13 en el frontend. Las de integración recorren los casos de uso contra un PostgreSQL real. El CI las corre en cada *push* a `main` y en cada *pull request*, junto con el chequeo de tipos, el lint y el build.

```bash
cd backend && npm test
cd frontend && npm test
```

Las pruebas de integración (`*.db.test.ts`) usan una base aparte, definida en `DATABASE_URL_TEST`. Sin esa variable se saltean. Los pasos para crearla están en [`vitest.config.mts`](backend/vitest.config.mts).

## Correrlo en local

Hace falta Node.js 20 y un PostgreSQL (propio, de Supabase o con `docker compose up -d db`).

```bash
git clone https://github.com/GuillermoGiles/Seminario-Gestion-San-Jose.git
cd Seminario-Gestion-San-Jose
cp backend/.env.example backend/.env    # completar DATABASE_URL y JWT_SECRET

# Backend → http://localhost:3000/api
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed                      # datos de demostración
npm run dev

# Frontend → http://localhost:5173 (en otra terminal, desde la raíz)
cd frontend
npm install
npm run dev
```

El seed crea estos usuarios en tu base local:

| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| Administrador | `admin@sanjose.test` | `Admin1234` |
| Empleado | `empleado@sanjose.test` | `Empleado1234` |
| Cliente | `cliente@sanjose.test` | `Cliente1234` |

Sin SMTP configurado los correos no se envían: quedan como *simulados* en la pantalla **Notificaciones**.

## Documentación

- [Contrato de la API](./Documentación/05%20-%20Diseño%20de%20API/Operaciones.md) y [ejemplos de pedidos](backend/api.http)
- [Modelo de dominio y diagrama de entidades](./Documentación/02%20-%20Modelado%20de%20Dominio/Entidades.md)
- [Guía de deploy (Vercel + Supabase)](./Documentación/07%20-%20Deploy/Deploy.md)
- [Índice completo](./Documentación/README.md)

## Equipo

Proyecto del **Grupo 10** de Seminario Integrador 2026, Ingeniería en Sistemas de Información, **UTN FRLP**. Continúa el sistema que hicimos en Desarrollo de Software ([repositorio original](https://github.com/GuillermoGiles/UTN-DS26-Grupo-4)), donde también participó León Luna Guelfo.

- **Guillermo Giles** · backend y modelo de datos · [GitHub](https://github.com/GuillermoGiles) · [LinkedIn](https://www.linkedin.com/in/guillermogiles)
- Franco Lafitte
- Baltazar Martínez
- Jeremías Olivan
- Bautista Puertas
