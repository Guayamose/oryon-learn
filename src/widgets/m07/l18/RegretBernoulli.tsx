import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, num, useWidth, useNarrow } from '@/widgets/kit';
import { LOG2E, bernLogShtarkov, bernMaxLogLik, betaMixLogProb, niceTicks, px } from './lib';

/*
  Interactivo 2 de m07-l18: regret de los códigos universales para la familia de Bernoulli.
  Pregunta: ¿cuántos bits de más paga un código universal frente al mejor θ elegido a posteriori, y para qué secuencias?
  Panel superior: regret (bits) en función del número de unos k para una longitud n: Laplace (mezcla Beta(1,1)),
  Krichevsky-Trofimov (mezcla Beta(½,½), la de Jeffreys) y NML (plano, igual a log₂ Cₙ).
  Panel inferior: el peor caso de cada uno frente a n en escala logarítmica, con la referencia ½ log₂(πn/2):
  Laplace crece con pendiente 1 (log₂(n+1)), KT y NML con pendiente ½.
*/

const N_LO = 1;
const N_HI = 4096;
const C_LAPLACE = 'var(--viz-2)';
const C_KT = 'var(--viz-3)';
const C_NML = 'var(--viz-7)';

function regrets(n: number, k: number) {
  const ml = bernMaxLogLik(n, k);
  return {
    lap: (ml - betaMixLogProb(n, k, 1)) * LOG2E,
    kt: (ml - betaMixLogProb(n, k, 0.5)) * LOG2E,
  };
}

/** Peor caso de cada código para una longitud n (barrido completo de k; el de las mezclas sale en k = 0). */
function worst(n: number) {
  let lap = 0;
  let kt = 0;
  for (let k = 0; k <= n; k++) {
    const r = regrets(n, k);
    lap = Math.max(lap, r.lap);
    kt = Math.max(kt, r.kt);
  }
  return { lap, kt, nml: bernLogShtarkov(n) * LOG2E };
}

