import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Plot, Arrow, Parametric, PointMark, Slider, Toggle, Select, Readout, Callout, Legend, RichText, useAnimationFrame, rng, ROLE } from '@/widgets/kit';
import { TWO_PI, type C, cabs, cexp, cmul, dft, num, panelTitle, short, prefersReducedMotion, px, r6, svgText, useElementWidth, useMounted, useNarrow } from './lib';
import { BarEditor, type BarGeom } from './parts';

/*
  Interactivo 3 de m02-l23: descomponer una señal en frecuencias.
  Pregunta: ¿qué son los coeficientes de la DFT y por qué se conserva la energía?
  El lector dibuja una señal de 16 muestras (arrastra las barras). Sus coeficientes c = F x / √n aparecen como
  espectro de energía y como flechas giratorias encadenadas (epiciclos) cuya punta recorre la señal. Al conservar
  solo los K armónicos de mayor energía, el error de reconstrucción es exactamente la energía descartada: Parseval.
*/

const N = 16;

type SigKey = 'square' | 'saw' | 'tones' | 'pulse' | 'window' | 'noise';
const SIGNALS: Record<SigKey, { label: string; f: () => number[] }> = {
  square: { label: 'Onda cuadrada', f: () => Array.from({ length: N }, (_, k) => (k < N / 2 ? 0.8 : -0.8)) },
  saw: { label: 'Diente de sierra', f: () => Array.from({ length: N }, (_, k) => (k - 7.5) / 8.5) },
  tones: { label: 'Dos tonos', f: () => Array.from({ length: N }, (_, k) => 0.6 * Math.cos((TWO_PI * 2 * k) / N) + 0.35 * Math.sin((TWO_PI * 5 * k) / N)) },
  pulse: { label: 'Pulso aislado', f: () => Array.from({ length: N }, (_, k) => (k === 3 ? 1 : 0)) },
  window: { label: 'Ventana', f: () => Array.from({ length: N }, (_, k) => (k >= 4 && k < 10 ? 0.8 : 0)) },
  noise: {
    label: 'Ruido',
    f: () => {
      const g = rng(9);
      return Array.from({ length: N }, () => Math.max(-1, Math.min(1, g.normal(0, 0.55))));
    },
  },
};

/** grupos de frecuencias reales: {0}, {m, N−m} para 1 ≤ m < N/2 y {N/2} */
const GROUPS: number[][] = [[0], ...Array.from({ length: N / 2 - 1 }, (_, i) => [i + 1, N - i - 1]), [N / 2]];

/** Gráfico de barras del espectro de energía, con clic para elegir cuántos armónicos se conservan. */
function Spectrum({ energy, kept, onPick, height, english }: { energy: number[]; kept: Set<number>; onPick: (m: number) => void; height: number; english: boolean }) {
  const [wrap, W] = useElementWidth<HTMLDivElement>(300);
  const padL = 30;
  const padR = 6;
  const padT = 8;
  const padB = 22;
  const innerW = W - padL - padR;
  const sw = innerW / N;
  const emax = Math.max(1e-9, ...energy);
  const top = Math.max(0.5, Math.ceil(emax * 2 - 1e-9) / 2);
  const sy = (v: number) => px(padT + (1 - v / top) * (height - padT - padB));
  const ticks = [0, top / 2, top];
  return (
    <div ref={wrap} style={{ width: '100%', minWidth: 0 }}>
      <svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={english ? 'Signal energy spectrum: one bar per frequency' : 'Espectro de energía de la señal: una barra por frecuencia'}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={padL - 4} y={px(sy(t) + 3.5)} textAnchor="end" style={{ ...svgText, fontSize: 10 }}>
              {short(t, 2)}
            </text>
          </g>
        ))}
        {energy.map((e, m) => {
          const on = kept.has(m);
          const x = padL + m * sw;
          const y = sy(e);
          return (
            <g
              key={m}
              style={{ cursor: 'pointer' }}
              onClick={() => onPick(m)}
              tabIndex={0}
              role="button"
              aria-label={english ? `Frequency ${m}, energy ${num(e, 3)}` : `Frecuencia ${m}, energía ${num(e, 3)}`}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onPick(m);
                }
              }}
            >
              <rect x={px(x)} y={padT} width={px(sw)} height={height - padT - padB} fill="transparent" />
              <rect x={px(x + sw * 0.16)} y={y} width={px(sw * 0.68)} height={px(Math.max(0, height - padB - y))} fill={on ? ROLE.w : 'var(--ink-3)'} opacity={on ? 0.9 : 0.4} rx={2} />
              <text x={px(x + sw / 2)} y={height - 7} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fontWeight: on ? 700 : 400, fill: on ? 'var(--ink)' : 'var(--ink-2)' }}>
                {m}
              </text>
            </g>
          );
        })}
        <line x1={padL} x2={W - padR} y1={height - padB} y2={height - padB} stroke="var(--viz-axis)" strokeWidth={1.25} />
      </svg>
    </div>
  );
}

