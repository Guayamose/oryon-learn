import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Slider, Toggle, Readout, Legend, Player, useStepper, RichText, useWidth, VIZ } from '@/widgets/kit';
import { DIAG, LEFT, UP, alignmentOf, candidates, editTable, pathCost, px, tracePath, type Costs } from './lib';

/*
  Interactivo 2 de m08-l15: la tabla de la distancia de edición.
  Dos cadenas editables y los costes de cada operación. La tabla se rellena celda a celda y cada celda muestra de qué
  vecina viene su mínimo; al terminar se anima la reconstrucción del alineamiento desde la esquina final.
*/

const PRESETS: Record<string, { a: string; b: string; label: string }> = {
  kitten: { a: 'kitten', b: 'sitting', label: 'kitten / sitting' },
  intention: { a: 'intention', b: 'execution', label: 'intention / execution' },
  sunday: { a: 'sunday', b: 'saturday', label: 'sunday / saturday' },
  dna: { a: 'GATTACA', b: 'GCATGCU', label: 'GATTACA / GCATGCU (ADN)' },
  custom: { a: '', b: '', label: 'Escribir las mías' },
};

const COST_PRESETS: Record<string, { c: Costs; label: string }> = {
  unit: { c: { ins: 1, del: 1, sub: 1 }, label: 'Unitarios' },
  lcs: { c: { ins: 1, del: 1, sub: 2 }, label: 'Sustituir = 2' },
  asym: { c: { ins: 1, del: 3, sub: 2 }, label: 'Borrar caro' },
};

const COL_DIAG = VIZ(1);
const COL_UP = VIZ(8);
const COL_LEFT = VIZ(3);
const clean = (s: string) => [...s].filter((ch) => ch.charCodeAt(0) >= 32).slice(0, 12).join('');

