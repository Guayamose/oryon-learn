import { useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Select, Legend, useNarrow, useWidth, r2, VIZ } from '@/widgets/kit';
import { parseClause, herbrandLevel, instanceCount, groundInstances, dpllSat, minimalCore, show, showClause, PROBLEM_CLAUSES, type Clause, type GroundClause, type Term } from './lib';

/*
  Interactivo 3 de m10-l16: saturación de Herbrand (el procedimiento de Gilmore).
  Pregunta: ¿cómo convierte el teorema de Herbrand un problema de primer orden en infinitos problemas proposicionales?
  Para cada nivel k se construye H_k (términos cerrados de profundidad ≤ k), se generan todas las instancias
  cerradas de las cláusulas sobre H_k y un DPLL decide si son satisfacibles. Todo se calcula en el navegador con
  las mismas reglas que la celda de Herbrand de la lección; las cláusulas de AIMA y de la apisonadora son las que
  produce la celda de forma clausal.
*/

type Key = 'cadena' | 'curiosidad' | 'apisonadora' | 'sat' | 'finito' | 'ocurrencia';
const PROBLEMS: Record<Key, { label: string; clauses: string[] }> = {
  cadena: { label: 'Cadena p(a) → p(f(a)) → …', clauses: ['p(a)', '~p(X) | p(f(X))', '~p(f(f(a)))'] },
  curiosidad: { label: '¿Mató Curiosidad al gato? (AIMA)', clauses: [...PROBLEM_CLAUSES.curiosidad.axiomas, ...PROBLEM_CLAUSES.curiosidad.negadas] },
  apisonadora: { label: 'Apisonadora de Schubert', clauses: [...PROBLEM_CLAUSES.apisonadora.axiomas, ...PROBLEM_CLAUSES.apisonadora.negadas] },
  sat: { label: 'Satisfacible, con una función', clauses: ['p(a)', '~p(X) | p(f(X))', '~q(a)'] },
  finito: { label: 'Satisfacible, sin funciones', clauses: ['p(a) | q(b)', '~p(X) | r(X, b)', '~r(a, Y) | ~q(Y)'] },
  ocurrencia: { label: 'p(X, X) y ¬p(Y, f(Y))', clauses: ['p(X, X)', '~p(Y, f(Y))'] },
};

const MAX_LEVEL = 5;
const CAP = 30000;
interface Level {
  k: number;
  H: Term[];
  n: number;
  status: 'sat' | 'unsat' | 'finito' | 'demasiadas';
  core: GroundClause[] | null;
}

function saturate(clauses: Clause[]): Level[] {
  const out: Level[] = [];
  for (let k = 0; k <= MAX_LEVEL; k++) {
    const H = herbrandLevel(clauses, k, CAP);
    const n = H ? instanceCount(clauses, H.length) : Infinity;
    if (!H || n > CAP) {
      out.push({ k, H: H ?? [], n, status: 'demasiadas', core: null });
      break;
    }
    const G = groundInstances(clauses, H);
    const sat = dpllSat(G.map((g) => g.lits));
    if (!sat) {
      out.push({ k, H, n, status: 'unsat', core: G.length <= 3000 ? minimalCore(G) : null });
      break;
    }
    const next = herbrandLevel(clauses, k + 1, CAP);
    const finite = next !== null && next.length === H.length;
    out.push({ k, H, n, status: finite ? 'finito' : 'sat', core: null });
    if (finite) break;
  }
  return out;
}

const grp = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const COLOR = { sat: VIZ(1), unsat: VIZ(8), finito: VIZ(3), demasiadas: 'var(--ink-3)' } as const;

