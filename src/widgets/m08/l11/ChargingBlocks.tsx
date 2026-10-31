import { useMemo, useState } from 'react';
import { Widget, Button, Segmented, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { blockOfRank, blockRange, chargeRun, num, px } from './lib';

/*
  Interactivo 4 de m08-l11: «Los bloques de rango y el cobro».
  Pregunta: ¿por qué O(m log* n)? Los rangos se agrupan en bloques que crecen como una torre de potencias y cada puntero
  de cada camino se carga a la búsqueda (tipo A y C) o al nodo (tipo B). El usuario ejecuta la contabilidad de la demostración
  sobre un bosque real y compara lo medido con las cotas del teorema.
*/

const BCOL = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];
const C_BOUND = 'var(--ink)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

type Mode = 'torneo' | 'aleatoria';
const SIZES = [256, 4096, 65536];
const FINDS: { key: string; label: string; f: (n: number) => number }[] = [
  { key: 'q', label: 'n/4', f: (n) => n / 4 },
  { key: '1', label: 'n', f: (n) => n },
  { key: '4', label: '4n', f: (n) => 4 * n },
];

const compact = (v: number) => (v >= 1e6 ? `${num(v / 1e6, 1)} M` : v >= 1e4 ? `${num(v / 1e3, 0)} k` : v >= 1e3 ? `${num(v / 1e3, 1)} k` : String(Math.round(v)));

