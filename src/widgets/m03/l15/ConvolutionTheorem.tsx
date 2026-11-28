import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  PointMark,
  Region,
  Slider,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  ControlGroup,
  useAnimationFrame,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, tickStyle, shapeFn, shapeFT, shapeVar, SHAPE_LABEL, SHAPE_PARAM, num, sig, type ShapeKey } from './lib';

/*
  Interactivo 2 de m03-l15: convolución en el espacio, producto en frecuencia.
  Pregunta: ¿qué hace la convolución con una función y por qué se convierte en un producto al pasar a frecuencias?
  A la izquierda, g(x − y) (reflejada y desplazada) se desliza sobre f(y); el área del producto sombreado es
  (f * g)(x), que se va dibujando. A la derecha, |f̂|, |ĝ| y su producto, y encima los puntos de la transformada
  calculada numéricamente de la convolución obtenida a la izquierda: caen sobre el producto (teorema de convolución).
  Con g gaussiana, al ensanchar σ se atenúan más las altas frecuencias: suavizar es filtrar paso bajo.
*/

const DX = 0.01;
const L = 8;
const NGRID = Math.round((2 * L) / DX) + 1; // 1601
const MID = (NGRID - 1) / 2;
// (i − MID)/100 da el double más cercano a cada múltiplo de 0.01: los bordes de los rectángulos caen exactamente en la rejilla
const GRID = Array.from({ length: NGRID }, (_, i) => (i - (NGRID - 1) / 2) / 100);
const XV: [number, number] = [-4, 4];
const XI: [number, number] = [-3, 3];
const XI_DOTS = Array.from({ length: 31 }, (_, i) => -3 + i * 0.2);

const RANGE: Record<ShapeKey, { min: number; max: number; step: number }> = {
  rect: { min: 0.2, max: 3, step: 0.05 },
  gauss: { min: 0.08, max: 1, step: 0.01 },
  exp: { min: 0.1, max: 0.8, step: 0.01 },
};
const KINDS: { value: ShapeKey; label: string }[] = (['rect', 'gauss', 'exp'] as ShapeKey[]).map((k) => ({ value: k, label: SHAPE_LABEL[k] }));
const C_F = ROLE.u;
const C_G = ROLE.e1;
const C_C = ROLE.w;

/** Muestras en la rejilla, renormalizadas para que su suma por DX sea exactamente 1. */
function sampled(kind: ShapeKey, w: number): Float64Array {
  const f = shapeFn(kind, w);
  const s = new Float64Array(NGRID);
  let m = 0;
  for (let i = 0; i < NGRID; i++) {
    // en un salto que cae sobre la rejilla, el valor medio (regla del trapecio): sin él la función se desplaza DX/2
    if (kind === 'rect') {
      const d = Math.abs(GRID[i]) - w / 2;
      s[i] = d < -1e-9 ? 1 / w : d <= 1e-9 ? 1 / (2 * w) : 0;
    } else {
      s[i] = f(GRID[i]);
      if (kind === 'exp' && i === MID) s[i] /= 2;
    }
    m += s[i] * DX;
  }
  for (let i = 0; i < NGRID; i++) s[i] /= m;
  return s;
}

