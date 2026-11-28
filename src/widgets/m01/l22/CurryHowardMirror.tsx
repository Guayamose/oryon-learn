import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, Tex } from '@/widgets/kit';
import s from './l22.module.css';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {
  type Tm,
  type Ty,
  parseTy,
  tyTex,
  tyStr,
  infer,
  derive,
  holes,
  fillHole,
  movesFor,
  allNames,
  provable,
  stepBeta,
  firstRedex,
  countRedexes,
  size,
  height,
  nameTex,
  type DNode,
  V,
  Lam,
  App,
  Pair,
  Fst,
  Snd,
  Inl,
  Inr,
  Case,
  Hole,
} from './lib';

/*
  Interactivo 1 de m01-l22: el espejo de Curry-Howard.
  Pregunta: ¿por qué una demostración y un programa son el mismo objeto?
  Construir: el lector rellena huecos de una demostración eligiendo reglas (→I, →E, ∧I, ∨E...). El árbol de deducción
  natural (izquierda) y el λ-término (derecha) se generan del mismo objeto y se actualizan a la vez; al pasar el
  puntero por un subárbol se ilumina el subtérmino que le corresponde, y al revés. Una lectura en vivo dice si el
  hueco seleccionado sigue siendo demostrable (decisión exacta con G4ip): con la ley de Peirce nunca lo es.
  Normalizar: demostraciones con desvíos (una introducción seguida de su eliminación). Cada paso β elimina un desvío
  del árbol y ejecuta un paso del programa; el número de desvíos puede subir antes de llegar a cero.
*/

const A = parseTy('A');
const B = parseTy('B');
const C = parseTy('C');
const AtoB = parseTy('A->B');
const BtoC = parseTy('B->C');

type BuildKey = 'comp' | 'k' | 'swap' | 'orswap' | 'contra' | 'nnlem' | 'peirce';
const BUILD: Record<BuildKey, { label: string; goal: string; init?: () => Tm }> = {
  comp: { label: 'Composición: (A → B) → (B → C) → A → C', goal: '(A->B)->(B->C)->A->C', init: () => Lam('f', AtoB, Lam('g', BtoC, Lam('a', A, Hole(0, C)))) },
  k: { label: 'A → B → A', goal: 'A->B->A' },
  swap: { label: 'A ∧ B → B ∧ A', goal: 'A&B->B&A' },
  orswap: { label: 'A ∨ B → B ∨ A', goal: 'A|B->B|A' },
  contra: { label: 'Contrarrecíproco: (A → B) → ¬B → ¬A', goal: '(A->B)->~B->~A' },
  nnlem: { label: '¬¬(A ∨ ¬A)', goal: '~~(A|~A)' },
  peirce: { label: 'Ley de Peirce: ((A → B) → A) → A', goal: '((A->B)->A)->A' },
};

type NormKey = 'lemma' | 'id' | 'fstpair' | 'orcase' | 'chain';
const AandA = parseTy('A&A');
const NORM: Record<NormKey, { label: string; term: () => Tm; note: string }> = {
  lemma: {
    label: 'Un lema usado dos veces',
    term: () =>
      Lam('f', AtoB, Lam('g', BtoC, Lam('a', A, App(Lam('h', parseTy('A->C'), Pair(App(V('h'), V('a')), App(V('h'), V('a')))), Lam('x', A, App(V('g'), App(V('f'), V('x')))))))),
    note: 'Se demuestra el lema $A \\to C$ una vez y se usa dos veces. Eliminar el corte copia la prueba del lema en cada uso: el árbol crece y aparecen dos desvíos nuevos antes de desaparecer todos.',
  },
  id: {
    label: 'Un rodeo para demostrar A → A',
    term: () => Lam('a', A, App(Lam('f', parseTy('A->A'), App(V('f'), V('a'))), Lam('y', A, V('y')))),
    note: 'Se demuestra $(A \\to A) \\to A$ suponiendo $f$ y se aplica a una prueba de $A \\to A$: dos desvíos encadenados.',
  },
  fstpair: {
    label: 'Construir un par para tirar una mitad',
    term: () => Lam('p', parseTy('A&B'), Fst(Pair(Fst(V('p')), Snd(V('p'))))),
    note: 'Introducir $\\land$ y eliminarlo enseguida: la reducción se queda con la mitad que se usa.',
  },
  orcase: {
    label: 'Casos sobre una disyunción recién construida',
    term: () => Lam('a', A, Case(Inl(V('a'), B), 'x', Inr(B, V('x')), 'y', Inl(V('y'), A))),
    note: 'Si se sabe qué lado de la disyunción es cierto, el análisis por casos sobra: la reducción elige la rama.',
  },
  chain: {
    label: 'Un desvío que crea otro',
    term: () => Lam('a', A, App(Lam('f', parseTy('A->A&A'), Snd(App(V('f'), V('a')))), Lam('x', A, Pair(V('x'), V('x'))))),
    note: 'Al contraer el primer desvío aparece uno nuevo que antes no existía, $(\\lambda x.\\,\\langle x, x\\rangle)\\,a$; al contraerlo surge otro más: $\\pi_2$ aplicado a un par.',
  },
};

