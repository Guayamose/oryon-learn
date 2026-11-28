import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, Legend, ControlGroup, VIZ, r2, useWidth } from '@/widgets/kit';
import { DefaultTheory, naiveInheritance, neg, type Default } from './lib';

/*
  Interactivo 3 de m10-l19: herencia con excepciones.
  Pregunta: ¿qué se concluye de una red de herencia con valores por defecto y excepciones, y por qué hace falta una
  semántica precisa?
  Datos: DefaultTheory (lib.ts) calcula las extensiones de Reiter por fuerza bruta (E es extensión si y solo si
  E = Γ(E)), igual que la celda de Python de la lección; naiveInheritance aplica las reglas en un orden fijo, como un
  sistema de marcos sin semántica. Las teorías son las de la figura; no hay datos externos.
*/

type SKey = 'aves' | 'servicios' | 'nixon';
type Mode = 'estricta' | 'defecto' | 'justif';
type Sem = 'reiter' | 'ingenua';

interface Node {
  id: string;
  label: string;
  short?: string;
  x: number;
  y: number;
}
interface Edge {
  from: string;
  to: string;
  kind: 'strict' | 'default';
  negative: boolean;
}
interface Scenario {
  label: string;
  nodes: Node[];
  inds: string[];
  atoms: { id: string; label: string }[];
  fixed: string[]; // hechos que siempre están
  toggles: { lit: string; label: string; on: boolean }[];
  hasMode: boolean;
  build: (mode: Mode, facts: string[]) => { W: string[][]; D: Default[]; edges: Edge[]; naive: { pre: string[]; concl: string }[][] };
  orders: [string, string];
}

const lit = (p: string, x: string) => `${p}(${x})`;

