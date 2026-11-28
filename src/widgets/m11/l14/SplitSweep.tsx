import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, makeRng, SvgText, panelTitle } from './lib';

/*
  Interactivo 3 de m11-l14: el barrido del mejor corte (regresión, pérdida cuadrática).
  Pregunta: ¿cómo se evalúan los n − 1 umbrales de una variable en tiempo lineal tras ordenar?
  Un cursor avanza punto a punto por los datos ordenados. En cada paso pasa un punto de la derecha a la izquierda y
  se actualizan en O(1) los estadísticos (n_L, S_L) y (n_R, S_R); la reducción de la suma de cuadrados es
  Δ = S_L²/n_L + S_R²/n_R − S²/n. La curva de Δ se dibuja a medida que avanza y el máximo queda marcado.
  Descubre: el barrido hace n − 1 actualizaciones donde el cálculo ingenuo haría (n − 1)·n sumas; y con datos de
  puro ruido la curva también tiene un máximo (el árbol siempre encuentra «algo»).
  Datos: modelos explícitos con semilla fija: x uniforme en [0, 10] y y = m(x) + ruido N(0, 0.45²), con m un escalón
  (1 + 0.12x + 1.8·[x > 6]), una rampa (0.35x) o una constante (2).
*/

type Kind = 'escalon' | 'rampa' | 'ruido';
const N = 24;
const MEAN: Record<Kind, (x: number) => number> = {
  escalon: (x) => 1 + 0.12 * x + (x > 6 ? 1.8 : 0),
  rampa: (x) => 0.35 * x,
  ruido: () => 2,
};

function makeData(kind: Kind) {
  const g = makeRng(kind === 'escalon' ? 3 : kind === 'rampa' ? 4 : 8);
  const xs = Array.from({ length: N }, () => 10 * g.uniform()).sort((a, b) => a - b);
  return xs.map((x) => ({ x, y: MEAN[kind](x) + 0.45 * g.normal() }));
}

