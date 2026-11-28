import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Curve,
  Segment,
  InfiniteLine,
  PointMark,
  Polygon,
  Region,
  Slider,
  Segmented,
  Select,
  Readout,
  Callout,
  Legend,
  RichText,
  num,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, makeSpline, runsOf, linspace, clamp } from './lib';

/*
  Interactivo 1 de m06-l03: tres caras de la convexidad.
  Pregunta: ¿cómo se ve que una función es convexa, y por qué las tres pruebas (cuerdas, tangentes, curvatura)
  coinciden? Una función 1D (spline editable por nodos) se somete a la prueba de la cuerda (arrastra dos puntos), a la
  de la tangente (arrastra el punto de tangencia) y a la de la curvatura (f'' y la parábola osculatriz). Debajo, tres
  pistas muestran dónde falla cada prueba: si una falla en algún sitio, las tres fallan.
*/

const XS = [-3, -2, -1, 0, 1, 2, 3];
const X0 = -3;
const X1 = 3;
const YLO = -2.8;
const YHI = 5.8;

type PresetKey = 'double' | 'bowl' | 'quartic' | 'cubic';
interface Preset {
  label: string;
  f: (x: number) => number;
  d1: (x: number) => number;
  d2: (x: number) => number;
}
const PRESETS: Record<PresetKey, Preset> = {
  double: { label: 'Doble pozo (no convexa)', f: (x) => 0.1 * x ** 4 - 0.6 * x * x, d1: (x) => 0.4 * x ** 3 - 1.2 * x, d2: (x) => 1.2 * x * x - 1.2 },
  bowl: { label: 'Cuenco convexo', f: (x) => 0.3 * x * x + x ** 4 / 40, d1: (x) => 0.6 * x + x ** 3 / 10, d2: (x) => 0.6 + 0.3 * x * x },
  quartic: { label: 'Cuártica: f″(0) = 0', f: (x) => x ** 4 / 8, d1: (x) => x ** 3 / 2, d2: (x) => 1.5 * x * x },
  cubic: { label: 'Cúbica: convexa solo a la derecha', f: (x) => x ** 3 / 6 + 0.15 * x * x, d1: (x) => x * x / 2 + 0.3 * x, d2: (x) => x + 0.3 },
};
const presetYs = (k: PresetKey) => XS.map((x) => PRESETS[k].f(x));

/*
  La función mostrada es el ejemplo exacto más un spline de la corrección que introduce el lector al mover los nodos.
  Sin nodos movidos la corrección es nula y se ve el ejemplo exacto (un spline que interpola x⁴/8 tendría f''(0) < 0
  y fingiría una concavidad que no existe).
*/

type Mode = 'chord' | 'tangent' | 'curv';
const TOL = 1e-4;

const C_CURVE = 'var(--viz-1)';
const C_CHORD = 'var(--viz-2)';
const C_TAN = 'var(--viz-3)';
const C_OSC = 'var(--viz-5)';
const C_BAD = 'var(--viz-8)';

