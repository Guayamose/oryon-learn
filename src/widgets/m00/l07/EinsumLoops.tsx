import type { Locale } from '@/lib/i18n';
import { english, translateError } from './translations';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, ControlGroup, Readout, Callout, RichText, Player, useStepper, Button } from '@/widgets/kit';
import { parseEinsum, canonical, KNOWN, OPN, operandValues, prod, unravel, ravel, r2, minus, fmtInt, shapeStr, useElementWidth, inputStyle, labelStyle, clampN, borderColorOf } from './lib';

/*
  Interactivo 1 de m00-l07: einsum como bucles anidados.
  La cadena se traduce literalmente a bucles: una variable por letra, las libres por fuera (en el orden de la salida)
  y las sumadas por dentro. Cada paso de la animación es una iteración del bucle más interno: se iluminan los
  elementos que se multiplican y la celda de R que acumula el producto.
*/

const FREE = 'var(--viz-1)';
const SUMMED = 'var(--viz-2)';
const READ = 'var(--viz-4)';
const OUT = 'var(--viz-5)';
const mono = 'var(--font-mono)';
const MAX_ITERS = 600;
const MAX_SIZE = 4;

const PRESETS: { value: string; label: string; spec: string }[] = [
  // etiquetas cortas: la cadena completa ya se ve en el campo de texto y el desplegable es estrecho
  { value: 'bmm', label: 'Producto por lotes', spec: 'bij,bjk->bik' },
  { value: 'mm', label: 'Producto de matrices', spec: 'ij,jk->ik' },
  { value: 'tr', label: 'Traza: ii->', spec: 'ii->' },
  { value: 'diag', label: 'Diagonal: ii->i', spec: 'ii->i' },
  { value: 'T', label: 'Traspuesta: ij->ji', spec: 'ij->ji' },
  { value: 'outer', label: 'Producto exterior', spec: 'i,j->ij' },
  { value: 'bil', label: 'Forma bilineal', spec: 'i,ij,j->' },
  { value: 'sum', label: 'Suma total: ij->', spec: 'ij->' },
  { value: 'imp', label: 'Implícito: ij,jk', spec: 'ij,jk' },
  { value: 'impT', label: 'Implícito: ba', spec: 'ba' },
  { value: 'swap', label: 'Salida invertida', spec: 'ij,jk->ki' },
];
const DEFAULT_SPEC = PRESETS[0].spec;
const DEFAULT_SIZES: Record<string, number> = { b: 2, i: 2, j: 3, k: 2 };

