import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, ControlGroup, Legend, useAnimationFrame, useWidth, rng } from '@/widgets/kit';
import { Play, Pause, RotateCcw } from 'lucide-react';
import {
  KEY_RANGE,
  makeInput,
  inversions,
  traceInsertion,
  traceMerge,
  traceRadix,
  radixPasses,
  frameAt,
  type InputKind,
  type Trace,
} from './lib';

/*
  Interactivo 3 de m08-l02: carrera de ordenaciones.
  Pregunta: ¿qué cuesta de verdad cada ordenación y de qué depende?
  Las tres corren con el mismo reloj, medido en accesos al array (lecturas y escrituras de celdas), no en pasos de
  cada algoritmo: gana la que menos accede. La inserción depende de las inversiones; mergesort apenas del orden de la
  entrada; radix solo de n y de la base. Con la pasada inestable el radix deja de ordenar.
*/

const C_BASE = 'var(--viz-1)';
const C_SORTED = 'var(--viz-3)';
const C_READ = 'var(--viz-2)';
const C_WRITE = 'var(--viz-5)';
const C_AUX = 'var(--viz-7)';
const C_BAD = 'var(--viz-8)';

const INPUTS: { value: InputKind; label: string }[] = [
  { value: 'random', label: 'Aleatoria' },
  { value: 'nearly', label: 'Casi ordenada' },
  { value: 'sorted', label: 'Ya ordenada' },
  { value: 'reversed', label: 'Invertida' },
  { value: 'few', label: 'Pocas claves distintas (4)' },
];

type PanelKind = 'insertion' | 'merge' | 'radix';

