import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Segmented, Select, Readout, Legend, RichText, PointMark, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, twoCols, useNarrow, fx } from './lib';

/*
  Interactivo 1 de m04-l05: cortar en vertical o en horizontal.
  Pregunta: ¿qué cambia al integrar sumando por franjas del dominio (Riemann) o por capas del recorrido (Lebesgue)?
  Izquierda: n franjas verticales con una etiqueta. Derecha: la medida de cada conjunto de nivel {f ≥ t}, apilada
  por capas de altura 1/m; la suma de las capas es la integral de la función simple s_m = ⌊m f⌋/m ≤ f. Con la
  indicadora de los racionales, las sumas de Riemann dependen de las etiquetas, y todas las capas miden 0.
*/

const NG = 4000; // rejilla de puntos medios para medir conjuntos de nivel
type FKey = 'wave' | 'bump' | 'steps' | 'dirichlet';

const FUNCS: Record<FKey, { label: string; f: (x: number) => number }> = {
  wave: { label: 'Oscilante (continua)', f: (x) => 0.5 + 0.42 * Math.sin(2 * Math.PI * (1.6 * x + 1.4 * x * x)) },
  bump: { label: 'Campana con meseta', f: (x) => 0.12 + 0.8 * Math.exp(-(((x - 0.4) / 0.17) ** 2)) * (x < 0.4 ? 1 : 0.85 + 0.15 * Math.exp(-(((x - 0.4) / 0.4) ** 2))) },
  steps: { label: 'Escalera con 4 valores', f: (x) => (x < 0.25 ? 0.3 : x < 0.6 ? 0.8 : x < 0.85 ? 0.55 : 0.15) },
  dirichlet: { label: 'Indicadora de los racionales', f: () => 0 },
};

