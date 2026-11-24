import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Grilla } from './Grilla';

// RN-08: grillas con 10 filas por página, orden por columna y mensaje "Sin resultados"
interface Fila { id: number; nombre: string }
const filas: Fila[] = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, nombre: `Cliente ${String(23 - i).padStart(2, '0')}` }));

function grilla(datos: Fila[] = filas) {
  return render(
    <Grilla
      titulo="Prueba"
      filas={datos}
      clave={(f) => f.id}
      columnas={[
        { titulo: 'N.º', celda: (f) => f.id, orden: (f) => f.id },
        { titulo: 'Nombre', celda: (f) => f.nombre, orden: (f) => f.nombre },
      ]}
    />,
  );
}

const filasVisibles = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row');

describe('Grilla (RN-08)', () => {
  it('muestra 10 filas por página e informa el total', () => {
    grilla();
    expect(filasVisibles()).toHaveLength(10);
    expect(screen.getByText('1–10 de 23')).toBeInTheDocument();
  });

  it('pagina hacia adelante y atrás', () => {
    grilla();
    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('11–20 de 23')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(filasVisibles()).toHaveLength(3);
    fireEvent.click(screen.getByLabelText('Página anterior'));
    expect(screen.getByText('11–20 de 23')).toBeInTheDocument();
  });

  it('ordena al hacer clic en el encabezado (asc y desc)', () => {
    grilla();
    fireEvent.click(screen.getByRole('button', { name: /Nombre/ }));
    expect(filasVisibles()[0]).toHaveTextContent('Cliente 01');
    fireEvent.click(screen.getByRole('button', { name: /Nombre/ }));
    expect(filasVisibles()[0]).toHaveTextContent('Cliente 23');
  });

  it('muestra "Sin resultados" cuando no hay filas', () => {
    grilla([]);
    expect(screen.getByText('Sin resultados')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