export default function FourierBasisExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const signalNames: Record<SigKey, string> = { square: 'Square wave', saw: 'Sawtooth', tones: 'Two tones', pulse: 'Isolated pulse', window: 'Window', noise: 'Noise' };
  const [sig, setSig] = useState<SigKey>('square');
  const [x, setX] = useState<number[]>(SIGNALS.square.f());
  const [K, setK] = useState(3);
  const [t, setT] = useState(2.5);
  const [animate, setAnimate] = useState(true);
  const narrow = useNarrow();
  const mounted = useMounted(); // el Arrow del kit no redondea sus coordenadas: se dibuja tras la hidratación

  // coeficientes unitarios c_m = X_m / √n, energías y orden de los grupos
  const X = useMemo(() => dft(x), [x]);
  const energy = useMemo(() => X.map((z) => (z[0] * z[0] + z[1] * z[1]) / N), [X]);
  const order = useMemo(() => {
    const ge = GROUPS.map((g, i) => ({ i, e: g.reduce((s, m) => s + energy[m], 0) }));
    ge.sort((a, b) => b.e - a.e || a.i - b.i);
    return ge.map((o) => o.i);
  }, [energy]);
  const keptGroups = order.slice(0, K);
  const kept = useMemo(() => new Set(keptGroups.flatMap((g) => GROUPS[g])), [K, order]); // eslint-disable-line react-hooks/exhaustive-deps

  // reconstrucción continua (interpolante trigonométrico con los armónicos conservados) y en las muestras
  const recAt = (tt: number) => {
    let s = 0;
    for (const g of keptGroups) {
      const grp = GROUPS[g];
      if (grp.length === 1) {
        const m = grp[0];
        // m = 0: constante; m = N/2: (X/n) cos(π t)
        s += (X[m][0] / N) * (m === 0 ? 1 : Math.cos((TWO_PI * m * tt) / N));
      } else {
        const m = grp[0];
        const th = (TWO_PI * m * tt) / N;
        const a = cmul(X[m], cexp(th));
        const b = cmul(X[N - m], cexp(-th));
        s += (a[0] + b[0]) / N;
      }
    }
    return s;
  };
  const rec = useMemo(() => Array.from({ length: N }, (_, k) => recAt(k)), [x, K, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const dense = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i <= N * 6; i++) pts.push(recAt(-0.5 + i / 6));
    return pts;
  }, [x, K, order]); // eslint-disable-line react-hooks/exhaustive-deps

  const eTotal = x.reduce((s, v) => s + v * v, 0);
  const eFreq = energy.reduce((s, v) => s + v, 0);
  const eKept = [...kept].reduce((s, m) => s + energy[m], 0);
  const errTime = x.reduce((s, v, k) => s + (v - rec[k]) ** 2, 0);
  const errFreq = eFreq - eKept;

  // epiciclos: flechas encadenadas en el instante t
  const buildChain = (tt: number) => {
    const arrows: { from: C; to: C; neg: boolean; r: number }[] = [];
    let p: C = [0, 0];
    const push = (z: C, neg: boolean) => {
      const q: C = [r6(p[0] + z[0]), r6(p[1] + z[1])];
      arrows.push({ from: p, to: q, neg, r: r6(cabs(z)) });
      p = q;
    };
    for (const g of keptGroups) {
      const grp = GROUPS[g];
      if (grp.length === 1) {
        const m = grp[0];
        if (m === 0) push([X[0][0] / N, 0], false);
        else {
          push(cmul([X[m][0] / (2 * N), 0], cexp((TWO_PI * m * tt) / N)), false);
          push(cmul([X[m][0] / (2 * N), 0], cexp(-(TWO_PI * m * tt) / N)), true);
        }
      } else {
        const m = grp[0];
        const th = (TWO_PI * m * tt) / N;
        push(cmul([X[m][0] / N, X[m][1] / N], cexp(th)), false);
        push(cmul([X[N - m][0] / N, X[N - m][1] / N], cexp(-th)), true);
      }
    }
    return { arrows, tip: p };
  };
  const chain = useMemo(() => buildChain(t), [X, t, K, order]); // eslint-disable-line react-hooks/exhaustive-deps
  // alcance máximo de la cadena a lo largo de un periodo, para que el plano no cambie de escala al animar
  const reach = useMemo(() => {
    let r = 0;
    for (let i = 0; i < 48; i++) for (const a of buildChain((i * N) / 48).arrows) r = Math.max(r, cabs(a.to), cabs(a.from));
    return r;
  }, [X, K, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const Rview = Math.max(0.5, Math.ceil(reach * 1.12 * 20) / 20);

  const running = animate && !prefersReducedMotion();
  useAnimationFrame((_tt, dt) => setT((p) => (p + dt * 1.8) % N), running);

  const pickFreq = (m: number) => {
    const gi = GROUPS.findIndex((g) => g.includes(m));
    setK(order.indexOf(gi) + 1);
  };
  const setSigKey = (k: SigKey) => {
    setSig(k);
    setX(SIGNALS[k].f());
  };
  const reset = () => {
    setSigKey('square');
    setK(3);
    setT(2.5);
    setAnimate(true);
  };

  const front = (g: BarGeom) => (
    <g>
      <polyline points={dense.map((v, i) => `${px(g.sx(-0.5 + i / 6))},${g.sy(Math.max(-1.6, Math.min(1.6, v)))}`).join(' ')} fill="none" stroke={ROLE.w} strokeWidth={2.25} />
      {rec.map((v, k) => (
        <circle key={k} cx={g.sx(k)} cy={g.sy(v)} r={3.2} fill="var(--viz-surface)" stroke={ROLE.w} strokeWidth={1.75} />
      ))}
      <line x1={px(g.sx(t))} x2={px(g.sx(t))} y1={g.yTop} y2={g.yBottom} stroke="var(--accent)" strokeWidth={1.25} strokeDasharray="3 3" />
      <circle cx={px(g.sx(t))} cy={g.sy(Math.max(-1.6, Math.min(1.6, recAt(t))))} r={5} fill="var(--accent)" stroke="var(--viz-surface)" strokeWidth={1.5} />
    </g>
  );

  const grid: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.7rem 1.1rem', alignItems: 'start' };
  const full = K >= GROUPS.length;
  const plotH = narrow ? 250 : 290;

  return (
    <Widget
      onReset={reset}
      hint={english ? 'Draw the signal by dragging the blue bars, or choose a preset. Raise or lower $K$, or select a spectrum bar, to retain more or fewer harmonics.' : 'Dibuja la señal arrastrando las barras azules, o elige una de las preparadas. Sube o baja $K$, o pulsa una barra del espectro, para conservar más o menos armónicos.'}
      controls={
        <>
          <Select label={english ? 'Signal' : 'Señal'} value={sig} options={(Object.keys(SIGNALS) as SigKey[]).map((k) => ({ value: k, label: english ? signalNames[k] : SIGNALS[k].label }))} onChange={setSigKey} />
          <Slider label={english ? 'Harmonics $K$' : 'Armónicos $K$'} value={K} min={0} max={GROUPS.length} step={1} onChange={setK} format={(v) => `${v} / ${GROUPS.length}`} color={ROLE.w} />
          <Slider label={english ? 'Time $t$' : 'Instante $t$'} value={t} min={0} max={N} step={0.05} onChange={setT} format={(v) => num(v, 2)} color="var(--accent)" />
          <Toggle label={english ? 'Animate time' : 'Animar el instante'} checked={animate} onChange={setAnimate} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? String.raw`$\norm{\vb{x}}^2$ (in time)` : String.raw`$\norm{\vb{x}}^2$ (en el tiempo)`} value={num(eTotal, 4)} />
          <Readout label={english ? String.raw`$\norm{\vb{c}}^2$ (in frequency)` : String.raw`$\norm{\vb{c}}^2$ (en las frecuencias)`} value={num(eFreq, 4)} emphasis />
          <Readout label={english ? 'Energy retained' : 'Energía conservada'} value={`${num((eKept / (eTotal || 1)) * 100, 1)} %`} />
          <Readout label={english ? String.raw`Error $\norm{\vb{x} - \hat{\vb{x}}}^2$ measured in time` : String.raw`Error $\norm{\vb{x} - \hat{\vb{x}}}^2$ medido en el tiempo`} value={num(errTime, 4)} />
          <Readout label={english ? String.raw`Discarded energy (sum of $\abs{c_m}^2$)` : String.raw`Energía descartada (suma de $\abs{c_m}^2$)`} value={num(errFreq, 4)} emphasis />
          <Callout tone={full ? 'good' : 'info'}>
            <RichText text={english ? (full ? 'With **all** harmonics the reconstruction passes through all 16 samples: the basis change loses nothing.' : 'The error **is** the energy of discarded coefficients: Parseval, because the DFT (with $1/\\sqrt{n}$) is unitary.') : (full ? 'Con **todos** los armónicos la reconstrucción pasa por las 16 muestras: el cambio de base no pierde nada.' : 'El error **es** la energía de los coeficientes descartados: Parseval, porque la DFT (con $1/\\sqrt{n}$) es unitaria.')} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={english ? String.raw`Signal $\vb{x}$ (drag the bars), reconstruction $\hat{\vb{x}}$ with $K$ harmonics, and cursor at time $t$` : String.raw`Señal $\vb{x}$ (arrastra las barras), reconstrucción $\hat{\vb{x}}$ con $K$ armónicos y cursor en el instante $t$`} />
      </div>
      <BarEditor locale={locale} values={x} onChange={setX} domain={[-1.6, 1.6]} step={0.1} height={narrow ? 150 : 170} color={ROLE.u} tickLabel={(i) => String(i)} ariaLabel={english ? '16-sample signal' : 'Señal de 16 muestras'} front={front} />
      <div style={{ ...grid, marginTop: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? String.raw`Energy $\abs{c_m}^2$ by frequency $m$ (pink: retained; select to choose)` : String.raw`Energía $\abs{c_m}^2$ por frecuencia $m$ (rosa: conservada; pulsa para elegir)`} />
          </div>
          <Spectrum energy={energy} kept={kept} onPick={pickFreq} height={plotH - 10} english={english} />
          <div style={{ ...panelTitle, marginTop: '0.2rem' }}>
            <RichText text={english ? String.raw`For a real signal, $\abs{c_{n-m}} = \abs{c_m}$: frequencies $m$ and $n-m$ come together.` : String.raw`Para una señal real, $\abs{c_{n-m}} = \abs{c_m}$: las frecuencias $m$ y $n-m$ van juntas.`} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? 'Epicycles: each coefficient is an arrow turning $m$ times per period' : 'Epiciclos: cada coeficiente es una flecha que gira $m$ vueltas por periodo'} />
          </div>
          <Plot x={[-Rview, Rview]} y={[-Rview, Rview]} height={plotH} grid={false} axes ticks={false} ariaLabel={english ? 'Chained rotating arrows with tip tracing the signal' : 'Flechas giratorias encadenadas cuya punta recorre la señal'}>
            {chain.arrows.map((a, i) => (
              <Parametric key={`c${i}`} f={(s) => [a.from[0] + a.r * Math.cos(s), a.from[1] + a.r * Math.sin(s)]} t={[0, TWO_PI]} color="var(--ink-3)" width={0.75} opacity={0.35} />
            ))}
            {mounted && chain.arrows.map((a, i) => (
              <Arrow key={`a${i}`} from={a.from} to={a.to} color={a.neg ? ROLE.e1 : ROLE.u} width={Math.max(1.5, 2.8 - i * 0.12)} />
            ))}
            <PointMark at={[chain.tip[0], 0]} color="var(--accent)" r={5} label="\hat{x}(t)" labelOffset={[10, -12]} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'signal $\\vb{x}$' : 'señal $\\vb{x}$', color: ROLE.u, kind: 'line' },
            { label: english ? 'reconstruction $\\hat{\\vb{x}}$' : 'reconstrucción $\\hat{\\vb{x}}$', color: ROLE.w, kind: 'line' },
            { label: english ? 'counterclockwise ($+m$)' : 'giro antihorario ($+m$)', color: ROLE.u, kind: 'arrow' },
            { label: english ? 'clockwise ($-m$)' : 'giro horario ($-m$)', color: ROLE.e1, kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
