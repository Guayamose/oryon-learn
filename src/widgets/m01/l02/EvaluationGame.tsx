import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Toggle, Button, Readout, Callout, RichText, Tex, ControlGroup, rng, useWidth } from '@/widgets/kit';
import { GraphView, NODE_NAMES, evalF, parseFormula, structFromEdges, toTex, type Formula, type Struct } from './lib';

/*
  Interactivo 1 de m01-l02: el juego de evaluación de Hintikka.
  Pregunta: ¿qué significa que una fórmula con cuantificadores alternados sea verdadera?
  El lector juega contra la máquina sobre un grafo de cuatro nodos. El verificador elige los valores de las variables
  cuantificadas existencialmente y el refutador los de las universales; al final se mira la fórmula sin cuantificadores.
  La máquina juega de forma óptima: el lector solo gana si su bando tiene estrategia ganadora, y eso ocurre exactamente
  cuando la fórmula es verdadera (verificador) o falsa (refutador). La tabla muestra φ(x, y) para todos los pares:
  ∀x∃y es «cada fila tiene una casilla verdadera» y ∃y∀x, con las filas indexadas por y, «hay una fila entera verdadera».
*/

type StructKey = 'ciclo' | 'sumidero' | 'hueco' | 'estrella';
const STRUCTS: Record<StructKey, { label: string; edges: [number, number][] }> = {
  ciclo: { label: 'Ciclo a → b → c → d → a', edges: [[0, 1], [1, 2], [2, 3], [3, 0]] },
  sumidero: { label: 'Todos apuntan a d', edges: [[0, 3], [1, 3], [2, 3], [3, 3], [0, 1]] },
  hueco: { label: 'Triángulo con una salida', edges: [[0, 1], [1, 2], [2, 0], [0, 3]] },
  estrella: { label: 'Estrella desde a', edges: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 1]] },
};

type FormKey = 'AE' | 'EA' | 'AEpred' | 'dominante' | 'asim' | 'sim' | 'mutua';
const FORMULAS: Record<FormKey, { label: string; src: string; gloss: string }> = {
  AE: { label: '∀x ∃y E(x, y)', src: '∀x ∃y E(x, y)', gloss: 'todo nodo tiene un sucesor' },
  EA: { label: '∃y ∀x E(x, y)', src: '∃y ∀x E(x, y)', gloss: 'hay un nodo al que apuntan todos' },
  AEpred: { label: '∀y ∃x E(x, y)', src: '∀y ∃x E(x, y)', gloss: 'todo nodo tiene un predecesor' },
  dominante: { label: '∃x ∀y (x = y ∨ E(x, y))', src: '∃x ∀y (x = y ∨ E(x, y))', gloss: 'un nodo apunta a todos los demás' },
  asim: { label: '∀x ∃y (E(x, y) ∧ ¬E(y, x))', src: '∀x ∃y (E(x, y) ∧ ¬E(y, x))', gloss: 'todo nodo tiene un sucesor que no le devuelve la arista' },
  sim: { label: '∀x ∀y (E(x, y) → E(y, x))', src: '∀x ∀y (E(x, y) → E(y, x))', gloss: 'la relación es simétrica' },
  mutua: { label: '∃x ∃y (E(x, y) ∧ E(y, x))', src: '∃x ∃y (E(x, y) ∧ E(y, x))', gloss: 'hay una arista de ida y vuelta (o un bucle)' },
};

type Role = 'V' | 'R';
const ROLE_NAME: Record<Role, string> = { V: 'verificador', R: 'refutador' };
const ROLE_COLOR: Record<Role, string> = { V: 'var(--viz-1)', R: 'var(--viz-8)' };
const N = 4;

interface Game {
  prefix: { q: 'all' | 'ex'; v: string }[];
  matrix: Formula;
  full: Formula;
}

function analyse(src: string): Game {
  const r = parseFormula(src);
  if (!r.ok) throw new Error(r.error);
  const prefix: Game['prefix'] = [];
  let g: Formula = r.f;
  while (g.k === 'all' || g.k === 'ex') {
    prefix.push({ q: g.k, v: g.v });
    g = g.f;
  }
  return { prefix, matrix: g, full: r.f };
}

