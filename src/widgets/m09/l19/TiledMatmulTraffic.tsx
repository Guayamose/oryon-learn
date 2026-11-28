import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num, fmtBytes } from '@/widgets/kit';
import { mmFrames, mmMisses, type MMVariant } from './lib';

/*
  Interactivo 4 de m09-l19: tráfico de memoria en matmul por bloques.
  Pregunta: ¿cuántos bytes hay que traer de memoria principal para calcular C = AB, y cómo lo cambian el orden de
  los bucles y el tamaño de bloque?
  C = AB con n = 32 en float64 (tres matrices de 8 KiB seguidas en memoria, líneas de 64 B) y una caché LRU simulada
  de 1 a 32 KiB, totalmente asociativa o de 4 vías. La animación avanza por macropasos (un producto escalar en ijk,
  una fila de B en ikj, un trío de bloques en la versión por bloques) y pinta las líneas que están en la caché.
  Los contadores dan los bytes traídos de memoria (fallos × 64 B) de las tres variantes. Son los mismos números que
  calcula el simulador en Python de la lección.
*/

const n = 32;
const FLOPS = 2 * n ** 3;
const COMPULSORY = 3 * n * n * 8; // cada línea de A, B y C una vez
const VARIANT_LABEL: Record<MMVariant, string> = { ijk: 'ijk (ingenuo)', ikj: 'ikj (reordenado)', blocked: 'por bloques' };
const VCOLOR: Record<MMVariant, string> = { ijk: 'var(--viz-8)', ikj: 'var(--viz-2)', blocked: 'var(--viz-3)' };

