import type { Locale } from '@/lib/i18n';
import { english, translateError } from './translations';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Widget, Select, ControlGroup, Readout, Callout, RichText, Button } from '@/widgets/kit';
import { rearrange, parseSizes, prod, unravel, r2, shapeStr, clampN, useElementWidth, inputStyle, labelStyle, borderColorOf } from './lib';

/*
  Interactivo 3 de m00-l07: rearrange con dibujos.
  x tiene forma (b, c, h, w) = (2, 3, 4, 4): dos imágenes RGB de 4×4. El color de cada elemento dice de qué imagen y
  de qué cuadrante 2×2 viene (8 tonos), su intensidad la posición dentro del cuadrante y la letra el canal.
  El patrón se aplica con la semántica de einops.rearrange y se muestra la cadena reshape/transpose equivalente.
*/

const IN_SHAPE = [2, 3, 4, 4];
const CH = ['R', 'G', 'B'];
const HUES = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)', 'var(--viz-8)'];
const MIX = [80, 60, 42, 26];
const mono = 'var(--font-mono)';

interface Preset {
  label: string;
  pattern: string;
  sizes: string;
}
const PRESETS: Record<string, Preset> = {
  vit: { label: 'Parches de ViT', pattern: 'b c (h p1) (w p2) -> b (h w) (p1 p2 c)', sizes: 'p1=2, p2=2' },
  vitc: { label: 'Parches, canal primero', pattern: 'b c (h p1) (w p2) -> b (h w) (c p1 p2)', sizes: 'p1=2, p2=2' },
  bad: { label: 'Parches mal partidos', pattern: 'b c (p1 h) (p2 w) -> b (h w) (p1 p2 c)', sizes: 'p1=2, p2=2' },
  last: { label: 'Canales al final', pattern: 'b c h w -> b h w c', sizes: '' },
  stack: { label: 'Imágenes apiladas', pattern: 'b c h w -> c (b h) w', sizes: '' },
  side: { label: 'Imágenes en fila', pattern: 'b c h w -> c h (b w)', sizes: '' },
  s2d: { label: 'Espacio a profundidad', pattern: 'b c (h p1) (w p2) -> b (c p1 p2) h w', sizes: 'p1=2, p2=2' },
  flat: { label: 'Aplanar cada imagen', pattern: 'b c h w -> b (c h w)', sizes: '' },
  e1: { label: 'Error: no divide', pattern: 'b c (h p1) (w p2) -> b (h w) (p1 p2 c)', sizes: 'p1=3, p2=3' },
  e2: { label: 'Error: falta un eje', pattern: 'b c h w -> b (h w)', sizes: '' },
  e3: { label: 'Error: dos incógnitas', pattern: 'b c (h p1) (w p2) -> b (h w) (p1 p2 c)', sizes: '' },
};
const DEFAULT = 'vit';

/** Color y canal de un elemento de x por su índice plano. */
function look(flat: number) {
  const [b, c, h, w] = unravel(flat, IN_SHAPE);
  const region = Math.floor(h / 2) * 2 + Math.floor(w / 2);
  const q = (h % 2) * 2 + (w % 2);
  return { fill: `color-mix(in srgb, ${HUES[b * 4 + region]} ${MIX[q]}%, var(--viz-surface))`, stroke: HUES[b * 4 + region], ch: CH[c], idx: [b, c, h, w] };
}

const entryStr = (e: string[]) => (e.length === 0 ? '1' : e.length === 1 ? e[0] : `(${e.join(' ')})`);
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

