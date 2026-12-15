# Listado de Operaciones y contrato de la API

## Operaciones por pantalla

| Pantalla | Operación | Caso de uso | Entidades |
| :--- | :--- | :--- | :--- |
| **Inicio** | Ver servicios activos con su precio | — | `Servicio`, `PrecioServicio` |
| **Registro** | Crear cuenta de cliente con su ficha | CU-AUT-01 | `Usuario`, `Cliente` |
| **Login / Salir** | Iniciar y cerrar sesión, bloqueo por intentos | CU-AUT-02 / 03 | `Usuario` |
| **Recuperar / Restablecer** | Pedir el enlace por correo y elegir la nueva contraseña | CU-AUT-04 | `CodigoRecuperacion` (enlace), `Notificacion` |
| **Usuarios** | Alta, edición, activar/desactivar personal (ADMIN) | CU-AUT-05 | `Usuario` |
| **Configuración** | Datos del local, horarios, capacidad, intervalo y anticipaciones (ADMIN) | CU-AUT-06 | `Configuracion`, `HorarioAtencion` |
| **Clientes / Ficha de cliente** | Listar, buscar, alta, edición, vehículos y turnos del cliente | CU-CLI-01 | `Cliente` |
| **Vehículos / Ficha técnica** | Alta, edición, búsqueda por patente, baja lógica, próximo service | CU-CLI-02 a 06 | `Vehiculo` |
| **Reservar turno (cliente)** | Elegir vehículo (o agregarlo), uno o más servicios, día y franja | CU-AGE-01 / 02 | `Turno`, `TurnoServicio` |
| **Asignar turno (personal)** | Igual que la reserva, eligiendo cliente y canal | CU-AGE-07 | `Turno`, `TurnoServicio` |
| **Mis turnos / Turnos / Detalle** | Ver, cancelar, reprogramar, comprobante | CU-AGE-03 / 04 | `Turno` |
| **Agenda** | Vista semanal, turnos del día, iniciar turno, bloqueos (ADMIN) | CU-AGE-06 | `Turno`, `Bloqueo` |
| **Notificaciones** | Historial de correos enviados (ADMIN) | CU-AGE-05 / CU-REP-05 | `Notificacion` |
| **Registrar servicio** | Servicios hechos, insumos usados, km; descuenta stock y calcula el próximo service | CU-SER-01 | `DetalleServicio`, `DetalleServicioItem`, `DetalleInsumo`, `MovimientoStock`, `Vehiculo` |
| **Historial del vehículo** | Servicios realizados con filtros | CU-SER-02 | `DetalleServicio` |
| **Catálogo** | Servicios y combos, receta de insumos (ADMIN) | CU-SER-03 | `Servicio`, `ComboServicio`, `ServicioInsumo` |
| **Precios** | Precio individual o ajuste porcentual con vigencia (ADMIN) | CU-SER-04 | `PrecioServicio` |
| **Stock** | Ver insumos y alertas; ingresos (personal); alta y ajustes (ADMIN) | CU-SER-05 a 07 | `Insumo`, `MovimientoStock` |
| **Reportes** | Turnos y servicios (CSV/PDF), ocupación, stock (ADMIN) | CU-REP-01 a 03 | todas |
| **Panel** | Resumen del día (ADMIN) o del cliente | CU-REP-04 | todas |

---

## Endpoints

Errores comunes: `400` datos inválidos (Zod) o regla de negocio, `401` sin sesión, `403` rol sin permiso o registro ajeno,
`404` no existe, `409` conflicto (dato repetido, horario ocupado o confirmación requerida).
Siempre en JSON: `{ error }`; los de validación agregan `detalles: [{ campo, mensaje }]`.
Los permisos están en [Matriz_Permisos.md](./Matriz_Permisos.md) y los ejemplos en `backend/api.http`.

Varias operaciones que afectan otros registros responden `409` con un resumen y aceptan `confirmar: true` para seguir
(por ejemplo, un bloqueo de agenda o un cambio de horarios que deja turnos fuera).

### Auth (`/api/auth`)

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| POST | `/registro` | Crea la cuenta CLIENTE y su ficha; devuelve el token | `{nombre, apellido, dni, email, telefono, password, confirmarPassword}` |
| POST | `/login` | Devuelve token y usuario. 5 intentos fallidos bloquean 15 min | `{email, password}` |
| POST | `/logout` | Cierra la sesión (invalida el token) | — |
| POST | `/renovar` | Renueva el token mientras hay actividad (RN-07) | — |
| GET | `/yo` | Usuario del token | — |
| POST | `/cambiar-password` | Cambia la contraseña propia | `{actual, password, confirmarPassword}` |
| POST | `/recuperar/solicitar` | Envía por correo un enlace `…/restablecer?token=…` (30 min, un solo uso). Respuesta genérica | `{email}` |
| POST | `/recuperar/validar` | Indica si el enlace sigue vigente: `{valido, email}` | `{token}` |
| POST | `/recuperar/restablecer` | Guarda la nueva contraseña y cierra las sesiones abiertas. Enlace usado o vencido → 400 `ENLACE_INVALIDO` | `{token, password, confirmarPassword}` |

