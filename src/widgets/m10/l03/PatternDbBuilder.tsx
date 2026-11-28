import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText, Legend, useNarrow, num, fmtBytes, fmtCount, VIZ } from '@/widgets/kit';
import { falling, type HeuristicKind, type IdaResult } from './lib';

/*
  Interactivo 3 de m10-l03: constructor de bases de datos de patrones para el 15-puzzle.
  Pregunta: ¿qué se gana y qué se paga al precomputar una heurística por abstracción, y cuándo se pueden sumar?
  El lector reparte las fichas en hasta tres patrones (pulsando cada ficha). Para cada patrón se muestran el tamaño
  de la tabla, P(16, k) = 16!/(16 − k)!, su memoria y los estados que recorre la búsqueda hacia atrás; un trabajador
  (pdbWorker.ts) construye de verdad las tablas en el navegador (patrones de hasta 5 fichas), mide el tiempo y la
  heurística media, y resuelve con IDA* cinco instancias fijas (paseos aleatorios desde la meta; C* = 31 a 43) con
  Manhattan, con la primera PDB y con la combinación. Sin el conmutador de aditividad, la búsqueda cuenta también los
  movimientos del hueco: la suma deja de ser admisible y IDA* devuelve soluciones más largas que C*.
*/

const INSTANCES: { board: number[]; opt: number }[] = [
  { board: [5, 1, 2, 3, 9, 11, 6, 7, 13, 4, 12, 15, 0, 8, 14, 10], opt: 31 },
  { board: [6, 5, 3, 7, 10, 0, 8, 11, 13, 4, 2, 9, 12, 14, 1, 15], opt: 34 },
  { board: [7, 0, 5, 2, 1, 6, 12, 8, 4, 13, 15, 3, 14, 9, 10, 11], opt: 39 },
  { board: [5, 3, 11, 14, 7, 2, 4, 0, 8, 1, 15, 6, 12, 10, 13, 9], opt: 40 },
  { board: [1, 0, 5, 11, 4, 3, 10, 2, 15, 9, 6, 14, 12, 7, 13, 8], opt: 43 },
];

type PresetKey = '555' | '444' | 'one5' | '663';
const PRESETS: Record<PresetKey, { label: string; groups: number[][] }> = {
  '555': { label: '5-5-5 (la del laboratorio)', groups: [[1, 2, 3, 5, 6], [4, 8, 12, 9, 13], [7, 10, 11, 14, 15]] },
  '444': { label: '4-4-4 y tres sueltas', groups: [[1, 2, 5, 6], [4, 8, 9, 12], [10, 11, 14, 15]] },
  one5: { label: 'una sola de 5', groups: [[1, 2, 3, 5, 6]] },
  '663': { label: '6-6-3 (demasiado grande aquí)', groups: [[1, 2, 3, 5, 6, 7], [4, 8, 9, 12, 13, 14], [10, 11, 15]] },
};
const MAX_K = 5;
const GCOL = [VIZ(1), VIZ(2), VIZ(3)];

const toAssign = (groups: number[][]) => {
  const a = new Array(16).fill(-1);
  groups.forEach((g, gi) => g.forEach((t) => (a[t] = gi)));
  return a;
};

interface Built {
  ms: number;
  mean: number;
  max: number;
  states: number;
}

