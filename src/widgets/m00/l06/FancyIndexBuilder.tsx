import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Toggle, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { applyIndex, prod, r2, shapeStr, unravel, useElementWidth, type IndexSpec } from './lib';

/** Array de ejemplo: a = np.arange(60).reshape(3, 4, 5). Ejes de tamaños distintos para que cada forma delate su origen. */
const SHAPE = [3, 4, 5];

type OptKey = 'all' | 's13' | 'st2' | 'i0' | 'i1' | 'a02' | 'a12' | 'a202' | 'a012' | 'c02' | 'm';

const OPTS: Record<OptKey, IndexSpec> = {
  all: { kind: 'slice', start: null, stop: null, step: 1, code: ':' },
  s13: { kind: 'slice', start: 1, stop: 3, step: 1, code: '1:3' },
  st2: { kind: 'slice', start: null, stop: null, step: 2, code: '::2' },
  i0: { kind: 'int', v: 0, code: '0' },
  i1: { kind: 'int', v: 1, code: '1' },
  a02: { kind: 'arr', data: [0, 2], shape: [2], code: '[0, 2]' },
  a12: { kind: 'arr', data: [1, 2], shape: [2], code: '[1, 2]' },
  a202: { kind: 'arr', data: [2, 0, 2], shape: [3], code: '[2, 0, 2]' },
  a012: { kind: 'arr', data: [0, 1, 2], shape: [3], code: '[0, 1, 2]' },
  c02: { kind: 'arr', data: [0, 2], shape: [2, 1], code: '[[0], [2]]' },
  m: { kind: 'arr', data: [0, 1, 1, 2], shape: [2, 2], code: '[[0, 1], [1, 2]]' },
};
const OPT_ORDER: OptKey[] = ['all', 's13', 'st2', 'i0', 'i1', 'a02', 'a12', 'a202', 'a012', 'c02', 'm'];
const OPT_LABEL: Record<OptKey, string> = {
  all: ':  (todo el eje)',
  s13: '1:3  (porción)',
  st2: '::2  (porción con paso)',
  i0: '0  (entero)',
  i1: '1  (entero)',
  a02: '[0, 2]  forma (2,)',
  a12: '[1, 2]  forma (2,)',
  a202: '[2, 0, 2]  forma (3,), repite',
  a012: '[0, 1, 2]  forma (3,)',
  c02: '[[0], [2]]  forma (2, 1)',
  m: '[[0, 1], [1, 2]]  forma (2, 2)',
};

interface Preset {
  label: string;
  slots: [OptKey, OptKey, OptKey];
  ix: boolean;
}
const PRESETS: Record<string, Preset> = {
  p1: { label: '1. Avanzados separados', slots: ['a02', 'all', 'a12'], ix: false },
  p2: { label: '2. Avanzados juntos', slots: ['all', 'a02', 'a12'], ix: false },
  p3: { label: '3. El entero cuenta', slots: ['i0', 'all', 'a12'], ix: false },
  p4: { label: '4. Difusión 2D de índices', slots: ['c02', 'all', 'a012'], ix: false },
  p5: { label: '5. Producto cartesiano (ix_)', slots: ['all', 'a02', 'a12'], ix: true },
  p6: { label: '6. Solo básicos: una vista', slots: ['i1', 's13', 'st2'], ix: false },
  p7: { label: '7. Filas repetidas', slots: ['a202', 'all', 'all'], ix: false },
  p8: { label: '8. Formas incompatibles', slots: ['m', 'all', 'a012'], ix: false },
};
const DEFAULT = PRESETS.p1;

/** colores de los grupos de difusión (posiciones de B) */
const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-5)'];
const groupColor = (g: number) => (g < 0 ? 'var(--viz-1)' : GROUP_COLORS[g % GROUP_COLORS.length]);

/** con np.ix_, el j-ésimo de m arrays 1D se convierte en forma (1, …, n_j, …, 1) */
function toIx(spec: IndexSpec[]): IndexSpec[] {
  const arrAxes = spec.map((s, d) => (s.kind === 'arr' ? d : -1)).filter((d) => d >= 0);
  if (arrAxes.length < 2 || arrAxes.some((d) => (spec[d] as Extract<IndexSpec, { kind: 'arr' }>).shape.length !== 1)) return spec;
  const m = arrAxes.length;
  return spec.map((s, d) => {
    if (s.kind !== 'arr') return s;
    const j = arrAxes.indexOf(d);
    const shape = Array.from({ length: m }, (_, i) => (i === j ? s.shape[0] : 1));
    const sub = shape.map((_, i) => (i === j ? ':' : 'None')).join(', ');
    return { ...s, shape, code: `np.array(${s.code})[${sub}]` };
  });
}