const SCEN: Record<SKey, Scenario> = {
  aves: {
    label: 'Aves y pingüinos',
    nodes: [
      { id: 'ave', label: 'Ave', x: 140, y: 34 },
      { id: 'pinguino', label: 'Pingüino', x: 140, y: 128 },
      { id: 'vuela', label: 'Vuela', x: 440, y: 80 },
    ],
    inds: ['tweety', 'pingu'],
    atoms: [
      { id: 'ave', label: 'ave' },
      { id: 'pinguino', label: 'pingüino' },
      { id: 'vuela', label: 'vuela' },
    ],
    fixed: ['ave(tweety)', 'ave(pingu)'],
    toggles: [
      { lit: 'pinguino(pingu)', label: 'pingu es un pingüino', on: true },
      { lit: 'pinguino(tweety)', label: 'tweety es un pingüino', on: false },
    ],
    hasMode: true,
    orders: ['general primero', 'específica primero'],
    build: (mode) => {
      const W: string[][] = [];
      const D: Default[] = [];
      for (const x of ['tweety', 'pingu']) {
        W.push([neg(lit('pinguino', x)), lit('ave', x)]);
        if (mode === 'estricta') W.push([neg(lit('pinguino', x)), neg(lit('vuela', x))]);
        else D.push({ id: `p${x}`, pre: [lit('pinguino', x)], just: [neg(lit('vuela', x))], concl: neg(lit('vuela', x)) });
        D.push({ id: `a${x}`, pre: [lit('ave', x)], just: mode === 'justif' ? [lit('vuela', x), neg(lit('pinguino', x))] : [lit('vuela', x)], concl: lit('vuela', x) });
      }
      const general = (x: string) => ({ pre: [lit('ave', x)], concl: lit('vuela', x) });
      const specific = (x: string) => ({ pre: [lit('pinguino', x)], concl: neg(lit('vuela', x)) });
      const isa = (x: string) => ({ pre: [lit('pinguino', x)], concl: lit('ave', x) });
      const xs = ['tweety', 'pingu'];
      return {
        W,
        D,
        edges: [
          { from: 'pinguino', to: 'ave', kind: 'strict', negative: false },
          { from: 'ave', to: 'vuela', kind: 'default', negative: false },
          { from: 'pinguino', to: 'vuela', kind: mode === 'estricta' ? 'strict' : 'default', negative: true },
        ],
        naive: [xs.flatMap((x) => [isa(x), general(x), specific(x)]), xs.flatMap((x) => [isa(x), specific(x), general(x)])],
      };
    },
  },
  servicios: {
    label: 'Servicios internos y expuestos',
    nodes: [
      { id: 'interno', label: 'Servicio interno', short: 'Interno', x: 150, y: 34 },
      { id: 'publicado', label: 'Interno con ingress público', short: 'Con ingress', x: 150, y: 128 },
      { id: 'expuesto', label: 'Accesible desde internet', short: 'Expuesto', x: 450, y: 80 },
    ],
    inds: ['nominas', 'grafana'],
    atoms: [
      { id: 'interno', label: 'interno' },
      { id: 'publicado', label: 'con ingress' },
      { id: 'expuesto', label: 'expuesto' },
    ],
    fixed: ['interno(nominas)', 'interno(grafana)'],
    toggles: [
      { lit: 'publicado(grafana)', label: 'grafana tiene un ingress público', on: true },
      { lit: 'publicado(nominas)', label: 'nominas tiene un ingress público', on: false },
    ],
    hasMode: true,
    orders: ['general primero', 'específica primero'],
    build: (mode) => {
      const W: string[][] = [];
      const D: Default[] = [];
      for (const x of ['nominas', 'grafana']) {
        W.push([neg(lit('publicado', x)), lit('interno', x)]);
        if (mode === 'estricta') W.push([neg(lit('publicado', x)), lit('expuesto', x)]);
        else D.push({ id: `p${x}`, pre: [lit('publicado', x)], just: [lit('expuesto', x)], concl: lit('expuesto', x) });
        D.push({ id: `i${x}`, pre: [lit('interno', x)], just: mode === 'justif' ? [neg(lit('expuesto', x)), neg(lit('publicado', x))] : [neg(lit('expuesto', x))], concl: neg(lit('expuesto', x)) });
      }
      const xs = ['nominas', 'grafana'];
      const general = (x: string) => ({ pre: [lit('interno', x)], concl: neg(lit('expuesto', x)) });
      const specific = (x: string) => ({ pre: [lit('publicado', x)], concl: lit('expuesto', x) });
      const isa = (x: string) => ({ pre: [lit('publicado', x)], concl: lit('interno', x) });
      return {
        W,
        D,
        edges: [
          { from: 'publicado', to: 'interno', kind: 'strict', negative: false },
          { from: 'interno', to: 'expuesto', kind: 'default', negative: true },
          { from: 'publicado', to: 'expuesto', kind: mode === 'estricta' ? 'strict' : 'default', negative: false },
        ],
        naive: [xs.flatMap((x) => [isa(x), general(x), specific(x)]), xs.flatMap((x) => [isa(x), specific(x), general(x)])],
      };
    },
  },
  nixon: {
    label: 'Diamante de Nixon',
    nodes: [
      { id: 'cuaquero', label: 'Cuáquero', x: 130, y: 34 },
      { id: 'republicano', label: 'Republicano', x: 130, y: 128 },
      { id: 'pacifista', label: 'Pacifista', x: 440, y: 80 },
    ],
    inds: ['nixon'],
    atoms: [
      { id: 'cuaquero', label: 'cuáquero' },
      { id: 'republicano', label: 'republicano' },
      { id: 'pacifista', label: 'pacifista' },
    ],
    fixed: [],
    toggles: [
      { lit: 'cuaquero(nixon)', label: 'nixon es cuáquero', on: true },
      { lit: 'republicano(nixon)', label: 'nixon es republicano', on: true },
    ],
    hasMode: false,
    orders: ['cuáquero primero', 'republicano primero'],
    build: () => {
      const q = { pre: ['cuaquero(nixon)'], concl: 'pacifista(nixon)' };
      const r = { pre: ['republicano(nixon)'], concl: '-pacifista(nixon)' };
      return {
        W: [],
        D: [
          { id: 'q', pre: q.pre, just: [q.concl], concl: q.concl },
          { id: 'r', pre: r.pre, just: [r.concl], concl: r.concl },
        ],
        edges: [
          { from: 'cuaquero', to: 'pacifista', kind: 'default', negative: false },
          { from: 'republicano', to: 'pacifista', kind: 'default', negative: true },
        ],
        naive: [
          [q, r],
          [r, q],
        ],
      };
    },
  },
};

