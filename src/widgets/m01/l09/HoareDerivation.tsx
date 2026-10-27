import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, Tex, ControlGroup } from '@/widgets/kit';
import s from './l09.module.css';
import {
  parseS,
  parseB,
  parseE,
  ParseError,
  substB,
  simpB,
  texB,
  texE,
  codeS,
  codeB,
  texS,
  imp,
  and,
  not,
  cmp,
  vr,
  num,
  pre,
  check,
  conjuncts,
  safeEvalB,
  evalE,
  stateTex,
  varTex,
  Undef,
  type Stmt,
  type BExpr,
  type Expr,
  type Check,
  type State,
} from './lib';

/*
  Interactivo 3 de m01-l09: constructor de derivaciones de Hoare.
  Pregunta: ¿qué hay que demostrar, exactamente, para que un programa con bucle sea correcto?
  El lector construye de arriba abajo (hacia atrás, como un asistente de prueba) el árbol de derivación de un programa
  pequeño. Cada regla abre submetas; cada uso de la consecuencia deja una implicación pendiente que hay que descargar
  (simplificando o con el resolvedor acotado). El invariante se elige entre candidatos (correcto, demasiado débil,
  demasiado fuerte, solo parcial) o se escribe; uno erróneo produce un contraejemplo concreto. La regla de asignación
  «hacia delante» está disponible como trampa: se rechaza con un estado que la refuta.
*/

interface ProgDef {
  id: string;
  label: string;
  pre: string;
  src: string;
  post: string;
  variant: string;
  invs: { src: string; note: string }[];
}

const PROGS: ProgDef[] = [
  {
    id: 'fact',
    label: 'Factorial',
    pre: 'x = n && n >= 0',
    src: 'y := 1; while x > 0 do y := y*x; x := x - 1 end',
    post: 'y = fact(n)',
    variant: 'x',
    invs: [
      { src: 'y * fact(x) = fact(n) && x >= 0', note: 'correcto' },
      { src: 'x >= 0', note: 'demasiado débil' },
      { src: 'y = fact(n)', note: 'demasiado fuerte' },
      { src: 'y * fact(x) = fact(n) && x > 0', note: 'demasiado fuerte, porque exige x > 0 y la última vuelta deja x = 0' },
    ],
  },
  {
    id: 'div',
    label: 'División entera',
    pre: 'x >= 0 && y > 0',
    src: 'q := 0; r := x; while r >= y do r := r - y; q := q + 1 end',
    post: 'x = q*y + r && 0 <= r && r < y',
    variant: 'r',
    invs: [
      { src: 'x = q*y + r && r >= 0 && y > 0', note: 'correcto' },
      { src: 'x = q*y + r && r >= 0', note: 'basta para la parcial' },
      { src: 'x = q*y + r', note: 'demasiado débil' },
      { src: 'x = q*y + r && 0 <= r && r < y', note: 'demasiado fuerte' },
    ],
  },
  {
    id: 'sum',
    label: 'Suma 1 + … + n',
    pre: 'n >= 0',
    src: 'i := 0; s := 0; while i < n do i := i + 1; s := s + i end',
    post: '2*s = n*(n + 1)',
    variant: 'n - i',
    invs: [
      { src: '2*s = i*(i + 1) && i <= n', note: 'correcto' },
      { src: '2*s = i*(i + 1)', note: 'demasiado débil' },
      { src: 'i <= n', note: 'demasiado débil' },
      { src: '2*s = i*(i + 1) && i < n', note: 'demasiado fuerte' },
    ],
  },
];

/** Copia de la orden con el invariante y la variante elegidos en su bucle. */
function annotate(c: Stmt, I: BExpr, V: Expr | null): Stmt {
  switch (c.k) {
    case 'seq':
      return { ...c, ss: c.ss.map((d) => annotate(d, I, V)) };
    case 'if':
      return { ...c, t: annotate(c.t, I, V), e: annotate(c.e, I, V) };
    case 'while':
      return { ...c, inv: I, vari: V, body: annotate(c.body, I, V) };
    default:
      return c;
  }
}

