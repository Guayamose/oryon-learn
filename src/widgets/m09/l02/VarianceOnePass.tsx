import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, Legend, useNarrow, rng } from '@/widgets/kit';
import { exactVariance, opsFor, unitRoundoff, sci, sig, useMounted, FMT_LABEL, type Fmt } from './lib';

/*
  Interactivo 4 de m09-l02: la varianza que sale negativa.
  Pregunta: ¿por qué E[x²] − E[x]² falla con precios y qué hacen bien Welford y las dos pasadas?
  Serie de n = 200 precios xᵢ = fl(M + zᵢ), zᵢ ~ N(0, 1) con semilla fija. El lector sube la media M (10⁰ a 10¹²
  en float64; hasta 10⁶ en float32) y compara la varianza poblacional calculada con la fórmula de una pasada
  ingenua, con dos pasadas y con Welford, todas con cada operación redondeada al formato. La referencia es la
  varianza EXACTA de los valores almacenados (aritmética entera con BigInt). La gráfica muestra el error
  relativo frente a M con la predicción u·M²/σ² de la fórmula ingenua; los puntos rojos son varianzas negativas.
*/

const NPTS = 200;
const C_NAIVE = 'var(--viz-8)';
const C_TWO = 'var(--viz-2)';
const C_WELF = 'var(--viz-1)';
const FLOOR = 1e-18;

function noise(): number[] {
  const r = rng(1);
  return Array.from({ length: NPTS }, () => r.normal());
}
const Z = noise();

function variances(M: number, fmt: Fmt) {
  const o = opsFor(fmt);
  const x = Z.map((z) => o.r(M + z));
  const n = o.r(NPTS);
  // una pasada ingenua: E[x²] − E[x]²
  let s1 = 0;
  let s2 = 0;
  for (const v of x) {
    s1 = o.add(s1, v);
    s2 = o.add(s2, o.mul(v, v));
  }
  const mean1 = o.div(s1, n);
  const naive = o.sub(o.div(s2, n), o.mul(mean1, mean1));
  // dos pasadas
  let ss = 0;
  for (const v of x) {
    const d = o.sub(v, mean1);
    ss = o.add(ss, o.mul(d, d));
  }
  const two = o.div(ss, n);
  // Welford
  let mean = 0;
  let M2 = 0;
  x.forEach((v, i) => {
    const d = o.sub(v, mean);
    mean = o.add(mean, o.div(d, o.r(i + 1)));
    M2 = o.add(M2, o.mul(d, o.sub(v, mean)));
  });
  const welf = o.div(M2, n);
  const exact = exactVariance(x);
  return { x, naive, two, welf, exact };
}

const rel = (v: number, e: number) => (e === 0 ? (v === 0 ? 0 : Infinity) : Math.abs(v - e) / e);

