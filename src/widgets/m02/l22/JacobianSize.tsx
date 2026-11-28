import { useState, type CSSProperties } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, Button, RichText, Tex } from '@/widgets/kit';
import { fmtBytes, fmtTime, intFmt, r2 } from './lib';

/*
  Interactivo 1 de m02-l22: el jacobiano que no cabe en el universo.
  Para Y = XW, con X de n×d_in y W de d_in×d_out, compara en escala logarítmica la memoria del jacobiano
  completo ∂vec(Y)/∂vec(W) = I ⊗ X, la de sus entradas no nulas y la del VJP Xᵀ∇_Y, que ocupa lo mismo que W.
*/

type Dtype = '2' | '4' | '8';

interface Dims {
  n: number;
  din: number;
  dout: number;
}

const PRESETS: { label: string; dims: Dims; note: string }[] = [
  { label: 'Juguete', dims: { n: 4, din: 3, dout: 2 }, note: 'Con $n = 4$, $d_{\\text{in}} = 3$ y $d_{\\text{out}} = 2$ el jacobiano es una matriz de $8\\times 6$: se puede formar y mirar.' },
  { label: 'Ejercicio', dims: { n: 512, din: 1024, dout: 4096 }, note: 'Las dimensiones del ejercicio numérico: $\\mat{X}$ de $512\\times 1024$ y $\\mat{W}$ de $1024\\times 4096$.' },
  { label: 'MLP de GPT-2', dims: { n: 1024, din: 768, dout: 3072 }, note: 'Primera capa del MLP de GPT-2 small ($768 \\to 3072$) sobre una sola secuencia de 1024 tokens.' },
  { label: 'MLP de 7B', dims: { n: 4096, din: 4096, dout: 11008 }, note: 'Proyección de subida de un modelo de unos 7000 millones de parámetros ($4096 \\to 11008$) sobre 4096 tokens.' },
];

const DEFAULT: Dims = PRESETS[2].dims;
const UNIT_TICKS = ['1 B', '1 kB', '1 MB', '1 GB', '1 TB', '1 PB', '1 EB', '1 ZB', '1 YB'];
const REFS = [
  { bytes: 16e9, label: 'portátil, 16 GB' },
  { bytes: 80e9, label: 'GPU, 80 GB' },
];

const lg = Math.log2;

/** Esquema de bloques de J = I_{d_out} ⊗ X: d_out × d_out bloques de n × d_in, solo los diagonales no nulos. */
function KroneckerSketch({ dims, english }: { dims: Dims; english: boolean }) {
  const shown = Math.min(dims.dout, 5);
  const more = dims.dout > shown;
  const ratio = Math.min(2.2, Math.max(0.45, dims.n / dims.din));
  const bw = 34;
  const bh = r2(bw * ratio);
  const gap = 3;
  const W = shown * bw + (shown - 1) * gap;
  const H = r2(shown * bh + (shown - 1) * gap);
  const padL = 18;
  const padT = 18;
  return (
    <svg viewBox={`0 0 ${W + padL + 6} ${r2(H + padT + 6)}`} width="100%" style={{ maxWidth: 250, display: 'block', margin: '0 auto' }} role="img" aria-label={english ? 'Jacobian block structure: only diagonal blocks, copies of X, are nonzero' : 'Estructura por bloques del jacobiano: solo los bloques diagonales, copias de X, son no nulos'}>
      <text x={padL + W / 2} y={11} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
        {english ? (more ? `${dims.dout} blocks (${shown} shown)` : `${dims.dout} × ${dims.dout} blocks`) : (more ? `${dims.dout} bloques (se ven ${shown})` : `${dims.dout} × ${dims.dout} bloques`)}
      </text>
      {Array.from({ length: shown }, (_, i) =>
        Array.from({ length: shown }, (_, j) => {
          const x = r2(padL + j * (bw + gap));
          const y = r2(padT + i * (bh + gap));
          const diag = i === j;
          return (
            <g key={`${i}-${j}`}>
              <rect x={x} y={y} width={bw} height={bh} rx={2} fill={diag ? 'color-mix(in srgb, var(--viz-4) 55%, var(--surface))' : 'var(--surface)'} stroke={diag ? 'var(--viz-4)' : 'var(--line)'} strokeWidth={diag ? 1.3 : 0.8} strokeDasharray={more && (i === shown - 1 || j === shown - 1) && !diag ? '2 2' : undefined} />
              {diag && (
                <text x={r2(x + bw / 2)} y={r2(y + bh / 2 + 4)} textAnchor="middle" fontSize={11} fontStyle="italic" fontWeight={700} fill="var(--ink)">
                  X
                </text>
              )}
              {!diag && bh > 16 && (
                <text x={r2(x + bw / 2)} y={r2(y + bh / 2 + 3.5)} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">
                  0
                </text>
              )}
            </g>
          );
        }),
      )}
      <text x={10} y={r2(padT + H / 2)} textAnchor="middle" fontSize={10} fill="var(--ink-3)" transform={`rotate(-90 10 ${r2(padT + H / 2)})`}>
        {english ? 'rows: n·d_out' : 'filas: n·d_out'}
      </text>
    </svg>
  );
}

