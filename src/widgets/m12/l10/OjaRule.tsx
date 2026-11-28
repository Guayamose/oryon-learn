import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, Callout, RichText, Plot, PointMark, Arrow, Curve, InfiniteLine, useAnimationFrame, rng } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { fx, num, panelTitle, useNarrow } from './lib';

/*
  Interactivo 4 de m12-l10: la regla de Oja.
  Modelo explícito: x_t ~ N(0, C) iid con C = R(30°) diag(λ1, λ2) R(30°)ᵀ, λ1 = 2, λ2 = 2/cociente (3000 muestras de rng(5), las mismas para cualquier ajuste).
  Oja:   w ← w + η y (x − y w),  y = wᵀx,  con w0 = 0.5 (cos 150°, sin 150°)  (a unos 120° de la dirección principal).
  Hebb:  w ← w + η y x  (sin normalizar). Es lineal en w: se simula como w = e^{s} u con u unitario, para no desbordar el doble.
  Referencia teórica (ecuación diferencial media, dw/dt = Cw − (wᵀCw)w, con t = η·k): tan∠(w, v1) = tan∠(w0, v1) · exp(−(λ1 − λ2) η k).
  Se calcula en vivo con los datos; no hay ningún número elegido.
*/

const T = 3000;
const PHI = (30 * Math.PI) / 180;
const V1 = [Math.cos(PHI), Math.sin(PHI)];
const V2 = [-Math.sin(PHI), Math.cos(PHI)];
const LAM1 = 2;
const Z = (() => {
  const g = rng(5);
  return Array.from({ length: T }, () => [g.normal(), g.normal()] as [number, number]);
})();

interface Traj {
  wx: number[];
  wy: number[];
  logn: number[];
  logtan: number[];
}

function simulate(lam2: number, eta: number, hebb: boolean): Traj {
  const s1 = Math.sqrt(LAM1);
  const s2 = Math.sqrt(lam2);
  const a0 = (150 * Math.PI) / 180;
  let w: [number, number] = [0.5 * Math.cos(a0), 0.5 * Math.sin(a0)];
  let logs = Math.log(0.5);
  let u: [number, number] = [Math.cos(a0), Math.sin(a0)];
  let dead = false;
  const wx: number[] = [];
  const wy: number[] = [];
  const logn: number[] = [];
  const logtan: number[] = [];
  const rec = (dir: [number, number], ln: number, vec: [number, number]) => {
    const n = Math.hypot(dir[0], dir[1]);
    const a = Math.abs(dir[0] * V1[0] + dir[1] * V1[1]) / n;
    const b = Math.abs(dir[0] * V2[0] + dir[1] * V2[1]) / n;
    wx.push(vec[0]);
    wy.push(vec[1]);
    logn.push(ln / Math.LN10);
    logtan.push(Math.log10(Math.max(b / Math.max(a, 1e-300), 1e-12)));
  };
  rec(hebb ? u : w, hebb ? logs : Math.log(0.5), hebb ? [u[0], u[1]] : w);
  for (let t = 0; t < T; t++) {
    const [zx, zy] = Z[t];
    const px = s1 * zx;
    const py = s2 * zy;
    const x: [number, number] = [V1[0] * px + V2[0] * py, V1[1] * px + V2[1] * py];
    if (hebb) {
      const y = u[0] * x[0] + u[1] * x[1];
      const nu: [number, number] = [u[0] + eta * y * x[0], u[1] + eta * y * x[1]];
      const n = Math.hypot(nu[0], nu[1]);
      u = [nu[0] / n, nu[1] / n];
      logs += Math.log(n);
      rec(u, logs, u);
    } else {
      if (!dead) {
        const y = w[0] * x[0] + w[1] * x[1];
        w = [w[0] + eta * y * (x[0] - y * w[0]), w[1] + eta * y * (x[1] - y * w[1])];
        if (!Number.isFinite(w[0]) || !Number.isFinite(w[1]) || Math.hypot(w[0], w[1]) > 1e9) dead = true;
      }
      if (dead) {
        wx.push(NaN);
        wy.push(NaN);
        logn.push(NaN);
        logtan.push(NaN);
      } else rec(w, Math.log(Math.hypot(w[0], w[1])), w);
    }
  }
  return { wx, wy, logn, logtan };
}