/* ---------------- árbol ---------------- */

interface ViewProps {
  english: boolean;
  hover: string | null;
  setHover: (p: string | null) => void;
  selHole: number | null;
  onHole?: (id: number) => void;
  redex: string | null;
}

function TreeNode({ d, v }: { d: DNode; v: ViewProps }) {
  const hl = v.hover !== null && (d.path === v.hover || d.path.startsWith(v.hover + '.'));
  const isRedex = v.redex === d.path;
  const isRedexIntro = v.redex !== null && d.path === v.redex + '.0';
  let concl: ReactNode;
  if (d.leaf === 'hole') {
    concl = (
      <button
        type="button"
        className={s.holeBtn}
        data-sel={v.selHole === d.holeId || undefined}
        onClick={() => v.onHole?.(d.holeId!)}
        aria-label={`${v.english ? 'Hole of type' : 'Hueco de tipo'} ${tyStr(d.ty)}`}
      >
        <span className={s.holeQ}>?</span>
        <Tex>{tyTex(d.ty)}</Tex>
      </button>
    );
  } else if (d.leaf === 'disch') {
    concl = <Tex>{`[${tyTex(d.ty)}]^{${nameTex(d.name!)}}`}</Tex>;
  } else if (d.leaf === 'hyp') {
    concl = <Tex>{`${tyTex(d.ty)}`}</Tex>;
  } else {
    concl = <Tex>{tyTex(d.ty)}</Tex>;
  }
  return (
    <div
      className={s.dn}
      data-hl={hl || undefined}
      data-redex={isRedex || undefined}
      data-redex-intro={isRedexIntro || undefined}
      onMouseOver={(e) => {
        e.stopPropagation();
        v.setHover(d.path);
      }}
    >
      {d.kids.length > 0 && (
        <>
          <div className={s.prem}>
            {d.kids.map((k) => (
              <TreeNode key={k.path} d={k} v={v} />
            ))}
          </div>
          <div className={s.bar}>
            <span className={s.rule}>
              <Tex>{d.rule}</Tex>
            </span>
          </div>
        </>
      )}
      <div className={d.leaf ? `${s.leaf}` : s.concl} data-disch={d.leaf === 'disch' || undefined}>
        {concl}
      </div>
    </div>
  );
}

/* ---------------- término ---------------- */

const atomic = (t: Tm) => t.k === 'var' || t.k === 'hole' || t.k === 'pair';

