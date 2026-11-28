import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, Legend, RichText, ControlGroup, Player, useStepper, rng, ROLE } from '@/widgets/kit';
import { type ConvMode, convMatrix, matvec, num, panelTitle, px, short, svgText, useNarrow } from './lib';
import { BarEditor, MatrixHeat, type BarGeom } from './parts';

/*
  Interactivo 2 de m02-l23: la convolución es una matriz.
  Pregunta: ¿qué matriz es «deslizar un núcleo sobre una señal»?
  A la izquierda, la ventana deslizante: el núcleo, invertido, sobre la señal. A la derecha, la misma operación
  como la fila j de una matriz de Toeplitz (diagonales constantes) multiplicada por la señal. Con el interruptor
  de modo, la matriz completa se recorta a la causal (triangular) o se cierra en círculo y pasa a ser circulante.
*/

const N = 10;
const MMAX = 5;
const PAD = MMAX - 1;
const SLOTS = N + 2 * PAD;

type SigKey = 'pulses' | 'step' | 'wave' | 'noise';
const SIGNALS: Record<SigKey, { label: string; f: () => number[] }> = {
  pulses: { label: 'Dos pulsos', f: () => [0, 1, 0, 0, 0, 0, 0.6, 0, 0, 0] },
  step: { label: 'Escalón', f: () => [0, 0, 0, 1, 1, 1, 1, 1, 1, 1] },
  wave: { label: 'Onda', f: () => Array.from({ length: N }, (_, k) => Math.round(Math.sin((2 * Math.PI * k * 1.5) / N) * 10) / 10) },
  noise: {
    label: 'Ruido',
    f: () => {
      const g = rng(5);
      return Array.from({ length: N }, () => Math.round(Math.max(-1, Math.min(1, g.normal(0, 0.6))) * 10) / 10);
    },
  },
};

type KerKey = 'avg' | 'diff' | 'smooth' | 'delay' | 'echo';
const KERNELS: Record<KerKey, { label: string; h: number[] }> = {
  smooth: { label: 'Suavizado (¼, ½, ¼)', h: [0.25, 0.5, 0.25] },
  avg: { label: 'Media móvil de 3', h: [1 / 3, 1 / 3, 1 / 3] },
  diff: { label: 'Diferencia (1, −1)', h: [1, -1] },
  delay: { label: 'Retardo de 2', h: [0, 0, 1] },
  echo: { label: 'Eco (1, 0, 0, 0.5)', h: [1, 0, 0, 0.5] },
};