export default function HerbrandSaturation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<Key, string> = { cadena: 'Chain p(a) → p(f(a)) → …', curiosidad: 'Did Curiosity kill the cat? (AIMA)', apisonadora: "Schubert's steamroller", sat: 'Satisfiable, with a function', finito: 'Satisfiable, without functions', ocurrencia: 'p(X, X) and ¬p(Y, f(Y))' };
  const [key, setKey] = useState<Key>('curiosidad');
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const clauses = useMemo(() => PROBLEMS[key].clauses.map(parseClause), [key]);
  const levels = useMemo(() => saturate(clauses), [clauses]);
  const stepper = useStepper(levels.length, { interval: 1200 });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(levels.length - 1);
  }, [levels, setStep, setPlaying]);
  const cur = levels[Math.min(stepper.step, levels.length - 1)];
  const last = levels[levels.length - 1];

  const reset = () => setKey('curiosidad');

  // escalera de niveles: barras con log10(instancias)
  const W = width;
  const rowH = narrow ? 26 : 30;
  const labelW = narrow ? 64 : 84;
  const maxLog = Math.max(2, Math.log10(CAP) + 0.3);
  const bx = (n: number) => r2(labelW + ((W - labelW - 70) * Math.log10(Math.max(1, n))) / maxLog);
  const H = r2(16 + (MAX_LEVEL + 1) * rowH + 18);

  let message: string;
  if (cur.status === 'unsat')
    message = `En el nivel ${cur.k} las ${grp(cur.n)} instancias cerradas son insatisfacibles como fórmula proposicional: el conjunto de cláusulas es insatisfacible (teorema de Herbrand).${cur.core ? ` Basta con ${cur.core.length} de ellas: son el núcleo mínimo de la lista inferior.` : ' Son demasiadas para extraer aquí un núcleo mínimo.'}`;
  else if (cur.status === 'finito') message = `El universo de Herbrand es finito (no hay símbolos de función) y en el nivel ${cur.k} ya está completo: las instancias son satisfacibles, así que el conjunto es satisfacible. Aquí el procedimiento sí termina.`;
  else if (cur.status === 'demasiadas') message = `El nivel ${cur.k} necesitaría ${Number.isFinite(cur.n) ? grp(cur.n) : 'demasiadas'} instancias: el navegador se para aquí.`;
  else if (cur === last) message = `Hasta el nivel ${cur.k}, todas las instancias son satisfacibles. Mientras haya símbolos de función el universo no se acaba: el procedimiento no puede responder «satisfacible», solo seguir.`;
  else message = `Nivel ${cur.k}: ${grp(cur.n)} instancias satisfacibles. Hay que subir de nivel.`;

  if (en) {
    if (cur.status === 'unsat') message = `At level ${cur.k}, the ${grp(cur.n)} ground instances are unsatisfiable as a propositional formula: the clause set is unsatisfiable (Herbrand's theorem).${cur.core ? ` Just ${cur.core.length} suffice: these form the minimal core below.` : ' There are too many to extract a minimal core here.'}`;
    else if (cur.status === 'finito') message = `The Herbrand universe is finite (there are no function symbols) and complete at level ${cur.k}: the instances are satisfiable, so the set is satisfiable. Here the procedure terminates.`;
    else if (cur.status === 'demasiadas') message = `Level ${cur.k} would require ${Number.isFinite(cur.n) ? grp(cur.n) : 'too many'} instances: the browser stops here.`;
    else if (cur === last) message = `Through level ${cur.k}, all instances are satisfiable. With function symbols the universe never ends: the procedure cannot answer “satisfiable”, only continue.`;
    else message = `Level ${cur.k}: ${grp(cur.n)} satisfiable instances. Proceed to the next level.`;
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Choose a set of clauses and explore the levels of the Herbrand universe.' : 'Elige un conjunto de cláusulas y recorre los niveles del universo de Herbrand.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'level' : 'nivel'} ${levels[Math.min(s, levels.length - 1)].k}`} />
          <Select label={en ? 'Clauses' : 'Cláusulas'} value={key} options={(Object.keys(PROBLEMS) as Key[]).map((k) => ({ value: k, label: en ? labelsEn[k] : PROBLEMS[k].label }))} onChange={setKey} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Ground terms in $H_k$' : 'Términos cerrados en $H_k$'} value={cur.H.length ? `${cur.H.length}` : '·'} emphasis />
          <Readout label={en ? 'Ground instances' : 'Instancias cerradas'} value={Number.isFinite(cur.n) ? grp(cur.n) : '> 30 000'} />
          <Readout label={en ? 'Level verdict' : 'Veredicto del nivel'} value={(en ? { sat: 'satisfiable', unsat: 'unsatisfiable', finito: 'satisfiable (complete universe)', demasiadas: 'not computed' } : { sat: 'satisfacibles', unsat: 'insatisfacibles', finito: 'satisfacible (universo completo)', demasiadas: 'sin calcular' })[cur.status]} color={COLOR[cur.status]} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        <div style={{ font: `${narrow ? 11.5 : 12.5}px var(--font-mono)`, color: 'var(--ink-2)', display: 'grid', gap: 1, maxHeight: 172, overflowY: 'auto' }}>
          {PROBLEMS[key].clauses.map((c, i) => (
            <div key={i} style={{ overflowWrap: 'anywhere' }}>
              <span style={{ color: 'var(--ink-3)' }}>{i + 1}. </span>
              {showClause(parseClause(c))}
            </div>
          ))}
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${r2(W)} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Ground instances by level' : 'Instancias cerradas por nivel'}>
          {[0, 1, 2, 3, 4].map((e) => (
            <g key={e}>
              <line x1={bx(10 ** e)} x2={bx(10 ** e)} y1={10} y2={r2(H - 16)} stroke="var(--viz-grid)" />
              <text x={bx(10 ** e)} y={r2(H - 3)} fontSize={10} textAnchor="middle" fill="var(--ink-3)" fontFamily="var(--font-sans)">
                {e === 0 ? '1' : `10${'⁰¹²³⁴'[e]}`}
              </text>
            </g>
          ))}
          {Array.from({ length: MAX_LEVEL + 1 }, (_, k) => {
            const L = levels[k];
            const y = r2(14 + k * rowH);
            const shown = L && k <= stepper.step;
            return (
              <g key={k}>
                <text x={0} y={r2(y + rowH * 0.55)} fontSize={narrow ? 10.5 : 12} fill={shown ? 'var(--ink)' : 'var(--ink-3)'} fontFamily="var(--font-sans)">
                  {en ? 'level' : 'nivel'} {k}
                </text>
                {shown ? (
                  <>
                    <rect x={labelW} y={r2(y + 3)} width={Math.max(2, bx(Number.isFinite(L.n) ? L.n : CAP * 1.6) - labelW)} height={r2(rowH - 9)} rx={3} fill={COLOR[L.status]} opacity={L.status === 'demasiadas' ? 0.35 : k === stepper.step ? 0.95 : 0.55} />
                    <text x={r2(bx(Number.isFinite(L.n) ? L.n : CAP * 1.6) + 5)} y={r2(y + rowH * 0.55)} fontSize={narrow ? 10 : 11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                      {Number.isFinite(L.n) ? grp(L.n) : '> 30 000'}
                      {L.status === 'unsat' ? ' ✗' : ''}
                    </text>
                  </>
                ) : (
                  <text x={labelW} y={r2(y + rowH * 0.55)} fontSize={narrow ? 10 : 11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                    {k > last.k ? (last.status === 'sat' ? (en ? '… continues forever' : '… sigue para siempre') : '') : '·'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'satisfiable instances' : 'instancias satisfacibles', color: COLOR.sat, kind: 'area' },
            { label: en ? 'unsatisfiable: refutation' : 'insatisfacibles: refutación', color: COLOR.unsat, kind: 'area' },
            { label: en ? 'finite, complete universe' : 'universo finito y completo', color: COLOR.finito, kind: 'area' },
          ]}
        />
        <Callout tone={cur.status === 'unsat' ? 'good' : cur.status === 'sat' && cur === last ? 'warn' : 'info'}>{message}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>H{'₀₁₂₃₄₅'[cur.k]} ({cur.H.length} {en ? 'terms' : 'términos'})</div>
            <div style={{ font: `${narrow ? 11 : 12}px var(--font-mono)`, color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
              {cur.H.slice(0, 24).map(show).join(', ')}
              {cur.H.length > 24 ? `, … (${cur.H.length - 24} ${en ? 'more' : 'más'})` : ''}
            </div>
          </div>
          {cur.core && (
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '600 12px var(--font-sans)', color: VIZ(8), marginBottom: 3 }}>{en ? `Minimal unsatisfiable core: ${cur.core.length} instances` : `Núcleo insatisfacible mínimo: ${cur.core.length} instancias`}</div>
              <div style={{ font: `${narrow ? 11 : 12}px var(--font-mono)`, color: 'var(--ink)', display: 'grid', gap: 1 }}>
                {cur.core.map((g, i) => (
                  <div key={i} style={{ overflowWrap: 'anywhere' }}>
                    <span style={{ color: 'var(--ink-3)' }}>{en ? 'from' : 'de'} {g.from + 1}: </span>
                    {g.lits.map(([p, a]) => (p ? '' : '¬') + a).join(' ∨ ')}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
