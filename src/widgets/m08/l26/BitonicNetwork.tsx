import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, rng } from '@/widgets/kit';
import { bitonicNetwork, isSorted, randomPermTest, stageValues, zeroOneTest, px, txt } from './lib';

/*
  Interactivo 3 de m08-l26: «Red de ordenación bitónica».
  Pregunta: ¿por qué basta comprobar las 2ⁿ entradas de ceros y unos para saber que una red ordena cualquier entrada?
  Cables horizontales (arriba el índice 0) y comparadores verticales; la flecha apunta al cable que recibe el máximo.
  Los valores fluyen etapa a etapa (todas las comparaciones de una etapa son independientes). El usuario conmuta los bits
  de entrada, cambia a enteros, y puede romper comparadores con un clic: la prueba exhaustiva 0-1 detecta el fallo y
  ofrece un contraejemplo, mientras que unas cuantas permutaciones aleatorias pueden no encontrarlo.
*/

const C_ASC = 'var(--viz-2)';
const C_DESC = 'var(--viz-7)';
const C_ONE = 'var(--viz-1)';
const SEQ = ['--seq-100', '--seq-200', '--seq-300', '--seq-400', '--seq-500', '--seq-600', '--seq-700'];

function randomPerm(n: number, seed: number) {
  const r = rng(seed);
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const DEFAULT_BITS: Record<number, number[]> = {
  8: [1, 0, 1, 1, 0, 0, 1, 0],
  16: [1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0],
};

export default function BitonicNetwork({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [n, setN] = useState<8 | 16>(8);
  const [mode, setMode] = useState<'bits' | 'ints'>('bits');
  const [bits, setBits] = useState<number[]>(DEFAULT_BITS[8]);
  const [seed, setSeed] = useState(3);
  const [broken, setBroken] = useState<Set<number>>(new Set());
  const net = useMemo(() => bitonicNetwork(n), [n]);
  const S = net.stages.length;
  const input = mode === 'bits' ? bits : randomPerm(n, seed);
  const stepper = useStepper(S + 1, { interval: 800, startAtEnd: true });
  const s = Math.min(stepper.step, S);
  const { vals, swapped } = useMemo(() => stageValues(input, net.comps, broken, S), [input.join(','), net, broken, S]);
  const zo = useMemo(() => zeroOneTest(n, net.comps, broken), [n, net, broken]);
  const permFails = useMemo(() => randomPermTest(n, net.comps, broken, 200, 11), [n, net, broken]);
  const out = vals[S];
  const sorted = isSorted(out);

  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = W < 470;
  const ws = n === 8 ? (narrow ? 28 : 36) : narrow ? 18 : 24;
  const top = 26;
  const H = top + (n - 1) * ws + 16;
  const labW = 26;
  const totalUnits = net.stages.reduce((a, st) => a + st.width, 0) + S * 1.3 + 0.6;
  const unit = (W - 2 * labW - 12) / totalUnits;
  const stageX: number[] = [];
  {
    let x = labW + 6 + 0.9 * unit;
    for (const st of net.stages) {
      stageX.push(x);
      x += st.width * unit + 1.3 * unit;
    }
    stageX.push(x);
  }
  const compX = (c: { stage: number; sub: number }) => px(stageX[c.stage] + (c.sub + 0.5) * unit);
  const boundX = (k: number) => px(k === 0 ? labW + 4 : k === S ? W - labW - 4 : stageX[k] - 0.65 * unit);
  const yOf = (w: number) => px(top + w * ws);
  const valColor = (v: number) => (mode === 'bits' ? (v ? C_ONE : 'var(--line-strong)') : `var(${SEQ[Math.min(6, Math.floor((v * 7) / n))]})`);
  const valWidth = (v: number) => (mode === 'bits' ? (v ? 3.2 : 1.3) : 2.6);

  // segmentos de cable: en la etapa k, cada cable cambia de valor en la x de su comparador
  const wireAt: number[][] = Array.from({ length: S }, () => Array(n).fill(0));
  for (const c of net.comps) {
    wireAt[c.stage][c.i] = compX(c);
    wireAt[c.stage][c.l] = compX(c);
  }

  const toggleBit = (w: number) => {
    if (mode !== 'bits') return;
    setBits((b) => b.map((x, i) => (i === w ? 1 - x : x)));
    stepper.setPlaying(false);
    stepper.setStep(S);
  };
  const toggleComp = (id: number) => {
    setBroken((b) => {
      const nb = new Set(b);
      if (nb.has(id)) nb.delete(id);
      else nb.add(id);
      return nb;
    });
  };

  const msg: { tone: 'info' | 'good' | 'warn'; text: string } = broken.size
    ? zo.fails
      ? {
          tone: 'warn',
          text: `Con ${broken.size} comparador${broken.size > 1 ? 'es' : ''} roto${broken.size > 1 ? 's' : ''}, ${zo.fails} de las $2^{${n}}$ entradas de ceros y unos salen desordenadas${permFails ? '' : ', aunque las 200 permutaciones aleatorias de prueba salen bien'}. Carga el contraejemplo.`,
        }
      : { tone: 'good', text: 'Las roturas son inofensivas: la red sigue ordenando las $2^n$ entradas 0-1 y, por el principio 0-1, cualquier entrada.' }
    : {
        tone: 'info',
        text: `La red completa ordena las $2^{${n}} = ${2 ** n}$ entradas de ceros y unos; por el principio 0-1, ordena cualquier entrada. Haz clic en un comparador para romperlo.`,
      };
  const msgEn = broken.size
    ? zo.fails ? `With ${broken.size} broken comparator(s), ${zo.fails} of the $2^{${n}}$ zero–one inputs come out unsorted${permFails ? '' : ', although all 200 random test permutations pass'}. Load the counterexample.`
      : 'The breakages are harmless: the network still sorts all $2^n$ zero–one inputs and, by the zero–one principle, every input.'
    : `The complete network sorts all $2^{${n}} = ${2 ** n}$ zero–one inputs; by the zero–one principle it sorts every input. Click a comparator to break it.`;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(8);
        setMode('bits');
        setBits(DEFAULT_BITS[8]);
        setSeed(3);
        setBroken(new Set());
        stepper.setPlaying(false);
        stepper.setStep(S);
      }}
      hint={en ? 'Click the inputs to change their bits and a comparator to break or repair it.' : 'Haz clic en las entradas para cambiar sus bits y en un comparador para romperlo o repararlo.'}
      controls={
        <>
          <Segmented<'8' | '16'>
            label={en ? 'Wires n' : 'Cables n'}
            value={String(n) as '8' | '16'}
            options={[
              { value: '8', label: '8' },
              { value: '16', label: '16' },
            ]}
            onChange={(v) => {
              const m = Number(v) as 8 | 16;
              setN(m);
              setBits(DEFAULT_BITS[m]);
              setBroken(new Set());
              stepper.setStep(1000);
            }}
          />
          <Segmented<'bits' | 'ints'>
            label={en ? 'Inputs' : 'Entradas'}
            value={mode}
            options={[
              { value: 'bits', label: en ? 'Zeros and ones' : 'Ceros y unos' },
              { value: 'ints', label: en ? 'Permutation' : 'Permutación' },
            ]}
            onChange={setMode}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button
              onClick={() => {
                if (mode === 'bits') {
                  const r = rng(seed * 7 + 1);
                  setBits(Array.from({ length: n }, () => (r.uniform() < 0.5 ? 1 : 0)));
                }
                setSeed((x) => x + 1);
              }}
            >
              {en ? 'Random input' : 'Entrada aleatoria'}
            </Button>
            {zo.first && (
              <Button
                variant="primary"
                onClick={() => {
                  setMode('bits');
                  setBits(zo.first as number[]);
                  stepper.setStep(S);
                }}
              >
                {en ? 'Load counterexample' : 'Cargar contraejemplo'}
              </Button>
            )}
            {broken.size > 0 && <Button onClick={() => setBroken(new Set())}>{en ? 'Repair all' : 'Reparar todo'}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Active comparators' : 'Comparadores activos'} value={`${net.comps.length - broken.size} ${en ? 'of' : 'de'} ${net.comps.length}`} />
          <Readout label={en ? 'Stages (depth)' : 'Etapas (profundidad)'} value={String(S)} />
          <Readout label={en ? 'Sorted output' : 'Salida ordenada'} value={sorted ? (en ? 'yes' : 'sí') : 'no'} emphasis color={sorted ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={en ? 'Correctly sorted 0–1 inputs' : 'Entradas 0-1 bien ordenadas'} value={`${2 ** n - zo.fails} ${en ? 'of' : 'de'} ${2 ** n}`} />
          <Readout label={en ? 'Unsorted random permutations' : 'Permutaciones aleatorias mal ordenadas'} value={`${permFails} ${en ? 'of' : 'de'} 200`} />
          <Callout tone={msg.tone}>
            <RichText text={en ? msgEn : msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(k) => en ? `stage ${k} of ${S}` : `etapa ${k} de ${S}`} />
        <svg width={W} height={H} role="img" aria-label={en ? 'Bitonic sorting network with values flowing through the wires' : 'Red de ordenación bitónica con los valores que fluyen por los cables'} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {/* fases de fusión: bloques de tamaño k */}
          {Array.from(new Set(net.stages.map((st) => st.k))).map((k, pi) => {
            const idx = net.stages.map((st, i) => (st.k === k ? i : -1)).filter((i) => i >= 0);
            const x0 = stageX[idx[0]] - 0.55 * unit;
            const x1 = stageX[idx[idx.length - 1] + 1] - 0.75 * unit;
            return (
              <g key={`ph${k}`}>
                <rect x={px(x0)} y={top - 20} width={px(x1 - x0)} height={px(H - top + 16)} rx={5} fill={pi % 2 ? 'var(--surface-2)' : 'var(--surface-sunken)'} opacity={0.7} />
                <text x={px((x0 + x1) / 2)} y={top - 9} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
                  {x1 - x0 > 34 ? `${en ? 'of' : 'de'} ${k}` : String(k)}
                </text>
              </g>
            );
          })}
          <text x={px(stageX[0] - 0.55 * unit - 4)} y={top - 9} textAnchor="end" style={{ ...txt, fontSize: 9, fill: 'var(--ink-3)' }}>
            {en ? 'blocks' : 'bloques'}
          </text>
          {/* cables */}
          {Array.from({ length: n }, (_, w) => {
            const segs = [];
            let x = boundX(0);
            for (let k = 0; k < S; k++) {
              const xc = wireAt[k][w];
              const xe = boundX(k + 1);
              const before = k < s;
              const v0 = vals[k][w];
              const v1 = vals[k + 1][w];
              segs.push(
                <line key={`a${k}`} x1={x} x2={xc} y1={yOf(w)} y2={yOf(w)} stroke={before ? valColor(v0) : 'var(--line)'} strokeWidth={before ? valWidth(v0) : 1.2} strokeLinecap="round" />,
                <line key={`b${k}`} x1={xc} x2={xe} y1={yOf(w)} y2={yOf(w)} stroke={before ? valColor(v1) : 'var(--line)'} strokeWidth={before ? valWidth(v1) : 1.2} strokeLinecap="round" />,
              );
              x = xe;
            }
            return <g key={`w${w}`}>{segs}</g>;
          })}
          {/* comparadores */}
          {net.comps.map((c) => {
            const x = compX(c);
            const isBroken = broken.has(c.id);
            const col = isBroken ? 'var(--ink-3)' : c.asc ? C_ASC : C_DESC;
            const active = c.stage === s - 1;
            const sw = swapped.has(c.id) && c.stage < s;
            const yMax = c.asc ? yOf(c.l) : yOf(c.i);
            const dir = c.asc ? 1 : -1;
            return (
              <g key={`c${c.id}`} onClick={() => toggleComp(c.id)} style={{ cursor: 'pointer' }}>
                <rect x={px(x - 6)} y={px(yOf(c.i) - 4)} width={12} height={px(yOf(c.l) - yOf(c.i) + 8)} fill="transparent" />
                <line x1={x} x2={x} y1={yOf(c.i)} y2={yOf(c.l)} stroke={col} strokeWidth={active ? 2.6 : 1.7} strokeDasharray={isBroken ? '3 3' : undefined} opacity={s > 0 && !active && c.stage < s ? 0.75 : 1} />
                <circle cx={x} cy={yOf(c.i)} r={sw ? 3.6 : 2.6} fill={isBroken ? 'var(--viz-surface)' : col} stroke={col} strokeWidth={1.2} />
                {!isBroken && (
                  <path
                    d={`M ${px(x - 4)} ${px(yMax - dir * 6.5)} L ${px(x + 4)} ${px(yMax - dir * 6.5)} L ${x} ${px(yMax - dir * 0.5)} Z`}
                    fill={col}
                  />
                )}
                {isBroken && <circle cx={x} cy={yOf(c.l)} r={2.6} fill="var(--viz-surface)" stroke={col} strokeWidth={1.2} />}
              </g>
            );
          })}
          {/* valores en la frontera actual */}
          {s > 0 &&
            s < S &&
            vals[s].map((v, w) => (
              <g key={`chip${w}`}>
                <rect x={px(boundX(s) - 8)} y={px(yOf(w) - 7.5)} width={16} height={15} rx={4} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1} />
                <text x={boundX(s)} y={px(yOf(w) + 3.8)} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink)', fontWeight: 650 }}>
                  {v}
                </text>
              </g>
            ))}
          {/* entradas y salidas */}
          {input.map((v, w) => (
            <g key={`in${w}`} onClick={() => toggleBit(w)} style={{ cursor: mode === 'bits' ? 'pointer' : 'default' }}>
              <rect x={1} y={px(yOf(w) - 8.5)} width={labW - 6} height={17} rx={4} fill={mode === 'bits' && v ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)'} stroke="var(--line-strong)" />
              <text x={px(1 + (labW - 6) / 2)} y={px(yOf(w) + 4)} textAnchor="middle" style={{ ...txt, fontSize: 11, fill: 'var(--ink)', fontWeight: 650 }}>
                {v}
              </text>
            </g>
          ))}
          {out.map((v, w) => {
            const bad = s === S && w > 0 && out[w - 1] > v;
            return (
              <g key={`out${w}`} opacity={s === S ? 1 : 0.25}>
                <rect x={px(W - labW + 5)} y={px(yOf(w) - 8.5)} width={labW - 6} height={17} rx={4} fill={bad ? 'color-mix(in srgb, var(--viz-8) 22%, var(--viz-surface))' : 'var(--surface-2)'} stroke={bad ? 'var(--viz-8)' : 'var(--line-strong)'} />
                <text x={px(W - labW + 5 + (labW - 6) / 2)} y={px(yOf(w) + 4)} textAnchor="middle" style={{ ...txt, fontSize: 11, fill: 'var(--ink)', fontWeight: 650 }}>
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'ascending comparator (minimum above)' : 'comparador ascendente (mínimo arriba)', color: C_ASC, kind: 'line' },
            { label: en ? 'descending (maximum above)' : 'descendente (máximo arriba)', color: C_DESC, kind: 'line' },
            ...(mode === 'bits' ? [{ label: en ? 'wire carrying a 1' : 'cable que lleva un 1', color: C_ONE, kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
