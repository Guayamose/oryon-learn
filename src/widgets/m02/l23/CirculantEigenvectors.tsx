import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Parametric,
  Segment,
  Slider,
  Toggle,
  Segmented,
  Select,
  Readout,
  Callout,
  LiveTex,
  Legend,
  RichText,
  ControlGroup,
  useAnimationFrame,
  usePlot,
  rng,
  ROLE,
} from '@/widgets/kit';
import {
  TWO_PI,
  type C,
  cabs,
  carg,
  cexp,
  cfmt,
  cmul,
  ctex,
  circulantMatrix,
  dft,
  fourierWave,
  num,
  px,
  panelTitle,
  prefersReducedMotion,
  useNarrow,
} from './lib';
import { BarEditor, MatrixHeat, type BarGeom } from './parts';

/*
  Interactivo 1 de m02-l23: las ondas de Fourier no se deforman.
  Pregunta: ¿qué vectores deja intactos (salvo escala y desfase) una matriz circulante?
  El lector edita la primera columna c de una circulante 8×8, elige una onda de Fourier de frecuencia m y ve que
  C·w_m es la misma onda multiplicada por λ_m = DFT(c)_m (módulo = amplitud, argumento = desfase). Con un pulso o
  un vector aleatorio, la forma sí cambia. Los ocho autovalores aparecen en el plano complejo.
*/

const N = 8;

type PresetKey = 'causal' | 'delay' | 'avg' | 'diff' | 'random';
const PRESETS: Record<PresetKey, { label: string; c: number[] }> = {
  causal: { label: 'Suavizado causal', c: [1, 0.6, 0.3, 0, 0, 0, 0, 0] },
  delay: { label: 'Retardo de 2 pasos', c: [0, 0, 1, 0, 0, 0, 0, 0] },
  avg: { label: 'Media de 3 (simétrica)', c: [1 / 3, 1 / 3, 0, 0, 0, 0, 0, 1 / 3] },
  diff: { label: 'Diferencia (1, −1)', c: [1, -1, 0, 0, 0, 0, 0, 0] },
  random: { label: 'Aleatoria', c: [0.5, -0.4, 0.9, 0.2, -0.7, 0.1, 0.6, -0.3] },
};

type InputKind = 'fourier' | 'pulse' | 'random';

