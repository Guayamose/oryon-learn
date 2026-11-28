import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Slider, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { CLRS, DIAMOND, trapNet, augment, bottleneck, flowValue, minCutBrute, pickPath, reachable, residualOut, arcOf, px, type Arc, type Net, type Strategy } from './lib';
import { EdgeArrow, NodeDot, Tag, C_FLOW, C_FWD, C_BACK, C_PATH, C_CUT, txt, type P2 } from './NetDraw';

/*
  Interactivo 1 de m08-l21: «Caminos aumentantes y aristas inversas».
  Pregunta: ¿por qué Ford-Fulkerson necesita poder deshacer flujo, y cómo se lee el corte mínimo al terminar?
  El lector aumenta caminos en el grafo residual, eligiéndolos él (pulsando vértices) o con una estrategia (BFS, el más
  ancho, el peor). El estado inicial ya ha enviado flujo por el camino voraz s→a→b→t del diamante: sin arcos inversos
  no quedaría ningún camino y el flujo se quedaría en la mitad. Al terminar, los vértices alcanzables desde s forman
  el lado S del corte mínimo, cuya capacidad coincide con el valor del flujo. Pulsando una arista en la vista de flujo
  se edita su capacidad.
*/

type NetKey = 'diamond' | 'clrs' | 'trap';
type View = 'flow' | 'residual';

const NETS: Record<NetKey, Net> = { diamond: DIAMOND, clrs: CLRS, trap: trapNet(20) };

interface Step {
  path: Arc[];
  delta: number;
}

const replay = (net: Net, caps: number[], hist: Step[]) => {
  let f = net.edges.map(() => 0);
  for (const h of hist) {
    const path = h.path.map((a) => arcOf(net, caps, f, a.i, a.dir));
    f = augment(f, path, h.delta);
  }
  return f;
};

const pathText = (net: Net, path: Arc[]) => (path.length ? [net.names[path[0].from], ...path.map((a) => net.names[a.to])].join('→') : '');

function initialState() {
  const net = DIAMOND;
  const caps = net.edges.map((e) => e[2]);
  const f0 = net.edges.map(() => 0);
  // el camino voraz s→a→b→t
  const greedy: Arc[] = [arcOf(net, caps, f0, 0, 1), arcOf(net, caps, f0, 2, 1), arcOf(net, caps, f0, 4, 1)];
  return { caps, hist: [{ path: greedy, delta: 2 }] as Step[] };
}

