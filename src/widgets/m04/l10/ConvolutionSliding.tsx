import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, Polygon, PointMark, Segmented, Select, Slider, Toggle, Button, Readout, Legend, RichText, useAnimationFrame, clamp, type Vec2 } from '@/widgets/kit';
import { panelTitle, fx, normPdf, normCdf, useNarrow, prefersReducedMotion } from './lib';

/*
  Interactivo 4 de m04-l10: la convolución como deslizamiento.
  Modo «Deslizar»: la densidad de X + Y en s es el área bajo p_X(x) · p_Y(s − x): se refleja p_Y, se desliza hasta s y se
  multiplica. Al mover s se va dibujando toda la curva de X + Y.
  Modo «Repetir»: la suma de n copias independientes de una misma ley, estandarizada, frente a la campana: el anticipo
  del teorema central del límite (con la convolución exacta, en una rejilla).
*/

interface Dens {
  label: string;
  pdf: (x: number) => number;
  cdf: (x: number) => number;
  mean: number;
  sd: number;
}
const DENS: Record<string, Dens> = {
  unif: { label: 'Uniforme en [−1, 1]', pdf: (x) => (Math.abs(x) <= 1 ? 0.5 : 0), cdf: (x) => clamp((x + 1) / 2, 0, 1), mean: 0, sd: Math.sqrt(1 / 3) },
  exp: { label: 'Exponencial (1)', pdf: (x) => (x < 0 ? 0 : Math.exp(-x)), cdf: (x) => (x < 0 ? 0 : 1 - Math.exp(-x)), mean: 1, sd: 1 },
  bimodal: { label: 'Dos picos en ±1.2', pdf: (x) => 0.5 * normPdf(x, -1.2, 0.35) + 0.5 * normPdf(x, 1.2, 0.35), cdf: (x) => 0.5 * normCdf(x, -1.2, 0.35) + 0.5 * normCdf(x, 1.2, 0.35), mean: 0, sd: Math.sqrt(1.44 + 0.1225) },
  ramp: { label: 'Rampa 2(1 − x) en [0, 1]', pdf: (x) => (x < 0 || x > 1 ? 0 : 2 * (1 - x)), cdf: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 2), mean: 1 / 3, sd: Math.sqrt(1 / 18) },
  normal: { label: 'Normal (0, 1)', pdf: (x) => normPdf(x), cdf: (x) => normCdf(x), mean: 0, sd: 1 },
};
const OPTS = Object.entries(DENS).map(([k, v]) => ({ value: k, label: v.label }));

const T0 = -5;
const T1 = 9;
const HT = 0.04;
const NT = Math.round((T1 - T0) / HT) + 1;
const TG = Array.from({ length: NT }, (_, i) => T0 + i * HT);

const HZ = 0.05;
const ZLO = -7;
const NZ = Math.round(14 / HZ) + 1;
const NMAX = 8;

