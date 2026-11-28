import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Button, useThemeTokens } from '@/widgets/kit';
import {
  useNarrow,
  useWidth,
  rng,
  pct,
  num,
  clamp,
  r2,
  panelTitle,
  symFromAxes,
  symDet,
  symInv,
  ellipsePoints,
  boundarySegments,
  chainSegments,
  parseColor,
  mix,
  type Sym2,
} from './lib';

/*
  Interactivo 1 de m11-l11: de las densidades de clase a la frontera.
  Pregunta: ¿qué forma tiene la frontera de un clasificador gaussiano y cuánto se pierde al simplificar la covarianza?
  El lector arrastra las medias (círculos rellenos) y los extremos de los ejes de cada elipse (círculos huecos), elige el
  modelo (QDA: una covarianza por clase; LDA: la covarianza media compartida; Naive Bayes gaussiano: solo la diagonal de
  cada clase) y si sus parámetros son los verdaderos o se estiman con n puntos por clase.
  Descubre: con la covarianza compartida la frontera es una recta; con covarianzas libres, una cónica; con la diagonal,
  el modelo ignora la correlación y la recta o la cónica se tuercen. Con pocos datos, QDA se vuelve inestable.
  Datos: modelo explícito. Las clases son gaussianas con priors iguales y los parámetros que fija el lector; la frontera
  de Bayes (discontinua) es la de QDA con los parámetros verdaderos. Los errores se integran numéricamente sobre una
  rejilla de paso 0.06 en [−8, 8] × [−7, 7]. Las muestras salen de rng(semilla) del kit.
*/

type Cls = { mx: number; my: number; ang: number; s1: number; s2: number };
type Mode = 'qda' | 'lda' | 'nb';
type Source = 'true' | 'sample';
type Preset = 'distintas' | 'correlacion' | 'concentricas' | 'tres';
type Part = 'mean' | 'ax1' | 'ax2';

const XD: [number, number] = [-3.2, 3.2];
const YD: [number, number] = [-2.3, 2.3];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const NAMES = ['A', 'B', 'C'];
const NMAX = 200;

const PRESETS: Record<Preset, Cls[]> = {
  distintas: [
    { mx: -1.1, my: -0.3, ang: 0, s1: 0.95, s2: 0.75 },
    { mx: 1.0, my: 0.45, ang: 0.6, s1: 0.8, s2: 0.25 },
  ],
  correlacion: [
    { mx: -0.75, my: 0, ang: Math.PI / 4, s1: 1.0, s2: 0.3 },
    { mx: 0.75, my: 0, ang: Math.PI / 4, s1: 1.0, s2: 0.3 },
  ],
  concentricas: [
    { mx: 0, my: 0, ang: 0, s1: 0.5, s2: 0.5 },
    { mx: 0, my: 0, ang: 0, s1: 1.3, s2: 1.3 },
  ],
  tres: [
    { mx: -1.3, my: -0.6, ang: 0.3, s1: 0.8, s2: 0.45 },
    { mx: 1.3, my: -0.5, ang: -0.9, s1: 0.75, s2: 0.3 },
    { mx: 0.1, my: 1.0, ang: 0, s1: 0.5, s2: 0.5 },
  ],
};

/** Parámetros (medias y covarianzas) que usa el modelo elegido. */
function modelParams(means: [number, number][], covs: Sym2[], counts: number[], mode: Mode): { means: [number, number][]; covs: Sym2[] } {
  if (mode === 'qda') return { means, covs };
  if (mode === 'nb') return { means, covs: covs.map((S) => ({ a: S.a, b: 0, c: S.c })) };
  const n = counts.reduce((s, v) => s + v, 0);
  const P = { a: 0, b: 0, c: 0 };
  covs.forEach((S, k) => {
    const w = counts[k] / n;
    P.a += w * S.a;
    P.b += w * S.b;
    P.c += w * S.c;
  });
  return { means, covs: covs.map(() => P) };
}

/** Puntuaciones δ_k(x) = −½ log|Σ_k| − ½ (x − μ_k)ᵀ Σ_k⁻¹ (x − μ_k) (priors iguales). */
function scorer(means: [number, number][], covs: Sym2[]) {
  const inv = covs.map(symInv);
  const ld = covs.map((S) => 0.5 * Math.log(Math.max(symDet(S), 1e-300)));
  return (x: number, y: number) =>
    means.map(([mx, my], k) => {
      const dx = x - mx;
      const dy = y - my;
      const I = inv[k];
      return -ld[k] - 0.5 * (I.a * dx * dx + 2 * I.b * dx * dy + I.c * dy * dy);
    });
}

