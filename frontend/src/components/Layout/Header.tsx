import { Navbar, Nav, Container } from 'react-bootstrap';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FiLogOut } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import { Marca } from './Marca';
import { BotonTema } from '../BotonTema';
import { iniciales } from '../../utils/formato';

/** Barra superior de invitados y clientes. */
export function BarraSuperior() {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const salir = async () => {
    navigate('/', { replace: true });
    await logout();
  };
  const esCliente = usuario?.rol === 'CLIENTE';

  return (
    <Navbar expand="lg" className="navbar-sgi no-imprimir" collapseOnSelect>
      <Container>
        <Marca a={esCliente ? '/mi-cuenta' : '/'} />
        <div className="d-flex align-items-center gap-2 ms-auto ms-lg-0 order-lg-last ps-lg-3">
          <BotonTema />
          <Navbar.Toggle aria-controls="nav-principal" />
        </div>
        <Navbar.Collapse id="nav-principal" className="justify-content-end">
          <Nav className="align-items-lg-center gap-1">
            {esCliente ? (
              <>
                <Nav.Link as={NavLink} to="/mi-cuenta" end eventKey="inicio">Inicio</Nav.Link>
                <Nav.Link as={NavLink} to="/reservar" eventKey="reservar">Reservar turno</Nav.Link>
                <Nav.Link as={NavLink} to="/mis-turnos" eventKey="turnos">Mis turnos</Nav.Link>
                <Nav.Link as={NavLink} to="/mis-vehiculos" eventKey="vehiculos">Mis vehículos</Nav.Link>
                <Nav.Link as={NavLink} to="/mis-datos" eventKey="datos">Mis datos</Nav.Link>
                <div className="usuario-chip ms-lg-3 mt-2 mt-lg-0">
                  <Link to="/cambiar-password" className="avatar text-decoration-none" title="Cambiar contraseña">
                    {iniciales(usuario.nombre, usuario.apellido)}
                  </Link>
                  <button type="button" className="btn-sgi-ghost" onClick={salir}><FiLogOut /> Salir</button>
                </div>
              </>
            ) : usuario ? (
              <button type="button" className="btn-sgi-ghost" onClick={salir}><FiLogOut /> Salir</button>
            ) : (
              <>
                <Nav.Link as={NavLink} to="/login" eventKey="login">Ingresar</Nav.Link>
                <Link to="/registro" className="btn-sgi ms-lg-2">Crear cuenta</Link>
              </>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