function Panel({ title, tag, kind, trace, t, en }: { title: string; tag: string; kind: PanelKind; trace: Trace; t: number; en: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(260, 160);
  const k = frameAt(trace.frames, t);
  const f = trace.frames[k];
  const done = t >= trace.total.acc;
  const n = f.a.length;
  const mainH = 92;
  const auxH = 34;
  const gap = 10;
  const H = mainH + gap + auxH + 4;
  const bw = (w - 2) / n;
  const space = bw > 6 ? 1.5 : bw > 3.5 ? 1 : 0.4;
  const hOf = (v: number, hmax: number) => 3 + (v / KEY_RANGE) * (hmax - 4);
  const descent = (i: number) => (i > 0 && f.a[i - 1] > f.a[i]) || (i < n - 1 && f.a[i] > f.a[i + 1]);
  const finalOk = done && trace.sorted;
  const finalBad = done && !trace.sorted;
  const hasAux = kind !== 'insertion';

  return (
    <div ref={ref} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 10, padding: '0.55rem 0.6rem 0.6rem', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, marginBottom: 4 }}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{title}</strong>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{tag}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="img" aria-label={en ? `${title}: ${f.cmp} comparisons, ${f.mov} moves` : `${title}: ${f.cmp} comparaciones, ${f.mov} movimientos`}>
        {kind === 'merge' && f.seg && !done && <rect x={f.seg[0] * bw + 1} y={0} width={(f.seg[1] - f.seg[0]) * bw} height={mainH + gap + auxH} rx={3} fill="var(--accent-softer)" />}
        {f.a.map((v, i) => {
          if (i === f.gap) return null;
          const hl = f.ha.includes(i);
          let fill = C_BASE;
          if (finalOk) fill = C_SORTED;
          else if (finalBad && descent(i)) fill = C_BAD;
          else if (hl) fill = f.mode === 'write' ? C_WRITE : C_READ;
          else if (kind === 'insertion' && f.seg && i < f.seg[1]) fill = C_SORTED;
          const dim = kind === 'merge' && f.seg && !done && (i < f.seg[0] || i >= f.seg[1]);
          const h = hOf(v, mainH);
          return <rect key={i} x={i * bw + 1 + space / 2} y={mainH - h} width={Math.max(0.8, bw - space)} height={h} rx={bw > 5 ? 1.5 : 0.5} fill={fill} opacity={dim ? 0.45 : 1} />;
        })}
        {f.gap >= 0 && f.hand !== null && (
          <rect x={f.gap * bw + 1 + space / 2} y={mainH - hOf(f.hand, mainH)} width={Math.max(0.8, bw - space)} height={hOf(f.hand, mainH)} rx={1.5} fill="none" stroke={C_READ} strokeWidth={1.6} strokeDasharray="3 2" />
        )}
        <line x1={0} x2={w} y1={mainH + 0.5} y2={mainH + 0.5} stroke="var(--line-strong)" strokeWidth={1} />
        {hasAux && f.b
          ? f.b.map((v, i) => {
              if (v < 0) return null;
              const hl = f.hb.includes(i);
              const h = hOf(v, auxH);
              return <rect key={i} x={i * bw + 1 + space / 2} y={mainH + gap + auxH - h} width={Math.max(0.8, bw - space)} height={h} rx={bw > 5 ? 1.5 : 0.5} fill={hl ? C_WRITE : C_AUX} opacity={hl ? 1 : 0.75} />;
            })
          : null}
        {!hasAux && (
          <text x={w / 2} y={mainH + gap + auxH / 2 + 3} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)">
            {en ? 'in place: no auxiliary memory' : 'en el sitio: sin memoria auxiliar'}
          </text>
        )}
        {hasAux && (
          <text x={w - 3} y={mainH + gap + 9} textAnchor="end" fontSize={9} fill="var(--ink-3)">
            buffer
          </text>
        )}
      </svg>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 6 }}>
        {[
          [en ? 'comparisons' : 'comparaciones', f.cmp],
          [en ? 'moves' : 'movimientos', f.mov],
          [en ? 'accesses' : 'accesos', f.acc],
        ].map(([lab, val]) => (
          <div key={lab as string} style={{ minWidth: 0, borderRadius: 6, background: 'var(--surface-2)', padding: '3px 6px' }}>
            <div style={{ fontSize: 9.5, color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lab}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: lab === (en ? 'accesses' : 'accesos') ? 700 : 500, fontSize: 'var(--text-sm)' }}>{val}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 5, minHeight: '1.3em', fontSize: 'var(--text-xs)', color: finalBad ? 'var(--danger-ink)' : finalOk ? 'var(--success-ink)' : 'var(--ink-3)', fontWeight: done ? 650 : 400 }}>
        {finalOk ? (en ? `✓ sorted in ${trace.total.acc} accesses` : `✓ ordenada en ${trace.total.acc} accesos`) : finalBad ? (en ? '✗ finished but is NOT sorted' : '✗ terminó pero NO está ordenada') : (en ? translateNote(f.note) : f.note)}
      </div>
    </div>
  );
}

