import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { buildFlame, SCRIPT, fmtMs, num, pct, px, useNarrow, useWidth, type FlameNode, type ProfMode } from './lib';

/*
  Interactivo 1 de m00-l17: explorador de flame graphs.
  Pregunta: ¿dónde se va el tiempo del script y cuánto se puede fiar uno de lo que dice cada perfilador?
  El perfil del script de la lección (preparar datos con NumPy, un k-medias con bucles de Python) como flame graph:
  la anchura de cada marco es su tiempo acumulado, la parte que no tapan sus hijos es su tiempo propio. Se puede ver
  la verdad, lo que mediría cProfile (cada llamada suma una sobrecarga fija h a la función llamada) y lo que mediría
  py-spy (muestras de la pila tomadas al azar en el tiempo real, sin sobrecarga pero con ruido binomial). Pulsar un
  marco hace zoom sobre él; la tabla ordena por tiempo propio o acumulado, como pstats.
*/

type View = 'self' | 'cum';

const MODE_LABEL: Record<ProfMode, string> = { real: 'Verdad', cprofile: 'cProfile', pyspy: 'py-spy' };

export default function FlameGraphExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const modeLabel = english ? { real: 'Ground truth', cprofile: 'cProfile', pyspy: 'py-spy' } : MODE_LABEL;
  const [mode, setMode] = useState<ProfMode>('cprofile');
  const [view, setView] = useState<View>('self');
  const [h, setH] = useState(0.8);
  const [secs, setSecs] = useState(10);
  const [rate, setRate] = useState<'10' | '100' | '1000'>('100');
  const [native, setNative] = useState(false);
  const [seed, setSeed] = useState(1);
  const [zoomId, setZoomId] = useState<string>('r');
  const [selId, setSelId] = useState<string>('r.1.0.1.0.0');
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(700);

  const samples = secs * Number(rate);
  const fl = useMemo(() => buildFlame(SCRIPT, mode, { h, samples, seed, native }), [mode, h, samples, seed, native]);
  const truth = useMemo(() => buildFlame(SCRIPT, 'real', { h: 0, samples: 0, seed: 0 }), []);
  const byId = (id: string, f = fl) => f.nodes.find((n) => n.id === id) ?? f.root;
  const zoom = byId(zoomId);
  const sel = byId(selId);
  const selTrue = byId(selId, truth);

  const total = fl.root.cum;
  const frac = (n: FlameNode, v: View) => (total > 0 ? (v === 'self' ? n.self : n.cum) / total : 0);
  const fracTrue = (n: FlameNode, v: View) => (v === 'self' ? n.selfReal : n.cumReal) / truth.root.cum;

  // geometría del flame graph (raíz abajo)
  const rowH = narrow ? 20 : 22;
  const H = fl.depth * rowH + 8;
  const zx0 = zoom.x0;
  const zx1 = Math.max(zoom.x1, zoom.x0 + 1e-9);
  const sx = (x: number) => px(((x - zx0) / (zx1 - zx0)) * (W - 2) + 1);
  const yOf = (d: number) => px(H - 4 - (d + 1) * rowH);
  const isAncestor = (a: FlameNode, b: FlameNode) => {
    for (let p: FlameNode | null = b; p; p = p.parent) if (p === a) return true;
    return false;
  };
  const inflation = (n: FlameNode) => (n.selfReal > 0 ? n.self / n.selfReal : 1);

  const color = (n: FlameNode) => {
    if (mode === 'cprofile' && inflation(n) > 1.8) return 'var(--viz-8)';
    if (n.c) return 'var(--viz-2)';
    return 'var(--viz-1)';
  };

  const ranking = useMemo(
    () => [...fl.nodes].filter((n) => n.cum > 0 || n.cumReal > 0).sort((a, b) => (view === 'self' ? b.self - a.self : b.cum - a.cum)).slice(0, narrow ? 6 : 8),
    [fl, view, narrow],
  );

  const se = mode === 'pyspy' ? Math.sqrt((frac(sel, view) * (1 - frac(sel, view))) / Math.max(1, fl.samples)) : 0;
  const kmeans = byId('r.1');
  const kmeansTrue = byId('r.1', truth);
  const kmeansCalls = useMemo(() => truth.nodes.filter((n) => n.id.startsWith('r.1')).reduce((a, n) => a + n.calls, 0), [truth]);

  const insight = (() => {
    if (english) {
      if (mode === 'cprofile') return { tone: 'warn' as const, text: `With cProfile, \`kmeans_lento\` appears to take ${pct(frac(kmeans, 'cum'), 0)} of the program; in reality it takes ${pct(fracTrue(kmeansTrue, 'cum'), 0)}. Each of its ${thousands(kmeansCalls)} calls per run incurs overhead $h$, and the program takes ${fmtMs(fl.wall)} instead of ${fmtMs(fl.wallReal)}.` };
      if (mode === 'pyspy') return { tone: 'info' as const, text: `${num(fl.samples, 0)} samples: each fraction has typical error up to $\\sqrt{p(1-p)/N} \\le ${num(50 / Math.sqrt(fl.samples), 1)}$ points. Without \`--native\`, time in C functions is attributed to their caller.` };
      return { tone: 'good' as const, text: `Ground truth: ${pct(fracTrue(byId('r.0', truth), 'cum'), 0)} of the time is in \`preparar\`, NumPy generating and standardizing data; pure-Python k-means takes only ${pct(fracTrue(kmeansTrue, 'cum'), 0)}.` };
    }
    if (mode === 'cprofile')
      return {
        tone: 'warn' as const,
        text: `Con cProfile, \`kmeans_lento\` parece el ${pct(frac(kmeans, 'cum'), 0)} del programa; en realidad es el ${pct(fracTrue(kmeansTrue, 'cum'), 0)}. Sus ${thousands(kmeansCalls)} llamadas por ejecución pagan cada una la sobrecarga $h$, y el programa tarda ${fmtMs(fl.wall)} en lugar de ${fmtMs(fl.wallReal)}.`,
      };
    if (mode === 'pyspy')
      return {
        tone: 'info' as const,
        text: `${num(fl.samples, 0)} muestras: cada fracción tiene un error típico de hasta $\\sqrt{p(1-p)/N} \\le ${num(50 / Math.sqrt(fl.samples), 1)}$ puntos. Sin \`--native\`, el tiempo de las funciones de C se atribuye a quien las llama.`,
      };
    return { tone: 'good' as const, text: `La verdad: el ${pct(fracTrue(byId('r.0', truth), 'cum'), 0)} del tiempo está en \`preparar\`, NumPy generando y estandarizando datos; el k-medias en Python puro es solo el ${pct(fracTrue(kmeansTrue, 'cum'), 0)}.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMode('cprofile');
        setView('self');
        setH(0.8);
        setSecs(10);
        setRate('100');
        setNative(false);
        setSeed(1);
        setZoomId('r');
        setSelId('r.1.0.1.0.0');
      }}
      hint={english ? 'Select a frame to zoom in (select the base to return). Compare the three profilers in the same view.' : 'Pulsa un marco para seleccionarlo y hacer zoom (pulsa la base para volver). Compara los tres perfiladores con la misma vista.'}
      controls={
        <>
          <Segmented label={english ? 'Profiler' : 'Perfilador'} value={mode} options={(['real', 'cprofile', 'pyspy'] as ProfMode[]).map((m) => ({ value: m, label: modeLabel[m] }))} onChange={setMode} />
          <Segmented
            label={english ? 'Sort table by' : 'Ordenar la tabla por'}
            value={view}
            options={[
              { value: 'self', label: english ? 'self time' : 'tiempo propio' },
              { value: 'cum', label: english ? 'cumulative' : 'acumulado' },
            ]}
            onChange={setView}
          />
          {mode === 'cprofile' && <Slider label={english ? 'Overhead $h$' : 'Sobrecarga $h$'} value={h} min={0.1} max={3} step={0.05} onChange={setH} format={(v) => `${num(v, 2)} µs`} color="var(--viz-8)" />}
          {mode === 'pyspy' && (
            <>
              <Slider label={english ? 'Sampling duration' : 'Duración del muestreo'} value={secs} min={1} max={60} step={1} onChange={setSecs} format={(v) => `${v} s`} />
              <Segmented label={english ? 'Frequency (--rate)' : 'Frecuencia (--rate)'} value={rate} options={['10', '100', '1000'].map((v) => ({ value: v as '10' | '100' | '1000', label: `${v} Hz` }))} onChange={setRate} />
              <Toggle label={english ? '--native (show C frames)' : '--native (ver marcos de C)'} checked={native} onChange={setNative} color="var(--viz-2)" />
              <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another run' : 'Otra ejecución'}</Button>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Selected frame' : 'Marco seleccionado'} value={sel.name} emphasis />
          <Readout label={english ? 'Calls per run' : 'Llamadas por ejecución'} value={mode === 'pyspy' ? (english ? 'py-spy does not count calls' : 'py-spy no las cuenta') : num(sel.calls, 0)} />
          <Readout label={english ? `${view === 'self' ? 'Self' : 'Cumulative'} time according to ${modeLabel[mode]}` : `Tiempo ${view === 'self' ? 'propio' : 'acumulado'} según ${modeLabel[mode]}`} value={`${pct(frac(sel, view))}${mode === 'pyspy' ? ` ± ${num(100 * se, 1)}` : ''}`} />
          <Readout label={english ? `Actual ${view === 'self' ? 'self' : 'cumulative'} time` : `Tiempo ${view === 'self' ? 'propio' : 'acumulado'} real`} value={pct(fracTrue(selTrue, view))} />
          {mode === 'cprofile' && <Readout label={english ? 'Self-time inflation' : 'Inflación del tiempo propio'} value={`×${num(inflation(sel), 2)}`} />}
          <Readout label={english ? 'Duration of one run' : 'Duración de una ejecución'} value={mode === 'cprofile' ? `${fmtMs(fl.wall)} (×${num(fl.wall / fl.wallReal, 2)})` : fmtMs(fl.wallReal)} />
          <Callout tone={insight.tone}>
            <RichText text={insight.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? `Script flame graph according to ${modeLabel[mode]}` : `Flame graph del script según ${modeLabel[mode]}`} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {fl.nodes.map((n) => {
            const anc = isAncestor(n, zoom) && n !== zoom;
            const inZoom = isAncestor(zoom, n);
            if ((!anc && !inZoom) || n.hidden) return null;
            const a = anc ? zx0 : n.x0;
            const b = anc ? zx1 : n.x1;
            const x = sx(a);
            const w = px(sx(b) - sx(a));
            if (w < 0.5) return null;
            const yy = yOf(n.depth);
            // parte propia: el tramo que no tapan los hijos, a la derecha
            const childEnd = n.children.length ? n.children[n.children.length - 1].x1 : n.x0;
            const selfX = anc ? x : sx(childEnd);
            const selfW = anc ? 0 : px(sx(n.x1) - sx(childEnd));
            const c = color(n);
            const isSel = n.id === sel.id;
            const lbl = `${n.name} ${pct(frac(n, 'cum'), 0)}`;
            const maxChars = Math.floor((w - 6) / 6.3);
            const text = maxChars >= lbl.length ? lbl : maxChars >= n.name.length ? n.name : maxChars >= 4 ? `${n.name.slice(0, maxChars - 1)}…` : '';
            return (
              <g
                key={n.id}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setSelId(n.id);
                  setZoomId(n.id === zoom.id ? (n.parent?.id ?? 'r') : n.id);
                }}
              >
                <title>{english ? `${n.name}: self ${pct(frac(n, 'self'))}, cumulative ${pct(frac(n, 'cum'))}` : `${n.name}: propio ${pct(frac(n, 'self'))}, acumulado ${pct(frac(n, 'cum'))}`}</title>
                <rect x={x} y={yy} width={w} height={rowH - 2} rx={2} fill={c} opacity={anc ? 0.35 : view === 'self' ? 0.32 : 0.8} stroke={isSel ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={isSel ? 1.6 : 1} />
                {view === 'self' && !anc && selfW > 0.5 && <rect x={selfX} y={yy} width={selfW} height={rowH - 2} fill={c} opacity={0.95} pointerEvents="none" />}
                {text && (
                  <text x={px(x + 4)} y={px(yy + (rowH - 2) / 2)} dominantBaseline="middle" fontSize={11} fill="var(--ink)" pointerEvents="none" style={{ fontFamily: 'var(--font-mono)' }}>
                    {text}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'Python function' : 'función de Python', color: 'var(--viz-1)', kind: 'area' },
            { label: english ? 'C function (NumPy, builtins)' : 'función de C (NumPy, builtins)', color: 'var(--viz-2)', kind: 'area' },
            ...(mode === 'cprofile' ? [{ label: english ? 'self time inflated over ×1.8' : 'tiempo propio inflado más de ×1.8', color: 'var(--viz-8)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem', display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.15rem 0.6rem', font: '400 0.8rem/1.35 var(--font-sans)', color: 'var(--ink-2)' }}>
        <div style={{ fontWeight: 600 }}>{english ? (view === 'self' ? 'Top by self time (tottime)' : 'Top by cumulative time (cumtime)') : (view === 'self' ? 'Top por tiempo propio (tottime)' : 'Top por acumulado (cumtime)')}</div>
        <div style={{ fontWeight: 600 }}>{modeLabel[mode]}</div>
        <div style={{ fontWeight: 600 }}>{english ? 'ground truth' : 'verdad'}</div>
        {ranking.map((n) => {
          const t = byId(n.id, truth);
          const fm = frac(n, view);
          const ft = fracTrue(t, view);
          return (
            <Row key={n.id} name={n.name} fm={fm} ft={ft} color={color(n)} active={n.id === sel.id} onClick={() => setSelId(n.id)} />
          );
        })}
      </div>
    </Widget>
  );
}

/** 49513 → «49 513» (espacio fino como separador de miles). */
function thousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function Bar({ f, color }: { f: number; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
      <div style={{ flex: '1 1 auto', minWidth: 0, height: 8, background: 'var(--surface-sunken)', borderRadius: 2 }}>
        <div style={{ width: `${Math.min(100, Math.max(0, 100 * f))}%`, height: '100%', background: color, borderRadius: 2 }} />
      </div>
      <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: '2.9em', textAlign: 'right' }}>{pct(f, 1)}</span>
    </div>
  );
}

function Row({ name, fm, ft, color, active, onClick }: { name: string; fm: number; ft: number; color: string; active: boolean; onClick: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        style={{ all: 'unset', cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: '0.78rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, color: active ? 'var(--ink)' : 'var(--ink-2)', fontWeight: active ? 600 : 400 }}
      >
        {name}
      </button>
      <Bar f={fm} color={color} />
      <Bar f={ft} color="var(--ink-3)" />
    </>
  );
}
