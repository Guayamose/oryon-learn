import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { breakEven, compiledTime, fmtSec, num, px, niceTicks, useWidth, useNarrow, type ModeCfg } from './lib';

/*
  Interactivo 3 de m00-l18: ¿cuándo compensa compilar?
  Pregunta: ¿a partir de cuántos pasos recupera torch.compile su coste inicial, y cuándo no lo recupera nunca?
  Tiempo acumulado frente a número de pasos para eager (pendiente t_e) y para cada modo de compilación (ordenada en
  el origen C, pendiente t_e / aceleración y un escalón de coste ρC cada k pasos si las formas cambian). El lector
  ajusta los parámetros del modo elegido, la frecuencia y el coste de las recompilaciones y el horizonte, y ve el
  punto de equilibrio C / (t_e − t_c) y la condición t_c + C_r / k < t_e sin la que la curva compilada no cruza nunca.
*/

type Mode = 'default' | 'ro' | 'ma';
const MODES: { id: Mode; label: string; color: string }[] = [
  { id: 'default', label: 'default', color: 'var(--viz-3)' },
  { id: 'ro', label: 'reduce-overhead', color: 'var(--viz-2)' },
  { id: 'ma', label: 'max-autotune', color: 'var(--viz-7)' },
];
const C_EAGER = 'var(--viz-1)';

type Preset = 'largo' | 'notebook' | 'inferencia' | 'formas';
interface State {
  te: number; // ms por paso en eager
  nMax: number;
  kIdx: number; // índice en K_STEPS (0: nunca)
  rho: number; // coste de recompilar como fracción de la compilación inicial
  modes: Record<Mode, ModeCfg>;
}
const TRAIN: Record<Mode, ModeCfg> = { default: { compile: 30, speedup: 1.25 }, ro: { compile: 45, speedup: 1.4 }, ma: { compile: 240, speedup: 1.5 } };
const PRESETS: Record<Preset, State> = {
  largo: { te: 100, nMax: 10000, kIdx: 0, rho: 0.5, modes: TRAIN },
  notebook: { te: 100, nMax: 300, kIdx: 0, rho: 0.5, modes: TRAIN },
  inferencia: { te: 2, nMax: 100000, kIdx: 0, rho: 0.5, modes: { default: { compile: 20, speedup: 1.2 }, ro: { compile: 25, speedup: 3 }, ma: { compile: 180, speedup: 3.2 } } },
  formas: { te: 100, nMax: 10000, kIdx: 3, rho: 0.5, modes: TRAIN },
};
const PRESET_TEXT: Record<Preset, string> = {
  largo: 'Entrenamiento largo con formas fijas: los tres modos acaban compensando, cada uno a partir de su punto de equilibrio.',
  notebook: 'Prototipo de 300 pasos en el notebook: ningún modo recupera su compilación. Compila cuando el código esté estable y el experimento sea largo.',
  inferencia: 'Inferencia con lotes pequeños: el paso está dominado por la sobrecarga de lanzamiento y los CUDA Graphs de reduce-overhead la eliminan; default gana poco por paso y tarda tres veces más en amortizarse, y max-autotune no se amortiza en 100 000 llamadas.',
  formas: 'Formas que cambian cada 50 pasos sin dimensiones dinámicas: cada recompilación cuesta más de lo que ahorran 50 pasos y la curva compilada se aleja de eager.',
};

