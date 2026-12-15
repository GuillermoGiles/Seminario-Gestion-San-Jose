# Modelo de Dominio — SGI San José

Modelo implementado en `backend/prisma/schema.prisma`, según la Actividad N.º 6 (modelo Entidad-Relación),
con los cambios posteriores: un turno puede incluir varios servicios (`TurnoServicio`) y la recuperación
de contraseña usa un enlace por correo (`CodigoRecuperacion.tokenHash`). Ambos llegaron con la migración
`20261214120000_turnos_varios_servicios`, que conserva los turnos existentes.

## Diagrama de relaciones

```mermaid
erDiagram
    USUARIO ||--o| CLIENTE : "es (si rol CLIENTE)"
    USUARIO ||--o{ CODIGO_RECUPERACION : "pide"
    CLIENTE ||--o{ VEHICULO : "es titular de"
    CLIENTE ||--o{ TURNO : "reserva"
    VEHICULO ||--o{ TURNO : "se atiende en"
    TURNO ||--|{ TURNO_SERVICIO : "incluye (1 a 5)"
    SERVICIO ||--o{ TURNO_SERVICIO : "se presta en"
    TURNO ||--o{ NOTIFICACION : "genera"
    TURNO |o--o| DETALLE_SERVICIO : "se registra en"
    SERVICIO ||--o{ PRECIO_SERVICIO : "historial de precios"
    SERVICIO ||--o{ COMBO_SERVICIO : "combo incluye"
    SERVICIO ||--o{ SERVICIO_INSUMO : "receta"
    INSUMO ||--o{ SERVICIO_INSUMO : "se usa en"
    VEHICULO ||--o{ DETALLE_SERVICIO : "historial"
    USUARIO ||--o{ DETALLE_SERVICIO : "realiza (empleado)"
    DETALLE_SERVICIO ||--|{ DETALLE_SERVICIO_ITEM : "servicios hechos"
    DETALLE_SERVICIO ||--o{ DETALLE_INSUMO : "insumos usados"
    INSUMO ||--o{ MOVIMIENTO_STOCK : "movimientos"
    DETALLE_SERVICIO |o--o{ MOVIMIENTO_STOCK : "descuenta"
```

`Bloqueo`, `Configuracion` (fila única) y `HorarioAtencion` (uno por día de la semana) no se relacionan con otras tablas.

## Entidades

### Módulo 1 · Usuarios

**Usuario.** Cuenta para entrar. Roles `ADMIN`, `EMPLEADO`, `CLIENTE`.
`email` único, `passwordHash` (bcrypt), `legajo` (obligatorio para EMPLEADO), `activo`,
`intentosFallidos` y `bloqueadoHasta` (RN-05), `versionSesion` (al cerrar sesión o cambiar la contraseña se invalidan los tokens),
`debeCambiarPassword` (contraseña temporal).

**CodigoRecuperacion.** Enlace de recuperación (RN-06): `tokenHash` (SHA-256 del token; el token real solo viaja por correo),
`expiraEn` (30 min), `usado`. Pedir un enlace nuevo invalida los anteriores.

### Módulo 2 · Clientes y vehículos

**Cliente.** Ficha de la persona: `nombre`, `apellido`, `dni` (único), `telefono`, `email`.
Puede existir sin cuenta (la carga el personal) o estar vinculada a un `Usuario` CLIENTE.

**Vehiculo.** `patente` (única, normalizada), `marca`, `modelo`, `anio`, `tipo`, `km`, `activo` y datos de baja.
`kmProximoService` y `fechaProximoService` los calcula CU-SER-01. Pertenece a un `Cliente` (`Restrict`).

### Módulo 3 · Agenda

**Turno.** `fecha`, `hora`, `estado` (`CONFIRMADO`, `EN_CURSO`, `REALIZADO`, `CANCELADO`, `A_REPROGRAMAR`), `canal`
(`WEB`, `TELEFONO`, `PRESENCIAL`), `duracionMin` y `precio` (suma de sus servicios al reservar, RN-04),
datos de cancelación, `reprogramado` y `recordatorioEnviado` (el recordatorio de 48 h sale una sola vez).

**TurnoServicio.** Servicios de un turno. Clave (`turnoId`, `servicioId`), con la foto del `precio` y la `duracionMin`
de cada servicio y su `orden`. Se borra con el turno (`Cascade`); un servicio usado en turnos no se borra (`Restrict`).

**Bloqueo.** Días u horas sin atención (`FERIADO`, `MANTENIMIENTO`, `OTRO`). Sin horas = día completo.

**Notificacion.** Cada correo: `tipo` (`CONFIRMADO`, `REPROGRAMADO`, `CANCELADO`, `A_REPROGRAMAR`, `RECORDATORIO`, `RECUPERACION`),
destinatario, asunto, cuerpo, `resultado` (`PENDIENTE`, `ENVIADO`, `ERROR`, `OMITIDO`), intentos y próximo reintento.

### Módulo 4 · Servicios, historial y stock

**Servicio.** `nombre` (único), `tipo` (`SERVICIO` o `COMBO`), `duracionMin`, `activo` y `esLavado` (un turno admite un solo lavado, también contando el que trae un combo).

**PrecioServicio.** Historial de precios; el vigente es el de mayor `vigenteDesde` que ya empezó (CU-SER-04).

**ComboServicio.** Servicios que forman un combo (al menos 2).

**ServicioInsumo.** Receta: insumos y cantidades habituales de un servicio (sugerencia en CU-SER-01).

**DetalleServicio.** Servicio realizado (CU-SER-01): fecha, km, total, empleado, turno opcional y el próximo service calculado.
**DetalleServicioItem** guarda los servicios hechos con su precio y **DetalleInsumo** los insumos usados.

**Insumo.** `nombre` + `marca` (únicos juntos), `unidad` (`L`, `KG` o `UNIDAD`; las unidades solo admiten cantidades enteras),
`stockActual`, `umbralMinimo` e intervalos `intervaloKm` / `intervaloMeses` (aceites y filtros).

**MovimientoStock.** Ingresos, egresos (por servicio realizado) y ajustes, con el stock resultante.

### Módulo 5 · Configuración

**Configuracion.** Datos del local, `capacidad`, `intervaloMin`, `anticipacionMaxDias` y `anticipacionMinCancelHoras` (RN-02).
Los parámetros de seguridad (RN-05 y RN-07) no están acá: son constantes del código (`config/negocio.ts`).

**HorarioAtencion.** Apertura y cierre de cada día de la semana, o cerrado.

## Próximo service (CU-SER-01)

Al registrar un servicio realizado se toman los insumos usados que tienen intervalo (por ejemplo, el filtro de aceite
"cada 10.000 km / 6 meses") y se usa el menor: `kmProximoService = km actual + intervaloKm` y
`fechaProximoService = fecha + intervaloMeses`. Si ningún insumo usado tiene intervalo, el próximo service del
vehículo no cambia. No depende del turno: solo del registro del servicio realizado.
