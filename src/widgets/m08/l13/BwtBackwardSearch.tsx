import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Segmented, Toggle, Readout, Legend, Player, useStepper, RichText, LiveTex, ControlGroup, useWidth, useNarrow } from '@/widgets/kit';
import { alphabetOf, backwardSearch, bwtOf, cTable, lf, prepText, px, suffixArray, SENT, type BackStep } from './lib';

/*
  Interactivo 3 de m08-l13: búsqueda hacia atrás en el FM-index.
  Pregunta: ¿cómo se cuentan las apariciones de un patrón sin mirar el texto?
  Se dibuja la matriz de rotaciones ordenadas (columna F, centro atenuado y columna L = BWT) y, a su derecha, la
  columna F de destino. El patrón se procesa de derecha a izquierda: en cada paso se cuentan las apariciones de c en
  L por encima de sp y de ep (rank) y el intervalo salta a [C[c] + rank_c(sp), C[c] + rank_c(ep)); las líneas son la
  función LF de las filas que sobreviven. Con «Ocultar lo que no se guarda» desaparece todo salvo L, C y el muestreo:
  la búsqueda funciona igual. Al final se localizan las posiciones caminando con LF hasta una fila muestreada.
*/

const PRESETS: Record<string, { t: string; p: string; label: string }> = {
  abra: { t: 'abracadabra', p: 'abra', label: 'abracadabra · abra' },
  ana: { t: 'banana', p: 'ana', label: 'banana · ana' },
  ssi: { t: 'mississippi', p: 'ssi', label: 'mississippi · ssi' },
  sip: { t: 'mississippi', p: 'sip', label: 'mississippi · sip' },
  nab: { t: 'banana', p: 'nab', label: 'banana · nab (no aparece)' },
  custom: { t: '', p: '', label: 'Texto y patrón propios' },
};
const MAXT = 14;
const MAXP = 6;
/** Quita el centinela y los caracteres especiales de TeX: los caracteres del patrón aparecen dentro de fórmulas. */
const clean = (s: string, max: number) => s.replace(/[$\\{}%#&^_~`*]/g, '').slice(0, max);

type Kind = 'start' | 'count' | 'jump' | 'end';
interface Frame {
  kind: Kind;
  step: BackStep | null;
  sp: number;
  ep: number;
  /** cuántos caracteres del final del patrón están ya procesados */
  done: number;
}

function framesFor(steps: BackStep[], n: number, m: number): Frame[] {
  const out: Frame[] = [{ kind: 'start', step: null, sp: 0, ep: n, done: 0 }];
  steps.forEach((s, k) => {
    out.push({ kind: 'count', step: s, sp: s.sp, ep: s.ep, done: k });
    out.push({ kind: 'jump', step: s, sp: s.nsp, ep: s.nep, done: k + 1 });
  });
  const last = out[out.length - 1];
  out.push({ kind: 'end', step: null, sp: last.sp, ep: last.ep, done: m === 0 ? 0 : last.done });
  return out;
}

export default function BwtBackwardSearch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('abra');
  const [rawT, setRawT] = useState(PRESETS.abra.t);
  const [rawP, setRawP] = useState(PRESETS.abra.p);
  const [hide, setHide] = useState(false);
  const [s, setS] = useState<'1' | '2' | '4' | '8'>('4');
  const [wrapRef, w] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const t = useMemo(() => prepText(rawT, MAXT), [rawT]);
  const P = clean(rawP, MAXP);
  const n = t.length;
  const sa = useMemo(() => suffixArray(t), [t]);
  const L = useMemo(() => bwtOf(t, sa), [t, sa]);
  const C = useMemo(() => cTable(t), [t]);
  const alpha = useMemo(() => alphabetOf(t), [t]);
  const steps = useMemo(() => backwardSearch(L, C, P), [L, C, P]);
  const frames = useMemo(() => framesFor(steps, n, P.length), [steps, n, P.length]);
  const stepper = useStepper(frames.length, { interval: 1600 });
  const fr = frames[Math.min(stepper.step, frames.length - 1)];
  const sampleRate = Number(s);

  const choose = (k: string) => {
    setPreset(k);
    if (k !== 'custom') {
      setRawT(PRESETS[k].t);
      setRawP(PRESETS[k].p);
    }
    stepper.reset();
  };
  // estado inicial: el salto con LF del segundo carácter (la «r» de «abra»), con sus flechas
  const START = 4;
  useEffect(() => {
    stepper.setStep(START);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- geometría ----------
  const cw = Math.max(12, Math.min(narrow ? 20 : 26, (w - (narrow ? 150 : 260)) / (n + 2)));
  const rowH = narrow ? 19 : 25;
  const colR = narrow ? 18 : 28;
  const colSA = narrow ? 22 : 34;
  const gapLines = narrow ? 34 : 110;
  const top = 34;
  const xR = 2;
  const xSA = xR + colR + 4;
  const xF = xSA + colSA + 6;
  const xMid = xF + cw + 4;
  const nMid = Math.max(0, n - 2); // columnas del centro de cada rotación (ninguna si el texto está vacío)
  const xL = xMid + nMid * cw + 4;
  const xF2 = xL + cw + gapLines;
  const xR2 = xF2 + cw + 6;
  const totalW = Math.min(w, xR2 + colR + 2);
  const H = top + n * rowH + 8;
  const fs = narrow ? 11 : 14;
  const rowY = (r: number) => px(top + r * rowH);

  const rotation = (r: number) => {
    const i = sa[r];
    return t.slice(i) + t.slice(0, i);
  };

  const st = fr.step;
  const c = st ? st.c : null;
  const showCount = fr.kind === 'count' || fr.kind === 'jump';
  const oldSp = st ? st.sp : 0;
  const oldEp = st ? st.ep : n;
  const survivors = st && st.nsp < st.nep ? Array.from({ length: st.ep - st.sp }, (_, k) => st.sp + k).filter((r) => L[r] === st.c) : [];

  // localizar: camina con LF hasta una fila muestreada
  const located = useMemo(() => {
    if (fr.kind !== 'end' || fr.sp >= fr.ep) return [];
    const out: { row: number; pos: number; steps: number }[] = [];
    for (let r0 = fr.sp; r0 < fr.ep; r0++) {
      let r = r0;
      let k = 0;
      while (sa[r] % sampleRate !== 0) {
        r = lf(L, C, r);
        k++;
      }
      out.push({ row: r0, pos: sa[r] + k, steps: k });
    }
    return out;
  }, [fr, sa, sampleRate, L, C]);

  const found = fr.sp < fr.ep;
  const msg = (() => {
    if (fr.kind === 'start') return en ? `Empty pattern: the interval is $[sp, ep) = [0, ${n})$, all rows. The index stores only column $L$ (the BWT), table $C$ and a sample of the suffix array. We will read «${P}» from right to left.` : `Patrón vacío: el intervalo es $[sp, ep) = [0, ${n})$, todas las filas. Lo único que guarda el índice es la columna $L$ (la BWT), la tabla $C$ y una muestra del array de sufijos. Vamos a leer «${P}» de derecha a izquierda.`;
    if (fr.kind === 'count' && st) {
      const suf = P.slice(st.i + 1);
      return en ? `Rows $[${st.sp}, ${st.ep})$ begin with «${suf || 'ε'}». To prepend «${st.c}», look in $L$ for interval rows preceded by «${st.c}» (in the text, $L$ is the character before each suffix). Count: $\\mathrm{rank}_{\\texttt{${st.c}}}(L, ${st.sp}) = ${st.rsp}$ occurrences above $sp$ and $\\mathrm{rank}_{\\texttt{${st.c}}}(L, ${st.ep}) = ${st.rep}$ above $ep$.` : `Las filas $[${st.sp}, ${st.ep})$ empiezan por «${suf || 'ε'}». Para anteponer «${st.c}», miramos en $L$ qué filas del intervalo van precedidas de «${st.c}» (en el texto, $L$ es el carácter anterior a cada sufijo). Contamos: $\\mathrm{rank}_{\\texttt{${st.c}}}(L, ${st.sp}) = ${st.rsp}$ apariciones por encima de $sp$ y $\\mathrm{rank}_{\\texttt{${st.c}}}(L, ${st.ep}) = ${st.rep}$ por encima de $ep$.`;
    }
    if (fr.kind === 'jump' && st) {
      if (st.nsp >= st.nep) return en ? `No interval row is preceded by «${st.c}»: $sp = ep = ${st.nsp}$ and the pattern is absent. This was determined without reading the text, using two rank queries.` : `Ninguna fila del intervalo va precedida de «${st.c}»: $sp = ep = ${st.nsp}$ y el patrón no aparece. Se ha sabido sin leer el texto, con dos consultas de rank.`;
      return en ? `The $k$th «${st.c}» in $L$ is the $k$th «${st.c}» in $F$ (LF mapping). Surviving rows jump to $[C[\\texttt{${st.c}}] + ${st.rsp}, C[\\texttt{${st.c}}] + ${st.rep}) = [${st.nsp}, ${st.nep})$: those beginning with «${P.slice(st.i)}».` : `La $k$-ésima «${st.c}» de $L$ es la $k$-ésima «${st.c}» de $F$ (función LF). Las filas que sobreviven saltan a $[C[\\texttt{${st.c}}] + ${st.rsp}, C[\\texttt{${st.c}}] + ${st.rep}) = [${st.nsp}, ${st.nep})$: las que empiezan por «${P.slice(st.i)}».`;
    }
    if (!found) return en ? `«${P}» does not appear in the text: the interval became empty. Cost: two rank queries per processed character, without touching the text.` : `«${P}» no aparece en el texto: el intervalo se vació. Coste: dos consultas de rank por carácter procesado, sin tocar el texto.`;
    return en ? `«${P}» appears ${fr.ep - fr.sp} ${fr.ep - fr.sp === 1 ? 'time' : 'times'}: this is the size of interval $[${fr.sp}, ${fr.ep})$. To locate each occurrence, follow LF (one character backward in the text per step) until reaching a sampled SA row and add the steps.` : `«${P}» aparece ${fr.ep - fr.sp} ${fr.ep - fr.sp === 1 ? 'vez' : 'veces'}: es el tamaño del intervalo $[${fr.sp}, ${fr.ep})$. Para saber dónde, cada fila camina con LF (un carácter hacia atrás en el texto por paso) hasta una fila con el SA muestreado y suma los pasos.`;
  })();

  const tex = (() => {
    if (!st || fr.kind === 'start' || fr.kind === 'end') return String.raw`[sp, ep) = [${fr.sp}, ${fr.ep})`;
    const Cc = C.get(st.c) ?? 0;
    return String.raw`\begin{aligned} sp &\leftarrow C[\texttt{${st.c}}] + \mathrm{rank}_{\texttt{${st.c}}}(L, ${st.sp}) = ${Cc} + ${st.rsp} = ${st.nsp} \\ ep &\leftarrow C[\texttt{${st.c}}] + \mathrm{rank}_{\texttt{${st.c}}}(L, ${st.ep}) = ${Cc} + ${st.rep} = ${st.nep} \end{aligned}`;
  })();

  const midOpacity = hide ? 0 : 0.32;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        choose('abra');
        setHide(false);
        setS('4');
        stepper.setStep(START);
      }}
      hint={en ? "Play the search step by step. Turn on “Hide what is not stored”: the search needs only column L and table C." : "Reproduce la búsqueda paso a paso. Activa «Ocultar lo que no se guarda»: la búsqueda solo necesita la columna L y la tabla C."}
      controls={
        <>
          <Select label={en ? "Example" : "Ejemplo"} value={preset} options={Object.keys(PRESETS).map((k) => ({ value: k, label: en ? PRESETS[k].label.replace('(no aparece)', '(absent)').replace('Texto y patrón propios', 'Your text and pattern') : PRESETS[k].label }))} onChange={choose} />
          <ControlGroup title={en ? "Text and pattern" : "Texto y patrón"}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '0.4rem' }}>
              <input
                type="text"
                value={rawT}
                spellCheck={false}
                aria-label={en ? "Indexed text" : "Texto indexado"}
                onChange={(e) => {
                  setRawT(clean(e.target.value, MAXT));
                  setPreset('custom');
                  stepper.reset();
                }}
                style={{ minWidth: 0, boxSizing: 'border-box', padding: '0.4rem 0.5rem', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.88rem var(--font-mono)' }}
              />
              <input
                type="text"
                value={rawP}
                spellCheck={false}
                aria-label={en ? "Search pattern" : "Patrón buscado"}
                onChange={(e) => {
                  setRawP(clean(e.target.value, MAXP));
                  setPreset('custom');
                  stepper.reset();
                }}
                style={{ minWidth: 0, boxSizing: 'border-box', padding: '0.4rem 0.5rem', border: '1px solid var(--viz-3)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.88rem var(--font-mono)' }}
              />
            </div>
          </ControlGroup>
          <Toggle label={en ? "Hide what is not stored" : "Ocultar lo que no se guarda"} checked={hide} onChange={setHide} />
          <Segmented label={en ? "SA sampling: one position per" : "Muestreo del SA: una posición de cada"} value={s} options={(['1', '2', '4', '8'] as const).map((v) => ({ value: v, label: v }))} onChange={setS} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Interval $[sp, ep)$" : "Intervalo $[sp, ep)$"} value={`[${fr.sp}, ${fr.ep})`} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Occurrences $ep - sp$" : "Apariciones $ep - sp$"} value={String(Math.max(0, fr.ep - fr.sp))} />
          <Readout label={en ? "Rank queries" : "Consultas de rank"} value={String(2 * fr.done)} />
          <Readout label={en ? "Text characters read" : "Caracteres del texto leídos"} value="0" />
          {fr.kind === 'end' && found && <Readout label={en ? "Positions (LF steps)" : "Posiciones (pasos LF)"} value={located.map((o) => `${o.pos} (${o.steps})`).join(',  ')} color="var(--viz-7)" />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {/* el patrón, con la parte ya procesada */}
        <div style={{ font: `500 ${narrow ? 0.95 : 1.05}rem var(--font-mono)`, marginBottom: '0.25rem', letterSpacing: '0.08em' }} aria-label={en ? "Pattern" : "Patrón"}>
          <span style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', letterSpacing: 0, marginRight: '0.5rem' }}>{en ? 'Pattern' : 'Patrón'}</span>
          {Array.from(P).map((ch, k) => {
            const processed = k >= P.length - fr.done;
            const current = st && k === st.i;
            return (
              <span
                key={k}
                style={{
                  padding: '0 0.12em',
                  borderRadius: 3,
                  color: processed ? 'var(--ink)' : 'var(--ink-3)',
                  background: current ? 'color-mix(in srgb, var(--viz-2) 32%, transparent)' : processed ? 'color-mix(in srgb, var(--viz-3) 22%, transparent)' : 'transparent',
                  fontWeight: current ? 700 : 500,
                }}
              >
                {ch}
              </span>
            );
          })}
        </div>
        <svg width={totalW} height={H} role="img" aria-label={en ? "Sorted rotation matrix with F and L columns and LF mapping for surviving rows" : "Matriz de rotaciones ordenadas con las columnas F y L, y la función LF de las filas que sobreviven"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* cabeceras */}
          <g style={{ font: `600 ${narrow ? 9.5 : 11}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            <text x={px(xR + colR / 2)} y={top - 10} textAnchor="middle">
              r
            </text>
            <text x={px(xSA + colSA / 2)} y={top - 10} textAnchor="middle">
              SA
            </text>
            {!hide && (
              <text x={px(xF + cw / 2)} y={top - 10} textAnchor="middle">
                F
              </text>
            )}
            <text x={px(xL + cw / 2)} y={top - 10} textAnchor="middle" style={{ fill: 'var(--viz-1)' }}>
              L
            </text>
            <text x={px(xF2 + cw / 2)} y={top - 10} textAnchor="middle">
              F
            </text>
            <text x={px(xL + cw + gapLines / 2)} y={top - 10} textAnchor="middle" style={{ fill: 'var(--viz-2)' }}>
              LF
            </text>
          </g>

          {/* intervalo actual (izquierda) y nuevo (derecha) */}
          {fr.kind !== 'jump' && fr.sp < fr.ep && <rect x={0} y={rowY(fr.sp)} width={px(xL + cw + 3)} height={px((fr.ep - fr.sp) * rowH)} rx={5} fill="color-mix(in srgb, var(--viz-3) 14%, transparent)" stroke="var(--viz-3)" strokeWidth={1.3} />}
          {fr.kind === 'jump' && (
            <>
              <rect x={0} y={rowY(oldSp)} width={px(xL + cw + 3)} height={px(Math.max(0, oldEp - oldSp) * rowH)} rx={5} fill="none" stroke="var(--viz-3)" strokeWidth={1} strokeDasharray="4 3" opacity={0.7} />
              {fr.sp < fr.ep && <rect x={px(xF2 - 4)} y={rowY(fr.sp)} width={px(cw + colR + 14)} height={px((fr.ep - fr.sp) * rowH)} rx={5} fill="color-mix(in srgb, var(--viz-3) 16%, transparent)" stroke="var(--viz-3)" strokeWidth={1.3} />}
            </>
          )}

          {/* filas */}
          {Array.from({ length: n }, (_, r) => {
            const rot = rotation(r);
            const y = rowY(r);
            const sampled = sa[r] % sampleRate === 0;
            const Lc = L[r];
            const isC = showCount && c !== null && Lc === c;
            const inOld = r >= oldSp && r < oldEp;
            const Lfill = isC ? (inOld ? 'color-mix(in srgb, var(--viz-2) 40%, transparent)' : 'color-mix(in srgb, var(--viz-2) 14%, transparent)') : 'color-mix(in srgb, var(--viz-1) 9%, transparent)';
            const F2hi = fr.kind === 'jump' && r >= fr.sp && r < fr.ep;
            return (
              <g key={r}>
                <text x={px(xR + colR / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs - 2}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                  {r}
                </text>
                <text x={px(xSA + colSA / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: sampled ? 700 : 400, fontSize: fs - 1.5, fill: sampled ? 'var(--viz-7)' : 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {sampled ? sa[r] : '·'}
                </text>
                {!hide && (
                  <text x={px(xF + cw / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fontWeight: 600, fill: rot[0] === SENT ? 'var(--viz-8)' : 'var(--ink)' }}>
                    {rot[0]}
                  </text>
                )}
                {Array.from({ length: nMid }, (_, k) => (
                  <text key={k} x={px(xMid + k * cw + cw / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fill: rot[k + 1] === SENT ? 'var(--viz-8)' : 'var(--ink-2)', opacity: midOpacity, transition: 'opacity 0.4s' }}>
                    {rot[k + 1]}
                  </text>
                ))}
                {hide && r === Math.floor(n / 2) && (
                  <text x={px(xMid + ((n - 2) * cw) / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `italic 400 ${fs - 1}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                    {nMid > 0 ? (en ? 'not stored' : 'no se guarda') : ''}
                  </text>
                )}
                <rect x={px(xL + 0.5)} y={px(y + 1)} width={px(cw - 1)} height={rowH - 2} rx={3} fill={Lfill} stroke={isC && inOld ? 'var(--viz-2)' : 'none'} strokeWidth={1.4} />
                <text x={px(xL + cw / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fontWeight: 700, fill: Lc === SENT ? 'var(--viz-8)' : 'var(--ink)' }}>
                  {Lc}
                </text>
                <rect x={px(xF2 + 0.5)} y={px(y + 1)} width={px(cw - 1)} height={rowH - 2} rx={3} fill={F2hi ? 'color-mix(in srgb, var(--viz-3) 30%, transparent)' : 'transparent'} />
                <text x={px(xF2 + cw / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fontWeight: 600, fill: rot[0] === SENT ? 'var(--viz-8)' : 'var(--ink-2)' }}>
                  {rot[0]}
                </text>
                <text x={px(xR2 + colR / 2)} y={px(y + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs - 2}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                  {r}
                </text>
              </g>
            );
          })}

          {/* LF de las filas que sobreviven */}
          {fr.kind === 'jump' &&
            survivors.map((r) => {
              const to = lf(L, C, r);
              const x1 = px(xL + cw + 1);
              const y1 = px(rowY(r) + rowH / 2);
              const x2 = px(xF2 - 2);
              const y2 = px(rowY(to) + rowH / 2);
              const mx = px((x1 + x2) / 2);
              return <path key={r} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} fill="none" stroke="var(--viz-2)" strokeWidth={2} markerEnd="url(#lfArrow)" />;
            })}
          <defs>
            <marker id="lfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--viz-2)" />
            </marker>
          </defs>
        </svg>

        {/* tabla C */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem 0.35rem', marginTop: '0.35rem', font: '400 0.8rem var(--font-sans)' }}>
          <span style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginRight: '0.25rem' }}>
            <RichText text={en ? "$C$ table (characters less than $c$):" : "Tabla $C$ (caracteres menores que $c$):"} />
          </span>
          {alpha.map((ch) => {
            const cur = c === ch && showCount;
            return (
              <span key={ch} style={{ padding: '0.1rem 0.4rem', borderRadius: 5, border: `1px solid ${cur ? 'var(--viz-2)' : 'var(--line-strong)'}`, background: cur ? 'color-mix(in srgb, var(--viz-2) 14%, transparent)' : 'transparent', fontVariantNumeric: 'tabular-nums' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: ch === SENT ? 'var(--viz-8)' : 'var(--ink)' }}>{ch}</span>
                <span style={{ color: 'var(--ink-3)' }}>{' : '}</span>
                {C.get(ch)}
              </span>
            );
          })}
        </div>
        <LiveTex tex={tex} />
        <Legend
          items={[
            { label: en ? 'interval [sp, ep)' : 'intervalo [sp, ep)', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'c in L (interval entries marked)' : 'c en L (las del intervalo, marcadas)', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'row with sampled SA' : 'fila con SA muestreado', color: 'var(--viz-7)', kind: 'dot' },
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${frames.length}`} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
        </div>
      </div>
    </Widget>
  );
}
