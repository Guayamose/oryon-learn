import { useMemo, useState } from 'react';
import {
  Widget,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  useNarrow,
} from '@/widgets/kit';
import { COL, makeLowRank, svd, recompose, frob, f, panelTitle, px } from './lib';

/*
  Interactivo 4 de m06-l11: el proximal de la norma nuclear.
  Pregunta: ¿qué hace prox_{τ‖·‖*} con una matriz y por qué reduce el rango?
  Se observa Y = X₀ + ruido con X₀ de rango r (12×12). El proximal de la norma nuclear descompone Y = UΣVᵀ y resta τ a cada
  valor singular (umbral suave), anulando los menores que τ. Se compara con el umbral duro (truncar sin encoger) y se
  dibuja el error de reconstrucción frente a τ.
*/

const M = 12;
type Mode = 'soft' | 'hard';

function Heat({ A, vmax, title }: { A: number[][]; vmax: number; title: string }) {
  return (
    <figure style={{ margin: 0, minWidth: 0 }}>
      <div style={{ ...panelTitle, textAlign: 'center', margin: '0 0 0.2rem 0' }}><RichText text={title} /></div>
      <svg viewBox={`0 0 ${M} ${M}`} style={{ display: 'block', width: '100%', height: 'auto', border: '1px solid var(--viz-grid)', borderRadius: 4 }} shapeRendering="crispEdges" role="img" aria-label={title}>
        <rect x={0} y={0} width={M} height={M} fill="var(--viz-surface)" />
        {A.map((row, i) =>
          row.map((v, j) => (
            <rect key={`${i}-${j}`} x={j} y={i} width={1} height={1} fill={v >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} fillOpacity={px(Math.min(1, Math.abs(v) / vmax) * 0.95)} />
          )),
        )}
      </svg>
    </figure>
  );
}