const XS = Z.map(([zx, zy]) => (lam2: number) => {
  const px = Math.sqrt(LAM1) * zx;
  const py = Math.sqrt(lam2) * zy;
  return [V1[0] * px + V2[0] * py, V1[1] * px + V2[1] * py] as [number, number];
});

export default function OjaRule({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ratio, setRatio] = useState(2);
  const [etaExp, setEtaExp] = useState(-1.7);
  const [hebb, setHebb] = useState(false);
  const [t, setT] = useState(1200);
  const [playing, setPlaying] = useState(false);
  const acc = useRef(1200);
  const narrow = useNarrow();

  const lam2 = LAM1 / ratio;
  const eta = 10 ** etaExp;
  const tr = useMemo(() => simulate(lam2, eta, hebb), [lam2, eta, hebb]);

  useAnimationFrame((_, dt) => {
    acc.current = Math.min(T, acc.current + 500 * dt);
    const nt = Math.floor(acc.current);
    setT(nt);
    if (nt >= T) setPlaying(false);
  }, playing);

  const ti = Math.min(T, Math.max(0, t));
  const w: [number, number] = [tr.wx[ti], tr.wy[ti]];
  const alive = Number.isFinite(w[0]);
  const rate = eta * (LAM1 - lam2);
  const logtan0 = tr.logtan[0];
  const theory = [0, T].map((k) => [k, logtan0 - (rate * k) / Math.LN10] as [number, number]);
  const idxs = useMemo(() => Array.from({ length: 301 }, (_, i) => Math.round((i * T) / 300)), []);
  const errPts = idxs.filter((i) => i <= ti).map((i) => [i, tr.logtan[i]] as [number, number]);
  const normPts = idxs.filter((i) => i <= ti).map((i) => [i, tr.logn[i]] as [number, number]);
  const trail = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= ti; i += Math.max(1, Math.floor(T / 400))) if (Number.isFinite(tr.wx[i])) pts.push([Math.round(tr.wx[i] * 1000) / 1000, Math.round(tr.wy[i] * 1000) / 1000]);
    return pts;
  }, [tr, ti]);
  const recent = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = Math.max(0, ti - 60); i < ti; i++) {
      const p = XS[i](lam2);
      out.push([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
    }
    return out;
  }, [ti, lam2]);

  const logNormNow = tr.logn[ti];
  const angNow = alive ? (Math.atan(10 ** tr.logtan[ti]) * 180) / Math.PI : NaN;
  const sat = tr.logtan.slice(Math.floor(T * 0.8)).filter(Number.isFinite);
  // Suelo medido: raíz de la media de tan² en el último 20 %. Suelo predicho por la linealización: √(η λ1 λ2 / (2 (λ1 − λ2))).
  const rmsTan = sat.length >= Math.floor(T * 0.2) ? Math.sqrt(sat.reduce((s, v) => s + 10 ** (2 * v), 0) / sat.length) : NaN;
  const floor = Number.isFinite(rmsTan) ? Math.log10(rmsTan) : NaN;
  const floorTheory = Math.sqrt((eta * LAM1 * lam2) / (2 * (LAM1 - lam2)));
  const logFloorTh = Math.log10(floorTheory);
  const c1 = useChart([0, T], [-4, 0.8], 170, { l: 40, r: 10, t: 8, b: 28 });
  const c2 = useChart([0, T], hebb ? [0, Math.max(5, Math.ceil(Math.max(...tr.logn.filter(Number.isFinite)) + 0.5))] : [-2, 2], 150, { l: 40, r: 10, t: 8, b: 28 });

  return (
    <Widget
      onReset={() => {
        setRatio(2);
        setEtaExp(-1.7);
        setHebb(false);
        setT(1200);
        acc.current = 1200;
        setPlaying(false);
      }}
      hint={en ? "Press Play: data arrive one at a time. Try a ratio near 1, a large learning rate, and finally the Hebb switch." : "Pulsa Reproducir: los datos llegan de uno en uno. Prueba un cociente cercano a 1, una tasa grande y, por último, el interruptor de Hebb."}
      controls={
        <>
          <Button
            variant="primary"
            onClick={() => {
              if (!playing) {
                acc.current = ti >= T ? 0 : ti;
                setT(Math.floor(acc.current));
              }
              setPlaying((p) => !p);
            }}
          >
            {playing ? (en ? 'Pause' : 'Pausa') : ti >= T ? (en ? 'Replay' : 'Repetir') : (en ? 'Play' : 'Reproducir')}
          </Button>
          <Slider label={en ? "Samples seen $t$" : "Muestras vistas $t$"} value={ti} min={0} max={T} step={1} onChange={(v) => { setPlaying(false); acc.current = v; setT(v); }} format={(v) => String(v)} />
          <Slider label={en ? "Ratio $\\lambda_1/\\lambda_2$" : "Cociente $\\lambda_1/\\lambda_2$"} value={ratio} min={1.05} max={10} step={0.05} onChange={setRatio} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Slider label={en ? "Learning rate $\\eta$" : "Tasa de aprendizaje $\\eta$"} value={etaExp} min={-3} max={-0.5} step={0.05} onChange={setEtaExp} format={(v) => num(10 ** v, 4)} color="var(--viz-2)" />
          <Toggle label={en ? "Unnormalized Hebb rule" : "Regla de Hebb sin normalizar"} checked={hebb} onChange={setHebb} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lVert \mathbf{w} \rVert$" value={Number.isFinite(logNormNow) ? (hebb ? `10^${num(logNormNow, 1)}` : fx(10 ** logNormNow, 3)) : (en ? 'diverges' : 'diverge')} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Angle to $\\mathbf{v}_1$" : "Ángulo con $\\mathbf{v}_1$"} value={alive ? `${num(angNow, 2)}°` : (en ? 'diverges' : 'diverge')} />
          <Readout label={en ? "Theoretical rate $\\eta(\\lambda_1 - \\lambda_2)$ per sample" : "Tasa teórica $\\eta(\\lambda_1 - \\lambda_2)$ por muestra"} value={num(rate, 4)} />
          <Readout label={en ? "Samples to divide $\\tan\\angle$ by 10" : "Muestras para dividir $\\tan\\angle$ entre 10"} value={rate > 0 ? String(Math.round(Math.LN10 / rate)) : (en ? 'n/a' : 'n/d')} />
          <Callout tone={hebb ? 'warn' : Number.isFinite(floor) && floor > -1.5 ? 'warn' : 'info'}>
            <RichText
              text={
                hebb
                  ? (en ? 'Without the $-y^2\\mathbf{w}$ term the norm grows approximately as $(1 + \\eta\\lambda_1)^t$ and never stabilizes. The plotted direction of $\\mathbf{w}$ does converge to $\\mathbf{v}_1$.' : 'Sin el término $-y^2\\mathbf{w}$, la norma crece aproximadamente como $(1 + \\eta\\lambda_1)^t$ y nunca se estabiliza. La dibujada es la dirección de $\\mathbf{w}$, que sí converge a $\\mathbf{v}_1$.')
                  : Number.isFinite(floor)
                    ? (en ? `With constant $\\eta$, error stays above a floor. Measured (root mean of $\\tan^2\\angle$ over the last 600 samples): ${num(rmsTan, 3)}. Predicted by linearization, $\\sqrt{\\eta\\lambda_1\\lambda_2/(2(\\lambda_1 - \\lambda_2))}$: ${num(floorTheory, 3)} (purple line). It applies for a small floor; with a small gap or large $\\eta$ it no longer holds.` : `Con $\\eta$ constante el error no baja de un suelo. Medido (raíz de la media de $\\tan^2\\angle$ en las últimas 600 muestras): ${num(rmsTan, 3)}. Predicho por la linealización, $\\sqrt{\\eta\\lambda_1\\lambda_2/(2(\\lambda_1 - \\lambda_2))}$: ${num(floorTheory, 3)} (línea violeta). Vale si el suelo es pequeño; con un hueco pequeño o $\\eta$ grande deja de valer.`)
                    : (en ? 'The learning rate is so large that the iterate overflows: the rule is no longer stable.' : 'La tasa es tan grande que el iterado se desborda: la regla ya no es estable.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-2.2, 2.2]} y={[-2.2, 2.2]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Weight plane with principal direction, vector w and its trajectory" : "Plano de pesos con la dirección principal, el vector w y su trayectoria"}>
            <Curve points={Array.from({ length: 73 }, (_, i) => [Math.round(Math.cos((i * Math.PI) / 36) * 1000) / 1000, Math.round(Math.sin((i * Math.PI) / 36) * 1000) / 1000] as [number, number])} color="var(--ink-3)" width={1.2} dashed />
            <InfiniteLine point={[0, 0]} direction={[V1[0], V1[1]]} color="var(--ink-2)" width={1.6} dashed />
            {recent.map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-1)" r={2.6} />
            ))}
            {trail.length > 1 && <Curve points={trail} color="var(--viz-3)" width={1.8} />}
            {alive && <Arrow to={[Math.round(w[0] * 1000) / 1000, Math.round(w[1] * 1000) / 1000]} color="var(--viz-2)" width={3} />}
          </Plot>
          <Legend
            items={[
              { label: (en ? '$\\mathbf{v}_1$ (principal direction)' : '$\\mathbf{v}_1$ (dirección principal)'), color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? 'last 60 samples' : 'últimas 60 muestras'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? '$\\mathbf{w}$ trajectory' : 'trayectoria de $\\mathbf{w}$'), color: 'var(--viz-3)' },
              { label: (en ? '$\\mathbf{w}$ now' : '$\\mathbf{w}$ ahora'), color: 'var(--viz-2)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Angular error $\\log_{10}\\tan\\angle(\\mathbf{w}, \\mathbf{v}_1)$ versus samples seen" : "Error angular $\\log_{10}\\tan\\angle(\\mathbf{w}, \\mathbf{v}_1)$ frente a las muestras vistas"} />
          </div>
          <ChartFrame c={c1} xLabel={en ? "samples t" : "muestras t"} xTicks={[0, 1000, 2000, 3000]} ariaLabel={en ? "Angular error of the rule versus number of samples" : "Error angular de la regla frente al número de muestras"}>
            <path d={pathOf(theory, c1.sx, c1.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
            {!hebb && logFloorTh > -4 && logFloorTh < 0.8 && (
              <line x1={c1.sx(0)} x2={c1.sx(T)} y1={c1.sy(logFloorTh)} y2={c1.sy(logFloorTh)} stroke="var(--viz-7)" strokeWidth={1.8} strokeDasharray="2 3" />
            )}
            <path d={pathOf(errPts, c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <line x1={c1.sx(ti)} x2={c1.sx(ti)} y1={c1.sy(-4)} y2={c1.sy(0.8)} stroke="var(--viz-2)" strokeWidth={1.2} strokeDasharray="5 4" />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'learning rule' : 'regla de aprendizaje'), color: 'var(--viz-1)' },
              { label: (en ? 'mean equation: $\\tan\\angle_0\\,e^{-\\eta(\\lambda_1 - \\lambda_2)t}$' : 'ecuación media: $\\tan\\angle_0\\,e^{-\\eta(\\lambda_1 - \\lambda_2)t}$'), color: 'var(--ink-2)', kind: 'dash' },
              ...(hebb ? [] : [{ label: (en ? 'predicted noise floor' : 'suelo de ruido predicho'), color: 'var(--viz-7)', kind: 'dash' as const }]),
            ]}
          />
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={hebb ? (en ? 'Norm of $\\mathbf{w}$: $\\log_{10}\\lVert\\mathbf{w}\\rVert$' : 'Norma de $\\mathbf{w}$: $\\log_{10}\\lVert\\mathbf{w}\\rVert$') : (en ? 'Norm of $\\mathbf{w}$: $\\log_{10}\\lVert\\mathbf{w}\\rVert$ (0 means norm 1)' : 'Norma de $\\mathbf{w}$: $\\log_{10}\\lVert\\mathbf{w}\\rVert$ (0 es norma 1)')} />
          </div>
          <ChartFrame c={c2} xLabel={en ? "samples t" : "muestras t"} xTicks={[0, 1000, 2000, 3000]} ariaLabel={en ? "Weight-vector norm versus number of samples" : "Norma del vector de pesos frente al número de muestras"}>
            {!hebb && <line x1={c2.sx(0)} x2={c2.sx(T)} y1={c2.sy(0)} y2={c2.sy(0)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="5 4" />}
            <path d={pathOf(normPts, c2.sx, c2.sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            <line x1={c2.sx(ti)} x2={c2.sx(ti)} y1={c2.sy(c2.yd[0])} y2={c2.sy(c2.yd[1])} stroke="var(--viz-2)" strokeWidth={1.2} strokeDasharray="5 4" />
          </ChartFrame>
        </div>
      </div>
    </Widget>
  );
}
