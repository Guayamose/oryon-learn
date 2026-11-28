import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, scaleOf, linearTicks, panelTitle, normPdf, expit, majorityError } from './lib';

/*
  Interactivo 6 de m11-l10: dónde cae el 1-NN dentro de la banda de Cover y Hart.
  Pregunta: ¿cuándo se alcanza cada extremo de R* ≤ R_1NN ≤ 2R*(1 − R*)?
  Todo es exacto (integración numérica de fórmulas cerradas, sin simulación). Para cada familia de problemas binarios
  se calcula r(x) = min(η, 1 − η), R* = E[r(X)], el error asintótico del 1-NN E[2η(1 − η)] y el de k-NN con k = 3, 5
  fijo, E[η P(Bin(k, η) < k/2) + (1 − η) P(Bin(k, η) > k/2)].
  Familias: (1) dos gaussianas N(±a, 1) en la recta con priors 1/2 (η(x) = σ(2ax)); (2) η constante = p (la X no
  informa); (3) r ∈ {0, 1/2}: una fracción q del espacio es puro ruido (η = 1/2) y en el resto η ∈ {0, 1}; (4) X ~ U[0, 1] y
  η(x) = 1/2 + s(x − 1/2). Panel izquierdo: el plano (R*, error) con la banda; panel derecho: densidad de los
  integrandos r(x)p(x) y 2η(1 − η)p(x), cuya diferencia de áreas es el exceso del 1-NN sobre Bayes.
*/

type Fam = 'gauss' | 'const' | 'mix' | 'linear';
const GRID = 1601;

interface Prob {
  xs: number[];
  p: number[]; // densidad (o masa) en cada nodo, integrable con pesos dx
  eta: number[];
  dx: number;
  discrete?: boolean;
}

function problem(fam: Fam, t: number): Prob {
  if (fam === 'gauss') {
    const a = t;
    const xs = Array.from({ length: GRID }, (_, i) => -8 + (16 * i) / (GRID - 1));
    const p = xs.map((x) => 0.5 * normPdf(x - a) + 0.5 * normPdf(x + a));
    const eta = xs.map((x) => expit(2 * a * x));
    return { xs, p, eta, dx: 16 / (GRID - 1) };
  }
  if (fam === 'linear') {
    const xs = Array.from({ length: GRID }, (_, i) => i / (GRID - 1));
    return { xs, p: xs.map(() => 1), eta: xs.map((x) => 0.5 + t * (x - 0.5)), dx: 1 / (GRID - 1) };
  }
  if (fam === 'const') {
    const xs = Array.from({ length: GRID }, (_, i) => i / (GRID - 1));
    return { xs, p: xs.map(() => 1), eta: xs.map(() => t), dx: 1 / (GRID - 1) };
  }
  // mezcla: X ~ U[0, 1]; η = 1/2 en [0, q), η = 0 en [q, (1 + q)/2), η = 1 en el resto
  const q = t;
  const xs = Array.from({ length: GRID }, (_, i) => i / (GRID - 1));
  return { xs, p: xs.map(() => 1), eta: xs.map((x) => (x < q ? 0.5 : x < (1 + q) / 2 ? 0 : 1)), dx: 1 / (GRID - 1) };
}

function risks(pr: Prob) {
  // regla del trapecio
  let rs = 0;
  let r1 = 0;
  let r3 = 0;
  let r5 = 0;
  const n = pr.xs.length;
  for (let i = 0; i < n; i++) {
    const wq = (i === 0 || i === n - 1 ? 0.5 : 1) * pr.dx * pr.p[i];
    const e = pr.eta[i];
    rs += wq * Math.min(e, 1 - e);
    r1 += wq * 2 * e * (1 - e);
    r3 += wq * majorityError(e, 3);
    r5 += wq * majorityError(e, 5);
  }
  return { rs, r1, r3, r5 };
}

const FAM_INFO: Record<Fam, { label: string; param: string; min: number; max: number; step: number; init: number; fmt: (v: number) => string }> = {
  gauss: { label: 'Gaussianas', param: 'Separación $a$ (medias $\\pm a$)', min: 0, max: 3, step: 0.01, init: 1, fmt: (v) => num(v, 2) },
  const: { label: '$\\eta$ constante', param: 'Valor $p$ de $\\eta$', min: 0, max: 0.5, step: 0.005, init: 0.2, fmt: (v) => num(v, 3) },
  mix: { label: '$r \\in \\{0, \\tfrac12\\}$', param: 'Fracción de ruido puro $q$', min: 0, max: 1, step: 0.01, init: 0.5, fmt: (v) => num(v, 2) },
  linear: { label: '$\\eta$ lineal', param: 'Pendiente $s$', min: 0, max: 1, step: 0.01, init: 1, fmt: (v) => num(v, 2) },
};