function TermView({ t, v, path = 'r' }: { t: Tm; v: ViewProps; path?: string }): ReactNode {
  const hl = v.hover === path;
  const wrap = (child: ReactNode) => (
    <span
      className={s.tm}
      data-hl={hl || undefined}
      data-redex={v.redex === path || undefined}
      onMouseOver={(e) => {
        e.stopPropagation();
        v.setHover(path);
      }}
    >
      {child}
    </span>
  );
  const sub = (u: Tm, i: number, paren = false) => {
    const inner = <TermView t={u} v={v} path={`${path}.${i}`} />;
    return paren ? <>({inner})</> : inner;
  };
  switch (t.k) {
    case 'var':
      return wrap(<span>{t.x}</span>);
    case 'hole':
      return wrap(
        <button type="button" className={s.holeBtn} data-sel={v.selHole === t.id || undefined} onClick={() => v.onHole?.(t.id)} aria-label={`${v.english ? 'Hole of type' : 'Hueco de tipo'} ${tyStr(t.ty)}`}>
          <span className={s.holeQ}>?</span>
          <span className={s.tyAnn}>{tyStr(t.ty)}</span>
        </button>,
      );
    case 'lam':
      return wrap(
        <>
          <span className={s.kw}>λ</span>
          <span className={s.bind}>{t.x}</span>
          <span className={s.tyAnn}>:{tyStr(t.ty)}</span>. {sub(t.body, 0)}
        </>,
      );
    case 'app':
      return wrap(
        <>
          {sub(t.f, 0, t.f.k !== 'var' && t.f.k !== 'app' && t.f.k !== 'hole')} {sub(t.a, 1, !atomic(t.a))}
        </>,
      );
    case 'pair':
      return wrap(
        <>
          ⟨{sub(t.a, 0)}, {sub(t.b, 1)}⟩
        </>,
      );
    case 'fst':
    case 'snd':
      return wrap(
        <>
          <span className={s.kw}>{t.k === 'fst' ? 'π₁' : 'π₂'}</span> {sub(t.p, 0, !atomic(t.p))}
        </>,
      );
    case 'inl':
    case 'inr':
      return wrap(
        <>
          <span className={s.kw}>{t.k}</span> {sub(t.t, 0, !atomic(t.t))}
        </>,
      );
    case 'abort':
      return wrap(
        <>
          <span className={s.kw}>abort</span> {sub(t.t, 0, !atomic(t.t))}
        </>,
      );
    case 'case':
      return wrap(
        <>
          <span className={s.kw}>case</span> {sub(t.s, 0)} <span className={s.kw}>of</span> <span className={s.kw}>inl</span> <span className={s.bind}>{t.x}</span> ⇒ {sub(t.l, 1)}{' '}
          <span className={s.kw}>|</span> <span className={s.kw}>inr</span> <span className={s.bind}>{t.y}</span> ⇒ {sub(t.r, 2)}
        </>,
      );
  }
}

/* ---------------- widget ---------------- */

const REDEX_NAME: Record<string, string> = {
  app: '$\\to$I seguida de $\\to$E (aplicar una λ)',
  fst: '$\\land$I seguida de $\\land$E$_1$ (proyectar un par)',
  snd: '$\\land$I seguida de $\\land$E$_2$ (proyectar un par)',
  case: '$\\lor$I seguida de $\\lor$E (casos sobre inl o inr)',
};

function at(t: Tm, path: string): Tm {
  const idx = path.split('.').slice(1).map(Number);
  let u = t;
  for (const i of idx) {
    const cs =
      u.k === 'lam' ? [u.body] : u.k === 'app' ? [u.f, u.a] : u.k === 'pair' ? [u.a, u.b] : u.k === 'fst' || u.k === 'snd' ? [u.p] : u.k === 'case' ? [u.s, u.l, u.r] : u.k === 'inl' || u.k === 'inr' || u.k === 'abort' ? [u.t] : [];
    u = cs[i];
  }
  return u;
}

function initBuild(k: BuildKey): { term: Tm; next: number } {
  const b = BUILD[k];
  if (b.init) return { term: b.init(), next: 1 };
  return { term: Hole(0, parseTy(b.goal)), next: 1 };
}

