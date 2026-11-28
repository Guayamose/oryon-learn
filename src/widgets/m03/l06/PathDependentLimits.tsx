import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  FunctionGraph,
  PointMark,
  Readout,
  Segmented,
  Slider,
  Button,
  Legend,
  LiveTex,
  Callout,
  RichText,
  ControlGroup,
  useThemeTokens,
  useAnimationFrame,
  num,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Curve3D, Points3D } from '@/widgets/kit/Scene3D';
import { PolarSurface, diverging, mixColor } from './lib3d';
import { PlotText, useMounted, useElementWidth, tn } from './lib';

/*
  Interactivo 3 de m03-l06: límites que dependen del camino.
  Pregunta: ¿basta con comprobar rectas para saber si existe un límite en R²?
  El lector se acerca al origen por rectas y = m x o por parábolas y = k x² sobre dos superficies. Con xy/(x² + y²)
  el valor límite por rectas es m/(1 + m²): depende de m, no hay límite. Con x²y/(x⁴ + y²) todas las rectas dan 0,
  pero la parábola y = k x² da el valor constante k/(1 + k²): tampoco hay límite. En las dos, f(x, 0) = f(0, y) = 0,
  así que las derivadas parciales en el origen existen y valen 0 aunque f no sea continua allí.
*/

type FnKey = 'f1' | 'f2';
type PathKey = 'line' | 'parab';
const F: Record<FnKey, { f: (x: number, y: number) => number; tex: string; label: string }> = {
  f1: { f: (x, y) => (x === 0 && y === 0 ? 0 : (x * y) / (x * x + y * y)), tex: 'f(x, y) = \\dfrac{xy}{x^2 + y^2}', label: '$xy/(x^2 + y^2)$' },
  f2: { f: (x, y) => (x === 0 && y === 0 ? 0 : (x * x * y) / (x ** 4 + y * y)), tex: 'f(x, y) = \\dfrac{x^2 y}{x^4 + y^2}', label: '$x^2y/(x^4 + y^2)$' },
};
const FN_OPTS = (Object.keys(F) as FnKey[]).map((k) => ({ value: k, label: F[k].label }));
const PATH_OPTS: { value: PathKey; label: string }[] = [
  { value: 'line', label: 'Rectas $y = mx$' },
  { value: 'parab', label: 'Parábolas $y = kx^2$' },
];

const PATHC = 'var(--viz-7)';
const DEF = { fn: 'f1' as FnKey, path: 'line' as PathKey, a: 0.6, logs: -0.3 };