### Usuarios (`/api/usuarios`) — ADMIN

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/` | Listar (`?texto=&rol=&estado=activo\|inactivo`) | — |
| GET | `/:id` | Detalle | — |
| POST | `/` | Alta (el legajo es obligatorio para EMPLEADO) | `{nombre, apellido, email, rol, legajo?, password}` |
| PUT | `/:id` | Editar | `{nombre, apellido, rol, legajo?}` |
| PATCH | `/:id/estado` | Activar / desactivar | `{activo}` |
| DELETE | `/:id` | Borrar (si no tiene registros asociados) | — |

### Clientes (`/api/clientes`)

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/` | Listar (`?texto=` nombre, DNI, teléfono o patente) | — |
| GET | `/mio` | Ficha del cliente logueado | — |
| GET | `/:id` | Ficha con vehículos y turnos | — |
| POST | `/` | Alta. DNI repetido → 409 `DNI_EXISTENTE` | `{nombre, apellido, dni, telefono, email}` |
| PUT | `/:id` | Editar (el DNI no cambia) | `{nombre, apellido, telefono, email}` |

### Vehículos (`/api/vehiculos`)

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/` | Listar (`?texto=&activo=&clienteId=`) | — |
| GET | `/buscar` | Buscar por patente (`?patente=`) | — |
| GET | `/:id` | Ficha técnica con próximo service | — |
| POST | `/` | Alta. El personal indica `clienteId`; el cliente carga a su nombre | `{patente, clienteId?, marca, modelo, anio, tipo, km, observaciones?}` |
| PUT | `/:id` | Editar datos técnicos | `{marca, modelo, anio, tipo, km, observaciones?, confirmar?}` |
| GET | `/:id/baja` | Vista previa de la baja (turnos que se cancelarían) | — |
| POST | `/:id/desactivar` | Baja lógica | `{motivo, observacion?, confirmar?}` |

### Agenda (`/api/agenda`)

| Método | Ruta | Qué hace | Body / query |
| :--- | :--- | :--- | :--- |
| GET | `/disponibilidad` | Franjas libres del día para esos servicios: `{servicios, duracionMin, fecha, cerrado, franjas, disponibles, …}` | `?fecha=AAAA-MM-DD&servicioIds=1,3` |
| GET | `/disponibilidad/mes` | Días con lugar en el mes | `?mes=AAAA-MM&servicioIds=1,3` |
| GET | `/semana` | Turnos de la semana | `?desde=` |
| GET | `/bloqueos` | Bloqueos vigentes | — |
| POST | `/bloqueos` | Bloquear días u horas; los turnos afectados pasan a "a reprogramar" | `{fechaDesde, fechaHasta, horaDesde?, horaHasta?, motivo, descripcion?, confirmar?}` |
| DELETE | `/bloqueos/:id` | Quitar un bloqueo | — |
| GET | `/notificaciones` | Historial de correos (`?resultado=`) | — |

### Turnos (`/api/turnos`)

Un turno incluye de 1 a 5 servicios (`TurnoServicio`). La duración y el precio del turno son la suma de sus servicios,
con el precio vigente al reservar. No se puede pedir un servicio que ya está incluido en un combo elegido, y el turno admite un solo lavado (básico o premium), contando también el que trae un combo: los servicios marcados como lavado (`esLavado`) se excluyen entre sí.

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/` | Listado (`?desde=&hasta=&estado=&texto=&vehiculoId=`); el cliente ve solo los suyos | — |
| GET | `/hoy` | Turnos del día (`?fecha=`) | — |
| GET | `/:id` | Detalle con servicios, acciones posibles y correos enviados | — |
| GET | `/:id/comprobante` | Datos del comprobante | — |
| POST | `/` | Reserva en línea del cliente. Envía el correo de confirmación | `{vehiculoId, servicioIds, fecha, hora, observaciones?}` |
| POST | `/manual` | Asignación por el personal. Envía el correo de confirmación | `{clienteId, vehiculoId, servicioIds, fecha, hora, canal: TELEFONO\|PRESENCIAL, observaciones?}` |
| POST | `/:id/cancelar` | Cancela (cliente: hasta 48 h antes). Envía el correo de cancelación | `{motivo}` |
| POST | `/:id/reprogramar` | Cambia fecha y hora (cliente: hasta 48 h antes). Envía el correo de reprogramación | `{fecha, hora}` |
| POST | `/:id/iniciar` | Pasa el turno de hoy a "en curso" | — |