export default function AugmentingPaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [netKey, setNetKey] = useState<NetKey>('diamond');
  const [caps, setCaps] = useState<number[]>(() => initialState().caps);
  const [hist, setHist] = useState<Step[]>(() => initialState().hist);
  const [view, setView] = useState<View>('residual');
  const [strategy, setStrategy] = useState<Strategy>('user');
  const [userPath, setUserPath] = useState<number[]>([0]);
  const [sel, setSel] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);

  const net = NETS[netKey];
  const f = useMemo(() => replay(net, caps, hist), [net, caps, hist]);
  const value = flowValue(net, f);
  const out = useMemo(() => residualOut(net, caps, f), [net, caps, f]);
  const anyPath = useMemo(() => pickPath(net, caps, f, 'bfs'), [net, caps, f]);
  const done = anyPath === null;
  const S = useMemo(() => (done ? reachable(net, caps, f) : null), [done, net, caps, f]);
  const minCut = useMemo(() => minCutBrute(net, caps), [net, caps]);

  // camino propuesto: el del lector (si llega a t) o el de la estrategia
  const userArcs: Arc[] = useMemo(() => {
    const arcs: Arc[] = [];
    for (let k = 0; k + 1 < userPath.length; k++) {
      const a = out[userPath[k]].find((x) => x.to === userPath[k + 1]);
      if (!a) return [];
      arcs.push(a);
    }
    return arcs;
  }, [userPath, out]);
  const userComplete = strategy === 'user' && userPath[userPath.length - 1] === net.t && userArcs.length > 0;
  const proposal: Arc[] | null = strategy === 'user' ? (userComplete ? userArcs : null) : pickPath(net, caps, f, strategy);
  const shownPath: Arc[] = strategy === 'user' ? userArcs : proposal ?? [];
  const delta = proposal ? bottleneck(proposal) : 0;
  const usesBack = shownPath.some((a) => a.dir === -1);

  const tail = userPath[userPath.length - 1];
  const nextOk = new Set(strategy === 'user' && !done && tail !== net.t ? out[tail].filter((a) => !userPath.includes(a.to)).map((a) => a.to) : []);

  const resetTo = (k: NetKey) => {
    const nn = NETS[k];
    setCaps(nn.edges.map((e) => e[2]));
    setHist([]);
    setUserPath([nn.s]);
    setSel(null);
  };
  const doAugment = () => {
    if (!proposal || delta <= 0) return;
    setHist([...hist, { path: proposal, delta }]);
    setUserPath([net.s]);
  };
  const runToEnd = () => {
    const st: Strategy = strategy === 'user' ? 'bfs' : strategy;
    let g = f;
    const h = hist.slice();
    for (let k = 0; k < 500; k++) {
      const p = pickPath(net, caps, g, st);
      if (!p) break;
      const d = bottleneck(p);
      h.push({ path: p, delta: d });
      g = augment(g, p, d);
    }
    setHist(h);
    setUserPath([net.s]);
  };
  const clickNode = (v: number) => {
    if (strategy !== 'user' || done) return;
    const at = userPath.indexOf(v);
    if (at >= 0) setUserPath(userPath.slice(0, at + 1));
    else if (nextOk.has(v)) setUserPath([...userPath, v]);
  };

  // ---------- geometría ----------
  const narrow = W < 470;
  const H = narrow ? 260 : 330;
  const mx = narrow ? 26 : 40;
  const my = 30;
  const R = narrow ? 14 : 16;
  const P: P2[] = net.pos.map(([x, y]) => [px(mx + x * (W - 2 * mx)), px(my + y * (H - 2 * my))]);
  const bendRes = narrow ? 9 : 11;
  const maxCap = Math.max(...caps, 1);

  const onPathKey = new Set(shownPath.map((a) => `${a.i}:${a.dir}`));

  const status = (() => {
    if (done)
      return {
        tone: 'good' as const,
        text: en ? `No augmenting path remains: the flow is maximum, $\\abs{f} = ${value}$. Vertices reachable from $s$ in the residual graph (shaded) form $S$, and edges from $S$ to $T$ (red) sum to $c(S, T) = ${value}$.` : `No queda camino aumentante: el flujo es máximo, $\\abs{f} = ${value}$. Los vértices alcanzables desde $s$ en el residual (sombreados) forman $S$, y las aristas de $S$ a $T$ (en rojo) suman $c(S, T) = ${value}$.`,
      };
    if (strategy === 'user') {
      if (userComplete) return { tone: (usesBack ? 'warn' : 'info') as 'warn' | 'info', text: en ? `Complete path with bottleneck $\\delta = ${delta}$${usesBack ? '. It uses a reverse arc and returns flow along an edge it previously traversed.' : '.'} Press “Augment”.` : `Camino completo con cuello $\\delta = ${delta}$${usesBack ? '. Usa un arco inverso: devolverá flujo de una arista por la que ya pasaba.' : '.'} Pulsa «Aumentar».` };
      return { tone: 'info' as const, text: en ? `Build a path from $s$ to $t$ by selecting neighboring vertices along residual arcs (with dashed rings). Select a vertex on the path to truncate it.` : `Construye un camino de $s$ a $t$ pulsando vértices vecinos por arcos residuales (los de anillo discontinuo). Pulsa un vértice del camino para recortarlo.` };
    }
    return { tone: (usesBack ? 'warn' : 'info') as 'warn' | 'info', text: en ? `Next path: ${pathText(net, shownPath)}, with bottleneck $\\delta = ${delta}$${usesBack ? ', and it uses a reverse arc' : ''}.` : `Próximo camino: ${pathText(net, shownPath)}, con cuello $\\delta = ${delta}$${usesBack ? ', y pasa por un arco inverso' : ''}.` };
  })();

  return (
    <Widget
      onReset={() => {
        const s0 = initialState();
        setNetKey('diamond');
        setCaps(s0.caps);
        setHist(s0.hist);
        setView('residual');
        setStrategy('user');
        setUserPath([0]);
        setSel(null);
      }}
      hint={en ? "Two units have already been sent along s→a→b→t. Find another path in the residual: only one remains, using reverse arc b→a." : "Ya se han enviado 2 unidades por s→a→b→t. Busca otro camino en el residual: solo queda uno, y usa el arco inverso b→a."}
      controls={
        <>
          <Segmented<NetKey>
            label={en ? "Network" : "Red"}
            value={netKey}
            options={[
              { value: 'diamond', label: en ? "Diamond" : "Diamante" },
              { value: 'clrs', label: en ? "Classic" : "Clásica" },
              { value: 'trap', label: en ? "Trap" : "Trampa" },
            ]}
            onChange={(k) => {
              setNetKey(k);
              resetTo(k);
            }}
          />
          <Segmented<View>
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'flow', label: en ? "Flow" : "Flujo" },
              { value: 'residual', label: 'Residual' },
            ]}
            onChange={setView}
          />
          <Segmented<Strategy>
            label={en ? "Path" : "Camino"}
            value={strategy}
            options={[
              { value: 'user', label: en ? "You" : "Tú" },
              { value: 'bfs', label: 'BFS' },
              { value: 'fat', label: en ? "Widest" : "Ancho" },
              { value: 'worst', label: en ? "Worst" : "Peor" },
            ]}
            onChange={(s) => {
              setStrategy(s);
              setUserPath([net.s]);
            }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={doAugment} disabled={!proposal || done}>
              {en ? 'Augment' : 'Aumentar'}
            </Button>
            <Button onClick={runToEnd} disabled={done} title={strategy === 'user' ? (en ? 'Complete with BFS paths' : 'Completa con caminos de BFS') : (en ? 'Repeat the strategy until no path remains' : 'Repite la estrategia hasta que no quede camino')}>
              {strategy === 'user' ? (en ? 'Complete (BFS)' : 'Completar (BFS)') : (en ? 'Finish' : 'Hasta el final')}
            </Button>
            <Button
              onClick={() => {
                setHist(hist.slice(0, -1));
                setUserPath([net.s]);
              }}
              disabled={!hist.length}
            >
              {en ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
          {sel !== null && (
            <Slider
              label={`${en ? 'Capacity of' : 'Capacidad de'} ${net.names[net.edges[sel][0]]}→${net.names[net.edges[sel][1]]}`}
              value={caps[sel]}
              min={0}
              max={net.capMax}
              step={1}
              onChange={(v) => {
                const c = caps.slice();
                c[sel] = Math.round(v);
                setCaps(c);
                setHist([]);
                setUserPath([net.s]);
              }}
              format={(v) => String(Math.round(v))}
            />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Flow value $\\abs{f}$" : "Valor del flujo $\\abs{f}$"} value={String(value)} emphasis color={done ? 'var(--success-ink)' : undefined} />
          <Readout label={en ? "Minimum cut capacity" : "Capacidad del corte mínimo"} value={String(minCut.value)} />
          <Readout label={en ? "Augmentations made" : "Aumentos realizados"} value={String(hist.length)} />
          <Readout label={en ? "Proposed path bottleneck" : "Cuello del camino propuesto"} value={proposal ? String(delta) : '·'} />
          {done && S && <Readout label={en ? "Cut side $S$" : "Lado $S$ del corte"} value={`{${net.names.filter((_, i) => S[i]).join(', ')}}`} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Flow network with its residual graph" : "Red de flujo con su grafo residual"} style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }}>
          {/* lado S del corte al terminar */}
          {S &&
            P.map((p, i) =>
              S[i] ? <circle key={`S${i}`} cx={p[0]} cy={p[1]} r={R + 11} fill="var(--viz-1)" opacity={0.13} /> : null,
            )}

          {view === 'flow' &&
            net.edges.map(([u, v], i) => {
              const fl = f[i];
              const isCut = S !== null && S[u] && !S[v];
              const back = S !== null && !S[u] && S[v];
              const onPath = onPathKey.has(`${i}:1`) || onPathKey.has(`${i}:-1`);
              const w = 1.4 + (5 * fl) / maxCap;
              return (
                <EdgeArrow
                  key={`e${i}`}
                  a={P[u]}
                  b={P[v]}
                  r={R}
                  color={isCut ? C_CUT : fl > 0 ? C_FLOW : 'var(--ink-3)'}
                  width={w}
                  dashed={back}
                  label={`${fl}/${caps[i]}`}
                  labelColor={isCut ? C_CUT : fl === caps[i] && caps[i] > 0 ? 'var(--ink)' : 'var(--ink-2)'}
                  underlay={
                    onPath
                      ? { color: C_PATH, width: w + 10, opacity: 0.45 }
                      : isCut
                        ? { color: C_CUT, width: w + 9, opacity: 0.22 }
                        : sel === i
                          ? { color: 'var(--accent)', width: w + 8, opacity: 0.3 }
                          : undefined
                  }
                  onClick={() => setSel(sel === i ? null : i)}
                  ariaLabel={en ? `edge ${net.names[u]} to ${net.names[v]}, flow ${fl} of ${caps[i]}` : `arista ${net.names[u]} a ${net.names[v]}, flujo ${fl} de ${caps[i]}`}
                />
              );
            })}
          {/* en la vista de flujo, un arco inverso del camino se marca aparte: devuelve flujo */}
          {view === 'flow' &&
            shownPath
              .filter((a) => a.dir === -1)
              .map((a, k) => <EdgeArrow key={`pb${k}`} a={P[a.from]} b={P[a.to]} r={R} bend={bendRes + 4} color={C_PATH} width={2} dashed label={en ? "returns" : "devuelve"} labelShift={8} />)}

          {view === 'residual' &&
            net.edges.flatMap(([u, v], i) => {
              const items = [];
              const r = caps[i] - f[i];
              if (S && S[u] && !S[v]) items.push(<EdgeArrow key={`c${i}`} a={P[u]} b={P[v]} r={R} color={C_CUT} width={1.5} dashed head={false} opacity={0.8} />);
              for (const dir of [1, -1] as const) {
                const amount = dir === 1 ? r : f[i];
                if (amount <= 0) continue;
                const onPath = onPathKey.has(`${i}:${dir}`);
                items.push(
                  <EdgeArrow
                    key={`${dir === 1 ? 'f' : 'b'}${i}`}
                    a={dir === 1 ? P[u] : P[v]}
                    b={dir === 1 ? P[v] : P[u]}
                    r={R}
                    bend={bendRes}
                    color={onPath ? C_PATH : dir === 1 ? C_FWD : C_BACK}
                    width={onPath ? 3.2 : 1.4 + (4 * amount) / maxCap}
                    label={String(amount)}
                    labelColor={onPath ? 'var(--ink)' : undefined}
                    labelShift={6}
                    underlay={onPath ? { color: C_PATH, width: 10, opacity: 0.25 } : undefined}
                    opacity={onPathKey.size && !onPath ? 0.55 : 1}
                  />,
                );
              }
              return items;
            })}

          {net.names.map((name, i) => {
            const inUser = strategy === 'user' && userPath.includes(i);
            return (
              <NodeDot
                key={`n${i}`}
                at={P[i]}
                r={R}
                label={name}
                fill={S && S[i] ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)'}
                stroke={inUser ? C_PATH : i === net.s || i === net.t ? 'var(--ink)' : 'var(--ink-2)'}
                strokeWidth={inUser ? 2.6 : 1.6}
                ring={nextOk.has(i) ? C_PATH : undefined}
                onClick={strategy === 'user' && !done ? () => clickNode(i) : undefined}
                ariaLabel={`${en ? 'vertex' : 'vértice'} ${name}`}
              />
            );
          })}
          {view === 'flow' && sel === null && !narrow && (
            <text x={W - 6} y={H - 6} textAnchor="end" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
              {en ? 'select an edge to change its capacity' : 'pulsa una arista para cambiar su capacidad'}
            </text>
          )}
          {hist.length > 0 && (
            <Tag at={[6, 12]} anchor="start" size={10.5} weight={500} color="var(--ink-3)">
              {`${en ? 'last' : 'último'}: ${pathText(net, hist[hist.length - 1].path)} (+${hist[hist.length - 1].delta})`}
            </Tag>
          )}
        </svg>
        <Legend
          items={
            view === 'flow'
              ? [
                  { label: en ? "flow f/c (width ∝ f)" : "flujo f/c (grosor ∝ f)", color: C_FLOW, kind: 'line' },
                  { label: en ? "augmenting path" : "camino aumentante", color: C_PATH, kind: 'line' },
                  { label: en ? "cut edge" : "arista del corte", color: C_CUT, kind: 'line' },
                ]
              : [
                  { label: en ? "forward arc: c − f" : "arco directo: c − f", color: C_FWD, kind: 'arrow' },
                  { label: en ? "reverse arc: f" : "arco inverso: f", color: C_BACK, kind: 'arrow' },
                  { label: en ? "augmenting path" : "camino aumentante", color: C_PATH, kind: 'line' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
