import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Segment, InfiniteLine, Slider, Select, Button, Readout, Callout, RichText, Legend, LiveTex, useNarrow, useAnimationFrame, num, ROLE } from '@/widgets/kit';
import { RangeGraph, PlotText, LogAxisX, AxisLabelsY, sinInvRange, ampSinInvRange, smoothRange, sci, prefersReducedMotion, type RangeFn } from './lib';

/*
  Interactivo 2 de m03-l01: zoom hasta la recta tangente.
  Pregunta: ¿qué quiere decir que f es derivable en a?
  El lector amplía la gráfica alrededor de (a, f(a)) con una recta candidata de pendiente m. Abajo, el error relativo
  r(h) = (f(a + h) − f(a) − m h)/h frente a |h| en escala logarítmica, por la derecha y por la izquierda: es
  exactamente lo que se ve en una ventana de semiancho |h|, medido en unidades de la ventana. f es derivable en a
  si y solo si hay una m (única: f'(a)) con r(h) → 0. Las oscilaciones se dibujan con rangos exactos por columna.
*/

type Key = 'smooth' | 'abs' | 'x2sin' | 'xsin' | 'cbrt';

interface ZSpec {
  label: string;
  tex: string;
  a0: number;
  aRange?: [number, number];
  f: (x: number) => number;
  df: (a: number) => number | null;
  range: (a: number) => RangeFn;
  /** rango de r(h) para h en [h1, h2] (un solo signo) */
  rRange: (a: number, m: number, h1: number, h2: number) => [number, number];
}

const genericR = (f: (x: number) => number) => (a: number, m: number, h1: number, h2: number) => {
  const fa = f(a);
  return smoothRange((h) => (f(a + h) - fa - m * h) / h, h1, h2);
};

const smoothF = (x: number) => Math.sin(x) + 0.25 * x * x;
const oddRange = (pos: (x1: number, x2: number) => [number, number]) => (x1: number, x2: number): [number, number] => {
  if (x1 >= 0) return pos(x1, x2);
  const [lo, hi] = pos(-x2, -x1);
  return [-hi, -lo];
};

const SPECS: Record<Key, ZSpec> = {
  smooth: {
    label: 'sin x + x²/4 (suave)',
    tex: '\\sin x + x^2/4',
    a0: 0.8,
    aRange: [-3, 3],
    f: smoothF,
    df: (a) => Math.cos(a) + 0.5 * a,
    range: () => (x1, x2) => smoothRange(smoothF, x1, x2),
    rRange: genericR(smoothF),
  },
  abs: {
    label: '|x|',
    tex: '|x|',
    a0: 0,
    aRange: [-1.5, 1.5],
    f: Math.abs,
    df: (a) => (Math.abs(a) < 1e-9 ? null : Math.sign(a)),
    range: () => (x1, x2) => (x1 < 0 && x2 > 0 ? [0, Math.max(-x1, x2)] : smoothRange(Math.abs, x1, x2)),
    rRange: genericR(Math.abs),
  },
  x2sin: {
    label: 'x²·sin(1/x) en 0',
    tex: 'x^2\\sin(1/x)',
    a0: 0,
    f: (x) => (x === 0 ? 0 : x * x * Math.sin(1 / x)),
    df: () => 0,
    range: () => (x1, x2) => {
      if (x1 < 0 && x2 > 0) {
        const m = Math.max(-x1, x2) ** 2;
        return [-m, m];
      }
      return oddRange((p, q) => ampSinInvRange((t) => t * t, p, q))(x1, x2);
    },
    // r(h) = h·sin(1/h) − m, par en h
    rRange: (_a, m, h1, h2) => {
      const [lo, hi] = h1 > 0 ? ampSinInvRange((t) => t, h1, h2) : ampSinInvRange((t) => t, -h2, -h1);
      return [lo - m, hi - m];
    },
  },
  xsin: {
    label: 'x·sin(1/x) en 0',
    tex: 'x\\sin(1/x)',
    a0: 0,
    f: (x) => (x === 0 ? 0 : x * Math.sin(1 / x)),
    df: () => null,
    range: () => (x1, x2) => {
      if (x1 < 0 && x2 > 0) {
        const m = Math.max(-x1, x2);
        return [-m, m];
      }
      return x1 >= 0 ? ampSinInvRange((t) => t, x1, x2) : ampSinInvRange((t) => t, -x2, -x1);
    },
    // r(h) = sin(1/h) − m
    rRange: (_a, m, h1, h2) => {
      const [lo, hi] = sinInvRange(h1, h2);
      return [lo - m, hi - m];
    },
  },
  cbrt: {
    label: '∛x en 0 (tangente vertical)',
    tex: '\\sqrt[3]{x}',
    a0: 0,
    f: Math.cbrt,
    df: () => null,
    range: () => (x1, x2) => [Math.cbrt(x1), Math.cbrt(x2)],
    // r(h) = |h|^(−2/3) − m
    rRange: (_a, m, h1, h2) => {
      const A = Math.abs(h1);
      const B = Math.abs(h2);
      const v = [A ** (-2 / 3) - m, B ** (-2 / 3) - m];
      return [Math.min(...v), Math.max(...v)];
    },
  },
};

