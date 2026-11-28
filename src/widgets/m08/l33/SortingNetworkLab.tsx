import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Callout, RichText, Legend, ControlGroup, useWidth, r2 } from '@/widgets/kit';
import { evalNetwork, prune, traceInput, evolve, layoutColumns, OPTIMAL_NET, OPTIMAL_SIZE, bubbleNet, type Comparator } from './lib';

/*
  Interactivo 4 de m08-l33: el evaluador de una búsqueda de algoritmos.
  Pregunta: ¿cómo sabe un sistema como AlphaDev o FunSearch que lo que ha encontrado es correcto, y qué hace la búsqueda?
  El lector edita una red de ordenación (añade comparadores, quita el que pulsa) y el evaluador la comprueba con las 2^n
  entradas 0-1, que por el principio 0-1 bastan para certificar que ordena cualquier entrada. Las casillas rojas son
  las entradas que no ordena; al pulsar una se ve su recorrido por la red (cables en 1, gruesos). Los comparadores que
  no actúan nunca salen en gris y se pueden podar. «Evolucionar» lanza una búsqueda élite + mutación con ese mismo
  evaluador desde la red actual y deja la mejor que encuentra.
*/

type Preset = 'optima' | 'burbuja' | 'rota' | 'vacia';
const C_COMP = 'var(--viz-1)';
const C_DEAD = 'var(--ink-3)';
const C_ONE = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';
const C_OK = 'var(--viz-3)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

const presetNet = (p: Preset, n: number): Comparator[] => {
  if (p === 'optima') return OPTIMAL_NET[n].map((c) => [...c] as Comparator);
  if (p === 'burbuja') return bubbleNet(n);
  if (p === 'rota') return OPTIMAL_NET[n].filter((_, k) => k !== Math.floor(OPTIMAL_NET[n].length / 2)).map((c) => [...c] as Comparator);
  return [];
};

const bits = (x: number, n: number) =>
  Array.from({ length: n }, (_, i) => (x >> i) & 1)
    .join('');

