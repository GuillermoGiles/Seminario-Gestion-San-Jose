import { Container } from 'react-bootstrap';

export function Footer() {
  return (
    <footer className="border-top py-4 mt-auto no-imprimir" style={{ background: 'var(--surface)' }}>
      <Container className="d-flex flex-column flex-md-row justify-content-between gap-2 small text-muted">
        <span>Lavadero y Lubricentro San José</span>
        <span>Sistema de Gestión Integral · Seminario Integrador · UTN FRLP · Grupo 10</span>
      </Container>
    </footer>
  );
}
