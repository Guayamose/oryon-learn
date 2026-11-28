import { useMemo, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, panelTitle, twoCols, scaleOf, linePath, polyPath, linearTicks, rng } from './lib';

/*
  Interactivo 4 de m05-l02: una cresta no identificable.
  Pregunta: ¿qué significa que un parámetro no sea identificable, y cómo se ve en la superficie de la pérdida?
  Modelo y = a·b·x + ruido: los datos solo dependen del producto c = a·b. La suma de cuadrados
  SSE(a, b) = SSE_min + Sxx·(ab − ĉ)² es constante a lo largo de la hipérbola ab = ĉ: una cresta de óptimos idénticos. El usuario
  pincha un punto de partida y se ejecuta un descenso de gradiente: acaba en un punto de la cresta que depende del inicio
  (a² − b² es un invariante del flujo). Al reparametrizar por c, la cresta es un único punto y el hessiano es regular.
*/

const NDATA = 40;
const STEPS = 320;
const LIM = 4;
/* sin naranja (--viz-2): es el color de la cresta y sus bandas, y un descenso de ese color se confundiría con ella */
const RUN_COLORS = ['var(--viz-1)', 'var(--viz-7)', 'var(--viz-3)', 'var(--viz-5)', 'var(--ink-2)'];
const DEFAULT_STARTS: [number, number][] = [
  [3.3, 1.2],
  [1.4, 3.3],
  [-3.0, -1.0],
  [-1.2, -3.2],
  [0.8, 0.6],
];

interface Run {
  a0: number;
  b0: number;
}

