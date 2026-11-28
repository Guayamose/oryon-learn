import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Legend, Callout, LiveTex, RichText, useWidth, useNarrow, rng, VIZ, r2 } from '@/widgets/kit';
import { qbfTree, winningStrategy, clauseStatus, cnfValue, type Clause } from './lib';

/*
  Interactivo 3 de m08-l29: TQBF como juego.
  Pregunta: ¿por qué decidir una fórmula cuantificada es lo mismo que decidir quién gana un juego?
  El lector juega como ∃ (o como ∀) contra la máquina, que juega de forma óptima por minimax. Debajo, el árbol de juego
  completo: hojas con el valor de φ, nodos ∃ como OR y ∀ como AND. La fórmula es verdadera si y solo si ∃ tiene una
  estrategia ganadora, un subárbol con 2^(número de ∀) hojas: un certificado exponencial, no uno corto como en NP.
*/

type Preset = 'verdadera' | 'falsa' | 'azar';
type Q = 'E' | 'A';
const QUANT: Q[] = ['E', 'A', 'E', 'A'];
const N = QUANT.length;

const PRESETS: Record<Exclude<Preset, 'azar'>, Clause[]> = {
  // x1 = 1 obligado; después x3 = ¬x2 gana contra cualquier x4
  verdadera: [[1, 2], [-2, -3], [2, 3, -4]],
  // satisfacible como SAT, pero ∀ gana: x2 = 1 fuerza x3 = 0 y luego x4 = 0
  falsa: [[1, 2], [-2, -3], [3, 4]],
};

function randomFormula(seed: number): Clause[] {
  const r = rng(seed);
  const m = 3 + Math.floor(r.uniform() * 2);
  const out: Clause[] = [];
  for (let c = 0; c < m; c++) {
    const vars = [1, 2, 3, 4].sort(() => r.uniform() - 0.5).slice(0, 2 + Math.floor(r.uniform() * 2));
    out.push(vars.sort((a, b) => a - b).map((v) => (r.uniform() < 0.5 ? v : -v)));
  }
  return out;
}

const litTex = (l: number) => (l > 0 ? `x_${l}` : `\\neg x_${-l}`);
const clauseTex = (c: Clause) => `(${c.map(litTex).join(' \\lor ')})`;
const QTEX: Record<Q, string> = { E: '\\exists', A: '\\forall' };