export default function ChargingBlocks() {
  const [n, setN] = useState(4096);
  const [mode, setMode] = useState<Mode>('torneo');
  const [fk, setFk] = useState('1');
  const [seed, setSeed] = useState(3);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const finds = FINDS.find((x) => x.key === fk)!.f(n);
  const st = useMemo(() => chargeRun(n, mode, finds, seed), [n, mode, finds, seed]);

  const B = st.blocks;
  const maxRank = st.rankCount.length - 1;
  // cotas de la demostración: A como mucho B − 1 por búsqueda, C uno por búsqueda, B como mucho n por bloque
  const boundA = st.allFinds * (B - 1);
  const boundC = st.allFinds;
  const sumB = st.chargeB.reduce((a, b) => a + b, 0);
  const boundBtot = st.blockNodes.reduce((a, c, j) => a + c * (blockRange(j)[1] - blockRange(j)[0]), 0);
  const boundTotal = boundA + boundC + n * B;

  // ---------- geometría ----------
  const mL = 40;
  const mR = 10;
  const yH = 28;
  const hH = 120;
  const yB = yH + hH + 66;
  const rowH = 38;
  const H = yB + B * rowH + 14;
  const bwH = (W - mL - mR) / (maxRank + 1);
  // el eje arranca en 0.5 para que un rango con un solo nodo (log 1 = 0) siga viéndose como barra
  const LOG_LO = Math.log10(0.5);
  const ly = (c: number) => yH + hH - ((Math.log10(Math.max(0.5, c)) - LOG_LO) / (Math.log10(n) - LOG_LO)) * hH;

  const wBar = W - mL - mR - 8;
  const xScale = (v: number) => (v / (1.05 * n)) * wBar;

  const status = {
    tone: 'info' as const,
    text: `Con ${compact(st.allFinds)} búsquedas (contando las de las uniones) se han seguido ${compact(st.steps)} punteros: ${num(st.steps / st.allFinds, 2)} por búsqueda. La cota del teorema permite hasta ${compact(boundTotal)}, con $B$ = ${B} bloques en uso y $m'$ las búsquedas. Cargo A: ${compact(st.chargeA)} (cota ${compact(boundA)}); cargo B: ${compact(sumB)} (cota ${compact(boundBtot)}); cargo C: ${compact(st.chargeC)} (cota ${compact(boundC)}).`,
  };

  return (
    <Widget
      onReset={() => {
        setN(4096);
        setMode('torneo');
        setFk('1');
        setSeed(3);
      }}
      hint="Empieza con uniones en torneo: el número de nodos de cada rango cae a la mitad con cada rango, paralelo a la cota n/2ʳ y a un factor 2 del rombo. Cada bloque cubre un tramo de rangos cada vez más largo, y los cargos tipo B de cada bloque quedan muy por debajo de la cota n. Con uniones aleatorias los rangos son mucho menores y el total sigue varias veces por debajo de la cota: la demostración es una cota de peor caso, no una predicción."
      controls={
        <>
          <Segmented<string> label="Elementos" value={String(n)} options={SIZES.map((v) => ({ value: String(v), label: v >= 1000 ? `${v / 1024}K` : String(v) }))} onChange={(v) => setN(Number(v))} />
          <Segmented<Mode>
            label="Cómo se unen"
            value={mode}
            options={[
              { value: 'torneo', label: 'Torneo' },
              { value: 'aleatoria', label: 'Al azar' },
            ]}
            onChange={setMode}
          />
          <Segmented<string> label="Búsquedas posteriores" value={fk} options={FINDS.map((x) => ({ value: x.key, label: x.label }))} onChange={setFk} />
          <Button onClick={() => setSeed((s) => s + 1)}>Otra semilla</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Bloques en uso" value={String(B)} />
          <Readout label="Rango máximo" value={String(maxRank)} />
          <Readout label="Punteros seguidos" value={compact(st.steps)} emphasis />
          <Readout label="Cota $m'B + nB$" value={compact(boundTotal)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Rangos por bloques y cargos de la demostración de log estrella" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mL - 30} y={16} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            Nodos de cada rango (escala logarítmica); rombo: cota n/2ʳ
          </text>
          <line x1={mL} x2={W - mR} y1={yH + hH} y2={yH + hH} stroke="var(--line-strong)" />
          {[1, 10, 100, 1000, 10000, 100000].filter((v) => v <= n).map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={px(ly(v))} y2={px(ly(v))} stroke="var(--viz-grid)" />
              <text x={mL - 5} y={px(ly(v) + 3)} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
                {compact(v)}
              </text>
            </g>
          ))}
          {st.rankCount.map((c, r) => {
            const x = mL + r * bwH;
            const col = BCOL[blockOfRank(r)];
            const bound = n / 2 ** r;
            return (
              <g key={r}>
                {c > 0 && <rect x={px(x + 1.5)} y={px(ly(c))} width={px(Math.max(1, bwH - 3))} height={px(yH + hH - ly(c))} rx={2} fill={col} opacity={0.85} />}
                {bound >= 1 && <path d={`M ${px(x + bwH / 2)} ${px(ly(bound) - 5)} l 4.5 5 l -4.5 5 l -4.5 -5 z`} fill="var(--viz-surface)" stroke={C_BOUND} strokeWidth={1.2} />}
                <text x={px(x + bwH / 2)} y={yH + hH + 12} textAnchor="middle" style={{ ...txt, fontSize: 9 }}>
                  {bwH > 14 || r % 2 === 0 ? r : ''}
                </text>
              </g>
            );
          })}
          <text x={W - mR} y={yH + hH + 26} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
            rango r (color = bloque)
          </text>

          {/* cargos de tipo B por bloque */}
          <text x={mL - 30} y={yB - 14} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? 'Cargos B por bloque: medidos y cota' : 'Cargos de tipo B de cada bloque: medidos (sólido) y cota nodos × anchura (contorno)'}
          </text>
          {Array.from({ length: B }, (_, j) => {
            const [lo, hi] = blockRange(j);
            const y0 = yB + j * rowH;
            const bound = st.blockNodes[j] * (hi - lo);
            return (
              <g key={j}>
                <text x={mL - 30} y={y0 + 9} style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: 'var(--ink-2)' }}>
                  bloque {j}: {lo === hi ? `rango ${lo}` : `rangos ${lo} a ${Math.min(hi, maxRank)}`}{hi > maxRank ? ' (y más)' : ''}, {compact(st.blockNodes[j])} nodos
                </text>
                <rect x={mL} y={y0 + 14} width={px(wBar)} height={9} rx={3} fill="var(--surface-3)" opacity={0.5} />
                <rect x={mL} y={y0 + 14} width={px(Math.max(0, xScale(bound)))} height={9} rx={3} fill="none" stroke={BCOL[j]} strokeWidth={1.6} strokeDasharray="4 2" />
                <rect x={mL} y={y0 + 14} width={px(Math.max(0, xScale(st.chargeB[j])))} height={9} rx={3} fill={BCOL[j]} opacity={0.9} />
                <text x={px(mL + Math.max(xScale(bound), xScale(st.chargeB[j])) + 5)} y={y0 + 22} style={{ ...txt, fontSize: 9.5, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {compact(st.chargeB[j])} / {compact(bound)}
                </text>
              </g>
            );
          })}
          <line x1={px(mL + xScale(n))} x2={px(mL + xScale(n))} y1={yB - 2} y2={yB + B * rowH - 6} stroke={C_BOUND} strokeDasharray="2 3" />
          <text x={px(mL + xScale(n))} y={yB + B * rowH + 6} textAnchor="end" style={{ ...txt, fontSize: 9, fill: 'var(--ink)' }}>
            n = {compact(n)}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
