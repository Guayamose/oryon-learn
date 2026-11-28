import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, f2, pfmt, tSf, tUpper, twoCols } from './lib';

/*
  Interactivo 5 de m05-l10: significación frente a relevancia (TOST).
  Pregunta: ¿cómo se demuestra que una optimización NO empeora la latencia más de Δ ms, y por qué un p alto no lo demuestra?
  Datos: diferencias pareadas de latencia (nueva menos antigua, en ms; positivo = peor), media observada d̂, desviación típica σ, n pares.
  Estadístico t de una muestra con n − 1 grados de libertad. Se dibujan el intervalo del 95 % (test de H0: μ = 0), el del 90 % (TOST con
  α = 0.05) y la zona de equivalencia (−Δ, Δ). Lecturas: p del contraste clásico, p1, p2 y p del TOST, veredicto en las cuatro
  combinaciones posibles y n mínimo para que el TOST concluya. Panel derecho: ambos p frente a n con d̂, σ y Δ fijos.
*/

const NL = [10, 20, 40, 80, 160, 320, 640, 1280, 2560, 5120];
const ALPHA = 0.05;

interface Case {
  d: number;
  s: number;
  ni: number;
  D: number;
}
const PRESETS: Record<string, Case> = {
  inconcluso: { d: 1.5, s: 12, ni: 1, D: 5 },
  equivalente: { d: 0.3, s: 12, ni: 3, D: 5 },
  trivial: { d: 0.6, s: 12, ni: 9, D: 5 },
  peor: { d: 6, s: 12, ni: 4, D: 5 },
};
const PRESET_OPTS = [
  { value: 'inconcluso', label: 'Pocos datos' },
  { value: 'equivalente', label: 'Equivalencia' },
  { value: 'trivial', label: 'Efecto trivial' },
  { value: 'peor', label: 'Empeora' },
];

const pNH = (d: number, se: number, df: number) => 2 * tSf(Math.abs(d) / se, df);
const pTost = (d: number, se: number, df: number, D: number) => Math.max(tSf((d + D) / se, df), tSf((D - d) / se, df));