export default function RiemannVsLebesgue({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [fk, setFk] = useState<FKey>('steps');
  const [n, setN] = useState(7);
  const [m, setM] = useState(6);
  const [tag, setTag] = useState<'left' | 'mid' | 'right'>('mid');
  const [rho, setRho] = useState(0.5);
  const [probe, setProbe] = useState(0.45);
  const narrow = useNarrow();
  const dir = fk === 'dirichlet';

  const vals = useMemo(() => {
    if (dir) return new Float64Array(NG);
    const f = FUNCS[fk].f;
    return Float64Array.from({ length: NG }, (_, j) => f((j + 0.5) / NG));
  }, [fk, dir]);
  const sorted = useMemo(() => Float64Array.from(vals).sort(), [vals]);
  const graph = useMemo<Vec2[]>(() => (dir ? [] : Array.from({ length: 401 }, (_, i) => [i / 400, FUNCS[fk].f(i / 400)] as Vec2)), [fk, dir]);

  // medida de {f ≥ t} (t > 0 para la indicadora: λ(ℚ ∩ [0,1]) = 0)
  const muGE = (t: number) => {
    if (dir) return t <= 0 ? 1 : 0;
    let lo = 0;
    let hi = NG;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < t - 1e-9) lo = mid + 1;
      else hi = mid;
    }
    return (NG - lo) / NG;
  };
  const ref = dir ? 0 : vals.reduce((s, v) => s + v, 0) / NG;
  const f = FUNCS[fk].f;

  // Riemann: n franjas, una etiqueta cada una
  const strips = useMemo(() => {
    return Array.from({ length: n }, (_, i) => {
      const a = i / n;
      const b = (i + 1) / n;
      if (dir) {
        const rational = Math.floor((i + 1) * rho + 1e-9) > Math.floor(i * rho + 1e-9);
        return { a, b, h: rational ? 1 : 0, lo: 0, hi: 1 };
      }
      const t = tag === 'left' ? a + 0.5 / NG : tag === 'right' ? b - 0.5 / NG : (a + b) / 2;
      let lo = Infinity;
      let hi = -Infinity;
      const j0 = Math.floor(a * NG);
      const j1 = Math.max(j0 + 1, Math.round(b * NG));
      for (let j = j0; j < j1; j++) {
        lo = Math.min(lo, vals[j]);
        hi = Math.max(hi, vals[j]);
      }
      return { a, b, h: f(t), lo, hi };
    });
  }, [n, tag, rho, vals, dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const riemann = strips.reduce((s, r) => s + r.h * (r.b - r.a), 0);
  const lower = strips.reduce((s, r) => s + r.lo * (r.b - r.a), 0);
  const upper = strips.reduce((s, r) => s + r.hi * (r.b - r.a), 0);

  // Lebesgue: capas de altura 1/m; ∫ s_m = Σ_k (1/m) λ(f ≥ k/m)
  const layers = Array.from({ length: m }, (_, k) => ({ y0: k / m, y1: (k + 1) / m, mu: muGE((k + 1) / m) }));
  const lebesgue = layers.reduce((s, l) => s + (l.y1 - l.y0) * l.mu, 0);

  const tail = useMemo<Vec2[]>(() => {
    if (dir) return [[0, 0], [0, 1]] as Vec2[];
    return Array.from({ length: 401 }, (_, i) => [muGE(i / 400), i / 400] as Vec2);
  }, [sorted, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  // intervalos de {f ≥ t*} en el eje x
  const level = useMemo(() => {
    const segs: [number, number][] = [];
    if (dir) return segs;
    let start = -1;
    for (let j = 0; j <= NG; j++) {
      const on = j < NG && vals[j] >= probe - 1e-9;
      if (on && start < 0) start = j;
      if (!on && start >= 0) {
        segs.push([start / NG, j / NG]);
        start = -1;
      }
    }
    return segs;
  }, [vals, probe, dir]);
  const muProbe = muGE(probe);

  const margin = { left: 38, right: 12, top: 10, bottom: 30 };
  const H = narrow ? 250 : 290;
  const reset = () => {
    setFk('steps');
    setN(7);
    setM(6);
    setTag('mid');
    setRho(0.5);
    setProbe(0.45);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? String.raw`Change the function and increase $n$ and $m$: how many strips or layers put each sum within $0.01$ of the integral? For the indicator of $\Q$, change the fraction of rational tags.` : String.raw`Cambia de función y sube $n$ y $m$: ¿con cuántas franjas o capas queda cada suma a menos de $0.01$ de la integral? Con la indicadora de $\Q$, mueve la fracción de etiquetas racionales.`}
      controls={
        <>
          <Select label={en ? "Function $f$ on $[0, 1]$" : "Función $f$ en $[0, 1]$"} value={fk} options={(Object.keys(FUNCS) as FKey[]).map((k) => ({ value: k, label: en ? ({ wave: 'Oscillating (continuous)', bump: 'Bell with plateau', steps: 'Four-value staircase', dirichlet: 'Indicator of the rationals' } as Record<FKey, string>)[k] : FUNCS[k].label }))} onChange={setFk} />
          <Slider label={en ? "Riemann strips $n$" : "Franjas de Riemann $n$"} value={n} min={1} max={80} step={1} onChange={setN} format={(v) => `${v}`} color="var(--viz-1)" />
          {dir ? (
            <Slider label={en ? "Fraction of rational tags" : "Fracción de etiquetas racionales"} value={rho} min={0} max={1} step={0.05} onChange={setRho} format={(v) => fx(v, 2)} color="var(--viz-1)" />
          ) : (
            <Segmented label={en ? "Tag in each strip" : "Etiqueta de cada franja"} value={tag} onChange={setTag} options={[{ value: 'left', label: (en ? "left" : 'izquierda') }, { value: 'mid', label: (en ? "middle" : 'centro') }, { value: 'right', label: (en ? "right" : 'derecha') }]} />
          )}
          <Slider label={en ? "Lebesgue layers $m$" : "Capas de Lebesgue $m$"} value={m} min={1} max={40} step={1} onChange={setM} format={(v) => `${v}`} color="var(--viz-3)" />
          <Slider label={en ? "Probe level $t^*$" : "Nivel $t^*$ de la sonda"} value={probe} min={0.02} max={0.98} step={0.01} onChange={setProbe} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Riemann with $n = ${n}$ tags` : `Riemann con $n = ${n}$ etiquetas`} value={fx(riemann, 4)} color="var(--viz-1)" />
          <Readout label={en ? "Darboux: lower · upper" : "Darboux: inferior · superior"} value={`${fx(lower, 3)} · ${fx(upper, 3)}`} />
          <Readout label={en ? `Lebesgue: $\\int s_m$ with $m = ${m}$` : `Lebesgue: $\\int s_m$ con $m = ${m}$`} value={fx(lebesgue, 4)} color="var(--viz-3)" emphasis />
          <Readout label={String.raw`$\int f \, \dd\lambda$`} value={dir ? (en ? "0 (exact)" : '0 (exacto)') : fx(ref, 4)} />
          <Readout label={String.raw`$\lambda(f \ge t^*)$`} value={dir ? '0' : fx(muProbe, 3)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Riemann: the domain is sliced into $n$ vertical strips" : "Riemann: se corta el dominio en $n$ franjas verticales"} />
          </div>
          <Plot x={[0, 1]} y={[-0.15, 1.06]} equal={false} height={H} grid="major" xStep={0.25} yStep={0.25} margin={margin} xLabel="x" yLabel="f(x)" ariaLabel={en ? "Vertical Riemann strips" : "Franjas verticales de Riemann"}>
            {strips.map((r, i) => (
              <Rect key={i} x0={r.a} x1={r.b} y0={0} y1={r.h} fill="var(--viz-1)" opacity={0.3} stroke="var(--viz-1)" strokeWidth={n > 40 ? 0.4 : 1} />
            ))}
            {!dir && <Curve points={graph} color="var(--ink)" width={2.25} />}
            {dir && (
              <>
                <Segment from={[0, 1]} to={[1, 1]} color="var(--ink)" width={2} dashed />
                <Segment from={[0, 0]} to={[1, 0]} color="var(--ink)" width={2} dashed />
                <PlotText at={[0.5, 0.88]} style={{ fontWeight: 500, fontSize: 11 }}>{en ? "is 1 on the rationals and 0 on the irrationals" : "vale 1 en los racionales y 0 en los irracionales"}</PlotText>
              </>
            )}
            {!dir && <Segment from={[0, probe]} to={[1, probe]} color="var(--viz-3)" width={1.25} dashed />}
            {level.map(([a, b], i) => (
              <Segment key={i} from={[a, -0.105]} to={[b, -0.105]} color="var(--viz-3)" width={6} />
            ))}
            {!dir && <PlotText at={[1, probe]} anchor="end" offset={[-4, -9]} style={{ fontWeight: 600, fontSize: 11, fill: 'var(--viz-3)' }}>t*</PlotText>}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Lebesgue: the range is sliced into $m$ layers and each $\\{f \\ge t\\}$ is measured" : "Lebesgue: se corta el recorrido en $m$ capas y se mide cada $\\{f \\ge t\\}$"} />
          </div>
          <Plot x={[0, 1]} y={[-0.15, 1.06]} equal={false} height={H} grid="major" xStep={0.25} yStep={0.25} margin={margin} xLabel="λ(f ≥ t)" yLabel="t" ariaLabel={en ? "Measure of level sets stacked in layers" : "Medida de los conjuntos de nivel apilada por capas"}>
            {layers.map((l, k) => (
              <Rect key={k} x0={0} x1={l.mu} y0={l.y0} y1={l.y1} fill="var(--viz-3)" opacity={k % 2 === 0 ? 0.42 : 0.28} stroke="var(--viz-3)" strokeWidth={m > 20 ? 0.4 : 1} />
            ))}
            <Curve points={tail} color="var(--ink)" width={2.25} />
            <Segment from={[0, probe]} to={[1, probe]} color="var(--viz-3)" width={1.25} dashed />
            <PointMark at={[muProbe, probe]} color="var(--viz-3)" r={5} />
            {dir && <PlotText at={[0.5, 0.72]} style={{ fontWeight: 500, fontSize: 11 }}>{(en ? "λ(ℚ ∩ [0, 1]) = 0: all layers have measure 0" : 'λ(ℚ ∩ [0, 1]) = 0: todas las capas miden 0')}</PlotText>}
            <PlotText at={[Math.min(0.78, muProbe + 0.04), probe]} anchor="start" offset={[4, -10]} style={{ fontWeight: 600, fontSize: 11, fill: 'var(--viz-3)' }}>{`λ = ${fx(muProbe, 2)}`}</PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "Riemann strips (height $f$ at the tag)" : 'franjas de Riemann (altura $f$ en la etiqueta)'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? "Lebesgue layers (width $\\lambda(f \\ge t)$)" : 'capas de Lebesgue (ancho $\\lambda(f \\ge t)$)'), color: 'var(--viz-3)', kind: 'area' },
            { label: (en ? "graph of $f$ / measure of $\\{f \\ge t\\}$" : 'gráfica de $f$ / medida de $\\{f \\ge t\\}$'), color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
