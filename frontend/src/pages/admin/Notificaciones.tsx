import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Col, Form, Row } from 'react-bootstrap';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { Kpi, ResultadoNotificacion } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { fecha, fechaHora, TEXTO_NOTIFICACION } from '../../utils/formato';
import type { Notificacion } from '../../types';

interface Listado {
  smtpConfigurado: boolean;
  totales: { enviados: number; pendientes: number; errores: number; omitidos: number };
  notificaciones: Notificacion[];
}

/** CU-AGE-05 Enviar Notificación: registro de envíos, reintentos y errores (Administrador). */
export function Notificaciones() {
  const [resultado, setResultado] = useState('');
  const { data, loading, error } = useFetch<Listado>(`/agenda/notificaciones${resultado ? `?resultado=${resultado}` : ''}`);

  return (
    <div className="page">
      <EncabezadoPagina eyebrow="ADMINISTRACIÓN" titulo="Notificaciones" texto="Correos de confirmación, cambios, cancelaciones y recordatorios (últimos 200)." />
      {data && !data.smtpConfigurado && (
        <Alert variant="info">No hay servidor de correo configurado (SMTP): los envíos se simulan y quedan registrados como enviados.</Alert>
      )}
      {data && (
        <Row className="g-3 mb-3">
          <Col xs={6} md={3}><div className="card-sgi"><Kpi etiqueta="ENVIADOS" valor={data.totales.enviados} /></div></Col>
          <Col xs={6} md={3}><div className="card-sgi"><Kpi etiqueta="PENDIENTES" valor={data.totales.pendientes} nota="Se reintentan cada 5 min" /></div></Col>
          <Col xs={6} md={3}><div className="card-sgi"><Kpi etiqueta="CON ERROR" valor={data.totales.errores} nota="Tras 3 intentos" /></div></Col>
          <Col xs={6} md={3}><div className="card-sgi"><Kpi etiqueta="OMITIDOS" valor={data.totales.omitidos} nota="Cliente sin correo" /></div></Col>
        </Row>
      )}
      <div className="card-sgi">
        <div className="filtros">
          <div>
            <Form.Label htmlFor="n-resultado">Resultado</Form.Label>
            <Form.Select id="n-resultado" value={resultado} onChange={(e) => setResultado(e.target.value)}>
              <option value="">Todos</option>
              <option value="ENVIADO">Enviados</option>
              <option value="PENDIENTE">Pendientes</option>
              <option value="ERROR">Con error</option>
              <option value="OMITIDO">Omitidos</option>
            </Form.Select>
          </div>
        </div>
        {loading && !data ? <Cargando /> : error ? <ErrorCarga mensaje={error} /> : (
          <Grilla
            titulo="Notificaciones"
            filas={data?.notificaciones ?? []}
            clave={(n) => n.id}
            ordenInicial={{ columna: 0, sentido: 'desc' }}
            claseFila={(n) => (n.resultado === 'ERROR' ? 'fila-critica' : undefined)}
            columnas={[
              { titulo: 'Generada', celda: (n) => fechaHora(n.createdAt), orden: (n) => n.createdAt },
              { titulo: 'Tipo', celda: (n) => TEXTO_NOTIFICACION[n.tipo] ?? n.tipo, orden: (n) => n.tipo },
              { titulo: 'Destinatario', celda: (n) => n.destinatario ?? '—', ocultarMovil: true },
              { titulo: 'Turno', celda: (n) => (n.turno ? <Link to={`/turnos/${n.turno.id}`}>#{n.turno.id} · {fecha(n.turno.fecha)} {n.turno.hora}</Link> : '—') },
              { titulo: 'Resultado', celda: (n) => <ResultadoNotificacion resultado={n.resultado} />, orden: (n) => n.resultado },
              { titulo: 'Intentos', celda: (n) => n.intentos, orden: (n) => n.intentos, ocultarMovil: true },
              { titulo: 'Enviada', celda: (n) => fechaHora(n.fechaEnvio), ocultarMovil: true },
              { titulo: 'Observación', celda: (n) => n.observacion ?? '—', ocultarMovil: true },
            ]}
          />
        )}
      </div>
    </div>
  );
}
