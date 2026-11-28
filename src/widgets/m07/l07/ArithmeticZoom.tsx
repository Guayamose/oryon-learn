import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, rng } from '@/widgets/kit';
import { ALPHA, SYM_COLOR, buildTower, flog2, fnum, frac, fratio, fsub, huffman3, modelProbs, num, px, shortestCode, type ModelKind } from './lib';

/*
  Interactivo 1 de m07-l07: «Codificación aritmética como zoom».
  Pregunta: ¿cómo se convierte un modelo probabilístico en un código, y por qué la longitud es −log2 q + 2 como máximo?
  El usuario construye un mensaje de hasta 12 símbolos del alfabeto {a, b, c}. Cada fila de la torre es el intervalo actual
  estirado a todo el ancho y subdividido según q(· | pasado); el símbolo elegido se amplía en la fila siguiente (el zoom).
  Con un modelo fijo se ve que Huffman redondea y la aritmética no; con uno adaptativo (KT, Laplace) las particiones
  cambian de una fila a otra. Las líneas discontinuas son los puntos diádicos más gruesos del intervalo: cuando el intervalo
  cae a un lado, el bit correspondiente queda fijado.
  Aritmética exacta con fracciones (BigInt): lo que se muestra no tiene error de redondeo.
*/

const MAXN = 12;
const SAMPLEN = 10;
const sym = (c: string) => ALPHA.indexOf(c as (typeof ALPHA)[number]);

const PRESETS: Record<string, string> = {
  tipico: 'aaaaabaaaa',
  aab: 'aab',
  solo: 'aaaaaaaaaa',
  raro: 'cccccccccc',
  ciclo: 'abcabcabca',
};
const PRESET_LABEL: Record<string, string> = {
  tipico: 'aaaaabaaaa (típico)',
  aab: 'aab, q(a) = 0.75 (texto)',
  solo: 'aaaaaaaaaa (repetido)',
  raro: 'cccccccccc (improbable)',
  ciclo: 'abcabcabca (periódico)',
};

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