export default function ChordTangentCurvature({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetNames: Record<PresetKey, string> = { double: 'Double well (nonconvex)', bowl: 'Convex bowl', quartic: 'Quartic: f″(0) = 0', cubic: 'Cubic: convex only on the right' };
  const [preset, setPreset] = useState<PresetKey | 'custom'>('double');
  const [base, setBase] = useState<PresetKey>('double');
  const [ys, setYs] = useState<number[]>(() => presetYs('double'));
  const [mode, setMode] = useState<Mode>('chord');
  const [a, setA] = useState(-1.7);
  const [b, setB] = useState(1.7);
  const [theta, setTheta] = useState(0.5);
  const [c, setC] = useState(-0.6);

  const sp = useMemo(() => {
    const B = PRESETS[base];
    const res = makeSpline(
      XS,
      ys.map((y, i) => y - B.f(XS[i])),
    );
    return { f: (x: number) => B.f(x) + res.f(x), d1: (x: number) => B.d1(x) + res.d1(x), d2: (x: number) => B.d2(x) + res.d2(x) };
  }, [ys, base]);

  const reset = (k: PresetKey = 'double') => {
    setPreset(k);
    setBase(k);
    setYs(presetYs(k));
    setA(-1.7);
    setB(1.7);
    setTheta(0.5);
    setC(-0.6);
  };

  /* ---------- pruebas globales (sobre rejillas) ---------- */
  const global = useMemo(() => {
    const N = 121;
    const g = linspace(X0, X1, N);
    const fv = g.map(sp.f);
    const d1 = g.map(sp.d1);
    const d2 = g.map(sp.d2);
    const curvBad = d2.map((v) => v < -1e-6);
    const tanBad = g.map((_, i) => {
      for (let j = 0; j < N; j++) if (fv[j] - (fv[i] + d1[i] * (g[j] - g[i])) < -TOL) return true;
      return false;
    });
    const M = 61;
    const ga = linspace(X0, X1, M);
    const fa = ga.map(sp.f);
    const chordBad = ga.map((_, i) => {
      for (let j = 0; j < M; j++) {
        for (const th of [0.25, 0.5, 0.75]) {
          const xm = th * ga[i] + (1 - th) * ga[j];
          if (sp.f(xm) > th * fa[i] + (1 - th) * fa[j] + TOL) return true;
        }
      }
      return false;
    });
    const d2min = Math.min(...d2);
    const d2max = Math.max(...d2);
    return { g, ga, curvBad, tanBad, chordBad, d2min, d2max };
  }, [sp]);

  const anyCurv = global.curvBad.some(Boolean);
  const anyTan = global.tanBad.some(Boolean);
  const anyChord = global.chordBad.some(Boolean);

  /* ---------- prueba local de la cuerda ---------- */
  const fa = sp.f(a);
  const fb = sp.f(b);
  const xt = theta * a + (1 - theta) * b;
  const chordAt = theta * fa + (1 - theta) * fb;
  const fxt = sp.f(xt);
  const chordGap = chordAt - fxt; // ≥ 0 cumple
  const chordLine = (x: number) => (Math.abs(b - a) < 1e-9 ? fa : fa + ((fb - fa) * (x - a)) / (b - a));
  const chordViol = useMemo(() => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const xsA = linspace(lo, hi, 90);
    const flags = xsA.map((x) => sp.f(x) > chordLine(x) + 1e-7);
    return runsOf(flags).map(([i, j]) => {
      const seg = xsA.slice(i, j + 1);
      const up: Vec2[] = seg.map((x) => [x, sp.f(x)]);
      const dn: Vec2[] = seg.map((x) => [x, chordLine(x)] as Vec2).reverse();
      return [...up, ...dn];
    });
  }, [sp, a, b]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- prueba local de la tangente ---------- */
  const fc = sp.f(c);
  const sc = sp.d1(c);
  const kc = sp.d2(c);
  const tanLine = (x: number) => fc + sc * (x - c);
  const tanInfo = useMemo(() => {
    const xsT = linspace(X0, X1, 241);
    const diffs = xsT.map((x) => sp.f(x) - (fc + sc * (x - c)));
    const flags = diffs.map((v) => v < -1e-7);
    const polys = runsOf(flags).map(([i, j]) => {
      const seg = xsT.slice(i, j + 1);
      return [...seg.map((x) => [x, sp.f(x)] as Vec2), ...seg.map((x) => [x, fc + sc * (x - c)] as Vec2).reverse()];
    });
    return { polys, minGap: Math.min(...diffs) };
  }, [sp, c]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- curva coloreada por curvatura ---------- */
  const curvRuns = useMemo(() => {
    const xsC = linspace(X0, X1, 241);
    const neg = xsC.map((x) => sp.d2(x) < -1e-6);
    const out: { pts: Vec2[]; bad: boolean }[] = [];
    let start = 0;
    for (let i = 1; i <= xsC.length; i++) {
      if (i === xsC.length || neg[i] !== neg[start]) {
        out.push({ pts: xsC.slice(Math.max(0, start - 1), i).map((x) => [x, sp.f(x)] as Vec2), bad: neg[start] });
        start = i;
      }
    }
    return out;
  }, [sp]);

  const osc = useMemo(() => {
    const xsO = linspace(Math.max(X0, c - 1.3), Math.min(X1, c + 1.3), 60);
    return xsO.map((x) => [x, fc + sc * (x - c) + 0.5 * kc * (x - c) ** 2] as Vec2);
  }, [c, fc, sc, kc]);

  const d2lo = Math.min(-1, global.d2min - 0.3);
  const d2hi = Math.max(1, global.d2max + 0.3);

  const trackRuns = (flags: boolean[], grid: number[]) => {
    const half = (grid[1] - grid[0]) / 2;
    return runsOf(flags).map(([i, j]) => [Math.max(X0, grid[i] - half), Math.min(X1, grid[j] + half)] as [number, number]);
  };

  const concaveIv = trackRuns(global.curvBad, global.g);
  const ivText = concaveIv.map(([p, q]) => `[${num(p, 1)}, ${num(q, 1)}]`).join(' ∪ ');

  const MARGIN = { left: 34, right: 12, top: 10, bottom: 22 };
  const MARGIN_S = { left: 34, right: 12, top: 6, bottom: 4 };

  const onKnot = (i: number, y: number) => {
    setYs((prev) => prev.map((v, k) => (k === i ? clamp(y, YLO, YHI) : v)));
    setPreset('custom');
  };

  const curveOn = (x: number): Vec2 => {
    const xx = clamp(x, X0, X1);
    return [xx, sp.f(xx)];
  };

  const allOK = !anyCurv && !anyTan && !anyChord;
  const allBad = anyCurv && anyTan && anyChord;
  const tone = allOK ? 'good' : 'warn';
  const calloutText = en ? (allOK
    ? 'All three tests pass: $f$ is convex on $[-3, 3]$. Drag a node upward to create a hump and see all three fail together.'
    : allBad
      ? `All three tests fail. $f'' < 0$ on ${ivText || 'some point'}; tangents and chords fail in a wider region containing it (tracks below).`
      : `Concavity is so slight that the grid does not yet detect it in every test${anyCurv ? ` ($f'' < 0$ on ${ivText})` : ''}: make it a little stronger.`) : allOK
    ? 'Las tres pruebas pasan: $f$ es convexa en $[-3, 3]$. Arrastra un nodo hacia arriba hasta crear una joroba y mira cómo fallan las tres a la vez.'
    : allBad
      ? `Las tres pruebas fallan a la vez. $f'' < 0$ en ${ivText || 'algún punto'}; las tangentes y las cuerdas fallan en una zona más ancha que la contiene (pistas de abajo).`
      : `La concavidad es tan leve que la rejilla todavía no la ve en todas las pruebas${anyCurv ? ` ($f'' < 0$ en ${ivText})` : ''}: acentúala un poco más.`;

  return (
    <Widget
      onReset={() => reset('double')}
      hint={en ? 'Drag the gray nodes to reshape the function, or choose an example. Switch tests and move the colored points.' : 'Arrastra los nodos grises para remodelar la función, o elige un ejemplo. Cambia de prueba y mueve los puntos de color.'}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={preset} options={[...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? presetNames[k] : PRESETS[k].label })), ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Custom' : 'Personalizada' }] : [])]} onChange={(k) => (k === 'custom' ? undefined : reset(k))} />
          <Segmented<Mode>
            label={en ? 'Test' : 'Prueba'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'chord', label: en ? 'Chord' : 'Cuerda' },
              { value: 'tangent', label: en ? 'Tangent' : 'Tangente' },
              { value: 'curv', label: en ? 'Curvature' : 'Curvatura' },
            ]}
          />
          {mode === 'chord' && <Slider label="$\theta$" value={theta} min={0} max={1} step={0.01} onChange={setTheta} color={C_CHORD} />}
        </>
      }
      readouts={
        <>
          {mode === 'chord' && (
            <>
              <Readout label="$\theta f(a) + (1-\theta) f(b)$" value={num(chordAt, 3)} color={C_CHORD} />
              <Readout label="$f(\theta a + (1-\theta) b)$" value={num(fxt, 3)} color={C_CURVE} />
              <Readout label={en ? 'Chord minus function' : 'Cuerda menos función'} value={num(chordGap, 3)} emphasis={chordGap < -1e-6} />
            </>
          )}
          {mode === 'tangent' && (
            <>
              <Readout label="$f'(c)$" value={num(sc, 3)} color={C_TAN} />
              <Readout label="$\min_x\,[f(x) - T_c(x)]$" value={num(tanInfo.minGap, 3)} emphasis={tanInfo.minGap < -1e-6} />
            </>
          )}
          {mode === 'curv' && (
            <>
              <Readout label="$f''(c)$" value={num(kc, 3)} color={kc < 0 ? C_BAD : C_OSC} emphasis={kc < -1e-6} />
              <Readout label="$\min_x f''(x)$" value={num(global.d2min, 3)} emphasis={anyCurv} />
            </>
          )}
          <Readout label={en ? 'Chords: all pass' : 'Cuerdas: todas cumplen'} value={anyChord ? 'no' : en ? 'yes' : 'sí'} emphasis={anyChord} />
          <Readout label={en ? 'Tangents: all pass' : 'Tangentes: todas cumplen'} value={anyTan ? 'no' : en ? 'yes' : 'sí'} emphasis={anyTan} />
          <Readout label={en ? String.raw`$f'' \ge 0$ throughout the interval` : String.raw`$f'' \ge 0$ en todo el intervalo`} value={anyCurv ? 'no' : en ? 'yes' : 'sí'} emphasis={anyCurv} />
          <Callout tone={tone}>
            <RichText text={calloutText} />
          </Callout>
        </>
      }
    >
      {/* ---------- gráfica principal ---------- */}
      <Plot x={[X0 - 0.2, X1 + 0.2]} y={[YLO - 0.2, YHI]} equal={false} height={300} grid="major" xStep={1} yStep={1} margin={MARGIN} ariaLabel={en ? 'Editable function with chord, tangent or osculating parabola' : 'Función editable con cuerda, tangente o parábola osculatriz'}>
        {mode === 'chord' &&
          chordViol.map((pts, i) => <Polygon key={`cv${i}`} points={pts} fill={C_BAD} fillOpacity={0.28} stroke="none" width={0} />)}
        {mode === 'tangent' &&
          tanInfo.polys.map((pts, i) => <Polygon key={`tv${i}`} points={pts} fill={C_BAD} fillOpacity={0.28} stroke="none" width={0} />)}

        {mode === 'curv' ? (
          curvRuns.map((r, i) => <Curve key={`cr${i}`} points={r.pts} color={r.bad ? C_BAD : C_CURVE} width={3} />)
        ) : (
          <Curve points={linspace(X0, X1, 241).map((x) => [x, sp.f(x)] as Vec2)} color={C_CURVE} width={3} />
        )}

        {mode === 'chord' && (
          <>
            <Segment from={[a, fa]} to={[b, fb]} color={C_CHORD} width={2.25} />
            <Segment from={[xt, fxt]} to={[xt, chordAt]} color={chordGap < -1e-6 ? C_BAD : 'var(--ink-2)'} width={3} />
            <PointMark at={[xt, chordAt]} color={C_CHORD} r={5} hollow />
            <PointMark at={[xt, fxt]} color={C_CURVE} r={4.5} />
            <Draggable value={[a, fa]} onChange={(p) => setA(clamp(p[0], X0, X1))} constrain={(p) => curveOn(p[0])} color={C_CHORD} r={7} label="a" labelOffset={[-8, 18]} name={en ? 'chord endpoint a' : 'extremo a de la cuerda'} />
            <Draggable value={[b, fb]} onChange={(p) => setB(clamp(p[0], X0, X1))} constrain={(p) => curveOn(p[0])} color={C_CHORD} r={7} label="b" labelOffset={[8, 18]} name={en ? 'chord endpoint b' : 'extremo b de la cuerda'} />
          </>
        )}

        {mode === 'tangent' && (
          <>
            <InfiniteLine point={[c, fc]} direction={[1, sc]} color={C_TAN} width={2.25} />
            <Draggable value={[c, fc]} onChange={(p) => setC(clamp(p[0], X0, X1))} constrain={(p) => curveOn(p[0])} color={C_TAN} r={7} label="c" labelOffset={[0, 16]} name={en ? 'tangent point' : 'punto de tangencia'} />
          </>
        )}

        {mode === 'curv' && (
          <>
            <Curve points={osc} color={C_OSC} width={2.25} dashed />
            <Draggable value={[c, fc]} onChange={(p) => setC(clamp(p[0], X0, X1))} constrain={(p) => curveOn(p[0])} color={C_OSC} r={7} label="c" labelOffset={[0, 16]} name={en ? 'curvature point' : 'punto de curvatura'} />
          </>
        )}

        {XS.map((x, i) => (
          <Draggable key={x} value={[x, ys[i]]} onChange={(p) => onKnot(i, p[1])} constrain={(p) => [x, clamp(p[1], YLO, YHI)]} color="var(--ink-3)" r={4.5} name={en ? `function node ${i + 1}` : `nodo ${i + 1} de la función`} />
        ))}
      </Plot>

      <div style={{ margin: '0.35rem 0' }}>
        <Legend
          items={[
            { label: en ? '$f$ (drag the gray nodes)' : '$f$ (arrastra los nodos grises)', color: C_CURVE, kind: 'line' },
            ...(mode === 'chord' ? [{ label: en ? 'chord' : 'cuerda', color: C_CHORD, kind: 'line' as const }] : []),
            ...(mode === 'tangent' ? [{ label: en ? 'tangent $T_c$' : 'tangente $T_c$', color: C_TAN, kind: 'line' as const }] : []),
            ...(mode === 'curv' ? [{ label: en ? 'osculating parabola' : 'parábola osculatriz', color: C_OSC, kind: 'dash' as const }] : []),
            { label: en ? 'violation' : 'violación', color: C_BAD, kind: 'line' },
          ]}
        />
      </div>

      {/* ---------- segunda derivada ---------- */}
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0 0.25rem' }}>
        <RichText text={en ? "Curvature $f''(x)$: blue where nonnegative, red where negative" : "Curvatura $f''(x)$: azul donde es no negativa, roja donde es negativa"} />
      </div>
      <Plot x={[X0 - 0.2, X1 + 0.2]} y={[d2lo, d2hi]} equal={false} height={110} grid={false} axes={false} ticks={false} margin={MARGIN_S} ariaLabel={en ? 'Second derivative of the function' : 'Segunda derivada de la función'}>
        <Region f={(x) => Math.max(sp.d2(x), 0)} a={X0} b={X1} color={C_CURVE} opacity={0.3} />
        <Region f={(x) => Math.min(sp.d2(x), 0)} a={X0} b={X1} color={C_BAD} opacity={0.4} />
        <Segment from={[X0 - 0.2, 0]} to={[X1 + 0.2, 0]} color="var(--viz-axis)" width={1.25} />
        <Curve points={linspace(X0, X1, 241).map((x) => [x, sp.d2(x)] as Vec2)} color="var(--ink-2)" width={1.75} />
        {mode !== 'chord' && (
          <>
            <Segment from={[c, d2lo]} to={[c, d2hi]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[c, kc]} color={kc < -1e-6 ? C_BAD : C_OSC} r={5} />
          </>
        )}
      </Plot>

      {/* ---------- pistas de fallo ---------- */}
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0 0.25rem' }}>
        <RichText text={en ? 'Where each test fails (red = fails): the negative curvature region lies inside the other two' : 'Dónde falla cada prueba (rojo = falla): la zona de curvatura negativa está dentro de las otras dos'} />
      </div>
      <Plot x={[X0 - 0.2, X1 + 0.2]} y={[-0.55, 3.3]} equal={false} height={104} grid={false} axes={false} ticks={false} margin={MARGIN_S} ariaLabel={en ? 'Tracks showing regions where the three tests fail' : 'Pistas con las zonas donde fallan las tres pruebas'}>
        {[
          { y: 2.4, label: en ? 'negative curvature' : 'curvatura negativa', flags: global.curvBad, grid: global.g },
          { y: 1.2, label: en ? 'tangent at that point lies above' : 'la tangente en ese punto queda por encima', flags: global.tanBad, grid: global.g },
          { y: 0, label: en ? 'a chord starts there and lies below' : 'hay una cuerda que empieza ahí y queda por debajo', flags: global.chordBad, grid: global.ga },
        ].map((row) => (
          <g key={row.label}>
            <Segment from={[X0, row.y]} to={[X1, row.y]} color="var(--viz-grid)" width={9} />
            {trackRuns(row.flags, row.grid).map(([p, q], i) => (
              <Segment key={i} from={[p, row.y]} to={[q, row.y]} color={C_BAD} width={9} />
            ))}
            <PlotText at={[X0 - 0.12, row.y + 0.5]} anchor="start" style={{ fontSize: 11, fontWeight: 500 }}>
              {row.label}
            </PlotText>
          </g>
        ))}
      </Plot>
    </Widget>
  );
}