export default function ConvolutionAsToeplitz({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const signalNames: Record<SigKey, string> = { pulses: 'Two pulses', step: 'Step', wave: 'Wave', noise: 'Noise' };
  const kernelNames: Record<KerKey, string> = { smooth: 'Smoothing (¼, ½, ¼)', avg: 'Three-point moving average', diff: 'Difference (1, −1)', delay: 'Two-step delay', echo: 'Echo (1, 0, 0, 0.5)' };
  const [sig, setSig] = useState<SigKey>('pulses');
  const [x, setX] = useState<number[]>(SIGNALS.pulses.f());
  const [ker, setKer] = useState<KerKey>('smooth');
  const [h, setH] = useState<number[]>(KERNELS.smooth.h);
  const [mode, setMode] = useState<ConvMode>('full');
  const narrow = useNarrow();

  const m = h.length;
  const rows = mode === 'full' ? N + m - 1 : N;
  const stepper = useStepper(rows, { interval: 750, loop: true });
  useEffect(() => stepper.setStep(3), []); // eslint-disable-line react-hooks/exhaustive-deps
  const j = Math.min(stepper.step, rows - 1);

  const T = useMemo(() => convMatrix(h, N, mode), [h, mode]);
  const y = useMemo(() => matvec(T, x), [T, x]);

  // ventana deslizante: y_j = Σ_l h_l x_{j-l}, con la señal rellena de ceros (o envuelta en modo circular)
  const kOf = (l: number) => (mode === 'circular' ? (((j - l) % N) + N) % N : j - l);
  const xAt = (k: number) => (k >= 0 && k < N ? x[k] : 0);
  const terms = h.map((hl, l) => ({ l, k: kOf(l), hl, xv: xAt(kOf(l)) }));
  const yWin = terms.reduce((s, t) => s + t.hl * t.xv, 0);
  const diff = Math.abs(yWin - y[j]);

  const windowSlots = new Set(terms.map((t) => t.k + PAD));
  const winVals = Array<number>(SLOTS).fill(0);
  const prodVals = Array<number>(SLOTS).fill(0);
  terms.forEach((t) => {
    winVals[t.k + PAD] = t.hl;
    prodVals[t.k + PAD] = t.hl * t.xv;
  });

  const shade = (g: BarGeom) => (
    <g>
      <rect x={px(g.sx(0) - g.sw / 2)} y={g.yTop} width={px(PAD * g.sw)} height={g.yBottom - g.yTop} fill="var(--viz-grid)" opacity={0.28} />
      <rect x={px(g.sx(PAD + N) - g.sw / 2)} y={g.yTop} width={px(PAD * g.sw)} height={g.yBottom - g.yTop} fill="var(--viz-grid)" opacity={0.28} />
      {[...windowSlots].map((s) => (
        <rect key={s} x={px(g.sx(s) - g.sw / 2)} y={g.yTop} width={px(g.sw)} height={g.yBottom - g.yTop} fill="var(--accent)" opacity={0.13} />
      ))}
    </g>
  );

  const kerLabels = (g: BarGeom) => (
    <g>
      {terms.map((t) => (
        <text key={t.l} x={g.sx(t.k + PAD)} y={px(g.yTop + 9)} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fontWeight: 700, fill: 'var(--ink)' }}>
          {`h${subs(t.l)}`}
        </text>
      ))}
    </g>
  );

  const setKerKey = (k: KerKey) => {
    setKer(k);
    setH(KERNELS[k].h);
  };
  const setSigKey = (k: SigKey) => {
    setSig(k);
    setX(SIGNALS[k].f());
  };
  const reset = () => {
    setSigKey('pulses');
    setKerKey('smooth');
    setMode('full');
    stepper.setPlaying(false);
    stepper.setStep(3);
  };
  const changeLen = (len: number) => {
    setKer('smooth');
    setH((prev) => (len > prev.length ? [...prev, ...Array(len - prev.length).fill(0)] : prev.slice(0, len)));
  };

  const colStyle: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.12fr) minmax(0, 1fr)', gap: '0.7rem 1.1rem', alignItems: 'start' };
  const note =
    mode === 'full'
      ? { tone: 'info' as const, text: english ? `$\\mat{T}$ is $${N + m - 1}\\times ${N}$ and **Toeplitz**: every diagonal is constant. Each column is the kernel shifted one position.` : `$\\mat{T}$ es de $${N + m - 1}\\times ${N}$ y **Toeplitz**: cada diagonal es constante. Cada columna es el núcleo desplazado una posición.` }
      : mode === 'causal'
        ? { tone: 'info' as const, text: english ? `Only the first ${N} outputs are kept: $\\mat{T}$ is **lower triangular** and $y_j$ depends only on $x_0, \\dots, x_j$ (the past).` : `Solo se guardan las ${N} primeras salidas: $\\mat{T}$ es **triangular inferior** y $y_j$ solo depende de $x_0, \\dots, x_j$ (el pasado).` }
        : { tone: 'good' as const, text: english ? 'The signal wraps: what the kernel leaves on the left reappears on the right. Now $\\mat{T}$ is **circulant**: each column cyclically shifts the previous one.' : 'La señal se envuelve: lo que el núcleo deja a la izquierda reaparece a la derecha. Ahora $\\mat{T}$ es **circulante**: cada columna es la anterior desplazada cíclicamente.' };

  return (
    <Widget
      onReset={reset}
      hint={english ? 'Play or move the slider through outputs. Drag the blue signal and orange kernel bars; change mode to see how the matrix is cropped or wrapped.' : 'Reproduce o mueve el cursor para recorrer las salidas. Arrastra las barras azules de la señal y las naranjas del núcleo; cambia el modo para ver cómo se recorta o se cierra la matriz.'}
      controls={
        <>
          <Segmented<ConvMode>
            label={english ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'full', label: english ? 'Full' : 'Completa' },
              { value: 'causal', label: 'Causal' },
              { value: 'circular', label: 'Circular' },
            ]}
            onChange={setMode}
          />
          <Select label={english ? 'Kernel h' : 'Núcleo h'} value={ker} options={(Object.keys(KERNELS) as KerKey[]).map((k) => ({ value: k, label: english ? kernelNames[k] : KERNELS[k].label }))} onChange={setKerKey} />
          <Slider label={english ? 'Kernel length $m$' : 'Longitud del núcleo $m$'} value={m} min={1} max={MMAX} step={1} onChange={changeLen} format={(v) => String(v)} color={ROLE.e1} />
          <ControlGroup title={english ? 'Edit h (drag)' : 'Edita h (arrastra)'}>
            <BarEditor locale={locale} values={h} onChange={setH} domain={[-1, 1]} step={0.05} height={88} color={ROLE.e1} tickLabel={(i) => String(i)} ariaLabel={english ? 'Convolution kernel' : 'Núcleo de la convolución'} />
          </ControlGroup>
          <Select label={english ? 'Signal x' : 'Señal x'} value={sig} options={(Object.keys(SIGNALS) as SigKey[]).map((k) => ({ value: k, label: english ? signalNames[k] : SIGNALS[k].label }))} onChange={setSigKey} />
        </>
      }
      readouts={
        <>
          <Readout label={`$y_{${j}}$ ${english ? 'by window' : 'por la ventana'}`} value={num(yWin, 3)} emphasis />
          <Readout label={`$y_{${j}}$ ${english ? 'by matrix' : 'por la matriz'}`} value={num(y[j], 3)} />
          <Readout label={english ? 'Difference' : 'Diferencia'} value={diff < 1e-12 ? '0' : diff.toExponential(1)} />
          <Readout label={english ? String.raw`Shape of $\mat{T}$` : String.raw`Forma de $\mat{T}$`} value={`${rows} × ${N}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={colStyle}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? 'Sliding window: the **reversed** kernel over the signal' : 'Ventana deslizante: el núcleo, **invertido**, sobre la señal'} />
          </div>
          <BarEditor
            locale={locale}
            values={winVals}
            domain={[-1, 1]}
            height={narrow ? 78 : 86}
            color={ROLE.e1}
            ariaLabel={english ? 'Reversed kernel over the signal' : 'Núcleo invertido colocado sobre la señal'}
            showPadding={false}
            handles={false}
            behind={shade}
            front={kerLabels}
          />
          <BarEditor
            locale={locale}
            values={x}
            onChange={setX}
            slots={SLOTS}
            offset={PAD}
            domain={[-1, 1]}
            step={0.1}
            height={narrow ? 92 : 104}
            color={ROLE.u}
            tickLabel={(i) => String(i).replace('-', '−')}
            ariaLabel={english ? 'Input signal' : 'Señal de entrada'}
            showPadding={false}
            behind={shade}
          />
          <div style={{ ...panelTitle, marginTop: '0.25rem' }}>
            <RichText text={english ? `Products $h_l\\,x_{j-l}$ of overlapping pairs: their sum is $y_{${j}}$` : `Productos $h_l\\,x_{j-l}$ de cada par que se solapa: su suma es $y_{${j}}$`} />
          </div>
          <BarEditor locale={locale} values={prodVals} domain={[-1, 1]} height={narrow ? 70 : 78} color={ROLE.w} ariaLabel={english ? 'Kernel times signal products' : 'Productos del núcleo por la señal'} showPadding={false} handles={false} behind={shade} />
          <div style={{ ...panelTitle, marginTop: '0.2rem', overflowX: 'auto' }}>
            <RichText
              text={`$y_{${j}} = ${terms.map((t) => `h_{${t.l}}\\,x_{${t.k}}`).join(' + ')} = ${terms.map((t) => `(${short(t.hl, 2)})(${short(t.xv, 2)})`).join(' + ')} = ${short(yWin, 3)}$`}
            />
          </div>
          <div style={{ marginTop: '0.4rem' }}>
            <Player stepper={stepper} label={(s) => `j = ${Math.min(s, rows - 1)}`} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? `The same operation: $\\mat{T}\\vb{x}$, with row ${j} highlighted` : `La misma operación: $\\mat{T}\\vb{x}$, con la fila ${j} resaltada`} />
          </div>
          <MatrixHeat
            M={T}
            maxCell={30}
            showValues
            decimals={2}
            hiRows={[j]}
            sideValues={y}
            sideHi={j}
            sideColor={ROLE.w}
            sideLabel="y"
            sideWidth={narrow ? 56 : 70}
            rowLabel={(i) => String(i)}
            colLabel={(c) => String(c)}
            ariaLabel={english ? 'Convolution Toeplitz matrix and output vector' : 'Matriz de Toeplitz de la convolución y vector de salida'}
            vmax={Math.max(0.5, ...h.map(Math.abs))}
            colors={[ROLE.e1, ROLE.e3]}
          />
          <div style={{ ...panelTitle, marginTop: '0.3rem', fontWeight: 400 }}>
            <RichText text={english ? String.raw`Each cell is a kernel entry $h_l$ (orange if positive, violet if negative); on the right are output $\vb{y}$ bars by row.` : String.raw`Cada celda es una entrada $h_l$ del núcleo (naranja si es positiva, violeta si es negativa); a la derecha, las barras de la salida $\vb{y}$ por filas.`} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'signal $\\vb{x}$' : 'señal $\\vb{x}$', color: ROLE.u, kind: 'line' },
            { label: english ? 'reversed kernel $\\vb{h}$' : 'núcleo $\\vb{h}$ invertido', color: ROLE.e1, kind: 'line' },
            { label: english ? 'products and output $\\vb{y}$' : 'productos y salida $\\vb{y}$', color: ROLE.w, kind: 'line' },
            { label: english ? 'padding slots (zeros)' : 'casillas de relleno (ceros)', color: 'var(--viz-grid)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

/** Subíndice unicode para las etiquetas SVG. */
function subs(n: number): string {
  return String(n)
    .split('')
    .map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])
    .join('');
}
