import { useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, Legend, useWidth, useNarrow } from '@/widgets/kit';
import { TEXTS } from './surprisalData';
import { num, r2 } from './lib';

/*
  Interactivo 2 de m07-l08: dónde gasta los bits un modelo.
  Pregunta: si la longitud del código es la suma de las sorpresas −log₂ q(x_t | x_<t), ¿qué tokens la pagan?
  El texto aparece coloreado por la sorpresa de cada token según Qwen2.5-0.5B (valores precalculados en CPU).
  Debajo, la densidad de bits por byte: cada token es un rectángulo tan ancho como sus bytes y tan alto como sus bits
  por byte, de modo que el ÁREA total es la longitud del código. Al elegir un token se ve su subintervalo en la
  codificación aritmética, sus alternativas más probables y los bits acumulados hasta él.
*/

const CAP = 16; // tope de la escala de color, en bits
// halo del color del fondo para que las etiquetas se lean sobre las barras
const HALO = { stroke: 'var(--surface)', strokeWidth: 3, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const };

function heat(bits: number): string {
  const f = Math.min(1, bits / CAP);
  return `color-mix(in srgb, var(--viz-2) ${Math.round(8 + 72 * f)}%, transparent)`;
}

/** Hace visibles los espacios y saltos de línea iniciales de un token en las listas. */
const showTok = (s: string) => s.replace(/\n/g, '⏎').replace(/ /g, '·');