/** valores de k que ofrece el deslizador (0: nunca) */
const K_STEPS = [0, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
const kOf = (i: number) => K_STEPS[Math.max(0, Math.min(K_STEPS.length - 1, Math.round(i)))];
/** entero con separador de miles por espacio (norma del español: 1500, 10 000) */
const fmtInt = (n: number) => {
  const s = String(Math.round(n));
  return s.length > 4 ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : s;
};

export default function CompileAmortization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const presetTextEn: Record<Preset, string> = { largo: 'Long training with fixed shapes: all three modes eventually pay off, each after its own break-even point.', notebook: 'A 300-step notebook prototype: no mode recovers compilation cost. Compile once code is stable and the experiment is long.', inferencia: 'Small-batch inference is dominated by launch overhead, which reduce-overhead CUDA Graphs eliminate; default gains little per step and takes three times longer to amortize, while max-autotune does not pay off in 100,000 calls.', formas: 'Shapes change every 50 steps without dynamic dimensions: recompilation costs more than 50 steps save, so compiled execution diverges from eager.' };
  const [preset, setPreset] = useState<Preset>('largo');
  const [st, setSt] = useState<State>(PRESETS.largo);
  const [mode, setMode] = useState<Mode>('default');
  const [view, setView] = useState<'selected' | 'all'>('selected');
  const visibleModes = view === 'all' ? MODES : MODES.filter((m) => m.id === mode);
  const [ref, W] = useWidth<HTMLDivElement>(700);
  const narrow = useNarrow();

  const te = st.te / 1000; // s
  const k = kOf(st.kIdx);
  const crOf = (m: Mode) => st.rho * st.modes[m].compile;
  const sel = st.modes[mode];
  const tc = te / sel.speedup;
  const be = useMemo(() => Object.fromEntries(MODES.map((m) => [m.id, breakEven(te, st.modes[m.id], k, crOf(m.id), st.nMax)])) as Record<Mode, { n: number | null; never: boolean }>, [st, te, k]);

  // geometría
  const PL = narrow ? 44 : 56;
  const PR = 12;
  const PT = 14;
  const PB = 34;
  const H = narrow ? 260 : 320;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  // la escala vertical la fijan eager y el modo seleccionado; los otros modos se recortan en el borde del gráfico
  const yMax = Math.max(st.nMax * te, compiledTime(st.nMax, te, st.modes[mode], k, crOf(mode)), ...MODES.map((m) => st.modes[m.id].compile)) * 1.08;
  const sx = (n: number) => px(PL + (iw * n) / st.nMax);
  const sy = (t: number) => px(PT + ih - (ih * Math.min(t, yMax * 3)) / yMax);
  const xt = niceTicks(st.nMax, narrow ? 3 : 5);
  const yUnit = yMax >= 7200 ? 3600 : yMax >= 180 ? 60 : 1;
  const yt = niceTicks(yMax / yUnit, 4).map((v) => v * yUnit);
  const yLab = (t: number) => (yUnit === 3600 ? `${num(t / 3600, t / 3600 < 10 ? 1 : 0)} h` : yUnit === 60 ? `${num(t / 60, 0)} min` : `${num(t, 0)} s`);
  const xLab = (n: number) => (n >= 1000 ? `${num(n / 1000, n % 1000 === 0 ? 0 : 1)} k` : String(n));

  const exact = k > 0 && st.nMax / k <= 400;
  const pathFor = (m: ModeCfg, cr: number) => {
    if (!exact) {
      const pts = [0, st.nMax].map((n) => {
        const t = m.compile + n * (te / m.speedup) + (k > 0 ? (n * cr) / k : 0);
        return `${sx(n)} ${sy(t)}`;
      });
      return `M ${pts[0]} L ${pts[1]}`;
    }
    let d = `M ${sx(0)} ${sy(m.compile)}`;
    for (let j = 1; j * k <= st.nMax; j++) {
      const n = j * k;
      d += ` L ${sx(n)} ${sy(compiledTime(n - 1e-9, te, m, k, cr) + (te / m.speedup) * 1e-9)} L ${sx(n)} ${sy(compiledTime(n, te, m, k, cr))}`;
    }
    d += ` L ${sx(st.nMax)} ${sy(compiledTime(st.nMax, te, m, k, cr))}`;
    return d;
  };

  const set = (p: Partial<State>) => setSt((s) => ({ ...s, ...p }));
  const setModeCfg = (p: Partial<ModeCfg>) => setSt((s) => ({ ...s, modes: { ...s.modes, [mode]: { ...s.modes[mode], ...p } } }));

  const endE = st.nMax * te;
  const endC = compiledTime(st.nMax, te, sel, k, crOf(mode));
  const avgSlope = tc + (k > 0 ? crOf(mode) / k : 0);
  const compileShare = (sel.compile + (k > 0 ? Math.floor(st.nMax / k) * crOf(mode) : 0)) / endC;
  const b = be[mode];
  const kMin = te > tc ? crOf(mode) / (te - tc) : Infinity;

  const status = (() => {
    if (english) {
      if (sel.speedup <= 1) return { tone: 'warn' as const, text: 'With speedup ≤ 1, the compiled mode is slower per step and never pays off, regardless of experiment length.' };
      if (k > 0 && avgSlope >= te) return { tone: 'warn' as const, text: `Never pays off: the compiled average per step is $t_c + C_r/k = ${num(tc * 1000, 1)} + ${num((crOf(mode) / k) * 1000, 1)} = ${num(avgSlope * 1000, 1)}$ ms, exceeding eager's ${num(st.te, 1)} ms. More than $C_r/(t_e - t_c) \\approx ${num(kMin, 0)}$ steps between recompilations are needed, or eliminate recompilations with dynamic dimensions or fixed-size padding.` };
      if (b.n === null) return { tone: 'info' as const, text: `Break-even ${k > 0 ? 'with recompilations' : `$C/(t_e - t_c) \\approx ${num(sel.compile / (te - tc), 0)}$ steps`} lies beyond the horizon: after ${xLab(st.nMax)} steps, ${MODES.find((m) => m.id === mode)!.label} costs ${fmtSec(endC - endE)} more than eager.` };
      return { tone: 'good' as const, text: `${MODES.find((m) => m.id === mode)!.label} catches eager at step ${fmtInt(b.n)}${k === 0 ? `, which is $\\lceil C/(t_e - t_c) \\rceil = \\lceil ${num(sel.compile, sel.compile < 10 ? 2 : 0)}\\text{ s} / ${num((te - tc) * 1000, (te - tc) * 1000 < 1 ? 3 : 1)}\\text{ ms} \\rceil$` : ''}. Each subsequent step saves ${num((te - avgSlope) * 1000, 1)} ms${k > 0 ? ' on average' : ''}: ${fmtSec(endE - endC)} less over ${xLab(st.nMax)} steps.` };
    }
    if (sel.speedup <= 1) return { tone: 'warn' as const, text: 'Con aceleración ≤ 1, el modo compilado es más lento por paso: no compensa nunca, por largo que sea el experimento.' };
    if (k > 0 && avgSlope >= te)
      return {
        tone: 'warn' as const,
        text: `Nunca compensa: cada paso compilado cuesta en promedio $t_c + C_r/k = ${num(tc * 1000, 1)} + ${num((crOf(mode) / k) * 1000, 1)} = ${num(avgSlope * 1000, 1)}$ ms, más que los ${num(st.te, 1)} ms de eager. Haría falta que entre dos recompilaciones hubiera más de $C_r/(t_e - t_c) \\approx ${num(kMin, 0)}$ pasos, o eliminar las recompilaciones (dimensiones dinámicas, rellenar a tamaños fijos).`,
      };
    if (b.n === null) return { tone: 'info' as const, text: `El punto de equilibrio, ${k > 0 ? 'con las recompilaciones' : `$C/(t_e - t_c) \\approx ${num(sel.compile / (te - tc), 0)}$ pasos`}, queda más allá del horizonte: en ${xLab(st.nMax)} pasos, compilar con ${MODES.find((m) => m.id === mode)!.label} cuesta ${fmtSec(endC - endE)} más que eager.` };
    return {
      tone: 'good' as const,
      text: `${MODES.find((m) => m.id === mode)!.label} alcanza a eager en el paso ${fmtInt(b.n)}${k === 0 ? `, que es $\\lceil C/(t_e - t_c) \\rceil = \\lceil ${num(sel.compile, sel.compile < 10 ? 2 : 0)}\\text{ s} / ${num((te - tc) * 1000, (te - tc) * 1000 < 1 ? 3 : 1)}\\text{ ms} \\rceil$` : ''}. A partir de ahí cada paso ahorra ${num((te - avgSlope) * 1000, 1)} ms${k > 0 ? ' en promedio' : ''}: en ${xLab(st.nMax)} pasos, ${fmtSec(endE - endC)} menos.`,
    };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPreset('largo');
        setSt(PRESETS.largo);
        setMode('default');
        setView('selected');
      }}
      hint={english ? 'Choose a scenario, then adjust the selected mode’s speedup and compilation cost. Enable recompilations and find the frequency at which the compiled curve no longer crosses.' : 'Elige un escenario y después mueve la aceleración y el coste de compilar del modo seleccionado. Activa las recompilaciones y busca la frecuencia a partir de la cual la curva compilada ya no cruza.'}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Segmented
              label={english ? 'Scenario' : 'Escenario'}
              value={preset}
              options={[
                { value: 'largo', label: english ? 'long training' : 'entrenamiento largo' },
                { value: 'notebook', label: english ? 'prototype' : 'prototipo' },
                { value: 'inferencia', label: english ? 'inference' : 'inferencia' },
                { value: 'formas', label: english ? 'changing shapes' : 'formas cambiantes' },
              ]}
              onChange={(p) => {
                setPreset(p);
                setSt(PRESETS[p]);
              }}
            />
          </div>
          <Slider label={english ? 'Eager step, $t_e$' : 'Paso en eager, $t_e$'} value={Math.log10(st.te)} min={-0.3} max={2.7} step={0.01} onChange={(v) => set({ te: Number((10 ** v).toPrecision(3)) })} format={() => `${num(st.te, st.te < 10 ? 2 : 0)} ms`} color={C_EAGER} />
          <Slider label={english ? 'Horizon (steps)' : 'Horizonte (pasos)'} value={Math.log10(st.nMax)} min={2} max={5} step={0.01} onChange={(v) => set({ nMax: Math.round(10 ** v) })} format={() => fmtInt(st.nMax)} />
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Segmented label={english ? 'Mode to adjust' : 'Modo que ajustas'} value={mode} options={MODES.map((m) => ({ value: m.id, label: m.label }))} onChange={setMode} />
          </div>
          <Segmented label={english ? 'Curves shown' : 'Curvas mostradas'} value={view} options={[{value:'selected',label:english ? 'Selected mode' : 'Modo elegido'},{value:'all',label:english ? 'All modes' : 'Todos los modos'}]} onChange={setView} />
          <Slider label={english ? 'Initial compilation, $C$' : 'Compilación inicial, $C$'} value={Math.log10(sel.compile)} min={0} max={2.9} step={0.01} onChange={(v) => setModeCfg({ compile: Number((10 ** v).toPrecision(3)) })} format={() => fmtSec(sel.compile)} color={MODES.find((m) => m.id === mode)!.color} />
          <Slider label={english ? 'Speedup per step, $t_e/t_c$' : 'Aceleración por paso, $t_e/t_c$'} value={sel.speedup} min={0.8} max={4} step={0.05} onChange={(v) => setModeCfg({ speedup: v })} format={(v) => `×${num(v, 2)}`} color={MODES.find((m) => m.id === mode)!.color} />
          <Slider label={english ? 'Recompile every $k$ steps' : 'Recompilación cada $k$ pasos'} value={st.kIdx} min={0} max={10} step={1} onChange={(v) => set({ kIdx: v })} format={(v) => (v === 0 ? (english ? 'never' : 'nunca') : fmtInt(kOf(v)))} color="var(--viz-8)" />
          <Slider label={english ? 'Recompilation cost, $C_r/C$' : 'Coste de recompilar, $C_r/C$'} value={st.rho} min={0.1} max={1} step={0.05} onChange={(v) => set({ rho: v })} format={(v) => `${num(v, 2)} (${fmtSec(v * sel.compile)})`} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Compiled step, $t_c$' : 'Paso compilado, $t_c$'} value={`${num(tc * 1000, tc * 1000 < 10 ? 2 : 1)} ms`} />
          <Readout label={english ? 'Break-even point' : 'Punto de equilibrio'} value={b.never || sel.speedup <= 1 ? (english ? 'never' : 'nunca') : b.n === null ? (english ? 'beyond horizon' : 'más allá del horizonte') : `${fmtInt(b.n)} ${english ? 'steps' : 'pasos'}`} emphasis />
          <Readout label={english ? `Difference after ${xLab(st.nMax)} steps (eager − compiled)` : `Diferencia a ${xLab(st.nMax)} pasos (eager − compilado)`} value={`${endE >= endC ? '' : '−'}${fmtSec(Math.abs(endE - endC))}`} emphasis />
          <Readout label={english ? 'Fraction of time compiling' : 'Fracción del tiempo compilando'} value={`${num(100 * compileShare, 1)} %`} />
          {MODES.filter((m) => m.id !== mode).map((m) => (
            <Readout key={m.id} label={english ? `${m.label} break-even` : `Equilibrio de ${m.label}`} value={be[m.id].never ? (english ? 'never' : 'nunca') : be[m.id].n === null ? (english ? 'beyond horizon' : 'más allá') : `${fmtInt(be[m.id].n!)} ${english ? 'steps' : 'pasos'}`} color={m.color} />
          ))}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 0.35rem', font: '400 0.8rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>{english ? presetTextEn[preset] : PRESET_TEXT[preset]}</p>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%', fontFamily: 'var(--font-sans)' }} role="img" aria-label={english ? 'Cumulative time versus steps for eager and three compilation modes' : 'Tiempo acumulado frente a número de pasos para eager y tres modos de compilación'}>
          {yt.map((t) => (
            <g key={`y${t}`}>
              <line x1={PL} x2={PL + iw} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" />
              <text x={PL - 6} y={sy(t) + 4} textAnchor="end" fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                {yLab(t)}
              </text>
            </g>
          ))}
          {xt.map((n) => (
            <g key={`x${n}`}>
              <line x1={sx(n)} x2={sx(n)} y1={PT} y2={PT + ih} stroke="var(--viz-grid)" />
              <text x={sx(n)} y={PT + ih + 14} textAnchor={n === 0 ? 'start' : 'middle'} fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                {xLab(n)}
              </text>
            </g>
          ))}
          <text x={PL + iw} y={H - 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {english ? 'steps' : 'pasos'}
          </text>
          <text x={PL} y={PT - 3} fontSize={11} fill="var(--ink-2)">
            {english ? 'cumulative time' : 'tiempo acumulado'}
          </text>
          {/* eager */}
          <line x1={sx(0)} y1={sy(0)} x2={sx(st.nMax)} y2={sy(endE)} stroke={C_EAGER} strokeWidth={2.4} strokeDasharray="2 5" />
          {/* modos */}
          <defs>
            <clipPath id="l18a-clip">
              <rect x={PL} y={PT} width={px(iw)} height={px(ih)} />
            </clipPath>
          </defs>
          <g clipPath="url(#l18a-clip)">
          {visibleModes.map((m) => (
            <path key={m.id} d={pathFor(st.modes[m.id], crOf(m.id))} fill="none" stroke={m.color} strokeWidth={m.id === mode ? 2.6 : 1.6} strokeOpacity={m.id === mode ? 1 : 0.7} strokeDasharray={exact || k === 0 ? undefined : '6 3'} />
          ))}
          </g>
          {/* puntos de equilibrio */}
          {visibleModes.map((m) => {
            const r = be[m.id];
            if (r.n === null) return null;
            return <circle key={`b${m.id}`} cx={sx(r.n)} cy={sy(r.n * te)} r={m.id === mode ? 5 : 3.5} fill={m.color} stroke="var(--viz-surface)" strokeWidth={1.5} />;
          })}
          {view === 'selected' && <g fontSize={11} fontWeight={600} fill="var(--ink)" style={{paintOrder:'stroke',stroke:'var(--viz-surface)',strokeWidth:3}}>
            <text x={PL+5} y={PT+ih-5}>eager</text>
            <text x={PL+5} y={Math.max(PT+12,sy(sel.compile)-5)}>{MODES.find((m) => m.id === mode)!.label}</text>
          </g>}
          {b.n !== null && (
            <g>
              <line x1={sx(b.n)} x2={sx(b.n)} y1={sy(b.n * te)} y2={PT + ih} stroke={MODES.find((m) => m.id === mode)!.color} strokeDasharray="3 3" />
              <text
                x={sx(b.n) + (sx(b.n) > PL + iw - 110 ? -6 : 6)}
                y={PT + ih - 8}
                textAnchor={sx(b.n) > PL + iw - 110 ? 'end' : 'start'}
                fontSize={11}
                fontWeight={600}
                fill="var(--ink)"
                style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
              >
                {`n* = ${fmtInt(b.n)}`}
              </text>
            </g>
          )}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: 'eager', color: C_EAGER, kind: 'dash' },
              ...visibleModes.map((m) => ({ label: m.label, color: m.color, kind: 'line' as const })),
              ...(k > 0 && !exact ? [{ label: english ? 'average (steps too narrow to draw)' : 'promedio (escalones demasiado finos para dibujarlos)', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
