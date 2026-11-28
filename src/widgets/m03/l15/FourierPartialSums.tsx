import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  PointMark,
  Polygon,
  Slider,
  Select,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  usePlot,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import {
  KMAX,
  TAU,
  PlotText,
  tickStyle,
  presetPeriodic,
  sampledPeriodic,
  trigTable,
  partialSum,
  gibbsOvershoot,
  amp,
  loglogSlope,
  num,
  sig,
  sup,
  px,
  type PresetKey,
  type Periodic,
} from './lib';

/*
  Interactivo 1 de m03-l15: sumar armónicos.
  Pregunta: ¿cómo se reconstruye una función periódica sumando senos y cosenos, y qué dice el espectro de ella?
  El lector elige una función (cuadrada, diente de sierra, triangular, suave) o dibuja la suya encima de la gráfica
  y añade armónicos uno a uno. Cada armónico aparece como barra en el espectro y como curva (su proyección sobre
  el plano de cos kx, sin kx) en la gráfica. Descubre: (1) junto a un salto, S_N sobrepasa el valor de la función en
  casi un 9 % del salto y el pico no baja al subir N (Gibbs); (2) los coeficientes decaen como 1/k con saltos, como
  1/k² con esquinas y geométricamente con funciones analíticas; (3) el error en L² baja aunque el máximo no.
*/

type Key = PresetKey | 'draw';
const OPTIONS: { value: Key; label: string }[] = [
  { value: 'square', label: 'Onda cuadrada (saltos)' },
  { value: 'saw', label: 'Diente de sierra (un salto)' },
  { value: 'tri', label: 'Triangular |x| (esquinas)' },
  { value: 'smooth', label: 'Suave (analítica)' },
  { value: 'draw', label: 'Dibujo libre' },
];
const NMAX = 60;
const N0 = 9;
const M = 256; // muestras del dibujo libre
const XR: [number, number] = [-3.75, 3.75];
const YR: [number, number] = [-1.5, 1.5];
const NG = 751;
const XS = (() => {
  const g = new Float64Array(NG);
  for (let i = 0; i < NG; i++) g[i] = XR[0] + ((XR[1] - XR[0]) * i) / (NG - 1);
  return g;
})();
const C_F = 'var(--ink-2)';
const C_S = ROLE.u;
const C_H = ROLE.e1;
const C_G = ROLE.w;

function sampleFrom(P: Periodic): Float64Array {
  const s = new Float64Array(M);
  for (let j = 0; j < M; j++) s[j] = P.f(-Math.PI + (TAU * j) / M);
  return s;
}

/** Puntos de f con cortes en los saltos (la curva no une los dos lados). */
function graphPoints(P: Periodic, a: number, b: number): Vec2[] {
  const pts: Vec2[] = [];
  const n = 500;
  let prev = NaN;
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    const y = P.f(x);
    if (Number.isFinite(prev) && Math.abs(y - prev) > 0.25) pts.push([NaN, NaN]);
    pts.push([x, y]);
    prev = y;
  }
  return pts;
}

/** Capa transparente sobre [−π, π] para dibujar con el puntero. */
function DrawLayer({ onDraw, onEnd }: { onDraw: (from: Vec2 | null, to: Vec2) => void; onEnd: () => void }) {
  const { sx, sy, invert, svg, width, height } = usePlot();
  const last = useRef<Vec2 | null>(null);
  const toMath = (e: RPointerEvent): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return invert(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
  };
  const x0 = sx(-Math.PI);
  const x1 = sx(Math.PI);
  const y0 = sy(YR[1]);
  const y1 = sy(YR[0]);
  return (
    <rect
      x={px(x0)}
      y={px(y0)}
      width={px(x1 - x0)}
      height={px(y1 - y0)}
      fill="transparent"
      style={{ cursor: 'crosshair', touchAction: 'none' }}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        const p = toMath(e);
        onDraw(null, p);
        last.current = p;
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        const p = toMath(e);
        onDraw(last.current, p);
        last.current = p;
      }}
      onPointerUp={() => {
        last.current = null;
        onEnd();
      }}
      onPointerCancel={() => {
        last.current = null;
        onEnd();
      }}
    />
  );
}