export default function ConvolutionTheorem({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fK, setFK] = useState<ShapeKey>('rect');
  const [fW, setFW] = useState(2);
  const [gK, setGK] = useState<ShapeKey>('gauss');
  const [gW, setGW] = useState(0.3);
  const [x, setX] = useState(0.8);
  const [playing, setPlaying] = useState(false);
  const narrow = useNarrow();

  const fS = useMemo(() => sampled(fK, fW), [fK, fW]);
  const gS = useMemo(() => sampled(gK, gW), [gK, gW]);

  // convolución discreta en la rejilla: (f*g)(x_i) = Σ_j f(y_j) g(x_i − y_j) DX, con x_i − y_j = (i − j) DX
  const conv = useMemo(() => {
    const c = new Float64Array(NGRID);
    for (let i = 0; i < NGRID; i++) {
      let s = 0;
      const jlo = Math.max(0, i - MID);
      const jhi = Math.min(NGRID - 1, i + MID);
      for (let j = jlo; j <= jhi; j++) {
        const fj = fS[j];
        if (fj !== 0) s += fj * gS[i - j + MID];
      }
      c[i] = s * DX;
    }
    return c;
  }, [fS, gS]);

  const Ff = useMemo(() => shapeFT(fK, fW), [fK, fW]);
  const Fg = useMemo(() => shapeFT(gK, gW), [gK, gW]);
  const prodAbs = (xi: number) => {
    const a = Ff(xi);
    const b = Fg(xi);
    return Math.hypot(a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]);
  };

  // transformada numérica de la convolución calculada y error frente al producto exacto
  const check = useMemo(() => {
    const dots: Vec2[] = [];
    let err = 0;
    for (const xi of XI_DOTS) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < NGRID; i++) {
        if (conv[i] === 0) continue;
        const t = -2 * Math.PI * GRID[i] * xi;
        re += conv[i] * Math.cos(t);
        im += conv[i] * Math.sin(t);
      }
      re *= DX;
      im *= DX;
      const a = Ff(xi);
      const b = Fg(xi);
      const pr = a[0] * b[0] - a[1] * b[1];
      const pi = a[0] * b[1] + a[1] * b[0];
      err = Math.max(err, Math.hypot(re - pr, im - pi));
      dots.push([xi, Math.hypot(re, im)]);
    }
    return { dots, err };
  }, [conv, Ff, Fg]);

  // momentos de la convolución: la masa es 1 y las varianzas se suman
  let mass = 0;
  let mean = 0;
  for (let i = 0; i < NGRID; i++) {
    mass += conv[i] * DX;
    mean += GRID[i] * conv[i] * DX;
  }
  let vr = 0;
  for (let i = 0; i < NGRID; i++) vr += (GRID[i] - mean) ** 2 * conv[i] * DX;

  useAnimationFrame(
    (_t, dt) => {
      setX((v) => {
        const nv = v + Math.min(dt, 0.05) * 1.3;
        if (nv >= XV[1]) {
          setPlaying(false);
          return XV[1];
        }
        return nv;
      });
    },
    playing,
  );

  const f = shapeFn(fK, fW);
  const g = shapeFn(gK, gW);
  const iX = Math.round((x + L) / DX);
  const cx = conv[Math.max(0, Math.min(NGRID - 1, iX))];

  let ymax = 0.2;
  for (let i = 0; i < NGRID; i += 2) ymax = Math.max(ymax, fS[i], gS[i], conv[i]);
  ymax *= 1.12;
  const yr: [number, number] = [-0.17 * ymax, ymax];

  const convAll: Vec2[] = [];
  const convDone: Vec2[] = [];
  for (let i = 0; i < NGRID; i += 2) {
    const xv = GRID[i];
    if (xv < XV[0] - 0.1 || xv > XV[1] + 0.1) continue;
    convAll.push([xv, conv[i]]);
    if (xv <= x) convDone.push([xv, conv[i]]);
  }
  const fPts: Vec2[] = [];
  const gPts: Vec2[] = [];
  for (let i = 0; i <= 800; i++) {
    const y = XV[0] - 0.2 + ((XV[1] - XV[0] + 0.4) * i) / 800;
    fPts.push([y, f(y)]);
    gPts.push([y, g(x - y)]);
  }
  const g1 = Math.hypot(...Fg(1));
  const reset = () => {
    setFK('rect');
    setFW(2);
    setGK('gauss');
    setGW(0.3);
    setX(0.8);
    setPlaying(false);
  };

  const status =
    gK === 'gauss'
      ? { tone: 'info' as const, text: en ? `The Gaussian with $\\sigma = ${num(gW, 2)}$ multiplies frequency $\\xi$ by $e^{-2\\pi^2\\sigma^2\\xi^2}$: it passes low frequencies and suppresses high ones. At $\\xi = 1$, ${num(100 * g1, 1)}% remains.` : `La gaussiana de $\\sigma = ${num(gW, 2)}$ multiplica la frecuencia $\\xi$ por $e^{-2\\pi^2\\sigma^2\\xi^2}$: deja pasar las bajas y apaga las altas. En $\\xi = 1$ queda un ${num(100 * g1, 1)} %.` }
      : gK === 'rect'
        ? { tone: 'info' as const, text: (en ? 'Averaging in a window multiplies by a sinc: it also filters, but allows side lobes and exactly nulls nonzero integer multiples of $1/\\text{width}$.' : 'Promediar en una ventana es multiplicar por un seno cardinal: también filtra, pero deja pasar lóbulos laterales y anula exactamente las frecuencias múltiplo no nulo de $1/\\text{anchura}$.') }
        : { tone: 'info' as const, text: (en ? 'The causal exponential is asymmetric: convolution delays and stretches the signal to the right, and its transform is complex (magnitude shown).' : 'La exponencial causal es asimétrica: la convolución retrasa y alarga la señal hacia la derecha, y su transformada es compleja (se dibuja el módulo).') };

  const sliderFor = (k: ShapeKey, v: number, set: (v: number) => void, label: string, color: string) => (
    <Slider label={`${en && k === 'rect' ? 'Width' : SHAPE_PARAM[k]} ${en ? 'of' : 'de'} $${label}$`} value={v} min={RANGE[k].min} max={RANGE[k].max} step={RANGE[k].step} onChange={set} format={(t) => num(t, 2)} color={color} />
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press “Slide” or move $x$: the shaded area is $(f * g)(x)$. Change the functions and their widths and inspect the frequency graph." : "Pulsa «Deslizar» o mueve $x$: el área sombreada es $(f * g)(x)$. Cambia las funciones y sus anchuras y mira la gráfica de frecuencias."}
      controls={
        <>
          <ControlGroup title={en ? "First function" : "Primera función"}>
            <Select
              label={en ? "Shape of $f$" : "Forma de $f$"}
              value={fK}
              options={en ? KINDS.map((v) => ({ ...v, label: ({ rect: 'Rectangle', gauss: 'Gaussian', exp: 'Exponential' } as const)[v.value] })) : KINDS}
              onChange={(k) => {
                setFK(k);
                setFW(k === 'rect' ? 2 : k === 'gauss' ? 0.5 : 0.4);
              }}
            />
            {sliderFor(fK, fW, setFW, 'f', C_F)}
          </ControlGroup>
          <ControlGroup title={en ? "Sliding kernel" : "Núcleo que se desliza"}>
            <Select
              label={en ? "Shape of $g$" : "Forma de $g$"}
              value={gK}
              options={en ? KINDS.map((v) => ({ ...v, label: ({ rect: 'Rectangle', gauss: 'Gaussian', exp: 'Exponential' } as const)[v.value] })) : KINDS}
              onChange={(k) => {
                setGK(k);
                setGW(k === 'rect' ? 0.8 : k === 'gauss' ? 0.3 : 0.3);
              }}
            />
            {sliderFor(gK, gW, setGW, 'g', C_G)}
          </ControlGroup>
          <ControlGroup title={en ? "Position" : "Posición"}>
            <Slider label="$x$" value={x} min={XV[0]} max={XV[1]} step={0.01} onChange={(v) => {
                setPlaying(false);
                setX(v);
              }} format={(t) => num(t, 2)} color={C_C} />
            <Button
              variant="primary"
              onClick={() => {
                if (playing) return setPlaying(false);
                if (x >= XV[1] - 0.01) setX(XV[0]);
                setPlaying(true);
              }}
            >
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Slide' : 'Deslizar')}
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$(f * g)(x)$ = shaded area" : "$(f * g)(x)$ = área sombreada"} value={num(cx, 4)} emphasis />
          <Readout label={en ? "Mass of $f * g$" : "Masa de $f * g$"} value={num(mass, 4)} />
          <Readout label={en ? "$\\operatorname{Var}(f * g)$ versus $\\operatorname{Var} f + \\operatorname{Var} g$" : "$\\operatorname{Var}(f * g)$ frente a $\\operatorname{Var} f + \\operatorname{Var} g$"} value={`${num(vr, 4)}  vs  ${num(shapeVar(fK, fW) + shapeVar(gK, gW), 4)}`} />
          <Readout label={en ? "$|\\hat g(1)|$: how much $g$ passes at $\\xi = 1$" : "$|\\hat g(1)|$: cuánto deja pasar $g$ de $\\xi = 1$"} value={num(g1, 4)} />
          <Readout label={en ? "$\\max|\\widehat{f * g} - \\hat f\\,\\hat g|$ (quadrature)" : "$\\max|\\widehat{f * g} - \\hat f\\,\\hat g|$ (cuadratura)"} value={sig(check.err, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={en ? "Space: $f(y)$, $g(x - y)$ and their product" : "Espacio: $f(y)$, $g(x - y)$ y su producto"} />
          </div>
          <Plot x={XV} y={yr} equal={false} height={narrow ? 220 : 270} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "Convolution: f, reflected and shifted g, and result" : "Convolución: f, g reflejada y desplazada, y el resultado"}>
            {[-4, -2, 0, 2, 4].map((t) => (
              <g key={t}>
                <Segment from={[t, 0]} to={[t, yr[1]]} color="var(--viz-grid)" width={1} />
                <PlotText at={[t, -0.1 * ymax]} anchor={t === -4 ? 'start' : t === 4 ? 'end' : 'middle'} offset={[t === -4 ? 2 : t === 4 ? -2 : 0, 0]} style={tickStyle}>
                  {String(t).replace('-', '−')}
                </PlotText>
              </g>
            ))}
            <Segment from={[XV[0], 0]} to={[XV[1], 0]} color="var(--viz-axis)" width={1.25} />
            <Region f={(y) => f(y) * g(x - y)} a={XV[0] - 0.2} b={XV[1] + 0.2} color={C_C} opacity={0.32} samples={500} />
            <Curve points={fPts} color={C_F} width={2.25} />
            <Curve points={gPts} color={C_G} width={2.25} />
            <Curve points={convAll} color={C_C} width={1.5} opacity={0.3} dashed />
            <Curve points={convDone} color={C_C} width={3} />
            <Segment from={[x, yr[0]]} to={[x, yr[1]]} color={C_C} width={1} dashed opacity={0.7} />
            <PointMark at={[x, cx]} color={C_C} r={5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={en ? "Frequency: $|\\hat f(\\xi)|$, $|\\hat g(\\xi)|$ and $|\\hat f\\,\\hat g|$" : "Frecuencia: $|\\hat f(\\xi)|$, $|\\hat g(\\xi)|$ y $|\\hat f\\,\\hat g|$"} />
          </div>
          <Plot x={XI} y={[-0.18, 1.08]} equal={false} height={narrow ? 200 : 270} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "Transforms of f, g and their convolution" : "Transformadas de f, g y de su convolución"}>
            {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
              <g key={t}>
                <Segment from={[t, 0]} to={[t, 1.08]} color="var(--viz-grid)" width={1} />
                <PlotText at={[t, -0.1]} anchor={t === -3 ? 'start' : t === 3 ? 'end' : 'middle'} offset={[t === -3 ? 2 : t === 3 ? -2 : 0, 0]} style={tickStyle}>
                  {String(t).replace('-', '−')}
                </PlotText>
              </g>
            ))}
            {[0.5, 1].map((t) => (
              <Segment key={t} from={[XI[0], t]} to={[XI[1], t]} color="var(--viz-grid)" width={1} />
            ))}
            <Segment from={[XI[0], 0]} to={[XI[1], 0]} color="var(--viz-axis)" width={1.25} />
            <Curve points={Array.from({ length: 601 }, (_, i) => { const xi = -3 + i * 0.01; return [xi, Math.hypot(...Ff(xi))] as Vec2; })} color={C_F} width={2} />
            <Curve points={Array.from({ length: 601 }, (_, i) => { const xi = -3 + i * 0.01; return [xi, Math.hypot(...Fg(xi))] as Vec2; })} color={C_G} width={2} />
            <Region f={prodAbs} a={XI[0]} b={XI[1]} color={C_C} opacity={0.18} samples={300} />
            <Curve points={Array.from({ length: 601 }, (_, i) => { const xi = -3 + i * 0.01; return [xi, prodAbs(xi)] as Vec2; })} color={C_C} width={3} />
            {check.dots.map((p, i) => (
              <PointMark key={i} at={p} color="var(--ink-2)" r={3} hollow />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$f$ and $|\\hat f|$' : '$f$ y $|\\hat f|$', color: C_F, kind: 'line' },
            { label: en ? '$g(x - y)$ and $|\\hat g|$' : '$g(x - y)$ y $|\\hat g|$', color: C_G, kind: 'line' },
            { label: en ? '$f * g$ and $|\\hat f\\,\\hat g|$' : '$f * g$ y $|\\hat f\\,\\hat g|$', color: C_C, kind: 'line' },
            { label: en ? 'numerical transform of $f * g$ computed in space' : 'transformada numérica de la $f * g$ calculada en el espacio', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
