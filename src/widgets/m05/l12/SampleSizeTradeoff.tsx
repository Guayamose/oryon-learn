import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linePath, f2, pctf, thousands, nTwoProportions, type Tick } from './lib';

/*
  Interactivo 3 de m05-l12: el coste de detectar efectos pequeños en un A/B test.
  Pregunta: ¿cuántos días de tráfico cuesta poder detectar una mejora relativa del x %?
  Modelo: tasa de conversión base p₀ en el grupo de control; el tratamiento sube la tasa a p₀(1 + lift). El número de usuarios por brazo
  sale de la fórmula normal de dos proporciones con α = 0.05 bilateral y la potencia elegida; el tráfico total se reparte a partes iguales
  entre los dos brazos, de modo que días = 2n / tráfico diario.
  Panel izquierdo: días necesarios frente al efecto relativo, en escala log-log (la curva es casi una recta de pendiente −2: n ∝ 1/δ²).
  Panel derecho: el mismo estudio con el efecto, la mitad y la cuarta parte: cada vez que se divide el MDE por 2 el coste se multiplica por 4.
*/

const P0S = [0.02, 0.05, 0.1, 0.2];
const TRAFFIC = [1000, 2000, 5000, 10000, 20000, 50000, 100000];
const LMIN = Math.log10(0.005);
const LMAX = Math.log10(0.5);
const ALPHA = 0.05;
const C_CUR = 'var(--viz-1)';
const C_HALF = 'var(--viz-4)';
const C_QUART = 'var(--viz-8)';

const daysFor = (p0: number, lift: number, power: number, traffic: number) => {
  const p1 = Math.min(0.995, p0 * (1 + lift));
  return (2 * nTwoProportions(p0, p1, ALPHA, power)) / traffic;
};

const fmtDays = (d: number, en = false) => {
  if (d < 1) return `${f2(d * 24, d * 24 < 10 ? 1 : 0)} ${en ? 'hours' : 'horas'}`;
  if (d < 100) return `${f2(d, d < 10 ? 1 : 0)} ${en ? 'days' : 'días'}`;
  if (d < 730) return `${thousands(d)} ${en ? 'days' : 'días'} (${f2(d / 30.4, 1)} ${en ? 'months' : 'meses'})`;
  return `${thousands(d)} ${en ? 'days' : 'días'} (${f2(d / 365, 1)} ${en ? 'years' : 'años'})`;
};

const shortDays = (d: number, en = false) => (d < 1 ? `${f2(d * 24, d * 24 < 10 ? 1 : 0)} ${en ? 'hours' : 'horas'}` : `${f2(d, d < 10 ? 1 : 0)} ${en ? 'days' : 'días'}`);

