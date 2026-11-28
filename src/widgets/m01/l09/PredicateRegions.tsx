import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  PointMark,
  Curve,
  Select,
  Segmented,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  usePlot,
  useNarrow,
  r2,
  type Vec2,
} from '@/widgets/kit';
import { parseS, parseB, exec, evalB, pre, simpB, texB, codeB, codeS, type Stmt, type BExpr, type State } from './lib';

/*
  Interactivo 2 de m01-l09: predicados como regiones del espacio de estados.
  Pregunta: ¿qué conjunto de estados describe wp(C, Q)?
  Los estados con dos variables enteras son los puntos de la rejilla [−5, 5]². Q es una región (sombreada) y la orden C
  mueve cada punto (flecha). El lector arrastra un estado σ y ve que σ está en wp(C, Q) exactamente cuando su flecha cae
  en Q: wp(C, Q) es la preimagen de Q. La región de la fórmula Q[e/x] coincide punto a punto con esa preimagen. La
  precondición P es un borde discontinuo: {P} C {Q} es válida si y solo si P cabe dentro de wp(C, Q) (regla de
  consecuencia como inclusión). Con los bucles aparece la diferencia entre wp (exige terminar) y wlp (no).
*/

const N = 5;
const COMMANDS = [
  { id: 'inc', src: 'x := x + 1' },
  { id: 'shear', src: 'x := x + y' },
  { id: 'rot', src: 'x, y := y, -x' },
  { id: 'abs', src: 'if x < 0 then x := -x end' },
  { id: 'dbl', src: 'x := 2*x' },
  { id: 'drain', src: 'while x > 0 do x := x - 1; y := y + 1 end' },
  { id: 'race', src: 'while x != y do x := x + 1 end' },
] as const;
const POSTS = [
  { id: 'sum', src: 'x + y >= 2' },
  { id: 'gt', src: 'x > y' },
  { id: 'disc', src: 'x*x + y*y <= 10' },
  { id: 'ypos', src: 'y >= 0' },
  { id: 'x3', src: 'x >= 3' },
] as const;
const PRES = [
  { id: 'q1', src: 'x >= 1 && y >= 1' },
  { id: 'strip', src: 'y >= 2 && x >= -1' },
  { id: 'diag', src: 'x = y' },
  { id: 'true', src: 'true' },
] as const;

type CmdId = (typeof COMMANDS)[number]['id'];
type PostId = (typeof POSTS)[number]['id'];
type PreId = (typeof PRES)[number]['id'];

const CMD: Record<string, Stmt> = Object.fromEntries(COMMANDS.map((c) => [c.id, parseS(c.src)]));
const POST: Record<string, BExpr> = Object.fromEntries(POSTS.map((c) => [c.id, parseB(c.src)]));
const PRE: Record<string, BExpr> = Object.fromEntries(PRES.map((c) => [c.id, parseB(c.src)]));

const hasLoop = (c: Stmt): boolean => (c.k === 'while' ? true : c.k === 'seq' ? c.ss.some(hasLoop) : c.k === 'if' ? hasLoop(c.t) || hasLoop(c.e) : false);

const GRID: Vec2[] = [];
for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) GRID.push([x, y]);
const key = (p: Vec2) => `${p[0]},${p[1]}`;

interface Info {
  out: State | null; // null: no termina
  inQ: boolean; // C(σ) ∈ Q (falso si no termina)
}

/** Celdas unitarias de una región y su borde (aristas entre dentro y fuera). */
function Region({ inside, fill, stroke, dashed, fillOpacity = 0.17 }: { inside: (p: Vec2) => boolean; fill?: string; stroke: string; dashed?: boolean; fillOpacity?: number }) {
  const { sx, sy } = usePlot();
  const cells: Vec2[] = GRID.filter(inside);
  const set = new Set(cells.map(key));
  const edges: [Vec2, Vec2][] = [];
  for (const [x, y] of cells) {
    if (!set.has(key([x + 1, y]))) edges.push([[x + 0.5, y - 0.5], [x + 0.5, y + 0.5]]);
    if (!set.has(key([x - 1, y]))) edges.push([[x - 0.5, y - 0.5], [x - 0.5, y + 0.5]]);
    if (!set.has(key([x, y + 1]))) edges.push([[x - 0.5, y + 0.5], [x + 0.5, y + 0.5]]);
    if (!set.has(key([x, y - 1]))) edges.push([[x - 0.5, y - 0.5], [x + 0.5, y - 0.5]]);
  }
  return (
    <g>
      {fill &&
        cells.map(([x, y]) => (
          <rect key={key([x, y])} x={r2(sx(x - 0.5))} y={r2(sy(y + 0.5))} width={r2(sx(x + 0.5) - sx(x - 0.5))} height={r2(sy(y - 0.5) - sy(y + 0.5))} fill={fill} opacity={fillOpacity} />
        ))}
      {edges.map(([a, b], i) => (
        <line key={i} x1={r2(sx(a[0]))} y1={r2(sy(a[1]))} x2={r2(sx(b[0]))} y2={r2(sy(b[1]))} stroke={stroke} strokeWidth={dashed ? 2 : 1.5} strokeDasharray={dashed ? '5 4' : undefined} strokeLinecap="round" />
      ))}
    </g>
  );
}

