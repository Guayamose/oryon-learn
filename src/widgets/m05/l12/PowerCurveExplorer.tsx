import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Toggle, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, linePath, areaPath, f2, pctf, powerT, powerZ, tQuantile, nctPdf, mdeT2, nExactT2, thousands } from './lib';

/*
  Interactivo 1 de m05-l12: la curva de potencia de un test t de dos muestras.
  Pregunta: ¿de qué depende la probabilidad de detectar un efecto real, y cuánto cuesta mejorarla?
  Modelo: dos grupos de n observaciones normales con desviación típica σ; la diferencia real de medias es δ (unidades originales).
  Test: t de Student bilateral de nivel α con ν = 2n − 2. El estadístico T = D̂/SE, con SE = σ√(2/n), sigue una t central bajo H0
  y una t no central de parámetro λ = δ/SE bajo H1; la potencia es exacta (cuadratura de la t no central), no una aproximación normal.
  Panel izquierdo: densidades de la diferencia observada D̂ bajo H0 y bajo H1 con las regiones de α, β y potencia sombreadas.
  Panel derecho: potencia frente a δ para el n actual y para 4n; el MDE al 80 % se reduce a la mitad con 4n.
*/

const N_LIST = [5, 8, 10, 15, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500, 800, 1200, 2000];
const ALPHAS = [0.01, 0.05, 0.1];
const XLO = -30;
const XHI = 50;
const C_H0 = 'var(--ink-2)';
const C_H1 = 'var(--viz-1)';
const C_ALPHA = 'var(--viz-8)';
const C_BETA = 'var(--viz-4)';
const C_4N = 'var(--viz-7)';

/** Densidad de D̂ = SE·T con T ~ t_ν(λ), muestreada en una malla fina alrededor de la media. */
function densityCurve(center: number, se: number, nu: number, lam: number, xs: number[]): number[] {
  return xs.map((x) => (Math.abs(x - center) > 10 * se + 1e-9 ? 0 : nctPdf(x / se, nu, lam) / se));
}