export default function IdentifiabilityRidge({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<'ab' | 'c'>('ab');
  const [c0, setC0] = useState(1.5);
  const [sigma, setSigma] = useState(0.8);
  const [runs, setRuns] = useState<Run[]>(DEFAULT_STARTS.map(([a0, b0]) => ({ a0, b0 })));
  const [refA, wA] = useWidth<HTMLDivElement>(400, 250);

  /* datos fijos (x y ruido con semilla), escalados por c0 y sigma */
  const base = useMemo(() => {
    const r = rng(77);
    const x = Array.from({ length: NDATA }, () => -2 + 4 * r.uniform());
    const e = Array.from({ length: NDATA }, () => r.normal());
    return { x, e };
  }, []);
  const fit = useMemo(() => {
    let sxx = 0;
    let sxy = 0;
    const y = base.x.map((xi, i) => c0 * xi + sigma * base.e[i]);
    for (let i = 0; i < NDATA; i++) {
      sxx += base.x[i] ** 2;
      sxy += base.x[i] * y[i];
    }
    const ch = sxy / sxx;
    let sse = 0;
    for (let i = 0; i < NDATA; i++) sse += (y[i] - ch * base.x[i]) ** 2;
    const s2 = sse / (NDATA - 1);
    return { sxx, ch, sse, sig: Math.sqrt(s2), se: Math.sqrt(s2 / sxx) };
  }, [base, c0, sigma]);
  const { sxx, ch, sse, se } = fit;
  const sseAt = (a: number, b: number) => sse + sxx * (a * b - ch) ** 2;

  /* descensos de gradiente */
  const paths = useMemo(
    () =>
      runs.map(({ a0, b0 }) => {
        const eta = 0.15 / (sxx * (1 + a0 * a0 + b0 * b0));
        let a = a0;
        let b = b0;
        const pa = [a];
        const pb = [b];
        for (let t = 0; t < STEPS; t++) {
          const res = a * b - ch;
          const ga = 2 * sxx * res * b;
          const gb = 2 * sxx * res * a;
          a -= eta * ga;
          b -= eta * gb;
          pa.push(a);
          pb.push(b);
        }
        return { pa, pb };
      }),
    [runs, sxx, ch],
  );

  const last = paths.length ? paths[paths.length - 1] : null;
  const lastA = last ? last.pa[last.pa.length - 1] : NaN;
  const lastB = last ? last.pb[last.pb.length - 1] : NaN;

  /* ---------- panel A ---------- */
  const hA = mode === 'ab' ? Math.max(260, Math.min(wA, 380)) : narrow ? 260 : 300;
  const mA = { l: 40, r: 12, t: 12, b: 32 };
  const sxA = scaleOf(-LIM, LIM, mA.l, wA - mA.r);
  const syA = scaleOf(-LIM, LIM, hA - mA.b, mA.t);

  /* bandas j·se de la cresta ab = ĉ: región |ab − ĉ| ≤ δ, con a > 0 y a < 0 */
  const band = (delta: number) => {
    if (delta >= Math.abs(ch) * 0.95) return null;
    const as = Array.from({ length: 60 }, (_, i) => 0.03 * (LIM * 1.4 / 0.03) ** (i / 59));
    const mk = (sign: 1 | -1) => {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const a of as) {
        xs.push(sign * a);
        ys.push(((ch + delta) / (sign * a)));
      }
      for (let i = as.length - 1; i >= 0; i--) {
        xs.push(sign * as[i]);
        ys.push(((ch - delta) / (sign * as[i])));
      }
      return polyPath(xs, ys, sxA, syA);
    };
    return mk(1) + mk(-1);
  };
  const ridge = (sign: 1 | -1) => {
    const as = Array.from({ length: 120 }, (_, i) => 0.03 * (LIM * 1.4 / 0.03) ** (i / 119));
    return linePath(as.map((a) => sign * a), as.map((a) => ch / (sign * a)), sxA, syA);
  };

  /* panel de la parametrización c: SSE(c) */
  const cLo = Math.max(-0.5, ch - 3.4);
  const cHi = ch + 3.4;
  const sxCc = scaleOf(cLo, cHi, mA.l, wA - mA.r);
  const cx = Array.from({ length: 160 }, (_, i) => cLo + ((cHi - cLo) * i) / 159);
  const cyv = cx.map((c) => sse + sxx * (c - ch) ** 2);
  const yCmax = sse + sxx * 3.4 ** 2 * 0.55;
  const syCc = scaleOf(sse * 0.8, yCmax, hA - mA.b, mA.t);

  const onClick = (e: RPointerEvent<SVGRectElement>) => {
    const svg = (e.currentTarget as SVGRectElement).ownerSVGElement;
    if (!svg) return;
    const rc = svg.getBoundingClientRect();
    const px = ((e.clientX - rc.left) * wA) / rc.width;
    const py = ((e.clientY - rc.top) * hA) / rc.height;
    const a0 = -LIM + ((px - mA.l) / (wA - mA.r - mA.l)) * 2 * LIM;
    const b0 = LIM - ((py - mA.t) / (hA - mA.b - mA.t)) * 2 * LIM;
    if (Math.abs(a0) > LIM || Math.abs(b0) > LIM) return;
    const ra = Math.round(a0 * 100) / 100;
    let rb = Math.round(b0 * 100) / 100;
    /* la antidiagonal a = −b es la variedad estable del punto de silla (0, 0): un inicio exactamente sobre ella acabaría en el origen */
    if (Math.abs(ra + rb) < 0.005) rb = Math.round((rb + 0.02) * 100) / 100;
    setRuns((r) => [...r.slice(-4), { a0: ra, b0: rb }]);
  };

  const reset = () => {
    setMode('ab');
    setC0(1.5);
    setSigma(0.8);
    setRuns(DEFAULT_STARTS.map(([a0, b0]) => ({ a0, b0 })));
  };

  const lam1 = 2 * sxx * (lastA * lastA + lastB * lastB);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Click the $(a, b)$ plane to start another gradient descent (the last five are kept). All end on the ridge at different locations. Switch to parameter $c = ab$ and the ridge becomes a point.' : 'Pincha en el plano $(a, b)$ para lanzar otro descenso de gradiente (se conservan los últimos cinco). Todos acaban en la cresta, en sitios distintos. Cambia a «Parámetro $c = ab$» y la cresta se vuelve un punto.'}
      controls={
        <>
          <Segmented label={en ? 'Model parameterization' : 'Parametrización del modelo'} value={mode} options={[{ value: 'ab', label: en ? 'Parameters $(a, b)$' : 'Parámetros $(a, b)$' }, { value: 'c', label: en ? 'Parameter $c = ab$' : 'Parámetro $c = ab$' }]} onChange={setMode} />
          <Slider label={en ? 'True slope $c_0$' : 'Pendiente verdadera $c_0$'} value={c0} min={1} max={3} step={0.1} onChange={setC0} format={(v) => num(v, 1)} />
          <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0.2} max={1.5} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setRuns(DEFAULT_STARTS.map(([a0, b0]) => ({ a0, b0 })))}>{en ? 'Five descents' : 'Cinco descensos'}</Button>
            <Button onClick={() => setRuns([])}>{en ? 'Clear' : 'Borrar'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Estimated product $\\hat c = \\hat a\\hat b$' : 'Producto estimado $\\hat c = \\hat a\\hat b$'} value={num(ch, 3)} emphasis />
          <Readout label={en ? 'Standard error of $\\hat c$' : 'Error estándar de $\\hat c$'} value={num(se, 3)} />
          <Readout label={en ? 'SSE Hessian eigenvalues at optimum' : 'Hessiano de la SSE en el óptimo: autovalores'} value={mode === 'ab' ? (last ? `${num(lam1, 1)} ${en ? 'and' : 'y'} 0` : en ? 'n/a' : 'n/d') : `${num(2 * sxx, 1)} (${en ? 'only one' : 'único'})`} />
          <Readout label={en ? 'Last descent: $a$, $b$, $ab$' : 'Último descenso: $a$, $b$, $ab$'} value={last ? `${num(lastA, 2)}, ${num(lastB, 2)}, ${num(lastA * lastB, 3)}` : en ? 'n/a' : 'n/d'} />
          <Readout label={en ? 'Last descent: $a^2 - b^2$ (invariant)' : 'Último descenso: $a^2 - b^2$ (invariante)'} value={last ? num(lastA * lastA - lastB * lastB, 3) : en ? 'n/a' : 'n/d'} />
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={mode === 'ab' ? (en ? 'Sum of squares $\\mathrm{SSE}(a, b)$: bands of $1$, $2$ and $3$ standard errors around the ridge' : 'Suma de cuadrados $\\mathrm{SSE}(a, b)$: bandas de $1$, $2$ y $3$ errores estándar alrededor de la cresta') : (en ? 'Sum of squares versus $c = ab$: one minimum' : 'Suma de cuadrados en función de $c = ab$: un solo mínimo')} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            {mode === 'ab' ? (
              <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-LIM, LIM, 8)} yTicks={linearTicks(-LIM, LIM, 8)} xLabel="a" yLabel="b" ariaLabel={en ? 'Sum-of-squares map over parameters a and b with hyperbolic ridge' : 'Mapa de la suma de cuadrados sobre los parámetros a y b con la cresta hiperbólica'}>
                <rect x={mA.l} y={mA.t} width={wA - mA.l - mA.r} height={hA - mA.t - mA.b} fill="transparent" style={{ cursor: 'crosshair' }} onPointerDown={onClick} />
                <g style={{ pointerEvents: 'none' }}>
                  {[3, 2, 1].map((j, k) => {
                    const d = band(j * se);
                    return d ? <path key={j} d={d} fill="var(--viz-2)" fillOpacity={0.14 + 0.1 * k} fillRule="nonzero" /> : null;
                  })}
                  <path d={ridge(1)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
                  <path d={ridge(-1)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
                  {paths.map((p, i) => (
                    <g key={i}>
                      <path d={linePath(p.pa, p.pb, sxA, syA)} fill="none" stroke={RUN_COLORS[i % 5]} strokeWidth={1.8} opacity={0.9} />
                      <circle cx={sxA(p.pa[0])} cy={syA(p.pb[0])} r={4} fill="var(--viz-surface)" stroke={RUN_COLORS[i % 5]} strokeWidth={2} />
                      <circle cx={sxA(p.pa[STEPS])} cy={syA(p.pb[STEPS])} r={4.6} fill={RUN_COLORS[i % 5]} stroke="var(--viz-surface)" strokeWidth={1.4} />
                    </g>
                  ))}
                  <SvgText x={sxA(LIM) - 6} y={syA(ch / LIM) - 8} anchor="end" color="var(--viz-2)" size={11}>
                    ab = ĉ
                  </SvgText>
                </g>
              </Frame>
            ) : (
              <Frame width={wA} height={hA} m={mA} sx={sxCc} sy={syCc} xTicks={linearTicks(cLo, cHi, 6)} yTicks={linearTicks(sse * 0.8, yCmax, 4)} xLabel="c = a·b" yLabel="SSE" ariaLabel={en ? 'Sum of squares versus product c' : 'Suma de cuadrados frente al producto c'}>
                <rect x={sxCc(ch - 1.96 * se)} y={mA.t} width={Math.max(1.5, sxCc(ch + 1.96 * se) - sxCc(ch - 1.96 * se))} height={hA - mA.t - mA.b} fill="var(--viz-2)" fillOpacity={0.16} />
                <path d={linePath(cx, cyv, sxCc, syCc)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
                {paths.map((p, i) => {
                  const cs = p.pa.map((a, k) => a * p.pb[k]);
                  const ys = cs.map((c) => sse + sxx * (c - ch) ** 2);
                  return (
                    <g key={i}>
                      <path d={linePath(cs, ys, sxCc, syCc)} fill="none" stroke={RUN_COLORS[i % 5]} strokeWidth={1.6} opacity={0.8} />
                      <circle cx={sxCc(cs[0])} cy={syCc(ys[0])} r={4} fill="var(--viz-surface)" stroke={RUN_COLORS[i % 5]} strokeWidth={2} />
                    </g>
                  );
                })}
                <circle cx={sxCc(ch)} cy={syCc(sse)} r={6} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.6} />
                <SvgText x={sxCc(ch) + 9} y={syCc(sse) - 8} color="var(--viz-2)" size={11.5}>
                  ĉ = {num(ch, 2)}
                </SvgText>
              </Frame>
            )}
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={
                mode === 'ab'
                  ? [
                      { label: en ? 'ridge $ab = \\hat c$ (all with the same minimum SSE)' : 'cresta $ab = \\hat c$ (todos con la misma SSE mínima)', color: 'var(--viz-2)', kind: 'line' },
                      { label: en ? 'start (hollow) and end (filled) of each descent' : 'inicio (hueco) y final (lleno) de cada descenso', color: 'var(--viz-1)', kind: 'dot' },
                    ]
                  : [
                      { label: '$\\mathrm{SSE}(c)$', color: 'var(--viz-1)', kind: 'line' },
                      { label: '$\\hat c \\pm 1.96\\,\\mathrm{SE}$', color: 'var(--viz-2)', kind: 'area' },
                    ]
              }
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Where each descent ends' : 'Dónde acaba cada descenso'} />
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
              <thead>
                <tr style={{ color: 'var(--ink-2)', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', padding: '0.2rem 0.3rem' }}>{en ? 'start' : 'inicio'}</th>
                  <th style={{ padding: '0.2rem 0.3rem', opacity: mode === 'c' ? 0.45 : 1 }}>a final</th>
                  <th style={{ padding: '0.2rem 0.3rem', opacity: mode === 'c' ? 0.45 : 1 }}>b final</th>
                  <th style={{ padding: '0.2rem 0.3rem', color: 'var(--viz-2)' }}>c = ab</th>
                  <th style={{ padding: '0.2rem 0.3rem' }}>SSE</th>
                </tr>
              </thead>
              <tbody>
                {paths.map((p, i) => {
                  const a = p.pa[STEPS];
                  const b = p.pb[STEPS];
                  return (
                    <tr key={i} style={{ textAlign: 'right', borderTop: '1px solid var(--viz-grid)' }}>
                      <td style={{ textAlign: 'left', padding: '0.2rem 0.3rem', color: RUN_COLORS[i % 5], fontWeight: 600 }}>
                        {mode === 'ab' ? `(${num(runs[i].a0, 1)}, ${num(runs[i].b0, 1)})` : `c = ${num(runs[i].a0 * runs[i].b0, 2)}`}
                      </td>
                      <td style={{ padding: '0.2rem 0.3rem', opacity: mode === 'c' ? 0.45 : 1 }}>{num(a, 3)}</td>
                      <td style={{ padding: '0.2rem 0.3rem', opacity: mode === 'c' ? 0.45 : 1 }}>{num(b, 3)}</td>
                      <td style={{ padding: '0.2rem 0.3rem', fontWeight: 600 }}>{num(a * b, 3)}</td>
                      <td style={{ padding: '0.2rem 0.3rem' }}>{num(sseAt(a, b), 3)}</td>
                    </tr>
                  );
                })}
                {!paths.length && (
                  <tr>
                    <td colSpan={5} style={{ padding: '0.5rem 0.3rem', color: 'var(--ink-3)' }}>
                      {en ? 'Click the plane to start a descent.' : 'Pincha en el plano para lanzar un descenso.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: '0.5rem', lineHeight: 1.5 }}>
            <RichText
              text={
                mode === 'ab'
                  ? (en ? 'The optimizer returns a different pair $(a, b)$ on each run but always the same product. Columns $a$ and $b$ do not estimate anything: they depend on the starting point.' : 'El optimizador devuelve una pareja $(a, b)$ distinta en cada ejecución, pero siempre el mismo producto. Las columnas $a$ y $b$ no son estimaciones de nada: dependen del punto de partida.')
                  : (en ? 'With $c$ as parameter, all descents end at the same value and SSE curvature is positive: $c$ is identifiable and has a standard error.' : 'Con $c$ como parámetro, todos los descensos terminan en el mismo número, y la curvatura de la SSE es positiva: $c$ está identificado y tiene un error estándar.')
              }
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
