import { FiMoon, FiSun } from 'react-icons/fi';
import { useTema } from '../hooks/useTema';

/** Alterna entre tema claro y oscuro. */
export function BotonTema({ className = '' }: { className?: string }) {
  const { tema, alternar } = useTema();
  const oscuro = tema === 'oscuro';
  const texto = oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  return (
    <button type="button" className={`btn-tema ${className}`} onClick={alternar} aria-label={texto} title={texto} aria-pressed={oscuro}>
      {oscuro ? <FiSun aria-hidden /> : <FiMoon aria-hidden />}
    </button>
  );
}