export default function SampleSizeTradeoff({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p0Idx, setP0Idx] = useState(1);
  const [trIdx, setTrIdx] = useState(3);
  const [logLift, setLogLift] = useState(Math.log10(0.1));
  const [pwr, setPwr] = useState<'0.8' | '0.9'>('0.8');
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);
  const dragging = useRef(false);

  const p0 = P0S[p0Idx];
  const traffic = TRAFFIC[trIdx];
  const power = Number(pwr);
  const lift = 10 ** logLift;

  const p1 = Math.min(0.995, p0 * (1 + lift));
  const nArm = nTwoProportions(p0, p1, ALPHA, power);
  const days = (2 * nArm) / traffic;
  const absPp = (p1 - p0) * 100;
  const nHalf = nTwoProportions(p0, Math.min(0.995, p0 * (1 + lift / 2)), ALPHA, power);
  const daysHalf = (2 * nHalf) / traffic;
  const daysQuart = daysFor(p0, lift / 4, power, traffic);

  /* panel izquierdo: log-log */
  const hA = narrow ? 250 : 300;
  const mA = { l: 56, r: 14, t: 14, b: 40 };
  const YLO = 0.05;
  const YHI = 6000;
  const lgY = scaleOf(Math.log10(YLO), Math.log10(YHI), hA - mA.b, mA.t);
  const syA = (v: number) => lgY(Math.log10(Math.min(YHI * 5, Math.max(YLO / 5, v))));
  const sxA = scaleOf(LMIN, LMAX, mA.l, wA - mA.r);
  const invA = invScaleOf(LMIN, LMAX, mA.l, wA - mA.r);
  const grid = Array.from({ length: 90 }, (_, i) => LMIN + ((LMAX - LMIN) * i) / 89);
  const curveY = grid.map((l) => daysFor(p0, 10 ** l, power, traffic));
  const xTicks: Tick[] = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5].map((v) => ({ v: Math.log10(v), label: `${v * 100} %` }));
  const yTicks: Tick[] = [
    { v: 1 / 12, label: '2 h', minor: true },
    { v: 1, label: en ? '1 day' : '1 día' },
    { v: 7, label: en ? '1 wk' : '1 sem.' },
    { v: 30, label: en ? '1 month' : '1 mes' },
    { v: 365, label: en ? '1 year' : '1 año' },
    { v: 3650, label: en ? '10 years' : '10 años' },
  ];

  const setFromPointer = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * wA;
    setLogLift(Math.max(LMIN, Math.min(LMAX, invA(px))));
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

  /* panel derecho: barras */
  const hB = narrow ? 210 : 260;
  const mB = { l: 12, r: 12, t: 14, b: 12 };
  const rows = [
    { lift, days, color: C_CUR, tag: en ? 'this effect' : 'este efecto' },
    { lift: lift / 2, days: daysHalf, color: C_HALF, tag: en ? 'half' : 'la mitad' },
    { lift: lift / 4, days: daysQuart, color: C_QUART, tag: en ? 'one quarter' : 'la cuarta parte' },
  ];
  const dMax = Math.max(...rows.map((r) => r.days), 1e-9);
  const bandH = (hB - mB.t - mB.b) / 3;

  const reset = () => {
    setP0Idx(1);
    setTrIdx(3);
    setLogLift(Math.log10(0.1));
    setPwr('0.8');
  };

  const tone = days > 365 ? 'warn' : days > 30 ? 'info' : 'good';
  const msg =
    days > 365
      ? (en ? `Detecting a relative improvement of ${pctf(lift, lift < 0.02 ? 1 : 0)} would require ${fmtDays(days, en)} of traffic: at this volume the test is not viable. Accept a larger minimum effect, reduce variance, or find more traffic.` : `Detectar una mejora relativa del ${pctf(lift, lift < 0.02 ? 1 : 0)} exigiría ${fmtDays(days)} de tráfico: con este volumen el test no es viable. O se acepta un efecto mínimo mayor, o se reduce la varianza, o se busca más tráfico.`)
      : days > 30
        ? (en ? `That is ${fmtDays(days, en)}: manageable, but half the effect would already cost ${fmtDays(daysHalf, en)}.` : `Son ${fmtDays(days)}: aguantable, pero la mitad de ese efecto ya costaría ${fmtDays(daysHalf)}.`)
        : (en ? `At ${fmtDays(days, en)} the test is fast. Drag the effect to the left: each halving costs four times as much.` : `Con ${fmtDays(days)} el test es rápido. Observa lo que pasa al arrastrar el efecto hacia la izquierda: cada mitad cuesta el cuádruple.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the curve (or use the slider) to change the relative improvement you want to detect. Both axes are logarithmic: a line with slope $-2$ means $n \\propto 1/\\delta^2$." : "Arrastra sobre la curva (o usa el deslizador) para cambiar la mejora relativa que quieres poder detectar. La escala es logarítmica en los dos ejes: una recta de pendiente $-2$ significa $n \\propto 1/\\delta^2$."}
      controls={
        <>
          <Slider label={en ? "Relative improvement to detect" : "Mejora relativa que se quiere detectar"} value={logLift} min={LMIN} max={LMAX} step={0.005} onChange={setLogLift} format={(v) => pctf(10 ** v, 10 ** v < 0.02 ? 2 : 1)} />
          <Segmented label={en ? "Baseline conversion $p_0$" : "Conversión base $p_0$"} value={String(p0Idx)} options={P0S.map((p, i) => ({ value: String(i), label: pctf(p, 0) }))} onChange={(v) => setP0Idx(Number(v))} />
          <Slider label={en ? "Total traffic per day" : "Tráfico total por día"} value={trIdx} min={0} max={TRAFFIC.length - 1} step={1} onChange={(v) => setTrIdx(Math.round(v))} format={(v) => thousands(TRAFFIC[Math.round(v)])} />
          <Segmented label={en ? "Power" : "Potencia"} value={pwr} options={[{ value: '0.8', label: '80 %' }, { value: '0.9', label: '90 %' }]} onChange={(v) => setPwr(v as '0.8' | '0.9')} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Absolute effect (percentage points)" : "Efecto absoluto (puntos porcentuales)"} value={`${f2(absPp, absPp < 1 ? 2 : 1)} pp`} />
          <Readout label={en ? "Users per arm" : "Usuarios por brazo"} value={thousands(nArm)} emphasis color={C_CUR} />
          <Readout label={en ? "Total users" : "Usuarios en total"} value={thousands(2 * nArm)} />
          <Readout label={en ? "Test duration" : "Duración del test"} value={fmtDays(days, en)} emphasis color={C_CUR} />
          <Readout label={en ? "With half the effect" : "Con la mitad del efecto"} value={fmtDays(daysHalf, en)} color={C_HALF} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Traffic days to detect the effect ($p_0 = ${Math.round(p0 * 100)}\\,\\%$, $\\alpha = 0.05$, power ${Math.round(power * 100)}%)` : `Días de tráfico para detectar el efecto ($p_0 = ${Math.round(p0 * 100)}\\,\\%$, $\\alpha = 0.05$, potencia ${Math.round(power * 100)} %)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "relative improvement to detect (log scale)" : "mejora relativa a detectar (escala logarítmica)"} ariaLabel={en ? "Traffic days required versus relative improvement to detect, on a log scale" : "Días de tráfico necesarios en función de la mejora relativa que se quiere detectar, en escala logarítmica"} svgProps={svgProps}>
              {[7, 30, 365].map((v) => (
                <line key={v} x1={mA.l} x2={wA - mA.r} y1={syA(v)} y2={syA(v)} stroke="var(--viz-6)" strokeDasharray="4 3" strokeOpacity={0.8} />
              ))}
              <path d={linePath(grid, curveY, sxA, syA)} fill="none" stroke={C_CUR} strokeWidth={2.6} />
              <line x1={sxA(logLift)} x2={sxA(logLift)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeOpacity={0.45} />
              <circle cx={sxA(logLift)} cy={syA(days)} r={6.5} fill={C_CUR} stroke="var(--viz-surface)" strokeWidth={1.6} />
              <circle cx={sxA(logLift - Math.log10(2))} cy={syA(daysHalf)} r={4.5} fill={C_HALF} stroke="var(--viz-surface)" strokeWidth={1.2} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'days required' : 'días necesarios', color: C_CUR, kind: 'line' },
                { label: en ? 'with half the effect' : 'con la mitad del efecto', color: C_HALF, kind: 'line' },
                { label: en ? '1 week, 1 month, 1 year' : '1 semana, 1 mes, 1 año', color: 'var(--viz-6)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Each time the effect is halved, duration is multiplied by almost 4" : "Cada vez que el efecto se divide por 2, la duración se multiplica por casi 4"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wB} ${hB}`} width={wB} height={hB} role="img" aria-label={en ? "Bars showing test duration for the selected effect, half and one quarter" : "Barras con la duración del test para el efecto elegido, la mitad y la cuarta parte"} style={{ display: 'block', maxWidth: '100%' }}>
              {rows.map((r, i) => {
                const y = mB.t + i * bandH;
                const w = Math.max(3, ((wB - mB.l - mB.r - 110) * r.days) / dMax);
                return (
                  <g key={r.tag}>
                    <rect x={mB.l} y={Math.round((y + 22) * 100) / 100} width={Math.round(w * 100) / 100} height={Math.round((bandH - 34) * 100) / 100} rx={3} fill={r.color} fillOpacity={0.85} />
                    <SvgText x={mB.l} y={y + 14} color="var(--ink-2)" size={11}>
                      {`${r.tag}: ${pctf(r.lift, r.lift < 0.02 ? 2 : 1)} ${en ? 'relative' : 'relativo'}`}
                    </SvgText>
                    <SvgText x={mB.l + w + 6} y={y + 22 + (bandH - 34) / 2 + 4} color="var(--ink)" size={11.5}>
                      {shortDays(r.days, en)}
                    </SvgText>
                  </g>
                );
              })}
            </svg>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'selected effect' : 'efecto elegido', color: C_CUR, kind: 'area' },
                { label: en ? 'half (≈ ×4)' : 'mitad (≈ ×4)', color: C_HALF, kind: 'area' },
                { label: en ? 'one quarter (≈ ×16)' : 'cuarta parte (≈ ×16)', color: C_QUART, kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
