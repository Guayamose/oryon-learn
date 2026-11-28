import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText, LineChart, Player, useStepper, useWidth, useNarrow, num } from '@/widgets/kit';
import { COL, sci, CHAIN_N, CHAIN_K, makeChain, runChain, dist2, px, type ChainMethod } from './lib';

/*
  Interactivo 3 de m06-l09: la función que engaña a todo método de primer orden.
  Pregunta: ¿por qué ningún método que combine gradientes puede ir más deprisa que √κ o que 1/k²?
  La cuadrática en cadena de Nesterov (tridiagonal 2, −1, de dimensión 48): como el gradiente en x₀ = 0 solo tiene la
  primera coordenada, y multiplicar por la matriz tridiagonal extiende el soporte una coordenada por paso, el iterado
  k de CUALQUIER método que combine gradientes vive en las k primeras coordenadas. Las barras muestran x* (gris), el
  iterado actual (color) y la zona que aún no se ha podido tocar. Debajo, el error medido de cada método frente al
  suelo que ninguno puede cruzar (en el caso fuertemente convexo, la parte de x* que queda fuera del soporte; en el
  convexo, el valor del mejor iterado con k coordenadas, que es el del gradiente conjugado).
*/

type Kind = 'convex' | 'sc';

const NAMES: Record<ChainMethod, string> = { gd: 'Descenso por gradiente', nag: 'Nesterov', hb: 'Bola pesada (Polyak)', best: 'Gradiente conjugado (mínimo de f con k coordenadas)' };
const SHORT: Record<ChainMethod, string> = { gd: 'GD', nag: 'Nesterov', hb: 'Bola pesada', best: 'Gradiente conjugado' };
const COLORS: Record<ChainMethod, string> = { gd: COL.gd, nag: COL.nag, hb: COL.hb, best: COL.best };