export default function SingularValueThreshold({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [r, setR] = useState(3);
  const [noise, setNoise] = useState(0.5);
  const [tau, setTau] = useState(3);
  const [mode, setMode] = useState<Mode>('soft');
  const [seed, setSeed] = useState(5);
  const narrow = useNarrow();

  const data = useMemo(() => {
    const { truth, noisy } = makeLowRank(M, M, r, noise, seed);
    const fy = svd(noisy);
    const ft = svd(truth);
    return { truth, noisy, fy, ft };
  }, [r, noise, seed]);
  const { truth, noisy, fy, ft } = data;
  const smax = Math.ceil(fy.s[0] + 0.5);
  const t = Math.min(tau, smax);

  const shrink = (s: number[], tt: number, m: Mode) => s.map((x) => (m === 'soft' ? Math.max(x - tt, 0) : x > tt ? x : 0));
  const w = shrink(fy.s, t, mode);
  const X = useMemo(() => recompose(fy, w), [fy, w]);
  const rank = w.filter((x) => x > 0).length;
  const nuc = w.reduce((a, b) => a + b, 0);
  const errY = frob(noisy, truth);
  const errX = frob(X, truth);

  const yTop = Math.max(errY * 1.6, 1);
  const curves = useMemo(() => {
    const soft: [number, number][] = [];
    const hard: [number, number][] = [];
    let best = { tau: 0, err: Infinity };
    for (let i = 0; i <= 60; i++) {
      const tt = (smax * i) / 60;
      const es = frob(recompose(fy, shrink(fy.s, tt, 'soft')), truth);
      const eh = frob(recompose(fy, shrink(fy.s, tt, 'hard')), truth);
      soft.push([tt, Math.min(es, yTop)]);
      hard.push([tt, Math.min(eh, yTop)]);
    }
    for (const [tt, e] of mode === 'soft' ? soft : hard) if (e < best.err) best = { tau: tt, err: e };
    return { soft, hard, best };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fy, truth, smax, mode]);

  const vmax = Math.max(...truth.flat().map(Math.abs)) * 1.1;
  const edge = noise * 2 * Math.sqrt(M);

  // gráfico de barras de valores singulares
  const W = 320;
  const H = 170;
  const mL = 28;
  const mB = 22;
  const mT = 10;
  const bw = (W - mL - 8) / M;
  const ys = (v: number) => px(H - mB - (v / smax) * (H - mB - mT));
  const bars = fy.s.map((s, i) => {
    const x0 = mL + i * bw;
    return (
      <g key={i}>
        <rect x={px(x0 + bw * 0.12)} y={ys(s)} width={px(bw * 0.76)} height={px(H - mB - (ys(s) as number))} fill="var(--ink-3)" fillOpacity={0.28} />
        {w[i] > 0 && <rect x={px(x0 + bw * 0.12)} y={ys(w[i])} width={px(bw * 0.76)} height={px(H - mB - (ys(w[i]) as number))} fill={COL.res} />}
        {i < r && <circle cx={px(x0 + bw / 2)} cy={ys(ft.s[i])} r={3.2} fill="none" stroke="var(--ink)" strokeWidth={1.4} />}
        <text x={px(x0 + bw / 2)} y={H - 7} textAnchor="middle" fontSize={9} fill="var(--ink-3)">{i + 1}</text>
      </g>
    );
  });
  const ticks = [0, Math.round(smax / 2), smax];

  const noteEn =
    rank === r && errX < errY
      ? { tone: 'good' as const, text: `The proximal retained exactly the $${r}$ singular values of the signal and the reconstruction ($${f(errX)}$) improves on the observation ($${f(errY)}$).` }
      : rank > r
        ? { tone: 'info' as const, text: `With $\\tau$ below the noise level, $${rank - r}$ spurious singular values survive: rank $${rank}$ exceeds the true rank, $${r}$.` }
        : { tone: 'warn' as const, text: `With $\\tau$ too large, signal singular values are eliminated (rank $${rank} < ${r}$): thresholding erases information as well as noise.` };
  const note =
    rank === r && errX < errY
      ? { tone: 'good' as const, text: `El proximal ha dejado exactamente los $${r}$ valores singulares de la señal y la reconstrucción ($${f(errX)}$) mejora a la observación ($${f(errY)}$).` }
      : rank > r
        ? { tone: 'info' as const, text: `Con $\\tau$ por debajo del ruido sobreviven $${rank - r}$ valores singulares espurios: el rango $${rank}$ es mayor que el verdadero, $${r}$.` }
        : { tone: 'warn' as const, text: `Con $\\tau$ demasiado grande se anulan valores singulares de la señal (rango $${rank} < ${r}$): el umbral borra información, no solo ruido.` };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setR(3);
        setNoise(0.5);
        setTau(3);
        setMode('soft');
        setSeed(5);
      }}
      hint={en ? "Increase $\\tau$: light bars show observed singular values; magenta bars show those remaining after subtracting $\\tau$. Circles show the true signal. Compare soft thresholding (the proximal) with hard thresholding." : "Sube $\\tau$: las barras claras son los valores singulares observados; las magentas, los que quedan tras restar $\\tau$. Los círculos son los de la señal verdadera. Compara el umbral suave (el proximal) con el duro."}
      controls={
        <>
          <Slider label={en ? "Threshold $\\tau$" : "Umbral $\\tau$"} value={t} min={0} max={smax} step={0.05} onChange={setTau} format={(v) => f(v)} color={COL.res} />
          <Slider label={en ? "True rank $r$" : "Rango verdadero $r$"} value={r} min={1} max={5} step={1} onChange={setR} format={(v) => String(v)} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={noise} min={0.1} max={1.2} step={0.05} onChange={setNoise} format={(v) => f(v)} />
          <Segmented<Mode>
            label={en ? "Operation on singular values" : "Operación sobre los valores singulares"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'soft', label: en ? 'Soft (proximal)' : 'Suave (proximal)' },
              { value: 'hard', label: en ? 'Hard (truncate)' : 'Dura (truncar)' },
            ]}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New noise' : 'Nuevo ruido'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rank after thresholding" : "Rango tras el umbral"} value={String(rank)} color={COL.res} emphasis />
          <Readout label={en ? "$\\norm{X}_*$ after thresholding" : "$\\norm{X}_*$ tras el umbral"} value={f(nuc, 2)} />
          <Readout label={en ? "Observation error $\\norm{Y - X_0}_F$" : "Error de la observación $\\norm{Y - X_0}_F$"} value={f(errY, 2)} />
          <Readout label={en ? "Error after thresholding $\\norm{X - X_0}_F$" : "Error tras el umbral $\\norm{X - X_0}_F$"} value={f(errX, 2)} color={COL.res} emphasis />
          <Readout label={en ? "Best $\\tau$ (on grid) and its error" : "Mejor $\\tau$ (de la rejilla) y su error"} value={`${f(curves.best.tau, 1)}  →  ${f(curves.best.err, 2)}`} />
          <Callout tone={(en ? noteEn : note).tone}>
            <RichText text={(en ? noteEn : note).text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: narrow ? '0.4rem' : '0.75rem', alignItems: 'start' }}>
        <Heat A={noisy} vmax={vmax} title={en ? "Observed $Y$" : "Observada $Y$"} />
        <Heat A={X} vmax={vmax} title={mode === 'soft' ? '$\\operatorname{prox}_{\\tau\\norm{\\cdot}_*}(Y)$' : (en ? 'Truncated' : 'Truncada')} />
        <Heat A={truth} vmax={vmax} title={en ? "True $X_0$" : "Verdadera $X_0$"} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start', marginTop: '0.9rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "Singular values of $Y$ and after thresholding" : "Valores singulares de $Y$ y tras el umbral"} /></div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Singular values before and after thresholding" : "Valores singulares antes y después del umbral"}>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={mL} x2={W - 8} y1={ys(tk)} y2={ys(tk)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={mL - 5} y={(ys(tk) as number) + 3} textAnchor="end" fontSize={9} fill="var(--ink-3)">{tk}</text>
              </g>
            ))}
            {bars}
            <line x1={mL} x2={W - 8} y1={ys(edge < smax ? edge : smax)} y2={ys(edge < smax ? edge : smax)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="2 3" />
            <text x={W - 10} y={(ys(edge < smax ? edge : smax) as number) - 4} textAnchor="end" fontSize={9} fill="var(--ink-3)">{en ? 'noise edge' : 'borde del ruido'}</text>
            <line x1={mL} x2={W - 8} y1={ys(t)} y2={ys(t)} stroke={COL.cursor} strokeWidth={2} strokeDasharray="5 4" />
            <text x={mL + 4} y={(ys(t) as number) - 5} fontSize={10} fontWeight={600} fill={COL.cursor}>τ</text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "Error $\\norm{X - X_0}_F$ versus $\\tau$" : "Error $\\norm{X - X_0}_F$ frente a $\\tau$"} /></div>
          <LineChart
            height={170}
            marker={t}
            series={[
              { name: en ? 'soft (proximal)' : 'suave (proximal)', color: COL.res, points: curves.soft },
              { name: en ? 'hard (truncate)' : 'dura (truncar)', color: 'var(--viz-1)', points: curves.hard, dashed: true },
            ]}
            x={{ label: en ? 'threshold τ' : 'umbral τ', domain: [0, smax] }}
            y={{ label: 'error', domain: [0, yTop] }}
            endDots={false}
          />
        </div>
      </div>
      <Legend
        items={[
          { label: en ? 'observed singular values' : 'valores singulares observados', color: 'var(--ink-3)', kind: 'area' },
          { label: en ? 'after thresholding' : 'tras el umbral', color: COL.res, kind: 'area' },
          { label: en ? 'signal singular values' : 'valores singulares de la señal', color: 'var(--ink)', kind: 'dot' },
          { label: en ? 'positive entry' : 'entrada positiva', color: 'var(--viz-1)', kind: 'area' },
          { label: en ? 'negative entry' : 'entrada negativa', color: 'var(--viz-8)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
