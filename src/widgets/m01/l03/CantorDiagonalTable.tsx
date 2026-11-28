import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Slider, Toggle, Button, Readout, Callout, RichText, Tex, Player, useStepper, Legend, useWidth } from '@/widgets/kit';
import { buildList, type EnumKind, type ListOp } from './lib';

/*
  La diagonal que siempre escapa.
  Pregunta: ¿por qué ninguna lista de sucesiones binarias puede contenerlas todas?
  La tabla muestra una supuesta enumeración s_0, s_1, ... de sucesiones infinitas de ceros y unos. La animación recorre
  la diagonal e invierte cada bit: d_k = 1 − s_k(k). La sucesión d difiere de s_k en la posición k, para todo k.
  El lector puede «parchear» la lista insertando d en cualquier fila, o cambiar bits a mano: la diagonal de la nueva
  lista es otra sucesión que tampoco está. Con «Leer como subconjuntos» cada fila es un conjunto S_k ⊆ ℕ y d es el
  conjunto diagonal D = {k : k ∉ S_k} del teorema de Cantor.
*/

const C_ONE = 'var(--viz-1)';
const C_DIAG = 'var(--viz-5)';
const R = 8;

const KINDS: { value: EnumKind; label: string }[] = [
  { value: 'mix', label: 'Sucesiones conocidas' },
  { value: 'random', label: 'Pseudoaleatorias' },
  { value: 'finite', label: 'Todas las de finitos unos' },
];

/**
 * Interactivo 3 de m01-l03: el argumento diagonal sobre una enumeración de sucesiones binarias, con parches que
 * insertan la diagonal en la lista y edición de bits; la diagonal construida siempre difiere de cada fila.
 */
