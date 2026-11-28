import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, Info, X } from 'lucide-react';
import { Widget, Segmented, Button, Readout, Callout, LiveTex, RichText, Tex, ROLE } from '@/widgets/kit';
import { rrefSolve, nullspaceExact, fzero, fabs, fadd, fmul, fdiv, frac, texFrac, type Frac } from './lib';

/*
  El lema de intercambio de Steinitz, paso a paso.
  Pregunta: ¿por qué una lista independiente no puede ser más larga que una lista generadora?
  El usuario introduce los u uno a uno; cada u se escribe como combinación de la lista actual y el usuario elige
  qué w sacar. Solo puede sacar un w con coeficiente no nulo en la representación elegida (es el que se puede
  despejar). Si la lista es dependiente, la representación no es única: pulsar un w con b = 0 que interviene en
  una relación de dependencia cambia a otra representación en la que b ≠ 0. El invariante "la lista genera R³"
  se comprueba en vivo. En el caso k > m el algoritmo choca con la contradicción.
*/

type Item = { kind: 'u' | 'w'; i: number };
type CaseId = 'A' | 'B';
const CASES: Record<CaseId, { W: number[][]; U: number[][]; label: string; about: string }> = {
  A: {
    label: '$m = 4$, $k = 3$',
    about: '$W$ tiene 4 vectores que generan $\\R^3$ (uno sobra: la lista es dependiente); $U$, 3 independientes.',
    W: [
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 1],
      [1, 2, 1],
    ],
    U: [
      [1, 1, 1],
      [0, 2, -1],
      [2, 0, 1],
    ],
  },
  B: {
    label: '$m = 3$, $k = 4$',
    about: '$W$ es una base de $\\R^3$ y se intenta meter $k = 4$ vectores supuestamente independientes: imposible.',
    W: [
      [1, 1, 0],
      [0, 1, 1],
      [1, 0, 1],
    ],
    U: [
      [2, 1, 1],
      [1, 1, 2],
      [0, 1, 0],
      [1, 2, 3],
    ],
  },
};

type Phase = 'ready' | 'choose' | 'done' | 'contradiction';
interface State {
  list: Item[];
  t: number;
  phase: Phase;
  removed: { w: number; coef: Frac }[];
  /** representación alternativa del u entrante elegida por el usuario (si la lista es dependiente) */
  alt: Frac[] | null;
}
type ChipState = 'normal' | 'removable' | 'swappable' | 'blocked' | 'pending';

const name = (it: Item) => `\\vb{${it.kind}}_{${it.i + 1}}`;
const COLOR = { u: ROLE.u, w: 'var(--viz-2)' };

function initial(c: CaseId): State {
  return { list: CASES[c].W.map((_, i) => ({ kind: 'w', i })), t: 0, phase: 'ready', removed: [], alt: null };
}

/** Combinación lineal en LaTeX: 2\,w_1 - w_3 + \tfrac12\,u_1 (omite coeficientes nulos). */
function texComb(coefs: Frac[], items: Item[]): string {
  let s = '';
  coefs.forEach((c, j) => {
    if (fzero(c)) return;
    const neg = c.n < 0;
    const abs: Frac = { n: Math.abs(c.n), d: c.d };
    const coefTex = abs.n === 1 && abs.d === 1 ? '' : texFrac(abs) + '\\,';
    s += s === '' ? `${neg ? '-' : ''}${coefTex}${name(items[j])}` : ` ${neg ? '-' : '+'} ${coefTex}${name(items[j])}`;
  });
  return s || '\\vb{0}';
}

/** Igual que texComb, pero conservando los términos con coeficiente 0 (para ver qué b se anulan). */
function texCombAll(coefs: Frac[], items: Item[]): string {
  let s = '';
  coefs.forEach((c, j) => {
    const neg = c.n < 0;
    const abs: Frac = { n: Math.abs(c.n), d: c.d };
    const coefTex = abs.n === 1 && abs.d === 1 ? '' : texFrac(abs) + '\\,';
    s += j === 0 ? `${neg ? '-' : ''}${coefTex}${name(items[j])}` : ` ${neg ? '-' : '+'} ${coefTex}${name(items[j])}`;
  });
  return s || '\\vb{0}';
}

