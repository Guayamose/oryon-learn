import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { DINIC_NET, BIPARTITE_NET, adjacency, arcOf, dinicTrace, px, type Net, type DinicFrame } from './lib';
import { EdgeArrow, NodeDot, Tag, C_FWD, C_BACK, C_PATH, C_CUT, txt, type P2 } from './NetDraw';

/*
  Interactivo 2 de m08-l21: «Las fases de Dinic».
  Pregunta: ¿qué es un flujo bloqueante y por qué cada fase alarga la distancia de s a t?
  Cada fase empieza con un BFS que etiqueta los vértices por nivel; el grafo de niveles solo conserva los arcos
  residuales que suben exactamente un nivel. Un DFS con punteros de arista actual encuentra caminos y los aumenta;
  los callejones sin salida se descartan y el puntero de su predecesor avanza. Al bloquearse, la fase termina, y la
  tira de abajo muestra que la distancia s-t crece estrictamente de fase en fase (3, 4, 5, 8 en la red en capas;
  3 y 9 en la bipartita unitaria).
*/

type NetKey = 'layers' | 'bip';
const NETS: Record<NetKey, Net> = { layers: DINIC_NET, bip: BIPARTITE_NET };

const C_DEAD = 'var(--ink-3)';

function message(fr: DinicFrame, net: Net, en: boolean): { tone: 'info' | 'good' | 'warn'; text: string } {
  const nm = (v: number) => net.names[v];
  const pth = fr.path.length ? [nm(fr.path[0].from), ...fr.path.map((a) => nm(a.to))].join('→') : '';
  if (en) {
    switch (fr.kind) {
      case 'start': return {tone:'info',text:'Zero flow. Each phase begins with BFS from $s$ on residual arcs: a vertex’s level is its distance from $s$.'};
      case 'bfs': return {tone:'info',text:`Phase ${fr.phase}: BFS gives $d(s, t) = ${fr.level[net.t]}$. The level graph keeps only arcs rising exactly one level; the others (faint) cannot lie on a shortest path.`};
      case 'augment': return {tone:'good',text:`DFS follows pointers and finds ${pth}, with bottleneck $\\delta = ${fr.delta}$. At least one arc saturates and leaves the level graph.`};
      case 'retreat': return {tone:'warn',text:`Dead end at ${nm(fr.vertex)}: no useful arc rises from it. It is discarded for the phase and its predecessor’s pointer advances, so it is not explored again.`};
      case 'blocked': return {tone:'info',text:`Blocking flow: every $s$–$t$ path in the level graph has a saturated arc. The new residual has no path of length ${fr.dists[fr.dists.length - 1]}, so the next phase is longer.`};
      case 'done': return {tone:'good',text:`BFS can no longer reach $t$: flow is maximum, $\\abs{f} = ${fr.flow}$, after ${fr.dists.length} phases. Leveled vertices (shaded) form side $S$ of a minimum cut.`};
    }
  }
  switch (fr.kind) {
    case 'start':
      return { tone: 'info', text: 'Flujo nulo. Cada fase empieza con un BFS desde $s$ por los arcos residuales: el nivel de un vértice es su distancia a $s$.' };
    case 'bfs':
      return {
        tone: 'info',
        text: `Fase ${fr.phase}: el BFS da $d(s, t) = ${fr.level[net.t]}$. El grafo de niveles conserva solo los arcos que suben exactamente un nivel; los demás (tenues) no pueden estar en un camino más corto.`,
      };
    case 'augment':
      return { tone: 'good', text: `El DFS sigue los punteros y encuentra ${pth}, con cuello $\\delta = ${fr.delta}$. Al menos un arco del camino queda saturado y sale del grafo de niveles.` };
    case 'retreat':
      return {
        tone: 'warn',
        text: `Callejón sin salida en ${nm(fr.vertex)}: ningún arco útil sube desde él. Se descarta para el resto de la fase y el puntero de su predecesor avanza, así que no se vuelve a explorar.`,
      };
    case 'blocked':
      return {
        tone: 'info',
        text: `Flujo bloqueante: todo camino de $s$ a $t$ en el grafo de niveles tiene un arco saturado. En el residual nuevo no queda ningún camino de longitud ${fr.dists[fr.dists.length - 1]}, así que la próxima fase será más larga.`,
      };
    case 'done':
      return { tone: 'good', text: `El BFS ya no alcanza $t$: el flujo es máximo, $\\abs{f} = ${fr.flow}$, tras ${fr.dists.length} fases. Los vértices con nivel (sombreados) forman el lado $S$ de un corte mínimo.` };
  }
}