/** Aspa para los estados desde los que C no termina. */
function Cross({ at, color }: { at: Vec2; color: string }) {
  const { sx, sy } = usePlot();
  const x = r2(sx(at[0]));
  const y = r2(sy(at[1]));
  const d = 4;
  return (
    <g stroke={color} strokeWidth={1.8} strokeLinecap="round">
      <line x1={x - d} y1={y - d} x2={x + d} y2={y + d} />
      <line x1={x - d} y1={y + d} x2={x + d} y2={y - d} />
    </g>
  );
}

export default function PredicateRegions({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [cmdId, setCmdId] = useState<CmdId>('inc');
  const [postId, setPostId] = useState<PostId>('sum');
  const [preId, setPreId] = useState<PreId>('q1');
  const [mode, setMode] = useState<'wp' | 'wlp'>('wp');
  const [all, setAll] = useState(false);
  const [sigma, setSigma] = useState<Vec2>([-1, 2]);
  const narrow = useNarrow();

  const C = CMD[cmdId];
  const Q = POST[postId];
  const P = PRE[preId];
  const loop = hasLoop(C);

  const info = useMemo(() => {
    const m = new Map<string, Info>();
    for (const p of GRID) {
      const out = exec(C, { x: p[0], y: p[1] }, { n: 80 });
      m.set(key(p), { out, inQ: out ? evalB(Q, out) : false });
    }
    return m;
  }, [C, Q]);

  const inPre = (p: Vec2) => {
    const i = info.get(key(p))!;
    return mode === 'wp' ? i.inQ : i.out === null || i.inQ;
  };
  const wpFormula = useMemo(() => (loop ? null : simpB(pre(C, Q))), [C, Q, loop]);
  const agree = useMemo(() => (wpFormula ? GRID.filter((p) => evalB(wpFormula, { x: p[0], y: p[1] }) === info.get(key(p))!.inQ).length : 0), [wpFormula, info]);

  const inP = (p: Vec2) => evalB(P, { x: p[0], y: p[1] });
  const nWp = GRID.filter(inPre).length;
  const nDiv = GRID.filter((p) => info.get(key(p))!.out === null).length;
  const violations = GRID.filter((p) => inP(p) && !inPre(p));
  const nP = GRID.filter(inP).length;

  // trayectoria del estado elegido
  const trace: State[] = [];
  const sOut = exec(C, { x: sigma[0], y: sigma[1] }, { n: 80 }, trace);
  const sIn = inPre(sigma);
  const path: Vec2[] = [sigma, ...trace.slice(0, 40).map((t) => [t.x, t.y] as Vec2)];

  const reset = () => {
    setCmdId('inc');
    setPostId('sum');
    setPreId('q1');
    setMode('wp');
    setAll(false);
    setSigma([-1, 2]);
  };

  const L = N + 0.6;
  const wpName = mode === 'wp' ? '\\operatorname{wp}' : '\\operatorname{wlp}';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Drag the state $\\sigma$: the arrow leads to $C(\\sigma)$. It is in the preimage exactly when the arrow lands in region $Q$.' : 'Arrastra el estado $\\sigma$: la flecha lleva a $C(\\sigma)$. Está en la preimagen exactamente cuando la flecha cae en la región $Q$.'}
      controls={
        <>
          <Select label={en ? 'Command C' : 'Orden C'} value={cmdId} options={COMMANDS.map((c) => ({ value: c.id, label: codeS(CMD[c.id]) }))} onChange={setCmdId} />
          <Select label={en ? 'Postcondition Q' : 'Postcondición Q'} value={postId} options={POSTS.map((c) => ({ value: c.id, label: codeB(POST[c.id]) }))} onChange={setPostId} />
          <Select label={en ? 'Precondition P' : 'Precondición P'} value={preId} options={PRES.map((c) => ({ value: c.id, label: codeB(PRE[c.id]) }))} onChange={setPreId} />
          <ControlGroup title={en ? 'With loops' : 'Con bucles'}>
            <Segmented
              value={mode}
              options={[
                { value: 'wp', label: en ? 'wp (terminates)' : 'wp (termina)' },
                { value: 'wlp', label: en ? 'wlp (partial)' : 'wlp (parcial)' },
              ]}
              onChange={setMode}
            />
          </ControlGroup>
          <Toggle label={en ? 'All arrows' : 'Todas las flechas'} checked={all} onChange={setAll} />
        </>
      }
      readouts={
        <>
          <Readout label="$\sigma$" value={`(${sigma[0]}, ${sigma[1]})`.replace(/-/g, '−')} color="var(--viz-1)" />
          <Readout label="$C(\sigma)$" value={sOut ? `(${sOut.x}, ${sOut.y})`.replace(/-/g, '−') : en ? 'does not terminate' : 'no termina'} color="var(--viz-7)" />
          <Readout label={`$\\sigma \\in ${wpName}(C, Q)$`} value={sIn ? (en ? 'yes' : 'sí') : 'no'} emphasis={sIn} />
          {wpFormula ? (
            <LiveTex tex={`\\operatorname{wp}(C, Q) = ${texB(wpFormula)}`} caption={en ? `the formula agrees with the preimage in ${agree} of ${GRID.length} states` : `la fórmula coincide con la preimagen en ${agree} de ${GRID.length} estados`} />
          ) : (
            <LiveTex tex={`${wpName}(C, Q)`} caption={en ? `a loop is not solved by substitution; here it is calculated by execution (${nDiv} states do not terminate)` : `un bucle no se resuelve por sustitución; aquí se calcula ejecutando (${nDiv} estados no terminan)`} />
          )}
          <Readout label={`${en ? 'States in' : 'Estados en'} $${wpName}(C, Q)$`} value={`${nWp} ${en ? 'of' : 'de'} ${GRID.length}`} />
          <Callout tone={violations.length ? 'warn' : 'good'}>
            <RichText
              text={
                en ? (violations.length
                  ? `$\\{P\\}\\ C\\ \\{Q\\}$ is invalid: ${violations.length} of the ${nP} states in $P$ are outside $${wpName}(C, Q)$ (red rings).`
                  : `$\\{P\\}\\ C\\ \\{Q\\}$ is valid within the window: all ${nP} states in $P$ are inside $${wpName}(C, Q)$.`) : violations.length
                  ? `$\\{P\\}\\ C\\ \\{Q\\}$ no es válida: ${violations.length} de los ${nP} estados de $P$ quedan fuera de $${wpName}(C, Q)$ (anillos rojos).`
                  : `$\\{P\\}\\ C\\ \\{Q\\}$ es válida en la ventana: los ${nP} estados de $P$ están dentro de $${wpName}(C, Q)$.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ maxWidth: 470, margin: '0 auto' }}>
      <Plot x={[-L, L]} y={[-L, L]} height={narrow ? 360 : 470} grid={false} xStep={1} yStep={1} ticks={false} ariaLabel={en ? 'Grid of states (x, y) with region Q, preimage wp(C, Q), and region P' : 'Rejilla de estados (x, y) con la región Q, la preimagen wp(C, Q) y la región P'}>
        <Region inside={(p) => evalB(Q, { x: p[0], y: p[1] })} fill="var(--viz-3)" stroke="var(--viz-3)" />
        <Region inside={inP} stroke="var(--viz-1)" dashed />
        {all &&
          GRID.map((p) => {
            const o = info.get(key(p))!.out;
            if (!o || (o.x === p[0] && o.y === p[1])) return null;
            return <Arrow key={`a${key(p)}`} from={p} to={[o.x, o.y]} color="var(--ink-3)" width={1} headSize={5} opacity={0.45} />;
          })}
        {GRID.map((p) => {
          const i = info.get(key(p))!;
          if (i.out === null && mode === 'wp') return <Cross key={key(p)} at={p} color="var(--ink-2)" />;
          return inPre(p) ? <PointMark key={key(p)} at={p} color="var(--viz-2)" r={4.2} /> : <PointMark key={key(p)} at={p} color="var(--ink-3)" r={2.2} hollow />;
        })}
        {violations.map((p) => (
          <PointMark key={`v${key(p)}`} at={p} color="var(--viz-8)" r={7.5} hollow />
        ))}
        {path.length > 2 && <Curve points={path} color="var(--viz-7)" width={1.5} dashed opacity={0.8} />}
        {sOut && (sOut.x !== sigma[0] || sOut.y !== sigma[1]) && <Arrow from={sigma} to={[sOut.x, sOut.y]} color="var(--viz-7)" width={2.5} />}
        {sOut && <PointMark at={[sOut.x, sOut.y]} color="var(--viz-7)" r={5} />}
        <Draggable
          value={sigma}
          onChange={(p) => setSigma([Math.max(-N, Math.min(N, Math.round(p[0]))), Math.max(-N, Math.min(N, Math.round(p[1])))])}
          snap={1}
          color="var(--viz-1)"
          r={7}
          label="\sigma"
          labelOffset={[10, -22]}
          name="estado inicial sigma"
        />
      </Plot>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'region $Q$' : 'región $Q$', color: 'var(--viz-3)', kind: 'area' },
            { label: `${en ? 'states in' : 'estados de'} $${wpName}(C, Q)$`, color: 'var(--viz-2)', kind: 'dot' },
            { label: en ? 'boundary of $P$' : 'borde de $P$', color: 'var(--viz-1)', kind: 'dash' },
            { label: en ? 'ring: state in $P$ outside the preimage' : 'anillo: estado de $P$ fuera de la preimagen', color: 'var(--viz-8)', kind: 'dot' },
            { label: '$\\sigma \\mapsto C(\\sigma)$', color: 'var(--viz-7)', kind: 'arrow' },
            ...(loop && mode === 'wp' ? [{ label: en ? 'does not terminate (cross)' : 'no termina (aspa)', color: 'var(--ink-2)', kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