export default function ArithmeticZoom({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [msg, setMsg] = useState<number[]>(() => [...PRESETS.tipico].map(sym));
  const [kind, setKind] = useState<ModelKind>('fijo');
  const [pa, setPa] = useState(80);
  const [pb, setPb] = useState(15);
  const [seed, setSeed] = useState(3);
  const [preset, setPreset] = useState('tipico');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const fixed = [pa, pb, 100 - pa - pb];
  const rows = useMemo(() => buildTower(msg, kind, fixed), [msg, kind, pa, pb]); // eslint-disable-line react-hooks/exhaustive-deps
  const N = msg.length;
  const last = rows[N];

  // ---------- cantidades en vivo ----------
  const ideal = N === 0 ? 0 : -flog2(last.width);
  const code = shortestCode(last.low, last.width);
  const guarantee = N === 0 ? 0 : Math.ceil(ideal) + 1;
  const hl = huffman3(fixed.map((v) => v / 100));
  const huff = msg.reduce((s, x) => s + hl[x], 0);

  // ---------- geometría ----------
  const gl = narrow ? 26 : 64;
  const gr = narrow ? 6 : 62;
  const XL = gl;
  const XR = w - gr;
  const X = (u: number) => px(XL + u * (XR - XL));
  const rh = narrow ? 20 : 24;
  const gap = narrow ? 14 : 18;
  const step = rh + gap;
  const rulerY = 22;
  const y0 = 76;
  const rowY = (t: number) => y0 + t * step;
  const codeY = rowY(N) + rh + 8;
  const H = codeY + 46;

  // ruler: intervalo final en [0, 1)
  const bandL = fnum(last.low);
  const bandW = Math.max(fnum(last.width), 0);
  const codeBits = code.length;

  const play = (s: number) => {
    if (msg.length >= MAXN) return;
    setMsg([...msg, s]);
    setPreset('');
  };
  const sample = () => {
    const r = rng(seed * 7919 + 11);
    const out: number[] = [];
    for (let t = 0; t < SAMPLEN; t++) {
      const pr = modelProbs(kind, fixed, out).map(fnum);
      const u = r.uniform();
      let acc = 0;
      let s = 2;
      for (let i = 0; i < 3; i++) {
        acc += pr[i];
        if (u < acc) {
          s = i;
          break;
        }
      }
      out.push(s);
    }
    setMsg(out);
    setSeed(seed + 1);
    setPreset('');
  };
  const reset = () => {
    setMsg([...PRESETS.tipico].map(sym));
    setKind('fijo');
    setPa(80);
    setPb(15);
    setPreset('tipico');
  };

  const note = (() => {
    if (N === 0) return { tone: 'info' as const, text: en ? 'The message is empty: the interval is all of $[0, 1)$ and the code is the empty string. Add symbols with the buttons.' : 'El mensaje está vacío: el intervalo es todo $[0, 1)$ y el código, la cadena vacía. Añade símbolos con los botones.' };
    if (kind === 'fijo') {
      if (code.length < huff) return { tone: 'good' as const, text: en ? `Huffman uses ${huff} bits (an integer-length code per symbol); arithmetic uses ${code.length}, within ${num(code.length - ideal, 2)} bits of the limit $-\\log_2 q = ${num(ideal, 2)}$.` : `Huffman gasta ${huff} bits (un código entero por símbolo); la aritmética, ${code.length}, a ${num(code.length - ideal, 2)} bits del límite $-\\log_2 q = ${num(ideal, 2)}$.` };
      if (code.length === huff) return { tone: 'info' as const, text: en ? `They tie here: ${huff} bits. With likely symbols and short messages Huffman loses little; the gap grows with bias and length.` : `Aquí empatan: ${huff} bits. Con símbolos probables y mensajes cortos Huffman no pierde mucho; el hueco crece con el sesgo y con la longitud.` };
      return { tone: 'warn' as const, text: en ? `Huffman uses ${huff} bits and arithmetic ${code.length}: the message is very unlikely under the model, and Huffman fits it into 2-bit codes. This is the cost of using probabilities different from the source.` : `Huffman gasta ${huff} bits y la aritmética ${code.length}: el mensaje es muy improbable para el modelo, y Huffman lo encaja en códigos de 2 bits. Es el precio de usar probabilidades que no son las de la fuente.` };
    }
    return { tone: 'info' as const, text: en ? `The ${kind === 'kt' ? 'KT' : 'Laplace'} model starts knowing nothing and allocates partitions according to what it has seen. Watch them change from row to row. A static Huffman code cannot do this.` : `El modelo ${kind === 'kt' ? 'KT' : 'de Laplace'} empieza sin saber nada y reparte las particiones según lo ya visto: fíjate cómo cambian de una fila a otra. Un código de Huffman estático no puede hacer esto.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Add symbols to zoom, or sample a message from the model. With the fixed model, change probabilities; with KT or Laplace, watch the partition adapt.' : 'Añade símbolos para hacer zoom, o muestrea un mensaje del modelo. Con el modelo fijo, mueve las probabilidades; con KT o Laplace, mira cómo se adapta la partición.'}
      controls={
        <>
          <Segmented
            label={en ? 'Model' : 'Modelo'}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'fijo', label: en ? 'Fixed' : 'Fijo' },
              { value: 'kt', label: 'KT' },
              { value: 'laplace', label: 'Laplace' },
            ]}
          />
          {kind === 'fijo' && (
            <>
              <Slider
                label="$q(\mathrm{a})$"
                value={pa}
                min={5}
                max={90}
                step={1}
                color={SYM_COLOR[0]}
                format={(v) => `${Math.round(v)} %`}
                onChange={(v) => {
                  const a = Math.round(v);
                  setPa(a);
                  setPb(Math.min(pb, 95 - a));
                }}
              />
              <Slider label="$q(\mathrm{b})$" value={pb} min={5} max={95 - pa} step={1} color={SYM_COLOR[1]} format={(v) => `${Math.round(v)} %`} onChange={(v) => setPb(Math.round(v))} />
            </>
          )}
          <div>
            <div style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0.3rem', letterSpacing: '0.04em' }}>{en ? 'ADD SYMBOL' : 'AÑADIR SÍMBOLO'} ({N}/{MAXN})</div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {ALPHA.map((a, i) => (
                <Button key={a} variant="primary" onClick={() => play(i)} disabled={N >= MAXN}>
                  {a}
                </Button>
              ))}
              <Button onClick={() => { setMsg(msg.slice(0, -1)); setPreset(''); }} disabled={N === 0}>
                {en ? 'Undo' : 'Deshacer'}
              </Button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={sample}>{en ? 'Sample from model' : 'Muestrear del modelo'}</Button>
            <Button onClick={() => { setMsg([]); setPreset(''); }} disabled={N === 0}>
              {en ? 'Clear' : 'Vaciar'}
            </Button>
          </div>
          <Select
            label={en ? 'Example message' : 'Mensaje de ejemplo'}
            value={preset || 'tipico'}
            options={Object.keys(PRESETS).map((k) => ({ value: k, label: en ? ({ tipico: 'aaaaabaaaa (typical)', aab: 'aab, q(a) = 0.75 (text)', solo: 'aaaaaaaaaa (repeated)', raro: 'cccccccccc (unlikely)', ciclo: 'abcabcabca (periodic)' } as Record<string, string>)[k] : PRESET_LABEL[k] }))}
            onChange={(k) => {
              setPreset(k);
              setMsg([...PRESETS[k]].map(sym));
              // el ejemplo del texto usa q(a) = 3/4: el intervalo final contiene 1/2 y no se fija ningún bit
              if (k === 'aab') {
                setKind('fijo');
                setPa(75);
                setPb(20);
              }
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Message' : 'Mensaje'} value={N ? msg.map((s) => ALPHA[s]).join('') : (en ? '(empty)' : '(vacío)')} />
          <Readout label="$-\log_2 q(x_{1:t})$ (ideal)" value={`${num(ideal, 2)} bits`} emphasis />
          <Readout label={en ? 'Bits already fixed' : 'Bits ya fijados'} value={last.prefix || (en ? '(none)' : '(ninguno)')} />
          <Readout label={en ? 'Final code' : 'Código final'} value={N === 0 ? (en ? '(empty)' : '(vacío)') : `${code || (en ? '(empty)' : '(vacío)')} · ${code.length} bits`} emphasis />
          <Readout label={en ? 'Bound $\\lceil -\\log_2 q \\rceil + 1$' : 'Cota $\\lceil -\\log_2 q \\rceil + 1$'} value={N === 0 ? '0 bits' : `${guarantee} bits`} />
          <Readout label={en ? 'Huffman (per symbol)' : 'Huffman (por símbolo)'} value={kind === 'fijo' ? `${huff} bits (${hl.join(', ')})` : (en ? 'n/a: not adaptive' : 'n/d: no se adapta')} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Each row is the current interval expanded to full width and partitioned according to $q(\\cdot \\mid \\text{past})$' : 'Cada fila es el intervalo actual ampliado a todo el ancho y partido según $q(\\cdot \\mid \\text{pasado})$'} />
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Arithmetic-coding zoom tower' : 'Torre de zooms de la codificación aritmética'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* regla absoluta [0, 1) */}
          <rect x={XL} y={rulerY} width={XR - XL} height={12} fill="var(--surface-2)" stroke="var(--viz-axis)" strokeWidth={1} />
          {[0.25, 0.5, 0.75].map((u) => (
            <line key={u} x1={X(u)} x2={X(u)} y1={rulerY} y2={rulerY + 12} stroke="var(--viz-axis)" strokeWidth={u === 0.5 ? 1.5 : 1} />
          ))}
          <rect x={X(bandL)} y={rulerY - 3} width={Math.max(3, px(bandW * (XR - XL)))} height={18} fill="var(--viz-5)" opacity={0.9} rx={1.5} />
          {[0, 0.5, 1].map((u) => (
            <text key={u} x={X(u)} y={rulerY - 7} textAnchor={u === 0 ? 'start' : u === 1 ? 'end' : 'middle'} style={txt}>
              {u === 0 ? '0' : u === 1 ? '1' : '½'}
            </text>
          ))}
          <text x={XL} y={rulerY + 27} style={{ ...txt, fontSize: 10.5 }}>
            {narrow ? 'bits: 0 | 1' : 'primer bit: 0 en la mitad izquierda, 1 en la derecha'}
          </text>
          <text x={XR} y={rulerY + 27} textAnchor="end" style={{ ...txt, fontSize: 10.5, fill: 'var(--viz-5)', fontWeight: 600 }}>
            {N === 0 ? '[0, 1)' : `anchura 2^−${num(ideal, 1)}`}
          </text>

          {rows.map((row, t) => {
            const y = rowY(t);
            const isLast = t === N;
            const nextRow = rows[t + 1];
            return (
              <g key={t}>
                {/* embudo hacia la fila siguiente */}
                {nextRow && row.chosen >= 0 && (
                  <polygon
                    points={`${X(row.cum[row.chosen])},${y + rh} ${X(row.cum[row.chosen + 1])},${y + rh} ${XR},${y + step} ${XL},${y + step}`}
                    fill={SYM_COLOR[row.chosen]}
                    opacity={0.13}
                  />
                )}
                {nextRow && row.chosen >= 0 && (
                  <>
                    <line x1={X(row.cum[row.chosen])} y1={y + rh} x2={XL} y2={y + step} stroke={SYM_COLOR[row.chosen]} strokeWidth={1} opacity={0.55} />
                    <line x1={X(row.cum[row.chosen + 1])} y1={y + rh} x2={XR} y2={y + step} stroke={SYM_COLOR[row.chosen]} strokeWidth={1} opacity={0.55} />
                  </>
                )}
                {/* celdas */}
                {[0, 1, 2].map((i) => {
                  const x0 = X(row.cum[i]);
                  const x1 = X(row.cum[i + 1]);
                  const cw = px(x1 - x0);
                  const chosen = row.chosen === i;
                  return (
                    <g key={i}>
                      <rect
                        x={x0}
                        y={y}
                        width={cw}
                        height={rh}
                        fill={SYM_COLOR[i]}
                        opacity={chosen ? 0.92 : isLast ? 0.3 : 0.2}
                        stroke={chosen ? 'var(--ink)' : SYM_COLOR[i]}
                        strokeWidth={chosen ? 1.5 : 1}
                        strokeDasharray={isLast ? '3 2' : undefined}
                      />
                      {cw > 14 && (
                        <text
                          x={px(x0 + cw / 2)}
                          y={y + rh / 2}
                          textAnchor="middle"
                          dominantBaseline="central"
                          style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: chosen ? 700 : 500, fill: chosen ? 'var(--ink-inverse)' : 'var(--ink)' }}
                        >
                          {cw > (narrow ? 46 : 54) ? `${ALPHA[i]} ${num(fnum(row.probs[i]), 2)}` : ALPHA[i]}
                        </text>
                      )}
                    </g>
                  );
                })}
                {/* puntos diádicos */}
                {row.marks.map((m, j) => (
                  <g key={j}>
                    <line x1={X(m.pos)} x2={X(m.pos)} y1={y - 4} y2={y + rh + 4} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="3 2" />
                    <text x={X(m.pos)} y={y - 7} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fill: 'var(--ink-2)', ...halo }}>
                      {m.label}
                    </text>
                  </g>
                ))}
                {/* margen izquierdo y derecho */}
                <text x={XL - 6} y={y + rh / 2} textAnchor="end" dominantBaseline="central" style={{ ...txt, fill: 'var(--ink-2)' }}>
                  {isLast ? (narrow ? '→' : `t = ${t}`) : narrow ? ALPHA[row.chosen] : `x${t + 1} = ${ALPHA[row.chosen]}`}
                </text>
                {!narrow && (
                  <text x={XR + 6} y={y + rh / 2} textAnchor="start" dominantBaseline="central" style={{ ...txt, fill: 'var(--ink-2)' }}>
                    {isLast ? (t ? `Σ ${num(row.bitsSoFar, 2)}` : '') : `+${num(-Math.log2(fnum(row.probs[row.chosen])), 2)}`}
                  </text>
                )}
              </g>
            );
          })}

          {/* código final dentro del último intervalo */}
          {N > 0 &&
            (() => {
              const k = codeBits;
              const m = code ? BigInt('0b' + code) : 0n;
              const cl = fratio(fsub(frac(m, 2n ** BigInt(k)), last.low), last.width);
              const cw = fratio(frac(1, 2n ** BigInt(k)), last.width);
              return (
                <g>
                  <rect x={X(cl)} y={rowY(N) + rh + 3} width={Math.max(2, px(cw * (XR - XL)))} height={7} fill="var(--viz-5)" />
                  <text x={XL} y={codeY + 24} style={{ ...txt, fontSize: 11.5, fill: 'var(--ink)' }}>
                    <tspan style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{code || (en ? '(empty)' : '(vacío)')}</tspan>
                    <tspan>{narrow ? (en ? ` : ${k} bits, largest cell that fits` : ` : ${k} bits, la celda más gruesa que cabe`) : (en ? ` : largest dyadic cell fitting in the interval (${k} bits)` : ` : la celda diádica más gruesa que cabe en el intervalo (${k} bits)`)}</tspan>
                  </text>
                </g>
              );
            })()}
        </svg>
        <Legend
          items={[
            { label: '$a$', color: SYM_COLOR[0], kind: 'area' },
            { label: '$b$', color: SYM_COLOR[1], kind: 'area' },
            { label: '$c$', color: SYM_COLOR[2], kind: 'area' },
            { label: en ? 'dyadic point (1/2, 1/4, ...)' : 'punto diádico (1/2, 1/4, ...)', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'chosen code' : 'código elegido', color: 'var(--viz-5)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