interface Side {
  id: string;
  label: string;
  f: BExpr;
}
interface TNode {
  path: string;
  P: BExpr;
  C: Stmt;
  Q: BExpr;
  rule?: string;
  side: Side[];
  children: TNode[];
}

function ruleName(c: Stmt): string {
  switch (c.k) {
    case 'assign':
      return 'Asignación';
    case 'skip':
      return 'skip';
    case 'seq':
      return 'Secuencia';
    case 'if':
      return 'Condicional';
    case 'while':
      return 'Bucle';
  }
}

function derive(path: string, P: BExpr, C: Stmt, Q: BExpr, applied: Set<string>, total: boolean): TNode {
  const node: TNode = { path, P, C, Q, side: [], children: [] };
  if (!applied.has(path)) return node;
  switch (C.k) {
    case 'assign': {
      const m = Object.fromEntries(C.xs.map((x, i) => [x, C.es[i]]));
      node.rule = 'Asignación + consecuencia';
      node.side.push({ id: `${path}:a`, label: 'P ⇒ Q[e/x]', f: imp(P, substB(Q, m)) });
      break;
    }
    case 'skip':
      node.rule = 'skip + consecuencia';
      node.side.push({ id: `${path}:s`, label: 'P ⇒ Q', f: imp(P, Q) });
      break;
    case 'seq': {
      const first = C.ss[0];
      const rest: Stmt = C.ss.length === 2 ? C.ss[1] : { k: 'seq', id: C.id, ss: C.ss.slice(1) };
      const R = simpB(pre(rest, Q, [], total));
      node.rule = 'Secuencia';
      node.children.push(derive(`${path}0`, P, first, R, applied, total), derive(`${path}1`, R, rest, Q, applied, total));
      break;
    }
    case 'if':
      node.rule = 'Condicional';
      node.children.push(derive(`${path}0`, and(P, C.b), C.t, Q, applied, total), derive(`${path}1`, and(P, not(C.b)), C.e, Q, applied, total));
      break;
    case 'while': {
      const I = C.inv!;
      node.rule = total ? 'Bucle total + consecuencia' : 'Bucle + consecuencia';
      node.side.push({ id: `${path}:i`, label: 'P ⇒ I (entrada)', f: imp(P, I) });
      node.side.push({ id: `${path}:x`, label: 'I ∧ ¬b ⇒ Q (salida)', f: imp(and(I, not(C.b)), Q) });
      if (total && C.vari) {
        node.side.push({ id: `${path}:b`, label: 'I ∧ b ⇒ V ≥ 0 (cota)', f: imp(and(I, C.b), cmp('≥', C.vari, num(0))) });
        node.children.push(derive(`${path}0`, and(and(I, C.b), cmp('=', C.vari, vr('v0'))), C.body, and(I, cmp('<', C.vari, vr('v0'))), applied, total));
      } else {
        node.children.push(derive(`${path}0`, and(I, C.b), C.body, I, applied, total));
      }
      break;
    }
  }
  return node;
}

function collect(n: TNode, open: TNode[], sides: Side[]) {
  if (!n.rule) open.push(n);
  sides.push(...n.side);
  for (const c of n.children) collect(c, open, sides);
}

type Disch = 'simp' | 'solver';

/** Lectura del contraejemplo: la primera conjunción de la conclusión que es falsa, con sus dos lados. */
function readCounterexample(f: BExpr, st: State): string | null {
  if (f.k !== 'imp') return null;
  for (const c of conjuncts(f.b)) {
    const v = safeEvalB(c, st);
    if (v === false) {
      if (c.k === 'cmp') {
        try {
          const a = evalE(c.a, st);
          const b = evalE(c.b, st);
          return `falla $${texB(c)}$: el lado izquierdo vale $${a}$ y el derecho $${b}$`;
        } catch (e) {
          if (!(e instanceof Undef)) throw e;
        }
      }
      return `falla $${texB(c)}$`;
    }
  }
  return null;
}

