import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Button } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, invScaleOf, linearTicks, linePath, areaUnder, f2, pctf, phi, Phi, Qn, PhiInv, clamp, twoCols } from './lib';

/*
  Interactivo 2 de m05-l10: α, β y el umbral.
  Pregunta: ¿qué se compra y qué se paga al mover el umbral de decisión de un test z?
  El estadístico estandarizado Z = √n (X̄ − μ0)/σ es N(0, 1) bajo H0 y N(δ, 1) bajo la alternativa, con δ = d√n.
  El lector arrastra el umbral c (o lo fija con un deslizador), mueve el efecto d y el tamaño n, y alterna alternativa unilateral
  (rechazar si Z ≥ c) y bilateral (rechazar si |Z| ≥ c). Las áreas de error de tipo I (rojo) y de tipo II (naranja) se recalculan
  en vivo. Panel derecho: curva potencia frente a α (escala logarítmica) del test con los datos actuales y con 4n datos;
  moverse a lo largo de la curva cambia α y β a la vez, y solo más datos desplaza la curva.
*/

type Alt = 'uni' | 'bi';
const ALT_OPTS = [
  { value: 'uni' as Alt, label: 'Unilateral ($Z \\ge c$)' },
  { value: 'bi' as Alt, label: 'Bilateral ($|Z| \\ge c$)' },
];

const alphaOf = (alt: Alt, c: number) => (alt === 'uni' ? Qn(c) : 2 * Qn(c));
const powerOf = (alt: Alt, c: number, delta: number) => (alt === 'uni' ? Qn(c - delta) : Qn(c - delta) + Phi(-c - delta));
/** Umbral c que da el nivel α. */
const cOf = (alt: Alt, alpha: number) => PhiInv(1 - (alt === 'uni' ? alpha : alpha / 2));

const LOG_LO = -4; // α desde 1e-4

