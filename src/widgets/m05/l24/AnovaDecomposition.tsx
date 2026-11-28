import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, linePath, fQuantile, fSf, lgamma, mean, f2, pfmt, COL } from './lib';

/*
  Interactivo 5 de m05-l24: ANOVA de un factor, la descomposición de la suma de cuadrados.
  Pregunta: ¿cuándo la variación ENTRE grupos es grande comparada con la variación DENTRO de ellos?
  y_ij = μ_i + σ z_ij con z_ij fijos (números aleatorios comunes): al arrastrar la media de un grupo, sus puntos se desplazan
  rígidamente y solo cambia la parte entre grupos. Se dibuja SST = SSB + SSW, F = (SSB/(k−1)) / (SSW/(N−k)) y su densidad bajo H₀.
*/

const KMAX = 5;
const NMAX = 20;
const YR: [number, number] = [70, 140];
const PRESETS: Record<string, { label: string; mu: number[] }> = {
  h0: { label: 'Sin efecto ($H_0$ cierta)', mu: [100, 100, 100, 100, 100] },
  mod: { label: 'Efecto moderado', mu: [100, 104, 108, 98, 102] },
  big: { label: 'Efecto grande', mu: [96, 110, 124, 90, 104] },
};
const DEFAULTS = { k: 3, n: 8, sigma: 6, mu: PRESETS.mod.mu };
/* azul y naranja quedan reservados a las desviaciones dentro (SSW) y entre (SSB); rojo, a la región de rechazo */
const GROUP_COLORS = ['var(--viz-7)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)'];

/** Densidad de la F de Fisher. */
function fPdf(x: number, d1: number, d2: number) {
  if (x <= 0) return 0;
  return Math.exp(lgamma((d1 + d2) / 2) - lgamma(d1 / 2) - lgamma(d2 / 2) + (d1 / 2) * Math.log(d1 / d2) + (d1 / 2 - 1) * Math.log(x) - ((d1 + d2) / 2) * Math.log(1 + (d1 * x) / d2));
}