type Hover = { kind: 'res'; flat: number } | { kind: 'src'; flat: number } | null;

const mono = 'var(--font-mono)';

function Cell({ x, y, s, value, fill, stroke, strokeWidth, faded, badge, fontSize, onEnter, onLeave }: { x: number; y: number; s: number; value: number; fill?: string; stroke?: string; strokeWidth?: number; faded?: boolean; badge?: string; fontSize: number; onEnter?: () => void; onLeave?: () => void }) {
  return (
    <g onMouseEnter={onEnter} onMouseLeave={onLeave} onTouchStart={onEnter} style={{ cursor: onEnter ? 'pointer' : undefined }}>
      <rect
        x={r2(x + 1)}
        y={r2(y + 1)}
        width={r2(s - 2)}
        height={r2(s - 2)}
        rx={3}
        fill={fill ? `color-mix(in srgb, ${fill} 30%, var(--viz-surface))` : 'var(--surface-2)'}
        stroke={stroke ?? (fill ? fill : 'var(--line)')}
        strokeWidth={strokeWidth ?? (fill ? 1.6 : 1)}
      />
      <text x={r2(x + s / 2)} y={r2(y + s / 2 + fontSize * 0.36)} textAnchor="middle" fontSize={fontSize} fontFamily={mono} fill={faded ? 'var(--ink-3)' : 'var(--ink)'} fontWeight={fill ? 650 : 400} style={{ pointerEvents: 'none' }}>
        {value}
      </text>
      {badge && (
        <text x={r2(x + s - 3)} y={r2(y + 8.5)} textAnchor="end" fontSize={7.5} fontFamily={mono} fontWeight={700} fill="var(--ink-2)" style={{ pointerEvents: 'none' }}>
          {badge}
        </text>
      )}
    </g>
  );
}

/**
 * Interactivo 1 de m00-l06: constructor de índices.
 * El lector compone un índice por eje sobre a = np.arange(60).reshape(3, 4, 5) y ve qué celdas se seleccionan,
 * cómo se difunden entre sí los arrays de índices (cada posición de B tiene un color), dónde aparece la dimensión
 * nueva y la regla de NumPy cuando los índices avanzados no son adyacentes.
 */