export default function PathDependentLimits({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 700 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fn, setFn] = useState<FnKey>(DEF.fn);
  const [path, setPath] = useState<PathKey>(DEF.path);
  const [a, setA] = useState(DEF.a);
  const [logs, setLogs] = useState(DEF.logs);
  const [playing, setPlaying] = useState(false);
  const [ref, w] = useElementWidth<HTMLDivElement>(720);
  const narrow = w < 640;
  const tk = useThemeTokens();

  const f = F[fn].f;
  const yOf = (x: number, par = a) => (path === 'line' ? par * x : par * x * x);
  const s = 10 ** logs;
  const along = (x: number, par = a) => f(x, yOf(x, par));
  // estimación numérica del límite: f evaluada muy cerca del origen sobre el camino
  const limitEst = (par: number) => along(1e-7, par);
  const lim = limitEst(a);
  const fx0 = f(1e-7, 0) / 1e-7;
  const fy0 = f(0, 1e-7) / 1e-7;

  useAnimationFrame(
    (_t, dt) => {
      const next = logs - Math.min(dt, 0.05) * 0.9;
      if (next <= -3) {
        setLogs(-3);
        setPlaying(false);
      } else setLogs(next);
    },
    playing,
  );

  // ---- 3D: escala (x, y, z) → (2x, 2y, 2f)
  const mid = useMemo(() => mixColor(tk.divMid, tk.ink3, 0.4), [tk.divMid, tk.ink3]);
  const colorZ = useCallback((z: number) => diverging(tk.divNeg, mid, tk.divPos, Math.max(-1, Math.min(1, z / 0.5))), [tk.divNeg, mid, tk.divPos]);
  const pathPts = useMemo(() => {
    const half = (sgn: number): Vec3[] => {
      const out: Vec3[] = [];
      const N = 160;
      for (let i = N; i >= 1; i--) {
        const x = sgn * (i / N) ** 2;
        const y = yOf(x);
        if (x * x + y * y > 1) continue;
        out.push([2 * x, 2 * y, 2 * f(x, y) + 0.02]);
      }
      return out;
    };
    return [half(1), half(-1)].filter((h) => h.length > 1);
  }, [fn, path, a]); // eslint-disable-line react-hooks/exhaustive-deps
  const marks: Vec3[] = [1, -1]
    .map((sg) => {
      const x = sg * s;
      const y = yOf(x);
      return x * x + y * y <= 1 ? ([2 * x, 2 * y, 2 * f(x, y) + 0.03] as Vec3) : null;
    })
    .filter(Boolean) as Vec3[];

  const pathTex = path === 'line' ? `y = ${tn(a, 2)}\\,x` : `y = ${tn(a, 2)}\\,x^2`;
  const parName = path === 'line' ? 'm' : 'k';

  const status = (() => {
    if (fn === 'f1' && path === 'line') return { tone: 'warn' as const, text: en ? 'Each line gives a different value, $m/(1 + m^2)$: the limit at the origin does not exist.' : 'Cada recta da un valor distinto, $m/(1 + m^2)$: el límite en el origen no existe.' };
    if (fn === 'f1') return { tone: 'info' as const, text: en ? 'Parabolas always give 0, but lines do not: many agreeing paths do not prove a limit exists.' : 'Por parábolas siempre sale 0, pero por rectas no: que muchos caminos coincidan no demuestra que el límite exista.' };
    if (path === 'line') return { tone: 'info' as const, text: en ? 'All lines give 0 (including the axes). Does the limit exist? Try parabolas.' : 'Todas las rectas dan 0 (y también los ejes). ¿Existe entonces el límite? Prueba las parábolas.' };
    return { tone: 'warn' as const, text: en ? 'On $y = kx^2$ the function equals $k/(1 + k^2)$ everywhere: no limit exists, even though all lines give 0.' : 'Sobre $y = kx^2$ la función vale $k/(1 + k^2)$ en todos los puntos: no hay límite, aunque todas las rectas den 0.' };
  })();

  const cam: Vec3 = narrow ? [3.6, -4.6, 3.3] : [3.3, -4.2, 2.9];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setFn(DEF.fn);
        setPath(DEF.path);
        setA(DEF.a);
        setLogs(DEF.logs);
        setPlaying(false);
      }}
      hint={en ? 'Choose a function and family of paths, move the slope and approach the origin. Rotate the surface to see the ridge.' : 'Elige función y familia de caminos, mueve la pendiente y acércate al origen. Gira la superficie para ver la cresta.'}
      controls={
        <>
          <Segmented label={en ? 'Function' : 'Función'} options={FN_OPTS} value={fn} onChange={setFn} />
          <Segmented label={en ? 'Paths' : 'Caminos'} options={en ? PATH_OPTS.map((o) => ({ ...o, label: o.label.replace('Rectas', 'Lines').replace('Parábolas', 'Parabolas') })) : PATH_OPTS} value={path} onChange={setPath} />
          <ControlGroup title={en ? 'Path and approach' : 'Camino y aproximación'}>
            <Slider label={`${en ? 'Parameter' : 'Parámetro'} $${parName}$`} value={a} min={-4} max={4} step={0.05} onChange={setA} color={PATHC} />
            <Slider label={en ? 'Distance $\\abs{x}$ to origin' : 'Distancia $\\abs{x}$ al origen'} value={logs} min={-3} max={0} step={0.01} onChange={(v) => { setPlaying(false); setLogs(v); }} format={(v) => num(10 ** v, v < -2 ? 4 : 3)} />
          </ControlGroup>
          <Button
            variant="primary"
            onClick={() => {
              setLogs(0);
              setPlaying(true);
            }}
            disabled={playing}
          >
            {en ? 'Approach the origin' : 'Acercarse al origen'}
          </Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`${F[fn].tex},\\quad ${pathTex}`} />
          <Readout label={en ? '$f$ at the path point' : '$f$ en el punto del camino'} value={num(along(s), 4)} color={PATHC} />
          <Readout label={en ? 'Limit along this path' : 'Límite por este camino'} value={num(lim, 4)} emphasis />
          <Readout label="$f(0, 0)$" value="0" />
          <Readout label="$\partial f/\partial x\,(0, 0)$, $\partial f/\partial y\,(0, 0)$" value={`${num(fx0, 3)},  ${num(fy0, 3)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={narrow ? 300 : 360} extent={2} camera={cam} axes={false} ariaLabel={en ? 'Surface of f near the origin with a path approaching it' : 'Superficie de f cerca del origen con un camino que se acerca a él'}>
            <PolarSurface f={f} radius={1} scale={[2, 2, 2]} color={colorZ} opacity={0.88} />
            {pathPts.map((pts, i) => (
              <Curve3D key={i} points={pts} color={tk.viz[6]} width={3} />
            ))}
            <Points3D points={marks} color={tk.viz[6]} size={0.06} />
            <Points3D points={[[0, 0, 0.02]]} color={tk.ink} size={0.05} />
          </Scene3D>
          <div style={{ padding: '6px 2px 0' }}>
            <Legend
              items={[
                { label: en ? 'path on the surface' : 'camino sobre la superficie', color: PATHC, kind: 'line' },
                { label: '$f > 0$', color: 'var(--div-pos)', kind: 'area' },
                { label: '$f < 0$', color: 'var(--div-neg)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: 8 }}>
          <div>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
              <RichText text={en ? `$f$ along $${pathTex}$ versus $x$` : `$f$ a lo largo de $${pathTex}$, según $x$`} />
            </div>
            <Plot x={[-1, 1]} y={[-0.62, 0.62]} equal={false} height={narrow ? 150 : 165} grid={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? 'Value of f along the path' : 'Valor de f a lo largo del camino'}>
              {[-0.5, 0.5].map((v) => (
                <g key={v}>
                  <Segment from={[-1, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
                  <PlotText at={[-0.98, v]} anchor="start" offset={[0, -9]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                    {v > 0 ? '0.5' : '−0.5'}
                  </PlotText>
                </g>
              ))}
              <Segment from={[-1, lim]} to={[1, lim]} color="var(--ink-2)" width={1.25} dashed />
              <FunctionGraph f={(x) => (x === 0 ? NaN : along(x))} samples={500} color={PATHC} width={2.2} />
              <PointMark at={[s, along(s)]} color={PATHC} r={4.5} />
              <PointMark at={[-s, along(-s)]} color={PATHC} r={4.5} />
              <PointMark at={[0, 0]} color="var(--ink)" r={4} />
            </Plot>
          </div>
          <div>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
              <RichText text={en ? `Path limit versus parameter $${parName}$` : `Límite por el camino según el parámetro $${parName}$`} />
            </div>
            <Plot x={[-4, 4]} y={[-0.62, 0.62]} equal={false} height={narrow ? 150 : 165} grid={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? 'Limit value versus path parameter' : 'Valor límite según el parámetro del camino'}>
              {[-0.5, 0.5].map((v) => (
                <g key={v}>
                  <Segment from={[-4, v]} to={[4, v]} color="var(--viz-grid)" width={1} />
                  <PlotText at={[-3.92, v]} anchor="start" offset={[0, -9]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                    {v > 0 ? '0.5' : '−0.5'}
                  </PlotText>
                </g>
              ))}
              {[-4, -2, 0, 2, 4].map((v) => (
                <PlotText key={v} at={[v, -0.56]} anchor={v === -4 ? 'start' : v === 4 ? 'end' : 'middle'} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {v < 0 ? `−${-v}` : String(v)}
                </PlotText>
              ))}
              <FunctionGraph f={limitEst} samples={400} color="var(--ink-2)" width={2} />
              <PointMark at={[a, lim]} color={PATHC} r={5} />
            </Plot>
          </div>
        </div>
      </div>
    </Widget>
  );
}
