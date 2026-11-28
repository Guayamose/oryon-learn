import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, RichText, Legend, ControlGroup, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { opsFor, fmtMax, sci, sig, useMounted, FMT_LABEL, type Fmt } from './lib';

/*
  Interactivo 3 de m09-l02: softmax al límite.
  Pregunta: ¿cuándo da inf o NaN el softmax ingenuo y por qué restar el máximo lo arregla?
  Cinco logits (hasta ±1000), temperatura T y formato (float32, float16, bfloat16). Cada operación se redondea
  al formato con roundTo (modelo estándar exacto), incluidas exp y la suma, que se acumula en el propio formato.
  Se comparan: softmax ingenuo exp(zᵢ/T)/Σ, softmax restando el máximo y la referencia en float64. Abajo, la
  entropía cruzada de la clase objetivo calculada como −log(softmax) (ingenuo y estable) y con log_softmax.
*/

type Preset = 'f16' | 'cold' | 'huge' | 'neg';
const PRESETS: Record<Preset, { label: string; z: number[]; T: number; fmt: Fmt; y: number }> = {
  f16: { label: 'float16 con logits moderados', z: [12, 10, 3, -2, -20], T: 1, fmt: 'f16', y: 4 },
  cold: { label: 'temperatura baja en float32', z: [2, 1, 0.5, -1, -3], T: 0.01, fmt: 'f32', y: 1 },
  huge: { label: 'logits enormes', z: [1000, 999, 990, 0, -1000], T: 1, fmt: 'f32', y: 3 },
  neg: { label: 'todos muy negativos', z: [-1000, -1001, -1002, -1003, -1010], T: 1, fmt: 'f32', y: 0 },
};
const EN_PRESETS: Record<Preset, string> = { f16: 'float16 with moderate logits', cold: 'low temperature in float32', huge: 'huge logits', neg: 'all very negative' };
const K = 5;
const LOG1001 = Math.log(1001);
const toSlider = (z: number) => (Math.sign(z) * Math.log1p(Math.abs(z))) / LOG1001;
const fromSlider = (s: number) => {
  const z = Math.sign(s) * Math.expm1(Math.abs(s) * LOG1001);
  return Math.abs(z) < 10 ? Math.round(z * 10) / 10 : Math.round(z);
};

const C_NAIVE = 'var(--viz-8)';
const C_STABLE = 'var(--viz-1)';

function softmaxAll(z: number[], T: number, fmt: Fmt, y: number) {
  const o = opsFor(fmt);
  const zr = z.map(o.r);
  const Tr = o.r(T);
  const v = zr.map((zi) => o.div(zi, Tr));
  // ingenuo
  const eN = v.map(o.exp);
  let sN = 0;
  for (const e of eN) sN = o.add(sN, e);
  const pN = eN.map((e) => o.div(e, sN));
  // estable: restar el máximo
  const m = Math.max(...v);
  const d = v.map((vi) => o.sub(vi, m));
  const eS = d.map(o.exp);
  let sS = 0;
  for (const e of eS) sS = o.add(sS, e);
  const pS = eS.map((e) => o.div(e, sS));
  // log_softmax = (zᵢ − m) − log Σ exp(zⱼ − m)
  const lse = o.log(sS);
  const ls = d.map((di) => o.sub(di, lse));
  // referencia en float64 con los mismos datos de entrada (los logits ya redondeados al formato)
  const vr = zr.map((zi) => zi / Tr);
  const mr = Math.max(...vr);
  const er = vr.map((vi) => Math.exp(vi - mr));
  const sr = er.reduce((a, b) => a + b, 0);
  const pR = er.map((e) => e / sr);
  const lsR = vr.map((vi) => vi - mr - Math.log(sr));
  return {
    v,
    m,
    sN,
    pN,
    pS,
    pR,
    ceNaive: -o.log(pN[y]),
    ceTwoStep: -o.log(pS[y]),
    ceLogSoftmax: -ls[y],
    ceRef: -lsR[y],
  };
}

const bad = (x: number) => !Number.isFinite(x);