export default function CoverHartBand({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [fam, setFam] = useState<Fam>('gauss');
  const [t, setT] = useState(1);
  const info = FAM_INFO[fam];
  const pr = useMemo(() => problem(fam, t), [fam, t]);
  const R = useMemo(() => risks(pr), [pr]);

  // trayectoria completa de la familia en el plano (R*, R_1NN)
  const trace = useMemo(() => {
    const out: [number, number][] = [];
    for (let j = 0; j <= 60; j++) {
      const tt = info.min + ((info.max - info.min) * j) / 60;
      const rr = risks(problem(fam, tt));
      out.push([rr.rs, rr.r1]);
    }
    return out;
  }, [fam]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = Math.max(240, w);
  const side = narrow;
  const W1 = side ? W : Math.round(W * 0.5);
  const W2 = side ? W : W - W1;
  const H = narrow ? 260 : 290;
  const mg = { l: 40, r: 12, t: 14, b: 34 };
  const sx = scaleOf(0, 0.5, mg.l, W1 - mg.r);
  const sy = scaleOf(0, 0.5, H - mg.b, mg.t);
  const band = (() => {
    const up = Array.from({ length: 101 }, (_, i) => {
      const x = (0.5 * i) / 100;
      return `${i ? 'L' : 'M'}${sx(x)},${sy(2 * x * (1 - x))}`;
    }).join('');
    return `${up}L${sx(0.5)},${sy(0.5)}L${sx(0)},${sy(0)}Z`;
  })();
  const tracePath = trace.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a)},${sy(b)}`).join('');

  // panel derecho: integrandos
  const ymax = Math.max(1e-9, ...pr.p.map((pp, i) => 2 * pr.eta[i] * (1 - pr.eta[i]) * pp)) * 1.15;
  const x0 = pr.xs[0];
  const x1 = pr.xs[pr.xs.length - 1];
  const xr: [number, number] = fam === 'gauss' ? [-5, 5] : [x0, x1];
  const sx2 = scaleOf(xr[0], xr[1], mg.l, W2 - mg.r);
  const sy2 = scaleOf(0, ymax, H - mg.b, mg.t);
  const sel = pr.xs.map((x, i) => i).filter((i) => pr.xs[i] >= xr[0] && pr.xs[i] <= xr[1] && i % 4 === 0);
  const curve = (g: (i: number) => number) => sel.map((i, j) => `${j ? 'L' : 'M'}${sx2(pr.xs[i])},${sy2(g(i))}`).join('');
  const area = (g: (i: number) => number) => `${curve(g)}L${sx2(pr.xs[sel[sel.length - 1]])},${sy2(0)}L${sx2(pr.xs[sel[0]])},${sy2(0)}Z`;
  const fBayes = (i: number) => Math.min(pr.eta[i], 1 - pr.eta[i]) * pr.p[i];
  const fNN = (i: number) => 2 * pr.eta[i] * (1 - pr.eta[i]) * pr.p[i];

  const upper = 2 * R.rs * (1 - R.rs);
  const pos = upper - R.rs > 1e-9 ? (R.r1 - R.rs) / (upper - R.rs) : 0;

  const msg = (() => {
    if (fam === 'const') return en ? 'When $\\eta$ is constant, $r(X)$ does not vary and Jensen’s inequality is an equality: 1-NN reaches the upper bound $2R^*(1 - R^*)$.' : 'Si $\\eta$ es constante, $r(X)$ no varía y la desigualdad de Jensen es una igualdad: el 1-NN toca la cota superior $2R^*(1 - R^*)$.';
    if (fam === 'mix') return en ? 'Where $r = 0$ the neighbor is always correct and where $r = 1/2$ no rule beats chance: $2r(1 - r) = r$ in both cases and 1-NN is asymptotically optimal.' : 'Donde $r = 0$ el vecino acierta siempre y donde $r = 1/2$ ninguna regla puede hacer nada mejor que el azar: $2r(1 - r) = r$ en ambos casos y el 1-NN es asintóticamente óptimo.';
    if (fam === 'linear') return en ? `With linear $\\eta$, $R^* = 1/2 - s/4$ and $R_{1\\text{NN}} = 1/2 - s^2/6$: at $s = 1$, these are $1/4$ and $1/3$, below the bound $3/8$.` : `Con $\\eta$ lineal, $R^* = 1/2 - s/4$ y $R_{1\\text{NN}} = 1/2 - s^2/6$: con $s = 1$, $1/4$ y $1/3$, por debajo de la cota $3/8$.`;
    return en ? `1-NN covers ${Math.round(100 * pos)}% of the distance between $R^*$ and the upper bound. Fixed $k = 3$ and $k = 5$ bring asymptotic error closer to $R^*$.` : `El 1-NN cubre el ${Math.round(100 * pos)} % del recorrido entre $R^*$ y la cota superior. $k = 3$ y $k = 5$ fijos acercan el error asintótico a $R^*$.`;
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setFam('gauss');
        setT(1);
      }}
      hint={en ? "Change the family and move its parameter. The lower line is Bayes error; the upper curve is the Cover–Hart bound." : "Cambia de familia y mueve su parámetro. La recta inferior es el error de Bayes; la curva superior, la cota de Cover y Hart."}
      controls={
        <>
          <Segmented
            label={en ? "Problem" : "Problema"}
            value={fam}
            onChange={(f) => {
              setFam(f);
              setT(FAM_INFO[f].init);
            }}
            options={(Object.keys(FAM_INFO) as Fam[]).map((k) => ({ value: k, label: en && k === 'gauss' ? 'Gaussians' : en && k === 'const' ? '$\\eta$ constant' : en && k === 'linear' ? 'linear $\\eta$' : FAM_INFO[k].label }))}
          />
          <Slider label={en ? ({ gauss: 'Separation $a$ (means $\\pm a$)', const: 'Value $p$ of $\\eta$', mix: 'Pure noise fraction $q$', linear: 'Slope $s$' } as Record<Fam, string>)[fam] : info.param} value={t} min={info.min} max={info.max} step={info.step} onChange={setT} format={info.fmt} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Bayes error $R^*$" : "Error de Bayes $R^*$"} value={num(R.rs, 4)} color="var(--ink-2)" />
          <Readout label={en ? "Asymptotic 1-NN $\\E[2\\eta(1-\\eta)]$" : "1-NN asintótico $\\E[2\\eta(1-\\eta)]$"} value={num(R.r1, 4)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Bound $2R^*(1 - R^*)$" : "Cota $2R^*(1 - R^*)$"} value={num(upper, 4)} color="var(--viz-8)" />
          <Readout label={en ? "Asymptotic 3-NN and 5-NN" : "3-NN y 5-NN asintóticos"} value={`${num(R.r3, 4)} ${en ? 'and' : 'y'} ${num(R.r5, 4)}`} color="var(--viz-3)" />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: side ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Asymptotic error versus $R^*$: Cover–Hart band" : "Error asintótico frente a $R^*$: banda de Cover y Hart"} />
          </div>
          <Frame width={W1} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 0.5, 5)} yTicks={linearTicks(0, 0.5, 5)} xLabel={en ? "Bayes error R*" : "error de Bayes R*"} yLabel="error" ariaLabel={en ? "Cover–Hart band" : "Banda de Cover y Hart"}>
            <path d={band} fill="var(--viz-8)" opacity={0.1} />
            <line x1={sx(0)} y1={sy(0)} x2={sx(0.5)} y2={sy(0.5)} stroke="var(--ink-2)" strokeWidth={1.6} />
            <path d={Array.from({ length: 101 }, (_, i) => `${i ? 'L' : 'M'}${sx((0.5 * i) / 100)},${sy(2 * ((0.5 * i) / 100) * (1 - (0.5 * i) / 100))}`).join('')} fill="none" stroke="var(--viz-8)" strokeWidth={1.8} />
            <path d={tracePath} fill="none" stroke="var(--viz-1)" strokeWidth={1.4} strokeDasharray="4 3" opacity={0.8} />
            <line x1={sx(R.rs)} x2={sx(R.rs)} y1={sy(R.rs)} y2={sy(Math.max(R.r1, upper))} stroke="var(--ink-3)" strokeWidth={1} />
            <circle cx={sx(R.rs)} cy={sy(R.r5)} r={4} fill="var(--viz-3)" />
            <circle cx={sx(R.rs)} cy={sy(R.r3)} r={4} fill="var(--viz-3)" opacity={0.7} />
            <circle cx={sx(R.rs)} cy={sy(R.r1)} r={6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
            <SvgText x={sx(0.5) - 4} y={sy(0.5) + 16} anchor="end" color="var(--ink-2)" size={10.5}>
              R*
            </SvgText>
            <SvgText x={sx(0.36)} y={sy(2 * 0.36 * 0.64) - 8} anchor="end" color="var(--viz-8)" size={10.5}>
              2R*(1 − R*)
            </SvgText>
          </Frame>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Integrands: $r(x)p(x)$ (Bayes) and $2\\eta(1-\\eta)p(x)$ (1-NN)" : "Integrandos: $r(x)p(x)$ (Bayes) y $2\\eta(1-\\eta)p(x)$ (1-NN)"} />
          </div>
          <Frame width={W2} height={H} m={mg} sx={sx2} sy={sy2} xTicks={linearTicks(xr[0], xr[1], 4)} yTicks={linearTicks(0, ymax, 3)} xLabel="x" ariaLabel={en ? "Bayes and 1-NN error integrands" : "Integrandos del error de Bayes y del 1-NN"}>
            <path d={area(fNN)} fill="var(--viz-1)" opacity={0.18} />
            <path d={curve(fNN)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            <path d={area(fBayes)} fill="var(--ink-2)" opacity={0.18} />
            <path d={curve(fBayes)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
          </Frame>
        </div>
      </div>
      <Legend
        items={[
          { label: en ? "Bayes error $R^*$ (line) and its integrand" : "error de Bayes $R^*$ (recta) y su integrando", color: 'var(--ink-2)', kind: 'line' },
          { label: en ? "Cover–Hart bound" : "cota de Cover y Hart", color: 'var(--viz-8)', kind: 'line' },
          { label: en ? "asymptotic 1-NN (point) and its integrand" : "1-NN asintótico (punto) y su integrando", color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? "family trajectory" : "recorrido de la familia", color: 'var(--viz-1)', kind: 'dash' },
          { label: en ? "3-NN and 5-NN" : "3-NN y 5-NN", color: 'var(--viz-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}