export default function FancyIndexBuilder({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [slots, setSlots] = useState<[OptKey, OptKey, OptKey]>(DEFAULT.slots);
  const [ix, setIx] = useState(DEFAULT.ix);
  const [preset, setPreset] = useState('p1');
  const [hover, setHover] = useState<Hover>(null);
  const [ref, W] = useElementWidth<HTMLDivElement>(600);

  const rawSpec = slots.map((k) => OPTS[k]);
  const ixApplicable = toIx(rawSpec) !== rawSpec;
  const spec = ix && ixApplicable ? toIx(rawSpec) : rawSpec;
  const res = useMemo(() => applyIndex(SHAPE, spec), [slots.join(','), ix]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSlot = (d: number, k: OptKey) => {
    const next = [...slots] as [OptKey, OptKey, OptKey];
    next[d] = k;
    setSlots(next);
    setPreset('custom');
    setHover(null);
  };

  // código de la expresión
  const code = ix && ixApplicable ? `a[${spec.map((s) => s.code).join(', ')}]` : `a[${rawSpec.map((s) => s.code).join(', ')}]`;

  /* ------------------------------ geometría ------------------------------ */
  const gap = W < 420 ? 10 : 16;
  const cs = Math.max(18, Math.min(34, Math.floor((W - 2 * gap - 4) / 15)));
  const fs = cs >= 26 ? 12 : cs >= 22 ? 10.5 : 9.5;
  const sliceW = 5 * cs;
  const srcX0 = r2((W - (3 * sliceW + 2 * gap)) / 2);
  const srcTop = 34;
  const srcH = 4 * cs;

  // selección en el origen: color de grupo y multiplicidad por celda
  const srcInfo = useMemo(() => {
    const info = new Map<number, { groups: number[]; resFlats: number[] }>();
    if (!res.ok) return info;
    res.src.forEach((s, f) => {
      const flat = (s[0] * 4 + s[1]) * 5 + s[2];
      const e = info.get(flat) ?? { groups: [], resFlats: [] };
      e.groups.push(res.group[f]);
      e.resFlats.push(f);
      info.set(flat, e);
    });
    return info;
  }, [res]);

  // resultado: teselas sobre los ejes iniciales; cada tesela es una rejilla de los dos últimos ejes
  const layout = useMemo(() => {
    if (!res.ok) return null;
    const sh = res.shape;
    const rows = sh.length >= 2 ? sh[sh.length - 2] : 1;
    const cols = sh.length >= 1 ? sh[sh.length - 1] : 1;
    const lead = sh.length > 2 ? sh.slice(0, -2) : [];
    const nTiles = prod(lead);
    const rcs = Math.min(cs, Math.max(16, Math.floor((W - 8) / Math.max(cols, 1))));
    const tileW = cols * rcs;
    const tgap = 14;
    const labelH = nTiles > 1 ? 16 : 0;
    const perRow = Math.max(1, Math.min(nTiles, Math.floor((W + tgap) / (tileW + tgap))));
    const nRows = Math.ceil(nTiles / perRow);
    const tileH = labelH + rows * rcs;
    const totalW = perRow * tileW + (perRow - 1) * tgap;
    const x0 = (W - totalW) / 2;
    const tiles = Array.from({ length: nTiles }, (_, t) => {
      const lpos = lead.length ? unravel(t, lead) : [];
      return { t, x: r2(x0 + (t % perRow) * (tileW + tgap)), y: r2(Math.floor(t / perRow) * (tileH + 12)), label: lead.length ? `res[${lpos.join(', ')}]` : '' };
    });
    return { rows, cols, rcs, tiles, labelH, height: nRows * tileH + (nRows - 1) * 12, per: rows * cols };
  }, [res, cs, W]);

  const resTop = srcTop + srcH + 60;
  const svgH = resTop + (layout ? layout.height : 30) + 8;

  const hoveredSrc = hover?.kind === 'res' && res.ok ? res.src[hover.flat] : null;
  const hoveredSrcFlat = hoveredSrc ? (hoveredSrc[0] * 4 + hoveredSrc[1]) * 5 + hoveredSrc[2] : -1;
  const hoveredResSet = hover?.kind === 'src' ? new Set(srcInfo.get(hover.flat)?.resFlats ?? []) : null;

  const srcCells: ReactNode[] = [];
  for (let i = 0; i < 3; i++) {
    const ox = srcX0 + i * (sliceW + gap);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 5; k++) {
        const flat = (i * 4 + j) * 5 + k;
        const inf = srcInfo.get(flat);
        const sel = !!inf;
        const hl = hoveredSrcFlat === flat;
        srcCells.push(
          <Cell
            key={`s${flat}`}
            x={ox + k * cs}
            y={srcTop + j * cs}
            s={cs}
            value={flat}
            fill={sel ? groupColor(inf!.groups[0]) : undefined}
            stroke={hl ? 'var(--ink)' : undefined}
            strokeWidth={hl ? 2.6 : undefined}
            faded={!sel}
            fontSize={fs}
            badge={inf && inf.groups.length > 1 ? `×${inf.groups.length}` : undefined}
            onEnter={sel ? () => setHover({ kind: 'src', flat }) : undefined}
            onLeave={() => setHover(null)}
          />,
        );
      }
  }

  const resCells: ReactNode[] = [];
  if (res.ok && layout) {
    for (const tile of layout.tiles) {
      if (tile.label)
        resCells.push(
          <text key={`tl${tile.t}`} x={r2(tile.x)} y={r2(resTop + tile.y + 11)} fontSize={10.5} fontFamily={mono} fill="var(--ink-3)">
            {tile.label}
          </text>,
        );
      for (let p = 0; p < layout.per; p++) {
        const f = tile.t * layout.per + p;
        const rr = Math.floor(p / layout.cols);
        const cc = p % layout.cols;
        const s = res.src[f];
        const v = (s[0] * 4 + s[1]) * 5 + s[2];
        const hl = (hover?.kind === 'res' && hover.flat === f) || (hoveredResSet?.has(f) ?? false);
        resCells.push(
          <Cell
            key={`r${f}`}
            x={tile.x + cc * layout.rcs}
            y={resTop + tile.y + layout.labelH + rr * layout.rcs}
            s={layout.rcs}
            value={v}
            fill={groupColor(res.group[f])}
            stroke={hl ? 'var(--ink)' : undefined}
            strokeWidth={hl ? 2.6 : undefined}
            fontSize={layout.rcs >= 26 ? 12 : layout.rcs >= 22 ? 10.5 : 9.5}
            onEnter={() => setHover({ kind: 'res', flat: f })}
            onLeave={() => setHover(null)}
          />,
        );
      }
    }
  }

  /* ------------------------------ lecturas ------------------------------ */
  let advText = tr("ninguno");
  let ruleText = tr("solo índices básicos");
  let note = '';
  if (res.ok && res.B) {
    advText = res.advanced.map((d) => `${en ? "axis" : "eje"} ${d}: ${shapeStr((spec[d] as IndexSpec).kind === 'arr' ? (spec[d] as Extract<IndexSpec, { kind: 'arr' }>).shape : [])}`).join(' · ');
    ruleText = res.advanced.length === 1 ? tr("un solo avanzado: B ocupa su sitio") : res.adjacent ? tr("adyacentes: B ocupa su sitio") : tr("no adyacentes: B va delante");
    if (rawSpec.some((s) => s.kind === 'int'))
      note = res.adjacent
        ? tr("El entero se trata como un índice avanzado de forma $()$. Aquí está junto a los demás avanzados, así que $B$ ocupa su sitio.")
        : tr("El entero se trata como un índice avanzado de forma $()$ y queda separado de los demás avanzados: $B$ va delante, aunque «el eje del entero desaparezca».");
    else if (ix && ixApplicable)
      note = res.adjacent
        ? tr("Con los arrays orientados como hace `np.ix_`, cada uno ocupa su propio eje de $B$: se combinan todas las parejas (producto cartesiano).")
        : tr("Con los arrays orientados como hace `np.ix_`, cada uno ocupa su propio eje de $B$ y se combinan todas las parejas. Pero siguen separados por `:`, así que $B$ va delante; `a[np.ix_([0, 2], range(4), [1, 2])]`, con un array en cada eje, daría $(2, 4, 2)$.");
    else if (!res.adjacent) note = tr("Los índices avanzados no están juntos: NumPy no sabe dónde poner los ejes de $B$ y los coloca al principio.");
    else note = tr("Los índices avanzados están juntos: los ejes de $B$ sustituyen a los ejes indexados, en su sitio.");
  } else if (res.ok) note = tr("Sin arrays de índices el resultado es una vista: comparte memoria con $a$.");

  const originChips =
    res.ok &&
    res.shape.map((n, i) => {
      const o = res.dimOrigin[i];
      return (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'baseline', gap: '0.25rem', padding: '0.05rem 0.45rem', borderRadius: 999, border: '1px solid var(--line-strong)', background: o === 'B' ? 'color-mix(in srgb, var(--viz-5) 16%, transparent)' : 'var(--surface-2)', fontFamily: mono, fontSize: '0.75rem' }}>
          <b>{n}</b>
          <span style={{ color: 'var(--ink-3)', fontSize: '0.68rem' }}>{o === 'B' ? tr("de B") : `${en ? "axis" : "eje"} ${o}`}</span>
        </span>
      );
    });

  let hoverText = tr("Pasa el puntero (o toca) una celda del resultado.");
  if (res.ok && hover?.kind === 'res') {
    const pos = unravel(hover.flat, res.shape);
    const s = res.src[hover.flat];
    hoverText = `res[${pos.join(', ')}] = a[${s.join(', ')}] = ${(s[0] * 4 + s[1]) * 5 + s[2]}`;
  } else if (res.ok && hover?.kind === 'src') {
    const n = srcInfo.get(hover.flat)?.resFlats.length ?? 0;
    hoverText = `a[${unravel(hover.flat, SHAPE).join(', ')}] ${en ? "appears" : "aparece"} ${n} ${n === 1 ? tr("vez") : tr("veces")} ${en ? "in the result" : "en el resultado"}`;
  }

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Elige un índice por eje o un ejemplo. Cada color es una posición de $B$; pasa el puntero por el resultado para ver de dónde sale cada valor.")}
      onReset={() => {
        setSlots(DEFAULT.slots);
        setIx(DEFAULT.ix);
        setPreset('p1');
        setHover(null);
      }}
      controls={
        <>
          <ControlGroup title={tr("Ejemplos")}>
            <Select
              label={tr("Expresión")}
              value={preset}
              onChange={(p) => {
                setPreset(p);
                if (p !== 'custom') {
                  setSlots(PRESETS[p].slots);
                  setIx(PRESETS[p].ix);
                  setHover(null);
                }
              }}
              options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: tr(v.label) })), { value: 'custom', label: tr("Personalizada") }]}
            />
            <Toggle label={tr("Producto cartesiano con `np.ix_`")} checked={ix && ixApplicable} onChange={(v) => { setIx(v); setPreset('custom'); }} />
          </ControlGroup>
          <ControlGroup title={tr("Índice de cada eje")}>
            {[0, 1, 2].map((d) => (
              <Select key={d} label={`${en ? "Axis" : "Eje"} ${d} (${en ? "size" : "tamaño"} ${SHAPE[d]})`} value={slots[d]} onChange={(k) => setSlot(d, k)} options={OPT_ORDER.map((k) => ({ value: k, label: tr(OPT_LABEL[k]) }))} />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Índices avanzados")} value={advText} />
          <Readout label={tr("Forma difundida $B$")} value={res.ok && res.B ? shapeStr(res.B) : '·'} />
          <Readout label={tr("Colocación de $B$")} value={res.ok ? ruleText : '·'} />
          <Readout label={tr("Forma del resultado")} value={res.ok ? shapeStr(res.shape) : 'error'} emphasis />
          <Readout label={tr("¿Vista o copia?")} value={res.ok ? (res.B ? tr("copia") : tr("vista")) : '·'} />
          {res.ok ? note && <Callout tone="info"><RichText text={note} /></Callout> : <Callout tone="warn">{""}{tr("Los arrays de índices deben poder difundirse entre sí.")}{""}</Callout>}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: '0.9rem', textAlign: 'center', padding: '0.2rem 0 0.5rem', overflowX: 'auto', whiteSpace: 'nowrap' }}>
          {code}
        </div>
        <svg width={W} height={svgH} role="img" aria-label={`${en ? "Selection of" : "Selección de"} ${code} ${en ? "on an array of shape" : "sobre un array de forma"} (3, 4, 5)`} style={{ display: 'block', overflow: 'visible' }}>
          <text x={r2(srcX0)} y={12} fontSize={11.5} fill="var(--ink-2)" fontWeight={600}>
            {""}{tr("a, forma (3, 4, 5)")}{"\n          "}</text>
          <text x={r2(srcX0 + 3 * sliceW + 2 * gap)} y={12} fontSize={10.5} fill="var(--ink-3)" textAnchor="end">
            {""}{tr("filas: eje 1 · columnas: eje 2")}{"\n          "}</text>
          {[0, 1, 2].map((i) => (
            <text key={i} x={r2(srcX0 + i * (sliceW + gap) + sliceW / 2)} y={28} fontSize={10.5} fontFamily={mono} fill="var(--ink-3)" textAnchor="middle">
              a[{i}]
            </text>
          ))}
          {srcCells}
          <line x1={r2(W / 2)} x2={r2(W / 2)} y1={r2(srcTop + srcH + 10)} y2={r2(resTop - 26)} stroke="var(--ink-3)" strokeWidth={1.2} markerEnd="url(#fib-arrow)" />
          <defs>
            <marker id="fib-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {res.ok ? (
            <>
              <text x={r2(layout ? Math.max(4, layout.tiles[0].x) : 8)} y={r2(resTop - 10)} fontSize={11.5} fill="var(--ink-2)" fontWeight={600}>
                {""}{tr("resultado")}{"\n              "}</text>
              {resCells}
            </>
          ) : (
            <text x={r2(W / 2)} y={r2(resTop + 6)} textAnchor="middle" fontSize={11} fontFamily={mono} fill="var(--viz-8)">
              {W < 520 ? 'IndexError: shape mismatch' : res.message}
            </text>
          )}
        </svg>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', justifyContent: 'center', padding: '0.5rem 0 0.1rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          {res.ok && (
            <>
              <span>{""}{tr("forma")}{" "}{shapeStr(res.shape)} =</span>
              {originChips}
            </>
          )}
        </div>
        <div style={{ textAlign: 'center', fontFamily: mono, fontSize: '0.78rem', color: 'var(--ink-2)', minHeight: '1.3em', padding: '0.2rem 0' }}>{hoverText}</div>
      </div>
    </Widget>
  );
}