export default function ChainLowerBound({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<ChainMethod, string> = en ? { gd: 'Gradient descent', nag: 'Nesterov', hb: 'Heavy ball (Polyak)', best: 'Conjugate gradient (minimum f with k coordinates)' } : NAMES;
  const short: Record<ChainMethod, string> = en ? { gd: 'GD', nag: 'Nesterov', hb: 'Heavy ball', best: 'Conjugate gradient' } : SHORT;
  const [kind, setKind] = useState<Kind>('sc');
  const [method, setMethod] = useState<ChainMethod>('nag');
  const [logK, setLogK] = useState(1.4);
  const [K0, setK0] = useState(12);
  const K = kind === 'convex' ? K0 : CHAIN_K;
  const stepper = useStepper(K + 1, { interval: 380, startAtEnd: false });
  useEffect(() => stepper.setStep(10), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const narrow = useNarrow();

  const kappa = Math.pow(10, logK);
  const ch = useMemo(() => makeChain(kind, kappa, kind === 'convex' ? 2 * K0 + 1 : CHAIN_N), [kind, kappa, K0]);
  const methods: ChainMethod[] = kind === 'sc' ? ['gd', 'nag', 'hb', 'best'] : ['gd', 'nag', 'best'];
  const runs = useMemo(() => {
    const r: Partial<Record<ChainMethod, number[][]>> = {};
    for (const m of methods) r[m] = runChain(ch, m, K);
    return r as Record<ChainMethod, number[][]>;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, K]);
  const cur: ChainMethod = methods.includes(method) ? method : 'nag';
  const k = stepper.step;
  const xk = runs[cur][k];
  const xs = ch.xstar;
  const R2 = dist2(new Array(ch.n).fill(0), xs);
  const q = (Math.sqrt(kappa) - 1) / (Math.sqrt(kappa) + 1);

  // métricas por método y suelo
  const metric = (x: number[]) => (kind === 'sc' ? dist2(x, xs) / R2 : ch.f(x) - ch.fstar);
  const floorAt = (j: number) => {
    if (kind === 'sc') return xs.slice(j).reduce((s, v) => s + v * v, 0) / R2;
    return (ch.L / 8) * (1 / (j + 1) - 1 / (ch.n + 1));
  };
  const lowerBound = (j: number) => (3 * ch.L * R2) / (32 * (j + 1) ** 2);
  const upperNag = (j: number) => (2 * ch.L * R2) / (j + 1) ** 2;
  const range = Array.from({ length: K + 1 }, (_, i) => i);
  const yTop = kind === 'sc' ? 1.2 : ch.f(new Array(ch.n).fill(0)) - ch.fstar;
  const yLow = kind === 'sc' ? 1e-9 : 1e-3;
  const inDom = (pts: [number, number][]) => pts.filter(([, v]) => v > yLow * 0.9 && v < yTop * 3 && Number.isFinite(v));
  const series = [
    ...methods.map((m) => ({ name: short[m], color: COLORS[m], points: inDom(range.map((j) => [j, metric(runs[m][j])] as [number, number])) })),
    ...(kind === 'sc'
      ? [
          { name: en ? 'floor (no method crosses it)' : 'suelo (nadie lo cruza)', color: 'var(--ink)', points: inDom(range.map((j) => [j, floorAt(j)] as [number, number])), dashed: true },
          { name: 'q²ᵏ', color: 'var(--ink-3)', points: inDom(range.map((j) => [j, q ** (2 * j)] as [number, number])), dashed: true },
        ]
      : [
          { name: en ? 'bound 2LR²/(k+1)²' : 'cota 2LR²/(k+1)²', color: 'var(--ink-3)', points: inDom(range.map((j) => [j, upperNag(j)] as [number, number])), dashed: true },
        ]),
  ];

  // barras
  const W = Math.max(260, width);
  const H = narrow ? 150 : 175;
  const m = { l: 30, r: 8, t: 12, b: 24 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const n = ch.n;
  let ymax = 0;
  let ymin = 0;
  for (let i = 0; i < n; i++) {
    ymax = Math.max(ymax, xs[i], xk[i]);
    ymin = Math.min(ymin, xk[i]);
  }
  ymax = ymax * 1.08 || 1;
  ymin = ymin * 1.15;
  const sy = (v: number) => m.t + ih * (1 - (v - ymin) / (ymax - ymin));
  const bw = iw / n;
  const sxi = (i: number) => m.l + i * bw; // i desde 0
  const yTicks = [0, 0.5, 1].filter((t) => t <= ymax && t >= ymin);

  const measured = metric(xk);
  const floor = floorAt(k);
  const ratio = floor > 0 ? measured / floor : Infinity;

  const statusEn =
    k === 0
      ? { tone: 'info' as const, text: 'At $\\vb{x}_0 = \\vb{0}$ only the first gradient coordinate is nonzero: any method’s first step can move only $x_1$.' }
      : kind === 'convex' && cur === 'best' && ratio < 1.0001
        ? { tone: 'good' as const, text: 'This is the best value possible with $k$ coordinates, achieved by conjugate gradient: no first-order method improves on it.' }
        : kind === 'sc' && ratio < 1.001
          ? { tone: 'good' as const, text: 'This method is close to the floor: its error is almost entirely the part of $\\vb{x}^\\star$ outside the support. No first-order method can go below it.' }
          : kind === 'sc' && cur === 'best'
            ? { tone: 'info' as const, text: 'Conjugate gradient minimizes $f$ with $k$ coordinates, not distance: for $\\|\\vb{x}_k - \\vb{x}^\\star\\|^2$ it remains somewhat above the floor, and heavy ball beats it.' }
            : { tone: 'info' as const, text: `Each step reveals one more coordinate. After $k = ${k}$ steps, coordinates $i > ${k}$ remain zero for any first-order method.` };
  const status =
    k === 0
      ? { tone: 'info' as const, text: 'En $\\vb{x}_0 = \\vb{0}$ el gradiente solo tiene la primera coordenada no nula: el primer paso de cualquier método solo puede mover $x_1$.' }
      : kind === 'convex' && cur === 'best' && ratio < 1.0001
        ? { tone: 'good' as const, text: 'Este es el mejor valor posible con $k$ coordenadas, y es el del gradiente conjugado: ningún método de primer orden lo mejora.' }
        : kind === 'sc' && ratio < 1.001
          ? { tone: 'good' as const, text: 'Este método va pegado al suelo: su error es prácticamente solo la parte de $\\vb{x}^\\star$ que queda fuera del soporte. Ningún método de primer orden puede bajar de ahí.' }
          : kind === 'sc' && cur === 'best'
            ? { tone: 'info' as const, text: 'El gradiente conjugado minimiza $f$ con $k$ coordenadas, no la distancia: en $\\|\\vb{x}_k - \\vb{x}^\\star\\|^2$ queda algo por encima del suelo, y la bola pesada lo supera.' }
            : { tone: 'info' as const, text: `Cada paso descubre una coordenada más. Tras $k = ${k}$ pasos, las coordenadas $i > ${k}$ siguen en cero en cualquier método de primer orden.` };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKind('sc');
        setMethod('nag');
        setLogK(1.4);
        setK0(12);
        stepper.setPlaying(false);
        stepper.setStep(10);
      }}
      hint={en ? "Play and inspect the shaded region: to the right of the vertical line no method has touched those coordinates yet. Change the method and function type." : "Reproduce y fíjate en la zona sombreada: a la derecha de la línea vertical, ningún método ha tocado todavía esas coordenadas. Cambia de método y de tipo de función."}
      controls={
        <>
          <Segmented<Kind>
            label={en ? "Function" : "Función"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'sc', label: en ? 'Strongly convex' : 'Fuertemente convexa' },
              { value: 'convex', label: en ? 'Convex' : 'Convexa' },
            ]}
          />
          <Segmented<ChainMethod>
            label={en ? "Method shown in bars" : "Método en las barras"}
            value={cur}
            onChange={setMethod}
            options={methods.map((mm) => ({ value: mm, label: mm === 'best' ? (en ? 'Conjugate gradient' : 'Grad. conjugado') : mm === 'gd' ? 'GD' : mm === 'nag' ? 'Nesterov' : (en ? 'Heavy ball' : 'Bola pesada') }))}
          />
          {kind === 'convex' && <Slider label={en ? "Horizon $k_0$ (dimension $n = 2k_0 + 1$)" : "Horizonte $k_0$ (dimensión $n = 2k_0 + 1$)"} value={K0} min={4} max={23} step={1} onChange={(v) => setK0(v)} format={(v) => num(v, 0)} />}
          {kind === 'sc' && <Slider label="$\kappa = L/\mu$" value={logK} min={0.6} max={2.3} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />}
          <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$ and reachable coordinates" : "Iteración $k$ y coordenadas alcanzables"} value={`${k} ${en ? 'of' : 'de'} ${n}`} />
          {kind === 'sc' ? (
            <>
              <Readout label={`$\\|\\vb{x}_k - \\vb{x}^\\star\\|^2 / \\|\\vb{x}_0 - \\vb{x}^\\star\\|^2$ (${names[cur].split(' (')[0]})`} value={sci(measured)} color={COLORS[cur]} emphasis />
              <Readout label={en ? "Floor: what remains outside the support" : "Suelo: lo que queda fuera del soporte"} value={sci(floor)} emphasis />
              <Readout label="$q^{2k}$ con $q = (\sqrt\kappa - 1)/(\sqrt\kappa + 1)$" value={sci(q ** (2 * k))} />
            </>
          ) : (
            <>
              <Readout label={`$f(\\vb{x}_k) - f^\\star$ (${names[cur].split(' (')[0]})`} value={sci(measured)} color={COLORS[cur]} emphasis />
              <Readout label={en ? "Best possible: $\\frac{L}{8}\\big(\\frac{1}{k+1} - \\frac{1}{n+1}\\big)$" : "Mejor posible: $\\frac{L}{8}\\big(\\frac{1}{k+1} - \\frac{1}{n+1}\\big)$"} value={sci(floor)} emphasis />
              <Readout label={en ? "At $k = k_0$, bound $3LR^2/(32(k_0+1)^2)$" : "En $k = k_0$, cota $3LR^2/(32(k_0+1)^2)$"} value={sci(lowerBound(K))} />
              <Readout label={en ? "At $k = k_0$, best possible" : "En $k = k_0$, mejor posible"} value={sci(floorAt(K))} />
            </>
          )}
          <Readout label={en ? "Measured error / floor" : "Cociente error medido / suelo"} value={Number.isFinite(ratio) ? num(ratio, 2) : '∞'} />
          <Callout tone={(en ? statusEn : status).tone}>
            <RichText text={(en ? statusEn : status).text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Coordinates of the solution and current iterate for the quadratic chain" : "Coordenadas de la solución y del iterado actual sobre la cuadrática en cadena"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* zona aún no alcanzable */}
          <rect x={px(sxi(k))} y={m.t} width={px(W - m.r - sxi(k))} height={ih} fill="var(--viz-8)" opacity={0.09} />
          <line x1={px(sxi(k))} x2={px(sxi(k))} y1={m.t} y2={m.t + ih} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="5 4" />
          <text x={px(Math.min(W - m.r - 4, sxi(k) + 6))} y={m.t + 11} fontSize={11} fontWeight={600} fill="var(--viz-8)" style={{ fontFamily: 'var(--font-sans)' }}>
            {k < n - 8 ? (en ? 'untouched by any method' : 'sin tocar por ningún método') : ''}
          </text>
          {/* eje y */}
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={px(sy(t))} y2={px(sy(t))} stroke="var(--viz-grid, var(--ink-3))" strokeWidth={1} opacity={0.35} />
              <text x={m.l - 5} y={px(sy(t) + 4)} fontSize={11} textAnchor="end" fill="var(--ink-3)" style={{ fontFamily: 'var(--font-sans)' }}>
                {t}
              </text>
            </g>
          ))}
          {/* x* */}
          {xs.map((v, i) => (
            <rect key={`s${i}`} x={px(sxi(i) + bw * 0.12)} y={px(Math.min(sy(v), sy(0)))} width={px(bw * 0.76)} height={px(Math.abs(sy(v) - sy(0)))} fill="var(--ink-3)" opacity={0.28} />
          ))}
          {/* iterado actual */}
          {xk.map((v, i) =>
            Math.abs(v) > 1e-12 ? (
              <rect key={`x${i}`} x={px(sxi(i) + bw * 0.22)} y={px(Math.min(sy(v), sy(0)))} width={px(bw * 0.56)} height={px(Math.abs(sy(v) - sy(0)))} fill={COLORS[cur]} opacity={0.92} />
            ) : null,
          )}
          <line x1={m.l} x2={W - m.r} y1={px(sy(0))} y2={px(sy(0))} stroke="var(--ink-2)" strokeWidth={1} />
          {Array.from(new Set([1, Math.round(n / 4), Math.round(n / 2), Math.round((3 * n) / 4), n])).map((i) => (
            <text key={i} x={px(sxi(i - 1) + bw / 2)} y={H - 7} fontSize={11} textAnchor="middle" fill="var(--ink-3)" style={{ fontFamily: 'var(--font-sans)' }}>
              {i}
            </text>
          ))}
        </svg>
        <div style={{ margin: '0.15rem 0 0.5rem' }}>
          <Legend
            items={[
              { label: en ? 'solution $\\vb{x}^\\star$, coordinate $i$' : 'solución $\\vb{x}^\\star$, coordenada $i$', color: 'var(--ink-3)', kind: 'area' },
              { label: `${en ? 'iterate' : 'iterado'} $\\vb{x}_k$ (${names[cur].split(' (')[0]})`, color: COLORS[cur], kind: 'area' },
              { label: en ? 'coordinates outside the support' : 'coordenadas fuera del soporte', color: 'var(--viz-8)', kind: 'area' },
            ]}
          />
        </div>
        <LineChart
          height={narrow ? 230 : 260}
          marker={k}
          series={series}
          x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
          y={{ label: kind === 'sc' ? '‖xₖ − x*‖² / ‖x₀ − x*‖² (log)' : 'f(xₖ) − f* (log)', log: true, domain: [yLow, yTop * 1.5] }}
        />
      </div>
    </Widget>
  );
}
