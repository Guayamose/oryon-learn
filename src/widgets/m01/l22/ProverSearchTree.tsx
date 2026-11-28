import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Callout, RichText, Player, useStepper, LineChart, useWidth, r2, Button } from '@/widgets/kit';
import s from './l22.module.css';
import { parseTy, tyStr, tyTex, search, proofScript, SUITE, PEIRCE, type SNode, type SearchResult } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 3 de m01-l22: búsqueda de pruebas con una política y un verificador.
  Pregunta: ¿qué aporta un modelo que propone tácticas y qué aporta el verificador que las comprueba?
  Búsqueda primero el mejor sobre pares (estado, táctica) con prioridad log p acumulada, como GPT-f. La política es
  simulada (q mezcla un oráculo que sabe qué tácticas dejan objetivos demostrables, calculado con G4ip, con ruido) y
  el verificador es real: ejecuta cada táctica y rechaza las inválidas. El lector ajusta la calidad q, el presupuesto
  de llamadas y la semilla, reproduce la búsqueda llamada a llamada y compara la tasa de éxito en una batería de 11
  teoremas para q = 0, su q y q = 1. Con la ley de Peirce ningún presupuesto basta: el verificador nunca acepta una
  prueba de algo que no es demostrable.
*/

const ALL = [...SUITE, PEIRCE];
const SEEDS = 16;
const MAXB = 200;

const curveCache = new Map<number, [number, number][]>();
function successCurve(q: number): [number, number][] {
  const key = Math.round(q * 100);
  const hit = curveCache.get(key);
  if (hit) return hit;
  const solved: number[] = [];
  let total = 0;
  for (const t of SUITE) {
    const ty = parseTy(t.src);
    for (let seed = 1; seed <= SEEDS; seed++) {
      total++;
      const r = search(ty, q, seed, MAXB);
      if (r.solvedAt !== null) solved.push(r.solvedAt);
    }
  }
  const pts: [number, number][] = [];
  for (let b = 0; b <= MAXB; b += 5) pts.push([b, solved.filter((x) => x <= b).length / total]);
  curveCache.set(key, pts);
  return pts;
}

function layout(res: SearchResult) {
  const xs = new Map<number, number>();
  let leaf = 0;
  const walk = (id: number): number => {
    const n = res.nodes[id];
    if (!n.children.length) {
      xs.set(id, leaf++);
      return xs.get(id)!;
    }
    const cx = n.children.map(walk);
    const x = (cx[0] + cx[cx.length - 1]) / 2;
    xs.set(id, x);
    return x;
  };
  walk(0);
  const maxDepth = Math.max(...res.nodes.map((n) => n.depth));
  return { xs, leaves: Math.max(1, leaf), maxDepth };
}

const goalsText = (n: SNode, english: boolean) => {
  if (!n.state) return '';
  if (!n.state.length) return english ? 'no goals: proof complete' : 'sin objetivos: prueba completa';
  return n.state
    .map((g, i) => {
      const hs = g.hyps.map((h) => `${h.n} : ${tyStr(h.ty)}`).join('\n');
      return `${n.state!.length > 1 ? `${english ? 'goal' : 'objetivo'} ${i + 1}\n` : ''}${hs ? hs + '\n' : ''}⊢ ${tyStr(g.target)}`;
    })
    .join('\n\n');
};

