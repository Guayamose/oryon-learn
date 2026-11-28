import { useMemo, useState, type ReactElement } from 'react';
import { Widget, LineChart, Slider, Segmented, Toggle, Readout, Callout, RichText, useNarrow, VIZ, num, pct, r2, rng } from '@/widgets/kit';
import { MCTS, trapGame, trapRoot, trapTreeSize, trapRolloutValue, logCheckpoints, useMounted, type TrapParams } from './lib';

/*
  Interactivo 3 de m10-l07: la trampa profunda.
  Pregunta: ¿cuánto tarda MCTS en descartar una jugada que gana casi siempre salvo por una única refutación profunda?
  Modelo explícito (lib.ts, trapGame, el mismo que la celda «La trampa profunda»): la raíz MAX elige entre «segura»
  (tablas, 0.5) y «trampa». Tras la trampa, MIN tiene b jugadas en cada uno de k niveles: una sigue la refutación y las
  demás pierden en el acto; MAX, entre nivel y nivel, tiene b jugadas (todas siguen en la línea) o una forzada.
  Valor minimax de la trampa: 0. Las simulaciones juegan al azar salvo que MIN, con probabilidad ρ, conoce la refutación.
  El widget ejecuta MCTS con UCT (c = √2) hasta 200 000 iteraciones en el navegador y dibuja Q(trampa) y la proporción de
  visitas de la trampa frente al número de iteraciones.
  Descubre: con k = 4 la trampa parece mejor que las tablas durante miles de iteraciones; el coste crece mucho con k;
  incluso con ρ = 1 (simulaciones perfectas) tarda, porque la media de la trampa incluye las visitas exploratorias de MIN
  a sus jugadas perdedoras. Minimax la refuta recorriendo un árbol pequeño.
*/

const TOP = 200000;
const C_T = VIZ(8);
const C_S = VIZ(3);
const C_SH = VIZ(1);
const fmtIt = (v: number) => (v >= 1000 ? `${num(v / 1000, 0)} k` : num(v, 0));

function run(P: TrapParams, seed: number) {
  const m = new MCTS(trapGame(P), trapRoot(), Math.SQRT2, rng(seed));
  const cps = logCheckpoints(TOP, 12).filter((x) => x >= 2);
  const q: [number, number][] = [];
  const share: [number, number][] = [];
  let k = 0;
  let last = 0;
  let tNode = -1;
  for (let i = 1; i <= TOP; i++) {
    m.iterate();
    const kids = m.rootKids();
    if (tNode < 0) tNode = kids.find((x) => m.move[x] === 1) ?? -1;
    if (kids.length === 2 && m.bestMove() === 1) last = i;
    if (i === cps[k]) {
      if (tNode >= 0) {
        q.push([i, m.W[tNode] / m.N[tNode]]);
        share.push([i, m.N[tNode] / m.N[0]]);
      }
      k++;
    }
  }
  return { q, share, discard: last >= TOP ? null : last + 1, finalQ: tNode >= 0 ? m.W[tNode] / m.N[tNode] : NaN };
}