export default function TiledMatmulTraffic({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const variantLabel = (v: MMVariant) => locale === 'en' ? ({ ijk: 'ijk (naive)', ikj: 'ikj (reordered)', blocked: 'blocked' })[v] : VARIANT_LABEL[v];
  const [variant, setVariant] = useState<MMVariant>('blocked');
  const [b, setB] = useState(8);
  const [kib, setKib] = useState(4);
  const [assoc, setAssoc] = useState<'full' | 'four'>('four');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const lines = (kib * 1024) / 64;
  const ways = assoc === 'full' ? lines : 4;
  const frames = useMemo(() => mmFrames(n, variant, b, lines, ways), [variant, b, lines, ways]);
  const totals = useMemo(
    () => ({ ijk: mmMisses(n, 'ijk', b, lines, ways), ikj: mmMisses(n, 'ikj', b, lines, ways), blocked: mmMisses(n, 'blocked', b, lines, ways) }),
    [b, lines, ways],
  );
  const stepper = useStepper(frames.length, { interval: variant === 'blocked' ? 260 : 45 });
  const fr = frames[Math.min(stepper.step, frames.length - 1)];
  const bytesNow = fr.misses * 64;
  const words = (kib * 1024) / 8;
  const model = 16 * n ** 3 / b + 8 * n * n; // bytes si caben los tres bloques: (2n³/(8b) + n²/8) líneas
  const fits = 3 * b * b <= words;

  // geometría de las tres matrices
  const gap = narrow ? 10 : 18;
  const side = r2(Math.min(220, (w - 2 * gap) / 3));
  const e = side / n; // tamaño de un elemento
  const top = 20;
  const gridH = top + side + 6;

  const highlight = (mat: 0 | 1 | 2): { x: number; y: number; w: number; h: number }[] => {
    const { i, j, k } = fr.info;
    if (variant === 'ijk') {
      if (mat === 0) return [{ x: 0, y: i, w: n, h: 1 }];
      if (mat === 1) return [{ x: j, y: 0, w: 1, h: n }];
      return [{ x: j, y: i, w: 1, h: 1 }];
    }
    if (variant === 'ikj') {
      if (mat === 0) return [{ x: k, y: i, w: 1, h: 1 }];
      if (mat === 1) return [{ x: 0, y: k, w: n, h: 1 }];
      return [{ x: 0, y: i, w: n, h: 1 }];
    }
    const { bi = 0, bj = 0, bk = 0 } = fr.info;
    if (mat === 0) return [{ x: bk, y: bi, w: b, h: b }];
    if (mat === 1) return [{ x: bj, y: bk, w: b, h: b }];
    return [{ x: bj, y: bi, w: b, h: b }];
  };

  // barras logarítmicas de bytes traídos
  const barX0 = narrow ? 78 : 112;
  const barX1 = w - 8;
  const LO = 4;
  const HI = 7;
  const BX = (v: number) => r2(barX0 + ((Math.log10(Math.max(v, 10 ** LO)) - LO) / (HI - LO)) * (barX1 - barX0));
  const barTop = gridH + 30;
  const barH = 18;
  const H = barTop + 3 * (barH + 10) + 26;
  const order: MMVariant[] = ['ijk', 'ikj', 'blocked'];

  const reset = () => {
    setVariant('blocked');
    setB(8);
    setKib(4);
    setAssoc('four');
    stepper.reset();
  };

  const best = Math.min(totals.ijk, totals.ikj, totals.blocked);
  const msg = locale === 'en' ? (kib * 1024 >= COMPULSORY && assoc === 'full' ? `With ${kib} KiB all three matrices fit (${fmtBytes(COMPULSORY)}): all variants fetch each line once and loop order no longer matters.` : variant === 'blocked' && !fits ? `With b = ${b} the three blocks occupy ${fmtBytes(3 * b * b * 8)}, more than the cache: blocks evict one another and traffic soars.` : `Blocked: ${fmtBytes(totals.blocked * 64)}; model $16n^3/b + 8n^2$ predicts ${fmtBytes(model)} if all three blocks fit without conflicts. Naive: ${num(totals.ijk / Math.max(1, best), 1)} times the best.`) :
    kib * 1024 >= COMPULSORY && assoc === 'full'
      ? `Con ${kib} KiB caben las tres matrices enteras (${fmtBytes(COMPULSORY)}): las tres variantes traen cada línea una sola vez y el orden de los bucles deja de importar.`
      : variant === 'blocked' && !fits
        ? `Con b = ${b} los tres bloques ocupan ${fmtBytes(3 * b * b * 8)}, más que la caché: los bloques se pisan y el tráfico se dispara.`
        : `Por bloques: ${fmtBytes(totals.blocked * 64)}; el modelo $16n^3/b + 8n^2$ predice ${fmtBytes(model)} si los tres bloques caben sin conflictos. Ingenuo: ${num(totals.ijk / Math.max(1, best), 1)} veces el mejor.`;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Reproduce la animación y compara los contadores. Cambia el tamaño de bloque y el de la caché: ¿qué b minimiza el tráfico?", "Play the animation and compare the counters. Change block size and cache size: which b minimizes traffic?")}
      controls={
        <>
          <Segmented
            label={tr("Variante animada", "Animated variant")}
            value={variant}
            options={[
              { value: 'ijk', label: 'ijk' },
              { value: 'ikj', label: 'ikj' },
              { value: 'blocked', label: tr("Bloques", "Blocks") },
            ]}
            onChange={(v) => {
              setVariant(v);
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Tamaño de bloque $b$", "Block size $b$")}
            value={String(b)}
            options={[2, 4, 8, 16].map((x) => ({ value: String(x), label: String(x) }))}
            onChange={(v) => {
              setB(Number(v));
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Caché simulada", "Simulated cache")}
            value={String(kib)}
            options={[1, 2, 4, 8, 16, 32].map((x) => ({ value: String(x), label: `${x} KiB` }))}
            onChange={(v) => {
              setKib(Number(v));
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Asociatividad", "Associativity")}
            value={assoc}
            options={[
              { value: 'four', label: tr("4 vías", "4-way") },
              { value: 'full', label: tr("Total", "Fully associative") },
            ]}
            onChange={(v) => {
              setAssoc(v);
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={`${tr('Traído hasta ahora', 'Fetched so far')} (${variantLabel(variant)})`} value={fmtBytes(bytesNow)} emphasis />
          <Readout label={tr("Total ijk", "Total ijk")} value={fmtBytes(totals.ijk * 64)} color={VCOLOR.ijk} />
          <Readout label={tr("Total ikj", "Total ikj")} value={fmtBytes(totals.ikj * 64)} color={VCOLOR.ikj} />
          <Readout label={`${tr('Total por bloques', 'Blocked total')} (b = ${b})`} value={fmtBytes(totals.blocked * 64)} color={VCOLOR.blocked} />
          <Readout label={tr("Mínimo obligatorio $3n^2 \\cdot 8$ B", "Compulsory minimum $3n^2 \\cdot 8$ B")} value={fmtBytes(COMPULSORY)} />
          <Readout label={tr("Flops por byte traído (al final)", "FLOPs per byte fetched (at the end)")} value={num(FLOPS / (64 * totals[variant]), 2)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(H)} viewBox={`0 0 ${w} ${r2(H)}`} role="img" aria-label={tr("Matrices A, B y C con las líneas que están en la caché y barras de bytes traídos de memoria", "Matrices A, B and C with cached lines and bars of bytes fetched from memory")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {(['A', 'B', 'C'] as const).map((name, mi) => {
            const ox = r2(mi * (side + gap));
            const base = mi * ((n * n) / 8);
            return (
              <g key={name} transform={`translate(${ox}, ${top})`}>
                <text x={r2(side / 2)} y={-6} textAnchor="middle" fontSize={12} fontWeight={650} fill="var(--ink)">{name}</text>
                <rect width={side} height={side} fill="var(--surface)" stroke="var(--line)" />
                {Array.from({ length: (n * n) / 8 }, (_, L) => {
                  if (!fr.resident[base + L]) return null;
                  const row = Math.floor(L / (n / 8));
                  const col = (L % (n / 8)) * 8;
                  return <rect key={L} x={r2(col * e + 0.4)} y={r2(row * e + 0.2)} width={r2(8 * e - 0.8)} height={r2(Math.max(0.6, e - 0.4))} fill="var(--viz-1)" fillOpacity={0.55} />;
                })}
                {highlight(mi as 0 | 1 | 2).map((h, q) => (
                  <rect key={q} x={r2(h.x * e)} y={r2(h.y * e)} width={r2(h.w * e)} height={r2(h.h * e)} fill="none" stroke="var(--accent)" strokeWidth={2} />
                ))}
              </g>
            );
          })}
          <text x={0} y={barTop - 10} fontSize={11.5} fontWeight={650} fill="var(--ink-2)">{tr("Bytes traídos de memoria principal (escala logarítmica)", "Bytes fetched from main memory (log scale)")}</text>
          {[4, 5, 6, 7].map((d) => (
            <g key={d}>
              <line x1={BX(10 ** d)} x2={BX(10 ** d)} y1={barTop - 2} y2={barTop + 3 * (barH + 10)} stroke="var(--viz-grid)" />
              <text x={BX(10 ** d)} y={barTop + 3 * (barH + 10) + 13} textAnchor={d === 7 ? 'end' : 'middle'} fontSize={10} fill="var(--viz-text)">{['10⁴ B', '10⁵ B', '10⁶ B', '10⁷ B'][d - 4]}</text>
            </g>
          ))}
          {order.map((v, q) => {
            const y = barTop + q * (barH + 10);
            const total = totals[v] * 64;
            const progress = v === variant ? bytesNow : total;
            return (
              <g key={v}>
                <text x={barX0 - 6} y={y + barH / 2 + 4} textAnchor="end" fontSize={11} fontWeight={v === variant ? 700 : 500} fill="var(--ink)">{narrow ? v === 'blocked' ? `b = ${b}` : v : variantLabel(v)}</text>
                <rect x={barX0} y={y} width={r2(BX(total) - barX0)} height={barH} fill="none" stroke={VCOLOR[v]} strokeWidth={1.2} rx={3} />
                <rect x={barX0} y={y} width={r2(Math.max(0, BX(progress) - barX0))} height={barH} fill={VCOLOR[v]} fillOpacity={0.75} rx={3} />
              </g>
            );
          })}
          <line x1={BX(COMPULSORY)} x2={BX(COMPULSORY)} y1={barTop - 4} y2={barTop + 3 * (barH + 10) - 6} stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1.5} />
          {fits && (
            <path d={`M${BX(model)},${barTop + 2 * (barH + 10) - 4} l-4,-6 h8 z`} fill="var(--ink-2)" />
          )}
        </svg>
      </div>
      <Player stepper={stepper} label={(s) => `${tr('macropaso', 'macrostep')} ${s + 1} / ${frames.length}`} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("línea en la caché", "line in cache"), color: 'var(--viz-1)', kind: 'area' },
            { label: tr("lo que usa el macropaso actual", "used by the current macrostep"), color: 'var(--accent)', kind: 'line' },
            { label: tr("mínimo obligatorio", "compulsory minimum"), color: 'var(--ink-2)', kind: 'dash' },
            ...(fits ? [{ label: tr("modelo por bloques (triángulo)", "blocked model (triangle)"), color: 'var(--ink-2)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <Callout tone="info">
        <RichText text={msg} />
      </Callout>
    </Widget>
  );
}
