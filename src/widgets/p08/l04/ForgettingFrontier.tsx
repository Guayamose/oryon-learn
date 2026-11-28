import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Readout, Select, Slider, Toggle, Callout, Legend, num, r2, useWidth } from '@/widgets/kit';
import { BIDERMAN_CODE, BIDERMAN_MATH, labSource, pareto, type FrontierPoint, type FrontierSource } from './lib';
import shortRun from './shortRun.json';

/**
 * Interactivo «Aprender frente a olvidar» (p08-l04).
 * Cada configuración de un barrido es un punto: ganancia en el dominio (y) frente a lo que conserva en tareas generales (x).
 * El lector filtra por rango, tasa y módulos (o método y épocas en los datos publicados), mueve el umbral de caída
 * declarado antes del barrido y ve la frontera de Pareto y la configuración que elige la regla.
 */

const SHORT = labSource(
  shortRun,
  'corto',
  'Ejecución corta de esta lección',
  `Laboratorio de esta lección, escala corta: Qwen2.5-0.5B-Instruct, una época, ${shortRun.meta.n_dev} avisos de desarrollo y ${shortRun.meta.generales.arc_easy} preguntas de ARC-Easy y de HellaSwag.`,
);
const BUILTIN: FrontierSource[] = [SHORT, BIDERMAN_CODE, BIDERMAN_MATH];

const EN_SOURCE_TITLES: Record<string, string> = {
  corto: 'Short run from this lesson',
  'biderman-code': 'Biderman et al., code',
  'biderman-math': 'Biderman et al., mathematics',
  propio: 'Your sweep',
};
const EN_PROVENANCE: Record<string, string> = {
  corto: `Short run from this lesson: Qwen2.5-0.5B-Instruct, one epoch, ${shortRun.meta.n_dev} development reports and ${shortRun.meta.generales.arc_easy} questions each from ARC-Easy and HellaSwag.`,
  'biderman-code': 'Biderman et al. (2024), Tables S5 and S6: Llama-2-7B fine-tuned on Magicoder-Evol-Instruct-110K.',
  'biderman-math': 'Biderman et al. (2024), Tables S7 and S8: Llama-2-7B fine-tuned on MetaMathQA.',
};
const EN_FACETS: Record<string, string> = { rank: 'Rank', lr: 'Learning rate', modules: 'Modules', method: 'Method', epochs: 'Epochs' };

type TaskView = 'peor' | 'arc' | 'hs';
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

function niceStep(span: number) {
  const raw = span / 5;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
}