export default function ProverSearchTree({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [tid, setTid] = useState('nnlem');
  const [q, setQ] = useState(0.6);
  const [budget, setBudget] = useState(80);
  const [seed, setSeed] = useState(2);
  const [sel, setSel] = useState<number | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const thm = ALL.find((t) => t.id === tid)!;
  const ty = useMemo(() => parseTy(thm.src), [thm]);
  const res = useMemo(() => search(ty, q, seed, budget), [ty, q, seed, budget]);
  const lay = useMemo(() => layout(res), [res]);
  const stepper = useStepper(res.calls + 1, { interval: 260, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(res.calls);
  }, [res, setStep, setPlaying]);
  const step = Math.min(stepper.step, res.calls);

  const curves = useMemo(() => {
    const qs = [0, q, 1].filter((v, i, a) => a.findIndex((u) => Math.abs(u - v) < 1e-9) === i);
    return qs.map((v) => ({
      name: v === 0 ? (english ? 'q = 0 (random policy)' : 'q = 0 (política al azar)') : v === 1 ? (english ? 'q = 1 (near oracle)' : 'q = 1 (casi oráculo)') : `q = ${v.toFixed(2)} (${english ? 'yours' : 'la tuya'})`,
      points: successCurve(v),
      color: v === 0 ? 'var(--ink-3)' : v === 1 ? 'var(--viz-3)' : 'var(--viz-1)',
      dashed: v === 0,
    }));
  }, [q, english]);

  const visible = res.nodes.filter((n) => n.call <= step);
  const solvedNow = res.solvedAt !== null && step >= res.solvedAt;
  const proofIds = new Set<number>();
  if (solvedNow && res.proof !== null) {
    let n: SNode | undefined = res.nodes[res.proof];
    while (n) {
      proofIds.add(n.id);
      n = n.parent === null ? undefined : res.nodes[n.parent];
    }
  }
  const rejected = visible.filter((n) => n.status === 'rejected').length;
  const dups = visible.filter((n) => n.status === 'dup').length;
  const states = visible.filter((n) => n.status !== 'rejected' && n.status !== 'dup').length;
  const latest = visible.reduce((a, b) => (b.call > a.call ? b : a), visible[0]);
  const shown = sel !== null && res.nodes[sel] && res.nodes[sel].call <= step ? res.nodes[sel] : latest;

  const H = Math.max(140, (lay.maxDepth + 1) * 30 + 26);
  const padX = 14;
  const X = (id: number) => r2(lay.leaves === 1 ? w / 2 : padX + ((w - 2 * padX) * lay.xs.get(id)!) / (lay.leaves - 1));
  const Y = (d: number) => r2(14 + d * 30);

  const statusAt = (n: SNode) => (n.status === 'expanded' && (n.expandedAt ?? 0) > step ? 'open' : n.status);
  const script = res.proof !== null ? proofScript(res, res.proof) : [];
  const theoremEn: Record<string, string> = { comp: 'composition', andc: '∧ commutativity', orc: '∨ commutativity', curry: 'uncurrying', uncurry: 'currying', cases: 'cases', contra: 'contrapositive', nnlem: 'double negation of excluded middle', dist: 'distributivity', demorgan: 'De Morgan', pair: 'pair of functions', peirce: 'Peirce’s law (unprovable)' };
  const translateError = (error: string) => error
    .replace('el objetivo no es una implicación', 'the goal is not an implication')
    .replace('el objetivo no es una conjunción', 'the goal is not a conjunction')
    .replace('el objetivo no es una disyunción', 'the goal is not a disjunction')
    .replace('el objetivo ya es ⊥', 'the goal is already ⊥')
    .replace('no hay ⊥ ni un par P, ¬P entre las hipótesis', 'there is neither ⊥ nor a P, ¬P pair among the hypotheses')
    .replace('tiene tipo ', 'has type ').replace(', se esperaba ', ', expected ')
    .replace('su conclusión no unifica con ', 'its conclusion does not unify with ')
    .replace(' no es ∧, ∨ ni ⊥', ' is not ∧, ∨, or ⊥');

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setTid('nnlem');
        setQ(0.6);
        setBudget(80);
        setSeed(2);
        setSel(null);
      }}
      hint={english ? 'Adjust policy quality and the budget; replay the search call by call and click a node to inspect its state.' : 'Mueve la calidad de la política y el presupuesto; reproduce la búsqueda llamada a llamada y pulsa un nodo para ver su estado.'}
      controls={
        <>
          <Select label={english ? 'Theorem' : 'Teorema'} value={tid} onChange={(v) => { setTid(v); setSel(null); }} options={ALL.map((t) => ({ value: t.id, label: t.id === 'peirce' ? `${tyStr(parseTy(t.src))} (Peirce)` : tyStr(parseTy(t.src)) }))} />
          <Slider label={english ? 'Policy quality $q$' : 'Calidad de la política $q$'} value={q} min={0} max={1} step={0.05} onChange={(v) => { setQ(v); setSel(null); }} format={(v) => v.toFixed(2)} />
          <Slider label={english ? 'Budget (verifier calls)' : 'Presupuesto (llamadas al verificador)'} value={budget} min={10} max={MAXB} step={10} onChange={(v) => { setBudget(v); setSel(null); }} format={(v) => String(v)} />
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => { setSeed((x) => (x % 20) + 1); setSel(null); }}>{english ? 'Another seed' : 'Otra semilla'}</Button>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{english ? 'seed' : 'semilla'} {seed}</span>
          </div>
          <Player stepper={stepper} label={(k) => `${english ? 'call' : 'llamada'} ${Math.min(k, res.calls)} ${english ? 'of' : 'de'} ${res.calls}`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Verifier calls' : 'Llamadas al verificador'} value={`${step} / ${budget}`} emphasis />
          <Readout label={english ? 'Rejected by verifier' : 'Rechazadas por el verificador'} value={String(rejected)} color="var(--viz-8)" />
          <Readout label={english ? 'Duplicate states discarded' : 'Estados repetidos descartados'} value={String(dups)} color="var(--ink-3)" />
          <Readout label={english ? 'Distinct states explored' : 'Estados distintos explorados'} value={String(states)} color="var(--viz-1)" />
          <Readout
            label={solvedNow ? (english ? 'Proof found at call' : 'Prueba encontrada en la llamada') : (english ? 'Result' : 'Resultado')}
            value={solvedNow ? String(res.solvedAt) : res.solvedAt !== null ? (english ? 'searching' : 'buscando') : (english ? 'no proof' : 'sin prueba')}
            color={solvedNow ? 'var(--viz-5)' : undefined}
          />
          {solvedNow && (
            <div>
              <span className={s.label}>{english ? 'Script found' : 'Guion encontrado'} ({script.length} {english ? 'tactics' : 'tácticas'})</span>
              <code style={{ fontSize: '0.78rem', overflowWrap: 'anywhere' }}>{script.join('; ')}</code>
            </div>
          )}
          {tid === 'peirce' && (
            <Callout tone="warn">
              <RichText text={english ? 'Peirce’s law is not provable without a classical axiom: the tree grows until the budget runs out and the verifier never accepts a closure. A better policy does not fix that.' : 'La ley de Peirce no es demostrable sin un axioma clásico: el árbol crece hasta agotar el presupuesto y el verificador no acepta nunca un cierre. Una política mejor no lo arregla.'} />
            </Callout>
          )}
        </>
      }
    >
      <div className={s.cq}>
        <div className={s.statement}>
          <span className={s.label}>{english ? 'Theorem' : 'Teorema'}</span>
          <RichText text={`$${tyTex(ty)}$ (${english ? theoremEn[tid] : thm.label})`} />
        </div>
        <div ref={ref} className={s.svgWrap} style={{ marginTop: 'var(--s-3)' }}>
          <svg viewBox={`0 0 ${w} ${H}`} width={w} height={H} role="img" aria-label={english ? 'Proof search tree' : 'Árbol de búsqueda de pruebas'}>
            {visible.map((n) =>
              n.parent === null ? null : (
                <line
                  key={`e${n.id}`}
                  x1={X(n.parent)}
                  y1={Y(res.nodes[n.parent].depth)}
                  x2={X(n.id)}
                  y2={Y(n.depth)}
                  stroke={proofIds.has(n.id) ? 'var(--viz-5)' : n.status === 'rejected' ? 'var(--viz-8)' : 'var(--ink-3)'}
                  strokeOpacity={proofIds.has(n.id) ? 1 : n.status === 'rejected' ? 0.35 : 0.45}
                  strokeWidth={proofIds.has(n.id) ? 2.6 : 1}
                />
              ),
            )}
            {visible.map((n) => {
              const x = X(n.id);
              const y = Y(n.depth);
              const st = statusAt(n);
              const isSel = shown && shown.id === n.id;
              let mark;
              if (st === 'rejected') {
                const d = 3;
                mark = (
                  <g stroke="var(--viz-8)" strokeWidth={1.6}>
                    <line x1={r2(x - d)} y1={r2(y - d)} x2={r2(x + d)} y2={r2(y + d)} />
                    <line x1={r2(x - d)} y1={r2(y + d)} x2={r2(x + d)} y2={r2(y - d)} />
                  </g>
                );
              } else if (st === 'dup') mark = <circle cx={x} cy={y} r={3} fill="var(--surface)" stroke="var(--ink-3)" strokeWidth={1.2} />;
              else if (st === 'proved') mark = <circle cx={x} cy={y} r={6.5} fill="var(--viz-5)" />;
              else if (st === 'open') mark = <circle cx={x} cy={y} r={4.2} fill="var(--surface)" stroke="var(--viz-1)" strokeWidth={1.6} />;
              else mark = <circle cx={x} cy={y} r={4.5} fill={proofIds.has(n.id) ? 'var(--viz-5)' : 'var(--viz-1)'} />;
              return (
                <g key={`n${n.id}`} className={s.nodeHit} onClick={() => setSel(n.id)}>
                  {isSel && <circle cx={x} cy={y} r={9} fill="none" stroke="var(--accent)" strokeWidth={1.8} />}
                  {mark}
                  <circle cx={x} cy={y} r={10} fill="transparent" />
                </g>
              );
            })}
          </svg>
        </div>
        <div className={s.legendRow}>
          <span>
            <svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="var(--viz-1)" /></svg> {english ? 'explored state' : 'estado explorado'}
          </span>
          <span>
            <svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="1.5" /></svg> {english ? 'on the frontier' : 'en la frontera'}
          </span>
          <span>
            <svg width="12" height="12" aria-hidden="true"><g stroke="var(--viz-8)" strokeWidth="1.6"><line x1="3" y1="3" x2="9" y2="9" /><line x1="3" y1="9" x2="9" y2="3" /></g></svg> {english ? 'rejected tactic' : 'táctica rechazada'}
          </span>
          <span>
            <svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="3" fill="var(--surface)" stroke="var(--ink-3)" strokeWidth="1.2" /></svg> {english ? 'duplicate state' : 'estado repetido'}
          </span>
          <span>
            <svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="var(--viz-5)" /></svg> {english ? 'proof' : 'prueba'}
          </span>
        </div>
        <div className={s.miniGrid}>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>{english ? 'Node' : 'Nodo'} {shown?.id === 0 ? (english ? 'root' : 'raíz') : (english ? 'selected' : 'seleccionado')}</span>
              <span>{shown && shown.id !== 0 ? `π = ${shown.prob.toFixed(3)} · log p = ${shown.logp.toFixed(2)}` : ''}</span>
            </div>
            {shown && shown.id !== 0 && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: '0.35rem' }}>
                {english ? 'tactic' : 'táctica'} <code>{shown.tac}</code>
                {shown.status === 'rejected' ? (english ? ' · rejected' : ' · rechazada') : shown.status === 'dup' ? (english ? ' · state already seen' : ' · estado ya visto') : ''}
              </div>
            )}
            <div className={s.stateBox} style={shown?.status === 'rejected' ? { color: 'var(--viz-8)', whiteSpace: 'pre-wrap' } : undefined}>
              {shown ? (shown.status === 'rejected' ? (english ? translateError(shown.err ?? '') : shown.err) : goalsText(shown, english)) : ''}
            </div>
          </div>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>{english ? 'Success rate' : 'Tasa de éxito'}</span>
              <span>11 {english ? 'theorems' : 'teoremas'} × {SEEDS} {english ? 'seeds' : 'semillas'}</span>
            </div>
            <LineChart
              series={curves}
              height={190}
              marker={budget}
              endDots={false}
              x={{ label: english ? 'budget (calls)' : 'presupuesto (llamadas)', domain: [0, MAXB] }}
              y={{ label: english ? 'proved' : 'demostrados', domain: [0, 1], format: (v) => `${Math.round(v * 100)} %` }}
            />
          </div>
        </div>
        <div className={s.legendRow} style={{ color: 'var(--ink-3)' }}>
          <span>{english ? 'As in AlphaZero: policy ↔ policy network · verifier ↔ game rules · closed proof ↔ victory · calls ↔ simulations' : 'Como en AlphaZero: política ↔ red de política · verificador ↔ reglas del juego · prueba cerrada ↔ victoria · llamadas ↔ simulaciones'}</span>
        </div>
      </div>
    </Widget>
  );
}