export default function ConvolutionSliding({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [mode, setMode] = useState<'slide' | 'repeat'>('slide');
  const [kx, setKx] = useState('unif');
  const [ky, setKy] = useState('unif');
  const [s, setS] = useState(1.5);
  const [reveal, setReveal] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [n, setN] = useState(3);
  const [kr, setKr] = useState('exp');
  const narrow = useNarrow();

  useAnimationFrame((_, dt) => {
    setS((v) => {
      const nx = v + dt * 2.2;
      return nx > 8 ? -4 : nx;
    });
  }, playing && mode === 'slide');

  /* ---------------- modo deslizar ---------------- */
  const dx = DENS[kx];
  const dy = DENS[ky];
  const cellX = (x: number) => (dx.cdf(x + HT / 2) - dx.cdf(x - HT / 2)) / HT;
  const cellY = (x: number) => (dy.cdf(x + HT / 2) - dy.cdf(x - HT / 2)) / HT;
  const px_ = useMemo(() => TG.map(cellX), [kx]); // eslint-disable-line react-hooks/exhaustive-deps
  const py_ = useMemo(() => TG.map(cellY), [ky]); // eslint-disable-line react-hooks/exhaustive-deps
  const conv = useMemo(() => TG.map((sv) => {
    let acc = 0;
    for (let i = 0; i < NT; i++) acc += px_[i] * cellY(sv - TG[i]);
    return acc * HT;
  }), [px_, ky]); // eslint-disable-line react-hooks/exhaustive-deps

  const sv = clamp(s, -4, 8);
  const refl = TG.map((x) => cellY(sv - x));
  const prod = TG.map((_, i) => px_[i] * refl[i]);
  const areaProd = prod.reduce((a, v) => a + v, 0) * HT;
  const total = conv.reduce((a, v) => a + v, 0) * HT;
  const ymaxTop = Math.max(0.5, ...px_, ...py_) * 1.15;
  const ymaxBot = Math.max(0.3, ...conv) * 1.2;
  const jIdx = Math.round((sv - T0) / HT);
  const asPts = (ys: number[], upTo = NT - 1): Vec2[] => ys.slice(0, upTo + 1).map((y, i) => [TG[i], y] as Vec2);

  /* ---------------- modo repetir ---------------- */
  const rep = useMemo(() => {
    const d = DENS[kr];
    const masses = Array.from({ length: NZ }, (_, i) => {
      const z = ZLO + i * HZ;
      return Math.max(0, d.cdf(d.mean + d.sd * (z + HZ / 2)) - d.cdf(d.mean + d.sd * (z - HZ / 2)));
    });
    const tot = masses.reduce((a, v) => a + v, 0);
    const m1 = masses.map((v) => v / tot);
    const out: { w: number[]; g: number[]; skew: number; kurt: number; err: number }[] = [];
    let cur = m1;
    for (let k = 1; k <= NMAX; k++) {
      if (k > 1) {
        const nxt = new Array(cur.length + NZ - 1).fill(0);
        for (let i = 0; i < cur.length; i++) {
          const ci = cur[i];
          if (ci < 1e-14) continue;
          for (let j = 0; j < NZ; j++) nxt[i + j] += ci * m1[j];
        }
        cur = nxt;
      }
      const sq = Math.sqrt(k);
      const w = cur.map((_, i) => (k * ZLO + i * HZ) / sq);
      const g = cur.map((m) => (m * sq) / HZ);
      let mu = 0;
      let v2 = 0;
      let v3 = 0;
      let v4 = 0;
      cur.forEach((m, i) => {
        mu += m * w[i];
      });
      cur.forEach((m, i) => {
        const e = w[i] - mu;
        v2 += m * e * e;
        v3 += m * e ** 3;
        v4 += m * e ** 4;
      });
      let err = 0;
      w.forEach((wi, i) => {
        if (Math.abs(wi) <= 5) err = Math.max(err, Math.abs(g[i] - normPdf(wi)));
      });
      out.push({ w, g, skew: v3 / v2 ** 1.5, kurt: v4 / (v2 * v2) - 3, err });
    }
    return out;
  }, [kr]);
  const cr = rep[Math.min(n, NMAX) - 1];
  const gPts: Vec2[] = cr.w.map((w, i) => [w, cr.g[i]] as Vec2).filter((p) => Math.abs(p[0]) <= 4.4);
  const phiPts: Vec2[] = Array.from({ length: 177 }, (_, i) => {
    const w = -4.4 + (8.8 * i) / 176;
    return [w, normPdf(w)] as Vec2;
  });
  const ymaxRep = Math.max(0.45, ...gPts.map((p) => p[1])) * 1.1;
  const base1 = rep[0];
  const skew1 = base1.skew;
  const kurt1 = base1.kurt;

  const reset = () => {
    setMode('slide');
    setKx('unif');
    setKy('unif');
    setS(1.5);
    setReveal(true);
    setPlaying(false);
    setN(3);
    setKr('exp');
  };
  const margin = { left: 30, right: 10, top: 8, bottom: 22 };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={mode === 'slide' ? (en ? "Move $s$ (or press Play): the orange density is $p_Y$ reflected and shifted to $s$; the magenta area under the product is the convolution value at $s$." : 'Mueve $s$ (o pulsa Reproducir): la densidad naranja es $p_Y$ reflejada y desplazada a $s$; el área magenta bajo el producto es el valor de la convolución en $s$.') : (en ? "Raise $n$ and watch the standardized sum approach the bell, while skewness and kurtosis shrink." : 'Sube $n$ y observa cómo la suma estandarizada se acerca a la campana, y cómo se encogen la asimetría y la curtosis.')}
      controls={
        <>
          <Segmented label={en ? "View" : "Qué ver"} value={mode} options={[{ value: 'slide', label: (en ? "Slide: $X + Y$" : 'Deslizar: $X + Y$') }, { value: 'repeat', label: (en ? "Repeat: $X_1 + \\cdots + X_n$" : 'Repetir: $X_1 + \\cdots + X_n$') }]} onChange={(v) => { setMode(v); setPlaying(false); }} />
          {mode === 'slide' ? (
            <>
              <Select label={en ? "Law of $X$" : "Ley de $X$"} value={kx} options={en ? OPTS.map((o) => ({ ...o, label: ({ unif: "Uniform on [−1, 1]", exp: "Exponential (1)", bimodal: "Two peaks at ±1.2", ramp: "Ramp 2(1 − x) on [0, 1]", normal: "Normal (0, 1)" } as Record<string, string>)[o.value] })) : OPTS} onChange={setKx} />
              <Select label={en ? "Law of $Y$ (independent)" : "Ley de $Y$ (independiente)"} value={ky} options={en ? OPTS.map((o) => ({ ...o, label: ({ unif: "Uniform on [−1, 1]", exp: "Exponential (1)", bimodal: "Two peaks at ±1.2", ramp: "Ramp 2(1 − x) on [0, 1]", normal: "Normal (0, 1)" } as Record<string, string>)[o.value] })) : OPTS} onChange={setKy} />
              <Slider label={en ? "Shift $s$" : "Desplazamiento $s$"} value={sv} min={-4} max={8} step={0.05} onChange={setS} format={(v) => fx(v, 2)} />
              <Toggle label={en ? "Draw only the traversed portion" : "Dibujar solo lo recorrido"} checked={reveal} onChange={setReveal} />
              <Button variant="primary" onClick={() => { if (!playing && prefersReducedMotion()) setS(sv + 1); else setPlaying(!playing); }}>{playing ? (en ? "Pause" : 'Pausar') : (en ? "Play" : 'Reproducir')}</Button>
            </>
          ) : (
            <>
              <Select label={en ? "Common law of the summands" : "Ley común de los sumandos"} value={kr} options={en ? OPTS.map((o) => ({ ...o, label: ({ unif: "Uniform on [−1, 1]", exp: "Exponential (1)", bimodal: "Two peaks at ±1.2", ramp: "Ramp 2(1 − x) on [0, 1]", normal: "Normal (0, 1)" } as Record<string, string>)[o.value] })) : OPTS} onChange={setKr} />
              <Slider label={en ? "Number of summands $n$" : "Número de sumandos $n$"} value={n} min={1} max={NMAX} step={1} onChange={setN} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'slide' ? (
          <>
            <Readout label={en ? "Shift $s$" : "Desplazamiento $s$"} value={fx(sv, 2)} />
            <Readout label="$p_{X+Y}(s) = \int p_X(x)\,p_Y(s - x)\dd x$" value={fx(areaProd, 4)} emphasis />
            <Readout label={en ? "$\\E[X+Y]$ (from the curve) and $\\E[X]+\\E[Y]$" : "$\\E[X+Y]$ (de la curva) y $\\E[X]+\\E[Y]$"} value={`${fx(TG.reduce((a, t, i) => a + t * conv[i], 0) * HT, 3)}  ${en ? "and" : "y"}  ${fx(dx.mean + dy.mean, 3)}`} />
            <Readout label={en ? "$\\int p_{X+Y}$ (check)" : "$\\int p_{X+Y}$ (comprobación)"} value={fx(total, 4)} />
          </>
        ) : (
          <>
            <Readout label={en ? "Summands $n$" : "Sumandos $n$"} value={String(n)} />
            <Readout label="$\max\abs{g_n - \varphi}$ en $[-5, 5]$" value={fx(cr.err, 4)} emphasis />
            <Readout label={en ? "Measured and theoretical skewness $\\gamma_1/\\sqrt{n}$" : "Asimetría medida y teórica $\\gamma_1/\\sqrt{n}$"} value={`${fx(cr.skew, 3)}  ${en ? "and" : "y"}  ${fx(skew1 / Math.sqrt(n), 3)}`} />
            <Readout label={en ? "Measured and theoretical excess kurtosis $\\kappa/n$" : "Curtosis en exceso medida y teórica $\\kappa/n$"} value={`${fx(cr.kurt, 3)}  ${en ? "and" : "y"}  ${fx(kurt1 / n, 3)}`} />
          </>
        )
      }
    >
      {mode === 'slide' ? (
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Above: $p_X(x)$ (blue), $p_Y(s - x)$ (orange) and their product (magenta). Below: $p_{X+Y}$, the magenta area for each $s$" : "Arriba: $p_X(x)$ (azul), $p_Y(s - x)$ (naranja) y su producto (magenta). Abajo: $p_{X+Y}$, el área magenta de cada $s$"} />
          </div>
          <Plot x={[T0, T1]} y={[0, ymaxTop]} equal={false} height={narrow ? 190 : 210} grid="major" axes ticks margin={margin} ariaLabel={en ? "The two densities, one reflected and shifted, and their product" : "Las dos densidades, una reflejada y desplazada, y su producto"}>
            <Polygon points={[[T0, 0], ...asPts(px_), [T1, 0]]} fill="var(--viz-1)" fillOpacity={0.14} stroke="var(--viz-1)" width={2} />
            <Polygon points={[[T0, 0], ...asPts(refl), [T1, 0]]} fill="var(--viz-2)" fillOpacity={0.14} stroke="var(--viz-2)" width={2} />
            <Polygon points={[[T0, 0], ...asPts(prod), [T1, 0]]} fill="var(--viz-5)" fillOpacity={0.55} stroke="var(--viz-5)" width={1.5} />
          </Plot>
          <Plot x={[T0, T1]} y={[0, ymaxBot]} equal={false} height={narrow ? 150 : 170} grid="major" axes ticks margin={margin} ariaLabel={en ? "Density of the sum" : "Densidad de la suma"}>
            <Curve points={asPts(conv)} color="var(--viz-5)" width={1.5} dashed opacity={reveal ? 0.35 : 1} />
            {reveal && <Curve points={asPts(conv, jIdx)} color="var(--viz-5)" width={3} />}
            <Segment from={[sv, 0]} to={[sv, conv[jIdx] ?? 0]} color="var(--viz-5)" width={1.5} dashed />
            <PointMark at={[sv, conv[jIdx] ?? 0]} color="var(--viz-5)" r={6} />
          </Plot>
          <Legend items={[{ label: '$p_X(x)$', color: 'var(--viz-1)', kind: 'area' }, { label: (en ? "$p_Y(s - x)$ (reflected)" : '$p_Y(s - x)$ (reflejada)'), color: 'var(--viz-2)', kind: 'area' }, { label: (en ? "product and its area" : 'producto y su área'), color: 'var(--viz-5)', kind: 'area' }]} />
        </div>
      ) : (
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Density of $(S_n - n\\mu)/(\\sigma\\sqrt{n})$ with $n = ${n}$ (orange) versus standard normal (line)` : `Densidad de $(S_n - n\\mu)/(\\sigma\\sqrt{n})$ con $n = ${n}$ (naranja) frente a la normal estándar (trazo)`} />
          </div>
          <Plot x={[-4.4, 4.4]} y={[0, ymaxRep]} equal={false} height={narrow ? 250 : 300} grid="major" axes ticks margin={margin} ariaLabel={en ? "Standardized sum of n variables versus normal" : "Suma estandarizada de n variables frente a la normal"}>
            <Polygon points={[[gPts[0][0], 0], ...gPts, [gPts[gPts.length - 1][0], 0]]} fill="var(--viz-2)" fillOpacity={0.22} stroke="var(--viz-2)" width={2.5} />
            <Curve points={phiPts} color="var(--ink)" width={2} dashed />
          </Plot>
          <Legend items={[{ label: en ? `sum of $n = ${n}$, standardized` : `suma de $n = ${n}$, estandarizada`, color: 'var(--viz-2)', kind: 'area' }, { label: (en ? "standard normal $\\varphi$" : 'normal estándar $\\varphi$'), color: 'var(--ink)', kind: 'dash' }]} />
        </div>
      )}
    </Widget>
  );
}