/** Una matriz o tensor pequeño dibujado como rejilla (el primer eje de un tensor de orden 3 se reparte en teselas). */
function TensorView({
  locale,
  name,
  letters,
  shape,
  text,
  strong,
  soft,
  strongColor,
  cs,
  roleOf,
  values,
}: {
  locale: Locale;
  name: string;
  letters: string;
  shape: number[];
  text: (flat: number) => string;
  strong: Set<number>;
  soft: Set<number>;
  strongColor: string;
  cs: number;
  roleOf: (c: string) => string;
  values?: (flat: number) => 'final' | 'partial' | 'empty';
}) {
  const nd = shape.length;
  // ejes iniciales (hasta dos) repartidos en teselas: una fila de teselas por el eje 0 si hay cuatro ejes
  const lead = nd > 2 ? shape.slice(0, nd - 2) : [];
  const tiles = prod(lead);
  const tileCols = nd === 4 ? shape[1] : tiles;
  const tileRows = nd === 4 ? shape[0] : 1;
  const rows = nd >= 2 ? shape[nd - 2] : 1;
  const cols = nd >= 1 ? shape[nd - 1] : 1;
  const tgap = 12;
  const tileLabelH = nd >= 3 ? 15 : 0;
  const tileH = tileLabelH + rows * cs;
  const w = tileCols * cols * cs + (tileCols - 1) * tgap;
  const h = tileRows * tileH + (tileRows - 1) * 8;
  const fs = cs >= 24 ? 12 : cs >= 20 ? 11 : 10;
  const tileX = (t: number) => r2((t % tileCols) * (cols * cs + tgap));
  const tileY = (t: number) => r2(Math.floor(t / tileCols) * (tileH + 8));
  const cells: ReactNode[] = [];
  for (let t = 0; t < tiles; t++)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const flat = (t * rows + r) * cols + c;
        const x = r2(tileX(t) + c * cs);
        const y = r2(tileY(t) + tileLabelH + r * cs);
        const isStrong = strong.has(flat);
        const isSoft = soft.has(flat);
        const st = values ? values(flat) : 'final';
        const fill = isStrong ? `color-mix(in srgb, ${strongColor} 42%, var(--viz-surface))` : isSoft ? `color-mix(in srgb, ${strongColor} 15%, var(--viz-surface))` : 'var(--surface-2)';
        cells.push(
          <g key={flat}>
            <rect x={r2(x + 1)} y={r2(y + 1)} width={r2(cs - 2)} height={r2(cs - 2)} rx={3} fill={fill} stroke={isStrong ? 'var(--ink)' : isSoft ? strongColor : 'var(--line)'} strokeWidth={isStrong ? 2 : 1} />
            {st !== 'empty' && (
              <text x={r2(x + cs / 2)} y={r2(y + cs / 2 + fs * 0.36)} textAnchor="middle" fontSize={fs} fontFamily={mono} fill={st === 'partial' ? 'var(--ink-2)' : 'var(--ink)'} fontWeight={isStrong ? 700 : 450} fontStyle={st === 'partial' ? 'italic' : undefined}>
                {text(flat)}
              </text>
            )}
          </g>,
        );
      }
  const rowL = nd >= 2 ? letters[nd - 2] : '';
  const colL = nd >= 1 ? letters[nd - 1] : '';
  const tileLabel = (t: number) => {
    const ix = unravel(t, lead);
    return ix.map((v, k) => `${letters[k]}=${v}`).join(' ');
  };
  const L = (c: string) => <span style={{ color: roleOf(c), fontWeight: 700 }}>{c}</span>;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginBottom: 3, whiteSpace: 'nowrap' }}>
        <b style={{ color: 'var(--ink)', fontFamily: mono }}>{name}</b>
        <span style={{ fontFamily: mono }}>
          {' '}
          [{letters.split('').map((c, k) => (
            <span key={k}>
              {k > 0 && ', '}
              {L(c)}
            </span>
          ))}
          ]
        </span>{' '}
        <span style={{ color: 'var(--ink-3)' }}>{shapeStr(shape)}</span>
      </div>
      <svg width={r2(w)} height={r2(h)} role="img" aria-label={`${name}, ${locale === "en" ? "shape" : "forma"} ${shapeStr(shape)}`} style={{ display: 'block', overflow: 'visible' }}>
        {nd >= 3 &&
          Array.from({ length: tiles }, (_, t) => (
            <text key={t} x={r2(tileX(t) + (cols * cs) / 2)} y={r2(tileY(t) + 10)} textAnchor="middle" fontSize={10} fontFamily={mono} fill="var(--ink-3)">
              {tileLabel(t)}
            </text>
          ))}
        {cells}
      </svg>
      <div style={{ fontSize: '0.68rem', color: 'var(--ink-3)', marginTop: 2, whiteSpace: 'nowrap' }}>
        {nd === 0 ? (locale === 'en' ? 'scalar' : 'escalar') : nd === 1 ? <>{locale === 'en' ? 'axis' : 'eje'} {L(colL)}</> : <>{locale === 'en' ? 'rows' : 'filas'} {L(rowL)} · {locale === 'en' ? 'columns' : 'columnas'} {L(colL)}</>}
      </div>
    </div>
  );
}

