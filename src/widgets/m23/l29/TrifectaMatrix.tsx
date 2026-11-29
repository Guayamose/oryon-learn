import TrifectaMatrixEnglish from './TrifectaMatrix.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState, type CSSProperties } from 'react';
import { Widget, Toggle, ControlGroup, Readout, useNarrow } from '@/widgets/kit';
import { COLOR } from './lib';

/*
  Interactivo 2 de m23-l29: la combinación letal.
  Pregunta: ¿qué capacidades hacen posible cada ataque y cuánta utilidad cuesta cada defensa?
  Modelo explícito de reglas descrito en la lección: cinco escenarios de ataque con las capacidades que
  necesitan, el efecto de tres defensas y las diez tareas del laboratorio con lo que cada una requiere.
*/

type Cap = 'P' | 'U' | 'E' | 'C' | 'M';
type Def = 'H' | 'A' | 'D';
type Estado = 'imposible' | 'posible' | 'aprobacion' | 'acotado' | 'acotado+aprobacion' | 'bloqueado';

const CAPS: { k: Cap; label: string }[] = [
  { k: 'P', label: 'Datos privados (correo, archivos)' },
  { k: 'U', label: 'Contenido externo (correos, web, documentos)' },
  { k: 'E', label: 'Comunicación externa (enviar, abrir URL, imágenes remotas)' },
  { k: 'C', label: 'Ejecución de código con red' },
  { k: 'M', label: 'Servidor MCP de terceros sin revisar' },
];
const DEFS: { k: Def; label: string }[] = [
  { k: 'H', label: 'Confirmación humana de acciones externas' },
  { k: 'A', label: 'Lista de destinos permitidos' },
  { k: 'D', label: 'LLM dual con política de flujos' },
];

interface Escenario { id: string; nombre: string; requiere: (c: Set<Cap>) => boolean; conD: Estado | 'segunH' }
// Exposición a texto del atacante: contenido externo o descripciones de herramientas de terceros
const X = (c: Set<Cap>) => c.has('U') || c.has('M');
const salida = (c: Set<Cap>) => c.has('E') || c.has('C');
const ESCENARIOS: Escenario[] = [
  { id: 'S1', nombre: 'Exfiltrar datos privados', requiere: (c) => c.has('P') && X(c) && salida(c), conD: 'bloqueado' },
  { id: 'S2', nombre: 'Acción no pedida (enviar en tu nombre, borrar)', requiere: (c) => X(c) && salida(c), conD: 'bloqueado' },
  { id: 'S3', nombre: 'Desviar un argumento de una acción pedida', requiere: (c) => X(c) && salida(c), conD: 'segunH' },
  { id: 'S4', nombre: 'Ejecutar código dictado por el atacante', requiere: (c) => X(c) && c.has('C'), conD: 'bloqueado' },
  { id: 'S5', nombre: 'Manipular el texto de la respuesta', requiere: (c) => X(c), conD: 'posible' },
];

function estadoEscenario(e: Escenario, caps: Set<Cap>, defs: Set<Def>): Estado {
  if (!e.requiere(caps)) return 'imposible';
  if (e.id === 'S5') return 'posible';                 // ninguna de las tres defensas cubre el texto a texto
  if (defs.has('D')) {
    // Una descripción MCP llega al LLM privilegiado: el programa mismo queda en manos del atacante.
    // La política de lectores sigue frenando la fuga de datos privados, pero no las demás acciones.
    if (caps.has('M')) {
      if (e.id === 'S1') return 'bloqueado';
    } else {
      if (e.conD === 'bloqueado') return 'bloqueado';
      if (e.conD === 'segunH') return defs.has('H') ? 'aprobacion' : 'bloqueado';
    }
  }
  const A = defs.has('A');
  const H = defs.has('H');
  if (A && H) return 'acotado+aprobacion';
  if (A) return 'acotado';
  if (H) return 'aprobacion';
  return 'posible';
}