const POS = VIZ(3);
const NEG = VIZ(8);
const STRICT = 'var(--ink-2)';

function status(th: DefaultTheory | null, models: number[] | null, set: Set<string> | null, l: string): 'T' | 'F' | '?' {
  if (set) return set.has(l) ? 'T' : set.has(neg(l)) ? 'F' : '?';
  if (!th || !models) return '?';
  if (th.entails(models, l)) return 'T';
  if (th.entails(models, neg(l))) return 'F';
  return '?';
}

function ListReadout({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 1, minWidth: 0 }}>
      <span style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)' }}>{label}</span>
      <span style={{ font: `${strong ? 700 : 500} 13px var(--font-mono)`, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  );
}

export default function DefaultInheritance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const sceneEn: Record<SKey, string> = { aves: 'Birds and penguins', servicios: 'Internal and exposed services', nixon: 'Nixon diamond' };
  const nodeEn: Record<string, string> = { ave: 'Bird', pinguino: 'Penguin', vuela: 'Flies', interno: 'Internal service', publicado: 'Public ingress', expuesto: 'Internet accessible', cuaquero: 'Quaker', republicano: 'Republican', pacifista: 'Pacifist' };
  const toggleEn: Record<string, string> = { 'pinguino(pingu)': 'pingu is a penguin', 'pinguino(tweety)': 'tweety is a penguin', 'publicado(grafana)': 'grafana has public ingress', 'publicado(nominas)': 'nominas has public ingress', 'cuaquero(nixon)': 'nixon is a Quaker', 'republicano(nixon)': 'nixon is a Republican' };
  const [sk, setSk] = useState<SKey>('aves');
  const [mode, setMode] = useState<Mode>('estricta');
  const [sem, setSem] = useState<Sem>('reiter');
  const [order, setOrder] = useState(0);
  const [ext, setExt] = useState(0);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(SCEN.aves.toggles.map((t) => [t.lit, t.on])));
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const sc = SCEN[sk];

  const pick = (k: SKey) => {
    setSk(k);
    setMode('estricta');
    setSem('reiter');
    setOrder(0);
    setExt(0);
    setOn(Object.fromEntries(SCEN[k].toggles.map((t) => [t.lit, t.on])));
  };

  const facts = useMemo(() => [...sc.fixed, ...sc.toggles.filter((t) => on[t.lit]).map((t) => t.lit)], [sc, on]);

  const computed = useMemo(() => {
    const b = sc.build(mode, facts);
    const th = new DefaultTheory([...b.W, ...facts.map((f) => [f])], b.D);
    const exts = th.extensions();
    // base sin los hechos que se pueden marcar: para ver qué se retira al añadirlos
    const th0 = new DefaultTheory([...b.W, ...sc.fixed.map((f) => [f])], b.D);
    const exts0 = th0.extensions();
    const naive = naiveInheritance(facts, b.naive[order]);
    return { b, th, exts, th0, exts0, naive };
  }, [sc, mode, facts, order]);

  const { b, th, exts, th0, exts0 } = computed;
  const e = Math.min(ext, Math.max(0, exts.length - 1));
  const lits = sc.inds.flatMap((x) => sc.atoms.map((a) => lit(a.id, x)));
  const allLits = lits.flatMap((l) => [l, neg(l)]);
  const skeptical = allLits.filter((l) => exts.length > 0 && exts.every((E) => th.entails(E.models, l)));
  const credulous = allLits.filter((l) => exts.some((E) => th.entails(E.models, l)));
  const skeptical0 = allLits.filter((l) => exts0.length > 0 && exts0.every((E) => th0.entails(E.models, l)));
  const retracted = skeptical0.filter((l) => !skeptical.includes(l));
  const naiveSet = new Set(computed.naive);
  const naiveBad = b.W.some((c) => c.every((l) => naiveSet.has(neg(l)))); // ¿viola una regla estricta?
  const pretty = (l: string) => { const s = l.replace(/^-/, '¬'); return en ? s.replace(/^(¬?)([^()]+)/, (_, prefix: string, name: string) => prefix + (nodeEn[name]?.toLowerCase() ?? name)) : s.replace('pinguino', 'pingüino').replace('cuaquero', 'cuáquero'); };
  const orderLabel = (i: number) => en ? (sk === 'nixon' ? ['Quaker first', 'Republican first'][i] : ['general first', 'specific first'][i]) : sc.orders[i];

  // dibujo de la red
  const narrow = width < 520;
  const VW = narrow ? 360 : 600;
  const VH = 166;
  const nodeW = (n: Node) => Math.max(84, n.label.length * 7.4 + 22);
  const disp: Node[] = sc.nodes.map((n) => ({ ...n, label: en ? nodeEn[n.id] : (narrow ? n.short ?? n.label : n.label), x: narrow ? (n.x < 300 ? 82 : 282) : n.x }));
  const byId = Object.fromEntries(disp.map((n) => [n.id, n]));
  const edgePath = (ed: Edge) => {
    const a = byId[ed.from];
    const c = byId[ed.to];
    const x1 = a.x + (c.x > a.x + 20 ? nodeW(a) / 2 : 0);
    const y1 = a.y + (Math.abs(c.x - a.x) < 20 ? (c.y < a.y ? -15 : 15) : 0);
    const x2 = c.x - (c.x > a.x + 20 ? nodeW(c) / 2 + 4 : 0);
    const y2 = c.y + (Math.abs(c.x - a.x) < 20 ? (c.y < a.y ? 17 : -17) : 0);
    return { x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2) };
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => pick('aves')}
      hint={en ? 'Select or clear facts and see which conclusions are withdrawn. Change the exception type and compare default logic with naive inheritance.' : 'Marca o desmarca hechos y mira qué conclusiones se retiran. Cambia el tipo de excepción y compara la lógica por defecto con la herencia ingenua.'}
      controls={
        <>
          <Segmented label={en ? 'Network' : 'Red'} value={sk} options={(Object.keys(SCEN) as SKey[]).map((k) => ({ value: k, label: en ? sceneEn[k] : SCEN[k].label }))} onChange={pick} />
          <ControlGroup title={en ? 'Facts' : 'Hechos'}>
            {sc.toggles.map((t) => (
              <Toggle key={t.lit} label={en ? toggleEn[t.lit] : t.label} checked={!!on[t.lit]} onChange={(v) => setOn((o) => ({ ...o, [t.lit]: v }))} />
            ))}
          </ControlGroup>
          {sc.hasMode && (
            <Segmented
              label={en ? 'Exception type' : 'La excepción es'}
              value={mode}
              options={[
                { value: 'estricta', label: en ? 'strict' : 'estricta' },
                { value: 'defecto', label: en ? 'another default' : 'otro default' },
                { value: 'justif', label: en ? 'default + exception in justification' : 'default + excepción en la justificación' },
              ]}
              onChange={(m) => {
                setMode(m);
                setExt(0);
              }}
            />
          )}
          <Segmented
            label={en ? 'Semantics' : 'Semántica'}
            value={sem}
            options={[
              { value: 'reiter', label: en ? 'default logic (Reiter)' : 'lógica por defecto (Reiter)' },
              { value: 'ingenua', label: en ? 'naive inheritance' : 'herencia ingenua' },
            ]}
            onChange={setSem}
          />
          {sem === 'ingenua' ? (
            <Segmented label={en ? 'Rule order' : 'Orden de las reglas'} value={String(order)} options={sc.orders.map((_, i) => ({ value: String(i), label: orderLabel(i) }))} onChange={(v) => setOrder(Number(v))} />
          ) : (
            exts.length > 1 && <Segmented label={en ? 'Displayed extension' : 'Extensión que se muestra'} value={String(e)} options={exts.map((_, i) => ({ value: String(i), label: `E${i + 1}` }))} onChange={(v) => setExt(Number(v))} />
          )}
        </>
      }
      readouts={
        sem === 'reiter' ? (
          <>
            <Readout label={en ? 'Extensions' : 'Extensiones'} value={String(exts.length)} emphasis={exts.length > 1} />
            <ListReadout label={en ? 'Skeptical (in all extensions)' : 'Escéptico (en todas las extensiones)'} value={skeptical.filter((l) => !facts.includes(l) && !sc.fixed.includes(l)).map(pretty).join(', ') || (en ? 'nothing new' : 'nada nuevo')} />
            <ListReadout label={en ? 'Credulous only (in some, not all)' : 'Solo crédulo (en alguna, no en todas)'} value={credulous.filter((l) => !skeptical.includes(l)).map(pretty).join(', ') || (en ? 'nothing' : 'nada')} />
            <ListReadout label={en ? 'Withdrawn compared with not knowing selected facts' : 'Retirado respecto a no saber los hechos marcados'} value={retracted.map(pretty).join(', ') || (en ? 'nothing' : 'nada')} strong={retracted.length > 0} />
            {exts.length > 1 && <Callout tone="info">{en ? `There are ${exts.length} extensions: the theory permits two coherent views of the world and neither is privileged.` : `Hay ${exts.length} extensiones: la teoría admite dos visiones coherentes del mundo y ninguna está privilegiada.`}</Callout>}
          </>
        ) : (
          <>
            <Readout label={en ? 'Order' : 'Orden'} value={orderLabel(order)} />
            {naiveBad ? (
              <Callout tone="warn">{en ? 'With this order, naive inheritance concludes something that contradicts a strict rule.' : 'Con este orden, la herencia ingenua concluye algo que contradice una regla estricta.'}</Callout>
            ) : (
              <Callout tone="info">{en ? 'The result depends on order: change it and compare.' : 'El resultado depende del orden: cambia el orden y compara.'}</Callout>
            )}
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={en ? 'Inheritance network' : 'Red de herencia'} style={{ display: 'block', maxWidth: 640, margin: '0 auto' }}>
          <defs>
            {[
              ['dh-s', STRICT],
              ['dh-p', POS],
              ['dh-n', NEG],
            ].map(([id, c]) => (
              <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" style={{ fill: c }} />
              </marker>
            ))}
          </defs>
          {b.edges.map((ed, i) => {
            const p = edgePath(ed);
            const col = ed.negative ? NEG : ed.kind === 'strict' ? STRICT : POS;
            const mid = { x: r2((p.x1 + p.x2) / 2), y: r2((p.y1 + p.y2) / 2) };
            return (
              <g key={i}>
                <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} markerEnd={`url(#${ed.negative ? 'dh-n' : ed.kind === 'strict' ? 'dh-s' : 'dh-p'})`} style={{ stroke: col, strokeWidth: 2, strokeDasharray: ed.kind === 'default' ? '7 4' : undefined }} />
                {ed.negative && (
                  <text x={mid.x} y={r2(mid.y - 7)} textAnchor="middle" style={{ font: '700 17px var(--font-sans)', fill: NEG }}>
                    ¬
                  </text>
                )}
              </g>
            );
          })}
          {disp.map((n) => (
            <g key={n.id}>
              <rect x={r2(n.x - nodeW(n) / 2)} y={n.y - 15} width={r2(nodeW(n))} height={30} rx={15} style={{ fill: 'var(--viz-surface)', stroke: 'var(--ink-3)', strokeWidth: 1.2 }} />
              <text x={n.x} y={n.y + 4.5} textAnchor="middle" style={{ font: '600 13px var(--font-sans)', fill: 'var(--ink)' }}>
                {n.label}
              </text>
            </g>
          ))}
        </svg>
        <div role="table" aria-label={en ? 'Conclusions by individual' : 'Conclusiones por individuo'} style={{ display: 'grid', gap: 3, marginTop: 6, minWidth: 0 }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: `minmax(0, 1.1fr) repeat(${sc.atoms.length}, minmax(0, 1fr))`, gap: 4, font: '600 12px var(--font-sans)', color: 'var(--ink-2)' }}>
            <span role="columnheader">{sem === 'reiter' ? (exts.length ? `${en ? 'In extension' : 'En la extensión'} E${e + 1}` : (en ? 'No extensions' : 'Sin extensiones')) : (en ? 'Naive inheritance' : 'Herencia ingenua')}</span>
            {sc.atoms.map((a) => (
              <span key={a.id} role="columnheader" style={{ textAlign: 'center' }}>
                {en ? nodeEn[a.id]?.toLowerCase() : a.label}
              </span>
            ))}
          </div>
          {sc.inds.map((x) => (
            <div key={x} role="row" style={{ display: 'grid', gridTemplateColumns: `minmax(0, 1.1fr) repeat(${sc.atoms.length}, minmax(0, 1fr))`, gap: 4, alignItems: 'center' }}>
              <span role="cell" style={{ font: '600 13px var(--font-mono)', color: 'var(--ink)' }}>
                {x}
              </span>
              {sc.atoms.map((a) => {
                const l = lit(a.id, x);
                const s = sem === 'reiter' ? status(th, exts[e]?.models ?? null, null, l) : status(null, null, naiveSet, l);
                const isFact = facts.includes(l);
                const differs = sem === 'reiter' && exts.length > 1 && (credulous.includes(l) || credulous.includes(neg(l))) && !(skeptical.includes(l) || skeptical.includes(neg(l)));
                return (
                  <span
                    key={a.id}
                    role="cell"
                    title={isFact ? (en ? 'fact' : 'hecho') : s === '?' ? (en ? 'not concluded' : 'no se concluye') : (en ? 'conclusion' : 'conclusión')}
                    style={{ textAlign: 'center', borderRadius: 6, padding: '3px 0', font: `600 ${narrow ? 12 : 13}px var(--font-sans)`, color: s === '?' ? 'var(--ink-3)' : 'var(--viz-surface)', background: s === 'T' ? POS : s === 'F' ? NEG : 'var(--viz-grid)', opacity: isFact ? 0.62 : 1, boxShadow: differs ? `0 0 0 2px var(--viz-surface), 0 0 0 3.5px ${VIZ(7)}` : 'none' }}
                  >
                    {s === 'T' ? (en ? 'yes' : 'sí') : s === 'F' ? 'no' : '?'}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 6 }}>
          <Legend
            items={[
              { label: en ? 'strict rule' : 'regla estricta', color: STRICT, kind: 'line' },
              { label: en ? 'default' : 'por defecto', color: POS, kind: 'dash' },
              { label: en ? 'red and ¬: negative conclusion' : 'en rojo y con ¬: conclusión negativa', color: NEG, kind: 'line' },
              { label: en ? 'depends on extension' : 'depende de la extensión', color: VIZ(7), kind: 'area' },
            ]}
          />
          <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>{en ? 'Dimmed cells are facts; the others are conclusions.' : 'Las casillas atenuadas son hechos; las demás, conclusiones.'}</div>
        </div>
      </div>
    </Widget>
  );
}