function translateNote(note: string): string {
  return note.replace(/^pasada (\d+) de (\d+)/, 'pass $1 of $2').replace(/^inicio$/, 'start').replace(/^fin$/, 'finished').replace(/^coge a\[/, 'take a[')
    .replace(/^compara$/, 'compare').replace(/^desplaza$/, 'shift').replace(/^inserta$/, 'insert')
    .replace('lee las cabezas', 'read the heads').replace('compara las cabezas', 'compare the heads')
    .replace('escribe en el buffer', 'write to buffer').replace('vuelca el resto', 'copy the remainder')
    .replace('copia de vuelta', 'copy back').replace('pone a 0 los', 'zero the').replace('contadores', 'counters')
    .replace('cuenta el dígito', 'count the digit').replace('sumas de prefijos', 'prefix sums')
    .replace('reparte', 'distribute').replace('el buffer pasa a ser el array', 'buffer becomes the array')
    .replace('pasada', 'pass');
}

export default function SortingRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<InputKind>('random');
  const [n, setN] = useState(48);
  const [base, setBase] = useState(32);
  const [unstable, setUnstable] = useState(false);
  const [seed, setSeed] = useState(3);
  const [T, setT] = useState(1e9);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(300);

  const input = useMemo(() => makeInput(kind, n, rng(seed * 7919 + n).uniform), [kind, n, seed]);
  const ti = useMemo(() => traceInsertion(input), [input]);
  const tm = useMemo(() => traceMerge(input), [input]);
  const tr = useMemo(() => traceRadix(input, base, unstable), [input, base, unstable]);
  const inv = useMemo(() => inversions(input), [input]);
  const maxT = Math.max(ti.total.acc, tm.total.acc, tr.total.acc);
  const Tc = Math.min(T, maxT);

  useAnimationFrame((_, dt) => {
    const next = Math.min(maxT, Tc + rate * dt);
    setT(next);
    if (next >= maxT) setPlaying(false);
  }, playing);

  const toggle = () => {
    if (playing) setPlaying(false);
    else {
      if (Tc >= maxT) setT(0);
      setPlaying(true);
    }
  };
  const restart = () => {
    setT(0);
    setPlaying(false);
  };
  const touch = () => {
    // al cambiar los datos, la carrera vuelve a empezar y se reproduce
    setT(0);
    setPlaying(true);
  };

  const passes = radixPasses(base);
  const results = [
    { name: 'inserción', acc: ti.total.acc },
    { name: 'mergesort', acc: tm.total.acc },
    { name: 'radix', acc: tr.total.acc },
  ].sort((a, b) => a.acc - b.acc);
  const radixWins = results[0].name === 'radix';

  const reset = () => {
    setKind('random');
    setN(48);
    setBase(32);
    setUnstable(false);
    setSeed(3);
    setT(1e9);
    setPlaying(false);
    setRate(300);
  };

  return (
    <Widget
      layout="bottom"
      ariaLabel={en ? "Sorting race" : "Carrera de ordenaciones"}
      hint={en ? "Press ▶ to watch the race. Change the input shape, size and radix base, and see which counters change." : "Pulsa ▶ para ver la carrera. Cambia la forma de la entrada, el tamaño y la base del radix, y mira qué contadores se mueven."}
      onReset={reset}
      controls={
        <>
          <Select label={en ? "Input" : "Entrada"} value={kind} options={en ? INPUTS.map((x,i) => ({...x,label:['Random','Nearly sorted','Already sorted','Reversed','Few distinct keys (4)'][i]})) : INPUTS} onChange={(q) => { setKind(q as InputKind); touch(); }} />
          <Slider label={en ? "Size $n$" : "Tamaño $n$"} value={n} min={8} max={64} step={2} onChange={(q) => { setN(q); touch(); }} format={(q) => String(q)} />
          <ControlGroup title="Radix sort">
            <Segmented label={en ? "Digit base" : "Base del dígito"} value={String(base)} onChange={(q) => { setBase(Number(q)); touch(); }} options={[{ value: '2', label: '2' }, { value: '10', label: '10' }, { value: '32', label: '32' }, { value: '1000', label: '1000' }]} />
            <Toggle label={en ? "Unstable inner pass" : "Pasada interna inestable"} checked={unstable} onChange={(q) => { setUnstable(q); touch(); }} color="var(--viz-8)" />
          </ControlGroup>
          <Slider label={en ? "Speed (accesses per second)" : "Velocidad (accesos por segundo)"} value={rate} min={50} max={2000} step={50} onChange={setRate} format={(q) => String(q)} />
          <Button onClick={() => { setSeed(seed + 1); touch(); }}>{en ? 'New sample' : 'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Input inversions" : "Inversiones de la entrada"} value={`${inv} (${en ? 'max.' : 'máx.'} ${(n * (n - 1)) / 2})`} />
          <Readout label={en ? "Radix passes" : "Pasadas del radix"} value={`${passes} (base ${base})`} />
          <Readout label={en ? "Insertion total" : "Total inserción"} value={`${ti.total.acc} ${en ? 'accesses' : 'accesos'}`} />
          <Readout label={en ? "Mergesort total" : "Total mergesort"} value={`${tm.total.acc} ${en ? 'accesses' : 'accesos'}`} />
          <Readout label={en ? "Radix total" : "Total radix"} value={`${tr.total.acc} ${en ? 'accesses' : 'accesos'}`} color={tr.sorted ? undefined : C_BAD} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto auto minmax(0, 1fr)', gap: '0.5rem', alignItems: 'center', marginBottom: '0.6rem' }}>
          <button type="button" onClick={toggle} aria-label={playing ? (en ? 'Pause' : 'Pausar') : (en ? 'Play' : 'Reproducir')} style={{ width: 38, height: 38, borderRadius: '50%', border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
          <button type="button" onClick={restart} aria-label={en ? "Reset" : "Reiniciar"} style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink-2)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            <RotateCcw size={15} />
          </button>
          <div style={{ minWidth: 0 }}>
            <input
              type="range"
              min={0}
              max={maxT}
              step={1}
              value={Math.round(Tc)}
              onChange={(e) => {
                setPlaying(false);
                setT(Number(e.target.value));
              }}
              aria-label={en ? "Elapsed time in accesses" : "Tiempo transcurrido en accesos"}
              style={{ width: '100%' }}
            />
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', display: 'flex', justifyContent: 'space-between' }}>
              <span>{en ? 'time' : 'tiempo'} = {Math.round(Tc)} {en ? 'accesses' : 'accesos'}</span>
              <span>{en ? 'maximum' : 'máximo'} {maxT}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: '0.6rem' }}>
          <Panel title={en ? "Insertion" : "Inserción"} tag="Θ(n + I)" kind="insertion" trace={ti} t={Tc} en={en} />
          <Panel title="Mergesort" tag="Θ(n log n)" kind="merge" trace={tm} t={Tc} en={en} />
          <Panel title={`Radix LSD, base ${base}`} tag="Θ(d (n + b))" kind="radix" trace={tr} t={Tc} en={en} />
        </div>

        <div style={{ marginTop: '0.6rem' }}>
          <Callout tone={unstable && !tr.sorted ? 'warn' : 'info'}>
            <RichText
              text={
                unstable && !tr.sorted
                  ? (en ? 'With an unstable pass, ties for each digit are placed in reverse order and the next pass inherits that disorder: radix fails to sort. Stability matters.' : 'Con la pasada inestable, los empates de cada dígito se colocan en orden inverso y la pasada siguiente hereda ese desorden: el radix no ordena. La estabilidad no es un detalle.')
                  : (en ? `Finish order: ${results.map((r) => `${r.name === 'inserción' ? 'insertion' : r.name} (${r.acc})`).join(', ')}. ${radixWins ? `Radix makes ${passes} passes costing $n + b$ each and never compares keys.` : 'Increase $n$ or change the base and see when the order changes.'}` : `Orden de llegada: ${results.map((r) => `${r.name} (${r.acc})`).join(', ')}. ${radixWins ? `El radix hace ${passes} pasadas de coste $n + b$ cada una y nunca compara claves.` : 'Sube $n$ o cambia la base y mira cuándo cambia el orden.'}`)
              }
            />
          </Callout>
        </div>
        <Legend
          items={[
            { label: en ? 'read or compare' : 'lectura o comparación', color: C_READ, kind: 'dot' },
            { label: en ? 'write' : 'escritura', color: C_WRITE, kind: 'dot' },
            { label: en ? 'auxiliary buffer' : 'buffer auxiliar', color: C_AUX, kind: 'dot' },
            { label: en ? 'sorted prefix / result' : 'prefijo ordenado / resultado', color: C_SORTED, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