export default function SortingNetworkLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(4);
  const [preset, setPreset] = useState<Preset>('rota');
  const [net, setNet] = useState<Comparator[]>(() => presetNet('rota', 4));
  const [sel, setSel] = useState<number | null>(null);
  const [ci, setCi] = useState('0');
  const [cj, setCj] = useState('1');
  const [seed, setSeed] = useState(1);
  const [evoMsg, setEvoMsg] = useState<string | null>(null);
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const ev = useMemo(() => evalNetwork(net, n), [net, n]);
  const N = 1 << n;
  const selected = sel !== null ? sel : ev.failing.length ? ev.failing[0] : null;
  const trace = selected !== null ? traceInput(net, n, selected) : null;
  const cols = useMemo(() => layoutColumns(net, n), [net, n]);
  const nCols = Math.max(1, ...cols.map((c) => c + 1));

  const load = (p: Preset, m: number) => {
    setPreset(p);
    setNet(presetNet(p, m));
    setSel(null);
    setEvoMsg(null);
  };

  // ---------- geometría ----------
  const mL = 26;
  const mR = 14;
  const iw = W - mL - mR;
  const rowH = W < 420 ? 32 : 40;
  const top = 16;
  const netH = (n - 1) * rowH;
  const colW = Math.min(64, (iw - 24) / (nCols + 1));
  const ox = mL + Math.max(0, (iw - 24 - colW * (nCols + 1)) / 2);
  const xc = (c: number) => ox + colW * (c + 1);
  const yw = (w: number) => top + w * rowH;
  const xEnd = ox + colW * (nCols + 1);
  const perRow = W < 420 ? 8 : 16;
  const cell = Math.min(26, (iw - (perRow - 1) * 4) / perRow);
  const gridTop = top + netH + 40;
  const gridRows = Math.ceil(N / perRow);
  const H = gridTop + gridRows * (cell + 4) + 6;

  // valor de cada cable tras cada comparador que lo toca (para pintar el recorrido de la entrada elegida)
  const wireSegments = (w: number) => {
    const segs: { x0: number; x1: number; v: number }[] = [];
    if (!trace) return segs;
    let x0 = ox;
    let v = trace[0][w];
    net.forEach(([i, j], k) => {
      if (i === w || j === w) {
        const x = xc(cols[k]);
        segs.push({ x0, x1: x, v });
        x0 = x;
        v = trace[k + 1][w];
      }
    });
    segs.push({ x0, x1: xEnd, v });
    return segs;
  };

  const sorted = ev.failing.length === 0;
  const dead = ev.useful.filter((u) => !u).length;
  const status = (() => {
    if (!sorted)
      return { tone: 'warn' as const, text: en ? `The network fails to sort ${ev.failing.length} of the ${N} binary inputs, so it also fails to sort all real inputs: the evaluator rejects it. Select a red cell to see the failure.` : `La red no ordena ${ev.failing.length} de las ${N} entradas 0-1, así que tampoco ordena todas las entradas reales: el evaluador la rechaza. Pulsa una casilla roja para ver dónde falla.` };
    if (dead > 0) return { tone: 'info' as const, text: en ? `It sorts all ${N} binary inputs and, by the 0-1 principle, every input. But ${dead} comparator${dead > 1 ? 's never act' : ' never acts'}: prune them.` : `Ordena las ${N} entradas 0-1 y, por el principio 0-1, cualquier entrada. Pero ${dead} comparador${dead > 1 ? 'es no actúan' : ' no actúa'} nunca: pódalos.` };
    if (net.length === OPTIMAL_SIZE[n]) return { tone: 'good' as const, text: en ? `Correct with ${net.length} comparators, the known minimum for $n = ${n}$. Certification is exhaustive: ${N} inputs suffice.` : `Correcta y con ${net.length} comparadores, el mínimo conocido para $n = ${n}$. La certificación es exhaustiva: ${N} entradas bastan.` };
    return { tone: 'info' as const, text: en ? `Correct with ${net.length} comparators; the known minimum for $n = ${n}$ is ${OPTIMAL_SIZE[n]}. Try evolving.` : `Correcta con ${net.length} comparadores; el mínimo conocido para $n = ${n}$ es ${OPTIMAL_SIZE[n]}. Prueba a evolucionar.` };
  })();

  const runEvolution = () => {
    const before = net.length;
    const okBefore = sorted;
    const { best } = evolve(net, n, n >= 6 ? 400 : 200, seed * 131 + n);
    const okAfter = evalNetwork(best, n).failing.length === 0;
    setSeed(seed + 1);
    setNet(best);
    setSel(null);
    setEvoMsg(
      okAfter
        ? (en ? `The search produced a correct network with ${best.length} comparators (before: ${before}${okBefore ? '' : ', incorrect'}).` : `La búsqueda ha dejado una red correcta de ${best.length} comparadores (antes: ${before}${okBefore ? '' : ', incorrecta'}).`)
        : (en ? `This batch found no correct network: the best fails ${evalNetwork(best, n).failing.length} inputs. Press again.` : `En esta tanda no ha encontrado ninguna red correcta: la mejor falla ${evalNetwork(best, n).failing.length} entradas. Vuelve a pulsar.`),
    );
  };

  const wires = Array.from({ length: n }, (_, i) => String(i));

  return (
    <Widget
      onReset={() => {
        setN(4);
        load('rota', 4);
        setSeed(1);
      }}
      hint={en ? "Select a red cell and follow the thick wires (value 1) to see where the input fails. Select a comparator to remove it." : "Pulsa una casilla roja y sigue los cables gruesos (valor 1) para ver dónde se atasca la entrada. Pulsa un comparador para quitarlo."}
      controls={
        <>
          <Segmented
            label={en ? "Number of wires $n$" : "Número de cables $n$"}
            value={String(n)}
            options={[3, 4, 5, 6].map((v) => ({ value: String(v), label: String(v) }))}
            onChange={(v) => {
              const m = Number(v);
              setN(m);
              setCi('0');
              setCj('1');
              load(preset, m);
            }}
          />
          <Select
            label={en ? "Starting network" : "Red de partida"}
            value={preset}
            options={[
              { value: 'rota', label: en ? 'Optimal minus one comparator' : 'Óptima sin un comparador' },
              { value: 'optima', label: en ? 'Known optimal' : 'Óptima conocida' },
              { value: 'burbuja', label: en ? 'Bubble' : 'Burbuja' },
              { value: 'vacia', label: en ? 'Empty' : 'Vacía' },
            ]}
            onChange={(p) => load(p, n)}
          />
          <ControlGroup title={en ? "Append a comparator" : "Añadir un comparador al final"}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <Select label={en ? "Wire" : "Cable"} value={ci} options={wires.map((w) => ({ value: w, label: w }))} onChange={setCi} />
              <Select label={en ? "with" : "con"} value={cj} options={wires.map((w) => ({ value: w, label: w }))} onChange={setCj} />
              <Button
                onClick={() => {
                  const a = Number(ci);
                  const b = Number(cj);
                  if (a === b) return;
                  setNet([...net, [Math.min(a, b), Math.max(a, b)]]);
                  setSel(null);
                }}
              >
                {en ? 'Add' : 'Añadir'}
              </Button>
            </div>
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setNet(prune(net, n))} disabled={dead === 0}>
              {en ? 'Prune' : 'Podar'}
            </Button>
            <Button variant="primary" onClick={runEvolution}>
              {en ? 'Evolve' : 'Evolucionar'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Comparators" : "Comparadores"} value={String(net.length)} color={C_COMP} emphasis />
          <Readout label={en ? "Unsorted binary inputs" : "Entradas 0-1 sin ordenar"} value={`${ev.failing.length} ${en ? 'of' : 'de'} ${N}`} color={sorted ? C_OK : C_BAD} />
          <Readout label={en ? "Comparators that never act" : "Comparadores que nunca actúan"} value={String(dead)} />
          <Readout label={en ? "Known minimum" : "Mínimo conocido"} value={String(OPTIMAL_SIZE[n])} />
          {selected !== null && trace && <Readout label={en ? "Selected input → output" : "Entrada elegida → salida"} value={`${bits(selected, n)} → ${trace[trace.length - 1].join('')}`} color={C_ONE} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
          {evoMsg && (
            <Callout tone="info">
              <RichText text={evoMsg} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Sorting network, path of a binary input, and table of inputs sorted or not by the network" : "Red de ordenación, recorrido de una entrada 0-1 y tabla de entradas que la red ordena o no"} style={{ display: 'block', maxWidth: '100%' }}>
          {Array.from({ length: n }, (_, w) => (
            <g key={w}>
              <text x={r2(ox - 8)} y={r2(yw(w) + 3.5)} textAnchor="end" style={{ ...txt, fontSize: 12 }}>
                {w}
              </text>
              {trace
                ? wireSegments(w).map((s, k) => (
                    <line key={k} x1={r2(s.x0)} x2={r2(s.x1)} y1={r2(yw(w))} y2={r2(yw(w))} stroke={s.v ? C_ONE : 'var(--line-strong)'} strokeWidth={s.v ? 4 : 1.4} strokeLinecap="round" />
                  ))
                : <line x1={r2(ox)} x2={r2(xEnd)} y1={r2(yw(w))} y2={r2(yw(w))} stroke="var(--line-strong)" strokeWidth={1.4} />}
              {trace && (
                <text x={r2(xEnd + 6)} y={r2(yw(w) + 3.5)} style={{ ...txt, fill: trace[trace.length - 1][w] ? C_ONE : 'var(--viz-text)', fontWeight: 700 }}>
                  {trace[trace.length - 1][w]}
                </text>
              )}
            </g>
          ))}
          {net.map(([i, j], k) => {
            const x = r2(xc(cols[k]));
            const col = ev.useful[k] ? C_COMP : C_DEAD;
            return (
              <g
                key={k}
                onClick={() => {
                  setNet(net.filter((_, t) => t !== k));
                  setSel(null);
                }}
                style={{ cursor: 'pointer' }}
              >
                <title>{en ? `Comparator ${k + 1}: wires ${i} and ${j} (select to remove)` : `Comparador ${k + 1}: cables ${i} y ${j} (pulsa para quitarlo)`}</title>
                <line x1={x} x2={x} y1={r2(yw(i))} y2={r2(yw(j))} stroke="transparent" strokeWidth={14} />
                <line x1={x} x2={x} y1={r2(yw(i))} y2={r2(yw(j))} stroke={col} strokeWidth={2.6} strokeDasharray={ev.useful[k] ? undefined : '3 3'} />
                <circle cx={x} cy={r2(yw(i))} r={5.5} fill={col} />
                <circle cx={x} cy={r2(yw(j))} r={5.5} fill={col} />
              </g>
            );
          })}

          <text x={mL} y={r2(gridTop - 10)} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {N} {en ? 'binary inputs (bit i = wire i): green sorted, red not' : 'entradas 0-1 (bit i = cable i): verde ordenada, roja no'}
          </text>
          {Array.from({ length: N }, (_, x) => {
            const bad = ev.failing.includes(x);
            const r = Math.floor(x / perRow);
            const c = x % perRow;
            const isSel = selected === x;
            return (
              <g key={x} onClick={() => setSel(x)} style={{ cursor: 'pointer' }}>
                <title>{`${bits(x, n)}: ${bad ? (en ? 'not sorted' : 'no la ordena') : (en ? 'sorted' : 'ordenada')}`}</title>
                <rect x={r2(mL + c * (cell + 4))} y={r2(gridTop + r * (cell + 4))} width={r2(cell)} height={r2(cell)} rx={3} fill={bad ? C_BAD : C_OK} opacity={isSel ? 1 : 0.55} stroke={isSel ? 'var(--ink-1)' : 'none'} strokeWidth={2} />
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'comparator: minimum above, maximum below' : 'comparador: mínimo arriba, máximo abajo', color: C_COMP, kind: 'line' },
              { label: en ? 'comparator that never acts' : 'comparador que nunca actúa', color: C_DEAD, kind: 'dash' },
              { label: en ? 'wire with value 1 for selected input' : 'cable con valor 1 en la entrada elegida', color: C_ONE, kind: 'line' },
              { label: en ? 'unsorted binary input' : 'entrada 0-1 no ordenada', color: C_BAD, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