export default function FourierPartialSums({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('square');
  const [N, setN] = useState(N0);
  const [logScale, setLogScale] = useState(true);
  const [samples, setSamples] = useState<Float64Array>(() => sampleFrom(presetPeriodic('square')));
  const [playing, setPlaying] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const narrow = useNarrow();

  const P = useMemo<Periodic>(() => (key === 'draw' ? sampledPeriodic(samples) : presetPeriodic(key)), [key, samples]);
  const tab = useMemo(() => trigTable(XS), []);
  const SN = useMemo(() => partialSum(P, N, tab, NG), [P, N, tab]);
  const gibbs = useMemo(() => gibbsOvershoot(P, N), [P, N]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setN((n) => {
        if (n >= NMAX) {
          setPlaying(false);
          return n;
        }
        return n + 1;
      });
    }, 380);
    return () => window.clearInterval(id);
  }, [playing]);

  // error en L² por Parseval (medida normalizada dx/2π) y error máximo en [−π, π]
  let partialEnergy = (P.a[0] * P.a[0]) / 4;
  for (let k = 1; k <= N; k++) partialEnergy += (P.a[k] ** 2 + P.b[k] ** 2) / 2;
  const l2 = Math.sqrt(Math.max(0, P.energy - partialEnergy));
  let supErr = 0;
  for (let i = 0; i < NG; i++) {
    if (Math.abs(XS[i]) > Math.PI) continue;
    supErr = Math.max(supErr, Math.abs(P.f(XS[i]) - SN[i]));
  }

  // espectro
  const amps = Array.from({ length: KMAX + 1 }, (_, k) => (k === 0 ? Math.abs(P.a[0]) / 2 : amp(P, k)));
  const nz: [number, number][] = [];
  for (let k = 4; k <= 48; k++) if (amps[k] > 1e-9 * (amps[1] || 1)) nz.push([k, amps[k]]);
  const slope = loglogSlope(nz);
  const ratios: number[] = [];
  for (let k = 3; k <= 12; k++) if (amps[k] > 1e-12 && amps[k + 1] > 1e-12) ratios.push(amps[k + 1] / amps[k]);
  const geo = ratios.length > 4 && Math.max(...ratios) - Math.min(...ratios) < 0.02 ? ratios.reduce((s, v) => s + v, 0) / ratios.length : null;
  const k0 = amps.findIndex((v, k) => k >= 1 && v > 1e-9);
  const A0 = k0 > 0 ? amps[k0] : 1;

  const hN = N >= 1 ? (x: number) => P.a[N] * Math.cos(N * x) + P.b[N] * Math.sin(N * x) : null;
  const hAmp = N >= 1 ? amp(P, N) : 0;

  const onDraw = (from: Vec2 | null, to: Vec2) => {
    setPlaying(false);
    setDrawing(true);
    const base = key === 'draw' ? samples : sampleFrom(P);
    const next = new Float64Array(base);
    const idx = (x: number) => ((Math.max(-Math.PI, Math.min(Math.PI - 1e-9, x)) + Math.PI) / TAU) * M;
    const clampY = (y: number) => Math.max(-1.3, Math.min(1.3, y));
    const a = from ?? to;
    const ia = idx(a[0]);
    const ib = idx(to[0]);
    const lo = Math.floor(Math.min(ia, ib));
    const hi = Math.ceil(Math.max(ia, ib));
    for (let j = Math.max(0, lo); j <= Math.min(M - 1, hi); j++) {
      const t = ib === ia ? 1 : (j - ia) / (ib - ia);
      const u = Math.max(0, Math.min(1, t));
      next[j] = clampY(a[1] + (to[1] - a[1]) * u);
    }
    setSamples(next);
    if (key !== 'draw') setKey('draw');
  };

  const reset = () => {
    setKey('square');
    setN(N0);
    setLogScale(true);
    setPlaying(false);
    setSamples(sampleFrom(presetPeriodic('square')));
  };

  const status = (() => {
    if (drawing && key === 'draw' && P.jumps.length)
      return { tone: 'warn' as const, text: (en ? 'Your drawing starts and ends at different heights: its periodic extension jumps at $\\pm\\pi$, Gibbs appears there and coefficients decay as $1/k$.' : 'Tu dibujo empieza y acaba a alturas distintas: la extensión periódica salta en $\\pm\\pi$, aparece Gibbs allí y los coeficientes decaen como $1/k$.') };
    if (gibbs && gibbs.frac > 0.02 && N >= 5)
      return { tone: 'warn' as const, text: en ? `Near the jump, $S_N f$ overshoots by ${num(100 * gibbs.frac, 1)}% of the jump. Increase $N$: the peak narrows and approaches the jump, but its height tends to $8.95$%, not zero.` : `Junto al salto, $S_N f$ sobrepasa en un ${num(100 * gibbs.frac, 1)} % del salto. Sube $N$: el pico se estrecha y se acerca al salto, pero su altura tiende a $8.95$ %, no a cero.` };
    if (key === 'tri') return { tone: 'good' as const, text: (en ? 'No jumps, only corners: coefficients decay as $1/k^2$, their sum converges and the series converges uniformly. Maximum error decreases with $N$.' : 'Sin saltos, solo esquinas: los coeficientes decaen como $1/k^2$, su suma converge y la serie converge uniformemente. El error máximo baja con $N$.') };
    if (key === 'smooth') return { tone: 'good' as const, text: (en ? 'Analytic function: coefficients decay geometrically ($r^k$ with $r = 0.5$), and a few harmonics suffice for an invisible error.' : 'Función analítica: los coeficientes decaen geométricamente ($r^k$ con $r = 0.5$) y unos pocos armónicos bastan para un error invisible.') };
    return null;
  })();

  const mainH = narrow ? 240 : 300;
  const specH = narrow ? 170 : 190;
  const fOut = graphPoints(P, XR[0], XR[1]);
  const fIn = fOut.filter(([x]) => !Number.isFinite(x) || Math.abs(x) <= Math.PI + 1e-9);
  const sPts: Vec2[] = Array.from(XS, (x, i) => [x, Math.max(YR[0] - 1, Math.min(YR[1] + 1, SN[i]))]);

  // espectro: coordenadas (log10 k, log10 A) o (k, A)
  const LY: [number, number] = [-4.4, 0.55];
  const LX: [number, number] = [Math.log10(0.72), Math.log10(KMAX * 1.12)];
  const linK = Math.max(24, Math.min(KMAX, N + 8));
  const linMax = Math.max(...amps.slice(1, linK + 1), 0.05) * 1.15;
  const stemColor = (k: number) => (k === N ? C_H : k <= N ? C_S : 'var(--ink-3)');

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Add harmonics with the slider or “Play”. Draw on the graph (between $-\\pi$ and $\\pi$) to invent your own function." : "Añade armónicos con el deslizador o «Reproducir». Dibuja encima de la gráfica (entre $-\\pi$ y $\\pi$) para inventar tu propia función."}
      controls={
        <>
          <Select
            label={en ? "Function" : "Función"}
            value={key}
            options={en ? OPTIONS.map((v) => ({ ...v, label: ({ square: 'Square wave (jumps)', saw: 'Sawtooth (one jump)', tri: 'Triangle |x| (corners)', smooth: 'Smooth (analytic)', draw: 'Free drawing' } as const)[v.value] })) : OPTIONS}
            onChange={(k) => {
              setPlaying(false);
              setDrawing(false);
              if (k === 'draw') setSamples(sampleFrom(P));
              setKey(k);
            }}
          />
          <Slider label={en ? "Harmonics $N$" : "Armónicos $N$"} value={N} min={0} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} color={C_S} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (playing) return setPlaying(false);
                if (N >= NMAX) setN(0);
                setPlaying(true);
              }}
            >
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Play' : 'Reproducir')}
            </Button>
            <Button onClick={() => setN((n) => Math.max(0, n - 1))} disabled={N === 0}>
              −1
            </Button>
            <Button onClick={() => setN((n) => Math.min(NMAX, n + 1))} disabled={N === NMAX}>
              +1
            </Button>
          </div>
          <Toggle label={en ? "Spectrum on log-log axes" : "Espectro en escala log-log"} checked={logScale} onChange={setLogScale} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Amplitude of harmonic $N$" : "Amplitud del armónico $N$"} value={N === 0 ? (en ? 'none' : 'ninguno') : sig(hAmp, 3)} />
          <Readout label="Error $\|f - S_N f\|_2$" value={sig(l2, 3)} emphasis />
          <Readout label={en ? "Maximum error on $[-\\pi, \\pi]$" : "Error máximo en $[-\\pi, \\pi]$"} value={num(supErr, 3)} />
          {gibbs && <Readout label={en ? "Overshoot (fraction of the jump)" : "Sobreoscilación (fracción del salto)"} value={`${num(100 * gibbs.frac, 2)} %`} emphasis={N >= 5} />}
          <Readout
            label={geo !== null ? (en ? 'Geometric decay: ratio $|c_{k+1}/c_k|$' : 'Decaimiento geométrico: razón $|c_{k+1}/c_k|$') : (en ? 'Spectrum slope (log-log)' : 'Pendiente del espectro (log-log)')}
            value={geo !== null ? num(geo, 2) : Number.isFinite(slope) ? `${num(slope, 2)} ≈ k${sup(Math.round(slope))}` : 'sin datos'}
          />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={XR} y={[YR[0] - 0.24, YR[1]]} equal={false} height={mainH} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 8, bottom: 4 }} ariaLabel={en ? "Periodic function and its Fourier partial sum" : "Función periódica y su suma parcial de Fourier"}>
        {/* fuera de un periodo, sombreado tenue: es la extensión periódica */}
        <Polygon points={[[XR[0], YR[0]], [-Math.PI, YR[0]], [-Math.PI, YR[1]], [XR[0], YR[1]]]} fill="var(--ink-3)" fillOpacity={0.07} stroke="none" width={0} />
        <Polygon points={[[Math.PI, YR[0]], [XR[1], YR[0]], [XR[1], YR[1]], [Math.PI, YR[1]]]} fill="var(--ink-3)" fillOpacity={0.07} stroke="none" width={0} />
        {[-Math.PI, Math.PI].map((x) => (
          <Segment key={x} from={[x, YR[0]]} to={[x, YR[1]]} color="var(--viz-grid)" width={1} dashed />
        ))}
        {[-Math.PI / 2, Math.PI / 2].map((x) => (
          <Segment key={x} from={[x, YR[0]]} to={[x, YR[1]]} color="var(--viz-grid)" width={1} />
        ))}
        {[-1, 1].map((y) => (
          <Segment key={y} from={[XR[0], y]} to={[XR[1], y]} color="var(--viz-grid)" width={1} />
        ))}
        <Segment from={[XR[0], 0]} to={[XR[1], 0]} color="var(--viz-axis)" width={1.25} />
        {[
          [-Math.PI, '−π'],
          [-Math.PI / 2, '−π/2'],
          [0, '0'],
          [Math.PI / 2, 'π/2'],
          [Math.PI, 'π'],
        ].map(([x, l]) => (
          <PlotText key={l as string} at={[x as number, YR[0] - 0.13]} style={tickStyle}>
            {l as string}
          </PlotText>
        ))}
        <Curve points={fOut} color={C_F} width={2} opacity={0.3} />
        <Curve points={fIn} color={C_F} width={2} opacity={0.85} />
        {hN && hAmp > 1e-6 && (
          <Curve points={Array.from(XS, (x) => [x, hN(x)] as Vec2)} color={C_H} width={1.6} opacity={0.9} />
        )}
        <Curve points={sPts} color={C_S} width={2.5} />
        {gibbs && N >= 1 && gibbs.frac > 0.005 && (
          <>
            <PointMark at={[gibbs.at, gibbs.value]} color={C_G} r={4.5} />
            <PlotText at={[gibbs.at, gibbs.value]} anchor={gibbs.at > 2.6 ? 'end' : 'start'} offset={[gibbs.at > 2.6 ? -9 : 9, -10]} style={{ fill: C_G }}>
              {`+${num(100 * gibbs.frac, 1)} %`}
            </PlotText>
          </>
        )}
        <DrawLayer onDraw={onDraw} onEnd={() => undefined} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: '$f$', color: C_F, kind: 'line' },
            { label: en ? '$S_N f$, sum of harmonics $0..N$' : '$S_N f$, suma de los armónicos $0..N$', color: C_S, kind: 'line' },
            { label: en ? 'harmonic $N$: $a_N\\cos Nx + b_N\\sin Nx$' : 'armónico $N$: $a_N\\cos Nx + b_N\\sin Nx$', color: C_H, kind: 'line' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={logScale ? (en ? 'Spectrum: amplitude $\\sqrt{a_k^2 + b_k^2}$ versus $k$, on log-log axes' : 'Espectro: amplitud $\\sqrt{a_k^2 + b_k^2}$ frente a $k$, en escala log-log') : (en ? 'Spectrum: amplitude $\\sqrt{a_k^2 + b_k^2}$ versus $k$' : 'Espectro: amplitud $\\sqrt{a_k^2 + b_k^2}$ frente a $k$')} />
        </div>
        {logScale ? (
          <Plot x={[LX[0] - 0.2, LX[1]]} y={[LY[0] - 0.48, LY[1]]} equal={false} height={specH} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "Amplitude spectrum on a logarithmic scale" : "Espectro de amplitudes en escala logarítmica"}>
            {[0, -1, -2, -3, -4].map((e) => (
              <g key={e}>
                <Segment from={[LX[0], e]} to={[LX[1], e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[LX[0], e]} anchor="end" offset={[-5, 0]} style={tickStyle}>
                  {e === 0 ? '1' : `10${sup(e)}`}
                </PlotText>
              </g>
            ))}
            {[1, 2, 5, 10, 20, 50].map((k) => (
              <PlotText key={k} at={[Math.log10(k), LY[0] - 0.25]} style={tickStyle}>
                {String(k)}
              </PlotText>
            ))}
            {/* rectas de referencia por el primer coeficiente no nulo */}
            {[1, 2].map((p) => (
              <g key={p}>
                <Segment from={[Math.log10(k0 || 1), Math.log10(A0)]} to={[LX[1], Math.log10(A0) - p * (LX[1] - Math.log10(k0 || 1))]} color="var(--ink-3)" width={1.25} dashed />
                <PlotText at={[LX[1], Math.log10(A0) - p * (LX[1] - Math.log10(k0 || 1))]} anchor="end" offset={[-2, -9]} style={{ ...tickStyle, fill: 'var(--ink-2)' }}>
                  {p === 1 ? '1/k' : '1/k²'}
                </PlotText>
              </g>
            ))}
            {amps.map((A, k) =>
              k >= 1 && A > 10 ** LY[0] ? (
                <g key={k}>
                  <Segment from={[Math.log10(k), LY[0]]} to={[Math.log10(k), Math.log10(A)]} color={stemColor(k)} width={k === N ? 3 : 1.6} opacity={k <= N ? 0.95 : 0.4} />
                  <PointMark at={[Math.log10(k), Math.log10(A)]} color={stemColor(k)} r={k === N ? 4 : 2.6} />
                </g>
              ) : null,
            )}
          </Plot>
        ) : (
          <Plot x={[-0.5 - 0.1 * linK, linK + 0.5]} y={[-0.14 * linMax, linMax]} equal={false} height={specH} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "Amplitude spectrum on a linear scale" : "Espectro de amplitudes en escala lineal"}>
            {[0, 0.25, 0.5, 0.75, 1, 1.25].filter((v) => v <= linMax).map((v) => (
              <g key={v}>
                <Segment from={[-0.5, v]} to={[linK + 0.5, v]} color="var(--viz-grid)" width={1} />
                <PlotText at={[-0.5, v]} anchor="end" offset={[-5, 0]} style={tickStyle}>
                  {num(v, 2)}
                </PlotText>
              </g>
            ))}
            {Array.from({ length: Math.floor(linK / 5) + 1 }, (_, i) => i * 5).map((k) => (
              <PlotText key={k} at={[k, -0.075 * linMax]} style={tickStyle}>
                {String(k)}
              </PlotText>
            ))}
            {amps.slice(0, linK + 1).map((A, k) =>
              k >= 1 && A > 1e-9 ? <Segment key={k} from={[k, 0]} to={[k, A]} color={stemColor(k)} width={k === N ? 5 : 3.5} opacity={k <= N ? 0.95 : 0.4} /> : null,
            )}
          </Plot>
        )}
      </div>
    </Widget>
  );
}