Errores propios: `400` fecha pasada o fuera del horario de atención, servicio inactivo o sin precio, servicio incluido en un combo,
vehículo de otro cliente o inactivo, fuera de plazo para cancelar; `409` `HORARIO_NO_DISPONIBLE` o `VEHICULO_SUPERPUESTO`.

**Correos automáticos:** confirmación, cancelación y reprogramación al momento; recordatorio una sola vez unas 48 h antes
del turno, avisando que es el último momento para cancelar o reprogramar en línea. Los envía la tarea programada
`/api/cron/tareas` (cada 5 min desde GitHub Actions), que además reintenta los correos con error.

### Servicios (`/api/servicios`)

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/publicos` | Catálogo público con precio vigente | — |
| GET | `/` | Listar (`?texto=&tipo=SERVICIO\|COMBO&activo=`) | — |
| GET | `/:id` | Detalle con receta e incluidos | — |
| POST | `/` | Alta de servicio o combo (un combo incluye al menos 2) | `{nombre, descripcion?, tipo, duracionMin, precio, incluye[], insumos[{insumoId, cantidad}], activo}` |
| PUT | `/:id` | Editar | igual que el alta, sin `precio` |
| PATCH | `/:id/estado` | Activar / desactivar | `{activo, confirmar?}` |
| GET | `/precios` | Grilla de precios vigentes y programados | — |
| POST | `/precios` | Precio individual desde una fecha | `{servicioId, precio, vigenteDesde}` |
| POST | `/precios/porcentual` | Ajuste porcentual a varios servicios | `{servicioIds, porcentaje, vigenteDesde}` |

### Servicios realizados (`/api/servicios-realizados`)

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/empleados` | Personal que puede figurar como responsable | — |
| GET | `/preparar/:vehiculoId` | Datos para registrar: el vehículo y sus turnos | — |
| POST | `/` | Registra el servicio, descuenta los insumos y recalcula el próximo service con el menor intervalo (km y meses) de los insumos usados | `{vehiculoId, turnoId?, fechaRealizacion, kmAlMomento, servicioIds, insumos[], empleadoId?, observaciones?, confirmar?}` |
| GET | `/vehiculo/:vehiculoId` | Historial (`?desde=&hasta=&servicioId=`) | — |

### Insumos (`/api/insumos`)

Los insumos con unidad `UNIDAD` (filtros, etc.) solo admiten cantidades enteras en el alta, los ingresos, los ajustes,
las recetas y el registro de servicios; los de `L` y `KG` admiten decimales.

| Método | Ruta | Qué hace | Body |
| :--- | :--- | :--- | :--- |
| GET | `/` | Listar (`?texto=&criticos=&activo=`) | — |
| GET | `/:id` · `/:id/movimientos` | Detalle y movimientos | — |
| POST | `/` | Alta | `{nombre, marca?, unidad: L\|UNIDAD\|KG, stockInicial, umbralMinimo, intervaloKm?, intervaloMeses?}` |
| PUT | `/:id` | Editar umbral, intervalos o estado | `{umbralMinimo, intervaloKm?, intervaloMeses?, activo?}` |
| POST | `/:id/ingreso` | Ingreso de mercadería (personal) | `{cantidad, fechaIngreso, proveedor?, remito?, costoUnitario?}` |
| POST | `/:id/ajuste` | Ajuste de inventario (ADMIN) | `{nuevoStock, motivo: INVENTARIO_FISICO\|MERMA\|CORRECCION, observacion?}` |

### Reportes y configuración

| Método | Ruta | Qué hace |
| :--- | :--- | :--- |
| GET | `/api/reportes/panel` | Panel del administrador |
| GET | `/api/reportes/panel-cliente` | Resumen del cliente logueado |
| GET | `/api/reportes/turnos` | `?desde=&hasta=&estados=&servicioId=&formato=json\|csv` |
| GET | `/api/reportes/ocupacion` | `?anio=&mes=` |
| GET | `/api/reportes/stock` | `?desde=&hasta=&insumoId=&soloBajoUmbral=&formato=json\|csv` |
| GET | `/api/configuracion/publica` | Datos del local, horarios, anticipaciones y minutos de inactividad (público) |
| GET · PUT | `/api/configuracion` | Leer y guardar `{nombre, direccion, telefono, emailContacto?, horarios[7], capacidad, intervaloMin, anticipacionMaxDias, anticipacionMinCancelHoras, confirmar?}` |
| GET/POST | `/api/cron/tareas` | Envía correos pendientes y recordatorios (`Authorization: Bearer <CRON_SECRET>`) |
