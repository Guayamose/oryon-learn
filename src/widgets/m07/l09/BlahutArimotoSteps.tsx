import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, Draggable, PointMark, Select, Button, Readout, Callout, RichText, LineChart, Player, MatrixInput, useStepper, usePlot, useNarrow, ROLE, type Vec2 } from '@/widgets/kit';
import { H3, bary, capacity, clampSimplex, constrainSimplex, fromBary, mutualInfo, normalize, num, px, runBA, setCell, toDist, type Mat } from './lib';

/*
  Interactivo 2 de m07-l09: Blahut-Arimoto paso a paso.
  Pregunta: ¿cómo sube una distribución de entrada hasta la capacidad, y cómo sabemos cuándo hemos llegado?
  Triángulo: distribuciones de entrada sobre 3 símbolos, con curvas de nivel de I(p) (la «montaña» que se escala).
  Barras: D(W(·|x) ‖ q_k) para cada entrada; el factor 2^{D_x − L} dice cuánto crece o baja cada p(x) en el paso.
  Gráficas: cotas L_k (inferior) y U_k (superior) de C, y la brecha U_k − L_k en escala logarítmica.
*/

const N = 80;
const START = 4;
const COLS = [ROLE.e1, ROLE.e2, ROLE.e3];
const NAMES = ['x₁', 'x₂', 'x₃'];

type Key = 'asim' | 'abandona' | 'borrosa' | 'gemelas' | 'simetrico';
const PRESETS: Record<Key, { label: string; W: Mat }> = {
  asim: {
    label: 'Asimétrico (las tres entradas se usan)',
    W: [
      [0.8, 0.1, 0.1],
      [0.1, 0.6, 0.3],
      [0.05, 0.15, 0.8],
    ],
  },
  abandona: {
    label: 'Una entrada se abandona',
    W: [
      [0.6, 0.3, 0.1],
      [0.5, 0.35, 0.15],
      [0.1, 0.2, 0.7],
    ],
  },
  borrosa: {
    label: 'Una entrada borrosa y casi inútil',
    W: [
      [0.9, 0.1, 0],
      [0.1, 0.9, 0],
      [0.45, 0.45, 0.1],
    ],
  },
  gemelas: {
    label: 'Dos filas iguales',
    W: [
      [0.8, 0.1, 0.1],
      [0.1, 0.8, 0.1],
      [0.1, 0.8, 0.1],
    ],
  },
  simetrico: {
    label: 'Simétrico (un paso basta)',
    W: [
      [0.7, 0.2, 0.1],
      [0.1, 0.7, 0.2],
      [0.2, 0.1, 0.7],
    ],
  },
};
const U3 = [1 / 3, 1 / 3, 1 / 3];

const V1: Vec2 = [0, 0];
const V2: Vec2 = [1, 0];
const V3: Vec2 = [0.5, H3];
const TRI: Vec2[] = [V1, V2, V3];

function TriangleLayer({ f, levels, path, current, star, children }: { f: (x: number, y: number) => number; levels: number[]; path: Vec2[]; current: Vec2 | null; star: Vec2; children?: React.ReactNode }) {
  const { sx, sy } = usePlot();
  const uid = useId().replace(/:/g, '');
  const pts = TRI.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const ramp = useCallback((_l: number, i: number) => `var(--seq-${(i + 1) * 100})`, []);
  const edge = useCallback(() => 'var(--viz-surface)', []);
  return (
    <g>
      <defs>
        <clipPath id={`tri${uid}`}>
          <polygon points={pts} />
        </clipPath>
      </defs>
      <polygon points={pts} fill="var(--viz-surface)" />
      <g clipPath={`url(#tri${uid})`}>
        <Contours f={f} levels={levels} color={edge} width={0.7} resolution={110} fillRamp={ramp} />
      </g>
      <polygon points={pts} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
      {path.length > 1 && <Curve points={path} color="var(--ink)" width={1.75} />}
      {path.slice(0, -1).map((v, i) => (
        <circle key={i} cx={px(sx(v[0]))} cy={px(sy(v[1]))} r={2.6} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1} />
      ))}
      <PointMark at={star} color="var(--ink)" r={8} hollow />
      {current && <PointMark at={current} color="var(--ink)" r={5.5} />}
      {children}
    </g>
  );
}

// barras de D(W(·|x) ‖ q_k)
const BW = 300;
const BH = 184;

