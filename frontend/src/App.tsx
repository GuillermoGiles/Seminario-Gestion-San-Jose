import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { PrivateRoute } from './components/PrivateRoute';
import { AuthProvider } from './context/AuthContext';
import { Home } from './pages/Home';
import { NoEncontrada, SinPermiso } from './pages/Errores';
// M1 Autenticación y usuarios
import { Login } from './pages/auth/Login';
import { Registro } from './pages/auth/Registro';
import { Recuperar } from './pages/auth/Recuperar';
import { Restablecer } from './pages/auth/Restablecer';
import { CambiarPassword } from './pages/auth/CambiarPassword';
import { Usuarios } from './pages/admin/Usuarios';
// M2 Clientes y vehículos
import { Clientes } from './pages/clientes/Clientes';
import { ClienteForm } from './pages/clientes/ClienteForm';
import { ClienteDetalle } from './pages/clientes/ClienteDetalle';
import { Vehiculos } from './pages/vehiculos/Vehiculos';
import { VehiculoForm } from './pages/vehiculos/VehiculoForm';
import { FichaVehiculo } from './pages/vehiculos/FichaVehiculo';
import { Historial } from './pages/vehiculos/Historial';
// M3 Agenda y turnos
import { Agenda } from './pages/turnos/Agenda';
import { Turnos } from './pages/turnos/Turnos';
import { NuevoTurno } from './pages/turnos/NuevoTurno';
import { TurnoDetalle } from './pages/turnos/TurnoDetalle';
import { Reprogramar } from './pages/turnos/Reprogramar';
import { Comprobante } from './pages/turnos/Comprobante';
import { Notificaciones } from './pages/admin/Notificaciones';
// M4 Servicios y stock
import { RegistrarServicio } from './pages/servicios/RegistrarServicio';
import { Stock } from './pages/servicios/Stock';
import { Catalogo } from './pages/servicios/Catalogo';
import { ServicioForm } from './pages/servicios/ServicioForm';
import { Precios } from './pages/servicios/Precios';
// M5 Reportes y configuración
import { Panel } from './pages/reportes/Panel';
import { ReporteTurnos } from './pages/reportes/ReporteTurnos';
import { Ocupacion } from './pages/reportes/Ocupacion';
import { ReporteStock } from './pages/reportes/ReporteStock';
import { Configuracion } from './pages/admin/Configuracion';
// Portal del cliente
import { MiCuenta } from './pages/cliente/MiCuenta';

/** Las barreras replican la matriz de permisos por rol (RN-01); la API valida igual con 401/403. */
function App() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          {/* Públicas */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Registro />} />
          <Route path="/recuperar" element={<Recuperar />} />
          <Route path="/restablecer" element={<Restablecer />} />
          <Route path="/sin-permiso" element={<SinPermiso />} />

          {/* Cualquier usuario autenticado */}
          <Route element={<PrivateRoute />}>
            <Route path="/cambiar-password" element={<CambiarPassword />} />
            <Route path="/vehiculos/:id" element={<FichaVehiculo />} />
            <Route path="/vehiculos/:id/historial" element={<Historial />} />
            <Route path="/turnos/:id" element={<TurnoDetalle />} />
            <Route path="/turnos/:id/comprobante" element={<Comprobante />} />
          </Route>

          {/* Cliente */}
          <Route element={<PrivateRoute rol="CLIENTE" />}>
            <Route path="/mi-cuenta" element={<MiCuenta />} />
            <Route path="/mis-datos" element={<ClienteForm />} />
            <Route path="/mis-vehiculos" element={<Vehiculos />} />
            <Route path="/mis-turnos" element={<Turnos />} />
            <Route path="/reservar" element={<NuevoTurno modo="cliente" />} />
          </Route>

          {/* Cliente y Administrador */}
          <Route element={<PrivateRoute rol={['CLIENTE', 'ADMIN']} />}>
            <Route path="/vehiculos/:id/editar" element={<VehiculoForm />} />
          </Route>

          {/* Todos los roles: alta de vehículo y reprogramación (el personal, a pedido del cliente) */}
          <Route element={<PrivateRoute rol={['CLIENTE', 'EMPLEADO', 'ADMIN']} />}>
            <Route path="/vehiculos/nuevo" element={<VehiculoForm />} />
            <Route path="/turnos/:id/reprogramar" element={<Reprogramar />} />
          </Route>

          {/* Personal: Empleado y Administrador */}
          <Route element={<PrivateRoute rol={['EMPLEADO', 'ADMIN']} />}>
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/turnos" element={<Turnos />} />
            <Route path="/clientes" element={<Clientes />} />
            <Route path="/clientes/:id" element={<ClienteDetalle />} />
            <Route path="/vehiculos" element={<Vehiculos />} />
            <Route path="/servicios-realizados/nuevo" element={<RegistrarServicio />} />
            <Route path="/stock" element={<Stock />} />
            {/* CU-AGE-07: el empleado también agenda turnos telefónicos o presenciales */}
            <Route path="/turnos/asignar" element={<NuevoTurno modo="admin" />} />
            <Route path="/clientes/nuevo" element={<ClienteForm />} />
          </Route>

          {/* Administrador */}
          <Route element={<PrivateRoute rol="ADMIN" />}>
            <Route path="/panel" element={<Panel />} />
            <Route path="/clientes/:id/editar" element={<ClienteForm />} />
            <Route path="/catalogo" element={<Catalogo />} />
            <Route path="/catalogo/nuevo" element={<ServicioForm />} />
            <Route path="/catalogo/:id/editar" element={<ServicioForm />} />
            <Route path="/precios" element={<Precios />} />
            <Route path="/reportes/turnos" element={<ReporteTurnos />} />
            <Route path="/reportes/ocupacion" element={<Ocupacion />} />
            <Route path="/reportes/stock" element={<ReporteStock />} />
            <Route path="/usuarios" element={<Usuarios />} />
            <Route path="/notificaciones" element={<Notificaciones />} />
            <Route path="/configuracion" element={<Configuracion />} />
          </Route>

          <Route path="*" element={<NoEncontrada />} />
        </Routes>
      </Layout>
    </AuthProvider>
  );
}

export default App;
