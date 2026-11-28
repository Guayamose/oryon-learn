import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Button, Readout, Callout, RichText, Legend, useTween, useWidth } from '@/widgets/kit';
import { tarjan, bfsPath, edgeGeom, arrowHead, sub, r2, GATE_COLORS, type Pt } from './lib';

/*
  Interactivo 3 de m01-l18: el grafo de implicaciones de 2-SAT.
  Pregunta: ¿por qué 2-SAT se decide en tiempo lineal y qué aspecto tiene una contradicción?
  Cada cláusula (a ∨ b) da las aristas ¬a → b y ¬b → a. Los literales x y ¬x se dibujan en puntos antípodas, así que
  la simetría del grafo (a → b si y solo si ¬b → ¬a) se ve como una simetría central con las flechas invertidas.
  Las componentes fuertemente conexas se colorean. Si x y ¬x caen en la misma, se resalta el ciclo x ⇝ ¬x ⇝ x que
  demuestra la contradicción; si no, la asignación sale del orden topológico de la condensación (vista alternativa:
  una columna por componente, de izquierda a derecha en orden topológico). El lector quita y añade cláusulas.
*/

type Cl = [number, number]; // literales DIMACS
const PRESETS: Record<string, { label: string; n: number; cls: Cl[] }> = {
  ciclo: { label: 'Ciclo de equivalencias', n: 4, cls: [[-1, 2], [-2, 3], [-3, 1], [1, 4], [-4, -2], [1, 2]] },
  contra: { label: 'Contradicción corta', n: 3, cls: [[1, 2], [1, -2], [-1, 3], [-1, -3]] },
  cadena: { label: 'Satisfacible, 5 variables', n: 5, cls: [[-5, -1], [-4, -2], [-4, -1], [-1, 3], [1, 3], [1, 4], [2, 4], [3, 4]] },
  larga: { label: 'Contradicción larga', n: 5, cls: [[-1, 2], [-2, 3], [-3, 4], [-4, -1], [1, 5], [-5, 4], [-4, 2], [-2, 1]] },
};

const H = 380;
const node = (l: number) => (l > 0 ? 2 * (l - 1) : 2 * (-l - 1) + 1);
const litOf = (k: number) => (k % 2 === 0 ? k / 2 + 1 : -((k - 1) / 2 + 1));
const litLabel = (l: number) => `${l < 0 ? '¬' : ''}x${sub(Math.abs(l))}`;
const litTex = (l: number) => `${l < 0 ? '\\lnot ' : ''}x_{${Math.abs(l)}}`;
const ckey = (c: Cl) => [...c].sort((a, b) => a - b).join(',');