const argmax = (s: number[]) => {
  let b = 0;
  for (let k = 1; k < s.length; k++) if (s[k] > s[b]) b = k;
  return b;
};

export default function GaussianBoundary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const [preset, setPreset] = useState<Preset>('distintas');
  const [cls, setCls] = useState<Cls[]>(PRESETS.distintas);
  const [mode, setMode] = useState<Mode>('lda');
  const [source, setSource] = useState<Source>('true');
  const [nPer, setNPer] = useState(20);
  const [seed, setSeed] = useState(1);
  const [drag, setDrag] = useState<{ k: number; part: Part } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const W = Math.max(240, w);
  const H = r2(Math.min(narrow ? 290 : 420, (W * (YD[1] - YD[0])) / (XD[1] - XD[0])));
  const sx = (x: number) => r2(((x - XD[0]) / (XD[1] - XD[0])) * W);
  const sy = (y: number) => r2(((YD[1] - y) / (YD[1] - YD[0])) * H);
  const inv = (px: number, py: number) => ({ x: XD[0] + (px / W) * (XD[1] - XD[0]), y: YD[1] - (py / H) * (YD[1] - YD[0]) });
  const K = cls.length;

  // normales estándar fijas por clase: al mover una media o un eje, la muestra se transforma, no se regenera
  const Z = useMemo(() => {
    const g = rng(1000 + 37 * seed);
    return [0, 1, 2].map(() => Array.from({ length: NMAX }, () => [g.normal(), g.normal()] as [number, number]));
  }, [seed]);

  const trueCovs = useMemo(() => cls.map((c) => symFromAxes(c.ang, c.s1, c.s2)), [cls]);
  const trueMeans = useMemo(() => cls.map((c) => [c.mx, c.my] as [number, number]), [cls]);

  const samples = useMemo(
    () =>
      cls.map((c, k) => {
        const co = Math.cos(c.ang);
        const si = Math.sin(c.ang);
        return Z[k].slice(0, nPer).map(([u, v]) => [c.mx + c.s1 * u * co - c.s2 * v * si, c.my + c.s1 * u * si + c.s2 * v * co] as [number, number]);
      }),
    [cls, Z, nPer],
  );

  const fitted = useMemo(() => {
    if (source === 'true') return modelParams(trueMeans, trueCovs, cls.map(() => 1), mode);
    const means: [number, number][] = [];
    const covs: Sym2[] = [];
    samples.forEach((P) => {
      const n = P.length;
      let mx = 0;
      let my = 0;
      for (const [x, y] of P) {
        mx += x / n;
        my += y / n;
      }
      let a = 0;
      let b = 0;
      let c = 0;
      for (const [x, y] of P) {
        a += ((x - mx) * (x - mx)) / n;
        b += ((x - mx) * (y - my)) / n;
        c += ((y - my) * (y - my)) / n;
      }
      means.push([mx, my]);
      covs.push({ a: a + 1e-6, b, c: c + 1e-6 });
    });
    return modelParams(means, covs, samples.map((P) => P.length), mode);
  }, [source, trueMeans, trueCovs, samples, mode, cls]);

  const modelScore = useMemo(() => scorer(fitted.means, fitted.covs), [fitted]);
  const bayesScore = useMemo(() => scorer(trueMeans, trueCovs), [trueMeans, trueCovs]);

  // errores bajo la distribución verdadera, por integración numérica en una rejilla amplia
  const errors = useMemo(() => {
    const step = 0.06;
    const dens = trueCovs.map((S, k) => {
      const I = symInv(S);
      const norm = 1 / (2 * Math.PI * Math.sqrt(symDet(S)));
      const [mx, my] = trueMeans[k];
      return (x: number, y: number) => {
        const dx = x - mx;
        const dy = y - my;
        return norm * Math.exp(-0.5 * (I.a * dx * dx + 2 * I.b * dx * dy + I.c * dy * dy));
      };
    });
    let okModel = 0;
    let okBayes = 0;
    let total = 0;
    for (let x = -8 + step / 2; x < 8; x += step)
      for (let y = -7 + step / 2; y < 7; y += step) {
        const p = dens.map((f) => f(x, y) / K);
        let sp = 0;
        for (const v of p) sp += v;
        if (sp < 1e-14) continue;
        total += sp;
        okModel += p[argmax(modelScore(x, y))];
        okBayes += p[argmax(bayesScore(x, y))];
      }
    return { model: 1 - okModel / total, bayes: 1 - okBayes / total };
  }, [trueCovs, trueMeans, modelScore, bayesScore, K]);

  // mapa de regiones del modelo
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const cell = 4;
    const cols = Math.max(10, Math.round(W / cell));
    const rows = Math.max(8, Math.round(H / cell));
    cv.width = cols;
    cv.height = rows;
    const g = cv.getContext('2d');
    if (!g) return;
    const img = g.createImageData(cols, rows);
    const surf = parseColor(tokens.surface);
    const cc = [0, 1, 2].map((j) => parseColor(tokens.viz[j]));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = XD[0] + ((c + 0.5) / cols) * (XD[1] - XD[0]);
        const y = YD[1] - ((r + 0.5) / rows) * (YD[1] - YD[0]);
        const s = modelScore(x, y);
        const k = argmax(s);
        let z = 0;
        for (const v of s) z += Math.exp(v - s[k]);
        const post = 1 / z;
        const col = mix(cc[k], surf, 0.08 + 0.3 * ((post - 1 / K) / (1 - 1 / K)));
        const q = 4 * (r * cols + c);
        img.data[q] = col[0];
        img.data[q + 1] = col[1];
        img.data[q + 2] = col[2];
        img.data[q + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, [modelScore, W, H, tokens, K]);

  const toPath = (segs: [number, number, number, number][]) =>
    chainSegments(segs)
      .map((line) => line.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x)},${sy(y)}`).join(''))
      .join('');
  const nx = narrow ? 70 : 110;
  const ny = Math.round((nx * (YD[1] - YD[0])) / (XD[1] - XD[0]));
  const modelPath = useMemo(() => toPath(boundarySegments(modelScore, K, XD[0], XD[1], YD[0], YD[1], nx, ny)), [modelScore, K, W, H, nx, ny]);
  const bayesPath = useMemo(() => toPath(boundarySegments(bayesScore, K, XD[0], XD[1], YD[0], YD[1], nx, ny)), [bayesScore, K, W, H, nx, ny]);

  const ellPath = (mx: number, my: number, S: Sym2) =>
    ellipsePoints(mx, my, S, 2)
      .map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x)},${sy(y)}`)
      .join('') + 'Z';

  const toLocal = (e: RPointerEvent) => {
    const rc = svgRef.current!.getBoundingClientRect();
    return inv(((e.clientX - rc.left) * W) / rc.width, ((e.clientY - rc.top) * H) / rc.height);
  };

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = toLocal(e);
    setCls((prev) =>
      prev.map((c, k) => {
        if (k !== drag.k) return c;
        if (drag.part === 'mean') return { ...c, mx: clamp(p.x, XD[0] + 0.1, XD[1] - 0.1), my: clamp(p.y, YD[0] + 0.1, YD[1] - 0.1) };
        const vx = p.x - c.mx;
        const vy = p.y - c.my;
        if (drag.part === 'ax1') return { ...c, ang: Math.atan2(vy, vx), s1: clamp(Math.hypot(vx, vy) / 2, 0.15, 1.6) };
        const proj = -vx * Math.sin(c.ang) + vy * Math.cos(c.ang);
        return { ...c, s2: clamp(Math.abs(proj) / 2, 0.15, 1.6) };
      }),
    );
  };

  const loadPreset = (p: Preset) => {
    setPreset(p);
    setCls(PRESETS[p]);
  };
  const reset = () => {
    loadPreset('distintas');
    setMode('lda');
    setSource('true');
    setNPer(20);
    setSeed(1);
  };

  const nCov = mode === 'qda' ? 3 * K : mode === 'lda' ? 3 : 2 * K;
  const excess = errors.model - errors.bayes;
  const modelName = mode === 'qda' ? 'QDA' : mode === 'lda' ? 'LDA' : (en ? 'Gaussian Naive Bayes' : 'Naive Bayes gaussiano');
  const msg = (() => {
    const src = source === 'sample' ? en ? ` estimated with ${nPer} points per class` : ` estimado con ${nPer} puntos por clase` : (en ? ' with true parameters' : ' con los parámetros verdaderos');
    const shape =
      mode === 'lda'
        ? (en ? "Shared covariance cancels the quadratic term: boundaries are straight." : "La covarianza compartida cancela el término cuadrático: las fronteras son rectas.")
        : mode === 'qda'
          ? (en ? "Each class has its own covariance: boundaries are conics." : "Cada clase tiene su covarianza: las fronteras son cónicas.")
          : (en ? "It uses only each covariance diagonal: it cannot see correlation and its ellipses (dashed) align with the axes." : "Solo usa la diagonal de cada covarianza: no ve la correlación y sus elipses (discontinuas) están alineadas con los ejes.");
    return en ? `${modelName}${src}: excess over Bayes error of ${num(100 * excess, 1)} points. ${shape}` : `${modelName}${src}: exceso sobre el error de Bayes de ${num(100 * excess, 1)} puntos. ${shape}`;
  })();

  const handles = (k: number) => {
    const c = cls[k];
    const co = Math.cos(c.ang);
    const si = Math.sin(c.ang);
    const pts: [Part, number, number][] = [
      ['ax1', c.mx + 2 * c.s1 * co, c.my + 2 * c.s1 * si],
      ['ax2', c.mx - 2 * c.s2 * si, c.my + 2 * c.s2 * co],
      ['mean', c.mx, c.my],
    ];
    return pts.map(([part, x, y]) => (
      <g
        key={`${k}-${part}`}
        role="slider"
        tabIndex={0}
        aria-label={part === 'mean' ? `${en ? 'mean of class' : 'media de la clase'} ${NAMES[k]}` : en ? `${part === 'ax1' ? 'major' : 'minor'} axis of class ${NAMES[k]} ellipse` : `eje ${part === 'ax1' ? 'principal' : 'secundario'} de la elipse de la clase ${NAMES[k]}`}
        aria-valuetext={part === 'mean' ? `(${c.mx.toFixed(2)}, ${c.my.toFixed(2)})` : part === 'ax1' ? `σ₁ = ${c.s1.toFixed(2)}` : `σ₂ = ${c.s2.toFixed(2)}`}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          svgRef.current?.setPointerCapture(e.pointerId);
          setDrag({ k, part });
        }}
        onKeyDown={(e) => {
          const s = e.shiftKey ? 0.02 : 0.1;
          const d: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] };
          const dd = d[e.key];
          if (!dd) return;
          e.preventDefault();
          setCls((prev) =>
            prev.map((q, j) => {
              if (j !== k) return q;
              if (part === 'mean') return { ...q, mx: clamp(q.mx + dd[0], XD[0], XD[1]), my: clamp(q.my + dd[1], YD[0], YD[1]) };
              if (part === 'ax1') return { ...q, ang: q.ang + (dd[0] + dd[1]) * 0.5, s1: q.s1 };
              return { ...q, s2: clamp(q.s2 + dd[1] + dd[0], 0.15, 1.6) };
            }),
          );
        }}
      >
        <circle cx={sx(x)} cy={sy(y)} r={14} fill="transparent" />
        {part === 'mean' ? (
          <circle cx={sx(x)} cy={sy(y)} r={6.5} fill={COLORS[k]} stroke="var(--viz-surface)" strokeWidth={2} />
        ) : (
          <circle cx={sx(x)} cy={sy(y)} r={5} fill="var(--viz-surface)" stroke={COLORS[k]} strokeWidth={2} />
        )}
      </g>
    ));
  };

  const showModelEllipses = !(mode === 'qda' && source === 'true');

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the means (filled circles) and axis endpoints (hollow circles). Change model and compare its boundary (solid) with Bayes (dashed)." : "Arrastra las medias (círculos rellenos) y los extremos de los ejes (círculos huecos). Cambia de modelo y compara su frontera (continua) con la de Bayes (discontinua)."}
      controls={
        <>
          <Segmented
            label={en ? "Model" : "Modelo"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'lda', label: 'LDA' },
              { value: 'qda', label: 'QDA' },
              { value: 'nb', label: en ? "Gaussian NB" : "NB gaussiano" },
            ]}
          />
          <Segmented
            label={en ? "Parameters" : "Parámetros"}
            value={source}
            onChange={setSource}
            options={[
              { value: 'true', label: en ? "True" : "Verdaderos" },
              { value: 'sample', label: en ? "Estimated" : "Estimados" },
            ]}
          />
          {source === 'sample' && (
            <>
              <Slider label={en ? "Points per class $n_k$" : "Puntos por clase $n_k$"} value={nPer} min={5} max={NMAX} step={1} onChange={setNPer} />
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
            </>
          )}
          <Segmented
            label={en ? "Scenario" : "Escenario"}
            value={preset}
            onChange={loadPreset}
            options={[
              { value: 'distintas', label: en ? "Different" : "Distintas" },
              { value: 'correlacion', label: en ? "Correlation" : "Correlación" },
              { value: 'concentricas', label: en ? "Concentric" : "Concéntricas" },
              { value: 'tres', label: en ? "Three classes" : "Tres clases" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `${modelName} error` : `Error de ${modelName}`} value={pct(errors.model, 1)} color="var(--ink)" emphasis />
          <Readout label={en ? "Bayes error" : "Error de Bayes"} value={pct(errors.bayes, 1)} color="var(--ink-2)" />
          <Readout label={en ? "Estimated covariance parameters" : "Parámetros de covarianza estimados"} value={String(nCov)} />
          <Callout tone={excess > 0.01 ? 'warn' : 'good'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `${modelName} decision regions (winning-class color intensifies with posterior probability)` : `Regiones de decisión de ${modelName} (color de la clase ganadora, más intenso cuanto mayor es su probabilidad posterior)`} />
      </div>
      <div ref={ref} style={{ position: 'relative', minWidth: 0, width: '100%', height: H, touchAction: 'none' }}>
        <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: W, height: H, imageRendering: 'pixelated', borderRadius: 6 }} />
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          style={{ position: 'absolute', inset: 0, display: 'block' }}
          role="img"
          aria-label={en ? "Gaussian classes in the plane with model and Bayes boundaries" : "Clases gaussianas en el plano con la frontera del modelo y la frontera de Bayes"}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          {source === 'sample' &&
            samples.map((P, k) =>
              P.map(([x, y], i) =>
                x > XD[0] && x < XD[1] && y > YD[0] && y < YD[1] ? (
                  <circle key={`s${k}-${i}`} cx={sx(x)} cy={sy(y)} r={2.6} fill={COLORS[k]} fillOpacity={0.75} stroke="var(--viz-surface)" strokeWidth={0.6} pointerEvents="none" />
                ) : null,
              ),
            )}
          {cls.map((c, k) => (
            <path key={`e${k}`} d={ellPath(c.mx, c.my, trueCovs[k])} fill={COLORS[k]} fillOpacity={0.06} stroke={COLORS[k]} strokeWidth={1.6} pointerEvents="none" />
          ))}
          {showModelEllipses &&
            fitted.means.map(([mx, my], k) => (
              <path key={`m${k}`} d={ellPath(mx, my, fitted.covs[k])} fill="none" stroke={COLORS[k]} strokeWidth={1.4} strokeDasharray="5 4" pointerEvents="none" />
            ))}
          <path d={bayesPath} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" pointerEvents="none" />
          <path d={modelPath} fill="none" stroke="var(--ink)" strokeWidth={2.2} strokeLinecap="round" pointerEvents="none" />
          {cls.map((_, k) => handles(k))}
        </svg>
      </div>
      <Legend
        items={[
          ...cls.map((_, k) => ({ label: en ? `class ${NAMES[k]} (2σ ellipse)` : `clase ${NAMES[k]} (elipse de 2σ)`, color: COLORS[k], kind: 'dot' as const })),
          { label: en ? `${modelName} boundary` : `frontera de ${modelName}`, color: 'var(--ink)', kind: 'line' as const },
          { label: en ? "Bayes boundary" : "frontera de Bayes", color: 'var(--ink-2)', kind: 'dash' as const },
          ...(showModelEllipses ? [{ label: en ? "covariance used by model" : "covarianza que usa el modelo", color: 'var(--ink-3)', kind: 'dash' as const }] : []),
        ]}
      />
    </Widget>
  );
}