const cellBase: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 0,
  height: 34,
  borderRadius: 6,
  font: '600 0.85rem var(--font-sans)',
};

export default function EvaluationGame({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [sKey, setSKey] = useState<StructKey>('ciclo');
  const [fKey, setFKey] = useState<FormKey>('AE');
  const [role, setRole] = useState<Role>('V');
  const [moves, setMoves] = useState<number[]>([]);
  const [showTarski, setShowTarski] = useState(false);
  const [showStrategy, setShowStrategy] = useState(false);
  const [score, setScore] = useState({ you: 0, machine: 0 });
  const [gameId, setGameId] = useState(0);
  const counted = useRef(-1);
  const rand = useRef(rng(7));
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 560;

  const M: Struct = useMemo(() => structFromEdges(N, STRUCTS[sKey].edges), [sKey]);
  const game = useMemo(() => analyse(FORMULAS[fKey].src), [fKey]);
  const [v1, v2] = [game.prefix[0].v, game.prefix[1].v];

  /** valor de la subpartida que empieza en el nivel `level` con las jugadas `ms` */
  const value = (level: number, ms: number[]): boolean => {
    if (level === game.prefix.length) {
      const env: Record<string, number> = {};
      game.prefix.forEach((p, i) => (env[p.v] = ms[i]));
      return evalF(game.matrix, M, env);
    }
    const vals = Array.from({ length: N }, (_, d) => value(level + 1, [...ms, d]));
    return game.prefix[level].q === 'ex' ? vals.some(Boolean) : vals.every(Boolean);
  };
  const truth = value(0, []);
  const level = moves.length;
  const done = level === game.prefix.length;
  const mover: Role | null = done ? null : game.prefix[level].q === 'ex' ? 'V' : 'R';
  const machine: Role = role === 'V' ? 'R' : 'V';
  const result = done ? value(level, moves) : null;
  const winner: Role | null = result === null ? null : result ? 'V' : 'R';

  // jugadas que ganan para quien mueve
  const winning = new Set<number>();
  if (mover) for (let d = 0; d < N; d++) if (value(level + 1, [...moves, d]) === (mover === 'V')) winning.add(d);

  const newGame = () => {
    setMoves([]);
    setGameId((g) => g + 1);
  };
  const reset = () => {
    setSKey('ciclo');
    setFKey('AE');
    setRole('V');
    setShowTarski(false);
    setShowStrategy(false);
    setScore({ you: 0, machine: 0 });
    rand.current = rng(7);
    newGame();
  };

  // la máquina juega de forma óptima (con desempate aleatorio)
  useEffect(() => {
    if (!mover || mover !== machine) return;
    const opts = [...winning];
    const pool = opts.length ? opts : Array.from({ length: N }, (_, d) => d);
    const pick = pool[Math.floor(rand.current.uniform() * pool.length)];
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setMoves((m) => (m.length === level ? [...m, pick] : m)), reduce ? 0 : 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, mover, machine, gameId, sKey, fKey]);

  useEffect(() => {
    if (winner && counted.current !== gameId) {
      counted.current = gameId;
      setScore((s) => (winner === role ? { ...s, you: s.you + 1 } : { ...s, machine: s.machine + 1 }));
    }
  }, [winner, gameId, role]);

  const play = (d: number) => {
    if (mover !== role) return;
    setMoves((m) => [...m, d]);
  };

  // estado actual de la fórmula, con las variables ya elegidas sustituidas
  const env: Record<string, number> = {};
  moves.forEach((d, i) => (env[game.prefix[i].v] = d));
  let rest: Formula = game.full;
  for (let i = 0; i < level; i++) if (rest.k === 'all' || rest.k === 'ex') rest = rest.f;
  const restTex = toTex(rest, env);
  const restTruth = done ? result : value(level, moves);

  // etiquetas de variable sobre el grafo
  const tags = new Map<number, { text: string; color: string }[]>();
  moves.forEach((d, i) => {
    const who: Role = game.prefix[i].q === 'ex' ? 'V' : 'R';
    const a = tags.get(d) ?? [];
    a.push({ text: game.prefix[i].v, color: ROLE_COLOR[who] });
    tags.set(d, a);
  });
  const support = new Set<string>();
  const missing = new Set<string>();
  if (done && game.matrix.k !== 'eq') {
    // aristas que el átomo final consulta
    const collect = (g: Formula) => {
      if (g.k === 'E') {
        const i = g.a.k === 'var' ? env[g.a.name] : g.a.idx;
        const j = g.b.k === 'var' ? env[g.b.name] : g.b.idx;
        (M.E[i][j] ? support : missing).add(`${i},${j}`);
      } else if (g.k === 'not') collect(g.f);
      else if (g.k === 'and' || g.k === 'or' || g.k === 'imp' || g.k === 'iff') {
        collect(g.l);
        collect(g.r);
      }
    };
    collect(game.matrix);
  }

  const log: string[] = moves.map((d, i) => {
    const who: Role = game.prefix[i].q === 'ex' ? 'V' : 'R';
    const you = who === role ? (en ? ' (you)' : ' (tú)') : '';
    return `${who === 'V' ? tr("Verificador") : tr("Refutador")}${you}: $${game.prefix[i].v} = \\mathsf{${NODE_NAMES[d]}}$`;
  });

  // tabla φ(v1, v2): filas = primera variable cuantificada, columnas = segunda
  const cell = (i: number, j: number) => {
    const e: Record<string, number> = { [v1]: i, [v2]: j };
    return evalF(game.matrix, M, e);
  };
  const innerQ = game.prefix[1].q;
  const outerQ = game.prefix[0].q;
  const rowVal = (i: number) => {
    const vals = Array.from({ length: N }, (_, j) => cell(i, j));
    return innerQ === 'ex' ? vals.some(Boolean) : vals.every(Boolean);
  };
  const qTex = (q: 'all' | 'ex', v: string) => `${q === 'all' ? '\\forall' : '\\exists'} ${v}`;
  const cols = `minmax(0, 0.9fr) repeat(${N}, minmax(0, 1fr))${showTarski ? ' minmax(0, 1.1fr)' : ''}`;

  const status = (() => {
    if (!done) {
      if (mover === role) return { tone: 'info' as const, text: en ? `Your turn: choose a value for $${game.prefix[level].v}$ by clicking a node.` : `Te toca: elige un valor para $${game.prefix[level].v}$ pulsando un nodo.` };
      return { tone: 'info' as const, text: en ? `The machine, as ${tr(ROLE_NAME[machine])}, is choosing $${game.prefix[level].v}$...` : `La máquina, como ${ROLE_NAME[machine]}, está eligiendo $${game.prefix[level].v}$...` };
    }
    const youWon = winner === role;
    const youHad = (role === 'V') === truth;
    if (youWon) return { tone: 'good' as const, text: youHad ? `${en ? 'You won. Your side had a winning strategy: the formula is' : 'Has ganado. Tu bando tenía estrategia ganadora: la fórmula es'} ${truth ? tr("verdadera") : tr("falsa")}.` : tr("Has ganado.") };
    if (youHad) return { tone: 'warn' as const, text: en ? `You lost, but your side had a winning strategy (the formula is ${truth ? tr("verdadera") : tr("falsa")}). Enable “Show winning moves” and try again.` : `Has perdido, pero tu bando tenía estrategia ganadora (la fórmula es ${truth ? tr("verdadera") : tr("falsa")}). Activa «Mostrar jugadas ganadoras» y repite.` };
    return { tone: 'warn' as const, text: en ? `You lost and no winning strategy existed: the formula is ${truth ? tr("verdadera") : tr("falsa")}, so the ${truth ? tr("verificador") : tr("refutador")} wins against any play. Change sides or formula.` : `Has perdido, y no había nada que hacer: la fórmula es ${truth ? tr("verdadera") : tr("falsa")}, así que el ${truth ? tr("verificador") : tr("refutador")} gana contra cualquier jugada. Cambia de bando o de fórmula.` };
  })();

  const graphW = narrow ? Math.min(width, 320) : 270;
  const graphH = narrow ? 240 : 270;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Juega una partida, cambia de fórmula y vuelve a jugar. La máquina juega siempre lo mejor posible: ¿cuándo puedes ganarle?")}
      controls={
        <>
          <Select label={tr("Grafo")} value={sKey} options={(Object.keys(STRUCTS) as StructKey[]).map((k) => ({ value: k, label: tr(STRUCTS[k].label) }))} onChange={(k) => { setSKey(k); newGame(); }} />
          <Select label={tr("Fórmula")} value={fKey} options={(Object.keys(FORMULAS) as FormKey[]).map((k) => ({ value: k, label: FORMULAS[k].label }))} onChange={(k) => { setFKey(k); newGame(); }} />
          <Segmented label={tr("Juegas como")} value={role} options={[{ value: 'V', label: tr("Verificador (∃)") }, { value: 'R', label: tr("Refutador (∀)") }]} onChange={(r) => { setRole(r); newGame(); }} />
          <ControlGroup>
            <Toggle label={tr("Mostrar jugadas ganadoras")} checked={showStrategy} onChange={setShowStrategy} />
            <Toggle label={tr("Mostrar el cálculo de Tarski")} checked={showTarski} onChange={setShowTarski} />
          </ControlGroup>
          <Button variant="primary" onClick={newGame}>{""}{tr("Nueva partida")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Marcador")} value={`${en ? "you" : "tú"} ${score.you} · ${en ? "machine" : "máquina"} ${score.machine}`} />
          {(showTarski || done) && <Readout label={tr("Valor de verdad")} value={truth ? tr("verdadera") : tr("falsa")} emphasis />}
          {showTarski && <Readout label={tr("Estrategia ganadora del")} value={truth ? tr("verificador") : tr("refutador")} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '0.84rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
          <RichText text={`$${toTex(game.full)}$: ${tr(FORMULAS[fKey].gloss)}.`} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.4rem 0.8rem', marginBottom: '0.4rem', minHeight: 40 }}>
          <span style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{done ? 'Final' : tr("Queda por decidir")}</span>
          <span style={{ fontSize: '1.08rem', overflowX: 'auto', maxWidth: '100%' }}>
            <Tex>{restTex}</Tex>
          </span>
          {restTruth !== null && (showTarski || done) && (
            <span style={{ font: '600 0.78rem var(--font-sans)', color: restTruth ? 'var(--success-ink)' : 'var(--danger-ink)' }}>{restTruth ? tr("verdadera") : tr("falsa")}</span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${graphW}px minmax(0, 1fr)`, gap: '0.75rem 1.25rem', alignItems: 'start' }}>
          <div style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}>
            <GraphView
              M={M}
              width={graphW}
              height={graphH}
              tags={tags}
              support={support}
              missing={missing}
              offered={mover === role ? (showStrategy ? winning : new Set([0, 1, 2, 3])) : undefined}
              onNode={mover === role ? play : undefined}
              ariaLabel={tr("Grafo de cuatro nodos sobre el que se juega")}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            {mover === role && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', marginBottom: '0.6rem' }}>
                <span style={{ font: '600 0.82rem var(--font-sans)', color: ROLE_COLOR[role] }}>
                  <RichText text={`${en ? 'Choose' : 'Elige'} $${game.prefix[level].v}$:`} />
                </span>
                {Array.from({ length: N }, (_, d) => (
                  <Button key={d} onClick={() => play(d)} title={showStrategy ? (winning.has(d) ? tr("jugada ganadora") : tr("jugada perdedora")) : undefined}>
                    {NODE_NAMES[d]}
                    {showStrategy ? (winning.has(d) ? ' ✓' : ' ✗') : ''}
                  </Button>
                ))}
              </div>
            )}
            <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
              <RichText text={`${en ? 'Quantifier-free formula for each pair: rows' : 'Fórmula sin cuantificadores para cada par: filas'} $${v1}$, ${en ? 'columns' : 'columnas'} $${v2}$`} />
            </div>
            <div role="table" aria-label={tr("Valores de la fórmula sin cuantificadores")} style={{ display: 'grid', gridTemplateColumns: cols, gap: 4 }}>
              <div />
              {Array.from({ length: N }, (_, j) => (
                <div key={`h${j}`} style={{ ...cellBase, height: 24, color: 'var(--ink-2)' }}>
                  <RichText text={`$${v2} = \\mathsf{${NODE_NAMES[j]}}$`} />
                </div>
              ))}
              {showTarski && (
                <div style={{ ...cellBase, height: 24, color: 'var(--ink)' }}>
                  <RichText text={`$${qTex(innerQ, v2)}$`} />
                </div>
              )}
              {Array.from({ length: N }, (_, i) => {
                const rowChosen = moves.length >= 1 && moves[0] === i;
                const rowOff = moves.length >= 1 && !rowChosen;
                return [
                  <div key={`r${i}`} style={{ ...cellBase, color: 'var(--ink-2)', justifyContent: 'flex-end', paddingRight: 4 }}>
                    <RichText text={`$${v1} = \\mathsf{${NODE_NAMES[i]}}$`} />
                  </div>,
                  ...Array.from({ length: N }, (_, j) => {
                    const v = cell(i, j);
                    const chosen = rowChosen && moves.length === 2 && moves[1] === j;
                    return (
                      <div
                        key={`c${i}${j}`}
                        role="cell"
                        aria-label={`${v1}=${NODE_NAMES[i]}, ${v2}=${NODE_NAMES[j]}: ${v ? tr("verdadera") : tr("falsa")}`}
                        style={{
                          ...cellBase,
                          background: v ? 'color-mix(in srgb, var(--viz-3) 24%, var(--viz-surface))' : 'var(--surface-2)',
                          color: v ? 'var(--ink)' : 'var(--ink-3)',
                          opacity: rowOff ? 0.35 : 1,
                          outline: chosen ? `2.5px solid ${winner ? ROLE_COLOR[winner] : 'var(--accent)'}` : rowChosen ? '1.5px solid var(--line-strong)' : 'none',
                          outlineOffset: -1,
                        }}
                      >
                        {v ? '✓' : '✗'}
                      </div>
                    );
                  }),
                  showTarski ? (
                    <div key={`s${i}`} style={{ ...cellBase, border: '1.5px solid var(--line-strong)', color: rowVal(i) ? 'var(--success-ink)' : 'var(--danger-ink)', opacity: rowOff ? 0.35 : 1 }}>
                      {rowVal(i) ? '✓' : '✗'}
                    </div>
                  ) : null,
                ];
              })}
            </div>
            {showTarski && (
              <div style={{ marginTop: '0.45rem', font: '0.82rem var(--font-sans)', color: 'var(--ink-2)' }}>
                <RichText
                  text={`${en ? 'Column' : 'La columna'} $${qTex(innerQ, v2)}$ ${en ? 'summarizes each row' : 'resume cada fila'} (${innerQ === 'ex' ? tr("alguna casilla verdadera") : tr("todas verdaderas")}); $${qTex(outerQ, v1)}$ ${en ? 'summarizes that column' : 'resume esa columna'} (${outerQ === 'ex' ? tr("alguna fila") : tr("todas las filas")}): ${truth ? tr("**verdadera**") : tr("**falsa**")}.`}
                />
              </div>
            )}
            <ol style={{ margin: '0.6rem 0 0', paddingLeft: '1.2rem', font: '0.84rem var(--font-sans)', color: 'var(--ink)', minHeight: 60 }}>
              {log.map((l, i) => (
                <li key={i}>
                  <RichText text={l} />
                </li>
              ))}
              {done && (
                <li style={{ fontWeight: 650, color: winner === 'V' ? ROLE_COLOR.V : ROLE_COLOR.R }}>
                  <RichText text={`$${toTex(game.matrix, env)}$ ${en ? 'is' : 'es'} ${result ? tr("verdadera") : tr("falsa")}: ${en ? 'the' : 'gana el'} ${winner === 'V' ? tr("verificador") : tr("refutador")}${en ? ' wins' : ''}.`} />
                </li>
              )}
            </ol>
          </div>
        </div>
      </div>
    </Widget>
  );
}
