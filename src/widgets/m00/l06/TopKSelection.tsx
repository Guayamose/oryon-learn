import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Button, ControlGroup, Readout, Callout, RichText, Legend, Player, useStepper, rng } from '@/widgets/kit';
import { countComparisons, expectedSelect, expectedSort, r2, traceQuicksort, traceQuickselect, useElementWidth, type PartitionFrame } from './lib';

const VOCAB = 50_000;
const VOCAB_K = 50;

const C_PIVOT = 'var(--viz-2)';
const C_TOP = 'var(--viz-3)';
const C_LOW = 'var(--viz-1)';
const mono = 'var(--font-mono)';

function makeValues(n: number, seed: number): number[] {
  const rand = rng(seed).uniform;
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const fmtInt = (x: number) => Math.round(x).toLocaleString('es-ES').replace(/\./g, ' ');

/**
 * Interactivo 3 de m00-l06: top-k sin ordenarlo todo.
 * Los dos carriles usan la misma partición (pivote aleatorio, mayores a la izquierda). Quicksort sigue particionando
 * los dos lados; quickselect, el que ha hecho argpartition, solo el lado que contiene la frontera k. Se cuentan las
 * comparaciones y se comparan con sus valores esperados, también a escala de un vocabulario de 50 000 tokens.
 */
export default function TopKSelection({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [n, setN] = useState(24);
  const [k, setK] = useState(5);
  // semilla inicial elegida por ser representativa: 89 comparaciones para ordenar (esperado 92.8) y 44 para seleccionar (52.5)
  const [seed, setSeed] = useState(20);
  const [ref, W] = useElementWidth<HTMLDivElement>(600);

  const values = useMemo(() => makeValues(n, seed), [n, seed]);
  const fSort = useMemo(() => traceQuicksort(values, seed * 31 + 7, k), [values, k, seed]);
  const fSel = useMemo(() => traceQuickselect(values, k, seed * 31 + 7), [values, k, seed]);
  const total = Math.max(fSort.length, fSel.length);
  const stepper = useStepper(total, { interval: 650, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);
  const fs = fSort[Math.min(s, fSort.length - 1)];
  const fq = fSel[Math.min(s, fSel.length - 1)];

  const vocab = useMemo(() => {
    // quicksort varía poco entre ejecuciones (3 bastan); quickselect tiene desviación típica de un tercio de su media: 40
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const sort = mean([11, 12, 13].map((sd) => countComparisons(VOCAB, VOCAB_K, sd).sort));
    const select = mean(Array.from({ length: 40 }, (_, i) => countComparisons(VOCAB, VOCAB_K, 100 + i, false).select));
    return { sort, select };
  }, []);

  const restart = () => {
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };

  /* ------------------------------ geometría ------------------------------ */
  const padL = 4;
  const bwPitch = (W - padL * 2) / n;
  const barW = Math.max(3, bwPitch - (bwPitch > 14 ? 3 : 1.5));
  const laneH = W < 420 ? 96 : 120;
  const xOf = (i: number) => padL + i * bwPitch;
  const showNums = bwPitch >= 20;

  const lane = (frame: PartitionFrame, y0: number, kind: 'sort' | 'select', title: string, color: string) => {
    const out: ReactNode[] = [];
    const comps = frame.comps;
    out.push(
      <text key="t" x={padL} y={y0 + 12} fontSize={12} fontWeight={650} fill={color}>
        {title}
      </text>,
    );
    out.push(
      <text key="c" x={W - padL} y={y0 + 12} fontSize={11.5} fontFamily={mono} textAnchor="end" fill="var(--ink-2)">
        {`${comps} ${en ? "comparisons" : "comparaciones"}`}
      </text>,
    );
    const base = y0 + 22 + laneH;
    const started = frame.lo >= 0;
    frame.arr.forEach((v, i) => {
      const h = (v / n) * (laneH - 4) + 4;
      let fill = 'var(--ink-3)';
      let op = 0.5;
      if (kind === 'select') {
        const accepted = i < (frame.nextLo ?? 0) || (frame.done && i < k);
        const rejected = i > (frame.nextHi ?? n - 1) || (frame.done && i >= k);
        if (accepted) {
          fill = C_TOP;
          op = 0.95;
        } else if (rejected) {
          fill = 'var(--ink-3)';
          op = 0.16;
        }
      } else if (frame.fixed[i]) {
        fill = i < k ? C_TOP : 'var(--ink-2)';
        op = i < k ? 0.95 : 0.55;
      }
      if (started && !frame.done && i >= frame.lo && i <= frame.hi && !(kind === 'select' && (i < (frame.nextLo ?? 0) || i > (frame.nextHi ?? n)))) {
        if (i < frame.p) {
          fill = C_TOP;
          op = 0.55;
        } else if (i > frame.p) {
          fill = C_LOW;
          op = 0.45;
        }
      }
      if (started && i === frame.p && !frame.done) {
        fill = C_PIVOT;
        op = 1;
      }
      out.push(<rect key={`b${i}`} x={r2(xOf(i) + (bwPitch - barW) / 2)} y={r2(base - h)} width={r2(barW)} height={r2(h)} rx={1.5} fill={fill} opacity={op} />);
      if (showNums)
        out.push(
          <text key={`n${i}`} x={r2(xOf(i) + bwPitch / 2)} y={r2(base - h - 3)} textAnchor="middle" fontSize={9} fontFamily={mono} fill="var(--ink-3)">
            {v}
          </text>,
        );
    });
    // frontera k
    const xk = r2(xOf(k));
    out.push(<line key="k" x1={xk} x2={xk} y1={r2(y0 + 18)} y2={r2(base + 4)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="4 3" />);
    out.push(
      <text key="kl" x={r2(xk + 4)} y={r2(y0 + 28)} fontSize={11} fontWeight={700} fontFamily={mono} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
        k
      </text>,
    );
    // rango particionado
    if (started && !frame.done) {
      const xa = r2(xOf(frame.lo) + 1);
      const xb = r2(xOf(frame.hi + 1) - 1);
      out.push(<path key="br" d={`M${xa},${r2(base + 5)} V${r2(base + 10)} H${xb} V${r2(base + 5)}`} fill="none" stroke={C_PIVOT} strokeWidth={1.4} />);
      out.push(
        <text key="brl" x={r2((xa + xb) / 2)} y={r2(base + 22)} fontSize={10} fontFamily={mono} textAnchor="middle" fill="var(--ink-2)">
          {`${en ? "partition of" : "partición de"} ${frame.hi - frame.lo + 1}: ${frame.hi - frame.lo} comp.`}
        </text>,
      );
    } else if (frame.done) {
      out.push(
        <text key="fin" x={r2(W / 2)} y={r2(base + 22)} fontSize={10.5} textAnchor="middle" fill={C_TOP} fontWeight={650}>
          {kind === 'select' ? (en ? `done: the ${k} largest are left of k (unsorted)` : `listo: los ${k} mayores están a la izquierda de k (sin ordenar)`) : tr("listo: todo ordenado")}
        </text>,
      );
    }
    return out;
  };

  const H1 = 22 + laneH + 30;
  const svgH = 2 * H1 + 14;
  const sortTotal = fSort[fSort.length - 1].comps;
  const selTotal = fSel[fSel.length - 1].comps;

  const label = (st: number) => {
    if (st === 0) return tr("inicio");
    return `${en ? "partition" : "partición"} ${st}`;
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Pulsa reproducir. Los dos carriles empiezan con las mismas particiones; quickselect para en cuanto un pivote cae en $k$. Cambia $n$, $k$ y los datos.")}
      onReset={() => {
        setN(24);
        setK(5);
        setSeed(20);
        restart();
      }}
      controls={
        <>
          <ControlGroup title={tr("Problema")}>
            <Slider
              label={tr("$n$, tamaño del array")}
              value={n}
              min={8}
              max={40}
              step={1}
              format={(x) => String(x)}
              onChange={(x) => {
                setN(x);
                setK(Math.min(k, x - 1));
                restart();
              }}
            />
            <Slider
              label={tr("$k$, cuántos mayores")}
              value={k}
              min={1}
              max={n - 1}
              step={1}
              format={(x) => String(x)}
              color={C_TOP}
              onChange={(x) => {
                setK(x);
                restart();
              }}
            />
            <Button
              onClick={() => {
                setSeed((x) => x + 1);
                restart();
              }}
            >
              {""}{tr("Otros datos")}{"\n            "}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ordenar todo: comparaciones")} value={`${fs.comps} ${en ? 'of' : 'de'} ${sortTotal}  (${en ? 'expected' : 'esperado'} ${expectedSort(n).toFixed(1)})`} />
          <Readout label={tr("Seleccionar el top-k: comparaciones")} value={`${fq.comps} ${en ? 'of' : 'de'} ${selTotal}  (${en ? 'expected' : 'esperado'} ${expectedSelect(n, k).toFixed(1)})`} emphasis />
          <Readout label={tr("Particiones")} value={`${fSort.length - 1} ${en ? 'versus' : 'frente a'} ${fSel.filter((f) => f.hi > f.lo).length}`} />
          <Readout label={`${en ? 'With' : 'Con'} $n = 50\\,000$ ${en ? 'and' : 'y'} $k = ${VOCAB_K}$`} value={`${fmtInt(vocab.sort)} ${en ? 'versus' : 'frente a'} ${fmtInt(vocab.select)} (×${(vocab.sort / vocab.select).toFixed(1)})`} />
          <Callout tone="info">
            <RichText text={`${en ? 'Expected:' : 'Esperado:'} $2(n+1)H_n - 4n \\approx 2n\\ln n$ ${en ? 'to sort and less than' : 'para ordenar y menos de'} $3.39\\,n$ ${en ? 'to select. With' : 'para seleccionar. Con'} $n = 50\\,000$: ${fmtInt(expectedSort(VOCAB))} ${en ? 'versus' : 'frente a'} ${fmtInt(expectedSelect(VOCAB, VOCAB_K))}.`} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.1rem 0.4rem' }}>
          <Legend
            items={[
              { label: tr("pivote"), color: C_PIVOT, kind: 'area' },
              { label: tr("mayores que el pivote / top-k"), color: C_TOP, kind: 'area' },
              { label: tr("menores que el pivote"), color: C_LOW, kind: 'area' },
              { label: tr("descartado o fijado"), color: 'var(--ink-3)', kind: 'area' },
            ]}
          />
        </div>
        <svg width={W} height={svgH} role="img" aria-label={tr("Quicksort frente a quickselect")} style={{ display: 'block', overflow: 'visible' }}>
          {lane(fs, 0, 'sort', tr("Ordenar todo (quicksort)"), 'var(--ink-2)')}
          <line x1={0} x2={W} y1={r2(H1 + 4)} y2={r2(H1 + 4)} stroke="var(--line)" />
          {lane(fq, H1 + 12, 'select', W < 520 ? tr("Seleccionar (quickselect)") : tr("Seleccionar (quickselect, como argpartition)"), C_TOP)}
        </svg>
        {/* barras de progreso de comparaciones */}
        <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: '0.25rem 0.5rem', alignItems: 'center', fontSize: 'var(--text-xs)', padding: '0.5rem 0.1rem 0.4rem' }}>
          {[
            { name: tr("ordenar"), c: fs.comps, color: 'var(--ink-2)' },
            { name: tr("seleccionar"), c: fq.comps, color: C_TOP },
          ].map((r) => (
            <div key={r.name} style={{ display: 'contents' }}>
              <span style={{ color: 'var(--ink-2)' }}>{r.name}</span>
              <div style={{ height: 10, background: 'var(--surface-2)', borderRadius: 999, overflow: 'hidden', minWidth: 0 }}>
                <div style={{ width: `${(100 * r.c) / Math.max(sortTotal, selTotal)}%`, height: '100%', background: r.color, transition: 'width var(--dur-2) var(--ease-out)' }} />
              </div>
              <span style={{ fontFamily: mono, color: 'var(--ink-2)', minWidth: '3ch', textAlign: 'right' }}>{r.c}</span>
            </div>
          ))}
        </div>
        <Player locale={locale} stepper={stepper} label={label} />
      </div>
    </Widget>
  );
}