export default function ImplicationGraph2Sat({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [pk, setPk] = useState<string>('ciclo');
  const [n, setN] = useState(PRESETS.ciclo.n);
  const [cls, setCls] = useState<Cl[]>(PRESETS.ciclo.cls);
  const [cond, setCond] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const [la, setLa] = useState('1');
  const [lb, setLb] = useState('-2');
  const mix = useTween(cond ? 1 : 0, 600);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 470;
  const R = narrow ? 21 : 17;
  const fs = narrow ? 1.3 : 1;
  const W = narrow ? 430 : 560;

  const g = useMemo(() => {
    const V = 2 * n;
    const adj: number[][] = Array.from({ length: V }, () => []);
    const edges: { u: number; v: number; c: number }[] = [];
    cls.forEach(([a, b], ci) => {
      const e1 = { u: node(-a), v: node(b), c: ci };
      const e2 = { u: node(-b), v: node(a), c: ci };
      for (const e of a === b ? [e1] : [e1, e2]) {
        adj[e.u].push(e.v);
        edges.push(e);
      }
    });
    const comp = tarjan(V, adj);
    const nc = Math.max(-1, ...comp) + 1;
    // variable en conflicto: x y ¬x en la misma componente
    let bad = -1;
    for (let i = 0; i < n; i++) if (comp[2 * i] === comp[2 * i + 1]) {
      bad = i;
      break;
    }
    let cycle: number[] = [];
    if (bad >= 0) {
      const inC = (v: number) => comp[v] === comp[2 * bad];
      const p1 = bfsPath(adj, 2 * bad, 2 * bad + 1, inC)!;
      const p2 = bfsPath(adj, 2 * bad + 1, 2 * bad, inC)!;
      cycle = [...p1, ...p2.slice(1)];
    }
    // Tarjan numera en orden topológico inverso: x es verdadera si su componente va después (id menor)
    const assign = Array.from({ length: n }, (_, i) => comp[2 * i] < comp[2 * i + 1]);
    const ok = bad < 0 && cls.every(([a, b]) => [a, b].some((l) => (l > 0 ? assign[l - 1] : !assign[-l - 1])));
    // rango topológico de cada componente
    const rank = (c: number) => nc - 1 - c;
    return { V, adj, edges, comp, nc, bad, cycle, assign, ok, rank };
  }, [n, cls]);

  // posiciones: círculo (x arriba, ¬x en el punto antípoda) y condensación por columnas
  const circ: Pt[] = useMemo(() => {
    const cx = W / 2;
    const cy = H / 2;
    const rr = Math.min(W, H) / 2 - 36;
    return Array.from({ length: 2 * n }, (_, k) => {
      const i = Math.floor(k / 2);
      const a = Math.PI + (Math.PI * (i + 0.5)) / n + (k % 2 ? Math.PI : 0);
      return [r2(cx + rr * (narrow ? 1.12 : 1.28) * Math.cos(a)), r2(cy + rr * Math.sin(a))] as Pt;
    });
  }, [n, W, narrow]);
  const colPos: Pt[] = useMemo(() => {
    const cols: number[][] = Array.from({ length: g.nc }, () => []);
    for (let v = 0; v < g.V; v++) cols[g.rank(g.comp[v])].push(v);
    const out: Pt[] = Array(g.V).fill([0, 0]);
    const dx = (W - 70) / Math.max(1, g.nc - 1);
    cols.forEach((vs, r) => {
      // una componente grande se reparte en varias subcolumnas para que quepa en altura
      const sub = Math.ceil(vs.length / 5);
      const rows = Math.ceil(vs.length / sub);
      const dy = Math.min(62, (H - 80) / Math.max(1, rows - 1));
      const cx = g.nc === 1 ? W / 2 : 35 + r * dx;
      vs.forEach((v, j) => {
        const c = j % sub;
        const k = Math.floor(j / sub);
        out[v] = [r2(cx + (c - (sub - 1) / 2) * 52), r2(H / 2 - 8 + (k - (rows - 1) / 2) * dy)];
      });
    });
    return out;
  }, [g, W]);
  const P: Pt[] = circ.map((p, i) => [r2(p[0] + (colPos[i][0] - p[0]) * mix), r2(p[1] + (colPos[i][1] - p[1]) * mix)]);

  const cycEdges = new Set<string>();
  for (let i = 0; i + 1 < g.cycle.length; i++) cycEdges.add(`${g.cycle[i]}>${g.cycle[i + 1]}`);
  const compColor = (c: number) => GATE_COLORS[g.rank(c) % GATE_COLORS.length];
  const compSize = new Map<number, number>();
  g.comp.forEach((c) => compSize.set(c, (compSize.get(c) ?? 0) + 1));

  const load = (k: string) => {
    setPk(k);
    setN(PRESETS[k].n);
    setCls(PRESETS[k].cls);
    setHot(null);
  };
  const litOptions = Array.from({ length: 2 * n }, (_, k) => {
    const l = litOf(k);
    return { value: String(l), label: litLabel(l) };
  });
  const addClause = () => {
    const c: Cl = [Number(la), Number(lb)];
    if (Math.abs(c[0]) > n || Math.abs(c[1]) > n) return;
    if (cls.some((d) => ckey(d) === ckey(c))) return;
    setCls([...cls, c]);
    setPk('custom');
  };

  const cycleTex = g.cycle.map((v) => litTex(litOf(v))).join(' \\to ');
  const order = Array.from({ length: g.nc }, (_, r) => g.nc - 1 - r).map((c) =>
    g.comp
      .map((cc, v) => (cc === c ? litTex(litOf(v)) : null))
      .filter(Boolean)
      .join(', '),
  );

  return (
    <Widget
      locale={locale}
      onReset={() => {
        load('ciclo');
        setCond(false);
      }}
      hint={en ? 'Hover over a clause to see its two edges; remove it with ✕ or add others. Switch to condensation view.' : 'Pasa el ratón por una cláusula para ver sus dos aristas; quítala con ✕ o añade otras. Cambia a la vista de condensación.'}
      controls={
        <>
          <Select
            label={en ? 'Instance' : 'Instancia'}
            value={pk}
            options={[...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? p.label.replace('Ciclo de equivalencias', 'Cycle of equivalences').replace('Contradicción corta', 'Short contradiction').replace('Satisfacible, 5 variables', 'Satisfiable, 5 variables').replace('Contradicción larga', 'Long contradiction') : p.label })), ...(pk === 'custom' ? [{ value: 'custom', label: en ? 'Modified by you' : 'Modificada por ti' }] : [])]}
            onChange={(k) => {
              if (k !== 'custom') load(k);
            }}
          />
          <Toggle label={en ? 'Condensation view (topological order)' : 'Vista de condensación (orden topológico)'} checked={cond} onChange={setCond} />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.4rem', alignItems: 'end' }}>
            <Select label="Literal" value={la} options={litOptions} onChange={setLa} />
            <Select label={en ? 'or literal' : 'o literal'} value={lb} options={litOptions} onChange={setLb} />
          </div>
          <Button onClick={addClause}>{en ? 'Add clause' : 'Añadir la cláusula'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Clauses / edges' : 'Cláusulas / aristas'} value={`${cls.length} / ${g.edges.length}`} />
          <Readout label={en ? 'Strongly connected components' : 'Componentes fuertemente conexas'} value={String(g.nc)} />
          {g.bad >= 0 ? (
            <Callout tone="warn">
              <RichText text={en ? `**Unsatisfiable.** $x_{${g.bad + 1}}$ and $\\lnot x_{${g.bad + 1}}$ are in the same component. Cycle: $${cycleTex}$. If $x_{${g.bad + 1}}$ were true, the chain would force $\\lnot x_{${g.bad + 1}}$, and vice versa.` : `**Insatisfacible.** $x_{${g.bad + 1}}$ y $\\lnot x_{${g.bad + 1}}$ están en la misma componente. Ciclo: $${cycleTex}$. Si $x_{${g.bad + 1}}$ fuera verdadera, la cadena obligaría a $\\lnot x_{${g.bad + 1}}$, y al revés.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText
                text={en ? `**Satisfiable.** Each $x_i$ is true if its component comes after that of $\\lnot x_i$ in topological order: ${g.assign.map((v, i) => `$x_{${i + 1}} = ${v ? 1 : 0}$`).join(', ')}. Check: ${g.ok ? `all ${cls.length} clauses hold ✓` : 'a clause fails ✗'}.` : `**Satisfacible.** Cada $x_i$ es verdadera si su componente va después que la de $\\lnot x_i$ en el orden topológico: ${g.assign.map((v, i) => `$x_{${i + 1}} = ${v ? 1 : 0}$`).join(', ')}. Comprobación: ${g.ok ? 'las ' + cls.length + ' cláusulas se cumplen ✓' : 'falla alguna cláusula ✗'}.`}
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Implication graph with strongly connected components' : 'Grafo de implicaciones con sus componentes fuertemente conexas'}>
          {g.edges.map((e, i) => {
            const geo = edgeGeom(P[e.u], P[e.v], R, R + 2, 16);
            const inCyc = cycEdges.has(`${e.u}>${e.v}`);
            const same = g.comp[e.u] === g.comp[e.v];
            const isHot = hot === e.c;
            const col = inCyc ? 'var(--viz-8)' : isHot ? 'var(--accent)' : same ? compColor(g.comp[e.u]) : 'var(--ink-3)';
            const wdt = inCyc ? 3.4 : isHot ? 3.2 : same ? 2.2 : 1.4;
            return (
              <g key={i} opacity={hot !== null && !isHot && !inCyc ? 0.35 : 1}>
                <path d={geo.d} fill="none" stroke={col} strokeWidth={wdt} />
                <path d={arrowHead(geo.tip, geo.dir, inCyc || isHot ? 11 : 9)} fill={col} />
              </g>
            );
          })}
          {P.map((p, v) => {
            const c = g.comp[v];
            const big = (compSize.get(c) ?? 1) > 1;
            const col = compColor(c);
            const onCyc = g.cycle.includes(v);
            const l = litOf(v);
            return (
              <g key={v}>
                {onCyc && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke="var(--viz-8)" strokeWidth={2.5} />}
                <circle cx={p[0]} cy={p[1]} r={R} fill={big ? col : 'var(--viz-surface)'} stroke={col} strokeWidth={2.2} />
                <text x={p[0]} y={r2(p[1] + 4.5 * fs)} textAnchor="middle" style={{ font: `italic 700 ${r2(13 * fs)}px var(--font-serif)`, fill: big ? 'var(--bg)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {litLabel(l)}
                </text>
                {g.bad < 0 && mix < 0.05 && (
                  <text x={p[0]} y={r2(p[1] + (p[1] < H / 2 ? -R - 6 : R + 15 * fs))} textAnchor="middle" style={{ font: `600 ${r2(10.5 * fs)}px var(--font-sans)`, fill: (l > 0) === g.assign[Math.abs(l) - 1] ? 'var(--viz-3)' : 'var(--ink-3)', pointerEvents: 'none' }}>
                    {(l > 0) === g.assign[Math.abs(l) - 1] ? 'verdadero' : 'falso'}
                  </text>
                )}
              </g>
            );
          })}
          {mix > 0.95 && (
            <text x={W / 2} y={H - 10} textAnchor="middle" style={{ font: `600 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
              orden topológico de las componentes →
            </text>
          )}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.3rem' }}>Cláusulas (cada una, dos aristas)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
          {cls.map((c, i) => (
            <span
              key={ckey(c)}
              onMouseEnter={() => setHot(i)}
              onMouseLeave={() => setHot(null)}
              onFocus={() => setHot(i)}
              onBlur={() => setHot(null)}
              tabIndex={0}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', font: '0.84rem var(--font-sans)', padding: '0.1rem 0.25rem 0.1rem 0.45rem', borderRadius: 5, border: `1.5px solid ${hot === i ? 'var(--accent)' : 'var(--line)'}`, background: 'var(--viz-surface)' }}
            >
              <RichText text={`$(${litTex(c[0])} \\lor ${litTex(c[1])})$`} />
              <button
                type="button"
                aria-label={en ? 'Remove clause' : 'Quitar la cláusula'}
                onClick={() => {
                  setCls(cls.filter((_, j) => j !== i));
                  setPk('custom');
                  setHot(null);
                }}
                style={{ border: 'none', background: 'transparent', color: 'var(--ink-3)', cursor: 'pointer', font: '0.9rem var(--font-sans)', padding: '0 0.15rem' }}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
        <div style={{ marginTop: '0.55rem', font: '0.84rem var(--font-sans)', color: 'var(--ink)' }}>
          <RichText text={`${en ? 'Condensation in topological order' : 'Condensación en orden topológico'}: ${order.map((s) => `$\\{${s}\\}$`).join(' → ')}`} />
        </div>
        {hot !== null && cls[hot] && (
          <div style={{ marginTop: '0.3rem', font: '0.84rem var(--font-sans)', color: 'var(--ink)' }}>
            <RichText text={`$(${litTex(cls[hot][0])} \\lor ${litTex(cls[hot][1])})$ ${en ? 'is equivalent to' : 'equivale a'} $${litTex(-cls[hot][0])} \\to ${litTex(cls[hot][1])}$ ${en ? 'and' : 'y a'} $${litTex(-cls[hot][1])} \\to ${litTex(cls[hot][0])}$.`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem' }}>
          <Legend
            items={[
              { label: en ? 'component with several literals' : 'componente con varios literales', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'edge between components' : 'arista entre componentes', color: 'var(--ink-3)', kind: 'line' },
              { label: en ? 'cycle x ⇝ ¬x ⇝ x' : 'ciclo x ⇝ ¬x ⇝ x', color: 'var(--viz-8)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
