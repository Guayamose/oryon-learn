import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, Readout, Button, Callout, RichText } from '@/widgets/kit';
import { Frame, useNarrow, useWidth, panelTitle, scaleOf, f2, pctf, effects, simulateWinners, WIN_METHODS, type EffectMode, type WinMethod } from './lib';

/*
  Interactivo 1 de m05-l27: el intervalo del ganador.
  Pregunta: si elijo el mayor de m efectos estimados y le pongo su intervalo clásico, ¿cubre el efecto verdadero?
  Modelo: X_i ~ N(mu_i, 1) (cada media ya estandarizada), se selecciona i* = argmax X_i. Métodos:
  ingenuo X_{i*} ± 1.96; selectivo (normal truncada a [max_{j≠i*} X_j, ∞), lema poliédrico); división de muestras
  (fracción p para elegir, 1 − p para el intervalo); simultáneo de Bonferroni X_{i*} ± z_{1−α/(2m)}.
  Panel superior: los intervalos de 25 repeticiones centrados en su parámetro (lo que queda a la derecha del 0 es
  sobreestimación). Panel inferior: cobertura y anchura mediana en 2000 repeticiones.
*/

const R = 2000;
const ROWS = 25;
const XL = 8;

export const WIN_COLOR: Record<WinMethod, string> = {
  naive: 'var(--viz-2)',
  sel: 'var(--viz-7)',
  split: 'var(--viz-3)',
  bonf: 'var(--viz-1)',
};
const MISS = 'var(--viz-8)';
const NAME: Record<WinMethod, string> = {
  naive: 'Ingenuo',
  sel: 'Selectivo (normal truncada)',
  split: 'División de muestras',
  bonf: 'Simultáneo (Bonferroni)',
};

