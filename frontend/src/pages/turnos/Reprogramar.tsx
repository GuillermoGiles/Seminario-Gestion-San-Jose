import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert } from 'react-bootstrap';
import { FiRefreshCw } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { SelectorFranja, type FranjaElegida } from '../../components/SelectorFranja';
import { BotonCarga, EstadoTurnoBadge } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch } from '../../services/api';
import { datosDeError, diaYFecha, mensajeDeError, nombresServicios } from '../../utils/formato';
import type { Turno } from '../../types';

/** CU-AGE-04 Reprogramar Turno: mismo turno, nueva fecha y hora. */
export function Reprogramar() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { tieneRol } = useAuth();
  const { data: t, loading, error } = useFetch<Turno>(`/turnos/${id}`);
  const [franja, setFranja] = useState<FranjaElegida | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [clave, setClave] = useState(0);

  if (loading) return <Cargando />;
  if (error || !t) return <div className="page"><ErrorCarga mensaje={error ?? 'Turno no encontrado'} /></div>;

  const confirmar = async () => {
    if (!franja) return setErrorEnvio('Elegí el nuevo día y horario');
    setErrorEnvio(null);
    setEnviando(true);
    try {
      await apiFetch(`/turnos/${t.id}/reprogramar`, { method: 'POST', body: JSON.stringify(franja) });
      navigate(`/turnos/${t.id}/comprobante`, { replace: true, state: { aviso: 'Turno reprogramado. Enviamos el nuevo comprobante por correo.' } });
    } catch (err) {
      if (datosDeError(err)?.codigo === 'HORARIO_NO_DISPONIBLE') {
        setFranja(null);
        setClave((n) => n + 1);
      }
      setErrorEnvio(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow={tieneRol('CLIENTE') ? 'MIS TURNOS' : 'TURNOS'}
        titulo={`Reprogramar turno #${t.id}`}
        texto={<>{nombresServicios(t.servicios)} · {t.vehiculo.patente} · actual: <span className="text-capitalize">{diaYFecha(t.fecha)}</span> {t.hora} hs <EstadoTurnoBadge estado={t.estado} /></>}
      />
      {!t.puedeReprogramar && (
        <Alert variant="warning">
          {t.fueraDePlazo ? 'Faltan menos horas que el mínimo permitido. Comunicate con el local para reprogramarlo.' : 'Este turno ya no se puede reprogramar.'}
        </Alert>
      )}
      {errorEnvio && <Alert variant="danger" dismissible onClose={() => setErrorEnvio(null)}>{errorEnvio}</Alert>}
      {t.puedeReprogramar && (
        <>
          <div className="card-sgi mb-3">
            <div className="card-sgi-body">
              <SelectorFranja key={clave} servicioIds={t.servicios.map((s) => s.servicioId)} valor={franja} onChange={setFranja} actual={{ fecha: t.fecha, hora: t.hora }} />
            </div>
          </div>
          <div className="resumen-turno">
            <div>
              <small>NUEVO HORARIO</small>
              <h4>{franja ? <><span className="text-capitalize">{diaYFecha(franja.fecha)}</span> · {franja.hora} hs</> : 'Elegí día y horario'}</h4>
              <small>Se mantiene el número de turno y el precio pactado.</small>
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn-sgi-ghost" onClick={() => navigate(-1)}>Volver</button>
              <BotonCarga type="button" cargando={enviando} onClick={confirmar}><FiRefreshCw /> Confirmar cambio</BotonCarga>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
