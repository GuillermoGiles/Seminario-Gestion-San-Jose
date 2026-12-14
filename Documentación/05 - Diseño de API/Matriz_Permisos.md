# Matriz de Permisos — SGI Lavadero y Lubricentro San José

Control de acceso por rol (RBAC) de la API REST. La regla vive en el backend:
`authenticate` (JWT) + `authorize(...)` / `personal` / `soloAdmin` en `backend/src/routes/*.routes.ts`,
y RN-01 (cada cliente ve solo lo suyo) en los servicios (`alcance.service.ts`).

## Roles

* **Público:** sin sesión. Ve la portada, el catálogo público y puede registrarse o recuperar la contraseña.
* **CLIENTE:** reserva, cancela y reprograma sus turnos; administra sus datos y sus vehículos.
* **EMPLEADO:** atención del local: agenda, asignación manual de turnos, clientes, vehículos, servicios realizados y stock (ingresos).
* **ADMIN:** todo lo anterior más catálogo, precios, usuarios, reportes, bloqueos de agenda y configuración.

Referencias: ✅ permitido · ❌ 401 sin sesión · ❌ 403 rol sin permiso · `*` solo sobre registros propios (otro → 403).

---

## Matriz por endpoint

| Módulo | Endpoint | Método | Público | CLIENTE | EMPLEADO | ADMIN |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Auth** | `/api/auth/registro` | POST | ✅ | ✅ | ✅ | ✅ |
| | `/api/auth/login` | POST | ✅ | ✅ | ✅ | ✅ |
| | `/api/auth/logout` · `/renovar` · `/yo` | POST · POST · GET | ❌ 401 | ✅ | ✅ | ✅ |
| | `/api/auth/cambiar-password` | POST | ❌ 401 | ✅ | ✅ | ✅ |
| | `/api/auth/recuperar/solicitar` · `/validar` · `/restablecer` | POST | ✅ | ✅ | ✅ | ✅ |
| **Usuarios** | `/api/usuarios` (listar, ver, alta, editar, estado, borrar) | GET · POST · PUT · PATCH · DELETE | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Clientes** | `/api/clientes` | GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/clientes/mio` | GET | ❌ 401 | ✅ | ❌ 403 | ❌ 403 |
| | `/api/clientes/:id` | GET | ❌ 401 | ✅ * | ✅ | ✅ |
| | `/api/clientes` | POST | ❌ 401 | ✅ (sus propios datos) | ✅ | ✅ |
| | `/api/clientes/:id` | PUT | ❌ 401 | ✅ * | ❌ 403 | ✅ |
| **Vehículos** | `/api/vehiculos` | GET | ❌ 401 | ✅ (solo los suyos) | ✅ | ✅ |
| | `/api/vehiculos/buscar?patente=` | GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/vehiculos/:id` | GET | ❌ 401 | ✅ * | ✅ | ✅ |
| | `/api/vehiculos` | POST | ❌ 401 | ✅ (a su nombre) | ✅ | ✅ |
| | `/api/vehiculos/:id` | PUT | ❌ 401 | ✅ * | ❌ 403 | ✅ |
| | `/api/vehiculos/:id/baja` · `/:id/desactivar` | GET · POST | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Agenda** | `/api/agenda/disponibilidad` · `/disponibilidad/mes` | GET | ❌ 401 | ✅ | ✅ | ✅ |
| | `/api/agenda/semana` · `/bloqueos` | GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/agenda/bloqueos` · `/bloqueos/:id` | POST · DELETE | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| | `/api/agenda/notificaciones` | GET | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Turnos** | `/api/turnos` | GET | ❌ 401 | ✅ (solo los suyos) | ✅ | ✅ |
| | `/api/turnos/hoy` | GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/turnos/:id` · `/:id/comprobante` | GET | ❌ 401 | ✅ * | ✅ | ✅ |
| | `/api/turnos` (reserva en línea) | POST | ❌ 401 | ✅ | ❌ 403 | ❌ 403 |
| | `/api/turnos/manual` (asignar turno) | POST | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/turnos/:id/cancelar` · `/:id/reprogramar` | POST | ❌ 401 | ✅ * (≥ 48 h antes) | ✅ | ✅ |
| | `/api/turnos/:id/iniciar` | POST | ❌ 401 | ❌ 403 | ✅ | ✅ |
| **Servicios** | `/api/servicios/publicos` | GET | ✅ | ✅ | ✅ | ✅ |
| | `/api/servicios` · `/:id` | GET | ❌ 401 | ✅ | ✅ | ✅ |
| | `/api/servicios` · `/:id` · `/:id/estado` | POST · PUT · PATCH | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| | `/api/servicios/precios` · `/precios/porcentual` | GET · POST | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Servicios realizados** | `/api/servicios-realizados` · `/empleados` · `/preparar/:vehiculoId` | POST · GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/servicios-realizados/vehiculo/:vehiculoId` (historial) | GET | ❌ 401 | ✅ * | ✅ | ✅ |
| **Insumos** | `/api/insumos` · `/:id` · `/:id/movimientos` | GET | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/insumos/:id/ingreso` | POST | ❌ 401 | ❌ 403 | ✅ | ✅ |
| | `/api/insumos` · `/:id` · `/:id/ajuste` | POST · PUT · POST | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Reportes** | `/api/reportes/panel-cliente` | GET | ❌ 401 | ✅ | ❌ 403 | ❌ 403 |
| | `/api/reportes/panel` · `/turnos` · `/ocupacion` · `/stock` | GET | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Configuración** | `/api/configuracion/publica` | GET | ✅ | ✅ | ✅ | ✅ |
| | `/api/configuracion` | GET · PUT | ❌ 401 | ❌ 403 | ❌ 403 | ✅ |
| **Tareas** | `/api/cron/tareas` | GET/POST | Solo con `Authorization: Bearer <CRON_SECRET>` (GitHub Actions). | | | |

Notas:
- **RN-02:** el cliente cancela o reprograma solo con la anticipación configurada (48 h por defecto). El personal no tiene esa restricción, y un turno "a reprogramar" (generado por un bloqueo del local) tampoco la tiene.
- **Reserva en línea vs. asignación:** el cliente usa `POST /api/turnos`; el personal usa `POST /api/turnos/manual` indicando el cliente y el canal (teléfono o presencial).
- **Recuperación de contraseña:** la respuesta de `/recuperar/solicitar` es siempre la misma, exista o no el correo, para no revelar qué cuentas existen.

---

## Rutas del frontend (`PrivateRoute`)

La misma matriz vista desde `frontend/src/App.tsx`. `PrivateRoute` anticipa el 401/403 de la API: sin sesión manda a `/login`; con un rol sin permiso, a `/sin-permiso`.

| Barrera | Rutas |
| :--- | :--- |
| Pública | `/`, `/login`, `/registro`, `/recuperar`, `/restablecer`, `/sin-permiso` |
| Cualquier rol con sesión | `/cambiar-password`, `/vehiculos/:id`, `/vehiculos/:id/historial`, `/turnos/:id`, `/turnos/:id/comprobante` |
| Solo `CLIENTE` | `/mi-cuenta`, `/mis-datos`, `/mis-vehiculos`, `/mis-turnos`, `/reservar` |
| `CLIENTE` o `ADMIN` | `/vehiculos/:id/editar` |
| `CLIENTE`, `EMPLEADO` o `ADMIN` | `/vehiculos/nuevo`, `/turnos/:id/reprogramar` |
| `EMPLEADO` o `ADMIN` | `/agenda`, `/turnos`, `/turnos/asignar`, `/clientes`, `/clientes/nuevo`, `/clientes/:id`, `/vehiculos`, `/servicios-realizados/nuevo`, `/stock` |
| Solo `ADMIN` | `/panel`, `/clientes/:id/editar`, `/catalogo`, `/catalogo/nuevo`, `/catalogo/:id/editar`, `/precios`, `/reportes/turnos`, `/reportes/ocupacion`, `/reportes/stock`, `/usuarios`, `/notificaciones`, `/configuracion` |

> **Esconder ≠ proteger.** Se esconde el enlace según el rol **y** se protege la ruta. Si alguien escribe la URL a mano, `PrivateRoute` lo frena; si llama a la API directamente, el backend responde 401/403.

---

## Políticas de autenticación

1. **JWT sin estado:** el token viaja en `Authorization: Bearer <token>`. Sin token, token vencido o firma alterada → `401`. El token lleva `versionSesion`: cerrar sesión, cambiar o restablecer la contraseña invalida los tokens anteriores.
2. **Roles:** se verifica el claim `rol` del token; si no alcanza → `403`.
3. **Contraseñas:** hash `bcrypt`; nunca se devuelve el hash. Reglas V-04 (8 a 64 caracteres, mayúscula, minúscula y número).
4. **Parámetros de seguridad fijos en el código** (`backend/src/config/negocio.ts`, constante `SEGURIDAD`): la sesión vence tras 30 min de inactividad (RN-07) y la cuenta se bloquea 15 min después de 5 intentos fallidos. No se modifican desde la pantalla Configuración, para que nadie pueda debilitarlos sin un cambio de código revisado.
5. **Recuperación por enlace:** se genera un token aleatorio de un solo uso que vence en 30 min; en la base solo se guarda su hash. Se puede pedir un enlace por minuto y pedir uno nuevo invalida el anterior.
6. **Sesión vencida en el navegador:** ante un `401` con token, `apiFetch` dispara el evento `sesion-expirada`; `AuthContext` cierra la sesión y lleva a `/login`, que muestra el aviso.