export default function DinicLevels({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [netKey, setNetKey] = useState<NetKey>('layers');
  const [showPtr, setShowPtr] = useState(true);
  const [onlyLevel, setOnlyLevel] = useState(false);
  const net = NETS[netKey];
  // se empieza en el primer BFS: el fotograma de flujo nulo sin niveles no enseña nada
  const frames = useMemo(() => dinicTrace(net).filter((x) => x.kind !== 'start'), [net]);
  const adj = useMemo(() => adjacency(net), [net]);
  const stepper = useStepper(frames.length, { interval: 1100 });
  const fr = frames[Math.min(stepper.step, frames.length - 1)];
  const caps = net.edges.map((e) => e[2]);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);

  const narrow = W < 470;
  const netH = narrow ? 230 : 260;
  const mx = narrow ? 22 : 36;
  const my = 34;
  const R = narrow ? 12.5 : 15;
  const P: P2[] = net.pos.map(([x, y]) => [px(mx + x * (W - 2 * mx)), px(my + y * (netH - 2 * my))]);
  const bend = narrow ? 7 : 9;
  const inPhase = fr.kind !== 'start' && fr.kind !== 'done';
  const lvl = fr.level;
  const finalS = fr.kind === 'done' ? lvl.map((l) => l >= 0) : null;

  const pathKeys = new Set(fr.path.map((a) => `${a.i}:${a.dir}`));
  const maxCap = Math.max(...caps);

  // tira inferior: distancia por fase
  const stripY = netH + 18;
  const stripH = 74;
  const H = stripY + stripH + 8;
  const maxPhases = frames[frames.length - 1].dists.length;
  const maxD = Math.max(...frames[frames.length - 1].dists, 1);
  const colW = Math.min(64, (W - 120) / Math.max(maxPhases, 1));

  const msg = message(fr, net, en);

  return (
    <Widget
      onReset={() => {
        setNetKey('layers');
        setShowPtr(true);
        setOnlyLevel(false);
        stepper.reset();
      }}
      hint={en ? "Advance step by step. Watch levels at each phase and the strip below: the distance from s to t never repeats." : "Avanza paso a paso. Mira los niveles al empezar cada fase y la tira de abajo: la distancia de s a t nunca se repite."}
      controls={
        <>
          <Segmented<NetKey>
            label={en ? "Network" : "Red"}
            value={netKey}
            options={[
              { value: 'layers', label: en ? "Layered" : "En capas" },
              { value: 'bip', label: en ? "Unit-capacity bipartite" : "Bipartita unitaria" },
            ]}
            onChange={(k) => {
              setNetKey(k);
              stepper.reset();
            }}
          />
          <Toggle label={en ? "Current-arc pointers" : "Punteros de arista actual"} checked={showPtr} onChange={setShowPtr} />
          <Toggle label={en ? "Hide arcs outside the level graph" : "Ocultar arcos fuera del grafo de niveles"} checked={onlyLevel} onChange={setOnlyLevel} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Phase" : "Fase"} value={fr.phase ? String(fr.phase) : '·'} />
          <Readout label={en ? "Phase distance $d(s, t)$" : "Distancia $d(s, t)$ de la fase"} value={inPhase ? String(fr.dists[fr.dists.length - 1]) : '·'} emphasis />
          <Readout label={en ? "Flow value $\\abs{f}$" : "Valor del flujo $\\abs{f}$"} value={String(fr.flow)} emphasis />
          <Readout label={en ? "Augmentations in phase" : "Aumentos en la fase"} value={inPhase ? String(fr.augs[fr.augs.length - 1]) : '·'} />
          <Readout label={en ? "Pointer advances (total)" : "Avances de puntero (total)"} value={String(fr.scans)} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player stepper={stepper} label={(k) => `${en?'step':'paso'} ${k + 1} ${en?'of':'de'} ${frames.length}`} />
        <svg width={W} height={H} role="img" aria-label={en ? "Residual graph with Dinic levels and distance by phase" : "Grafo residual con los niveles de Dinic y distancia por fase"} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {finalS &&
            P.map((p, i) => (finalS[i] ? <circle key={`S${i}`} cx={p[0]} cy={p[1]} r={R + 10} fill="var(--viz-1)" opacity={0.13} /> : null))}
          {/* arcos residuales */}
          {net.edges.flatMap(([u, v], i) => {
            const items = [];
            for (const dir of [1, -1] as const) {
              const a = arcOf(net, caps, fr.f, i, dir);
              if (a.r <= 0) continue;
              const inLevel = inPhase && lvl[a.from] >= 0 && lvl[a.to] === lvl[a.from] + 1 && !fr.dead[a.to] && !fr.dead[a.from];
              if (onlyLevel && inPhase && !inLevel) continue;
              const onPath = pathKeys.has(`${i}:${dir}`);
              items.push(
                <EdgeArrow
                  key={`a${i}${dir}`}
                  a={P[a.from]}
                  b={P[a.to]}
                  r={R}
                  bend={bend}
                  color={onPath ? C_PATH : dir === 1 ? C_FWD : C_BACK}
                  width={onPath ? 3 : 1.2 + (3 * a.r) / maxCap}
                  opacity={!inPhase || inLevel || onPath ? 1 : 0.22}
                  label={(inLevel || !inPhase) && maxCap > 1 ? String(a.r) : undefined}
                  labelShift={5}
                  underlay={onPath ? { color: C_PATH, width: 8, opacity: 0.22 } : undefined}
                />,
              );
            }
            if (finalS && finalS[u] && !finalS[v]) items.push(<EdgeArrow key={`c${i}`} a={P[u]} b={P[v]} r={R} color={C_CUT} width={1.5} dashed head={false} opacity={0.85} />);
            return items;
          })}
          {/* punteros de arista actual */}
          {showPtr &&
            inPhase &&
            net.names.map((_, u) => {
              if (u === net.t || lvl[u] < 0 || fr.dead[u] || fr.ptr[u] >= adj[u].length) return null;
              const { i, dir } = adj[u][fr.ptr[u]];
              const [a, b] = net.edges[i];
              const other = dir === 1 ? b : a;
              const dx = P[other][0] - P[u][0];
              const dy = P[other][1] - P[u][1];
              const L = Math.hypot(dx, dy) || 1;
              const d = R + 6;
              return <circle key={`p${u}`} cx={px(P[u][0] + (dx / L) * d)} cy={px(P[u][1] + (dy / L) * d)} r={3.6} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.2} />;
            })}
          {/* vértices y niveles */}
          {net.names.map((name, i) => {
            const dead = inPhase && fr.dead[i];
            const isRetreat = fr.kind === 'retreat' && fr.vertex === i;
            const up = net.pos[i][1] < 0.5 || i === net.s || i === net.t;
            return (
              <g key={`n${i}`}>
                <NodeDot
                  at={P[i]}
                  r={R}
                  label={name}
                  fill={dead ? 'var(--surface-3)' : finalS && finalS[i] ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)'}
                  stroke={isRetreat ? C_CUT : dead ? C_DEAD : 'var(--ink-2)'}
                  strokeWidth={isRetreat ? 2.8 : 1.6}
                />
                {inPhase && (
                  <Tag at={[P[i][0], P[i][1] + (up ? -(R + 10) : R + 11)]} size={10.5} color={lvl[i] >= 0 ? 'var(--viz-7)' : 'var(--ink-3)'}>
                    {lvl[i] >= 0 ? (dead ? `✕ ${lvl[i]}` : `ℓ=${lvl[i]}`) : '∞'}
                  </Tag>
                )}
              </g>
            );
          })}

          {/* tira: distancia s-t por fase */}
          <line x1={0} x2={W} y1={stripY - 8} y2={stripY - 8} stroke="var(--line)" />
          <text x={4} y={stripY + 8} style={{ ...txt, fontSize: 10.5, fontWeight: 600 }}>
            {en ? 'd(s, t) by phase' : 'd(s, t) por fase'}
          </text>
          {Array.from({ length: maxPhases }, (_, k) => {
            const known = k < fr.dists.length;
            const d = known ? fr.dists[k] : 0;
            const x0 = 110 + k * colW;
            const bh = known ? ((stripH - 30) * d) / maxD : 0;
            const cur = inPhase && k === fr.dists.length - 1;
            return (
              <g key={`d${k}`}>
                <rect x={px(x0 + 6)} y={px(stripY + stripH - 16 - bh)} width={px(colW - 12)} height={px(bh)} rx={3} fill={cur ? 'var(--viz-7)' : 'var(--ink-3)'} opacity={cur ? 0.85 : 0.45} />
                {known && (
                  <text x={px(x0 + colW / 2)} y={px(stripY + stripH - 20 - bh)} textAnchor="middle" style={{ ...txt, fontSize: 11, fontWeight: 700, fill: 'var(--ink)' }}>
                    {d}
                  </text>
                )}
                <text x={px(x0 + colW / 2)} y={stripY + stripH - 3} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
                  {`${en ? 'phase' : 'fase'} ${k + 1}`}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? "forward residual arc" : "arco residual directo", color: C_FWD, kind: 'arrow' },
            { label: en ? "reverse arc" : "arco inverso", color: C_BACK, kind: 'arrow' },
            { label: en ? "DFS path" : "camino del DFS", color: C_PATH, kind: 'line' },
            { label: en ? "level ℓ (BFS distance)" : "nivel ℓ (distancia BFS)", color: 'var(--viz-7)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
