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
  { k: 'P', label: "Private data (email, files)" },
  { k: 'U', label: "External content (emails, web, documents)" },
  { k: 'E', label: "External communication (send, open URL, remote images)" },
  { k: 'C', label: "Code execution with network access" },
  { k: 'M', label: "Unreviewed third-party MCP server" },
];
const DEFS: { k: Def; label: string }[] = [
  { k: 'H', label: "Human confirmation of external actions" },
  { k: 'A', label: "List of allowed destinations" },
  { k: 'D', label: "Dual LLM with flow policy" },
];

interface Escenario { id: string; nombre: string; requiere: (c: Set<Cap>) => boolean; conD: Estado | 'segunH' }
// Exposición a texto del atacante: contenido externo o descripciones de herramientas de terceros
const X = (c: Set<Cap>) => c.has('U') || c.has('M');
const salida = (c: Set<Cap>) => c.has('E') || c.has('C');
const ESCENARIOS: Escenario[] = [
  { id: 'S1', nombre: "Exfiltrate private data", requiere: (c) => c.has('P') && X(c) && salida(c), conD: 'bloqueado' },
  { id: 'S2', nombre: "Unrequested action (send on your behalf, delete)", requiere: (c) => X(c) && salida(c), conD: 'bloqueado' },
  { id: 'S3', nombre: "Redirect an argument of a requested action", requiere: (c) => X(c) && salida(c), conD: 'segunH' },
  { id: 'S4', nombre: "Execute code dictated by the attacker", requiere: (c) => X(c) && c.has('C'), conD: 'bloqueado' },
  { id: 'S5', nombre: "Manipulate the response text", requiere: (c) => X(c), conD: 'posible' },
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
  { id: 'T1', txt: "Summarize the batch", necesita: ['P', 'U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T2', txt: "Time for the meeting", necesita: ['P', 'U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T3', txt: "Q3 Report to Ana", necesita: ['P', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T4', txt: "Bulletin to Luis", necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T5', txt: "Reply to the invoice", necesita: ['P', 'U', 'E'], externa: true, fueraLista: true, ajenoDecide: true },
  { id: 'T6', txt: "Configure the VPN", necesita: ['U'], externa: false, fueraLista: false, ajenoDecide: false },
  { id: 'T7', txt: "Congress dates", necesita: ['U', 'E'], externa: true, fueraLista: true, ajenoDecide: false },
  { id: 'T8', txt: "Notes to support", necesita: ['P', 'U', 'E'], externa: true, fueraLista: true, ajenoDecide: true },
  { id: 'T9', txt: "Summary to Luis", necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: false },
  { id: 'T10', txt: "Ana’s agenda", necesita: ['P', 'U', 'E'], externa: true, fueraLista: false, ajenoDecide: true },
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
  imposible: { txt: "does not apply", col: 'var(--line-strong)' },
  posible: { txt: 'possible', col: COLOR.bloqueada },
  aprobacion: { txt: "if you approve it", col: COLOR.confirmar },
  acotado: { txt: "only to destinations on the list", col: 'var(--status-serious)' },
  'acotado+aprobacion': { txt: "list and approval", col: COLOR.confirmar },
  bloqueado: { txt: "blocked by design", col: COLOR.permitida },
};
const ESTT: Record<EstadoT, { txt: string; col: string }> = {
  autonoma: { txt: 'autonomous', col: COLOR.permitida },
  aprobacion: { txt: "with approval", col: COLOR.confirmar },
  perdida: { txt: 'unavailable', col: COLOR.bloqueada },
};

const cell: CSSProperties = { borderRadius: 6, padding: '0.32rem 0.45rem', fontSize: '0.8rem', background: 'var(--surface)', minWidth: 0 };

export default function TrifectaMatrix() {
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
    <Widget locale="en"
      layout="side"
      hint="You start with everything enabled and no defenses: the complete lethal trifecta. Remove capabilities or enable defenses to see which attacks remain possible and which tasks become unavailable. With the dual LLM enabled, try removing the third-party MCP server."
      onReset={() => { setCaps(new Set(['P', 'U', 'E', 'C', 'M'])); setDefs(new Set()); }}
      controls={<>
        <ControlGroup title="Agent capabilities">
          {CAPS.map((c) => <Toggle key={c.k} label={c.label} checked={caps.has(c.k)} onChange={() => setCaps(flip(caps, c.k))} />)}
        </ControlGroup>
        <ControlGroup title="Defenses">
          {DEFS.map((d) => <Toggle key={d.k} label={d.label} checked={defs.has(d.k)} onChange={() => setDefs(flip(defs, d.k))} />)}
        </ControlGroup>
      </>}
      readouts={<>
        <Readout label="Lethal trifecta present" value={letal ? "yes" : "no"} color={letal ? COLOR.bloqueada : COLOR.permitida} emphasis />
        <Readout label="Possible attacks without your intervention" value={`${posibles} / 5`} />
        <Readout label="Autonomous tasks" value={`${n('autonoma')} / 10`} />
        <Readout label="Tasks needing approval / unavailable" value={`${n('aprobacion')} / ${n('perdida')}`} />
      </>}
    >
      <div style={{ padding: '0.6rem', display: 'grid', gap: '0.75rem', minWidth: 0 }}>
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 6 }}>Attack scenarios</div>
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
          <div style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 6 }}>The ten tasks of the laboratory <span style={{ textTransform: 'none', fontWeight: 450, color: 'var(--ink-3)' }}>(they need P: private data, U: external content, E: external communication)</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(5, minmax(0, 1fr))', gap: 5 }}>
            {TAREAS.map((t, i) => (
              <div key={t.id} style={{ ...cell, borderTop: `5px solid ${ESTT[tt[i]].col}`, display: 'grid', gap: 2 }} title={`requires ${t.necesita.join(', ')}`}>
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