export default function SurprisalHeatmap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [tid, setTid] = useState(TEXTS[0].id);
  const [sel, setSel] = useState<number>(18);
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const T = TEXTS.find((t) => t.id === tid)!;

  const stats = useMemo(() => {
    const starts: number[] = [];
    const cum: number[] = [];
    let off = 0;
    let acc = 0;
    for (const tk of T.toks) {
      starts.push(off);
      off += tk[1];
      acc += tk[2];
      cum.push(acc);
    }
    const sorted = T.toks.map((t) => t[2]).sort((a, b) => b - a);
    const top = Math.ceil(sorted.length * 0.1);
    const topShare = sorted.slice(0, top).reduce((s, x) => s + x, 0) / acc;
    return { starts, cum, total: acc, topShare, top };
  }, [T]);

  const i = Math.min(sel, T.toks.length - 1);
  const tok = T.toks[i];
  // la probabilidad exacta del token, si está entre las alternativas listadas (los bits vienen redondeados a centésimas)
  const q = tok[4].find((a) => a[0] === tok[0])?.[1] ?? 2 ** -tok[2];
  const bpb = stats.total / T.nbytes;
  const gzBpb = (8 * T.gzip) / T.nbytes;
  const xzBpb = (8 * T.xz) / T.nbytes;

  /* densidad de bits por byte */
  const W = Math.max(280, width);
  const H = narrow ? 150 : 170;
  const m = { l: 34, r: 8, t: 10, b: 22 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const ymax = 16;
  const sx = (x: number) => r2(m.l + (x / T.nbytes) * pw);
  const sy = (y: number) => r2(m.t + ph - (Math.min(y, ymax) / ymax) * ph);

  /* intervalo aritmético */
  const IW = W;
  const ix = (x: number) => r2(8 + x * (IW - 16));

  return (
    <Widget locale={locale}
      onReset={() => {
        setTid(TEXTS[0].id);
        setSel(18);
      }}
      hint={en ? 'Hover or tap tokens in the text or rectangles below. Compare a new text with a well-known passage.' : 'Pasa el ratón (o toca) por los tokens del texto o por los rectángulos de abajo. Compara un texto nuevo con un pasaje conocido.'}
      controls={
        <Select
          label={en ? 'Text' : 'Texto'}
          value={tid}
          options={TEXTS.map((t) => ({ value: t.id, label: en ? ({ nuevo: 'New text (Spanish)', ingles: 'The same in English', quijote: 'Opening of Don Quixote', dickens: 'Opening of A Tale of Two Cities', lorem: 'Lorem ipsum', codigo: 'Python code' } as Record<string, string>)[t.id] : t.label }))}
          onChange={(v) => {
            setTid(v);
            setSel(v === 'nuevo' ? 18 : 0);
          }}
        />
      }
      readouts={
        <>
          <Readout label="Tokens / bytes" value={`${T.toks.length} / ${T.nbytes}`} />
          <Readout label={en ? 'Ideal surprise sum (LM)' : 'Suma ideal de sorpresas (LM)'} value={`${num(stats.total, 1)} bits`} />
          <Readout label={en ? 'Bits per token' : 'Bits por token'} value={num(stats.total / T.toks.length, 2)} />
          <Readout label={en ? 'Bits per byte: LM' : 'Bits por byte: LM'} value={num(bpb, 3)} emphasis color="var(--viz-2)" />
          <Readout label={en ? 'Bits per byte: gzip, xz' : 'Bits por byte: gzip, xz'} value={`${num(gzBpb, 2)}, ${num(xzBpb, 2)}`} />
          <Readout label={en ? `Bits in costliest 10% (${stats.top} tokens)` : `Bits del 10 % más caro (${stats.top} tokens)`} value={`${Math.round(100 * stats.topShare)} %`} />
          {(tid === 'lorem' || tid === 'dickens') && (
            <Callout tone="warn">
              <RichText text={en ? 'After the first tokens the model pays almost nothing: memorization can help compress a familiar text. Evaluate generalization on texts absent from training.' : 'Tras los primeros tokens el modelo casi no paga nada: memorizar puede ayudar a comprimir un texto conocido. Evalúa la generalización con textos ausentes del entrenamiento.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div
          style={{
            font: tid === 'codigo' ? '400 0.86rem/1.9 var(--font-mono)' : '400 0.98rem/1.95 var(--font-serif)',
            color: 'var(--ink)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            padding: '0.5rem 0.25rem',
          }}
          aria-label={en ? 'Text colored by each token’s surprise' : 'Texto coloreado por la sorpresa de cada token'}
        >
          {T.toks.map((tk, k) => (
            <span
              key={k}
              onMouseEnter={() => setSel(k)}
              onClick={() => setSel(k)}
              style={{
                background: heat(tk[2]),
                borderRadius: 3,
                padding: '0.12em 0',
                outline: k === i ? '2px solid var(--ink)' : 'none',
                outlineOffset: 1,
                cursor: 'pointer',
              }}
            >
              {tk[0]}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0.4rem 0.25rem', flexWrap: 'wrap' }}>
          <span>0 bits</span>
          <span style={{ display: 'inline-block', width: 120, height: 10, borderRadius: 3, background: `linear-gradient(to right, ${heat(0)}, ${heat(CAP / 2)}, ${heat(CAP)})` }} />
          <span>{en ? `${CAP} or more bits per token` : `${CAP} o más bits por token`}</span>
        </div>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.1rem' }}>
          {en ? 'Bits per byte of each token: the area illustrates ideal surprise' : 'Bits por byte de cada token: el área ilustra la sorpresa ideal'}
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Bits-per-byte density across the text' : 'Densidad de bits por byte a lo largo del texto'} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 4, 8, 12, 16].map((y) => (
            <g key={y}>
              <line x1={m.l} x2={W - m.r} y1={sy(y)} y2={sy(y)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 5} y={sy(y)} textAnchor="end" dominantBaseline="middle" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {y}
              </text>
            </g>
          ))}
          {T.toks.map((tk, k) => {
            const x0 = sx(stats.starts[k]);
            const x1 = sx(stats.starts[k] + tk[1]);
            const d = tk[2] / tk[1];
            return (
              <rect
                key={k}
                x={x0}
                y={sy(d)}
                width={r2(Math.max(0.8, x1 - x0 - 0.6))}
                height={r2(sy(0) - sy(d))}
                fill={k === i ? 'var(--ink)' : 'var(--viz-2)'}
                opacity={k === i ? 0.85 : 0.75}
                onMouseEnter={() => setSel(k)}
                onClick={() => setSel(k)}
                style={{ cursor: 'pointer' }}
              />
            );
          })}
          <line x1={m.l} x2={W - m.r} y1={sy(8)} y2={sy(8)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.25} />
          <text x={W - m.r - 2} y={sy(8) - 6} textAnchor="end" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-2)', ...HALO }}>
            {en ? 'uncompressed: 8' : 'sin comprimir: 8'}
          </text>
          <line x1={m.l} x2={W - m.r} y1={sy(gzBpb)} y2={sy(gzBpb)} stroke="var(--viz-4)" strokeDasharray="2 3" strokeWidth={1.5} />
          <text x={m.l + 4} y={sy(gzBpb) - 5} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--viz-4)', ...HALO }}>
            {`gzip: ${num(gzBpb, 2)}`}
          </text>
          <line x1={m.l} x2={W - m.r} y1={sy(bpb)} y2={sy(bpb)} stroke="var(--viz-1)" strokeWidth={1.75} />
          <text x={W - m.r - 2} y={sy(bpb) - 5} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--viz-1)', ...HALO }}>
            {en ? `LM mean: ${num(bpb, 2)}` : `media del LM: ${num(bpb, 2)}`}
          </text>
          <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <text x={r2(m.l + pw / 2)} y={H - 6} textAnchor="middle" style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {en ? `position in text (bytes, ${T.nbytes} total)` : `posición en el texto (bytes, ${T.nbytes} en total)`}
          </text>
        </svg>
        <p>{en ? 'The rectangles illustrate the sum; spacing, minimum widths and the vertical cap make their drawn area approximate. An actual code also has finite-precision and termination costs.' : 'Los rectángulos ilustran la suma; la separación, el ancho mínimo y el límite vertical hacen que el área dibujada sea aproximada. Un código real también tiene costes de precisión finita y terminación.'}</p>

        <div style={{ marginTop: '0.6rem', padding: '0.6rem 0.7rem', background: 'var(--surface-2)', borderRadius: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', alignItems: 'baseline', font: '400 0.84rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <span>
              Token {i + 1}: <code style={{ font: '600 0.9rem var(--font-mono)', color: 'var(--ink)' }}>{showTok(tok[0])}</code>
            </span>
            <span>
              <RichText text={`$q = ${q < 1e-3 ? q.toExponential(1).replace('e', '\\times 10^{') + '}' : num(q, 4)}$, $\\;-\\log_2 q = ${num(tok[2], 2)}$ bits`} />
            </span>
            <span>
              <RichText text={en ? `cumulative: $${num(stats.cum[i], 1)}$ bits, interval width $2^{-${num(stats.cum[i], 1)}}$` : `acumulado: $${num(stats.cum[i], 1)}$ bits, intervalo de ancho $2^{-${num(stats.cum[i], 1)}}$`} />
            </span>
          </div>
          <svg width={IW} height={58} viewBox={`0 0 ${IW} 58`} role="img" aria-label={en ? 'Arithmetic subinterval of the selected token inside [0, 1)' : 'Subintervalo aritmético del token elegido dentro de [0, 1)'} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
            <rect x={ix(0)} y={14} width={r2(ix(1) - ix(0))} height={18} rx={3} fill="var(--surface-sunken)" stroke="var(--line)" />
            {tok[4].map((a, k) => (
              <rect key={k} x={ix(a[2])} y={14} width={r2(Math.max(2, ix(a[2] + a[1]) - ix(a[2])))} height={18} fill="var(--ink-3)" opacity={0.35} />
            ))}
            <rect x={ix(tok[3])} y={10} width={r2(Math.max(3, ix(tok[3] + q) - ix(tok[3])))} height={26} rx={2} fill="var(--viz-2)" stroke="var(--ink)" strokeWidth={1} />
            <text x={ix(0)} y={48} style={{ font: '400 10px var(--font-mono)', fill: 'var(--viz-text)' }}>
              0
            </text>
            <text x={ix(1)} y={48} textAnchor="end" style={{ font: '400 10px var(--font-mono)', fill: 'var(--viz-text)' }}>
              1
            </text>
            <text
              x={Math.min(IW - 60, Math.max(40, ix(tok[3] + q / 2)))}
              y={48}
              textAnchor="middle"
              style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}
            >
              {`[${num(tok[3], 4)}, ${num(tok[3] + q, 4)})`}
            </text>
            <text x={ix(0)} y={8} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {en ? 'vocabulary in ID order' : 'vocabulario en orden de identificador'}
            </text>
          </svg>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, marginTop: 4 }}>
            <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'What the model expected' : 'Lo que el modelo esperaba'}</div>
            {tok[4].map((a, k) => (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 7.5rem) minmax(0, 1fr) 3.4rem', gap: 8, alignItems: 'center', minWidth: 0 }}>
                <code style={{ font: '500 0.82rem var(--font-mono)', color: a[0] === tok[0] ? 'var(--viz-2)' : 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{showTok(a[0])}</code>
                <span style={{ height: 9, background: 'var(--surface-sunken)', borderRadius: 3, overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${Math.round(100 * a[1])}%`, background: a[0] === tok[0] ? 'var(--viz-2)' : 'var(--ink-3)' }} />
                </span>
                <span style={{ font: '500 0.78rem var(--font-mono)', color: 'var(--ink-2)', textAlign: 'right' }}>{num(a[1], 3)}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: en ? 'actual token subinterval' : 'subintervalo del token real', color: 'var(--viz-2)', kind: 'area' },
              { label: en ? 'subintervals of the most likely alternatives' : 'subintervalos de las alternativas más probables', color: 'var(--ink-3)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