export default function TostBand({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState('inconcluso');
  const [d, setD] = useState(PRESETS.inconcluso.d);
  const [s, setS] = useState(PRESETS.inconcluso.s);
  const [ni, setNi] = useState(PRESETS.inconcluso.ni);
  const [D, setDelta] = useState(PRESETS.inconcluso.D);
  const [refL, wL] = useWidth<HTMLDivElement>(480, 260);
  const [refR, wR] = useWidth<HTMLDivElement>(300, 220);

  const n = NL[ni];
  const se = s / Math.sqrt(n);
  const df = n - 1;
  const t90 = tUpper(0.05, df);
  const t95 = tUpper(0.025, df);
  const ci90: [number, number] = [d - t90 * se, d + t90 * se];
  const ci95: [number, number] = [d - t95 * se, d + t95 * se];
  const p0 = pNH(d, se, df);
  const p1 = tSf((d + D) / se, df); // H0: μ ≤ −Δ
  const p2 = tSf((D - d) / se, df); // H0: μ ≥ Δ
  const pT = Math.max(p1, p2);
  const sig = p0 <= ALPHA;
  const equiv = pT <= ALPHA;

  // n mínimo (real, no solo de la escalera) para que el TOST concluya con este d̂ y σ
  const nMin = useMemo(() => {
    if (Math.abs(d) >= D) return Infinity;
    const ok = (m: number) => pTost(d, s / Math.sqrt(m), m - 1, D) <= ALPHA;
    let hi = 2;
    while (!ok(hi) && hi < 1e7) hi *= 2;
    if (!ok(hi)) return Infinity;
    let lo = Math.max(2, hi / 2);
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }, [d, s, D]);

  // ---- panel izquierdo: recta numérica
  const hL = narrow ? 210 : 230;
  const mL = { l: 14, r: 14, t: 18, b: 38 };
  const R = 20;
  const sx = scaleOf(-R, R, mL.l, wL - mL.r);
  const sy = scaleOf(0, 1, hL - mL.b, mL.t);
  const xTicks = [-20, -15, -10, -5, 0, 5, 10, 15, 20].map((v) => ({ v, label: String(v).replace('-', '−') }));
  const y95 = 0.7;
  const y90 = 0.32;
  const Bar = ({ ci, y, color, label }: { ci: [number, number]; y: number; color: string; label: string }) => (
    <g>
      <line x1={sx(ci[0])} x2={sx(ci[1])} y1={sy(y)} y2={sy(y)} stroke={color} strokeWidth={label.includes('90') ? 7 : 3} strokeLinecap="butt" />
      <line x1={sx(ci[0])} x2={sx(ci[0])} y1={sy(y) - 7} y2={sy(y) + 7} stroke={color} strokeWidth={2} />
      <line x1={sx(ci[1])} x2={sx(ci[1])} y1={sy(y) - 7} y2={sy(y) + 7} stroke={color} strokeWidth={2} />
      <circle cx={sx(d)} cy={sy(y)} r={5} fill="var(--viz-surface)" stroke={color} strokeWidth={2.2} />
    </g>
  );

  // ---- panel derecho: p frente a n
  const hR = narrow ? 210 : 230;
  const mR = { l: 44, r: 12, t: 18, b: 38 };
  const LN0 = 1;
  const LN1 = 4;
  const sxR = scaleOf(LN0, LN1, mR.l, wR - mR.r);
  const syR = scaleOf(-6, 0, hR - mR.b, mR.t);
  const curve = useMemo(() => {
    const ls: number[] = [];
    const a: number[] = [];
    const b: number[] = [];
    for (let i = 0; i <= 60; i++) {
      const l = LN0 + ((LN1 - LN0) * i) / 60;
      const m = 10 ** l;
      const sem = s / Math.sqrt(m);
      ls.push(l);
      a.push(Math.max(-6, Math.log10(Math.max(1e-300, pNH(d, sem, m - 1)))));
      b.push(Math.max(-6, Math.log10(Math.max(1e-300, pTost(d, sem, m - 1, D)))));
    }
    return { ls, a, b };
  }, [d, s, D]);
  const xTicksR = [1, 2, 3, 4].map((v) => ({ v, label: String(10 ** v) }));
  const yTicksR = [-6, -5, -4, -3, -2, -1, 0].map((v) => ({ v, label: v === 0 ? '1' : v === -1 ? '0.1' : v === -2 ? '0.01' : `1e${String(v).replace('-', '−')}` }));

  let verdict: { tone: 'info' | 'good' | 'warn'; text: string };
  if (sig && equiv) verdict = { tone: 'info', text: en ? 'The difference is statistically significant and equivalence is established: the effect is real but too small to matter. This occurs with huge samples.' : 'Hay diferencia estadísticamente significativa y equivalencia demostrada: el efecto es real, pero demasiado pequeño para importar. Es lo que ocurre con muestras enormes.' };
  else if (sig) verdict = { tone: 'warn', text: en ? 'The difference is significant and equivalence cannot be declared: the effect differs from zero and its interval reaches the relevant region.' : 'Diferencia significativa y no se puede declarar equivalencia: hay un efecto distinto de cero, y su intervalo llega a la zona relevante.' };
  else if (equiv) verdict = { tone: 'good', text: en ? 'Not significant and equivalent: any difference has been shown to lie within $\\pm\\Delta$. A high $p$ does not establish this; TOST does.' : 'No significativa y equivalente: se ha demostrado que cualquier diferencia queda dentro de $\\pm\\Delta$. Esto no lo prueba un $p$ alto, lo prueba el TOST.' };
  else verdict = { tone: 'warn', text: en ? 'Neither significant nor equivalent: the result is inconclusive. More data are needed; absence of evidence is not evidence of absence.' : 'No significativa y tampoco equivalente: el resultado es inconcluso. Faltan datos; ausencia de evidencia no es evidencia de ausencia.' };

  const apply = (k: string) => {
    const c = PRESETS[k];
    setPreset(k);
    setD(c.d);
    setS(c.s);
    setNi(c.ni);
    setDelta(c.D);
  };
  const touch = () => setPreset('');

  return (
    <Widget
      layout="bottom"
      onReset={() => apply('inconcluso')}
      hint={en ? "Try the four cases above and, for each, increase $n$ while keeping the observed difference fixed. Notice when the 90% interval enters the green region." : "Prueba los cuatro casos de arriba y, en cada uno, sube $n$ con la diferencia observada fija. Fíjate en cuándo el intervalo del 90 % entra en la zona verde."}
      controls={
        <>
          <Segmented label={en ? "Starting cases" : "Casos de partida"} value={preset} options={PRESET_OPTS.map(o => ({ ...o, label: en ? ({ inconcluso: 'Few data', equivalente: 'Equivalence', trivial: 'Trivial effect', peor: 'Worse' } as Record<string, string>)[o.value] : o.label }))} onChange={apply} />
          <Slider label={en ? "Observed difference $\\hat d$ (ms; positive = slower)" : "Diferencia observada $\\hat d$ (ms; positivo = más lento)"} value={d} min={-10} max={10} step={0.1} onChange={(v) => { setD(v); touch(); }} format={(v) => `${f2(v, 1)} ms`} color="var(--viz-1)" />
          <Slider label={en ? "Standard deviation of differences $\\sigma$" : "Desviación típica de las diferencias $\\sigma$"} value={s} min={2} max={30} step={0.5} onChange={(v) => { setS(v); touch(); }} format={(v) => `${f2(v, 1)} ms`} />
          <Slider label={en ? "Measured pairs $n$" : "Pares medidos $n$"} value={ni} min={0} max={NL.length - 1} step={1} onChange={(v) => { setNi(Math.round(v)); touch(); }} format={(v) => String(NL[Math.round(v)])} />
          <Slider label={en ? "Equivalence margin $\\Delta$" : "Margen de equivalencia $\\Delta$"} value={D} min={1} max={10} step={0.5} onChange={(v) => { setDelta(v); touch(); }} format={(v) => `±${f2(v, 1)} ms`} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Standard error" : "Error estándar"} value={`${f2(se, 2)} ms`} />
          <Readout label={en ? "95% CI | 90% CI" : "IC 95 % | IC 90 %"} value={`[${f2(ci95[0], 1)}, ${f2(ci95[1], 1)}] | [${f2(ci90[0], 1)}, ${f2(ci90[1], 1)}]`} />
          <Readout label={en ? "Classical $p$ ($H_0: \\mu = 0$)" : "$p$ clásico ($H_0: \\mu = 0$)"} value={`${pfmt(p0)}  ${en ? (sig ? '(significant)' : '(not significant)') : (sig ? '(significativo)' : '(no significativo)')}`} color={sig ? 'var(--viz-8)' : undefined} />
          <Readout label="TOST: $p_1$ ($\mu \le -\Delta$) | $p_2$ ($\mu \ge \Delta$)" value={`${pfmt(p1)} | ${pfmt(p2)}`} />
          <Readout label="$p_{\text{TOST}} = \max(p_1, p_2)$" value={`${pfmt(pT)}  ${en ? (equiv ? '(equivalence established)' : '(not established)') : (equiv ? '(equivalencia demostrada)' : '(no demostrada)')}`} emphasis color={equiv ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={en ? "Minimum $n$ for TOST to conclude (with this $\\hat d$ and $\\sigma$)" : "$n$ mínimo para que el TOST concluya (con este $\\hat d$ y $\\sigma$)"} value={Number.isFinite(nMin) ? String(nMin) : (en ? 'impossible: |d̂| ≥ Δ' : 'imposible: |d̂| ≥ Δ')} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.35)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Latency difference (ms), its intervals and the equivalence region" : "Diferencia de latencia (ms) con sus intervalos y la zona de equivalencia"} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hL} m={mL} sx={sx} sy={sy} xTicks={xTicks} yTicks={[]} xLabel={en ? "new − old difference (ms)" : "diferencia nueva − antigua (ms)"} ariaLabel={en ? "95% and 90% confidence intervals for the latency difference against the equivalence region" : "Intervalos de confianza del 95 % y del 90 % de la diferencia de latencia frente a la zona de equivalencia"}>
              <rect x={sx(-D)} y={mL.t} width={Math.max(0, sx(D) - sx(-D))} height={hL - mL.b - mL.t} fill="var(--viz-3)" fillOpacity={equiv ? 0.28 : 0.14} />
              <line x1={sx(-D)} x2={sx(-D)} y1={mL.t} y2={hL - mL.b} stroke="var(--viz-3)" strokeWidth={1.6} strokeDasharray="5 4" />
              <line x1={sx(D)} x2={sx(D)} y1={mL.t} y2={hL - mL.b} stroke="var(--viz-3)" strokeWidth={1.6} strokeDasharray="5 4" />
              <line x1={sx(0)} x2={sx(0)} y1={mL.t} y2={hL - mL.b} stroke="var(--ink-2)" strokeWidth={1.4} />
              <Bar ci={ci95} y={y95} color="var(--viz-1)" label="95" />
              <Bar ci={ci90} y={y90} color="var(--viz-5)" label="90" />
              <SvgText x={sx(0)} y={mL.t + 11} anchor="middle" color="var(--ink-2)">
                {en ? 'no effect' : 'sin efecto'}
              </SvgText>
              <SvgText x={sx(-D) + 5} y={sy(0.5) + 4} color="var(--viz-3)">
                {Math.abs(sx(D) - sx(-D)) > 90 ? (en ? 'equivalence' : 'equivalencia') : ''}
              </SvgText>
              <SvgText x={sx(-R) + 6} y={sy(y95) - 12} color="var(--viz-1)">
                {en ? (narrow ? '95% CI' : '95% CI: includes 0?') : (narrow ? 'IC 95 %' : 'IC 95 %: ¿incluye 0?')}
              </SvgText>
              <SvgText x={sx(-R) + 6} y={sy(y90) - 12} color="var(--viz-5)">
                {en ? (narrow ? '90% CI' : '90% CI: fits in the region?') : (narrow ? 'IC 90 %' : 'IC 90 %: ¿cabe en la zona?')}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$p$ values versus $n$ (holding $\\hat d$, $\\sigma$ and $\\Delta$ fixed)" : "Valores $p$ frente a $n$ (con $\\hat d$, $\\sigma$ y $\\Delta$ fijos)"} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hR} m={mR} sx={sxR} sy={syR} xTicks={xTicksR} yTicks={yTicksR} xLabel={en ? "pairs n (log scale)" : "pares n (escala log)"} ariaLabel={en ? "Classical test and TOST p values versus sample size" : "Valores p del contraste clásico y del TOST en función del tamaño muestral"}>
              <line x1={sxR(LN0)} x2={sxR(LN1)} y1={syR(Math.log10(ALPHA))} y2={syR(Math.log10(ALPHA))} stroke="var(--viz-8)" strokeDasharray="5 4" strokeWidth={1.4} />
              <path d={linePath(curve.ls, curve.a, sxR, syR)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
              <path d={linePath(curve.ls, curve.b, sxR, syR)} fill="none" stroke="var(--viz-3)" strokeWidth={2.2} />
              <circle cx={sxR(Math.log10(n))} cy={syR(Math.max(-6, Math.log10(Math.max(1e-300, p0))))} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
              <circle cx={sxR(Math.log10(n))} cy={syR(Math.max(-6, Math.log10(Math.max(1e-300, pT))))} r={5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={2} />
              <SvgText x={wR - mR.r - 4} y={syR(Math.log10(ALPHA)) - 5} anchor="end" color="var(--viz-8)">
                α = 0.05
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? '95% CI (classical test)' : 'IC 95 % (contraste clásico)', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? '90% CI (TOST)' : 'IC 90 % (TOST)', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'equivalence region' : 'zona de equivalencia', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'classical $p$' : '$p$ clásico', color: 'var(--viz-1)', kind: 'line' },
            { label: '$p_{\\text{TOST}}$', color: 'var(--viz-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
