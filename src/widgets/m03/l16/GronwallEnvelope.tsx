import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  Select,
  Slider,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  LiveTex,
  LineChart,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4Step, num, tn, sci } from './lib';

/*
  Interactivo 4 de m03-l16: la envolvente de Grönwall.
  Pregunta: ¿cuánto pueden separarse dos soluciones con datos iniciales parecidos, y cuánto se separan de verdad?
  Dos soluciones x₁ (desde x₀) y x₂ (desde x₀ + Δ₀) de x' = f(x). Con L el máximo de |f'| en la región que visitan,
  Grönwall da |x₂(t) − x₁(t)| ≤ Δ₀ e^{Lt}. La gráfica logarítmica compara la separación real con esa envolvente: casi
  coinciden para x' = x, y para la logística cerca de su equilibrio estable la envolvente crece mientras la separación
  se desploma. La cota afinada Δ₀ exp(∫ máx f' ds), con el máximo de f' con signo entre las dos soluciones, también es
  rigurosa y sí la sigue (para Δ₀ pequeño se reduce a la ecuación variacional de la lección 20).
*/

type Key = 'lin' | 'logistic' | 'decay' | 'bistable';

interface Sys {
  label: string;
  tex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  x0: number;
  T: number;
  note: string;
}

const SYS: Record<Key, Sys> = {
  lin: { label: "x' = x", tex: "x' = x", f: (x) => x, df: () => 1, x0: 0.3, T: 4, note: "Aquí $f' \\equiv 1$: la envolvente es exacta, la separación vale justo $\\Delta_0 e^{t}$. Grönwall no se puede mejorar sin saber más del campo.", },
  logistic: {
    label: "x' = x(1 − x)",
    tex: "x' = x(1 - x)",
    f: (x) => x * (1 - x),
    df: (x) => 1 - 2 * x,
    x0: 0.15,
    T: 8,
    note: 'Cerca de $x = 1$ el campo contrae ($f\' = -1$), pero $L$ es el máximo de $\\lvert f\'\\rvert$ en toda la región visitada: la envolvente crece y la separación real se desploma.',
  },
  decay: { label: "x' = −x", tex: "x' = -x", f: (x) => -x, df: () => -1, x0: 0.8, T: 5, note: 'Contracción pura: la separación es $\\Delta_0 e^{-t}$ y la envolvente $\\Delta_0 e^{t}$. La cota con $L = \\lvert f\'\\rvert$ ignora el signo.' },
  bistable: {
    label: "x' = x − x³",
    tex: "x' = x - x^3",
    f: (x) => x - x * x * x,
    df: (x) => 1 - 3 * x * x,
    x0: 0.05,
    T: 8,
    note: 'Cerca del $0$ las soluciones se separan como $e^{t}$ y después, al acercarse a $\\pm 1$, se juntan: la envolvente ($L = 2$, el máximo de $\\lvert 1 - 3x^2\\rvert$ en $x = \\pm 1$) es pesimista.',
  },
};

const N = 480;