const fracText = (c: Frac, en: boolean) => `${c.n < 0 ? (en ? 'minus ' : 'menos ') : ''}${Math.abs(c.n)}${c.d !== 1 ? ` ${en ? 'over' : 'entre'} ${c.d}` : ''}`;

function Chip({ it, vec, coef, state, onClick, locale }: { it: Item; vec: number[]; coef?: Frac; state: ChipState; onClick?: () => void; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const color = COLOR[it.kind];
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    minWidth: 66,
    padding: '6px 6px 5px',
    borderRadius: 'var(--r-md)',
    // borde discontinuo reservado a 'swappable'; las fichas por entrar llevan un borde fino y tenue, sin atenuar el texto
    border:
      state === 'pending'
        ? `1px solid color-mix(in srgb, ${color} 45%, transparent)`
        : `${state === 'removable' ? 2 : 1.5}px ${state === 'swappable' ? 'dashed' : 'solid'} ${color}`,
    background: `color-mix(in srgb, ${color} ${state === 'removable' ? 16 : state === 'pending' ? 4 : 7}%, var(--viz-surface))`,
    opacity: state === 'blocked' ? 0.5 : 1,
    cursor: onClick ? 'pointer' : 'default',
    font: 'inherit',
    color: 'var(--ink)',
    boxShadow: state === 'removable' ? 'var(--shadow-1)' : undefined,
  };
  const body = (
    <>
      <Tex>{name(it)}</Tex>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: state === 'pending' ? 'var(--ink-3)' : 'var(--ink-2)' }}>({vec.map((x) => String(x).replace('-', '−')).join(', ')})</span>
      {coef && (
        <span style={{ fontSize: 12, marginTop: 2, color: 'var(--ink)' }}>
          <Tex>{`${it.kind === 'u' ? 'a' : 'b'} = ${texFrac(coef)}`}</Tex>
        </span>
      )}
    </>
  );
  const stateText =
    state === 'removable'
      ? (en ? ', can be removed' : ', se puede sacar')
      : state === 'swappable'
        ? (en ? ', zero coefficient here but not in other representations' : ', coeficiente nulo en esta representación pero no en otras')
        : state === 'blocked'
          ? (en ? ', zero coefficient in all representations: cannot be removed' : ', coeficiente nulo en todas las representaciones: no se puede sacar')
          : '';
  const aria = `${it.kind}${it.i + 1} = (${vec.join(', ')})${coef ? `, ${en ? 'coefficient' : 'coeficiente'} ${fracText(coef, en)}` : ''}${stateText}`;
  return onClick ? (
    <button type="button" style={style} onClick={onClick} aria-label={aria}>
      {body}
    </button>
  ) : (
    <div style={style} aria-label={aria} role="img">
      {body}
    </div>
  );
}

/** Leyenda fija de los estados de las fichas al elegir qué w sale. */
function ChipLegend({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const c = COLOR.w;
  const item = (style: CSSProperties, text: string) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden="true" style={{ width: 22, height: 14, borderRadius: 4, flex: 'none', boxSizing: 'border-box', ...style }} />
      <RichText text={text} />
    </span>
  );
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 16px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 8 }}>
      <span style={{ color: 'var(--ink-3)', fontWeight: 600 }}>{en ? 'When choosing what leaves:' : 'Al elegir qué sale:'}</span>
      {item({ border: `2px solid ${c}`, background: `color-mix(in srgb, ${c} 16%, var(--viz-surface))`, boxShadow: 'var(--shadow-1)' }, en ? 'thick border: $b \\neq 0$, can be removed' : 'borde grueso: $b \\neq 0$, se puede sacar')}
      {item({ border: `1.5px dashed ${c}`, background: `color-mix(in srgb, ${c} 7%, var(--viz-surface))` }, en ? 'dashed: $b = 0$ here, but not in every representation' : 'discontinuo: $b = 0$ aquí, pero no en todas las representaciones')}
      {item({ border: `1.5px solid ${c}`, background: `color-mix(in srgb, ${c} 7%, var(--viz-surface))`, opacity: 0.5 }, en ? 'dimmed: $b = 0$ in all, cannot be removed' : 'atenuado: $b = 0$ en todas, no se puede sacar')}
    </div>
  );
}

