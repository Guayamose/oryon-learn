import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Toggle, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import {
  type Formula,
  SAT_PRESETS,
  randomFormula,
  isGraph,
  maxConsistent,
  satAssignments,
  satisfies,
  clauseTrue,
  litTrue,
  litLabel,
  literalsOf,
  pickFromAssignment,
  formulaTex,
  sub,
  px,
} from './lib';

/*
  Interactivo 1 de m08-l28: de 3-SAT a conjunto independiente.
  Pregunta: ¿cómo se convierte una fórmula en un grafo para que «satisfacible» signifique «hay k vértices sin aristas»?
  El lector edita una fórmula 3-CNF, reproduce la construcción (vértices, triángulos, aristas de conflicto, objetivo k)
  y recorre los dos sentidos de la prueba: eligiendo una asignación ve el conjunto independiente que induce, y
  eligiendo vértices a mano ve qué aristas lo estropean y qué asignación se lee si llega a tamaño m.
*/

type Mode = 'asig' | 'conj';
type Pre = 'sat' | 'unique' | 'unsat' | 'azar';

const STAGES = ['Un vértice por literal', 'Triángulo por cláusula', 'Aristas entre opuestos', 'Objetivo k = m'];

export default function SatToIndependentSet({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [pre, setPre] = useState<Pre>('sat');
  const [seed, setSeed] = useState(1);
  const [f, setF] = useState<Formula>(SAT_PRESETS.sat.f);
  const [mode, setMode] = useState<Mode>('asig');
  const [assign, setAssign] = useState<boolean[]>([true, true, true, true]);
  const [sel, setSel] = useState<number[]>([]);
  const [focus, setFocus] = useState(0);
  const stepper = useStepper(4, { interval: 1300, startAtEnd: true });
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const m = f.clauses.length;
  const g = useMemo(() => isGraph(f), [f]);
  const sols = useMemo(() => satAssignments(f), [f]);
  const alpha = useMemo(() => maxConsistent(f), [f]);
  const stage = stepper.step;
  const full = stage >= 3;

  const a = assign.slice(0, f.n);
  const sat = satisfies(f, a);
  const picked = useMemo(() => pickFromAssignment(f, a), [f, a.join('')]);
  const asigSel = picked.map((p, j) => (p >= 0 ? 3 * j + p : -1)).filter((v) => v >= 0);
  const current = mode === 'asig' ? asigSel : sel.filter((v) => v < 3 * m);
  const curSet = new Set(current);
  const viol = g.edges.filter(([u, v]) => curSet.has(u) && curSet.has(v));
  const violNodes = new Set(viol.flat());
  const independent = viol.length === 0;
  const reading = (() => {
    const val = new Map<number, boolean>();
    for (const v of current) {
      const l = g.lit[v];
      val.set(Math.abs(l), l > 0);
    }
    return val;
  })();

  const load = (p: Pre, s: number) => {
    setPre(p);
    setSeed(s);
    const nf = p === 'azar' ? randomFormula(3, 4, s) : SAT_PRESETS[p].f;
    setF(nf);
    setSel([]);
    setFocus(0);
    setAssign([true, true, true, true]);
  };
  const reset = () => {
    setMode('asig');
    stepper.setPlaying(false);
    stepper.setStep(3);
    load('sat', 1);
  };
  const edit = (nf: Formula) => {
    setF(nf);
    setSel([]);
    setPre((p) => p);
  };
  const setN = (n: number) => {
    const clamp = (l: number) => (l > 0 ? 1 : -1) * (((Math.abs(l) - 1) % n) + 1);
    edit({ n, clauses: f.clauses.map((c) => c.map(clamp)) });
    setFocus(0);
  };
  const cycle = (j: number, p: number) => {
    const L = literalsOf(f.n);
    const next = L[(L.indexOf(f.clauses[j][p]) + 1) % L.length];
    edit({ ...f, clauses: f.clauses.map((c, k) => (k === j ? c.map((l, q) => (q === p ? next : l)) : c)) });
  };
  const addClause = () => m < 6 && edit({ ...f, clauses: [...f.clauses, [1, 2 <= f.n ? 2 : 1, -1]] });
  const removeClause = () => m > 1 && edit({ ...f, clauses: f.clauses.slice(0, -1) });

  const clickVertex = (v: number) => {
    if (!full) return;
    if (mode === 'asig') {
      const l = g.lit[v];
      const next = [...assign];
      next[Math.abs(l) - 1] = l > 0;
      setAssign(next);
    } else setSel((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]));
  };

  const solve = () => {
    if (mode === 'asig') {
      if (sols.length) setAssign([...sols[0], ...assign.slice(f.n)]);
    } else {
      setSel(alpha.pick.map((p, j) => (p >= 0 ? 3 * j + p : -1)).filter((v) => v >= 0));
    }
  };

  // ---------- geometría ----------
  const H = narrow ? 206 : 214;
  const margin = 14;
  const colW = (W - 2 * margin) / m;
  const dx = Math.min(30, colW * 0.27);
  const r = Math.min(17, Math.max(8.5, colW * 0.15));
  const yApex = 82;
  const dy = narrow ? 44 : 50;
  const pos = (v: number): [number, number] => {
    const j = Math.floor(v / 3);
    const p = v % 3;
    const cx = margin + (j + 0.5) * colW;
    return p === 0 ? [px(cx), yApex] : p === 1 ? [px(cx - dx), yApex + dy] : [px(cx + dx), yApex + dy];
  };

  const arc = (u: number, v: number) => {
    const [x1, y1] = pos(u);
    const [x2, y2] = pos(v);
    const ju = Math.floor(u / 3);
    const jv = Math.floor(v / 3);
    const apexU = u % 3 === 0;
    const apexV = v % 3 === 0;
    const up = apexU && apexV ? true : !apexU && !apexV ? false : (ju + jv) % 2 === 0;
    const bulge = Math.min(70, 22 + 11 * Math.abs(jv - ju));
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2 + (up ? -bulge : bulge);
    return `M ${x1} ${y1} Q ${px(cx)} ${px(cy)} ${x2} ${y2}`;
  };

  const conflictOn = (u: number, v: number) => focus === 0 || Math.abs(g.lit[u]) === focus;
  const showEdges = stage >= 1;
  const showConf = stage >= 2;

  // ---------- texto de estado ----------
  let tone: 'info' | 'good' | 'warn' = 'info';
  let text = '';
  if (!full) {
    text = locale === 'en' ? [
      'One vertex per occurrence of a literal in a clause: $3m$ vertices in total.',
      'One triangle per clause: because all three vertices are adjacent, an independent set chooses at most one per clause.',
      'An edge between each literal and its negation (in different clauses): opposite vertices cannot both be chosen, so the chosen vertices form a consistent assignment.',
      '',
    ][stage] : [
      'Un vértice por cada aparición de un literal en una cláusula: $3m$ vértices en total.',
      'Un triángulo por cláusula: como los tres vértices son adyacentes, un conjunto independiente elige a lo sumo uno por cláusula.',
      'Una arista entre cada literal y su negación (de cláusulas distintas): dos vértices opuestos no pueden elegirse a la vez, así que lo elegido es una asignación coherente.',
      '',
    ][stage];
  } else if (mode === 'asig') {
    if (sat) {
      tone = 'good';
      text = locale === 'en' ? `The assignment satisfies $\\varphi$. Taking the first true literal from each clause gives one vertex per clause, with no edges between them: an independent set of size $m = ${m}$.` : `La asignación satisface $\\varphi$. Tomando el primer literal verdadero de cada cláusula hay un vértice por cláusula, sin aristas entre ellos: un conjunto independiente de tamaño $m = ${m}$.`;
    } else {
      const bad = f.clauses.findIndex((c) => !clauseTrue(c, a));
      tone = 'warn';
      text = locale === 'en' ? `Clause $C_${bad + 1}$ has no true literal: no vertex can be chosen in its triangle, so the set has ${current.length} of $${m}$. This assignment does not work; is there another?` : `La cláusula $C_${bad + 1}$ no tiene ningún literal verdadero: no hay vértice que elegir en su triángulo y el conjunto se queda en ${current.length} de $${m}$. Esta asignación no sirve; ¿hay otra?`;
    }
  } else if (current.length === 0) {
    text = tr('Elige vértices pulsándolos. Se marcarán en rojo las aristas que los hacen no independientes.', 'Select vertices by clicking them. Edges making them non-independent will be marked in red.');
  } else if (!independent) {
    tone = 'warn';
    text = locale === 'en' ? `There ${viol.length === 1 ? 'is' : 'are'} ${viol.length} ${viol.length === 1 ? 'edge' : 'edges'} between the chosen vertices: ${viol.some(([u, v]) => Math.floor(u / 3) === Math.floor(v / 3)) ? 'two are in the same triangle (two literals from one clause)' : 'they are opposite literals (one variable both true and false)'}.` : `Hay ${viol.length} ${viol.length === 1 ? 'arista' : 'aristas'} entre los vértices elegidos: ${viol.some(([u, v]) => Math.floor(u / 3) === Math.floor(v / 3)) ? 'dos están en el mismo triángulo (dos literales de una cláusula)' : 'son literales opuestos (una variable verdadera y falsa a la vez)'}.`;
  } else if (current.length === m) {
    tone = 'good';
    text = locale === 'en' ? `Independent and of size $m = ${m}$: we can read an assignment making one literal of every clause true. Variables without a selected vertex remain free (*).` : `Independiente y de tamaño $m = ${m}$: se lee una asignación que hace verdadero un literal de cada cláusula. Las variables sin ningún vértice elegido quedan libres (*).`;
  } else {
    text = locale === 'en' ? `Independent, but size ${current.length} when $${m}$ are needed. Some clauses remain uncovered.` : `Independiente, pero de tamaño ${current.length} y hacen falta $${m}$. Faltan cláusulas por cubrir.`;
  }

  const readText = f.n
    ? Array.from({ length: f.n }, (_, i) => `x${sub(i + 1)} = ${reading.has(i + 1) ? (reading.get(i + 1) ? '1' : '0') : '*'}`).join('  ')
    : '';

  const lblFont = narrow ? 10.5 : 12;
  const svgNodes = Array.from({ length: 3 * m }, (_, v) => v);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Reproduce la construcción con el reproductor. Después, en «Asignación» pulsa un literal para hacerlo verdadero; en «Conjunto» pulsa vértices y comprueba si el conjunto es independiente.", "Play through the construction. Then, in “Assignment”, select a literal to make it true; in “Set”, select vertices and check whether the set is independent.")}
      controls={
        <>
          <Select<Pre>
            label={tr("Fórmula", "Formula")}
            value={pre}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'sat', label: tr(SAT_PRESETS.sat.label, "Satisfiable (4 solutions)") },
              { value: 'unique', label: tr(SAT_PRESETS.unique.label, "Exactly one solution") },
              { value: 'unsat', label: tr(SAT_PRESETS.unsat.label, "Unsatisfiable") },
              { value: 'azar', label: tr("Al azar (3 variables, 4 cláusulas)", "Random (3 variables, 4 clauses)") },
            ]}
          />
          {pre === 'azar' && <Button onClick={() => load('azar', seed + 1)}>{tr("Otra fórmula al azar", "Another random formula")}</Button>}
          <Segmented<string>
            label={tr("Variables", "Variables")}
            value={String(f.n)}
            onChange={(v) => setN(Number(v))}
            options={[
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
            ]}
          />
          <div style={{ display: 'grid', gap: '0.3rem' }}>
            {f.clauses.map((c, j) => (
              <div key={j} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                <span style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-3)', width: '1.6rem' }}>C{sub(j + 1)}</span>
                {c.slice(0, 3).map((l, p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => cycle(j, p)}
                    aria-label={`Literal ${p + 1} ${tr('de la cláusula', 'of clause')} ${j + 1}: ${litLabel(l)}. ${tr('Pulsa para cambiarlo', 'Select to change it')}`}
                    style={{
                      font: '600 0.8rem var(--font-sans)',
                      minWidth: '2.6rem',
                      padding: '0.15rem 0.4rem',
                      borderRadius: 6,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--surface)',
                      color: l > 0 ? 'var(--ink)' : 'var(--viz-8)',
                      cursor: 'pointer',
                    }}
                  >
                    {litLabel(l)}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={addClause} disabled={m >= 6}>
              {tr("Añadir cláusula", "Add clause")}
            </Button>
            <Button onClick={removeClause} disabled={m <= 1}>
              {tr("Quitar cláusula", "Remove clause")}
            </Button>
          </div>
          <Segmented<Mode>
            label={tr("Qué eliges", "What you choose")}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setSel([]);
            }}
            options={[
              { value: 'asig', label: tr("Asignación", "Assignment") },
              { value: 'conj', label: tr("Conjunto", "Set") },
            ]}
          />
          {mode === 'asig' && (
            <div style={{ display: 'grid', gap: '0.15rem' }}>
              {Array.from({ length: f.n }, (_, i) => (
                <Toggle key={i} label={`x${sub(i + 1)} ${tr('verdadero', 'true')}`} checked={!!assign[i]} onChange={(v) => setAssign(assign.map((x, k) => (k === i ? v : x)))} color={VIZ(3)} />
              ))}
            </div>
          )}
          <Select<string>
            label={tr("Resaltar conflictos de", "Highlight conflicts of")}
            value={String(focus)}
            onChange={(v) => setFocus(Number(v))}
            options={[{ value: '0', label: tr("Todas las variables", "All variables") }, ...Array.from({ length: f.n }, (_, i) => ({ value: String(i + 1), label: `x${sub(i + 1)}` }))]}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={solve} disabled={!full}>
              {tr("Resolver", "Solve")}
            </Button>
            {mode === 'conj' && <Button onClick={() => setSel([])}>{tr("Vaciar conjunto", "Clear set")}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ maxWidth: '100%', minWidth: 0, overflowX: 'auto' }}>
            <Readout label={tr("Fórmula", "Formula")} value={formulaTex(f)} tex />
          </div>
          <Readout label={tr("Vértices", "Vertices")} value={`3m = ${3 * m}`} />
          <Readout label={tr("Aristas", "Edges")} value={full || stage >= 2 ? `${g.tri.length} + ${g.conf.length} = ${g.edges.length}` : showEdges ? `${g.tri.length}` : '0'} />
          <Readout label={tr("Objetivo", "Target")} value={full ? `k = m = ${m}` : '...'} />
          <Readout label={tr("Asignaciones que satisfacen", "Satisfying assignments")} value={`${sols.length} ${tr('de', 'of')} ${1 << f.n}`} color={VIZ(3)} />
          <Readout label={tr("Mayor independiente α(G)", "Maximum independent set α(G)")} value={`${alpha.size}`} emphasis={alpha.size === m} />
          {full && <Readout label={mode === 'asig' ? tr("Conjunto inducido", "Induced set") : tr("Conjunto elegido", "Chosen set")} value={`${current.length} ${tr('vértices', 'vertices')}, ${independent ? tr("independiente", "independent") : tr("no independiente", "not independent")}`} color={independent ? VIZ(3) : VIZ(8)} />}
          {full && <Readout label={tr("Asignación leída", "Assignment read")} value={current.length ? readText : tr("ninguna", "none")} />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={tr("Grafo de la reducción de 3-SAT a conjunto independiente: un triángulo por cláusula y aristas entre literales opuestos", "Graph of the reduction from 3-SAT to independent set: one triangle per clause and edges between opposite literals")} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas de conflicto */}
          {showConf &&
            g.conf.map(([u, v], i) => {
              const bad = curSet.has(u) && curSet.has(v) && full;
              const on = conflictOn(u, v);
              return <path key={`c${i}`} d={arc(u, v)} fill="none" stroke={VIZ(8)} strokeWidth={bad ? 3 : 1.6} strokeDasharray={bad ? undefined : '5 4'} opacity={bad ? 1 : on ? 0.62 : 0.1} />;
            })}
          {/* aristas de triángulo */}
          {showEdges &&
            g.tri.map(([u, v], i) => {
              const bad = curSet.has(u) && curSet.has(v) && full;
              const [x1, y1] = pos(u);
              const [x2, y2] = pos(v);
              return <line key={`t${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={bad ? VIZ(8) : 'var(--ink-3)'} strokeWidth={bad ? 3 : 1.6} />;
            })}
          {/* nombres de cláusula */}
          {f.clauses.map((c, j) => {
            const cx = margin + (j + 0.5) * colW;
            const done = clauseTrue(c, a);
            return (
              <g key={`cl${j}`}>
                <text x={px(cx)} y={yApex + dy + r + 18} textAnchor="middle" style={{ font: `600 ${lblFont}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
                  {`C${sub(j + 1)}`}
                </text>
                {full && mode === 'asig' && (
                  <text x={px(cx)} y={yApex + dy + r + 34} textAnchor="middle" style={{ font: `700 ${lblFont}px var(--font-sans)`, fill: done ? 'var(--success-ink)' : 'var(--danger-ink)' }}>
                    {done ? '✓' : '✗'}
                  </text>
                )}
              </g>
            );
          })}
          {/* vértices */}
          {svgNodes.map((v) => {
            const [x, y] = pos(v);
            const l = g.lit[v];
            const chosen = full && curSet.has(v);
            const bad = full && violNodes.has(v);
            const truth = full && mode === 'asig' && litTrue(l, a);
            const stroke = bad ? VIZ(8) : chosen ? VIZ(3) : truth ? VIZ(3) : 'var(--ink-2)';
            return (
              <g
                key={`n${v}`}
                onClick={() => clickVertex(v)}
                role={full ? 'button' : undefined}
                tabIndex={full ? 0 : undefined}
                aria-label={`${tr('Vértice', 'Vertex')} ${litLabel(l)} ${tr('de la cláusula', 'of clause')} ${Math.floor(v / 3) + 1}${chosen ? tr(', elegido', ', selected') : ''}`}
                onKeyDown={(e) => {
                  if (full && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    clickVertex(v);
                  }
                }}
                style={{ cursor: full ? 'pointer' : 'default', outline: 'none' }}
              >
                <circle cx={x} cy={y} r={r} fill={chosen ? `color-mix(in srgb, ${VIZ(3)} 42%, var(--viz-surface))` : bad ? `color-mix(in srgb, ${VIZ(8)} 25%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={stroke} strokeWidth={chosen || bad ? 2.8 : 1.5} opacity={full && mode === 'asig' && !truth && !chosen ? 0.62 : 1} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 10 : 11.5}px var(--font-sans)`, fill: l > 0 ? 'var(--ink)' : 'var(--viz-8)', pointerEvents: 'none' }}>
                  {litLabel(l)}
                </text>
              </g>
            );
          })}
          {full && (
            <text x={margin} y={16} style={{ font: `700 ${lblFont}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
              {`${tr('Objetivo: conjunto independiente de tamaño', 'Target: independent set of size')} k = ${m}`}
            </text>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("arista de triángulo (una elección por cláusula)", "triangle edge (one choice per clause)"), color: 'var(--ink-3)', kind: 'line' },
            { label: tr("arista de conflicto (literales opuestos)", "conflict edge (opposite literals)"), color: VIZ(8), kind: 'dash' },
            { label: tr("vértice elegido", "chosen vertex"), color: VIZ(3), kind: 'dot' },
          ]}
        />
      </div>
      <Player stepper={stepper} label={(s) => locale === 'en' ? ['One vertex per literal', 'Triangle per clause', 'Edges between opposites', 'Target k = m'][s] : STAGES[s]} />
      {text && (
        <div style={{ marginTop: '0.4rem' }}>
          <Callout tone={tone}>
            <RichText text={text} />
          </Callout>
        </div>
      )}
    </Widget>
  );
}