export default function PatchRearrange({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [preset, setPreset] = useState(DEFAULT);
  const [pattern, setPattern] = useState(PRESETS[DEFAULT].pattern);
  const [sizesTxt, setSizesTxt] = useState(PRESETS[DEFAULT].sizes);
  const [hover, setHover] = useState<{ side: 'in' | 'out'; flat: number } | null>(null);
  const [t, setT] = useState(1);
  const raf = useRef<number | null>(null);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);

  const parsedSizes = useMemo(() => parseSizes(sizesTxt), [sizesTxt]);
  const res = useMemo(() => (parsedSizes.ok ? rearrange(pattern, IN_SHAPE, parsedSizes.sizes) : null), [pattern, parsedSizes]);
  const err = !parsedSizes.ok ? parsedSizes.msg : res && !res.ok ? res.msg : null;
  const ok = res && res.ok ? res : null;

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);

  const play = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const dur = 2200;
    const tick = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      setT(u);
      if (u < 1) raf.current = requestAnimationFrame(tick);
      else raf.current = null;
    };
    setT(0);
    raf.current = requestAnimationFrame(tick);
  };

  const choose = (k: string) => {
    setPreset(k);
    if (PRESETS[k]) {
      setPattern(PRESETS[k].pattern);
      setSizesTxt(PRESETS[k].sizes);
    }
    setHover(null);
    setT(1);
  };

  /* ------------------------------ geometría de la entrada ------------------------------ */
  const gap = W < 420 ? 8 : 12;
  const planesPerRow = W >= 600 ? 6 : 3;
  const csIn = clampN(Math.floor((W - (planesPerRow - 1) * gap - (planesPerRow === 6 ? 14 : 0)) / (planesPerRow * 4)), 12, 26);
  const planeW = 4 * csIn;
  const inRows = 6 / planesPerRow;
  const inLabelH = 16;
  const inX0 = r2((W - (planesPerRow * planeW + (planesPerRow - 1) * gap + (planesPerRow === 6 ? 14 : 0))) / 2);
  const inPos = (flat: number) => {
    const [b, c, h, w] = unravel(flat, IN_SHAPE);
    const plane = b * 3 + c;
    const row = Math.floor(plane / planesPerRow);
    const col = plane % planesPerRow;
    const extra = planesPerRow === 6 && b === 1 ? 14 : 0;
    return { x: r2(inX0 + col * (planeW + gap) + extra + w * csIn), y: r2(inLabelH + row * (4 * csIn + inLabelH + 8) + h * csIn) };
  };
  const inH = inRows * (4 * csIn + inLabelH + 8);

  /* ------------------------------ geometría de la salida ------------------------------ */
  const layout = useMemo(() => {
    if (!ok) return null;
    const sh = ok.outShape;
    let rows: number;
    let cols: number;
    let lead: number[];
    if (sh.length === 1) {
      cols = Math.min(sh[0], 24);
      rows = Math.ceil(sh[0] / cols);
      lead = [];
    } else {
      rows = sh[sh.length - 2];
      cols = sh[sh.length - 1];
      lead = sh.slice(0, -2);
    }
    const nTiles = prod(lead);
    const tgap = 12;
    const cs = clampN(Math.floor((W - 4) / cols), 9, 26);
    const tileW = cols * cs;
    const labelH = nTiles > 1 ? 15 : 0;
    const perRow = Math.max(1, Math.min(nTiles, Math.floor((W + tgap) / (tileW + tgap))));
    const nRows = Math.ceil(nTiles / perRow);
    const tileH = labelH + rows * cs;
    const totalW = perRow * tileW + (perRow - 1) * tgap;
    const x0 = Math.max(0, (W - totalW) / 2);
    const per = rows * cols;
    const pos = (f: number) => {
      const tile = Math.floor(f / per);
      const p = f % per;
      return { x: r2(x0 + (tile % perRow) * (tileW + tgap) + (p % cols) * cs), y: r2(Math.floor(tile / perRow) * (tileH + 10) + labelH + Math.floor(p / cols) * cs) };
    };
    const tiles = Array.from({ length: nTiles }, (_, k) => ({ x: r2(x0 + (k % perRow) * (tileW + tgap)), y: r2(Math.floor(k / perRow) * (tileH + 10)), label: lead.length ? `[${unravel(k, lead).join(', ')}]` : '' }));
    return { cs, pos, tiles, height: nRows * tileH + (nRows - 1) * 10, n: prod(sh), rows, cols };
  }, [ok, W]);

  const outTop = inH + 56;
  const svgH = outTop + (layout ? layout.height : 40) + 6;

  /* ------------------------------ correspondencias ------------------------------ */
  const dstOf = useMemo(() => {
    if (!ok || !layout) return null;
    const m = new Array(prod(IN_SHAPE)).fill(-1);
    for (let f = 0; f < layout.n; f++) m[ok.srcOf(f)] = f;
    return m;
  }, [ok, layout]);

  const hiIn = hover && ok ? (hover.side === 'in' ? hover.flat : ok.srcOf(hover.flat)) : -1;
  const hiOut = hover && dstOf ? (hover.side === 'out' ? hover.flat : dstOf[hover.flat]) : -1;

  const cell = (key: string, x: number, y: number, s: number, flat: number, hl: boolean, onEnter?: () => void, opacity = 1) => {
    const lk = look(flat);
    return (
      <g key={key} onMouseEnter={onEnter} onTouchStart={onEnter} onMouseLeave={() => setHover(null)} style={{ cursor: onEnter ? 'pointer' : undefined }} opacity={opacity}>
        <rect x={r2(x + 0.75)} y={r2(y + 0.75)} width={r2(s - 1.5)} height={r2(s - 1.5)} rx={s > 14 ? 3 : 1.5} fill={lk.fill} stroke={hl ? 'var(--ink)' : lk.stroke} strokeWidth={hl ? 2.4 : 0.8} />
        {s >= 15 && (
          <text x={r2(x + s / 2)} y={r2(y + s / 2 + s * 0.17)} textAnchor="middle" fontSize={r2(Math.min(12, s * 0.48))} fontFamily={mono} fontWeight={650} fill="var(--ink)" style={{ pointerEvents: 'none' }}>
            {lk.ch}
          </text>
        )}
      </g>
    );
  };

  const inCells: ReactNode[] = [];
  for (let f = 0; f < prod(IN_SHAPE); f++) {
    const p = inPos(f);
    inCells.push(cell(`i${f}`, p.x, p.y, csIn, f, f === hiIn, () => setHover({ side: 'in', flat: f })));
  }
  const planeLabels: ReactNode[] = [];
  for (let b = 0; b < 2; b++)
    for (let c = 0; c < 3; c++) {
      const p = inPos(((b * 3 + c) * 4 + 0) * 4 + 0);
      planeLabels.push(
        <text key={`pl${b}${c}`} x={r2(p.x + planeW / 2)} y={r2(p.y - 5)} textAnchor="middle" fontSize={10} fontFamily={mono} fill="var(--ink-3)">
          x[{b}, {c}] {CH[c]}
        </text>,
      );
    }

  const outCells: ReactNode[] = [];
  const flyers: ReactNode[] = [];
  if (ok && layout) {
    const animating = t < 1;
    for (let f = 0; f < layout.n; f++) {
      const d = layout.pos(f);
      const src = ok.srcOf(f);
      if (!animating) outCells.push(cell(`o${f}`, d.x, outTop + d.y, layout.cs, src, f === hiOut, () => setHover({ side: 'out', flat: f })));
      else {
        const delay = (f / layout.n) * 0.55;
        const u = ease(clampN((t - delay) / 0.45, 0, 1));
        const s0 = inPos(src);
        const x = s0.x + (d.x - s0.x) * u;
        const y = s0.y + (outTop + d.y - s0.y) * u;
        const s = csIn + (layout.cs - csIn) * u;
        flyers.push(cell(`f${f}`, x, y, s, src, false, undefined, u > 0 ? 1 : 0));
      }
    }
  }

  /* ------------------------------ lecturas ------------------------------ */
  let hoverText = tr("Pasa el puntero (o toca) un elemento de la entrada o de la salida.");
  if (ok && hiIn >= 0 && hiOut >= 0) {
    const si = unravel(hiIn, IN_SHAPE);
    const so = unravel(hiOut, ok.outShape);
    hoverText = `y[${so.join(', ')}] = x[${si.join(', ')}]   (b=${si[0]}, c=${CH[si[1]]}, h=${si[2]}, w=${si[3]})`;
  }

  const call = `rearrange(x, '${pattern.trim()}'${parsedSizes.ok && Object.keys(parsedSizes.sizes).length ? ', ' + Object.entries(parsedSizes.sizes).map(([k, v]) => `${k}=${v}`).join(', ') : ''})`;

  const steps: ReactNode =
    ok && (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.15rem', fontFamily: mono, fontSize: W < 420 ? '0.68rem' : '0.76rem', color: 'var(--ink-2)', margin: '0.35rem 0 0.2rem', padding: '0.4rem 0.6rem', background: 'var(--surface-2)', borderRadius: 'var(--r-md)', border: '1px solid var(--line)' }}>
        {[
          ['1 · reshape', shapeStr(ok.decomposed), ok.inNames.join(' ')],
          ['2 · transpose', `(${ok.perm.join(', ')})`, ok.outNames.join(' ')],
          ['3 · reshape', shapeStr(ok.outShape), ok.outEntries.map(entryStr).join(' ')],
        ].map(([a, b, c]) => (
          <div key={a} style={{ display: 'flex', flexWrap: 'wrap', columnGap: '0.6rem' }}>
            <span style={{ whiteSpace: 'nowrap' }}>
              <b style={{ color: 'var(--ink)' }}>{a}</b> {b}
            </span>
            <span style={{ whiteSpace: 'nowrap', color: 'var(--ink-3)' }}>{""}{tr("ejes")}{" "}{c}</span>
          </div>
        ))}
        <div style={{ borderTop: '1px solid var(--line)', marginTop: '0.25rem', paddingTop: '0.25rem', overflowWrap: 'anywhere', color: 'var(--ink)' }}>y = {ok.code}</div>
      </div>
    );

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Escribe un patrón (o elige uno) y pulsa «Ver el movimiento». El tono dice de qué imagen y cuadrante viene cada elemento; la letra, su canal.")}
      onReset={() => choose(DEFAULT)}
      controls={
        <>
          <ControlGroup title={tr("Ejemplos")}>
            <Select label={tr("Patrón")} value={preset} onChange={choose} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: tr(v.label) })), { value: 'custom', label: tr("Personalizado") }]} />
          </ControlGroup>
          <ControlGroup title={tr("Animación")}>
            <Button variant="primary" onClick={play} disabled={!ok}>
              {""}{tr("Ver el movimiento")}{"\n            "}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Forma de la entrada")} value={`${shapeStr(IN_SHAPE)} = b c h w`} />
          <Readout label={tr("Forma de la salida")} value={ok ? shapeStr(ok.outShape) : 'error'} emphasis />
          <Readout label={tr("Tamaños deducidos")} value={ok ? Object.entries(ok.sizes).map(([k, v]) => `${k}=${v}`).join(', ') : '·'} />
          {err && (
            <Callout tone="warn">
              <RichText text={en ? translateError(err) : err} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: W >= 560 ? 'minmax(0, 2.2fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem 0.8rem', marginBottom: '0.4rem' }}>
          <div style={{ minWidth: 0 }}>
            <label htmlFor="rearr-pattern" style={labelStyle}>
              {""}{tr("Patrón")}{"\n            "}</label>
            <input
              id="rearr-pattern"
              style={{ ...inputStyle, ...(W < 420 ? { fontSize: '0.76rem', padding: '0 0.45rem' } : {}), ...borderColorOf(res && !res.ok && res.where !== 'sizes' ? 'var(--status-critical)' : 'var(--line-strong)') }}
              value={pattern}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setPattern(e.target.value);
                setPreset('custom');
                setT(1);
              }}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <label htmlFor="rearr-sizes" style={labelStyle}>
              {""}{tr("Tamaños")}{"\n            "}</label>
            <input
              id="rearr-sizes"
              style={{ ...inputStyle, ...borderColorOf(!parsedSizes.ok || (res && !res.ok && res.where === 'sizes') ? 'var(--status-critical)' : 'var(--line-strong)') }}
              value={sizesTxt}
              placeholder="p1=2, p2=2"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setSizesTxt(e.target.value);
                setPreset('custom');
                setT(1);
              }}
            />
          </div>
        </div>
        <div style={{ fontFamily: mono, fontSize: W < 420 ? '0.68rem' : '0.78rem', color: 'var(--ink-2)', overflowWrap: 'anywhere', textAlign: 'center' }}>y = {call}</div>
        {steps}
        <svg width={W} height={r2(svgH)} role="img" aria-label={`${en ? "Input of shape" : "Entrada de forma"} (2, 3, 4, 4) ${en ? "and its rearrangement" : "y su reorganización"} ${ok ? shapeStr(ok.outShape) : ''}`} style={{ display: 'block', overflow: 'visible', marginTop: 6 }}>
          {planeLabels}
          {inCells}
          <line x1={r2(W / 2)} x2={r2(W / 2)} y1={r2(inH + 0)} y2={r2(inH + 22)} stroke="var(--ink-3)" strokeWidth={1.2} markerEnd="url(#rearr-arrow)" />
          <defs>
            <marker id="rearr-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {ok && layout ? (
            <>
              <text x={6} y={r2(outTop - 10)} fontSize={11} fontWeight={600} fill="var(--ink-2)">
                y {shapeStr(ok.outShape)}
              </text>
              <text x={r2(W - 6)} y={r2(outTop - 10)} fontSize={10.5} textAnchor="end" fill="var(--ink-3)">
                {ok.outShape.length >= 2 ? `${en ? "rows" : "filas"} ${entryStr(ok.outEntries[ok.outEntries.length - 2])} · ${en ? "columns" : "columnas"} ${entryStr(ok.outEntries[ok.outEntries.length - 1])}` : tr("vector, dibujado en varias líneas")}
              </text>
              {layout.tiles.map(
                (tl, k) =>
                  tl.label && (
                    <text key={`tl${k}`} x={tl.x} y={r2(outTop + tl.y + 10)} fontSize={10} fontFamily={mono} fill="var(--ink-3)">
                      y{tl.label}
                    </text>
                  ),
              )}
              {outCells}
            </>
          ) : (
            <text x={r2(W / 2)} y={r2(outTop + 8)} textAnchor="middle" fontSize={11.5} fill="var(--danger-ink)">
              {""}{tr("EinopsError: el patrón no encaja (detalle en el aviso)")}{"\n            "}</text>
          )}
          {flyers}
        </svg>
        <div style={{ textAlign: 'center', fontFamily: mono, fontSize: W < 420 ? '0.68rem' : '0.76rem', color: 'var(--ink-2)', minHeight: '1.3em', padding: '0.4rem 0 0.1rem', whiteSpace: 'pre-wrap' }}>{hoverText}</div>
      </div>
    </Widget>
  );
}