function SideRow({ sd, res, how, onSimp, onSolve }: { sd: Side; res: Check; how?: Disch; onSimp: () => void; onSolve: () => void }) {
  const simp = simpB(sd.f);
  const trivial = res.status === 'trivial';
  let chip: ReactNode;
  if (trivial && how) chip = <span className={s.chip} data-tone="ok">descargada al simplificar</span>;
  else if (how === 'simp') chip = <span className={s.chip} data-tone="open">queda algo: al resolvedor</span>;
  else if (how === 'solver')
    chip =
      res.status === 'counter' ? (
        <span className={s.chip} data-tone="bad">
          contraejemplo
        </span>
      ) : (
        <span className={s.chip} data-tone="ok">
          {trivial ? 'descargada al simplificar' : `sin contraejemplo en [−${res.D}, ${res.D}]^${res.vars.length}`}
        </span>
      );
  else chip = <span className={s.chip}>pendiente</span>;
  const shown = how === 'simp' && !trivial ? simp : sd.f;
  return (
    <div className={s.vc} data-status={how ? (res.status === 'counter' && how === 'solver' ? 'bad' : trivial || how === 'solver' ? 'ok' : undefined) : undefined}>
      <div className={s.vcHead}>
        <span>{sd.label}</span>
        {chip}
      </div>
      <div className={s.vcBody}>
        <Tex>{texB(shown)}</Tex>
      </div>
      {how === 'solver' && res.status === 'counter' && res.cex && (
        <div className={s.cex}>
          <RichText text={`Contraejemplo: $${stateTex(res.cex, res.vars)}$. ${readCounterexample(sd.f, res.cex) ?? ''}.`} />
        </div>
      )}
      {!(how === 'solver' || (how === 'simp' && trivial)) && (
        <div className={s.actions}>
          {how !== 'simp' && (
            <button type="button" className={s.smallBtn} onClick={onSimp}>
              Simplificar
            </button>
          )}
          <button type="button" className={s.smallBtn} data-primary="" onClick={onSolve}>
            Al resolvedor
          </button>
        </div>
      )}
    </div>
  );
}

const INITIAL = ['r', 'r1'];

