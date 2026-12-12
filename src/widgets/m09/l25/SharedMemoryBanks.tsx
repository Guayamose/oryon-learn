import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF, bankAccess } from './lib';

/*
  Interactivo 2 de m09-l25: conflictos de banco en memoria compartida.
  Pregunta: ¿cuándo sirve la memoria compartida a los 32 hilos de un warp en una sola pasada y cuándo los serializa?
  Modelo exacto (arquitecturas desde Maxwell, palabras de 4 bytes): la palabra de dirección a (en palabras) vive en el
  banco a mod 32; si varios hilos piden direcciones distintas del mismo banco, el acceso se divide en tantas pasadas
  como direcciones distintas tenga el banco más cargado. Varios hilos que piden la misma dirección se sirven a la vez
  (difusión). Arriba, los 32 hilos y los bancos a los que van; en medio, el tile en memoria dibujado sobre los bancos
  (filas de 32 palabras), con las palabras pedidas resaltadas; abajo, las lecturas por segundo medidas en el
  laboratorio con el microbenchmark de strides, frente a la predicción 1/grado.
*/

type Pattern = 'col' | 'row' | 'stride';

export default function SharedMemoryBanks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [pattern, setPattern] = useState<Pattern>('col');
  const [pad, setPad] = useState(0);
  const [stride, setStride] = useState(2);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const width = 32 + pad;
  const addrs = useMemo(() => {
    if (pattern === 'col') return Array.from({ length: 32 }, (_, l) => l * width);
    if (pattern === 'row') return Array.from({ length: 32 }, (_, l) => 5 * width + l);
    return Array.from({ length: 32 }, (_, l) => l * stride);
  }, [pattern, width, stride]);
  const acc = bankAccess(addrs);

  // geometría
  const left = narrow ? 32 : 36;
  const cell = r2(Math.min(17, (w - left - 4) / 32));
  const gridW = r2(cell * 32);
  const thY = 16;
  const bankY = 64;
  const stackH = r2(Math.max(2, cell * 0.2));
  const maxStack = Math.max(...acc.perBank);
  const stacksBottom = bankY + cell + 6 + Math.max(4, maxStack) * (stackH + 1);
  const memTop = stacksBottom + 34;
  const memRows = Math.min(36, Math.max(8, Math.ceil((Math.max(...addrs) + 1) / 32) + 1));
  const rowH = r2(narrow ? Math.max(3.5, cell * 0.4) : Math.max(4, cell * 0.4));
  const H = r2(memTop + memRows * rowH + 22);
  const X = (bank: number) => r2(left + bank * cell + cell / 2);

  // las palabras del tile (si el patrón es de tile) para pintarlas en la vista física
  const tileWords = pattern === 'stride' ? null : { width, rows: 32 };
  const asked = new Set(addrs);

  const measuredStride = pattern === 'stride' ? stride : pattern === 'col' ? width : 1;
  const meas = REF.banks.find((b) => b.stride === measuredStride);
  const base = REF.banks.find((b) => b.stride === 1)!;

  const reset = () => {
    setPattern('col');
    setPad(0);
    setStride(2);
  };

  const msg = english
    ? acc.degree === 1
      ? acc.distinct === 1
        ? 'All threads request the same word: the bank broadcasts it to all 32 in one pass. There is no conflict.'
        : `The ${acc.distinct} requested words fall in different banks: one pass, full bandwidth.`
      : `The busiest bank receives ${acc.degree} distinct addresses: the access splits into ${acc.degree} passes and the banks deliver ${num(100 / acc.degree, 1)}% of their bandwidth.${acc.degree === 2 ? ' On your GPU 4-byte reads do not saturate the banks, and this conflict fits within the headroom: see the measured bar.' : ''}${pattern === 'col' && pad === 0 ? ' Add a padding column.' : ''}`
    : acc.degree === 1
      ? acc.distinct === 1
        ? 'Todos los hilos piden la misma palabra: el banco la difunde a los 32 en una sola pasada. No hay conflicto.'
        : `Las ${acc.distinct} palabras pedidas caen en bancos distintos: una sola pasada, el ancho de banda completo.`
      : `El banco más cargado recibe ${acc.degree} direcciones distintas: el acceso se parte en ${acc.degree} pasadas y los bancos rinden el ${num(100 / acc.degree, 1)} % de su ancho de banda.${acc.degree === 2 ? ' En tu GPU las lecturas de 4 bytes no llenan los bancos, y este conflicto cabe en la holgura: mira la barra medida.' : ''}${pattern === 'col' && pad === 0 ? ' Añade una columna de relleno.' : ''}`;

  // barras de lo medido
  const bars = REF.banks.filter((b) => b.stride >= 1);
  const chartH = 92;
  const bw = r2(Math.min(34, (w - 60) / bars.length - 6));

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Change the access pattern, padding and stride. See how many distinct addresses stack up in the busiest bank.' : 'Cambia el patrón de acceso, el relleno y el stride. Mira cuántas direcciones distintas apila el banco más cargado.'}
      controls={
        <>
          <Segmented
            label={english ? 'Warp access' : 'Acceso del warp'}
            value={pattern}
            options={[
              { value: 'col', label: english ? 'Column' : 'Columna' },
              { value: 'row', label: english ? 'Row' : 'Fila' },
              { value: 'stride', label: 'Stride' },
            ]}
            onChange={setPattern}
          />
          {pattern !== 'stride' && <Slider label={english ? 'Tile padding (columns)' : 'Relleno del tile (columnas)'} value={pad} min={0} max={4} step={1} onChange={setPad} format={(x) => `${x}`} />}
          {pattern === 'stride' && <Slider label={english ? 'Stride $s$ (words)' : 'Stride $s$ (palabras)'} value={stride} min={0} max={66} step={1} onChange={setStride} format={(x) => `${x}`} color="var(--viz-1)" />}
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Address of thread $\\ell$' : 'Dirección del hilo $\\ell$'} value={pattern === 'col' ? `ℓ · ${width}` : pattern === 'row' ? `5 · ${width} + ℓ` : `ℓ · ${stride}`} />
          <Readout label={english ? 'Distinct addresses' : 'Direcciones distintas'} value={`${acc.distinct}`} />
          <Readout label={english ? 'Conflict degree' : 'Grado de conflicto'} value={acc.distinct === 1 ? (english ? '1 (broadcast)' : '1 (difusión)') : `${acc.degree}`} emphasis color={acc.degree > 1 ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Readout label={english ? 'Useful bandwidth (model)' : 'Ancho de banda útil (modelo)'} value={`${num(100 / acc.degree, 1)} %`} />
          <Readout label={english ? 'Measured in the lab' : 'Medido en el laboratorio'} value={meas ? `${num(meas.greads / base.greads * 100, 0)} % (stride ${measuredStride})` : (english ? 'no measurement for this stride' : 'sin medida para este stride')} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={english ? 'Warp threads, the 32 shared-memory banks and the tile drawn over the banks' : 'Hilos de un warp, los 32 bancos de memoria compartida y el tile dibujado sobre los bancos'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={0} y={thY + 4} fontSize={narrow ? 9 : 10.5} fill="var(--ink-2)">{english ? 'thread' : 'hilo'}</text>
          <text x={0} y={bankY + cell / 2 + 4} fontSize={narrow ? 9 : 10.5} fill="var(--ink-2)">{english ? 'bank' : 'banco'}</text>
          {addrs.map((a, l) => {
            const b = a % 32;
            const hot = acc.perBank[b] > 1;
            return (
              <line key={`ln${l}`} x1={X(l)} y1={thY + 6} x2={X(b)} y2={bankY - 2} stroke={hot ? 'var(--viz-8)' : 'var(--viz-3)'} strokeOpacity={0.7} strokeWidth={1.1} />
            );
          })}
          {Array.from({ length: 32 }, (_, l) => (
            <circle key={`th${l}`} cx={X(l)} cy={thY} r={r2(Math.min(4.5, cell * 0.3))} fill="var(--viz-1)" />
          ))}
          {Array.from({ length: 32 }, (_, b) => {
            const k = acc.perBank[b];
            return (
              <g key={`bk${b}`}>
                <rect x={r2(left + b * cell + 0.5)} y={bankY} width={r2(cell - 1)} height={cell} rx={2} fill={k === 0 ? 'var(--surface)' : k === 1 ? 'var(--viz-3)' : 'var(--viz-8)'} fillOpacity={k === 0 ? 1 : 0.85} stroke="var(--line)" />
                {(!narrow || b % 4 === 0) && (
                  <text x={X(b)} y={bankY + cell / 2 + 3.5} textAnchor="middle" fontSize={narrow ? 7.5 : 9} fill={k === 0 ? 'var(--ink-3)' : 'var(--surface)'}>{b}</text>
                )}
                {Array.from({ length: k }, (_, q) => (
                  <rect key={q} x={r2(left + b * cell + 2)} y={r2(bankY + cell + 6 + q * (stackH + 1))} width={r2(cell - 4)} height={stackH} fill={k > 1 ? 'var(--viz-8)' : 'var(--viz-3)'} />
                ))}
              </g>
            );
          })}
          <text x={r2(left + gridW)} y={r2(stacksBottom + 10)} textAnchor="end" fontSize={10.5} fill="var(--ink-2)">{english ? `one bar per distinct address in the bank · passes = ${acc.degree}` : `una barra por dirección distinta en el banco · pasadas = ${acc.degree}`}</text>
          <text x={0} y={memTop - 8} fontSize={11} fontWeight={650} fill="var(--ink-2)">
            {english ? tileWords ? (narrow ? `32 × ${width} float tile in shared memory` : `32 × ${width} float tile in shared memory (each row shown is 32 words, one per bank)`) : 'Shared memory: each row is 32 words, one per bank' : tileWords ? (narrow ? `Tile de 32 × ${width} floats en memoria compartida` : `El tile de 32 × ${width} floats en memoria compartida (cada fila del dibujo son 32 palabras, una por banco)`) : 'Memoria compartida: cada fila son 32 palabras, una por banco'}
          </text>
          {Array.from({ length: memRows }, (_, row) => (
            <g key={`r${row}`}>
              {Array.from({ length: 32 }, (_, b) => {
                const a = row * 32 + b;
                const inTile = tileWords ? a < tileWords.width * tileWords.rows : true;
                const isPad = tileWords && inTile && a % tileWords.width >= 32;
                const hit = asked.has(a);
                return (
                  <rect key={b} x={r2(left + b * cell + 0.5)} y={r2(memTop + row * rowH + 0.5)} width={r2(cell - 1)} height={r2(rowH - 1)} fill={hit ? (acc.perBank[b] > 1 ? 'var(--viz-8)' : 'var(--viz-3)') : isPad ? 'var(--ink-3)' : inTile ? 'var(--viz-1)' : 'var(--surface)'} fillOpacity={hit ? 1 : isPad ? 0.35 : inTile ? 0.12 : 1} />
                );
              })}
            </g>
          ))}
          <text x={left - 4} y={r2(memTop + rowH)} textAnchor="end" fontSize={9} fill="var(--ink-3)">0</text>
          <text x={left - 4} y={r2(memTop + memRows * rowH)} textAnchor="end" fontSize={9} fill="var(--ink-3)">{memRows - 1}</text>
          <text x={r2(left + gridW)} y={r2(memTop + memRows * rowH + 15)} textAnchor="end" fontSize={10} fill="var(--ink-3)">{memRows < Math.ceil((Math.max(...addrs) + 1) / 32) ? (english ? 'subsequent rows cropped' : 'filas siguientes recortadas') : (english ? 'one row = 32 words = 32 banks' : 'una fila = 32 palabras = los 32 bancos')}</text>
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'no conflict' : 'sin conflicto', color: 'var(--viz-3)', kind: 'area' },
            { label: english ? 'bank with multiple addresses' : 'banco con varias direcciones', color: 'var(--viz-8)', kind: 'area' },
            ...(tileWords && pad > 0 ? [{ label: english ? 'padding' : 'relleno', color: 'var(--ink-3)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 4 }}>
          {english ? 'Reads per second measured on the RTX 4060 (lab microbenchmark), relative to stride 1, by stride; the horizontal line is the 1/degree prediction if banks were the only limit' : 'Lecturas por segundo medidas en la RTX 4060 (microbenchmark del laboratorio), relativas a stride 1, según el stride; la raya horizontal, la predicción 1/grado si los bancos fueran el único límite'}
        </div>
        <svg width={w} height={chartH + 22} viewBox={`0 0 ${w} ${chartH + 22}`} role="img" aria-label={english ? 'Measured shared-memory performance by stride' : 'Rendimiento medido de la memoria compartida según el stride'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {bars.map((b, i) => {
            const x0 = r2(40 + i * (bw + 6));
            const rel = b.greads / base.greads;
            const pred = 1 / b.degree;
            const sel = b.stride === measuredStride;
            return (
              <g key={b.stride}>
                <rect x={x0} y={r2(4 + chartH * (1 - Math.min(1, rel)))} width={bw} height={r2(chartH * Math.min(1, rel))} fill={b.degree > 1 ? 'var(--viz-8)' : 'var(--viz-3)'} fillOpacity={sel ? 0.95 : 0.45} />
                <line x1={x0 - 2} x2={r2(x0 + bw + 2)} y1={r2(4 + chartH * (1 - pred))} y2={r2(4 + chartH * (1 - pred))} stroke="var(--ink)" strokeWidth={1.6} />
                <text x={r2(x0 + bw / 2)} y={chartH + 18} textAnchor="middle" fontSize={narrow ? 8.5 : 10} fontWeight={sel ? 700 : 400} fill="var(--viz-text)">{b.stride}</text>
              </g>
            );
          })}
          <text x={34} y={10} textAnchor="end" fontSize={9.5} fill="var(--viz-text)">100 %</text>
          <text x={34} y={chartH + 6} textAnchor="end" fontSize={9.5} fill="var(--viz-text)">0</text>
        </svg>
      </div>
      <Callout tone={acc.degree > 1 ? 'warn' : 'good'}>
        <RichText text={msg} />
      </Callout>
    </Widget>
  );
}