export default function SplitSweep({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const [kind, setKind] = useState<Kind>('escalon');
  const data = useMemo(() => makeData(kind), [kind]);
  const st = useStepper(N - 1, { interval: 420 });
  const k = st.step; // k + 1 puntos a la izquierda
  useEffect(() => {
    st.setStep(9);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // barrido completo (para la curva y el máximo); el widget solo muestra hasta el paso actual
  const sweep = useMemo(() => {
    const S = data.reduce((s, p) => s + p.y, 0);
    const Q = data.reduce((s, p) => s + p.y * p.y, 0);
    const out: { t: number; nl: number; sl: number; nr: number; sr: number; d: number }[] = [];
    let sl = 0;
    for (let i = 0; i < N - 1; i++) {
      sl += data[i].y; // actualización O(1)
      const nl = i + 1;
      const nr = N - nl;
      const sr = S - sl;
      out.push({ t: (data[i].x + data[i + 1].x) / 2, nl, sl, nr, sr, d: (sl * sl) / nl + (sr * sr) / nr - (S * S) / N });
    }
    const sse = Q - (S * S) / N;
    return { S, sse, out };
  }, [data]);

  const cur = sweep.out[k];
  let bestSoFar = 0;
  for (let i = 1; i <= k; i++) if (sweep.out[i].d > sweep.out[bestSoFar].d) bestSoFar = i;
  let best = 0;
  for (let i = 1; i < N - 1; i++) if (sweep.out[i].d > sweep.out[best].d) best = i;
  const done = k >= N - 2;

  const W = Math.max(260, w);
  const H1 = narrow ? 190 : 220;
  const H2 = narrow ? 120 : 140;
  const m = { l: 34, r: 12, t: 10, b: 22 };
  const ys = data.map((p) => p.y);
  const y0 = Math.floor(Math.min(...ys) - 0.3);
  const y1 = Math.ceil(Math.max(...ys) + 0.3);
  const sx = (x: number) => r2(m.l + (x / 10) * (W - m.l - m.r));
  const sy = (y: number) => r2(H1 - m.b - ((y - y0) / (y1 - y0)) * (H1 - m.t - m.b));
  const dmax = Math.max(...sweep.out.map((o) => o.d), 1e-9) * 1.12;
  const gy = (d: number) => r2(H2 - m.b - (d / dmax) * (H2 - m.t - m.b));
  const meanL = cur.sl / cur.nl;
  const meanR = cur.sr / cur.nr;
  const L_COL = 'var(--viz-7)';
  const R_COL = 'var(--viz-3)';

  const reset = () => {
    setKind('escalon');
    st.setPlaying(false);
    st.setStep(9);
  };

  const msg = done
    ? kind === 'ruido'
      ? (en ? `With no signal, the maximum still reduces the sum of squares by ${num((100 * sweep.out[best].d) / sweep.sse, 1)}%: the sweep always finds a split, even in pure noise.` : `Sin ninguna señal, el máximo de la curva reduce igualmente la suma de cuadrados un ${num((100 * sweep.out[best].d) / sweep.sse, 1)} %: el barrido siempre encuentra un corte, aunque solo sea ruido.`)
      : (en ? `Maximum at $t = ${num(sweep.out[best].t, 2)}$: the split reduces the sum of squares from ${num(sweep.sse, 2)} to ${num(sweep.sse - sweep.out[best].d, 2)} (${num((100 * sweep.out[best].d) / sweep.sse, 1)}%).` : `Máximo en $t = ${num(sweep.out[best].t, 2)}$: el corte reduce la suma de cuadrados de ${num(sweep.sse, 2)} a ${num(sweep.sse - sweep.out[best].d, 2)} (${num((100 * sweep.out[best].d) / sweep.sse, 1)} %).`)
    : (en ? `Step ${k + 1} of ${N - 1}: the point crossing the cursor changes $S_L$, $S_R$, $n_L$ and $n_R$ with one addition. Play to the end.` : `Paso ${k + 1} de ${N - 1}: el punto que cruza el cursor solo cambia $S_L$, $S_R$, $n_L$ y $n_R$ en una suma. Reproduce hasta el final.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Play or advance step by step: the cursor traverses sorted points, and the lower curve shows the reduction in sum of squares at each threshold." : "Reproduce o avanza paso a paso: el cursor recorre los puntos ordenados y la curva de abajo es la reducción de la suma de cuadrados en cada umbral."}
      controls={
        <>
          <Player stepper={st} label={(s) => `${s + 1} ${en ? 'on the left' : 'a la izquierda'}`} />
          <Segmented
            label={en ? "Data" : "Datos"}
            value={kind}
            onChange={(v) => {
              setKind(v);
              st.setPlaying(false);
              st.setStep(9);
            }}
            options={[
              { value: 'escalon', label: en ? "Step" : "Escalón" },
              { value: 'rampa', label: en ? "Ramp" : "Rampa" },
              { value: 'ruido', label: en ? "Noise only" : "Solo ruido" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Threshold $t$ (midpoint)" : "Umbral $t$ (punto medio)"} value={num(cur.t, 2)} />
          <Readout label={en ? "$n_L$ and $S_L$" : "$n_L$ y $S_L$"} value={`${cur.nl} ${en ? 'and' : 'y'} ${num(cur.sl, 2)}`} color={L_COL} />
          <Readout label={en ? "$n_R$ and $S_R = S - S_L$" : "$n_R$ y $S_R = S - S_L$"} value={`${cur.nr} ${en ? 'and' : 'y'} ${num(cur.sr, 2)}`} color={R_COL} />
          <Readout label={en ? "Gain $\\Delta(t)$" : "Ganancia $\\Delta(t)$"} value={num(cur.d, 3)} emphasis />
          <Readout label={en ? "Best threshold" : "Mejor umbral"}value={`${num(sweep.out[bestSoFar].t, 2)} (Δ = ${num(sweep.out[bestSoFar].d, 2)})`} color="var(--accent)" />
          <Readout label={en ? "Additions: sweep / from scratch" : "Sumas: barrido / desde cero"} value={`${k + 1} / ${(k + 1) * N}`} />
          <Callout tone={done ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Data sorted by $x$, cursor and means on each side" : "Datos ordenados por $x$, cursor y medias de cada lado"} />
        </div>
        <svg viewBox={`0 0 ${W} ${H1}`} width={W} height={H1} role="img" aria-label={en ? "Data with sweep cursor" : "Datos con el cursor del barrido"} style={{ display: 'block', maxWidth: '100%' }}>
          {[y0, (y0 + y1) / 2, y1].map((v) => (
            <g key={v}>
              <line x1={m.l} x2={W - m.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" />
              <SvgText x={m.l - 5} y={sy(v) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
                {num(v, 1)}
              </SvgText>
            </g>
          ))}
          {[0, 2, 4, 6, 8, 10].map((v) => (
            <SvgText key={v} x={sx(v)} y={H1 - 6} anchor="middle" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
              {String(v)}
            </SvgText>
          ))}
          <line x1={m.l} x2={W - m.r} y1={sy(sweep.S / N)} y2={sy(sweep.S / N)} stroke="var(--ink-3)" strokeDasharray="4 3" />
          <rect x={m.l} y={m.t} width={r2(sx(cur.t) - m.l)} height={r2(H1 - m.t - m.b)} fill={L_COL} fillOpacity={0.06} />
          <line x1={m.l} x2={sx(cur.t)} y1={sy(meanL)} y2={sy(meanL)} stroke={L_COL} strokeWidth={2.4} />
          <line x1={sx(cur.t)} x2={W - m.r} y1={sy(meanR)} y2={sy(meanR)} stroke={R_COL} strokeWidth={2.4} />
          {data.map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} fill={i <= k ? L_COL : R_COL} stroke="var(--viz-surface)" strokeWidth={1.2} />
          ))}
          <line x1={sx(cur.t)} x2={sx(cur.t)} y1={m.t} y2={H1 - m.b} stroke="var(--ink)" strokeWidth={1.8} />
          <SvgText x={sx(cur.t) + 4} y={m.t + 10} size={10.5} color="var(--ink)">
            {`t = ${cur.t.toFixed(2)}`}
          </SvgText>
        </svg>
        <div style={{ ...panelTitle, marginTop: 6 }}>
          <RichText text={en ? "Reduction in sum of squares $\\Delta(t)$, drawn as the cursor moves" : "Reducción de la suma de cuadrados $\\Delta(t)$, dibujada a medida que avanza el cursor"} />
        </div>
        <svg viewBox={`0 0 ${W} ${H2}`} width={W} height={H2} role="img" aria-label={en ? "Sweep gain curve" : "Curva de ganancia del barrido"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={m.l} x2={W - m.r} y1={gy(0)} y2={gy(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
          <SvgText x={m.l - 5} y={gy(0) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
            0
          </SvgText>
          <SvgText x={m.l - 5} y={gy(dmax / 1.12) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
            {num(dmax / 1.12, 1)}
          </SvgText>
          <line x1={m.l} x2={W - m.r} y1={gy(dmax / 1.12)} y2={gy(dmax / 1.12)} stroke="var(--viz-grid)" />
          <polyline
            points={sweep.out
              .slice(0, k + 1)
              .map((o) => `${sx(o.t)},${gy(o.d)}`)
              .join(' ')}
            fill="none"
            stroke="var(--ink-2)"
            strokeWidth={2}
          />
          {sweep.out.slice(0, k + 1).map((o, i) => (
            <circle key={i} cx={sx(o.t)} cy={gy(o.d)} r={2.4} fill="var(--ink-2)" />
          ))}
          <circle cx={sx(sweep.out[bestSoFar].t)} cy={gy(sweep.out[bestSoFar].d)} r={5.5} fill="none" stroke="var(--accent)" strokeWidth={2} />
          {done && (
            <SvgText x={Math.min(sx(sweep.out[best].t) + 8, W - 92)} y={Math.max(14, gy(sweep.out[best].d) - 4)} size={10.5} color="var(--accent)">
              corte de CART
            </SvgText>
          )}
          <line x1={sx(cur.t)} x2={sx(cur.t)} y1={m.t} y2={H2 - m.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="3 3" />
        </svg>
        <Legend
          items={[
            { label: en ? "points and mean on left" : "puntos y media a la izquierda", color: L_COL, kind: 'dot' },
            { label: en ? "points and mean on right" : "puntos y media a la derecha", color: R_COL, kind: 'dot' },
            { label: en ? "overall mean" : "media global", color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? "best threshold so far" : "mejor umbral hasta ahora", color: 'var(--accent)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