/** Lema de intercambio de Steinitz: los u entran en la lista generadora expulsando, uno a uno, un w con coeficiente no nulo. */
export default function SteinitzExchange({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cid, setCid] = useState<CaseId>('A');
  const C = CASES[cid];
  const [st, setSt] = useState<State>(initial('A'));
  const [hist, setHist] = useState<State[]>([]);
  const [msg, setMsg] = useState<{ tone: 'warn' | 'info'; text: string } | null>(null);
  const vecOf = (it: Item) => (it.kind === 'u' ? C.U[it.i] : C.W[it.i]);
  const m = C.W.length;
  const k = C.U.length;

  const rankOf = (items: Item[]) => (items.length ? rrefSolve(items.map(vecOf)).pivots.length : 0);
  const spanRank = rankOf(st.list);
  const incoming: Item = { kind: 'u', i: st.t };
  const choosing = st.phase === 'choose' || st.phase === 'contradiction';

  // relaciones de dependencia de la lista actual (base del núcleo): vacía si la lista es independiente
  const kernel = useMemo(() => nullspaceExact(st.list.map(vecOf)), [st.list, cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const dependent = kernel.length > 0;

  // representación del u entrante: la elegida por el usuario o la que anula las variables libres
  const baseRep = useMemo(() => (choosing ? rrefSolve(st.list.map(vecOf), C.U[st.t]).x : null), [st.list, st.t, choosing, cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const rep = st.alt ?? baseRep;

  const push = (next: State) => {
    setHist((h) => [...h, st]);
    setSt(next);
    setMsg(null);
  };

  const insert = () => {
    if (st.phase !== 'ready' || st.t >= k) return;
    const us = st.list.filter((it) => it.kind === 'u');
    // contradicción si y solo si el u entrante ya está en la envolvente de los u anteriores
    const inSpanOfUs = rankOf([...us, incoming]) === rankOf(us);
    push({ ...st, phase: inSpanOfUs ? 'contradiction' : 'choose', alt: null });
  };

  const chipState = (j: number): ChipState => {
    const it = st.list[j];
    if (st.phase !== 'choose' || it.kind !== 'w' || !rep) return 'normal';
    if (!fzero(rep[j])) return 'removable';
    return kernel.some((v) => !fzero(v[j])) ? 'swappable' : 'blocked';
  };

  const remove = (j: number) => {
    if (st.phase !== 'choose' || !rep) return;
    const it = st.list[j];
    if (it.kind === 'u') {
      setMsg({ tone: 'info', text: (en ? 'The $\\vb{u}$ vectors never leave: the aim is to finish with all of them in the list.' : 'Los $\\vb{u}$ no salen nunca: el objetivo es acabar con todos ellos dentro de la lista.') });
      return;
    }
    const state = chipState(j);
    if (state === 'swappable') {
      // sumar a la representación una relación de dependencia en la que w_j interviene, escalada para que b_j = 1
      const rel = kernel.find((v) => !fzero(v[j]))!;
      const s = fdiv(frac(1), rel[j]);
      const next = rep.map((c, i) => fadd(c, fmul(s, rel[i])));
      setSt({ ...st, alt: next });
      const sTex = s.n === 1 && s.d === 1 ? '' : (en ? ` multiplied by $${texFrac(s)}$` : ` multiplicada por $${texFrac(s)}$`);
      setMsg({
        tone: 'info',
        text:
          en ? `$L$ is dependent: $${texComb(rel, st.list)} = \\vb{0}$. Adding that relation${sTex} to the previous representation gives another valid one, where $${name(it)}$ has $b = 1$. It can now be isolated: click $${name(it)}$ again to remove it.` :
          `$L$ es dependiente: $${texComb(rel, st.list)} = \\vb{0}$. Sumando esa relación${sTex} a la representación anterior sale otra igual de válida, ` +
          `en la que $${name(it)}$ tiene $b = 1$. Ahora sí se puede despejar: pulsa de nuevo $${name(it)}$ para sacarlo.`,
      });
      return;
    }
    if (state === 'blocked') {
      const without = st.list.filter((_, jj) => jj !== j);
      const r = rankOf([...without, incoming]);
      setMsg({
        tone: 'warn',
        text: dependent
          ? (en ? `$${name(it)}$ occurs in no dependence relation of $L$, so its $b = 0$ in every representation of $${name(incoming)}$: it cannot be isolated. Without it the list spans only a subspace of dimension ${r}.` : `$${name(it)}$ no interviene en ninguna relación de dependencia de $L$, así que tiene $b = 0$ en todas las representaciones de $${name(incoming)}$: no se puede despejar. De hecho, sin él la lista solo generaría un subespacio de dimensión ${r}.`)
          : (en ? `$L$ is independent, so $${name(incoming)}$ has a unique representation with $b = 0$ for $${name(it)}$: it cannot be isolated. Without it the list spans only a subspace of dimension ${r}.` : `$L$ es independiente, así que $${name(incoming)}$ tiene una única representación, y en ella $b = 0$ para $${name(it)}$: no se puede despejar. De hecho, sin él la lista solo generaría un subespacio de dimensión ${r}.`),
      });
      return;
    }
    const without = st.list.filter((_, jj) => jj !== j);
    const us = without.filter((x) => x.kind === 'u');
    const ws = without.filter((x) => x.kind === 'w');
    const t = st.t + 1;
    push({ list: [...us, incoming, ...ws], t, phase: t === k ? 'done' : 'ready', removed: [...st.removed, { w: it.i, coef: rep[j] }], alt: null });
  };

  const auto = () => {
    if (st.phase !== 'choose' || !rep) return;
    let best = -1;
    st.list.forEach((it, j) => {
      if (it.kind === 'w' && !fzero(rep[j]) && (best < 0 || fabs(rep[j]) > fabs(rep[best]))) best = j;
    });
    if (best >= 0) remove(best);
  };

  const changeCase = (c: CaseId) => {
    setCid(c);
    setSt(initial(c));
    setHist([]);
    setMsg(null);
  };

  const eq = rep ? `${name(incoming)} = ${texCombAll(rep, st.list)}` : '';

  let phaseText = '';
  let icon: 'info' | 'good' | 'bad' = 'info';
  if (st.phase === 'ready' && st.t === 0) phaseText = `La lista $L = (\\vb{w}_1, \\dots, \\vb{w}_${m})$ genera $\\R^3$. Introduce $\\vb{u}_1$.`;
  else if (st.phase === 'ready') {
    const last = st.removed[st.removed.length - 1];
    icon = 'good';
    phaseText = `Sale $\\vb{w}_${last.w + 1}$ (tenía $b = ${texFrac(last.coef)} \\neq 0$, así que se puede despejar) y entra $\\vb{u}_${st.t}$: la lista sigue generando $\\R^3$ con la misma longitud. Introduce $\\vb{u}_${st.t + 1}$.`;
  } else if (st.phase === 'choose')
    phaseText = `Como $L$ genera $\\R^3$, $\\vb{u}_${st.t + 1}$ es combinación de $L$. Algún $\\vb{w}$ tiene coeficiente $b \\neq 0$: si no, $\\vb{u}_${st.t + 1}$ dependería de los $\\vb{u}$ anteriores. Pulsa un $\\vb{w}$ con $b \\neq 0$ para sacarlo.`;
  else if (st.phase === 'done') {
    icon = 'good';
    phaseText = `Han entrado los ${k} vectores de $U$ y ${m - k === 1 ? 'queda 1 vector' : `quedan ${m - k} vectores`} de $W$: $k = ${k} \\le m = ${m}$. La lista final sigue generando $\\R^3$.`;
  } else {
    icon = 'bad';
    phaseText = `$\\vb{u}_${st.t + 1}$ es combinación de $\\vb{u}_1, \\dots, \\vb{u}_${st.t}$ (ningún $\\vb{w}$ puede tener coeficiente no nulo), luego $U$ no es independiente. Contradicción: no puede haber $k > m$.`;
  }


  if (en) {
    if (st.phase === 'ready' && st.t === 0) phaseText = `The list $L = (\\vb{w}_1, \\dots, \\vb{w}_${m})$ spans $\\R^3$. Insert $\\vb{u}_1$.`;
    else if (st.phase === 'ready') {
      const last = st.removed[st.removed.length - 1];
      phaseText = `Remove $\\vb{w}_${last.w + 1}$ (its $b = ${texFrac(last.coef)} \\neq 0$, so it can be isolated) and insert $\\vb{u}_${st.t}$: the list still spans $\\R^3$ with the same length. Insert $\\vb{u}_${st.t + 1}$.`;
    } else if (st.phase === 'choose') phaseText = `Since $L$ spans $\\R^3$, $\\vb{u}_${st.t + 1}$ is a combination of $L$. Some $\\vb{w}$ has coefficient $b \\neq 0$; otherwise $\\vb{u}_${st.t + 1}$ would depend on earlier $\\vb{u}$ vectors. Click a $\\vb{w}$ with $b \\neq 0$ to remove it.`;
    else if (st.phase === 'done') phaseText = `All ${k} vectors of $U$ have entered and ${m - k} vectors of $W$ remain: $k = ${k} \\le m = ${m}$. The final list still spans $\\R^3$.`;
    else phaseText = `$\\vb{u}_${st.t + 1}$ is a combination of $\\vb{u}_1, \\dots, \\vb{u}_${st.t}$ (no $\\vb{w}$ can have a nonzero coefficient), so $U$ is not independent. Contradiction: $k > m$ is impossible.`;
  }

  const pending = C.U.map((_, i) => ({ kind: 'u', i }) as Item).filter((it) => it.i >= st.t + (choosing ? 1 : 0));
  const rowLabel = (text: string) => (
    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 650, color: 'var(--ink-3)', letterSpacing: '0.01em', margin: '0 0 6px' }}>
      <RichText text={text} />
    </div>
  );
  const iconNode: ReactNode = icon === 'bad' ? <X size={13} strokeWidth={3} /> : icon === 'good' ? <Check size={13} strokeWidth={3} /> : <Info size={13} strokeWidth={2.5} />;
  const iconBg = icon === 'bad' ? 'var(--status-critical)' : icon === 'good' ? 'var(--status-good)' : 'var(--ink-3)';
  const iconInk = icon === 'bad' ? 'var(--danger-ink)' : icon === 'good' ? 'var(--success-ink)' : 'var(--ink-2)';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Insert the $\\vb{u}$ vectors one at a time and choose which $\\vb{w}$ leaves at each step." : "Introduce los $\\vb{u}$ uno a uno y decide qué $\\vb{w}$ sale en cada paso."}
      onReset={() => changeCase(cid)}
      readouts={
        <>
          <Readout label={en ? "Length of $L$" : "Longitud de $L$"} value={String(st.list.length)} />
          <Readout label={en ? "$\\dim \\spn L$ (3: spans $\\R^3$)" : "$\\dim \\spn L$ (3: genera $\\R^3$)"} value={String(spanRank)} emphasis />
          <Readout label={en ? "$\\vb{u}$ inserted" : "$\\vb{u}$ dentro"} value={(en ? `${st.t} of ${k}` : `${st.t} de ${k}`)} />
          <Readout label={en ? "$\\vb{w}$ remaining" : "$\\vb{w}$ restantes"} value={String(st.list.filter((x) => x.kind === 'w').length)} />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s-4)', padding: 'var(--s-2) var(--s-1)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--s-2) var(--s-4)' }}>
          <Segmented label={en ? "Case" : "Caso"} value={cid} onChange={changeCase} options={[{ value: 'A', label: CASES.A.label }, { value: 'B', label: CASES.B.label }]} />
          <div style={{ flex: '1 1 16rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={en ? (cid === 'A' ? '$W$ has 4 vectors spanning $\\R^3$ (one is redundant: the list is dependent); $U$ has 3 independent vectors.' : '$W$ is a basis of $\\R^3$ and we try to insert $k = 4$ supposedly independent vectors: impossible.') : C.about} />
          </div>
        </div>
        <div>
          {rowLabel(cid === 'B' ? (en ? 'To insert ($U$, supposedly independent)' : 'Por entrar ($U$, supuestamente independiente)') : (en ? 'To insert (independent list $U$)' : 'Por entrar (lista independiente $U$)'))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 58 }}>
            {pending.length ? pending.map((it) => <Chip locale={locale} key={`p${it.i}`} it={it} vec={vecOf(it)} state="pending" />) : <span style={{ color: 'var(--ink-3)', fontSize: 'var(--text-sm)', alignSelf: 'center' }}>{en ? 'none' : 'ninguno'}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <Button variant="primary" onClick={insert} disabled={st.phase !== 'ready'}>
            {st.phase === 'ready' ? <RichText text={(en ? `Insert $\\vb{u}_${st.t + 1}$` : `Introducir $\\vb{u}_${st.t + 1}$`)} /> : (en ? 'Insert' : 'Introducir')}
          </Button>
          <Button onClick={auto} disabled={st.phase !== 'choose'}>
            <RichText text={en ? "Choose for me (largest $\\abs{b}$)" : "Elegir por mí (mayor $\\abs{b}$)"} />
          </Button>
          <Button
            onClick={() => {
              if (!hist.length) return;
              setSt(hist[hist.length - 1]);
              setHist((h) => h.slice(0, -1));
              setMsg(null);
            }}
            disabled={!hist.length}
          >
            {en ? 'Undo' : 'Deshacer'}
          </Button>
        </div>
        <div>
          {rowLabel((en ? 'Spanning list $L$' : 'Lista generadora $L$'))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
            {choosing && (
              <>
                <Chip locale={locale} it={incoming} vec={vecOf(incoming)} state="normal" />
                <span style={{ alignSelf: 'center', color: 'var(--ink-3)', fontSize: 18 }}>=</span>
              </>
            )}
            {st.list.map((it, j) => {
              const coef = rep ? rep[j] : undefined;
              return <Chip locale={locale} key={`${it.kind}${it.i}`} it={it} vec={vecOf(it)} coef={coef} state={chipState(j)} onClick={st.phase === 'choose' ? () => remove(j) : undefined} />;
            })}
          </div>
          <ChipLegend locale={locale} />
        </div>
        <div style={{ minHeight: '2.8em', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {rep && <LiveTex tex={eq} />}
          {rep && st.phase === 'choose' && dependent && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 4 }}>
              <RichText
                text={en ? `$L$ is dependent, so this is one of infinitely many representations${st.alt ? '' : ' (the one setting free variables to zero)'}: another changes the $b$ coefficients.` : `$L$ es dependiente, así que esta es una de infinitas representaciones${st.alt ? '' : ' (la que anula las variables libres)'}: con otra cambian los $b$.`}
              />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.5, minHeight: '3.2em' }}>
          <span
            aria-hidden="true"
            style={{
              flex: 'none',
              display: 'inline-grid',
              placeItems: 'center',
              width: 20,
              height: 20,
              marginTop: 1,
              borderRadius: '50%',
              background: `color-mix(in srgb, ${iconBg} 16%, transparent)`,
              color: iconInk,
            }}
          >
            {iconNode}
          </span>
          <RichText text={phaseText} />
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
          <RichText text={st.removed.length ? `${en ? 'Exchanges' : 'Intercambios'}: ${st.removed.map((r, i) => `$\\vb{u}_${i + 1} \\leftrightarrow \\vb{w}_${r.w + 1}$`).join(', ')}.` : (en ? 'Exchanges: none yet.' : 'Intercambios: ninguno todavía.')} />
        </div>
        {/* espacio reservado al final: el mensaje no empuja las lecturas al aparecer */}
        <div style={{ minHeight: '4.5em' }}>
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </div>
      </div>
    </Widget>
  );
}