export default function DpTableFill({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('kitten');
  const [a, setA] = useState(PRESETS.kitten.a);
  const [b, setB] = useState(PRESETS.kitten.b);
  const [costs, setCosts] = useState<Costs>({ ins: 1, del: 1, sub: 1 });
  const [showAll, setShowAll] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const m = a.length;
  const n = b.length;
  const table = useMemo(() => editTable(a, b, costs), [a, b, costs]);
  const path = useMemo(() => tracePath(a, b, table), [a, b, table]);
  const align = useMemo(() => alignmentOf(a, b, path), [a, b, path]);
  const inter = m * n;
  const total = 1 + inter + path.length;
  const stepper = useStepper(total, { interval: 230, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);
  const filled = Math.min(s, inter);
  const traced = Math.max(0, s - inter); // celdas del camino ya marcadas (desde el final)
  const active: [number, number] | null = s >= 1 && s <= inter && n > 0 ? [Math.floor((s - 1) / n) + 1, ((s - 1) % n) + 1] : null;

  const onPath = useMemo(() => {
    // celdas que pertenecen a algún camino óptimo (alcanzables hacia atrás desde la esquina final)
    const set = new Set<string>();
    const stack: [number, number][] = [[m, n]];
    while (stack.length) {
      const [i, j] = stack.pop()!;
      const key = `${i},${j}`;
      if (set.has(key)) continue;
      set.add(key);
      const bits = table.back[i][j];
      if (bits & DIAG) stack.push([i - 1, j - 1]);
      if (bits & UP) stack.push([i - 1, j]);
      if (bits & LEFT) stack.push([i, j - 1]);
    }
    return set;
  }, [table, m, n]);

  const dist = table.D[m][n];
  const pathSet = new Set(path.slice(path.length - traced).map(([i, j]) => `${i},${j}`));
  const cur = path.length - traced; // índice de la celda actual del camino
  const maxV = Math.max(1, ...table.D.flat());

  const isFilled = (i: number, j: number) => i === 0 || j === 0 || (i - 1) * n + j <= filled;

  const resetStep = () => stepper.setStep(0);
  const toEnd = () => stepper.setStep(1_000_000);
  const pickPreset = (k: string) => {
    setPreset(k);
    if (k !== 'custom') {
      setA(PRESETS[k].a);
      setB(PRESETS[k].b);
      resetStep();
    }
  };
  const edit = (which: 'a' | 'b', v: string) => {
    setPreset('custom');
    if (which === 'a') setA(clean(v));
    else setB(clean(v));
    resetStep();
  };
  const setCost = (patch: Partial<Costs>) => {
    const wasEnd = s >= total - 1;
    setCosts((c) => ({ ...c, ...patch }));
    if (wasEnd) toEnd();
  };
  const costKey = Object.entries(COST_PRESETS).find(([, v]) => v.c.ins === costs.ins && v.c.del === costs.del && v.c.sub === costs.sub)?.[0] ?? '';
  const reset = () => {
    setPreset('kitten');
    setA(PRESETS.kitten.a);
    setB(PRESETS.kitten.b);
    setCosts({ ins: 1, del: 1, sub: 1 });
    setShowAll(false);
    stepper.setPlaying(false);
    toEnd();
  };

  // ---------- geometría ----------
  const cs = Math.max(20, Math.min(40, Math.floor((w - 6) / (n + 2))));
  const W = (n + 2) * cs + 4;
  const Hs = (m + 2) * cs + 4;
  const cx = (j: number) => px(2 + (j + 1) * cs + cs / 2);
  const cy = (i: number) => px(2 + (i + 1) * cs + cs / 2);
  const small = cs < 28;

  let explain = '';
  let chips: { label: string; value: number; color: string; chosen: boolean }[] = [];
  if (active) {
    const [i, j] = active;
    const c = candidates(a, b, table, costs, i, j);
    const best = table.D[i][j];
    const sameTxt = c.same ? en ? `“${a[i - 1]}” and “${b[j - 1]}” match: a diagonal move is free.` : `«${a[i - 1]}» y «${b[j - 1]}» coinciden: avanzar en diagonal es gratis.` : en ? `“${a[i - 1]}” and “${b[j - 1]}” differ: substitution costs ${costs.sub}.` : `«${a[i - 1]}» y «${b[j - 1]}» difieren: sustituir cuesta ${costs.sub}.`;
    explain = en ? `Cell $(${i}, ${j})$: convert “${a.slice(0, i)}” to “${b.slice(0, j)}”. ${sameTxt} The minimum of the three candidates is **${best}**.` : `Celda $(${i}, ${j})$: convertir «${a.slice(0, i)}» en «${b.slice(0, j)}». ${sameTxt} El mínimo de los tres candidatos es **${best}**.`;
    chips = [
      { label: c.same ? (en ? 'match' : 'igualar') : (en ? 'substitute' : 'sustituir'), value: c.diag, color: COL_DIAG, chosen: c.diag === best },
      { label: en ? 'delete' : 'borrar', value: c.up, color: COL_UP, chosen: c.up === best },
      { label: en ? 'insert' : 'insertar', value: c.left, color: COL_LEFT, chosen: c.left === best },
    ];
  } else if (s === 0) {
    explain = en ? 'Initial state: the first row and column are known without calculation (converting an empty string to a prefix, or a prefix to empty, costs one insertion or deletion per character). Press play.' : `Estado inicial: la primera fila y la primera columna se conocen sin calcular (convertir una cadena vacía en un prefijo, o un prefijo en la cadena vacía, cuesta una inserción o un borrado por carácter). Pulsa reproducir.`;
  } else if (s <= inter + 0 && inter === 0) {
    explain = en ? 'With an empty string there are no interior cells: distance is the other string’s length times the operation cost.' : 'Con una cadena vacía no hay celdas interiores: la distancia es la longitud de la otra por el coste de la operación.';
  } else if (traced === 0 || traced < path.length) {
    explain = en ? `Reconstruction: from corner $(${m}, ${n})$, follow an arrow backward from each cell to $(0, 0)$. Each path step is an alignment operation.` : `Reconstrucción: desde la esquina $(${m}, ${n})$ se sigue, hacia atrás, una flecha de cada celda hasta llegar a $(0, 0)$. Cada paso del camino es una operación del alineamiento.`;
  }
  if (s >= total - 1 && inter + path.length > 0) {
    const cnt = (o: string) => align.ops.filter((x) => x === o).length;
    const pl = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
    const nw = table.ways[m][n];
    explain = en ? `Optimal alignment of cost **${pathCost(a, b, path, costs)}**: ${pl(cnt('M'), 'match', 'matches')}, ${pl(cnt('S'), 'substitution', 'substitutions')}, ${pl(cnt('D'), 'deletion', 'deletions')} and ${pl(cnt('I'), 'insertion', 'insertions')}. ${nw === 1 ? 'This is the **only** optimal path.' : `There are **${nw}** optimal paths in total${showAll ? ' (their cells are marked)' : ''}.`}` : `Alineamiento óptimo de coste **${pathCost(a, b, path, costs)}**: ${pl(cnt('M'), 'coincidencia', 'coincidencias')}, ${pl(cnt('S'), 'sustitución', 'sustituciones')}, ${pl(cnt('D'), 'borrado', 'borrados')} y ${pl(cnt('I'), 'inserción', 'inserciones')}. ${nw === 1 ? 'Es el **único** camino óptimo.' : `Hay **${nw}** caminos óptimos en total${showAll ? ' (las celdas de todos ellos están marcadas)' : ''}.`}`;
  }

  const revealed = Math.min(align.ops.length, Math.max(0, traced - 1));
  const lcsOk = costs.ins === 1 && costs.del === 1 && costs.sub >= 2;
  const opColor = (o: string) => (o === 'M' ? 'var(--ink-2)' : o === 'S' ? VIZ(1) : o === 'D' ? COL_UP : COL_LEFT);

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Play the fill and reconstruction or step through. Change strings or costs to recalculate the optimal path. With “Substitution = 2” the table computes the longest common subsequence.' : 'Reproduce el relleno y la reconstrucción, o avanza paso a paso. Cambia las cadenas o los costes: el camino óptimo se recalcula. Con «Sustituir = 2» la tabla calcula la subsecuencia común más larga.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} onChange={pickPreset} options={Object.entries(PRESETS).map(([value, v]) => ({ value, label: en && value === 'custom' ? 'Enter my own' : en && value === 'dna' ? 'GATTACA / GCATGCU (DNA)' : v.label }))} />
          <label style={{ display: 'grid', gap: 3, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
            {en ? 'SOURCE STRING (rows)' : 'CADENA DE ORIGEN (filas)'}
            <input value={a} onChange={(e) => edit('a', e.target.value)} spellCheck={false} maxLength={12} aria-label={en ? 'Source string' : 'Cadena de origen'} style={{ font: '0.92rem var(--font-mono)', padding: '0.3rem 0.45rem', border: '1px solid var(--viz-axis)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0 }} />
          </label>
          <label style={{ display: 'grid', gap: 3, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
            {en ? 'TARGET STRING (columns)' : 'CADENA DE DESTINO (columnas)'}
            <input value={b} onChange={(e) => edit('b', e.target.value)} spellCheck={false} maxLength={12} aria-label={en ? 'Target string' : 'Cadena de destino'} style={{ font: '0.92rem var(--font-mono)', padding: '0.3rem 0.45rem', border: '1px solid var(--viz-axis)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0 }} />
          </label>
          <Segmented<string>
            label={en ? 'Costs' : 'Costes'}
            value={costKey}
            onChange={(k) => setCost(COST_PRESETS[k].c)}
            options={Object.entries(COST_PRESETS).map(([value, v]) => ({ value, label: en ? ({ unit: 'Unit costs', lcs: 'Substitution = 2', asym: 'Costly deletion' } as Record<string, string>)[value] : v.label }))}
          />
          <Slider label={en ? 'Insertion cost' : 'Coste de insertar'} value={costs.ins} min={1} max={4} step={1} onChange={(v) => setCost({ ins: v })} color={COL_LEFT} format={(v) => String(v)} />
          <Slider label={en ? 'Deletion cost' : 'Coste de borrar'} value={costs.del} min={1} max={4} step={1} onChange={(v) => setCost({ del: v })} color={COL_UP} format={(v) => String(v)} />
          <Slider label={en ? 'Substitution cost' : 'Coste de sustituir'} value={costs.sub} min={1} max={4} step={1} onChange={(v) => setCost({ sub: v })} color={COL_DIAG} format={(v) => String(v)} />
          <Toggle label={en ? 'Mark all optimal paths' : 'Marcar todos los caminos óptimos'} checked={showAll} onChange={setShowAll} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Edit distance' : 'Distancia de edición'} value={filled >= inter ? String(dist) : '…'} color={VIZ(2)} emphasis />
          <Readout label={en ? 'Interior cells calculated' : 'Celdas interiores calculadas'} value={`${filled} ${en ? 'of' : 'de'} ${inter}`} />
          <Readout label={en ? 'Optimal paths' : 'Caminos óptimos'} value={filled >= inter ? String(table.ways[m][n]) : '…'} color={VIZ(5)} />
          {lcsOk && <Readout label={en ? 'LCS length' : 'Longitud de la LCS'} value={filled >= inter ? String((m + n - dist) / 2) : '…'} color={VIZ(3)} />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={Hs} role="img" aria-label={en ? 'Edit-distance dynamic programming table' : 'Tabla de programación dinámica de la distancia de edición'} style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }}>
          {/* rótulos */}
          <text x={cx(-1) + 0} y={cy(-1)} textAnchor="middle" dominantBaseline="central" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }} />
          {Array.from({ length: n + 1 }, (_, j) => (
            <text key={`t${j}`} x={cx(j)} y={cy(-1)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 12 : 14}px var(--font-mono)`, fill: j === 0 ? 'var(--ink-3)' : VIZ(5) }}>
              {j === 0 ? 'ε' : b[j - 1]}
            </text>
          ))}
          {Array.from({ length: m + 1 }, (_, i) => (
            <text key={`l${i}`} x={cx(-1)} y={cy(i)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 12 : 14}px var(--font-mono)`, fill: i === 0 ? 'var(--ink-3)' : VIZ(1) }}>
              {i === 0 ? 'ε' : a[i - 1]}
            </text>
          ))}
          {/* celdas */}
          {Array.from({ length: m + 1 }, (_, i) =>
            Array.from({ length: n + 1 }, (_, j) => {
              const f = isFilled(i, j);
              const v = table.D[i][j];
              const isActive = !!active && active[0] === i && active[1] === j;
              const nb = active ? (active[0] - 1 === i && active[1] - 1 === j ? COL_DIAG : active[0] - 1 === i && active[1] === j ? COL_UP : active[0] === i && active[1] - 1 === j ? COL_LEFT : null) : null;
              const onP = pathSet.has(`${i},${j}`);
              const anyP = showAll && filled >= inter && onPath.has(`${i},${j}`);
              const bits = table.back[i][j];
              return (
                <g key={`${i}-${j}`}>
                  <rect
                    x={2 + (j + 1) * cs + 1}
                    y={2 + (i + 1) * cs + 1}
                    width={cs - 2}
                    height={cs - 2}
                    rx={4}
                    fill={f ? `color-mix(in srgb, ${VIZ(1)} ${px(5 + 30 * (v / maxV))}%, var(--viz-surface))` : 'var(--surface-2)'}
                    stroke={isActive ? 'var(--ink)' : nb ? nb : onP ? VIZ(2) : anyP ? VIZ(5) : 'var(--viz-grid)'}
                    strokeWidth={isActive ? 2.6 : nb || onP ? 2.4 : anyP ? 1.8 : 1}
                  />
                  {f && (
                    <text x={cx(j)} y={cy(i) + (small ? 1 : 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 11 : 13}px var(--font-sans)`, fill: 'var(--ink)' }}>
                      {v}
                    </text>
                  )}
                  {f && i > 0 && j > 0 && (
                    <text x={2 + (j + 1) * cs + 3} y={2 + (i + 1) * cs + (small ? 8 : 10)} style={{ font: `700 ${small ? 8 : 9.5}px var(--font-sans)` }}>
                      {bits & DIAG ? <tspan fill={COL_DIAG}>↖</tspan> : null}
                      {bits & UP ? <tspan fill={COL_UP}>↑</tspan> : null}
                      {bits & LEFT ? <tspan fill={COL_LEFT}>←</tspan> : null}
                    </text>
                  )}
                </g>
              );
            }),
          )}
          {/* camino reconstruido */}
          {traced > 1 && (
            <polyline
              points={path
                .slice(path.length - traced)
                .map(([i, j]) => `${cx(j)},${cy(i)}`)
                .join(' ')}
              fill="none"
              stroke={VIZ(2)}
              strokeWidth={2.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={0.5}
            />
          )}
          {traced > 0 && cur >= 0 && cur < path.length && <circle cx={cx(path[cur][1])} cy={cy(path[cur][0])} r={5} fill={VIZ(2)} stroke="var(--viz-surface)" strokeWidth={1.5} />}
        </svg>
        <Legend
          items={[
            { label: en ? 'diagonal: match or substitute' : 'diagonal: igualar o sustituir', color: COL_DIAG, kind: 'arrow' },
            { label: en ? 'up: delete a character from $a$' : 'arriba: borrar un carácter de $a$', color: COL_UP, kind: 'arrow' },
            { label: en ? 'left: insert a character from $b$' : 'izquierda: insertar un carácter de $b$', color: COL_LEFT, kind: 'arrow' },
            { label: en ? 'optimal path' : 'camino óptimo', color: VIZ(2), kind: 'line' },
            ...(showAll ? [{ label: en ? 'cell on an optimal path' : 'celda de algún camino óptimo', color: VIZ(5), kind: 'area' as const }] : []),
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => (k === 0 ? (en ? 'start' : 'inicio') : k <= inter ? `${en ? 'cell' : 'celda'} ${k} / ${inter}` : `${en ? 'path' : 'camino'} ${Math.min(k - inter, path.length)} / ${path.length}`)} />
        </div>
        {chips.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.5rem' }}>
            {chips.map((c) => (
              <span key={c.label} style={{ border: `2px solid ${c.color}`, background: c.chosen ? `color-mix(in srgb, ${c.color} 22%, var(--viz-surface))` : 'transparent', borderRadius: 8, padding: '0.15rem 0.5rem', font: `${c.chosen ? 700 : 500} 0.8rem var(--font-sans)`, color: 'var(--ink)' }}>
                {c.label}: {c.value}
                {c.chosen ? ' ✓' : ''}
              </span>
            ))}
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.8em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
        {align.ops.length > 0 && (
          <div style={{ overflowX: 'auto', paddingBottom: 4 }} aria-label={en ? 'Alignment' : 'Alineamiento'}>
            <div style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${align.ops.length}, 1.35em)`, font: '700 0.98rem/1.35 var(--font-mono)', textAlign: 'center' }}>
              {[align.top, align.mid, align.bot].map((row, r) =>
                row.map((ch, t) => {
                  const show = t >= align.ops.length - revealed;
                  return (
                    <span key={`${r}-${t}`} style={{ color: opColor(align.ops[t]), opacity: show ? 1 : 0.0 }}>
                      {ch === ' ' ? ' ' : ch}
                    </span>
                  );
                }),
              )}
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