function Bars({ z, res, y, narrow, english }: { z: number[]; res: ReturnType<typeof softmaxAll>; y: number; narrow: boolean; english: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const H = 230;
  const top = 26;
  const bottom = 46;
  const left = 34;
  const plotH = H - top - bottom;
  const slot = (width - left - 6) / K;
  const bw = Math.min(26, slot * 0.3);
  const sy = (p: number) => top + plotH * (1 - p);
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg viewBox={`0 0 ${r2(width)} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="img" aria-label={english ? 'Naive and stable softmax probabilities by class' : 'Probabilidades del softmax ingenuo y estable por clase'}>
        <defs>
          <pattern id="sm-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={C_NAIVE} strokeWidth="2" />
          </pattern>
        </defs>
        {[0, 0.5, 1].map((p) => (
          <g key={p}>
            <line x1={left} x2={r2(width - 4)} y1={r2(sy(p))} y2={r2(sy(p))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={left - 6} y={r2(sy(p) + 4)} textAnchor="end" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {p}
            </text>
          </g>
        ))}
        {z.map((zi, i) => {
          const cx = left + slot * (i + 0.5);
          const pn = res.pN[i];
          const ps = res.pS[i];
          const nanN = bad(pn);
          const xN = cx - bw - 2;
          const xS = cx + 2;
          const hN = nanN ? plotH : Math.max(0, Math.min(1, pn)) * plotH;
          const hS = bad(ps) ? plotH : Math.max(0, Math.min(1, ps)) * plotH;
          return (
            <g key={i}>
              {i === y && <rect x={r2(cx - slot / 2 + 2)} y={top - 22} width={r2(slot - 4)} height={plotH + 22 + 40} rx={6} fill="var(--accent)" opacity={0.07} />}
              <rect x={r2(xN)} y={r2(top + plotH - hN)} width={r2(bw)} height={r2(hN)} fill={nanN ? 'url(#sm-hatch)' : C_NAIVE} stroke={nanN ? C_NAIVE : 'none'} opacity={nanN ? 0.9 : 0.85} />
              <rect x={r2(xS)} y={r2(top + plotH - hS)} width={r2(bw)} height={r2(hS)} fill={C_STABLE} opacity={0.85} />
              <line x1={r2(xS - 3)} x2={r2(xS + bw + 3)} y1={r2(sy(res.pR[i]))} y2={r2(sy(res.pR[i]))} stroke="var(--ink)" strokeWidth={1.5} />
              <text x={r2(xN + bw / 2)} y={r2(top + plotH - hN - 5)} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: nanN ? C_NAIVE : 'var(--ink-2)' }}>
                {nanN ? 'NaN' : pn === 0 ? '0' : ''}
              </text>
              <text x={r2(cx)} y={H - bottom + 16} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>
                {narrow ? sig(zi, 3) : `z${'₁₂₃₄₅'[i]} = ${sig(zi, 4)}`}
              </text>
              <text x={r2(cx)} y={H - bottom + 31} textAnchor="middle" style={{ font: '400 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {`p = ${sci(res.pS[i], 1)}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function SoftmaxOverflowLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [preset, setPreset] = useState<Preset>('f16');
  const [z, setZ] = useState<number[]>(PRESETS.f16.z);
  const [logT, setLogT] = useState(0);
  const [fmt, setFmt] = useState<Fmt>('f16');
  const [y, setY] = useState(4);
  const narrow = useNarrow();
  const mounted = useMounted();
  const T = 10 ** logT;

  const load = (p: Preset) => {
    setPreset(p);
    setZ(PRESETS[p].z);
    setLogT(Math.log10(PRESETS[p].T));
    setFmt(PRESETS[p].fmt);
    setY(PRESETS[p].y);
  };

  const res = useMemo(() => softmaxAll(z, T, fmt, y), [z, T, fmt, y]);
  const thr = Math.log(fmtMax(fmt));
  const naiveBroken = res.pN.some(bad);
  const maxErrStable = Math.max(...res.pS.map((p, i) => Math.abs(p - res.pR[i])));

  const status = (() => {
    if (english) {
      if (naiveBroken && res.m > thr) return { tone: 'warn' as const, text: `$\\max_i z_i/T = ${sig(res.m, 4)} > \\ln(\\text{max}) = ${sig(thr, 4)}$: $e^{z_i/T}$ overflows to $\\infty$ in ${FMT_LABEL[fmt]} and $\\infty/\\infty$ = NaN. Subtracting the maximum makes the largest exponential $e^0 = 1$.` };
      if (naiveBroken) return { tone: 'warn' as const, text: 'Every $e^{z_i/T}$ rounds to 0 and $0/0$ = NaN. Subtracting the maximum makes at least one term exactly 1.' };
      if (!Number.isFinite(res.ceTwoStep)) return { tone: 'info' as const, text: `$p_y$ is so small it rounds to 0 in ${FMT_LABEL[fmt]} and $-\\log p_y = \\infty$, although softmax is correct. log_softmax never forms $p_y$: it gives ${sig(res.ceLogSoftmax, 5)}.` };
      return null;
    }
    if (naiveBroken && res.m > thr)
      return { tone: 'warn' as const, text: `$\\max_i z_i/T = ${sig(res.m, 4)} > \\ln(\\text{máx}) = ${sig(thr, 4)}$: $e^{z_i/T}$ desborda a $\\infty$ en ${FMT_LABEL[fmt]} e $\\infty/\\infty$ = NaN. Restando el máximo, el mayor exponente es $e^0 = 1$.` };
    if (naiveBroken)
      return { tone: 'warn' as const, text: `Todas las $e^{z_i/T}$ se redondean a 0 y $0/0$ = NaN. Restando el máximo, al menos un término vale exactamente 1.` };
    if (!Number.isFinite(res.ceTwoStep))
      return { tone: 'info' as const, text: `$p_y$ es tan pequeña que se redondea a 0 en ${FMT_LABEL[fmt]} y $-\\log p_y = \\infty$, aunque el softmax sea correcto. log_softmax nunca forma $p_y$: da ${sig(res.ceLogSoftmax, 5)}.` };
    return null;
  })();

  const fmtCE = (v: number) => (Number.isNaN(v) ? 'NaN' : sig(v, 5));

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => load('f16')}
      hint={english ? 'Move logits toward ±1000, lower the temperature or change format. The horizontal mark on each blue bar is the float64 reference; the highlighted column is the cross-entropy target class.' : 'Mueve los logits hacia ±1000, baja la temperatura o cambia el formato. La raya horizontal sobre cada barra azul es la referencia en float64; la columna resaltada es la clase objetivo de la entropía cruzada.'}
      controls={
        <>
          <Select<Preset> label={english ? 'Example' : 'Ejemplo'} value={preset} options={(Object.keys(PRESETS) as Preset[]).map((p) => ({ value: p, label: english ? EN_PRESETS[p] : PRESETS[p].label }))} onChange={load} />
          <Segmented<Fmt> label={english ? 'Format' : 'Formato'} value={fmt} options={(['f32', 'f16', 'bf16'] as Fmt[]).map((f) => ({ value: f, label: FMT_LABEL[f] }))} onChange={setFmt} />
          <Slider label={english ? 'Temperature $T$' : 'Temperatura $T$'} value={logT} min={-3} max={1} step={0.01} onChange={setLogT} format={(v) => sig(10 ** v, 3)} />
          <Segmented<string> label={english ? 'Target class $y$' : 'Clase objetivo $y$'} value={String(y)} options={[0, 1, 2, 3, 4].map((i) => ({ value: String(i), label: String(i + 1) }))} onChange={(v) => setY(Number(v))} />
          <ControlGroup title="Logits">
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(10rem, 1fr))', gap: '0.25rem 0.75rem' }}>
              {z.map((zi, i) => (
                <Slider
                  key={i}
                  label={`$z_${i + 1}$`}
                  value={toSlider(zi)}
                  min={-1}
                  max={1}
                  step={0.002}
                  onChange={(s) => setZ((prev) => prev.map((p, j) => (j === i ? fromSlider(s) : p)))}
                  format={() => sig(zi, 4)}
                />
              ))}
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\max_i z_i / T$" value={sig(res.m, 5)} emphasis={res.m > thr} />
          <Readout label={english ? `exp overflow threshold in ${FMT_LABEL[fmt]}` : `Umbral de desbordamiento de exp en ${FMT_LABEL[fmt]}`} value={sig(thr, 4)} />
          <Readout label={english ? '$\\sum_i e^{z_i/T}$ (naive)' : '$\\sum_i e^{z_i/T}$ (ingenuo)'} value={sci(res.sN, 3)} color={C_NAIVE} />
          <Readout label={english ? 'Max |error| of stable versus float64' : 'Máx. |error| del estable frente a float64'} value={mounted ? sci(maxErrStable, 1) : '…'} color={C_STABLE} />
          <Readout label={english ? 'CE with $-\\log$ of naive softmax' : 'CE con $-\\log$ del softmax ingenuo'} value={fmtCE(res.ceNaive)} color={C_NAIVE} />
          <Readout label={english ? 'CE with $-\\log$ of stable softmax' : 'CE con $-\\log$ del softmax estable'} value={fmtCE(res.ceTwoStep)} />
          <Readout label={english ? 'CE with log_softmax' : 'CE con log_softmax'} value={fmtCE(res.ceLogSoftmax)} color={C_STABLE} emphasis />
          <Readout label={english ? 'Reference CE (float64)' : 'CE de referencia (float64)'} value={sig(res.ceRef, 6)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Bars z={z} res={res} y={y} narrow={narrow} english={english} />
      <Legend
        items={[
          { label: english ? 'naive softmax $e^{z_i/T}/\\sum_j e^{z_j/T}$ (hatched: NaN)' : 'softmax ingenuo $e^{z_i/T}/\\sum_j e^{z_j/T}$ (rayado: NaN)', color: C_NAIVE, kind: 'area' },
          { label: english ? 'subtracting the maximum' : 'restando el máximo', color: C_STABLE, kind: 'area' },
          { label: english ? 'float64 reference' : 'referencia en float64', color: 'var(--ink)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