const ZMAX = 6;
const W0 = 2;
const T_MIN = -6;

export default function LocalLinearityZoom({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<Key, string> = { smooth: 'sin x + x²/4 (smooth)', abs: '|x|', x2sin: 'x²·sin(1/x) at 0', xsin: 'x·sin(1/x) at 0', cbrt: '∛x at 0 (vertical tangent)' };
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('smooth');
  const S = SPECS[key];
  const [a, setA] = useState(S.a0);
  const [z, setZ] = useState(1);
  const [mFree, setMFree] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const d = S.df(a);
  const m = mFree ?? d ?? 0;
  const fa = S.f(a);
  const w = W0 * 10 ** -z;

  useAnimationFrame(
    (_t, dt) => {
      const nz = Math.min(ZMAX, z + Math.min(dt, 0.05) * 0.9);
      setZ(nz);
      if (nz >= ZMAX) setPlaying(false);
    },
    playing,
  );

  // sup de |r(h)| para 0 < |h| ≤ w, por columnas en log|h| (con los rangos exactos de cada función)
  const sup = useMemo(() => {
    if (key === 'cbrt') return Infinity;
    const t1 = Math.log10(w);
    let s = 0;
    const n = 240;
    for (let i = 0; i < n; i++) {
      const ta = -9 + ((t1 + 9) * i) / n;
      const tb = -9 + ((t1 + 9) * (i + 1)) / n;
      for (const sg of [1, -1]) {
        const [lo, hi] = sg > 0 ? S.rRange(a, m, 10 ** ta, 10 ** tb) : S.rRange(a, m, -(10 ** tb), -(10 ** ta));
        s = Math.max(s, Math.abs(lo), Math.abs(hi));
      }
    }
    return s;
  }, [S, key, a, m, w]);

  const reset = (k: Key = key) => {
    setA(SPECS[k].a0);
    setZ(1);
    setMFree(null);
    setPlaying(false);
  };

  const status = (() => {
    if (key === 'abs' && d === null)
      return { tone: 'warn' as const, text: en ? `The corner stays at every zoom: $|x|$ is identical at all scales. On the right $r \\to 1 - m$ and on the left $r \\to -1 - m$: no $m$ makes both vanish.` : `El pico no cambia con el zoom: $|x|$ es idéntica a sí misma a cualquier escala. Por la derecha $r \\to 1 - m$ y por la izquierda $r \\to -1 - m$: ninguna $m$ anula los dos.` };
    if (key === 'xsin') return { tone: 'warn' as const, text: en ? 'Oscillation does not flatten: $r(h) = \\sin(1/h) - m$ spans $[-1 - m,\\, 1 - m]$ at every scale. Continuous at 0, but not differentiable.' : 'La oscilación no se aplana: $r(h) = \\sin(1/h) - m$ recorre $[-1 - m,\\, 1 - m]$ a cualquier escala. Continua en 0, pero no derivable.' };
    if (key === 'cbrt') return { tone: 'warn' as const, text: en ? 'Here $r(h) = |h|^{-2/3} - m \\to +\\infty$: zooming makes the graph vertical. The tangent exists but is vertical, not an approximation of the form $f(a) + m h$.' : 'Aquí $r(h) = |h|^{-2/3} - m \\to +\\infty$: al ampliar, la gráfica se pone vertical. La tangente existe, pero es vertical y no es una aproximación de la forma $f(a) + m h$.' };
    if (d !== null && Math.abs(m - d) > 0.005)
      return { tone: 'warn' as const, text: en ? `With $m \\ne f'(a)$ relative error tends to $f'(a) - m = ${num(d - m, 2)}$, not 0: graph and line cross at a fixed angle when zoomed.` : `Con $m \\ne f'(a)$ el error relativo tiende a $f'(a) - m = ${num(d - m, 2)}$, no a 0: al ampliar, la gráfica y la recta se cruzan formando un ángulo fijo.` };
    if (sup < 0.003) return { tone: 'good' as const, text: en ? 'At this zoom the deviation is less than one pixel: the graph **is** the tangent line.' : 'A este zoom el desvío es menor que un píxel: la gráfica **es** la recta tangente.' };
    if (key === 'x2sin') return { tone: 'good' as const, text: en ? 'It oscillates endlessly with amplitude $|h|$: $r(h) = h\\sin(1/h) \\to 0$. Differentiable at 0 with $f\'(0) = 0$, though $f\'$ is not continuous there.' : 'Oscila sin parar, pero con amplitud $|h|$: $r(h) = h\\sin(1/h) \\to 0$. Derivable en 0 con $f\'(0) = 0$, aunque $f\'$ no es continua allí.' };
    return { tone: 'info' as const, text: en ? 'Keep zooming: deviation in window widths is $\\sup |r(h)|$ and tends to 0.' : 'Sigue ampliando: el desvío, medido en anchos de ventana, es $\\sup |r(h)|$ y tiende a 0.' };
  })();

  const yHalf = 0.72 * w;
  const big = 1e3;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? 'Zoom with the slider or “Continuous zoom”. Top: the window with half-width $w$; bottom: relative error $r(h)$ for each scale $|h|$.' : 'Amplía con el deslizador o con «Zoom continuo». Arriba, la ventana de semiancho $w$; abajo, el error relativo $r(h)$ para cada escala $|h|$.'}
      controls={
        <>
          <Select
            label={en ? 'Function' : 'Función'}
            value={key}
            options={(Object.keys(SPECS) as Key[]).map((k) => ({ value: k, label: en ? labelsEn[k] : SPECS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          {S.aRange && (
            <Slider
              label={en ? 'Point $a$' : 'Punto $a$'}
              value={a}
              min={S.aRange[0]}
              max={S.aRange[1]}
              step={0.01}
              onChange={(v) => {
                setA(Math.abs(v) < 0.005 ? 0 : v);
                setMFree(null);
              }}
              color={ROLE.u}
            />
          )}
          <Slider label="Zoom" value={z} min={0} max={ZMAX} step={0.01} onChange={(v) => { setPlaying(false); setZ(v); }} format={(v) => `${sci(10 ** v, 2)} ×`} />
          <Slider label={en ? 'Candidate slope $m$' : 'Pendiente candidata $m$'} value={m} min={-2} max={2} step={0.01} onChange={setMFree} format={(v) => num(v, 2)} color={ROLE.w} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (prefersReducedMotion()) setZ(ZMAX);
                else {
                  if (z >= ZMAX - 0.01) setZ(0);
                  setPlaying(true);
                }
              }}
              disabled={playing}
            >
              {en ? 'Continuous zoom' : 'Zoom continuo'}
            </Button>
            <Button onClick={() => setMFree(null)} disabled={d === null || mFree === null}>
              m = f′(a)
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$f'(a)$" value={d === null ? (en ? 'does not exist' : 'no existe') : num(d, 4)} />
          <Readout label={en ? 'Half-width $w$' : 'Semiancho $w$'} value={sci(w, 2)} />
          <Readout label={en ? 'Deviation $\\sup_{0<|h|\\le w} |r(h)|$' : 'Desvío $\\sup_{0<|h|\\le w} |r(h)|$'} value={Number.isFinite(sup) ? sci(sup, 2) : '∞'} emphasis={sup < 0.003} />          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.3rem', overflowX: 'auto', overflowY: 'hidden' }}>
        <LiveTex
          tex={
            narrow
              ? `\\begin{gathered} f(x) = ${S.tex} \\\\ r(h) = \\frac{f(a + h) - f(a) - m\\,h}{h} \\end{gathered}`
              : `f(x) = ${S.tex},\\qquad r(h) = \\frac{f(a + h) - f(a) - m\\,h}{h}`
          }
        />
      </div>
      <Plot x={[a - w, a + w]} y={[fa - yHalf, fa + yHalf]} height={narrow ? 250 : 320} grid axes={false} ticks={false} ariaLabel={en ? 'Graph of f zoomed around (a, f(a)) with the candidate line' : 'Gráfica de f ampliada alrededor del punto (a, f(a)) con la recta candidata'}>
        {key === 'xsin' && (
          <>
            <InfiniteLine point={[0, 0]} direction={[1, 1]} color="var(--ink-3)" width={1} dashed />
            <InfiniteLine point={[0, 0]} direction={[1, -1]} color="var(--ink-3)" width={1} dashed />
          </>
        )}
        {key === 'abs' && d === null && (
          <>
            <InfiniteLine point={[0, 0]} direction={[1, 1]} color="var(--ink-3)" width={1} dashed />
            <InfiniteLine point={[0, 0]} direction={[1, -1]} color="var(--ink-3)" width={1} dashed />
          </>
        )}
        {key === 'cbrt' && <Segment from={[0, -big]} to={[0, big]} color="var(--ink-3)" width={1.25} dashed />}
        <RangeGraph range={S.range(a)} color={ROLE.u} width={3} />
        {/* la recta encima de la gráfica, más fina: cuando coinciden se ven las dos */}
        <InfiniteLine point={[a, fa]} direction={[1, m]} color={ROLE.w} width={1.75} opacity={0.95} />
        <PointMark at={[a, fa]} color={ROLE.u} r={5} />
        <PlotText at={[a + 0.97 * w, fa + 0.62 * w]} anchor="end" style={{ fontWeight: 500, fontSize: 11.5, fill: 'var(--ink-3)' }}>
          {`${en ? 'window' : 'ventana'}: a ± ${sci(w, 2)}`}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          <RichText text={en ? 'Relative error $r(h)$ versus scale $|h|$ (logarithmic)' : 'Error relativo $r(h)$ frente a la escala $|h|$ (logarítmica)'} />
        </div>
        <Plot x={[T_MIN, 0]} y={[-1.6, 1.6]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 34, right: 10, top: 6, bottom: 22 }} ariaLabel={en ? 'Relative error r(h) versus log |h|' : 'Error relativo r(h) frente a log |h|'}>
          <LogAxisX from={T_MIN} to={0} y={-1.6} />
          <AxisLabelsY values={[-1, 0, 1]} label={(v) => (v < 0 ? `−${-v}` : String(v))} />
          <Segment from={[T_MIN, 0]} to={[0, 0]} color="var(--viz-axis)" width={1.25} />
          <RangeGraph range={(t1, t2) => S.rRange(a, m, -(10 ** t2), -(10 ** t1))} color={ROLE.e1} width={2} />
          <RangeGraph range={(t1, t2) => S.rRange(a, m, 10 ** t1, 10 ** t2)} color={ROLE.u} width={2} />
          {Math.log10(w) >= T_MIN && <Segment from={[Math.log10(w), -1.6]} to={[Math.log10(w), 1.6]} color={ROLE.w} width={1.5} dashed />}
        </Plot>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: '$f$', color: ROLE.u, kind: 'line' },
              { label: en ? 'line $f(a) + m h$' : 'recta $f(a) + m h$', color: ROLE.w, kind: 'line' },
              { label: '$r(h)$, $h > 0$', color: ROLE.u, kind: 'line' },
              { label: '$r(h)$, $h < 0$', color: ROLE.e1, kind: 'line' },
              { label: en ? 'window scale' : 'escala de la ventana', color: ROLE.w, kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
