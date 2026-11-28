import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, logScaleOf, linearTicks, num, panelTitle, r2, clamp } from './lib';
import { stabilityPaths, B, N, P, TRUE_IDX, LAMBDA_MIN_RATIO, type StabResult } from './lasso';

/*
  Interactivo 3 de m11-l23: caminos de estabilidad.
  Pregunta: ¿qué variables selecciona el lasso de forma sistemática y cuáles solo en algunas muestras?
  Modelo explícito (ver lasso.ts): n = 100, p = 60 con correlación AR(1) ρ entre vecinas, 5 variables reales y 55 de ruido.
  Para cada λ de una rejilla, cada curva es la frecuencia con la que el lasso selecciona la variable en B = 80 submuestras
  de la mitad de los datos. El umbral π_thr y el extremo λ_min de Λ son del lector; la cota es la de Meinshausen y Bühlmann.
*/

const C_TRUE = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];
const SUB = ['₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
const name = (j: number) => `x${String(j + 1).split('').map((c) => SUB[+c - 1] ?? '₀').join('')}`;

export default function StabilityPaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [rho, setRho] = useState<'0' | '0.6' | '0.9'>('0.6');
  const [sigma, setSigma] = useState(1.5);
  const [seed, setSeed] = useState(1);
  const [thr, setThr] = useState(0.8);
  const [lIdx, setLIdx] = useState(13);
  const [res, setRes] = useState<StabResult | null>(null);
  const [busy, setBusy] = useState(true);
  const svgEl = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);

  useEffect(() => {
    setBusy(true);
    const id = window.setTimeout(() => {
      setRes(stabilityPaths(Number(rho), sigma, seed));
      setBusy(false);
    }, 30);
    return () => window.clearTimeout(id);
  }, [rho, sigma, seed]);

  const reset = () => {
    setRho('0.6');
    setSigma(1.5);
    setSeed(1);
    setThr(0.8);
    setLIdx(13);
  };

  const H = narrow ? 300 : 340;
  const mg = { l: 44, r: 14, t: 14, b: 40 };
  const sx = logScaleOf(1, LAMBDA_MIN_RATIO, mg.l, w - mg.r);
  const sy = scaleOf(1, 0, mg.t, H - mg.b);
  const trueSet = new Set(TRUE_IDX);

  // cálculos de la estabilidad
  let stable: number[] = [];
  let qL = NaN;
  let pmax: number[] = [];
  let fullSel: number[] = [];
  let bound = NaN;
  if (res) {
    pmax = Array.from({ length: P }, (_, j) => {
      let m = 0;
      for (let l = 0; l <= lIdx; l++) m = Math.max(m, res.pi[l][j]);
      return m;
    });
    stable = pmax.map((v, j) => (v >= thr - 1e-9 ? j : -1)).filter((j) => j >= 0);
    let s = 0;
    for (let b = 0; b < B; b++) s += res.union[lIdx][b];
    qL = s / B;
    bound = (qL * qL) / ((2 * thr - 1) * P);
    fullSel = Array.from(res.full[lIdx]).map((v, j) => (v ? j : -1)).filter((j) => j >= 0);
  }
  const stableFP = stable.filter((j) => !trueSet.has(j)).length;
  const stableTP = stable.length - stableFP;
  const fullFP = fullSel.filter((j) => !trueSet.has(j)).length;
  const fullTP = fullSel.length - fullFP;

  const setThrFromEvent = (e: { clientY: number }) => {
    const el = svgEl.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const yy = ((e.clientY - box.top) / box.height) * H;
    const v = 1 - (yy - mg.t) / (H - mg.b - mg.t);
    setThr(clamp(Math.round(v * 100) / 100, 0.55, 1));
  };

  const grid = res ? res.ratios : [];
  const lineFor = (j: number) => grid.map((q, l) => `${sx(q)},${sy(res!.pi[l][j])}`).join(' ');
  const xLo = grid.length ? sx(grid[lIdx]) : mg.l;

  // Punto donde la curva de cada variable estable cruza el umbral por primera vez (interpolación en escala logarítmica).
  const marks = res
    ? stable
        .map((j) => {
          let l = 0;
          while (l <= lIdx && res.pi[l][j] < thr - 1e-9) l++;
          let x = sx(grid[l]);
          if (l > 0) {
            const a = res.pi[l - 1][j];
            const b = res.pi[l][j];
            const f = b > a ? (thr - a) / (b - a) : 1;
            x = r2(sx(grid[l - 1]) + f * (sx(grid[l]) - sx(grid[l - 1])));
          }
          return { j, x, t: TRUE_IDX.indexOf(j) };
        })
        .sort((a, b) => a.x - b.x)
    : [];
  const labelUp: boolean[] = [];
  marks.forEach((m, i) => {
    labelUp.push(i === 0 || m.x - marks[i - 1].x > 30 ? true : !labelUp[i - 1]);
  });

  const status = (() => {
    if (english && res) {
      if (fullFP > 0 && stableFP === 0 && stableTP === TRUE_IDX.length) return { tone: 'good' as const, text: `Lasso with all data and minimum lambda selects ${fullSel.length} features, ${fullFP} noise. The stable set has ${stable.length}: all five true and no false features. Under these assumptions the bound on expected false positives is ${num(bound, 2)}: a guarantee, not a prediction.` };
      if (stableFP > 0) return { tone: 'warn' as const, text: `At threshold ${num(thr, 2)}, ${stableFP} noise features enter. Raise the threshold: the bound falls as 1/(2πthr − 1), and noise curves, rarely above 0.8 except at very small lambda, stay out.` };
      if (stableTP < TRUE_IDX.length) return { tone: 'info' as const, text: `${TRUE_IDX.length - stableTP} true feature(s) are lost: their coefficient is small relative to noise or they share selection with highly correlated neighbors, neither reaching the threshold. Lower the threshold or inspect the missing feature’s path.` };
      return { tone: 'info' as const, text: `Stable set: ${stable.length} features, ${stableTP} true and ${stableFP} false.` };
    }
    if (!res) return null;
    if (fullFP > 0 && stableFP === 0 && stableTP === TRUE_IDX.length)
      return { tone: 'good' as const, text: `El lasso con todos los datos y $\\lambda_{\\min}$ elige ${fullSel.length} variables, ${fullFP} de ruido. El conjunto estable tiene ${stable.length}: las 5 reales y ninguna falsa. La cota dice que, con estas hipótesis, el número esperado de falsos positivos es como mucho ${num(bound, 2)}: una garantía, no una predicción.` };
    if (stableFP > 0)
      return { tone: 'warn' as const, text: `Con $\\pi_{\\text{thr}} = ${num(thr, 2)}$ entran ${stableFP} variables de ruido. Sube el umbral: la cota baja como $1/(2\\pi_{\\text{thr}} - 1)$ y las curvas de ruido, que rara vez pasan de 0.8 salvo con $\\lambda_{\\min}$ muy pequeño, quedan fuera.` };
    if (stableTP < TRUE_IDX.length)
      return { tone: 'info' as const, text: `Se pierden ${TRUE_IDX.length - stableTP} variable(s) real(es): su coeficiente es pequeño frente al ruido o comparten la selección con vecinas muy correlacionadas, y ninguna de las dos alcanza el umbral. Baja $\\pi_{\\text{thr}}$ o mira el camino de la variable perdida.` };
    return { tone: 'info' as const, text: `Conjunto estable: ${stable.length} variables, ${stableTP} reales y ${stableFP} falsas.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? String.raw`Drag the horizontal line (or use the slider) to change $\pi_{\text{thr}}$ and move $\lambda_{\min}$. Then increase correlation $\rho$ and noise $\sigma$: which features are lost?` : String.raw`Arrastra la línea horizontal (o usa el deslizador) para cambiar $\pi_{\text{thr}}$ y mueve $\lambda_{\min}$. Después sube la correlación $\rho$ y el ruido $\sigma$: ¿quién se pierde?`}
      controls={
        <>
          <Slider label={english ? String.raw`Threshold $\pi_{\text{thr}}$` : String.raw`Umbral $\pi_{\text{thr}}$`} value={thr} min={0.55} max={1} step={0.01} onChange={setThr} format={(v) => num(v, 2)} />
          <Slider label={english ? String.raw`End of $\Lambda$: $\lambda_{\min}/\lambda_{\max}$` : String.raw`Extremo de $\Lambda$: $\lambda_{\min}/\lambda_{\max}$`} value={lIdx} min={2} max={grid.length ? grid.length - 1 : 23} step={1} onChange={setLIdx} format={(v) => (grid.length ? num(grid[v], 3) : '…')} />
          <Segmented
            label={english ? String.raw`Correlation $\rho$ between neighbors` : String.raw`Correlación $\rho$ entre vecinas`}
            value={rho}
            onChange={setRho}
            options={[
              { value: '0', label: '0' },
              { value: '0.6', label: '0.6' },
              { value: '0.9', label: '0.9' },
            ]}
          />
          <Slider label={english ? String.raw`Noise $\sigma$` : String.raw`Ruido $\sigma$`} value={sigma} min={0.5} max={3} step={0.25} onChange={setSigma} format={(v) => num(v, 2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? String.raw`Features selected per subsample in $\Lambda$, $q_\Lambda$` : String.raw`Variables seleccionadas por submuestra en $\Lambda$, $q_\Lambda$`} value={res ? num(qL, 1) : '…'} />
          <Readout label={english ? String.raw`Bound $q_\Lambda^2/((2\pi_{\text{thr}} - 1)\,p)$ on expected false positives` : String.raw`Cota $q_\Lambda^2/((2\pi_{\text{thr}} - 1)\,p)$ de falsos positivos esperados`} value={res ? num(bound, 2) : '…'} emphasis />
          <Readout label={english ? "Stable set (true / false)" : "Conjunto estable (reales / falsas)"} value={res ? `${stable.length} (${stableTP} / ${stableFP})` : '…'} color="var(--viz-1)" />
          <Readout label={english ? String.raw`Lasso with all data and $\lambda_{\min}$ (true / false)` : String.raw`Lasso con todos los datos y $\lambda_{\min}$ (reales / falsas)`} value={res ? `${fullSel.length} (${fullTP} / ${fullFP})` : '…'} color="var(--viz-8)" />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={english ? `Selection frequency of each feature across $B = ${B}$ subsamples of $n/2 = ${N / 2}$ examples versus λ/λmax ($p = ${P}$, 5 true features)${busy ? " · calculating…" : ""}` : `Frecuencia de selección de cada variable en $B = ${B}$ submuestras de $n/2 = ${N / 2}$ ejemplos, frente a $\\lambda/\\lambda_{\\max}$ ($p = ${P}$, 5 variables reales)${busy ? ' · calculando…' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, opacity: busy ? 0.55 : 1, transition: 'opacity 120ms' }}>
        <Frame
          width={w}
          height={H}
          m={mg}
          sx={sx}
          sy={sy}
          xTicks={[1, 0.5, 0.2, 0.1, 0.05].map((v) => ({ v, label: String(v) }))}
          yTicks={linearTicks(0, 1, 5, (v) => num(v, 1))}
          xLabel={english ? "λ / λmax (more features to the right)" : "λ / λmáx (más variables hacia la derecha)"}
          ariaLabel={english ? "Selection frequency of each feature versus lambda, with threshold" : "Frecuencia de selección de cada variable frente a lambda, con umbral"}
          svgRef={(el) => {
            svgEl.current = el;
          }}
          svgProps={{
            style: { display: 'block', maxWidth: '100%', cursor: 'ns-resize' },
            onPointerDown: (e: RPointerEvent<SVGSVGElement>) => {
              if (e.pointerType !== 'mouse') return;
              dragging.current = true;
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              setThrFromEvent(e);
            },
            onPointerMove: (e: RPointerEvent<SVGSVGElement>) => {
              if (dragging.current) setThrFromEvent(e);
            },
            onPointerUp: () => {
              dragging.current = false;
            },
            onClick: (e: RMouseEvent<SVGSVGElement>) => {
              if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') setThrFromEvent(e);
            },
          }}
          clip
        >
          {res && (
            <>
              <rect x={mg.l} y={mg.t} width={Math.max(0, xLo - mg.l)} height={H - mg.t - mg.b} fill="var(--viz-1)" opacity={0.06} />
              <rect x={mg.l} y={sy(1)} width={w - mg.l - mg.r} height={Math.max(0, sy(thr) - sy(1))} fill="var(--viz-1)" opacity={0.07} />
              {pmax.map((v, j) => (trueSet.has(j) ? null : <polyline key={j} points={lineFor(j)} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={stable.includes(j) ? 0.95 : 0.45} />))}
              {TRUE_IDX.map((j, t) => (
                <polyline key={`t${j}`} points={lineFor(j)} fill="none" stroke={C_TRUE[t]} strokeWidth={stable.includes(j) ? 2.8 : 1.8} />
              ))}
              <line x1={xLo} x2={xLo} y1={mg.t} y2={H - mg.b} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
              <SvgText x={xLo + 4} y={H - mg.b - 6} size={10.5} weight={500}>
                λ<tspan baselineShift="sub" fontSize="8">{english ? 'min' : 'mín'}</tspan>
              </SvgText>
              <line x1={mg.l} x2={w - mg.r} y1={sy(thr)} y2={sy(thr)} stroke="var(--viz-8)" strokeWidth={2} />
              <circle cx={w - mg.r - 10} cy={sy(thr)} r={6} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={w - mg.r - 22} y={sy(thr) + (sy(thr) > mg.t + 18 ? -8 : 16)} anchor="end" size={11} color="var(--viz-8)">
                π<tspan baselineShift="sub" fontSize="8">thr</tspan>
                {` = ${num(thr, 2)}`}
              </SvgText>
              {marks.map((m, i) => (
                <g key={`s${m.j}`}>
                  <circle cx={m.x} cy={sy(thr)} r={4.6} fill={m.t >= 0 ? C_TRUE[m.t] : 'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth={1.4} />
                  <SvgText x={m.x} y={sy(thr) + (labelUp[i] && sy(thr) > mg.t + 18 ? -9 : 17)} anchor="middle" size={10.5} color={m.t >= 0 ? C_TRUE[m.t] : 'var(--ink-2)'}>
                    {name(m.j)}
                  </SvgText>
                </g>
              ))}
            </>
          )}
        </Frame>
      </div>
      <Legend
        items={[
          ...TRUE_IDX.map((j, t) => ({ label: english ? `true feature ${name(j)}` : `variable real ${name(j)}`, color: C_TRUE[t], kind: 'line' as const })),
          { label: english ? '55 noise features' : '55 variables de ruido', color: 'var(--ink-3)', kind: 'line' },
          { label: english ? 'threshold' : 'umbral', color: 'var(--viz-8)', kind: 'line' },
          { label: english ? 'enters stable set' : 'entra en el conjunto estable', color: 'var(--ink-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