export default function ForgettingFrontier({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sources, setSources] = useState<FrontierSource[]>(BUILTIN);
  const [srcKey, setSrcKey] = useState('biderman-code');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [task, setTask] = useState<TaskView>('peor');
  const [tau, setTau] = useState(shortRun.meta.umbral_pp);
  const [showCi, setShowCi] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);

  const src = sources.find((s) => s.key === srcKey) ?? sources[0];
  const isLab = src.xKind === 'delta-pp';
  const xLabel = en ? (isLab ? 'Change on general tasks (pp)' : 'Mean of HellaSwag, ARC-Challenge, and WinoGrande (%)') : src.xLabel;
  const yLabel = en && isLab ? 'Gain on development data (pp)' : src.yLabel;
  const pointLabel = (p: FrontierPoint) => {
    if (!en) return p.label;
    if (isLab) return `rank ${p.facets.rank}, rate ${p.facets.lr}, ${p.facets.modules}`;
    const epochs = p.facets.epochs;
    return `${p.facets.method}, ${epochs} ${epochs === '1' ? 'epoch' : 'epochs'}`;
  };
  const colorFacet = src.facets[src.facets.length - 1].key === 'modules' ? 'modules' : src.facets[0].key;
  const colorValues = [...new Set(src.points.map((p) => p.facets[colorFacet]))];

  // el eje x según la tarea elegida (solo en los barridos del laboratorio)
  const points: FrontierPoint[] = useMemo(
    () =>
      src.points
        .filter((p) => src.facets.every((f) => !filters[f.key] || filters[f.key] === 'todos' || p.facets[f.key] === filters[f.key]))
        .map((p) => {
          if (!isLab || task === 'peor' || !p.perTask) return p;
          const t = p.perTask[task];
          return { ...p, x: t.v, xLo: t.lo, xHi: t.hi };
        }),
    [src, filters, task, isLab],
  );
  const front = pareto(points).sort((a, b) => a.x - b.x);
  const frontIds = new Set(front.map((p) => p.id));
  // regla declarada: entre las que no caen más de τ en NINGUNA tarea, la de mayor ganancia
  const eligible = (p: FrontierPoint) => (p.perTask ? Object.values(p.perTask).every((t) => t.v >= -tau) : true);
  // desempate de la regla: menor rango y después menor tasa
  const chosen = isLab
    ? [...points]
        .filter(eligible)
        .sort((a, b) => b.y - a.y || Number(a.facets.rank) - Number(b.facets.rank) || Number(a.facets.lr) - Number(b.facets.lr))[0]
    : undefined;
  const sel = points.find((p) => p.id === selected) ?? chosen ?? points[0];

  // escalas
  const all = src.points.flatMap((p) => {
    const xs = [p.x, p.xLo ?? p.x, p.xHi ?? p.x, ...(p.perTask ? Object.values(p.perTask).flatMap((t) => [t.lo, t.hi]) : [])];
    return xs.map((x, i) => [x, i === 0 ? p.y : p.yLo ?? p.y, p.yHi ?? p.y] as const);
  });
  let x0 = Math.min(...all.map((a) => a[0]));
  let x1 = Math.max(...all.map((a) => a[0]));
  let y0 = Math.min(...all.map((a) => Math.min(a[1], a[2])));
  let y1 = Math.max(...all.map((a) => Math.max(a[1], a[2])));
  if (isLab) {
    x0 = Math.min(x0, -tau - 1);
    x1 = Math.max(x1, 1);
    y0 = Math.min(y0, 0);
  }
  const padX = (x1 - x0) * 0.06 || 1;
  const padY = (y1 - y0) * 0.08 || 1;
  x0 -= padX; x1 += padX; y0 -= padY; y1 += padY;

  const narrow = width < 520;
  const H = narrow ? 300 : 360;
  const M = { l: narrow ? 42 : 52, r: 14, t: 16, b: narrow ? 46 : 50 };
  const X = (v: number) => r2(M.l + ((v - x0) / (x1 - x0)) * (width - M.l - M.r));
  const Y = (v: number) => r2(H - M.b - ((v - y0) / (y1 - y0)) * (H - M.t - M.b));
  const sx = niceStep(x1 - x0);
  const sy = niceStep(y1 - y0);
  const ticks = (a: number, b: number, s: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(Number(v.toFixed(6)));
    return out;
  };

  async function load(file: File | undefined) {
    if (!file) return;
    try {
      const s = labSource(JSON.parse(await file.text()), 'propio', 'Tu barrido', `${en ? 'Loaded file' : 'Archivo cargado'}: ${file.name}.`);
      setSources([...BUILTIN, s]);
      setSrcKey('propio');
      setFilters({});
      setSelected(null);
      setError('');
    } catch {
      setError((en ? "The file does not match the frontera.json format written by the selection cell." : "El archivo no tiene el formato de frontera.json que escribe la celda de selección."));
    }
  }

  const facetOptions = (key: string) => {
    const vals = [...new Set(src.points.map((p) => p.facets[key]))];
    return [{ value: 'todos', label: (en ? "All" : "Todos") }, ...vals.map((v) => ({ value: v, label: v }))];
  };
  const sign = (v: number) => (v > 0 ? '+' : '') + num(v, 1);
  const ci = (p: FrontierPoint, axis: 'x' | 'y') => {
    const lo = axis === 'x' ? p.xLo : p.yLo;
    const hi = axis === 'x' ? p.xHi : p.yHi;
    return lo === undefined || hi === undefined ? '' : ` [${sign(lo)}, ${sign(hi)}]`;
  };

  return (
    <Widget
      layout="bottom"
      hint={isLab ? (en ? "Click a point to inspect its values. Move the threshold to see when the chosen configuration changes." : "Pulsa un punto para ver sus cifras. Mueve el umbral y mira cuándo cambia la elegida.") : (en ? "Click a point, then filter by method or epoch count to trace each trajectory." : "Pulsa un punto. Filtra por método o por épocas y sigue la trayectoria de cada uno.")}
      onReset={() => {
        setSources(BUILTIN);
        setSrcKey('biderman-code');
        setFilters({});
        setTask('peor');
        setTau(shortRun.meta.umbral_pp);
        setShowCi(true);
        setSelected(null);
        setError('');
      }}
      controls={
        <>
          <Select
            label={en ? "Data" : "Datos"}
            value={srcKey}
            onChange={(v) => {
              setSrcKey(v);
              setFilters({});
              setSelected(null);
            }}
            options={sources.map((s) => ({ value: s.key, label: en ? EN_SOURCE_TITLES[s.key] ?? s.title : s.title }))}
          />
          {src.facets.map((f) => (
            <Select
              key={f.key}
              label={en ? EN_FACETS[f.key] ?? f.label : f.label}
              value={filters[f.key] ?? 'todos'}
              onChange={(v) => setFilters({ ...filters, [f.key]: v })}
              options={facetOptions(f.key)}
            />
          ))}
          {isLab && (
            <Select
              label={en ? "Horizontal axis" : "Eje x"}
              value={task}
              onChange={setTask}
              options={[
                { value: 'peor', label: (en ? "Worse of the two tasks" : "La peor de las dos tareas") },
                { value: 'arc', label: 'ARC-Easy' },
                { value: 'hs', label: 'HellaSwag' },
              ]}
            />
          )}
          {isLab && <Slider label={en ? "Drop threshold $\\tau$ (pp)" : "Umbral de caída $\\tau$ (pp)"} value={tau} min={0} max={10} step={0.5} onChange={setTau} format={(v) => num(v, 1)} />}
          {isLab && <Toggle label={en ? "95% intervals" : "Intervalos del 95 %"} checked={showCi} onChange={setShowCi} />}
          <label style={{ display: 'grid', gap: 4, minWidth: 0, fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
            {en ? "Load your frontera.json" : "Cargar tu frontera.json"}
            <input
              type="file"
              accept=".json,application/json"
              style={{ minWidth: 0, maxWidth: '100%' }}
              onChange={(e) => {
                void load(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Visible configurations" : "Configuraciones visibles"} value={String(points.length)} />
          <Readout label={en ? "On the Pareto frontier" : "En la frontera de Pareto"} value={String(front.length)} color="var(--viz-5)" />
          {isLab && <Readout label={en ? "Chosen by the rule" : "Elegida por la regla"} value={chosen ? chosen.id : (en ? "none qualify" : "ninguna cumple")} emphasis />}
          {sel && <Readout label={en ? "Point" : "Punto"} value={pointLabel(sel)} />}
          {sel && <Readout label={isLab ? (en ? 'Gain on development data' : 'Ganancia en desarrollo') : yLabel} value={`${isLab ? sign(sel.y) : num(sel.y, 1)}${isLab ? ci(sel, 'y') : ''}`} />}
          {sel && sel.perTask && <Readout label={en ? "Change on ARC-Easy (pp)" : "Cambio en ARC-Easy (pp)"} value={sign(sel.perTask.arc.v) + ` [${sign(sel.perTask.arc.lo)}, ${sign(sel.perTask.arc.hi)}]`} />}
          {sel && sel.perTask && <Readout label={en ? "Change on HellaSwag (pp)" : "Cambio en HellaSwag (pp)"} value={sign(sel.perTask.hs.v) + ` [${sign(sel.perTask.hs.lo)}, ${sign(sel.perTask.hs.hi)}]`} />}
          {sel && !isLab && <Readout label={en ? "General capability retained" : "Conservación general"} value={num(sel.x, 1) + ' %'} />}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? EN_PROVENANCE[src.key] ?? src.provenance : src.provenance}</p>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={`${yLabel} ${en ? 'versus' : 'frente a'} ${xLabel}`} style={{ display: 'block', overflow: 'visible' }}>
          {ticks(x0, x1, sx).map((v) => (
            <g key={'x' + v}>
              <line x1={X(v)} x2={X(v)} y1={M.t} y2={H - M.b} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={X(v)} y={H - M.b + 15} textAnchor="middle" fontSize={11} fill="var(--viz-text)">{num(v, sx < 1 ? 1 : 0)}</text>
            </g>
          ))}
          {ticks(y0, y1, sy).map((v) => (
            <g key={'y' + v}>
              <line x1={M.l} x2={width - M.r} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={M.l - 6} y={Y(v) + 4} textAnchor="end" fontSize={11} fill="var(--viz-text)">{num(v, sy < 1 ? 1 : 0)}</text>
            </g>
          ))}
          {isLab && (
            <>
              <rect x={M.l} y={M.t} width={Math.max(0, X(-tau) - M.l)} height={H - M.t - M.b} fill="var(--viz-8)" opacity={0.08} />
              <line x1={X(-tau)} x2={X(-tau)} y1={M.t} y2={H - M.b} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="5 4" />
              <text x={X(-tau) - 4} y={M.t + 12} textAnchor="end" fontSize={11} fill="var(--viz-8)">{narrow ? `−${num(tau, 1)}` : `${en ? 'drop of' : 'caída de'} ${num(tau, 1)} pp`}</text>
              <line x1={X(0)} x2={X(0)} y1={M.t} y2={H - M.b} stroke="var(--viz-axis)" strokeWidth={1.2} />
              <line x1={M.l} x2={width - M.r} y1={Y(0)} y2={Y(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
            </>
          )}
          {front.length > 1 && (
            <polyline points={front.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} fill="none" stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 4" />
          )}
          {!isLab &&
            colorValues.map((cv, ci) => {
              const line = points.filter((p) => p.facets[colorFacet] === cv).sort((a, b) => Number(a.facets.epochs) - Number(b.facets.epochs));
              return line.length > 1 ? (
                <polyline key={cv} points={line.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} fill="none" stroke={COLORS[ci % 4]} strokeWidth={1.2} opacity={0.5} />
              ) : null;
            })}
          {points.map((p) => {
            const color = COLORS[colorValues.indexOf(p.facets[colorFacet]) % 4];
            const isSel = sel?.id === p.id;
            const r = isLab ? (p.facets.rank === '8' ? 5.5 : 8) : 6;
            return (
              <g key={p.id} onClick={() => setSelected(p.id)} style={{ cursor: 'pointer' }}>
                {showCi && isLab && p.xLo !== undefined && p.xHi !== undefined && (
                  <line x1={X(p.xLo)} x2={X(p.xHi)} y1={Y(p.y)} y2={Y(p.y)} stroke={color} strokeWidth={1.2} opacity={0.55} />
                )}
                {showCi && isLab && p.yLo !== undefined && p.yHi !== undefined && (
                  <line x1={X(p.x)} x2={X(p.x)} y1={Y(p.yLo)} y2={Y(p.yHi)} stroke={color} strokeWidth={1.2} opacity={0.55} />
                )}
                <circle cx={X(p.x)} cy={Y(p.y)} r={r} fill={color} fillOpacity={frontIds.has(p.id) ? 0.95 : 0.35} stroke={isSel ? 'var(--ink)' : color} strokeWidth={isSel ? 2.2 : 1.2}>
                  <title>{pointLabel(p)}</title>
                </circle>
                {!isLab && !narrow && (
                  <text x={X(p.x) + 8} y={Y(p.y) - 6} fontSize={10} fill="var(--ink-3)">{p.facets.epochs}</text>
                )}
                {chosen?.id === p.id && <circle cx={X(p.x)} cy={Y(p.y)} r={r + 5} fill="none" stroke="var(--viz-5)" strokeWidth={2} />}
              </g>
            );
          })}
          <text x={(M.l + width - M.r) / 2} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
            {isLab ? (narrow ? (en ? "Change on general tasks (pp) →" : "Cambio general (pp) →") : (en ? "Change on general tasks (pp): farther right retains more →" : "Cambio en tareas generales (pp): a la derecha, conserva más →")) : narrow ? (en ? "General capability retained (%) →" : "Conservación general (%) →") : xLabel + ' →'}
          </text>
          <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
            {yLabel}
          </text>
        </svg>
        <Legend
          items={[
            ...colorValues.map((v, i) => ({ label: colorFacet === 'modules' ? `${en ? 'modules' : 'módulos'}: ${v}` : v, color: COLORS[i % 4], kind: 'dot' as const })),
            { label: (en ? "Pareto frontier" : "frontera de Pareto"), color: 'var(--viz-5)', kind: 'dash' as const },
            ...(isLab ? [{ label: (en ? "region excluded by the rule" : "zona que la regla excluye"), color: 'var(--viz-8)', kind: 'area' as const }] : []),
          ]}
        />
        {isLab && (
          <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>
            {en ? "Small circles show rank 8 and large circles show rank 64. Filled points are on the frontier. The magenta ring marks the chosen configuration." : "Círculos pequeños: rango 8; grandes: rango 64. Rellenos: en la frontera. Anillo magenta: la elegida."}
          </p>
        )}
        {!isLab && (
          <Callout tone="info">
            {narrow ? (en ? "Click a point to see its epoch count." : "Pulsa un punto para ver sus épocas.") : (en ? "The labels by each point show epochs." : "Los números junto a cada punto son épocas.")}{en ? " Compare the configurations directly here. A drop threshold would require a base-model score for each table." : " En estos datos no hay umbral: el artículo no da la puntuación del modelo base en cada tabla, así que solo se compara entre configuraciones."}
          </Callout>
        )}
        {error && <Callout tone="warn">{error}</Callout>}
      </div>
    </Widget>
  );
}