export default function PowerCurveExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [alphaIdx, setAlphaIdx] = useState(1);
  const [nIdx, setNIdx] = useState(6);
  const [sigma, setSigma] = useState(20);
  const [delta, setDelta] = useState(5);
  const [show4, setShow4] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);
  const dragging = useRef(false);

  const alpha = ALPHAS[alphaIdx];
  const n = N_LIST[nIdx];
  const nu = 2 * n - 2;
  const se = sigma * Math.sqrt(2 / n);
  const lam = delta / se;
  const crit = tQuantile(1 - alpha / 2, nu);
  const cD = Math.round(crit * se * 1e6) / 1e6; // diferencia observada mínima para rechazar

  const pw = powerT(lam, nu, alpha);
  const pwZ = powerZ(lam, alpha);
  const mde = mdeT2(n, alpha, 0.8) * sigma;
  const n4 = 4 * n;
  const mde4 = mdeT2(n4, alpha, 0.8) * sigma;
  const nNeeded = delta > 0 ? nExactT2(delta / sigma, alpha, 0.8) : NaN;

  /* panel izquierdo: densidades */
  const left = useMemo(() => {
    const N = Math.min(1800, Math.max(320, Math.ceil((XHI - XLO) / (se / 7))));
    const xs = Array.from({ length: N + 1 }, (_, i) => XLO + ((XHI - XLO) * i) / N);
    const merged = Array.from(new Set([...xs, cD, -cD].map((v) => Math.round(v * 1e6) / 1e6))).sort((a, b) => a - b);
    const d0 = densityCurve(0, se, nu, 0, merged);
    const d1 = densityCurve(delta, se, nu, lam, merged);
    const peak = Math.max(...d0, ...d1, 1e-9);
    return { xs: merged, d0, d1, peak };
  }, [se, nu, delta, lam, cD]);

  const hA = narrow ? 250 : 290;
  const mA = { l: 14, r: 14, t: 14, b: 38 };
  const sxA = scaleOf(XLO, XHI, mA.l, wA - mA.r);
  const syA = scaleOf(0, left.peak * 1.12, hA - mA.b, mA.t);

  /* panel derecho: potencia frente a δ */
  const dmax = Math.max(0.5, Math.min(60, Math.max(3.3 * mde, 1.15 * delta, 2 * mde)));
  const right = useMemo(() => {
    const K = 90;
    const ds = Array.from({ length: K + 1 }, (_, i) => (dmax * i) / K);
    const cur = ds.map((d) => powerT(d / se, nu, alpha));
    const se4 = sigma * Math.sqrt(2 / n4);
    const big = ds.map((d) => powerT(d / se4, 2 * n4 - 2, alpha));
    return { ds, cur, big };
  }, [dmax, se, nu, alpha, sigma, n4]);

  const hB = narrow ? 250 : 290;
  const mB = { l: 40, r: 14, t: 14, b: 38 };
  const sxB = scaleOf(0, dmax, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const invB = invScaleOf(0, dmax, mB.l, wB - mB.r);

  const setFromPointer = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * wB;
    const d = Math.max(0, Math.min(30, Math.round(invB(px) * 2) / 2));
    setDelta(d);
  };
  const svgProps = {
    onPointerDown: (e: RPointerEvent<SVGSVGElement>) => {
      dragging.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setFromPointer(e);
    },
    onPointerMove: (e: RPointerEvent<SVGSVGElement>) => {
      if (dragging.current) setFromPointer(e);
    },
    onPointerUp: () => {
      dragging.current = false;
    },
    style: { display: 'block', maxWidth: '100%', touchAction: 'pan-y', cursor: 'ew-resize' },
  };

  const reset = () => {
    setAlphaIdx(1);
    setNIdx(6);
    setSigma(20);
    setDelta(5);
    setShow4(true);
  };

  const tone = pw < 0.5 ? 'warn' : pw >= 0.8 ? 'good' : 'info';
  const msg =
    delta === 0
      ? (en ? `With $\\delta = 0$ there is no effect to detect: “power” is the level $\\alpha = ${f2(alpha, 2)}$, the false positive rate.` : `Con $\\delta = 0$ no hay nada que detectar: la «potencia» es el nivel $\\alpha = ${f2(alpha, 2)}$, la tasa de falsos positivos.`)
      : pw < 0.5
        ? (en ? `Power ${pctf(pw, 0)}: the study misses the true effect ${pctf(1 - pw, 0)} of the time. To reach 80% at this $\\delta$ would require ${thousands(nNeeded)} per group.` : `Potencia ${pctf(pw, 0)}: el estudio se pierde el efecto real en ${pctf(1 - pw, 0)} de los casos. Para llegar al 80 % con este $\\delta$ harían falta ${thousands(nNeeded)} por grupo.`)
        : pw < 0.8
          ? (en ? `Power ${pctf(pw, 0)}: better than a coin toss but below the usual 80%. It would require ${thousands(nNeeded)} per group.` : `Potencia ${pctf(pw, 0)}: mejor que una moneda, pero por debajo del 80 % habitual. Harían falta ${thousands(nNeeded)} por grupo.`)
          : (en ? `Power ${pctf(pw, 0)}: the study detects this effect at least four times out of five. The minimum detectable effect at 80% is ${f2(mde, 2)}.` : `Potencia ${pctf(pw, 0)}: el estudio detecta este efecto al menos cuatro de cada cinco veces. El efecto mínimo detectable al 80 % es ${f2(mde, 2)}.`);

  const ptsLeft = (ys: number[]) => linePath(left.xs, ys, sxA, syA);
  const yTop = syA(left.peak * 1.12);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase $n$ and watch the two bell curves narrow and the rejection region approach zero. Click or drag on the power curve to change the true effect $\\delta$." : "Sube $n$ y mira cómo se estrechan las dos campanas y la región de rechazo se acerca al cero. Pulsa o arrastra sobre la curva de potencia para cambiar el efecto real $\\delta$."}
      controls={
        <>
          <Slider label={en ? "Size per group $n$" : "Tamaño por grupo $n$"} value={nIdx} min={0} max={N_LIST.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(N_LIST[Math.round(v)])} />
          <Slider label={en ? "True effect $\\delta$ (difference in means)" : "Efecto real $\\delta$ (diferencia de medias)"} value={delta} min={0} max={30} step={0.5} onChange={setDelta} format={(v) => f2(v, 1)} />
          <Slider label={en ? "Standard deviation $\\sigma$" : "Desviación típica $\\sigma$"} value={sigma} min={8} max={40} step={1} onChange={setSigma} format={(v) => f2(v, 0)} />
          <Segmented label={en ? "Level $\\alpha$" : "Nivel $\\alpha$"} value={String(alphaIdx)} options={ALPHAS.map((a, i) => ({ value: String(i), label: String(a) }))} onChange={(v) => setAlphaIdx(Number(v))} />
          <Toggle label={en ? "Compare with $4n$" : "Comparar con $4n$"} checked={show4} onChange={setShow4} color={C_4N} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Power (exact t)" : "Potencia (t exacta)"} value={pctf(pw)} emphasis color={C_H1} />
          <Readout label={en ? "Power (normal approximation)" : "Potencia (aproximación normal)"} value={pctf(pwZ)} />
          <Readout label={en ? "Standard error $\\mathrm{SE} = \\sigma\\sqrt{2/n}$" : "Error estándar $\\mathrm{SE} = \\sigma\\sqrt{2/n}$"} value={f2(se, 2)} />
          <Readout label={en ? "Noncentrality $\\lambda = \\delta/\\mathrm{SE}$" : "No centralidad $\\lambda = \\delta/\\mathrm{SE}$"} value={f2(lam, 2)} />
          <Readout label={en ? "Cohen's $d = \\delta/\\sigma$" : "$d = \\delta/\\sigma$ de Cohen"} value={f2(delta / sigma, 2)} />
          <Readout label={en ? "MDE at 80% (this $n$)" : "MDE al 80 % (este $n$)"} value={f2(mde, 2)} emphasis color={C_H1} />
          <Readout label={en ? "MDE at 80% with $4n$" : "MDE al 80 % con $4n$"} value={f2(mde4, 2)} color={C_4N} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.2)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Observed difference $\\hat D$ under $H_0$ and $H_1$ (reject if $|\\hat D| > ${f2(cD, 2)}$)` : `Diferencia observada $\\hat D$ bajo $H_0$ y $H_1$ (rechazo si $|\\hat D| > ${f2(cD, 2)}$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(XLO, XHI, 7)} yTicks={[]} xLabel={en ? "observed difference D̂ (original units)" : "diferencia observada D̂ (unidades originales)"} ariaLabel={en ? "Densities of the observed difference under null and alternative, with error and power regions" : "Densidades de la diferencia observada bajo la hipótesis nula y bajo la alternativa, con las regiones de error y de potencia"}>
              <path d={areaPath(left.xs, left.d1, cD, XHI, sxA, syA)} fill={C_H1} fillOpacity={0.4} />
              <path d={areaPath(left.xs, left.d1, -cD, cD, sxA, syA)} fill={C_BETA} fillOpacity={0.3} />
              <path d={areaPath(left.xs, left.d1, XLO, -cD, sxA, syA)} fill={C_H1} fillOpacity={0.4} />
              <path d={areaPath(left.xs, left.d0, cD, XHI, sxA, syA)} fill={C_ALPHA} fillOpacity={0.55} />
              <path d={areaPath(left.xs, left.d0, XLO, -cD, sxA, syA)} fill={C_ALPHA} fillOpacity={0.55} />
              <path d={ptsLeft(left.d0)} fill="none" stroke={C_H0} strokeWidth={2} />
              <path d={ptsLeft(left.d1)} fill="none" stroke={C_H1} strokeWidth={2.4} />
              {[cD, -cD].map((v, i) => (
                <line key={i} x1={sxA(v)} x2={sxA(v)} y1={yTop} y2={syA(0)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="5 3" />
              ))}
              <line x1={sxA(delta)} x2={sxA(delta)} y1={syA(0)} y2={syA(0) - 8} stroke={C_H1} strokeWidth={2.2} />
              <SvgText x={sxA(0)} y={hA - mA.b - 8} anchor="middle" color={C_H0} size={10.5}>
                0
              </SvgText>
              {delta > 0 && (
                <SvgText x={sxA(delta)} y={hA - mA.b - 12} anchor="middle" color={C_H1} size={10.5}>
                  δ
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'H₀: no effect' : 'H₀: sin efecto', color: C_H0, kind: 'line' },
                { label: en ? 'H₁: effect δ' : 'H₁: efecto δ', color: C_H1, kind: 'line' },
                { label: en ? 'α: false positive' : 'α: falso positivo', color: C_ALPHA, kind: 'area' },
                { label: en ? 'power 1 − β' : 'potencia 1 − β', color: C_H1, kind: 'area' },
                { label: en ? 'β: false negative' : 'β: falso negativo', color: C_BETA, kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Power function $\\pi(\\delta)$ of this test (click to choose $\\delta$)` : `Función de potencia $\\pi(\\delta)$ de este test (pulsa para elegir $\\delta$)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, dmax, 5)} yTicks={[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }))} xLabel={en ? "true effect δ" : "efecto real δ"} ariaLabel={en ? "Power of the t test versus true effect, for the selected sample size and four times that size" : "Potencia del test t en función del efecto real, para el tamaño muestral elegido y para el cuádruple"} svgProps={svgProps}>
              <line x1={sxB(0)} x2={sxB(dmax)} y1={syB(0.8)} y2={syB(0.8)} stroke="var(--viz-6)" strokeDasharray="4 3" />
              <line x1={sxB(0)} x2={sxB(dmax)} y1={syB(alpha)} y2={syB(alpha)} stroke={C_ALPHA} strokeDasharray="2 3" strokeOpacity={0.8} />
              {show4 && <path d={linePath(right.ds, right.big, sxB, syB)} fill="none" stroke={C_4N} strokeWidth={2.2} strokeDasharray="6 4" />}
              <path d={linePath(right.ds, right.cur, sxB, syB)} fill="none" stroke={C_H1} strokeWidth={2.6} />
              {mde <= dmax && (
                <g>
                  <line x1={sxB(mde)} x2={sxB(mde)} y1={syB(0.8)} y2={syB(0)} stroke={C_H1} strokeDasharray="3 3" />
                  <circle cx={sxB(mde)} cy={syB(0.8)} r={4.5} fill={C_H1} stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              )}
              {show4 && mde4 <= dmax && (
                <g>
                  <line x1={sxB(mde4)} x2={sxB(mde4)} y1={syB(0.8)} y2={syB(0)} stroke={C_4N} strokeDasharray="3 3" />
                  <circle cx={sxB(mde4)} cy={syB(0.8)} r={4.5} fill={C_4N} stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              )}
              <line x1={sxB(delta)} x2={sxB(delta)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeOpacity={0.45} />
              <circle cx={sxB(delta)} cy={syB(pw)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(0) + 6} y={syB(0.8) - 5} color="var(--viz-6)" size={10.5}>
                80 %
              </SvgText>
              <SvgText x={wB - mB.r - 4} y={syB(alpha) - 5} anchor="end" color={C_ALPHA} size={10.5}>
                {`α = ${f2(alpha, 2)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'n per group' : 'n por grupo', color: C_H1, kind: 'line' },
                { label: en ? '4n per group' : '4n por grupo', color: C_4N, kind: 'dash' },
                { label: en ? '80% target' : 'objetivo 80 %', color: 'var(--viz-6)', kind: 'dash' },
                { label: en ? 'selected δ' : 'δ elegido', color: 'var(--viz-5)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