export default function CurryHowardMirror({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [mode, setMode] = useState<'build' | 'norm'>('build');
  const [bk, setBk] = useState<BuildKey>('comp');
  const [hist, setHist] = useState<{ term: Tm; next: number }[]>(() => [initBuild('comp')]);
  const [sel, setSel] = useState<number | null>(0);
  const [nk, setNk] = useState<NormKey>('lemma');
  const [ntrace, setNtrace] = useState<Tm[]>(() => [NORM.lemma.term()]);
  const [hover, setHover] = useState<string | null>(null);

  const cur = hist[hist.length - 1];
  const term = mode === 'build' ? cur.term : ntrace[ntrace.length - 1];
  const tree = useMemo(() => derive(term), [term]);
  const ty = useMemo(() => infer([], term), [term]);
  const open = useMemo(() => (mode === 'build' ? holes(term) : []), [term, mode]);
  const selHole = open.find((h) => h.id === sel) ?? open[0] ?? null;
  const redex = mode === 'norm' ? firstRedex(term) : null;
  const redexKind = redex ? at(term, redex).k : null;

  const moves = useMemo(() => {
    if (!selHole) return [];
    const used = allNames(term);
    for (const b of selHole.ctx) used.add(b.x);
    return movesFor(selHole.ty, selHole.ctx, used, cur.next);
  }, [selHole, term, cur.next]);

  const stillProvable = selHole ? provable(selHole.ctx.map((b) => b.ty), selHole.ty) : true;
  const allProvable = open.every((h) => provable(h.ctx.map((b) => b.ty), h.ty));
  const rootGoal: Ty = mode === 'build' ? parseTy(BUILD[bk].goal) : ty;
  const rootProvable = provable([], rootGoal);

  const resetBuild = (k: BuildKey = bk) => {
    setHist([initBuild(k)]);
    setSel(0);
    setHover(null);
  };
  const resetNorm = (k: NormKey = nk) => {
    setNtrace([NORM[k].term()]);
    setHover(null);
  };

  const apply = (i: number) => {
    if (!selHole) return;
    const m = moves[i];
    const t2 = fillHole(term, selHole.id, m.build);
    const next = cur.next + m.newHoles;
    setHist([...hist, { term: t2, next }]);
    const hs = holes(t2);
    // selecciona el primer hueco nuevo, o el primero que quede
    const fresh = hs.find((h) => h.id >= cur.next);
    setSel(fresh ? fresh.id : hs[0]?.id ?? null);
  };

  const stepOnce = () => {
    const n = stepBeta(term);
    if (n) setNtrace([...ntrace, n]);
  };
  const normalizeAll = () => {
    let t = term;
    const out = [...ntrace];
    for (let i = 0; i < 50; i++) {
      const n = stepBeta(t);
      if (!n) break;
      out.push(n);
      t = n;
    }
    setNtrace(out);
  };

  const v: ViewProps = { english, hover, setHover, selHole: selHole?.id ?? null, onHole: mode === 'build' ? setSel : undefined, redex };

  const done = mode === 'build' && open.length === 0;
  const ctxTex = selHole ? selHole.ctx.map((b) => `${nameTex(b.x)} : ${tyTex(b.ty)}`).join(',\\ ') : '';
  const sizes = ntrace.map((t) => size(t));
  const buildEn: Record<BuildKey, string> = { comp: 'Composition: (A → B) → (B → C) → A → C', k: 'A → B → A', swap: 'A ∧ B → B ∧ A', orswap: 'A ∨ B → B ∨ A', contra: 'Contrapositive: (A → B) → ¬B → ¬A', nnlem: '¬¬(A ∨ ¬A)', peirce: 'Peirce’s law: ((A → B) → A) → A' };
  const normEn: Record<NormKey, { label: string; note: string }> = {
    lemma: { label: 'A lemma used twice', note: 'Prove the lemma $A \\to C$ once and use it twice. Eliminating the cut copies the lemma proof at each use: the tree grows and two new detours appear before all disappear.' },
    id: { label: 'A detour to prove A → A', note: 'Prove $(A \\to A) \\to A$ by assuming $f$ and apply it to a proof of $A \\to A$: two chained detours.' },
    fstpair: { label: 'Build a pair to discard half', note: 'Introduce $\\land$ and immediately eliminate it: reduction keeps the half that is used.' },
    orcase: { label: 'Cases on a newly constructed disjunction', note: 'If the true side of the disjunction is known, case analysis is unnecessary: reduction chooses the branch.' },
    chain: { label: 'A detour that creates another', note: 'Contracting the first detour creates a new one, $(\\lambda x.\\,\\langle x, x\\rangle)\\,a$; contracting it creates another: $\\pi_2$ applied to a pair.' },
  };
  const redexEn: Record<string, string> = { app: '$\\to$I followed by $\\to$E (apply a λ)', fst: '$\\land$I followed by $\\land$E$_1$ (project a pair)', snd: '$\\land$I followed by $\\land$E$_2$ (project a pair)', case: '$\\lor$I followed by $\\lor$E (cases on inl or inr)' };
  const moveEn = (label: string) => label
    .replace('suponer ', 'assume ').replace(' como ', ' as ')
    .replace('demostrar las dos partes', 'prove both parts')
    .replace('demostrar el lado izquierdo', 'prove the left side').replace('demostrar el lado derecho', 'prove the right side')
    .replace('usar ', 'use ').replace('aplicar ', 'apply ').replace('eliminar ', 'eliminate ')
    .replace('un argumento', 'one argument').replace(' argumentos', ' arguments')
    .replace('izquierda', 'left').replace('derecha', 'right')
    .replace('casos sobre ', 'cases on ').replace('desde ', 'from ')
    .replace(/^de (.*?) se sigue cualquier cosa$/, 'anything follows from $1');

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => (mode === 'build' ? resetBuild() : resetNorm())}
      hint={english ? 'Hover over the tree or term: the same piece lights up on both sides. Build by choosing rules for the selected hole, or switch to “Normalize” and reduce.' : 'Pasa el puntero por el árbol o por el término: se ilumina la misma pieza en los dos lados. Construye eligiendo reglas para el hueco seleccionado, o cambia a «Normalizar» y reduce.'}
      controls={
        <>
          <Segmented
            label={english ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'build', label: english ? 'Build' : 'Construir' },
              { value: 'norm', label: english ? 'Normalize' : 'Normalizar' },
            ]}
            onChange={(m) => {
              setMode(m);
              setHover(null);
            }}
          />
          {mode === 'build' ? (
            <>
              <Select
                label={english ? 'Theorem' : 'Teorema'}
                value={bk}
                options={(Object.keys(BUILD) as BuildKey[]).map((k) => ({ value: k, label: english ? buildEn[k] : BUILD[k].label }))}
                onChange={(k) => {
                  setBk(k);
                  resetBuild(k);
                }}
              />
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button
                  onClick={() => {
                    if (hist.length > 1) {
                      const h2 = hist.slice(0, -1);
                      setHist(h2);
                      setSel(holes(h2[h2.length - 1].term)[0]?.id ?? null);
                    }
                  }}
                  disabled={hist.length <= 1}
                >
                  {english ? 'Undo' : 'Deshacer'}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Select
                label={english ? 'Proof with detours' : 'Demostración con desvíos'}
                value={nk}
                options={(Object.keys(NORM) as NormKey[]).map((k) => ({ value: k, label: english ? normEn[k].label : NORM[k].label }))}
                onChange={(k) => {
                  setNk(k);
                  resetNorm(k);
                }}
              />
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button variant="primary" onClick={stepOnce} disabled={!redex}>
                  {english ? 'β step' : 'Paso β'}
                </Button>
                <Button onClick={normalizeAll} disabled={!redex}>
                  {english ? 'To normal form' : 'Hasta la forma normal'}
                </Button>
                <Button onClick={() => ntrace.length > 1 && setNtrace(ntrace.slice(0, -1))} disabled={ntrace.length <= 1}>
                  {english ? 'Undo' : 'Deshacer'}
                </Button>
              </div>
            </>
          )}
        </>
      }
      readouts={
        mode === 'build' ? (
          <>
            <Readout label={english ? 'Open holes' : 'Huecos abiertos'} value={String(open.length)} emphasis />
            <Readout label={english ? 'Rules used' : 'Reglas usadas'} value={String(size(term) - open.length)} />
            {selHole && <Readout label={english ? 'Selected hole' : 'Hueco seleccionado'} value={`${ctxTex ? ctxTex + ' ' : ''}\\vdash\\ ?\\,:\\,${tyTex(selHole.ty)}`} tex />}
            {!done && (
              <Readout
                label={english ? 'Still provable? (G4ip)' : '¿Sigue siendo demostrable? (G4ip)'}
                value={allProvable ? (english ? 'yes, all holes' : 'sí, todos los huecos') : stillProvable ? (english ? 'this one is, another is not' : 'este sí, otro hueco no') : (english ? 'no: dead end' : 'no: callejón sin salida')}
                color={allProvable ? 'var(--success-ink)' : 'var(--danger-ink)'}
              />
            )}
            {done && (
              <Callout tone="good">
                <RichText text={english ? `Proof complete. The type checker accepts the term: $\\vdash t : ${tyTex(ty)}$. Tree and program are the same object.` : `Prueba completa. El verificador de tipos acepta el término: $\\vdash t : ${tyTex(ty)}$. Árbol y programa son el mismo objeto.`} />
              </Callout>
            )}
            {!done && !rootProvable && (
              <Callout tone="warn">
                <RichText text={english ? 'This statement is not provable in intuitionistic logic: G4ip decides this and no sequence of rules closes every hole. The readout says “no” from the start: try building and see that no rule changes it.' : 'Este enunciado no es demostrable en lógica intuicionista: G4ip lo decide y ninguna secuencia de reglas cierra todos los huecos. La lectura de arriba dice «no» desde el principio: prueba a construir y comprueba que ninguna regla la cambia.'} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={english ? 'β steps taken' : 'Pasos β dados'} value={String(ntrace.length - 1)} emphasis />
            <Readout label={english ? 'Detours remaining' : 'Desvíos que quedan'} value={String(countRedexes(term))} color={redex ? 'var(--viz-8)' : 'var(--success-ink)'} />
            <Readout label={english ? 'Tree size (rules)' : 'Tamaño del árbol (reglas)'} value={sizes.join(' → ')} />
            <Readout label={english ? 'Height' : 'Altura'} value={String(height(term))} />
            {redexKind && (
              <div>
                <span className={s.label}>{english ? 'Next detour' : 'Próximo desvío'}</span>
                <RichText text={english ? redexEn[redexKind] : REDEX_NAME[redexKind]} />
              </div>
            )}
            <Callout tone={redex ? 'info' : 'good'}>
              <RichText text={redex ? (english ? normEn[nk].note : NORM[nk].note) : (english ? `Normal form: no detours. The conclusion remains $${tyTex(ty)}$: reduction does not change what is proved.` : `Forma normal: sin desvíos. La conclusión sigue siendo $${tyTex(ty)}$: reducir no cambia lo que se demuestra.`)} />
            </Callout>
          </>
        )
      }
    >
      <div className={s.cq} onMouseLeave={() => setHover(null)}>
        <div className={s.statement}>
          <span className={s.label}>{mode === 'build' ? (english ? 'Statement (type)' : 'Enunciado (tipo)') : (english ? 'What is proved (term type)' : 'Lo que se demuestra (tipo del término)')}</span>
          <Tex>{tyTex(rootGoal)}</Tex>
        </div>
        <div className={s.cols}>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>{english ? 'Natural deduction' : 'Deducción natural'}</span>
              <span>{mode === 'build' ? (english ? 'click a hole to select it' : 'pulsa un hueco para seleccionarlo') : (english ? 'next detour in red' : 'en rojo, el desvío siguiente')}</span>
            </div>
            <div className={s.treeScroll}>
              <div className={s.treeInner}>
                <TreeNode d={tree} v={v} />
              </div>
            </div>
          </div>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>λ-término</span>
              <span>{mode === 'build' ? (english ? 'the same object, written inline' : 'el mismo objeto, escrito en línea') : (english ? 'redex underlined' : 'subrayado, el redex')}</span>
            </div>
            <div className={s.term}>
              <TermView t={term} v={v} />
            </div>
            <div className={s.termType}>
              <RichText text={`${english ? 'type' : 'tipo'}: $${tyTex(ty)}$`} />
            </div>
          </div>
        </div>
        {mode === 'build' && (
              <div className={s.movesBar}>
                <span className={s.label}>{selHole ? <RichText text={`${english ? 'Rules for hole' : 'Reglas para el hueco'} $?: ${tyTex(selHole.ty)}$`} /> : (english ? 'Rules' : 'Reglas')}</span>
                <div className={s.moves}>
                  {done ? (
                    <span className={s.empty}>{english ? 'No holes remain.' : 'No quedan huecos.'}</span>
                  ) : moves.length ? (
                    moves.map((m, i) => (
                      <button key={i} type="button" className={s.chip} onClick={() => apply(i)}>
                        <span className={s.chipRule}>{english && m.rule === 'hipótesis' ? 'hypothesis' : m.rule}</span>
                        <RichText text={english ? moveEn(m.label) : m.label} />
                      </button>
                    ))
                  ) : (
                    <span className={s.empty}>{english ? 'No rule fits: this hole cannot be closed from here.' : 'Ninguna regla encaja: este hueco no se puede cerrar desde aquí.'}</span>
                  )}
                </div>
              </div>
        )}
      </div>
    </Widget>
  );
}