export default function CantorDiagonalTable({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const seqName = (text: string) => en ? tr(text).replace(' en binario, al revés', ' in reverse binary').replace('diagonal insertada (parche ', 'inserted diagonal (patch ').replace(' (editada)', ' (edited)') : text;
  const [kind, setKind] = useState<EnumKind>('mix');
  const [ops, setOps] = useState<ListOp[]>([]);
  const [at, setAt] = useState(0);
  const [asSets, setAsSets] = useState(false);
  const [sel, setSel] = useState<number | null>(3);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const stepper = useStepper(R + 1, { interval: 700, startAtEnd: true });
  const step = Math.min(stepper.step, R);
  const done = step >= R;

  const C = w < 440 ? 8 : w < 620 ? 10 : 12;
  const showDesc = w >= 600;
  const list = useMemo(() => buildList(kind, ops), [kind, ops]);
  const rows = useMemo(() => Array.from({ length: R }, (_, n) => list.row(n)), [list]);
  const bits = useMemo(() => rows.map((r) => Array.from({ length: C }, (_, i) => r.f(i))), [rows, C]);
  const d = useMemo(() => Array.from({ length: C }, (_, i) => 1 - list.row(i).f(i)), [list, C]);
  const patches = ops.filter((o) => o.k === 'insert').length;
  const lastOp = ops[ops.length - 1];
  const cur = done ? -1 : step - 1; // posición diagonal recién calculada
  const revealed = (i: number) => (done ? true : i < step);

  const sname = asSets ? 'S' : 's';
  const dname = asSets ? 'D' : 'd';
  const dSet = d.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);

  const reset = () => {
    setKind('mix');
    setOps([]);
    setAt(0);
    setAsSets(false);
    setSel(3);
    stepper.setPlaying(false);
    stepper.setStep(R);
  };
  const replay = () => {
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  const cellBase: CSSProperties = {
    minWidth: 0,
    height: '1.75rem',
    padding: 0,
    border: 0,
    borderRadius: 4,
    fontFamily: 'var(--font-mono)',
    fontSize: '0.86rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--ink)',
  };
  const cols = `2.3rem repeat(${C}, minmax(0, 1fr)) 1.1rem${showDesc ? ' minmax(0, 11.5rem)' : ''}`;
  const label = (base: string, n: number | null, color?: string) => (
    <span style={{ color: color ?? 'var(--ink-2)', fontWeight: 600 }}>
      <Tex>{n === null ? base : `${base}_{${n}}`}</Tex>
    </span>
  );

  const selRow = sel !== null && sel < R ? rows[sel] : null;
  const selBit = sel !== null && sel < R ? list.row(sel).f(sel) : 0;

  return (
    <Widget locale={locale}
      hint={tr("Reproduce para recorrer la diagonal. Toca una celda para cambiar ese bit e inserta d para parchear la lista.")}
      onReset={reset}
      controls={
        <>
          <Select
            label={tr("Lista inicial")}
            value={kind}
            onChange={(k) => {
              setKind(k);
              setOps([]);
              replay();
            }}
            options={KINDS.map((item) => ({ ...item, label: tr(item.label) }))}
          />
          <Slider label={tr("Insertar $d$ en la fila")} value={at} min={0} max={R - 1} step={1} onChange={setAt} color={C_DIAG} />
          <Button
            variant="primary"
            onClick={() => {
              setOps((o) => [...o, { k: 'insert', at }]);
              setSel(at);
              replay();
            }}
          >
            {""}{tr("Insertar d en la lista")}{"\n          "}</Button>
          <Toggle label={tr("Leer como subconjuntos de $\\N$")} checked={asSets} onChange={setAsSets} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Parches aplicados")} value={`${patches}`} />
          <Readout label={en ? `Is ${dname}$ in the list?` : `¿Está ${dname}$ en la lista?`} value="no" emphasis />
          {selRow && sel !== null && (
            <Readout
              label={`${dname}$ ${en ? "versus" : "frente a"} ${sname}_{${sel}}$ ${en ? "at position" : "en la posición"} ${sel}`}
              value={asSets ? `${sel} ${selBit ? '∈' : '∉'} S${sel}, ${en ? "so" : "así que"} ${sel} ${selBit ? '∉' : '∈'} D` : `${1 - selBit} ≠ ${selBit}`}
              color={C_DIAG}
            />
          )}
          <Callout tone={kind === 'finite' && patches === 0 ? 'good' : 'info'}>
            <RichText
              text={
                lastOp && lastOp.k === 'insert'
                  ? (en ? `You inserted the previous diagonal into row ${lastOp.at}. The new list has its own diagonal, another sequence differing from the inserted one at position ${lastOp.at}. No patch finishes the job.` : `Has insertado la diagonal anterior en la fila ${lastOp.at}. La lista nueva tiene su propia diagonal, otra sucesión que difiere de la insertada en la posición ${lastOp.at}. Ningún parche termina el trabajo.`)
                  : lastOp && lastOp.k === 'flip'
                    ? (en ? `You changed bit ${lastOp.i} of row ${lastOp.n}.${lastOp.i === lastOp.n ? ' It was diagonal, so $d$ changed too.' : ' It was not diagonal, so $d$ does not change.'}` : `Has cambiado el bit ${lastOp.i} de la fila ${lastOp.n}.${lastOp.i === lastOp.n ? ' Era un bit diagonal, así que $d$ ha cambiado con él.' : ' No era diagonal: $d$ no cambia.'}`)
                    : kind === 'finite'
                      ? tr("La fila $n$ es $n$ escrito en binario al revés: la lista contiene todas las sucesiones con un número finito de unos. Como el bit $k$ de $k$ es siempre 0 (porque $k < 2^k$), la diagonal es $111\\ldots$, que tiene infinitos unos y no está.")
                      : asSets
                        ? `$D = \\{k : k \\notin S_k\\}$ ${en ? 'starts with' : 'empieza por'} $\\{${dSet.slice(0, 6).join(', ')}${dSet.length > 6 ? ', \\dots' : ''}\\}$. ${en ? 'If it were $S_m$ for some $m$, then' : 'Si fuera $S_m$ para algún $m$, entonces'} $m \\in D \\iff m \\notin S_m = D$.`
                        : tr("La diagonal invertida $d_k = 1 - s_k(k)$ difiere de cada fila $s_k$ al menos en la posición $k$.")
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div role="table" aria-label={tr("Enumeración de sucesiones binarias")} style={{ display: 'grid', gridTemplateColumns: cols, gap: 3, minWidth: 0 }}>
          {/* cabecera */}
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', display: 'flex', alignItems: 'end' }}>
            {asSets ? 'i ∈ ?' : 'i'}
          </div>
          {Array.from({ length: C }, (_, i) => (
            <div key={i} style={{ ...cellBase, height: '1.2rem', fontSize: '0.72rem', color: 'var(--ink-3)' }}>
              {i}
            </div>
          ))}
          <div />
          {showDesc && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', alignSelf: 'end' }}>{asSets ? tr("como conjunto") : tr("descripción")}</div>}

          {/* filas de la lista */}
          {rows.map((r, n) => {
            const isSel = sel === n;
            return (
              <div key={n} role="row" style={{ display: 'contents' }}>
                <button type="button" onClick={() => setSel(n)} style={{ ...cellBase, justifyContent: 'flex-start', background: isSel ? 'var(--surface-3)' : 'transparent', paddingLeft: 4, cursor: 'pointer' }} aria-label={`${en ? "Select row" : "Seleccionar fila"} ${n}`}>
                  {label(sname, n, r.name.startsWith('diagonal') ? C_DIAG : undefined)}
                </button>
                {bits[n].map((b, i) => {
                  const diag = i === n;
                  const isCur = diag && n === cur;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setOps((o) => [...o, { k: 'flip', n, i }]);
                        setSel(n);
                      }}
                      aria-label={`Bit ${i} ${en ? "of row" : "de la fila"} ${n}: ${b}`}
                      style={{
                        ...cellBase,
                        cursor: 'pointer',
                        background: isCur ? `color-mix(in srgb, ${C_DIAG} 38%, transparent)` : b ? `color-mix(in srgb, ${C_ONE} 22%, transparent)` : isSel ? 'var(--surface-3)' : 'var(--surface-2)',
                        outline: diag ? `2px solid ${C_DIAG}` : undefined,
                        outlineOffset: -2,
                        fontWeight: diag ? 700 : 400,
                        opacity: diag && !revealed(i) ? 0.75 : 1,
                      }}
                    >
                      {b}
                    </button>
                  );
                })}
                <div style={{ ...cellBase, color: 'var(--ink-3)' }}>…</div>
                {showDesc && (
                  <div style={{ fontSize: 'var(--text-xs)', color: r.name.startsWith('diagonal') ? 'var(--ink)' : 'var(--ink-2)', display: 'flex', alignItems: 'center', minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {asSets ? <Tex>{r.set}</Tex> : seqName(r.name)}
                  </div>
                )}
              </div>
            );
          })}
          {/* puntos suspensivos verticales */}
          <div style={{ ...cellBase, height: '1.1rem', color: 'var(--ink-3)' }}>⋮</div>
          {Array.from({ length: C }, (_, i) => (
            <div key={i} style={{ ...cellBase, height: '1.1rem', color: 'var(--ink-3)', fontSize: '0.75rem' }}>
              {i >= R ? '⋮' : ''}
            </div>
          ))}
          <div />
          {showDesc && <div />}

          {/* la diagonal invertida */}
          <div style={{ ...cellBase, justifyContent: 'flex-start', paddingLeft: 4, borderTop: '1px solid var(--line-strong)' }}>{label(dname, null, C_DIAG)}</div>
          {d.map((b, i) => {
            const show = revealed(i);
            const beyond = i >= R;
            return (
              <div
                key={i}
                style={{
                  ...cellBase,
                  fontWeight: 700,
                  background: show ? `color-mix(in srgb, ${C_DIAG} ${beyond ? 14 : 30}%, transparent)` : 'transparent',
                  outline: show ? undefined : '1px dashed var(--line-strong)',
                  outlineOffset: -2,
                  color: beyond ? 'var(--ink-2)' : 'var(--ink)',
                  boxShadow: i === cur ? `0 0 0 2px ${C_DIAG}` : undefined,
                }}
              >
                {show ? b : ''}
              </div>
            );
          })}
          <div style={{ ...cellBase, color: 'var(--ink-3)' }}>…</div>
          {showDesc && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink)', display: 'flex', alignItems: 'center', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden' }}>
              {asSets ? <Tex>{'D = \\{k : k \\notin S_k\\}'}</Tex> : <Tex>{'d_k = 1 - s_k(k)'}</Tex>}
            </div>
          )}
        </div>
        {!showDesc && (
          <div style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            {sel !== null && sel < R ? (
              <>
                {""}{tr("Fila")}{" "}<Tex>{`${sname}_{${sel}}`}</Tex>: {asSets ? <Tex>{rows[sel].set}</Tex> : seqName(rows[sel].name)}.{' '}
              </>
            ) : null}
            <Tex>{asSets ? 'D = \\{k : k \\notin S_k\\}' : 'd_k = 1 - s_k(k)'}</Tex>
          </div>
        )}
        <div style={{ display: 'grid', gap: '0.45rem', marginTop: '0.6rem', minWidth: 0 }}>
          <Player locale={locale} stepper={stepper} label={(s) => (s >= R ? tr("completa") : s === 0 ? tr("inicio") : `${en ? "position" : "posición"} ${s - 1}`)} />
          <Legend
            items={[
              { label: tr("bit 1 de la lista"), color: C_ONE, kind: 'area' },
              { label: tr("diagonal y su inversión"), color: C_DIAG, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