export default function GronwallEnvelope() {
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('logistic');
  const [x0, setX0] = useState(SYS.logistic.x0);
  const [e0, setE0] = useState(-1.7);
  const [T, setT] = useState(SYS.logistic.T);
  const [refined, setRefined] = useState(true);
  const S = SYS[key];
  const d0 = 10 ** e0;

  const data = useMemo(() => {
    const dt = T / N;
    const f = (_t: number, x: number) => S.f(x);
    const x1: number[] = [x0];
    const x2: number[] = [x0 + d0];
    for (let i = 0; i < N; i++) {
      x1.push(rk4Step(f, 0, x1[i], dt));
      x2.push(rk4Step(f, 0, x2[i], dt));
    }
    // L: máximo de |f'| en la región que visitan (se muestrea entre las dos soluciones)
    let L = 0;
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= 4; j++) {
        const x = x1[i] + ((x2[i] - x1[i]) * j) / 4;
        L = Math.max(L, Math.abs(S.df(x)));
      }
    }
    const t = (i: number) => (T * i) / N;
    const sep = x1.map((v, i) => Math.abs(x2[i] - v));
    const env = x1.map((_, i) => d0 * Math.exp(L * t(i)));
    // cota afinada: Δ₀ exp(∫ m(s) ds), con m el máximo de f' (con signo) en el segmento entre x₁ y x₂.
    // Es rigurosa en dimensión 1: Δ' = f'(ξ)Δ con ξ entre las dos soluciones (valor medio).
    // f' es constante, afín o cóncava con vértice en 0 en los cuatro sistemas: su máximo está en un extremo o en 0.
    const mSeg = (a: number, b: number) => {
      let m = Math.max(S.df(a), S.df(b));
      if (Math.min(a, b) < 0 && Math.max(a, b) > 0) m = Math.max(m, S.df(0));
      return m;
    };
    const refinedB: number[] = [d0];
    let acc = 0;
    for (let i = 1; i <= N; i++) {
      acc += 0.5 * (mSeg(x1[i - 1], x2[i - 1]) + mSeg(x1[i], x2[i])) * dt;
      refinedB.push(d0 * Math.exp(acc));
    }
    // máximo de sep/envolvente: vale 1 en t = 0 y Grönwall dice que nunca lo supera
    let worst = 0;
    let worstT = 0;
    for (let i = 0; i <= N; i++) {
      const r = sep[i] / env[i];
      if (r > worst + 1e-9) {
        worst = r;
        worstT = t(i);
      }
    }
    return { x1, x2, sep, env, refinedB, L, worst, worstT, t };
  }, [S, x0, d0, T]);

  const line = (v: number[]): Vec2[] => {
    const out: Vec2[] = [];
    for (let i = 0; i <= N; i += 4) out.push([data.t(i), v[i]]);
    return out;
  };
  const pts = (v: number[]): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i <= N; i += 4) {
      if (!(v[i] > 1e-14)) continue;
      out.push([data.t(i), v[i]]);
    }
    return out;
  };

  const lo = Math.min(...data.sep.filter((v) => v > 1e-14), d0) * 0.5;
  const hi = Math.max(...data.env) * 2;
  const yLo = 10 ** Math.floor(Math.log10(Math.max(lo, 1e-12)));
  const yHi = 10 ** Math.ceil(Math.log10(Math.min(hi, 1e9)));
  const xs = [...data.x1, ...data.x2];
  const pad = 0.12 * (Math.max(...xs) - Math.min(...xs) + 0.2);
  const yd: [number, number] = [Math.min(...xs) - pad, Math.max(...xs) + pad];

  const band: Vec2[] = [...data.x1.map((v, i) => [data.t(i), v] as Vec2), ...data.x2.map((v, i) => [data.t(i), v] as Vec2).reverse()];

  const choose = (k: Key) => {
    setKey(k);
    setX0(SYS[k].x0);
    setT(SYS[k].T);
  };

  const iEnd = N;
  const ratio = data.env[iEnd] / Math.max(data.sep[iEnd], 1e-300);

  return (
    <Widget
      layout="side"
      onReset={() => {
        setKey('logistic');
        setX0(SYS.logistic.x0);
        setE0(-1.7);
        setT(SYS.logistic.T);
        setRefined(true);
      }}
      hint="Cambia de sistema y de separación inicial. La separación real (magenta) nunca cruza la envolvente de Grönwall (discontinua)."
      controls={
        <>
          <Select
            label="Sistema"
            value={key}
            options={(Object.keys(SYS) as Key[]).map((k) => ({ value: k, label: SYS[k].label }))}
            onChange={choose}
          />
          <Slider label="Condición inicial $x_0$" value={x0} min={key === 'logistic' ? 0 : -1.2} max={1.4} step={0.01} onChange={setX0} format={(v) => num(v, 2)} color={ROLE.u} />
          <Slider label="Separación inicial, $\log_{10}\Delta_0$" value={e0} min={-4} max={-0.5} step={0.1} onChange={setE0} format={(v) => num(v, 1)} color={ROLE.e1} />
          <Slider label="Horizonte $T$" value={T} min={1} max={10} step={0.5} onChange={setT} format={(v) => num(v, 1)} />
          <Toggle label="Cota afinada $\Delta_0 e^{\int \max f'}$" checked={refined} onChange={setRefined} />
          <LiveTex tex={S.tex} />
        </>
      }
      readouts={
        <>
          <Readout label="$L = \max\lvert f'\rvert$ en la región" value={num(data.L, 2)} />
          <Readout label="Separación en $T$" value={sci(data.sep[iEnd], 2)} emphasis />
          <Readout label="Envolvente $\Delta_0 e^{LT}$" value={sci(data.env[iEnd], 2)} />
          <Readout label="Envolvente / separación" value={Number.isFinite(ratio) ? (ratio > 1e4 ? sci(ratio, 1) : num(ratio, 1)) : '∞'} />
          <Readout label="Máx. sep / envolvente (siempre $\le 1$)" value={`${num(data.worst, 3)} en t = ${num(data.worstT, 2)}`} />
          <Callout tone="info">
            <RichText text={S.note} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, T]} y={yd} equal={false} aspect={narrow ? 0.8 : 0.9} grid={false} xLabel="t" yLabel="x" margin={{ left: 32, bottom: 26, top: 10, right: 12 }} ariaLabel="Dos soluciones con datos iniciales cercanos">
            <Polygon points={band} fill={ROLE.e1} fillOpacity={0.2} />
            <Curve points={line(data.x1)} color={ROLE.u} width={2.6} />
            <Curve points={line(data.x2)} color={ROLE.e1} width={2.6} />
          </Plot>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', lineHeight: 1.4 }}>
            <RichText text={String.raw`Soluciones desde $x_0 = ${tn(x0)}$ y $x_0 + \Delta_0$, con $\Delta_0 = 10^{${tn(e0, 1)}}$.`} />
          </p>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 240 : 290}
            series={[
              { name: 'separación $\\lvert x_2 - x_1\\rvert$', points: pts(data.sep), color: ROLE.w },
              { name: 'envolvente $\\Delta_0 e^{Lt}$', points: pts(data.env), color: ROLE.truth, dashed: true },
              ...(refined ? [{ name: 'cota afinada', points: pts(data.refinedB), color: ROLE.e2 }] : []),
            ]}
            x={{ label: 't', domain: [0, T] }}
            y={{ label: 'distancia', log: true, domain: [yLo, yHi] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$x_1(t)$', color: ROLE.u, kind: 'line' },
            { label: '$x_2(t)$', color: ROLE.e1, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