function Diagram({ P, narrow, en }: { P: TrapParams; narrow: boolean; en: boolean }) {
  const W = narrow ? 300 : 200;
  const shown = Math.min(P.k, 3);
  const rowH = 46;
  const H = 70 + shown * rowH * 2 + 40;
  const cx = W / 2 - 10;
  const items: ReactElement[] = [];
  const tri = (x: number, y: number, up: boolean, key: string) => (
    <polygon key={key} points={up ? `${r2(x)},${r2(y - 9)} ${r2(x - 9)},${r2(y + 7)} ${r2(x + 9)},${r2(y + 7)}` : `${r2(x)},${r2(y + 9)} ${r2(x - 9)},${r2(y - 7)} ${r2(x + 9)},${r2(y - 7)}`} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.5} />
  );
  // raíz
  items.push(tri(cx, 16, true, 'root'));
  items.push(<line key="ls" x1={cx} y1={22} x2={r2(cx + 62)} y2={44} stroke={C_S} strokeWidth={2} />);
  items.push(<text key="ts" x={r2(cx + 66)} y={50} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>{en ? "safe: ½" : "segura: ½"}</text>);
  items.push(<line key="lt" x1={cx} y1={24} x2={cx} y2={52} stroke={C_T} strokeWidth={2} />);
  items.push(<text key="tt" x={r2(cx - 8)} y={42} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>{en ? "trap" : "trampa"}</text>);
  let y = 60;
  for (let j = 1; j <= shown; j++) {
    items.push(tri(cx, y, false, `min${j}`));
    // jugadas perdedoras de MIN
    for (let a = 1; a < P.b; a++) {
      const x2 = cx + 22 + (a - 1) * 18;
      items.push(<line key={`g${j}${a}`} x1={cx + 6} y1={y + 4} x2={r2(x2)} y2={y + 24} stroke="var(--ink-3)" strokeWidth={1} />);
      items.push(<text key={`gt${j}${a}`} x={r2(x2)} y={y + 35} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)' }}>1</text>);
    }
    const last = j === P.k;
    items.push(<line key={`r${j}`} x1={cx} y1={y + 9} x2={cx} y2={y + rowH - 9} stroke={C_T} strokeWidth={2.5} strokeDasharray="5 3" />);
    if (last) {
      items.push(<text key="end" x={cx} y={y + rowH + 4} textAnchor="middle" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)' }}>{en ? "0: MIN wins" : "0: gana MIN"}</text>);
      y += rowH + 20;
      break;
    }
    const ym = y + rowH;
    items.push(tri(cx, ym, true, `max${j}`));
    const mm = P.maxChoices ? P.b : 1;
    for (let a = 0; a < mm; a++) {
      const off = (a - (mm - 1) / 2) * 10;
      items.push(<line key={`m${j}${a}`} x1={r2(cx + off * 0.4)} y1={ym + 7} x2={r2(cx + off)} y2={ym + rowH - 10} stroke="var(--ink-3)" strokeWidth={1} />);
    }
    y = ym + rowH;
    if (j === shown && P.k > shown) {
      items.push(<text key="dots" x={cx} y={y + 2} textAnchor="middle" style={{ font: '700 14px var(--font-sans)', fill: 'var(--ink-2)' }}>⋮</text>);
      items.push(<text key="more" x={cx + 14} y={y + 2} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)' }}>{`${en ? 'through level' : 'hasta el nivel'} ${P.k}`}</text>);
      items.push(<text key="end2" x={cx} y={y + 22} textAnchor="middle" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)' }}>{en ? "0: MIN wins" : "0: gana MIN"}</text>);
      y += 30;
    }
  }
  return (
    <svg width={W} height={Math.max(H, y + 8)} role="img" aria-label={en ? "Tree diagram with trap" : "Esquema del árbol con la trampa"}>
      {items}
    </svg>
  );
}