export default function AnovaDecomposition({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [k, setK] = useState(DEFAULTS.k);
  const [n, setN] = useState(DEFAULTS.n);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [mu, setMu] = useState<number[]>(DEFAULTS.mu);
  const [seed, setSeed] = useState(0);
  const drag = useRef<number | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(560, 260);

  const z = useMemo(() => {
    const r = rng(1935 + seed * 13);
    return Array.from({ length: KMAX }, () => Array.from({ length: NMAX }, () => r.normal()));
  }, [seed]);
  const jit = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: KMAX }, () => Array.from({ length: NMAX }, () => r.uniform() - 0.5));
  }, []);

  const d = useMemo(() => {
    const y = Array.from({ length: k }, (_, i) => Array.from({ length: n }, (_, j) => mu[i] + sigma * z[i][j]));
    const gm = y.map((row) => mean(row));
    const grand = mean(gm);
    const ssb = n * gm.reduce((s, v) => s + (v - grand) ** 2, 0);
    const ssw = y.reduce((s, row, i) => s + row.reduce((t, v) => t + (v - gm[i]) ** 2, 0), 0);
    const df1 = k - 1;
    const df2 = k * (n - 1);
    const F = ssb / df1 / (ssw / df2);
    return { y, gm, grand, ssb, ssw, df1, df2, F, p: fSf(F, df1, df2), fc: fQuantile(0.95, df1, df2) };
  }, [k, n, sigma, mu, z]);

  const sst = d.ssb + d.ssw;
  const eta2 = d.ssb / sst;

  /* panel A */
  const mA = { l: 40, r: 12, t: 12, b: 36 };
  const hA = narrow ? 300 : 360;
  const sxA = scaleOf(-0.6, k - 0.4, mA.l, wA - mA.r);
  const syA = scaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const iyA = invScaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const clampY = (v: number) => Math.min(YR[1] - 3, Math.max(YR[0] + 3, v));
  const moveGroup = (i: number, ySample: number) => {
    const target = clampY(ySample);
    setMu((m) => m.map((v, q) => (q === i ? target - sigma * mean(z[i].slice(0, n)) : v)));
  };
  const onMove = (e: React.PointerEvent<SVGElement>) => {
    if (drag.current === null) return;
    const svg = (e.currentTarget as SVGElement).ownerSVGElement!;
    const rect = svg.getBoundingClientRect();
    moveGroup(drag.current, iyA(((e.clientY - rect.top) * hA) / rect.height));
  };
  const onKey = (i: number) => (e: React.KeyboardEvent) => {
    const st = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowUp') moveGroup(i, d.gm[i] + st);
    else if (e.key === 'ArrowDown') moveGroup(i, d.gm[i] - st);
    else return;
    e.preventDefault();
  };
  const xTicks = Array.from({ length: k }, (_, i) => ({ v: i, label: `G${i + 1}` }));

  /* panel B: densidad de F bajo H0 */
  const xmax = Math.min(60, Math.max(7, d.F * 1.15, d.fc * 1.4));
  const xs = Array.from({ length: 160 }, (_, i) => 0.05 + ((xmax - 0.05) * i) / 159);
  const ys = xs.map((x) => fPdf(x, d.df1, d.df2));
  const ymax = Math.max(...xs.filter((x) => x > 0.25).map((x) => fPdf(x, d.df1, d.df2)), 0.3) * 1.15;
  const mB = { l: 36, r: 12, t: 12, b: 36 };
  const hB = narrow ? 190 : 210;
  const sxB = scaleOf(0, xmax, mB.l, wA - mB.r);
  const syB = scaleOf(0, ymax, hB - mB.b, mB.t);
  const tail = xs.map((x, i) => ({ x, y: ys[i] })).filter((q) => q.x >= d.fc);
  const tailPath = tail.length > 1 ? `M${sxB(tail[0].x)},${syB(0)}${tail.map((q) => `L${sxB(q.x)},${Math.min(syB(q.y), hB)}`).join('')}L${sxB(tail[tail.length - 1].x)},${syB(0)}Z` : '';
  const Fx = Math.min(d.F, xmax);

  const sig = d.p < 0.05;
  const homogeneous = Math.max(...mu.slice(0, k)) - Math.min(...mu.slice(0, k)) < 1e-9;
  const verdict = en
    ? homogeneous
      ? { tone: 'info' as const, text: `True means are equal: any $F$ is noise. At $\\alpha = 0.05$ you would reject in 5 % of experiments; here $p$ is ${pfmt(d.p)}. Press “Other data” several times.` }
      : sig
        ? { tone: 'good' as const, text: `$F = ${f2(d.F, 2)}$ exceeds critical value ${f2(d.fc, 2)}: reject $H_0$. Between-group variation (${(100 * eta2).toFixed(0)} % of total) is large relative to within-group variation.` }
        : { tone: 'warn' as const, text: `True means differ, but $F = ${f2(d.F, 2)}$ does not reach critical ${f2(d.fc, 2)}: with this noise and $n$ the experiment cannot distinguish them (lack of power, not absence of effect).` }
    : homogeneous
    ? { tone: 'info' as const, text: `Las medias verdaderas son iguales: cualquier $F$ que veas es ruido. Con $\\alpha = 0.05$ rechazarías en el 5 % de los experimentos; en este, el valor $p$ es ${pfmt(d.p)}. Pulsa «Otros datos» varias veces.` }
    : sig
      ? { tone: 'good' as const, text: `$F = ${f2(d.F, 2)}$ supera el valor crítico ${f2(d.fc, 2)}: se rechaza $H_0$. La variación entre grupos (${(100 * eta2).toFixed(0)} % de la total) es grande frente a la de dentro.` }
      : { tone: 'warn' as const, text: `Hay diferencias entre las medias verdaderas, pero $F = ${f2(d.F, 2)}$ no llega al crítico ${f2(d.fc, 2)}: con este ruido y este $n$ el experimento no las distingue (falta de potencia, no ausencia de efecto).` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setK(DEFAULTS.k);
        setN(DEFAULTS.n);
        setSigma(DEFAULTS.sigma);
        setMu(DEFAULTS.mu);
        setSeed(0);
      }}
      hint={en ? 'Drag a group mean bar. Blue lines are within-group deviations (sum to SSW); orange lines go from each mean to the grand mean (squares times $n$ sum to SSB). When $H_0$ holds, $F$ stays near 1.' : 'Arrastra la barra de media de un grupo. Las líneas azules son desviaciones dentro del grupo (suman SSW); las naranjas, de cada media a la gran media (suman SSB, multiplicadas por $n$). Con $H_0$ cierta, $F$ vive cerca de 1.'}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', gridColumn: '1 / -1', minWidth: 0 }}>
            {Object.entries(PRESETS).map(([key, v]) => (
              <Button key={key} onClick={() => setMu(v.mu)}>
                <RichText text={en ? ({ h0: 'No effect ($H_0$ true)', mod: 'Moderate effect', big: 'Large effect' } as Record<string, string>)[key] : v.label} />
              </Button>
            ))}
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other data' : 'Otros datos'}</Button>
          </div>
          <Slider label={en ? 'Number of groups $k$' : 'Número de grupos $k$'} value={k} min={2} max={KMAX} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Observations per group $n$' : 'Observaciones por grupo $n$'} value={n} min={3} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Within-group noise $\\sigma$' : 'Ruido dentro de los grupos $\\sigma$'} value={sigma} min={1} max={20} step={0.5} onChange={setSigma} format={(v) => v.toFixed(1)} />
        </>
      }
      readouts={
        <>
          <Readout label="SSB | SSW | SST" value={`${f2(d.ssb, 0)} | ${f2(d.ssw, 0)} | ${f2(sst, 0)}`} />
          <Readout label={en ? `Mean squares: SSB/${d.df1} | SSW/${d.df2}` : `Cuadrados medios: SSB/${d.df1} | SSW/${d.df2}`} value={`${f2(d.ssb / d.df1, 1)} | ${f2(d.ssw / d.df2, 1)}`} />
          <Readout label={en ? `$F$ with (${d.df1}, ${d.df2}) df | $p$-value` : `$F$ con (${d.df1}, ${d.df2}) gl | valor $p$`} value={`${f2(d.F, 2)} | ${pfmt(d.p)}`} emphasis={sig} />
          <Readout label={en ? 'Explained fraction $\\eta^2 = \\text{SSB}/\\text{SST}$' : 'Fracción explicada $\\eta^2 = \\text{SSB}/\\text{SST}$'} value={`${f2(100 * eta2, 1)} %`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Observations by group: within (blue) and between (orange)' : 'Observaciones por grupo: dentro (azul) y entre (naranja)'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={xTicks}
              yTicks={linearTicks(YR[0], YR[1], 7)}
              ariaLabel={en ? 'Group observations with their means, grand mean and deviations' : 'Observaciones por grupo con sus medias, la gran media y las desviaciones'}
              overlay={
                <>
                  {d.gm.map((g, i) => (
                    <rect
                      key={i}
                      x={sxA(i) - 22}
                      y={syA(g) - 7}
                      width={44}
                      height={14}
                      rx={4}
                      fill={GROUP_COLORS[i]}
                      stroke="var(--viz-surface)"
                      strokeWidth={1.6}
                      tabIndex={0}
                      role="slider"
                      aria-label={en ? `Group ${i + 1} mean: up and down arrows` : `Media del grupo ${i + 1}: flechas arriba y abajo`}
                      aria-valuemin={YR[0]}
                      aria-valuemax={YR[1]}
                      aria-valuenow={Math.round(g)}
                      style={{ cursor: 'ns-resize', touchAction: 'none', outlineOffset: 3 }}
                      onPointerDown={(e) => {
                        drag.current = i;
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={onMove}
                      onPointerUp={() => {
                        drag.current = null;
                      }}
                      onPointerCancel={() => {
                        drag.current = null;
                      }}
                      onKeyDown={onKey(i)}
                    />
                  ))}
                </>
              }
            >
              <line x1={mA.l} x2={wA - mA.r} y1={syA(d.grand)} y2={syA(d.grand)} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="6 4" />
              {d.y.map((row, i) =>
                row.map((v, j) => (
                  <g key={`${i}-${j}`}>
                    <line x1={sxA(i + 0.7 * jit[i][j])} x2={sxA(i + 0.7 * jit[i][j])} y1={syA(v)} y2={syA(d.gm[i])} stroke={COL.ctrl} strokeWidth={1} strokeOpacity={0.55} />
                    <circle cx={sxA(i + 0.7 * jit[i][j])} cy={syA(v)} r={narrow ? 2.6 : 3.2} fill={GROUP_COLORS[i]} fillOpacity={0.9} stroke="var(--viz-surface)" strokeWidth={0.8} />
                  </g>
                )),
              )}
              {d.gm.map((g, i) => (
                <line key={i} x1={sxA(i + 0.42)} x2={sxA(i + 0.42)} y1={syA(g)} y2={syA(d.grand)} stroke={COL.trt} strokeWidth={3.2} strokeLinecap="round" />
              ))}
              <SvgText x={mA.l + 5} y={syA(d.grand) - 6} anchor="start" color="var(--ink)" size={10.5}>
                {en ? 'grand mean' : 'gran media'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Total sum-of-squares decomposition' : 'Descomposición de la suma de cuadrados total'} />
          </div>
          <svg viewBox={`0 0 ${wA} 64`} width={wA} height={64} role="img" aria-label={en ? 'Stacked SSB and SSW bar' : 'Barra apilada de SSB y SSW'} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={mB.l} y={8} width={Math.max(0, (wA - mB.l - mB.r) * (d.ssb / sst))} height={30} fill={COL.trt} fillOpacity={0.85} rx={3} />
            <rect x={mB.l + (wA - mB.l - mB.r) * (d.ssb / sst)} y={8} width={Math.max(0, (wA - mB.l - mB.r) * (d.ssw / sst))} height={30} fill={COL.ctrl} fillOpacity={0.85} rx={3} />
            <text x={mB.l} y={56} style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
              {`SSB ${en ? 'between groups' : 'entre grupos'} ${(100 * eta2).toFixed(0)} %`}
            </text>
            <text x={wA - mB.r} y={56} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
              {`SSW ${en ? 'within' : 'dentro'} ${(100 * (1 - eta2)).toFixed(0)} %`}
            </text>
          </svg>
          <div style={panelTitle}>
            <RichText text={en ? `Density of $F_{${d.df1},\\,${d.df2}}$ under $H_0$: observed $F$ and 5 % tail` : `Densidad de $F_{${d.df1},\\,${d.df2}}$ bajo $H_0$: el $F$ observado y la cola del 5 %`} />
          </div>
          <Frame width={wA} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, xmax, narrow ? 4 : 7)} yTicks={[]} xLabel="F" ariaLabel={en ? 'F density under the null with observed statistic' : 'Densidad de la distribución F bajo la hipótesis nula con el estadístico observado'}>
            {tailPath && <path d={tailPath} fill={COL.bad} fillOpacity={0.25} stroke="none" />}
            <path d={linePath(xs, ys.map((v) => Math.min(v, ymax * 1.2)), sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2} />
            <line x1={sxB(Fx)} x2={sxB(Fx)} y1={mB.t} y2={hB - mB.b} stroke={sig ? COL.bad : COL.ctrl} strokeWidth={2.6} />
            <SvgText x={sxB(Fx) + (Fx > xmax * 0.7 ? -5 : 5)} y={mB.t + 12} anchor={Fx > xmax * 0.7 ? 'end' : 'start'} color={sig ? COL.bad : COL.ctrl} size={11}>
              {`F = ${f2(d.F, 2)}`}
            </SvgText>
          </Frame>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'within group (SSW)' : 'dentro del grupo (SSW)', color: COL.ctrl, kind: 'line' },
                { label: en ? 'between groups (SSB)' : 'entre grupos (SSB)', color: COL.trt, kind: 'line' },
                { label: en ? 'grand mean' : 'gran media', color: 'var(--ink)', kind: 'dash' },
                { label: en ? 'rejection region (5 %)' : 'región de rechazo (5 %)', color: COL.bad, kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