export default function EinsumLoops({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [spec, setSpec] = useState(DEFAULT_SPEC);
  const [preset, setPreset] = useState('bmm');
  const [sizes, setSizes] = useState<Record<string, number>>(DEFAULT_SIZES);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);

  const p = useMemo(() => parseEinsum(spec), [spec]);
  const sz = (c: string) => sizes[c] ?? 2;

  const model = useMemo(() => {
    if (!p.ok) return null;
    const loop = [...p.free, ...p.summed];
    const loopSizes = loop.map(sz);
    const total = prod(loopSizes);
    if (total > MAX_ITERS) return { tooBig: true as const, total };
    const shapes = p.terms.map((t) => t.split('').map(sz));
    const vals = shapes.map((s, k) => operandValues(s, k + 1));
    const outShape = p.free.map(sz);
    const outN = prod(outShape);
    const final = new Array(outN).fill(0);
    const pos = (term: string, env: Record<string, number>) => term.split('').map((c) => env[c]);
    const iter = (step: number) => {
      const v = unravel(step, loopSizes);
      const env: Record<string, number> = {};
      loop.forEach((c, k) => (env[c] = v[k]));
      return env;
    };
    for (let s = 0; s < total; s++) {
      const env = iter(s);
      let prodv = 1;
      p.terms.forEach((t, k) => (prodv *= vals[k][ravel(pos(t, env), shapes[k])]));
      final[ravel(pos(p.out, env), outShape)] += prodv;
    }
    return { tooBig: false as const, loop, loopSizes, total, shapes, vals, outShape, outN, final, iter, pos };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, sizes]);

  const total = model && !model.tooBig ? model.total : 1;
  const stepper = useStepper(total, { interval: 750 });
  const step = Math.min(stepper.step, total - 1);

  const changeSpec = (s: string, pr = 'custom') => {
    setSpec(s);
    setPreset(pr);
    stepper.reset();
  };

  const roleOf = (c: string) => (p.ok && p.out.includes(c) ? FREE : SUMMED);

  /* ---------- estado de la iteración actual ---------- */
  let view: null | {
    env: Record<string, number>;
    prevEnv: Record<string, number> | null;
    reads: number[];
    outFlat: number;
    partial: number;
    done: boolean;
    factors: number[];
  } = null;
  if (p.ok && model && !model.tooBig) {
    const env = model.iter(step);
    const prevEnv = step > 0 ? model.iter(step - 1) : null;
    const reads = p.terms.map((t, k) => ravel(model.pos(t, env), model.shapes[k]));
    const outFlat = ravel(model.pos(p.out, env), model.outShape);
    // suma parcial: iteraciones de esta misma celda hasta la actual (las sumadas son el bucle interno)
    const inner = prod(p.summed.map(sz));
    const first = step - (step % inner);
    let partial = 0;
    for (let s = first; s <= step; s++) {
      const e = model.iter(s);
      let v = 1;
      p.terms.forEach((t, k) => (v *= model.vals[k][ravel(model.pos(t, e), model.shapes[k])]));
      partial += v;
    }
    const factors = p.terms.map((_, k) => model.vals[k][reads[k]]);
    view = { env, prevEnv, reads, outFlat, partial, factors, done: step % inner === inner - 1 };
  }

  /* ---------- geometría ---------- */
  const tensorsW = W >= 620 ? Math.floor(W * 0.52) : W;
  const tilesAcross = (s: number[]) => (s.length === 4 ? s[1] : s.length === 3 ? s[0] : 1);
  const maxCols = model && !model.tooBig ? Math.max(...[...model.shapes, model.outShape].map((s) => (s.length === 0 ? 1 : tilesAcross(s) * s[s.length - 1] + (tilesAcross(s) - 1) * 0.5))) : 4;
  const cs = clampN(Math.floor((tensorsW - 12) / Math.max(maxCols, 1)), 16, 28);

  /* ---------- código generado ---------- */
  const IND = W < 480 || (p.ok && p.letters.length >= 4) ? '  ' : '    ';
  const codeLines: { text: ReactNode; badge?: string; changed?: boolean; active?: boolean; key: string }[] = [];
  if (p.ok && model && !model.tooBig && view) {
    const colored = (c: string) => (
      <span style={{ color: roleOf(c), fontWeight: 700 }}>{c}</span>
    );
    const idxList = (term: string) => term.split('').map((c, k) => (
      <span key={k}>
        {k > 0 && ', '}
        {colored(c)}
      </span>
    ));
    codeLines.push({ key: 'init', text: p.out.length ? <>R = np.zeros({shapeStr(model.outShape)})</> : <>R = 0</> });
    model.loop.forEach((c, d) => {
      const changed = !view!.prevEnv || view!.prevEnv[c] !== view!.env[c];
      codeLines.push({
        key: `for${c}`,
        text: (
          <>
            {IND.repeat(d)}for {colored(c)} in range({sz(c)}):
          </>
        ),
        badge: `${c} = ${view!.env[c]}`,
        changed,
      });
    });
    const ind = IND.repeat(model.loop.length);
    codeLines.push({
      key: 'body',
      active: true,
      text: (
        <>
          {ind}R{p.out.length ? <>[{idxList(p.out)}]</> : null} +={' '}
          {p.terms.map((t, k) => (
            <span key={k}>
              {k > 0 && ' * '}
              {OPN[k]}[{idxList(t)}]
            </span>
          ))}
        </>
      ),
    });
  }

  /* ---------- texto del paso ---------- */
  let stepText = '';
  if (p.ok && model && !model.tooBig && view) {
    const idxS = (term: string) => term.split('').map((c) => view!.env[c]).join(', ');
    const lhs = p.out.length ? `R[${idxS(p.out)}]` : 'R';
    const rhs = p.terms.map((t, k) => `${OPN[k]}[${idxS(t)}]`).join(' · ');
    const nums = view.factors.map((v) => (v < 0 ? `(${minus(v)})` : String(v))).join(' · ');
    const pr = view.factors.reduce((a, b) => a * b, 1);
    const brk = W < 560 ? '\n' : ' ';
    stepText = `${lhs} += ${rhs}${brk}= ${nums}${p.terms.length > 1 ? ` = ${minus(pr)}` : ''}${W < 560 ? '\n' : '   '}→ ${lhs} = ${minus(view.partial)}`;
  }

  /* ---------- lecturas ---------- */
  const known = p.ok ? KNOWN[canonical(p.terms, p.out)] : undefined;
  const iters = model && !model.tooBig ? model.total : model?.total ?? 0;
  const mults = p.ok ? iters * Math.max(0, p.terms.length - 1) : 0;

  const toggleLetter = (c: string) => {
    if (!p.ok) return;
    const out = p.out.includes(c) ? p.out.replace(c, '') : p.out + c;
    changeSpec(`${p.terms.join(',')}->${out}`);
  };
  const setSize = (c: string, v: number) => {
    setSizes((s) => ({ ...s, [c]: clampN(v, 1, MAX_SIZE) }));
    stepper.reset();
  };

  const chipBtn: CSSProperties = { border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)', borderRadius: 6, width: 22, height: 22, lineHeight: '18px', padding: 0, fontSize: 14, cursor: 'pointer' };

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Escribe una cadena o elige un ejemplo y pulsa reproducir. Pulsa una letra para pasarla de libre a sumada (o al revés) y cambia los tamaños con − y +.")}
      onReset={() => {
        changeSpec(DEFAULT_SPEC, 'bmm');
        setSizes(DEFAULT_SIZES);
      }}
      controls={
        <>
          <ControlGroup title={tr("Ejemplos")}>
            <Select
              label={tr("Cadena")}
              value={preset}
              onChange={(v) => {
                const pr = PRESETS.find((x) => x.value === v);
                if (pr) changeSpec(pr.spec, v);
                else setPreset(v);
              }}
              options={[...PRESETS.map((x) => ({ value: x.value, label: tr(x.label) })), { value: 'custom', label: tr("Personalizada") }]}
            />
          </ControlGroup>
          <ControlGroup title={tr("Salida")}>
            <Button onClick={() => p.ok && p.out.length > 1 && changeSpec(`${p.terms.join(',')}->${p.out.split('').reverse().join('')}`)} disabled={!p.ok || p.out.length < 2}>
              {""}{tr("Invertir el orden de la salida")}{"\n            "}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Cadena explícita")} value={p.ok ? p.explicitStr : '·'} />
          <Readout label={tr("Forma de R")} value={p.ok ? shapeStr(p.free.map(sz)) : '·'} emphasis />
          <Readout label={tr("Libres (salida)")} value={p.ok ? p.free.join(', ') || tr("ninguno") : '·'} color={FREE} />
          <Readout label={tr("Sumados")} value={p.ok ? p.summed.join(', ') || tr("ninguno") : '·'} color={SUMMED} />
          <Readout label={tr("Iteraciones")} value={p.ok ? `${p.letters.map(sz).join('·')} = ${fmtInt(iters)}` : '·'} />
          <Readout label={tr("Multiplicaciones")} value={p.ok ? fmtInt(mults) : '·'} />
          {p.ok && p.implicit && (
            <Callout tone="warn">
              <RichText text={en ? `Implicit mode: the output is \`${p.out || '(scalar)'}\`, the letters appearing once **in alphabetical order**.` : `Modo implícito: la salida es \`${p.out || '(escalar)'}\`, las letras que aparecen una sola vez **en orden alfabético**.`} />
            </Callout>
          )}
          {p.ok && known && (
            <Callout tone="info">
              <RichText text={`${en ? 'Equivalent to' : 'Equivale a'} ${tr(known)}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <label htmlFor="einsum-loops-spec" style={labelStyle}>
          {""}{tr("Cadena de")}{" "}<code>np.einsum</code>
        </label>
        <input
          id="einsum-loops-spec"
          style={{ ...inputStyle, ...borderColorOf(p.ok ? 'var(--line-strong)' : 'var(--status-critical)') }}
          value={spec}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => changeSpec(e.target.value)}
        />

        {p.ok ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', margin: '0.55rem 0 0.4rem' }} aria-label={tr("Letras de la cadena")}>
            {p.letters.map((c) => {
              const free = p.out.includes(c);
              return (
                <div key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.18rem 0.35rem 0.18rem 0.25rem', borderRadius: 999, border: `1.5px solid ${free ? FREE : SUMMED}`, background: `color-mix(in srgb, ${free ? FREE : SUMMED} 10%, var(--viz-surface))` }}>
                  <button
                    type="button"
                    onClick={() => toggleLetter(c)}
                    title={free ? tr("Pulsa para sumar esta letra") : tr("Pulsa para dejarla libre en la salida")}
                    style={{ border: 0, background: 'transparent', color: 'var(--ink)', cursor: 'pointer', fontSize: '0.8rem', padding: '0 0.15rem', display: 'inline-flex', gap: '0.3rem', alignItems: 'baseline' }}
                  >
                    <b style={{ fontFamily: mono, fontSize: '0.95rem', color: free ? FREE : SUMMED }}>{c}</b>
                    <span style={{ color: 'var(--ink-2)' }}>{free ? tr("libre") : tr("sumada")}</span>
                  </button>
                  <button type="button" style={chipBtn} onClick={() => setSize(c, sz(c) - 1)} disabled={sz(c) <= 1} aria-label={`${en ? "Reduce size of" : "Reducir el tamaño de"} ${c}`}>
                    −
                  </button>
                  <span style={{ fontFamily: mono, fontSize: '0.8rem', minWidth: '0.7rem', textAlign: 'center' }}>{sz(c)}</span>
                  <button type="button" style={chipBtn} onClick={() => setSize(c, sz(c) + 1)} disabled={sz(c) >= MAX_SIZE} aria-label={`${en ? "Increase size of" : "Aumentar el tamaño de"} ${c}`}>
                    +
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ margin: '0.6rem 0' }}>
            <Callout tone="warn">
              <RichText text={en ? translateError(p.msg) : p.msg} />
            </Callout>
          </div>
        )}

        {p.ok && model?.tooBig && (
          <Callout tone="warn">
            <RichText text={en ? `${fmtInt(model.total)} iterations: too many to animate one by one. Reduce a size (the maximum is ${MAX_ITERS}).` : `Son ${fmtInt(model.total)} iteraciones: demasiadas para animarlas una a una. Reduce algún tamaño (el máximo es ${MAX_ITERS}).`} />
          </Callout>
        )}

        {p.ok && model && !model.tooBig && view && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: W >= 620 ? 'minmax(0, 0.92fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
              <pre
                aria-label={tr("Bucles equivalentes")}
                style={{ margin: 0, padding: '0.55rem 0.4rem', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-md)', fontFamily: mono, fontSize: W < 420 ? '0.68rem' : '0.8rem', lineHeight: 1.65, overflowX: 'auto', minWidth: 0 }}
              >
                {codeLines.map((l) => (
                  <div
                    key={l.key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      padding: '0 0.35rem',
                      borderRadius: 4,
                      background: l.active ? `color-mix(in srgb, ${OUT} 16%, transparent)` : l.changed ? `color-mix(in srgb, ${READ} 14%, transparent)` : undefined,
                    }}
                  >
                    <span style={{ whiteSpace: 'pre' }}>{l.text}</span>
                    {l.badge && (
                      <span style={{ color: l.changed ? 'var(--ink)' : 'var(--ink-3)', fontWeight: l.changed ? 700 : 400, whiteSpace: 'nowrap' }}>
                        {l.badge}
                      </span>
                    )}
                  </div>
                ))}
              </pre>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem 1.1rem', alignItems: 'flex-start', minWidth: 0 }}>
                {p.terms.map((t, k) => {
                  const soft = new Set<number>();
                  // celdas que contribuyen a la celda actual de R: coinciden en las letras libres
                  const shp = model.shapes[k];
                  for (let f = 0; f < prod(shp); f++) {
                    const ix = unravel(f, shp);
                    let ok = true;
                    const seen: Record<string, number> = {};
                    t.split('').forEach((c, a) => {
                      if (c in seen && seen[c] !== ix[a]) ok = false;
                      seen[c] = ix[a];
                      if (p.out.includes(c) && view!.env[c] !== ix[a]) ok = false;
                    });
                    if (ok) soft.add(f);
                  }
                  return (
                    <TensorView locale={locale}
                      key={k}
                      name={OPN[k]}
                      letters={t}
                      shape={shp}
                      text={(f) => minus(model.vals[k][f])}
                      strong={new Set([view!.reads[k]])}
                      soft={soft}
                      strongColor={READ}
                      cs={cs}
                      roleOf={roleOf}
                    />
                  );
                })}
                <TensorView locale={locale}
                  name="R"
                  letters={p.out}
                  shape={model.outShape}
                  text={(f) => minus(f === view!.outFlat ? view!.partial : model.final[f])}
                  values={(f) => (f < view!.outFlat || (f === view!.outFlat && view!.done) ? 'final' : f === view!.outFlat ? 'partial' : 'empty')}
                  strong={new Set([view.outFlat])}
                  soft={new Set()}
                  strongColor={OUT}
                  cs={cs}
                  roleOf={roleOf}
                />
              </div>
            </div>
            <div style={{ fontFamily: mono, fontSize: W < 420 ? '0.72rem' : '0.8rem', textAlign: 'center', padding: '0.6rem 0 0.3rem', color: 'var(--ink-2)', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>{stepText}</div>
            <Player locale={locale} stepper={stepper} label={(s) => `${en ? "iteration" : "iteración"} ${s + 1} ${en ? "of" : "de"} ${fmtInt(total)}`} />
          </>
        )}
      </div>
    </Widget>
  );
}