export default function RegretBernoulli({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ln, setLn] = useState(Math.log2(40));
  const [kf, setKf] = useState(0.25);
  const [asym, setAsym] = useState(true);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const n = Math.max(1, Math.round(2 ** ln));
  const k = Math.round(kf * n);
  const logC = useMemo(() => bernLogShtarkov(n) * LOG2E, [n]);
  const curves = useMemo(() => {
    const out: { k: number; lap: number; kt: number }[] = [];
    for (let j = 0; j <= n; j++) out.push({ k: j, ...regrets(n, j) });
    return out;
  }, [n]);
  const worstGrid = useMemo(() => {
    const g: { n: number; lap: number; kt: number; nml: number }[] = [];
    const M = 48;
    for (let i = 0; i <= M; i++) {
      const nn = Math.round(2 ** ((Math.log2(N_HI) * i) / M));
      if (g.length && g[g.length - 1].n === nn) continue;
      g.push({ n: nn, ...worst(nn) });
    }
    return g;
  }, []);
  const here = curves[k];
  const wNow = useMemo(() => worst(n), [n]);
  const asymNow = 0.5 * Math.log2((Math.PI * n) / 2);

  // ---------- geometría ----------
  const m = { l: 40, r: 14 };
  const plotW = w - m.l - m.r;
  const hA = narrow ? 170 : 200;
  const topA = 8;
  const gap = 64;
  const topB = topA + hA + gap;
  const hB = narrow ? 150 : 170;
  const H = topB + hB + 36;

  const yMaxA = Math.max(2, wNow.lap) * 1.08;
  const XA = (j: number) => px(m.l + (n === 0 ? 0 : (j / n) * plotW));
  const YA = (v: number) => px(topA + hA * (1 - Math.max(0, Math.min(v, yMaxA)) / yMaxA));
  const pathA = (key: 'lap' | 'kt') => curves.map((c, i) => `${i ? 'L' : 'M'}${XA(c.k)},${YA(c[key])}`).join('');

  const yMaxB = worstGrid[worstGrid.length - 1].lap * 1.06;
  const XB = (nn: number) => px(m.l + (Math.log2(nn) / Math.log2(N_HI)) * plotW);
  const YB = (v: number) => px(topB + hB * (1 - Math.max(0, Math.min(v, yMaxB)) / yMaxB));
  const pathB = (key: 'lap' | 'kt' | 'nml') => worstGrid.map((g, i) => `${i ? 'L' : 'M'}${XB(g.n)},${YB(g[key])}`).join('');
  const labelAt = worstGrid.reduce((a, g) => (Math.abs(Math.log2(g.n) - 9) < Math.abs(Math.log2(a.n) - 9) ? g : a));
  const asymPath = worstGrid
    .filter((g) => g.n >= 2)
    .map((g, i) => `${i ? 'L' : 'M'}${XB(g.n)},${YB(0.5 * Math.log2((Math.PI * g.n) / 2))}`)
    .join('');

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const title = { font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };
  const kTicks = niceTicks(0, n, narrow ? 4 : 6).filter((t) => Number.isInteger(t));

  const note =
    k === 0 || k === n
      ? { tone: 'warn' as const, text: en ? `Constant sequence: Laplace pays $\\log_2(n+1) = ${num(here.lap, 2)}$ bits, more than twice the center. KT pays ${num(here.kt - logC, 2)} bits more than NML, and NML the same as for any other sequence.` : `Secuencia constante: Laplace paga $\\log_2(n+1) = ${num(here.lap, 2)}$ bits, más del doble que en el centro. KT paga ${num(here.kt - logC, 2)} bits más que NML y NML lo mismo que en cualquier otra secuencia.` }
      : Math.abs(k - n / 2) <= n * 0.1
        ? { tone: 'info' as const, text: en ? `Near $k = n/2$ both mixtures pay less than NML: KT pays ${num(logC - here.kt, 2)} fewer bits. But minimax regret is the worst case, not one sequence.` : `Cerca de $k = n/2$ las dos mezclas pagan menos que NML: KT, ${num(logC - here.kt, 2)} bits menos. Pero el regret minimax es el del peor caso, no el de una secuencia.` }
        : null;

  return (
    <Widget
      onReset={() => {
        setLn(Math.log2(40));
        setKf(0.25);
        setAsym(true);
      }}
      hint={en ? "Move $n$ and choose the proportion of ones. Notice the extremes $k = 0$ and $k = n$: they determine minimax regret." : "Mueve $n$ y elige la proporción de unos. Fíjate en los extremos $k = 0$ y $k = n$: ahí se decide el regret minimax."}
      controls={
        <>
          <Slider label={en ? "Length $n$" : "Longitud $n$"} value={ln} min={Math.log2(N_LO)} max={Math.log2(1024)} step={0.01} onChange={setLn} format={() => String(n)} />
          <Slider label={en ? "Ones $k$" : "Unos $k$"} value={kf} min={0} max={1} step={0.001} onChange={setKf} format={() => `${k} ${en ? 'of' : 'de'} ${n}`} color="var(--viz-1)" />
          <Toggle label={en ? "Asymptotic reference" : "Referencia asintótica"} checked={asym} onChange={setAsym} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Laplace at this $k$" : "Laplace en esta $k$"} value={num(here.lap, 3)} color={C_LAPLACE} />
          <Readout label={en ? "KT at this $k$" : "KT en esta $k$"} value={num(here.kt, 3)} color={C_KT} />
          <Readout label="NML, $\log_2 C_n$" value={num(logC, 3)} color={C_NML} emphasis />
          <Readout label={en ? "Laplace worst case" : "Peor caso de Laplace"} value={num(wNow.lap, 3)} color={C_LAPLACE} />
          <Readout label={en ? "KT worst case" : "Peor caso de KT"} value={num(wNow.kt, 3)} color={C_KT} />
          <Readout label="$\tfrac12\log_2(\pi n/2)$" value={num(asymNow, 3)} color="var(--ink-2)" />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Laplace, KT and NML regret versus number of ones and worst case versus length" : "Regret de Laplace, KT y NML según el número de unos y su peor caso según la longitud"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---------- panel A ---------- */}
          {niceTicks(0, yMaxA, 4).map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YA(t)} y2={YA(t)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={YA(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, t % 1 === 0 ? 0 : 1)}
              </text>
            </g>
          ))}
          {kTicks.map((t) => (
            <text key={t} x={XA(t)} y={topA + hA + 15} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={topA + hA + 31} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? `number of ones k in sequence (n = ${n})` : `número de unos k en la secuencia (n = ${n})`}
          </text>
          <text x={m.l + 12} y={topA + 12} style={{ ...txt, fontStyle: 'italic', ...halo }}>
            regret (bits)
          </text>
          {asym && n >= 2 && <line x1={m.l} x2={w - m.r} y1={YA(asymNow)} y2={YA(asymNow)} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="5 4" />}
          <line x1={m.l} x2={w - m.r} y1={YA(logC)} y2={YA(logC)} stroke={C_NML} strokeWidth={2.75} />
          <path d={pathA('lap')} fill="none" stroke={C_LAPLACE} strokeWidth={2.5} strokeLinejoin="round" />
          <path d={pathA('kt')} fill="none" stroke={C_KT} strokeWidth={2.5} strokeLinejoin="round" />
          {n <= 64 &&
            curves.map((c) => (
              <g key={c.k}>
                <circle cx={XA(c.k)} cy={YA(c.lap)} r={2.2} fill={C_LAPLACE} />
                <circle cx={XA(c.k)} cy={YA(c.kt)} r={2.2} fill={C_KT} />
              </g>
            ))}
          <line x1={XA(k)} x2={XA(k)} y1={topA} y2={topA + hA} stroke="var(--viz-1)" strokeWidth={1.5} strokeDasharray="2 3" />
          <circle cx={XA(k)} cy={YA(here.lap)} r={5} fill={C_LAPLACE} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={XA(k)} cy={YA(here.kt)} r={5} fill={C_KT} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={XA(k)} cy={YA(logC)} r={5} fill={C_NML} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <line x1={m.l} x2={w - m.r} y1={topA + hA} y2={topA + hA} stroke="var(--viz-axis)" strokeWidth={1.25} />

          {/* ---------- panel B ---------- */}
          <text x={m.l - 36} y={topB - 16} style={title}>
            {en ? 'Worst case versus length' : 'Peor caso según la longitud'}
          </text>
          {niceTicks(0, yMaxB, 4).map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YB(t)} y2={YB(t)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={YB(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 0)}
              </text>
            </g>
          ))}
          {[1, 4, 16, 64, 256, 1024, 4096].map((t) => (
            <text key={t} x={XB(t)} y={topB + hB + 15} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={H - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'n (logarithmic scale)' : 'n (escala logarítmica)'}
          </text>
          {asym && <path d={asymPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="5 4" />}
          <path d={pathB('lap')} fill="none" stroke={C_LAPLACE} strokeWidth={2.25} />
          <path d={pathB('kt')} fill="none" stroke={C_KT} strokeWidth={2.25} />
          <path d={pathB('nml')} fill="none" stroke={C_NML} strokeWidth={2.25} />
          <line x1={XB(n)} x2={XB(n)} y1={topB} y2={topB + hB} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="2 3" />
          <text x={XB(labelAt.n)} y={px(YB(labelAt.lap) - 10)} textAnchor="end" style={{ ...txt, fill: C_LAPLACE, fontWeight: 600, ...halo }}>
            {en ? 'slope 1' : 'pendiente 1'}
          </text>
          <text x={XB(labelAt.n)} y={px(YB(labelAt.nml) + 18)} textAnchor="start" style={{ ...txt, fill: C_NML, fontWeight: 600, ...halo }}>
            {en ? 'slope ½' : 'pendiente ½'}
          </text>
          <line x1={m.l} x2={w - m.r} y1={topB + hB} y2={topB + hB} stroke="var(--viz-axis)" strokeWidth={1.25} />
        </svg>
        <Legend
          items={[
            { label: 'Laplace, Beta(1, 1)', color: C_LAPLACE, kind: 'line' },
            { label: 'KT, Beta(½, ½)', color: C_KT, kind: 'line' },
            { label: 'NML: $\\log_2 C_n$', color: C_NML, kind: 'line' },
            ...(asym ? [{ label: '$\\tfrac12\\log_2(\\pi n/2)$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