export default function AlphaBetaThreshold({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [alt, setAlt] = useState<Alt>('uni');
  const [n, setN] = useState(25);
  const [d, setD] = useState(0.5);
  const [c, setC] = useState(1.645);
  const [refL, wL] = useWidth<HTMLDivElement>(480, 260);
  const [refR, wR] = useWidth<HTMLDivElement>(300, 220);

  const delta = d * Math.sqrt(n);
  const alpha = alphaOf(alt, c);
  const power = powerOf(alt, c, delta);
  const beta = 1 - power;

  // ---- tamaño muestral necesario para potencia 0.8 con este α
  const nReq = useMemo(() => {
    if (d < 0.02) return Infinity;
    for (let m = 1; m <= 20000; m++) if (powerOf(alt, c, d * Math.sqrt(m)) >= 0.8) return m;
    return Infinity;
  }, [alt, c, d]);

  // ---- panel izquierdo
  const XLO = -3.6;
  const XHI = Math.max(3.6, delta + 3.6);
  const hL = narrow ? 250 : 300;
  const mL = { l: 14, r: 12, t: 22, b: 38 };
  const sx = scaleOf(XLO, XHI, mL.l, wL - mL.r);
  const ix = invScaleOf(XLO, XHI, mL.l, wL - mL.r);
  const sy = scaleOf(0, 0.46, hL - mL.b, mL.t);
  const f0 = (x: number) => phi(x);
  const f1 = (x: number) => phi(x - delta);
  const xs = Array.from({ length: 241 }, (_, i) => XLO + ((XHI - XLO) * i) / 240);
  const xTicks = linearTicks(XLO, XHI, 7);

  const cLo = alt === 'uni' ? -1 : 0.02;
  const setFromPixel = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) * wL) / r.width;
    const z = ix(px);
    setC(clamp(alt === 'uni' ? z : Math.abs(z), cLo, 5));
  };
  const svgProps = {
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setFromPixel(e);
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      if (e.buttons === 1 || e.pointerType === 'touch') setFromPixel(e);
    },
    style: { cursor: 'ew-resize', display: 'block', maxWidth: '100%', touchAction: 'pan-y' },
  };

  // ---- panel derecho: potencia frente a α (escala log)
  const hR = narrow ? 250 : 300;
  const mR = { l: 40, r: 12, t: 22, b: 38 };
  const sxR = scaleOf(LOG_LO, 0, mR.l, wR - mR.r);
  const syR = scaleOf(0, 1, hR - mR.b, mR.t);
  const curve = useMemo(() => {
    const as: number[] = [];
    const p1: number[] = [];
    const p4: number[] = [];
    for (let i = 0; i <= 120; i++) {
      const la = LOG_LO + (-LOG_LO * i) / 120;
      const a = 10 ** la;
      const cc = cOf(alt, Math.min(a, 0.999));
      as.push(la);
      p1.push(powerOf(alt, cc, delta));
      p4.push(powerOf(alt, cc, 2 * delta));
    }
    return { as, p1, p4 };
  }, [alt, delta]);
  const xTicksR = [
    { v: -4, label: '0.0001' },
    { v: -3, label: '0.001' },
    { v: -2, label: '0.01' },
    { v: -1, label: '0.1' },
    { v: 0, label: '1' },
  ];
  const yTicksR = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }));
  const logA = Math.log10(Math.max(alpha, 10 ** LOG_LO));

  const betaAt = (a: number) => 1 - powerOf(alt, cOf(alt, a), delta);

  const reset = () => {
    setAlt('uni');
    setN(25);
    setD(0.5);
    setC(1.645);
  };
  const setAlpha = (a: number) => setC(cOf(alt, a));

  const b05 = betaAt(0.05);
  const b001 = betaAt(0.001);
  const bigBeta = beta > 0.5;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the threshold (or click where you want it). With $n$ and $d$ fixed, lower $\\alpha$ and watch $\\beta$ grow. Then increase $n$." : "Arrastra el umbral (o haz clic donde quieras ponerlo). Con $n$ y $d$ fijos, baja $\\alpha$ y mira cómo crece $\\beta$. Después sube $n$."}
      controls={
        <>
          <Segmented label={en ? "Alternative" : "Alternativa"} value={alt} options={ALT_OPTS.map(o => ({ ...o, label: en ? (o.value === 'uni' ? 'One-sided ($Z \\ge c$)' : 'Two-sided ($|Z| \\ge c$)') : o.label }))} onChange={(v) => { setC(clamp(cOf(v, alphaOf(alt, c)), v === 'uni' ? -1 : 0.02, 5)); setAlt(v); }} />
          <Slider label={en ? "Effect $d = (\\mu - \\mu_0)/\\sigma$" : "Efecto $d = (\\mu - \\mu_0)/\\sigma$"} value={d} min={0} max={1} step={0.05} onChange={setD} format={(v) => f2(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={n} min={4} max={100} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Threshold $c$ (in $Z$ units)" : "Umbral $c$ (en unidades de $Z$)"} value={c} min={cLo} max={5} step={0.01} onChange={setC} format={(v) => f2(v, 2)} color="var(--viz-8)" />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setAlpha(0.05)}>{'α = 0.05'}</Button>
            <Button onClick={() => setAlpha(0.01)}>{'α = 0.01'}</Button>
            <Button onClick={() => setAlpha(0.001)}>{'α = 0.001'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\alpha$: type I error" : "$\\alpha$: error de tipo I"} value={pctf(alpha, 2)} color="var(--viz-8)" emphasis />
          <Readout label={en ? "$\\beta$: type II error" : "$\\beta$: error de tipo II"} value={pctf(beta, 1)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Power $1 - \\beta$" : "Potencia $1 - \\beta$"} value={pctf(power, 1)} />
          <Readout label={en ? "$\\delta = d\\sqrt{n}$ (shift)" : "$\\delta = d\\sqrt{n}$ (desplazamiento)"} value={f2(delta, 2)} />
          <Readout label={en ? "$\\beta$ if $\\alpha = 0.05$ | $\\alpha = 0.001$" : "$\\beta$ si $\\alpha = 0.05$ | $\\alpha = 0.001$"} value={`${pctf(b05, 1)} | ${pctf(b001, 1)}`} />
          <Readout label={en ? "$n$ for power 0.8 at this $\\alpha$" : "$n$ para potencia 0.8 con este $\\alpha$"} value={Number.isFinite(nReq) ? String(nReq) : (en ? 'more than 20000' : 'más de 20000')} />
          {bigBeta && (
            <Callout tone="warn">
              <RichText text={en ? `With these data the test misses more than half of true effects ($\\beta$ = ${pctf(beta, 0)}). A $p > 0.05$ here would tell us very little.` : `Con estos datos el test deja pasar más de la mitad de los efectos reales ($\\beta$ = ${pctf(beta, 0)}). Un $p > 0.05$ aquí no diría casi nada.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.5)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Distribution of statistic $Z$ under $H_0$ (gray) and under the alternative (blue)" : "Distribución del estadístico $Z$ bajo $H_0$ (gris) y bajo la alternativa (azul)"} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hL} m={mL} sx={sx} sy={sy} xTicks={xTicks} yTicks={[]} xLabel={en ? "statistic Z" : "estadístico Z"} ariaLabel={en ? "Statistic densities under the null and alternative with draggable threshold and error areas" : "Densidades del estadístico bajo la hipótesis nula y la alternativa con el umbral arrastrable y las áreas de error"} svgProps={svgProps}>
              {/* potencia (alternativa, zona de rechazo) */}
              <path d={areaUnder(f1, c, XHI, sx, sy)} fill="var(--viz-1)" fillOpacity={0.16} />
              {alt === 'bi' && <path d={areaUnder(f1, XLO, -c, sx, sy)} fill="var(--viz-1)" fillOpacity={0.16} />}
              {/* β */}
              <path d={areaUnder(f1, alt === 'uni' ? XLO : -c, c, sx, sy)} fill="var(--viz-2)" fillOpacity={0.5} />
              {/* α */}
              <path d={areaUnder(f0, c, XHI, sx, sy)} fill="var(--viz-8)" fillOpacity={0.6} />
              {alt === 'bi' && <path d={areaUnder(f0, XLO, -c, sx, sy)} fill="var(--viz-8)" fillOpacity={0.6} />}
              <path d={linePath(xs, xs.map(f0), sx, sy)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <path d={linePath(xs, xs.map(f1), sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              <line x1={sx(c)} x2={sx(c)} y1={mL.t - 4} y2={hL - mL.b} stroke="var(--viz-8)" strokeWidth={2.2} />
              {alt === 'bi' && <line x1={sx(-c)} x2={sx(-c)} y1={mL.t - 4} y2={hL - mL.b} stroke="var(--viz-8)" strokeWidth={2.2} />}
              <SvgText x={sx(0)} y={sy(0.4) - 8} anchor="middle" color="var(--ink-2)">
                H₀
              </SvgText>
              <SvgText x={sx(delta)} y={sy(0.4) - 8} anchor="middle" color="var(--viz-1)">
                H₁
              </SvgText>
              <SvgText x={Math.min(wL - mL.r - 4, sx(c) + 8)} y={mL.t + 8} color="var(--viz-8)" anchor={sx(c) > wL - 90 ? 'end' : 'start'}>
                {en ? `reject if Z ${alt === 'bi' ? '≥ c or ≤ −c' : '≥ c'}` : `rechazar si Z ${alt === 'bi' ? '≥ c o ≤ −c' : '≥ c'}`}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Power versus $\\alpha$ (log scale): each test's options" : "Potencia frente a $\\alpha$ (escala logarítmica): el menú de cada test"} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hR} m={mR} sx={sxR} sy={syR} xTicks={xTicksR} yTicks={yTicksR} xLabel="α" yLabel={en ? "power" : "potencia"} ariaLabel={en ? "Power curve versus alpha with the current data and four times as much data" : "Curva de potencia frente al nivel alfa con los datos actuales y con cuatro veces más datos"}>
              <line x1={sxR(Math.log10(0.05))} x2={sxR(Math.log10(0.05))} y1={mR.t} y2={hR - mR.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <path d={linePath(curve.as, curve.p4, sxR, syR)} fill="none" stroke="var(--viz-3)" strokeWidth={2} strokeDasharray="5 4" />
              <path d={linePath(curve.as, curve.p1, sxR, syR)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              <line x1={sxR(logA)} x2={sxR(logA)} y1={syR(0)} y2={syR(power)} stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray="2 3" />
              <circle cx={sxR(logA)} cy={syR(power)} r={6} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={2} />
              <SvgText x={sxR(Math.log10(0.05)) + 4} y={hR - mR.b - 6} color="var(--ink-3)">
                0.05
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'α (type I)' : 'α (tipo I)', color: 'var(--viz-8)', kind: 'area' },
            { label: en ? 'β (type II)' : 'β (tipo II)', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'power' : 'potencia', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'with current data' : 'con los datos actuales', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'with 4n observations' : 'con 4n datos', color: 'var(--viz-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
