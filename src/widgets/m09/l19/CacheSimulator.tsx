import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, pct } from '@/widgets/kit';
import { simulate8, order8, lineOfCell, lineName8, N8, type Order8, type MissKind } from './lib';

/*
  Interactivo 1 de m09-l19: simulador de caché.
  Pregunta: ¿por qué recorrer una matriz por columnas es más lento que por filas si las operaciones son las mismas?
  Una matriz 8 x 8 en orden por filas, con líneas de 4 elementos (16 líneas), y una caché LRU de 2, 4 u 8 líneas con
  asociatividad directa, de 2 vías o total. El lector reproduce el recorrido paso a paso (o pincha celdas en el modo
  «propio») y ve cada acierto y fallo, la línea que se carga y la que se expulsa, y la clasificación de los fallos en
  obligatorios, de capacidad y de conflicto. Estado inicial: por columnas con 4 líneas, donde todo falla.
*/

type Pattern = Order8 | 'custom';
type Assoc = 'direct' | 'two' | 'full';

const KIND_COLOR: Record<MissKind, string> = {
  hit: 'var(--viz-3)',
  compulsory: 'var(--viz-4)',
  capacity: 'var(--viz-8)',
  conflict: 'var(--viz-7)',
};
const KIND_LABEL: Record<MissKind, string> = {
  hit: 'acierto',
  compulsory: 'fallo obligatorio',
  capacity: 'fallo de capacidad',
  conflict: 'fallo de conflicto',
};

const waysOf = (a: Assoc, lines: number) => (a === 'direct' ? 1 : a === 'two' ? Math.min(2, lines) : lines);

function hitRate(seq: number[], lines: number, ways: number) {
  const ev = simulate8(seq, lines, ways);
  return ev.length ? ev.filter((e) => e.kind === 'hit').length / ev.length : 0;
}

