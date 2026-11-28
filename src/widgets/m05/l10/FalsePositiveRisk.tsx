import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, RichText, Callout, Button } from '@/widgets/kit';
import { useNarrow, useWidth, panelTitle, rng, f2, pctf, Phi, Qn, PhiInv } from './lib';

/*
  Interactivo 3 de m05-l10: ¿qué fracción de los resultados significativos son falsos?
  Pregunta: si de cada 100 hipótesis solo π son ciertas, ¿qué parte de los hallazgos con p ≤ α es un falso positivo?
  Un laboratorio virtual ensaya N = 1000 hipótesis; cada una es verdadera con probabilidad π. Contraste z bilateral: el estadístico
  es N(0, 1) si la nula es cierta y N(δ, 1) si hay efecto, con δ elegido para que la potencia exacta sea la del deslizador.
  Se pintan las 1000 hipótesis (tres estados: acierto, falso positivo, efecto perdido) y se comparan las cifras de esta tanda con la
  fórmula (1 − π)α / [(1 − π)α + π(1 − β)] (Ioannidis 2005). El modo «casi significativos» solo cuenta los p en (0.8 α, α].
*/

const N = 1000;
const COLS = 50;
type Mode = 'all' | 'edge';
type Alpha = '0.005' | '0.01' | '0.05' | '0.1';
const ALPHA_OPTS: { value: Alpha; label: string }[] = [
  { value: '0.005', label: '0.005' },
  { value: '0.01', label: '0.01' },
  { value: '0.05', label: '0.05' },
  { value: '0.1', label: '0.10' },
];
const MODE_OPTS = [
  { value: 'all' as Mode, label: 'Todos los significativos' },
  { value: 'edge' as Mode, label: 'Solo los casi significativos' },
];

