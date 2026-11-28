import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, FunctionGraph, PointMark, Segment, Label, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { DENS_LABEL, baseComps, entQuant, hExact, miAdditive, miQuant, num, pdfC, quantProbs, scaleComps, type Dens } from './lib';

/*
  Interactivo 1 de m07-l11: de la entropía discreta a la diferencial.
  Pregunta: si cuantizo una variable continua con celdas de ancho Δ, ¿qué pasa con la entropía al afinar la rejilla?
  Izquierda: la densidad de X' = aX y las celdas de ancho Δ (barras de altura p_i/Δ).
  Derecha arriba: H(X'_Δ) y H(X'_Δ) + log Δ frente a log2 Δ; la primera crece sin límite, la segunda converge a h(X').
  Derecha abajo: I(X'_Δ; Y_Δ) para Y = X + N frente a log2 Δ; converge a I(X;Y) y no depende del estiramiento a.
*/

const SN = 0.5; // desviación típica del ruido N en Y = X + N
const XR = 9; // la vista de la densidad va de −XR a XR (fija, para que se vea el estiramiento)
const COL_H = 'var(--viz-1)';
const COL_HD = 'var(--viz-5)';
const COL_I = 'var(--viz-2)';

export default function QuantizationEntropy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [dens, setDens] = useState<Dens>('gauss');
  const [ls, setLs] = useState(-1); // log2 Δ
  const [sa, setSa] = useState(0); // log2 a

  const a = 2 ** sa;
  const D = 2 ** ls;
  const base = useMemo(() => baseComps(dens), [dens]);
  const cx = useMemo(() => scaleComps(base, a), [base, a]);

  const hX = useMemo(() => hExact(cx), [cx]);
  const h0 = useMemo(() => hExact(base), [base]);
  const Iex = useMemo(() => miAdditive(base, SN), [base]);

  // barrido de H(X_Δ) y de H + log Δ
  const sweepH = useMemo(() => {
    const H: [number, number][] = [];
    const HD: [number, number][] = [];
    for (let s = -4; s <= 2.0001; s += 0.125) {
      const h = entQuant(cx, 2 ** s);
      H.push([s, h]);
      HD.push([s, h + s]);
    }
    return { H, HD };
  }, [cx]);

  // barrido de la información mutua cuantizada
  const sweepI = useMemo(() => {
    const pts: [number, number][] = [];
    for (let s = -4; s <= 2.0001; s += 0.5) pts.push([s, miQuant(base, a, SN, 2 ** s)]);
    return pts;
  }, [base, a]);

  const H = entQuant(cx, D);
  const Iq = useMemo(() => miQuant(base, a, SN, D), [base, a, D]);

  // celdas
  const cells = useMemo(() => {
    const { i0, p } = quantProbs(cx, D);
    const pts: [number, number][] = [];
    let first = true;
    let xEnd = 0;
    let top = 0;
    for (let k = 0; k < p.length; k++) {
      const x0 = (i0 + k) * D;
      const x1 = x0 + D;
      if (x1 < -XR || x0 > XR) continue;
      const hgt = p[k] / D;
      top = Math.max(top, hgt);
      if (first) {
        pts.push([Math.max(x0, -XR), 0]);
        first = false;
      }
      pts.push([Math.max(x0, -XR), hgt], [Math.min(x1, XR), hgt]);
      xEnd = Math.min(x1, XR);
    }
    if (!first) pts.push([xEnd, 0]);
    return { pts, top };
  }, [cx, D]);

  const peak = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 600; i++) m = Math.max(m, pdfC(cx, -XR + (2 * XR * i) / 600));
    return m;
  }, [cx]);
  const ymaxL = 1.22 * Math.max(peak, cells.top, 1e-3);
  const aTxt = num(a, a < 1 ? 3 : 2);
  const gap = H + ls - hX;

  const note =
    hX < 0
      ? { tone: 'warn' as const, text: en ? `With this stretching $h(X') = ${num(hX, 3)}$ is **negative**: the density is so concentrated that effective volume $2^{h} = ${num(2 ** hX, 3)}$ is less than 1.` : `Con este estiramiento $h(X') = ${num(hX, 3)}$ es **negativa**: la densidad es tan concentrada que su volumen efectivo, $2^{h} = ${num(2 ** hX, 3)}$, es menor que 1.` }
      : ls > -0.99 && Math.abs(gap) > 0.05
        ? { tone: 'info' as const, text: en ? `With such wide bins the approximation $H(X_\\Delta) + \\log\\Delta \\approx h(X)$ is still off by $${num(Math.abs(gap), 2)}$ bits. Refine $\\Delta$.` : `Con celdas tan anchas la aproximación $H(X_\\Delta) + \\log\\Delta \\approx h(X)$ aún falla en $${num(Math.abs(gap), 2)}$ bits. Afina $\\Delta$.` }
        : { tone: 'good' as const, text: en ? `$H(X_\\Delta) + \\log_2\\Delta$ differs from $h(X')$ by $${num(Math.abs(gap), 4)}$ bits, although $H(X_\\Delta)$ is already $${num(H, 2)}$.` : `$H(X_\\Delta) + \\log_2\\Delta$ difiere de $h(X')$ en $${num(Math.abs(gap), 4)}$ bits, aunque $H(X_\\Delta)$ ya vale $${num(H, 2)}$.` };

  const reset = () => {
    setDens('gauss');
    setLs(-1);
    setSa(0);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Lower $\\log_2\\Delta$: $H(X_\\Delta)$ keeps growing, but $H + \\log\\Delta$ stabilizes. Stretch $X$ by $a$: $h$ shifts, mutual information does not." : "Baja $\\log_2\\Delta$: $H(X_\\Delta)$ no deja de crecer, pero $H + \\log\\Delta$ se estabiliza. Estira $X$ con $a$: $h$ se desplaza, la información mutua no."}
      controls={
        <>
          <Segmented label={en ? "Density of X" : "Densidad de X"} value={dens} onChange={setDens} options={(['gauss', 'mix', 'unif'] as Dens[]).map((d) => ({ value: d, label: en ? ({gauss:'Gaussian', mix:'Bimodal mixture', unif:'Uniform'} as Record<Dens,string>)[d] : DENS_LABEL[d] }))} />
          <Slider label={en ? "Bin width, $\\log_2\\Delta$" : "Ancho de celda, $\\log_2\\Delta$"} value={ls} min={-4} max={2} step={0.25} onChange={setLs} format={(v) => num(v, 2)} color={COL_H} />
          <Slider label={en ? "Stretching, $\\log_2 a$" : "Estiramiento, $\\log_2 a$"} value={sa} min={-2} max={2} step={0.25} onChange={setSa} format={(v) => num(v, 2)} color={COL_HD} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Bin $\\Delta$ and stretching $a$" : "Celda $\\Delta$ y estiramiento $a$"} value={`${num(D, 3)} ${en ? 'and' : 'y'} ${num(a, 2)}`} />
          <Readout label="$H(X_\Delta)$" value={`${num(H, 3)} bits`} color={COL_H} />
          <Readout label={en ? "$-\\log_2\\Delta$ (precision bits)" : "$-\\log_2\\Delta$ (bits de precisión)"} value={`${num(-ls, 2)} bits`} />
          <Readout label="$H(X_\Delta) + \log_2\Delta$" value={`${num(H + ls, 3)} bits`} color={COL_HD} emphasis />
          <Readout label={en ? "$h(aX)$ (limit)" : "$h(aX)$ (límite)"} value={`${num(hX, 3)} bits`} emphasis />
          <Readout label={en ? "$h(aX) - h(X)$, equal to $\\log_2 a$" : "$h(aX) - h(X)$, igual a $\\log_2 a$"} value={`${num(hX - h0, 3)} bits`} />
          <Readout label={en ? "$I(X'_\\Delta;Y_\\Delta)$ with $Y = X + N$" : "$I(X'_\\Delta;Y_\\Delta)$ con $Y = X + N$"} value={`${num(Iq, 3)} bits`} color={COL_I} />
          <Readout label={en ? "$I(X;Y)$ (limit)" : "$I(X;Y)$ (límite)"} value={`${num(Iex, 3)} bits`} emphasis />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-XR, XR]} y={[0, ymaxL]} equal={false} height={narrow ? 230 : 346} grid="major" xStep={3} margin={{ left: 40, bottom: 34, top: 12, right: 12 }} xLabel="x" yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Density of X' = aX and quantization in bins of width Δ" : "Densidad de X' = aX y su cuantización en celdas de ancho Δ"}>
            <Curve points={cells.pts} color={COL_H} fill={COL_H} opacity={0.38} width={1} closed />
            <FunctionGraph f={(x) => pdfC(cx, x)} color="var(--ink-2)" width={1.75} samples={500} />
            <Segment from={[-XR + 0.6, ymaxL * 0.93]} to={[-XR + 0.6 + D, ymaxL * 0.93]} color="var(--viz-5)" width={3} />
            <Label at={[-XR + 0.6 + D / 2, ymaxL * 0.93]} tex={`\\Delta = ${num(D, 3)}`} offset={[0, 14]} color="var(--viz-5)" size={12} />
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <Plot x={[-4, 2]} y={[-2, 9]} equal={false} height={narrow ? 190 : 190} grid="major" xStep={1} yStep={2} margin={{ left: 40, bottom: 30, top: 8, right: 12 }} xLabel="log₂ Δ" yLabel="bits" ariaLabel={en ? "Quantized entropy and entropy plus log Δ versus log Δ" : "Entropía de la variable cuantizada y esa entropía más log Δ, frente a log Δ"}>
            <Segment from={[-4, hX]} to={[2, hX]} color="var(--ink-2)" width={1.25} dashed />
            <Curve points={sweepH.H} color={COL_H} width={2.5} />
            <Curve points={sweepH.HD} color={COL_HD} width={2.5} />
            <Segment from={[ls, -2]} to={[ls, 9]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[ls, H]} color={COL_H} r={5} />
            <PointMark at={[ls, H + ls]} color={COL_HD} r={5} />
            <Label at={[-3.2, hX]} tex={`h = ${num(hX, 2)}`} offset={[0, -15]} color="var(--ink-2)" size={12} />
          </Plot>
          <Plot x={[-4, 2]} y={[0, Math.max(1.6, Iex * 1.25)]} equal={false} height={150} grid="major" xStep={1} margin={{ left: 40, bottom: 30, top: 8, right: 12 }} xLabel="log₂ Δ" yLabel="bits" ariaLabel={en ? "Mutual information between quantized variables versus log Δ" : "Información mutua entre las variables cuantizadas, frente a log Δ"}>
            <Segment from={[-4, Iex]} to={[2, Iex]} color="var(--ink-2)" width={1.25} dashed />
            <Curve points={sweepI} color={COL_I} width={2.5} />
            <Segment from={[ls, 0]} to={[ls, Math.max(1.6, Iex * 1.25)]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[ls, Iq]} color={COL_I} r={5} />
            <Label at={[-3.2, Iex]} tex={`I = ${num(Iex, 2)}`} offset={[0, -15]} color="var(--ink-2)" size={12} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'density $f$' : 'densidad $f$', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'bins, height $p_i/\\Delta$' : 'celdas, altura $p_i/\\Delta$', color: COL_H, kind: 'area' },
            { label: '$H(X_\\Delta)$', color: COL_H, kind: 'line' },
            { label: '$H(X_\\Delta) + \\log_2\\Delta$', color: COL_HD, kind: 'line' },
            { label: "$I(X'_\\Delta;Y_\\Delta)$", color: COL_I, kind: 'line' },
            { label: en ? 'limit' : 'límite', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