export default function CacheSimulator({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const kindLabel = (kind: MissKind) => locale === 'en' ? ({ hit: 'hit', compulsory: 'compulsory miss', capacity: 'capacity miss', conflict: 'conflict miss' })[kind] : KIND_LABEL[kind];
  const [pattern, setPattern] = useState<Pattern>('cols');
  const [lines, setLines] = useState(4);
  const [assoc, setAssoc] = useState<Assoc>('full');
  const [custom, setCustom] = useState<number[]>([]);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 280);

  const ways = waysOf(assoc, lines);
  const nsets = Math.max(1, lines / ways);
  const seq = useMemo(() => (pattern === 'custom' ? custom : order8(pattern)), [pattern, custom]);
  const events = useMemo(() => simulate8(seq, lines, ways), [seq, lines, ways]);
  const stepper = useStepper(Math.max(1, events.length), { interval: 380, startAtEnd: true });
  const cur = pattern === 'custom' ? events.length - 1 : Math.min(stepper.step, events.length - 1);
  const shown = events.slice(0, cur + 1);
  const ev = cur >= 0 ? events[cur] : null;

  const counts = { hit: 0, compulsory: 0, capacity: 0, conflict: 0 } as Record<MissKind, number>;
  for (const e of shown) counts[e.kind]++;
  const lastKind = new Map<number, MissKind>();
  for (const e of shown) lastKind.set(e.cell, e.kind);
  const resident = new Set<number>(ev ? ev.sets.flat() : []);

  const rates = useMemo(
    () => ({ rows: hitRate(order8('rows'), lines, ways), cols: hitRate(order8('cols'), lines, ways), tiles: hitRate(order8('tiles'), lines, ways) }),
    [lines, ways],
  );

  // geometría: la matriz a la izquierda y la caché a la derecha (debajo en pantallas estrechas)
  const stacked = narrow || w < 520;
  const gridW = stacked ? Math.min(w, 340) : Math.min(0.5 * w, 320);
  const cell = r2((gridW - 24) / N8);
  const gx = 22;
  const gy = 22;
  const gridH = gy + N8 * cell + 8;
  const cacheW = stacked ? w : w - gridW - 16;
  const perRow = Math.min(ways, 4); // como mucho 4 vías por fila de dibujo
  const wayRows = Math.ceil(ways / perRow);
  const boxW = r2(Math.min(104, (cacheW - 58) / perRow - 6));
  const boxH = 28;
  const setH = wayRows * (boxH + 5) + 6;
  const cacheH = 34 + nsets * setH + 40;
  const svgH = stacked ? gridH + cacheH + 6 : Math.max(gridH, cacheH);
  const cx0 = stacked ? 0 : gridW + 16;
  const cy0 = stacked ? gridH + 6 : 0;

  const onCell = (c: number) => {
    if (pattern !== 'custom') return;
    setCustom((s) => [...s, c]);
  };
  const reset = () => {
    setPattern('cols');
    setLines(4);
    setAssoc('full');
    setCustom([]);
    stepper.setPlaying(false);
    stepper.setStep(N8 * N8 - 1);
  };

  const status = (() => {
    if (locale === 'en') {
      if (!ev) return pattern === 'custom' ? 'Click matrix cells to access them in any order.' : '';
      const base = `Access to cell (${Math.floor(ev.cell / N8)}, ${ev.cell % N8}), in line “${lineName8(ev.line)}”: `;
      if (ev.kind === 'hit') return base + 'hit, the line was already in cache.';
      const ex = ev.evicted !== null ? ` and evicts “${lineName8(ev.evicted)}”, the least recently used in its set` : '';
      return base + `${kindLabel(ev.kind)}. The line is loaded${ex}.`;
    }
    if (!ev) return pattern === 'custom' ? 'Pincha celdas de la matriz para acceder a ellas en el orden que quieras.' : '';
    const base = `Acceso a la celda (${Math.floor(ev.cell / N8)}, ${ev.cell % N8}), que está en la línea «${lineName8(ev.line)}»: `;
    if (ev.kind === 'hit') return base + 'acierto, la línea ya estaba en la caché.';
    const ex = ev.evicted !== null ? ` y expulsa «${lineName8(ev.evicted)}», la menos usada recientemente de su conjunto` : '';
    return base + `${KIND_LABEL[ev.kind]}. Se carga la línea${ex}.`;
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={pattern === 'custom' ? tr("Pincha celdas para accederlas; cada acceso se simula al momento.", "Click cells to access them; each access is simulated immediately.") : tr("Reproduce el recorrido o avanza paso a paso. Cambia el tamaño y la asociatividad de la caché y compara las tasas de acierto.", "Play the traversal or advance step by step. Change cache size and associativity and compare hit rates.")}
      controls={
        <>
          <Segmented
            label={tr("Recorrido", "Traversal")}
            value={pattern}
            options={[
              { value: 'rows', label: tr("Filas", "Rows") },
              { value: 'cols', label: tr("Columnas", "Columns") },
              { value: 'tiles', label: tr("Bloques 4×4", "4×4 tiles") },
              { value: 'custom', label: tr("Propio", "Custom") },
            ]}
            onChange={(v) => {
              setPattern(v);
              stepper.setPlaying(false);
              stepper.setStep(N8 * N8 - 1);
            }}
          />
          <Segmented
            label={tr("Capacidad de la caché", "Cache capacity")}
            value={String(lines)}
            options={[
              { value: '2', label: tr("2 líneas", "2 lines") },
              { value: '4', label: tr("4 líneas", "4 lines") },
              { value: '8', label: tr("8 líneas", "8 lines") },
            ]}
            onChange={(v) => setLines(Number(v))}
          />
          <Segmented
            label={tr("Asociatividad", "Associativity")}
            value={assoc}
            options={[
              { value: 'direct', label: tr("Directa", "Direct-mapped") },
              { value: 'two', label: tr("2 vías", "2-way") },
              { value: 'full', label: tr("Total", "Fully associative") },
            ]}
            onChange={setAssoc}
          />
          {pattern === 'custom' && (
            <button type="button" onClick={() => setCustom([])} style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', background: 'transparent', border: '1px solid var(--line)', borderRadius: 6, padding: '0.3rem 0.6rem', cursor: 'pointer', alignSelf: 'flex-start' }}>
              {tr("Vaciar la secuencia", "Clear sequence")}
            </button>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Accesos", "Accesses")} value={`${shown.length}`} />
          <Readout label={tr("Tasa de aciertos", "Hit rate")} value={shown.length ? pct(counts.hit / shown.length, 0) : tr("sin accesos", "no accesses")} emphasis />
          <Readout label={tr("Fallos obligatorios", "Compulsory misses")} value={`${counts.compulsory}`} color={KIND_COLOR.compulsory} />
          <Readout label={tr("Fallos de capacidad", "Capacity misses")} value={`${counts.capacity}`} color={KIND_COLOR.capacity} />
          <Readout label={tr("Fallos de conflicto", "Conflict misses")} value={`${counts.conflict}`} color={KIND_COLOR.conflict} />
          <Readout label={tr("Tasa final: filas · columnas · bloques", "Final rate: rows · columns · tiles")} value={`${pct(rates.rows, 0)} · ${pct(rates.cols, 0)} · ${pct(rates.tiles, 0)}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(svgH)} viewBox={`0 0 ${w} ${r2(svgH)}`} role="img" aria-label={tr("Matriz 8 por 8 con el resultado de cada acceso y contenido de la caché por conjuntos y vías", "8 by 8 matrix with each access result and cache contents by set and way")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {/* índices */}
          {Array.from({ length: N8 }, (_, k) => (
            <g key={`ix${k}`} fontSize={10} fill="var(--viz-text)">
              <text x={r2(gx + (k + 0.5) * cell)} y={gy - 7} textAnchor="middle">{k}</text>
              <text x={gx - 7} y={r2(gy + (k + 0.5) * cell + 3.5)} textAnchor="end">{k}</text>
            </g>
          ))}
          {/* celdas */}
          {Array.from({ length: N8 * N8 }, (_, c) => {
            const r = Math.floor(c / N8);
            const col = c % N8;
            const k = lastKind.get(c);
            const inCache = resident.has(lineOfCell(c));
            return (
              <g key={c} onClick={() => onCell(c)} style={{ cursor: pattern === 'custom' ? 'pointer' : 'default' }}>
                <rect x={r2(gx + col * cell)} y={r2(gy + r * cell)} width={cell} height={cell} fill={inCache ? 'var(--viz-1)' : 'var(--surface)'} fillOpacity={inCache ? 0.16 : 1} stroke="var(--viz-grid)" strokeWidth={1} />
                {k && <circle cx={r2(gx + (col + 0.5) * cell)} cy={r2(gy + (r + 0.5) * cell)} r={r2(cell * 0.27)} fill={KIND_COLOR[k]} opacity={ev && ev.cell === c ? 1 : 0.55} />}
              </g>
            );
          })}
          {/* bordes de línea: cada fila son dos líneas de 4 elementos */}
          {Array.from({ length: N8 * 2 }, (_, L) => {
            const r = Math.floor(L / 2);
            const half = L % 2;
            const isCur = ev && ev.line === L;
            return <rect key={`L${L}`} x={r2(gx + half * 4 * cell + 1)} y={r2(gy + r * cell + 1)} width={r2(4 * cell - 2)} height={r2(cell - 2)} fill="none" stroke={isCur ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={isCur ? 2.5 : 1} rx={3} pointerEvents="none" />;
          })}
          {ev && (
            <rect x={r2(gx + (ev.cell % N8) * cell)} y={r2(gy + Math.floor(ev.cell / N8) * cell)} width={cell} height={cell} fill="none" stroke="var(--ink)" strokeWidth={2} pointerEvents="none" />
          )}
          {/* caché */}
          <g transform={`translate(${r2(cx0)}, ${r2(cy0)})`}>
            <text x={0} y={16} fontSize={12} fontWeight={650} fill="var(--ink-2)">
              {`${tr('Caché', 'Cache')}: ${nsets} ${tr('conjunto', 'set')}${nsets > 1 ? 's' : ''} × ${ways} ${tr('vía', 'way')}${ways > 1 ? 's' : ''}`}
            </text>
            {Array.from({ length: nsets }, (_, s) => (
              <g key={`s${s}`} transform={`translate(0, ${r2(28 + s * setH)})`}>
                <text x={0} y={boxH / 2 + 4} fontSize={11} fill="var(--viz-text)">{`${tr('conj.', 'set')} ${s}`}</text>
                {Array.from({ length: ways }, (_, v) => {
                  const content = ev ? ev.sets[s] : [];
                  const line = content[v];
                  const fresh = ev && line === ev.line && ev.kind !== 'hit';
                  const used = ev && line === ev.line && ev.kind === 'hit';
                  return (
                    <g key={`w${v}`} transform={`translate(${r2(52 + (v % perRow) * (boxW + 6))}, ${Math.floor(v / perRow) * (boxH + 5)})`}>
                      <rect width={boxW} height={boxH} rx={4} fill={line !== undefined ? 'var(--viz-1)' : 'transparent'} fillOpacity={line !== undefined ? 0.14 : 0} stroke={fresh ? KIND_COLOR[ev!.kind] : used ? KIND_COLOR.hit : 'var(--line)'} strokeWidth={fresh || used ? 2.5 : 1} />
                      <text x={r2(boxW / 2)} y={boxH / 2 + 4} textAnchor="middle" fontSize={boxW < 60 ? 10 : 11.5} fill="var(--ink)">
                        {line !== undefined ? lineName8(line) : tr("vacía", "empty")}
                      </text>
                    </g>
                  );
                })}
              </g>
            ))}
            <text x={0} y={r2(28 + nsets * setH + 12)} fontSize={10.5} fill="var(--viz-text)">
              {ways > 1 ? tr("Orden de uso: de la menos a la más reciente.", "Usage order: least to most recent.") : tr("Directa: cada línea tiene un único sitio.", "Direct-mapped: each line has one location.")}
            </text>
            {ev && ev.evicted !== null && (
              <text x={0} y={r2(28 + nsets * setH + 30)} fontSize={11} fill={KIND_COLOR[ev.kind]} fontWeight={650}>
                {`${tr('expulsada', 'evicted')}: ${lineName8(ev.evicted)}`}
              </text>
            )}
          </g>
        </svg>
      </div>
      {pattern !== 'custom' && <Player stepper={stepper} label={(s) => `${tr('acceso', 'access')} ${Math.min(s + 1, events.length)} / ${events.length}`} />}
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: kindLabel('hit'), color: KIND_COLOR.hit, kind: 'dot' },
            { label: kindLabel('compulsory'), color: KIND_COLOR.compulsory, kind: 'dot' },
            { label: kindLabel('capacity'), color: KIND_COLOR.capacity, kind: 'dot' },
            { label: kindLabel('conflict'), color: KIND_COLOR.conflict, kind: 'dot' },
            { label: tr("línea en la caché", "line in cache"), color: 'var(--viz-1)', kind: 'area' },
          ]}
        />
      </div>
      {status && (
        <Callout tone={!ev ? 'info' : ev.kind === 'hit' ? 'good' : 'warn'}>
          <RichText text={status} />
        </Callout>
      )}
    </Widget>
  );
}