const powerAt = (a: number, delta: number) => {
  const z = PhiInv(1 - a / 2);
  return Qn(z - delta) + Phi(-z - delta);
};
/** δ tal que la potencia exacta del test bilateral de nivel α sea `pw`. */
function deltaFor(alpha: number, pw: number): number {
  let lo = 0;
  let hi = 12;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (powerAt(alpha, mid) < pw) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export default function FalsePositiveRisk({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pi, setPi] = useState(0.1);
  const [pw, setPw] = useState(0.8);
  const [alphaS, setAlphaS] = useState<Alpha>('0.05');
  const [mode, setMode] = useState<Mode>('all');
  const [sorted, setSorted] = useState(true);
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const alpha = Number(alphaS);
  const delta = useMemo(() => deltaFor(alpha, pw), [alpha, pw]);

  const lab = useMemo(() => {
    const g = rng(seed * 7919 + Math.round(pi * 1000) * 31 + Math.round(pw * 100));
    const isTrue = new Uint8Array(N);
    const p = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      isTrue[i] = g.uniform() < pi ? 1 : 0;
      p[i] = 2 * Qn(Math.abs((isTrue[i] ? delta : 0) + g.normal()));
    }
    return { isTrue, p };
  }, [seed, pi, pw, delta]);

  const lo = mode === 'edge' ? 0.8 * alpha : 0;
  // estado: 0 acierto (efecto real, significativo), 1 falso positivo, 2 efecto perdido, 3 nula no significativa
  const cells = useMemo(() => {
    const out: { state: number; counted: boolean }[] = [];
    for (let i = 0; i < N; i++) {
      const sig = lab.p[i] <= alpha;
      const state = sig ? (lab.isTrue[i] ? 0 : 1) : lab.isTrue[i] ? 2 : 3;
      out.push({ state, counted: sig && lab.p[i] > lo });
    }
    if (sorted) out.sort((a, b) => Number(b.counted) - Number(a.counted) || a.state - b.state);
    return out;
  }, [lab, alpha, lo, sorted]);

  let tp = 0;
  let fp = 0;
  let missed = 0;
  for (const c of cells) {
    if (c.counted) c.state === 0 ? tp++ : fp++;
    if (c.state === 2) missed++;
  }
  const sig = tp + fp;
  const fprSim = sig ? fp / sig : NaN;

  const pNullWin = mode === 'edge' ? alpha - 0.8 * alpha : alpha;
  const pAltWin = mode === 'edge' ? powerAt(alpha, delta) - powerAt(0.8 * alpha, delta) : powerAt(alpha, delta);
  const fprTheory = ((1 - pi) * pNullWin) / ((1 - pi) * pNullWin + pi * pAltWin);

  const rows = Math.ceil(N / COLS);
  const cell = Math.max(4, (w - 8) / COLS);
  const hgt = Math.round(rows * cell + 8);
  const rad = cell * 0.36;

  const STYLE = [
    { fill: 'var(--viz-3)', stroke: 'none' },
    { fill: 'var(--viz-8)', stroke: 'none' },
    { fill: 'none', stroke: 'var(--viz-3)' },
    { fill: 'var(--ink-3)', stroke: 'none' },
  ];

  const reset = () => {
    setPi(0.1);
    setPw(0.8);
    setAlphaS('0.05');
    setMode('all');
    setSorted(true);
    setSeed(1);
  };

  const bad = fprTheory > 0.3;
  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Leave power at 0.8 and lower $\\pi$ towards 0.01. Then return to $\\pi = 0.1$ and switch to nearly significant results only." : "Deja la potencia en 0.8 y baja $\\pi$ hacia 0.01. Luego vuelve a $\\pi = 0.1$ y cambia a «solo los casi significativos»."}
      controls={
        <>
          <Slider label={en ? "Fraction of true hypotheses $\\pi$" : "Fracción de hipótesis ciertas $\\pi$"} value={pi} min={0.01} max={0.9} step={0.01} onChange={setPi} format={(v) => pctf(v, 0)} color="var(--viz-3)" />
          <Slider label={en ? "Power $1 - \\beta$ of each test" : "Potencia $1 - \\beta$ de cada ensayo"} value={pw} min={0.1} max={0.99} step={0.01} onChange={setPw} format={(v) => f2(v, 2)} color="var(--viz-1)" />
          <Segmented label={en ? "Level $\\alpha$" : "Nivel $\\alpha$"} value={alphaS} options={ALPHA_OPTS} onChange={setAlphaS} />
          <Segmented label={en ? "What to count" : "Qué se cuenta"} value={mode} options={MODE_OPTS.map(o => ({ ...o, label: en ? (o.value === 'all' ? 'All significant results' : 'Only nearly significant results') : o.label }))} onChange={setMode} />
          <Toggle label={en ? "Group by outcome" : "Agrupar por resultado"} checked={sorted} onChange={setSorted} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Repeat the experiment' : 'Repetir el laboratorio'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Hypotheses tested | true" : "Hipótesis ensayadas | ciertas"} value={`${N} | ${lab.isTrue.reduce((s, v) => s + v, 0)}`} />
          <Readout label={mode === 'edge' ? `${en ? 'Counted' : 'Contados'}: $${f2(0.8 * alpha, 4)} < p \\le ${f2(alpha, 3)}$` : `${en ? 'Significant' : 'Significativos'} ($p \\le ${f2(alpha, 3)}$)`} value={en ? `${sig}  (${tp} true, ${fp} false)` : `${sig}  (${tp} reales, ${fp} falsos)`} />
          <Readout label={en ? "False positives among these: this batch | formula" : "Falsos positivos entre ellos: esta tanda | fórmula"} value={`${Number.isFinite(fprSim) ? pctf(fprSim, 0) : (en ? 'no data' : 'sin datos')} | ${pctf(fprTheory, 1)}`} emphasis color={bad ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "True effects missed" : "Efectos reales que se pierden"} value={en ? `${missed} of ${lab.isTrue.reduce((s, v) => s + v, 0)}` : `${missed} de ${lab.isTrue.reduce((s, v) => s + v, 0)}`} />
          {bad && (
            <Callout tone="warn">
              <RichText text={en ? `More than ${Math.floor(fprTheory * 10)} in 10 “discoveries” are false even though each test has $\\alpha = ${f2(alpha, 3)}$. Level $\\alpha$ controls $\\Pr(\\text{reject} \\given H_0)$, not $\\Pr(H_0 \\given \\text{reject})$.` : `Más de ${Math.floor(fprTheory * 10)} de cada 10 «descubrimientos» son falsos aunque cada test tenga $\\alpha = ${f2(alpha, 3)}$. El nivel $\\alpha$ controla $\\Pr(\\text{rechazar} \\given H_0)$, no $\\Pr(H_0 \\given \\text{rechazar})$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `1000 hypotheses tested with a two-sided $z$ test at level $\\alpha = ${f2(alpha, 3)}$ and power ${f2(pw, 2)} when an effect exists` : `1000 hipótesis ensayadas con un contraste $z$ bilateral de nivel $\\alpha = ${f2(alpha, 3)}$ y potencia ${f2(pw, 2)} cuando hay efecto`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${Math.round(w)} ${hgt}`} width={w} height={hgt} role="img" aria-label={en ? "Grid of one thousand hypotheses colored as true findings, false positives, missed effects or unrejected nulls" : "Cuadrícula de mil hipótesis coloreadas según sean un acierto, un falso positivo, un efecto perdido o una nula no rechazada"} style={{ display: 'block', maxWidth: '100%' }}>
          {cells.map((c, i) => {
            const r = Math.floor(i / COLS);
            const k = i % COLS;
            const s = STYLE[c.state];
            const dim = (mode === 'edge' && !c.counted && c.state <= 1) || (mode === 'edge' && c.state > 1);
            return <circle key={i} cx={Math.round((4 + (k + 0.5) * cell) * 100) / 100} cy={Math.round((4 + (r + 0.5) * cell) * 100) / 100} r={Math.round((c.state === 3 ? rad * 0.65 : rad) * 100) / 100} fill={s.fill} stroke={s.stroke} strokeWidth={1.3} opacity={dim ? 0.22 : c.state === 3 ? 0.5 : 1} />;
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.3rem', display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
        {[
          { label: en ? 'true finding' : 'hallazgo real', fill: 'var(--viz-3)', stroke: 'none', r: 4.5, op: 1 },
          { label: en ? 'false positive' : 'falso positivo', fill: 'var(--viz-8)', stroke: 'none', r: 4.5, op: 1 },
          { label: en ? 'undetected true effect' : 'efecto real no detectado', fill: 'none', stroke: 'var(--viz-3)', r: 4, op: 1 },
          { label: en ? 'null not rejected' : 'nula no rechazada', fill: 'var(--ink-3)', stroke: 'none', r: 3, op: 0.5 },
        ].map((it) => (
          <span key={it.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
              <circle cx={6} cy={6} r={it.r} fill={it.fill} stroke={it.stroke} strokeWidth={1.4} opacity={it.op} />
            </svg>
            {it.label}
          </span>
        ))}
      </div>
    </Widget>
  );
}
