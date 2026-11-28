import { useMemo, useState } from 'react';
import { Widget, Readout, Callout, Toggle, Button, Legend, useNarrow, useWidth, r2, VIZ } from '@/widgets/kit';

/*
  Interactivo 1 de m10-l16: un agente basado en conocimiento en el mundo de wumpus.
  Pregunta: ¿qué casillas puede pisar el agente con garantía, solo por consecuencia lógica?
  Modelo explícito: el mundo de la figura 7.2 de AIMA (pozos en (3,1), (3,3) y (4,4); wumpus en (1,3)).
  La KB contiene las reglas («hay brisa en c si y solo si alguna vecina tiene pozo», «hay hedor en c si y solo si
  el wumpus está en una vecina», «hay exactamente un wumpus») y las percepciones de las casillas visitadas.
  ASK se responde por comprobación de modelos: se enumeran todas las combinaciones de pozos en la frontera
  y todas las posiciones del wumpus entre las casillas no visitadas, y alfa es consecuencia si vale en todos los modelos.
*/

type Cell = [number, number];
const N = 4;
const key = (c: Cell) => `${c[0]},${c[1]}`;
const PITS = new Set(['3,1', '3,3', '4,4']);
const WUMPUS = '1,3';
const GOLD = '2,3';
const neighbors = ([x, y]: Cell): Cell[] =>
  ([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as Cell[]).filter(([a, b]) => a >= 1 && a <= N && b >= 1 && b <= N);
const ALL: Cell[] = Array.from({ length: N * N }, (_, i) => [1 + (i % N), 1 + Math.floor(i / N)] as Cell);
const percept = (c: Cell) => ({
  breeze: neighbors(c).some((n) => PITS.has(key(n))),
  stench: neighbors(c).some((n) => key(n) === WUMPUS),
});

const START: string[] = ['1,1', '2,1', '1,2'];

interface Ask {
  models: number;
  pitSure: Set<string>;
  pitNo: Set<string>;
  wumpusSure: Set<string>;
  wumpusNo: Set<string>;
  frontier: string[];
}

function ask(visited: string[]): Ask {
  const vis = new Set(visited);
  const vcells = visited.map((k) => k.split(',').map(Number) as Cell);
  const frontier = [...new Set(vcells.flatMap((c) => neighbors(c).map(key)).filter((k) => !vis.has(k)))].sort();
  const unvisited = ALL.map(key).filter((k) => !vis.has(k));
  const P = vcells.map((c) => ({ c, ...percept(c), nb: neighbors(c).map(key) }));
  let models = 0;
  const pitCount = new Map<string, number>();
  const wCount = new Map<string, number>();
  for (let mask = 0; mask < 1 << frontier.length; mask++) {
    const pit = new Set(frontier.filter((_, i) => mask & (1 << i)));
    if (!P.every((p) => p.breeze === p.nb.some((n) => pit.has(n)))) continue;
    for (const w of unvisited) {
      if (!P.every((p) => p.stench === p.nb.includes(w))) continue;
      models++;
      pit.forEach((k) => pitCount.set(k, (pitCount.get(k) ?? 0) + 1));
      wCount.set(w, (wCount.get(w) ?? 0) + 1);
    }
  }
  const pitSure = new Set(frontier.filter((k) => models > 0 && pitCount.get(k) === models));
  const pitNo = new Set(frontier.filter((k) => !pitCount.get(k)));
  const wumpusSure = new Set(unvisited.filter((k) => models > 0 && wCount.get(k) === models));
  const wumpusNo = new Set(unvisited.filter((k) => !wCount.get(k)));
  return { models, pitSure, pitNo, wumpusSure, wumpusNo, frontier };
}

const fmtCell = (k: string) => `(${k})`;

export default function WumpusKB({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [visited, setVisited] = useState<string[]>(START);
  const [dead, setDead] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(520, 260);

  const A = useMemo(() => ask(visited), [visited]);
  const safe = A.frontier.filter((k) => A.pitNo.has(k) && A.wumpusNo.has(k));
  const reachable = new Set(A.frontier);

  const tellLines = (k: string) => {
    const c = k.split(',').map(Number) as Cell;
    const p = percept(c);
    return [`TELL: ${p.breeze ? '' : '¬'}${en ? 'Breeze' : 'Brisa'}${fmtCell(k)}, ${p.stench ? '' : '¬'}${en ? 'Stench' : 'Hedor'}${fmtCell(k)}`];
  };

  const move = (k: string) => {
    if (dead || visited.includes(k) || !reachable.has(k)) return;
    if (PITS.has(k) || k === WUMPUS) {
      setDead(k);
      setLog((l) => [...l, en ? `Enters ${fmtCell(k)} without a KB guarantee: ${PITS.has(k) ? 'falls into a pit' : 'is eaten by the wumpus'}.` : `Entra en ${fmtCell(k)} sin que la KB lo garantizase: ${PITS.has(k) ? 'cae en un pozo' : 'se lo come el wumpus'}.`].slice(-5));
      return;
    }
    const wasSafe = safe.includes(k);
    setVisited((v) => [...v, k]);
    setLog((l) => [...l, en ? (wasSafe ? `ASK: ${fmtCell(k)} is safe (entailed) → advance` : `Risks ${fmtCell(k)} (not entailed by the KB)`) : `${wasSafe ? 'ASK: ' + fmtCell(k) + ' es segura (consecuencia) → avanza' : 'Arriesga en ' + fmtCell(k) + ' (no era consecuencia de la KB)'}`, ...tellLines(k)].slice(-5));
  };

  const agentStep = () => {
    if (!safe.length || dead) return;
    move(safe[0]);
  };

  const reset = () => {
    setVisited(START);
    setDead(null);
    setReveal(false);
    setLog([]);
  };

  const size = Math.min(width, narrow ? 360 : 420);
  const cs = size / N;
  const pos = (c: Cell) => [r2((c[0] - 1) * cs), r2((N - c[1]) * cs)] as const;
  const font = narrow ? 10 : 11.5;

  const status = (k: string) => {
    if (visited.includes(k)) return 'visitada';
    if (A.pitSure.has(k)) return 'pozo';
    if (A.wumpusSure.has(k)) return 'wumpus';
    if (A.pitNo.has(k) && A.wumpusNo.has(k)) return 'segura';
    if (reachable.has(k)) return 'duda';
    return 'lejos';
  };
  const fill: Record<string, string> = {
    visitada: 'color-mix(in srgb, var(--viz-1) 16%, var(--viz-surface))',
    segura: 'color-mix(in srgb, var(--viz-3) 30%, var(--viz-surface))',
    pozo: 'color-mix(in srgb, var(--viz-8) 30%, var(--viz-surface))',
    wumpus: 'color-mix(in srgb, var(--viz-5) 30%, var(--viz-surface))',
    duda: 'color-mix(in srgb, var(--viz-2) 18%, var(--viz-surface))',
    lejos: 'var(--viz-surface)',
  };
  const agent = visited[visited.length - 1];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Select a frontier cell to move the agent, or let it choose a provably safe cell.' : 'Pulsa una casilla de la frontera para mover al agente, o deja que elija una casilla demostrablemente segura.'}
      controls={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center' }}>
          <Button onClick={agentStep} variant="primary" disabled={!safe.length || !!dead}>
            {en ? 'Logical agent step' : 'Paso del agente lógico'}
          </Button>
          <Toggle label={en ? 'Show the real world' : 'Mostrar el mundo real'} checked={reveal} onChange={setReveal} />
        </div>
      }
      readouts={
        <>
          <Readout label={en ? 'KB models' : 'Modelos de la KB'} value={`${A.models}`} emphasis />
          <Readout label={en ? 'Proven safe (frontier)' : 'Seguras demostradas (frontera)'} value={safe.length ? safe.map(fmtCell).join(' ') : (en ? 'none' : 'ninguna')} color={VIZ(3)} />
          <Readout
            label={en ? 'Proven dangers' : 'Peligros demostrados'}
            value={[...[...A.pitSure].map((k) => `${en ? 'pit' : 'pozo'} ${fmtCell(k)}`), ...[...A.wumpusSure].map((k) => `wumpus ${fmtCell(k)}`)].join(', ') || (en ? 'none' : 'ninguno')}
            color={VIZ(8)}
          />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div ref={ref} style={{ minWidth: 0 }}>
          <svg width={size} height={size} viewBox={`0 0 ${r2(size)} ${r2(size)}`} role="img" aria-label={en ? 'Wumpus world grid' : 'Cuadrícula del mundo de wumpus'} style={{ display: 'block', maxWidth: '100%' }}>
            {ALL.map((c) => {
              const k = key(c);
              const [x, y] = pos(c);
              const st = status(k);
              const p = percept(c);
              const clickable = !dead && reachable.has(k) && !visited.includes(k);
              const marks: string[] = [];
              if (st === 'visitada') {
                if (p.breeze) marks.push('brisa');
                if (p.stench) marks.push('hedor');
                if (!p.breeze && !p.stench) marks.push('nada');
              } else if (st === 'segura') marks.push('segura');
              else if (st === 'pozo') marks.push('pozo');
              else if (st === 'wumpus') marks.push('wumpus');
              else if (st === 'duda') {
                if (A.pitSure.has(k)) marks.push('pozo');
                else if (!A.pitNo.has(k)) marks.push('¿pozo?');
                if (A.wumpusSure.has(k)) marks.push('wumpus');
                else if (!A.wumpusNo.has(k)) marks.push('¿wumpus?');
              }
              const truth = reveal && (PITS.has(k) || k === WUMPUS || k === GOLD);
              return (
                <g key={k} onClick={() => move(k)} role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined} aria-label={clickable ? (en ? `Move to cell ${k}` : `Ir a la casilla ${k}`) : undefined} onKeyDown={(e) => { if (clickable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); move(k); } }} style={{ cursor: clickable ? 'pointer' : 'default' }}>
                  <rect x={r2(x + 1)} y={r2(y + 1)} width={r2(cs - 2)} height={r2(cs - 2)} rx={6} fill={fill[st]} stroke={clickable ? 'var(--ink-2)' : 'var(--viz-grid)'} strokeWidth={clickable ? 1.6 : 1} strokeDasharray={clickable ? '4 3' : undefined} />
                  <text x={r2(x + 6)} y={r2(y + 14)} fontSize={font - 1} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                    {k}
                  </text>
                  {marks.map((m, i) => (
                    <text key={m} x={r2(x + cs / 2)} y={r2(y + cs / 2 + (i - (marks.length - 1) / 2) * (font + 3) + 4)} textAnchor="middle" fontSize={font} fontWeight={st === 'pozo' || st === 'wumpus' || st === 'segura' ? 700 : 500} fill="var(--ink)" fontFamily="var(--font-sans)">
                      {en ? ({ brisa: 'breeze', hedor: 'stench', nada: 'nothing', segura: 'safe', pozo: 'pit', '¿pozo?': 'pit?', '¿wumpus?': 'wumpus?' } as Record<string, string>)[m] ?? m : m}
                    </text>
                  ))}
                  {truth && (
                    <text x={r2(x + cs - 6)} y={r2(y + cs - 7)} textAnchor="end" fontSize={font - 1} fill={k === GOLD ? 'var(--viz-4)' : 'var(--viz-8)'} fontWeight={700} fontFamily="var(--font-sans)">
                      {k === GOLD ? (en ? 'gold' : 'oro') : k === WUMPUS ? 'W' : 'P'}
                    </text>
                  )}
                  {k === agent && <circle cx={r2(x + cs - 14)} cy={r2(y + 14)} r={6} fill={dead ? 'var(--viz-8)' : 'var(--viz-1)'} />}
                </g>
              );
            })}
          </svg>
          <div style={{ marginTop: 6 }}>
            <Legend
              items={[
                { label: en ? 'visited' : 'visitada', color: VIZ(1), kind: 'area' },
                { label: en ? 'entailed safe' : 'segura por consecuencia', color: VIZ(3), kind: 'area' },
                { label: en ? 'proven pit' : 'pozo demostrado', color: VIZ(8), kind: 'area' },
                { label: en ? 'proven wumpus' : 'wumpus demostrado', color: VIZ(5), kind: 'area' },
                { label: en ? 'undecided frontier' : 'frontera sin decidir', color: VIZ(2), kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: 8 }}>
          {dead ? (
            <Callout tone="warn">{en ? `The agent entered ${fmtCell(dead)}, which the KB did not guarantee was safe. Reset and move only through safe cells.` : `El agente ha entrado en ${fmtCell(dead)}, que la KB no garantizaba como segura. Restablece y avanza solo por casillas seguras.`}</Callout>
          ) : safe.length ? (
            <Callout tone="good">
              {en ? `The KB entails that ${safe.map(fmtCell).join(', ')} ${safe.length > 1 ? 'are' : 'is'} safe: ${A.models === 1 ? 'in the only remaining model' : `in all ${A.models} remaining models`} there is no pit or wumpus there.` : `La KB implica que ${safe.map(fmtCell).join(', ')} ${safe.length > 1 ? 'son seguras' : 'es segura'}: ${A.models === 1 ? 'en el único modelo que queda' : `en los ${A.models} modelos que quedan`} no hay pozo ni wumpus allí.`}
            </Callout>
          ) : (
            <Callout tone="info">{en ? 'No frontier cell is entailed safe by the KB. A purely logical agent is stuck: continuing requires risk, and choosing well requires probabilities.' : 'Ninguna casilla de la frontera es consecuencia segura de la KB. Un agente puramente lógico se queda bloqueado: para seguir hay que arriesgar, y elegir bien exige probabilidades.'}</Callout>
          )}
          <div style={{ font: `${narrow ? 11.5 : 12.5}px var(--font-sans)`, color: 'var(--ink-2)', display: 'grid', gap: 3 }}>
            <div style={{ fontWeight: 600 }}>{en ? 'What the KB knows' : 'Lo que sabe la KB'}</div>
            <div>{en ? 'Rules: Breeze(c) ⟺ ∃v (Neighbor(v, c) ∧ Pit(v)); Stench(c) ⟺ ∃v (Neighbor(v, c) ∧ Wumpus(v)); exactly one wumpus.' : 'Reglas: Brisa(c) ⟺ ∃v (Vecina(v, c) ∧ Pozo(v)); Hedor(c) ⟺ ∃v (Vecina(v, c) ∧ Wumpus(v)); exactamente un wumpus.'}</div>
            <div>
              {en ? 'Percepts: ' : 'Percepciones: '}{visited.map((k) => {
                const p = percept(k.split(',').map(Number) as Cell);
                return `${fmtCell(k)} ${p.breeze ? 'B' : '¬B'}${p.stench ? (en ? ' S' : ' H') : (en ? ' ¬S' : ' ¬H')}`;
              }).join('; ')}.
            </div>
            {log.length > 0 && (
              <div style={{ marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: narrow ? 10.5 : 11.5, color: 'var(--ink-3)', display: 'grid', gap: 2 }}>
                {log.map((l, i) => (
                  <div key={i} style={{ overflowWrap: 'anywhere' }}>
                    {l}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Widget>
  );
}