export default function BlahutArimotoSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('asim');
  const [W, setW] = useState<Mat>(PRESETS.asim.W);
  const [p0, setP0] = useState<number[]>(U3);
  const stepper = useStepper(N + 1, { interval: 380 });
  const step = stepper.step;
  // estado inicial que ya enseña algo: unos pasos dados
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps

  const p0c = useMemo(() => normalize(p0.map((v) => Math.max(v, 0.01))), [p0]);
  const traj = useMemo(() => runBA(W, p0c, N), [W, p0c]);
  const opt = useMemo(() => capacity(W, 1e-11, 6000), [W]);
  const C = opt.C;
  const cur = traj[step];
  const gap = cur.U - cur.L;
  const hit = traj.findIndex((t) => t.U - t.L < 1e-3);

  const f = useCallback((x: number, y: number) => mutualInfo(clampSimplex(bary(x, y)), W), [W]);
  const levels = useMemo(() => [0.5, 0.7, 0.82, 0.91, 0.96, 0.985, 0.997].map((a) => a * C), [C]);
  const path = useMemo<Vec2[]>(() => traj.slice(0, step + 1).map((t) => fromBary(t.p)), [traj, step]);
  const p0xy = fromBary(p0c);

  const changeW = (next: Mat) => {
    let i0 = -1;
    let j0 = -1;
    next.forEach((r, i) => r.forEach((v, j) => (Math.abs(v - W[i][j]) > 1e-9 ? ((i0 = i), (j0 = j)) : 0)));
    if (i0 < 0) return;
    setW(setCell(W, i0, j0, next[i0][j0]));
    stepper.reset();
  };
  const reset = () => {
    setKey('asim');
    setW(PRESETS.asim.W);
    setP0(U3);
    stepper.setPlaying(false);
    stepper.setStep(START);
  };

  // gráficas (la trayectoria completa; la línea vertical marca el paso actual)
  const lo = Math.min(...traj.map((t) => t.I));
  const hi = Math.max(...traj.map((t) => t.U));
  const yLo = Math.max(0, lo - 0.05 * (hi - lo) - 0.01);
  const yHi = hi + 0.05 * (hi - lo) + 0.01;
  const upTo = (g: (t: (typeof traj)[number]) => number): [number, number][] => traj.map((t, k) => [k, g(t)]);
  const bounds = [
    { name: en ? 'Upper bound $U_k$' : 'Cota superior $U_k$', points: upTo((t) => t.U), color: ROLE.v },
    { name: en ? 'Lower bound $L_k$' : 'Cota inferior $L_k$', points: upTo((t) => t.L), color: ROLE.u },
    { name: '$I(p_k)$', points: upTo((t) => t.I), color: ROLE.w, dashed: true },
    { name: en ? 'Capacity $C$' : 'Capacidad $C$', points: [[0, C], [N, C]] as [number, number][], color: 'var(--ink-3)', dashed: true },
  ];
  const gaps = [{ name: en ? 'Gap $U_k - L_k$' : 'Brecha $U_k - L_k$', points: upTo((t) => Math.max(1.2e-10, t.U - t.L)), color: ROLE.v }];

  // barras
  // desviación de cada D_k(x) respecto a L_k = log2 Σ p_k 2^{D_k}: el factor del paso es 2^{D_k(x) − L_k},
  // así que la barra que sube gana masa y la que baja la pierde (respecto a I(p_k) el signo podría no coincidir)
  const dMax = Math.max(0.02, ...traj.map((t) => Math.max(...t.D.map((d) => Math.abs(d - t.L))))) * 1.18;
  const bx0 = 44;
  const bx1 = BW - 8;
  const yMid = 84;
  const half = 62;
  const by = (v: number) => px(yMid - (Math.max(-dMax, Math.min(dMax, v)) / dMax) * half);
  const slot = (bx1 - bx0) / 3;

  const unused = opt.p.map((v, i) => (v < 1e-4 && opt.C - cur.D[i] > 0.01 ? i : -1)).filter((i) => i >= 0);
  const note =
    gap < 1e-3
      ? { tone: 'good' as const, text: en ? `The gap is now less than $10^{-3}$ bits: $L_k \\le C \\le U_k$ guarantees that $C$ is in $[${num(cur.L, 4)},\\, ${num(cur.U, 4)}]$.` : `La brecha ya es menor que $10^{-3}$ bits: $L_k \\le C \\le U_k$ garantiza que $C$ está en $[${num(cur.L, 4)},\\, ${num(cur.U, 4)}]$.` }
      : unused.length > 0
        ? { tone: 'info' as const, text: en ? `At the optimum, input ${unused.map((i) => NAMES[i]).join(', ')} is unused: its $D$ is below $C$ (KKT inequality). Its bar remains below zero and its mass is multiplied by less than 1 at each step.` : `En el óptimo la entrada ${unused.map((i) => NAMES[i]).join(', ')} no se usa: su $D$ queda por debajo de $C$ (KKT con desigualdad). Su barra se queda bajo el cero y su masa se multiplica por menos de 1 en cada paso.` }
        : { tone: 'info' as const, text: en ? 'Inputs with bars above $L_k$ gain mass at the next step; those below lose it. $L_k$ is an exponential mean of the $D_k(x)$, slightly larger than the arithmetic mean $I(p_k)$.' : 'Las entradas con barra por encima de $L_k$ ganan masa en el paso siguiente; las que están por debajo la pierden. $L_k$ es una media exponencial de las $D_k(x)$, algo mayor que la media aritmética $I(p_k)$.' };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press ▶ or advance one step at a time. Drag $p_0$ (magenta point) to change the starting point and edit the matrix $\\mat{W}$ (each row sums to 1)." : "Pulsa ▶ o avanza paso a paso. Arrastra $p_0$ (punto magenta) para cambiar el inicio y edita la matriz $\\mat{W}$ (cada fila suma 1)."}
      controls={
        <>
          <Select
            label={en ? "Channel" : "Canal"}
            value={key}
            options={(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k, label: en ? ({ asim: "Asymmetric (all three inputs used)", abandona: "One input is unused", borrosa: "One noisy, nearly useless input", gemelas: "Two identical rows", simetrico: "Symmetric (one step suffices)" } as Record<Key, string>)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setKey(k);
              setW(PRESETS[k].W);
              stepper.reset();
            }}
          />
          <div>
            <div style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0', letterSpacing: '0.04em' }}>
              <RichText text={en ? "CHANNEL MATRIX (ROW = INPUT, COLUMN = OUTPUT)" : "MATRIZ DEL CANAL (FILA = ENTRADA, COLUMNA = SALIDA)"} />
            </div>
            <MatrixInput value={W} onChange={changeW} step={0.05} min={0} max={1} digits={2} name="W" />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setP0(U3);
                stepper.reset();
              }}
            >
              {en ? "Start from uniform" : "Partir de la uniforme"}
            </Button>
            <Button
              onClick={() => {
                setP0([0.9, 0.05, 0.05]);
                stepper.reset();
              }}
            >
              {en ? "Start with x₁ almost certain" : "Partir de x₁ casi seguro"}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={`${step}`} />
          <Readout label="$I(p_k)$" value={`${num(cur.I, 4)} bits`} color={ROLE.w} />
          <Readout label={en ? "Lower bound $L_k$" : "Cota inferior $L_k$"} value={`${num(cur.L, 4)} bits`} color={ROLE.u} />
          <Readout label={en ? "Upper bound $U_k$" : "Cota superior $U_k$"} value={`${num(cur.U, 4)} bits`} color={ROLE.v} />
          <Readout label={en ? "Gap $U_k - L_k$" : "Brecha $U_k - L_k$"} value={`${gap < 1e-4 ? gap.toExponential(1).replace('-', '−') : num(gap, 4)} bits`} emphasis />
          <Readout label={en ? "Capacity $C$" : "Capacidad $C$"} value={`${num(C, 4)} bits`} emphasis />
          <Readout label="$p_k$" value={`(${cur.p.map((v) => num(v, 3)).join(', ')})`} />
          <Readout label={en ? "Steps until gap $< 10^{-3}$" : "Pasos hasta brecha $< 10^{-3}$"} value={hit < 0 ? (en ? `more than ${N}` : `más de ${N}`) : `${hit}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.5rem' : '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? "Input distributions and contours of $I(p)$" : "Distribuciones de entrada y curvas de nivel de $I(p)$"} />
          </div>
          <Plot x={[-0.1, 1.1]} y={[-0.1, 0.97]} grid={false} axes={false} ticks={false} ariaLabel={en ? "Input distribution simplex with mutual information contours and Blahut–Arimoto trajectory" : "Símplex de distribuciones de entrada con las curvas de nivel de la información mutua y la trayectoria de Blahut-Arimoto"} margin={{ left: 2, right: 2, top: 2, bottom: 2 }}>
            <TriangleLayer f={f} levels={levels} path={path} current={step > 0 ? fromBary(cur.p) : null} star={fromBary(opt.p)}>
              {NAMES.map((n, i) => (
                <PointMark key={n} at={TRI[i]} color={COLS[i]} r={5} label={`x_${i + 1}`} labelOffset={i === 0 ? [-16, 12] : i === 1 ? [10, 12] : [-6, -18]} />
              ))}
              <Draggable
                value={p0xy as Vec2}
                onChange={(pt) => {
                  setP0(toDist(pt));
                  stepper.reset();
                }}
                color="var(--viz-5)"
                r={7}
                label="p_0"
                labelOffset={[-8, -22]}
                name={en ? "initial distribution p₀" : "distribución inicial p₀"}
                constrain={constrainSimplex}
              />
            </TriangleLayer>
          </Plot>
          <div style={{ margin: '0.2rem 0 0.6rem 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Ring: $p^*$ (an optimum). Black point and trail: $p_k$. More information toward the center of the contours." : "Anillo: $p^*$ (un óptimo). Punto negro y rastro: $p_k$. Más información hacia el centro de las curvas."} />
          </div>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? "Gap $U_k - L_k$ (logarithmic scale)" : "Brecha $U_k - L_k$ (escala logarítmica)"} />
          </div>
          <LineChart series={gaps} x={{ domain: [0, N], label: en ? 'iteration k' : 'iteración k' }} y={{ domain: [1e-10, 2], log: true }} height={narrow ? 150 : 170} marker={step} endDots={false} hover={false} />
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? "Contribution of each input: $D_k(x) = D(W(\\cdot\\mid x)\\,\\|\\,q_k)$ versus $L_k$" : "Cuánto rinde cada entrada: $D_k(x) = D(W(\\cdot\\mid x)\\,\\|\\,q_k)$ frente a $L_k$"} />
            </div>
            <svg viewBox={`0 0 ${BW} ${BH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Bars showing the divergence of each channel row from the current output" : "Barras con la divergencia de cada fila del canal respecto a la salida actual"}>
              <text x={11} y={yMid} fontSize={10.5} fill="var(--viz-text)" textAnchor="middle" transform={`rotate(-90 11 ${yMid})`}>
                D − L (bits)
              </text>
              {[-1, -0.5, 0.5, 1].map((t) => (
                <g key={t}>
                  <line x1={bx0} x2={bx1} y1={by(t * dMax / 1.18)} y2={by(t * dMax / 1.18)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={bx0 - 5} y={Number(by(t * dMax / 1.18)) + 4} fontSize={10} textAnchor="end" fill="var(--viz-text)">
                    {num(t * dMax / 1.18, 2)}
                  </text>
                </g>
              ))}
              {cur.D.map((d, i) => {
                const w = slot * 0.5;
                const x = bx0 + slot * i + (slot - w) / 2;
                const fac = 2 ** (d - cur.L);
                const dev = d - cur.L;
                const top = Math.min(Number(by(dev)), yMid);
                const hgt = Math.max(1.5, Math.abs(Number(by(dev)) - yMid));
                return (
                  <g key={i}>
                    <rect x={px(x)} y={px(top)} width={px(w)} height={px(hgt)} fill={COLS[i]} opacity={0.9} rx={2} />
                    <text x={px(x + w / 2)} y={px(dev >= 0 ? top - 5 : top + hgt + 12)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--ink)">
                      D = {num(d, 3)}
                    </text>
                    <text x={px(x + w / 2)} y={150} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--ink)">
                      {NAMES[i]}
                    </text>
                    <text x={px(x + w / 2)} y={163} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)">
                      p = {num(cur.p[i], 3)}
                    </text>
                    <text x={px(x + w / 2)} y={176} textAnchor="middle" fontSize={11} fontWeight={600} fill={fac >= 1 ? 'var(--ink)' : 'var(--ink-2)'}>
                      ×{num(fac, 2)}
                    </text>
                  </g>
                );
              })}
              <line x1={bx0} x2={bx1} y1={yMid} y2={yMid} stroke="var(--viz-5)" strokeWidth={2} />
            </svg>
            <div style={{ margin: '0.1rem 0 0 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
              <RichText text={en ? "Magenta line = $L_k$. Below each bar: $p_k(x)$ and the factor ×$2^{D_k(x)-L_k}$ for the next step (greater than 1 if the bar rises)." : "Línea magenta = $L_k$. Bajo cada barra: $p_k(x)$ y el factor ×$2^{D_k(x)-L_k}$ del paso siguiente (mayor que 1 si la barra sube)."} />
            </div>
          </div>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? "Bounds on $C$ at each iteration (bits)" : "Cotas de $C$ en cada iteración (bits)"} />
            </div>
            <LineChart series={bounds} x={{ domain: [0, N], label: en ? 'iteration k' : 'iteración k' }} y={{ domain: [yLo, yHi] }} height={narrow ? 190 : 230} marker={step} endDots={false} hover={false} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
      </div>
    </Widget>
  );
}