export default function VarianceOnePass({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [logM, setLogM] = useState(9);
  const [fmt, setFmt] = useState<Fmt>('f64');
  const narrow = useNarrow();
  const mounted = useMounted();
  const show = (v: string) => (mounted ? v : '…');
  const maxLog = fmt === 'f64' ? 12 : 6;
  const lm = Math.min(logM, maxLog);
  const M = 10 ** lm;

  const cur = useMemo(() => variances(M, fmt), [M, fmt]);

  const sweep = useMemo(() => {
    const naive: [number, number][] = [];
    const two: [number, number][] = [];
    const welf: [number, number][] = [];
    const negs: [number, number][] = [];
    const model: [number, number][] = [];
    const u = unitRoundoff(fmt);
    for (let i = 0; i <= maxLog * 10; i++) {
      const L = i / 10;
      const r = variances(10 ** L, fmt);
      const en = rel(r.naive, r.exact);
      naive.push([L, Math.min(Math.max(en, FLOOR), 1e4)]);
      two.push([L, Math.min(Math.max(rel(r.two, r.exact), FLOOR), 1e4)]);
      welf.push([L, Math.min(Math.max(rel(r.welf, r.exact), FLOOR), 1e4)]);
      if (r.naive < 0) negs.push([L, Math.min(Math.max(en, FLOOR), 1e4)]);
      model.push([L, Math.min((u * (10 ** L) ** 2) / r.exact, 1e4)]);
    }
    return { naive, two, welf, negs, model };
  }, [fmt, maxLog]);

  const devs: [number, number][] = cur.x.map((v, i) => [i, v - M]);
  const negNow = cur.naive < 0;
  const status = negNow
    ? { tone: 'warn' as const, text: english ? `Negative variance: $\\overline{x^2}$ and $\\bar{x}^2$ are about $${sci(M * M, 1).replace('−', '-')}$ and their spacing in ${FMT_LABEL[fmt]} exceeds the variance itself.` : `Varianza negativa: $\\overline{x^2}$ y $\\bar{x}^2$ valen unos $${sci(M * M, 1).replace('−', '-')}$ y su separación en ${FMT_LABEL[fmt]} es mayor que la propia varianza.` }
    : fmt === 'f32' && rel(cur.naive, cur.exact) > 0.5
      ? { tone: 'warn' as const, text: english ? 'In float32 the naive formula no longer has any correct digits.' : 'En float32 la fórmula ingenua ya no tiene ninguna cifra correcta.' }
      : null;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setLogM(9);
        setFmt('f64');
      }}
      hint={english ? 'Increase the mean price $M$: the standard deviation stays at 1. At what $M$ does $\\overline{x^2} - \\bar{x}^2$ stop working? Try float32 too.' : 'Sube la media $M$ de los precios: la desviación típica sigue siendo 1. ¿A partir de qué $M$ deja de servir $\\overline{x^2} - \\bar{x}^2$? Prueba también float32.'}
      controls={
        <>
          <Slider label={english ? 'Mean $M = 10^{m}$' : 'Media $M = 10^{m}$'} value={lm} min={0} max={maxLog} step={0.1} onChange={setLogM} format={(v) => `M = ${sci(10 ** v, 1)}`} color={C_NAIVE} />
          <Segmented<Fmt> label={english ? 'Format' : 'Formato'} value={fmt} options={(['f64', 'f32'] as Fmt[]).map((f) => ({ value: f, label: FMT_LABEL[f] }))} onChange={setFmt} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Exact variance of stored data' : 'Varianza exacta de los datos guardados'} value={show(sig(cur.exact, 8))} />
          <Readout label={english ? 'Naive $\\overline{x^2} - \\bar{x}^2$' : 'Ingenua $\\overline{x^2} - \\bar{x}^2$'} value={show(sig(cur.naive, 8))} color={C_NAIVE} emphasis={negNow} />
          <Readout label={english ? 'Two passes' : 'Dos pasadas'} value={show(sig(cur.two, 8))} color={C_TWO} />
          <Readout label="Welford" value={show(sig(cur.welf, 8))} color={C_WELF} />
          <Readout label={english ? 'Relative error, naive' : 'Error relativo, ingenua'} value={show(sci(rel(cur.naive, cur.exact), 1))} color={C_NAIVE} />
          <Readout label={english ? 'Relative error, Welford' : 'Error relativo, Welford'} value={show(sci(rel(cur.welf, cur.exact), 1))} color={C_WELF} />
          {mounted && status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 200 : 290}
            endDots={false}
            hover={false}
            series={[{ name: english ? 'price − M' : 'precio − M', points: mounted ? devs : [], color: 'var(--ink-2)' }]}
            x={{ label: english ? 'day' : 'día', domain: [0, NPTS - 1] }}
            y={{ label: `xᵢ − M (M = ${sci(M, 1)})`, domain: [-4, 4] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 260 : 290}
            marker={lm}
            endDots={false}
            series={[
              { name: english ? 'naive' : 'ingenua', points: mounted ? sweep.naive : [], color: C_NAIVE },
              { name: english ? 'two passes' : 'dos pasadas', points: mounted ? sweep.two : [], color: C_TWO },
              { name: 'Welford', points: mounted ? sweep.welf : [], color: C_WELF },
              { name: english ? 'prediction u·M²/σ²' : 'predicción u·M²/σ²', points: mounted ? sweep.model : [], color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 'log₁₀ M', domain: [0, maxLog] }}
            y={{ label: english ? 'relative error' : 'error relativo', log: true, domain: [FLOOR, 1e4] }}
          />
        </div>
      </div>
      <Legend
        items={[
          { label: mounted ? (english ? `negative naive variance in ${sweep.negs.length} of ${sweep.naive.length} swept $M$ values` : `varianza ingenua negativa en ${sweep.negs.length} de ${sweep.naive.length} valores de $M$ barridos`) : (english ? 'negative naive variance in …' : 'varianza ingenua negativa en …'), color: C_NAIVE, kind: 'dot' },
          { label: english ? 'zero error is drawn at $10^{-18}$; above $10^4$, clipped' : 'error 0 se dibuja en $10^{-18}$; por encima de $10^4$, recortado', color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