/** Puntos clicables con los autovalores en el plano complejo. */
function EigenPoints({ lam, sel, onPick, english }: { lam: C[]; sel: number; onPick: (m: number) => void; english: boolean }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {lam.map((z, m) => {
        const on = m === sel;
        const cx = sx(z[0]);
        const cy = sy(z[1]);
        return (
          <g
            key={m}
            style={{ cursor: 'pointer' }}
            onClick={() => onPick(m)}
            tabIndex={0}
            role="button"
            aria-label={`${english ? 'Eigenvalue' : 'Autovalor'} ${m}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(m);
              }
            }}
          >
            <circle cx={cx} cy={cy} r={14} fill="transparent" />
            <circle cx={cx} cy={cy} r={on ? 6.5 : 4.5} fill={on ? 'var(--accent)' : ROLE.w} stroke="var(--viz-surface)" strokeWidth={1.5} opacity={on ? 1 : 0.85} />
            <text
              x={px(cx + (z[0] >= 0 ? 9 : -9))}
              y={px(cy + (z[1] >= 0 ? -8 : 13))}
              textAnchor={z[0] >= 0 ? 'start' : 'end'}
              style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: on ? 800 : 600, fill: on ? 'var(--ink)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' }}
            >
              {m}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function CirculantEigenvectors({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const presetNames: Record<PresetKey, string> = { causal: 'Causal smoothing', delay: 'Two-step delay', avg: 'Three-point average (symmetric)', diff: 'Difference (1, −1)', random: 'Random' };
  const [preset, setPreset] = useState<PresetKey>('causal');
  const [c, setC] = useState<number[]>(PRESETS.causal.c);
  const [m, setM] = useState(1);
  const [input, setInput] = useState<InputKind>('fourier');
  const [animate, setAnimate] = useState(true);
  const [phase, setPhase] = useState(0.6);
  const narrow = useNarrow();

  const Cm = useMemo(() => circulantMatrix(c), [c]);
  const lam = useMemo(() => dft(c), [c]);
  const lamSel = lam[m];

  // vector de entrada (complejo) y su imagen por C
  const randomVec = useMemo(() => {
    const g = rng(11);
    return Array.from({ length: N }, () => Math.max(-1, Math.min(1, g.normal(0, 0.7))));
  }, []);
  const x: C[] = useMemo(() => {
    if (input === 'fourier') return fourierWave(m, N);
    if (input === 'pulse') return Array.from({ length: N }, (_, k) => [k === 1 ? 1 : 0, 0] as C);
    return randomVec.map((v) => [v, 0] as C);
  }, [input, m, randomVec]);
  const y: C[] = useMemo(
    () =>
      Cm.map((row) => {
        let re = 0;
        let im = 0;
        row.forEach((a, k) => {
          re += a * x[k][0];
          im += a * x[k][1];
        });
        return [re, im] as C;
      }),
    [Cm, x],
  );

  // mejor múltiplo escalar complejo de x que aproxima a y: lam_hat = <x, y> / <x, x>
  const lamHat: C = useMemo(() => {
    let nr = 0;
    let ni = 0;
    let d = 0;
    for (let k = 0; k < N; k++) {
      // conj(x_k) * y_k
      nr += x[k][0] * y[k][0] + x[k][1] * y[k][1];
      ni += x[k][0] * y[k][1] - x[k][1] * y[k][0];
      d += x[k][0] * x[k][0] + x[k][1] * x[k][1];
    }
    return [nr / d, ni / d];
  }, [x, y]);
  const pred: C[] = x.map((v) => cmul(lamHat, v));
  const resid = Math.sqrt(y.reduce((s, v, k) => s + (v[0] - pred[k][0]) ** 2 + (v[1] - pred[k][1]) ** 2, 0));
  const ny = Math.sqrt(y.reduce((s, v) => s + v[0] * v[0] + v[1] * v[1], 0)) || 1;
  const dev = resid / ny;
  const isEig = dev < 1e-9;

  const running = animate && input === 'fourier' && !prefersReducedMotion();
  useAnimationFrame((_t, dt) => setPhase((p) => (p + dt * 1.5) % TWO_PI), running);

  // muestras que se dibujan: parte real de e^{iφ}·(vector) para ondas de Fourier; el vector real si no
  const rot = input === 'fourier' ? cexp(phase) : ([1, 0] as C);
  const xs = x.map((v) => cmul(rot, v)[0]);
  const ys = y.map((v) => cmul(rot, v)[0]);
  const ps = pred.map((v) => cmul(rot, v)[0]);

  const maxLam = Math.max(...lam.map(cabs));
  const A = Math.max(1, maxLam, ...randomVec.map(Math.abs)) * 1.12;
  const R = Math.max(1.5, Math.ceil(maxLam * 1.25 * 2) / 2);

  const setPresetKey = (k: PresetKey) => {
    setPreset(k);
    setC(PRESETS[k].c);
  };
  const reset = () => {
    setPresetKey('causal');
    setM(1);
    setInput('fourier');
    setAnimate(true);
    setPhase(0.6);
  };

  const plotH = narrow ? 250 : 290;
  const col = (n: number): CSSProperties => ({ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `repeat(${n}, minmax(0, 1fr))`, gap: '0.6rem 1rem', alignItems: 'start' });

  /** línea que une las muestras, entrada fantasma y círculos huecos de la predicción */
  const waveFront = (vals: number[], color: string, ghost?: number[], predicted?: number[]) => (g: BarGeom) => (
    <g>
      {ghost && <polyline points={ghost.map((v, k) => `${g.sx(k)},${g.sy(v)}`).join(' ')} fill="none" stroke={ROLE.u} strokeWidth={1.5} strokeDasharray="3 4" opacity={0.6} />}
      <polyline points={vals.map((v, k) => `${g.sx(k)},${g.sy(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={1.25} opacity={0.5} />
      {predicted?.map((v, k) => (
        <circle key={k} cx={g.sx(k)} cy={g.sy(v)} r={8} fill="none" stroke="var(--ink)" strokeWidth={1.25} opacity={0.85} />
      ))}
    </g>
  );

  const tex = (() => {
    if (input === 'fourier') return String.raw`\mat{C}\,\vb{w}_{${m}} = \underbrace{(${ctex(lamSel)})}_{\lambda_{${m}}}\,\vb{w}_{${m}}`;
    if (isEig) return String.raw`\mat{C}\vb{x} = (${ctex(lamHat)})\,\vb{x}`;
    return english ? String.raw`\mat{C}\vb{x} \neq \lambda\,\vb{x}\ \text{for all } \lambda` : String.raw`\mat{C}\vb{x} \neq \lambda\,\vb{x}\ \text{para todo } \lambda`;
  })();

  return (
    <Widget
      onReset={reset}
      hint={english ? String.raw`Drag the bars of $\vb{c}$ to change the matrix, choose a frequency $m$ (or click a point in the complex plane), and compare input and output. Try the pulse and random vector.` : String.raw`Arrastra las barras de $\vb{c}$ para cambiar la matriz, elige una frecuencia $m$ (o pulsa un punto del plano complejo) y compara entrada y salida. Prueba con el pulso y con el vector aleatorio.`}
      controls={
        <>
          <Select label={english ? 'First column c' : 'Primera columna c'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: english ? presetNames[k] : PRESETS[k].label }))} onChange={setPresetKey} />
          <ControlGroup title={english ? 'Edit c (drag bars)' : 'Edita c (arrastra las barras)'}>
            <BarEditor locale={locale} values={c} onChange={setC} domain={[-1, 1]} step={0.1} height={96} color={ROLE.e1} tickLabel={(i) => String(i)} ariaLabel={english ? 'First column c of the circulant' : 'Primera columna c de la circulante'} />
          </ControlGroup>
          <Slider label={english ? 'Wave frequency $m$' : 'Frecuencia $m$ de la onda'} value={m} min={0} max={N - 1} step={1} onChange={setM} format={(v) => String(v)} color={ROLE.w} />
          <Segmented<InputKind>
            label={english ? 'Input' : 'Entrada'}
            value={input}
            options={[
              { value: 'fourier', label: english ? 'Wave $\\vb{w}_m$' : 'Onda $\\vb{w}_m$' },
              { value: 'pulse', label: english ? 'Pulse' : 'Pulso' },
              { value: 'random', label: english ? 'Random' : 'Aleatorio' },
            ]}
            onChange={setInput}
          />
          <Toggle label={english ? 'Animate phase' : 'Animar la fase'} checked={animate} onChange={setAnimate} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_m = \mathrm{DFT}(\vb{c})_m$" value={cfmt(lamSel)} emphasis={input === 'fourier'} />
          <Readout label={english ? String.raw`$\abs{\lambda_m}$ (amplitude change)` : String.raw`$\abs{\lambda_m}$ (cambio de amplitud)`} value={num(cabs(lamSel), 3)} />
          <Readout label={english ? String.raw`$\arg\lambda_m$ (phase shift)` : String.raw`$\arg\lambda_m$ (desfase)`} value={`${num((carg(lamSel) * 180) / Math.PI, 1)}°`} />
          <Readout label={english ? 'Deviation from an input multiple' : 'Desviación de un múltiplo de la entrada'} value={`${num(dev * 100, 1)} %`} emphasis={!isEig} />
          <Callout tone={isEig ? 'good' : 'warn'}>
            <RichText
              text={
                english ? (isEig && input !== 'fourier' ? 'With this $\\vb{c}$, the output is a multiple of the input: $\\mat{C}$ acts as a scalar on it, so it is also an eigenvector. Try another $\\vb{c}$.' : isEig ? 'The output is **the same wave**: amplitude $\\times\\abs{\\lambda_m}$ and phase shift $\\arg\\lambda_m$. It is an eigenvector of $\\mat{C}$.' : 'The shape **changes**: this vector is not an eigenvector of $\\mat{C}$; no complex scale reproduces it.') : isEig && input !== 'fourier'
                  ? 'Con esta $\\vb{c}$ la salida es un múltiplo de la entrada: $\\mat{C}$ actúa sobre ella como un escalar y también es autovector. Prueba con otra $\\vb{c}$.'
                  : isEig
                  ? 'La salida es **la misma onda**: amplitud $\\times\\abs{\\lambda_m}$ y desfase $\\arg\\lambda_m$. Es un autovector de $\\mat{C}$.'
                  : 'La forma **cambia**: este vector no es un autovector de $\\mat{C}$, ninguna escala compleja lo reproduce.'
              }
            />
          </Callout>
        </>
      }
    >
      <div style={col(2)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? String.raw`Circulant matrix $\mat{C}$ (each column shifts the previous one)` : String.raw`Matriz circulante $\mat{C}$ (cada columna es la anterior desplazada)`} />
          </div>
          <MatrixHeat M={Cm} maxCell={36} showValues decimals={1} hiCols={[0]} colors={[ROLE.e1, ROLE.e3]} ariaLabel={english ? 'Heat map of the 8 by 8 circulant matrix' : 'Mapa de calor de la matriz circulante 8 por 8'} rowLabel={(i) => String(i)} colLabel={(j) => String(j)} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? String.raw`Eigenvalues $\lambda_0, \dots, \lambda_7$ in the complex plane (select one)` : String.raw`Autovalores $\lambda_0, \dots, \lambda_7$ en el plano complejo (pulsa uno)`} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} height={plotH} grid="major" xStep={R > 3 ? 1 : 0.5} yStep={R > 3 ? 1 : 0.5} ticks={false} ariaLabel={english ? 'Circulant eigenvalues in the complex plane' : 'Autovalores de la circulante en el plano complejo'}>
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, TWO_PI]} color="var(--ink-3)" width={1.25} dashed opacity={0.7} />
            <Segment from={[0, 0]} to={[lamSel[0], lamSel[1]]} color="var(--accent)" width={2} opacity={0.7} />
            <EigenPoints lam={lam} sel={m} onPick={setM} english={english} />
          </Plot>
        </div>
      </div>

      <div style={{ marginTop: '0.55rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? (input === 'fourier' ? 'Input $\\vb{w}_m$: real part of $e^{i\\varphi}\\vb{w}_m$ (frequency-$m$ wave rotating in phase)' : 'Input $\\vb{x}$') : (input === 'fourier' ? 'Entrada $\\vb{w}_m$: parte real de $e^{i\\varphi}\\vb{w}_m$ (la onda de frecuencia $m$ girando en fase)' : 'Entrada $\\vb{x}$')} />
        </div>
        <BarEditor locale={locale} values={xs} domain={[-A, A]} height={narrow ? 84 : 92} color={ROLE.u} tickLabel={(i) => String(i)} ariaLabel={english ? 'Input samples' : 'Muestras de la entrada'} front={waveFront(xs, ROLE.u)} />
        <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
          <RichText text={english ? String.raw`Output $\mat{C}\vb{x}$. Hollow circles predict “input times a scalar”; the dashed blue line is the input` : String.raw`Salida $\mat{C}\vb{x}$. Los círculos huecos son la predicción «entrada por un escalar»; la línea azul discontinua, la entrada`} />
        </div>
        <BarEditor locale={locale} values={ys} domain={[-A, A]} height={narrow ? 84 : 92} color={ROLE.w} tickLabel={(i) => String(i)} ariaLabel={english ? 'Output samples' : 'Muestras de la salida'} front={waveFront(ys, ROLE.w, xs, ps)} />
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <LiveTex tex={tex} />
        <Legend
          items={[
            { label: english ? 'input' : 'entrada', color: ROLE.u, kind: 'line' },
            { label: english ? 'output $\\mat{C}\\vb{x}$' : 'salida $\\mat{C}\\vb{x}$', color: ROLE.w, kind: 'line' },
            { label: english ? 'selected eigenvalue' : 'autovalor seleccionado', color: 'var(--accent)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