export default function MctsTrap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const mounted = useMounted();
  const narrow = useNarrow();
  const [k, setK] = useState(4);
  const [b, setB] = useState<'2' | '3' | '4'>('3');
  const [maxChoices, setMaxChoices] = useState(true);
  const [rho, setRho] = useState(0);
  const [seed, setSeed] = useState(1);
  const P: TrapParams = { k, b: Number(b), maxChoices, rho };

  const res = useMemo(() => (mounted ? run(P, seed * 104729) : null), [mounted, k, b, maxChoices, rho, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = trapRolloutValue(P);
  const size = trapTreeSize(P);

  const reset = () => {
    setK(4);
    setB('3');
    setMaxChoices(true);
    setRho(0);
    setSeed(1);
  };

  const series = res
    ? [
        { name: (en ? "Q(trap): mean seen by MCTS" : 'Q(trampa): media que ve MCTS'), color: C_T, points: res.q },
        { name: (en ? "safe move value (½)" : 'valor de la jugada segura (½)'), color: C_S, dashed: true, points: [[2, 0.5], [TOP, 0.5]] as [number, number][] },
        { name: (en ? "root visits going to the trap" : 'visitas de la raíz que van a la trampa'), color: C_SH, points: res.share },
        { name: (en ? "trap minimax value (0)" : 'valor minimax de la trampa (0)'), color: 'var(--ink-2)', dashed: true, points: [[2, 0], [TOP, 0]] as [number, number][] },
      ]
    : [];

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase refutation depth k and see how many iterations MCTS takes to prefer a draw. Then improve the rollout with ρ." : "Sube la profundidad k de la refutación y mira cuántas iteraciones tarda MCTS en preferir las tablas. Después mejora la simulación con ρ."}
      controls={
        <>
          <Slider label={en ? "Refutation depth $k$ (MIN levels)" : "Profundidad de la refutación $k$ (niveles de MIN)"} value={k} min={1} max={6} step={1} onChange={(x) => setK(Math.round(x))} format={(x) => String(Math.round(x))} />
          <Segmented label={en ? "Moves per node $b$" : "Jugadas por nodo $b$"} value={b} onChange={setB} options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} />
          <Toggle label={en ? "MAX chooses among $b$ moves on the line (otherwise its response is forced)" : "MAX elige entre $b$ jugadas en la línea (si no, su respuesta es forzada)"} checked={maxChoices} onChange={setMaxChoices} />
          <Slider label={en ? "Knowledge-based rollout $\\rho$" : "Simulación con conocimiento $\\rho$"} value={rho} min={0} max={1} step={0.05} onChange={setRho} format={(x) => num(x, 2)} />
          <Segmented label={en ? "Seed" : "Semilla"} value={String(seed) as '1' | '2' | '3'} onChange={(x) => setSeed(Number(x))} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Expected rollout value from the trap" : "Valor esperado de una simulación desde la trampa"} value={num(v, 3)} />
          <Readout label={en ? "Trap minimax value" : "Valor minimax de la trampa"} value="0" />
          <Readout label={en ? "MCTS prefers the draw from iteration" : "MCTS prefiere las tablas desde la iteración"} value={res ? (res.discard === null ? `${en ? 'more than' : 'más de'} ${num(TOP, 0)}` : num(res.discard, 0)) : '…'} emphasis />
          <Readout label={en ? "Nodes in full tree under the trap" : "Nodos del árbol completo bajo la trampa"} value={num(size, 0)} />
          {res && <Readout label={`${en ? 'Q(trap) after' : 'Q(trampa) tras'} ${num(TOP, 0)} ${en ? 'iterations' : 'iteraciones'}`} value={num(res.finalQ, 3)} />}
          {res && (
            <Callout tone={res.discard === null || res.discard > 1000 ? 'warn' : 'info'}>
              <RichText
                text={
                  res.discard === null
                    ? en ? `After ${num(TOP, 0)} iterations MCTS still prefers the trap. Minimax refutes it by traversing ${num(size, 0)} nodes.` : `Tras ${num(TOP, 0)} iteraciones MCTS sigue prefiriendo la trampa. Minimax la refuta recorriendo ${num(size, 0)} nodos.`
                    : en ? `MCTS needs ${num(res.discard, 0)} iterations to stop preferring the trap; a complete minimax traversal of its subtree takes ${num(size, 0)} nodes.` : `MCTS necesita ${num(res.discard, 0)} iteraciones para dejar de preferir la trampa; un recorrido minimax completo de su subárbol son ${num(size, 0)} nodos.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 13rem) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: narrow ? 'center' : 'flex-start' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? "The tree (▲ MAX, ▼ MIN; leaves: MAX reward)" : "El árbol (▲ MAX, ▼ MIN; hojas: recompensa de MAX)"}</div>
          <Diagram P={P} narrow={narrow} en={en} />
          <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 2 }}>
            {en ? 'Dashed: the refutation. A random game follows it to the end with probability ' : 'Discontinua: la refutación. Una partida al azar la sigue hasta el final con probabilidad '}{num(1 - v, 3)}.
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          {res ? (
            <LineChart series={series} x={{ label: (en ? "iterations" : 'iteraciones'), log: true, domain: [2, TOP], format: fmtIt }} y={{ domain: [0, 1], format: (x) => num(x, 1) }} height={narrow ? 260 : 320} marker={res.discard ?? undefined} endDots={false} />
          ) : (
            <div style={{ height: 320 }} />
          )}
        </div>
      </div>
    </Widget>
  );
}
