import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Slider, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { makeLengths, makeBatches, wasteOf, type LenDist, type Strategy, TMAX, r2, pct, useWidth } from './lib';

/**
 * Interactivo 2 de m00-l15: relleno desperdiciado.
 * Pregunta: ¿cuánto cómputo se va en relleno al agrupar secuencias de longitud variable, y cuánto se recupera
 * agrupando por longitud? Cada fila del lote es una secuencia: la parte azul son tokens reales (True en la máscara)
 * y la rayada, relleno hasta la longitud máxima del lote. Debajo, el desperdicio de todos los lotes de la época.
 */

const N = 1024;
const C_TOK = 'var(--viz-1)';
const C_PAD = 'var(--ink-3)';
const C_HL = 'var(--viz-2)';

const DISTS: { value: LenDist; label: string }[] = [
  { value: 'lognormal', label: 'Lognormal (texto)' },
  { value: 'uniform', label: 'Uniforme 1 a 128' },
  { value: 'bimodal', label: 'Bimodal' },
];
const STRATS: { value: Strategy; label: string }[] = [
  { value: 'random', label: 'Aleatorio' },
  { value: 'bucket', label: 'Por cubos' },
  { value: 'sorted', label: 'Orden global' },
];

export default function PaddingWaste({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dist, setDist] = useState<LenDist>('lognormal');
  const [strategy, setStrategy] = useState<Strategy>('random');
  const [B, setB] = useState(16);
  const [pool, setPool] = useState(50);
  const [quad, setQuad] = useState(false);
  const [sel, setSel] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(640);

  const lengths = useMemo(() => makeLengths(dist, N), [dist]);
  const batches = useMemo(() => makeBatches(lengths, B, strategy, pool), [lengths, B, strategy, pool]);
  const k = quad ? 2 : 1;
  const { waste, perBatch } = useMemo(() => wasteOf(batches, lengths, k), [batches, lengths, k]);
  const wasteRandom = useMemo(() => wasteOf(makeBatches(lengths, B, 'random', pool), lengths, k).waste, [lengths, B, pool, k]);
  const bi = Math.min(sel, batches.length - 1);
  const batch = batches[bi];
  const ls = batch.map((i) => lengths[i]);
  const T = Math.max(...ls);
  const bWaste = perBatch[bi];
  const meanLen = lengths.reduce((s, x) => s + x, 0) / N;
  const meanT = batches.reduce((s, b) => s + Math.max(...b.map((i) => lengths[i])), 0) / batches.length;
  const theory = dist === 'uniform' && strategy === 'random' ? 1 - (B + k) / ((k + 1) * B) : null;

  /* ------------------------------ geometría ------------------------------ */
  const narrow = width < 520;
  const LW = narrow ? 30 : 40;
  const RW = narrow ? 30 : 40;
  const iw = width - LW - RW;
  const u = iw / TMAX;
  const rowH = Math.max(3, Math.min(14, Math.floor(250 / B)));
  const rg = rowH >= 8 ? 2 : 1;
  const top = 18;
  const H1 = top + B * (rowH + rg) + 22;
  const showNums = rowH >= 10;

  const SH = 92;
  const st = 10;
  const sb = 20;
  const sh = SH - st - sb;
  const bw = iw / batches.length;

  const message = (() => {
    if (strategy === 'sorted') return en ? 'Global order: the least possible padding, but no randomness. The batches are always the same and ordered from short to long, so the model first sees only short sequences and its gradient changes character over the epoch.' : 'Orden global: el mínimo relleno posible, pero sin aleatoriedad. Los lotes son siempre los mismos y salen ordenados de corto a largo, así que el modelo ve primero solo secuencias cortas y su gradiente cambia de carácter a lo largo de la época.';
    if (strategy === 'bucket')
      return en ? `Bucketing: sort within groups of ${pool} batches, then shuffle the batches. Waste falls from ${pct(wasteRandom)} to ${pct(waste)} and each epoch remains different.` : `Por cubos: se ordena dentro de grupos de ${pool} lotes y luego se barajan los lotes. El desperdicio baja del ${pct(wasteRandom)} al ${pct(waste)} y cada época sigue siendo distinta.`;
    if (quad) return en ? 'With quadratic cost (attention), padding matters more: a row of length $\\ell$ in a batch of length $T$ uses only $(\\ell/T)^2$ of its compute.' : 'Con coste cuadrático (atención) el relleno pesa más: una fila de longitud $\\ell$ en un lote de longitud $T$ aprovecha solo $(\\ell/T)^2$ de su cómputo.';
    return en ? 'Random sampling: each batch is padded to its longest sequence, and one long sequence makes them all pay its length. Switch to “Bucketing”.' : 'Muestreo aleatorio: cada lote se rellena hasta su secuencia más larga, y basta una larga para que todas paguen su longitud. Cambia a «Por cubos».';
  })();

  const reset = () => {
    setDist('lognormal');
    setStrategy('random');
    setB(16);
    setPool(50);
    setQuad(false);
    setSel(0);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each row is both a sequence in the batch and a row of the mask: blue = True (real token), hatched = padding. Switch between “Random” and “Bucketing” and browse the batches.' : 'Cada fila es una secuencia del lote y, a la vez, una fila de la máscara: azul = True (token real), rayado = relleno. Cambia entre «Aleatorio» y «Por cubos» y recorre los lotes.'}
      controls={
        <>
          <ControlGroup title={en ? 'Data and batches' : 'Datos y lotes'}>
            <Segmented label={en ? 'Lengths' : 'Longitudes'} value={dist} onChange={setDist} options={en ? DISTS.map((o, i) => ({ ...o, label: ['Lognormal (text)', 'Uniform 1 to 128', 'Bimodal'][i] })) : DISTS} />
            <Segmented label={en ? 'Batch formation' : 'Formación de los lotes'} value={strategy} onChange={setStrategy} options={en ? STRATS.map((o, i) => ({ ...o, label: ['Random', 'Bucketing', 'Global order'][i] })) : STRATS} />
            <Slider label="batch_size" value={B} min={4} max={64} step={4} onChange={setB} format={(v) => `${v}`} />
            {strategy === 'bucket' && <Slider label={en ? 'Bucket size' : 'Tamaño del cubo'} value={pool} min={2} max={64} step={1} onChange={setPool} format={(v) => en ? `${v} batches (${v * B} sequences)` : `${v} lotes (${v * B} secuencias)`} />}
          </ControlGroup>
          <ControlGroup title={en ? 'View' : 'Vista'}>
            <Segmented
              label={en ? 'Cost of a sequence of length ℓ' : 'Coste de una secuencia de longitud ℓ'}
              value={quad ? 'q' : 'l'}
              onChange={(v) => setQuad(v === 'q')}
              options={[
                { value: 'l', label: en ? 'linear (∝ ℓ)' : 'lineal (∝ ℓ)' },
                { value: 'q', label: en ? 'attention (∝ ℓ²)' : 'atención (∝ ℓ²)' },
              ]}
            />
            <Slider label={en ? 'Displayed batch' : 'Lote mostrado'} value={bi} min={0} max={batches.length - 1} step={1} onChange={setSel} format={(v) => `${v} ${en ? 'of' : 'de'} ${batches.length - 1}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'batch shape' : 'forma del lote'} value={`${batch.length} × ${T}`} />
          <Readout label={en ? 'padding in this batch' : 'relleno en este lote'} value={pct(bWaste)} color={C_HL} />
          <Readout label={en ? 'waste in the epoch' : 'desperdicio en la época'} value={pct(waste)} emphasis />
          <Readout label={en ? 'total compute per useful compute' : 'cómputo pagado por cómputo útil'} value={`×${(1 / (1 - waste)).toFixed(2)}`} />
          <Readout label={en ? 'mean length / mean batch T' : 'longitud media / T medio por lote'} value={`${meanLen.toFixed(1)} / ${meanT.toFixed(1)}`} />
          {theory !== null && <Readout label={`${en ? 'theory' : 'teoría'}: ${quad ? '$1 - (B + 2)/(3B)$' : '$1 - (B + 1)/(2B)$'}`} value={pct(theory, 1)} />}
          <Callout tone={strategy === 'random' ? 'warn' : strategy === 'sorted' ? 'info' : 'good'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H1} viewBox={`0 0 ${width} ${H1}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Batch sequences with their padding' : 'Secuencias del lote con su relleno'}>
          <defs>
            <pattern id="l15-pad" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={C_PAD} fillOpacity={0.1} />
              <line x1="0" y1="0" x2="0" y2="5" stroke={C_PAD} strokeWidth={1.6} strokeOpacity={0.5} />
            </pattern>
          </defs>
          <text x={LW} y={11} fontSize={10.5} fill="var(--ink-3)">
            {en ? `token position (0 to ${TMAX})` : `posición del token (0 a ${TMAX})`}
          </text>
          <text x={LW + iw + RW} y={11} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
            ℓ
          </text>
          {ls.map((l, r) => {
            const y = top + r * (rowH + rg);
            return (
              <g key={r}>
                <rect x={LW} y={y} width={r2(l * u)} height={rowH} fill={C_TOK} fillOpacity={0.85} rx={rowH > 6 ? 2 : 0} />
                {T > l && <rect x={r2(LW + l * u)} y={y} width={r2((T - l) * u)} height={rowH} fill="url(#l15-pad)" />}
                {showNums && (
                  <text x={LW + iw + RW} y={r2(y + rowH / 2 + 3.5)} textAnchor="end" fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                    {l}
                  </text>
                )}
                {showNums && r % 4 === 0 && (
                  <text x={LW - 5} y={r2(y + rowH / 2 + 3.5)} textAnchor="end" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                    {r}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={r2(LW + T * u)} x2={r2(LW + T * u)} y1={top - 4} y2={top + B * (rowH + rg)} stroke={C_HL} strokeWidth={1.6} />
          <text
            x={r2(Math.min(LW + T * u, LW + iw - 2))}
            y={top + B * (rowH + rg) + 14}
            textAnchor={T * u > iw * 0.75 ? 'end' : 'middle'}
            fontSize={11}
            fontWeight={600}
            fill={C_HL}
          >
            {`T = ${en ? 'max' : 'máx'} ℓ = ${T}`}
          </text>
        </svg>
        <div style={{ padding: '0.1rem 0.2rem 0.3rem', minWidth: 0 }}>
          <Legend
            items={[
              { label: en ? 'real token (mask True)' : 'token real (máscara True)', color: C_TOK, kind: 'area' },
              { label: en ? 'padding (mask False)' : 'relleno (máscara False)', color: C_PAD, kind: 'area' },
            ]}
          />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0 0.2rem' }}>
          {en ? `Padding in each batch of the epoch (${batches.length} batches, in delivery order)` : `Relleno de cada lote de la época (${batches.length} lotes, en el orden en que se entregan)`}
        </div>
        <svg width={width} height={SH} viewBox={`0 0 ${width} ${SH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Waste per batch across the epoch' : 'Desperdicio por lote a lo largo de la época'}>
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={LW} x2={LW + iw} y1={r2(st + (1 - v) * sh)} y2={r2(st + (1 - v) * sh)} stroke="var(--line)" />
              <text x={LW - 5} y={r2(st + (1 - v) * sh + 3.5)} textAnchor="end" fontSize={10} fill="var(--ink-3)">{`${v * 100}%`}</text>
            </g>
          ))}
          {perBatch.map((w, i) => (
            <rect
              key={i}
              x={r2(LW + i * bw + (bw > 3 ? 0.4 : 0))}
              y={r2(st + (1 - w) * sh)}
              width={r2(Math.max(0.6, bw - (bw > 3 ? 0.8 : 0)))}
              height={r2(w * sh)}
              fill={i === bi ? C_HL : C_PAD}
              fillOpacity={i === bi ? 1 : 0.55}
              style={{ cursor: 'pointer' }}
              onClick={() => setSel(i)}
            />
          ))}
          <line x1={LW} x2={LW + iw} y1={r2(st + (1 - waste) * sh)} y2={r2(st + (1 - waste) * sh)} stroke="var(--ink)" strokeDasharray="5 4" strokeWidth={1.2} />
          <text x={LW + iw} y={r2(st + (1 - waste) * sh - 4)} textAnchor="end" fontSize={10.5} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            {`${en ? 'epoch' : 'época'}: ${pct(waste)}`}
          </text>
          <text x={LW} y={SH - 4} fontSize={10.5} fill="var(--ink-3)">
            {en ? 'first batch' : 'primer lote'}
          </text>
          <text x={LW + iw} y={SH - 4} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
            {en ? 'last batch' : 'último lote'}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