export default function HoareDerivation() {
  const [progId, setProgId] = useState('fact');
  const [invIdx, setInvIdx] = useState('0');
  const [custom, setCustom] = useState('');
  const [mode, setMode] = useState<'partial' | 'total'>('total');
  const [applied, setApplied] = useState<Set<string>>(() => new Set(INITIAL));
  const [disch, setDisch] = useState<Record<string, Disch>>({});
  const [forward, setForward] = useState<Record<string, string>>({});

  const prog = PROGS.find((p) => p.id === progId)!;
  const total = mode === 'total';

  const customParsed = useMemo(() => {
    if (invIdx !== 'custom') return null;
    try {
      return { f: parseB(custom || 'true') };
    } catch (e) {
      if (e instanceof ParseError) return { err: e.message };
      throw e;
    }
  }, [invIdx, custom]);

  const base = useMemo(() => ({ P: parseB(prog.pre), C: parseS(prog.src), Q: parseB(prog.post), V: parseE(prog.variant) }), [prog]);
  const I: BExpr = useMemo(() => (invIdx === 'custom' ? (customParsed?.f ?? parseB('true')) : parseB(prog.invs[Number(invIdx)].src)), [invIdx, customParsed, prog]);
  const C = useMemo(() => annotate(base.C, I, total ? base.V : null), [base, I, total]);

  const tree = useMemo(() => derive('r', base.P, C, base.Q, applied, total), [base, C, applied, total]);
  const open: TNode[] = [];
  const sides: Side[] = [];
  collect(tree, open, sides);
  const results = useMemo(() => Object.fromEntries(sides.map((sd) => [sd.id, check(sd.f)])), [tree]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetProof = (keepApplied = false) => {
    if (!keepApplied) setApplied(new Set(INITIAL));
    setDisch({});
    setForward({});
  };
  const reset = () => {
    setProgId('fact');
    setInvIdx('0');
    setCustom('');
    setMode('total');
    resetProof();
  };

  const applyAll = () => {
    const next = new Set(applied);
    const walk = (n: TNode) => {
      next.add(n.path);
    };
    // aplica todas las reglas hasta que no quede ninguna meta abierta (el árbol es finito)
    for (let it = 0; it < 12; it++) {
      const t = derive('r', base.P, C, base.Q, next, total);
      const o: TNode[] = [];
      collect(t, o, []);
      if (!o.length) break;
      o.forEach(walk);
    }
    setApplied(next);
  };
  const solveAll = () => setDisch((d) => ({ ...d, ...Object.fromEntries(sides.map((sd) => [sd.id, 'solver' as Disch])) }));

  const solved = sides.filter((sd) => disch[sd.id] === 'solver' || (disch[sd.id] === 'simp' && results[sd.id].status === 'trivial'));
  const bad = solved.filter((sd) => disch[sd.id] === 'solver' && results[sd.id].status === 'counter');
  const complete = open.length === 0 && solved.length === sides.length && bad.length === 0;

  const tryForward = (n: TNode) => {
    if (n.C.k !== 'assign') return;
    const m = Object.fromEntries(n.C.xs.map((x, i) => [x, n.C.k === 'assign' ? n.C.es[i] : num(0)]));
    const fwd = substB(n.P, m);
    // {P} x := e {P[e/x]} es válida si y solo si P ⇒ P[e/x][e/x]
    const res = check(imp(n.P, substB(fwd, m)));
    const msg =
      res.status === 'counter' && res.cex
        ? (() => {
            const after: State = { ...res.cex };
            n.C.k === 'assign' && n.C.xs.forEach((x, i) => (after[x] = evalE((n.C as Extract<Stmt, { k: 'assign' }>).es[i], res.cex!)));
            return `Rechazada. La regla hacia delante afirmaría $\\{P\\}\\ ${texS(n.C)}\\ \\{P[e/x]\\}$ con $P[e/x] \\equiv ${texB(simpB(fwd))}$. Pero desde $${stateTex(res.cex, res.vars)}$, que cumple $P$, se llega a $${stateTex(after, res.vars)}$, donde $P[e/x]$ es falsa.`;
          })()
        : `Aquí la regla no se delata: la tripleta que produce no tiene contraejemplo en la caja probada (si la variable asignada no aparece en $P$, $P[e/x]$ es la propia $P$ y la tripleta es válida). Pero la regla es incorrecta en general: con $\\{x = 5\\}\\ x := x + 1$ llevaría a $\\{x + 1 = 5\\}$. Pruébala en una meta donde la variable asignada aparezca en la precondición.`;
    setForward((f) => ({ ...f, [n.path]: msg }));
  };

  const renderNode = (n: TNode): ReactNode => {
    const isOpen = !n.rule;
    return (
      <div key={n.path} className={s.node} data-open={isOpen || undefined}>
        <div className={s.nodeHead}>
          {n.rule ? <span className={s.rule}>{n.rule}</span> : <span className={s.chip} data-tone="open">meta abierta</span>}
        </div>
        <div className={s.triple}>
          <Tex>{`\\{${texB(simpB(n.P))}\\}`}</Tex>
        </div>
        <div className={s.code} style={{ display: 'block', paddingLeft: '0.6rem' }}>
          {codeS(n.C)}
        </div>
        <div className={s.triple}>
          <Tex>{`\\{${texB(simpB(n.Q))}\\}`}</Tex>
        </div>
        {isOpen && (
          <div className={s.actions}>
            <button type="button" className={s.smallBtn} data-primary="" onClick={() => setApplied((a) => new Set([...a, n.path]))}>
              Aplicar {ruleName(n.C)}
              {n.C.k === 'while' ? ' con el invariante elegido' : ''}
            </button>
            {n.C.k === 'assign' && (
              <button type="button" className={s.smallBtn} data-warn="" onClick={() => tryForward(n)}>
                Asignación hacia delante
              </button>
            )}
          </div>
        )}
        {forward[n.path] && isOpen && (
          <div style={{ marginTop: '0.4rem' }}>
            <Callout tone="warn">
              <RichText text={forward[n.path]} />
            </Callout>
          </div>
        )}
        {n.side.length > 0 && (
          <div className={s.side}>
            {n.side.map((sd) => (
              <SideRow
                key={sd.id}
                sd={sd}
                res={results[sd.id]}
                how={disch[sd.id]}
                onSimp={() => setDisch((d) => ({ ...d, [sd.id]: 'simp' }))}
                onSolve={() => setDisch((d) => ({ ...d, [sd.id]: 'solver' }))}
              />
            ))}
          </div>
        )}
        {n.children.length > 0 && <div className={s.children}>{n.children.map(renderNode)}</div>}
      </div>
    );
  };

  // las etiquetas no dicen cuál es el bueno: eso lo descubre el resolvedor
  const invOptions = [...prog.invs.map((iv, i) => ({ value: String(i), label: `${'ABCD'[i]}: ${codeB(parseB(iv.src))}` })), { value: 'custom', label: 'Escribe el tuyo…' }];
  const note = invIdx === 'custom' ? null : prog.invs[Number(invIdx)].note;

  return (
    <Widget
      onReset={reset}
      hint="Aplica reglas a las metas abiertas y descarga las implicaciones. Cambia el invariante: uno erróneo deja una implicación con contraejemplo."
      controls={
        <>
          <Select
            label="Programa"
            value={progId}
            options={PROGS.map((p) => ({ value: p.id, label: p.label }))}
            onChange={(id) => {
              setProgId(id);
              setInvIdx('0');
              resetProof();
            }}
          />
          <Select
            label="Invariante del bucle"
            value={invIdx}
            options={invOptions}
            onChange={(v) => {
              setInvIdx(v);
              resetProof(true);
            }}
          />
          {invIdx === 'custom' && (
            <div>
              <input
                className={s.textInput}
                value={custom}
                placeholder="p. ej. y * fact(x) = fact(n)"
                spellCheck={false}
                aria-label="Invariante propio"
                onChange={(e) => {
                  setCustom(e.target.value);
                  resetProof(true);
                }}
              />
              {customParsed?.err && <div className={s.error}>{customParsed.err}</div>}
            </div>
          )}
          <ControlGroup title="Corrección">
            <Segmented
              value={mode}
              options={[
                { value: 'partial', label: 'parcial' },
                { value: 'total', label: 'total' },
              ]}
              onChange={(m) => {
                setMode(m);
                resetProof(true);
              }}
            />
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={applyAll} disabled={open.length === 0}>
              Aplicar todas las reglas
            </Button>
            <Button variant="primary" onClick={solveAll} disabled={sides.length === 0}>
              Todo al resolvedor
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Metas abiertas" value={String(open.length)} />
          <Readout label="Implicaciones descargadas" value={`${solved.length - bad.length} de ${sides.length}`} />
          <Readout label="Con contraejemplo" value={String(bad.length)} emphasis={bad.length > 0} />
          {total && <Readout label="Variante" value={prog.variant.replace('-', '−')} />}
          {complete && (
            <Callout tone="good">
              <RichText text={`Derivación cerrada: ${total ? 'corrección total' : 'corrección parcial'} con el invariante elegido. Las implicaciones son fórmulas de primer orden sobre $\\Z$; aquí se han comprobado en una caja, y Z3 las demuestra en general.`} />
            </Callout>
          )}
          {bad.length > 0 && (
            <Callout tone="warn">
              <RichText text={`La derivación no se cierra: «${bad[0].label}» tiene un contraejemplo.${note ? ` Diagnóstico de este candidato: ${note}.` : ''} Con ese invariante, la regla del bucle no se puede usar.`} />
            </Callout>
          )}
        </>
      }
    >
      <div className={s.cq}>
        <div className={s.cardTitle}>
          <span>Árbol de derivación</span>
          <span>
            <RichText text={`$I \\equiv ${texB(I)}$${total ? `, variante $${texE(base.V)}$` : ''}`} />
          </span>
        </div>
        <div className={s.tree}>{renderNode(tree)}</div>
        <p className={s.muted} style={{ marginTop: 'var(--s-2)' }}>
          <RichText text={`La raíz está arriba y cada regla cuelga sus premisas debajo. $${varTex('v0')}$ es una variable fantasma: el valor de la variante al empezar una vuelta. Convenio de los verificadores: $n! = 1$ si $n \\le 0$.`} />
        </p>
      </div>
    </Widget>
  );
}