export default function QbfGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('verdadera');
  const [seed, setSeed] = useState(7);
  const [role, setRole] = useState<Q>('E');
  const [moves, setMoves] = useState<number[]>([]);
  const [reveal, setReveal] = useState(false);
  const [strategy, setStrategy] = useState(false);
  const [score, setScore] = useState({ won: 0, played: 0 });
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const cls = useMemo(() => (preset === 'azar' ? randomFormula(seed) : PRESETS[preset]), [preset, seed]);
  const val = useMemo(() => qbfTree(cls, QUANT), [cls]);
  const truth = val[1];
  const satisfiable = useMemo(() => {
    for (let m = 0; m < 1 << N; m++) if (cnfValue(cls, Array.from({ length: N }, (_, j) => (m >> (N - 1 - j)) & 1))) return true;
    return false;
  }, [cls]);
  const stratE = useMemo(() => winningStrategy(val, QUANT, 'E'), [val]);
  const stratA = useMemo(() => winningStrategy(val, QUANT, 'A'), [val]);
  const strat = truth ? stratE : stratA;

  // nodo actual del árbol
  const cur = moves.reduce((i, b) => 2 * i + b, 1);
  const d = moves.length;
  const over = d === N;
  const x = Array.from({ length: N }, (_, j) => (j < d ? moves[j] : -1));
  const result = over ? cnfValue(cls, x) : null;
  const userWins = over ? (role === 'E' ? result : !result) : null;
  const myTurn = !over && QUANT[d] === role;

  // jugada óptima de la máquina: gana si puede; si no, la que deja más hojas favorables
  const machineMove = (i: number, depth: number): number => {
    const me = QUANT[depth];
    const good = (j: number) => (me === 'E' ? val[j] : !val[j]);
    if (good(2 * i) !== good(2 * i + 1)) return good(2 * i) ? 0 : 1;
    const leaves = (j: number): number => {
      const dj = Math.floor(Math.log2(j));
      if (dj === N) return (me === 'E' ? val[j] : !val[j]) ? 1 : 0;
      return leaves(2 * j) + leaves(2 * j + 1);
    };
    return leaves(2 * i) >= leaves(2 * i + 1) ? 0 : 1;
  };

  useEffect(() => {
    if (over || myTurn) return;
    const id = window.setTimeout(() => setMoves((m) => [...m, machineMove(cur, d)]), 650);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, role, cls]);

  useEffect(() => {
    if (over) setScore((s) => ({ won: s.won + (userWins ? 1 : 0), played: s.played + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  const restart = () => setMoves([]);
  const load = (p: Preset, sd: number) => {
    setPreset(p);
    setSeed(sd);
    setMoves([]);
  };
  const reset = () => {
    setRole('E');
    setReveal(false);
    setStrategy(false);
    setScore({ won: 0, played: 0 });
    load('verdadera', 7);
  };

  // ---------- árbol ----------
  const H = narrow ? 250 : 280;
  const top = 22;
  const levelH = (H - top - 40) / N;
  const pos = (i: number): [number, number] => {
    const di = Math.floor(Math.log2(i));
    const k = i - 2 ** di;
    return [r2(((k + 0.5) / 2 ** di) * W), r2(top + di * levelH)];
  };
  const onPath = (i: number) => {
    // i es un prefijo del camino jugado
    const di = Math.floor(Math.log2(i));
    return di <= d && cur >> (d - di) === i;
  };
  const showVal = reveal || over;
  const TRUE = VIZ(3);
  const FALSE = VIZ(8);

  const edges: ReactElement[] = [];
  const stratEdges: ReactElement[] = [];
  for (let i = 2; i < 2 ** (N + 1); i++) {
    const p = Math.floor(i / 2);
    const a = pos(p);
    const b = pos(i);
    const played = onPath(i);
    edges.push(<line key={`e${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={played ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={played ? 3 : 1.2} strokeOpacity={played ? 1 : 0.45} />);
    if (strategy && strat && strat.has(i) && strat.has(p))
      stratEdges.push(<line key={`s${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={VIZ(5)} strokeWidth={9} strokeOpacity={0.3} strokeLinecap="round" />);
    const dp = Math.floor(Math.log2(p));
    if (dp < 2 && !narrow) {
      const mx = r2((a[0] + b[0]) / 2 + (i % 2 ? 7 : -7));
      const my = r2((a[1] + b[1]) / 2 - 2);
      edges.push(
        <text key={`l${i}`} x={mx} y={my} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {i % 2}
        </text>,
      );
    }
  }

  const nodes: ReactElement[] = [];
  const rInt = narrow ? 10 : 12;
  for (let i = 1; i < 2 ** (N + 1); i++) {
    const di = Math.floor(Math.log2(i));
    const [px, py] = pos(i);
    const isCur = i === cur;
    const v = val[i];
    if (di === N) {
      const s = narrow ? 13 : 16;
      nodes.push(
        <g key={`n${i}`} transform={`translate(${px}, ${py})`}>
          <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={3} fill={`color-mix(in srgb, ${v ? TRUE : FALSE} ${onPath(i) ? 70 : 32}%, var(--viz-surface))`} stroke={v ? TRUE : FALSE} strokeWidth={isCur ? 2.6 : 1.2} />
          <text y={s / 2 + 11} textAnchor="middle" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
            {v ? (en ? 'T' : 'V') : 'F'}
          </text>
        </g>,
      );
    } else {
      const q = QUANT[di];
      const col = showVal ? (v ? TRUE : FALSE) : 'var(--ink-3)';
      nodes.push(
        <g key={`n${i}`} transform={`translate(${px}, ${py})`}>
          {isCur && !over && <circle r={rInt + 5} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeDasharray="4 3" />}
          <circle r={rInt} fill={showVal ? `color-mix(in srgb, ${col} 22%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={col} strokeWidth={onPath(i) ? 2.4 : 1.4} />
          <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 11 : 12.5}px var(--font-serif)`, fill: 'var(--ink)' }}>
            {q === 'E' ? '∃' : '∀'}
          </text>
        </g>,
      );
    }
  }
  // etiquetas de nivel a la izquierda
  const levelLabels = QUANT.map((q, j) => (
    <text key={`q${j}`} x={4} y={r2(top + j * levelH - rInt - 3)} style={{ font: '600 10.5px var(--font-sans)', fill: q === role ? 'var(--accent)' : 'var(--ink-3)' }}>
      {`x${j + 1}`}
    </text>
  ));

  const prefixTex = QUANT.map((q, j) => `${QTEX[q]} x_${j + 1}`).join('\\,');
  const matrixTex = cls.map(clauseTex).join(' \\land ');
  // en móvil, el prefijo de cuantificadores y la matriz van en dos líneas para que la fórmula quepa
  const rowsTex: string[] = [];
  for (let j = 0; j < cls.length; j += 2) rowsTex.push((j ? '\\land ' : '') + cls.slice(j, j + 2).map(clauseTex).join(' \\land '));
  const formulaTex = narrow ? `\\begin{gathered} ${prefixTex} \\\\ ${rowsTex.join(' \\\\ ')} \\end{gathered}` : `${prefixTex}\\;\\; ${matrixTex}`;
  const who = (q: Q) => (q === role ? (en ? 'you' : 'tú') : (en ? 'the machine' : 'la máquina'));

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (over) {
    const xs = x.join('');
    status = en ? (userWins
      ? { tone: 'good', text: `You won: with $x = ${xs}$ the formula is ${result ? 'true' : 'false'}. ${role === 'E' ? 'Your choices responded to ∀.' : 'You found a refutation.'}` }
      : { tone: 'warn', text: `The machine won: with $x = ${xs}$ the formula is ${result ? 'true' : 'false'}. ${(role === 'E' ? truth : !truth) ? 'You had a winning strategy: enable “Winning strategy” and play again.' : `No strategy could have saved you: the formula is ${truth ? 'true' : 'false'}.`}` })
      : userWins
      ? { tone: 'good', text: `Has ganado: con $x = ${xs}$ la fórmula vale ${result ? 'verdadero' : 'falso'}. ${role === 'E' ? 'Tus elecciones han respondido a las de ∀.' : 'Has encontrado una refutación.'}` }
      : {
          tone: 'warn',
          text: `Ha ganado la máquina: con $x = ${xs}$ la fórmula vale ${result ? 'verdadero' : 'falso'}. ${(role === 'E' ? truth : !truth) ? 'Tenías una estrategia ganadora: activa «Estrategia ganadora» y vuelve a jugar.' : `Ninguna estrategia te habría salvado: la fórmula es ${truth ? 'verdadera' : 'falsa'}.`}`,
        };
  } else if (myTurn) status = { tone: 'info', text: en ? `Your turn: choose $x_${d + 1}$ (playing as ${role === 'E' ? '∃' : '∀'}).` : `Te toca: elige $x_${d + 1}$ (juegas como ${role === 'E' ? '∃' : '∀'}).` };
  else status = { tone: 'info', text: en ? `The machine (${QUANT[d] === 'E' ? '∃' : '∀'}) is thinking: choosing $x_${d + 1}$ by minimax.` : `Piensa la máquina (${QUANT[d] === 'E' ? '∃' : '∀'}): elige $x_${d + 1}$ por minimax.` };

  const leavesStrat = 2 ** QUANT.filter((q) => q === (truth ? 'A' : 'E')).length;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Choose your variables in turn; the machine responds optimally. Reveal minimax values or the winning strategy to see why you win or lose." : "Elige tus variables por turnos; la máquina responde con la jugada óptima. Revela los valores minimax o la estrategia ganadora para ver por qué ganas o pierdes."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Formula" : "Fórmula"}
            value={preset}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'verdadera', label: en ? 'First' : 'Primera' },
              { value: 'falsa', label: en ? 'Second' : 'Segunda' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', seed + 1)}>{en ? 'Another formula' : 'Otra fórmula'}</Button>}
          <Segmented<Q>
            label={en ? "Play as" : "Juegas como"}
            value={role}
            onChange={(q) => {
              setRole(q);
              setMoves([]);
            }}
            options={[
              { value: 'E', label: en ? '∃ (aim for T)' : '∃ (quieres V)' },
              { value: 'A', label: en ? '∀ (aim for F)' : '∀ (quieres F)' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setMoves((m) => [...m, 0])} disabled={!myTurn}>
              {`x${d + 1 <= N ? d + 1 : N} = 0`}
            </Button>
            <Button variant="primary" onClick={() => setMoves((m) => [...m, 1])} disabled={!myTurn}>
              {`x${d + 1 <= N ? d + 1 : N} = 1`}
            </Button>
            <Button onClick={restart} disabled={d === 0}>
              {en ? 'New game' : 'Otra partida'}
            </Button>
          </div>
          <Toggle label={en ? "Show minimax values" : "Mostrar valores minimax"} checked={reveal} onChange={setReveal} color={VIZ(3)} />
          <Toggle label={en ? "Winning strategy" : "Estrategia ganadora"} checked={strategy} onChange={setStrategy} color={VIZ(5)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Turn" : "Turno"} value={over ? (en ? 'finished' : 'fin') : `${who(QUANT[d])} (${QUANT[d] === 'E' ? '∃' : '∀'}), x${d + 1}`} />
          <Readout label={en ? "Assignment" : "Asignación"} value={x.map((b) => (b < 0 ? '·' : String(b))).join(' ')} />
          <Readout label={showVal ? (en ? `Formula value (${truth ? '∃' : '∀'} wins)` : `Valor de la fórmula (gana ${truth ? '∃' : '∀'})`) : (en ? 'Formula value' : 'Valor de la fórmula')} value={showVal ? (truth ? (en ? 'true' : 'verdadera') : (en ? 'false' : 'falsa')) : (en ? 'hidden' : 'oculto')} color={showVal ? (truth ? TRUE : FALSE) : undefined} emphasis={showVal} />
          <Readout label={en ? "As SAT (all ∃)" : "Como SAT (todo ∃)"} value={satisfiable ? (en ? 'satisfiable' : 'satisfacible') : (en ? 'unsatisfiable' : 'insatisfacible')} />
          <Readout label={en ? "Tree nodes (minimax)" : "Nodos del árbol (minimax)"} value={`${2 ** (N + 1) - 1}`} />
          <Readout label={en ? "Stack depth" : "Profundidad de la pila"} value={`${N + 1}`} />
          <Readout label={en ? "Strategy leaves" : "Hojas de la estrategia"} value={`${leavesStrat} = 2^{${Math.round(Math.log2(Math.max(1, leavesStrat)))}}`} tex color={VIZ(5)} />
          <Readout label={en ? "Games won" : "Partidas ganadas"} value={`${score.won} ${en ? 'of' : 'de'} ${score.played}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <LiveTex tex={formulaTex} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', margin: '0.2rem 0 0.5rem' }}>
          {cls.map((c, j) => {
            const st = clauseStatus(c, x);
            const col = st === 'sat' ? TRUE : st === 'unsat' ? FALSE : 'var(--ink-3)';
            return (
              <span
                key={j}
                style={{
                  border: `1.5px solid ${col}`,
                  background: st === 'open' ? 'transparent' : `color-mix(in srgb, ${col} 14%, transparent)`,
                  borderRadius: 999,
                  padding: '0.1rem 0.55rem',
                  font: '0.8rem var(--font-sans)',
                  color: 'var(--ink)',
                }}
              >
                <RichText text={`$C_${j + 1} = ${clauseTex(c)}$ ${st === 'sat' ? '✓' : st === 'unsat' ? '✗' : ''}`} />
              </span>
            );
          })}
        </div>
        <svg width={W} height={H} role="img" aria-label={en ? "Full game tree for the quantified formula, with the played game highlighted" : "Árbol de juego completo de la fórmula cuantificada, con la partida jugada resaltada"} style={{ display: 'block', maxWidth: '100%' }}>
          {stratEdges}
          {edges}
          {nodes}
          {levelLabels}
        </svg>
        <Legend
          items={[
            { label: en ? 'true' : 'verdadero', color: TRUE, kind: 'area' },
            { label: en ? 'false' : 'falso', color: FALSE, kind: 'area' },
            { label: en ? 'played game' : 'partida jugada', color: 'var(--ink)', kind: 'line' },
            { label: strategy || showVal ? (en ? `winning strategy for ${truth ? '∃' : '∀'}` : `estrategia ganadora de ${truth ? '∃' : '∀'}`) : (en ? 'winning strategy' : 'estrategia ganadora'), color: VIZ(5), kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }} aria-live="polite">
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}