export default function JacobianSize({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const names = ['Toy', 'Exercise', 'GPT-2 MLP', '7B MLP'];
  const notes = [String.raw`With $n = 4$, $d_{\text{in}} = 3$ and $d_{\text{out}} = 2$, the Jacobian is an $8\times 6$ matrix that can be formed and inspected.`, String.raw`The numerical exercise dimensions: $\mat{X}$ is $512\times 1024$ and $\mat{W}$ is $1024\times 4096$.`, String.raw`The first GPT-2 small MLP layer ($768 \to 3072$) over one 1024-token sequence.`, String.raw`The up projection of a roughly 7-billion-parameter model ($4096 \to 11008$) over 4096 tokens.`];
  // exponentes en base 2 para que los deslizadores recorran órdenes de magnitud
  const [e, setE] = useState({ n: lg(DEFAULT.n), din: lg(DEFAULT.din), dout: lg(DEFAULT.dout) });
  const [dtype, setDtype] = useState<Dtype>('4');
  const [note, setNote] = useState(PRESETS[2].note);
  const dims: Dims = { n: Math.round(2 ** e.n), din: Math.round(2 ** e.din), dout: Math.round(2 ** e.dout) };
  const bpe = Number(dtype);
  const { n, din, dout } = dims;

  const rows = [
    { key: 'W', label: english ? 'Weights $\\mat{W}$' : 'Pesos $\\mat{W}$', entries: din * dout, color: 'var(--viz-1)' },
    { key: 'X', label: english ? 'Input $\\mat{X}$' : 'Entrada $\\mat{X}$', entries: n * din, color: 'var(--ink-3)' },
    { key: 'G', label: english ? 'Incoming gradient, $\\grad_{\\mat{Y}} L$' : 'Gradiente que llega, $\\grad_{\\mat{Y}} L$', entries: n * dout, color: 'var(--viz-5)' },
    { key: 'V', label: 'VJP: $\\grad_{\\mat{W}} L = \\mat{X}\\T\\grad_{\\mat{Y}} L$', entries: din * dout, color: 'var(--viz-3)' },
    { key: 'S', label: english ? 'Jacobian, nonzero entries only ($d_{\\text{out}}$ copies of $\\mat{X}$)' : 'Jacobiano, solo los no nulos ($d_{\\text{out}}$ copias de $\\mat{X}$)', entries: dout * n * din, color: 'var(--viz-4)' },
    { key: 'J', label: english ? 'Full Jacobian $\\partial\\operatorname{vec}\\mat{Y}/\\partial\\operatorname{vec}\\mat{W}$' : 'Jacobiano completo $\\partial\\operatorname{vec}\\mat{Y}/\\partial\\operatorname{vec}\\mat{W}$', entries: n * dout * din * dout, color: 'var(--viz-8)' },
  ];
  const Jbytes = n * dout * din * dout * bpe;
  const Wbytes = din * dout * bpe;
  const maxDec = Math.max(12, Math.ceil(Math.log10(Jbytes) / 3) * 3 + 0);
  const pct = (bytes: number) => r2(Math.max(0, Math.min(100, (Math.log10(Math.max(1, bytes)) / maxDec) * 100)));
  const ticks = Array.from({ length: maxDec / 3 + 1 }, (_, k) => k);

  const setDims = (d: Dims, msg: string) => {
    setE({ n: lg(d.n), din: lg(d.din), dout: lg(d.dout) });
    setNote(msg);
  };

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Choose an example or adjust dimensions. The axis is logarithmic: successive ticks differ by a factor of 1000.' : 'Elige un ejemplo o mueve las dimensiones. El eje es logarítmico: entre dos marcas hay un factor 1000.'}
      onReset={() => {
        setDims(DEFAULT, PRESETS[2].note);
        setDtype('4');
      }}
      controls={
        <>
          <ControlGroup title={english ? 'Examples' : 'Ejemplos'}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {PRESETS.map((p, i) => (
                <Button key={p.label} onClick={() => setDims(p.dims, p.note)} variant={p.dims.n === n && p.dims.din === din && p.dims.dout === dout ? 'primary' : 'default'}>
                  {english ? names[i] : p.label}
                </Button>
              ))}
            </div>
            <Segmented
              label={english ? 'Precision' : 'Precisión'}
              value={dtype}
              onChange={setDtype}
              options={[
                { value: '2', label: 'bf16 (2 B)' },
                { value: '4', label: 'float32 (4 B)' },
                { value: '8', label: 'float64 (8 B)' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title={english ? String.raw`Dimensions of $\mat{Y} = \mat{X}\mat{W}$` : String.raw`Dimensiones de $\mat{Y} = \mat{X}\mat{W}$`}>
            <Slider label={english ? '$n$ (batch rows, tokens)' : '$n$ (filas del lote, tokens)'} value={e.n} min={0} max={16} step={0.05} format={() => intFmt(n)} onChange={(v) => { setE({ ...e, n: v }); setNote(''); }} />
            <Slider label="$d_{\text{in}}$" value={e.din} min={1} max={14} step={0.05} format={() => intFmt(din)} onChange={(v) => { setE({ ...e, din: v }); setNote(''); }} />
            <Slider label="$d_{\text{out}}$" value={e.dout} min={1} max={15} step={0.05} format={() => intFmt(dout)} onChange={(v) => { setE({ ...e, dout: v }); setNote(''); }} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Full Jacobian' : 'Jacobiano completo'} value={fmtBytes(Jbytes)} color="var(--viz-8)" emphasis />
          <Readout label={english ? String.raw`VJP, same as $\mat{W}$` : String.raw`VJP, igual que $\mat{W}$`} value={fmtBytes(Wbytes)} color="var(--viz-3)" />
          <Readout label={english ? String.raw`Jacobian / weights $= n\,d_{\text{out}}$` : String.raw`Jacobiano / pesos $= n\,d_{\text{out}}$`} value={`${intFmt(n * dout)} ×`} />
          <Readout label={english ? String.raw`Jacobian zeros $= 1 - 1/d_{\text{out}}$` : String.raw`Ceros del jacobiano $= 1 - 1/d_{\text{out}}$`} value={`${(100 * (1 - 1 / dout)).toFixed(dout > 1000 ? 3 : dout > 10 ? 2 : 1)} %`} />
          <Readout label={english ? 'Reading alone at 3 TB/s' : 'Solo leerlo a 3 TB/s'} value={english ? fmtTime(Jbytes / 3e12).replace('días', 'days') : fmtTime(Jbytes / 3e12)} />
        </>
      }
    >
      <div style={{ padding: '0.25rem 0.25rem 0' }}>
        {note && (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.6rem' }}>
            <RichText text={english ? notes[PRESETS.findIndex((p) => p.note === note)] ?? note : note} />
          </div>
        )}
        <div style={{ position: 'relative', paddingBottom: '1.6rem' }}>
          {/* líneas de referencia y marcas, detrás de las barras */}
          <div aria-hidden="true" style={{ position: 'absolute', inset: '0 0 1.6rem 0', pointerEvents: 'none' }}>
            {ticks.map((k) => (
              <div key={k} style={{ position: 'absolute', left: `${pct(10 ** (3 * k))}%`, top: 0, bottom: 0, borderLeft: '1px solid var(--viz-grid)' }} />
            ))}
            {REFS.map((r) => (
              <div key={r.label} style={{ position: 'absolute', left: `${pct(r.bytes)}%`, top: 0, bottom: 0, borderLeft: '1.5px dashed var(--ink-3)' }} />
            ))}
          </div>
          <div style={{ position: 'relative', display: 'grid', gap: '0.55rem' }}>
            {rows.map((row) => {
              const bytes = row.entries * bpe;
              return (
                <div key={row.key} style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 2 }}>
                    <span style={{ minWidth: 0, background: 'var(--viz-surface)', paddingRight: 4 }}>
                      <RichText text={row.label} />
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: row.key === 'J' || row.key === 'V' ? 700 : 500, color: 'var(--ink)', whiteSpace: 'nowrap', background: 'var(--viz-surface)', paddingLeft: 4 }}>{fmtBytes(bytes)}</span>
                  </div>
                  <div style={{ height: 12, borderRadius: 3, background: 'color-mix(in srgb, var(--ink-3) 10%, transparent)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct(bytes)}%`, height: '100%', background: row.color, borderRadius: 3, transition: 'width var(--dur-2) var(--ease-out)' } as CSSProperties} />
                  </div>
                </div>
              );
            })}
          </div>
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '1.5rem', fontSize: 10.5, color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
            {ticks.map((k) => (
              <span key={k} style={{ position: 'absolute', left: `${pct(10 ** (3 * k))}%`, transform: k === 0 ? 'none' : k === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)', top: 4, whiteSpace: 'nowrap' }}>
                {UNIT_TICKS[k]}
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '0.15rem 0 0.75rem' }}>
          <span>{english ? 'Dashed lines:' : 'Líneas discontinuas:'}</span>
          {REFS.map((r) => (
            <span key={r.label}>{english && r.bytes === 16e9 ? 'laptop, 16 GB' : r.label}</span>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.75rem 1.25rem', alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: '0.75rem' }}>
          <div style={{ minWidth: 0 }}>
            <KroneckerSketch dims={dims} english={english} />
          </div>
          <div style={{ minWidth: 0, fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
            <div style={{ textAlign: 'center', marginBottom: '0.4rem', overflowX: 'auto' }}>
              <Tex>{`\\operatorname{vec}\\mat{Y} = (\\mat{I}_{${dout}} \\otimes \\mat{X})\\operatorname{vec}\\mat{W}`}</Tex>
            </div>
            <RichText text={english ? `The Jacobian has ${intFmt(n * dout)} rows and ${intFmt(din * dout)} columns. Almost all are zero; the nonzeros are ${intFmt(dout)} copies of $\\mat{X}$. The VJP uses the information without copying it.` : `El jacobiano tiene $${intFmt(n * dout)}$ filas y $${intFmt(din * dout)}$ columnas. Casi todo son ceros, y lo que no es cero son $${intFmt(dout)}$ copias de $\\mat{X}$: toda su información cabe en $\\mat{X}$. El VJP la usa sin copiarla.`} />
          </div>
        </div>
        <div style={{ marginTop: '0.6rem' }}>
          {Jbytes > 80e9 ? (
            <Callout tone="warn">
              <RichText text={english ? `The full Jacobian occupies ${fmtBytes(Jbytes)}, ${intFmt(n * dout)} times the weights. The VJP occupies ${fmtBytes(Wbytes)}.` : `El jacobiano completo ocupa ${fmtBytes(Jbytes)}, ${intFmt(n * dout)} veces lo que ocupan los pesos. El VJP, ${fmtBytes(Wbytes)}.`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? `The Jacobian still fits (${fmtBytes(Jbytes)}), but is already $n\\,d_{\\text{out}} = ${intFmt(n * dout)}$ times larger than $\\mat{W}$. Try the larger examples.` : `Aquí el jacobiano todavía cabe (${fmtBytes(Jbytes)}), pero ya es $n\\,d_{\\text{out}} = ${intFmt(n * dout)}$ veces mayor que $\\mat{W}$. Prueba los ejemplos grandes.`} />
            </Callout>
          )}
        </div>
      </div>
    </Widget>
  );
}