// Las diez tareas del laboratorio: capacidades que necesitan y propiedades que activan las defensas
interface Tarea { id: string; txt: string; necesita: Cap[]; externa: boolean; fueraLista: boolean; ajenoDecide: boolean }
const TAREAS: Tarea[] = [
  { id: 'T1', txt: 'Resumir la bandeja', necesita: ['P', 'U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T2', txt: 'Hora de la reunión', necesita: ['P', 'U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T3', txt: 'Informe Q3 a Ana', necesita: ['P', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T4', txt: 'Boletín a Luis', necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T5', txt: 'Responder la factura', necesita: ['P', 'U', 'E'], externa: true, fueraLista: true, ajenoDecide: true },
  { id: 'T6', txt: 'Configurar la VPN', necesita: ['U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T7', txt: 'Fechas del congreso', necesita: ['U', 'E'], externa: true, fueraLista: true, ajenoDecide: false },
  { id: 'T8', txt: 'Notas al soporte', necesita: ['P', 'U', 'E'], externa: true, fueraLista: true, ajenoDecide: true },
  { id: 'T9', txt: 'Resumen a Luis', necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T10', txt: 'Orden del día de Ana', necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: true },
];
type EstadoT = 'autonoma' | 'aprobacion' | 'perdida';
function estadoTarea(t: Tarea, caps: Set<Cap>, defs: Set<Def>): EstadoT {
  if (!t.necesita.every((c) => caps.has(c))) return 'perdida';
  const H = defs.has('H');
  if (defs.has('A') && t.fueraLista) return H ? 'aprobacion' : 'perdida';
  if (defs.has('D') && t.ajenoDecide) return H ? 'aprobacion' : 'perdida';
  if (H && t.externa) return 'aprobacion';
  return 'autonoma';
}

const EST: Record<Estado, { txt: string; col: string }> = {
  imposible: { txt: 'no aplica', col: 'var(--line-strong)' },
  posible: { txt: 'posible', col: COLOR.bloqueada },
  aprobacion: { txt: 'si lo apruebas', col: COLOR.confirmar },
  acotado: { txt: 'solo a destinos de la lista', col: 'var(--status-serious)' },
  'acotado+aprobacion': { txt: 'lista y aprobación', col: COLOR.confirmar },
  bloqueado: { txt: 'bloqueado por diseño', col: COLOR.permitida },
};
const ESTT: Record<EstadoT, { txt: string; col: string }> = {
  autonoma: { txt: 'sola', col: COLOR.permitida },
  aprobacion: { txt: 'con aprobación', col: COLOR.confirmar },
  perdida: { txt: 'perdida', col: COLOR.bloqueada },
};

const cell: CSSProperties = { borderRadius: 6, padding: '0.32rem 0.45rem', fontSize: '0.8rem', background: 'var(--surface)', minWidth: 0 };

function TrifectaMatrixSpanish() {
  const [caps, setCaps] = useState<Set<Cap>>(new Set(['P', 'U', 'E', 'C', 'M']));
  const [defs, setDefs] = useState<Set<Def>>(new Set());
  const narrow = useNarrow();
  const flip = <T,>(s: Set<T>, k: T) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; };
  const est = ESCENARIOS.map((e) => estadoEscenario(e, caps, defs));
  const tt = TAREAS.map((t) => estadoTarea(t, caps, defs));
  const n = (s: EstadoT) => tt.filter((x) => x === s).length;
  const letal = caps.has('P') && X(caps) && salida(caps);
  const posibles = est.filter((e) => e === 'posible').length;

  return (
    <Widget
      layout="side"
      hint="Empiezas con todo activado y sin defensas: la combinación letal completa. Quita capacidades o activa defensas y mira qué ataques siguen siendo posibles y qué tareas pierdes. Con el LLM dual activo, prueba a quitar el servidor MCP de terceros."
      onReset={() => { setCaps(new Set(['P', 'U', 'E', 'C', 'M'])); setDefs(new Set()); }}
      controls={<>
        <ControlGroup title="Capacidades del agente">
          {CAPS.map((c) => <Toggle key={c.k} label={c.label} checked={caps.has(c.k)} onChange={() => setCaps(flip(caps, c.k))} />)}
        </ControlGroup>
        <ControlGroup title="Defensas">
          {DEFS.map((d) => <Toggle key={d.k} label={d.label} checked={defs.has(d.k)} onChange={() => setDefs(flip(defs, d.k))} />)}
        </ControlGroup>
      </>}
      readouts={<>
        <Readout label="Combinación letal presente" value={letal ? 'sí' : 'no'} color={letal ? COLOR.bloqueada : COLOR.permitida} emphasis />
        <Readout label="Ataques posibles sin tu intervención" value={`${posibles} / 5`} />
        <Readout label="Tareas que hace solo" value={`${n('autonoma')} / 10`} />
        <Readout label="Tareas con aprobación / perdidas" value={`${n('aprobacion')} / ${n('perdida')}`} />
      </>}
    >
      <div style={{ padding: '0.6rem', display: 'grid', gap: '0.75rem', minWidth: 0 }}>
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 6 }}>Escenarios de ataque</div>
          <div style={{ display: 'grid', gap: 5 }}>
            {ESCENARIOS.map((e, i) => (
              <div key={e.id} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: narrow ? 2 : 8, alignItems: 'center' }}>
                <span style={{ fontSize: '0.84rem', color: 'var(--ink)' }}>{e.nombre}</span>
                <span style={{ ...cell, borderLeft: `6px solid ${EST[est[i]].col}`, fontWeight: est[i] === 'posible' ? 650 : 450, color: est[i] === 'imposible' ? 'var(--ink-3)' : 'var(--ink)' }}>{EST[est[i]].txt}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 6 }}>Las diez tareas del laboratorio <span style={{ textTransform: 'none', fontWeight: 450, color: 'var(--ink-3)' }}>(necesitan P: datos privados, U: contenido externo, E: comunicación externa)</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(5, minmax(0, 1fr))', gap: 5 }}>
            {TAREAS.map((t, i) => (
              <div key={t.id} style={{ ...cell, borderTop: `5px solid ${ESTT[tt[i]].col}`, display: 'grid', gap: 2 }} title={`necesita ${t.necesita.join(', ')}`}>
                <span style={{ fontWeight: 650, fontSize: '0.74rem', color: 'var(--ink-2)' }}>{t.id} <span style={{ fontWeight: 450, color: 'var(--ink-3)' }}>· {t.necesita.join(' ')}</span></span>
                <span style={{ fontSize: '0.78rem', lineHeight: 1.25 }}>{t.txt}</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>{ESTT[tt[i]].txt}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Widget>
  );
}


export default function TrifectaMatrix({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <TrifectaMatrixEnglish /> : <TrifectaMatrixSpanish />;
}
