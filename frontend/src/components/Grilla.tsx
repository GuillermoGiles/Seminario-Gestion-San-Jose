import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiChevronUp } from 'react-icons/fi';

export interface Columna<T> {
  titulo: string;
  /** Contenido de la celda. */
  celda: (fila: T) => ReactNode;
  /** Valor para ordenar al hacer clic en el encabezado (sin él, la columna no ordena). */
  orden?: (fila: T) => string | number | null;
  className?: string;
  /** Se oculta en pantallas chicas (ej. el ID). */
  ocultarMovil?: boolean;
}

interface Props<T> {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T) => string | number;
  /** RN-08: 10 filas por página (el reporte de turnos usa 20). */
  porPagina?: number;
  /** Índice de la columna y sentido del orden por defecto. */
  ordenInicial?: { columna: number; sentido: 'asc' | 'desc' };
  vacio?: ReactNode;
  claseFila?: (fila: T) => string | undefined;
  /** Contenido que se despliega debajo de la fila al hacer clic en ella. */
  expandir?: (fila: T) => ReactNode;
  pie?: ReactNode;
  titulo?: string;
}

/**
 * Grilla común (RN-08): paginación de 10 filas, ordenamiento por columna al hacer clic
 * en el encabezado y mensaje "Sin resultados" cuando está vacía. Las fechas se muestran
 * en dd/mm/aaaa desde cada columna (utils/formato).
 */
export function Grilla<T>({ columnas, filas, clave, porPagina = 10, ordenInicial, vacio = 'Sin resultados', claseFila, expandir, pie, titulo }: Props<T>) {
  const [orden, setOrden] = useState(ordenInicial ?? null);
  const [pagina, setPagina] = useState(1);
  const [abierta, setAbierta] = useState<string | number | null>(null);

  const ordenadas = useMemo(() => {
    if (!orden || !columnas[orden.columna]?.orden) return filas;
    const valor = columnas[orden.columna].orden!;
    const signo = orden.sentido === 'asc' ? 1 : -1;
    return [...filas].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * signo;
      return String(va).localeCompare(String(vb), 'es', { numeric: true }) * signo;
    });
  }, [filas, orden, columnas]);

  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / porPagina));
  const actual = Math.min(pagina, totalPaginas);
  const visibles = ordenadas.slice((actual - 1) * porPagina, actual * porPagina);

  const ordenarPor = (i: number) => {
    if (!columnas[i].orden) return;
    setOrden((o) => (o?.columna === i ? { columna: i, sentido: o.sentido === 'asc' ? 'desc' : 'asc' } : { columna: i, sentido: 'asc' }));
    setPagina(1);
  };

  return (
    <div>
      <div className="table-responsive">
        <table className="table-sgi" aria-label={titulo}>
          <thead>
            <tr>
              {columnas.map((c, i) => {
                const activa = orden?.columna === i;
                return (
                  <th
                    key={c.titulo + i}
                    className={`${c.className ?? ''} ${c.ocultarMovil ? 'd-none d-md-table-cell' : ''}`}
                    aria-sort={activa ? (orden!.sentido === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.orden ? (
                      <button type="button" className="th-orden" onClick={() => ordenarPor(i)} title={`Ordenar por ${c.titulo.toLowerCase()}`}>
                        {c.titulo}
                        {activa ? orden!.sentido === 'asc' ? <FiChevronUp aria-hidden /> : <FiChevronDown aria-hidden /> : <span className="th-orden-hint" aria-hidden>↕</span>}
                      </button>
                    ) : (
                      c.titulo
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 ? (
              <tr>
                <td colSpan={columnas.length} className="text-center text-muted py-4">{vacio}</td>
              </tr>
            ) : (
              visibles.map((f) => {
                const k = clave(f);
                return (
                  <Fragment key={k}>
                    <tr
                      className={`${claseFila?.(f) ?? ''} ${expandir ? 'fila-expandible' : ''}`}
                      onClick={expandir ? () => setAbierta((a) => (a === k ? null : k)) : undefined}
                    >
                      {columnas.map((c, i) => (
                        <td key={i} className={`${c.className ?? ''} ${c.ocultarMovil ? 'd-none d-md-table-cell' : ''}`}>{c.celda(f)}</td>
                      ))}
                    </tr>
                    {expandir && abierta === k && (
                      <tr className="fila-detalle">
                        <td colSpan={columnas.length}>{expandir(f)}</td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
          {pie && visibles.length > 0 && <tfoot>{pie}</tfoot>}
        </table>
      </div>
      {ordenadas.length > porPagina && (
        <nav className="paginacion" aria-label="Paginación">
          <span className="text-muted small">
            {(actual - 1) * porPagina + 1}–{Math.min(actual * porPagina, ordenadas.length)} de {ordenadas.length}
          </span>
          <div className="d-flex gap-1">
            <button type="button" className="btn-sm-sgi" onClick={() => setPagina(actual - 1)} disabled={actual === 1} aria-label="Página anterior">
              <FiChevronLeft />
            </button>
            <span className="px-2 small align-self-center">Página {actual} de {totalPaginas}</span>
            <button type="button" className="btn-sm-sgi" onClick={() => setPagina(actual + 1)} disabled={actual === totalPaginas} aria-label="Página siguiente">
              <FiChevronRight />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