export default function PatternDbBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetsEn: Record<PresetKey, string> = { '555': '5-5-5 (laboratory partition)', '444': '4-4-4 and three loose tiles', one5: 'one group of 5', '663': '6-6-3 (too large here)' };
  const [preset, setPreset] = useState<PresetKey>('555');
  const [assign, setAssign] = useState<number[]>(() => toAssign(PRESETS['555'].groups));
  const [additive, setAdditive] = useState(true);
  const [built, setBuilt] = useState<(Built | null)[]>([]);
  const [solved, setSolved] = useState<Partial<Record<HeuristicKind, IdaResult[]>>>({});
  const [running, setRunning] = useState(false);
  const worker = useRef<Worker | null>(null);
  const narrow = useNarrow();

  const groups = useMemo(() => [0, 1, 2].map((gi) => assign.map((a, t) => (a === gi ? t : -1)).filter((t) => t > 0)).filter((g) => g.length), [assign]);
  const tooBig = groups.some((g) => g.length > MAX_K);
  const loose = assign.map((a, t) => (t > 0 && a < 0 ? t : -1)).filter((t) => t > 0);
  const kinds: HeuristicKind[] = additive ? ['manhattan', 'one', 'sum'] : ['manhattan', 'max', 'sum'];

  useEffect(() => {
    setBuilt([]);
    setSolved({});
    worker.current?.terminate();
    worker.current = null;
    if (!groups.length || tooBig) {
      setRunning(false);
      return;
    }
    setRunning(true);
    const id = window.setTimeout(() => {
      const w = new Worker(new URL('./pdbWorker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'built') setBuilt((b) => {
          const nb = [...b];
          nb[m.index] = { ms: m.ms, mean: m.mean, max: m.max, states: m.states };
          return nb;
        });
        else if (m.type === 'solved') setSolved((s) => ({ ...s, [m.kind]: m.res }));
        else if (m.type === 'done') {
          setRunning(false);
          w.terminate();
          if (worker.current === w) worker.current = null;
        }
      };
      w.postMessage({ groups, additive, instances: INSTANCES.map((i) => i.board), kinds });
    }, 350);
    return () => {
      window.clearTimeout(id);
      worker.current?.terminate();
      worker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(groups), additive]);

  const cycle = (t: number) => {
    setAssign((a) => {
      const n = [...a];
      n[t] = a[t] >= 2 ? -1 : a[t] + 1;
      return n;
    });
  };

  const totalEntries = groups.reduce((s, g) => s + falling(16, g.length), 0);
  const kindLabel: Record<HeuristicKind, string> = {
    manhattan: 'Manhattan',
    one: en ? 'first PDB + Manhattan for remainder' : 'primera PDB + Manhattan del resto',
    max: en ? 'maximum of PDBs and Manhattan' : 'máximo de las PDB y Manhattan',
    sum: additive ? (en ? 'sum of PDBs' + (loose.length ? ' + Manhattan for loose tiles' : '') : 'suma de las PDB' + (loose.length ? ' + Manhattan de las sueltas' : '')) : (en ? 'sum of PDBs (not admissible)' : 'suma de las PDB (no admisible)'),
  };
  const totalNodes = (k: HeuristicKind) => solved[k]?.reduce((s, r) => s + r.nodes, 0);
  const meanH0 = (k: HeuristicKind) => (solved[k] ? solved[k]!.reduce((s, r) => s + r.h0, 0) / INSTANCES.length : undefined);
  const nOpt = (k: HeuristicKind) => solved[k]?.filter((r, i) => r.complete && r.cost === INSTANCES[i].opt).length;
  const mNodes = totalNodes('manhattan');
  const sNodes = totalNodes('sum');
  const badSum = !additive && solved.sum && solved.sum.some((r, i) => r.h0 > INSTANCES[i].opt);

  const cell = narrow ? 52 : 58;
  const th: CSSProperties = { textAlign: 'right', padding: '3px 6px', fontWeight: 600, color: 'var(--ink-2)', borderBottom: '1px solid var(--line-strong)', whiteSpace: 'nowrap' };
  const td: CSSProperties = { textAlign: 'right', padding: '3px 6px', borderBottom: '1px solid var(--line)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('555');
        setAssign(toAssign(PRESETS['555'].groups));
        setAdditive(true);
      }}
      hint={en ? 'Select a tile to change its pattern (gray: none). The tables are actually built in your browser.' : 'Pulsa una ficha para cambiarla de patrón (gris: en ninguno). Las tablas se construyen de verdad en tu navegador.'}
      controls={
        <>
          <Select
            label={en ? 'Partition' : 'Partición'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? presetsEn[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setAssign(toAssign(PRESETS[k].groups));
            }}
          />
          <Toggle label={en ? 'Count only moves of pattern tiles' : 'Contar solo los movimientos de las fichas del patrón'} checked={additive} onChange={setAdditive} color={VIZ(3)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Total entries (1 byte each)' : 'Entradas en total (1 byte cada una)'} value={`${fmtCount(totalEntries)} = ${fmtBytes(totalEntries)}`} />
          {mNodes !== undefined && sNodes !== undefined && additive && <Readout label={en ? 'Nodes: Manhattan / sum of PDBs' : 'Nodos: Manhattan / suma de PDB'} value={`${num(mNodes / Math.max(sNodes, 1), 1)}×`} emphasis />}
          {running && <Callout tone="info">{en ? 'Building the tables and solving five instances…' : 'Construyendo las tablas y resolviendo las cinco instancias…'}</Callout>}
          {tooBig && (
            <Callout tone="warn">
              <RichText text={en ? `A ${Math.max(...groups.map((g) => g.length))}-tile pattern has ${fmtCount(falling(16, Math.max(...groups.map((g) => g.length))))} entries, but backward search visits ${fmtCount(falling(16, Math.max(...groups.map((g) => g.length)) + 1))} states with the blank: only patterns of up to ${MAX_K} tiles are built here.` : `Un patrón de ${Math.max(...groups.map((g) => g.length))} fichas tiene ${fmtCount(falling(16, Math.max(...groups.map((g) => g.length))))} entradas, pero su búsqueda hacia atrás recorre ${fmtCount(falling(16, Math.max(...groups.map((g) => g.length)) + 1))} estados con el hueco: aquí solo se construyen patrones de hasta ${MAX_K} fichas.`} />
            </Callout>
          )}
          {badSum && (
            <Callout tone="warn">
              <RichText text={en ? 'The tables also count blank moves, shared by all: the sum of $h$ in the initial state exceeds $C^*$ and IDA* returns solutions longer than optimal. Only the maximum is valid with these tables.' : 'Las tablas cuentan también los movimientos del hueco, que comparten todas: la suma de $h$ en el estado inicial supera a $C^*$ y IDA∗ devuelve soluciones más largas que la óptima. Con estas tablas solo vale el máximo.'} />
            </Callout>
          )}
          {additive && !running && sNodes !== undefined && (
            <Callout tone="good">
              <RichText text={en ? `Disjoint groups counting only their own moves: the sum is admissible and all ${INSTANCES.length} solutions are optimal.` : `Grupos disjuntos que solo cuentan sus propios movimientos: la suma es admisible y las ${INSTANCES.length} soluciones son óptimas.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' }}>
        <div role="group" aria-label={en ? 'Goal board: select a tile to change its pattern' : 'Tablero meta: pulsa una ficha para cambiar su patrón'} style={{ display: 'grid', gridTemplateColumns: `repeat(4, ${cell}px)`, gap: 4, flex: '0 0 auto' }}>
          {Array.from({ length: 16 }, (_, t) => {
            const gi = assign[t];
            const col = gi >= 0 ? GCOL[gi] : 'var(--ink-3)';
            return t === 0 ? (
              <div key={t} style={{ height: cell, border: '1px dashed var(--line-strong)', borderRadius: 6, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: 11 }}>
                {en ? 'blank' : 'hueco'}
              </div>
            ) : (
              <button
                key={t}
                type="button"
                onClick={() => cycle(t)}
                aria-label={en ? `tile ${t}: ${gi >= 0 ? `pattern ${gi + 1}` : 'no pattern'}` : `ficha ${t}: ${gi >= 0 ? `patrón ${gi + 1}` : 'en ningún patrón'}`}
                style={{
                  height: cell,
                  borderRadius: 6,
                  border: `2px solid ${col}`,
                  background: gi >= 0 ? `color-mix(in srgb, ${col} 22%, var(--viz-surface))` : 'var(--surface-3)',
                  color: gi >= 0 ? 'var(--ink)' : 'var(--ink-3)',
                  font: '600 1.05rem var(--font-sans)',
                  cursor: 'pointer',
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
        <div style={{ flex: '1 1 260px', minWidth: 0, overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: narrow ? 12 : 13, width: '100%' }}>
            <thead>
              <tr>
                <th style={{ ...th, textAlign: 'left' }}>{en ? 'pattern' : 'patrón'}</th>
                <th style={th}>k</th>
                <th style={th}>{en ? 'entries' : 'entradas'}</th>
                {!narrow && <th style={th}>{en ? 'BFS states' : 'estados BFS'}</th>}
                <th style={th}>{en ? 'time' : 'tiempo'}</th>
                <th style={th}>{en ? 'mean h' : 'h media'}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g, i) => (
                <tr key={i}>
                  <td style={{ ...td, textAlign: 'left' }}>
                    <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: GCOL[assign[g[0]]], marginRight: 6 }} />
                    {g.join(' ')}
                  </td>
                  <td style={td}>{g.length}</td>
                  <td style={td}>{fmtCount(falling(16, g.length))}</td>
                  {!narrow && <td style={td}>{fmtCount(falling(16, g.length + 1))}</td>}
                  <td style={td}>{built[i] ? `${num(built[i]!.ms / 1000, 2)} s` : g.length > MAX_K ? 'no' : '…'}</td>
                  <td style={td}>{built[i] ? num(built[i]!.mean, 2) : '…'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-3)', margin: '4px 0 10px' }}>
            {en ? `entries = 16!/(16 − k)!; ${narrow ? `backward search visits 16!/(15 − k)! states (${groups.map((g) => fmtCount(falling(16, g.length + 1))).join(', ')})` : 'BFS states = 16!/(15 − k)! (pattern tiles and blank)'}; mean h over all entries${loose.length ? `; loose (count their Manhattan): ${loose.join(' ')}` : ''}` : `entradas = 16!/(16 − k)!; ${narrow ? `la búsqueda hacia atrás recorre 16!/(15 − k)! estados (${groups.map((g) => fmtCount(falling(16, g.length + 1))).join(', ')})` : 'estados BFS = 16!/(15 − k)! (las fichas del patrón y el hueco)'}; h media sobre todas las entradas${loose.length ? `; sueltas (cuentan su Manhattan): ${loose.join(' ')}` : ''}`}
          </div>
          <table style={{ borderCollapse: 'collapse', fontSize: narrow ? 12 : 13, width: '100%' }}>
            <thead>
              <tr>
                <th style={{ ...th, textAlign: 'left' }}>{en ? 'heuristic' : 'heurística'}</th>
                <th style={th}>{en ? 'mean h(s₀)' : 'h(s₀) media'}</th>
                <th style={th}>{en ? 'IDA* nodes' : 'nodos IDA*'}</th>
                <th style={th}>{en ? 'optimal' : 'óptimas'}</th>
              </tr>
            </thead>
            <tbody>
              {kinds.map((k) => {
                const n = totalNodes(k);
                const o = nOpt(k);
                return (
                  <tr key={k}>
                    <td style={{ ...td, textAlign: 'left', whiteSpace: 'normal' }}>{kindLabel[k]}</td>
                    <td style={td}>{meanH0(k) !== undefined ? num(meanH0(k)!, 1) : '…'}</td>
                    <td style={td}>{n !== undefined ? fmtCount(n) : '…'}</td>
                    <td style={{ ...td, color: o !== undefined && o < INSTANCES.length ? VIZ(8) : undefined, fontWeight: o !== undefined && o < INSTANCES.length ? 700 : undefined }}>{o !== undefined ? `${o}/${INSTANCES.length}` : '…'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>
            {en ? `five fixed instances with C* = ${INSTANCES.map((i) => i.opt).join(', ')} (mean C* ${num(INSTANCES.reduce((s, i) => s + i.opt, 0) / INSTANCES.length, 1)}); nodes = total generated over all five` : `cinco instancias fijas con C* = ${INSTANCES.map((i) => i.opt).join(', ')} (C* medio ${num(INSTANCES.reduce((s, i) => s + i.opt, 0) / INSTANCES.length, 1)}); nodos = suma de los generados en las cinco`}
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'pattern 1' : 'patrón 1', color: GCOL[0], kind: 'area' },
            { label: en ? 'pattern 2' : 'patrón 2', color: GCOL[1], kind: 'area' },
            { label: en ? 'pattern 3' : 'patrón 3', color: GCOL[2], kind: 'area' },
            { label: en ? 'no pattern' : 'en ningún patrón', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