export default function WinnersInterval() {
  const narrow = useNarrow();
  const [mode, setMode] = useState<EffectMode>('null');
  const [size, setSize] = useState(3);
  const [m, setM] = useState(20);
  const [p, setP] = useState(0.5);
  const [seed, setSeed] = useState(7);
  const [ref, W] = useWidth<HTMLDivElement>(680, 280);

  const mu = useMemo(() => effects(mode, m, size), [mode, m, size]);
  const sim = useMemo(() => simulateWinners(seed * 7919 + 3, mu, p, R), [seed, mu, p]);

  const cols = narrow ? 2 : 4;
  const gap = 10;
  const pw = Math.floor((W - gap * (cols - 1)) / cols);
  const mF = { l: 6, r: 6, t: 4, b: 24 };

  const reset = () => {
    setMode('null');
    setSize(3);
    setM(20);
    setP(0.5);
    setSeed(7);
  };

  const panels: ReactNode[] = WIN_METHODS.map((k) => {
    const sx = scaleOf(-XL, XL, mF.l, pw - mF.r);
    const sy = (i: number) => mF.t + 6 + i * 9;
    const rows = sim.reps.slice(0, ROWS);
    const misses = rows.filter((r) => !(r.lo[k] <= r.target[k] && r.target[k] <= r.hi[k])).length;
    return (
      <div key={k} style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, color: WIN_COLOR[k], marginBottom: 0 }}>{NAME[k]}</div>
        <div style={{ ...panelTitle, fontWeight: 400, marginTop: 0 }}>{`${misses} de ${ROWS} fallan`}</div>
        <Frame
          width={pw}
          height={ROWS * 9 + 12 + mF.t + mF.b}
          m={mF}
          sx={sx}
          sy={(v) => v}
          xTicks={[-6, -3, 0, 3, 6].map((v) => ({ v, label: v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v)}` }))}
          yTicks={[]}
          yAxis={false}
          ariaLabel={`Intervalos del método ${NAME[k]} en ${ROWS} repeticiones, centrados en el parámetro que estiman`}
        >
          <line x1={sx(0)} x2={sx(0)} y1={mF.t} y2={mF.t + ROWS * 9 + 12} stroke="var(--ink-2)" strokeWidth={1.4} />
          {rows.map((r, i) => {
            const lo = r.lo[k] - r.target[k];
            const hi = r.hi[k] - r.target[k];
            const est = k === 'split' ? 0.5 * (r.lo[k] + r.hi[k]) - r.target[k] : 0.5 * (r.lo.naive + r.hi.naive) - r.target[k];
            const ok = lo <= 0 && 0 <= hi;
            const c = ok ? WIN_COLOR[k] : MISS;
            const y = sy(i);
            const a = Math.max(-XL, lo);
            const b = Math.min(XL, hi);
            return (
              <g key={i}>
                <line x1={sx(a)} x2={sx(b)} y1={y} y2={y} stroke={c} strokeWidth={ok ? 2.2 : 2.8} opacity={ok ? 0.8 : 1} />
                {lo < -XL && <path d={`M${sx(-XL)},${y} l5,-3 l0,6 z`} fill={c} />}
                {hi > XL && <path d={`M${sx(XL)},${y} l-5,-3 l0,6 z`} fill={c} />}
                {Math.abs(est) < XL && <circle cx={sx(est)} cy={y} r={1.9} fill="var(--viz-surface)" stroke={c} strokeWidth={1.2} />}
              </g>
            );
          })}
        </Frame>
      </div>
    );
  });

  const sel = sim.coverage;
  const msg =
    mode === 'null'
      ? `Todos los efectos son cero y el ganador sobreestima en promedio ${f2(sim.bias, 2)}: es lo que se espera del máximo de ${m} normales. El intervalo ingenuo cubre el ${pctf(sel.naive, 0)} de las veces; los otros tres, el 95 % salvo error de Monte Carlo.`
      : mode === 'one'
        ? `El efecto real se elige el ${pctf(sim.rightWinner, 0)} de las veces. Cuanto más claro es el ganador, menos importa la selección y más estrecho se vuelve el intervalo selectivo.`
        : `Con efectos escalonados el ganador es el mayor verdadero el ${pctf(sim.rightWinner, 0)} de las veces; el sesgo del ganador es ${f2(sim.bias, 2)}.`;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Cada fila es una repetición del experimento: el intervalo se dibuja restándole el efecto verdadero del elegido, así que la línea vertical es la verdad. Las filas rojas fallan. Cambia el escenario y observa qué métodos se adaptan."
      controls={
        <>
          <Segmented
            label="Efectos verdaderos"
            value={mode}
            options={[
              { value: 'null', label: 'Todos nulos' },
              { value: 'one', label: 'Uno destaca' },
              { value: 'spread', label: 'Escalonados' },
            ]}
            onChange={setMode}
          />
          <Slider
            label={mode === 'one' ? 'Tamaño $\\delta$ del efecto real' : 'Dispersión de los efectos'}
            value={size}
            min={0}
            max={mode === 'one' ? 6 : 3}
            step={0.1}
            disabled={mode === 'null'}
            onChange={setSize}
            format={(v) => f2(v, 1)}
          />
          <Slider label="Número de candidatos $m$" value={m} min={2} max={50} step={1} onChange={(v) => setM(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label="Fracción de datos para elegir (división)" value={p} min={0.2} max={0.8} step={0.05} onChange={setP} format={(v) => pctf(v, 0)} color={WIN_COLOR.split} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>Otras {R} repeticiones</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Sesgo del ganador $\E[X_{i^*} - \mu_{i^*}]$" value={f2(sim.bias, 3)} />
          <Readout label="Cobertura ingenua | selectiva" value={`${pctf(sel.naive, 1)} | ${pctf(sel.sel, 1)}`} emphasis />
          <Readout label="Cobertura división | simultánea" value={`${pctf(sel.split, 1)} | ${pctf(sel.bonf, 1)}`} />
          <Callout tone={sel.naive < 0.9 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `0.4rem ${gap}px` }}>{panels}</div>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={`Cobertura del parámetro seleccionado y anchura mediana en ${R} repeticiones (línea: 95 %)`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 13rem) minmax(0, 1fr) minmax(0, 9.5rem)', gap: narrow ? '0.15rem' : '0.35rem 0.8rem', alignItems: 'center' }}>
          {WIN_METHODS.map((k) => (
            <CoverageRow key={k} name={NAME[k]} color={WIN_COLOR[k]} cov={sim.coverage[k]} width={sim.medianWidth[k]} narrow={narrow} />
          ))}
        </div>
        <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.35rem' }}>
          <RichText text="Eje de los paneles: extremos del intervalo menos el efecto verdadero del candidato elegido. Las flechas indican que el intervalo sigue fuera del dibujo." />
        </div>
      </div>
    </Widget>
  );
}

function CoverageRow({ name, color, cov, width, narrow }: { name: string; color: string; cov: number; width: number; narrow: boolean }) {
  const bar = (
    <div style={{ position: 'relative', height: 14, background: 'var(--viz-grid)', borderRadius: 3, minWidth: 0 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(0, Math.min(1, cov)) * 100}%`, background: cov < 0.93 ? MISS : color /* 0.93: más de 4 errores de Monte Carlo por debajo del 95 % con 2000 repeticiones */, opacity: 0.85, borderRadius: 3 }} />
      <div style={{ position: 'absolute', left: '95%', top: -3, bottom: -3, width: 2, background: 'var(--ink)' }} />
    </div>
  );
  const label = (
    <div style={{ font: '600 0.8rem var(--font-sans)', color, minWidth: 0 }}>
      <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: color, marginRight: 6 }} />
      {name}
    </div>
  );
  const text = (
    <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums', minWidth: 0, whiteSpace: 'nowrap' }}>
      {`${pctf(cov, 1)} · anchura ${f2(width, 2)}`}
    </div>
  );
  if (narrow)
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, marginBottom: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, minWidth: 0 }}>
          {label}
          {text}
        </div>
        {bar}
      </div>
    );
  return (
    <>
      {label}
      {bar}
      {text}
    </>
  );
}

