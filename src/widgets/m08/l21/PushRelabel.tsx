import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { CLRS, DINIC_NET, pushRelabelTrace, px, type Net, type PRFrame } from './lib';
import { EdgeArrow, Tag, C_FLOW, C_PATH, txt, type P2 } from './NetDraw';

/*
  Interactivo 3 de m08-l21: «Push-relabel: el agua baja».
  Pregunta: ¿cómo puede un algoritmo que solo hace operaciones locales (empujar el exceso a un vecino más bajo o
  elevar un vértice) acabar con un flujo máximo, y qué ahorran las heurísticas?
  El eje vertical es la altura. El preflujo inicial satura las aristas de s, que está a altura n. El exceso solo baja
  de un escalón en un escalón; cuando un vértice no puede bajar más, se eleva. El exceso que no cabe en t acaba
  subiendo por encima de n y vuelve a s. Las heurísticas (alturas iniciales exactas y hueco) cambian el número de
  operaciones, que se lee en vivo.
*/

type NetKey = 'clrs' | 'layers';
const NETS: Record<NetKey, { net: Net; order: number[] }> = {
  clrs: { net: CLRS, order: [0, 1, 2, 3, 4, 5] },
  layers: { net: DINIC_NET, order: [0, 1, 5, 2, 6, 3, 7, 4, 8, 9] },
};

const C_EX = 'var(--viz-1)';

function message(fr: PRFrame, net: Net, en: boolean): { tone: 'info' | 'good' | 'warn'; text: string } {
  const nm = (v: number) => net.names[v];
  const n = net.names.length;
  if (en) {
    switch (fr.kind) {
      case 'init': return {tone:'info',text:`Initial preflow: arcs leaving $s$ are saturated and $s$ is set to height $n = ${n}$. Its neighbors acquire excess and enter the queue.`};
      case 'push': return {tone:'info',text:`${fr.saturating?'Saturating':'Non-saturating'} push from ${nm(fr.arc!.from)} to ${nm(fr.arc!.to)}: $\\delta = ${fr.delta}$${fr.arc!.dir === -1 ? ' along a reverse arc (returns flow)' : ''}. Pushes only go downhill, from height $h$ to $h - 1$.`};
      case 'relabel': return {tone:'warn',text:`No residual arc descends from ${nm(fr.vertex)}: relabel it to $1 +$ the smallest height of its residual neighbors, $h = ${fr.h[fr.vertex]}$.`};
      case 'gap': return {tone:'warn',text:`Gap: no vertex remains at the height ${nm(fr.vertex)} just left. Vertices between that height and $n$ (${fr.lifted.map(nm).join(', ')}) cannot reach $t$ and jump to $n + 1 = ${n + 1}$.`};
      case 'done': return {tone:'good',text:`No vertices have excess: the preflow is a maximum flow, $\\abs{f} = ${fr.ex[net.t]}$ (the amount reaching $t$).`};
    }
  }
  switch (fr.kind) {
    case 'init':
      return { tone: 'info', text: `Preflujo inicial: se saturan las aristas que salen de $s$, que se coloca a altura $n = ${n}$. Sus vecinos quedan con exceso y entran en la cola.` };
    case 'push':
      return {
        tone: 'info',
        text: `Empuje ${fr.saturating ? 'saturante' : 'no saturante'} de ${nm(fr.arc!.from)} a ${nm(fr.arc!.to)}: $\\delta = ${fr.delta}$${fr.arc!.dir === -1 ? ' por un arco inverso (devuelve flujo)' : ''}. Solo se empuja cuesta abajo, de la altura $h$ a la $h - 1$.`,
      };
    case 'relabel':
      return { tone: 'warn', text: `Ningún arco residual baja desde ${nm(fr.vertex)}: se reetiqueta a $1 +$ la menor altura de sus vecinos residuales, $h = ${fr.h[fr.vertex]}$.` };
    case 'gap':
      return {
        tone: 'warn',
        text: `Hueco: no queda ningún vértice a la altura que ${nm(fr.vertex)} acaba de dejar. Los que están entre esa altura y $n$ (${fr.lifted.map(nm).join(', ')}) ya no pueden llegar a $t$ y saltan a $n + 1 = ${n + 1}$ de una vez.`,
      };
    case 'done':
      return { tone: 'good', text: `No quedan vértices con exceso: el preflujo es un flujo y es máximo, $\\abs{f} = ${fr.ex[net.t]}$ (lo que ha llegado a $t$).` };
  }
}

export default function PushRelabel({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [netKey, setNetKey] = useState<NetKey>('clrs');
  const [gap, setGap] = useState(false);
  const [globalInit, setGlobalInit] = useState(false);
  const { net, order } = NETS[netKey];
  const frames = useMemo(() => pushRelabelTrace(net, { gap, globalInit }), [net, gap, globalInit]);
  const stepper = useStepper(frames.length, { interval: 900 });
  const fr = frames[Math.min(stepper.step, frames.length - 1)];
  const last = frames[frames.length - 1];
  const n = net.names.length;
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);

  const narrow = W < 470;
  const maxH = Math.max(n + 1, ...frames.map((f) => Math.max(...f.h)));
  const H = narrow ? 330 : 380;
  const left = narrow ? 34 : 44;
  const right = 18;
  const top = 26;
  const bottom = 36;
  const R = narrow ? 11 : 13;
  const xOf = (v: number) => left + R + (order.indexOf(v) / (n - 1)) * (W - left - right - 2 * R);
  const yOf = (h: number) => top + (1 - h / maxH) * (H - top - bottom);
  const P: P2[] = net.names.map((_, v) => [px(xOf(v)), px(yOf(fr.h[v]))]);
  const caps = net.edges.map((e) => e[2]);
  const maxCap = Math.max(...caps);
  const msg = message(fr, net, en);
  const activeNames = fr.active.map((v) => net.names[v]).join(', ');

  return (
    <Widget
      onReset={() => {
        setNetKey('clrs');
        setGap(false);
        setGlobalInit(false);
        stepper.reset();
      }}
      hint={en ? "Advance step by step and follow the water: it descends one level at a time. Then enable the heuristics and compare final counts." : "Avanza paso a paso y sigue el agua: solo baja un escalón cada vez. Luego activa las heurísticas y compara los contadores al final."}
      controls={
        <>
          <Segmented<NetKey>
            label={en ? "Network" : "Red"}
            value={netKey}
            options={[
              { value: 'clrs', label: en ? "Classic" : "Clásica" },
              { value: 'layers', label: en ? "Layered" : "En capas" },
            ]}
            onChange={(k) => {
              setNetKey(k);
              stepper.reset();
            }}
          />
          <Toggle
            label={en ? "Exact initial heights" : "Alturas iniciales exactas"}
            checked={globalInit}
            onChange={(v) => {
              setGlobalInit(v);
              stepper.reset();
            }}
          />
          <Toggle
            label={en ? "Gap heuristic" : "Heurística del hueco"}
            checked={gap}
            onChange={(v) => {
              setGap(v);
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Excess at $t$" : "Exceso en $t$"} value={String(fr.ex[net.t])} emphasis />
          <Readout label={en ? "Active queue" : "Cola de activos"} value={activeNames || (en?'empty':'vacía')} />
          <Readout label={en ? "Pushes (saturating)" : "Empujes (saturantes)"} value={`${fr.pushes} (${fr.satPushes})`} />
          <Readout label={en ? "Relabels" : "Reetiquetados"} value={String(fr.relabels)} />
          <Readout label={en ? "At completion: pushes and relabels" : "Al terminar: empujes y reetiquetados"} value={`${last.pushes} ${en?'and':'y'} ${last.relabels}`} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player stepper={stepper} label={(k) => `${en?'step':'paso'} ${k + 1} ${en?'of':'de'} ${frames.length}`} />
        <svg width={W} height={H} role="img" aria-label={en ? "Vertices placed at their heights with current preflow" : "Vértices colocados a su altura con el preflujo actual"} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {/* escalones de altura */}
          {Array.from({ length: maxH + 1 }, (_, h) => (
            <g key={`h${h}`}>
              <line x1={left - 4} x2={W - right + 4} y1={px(yOf(h))} y2={px(yOf(h))} stroke={h === n ? 'var(--viz-7)' : 'var(--viz-grid)'} strokeWidth={h === n ? 1.4 : 1} strokeDasharray={h === n ? '6 4' : undefined} />
              {(h % (narrow && maxH > 12 ? 2 : 1) === 0 || h === n) && (
                <text x={left - 8} y={px(yOf(h) + 3.5)} textAnchor="end" style={{ ...txt, fontSize: 10, fill: h === n ? 'var(--viz-7)' : 'var(--ink-3)' }}>
                  {h === n ? `n=${h}` : h}
                </text>
              )}
            </g>
          ))}
          <text x={4} y={12} style={{ ...txt, fontSize: 10.5, fontWeight: 600 }}>
            {en ? 'height h' : 'altura h'}
          </text>
          {/* aristas con su flujo */}
          {net.edges.map(([u, v], i) => {
            const isPush = fr.kind === 'push' && fr.arc && fr.arc.i === i;
            const fl = fr.f[i];
            // las aristas que saltan columnas se curvan para no pasar por encima de los vértices intermedios
            const skip = Math.abs(order.indexOf(u) - order.indexOf(v)) - 1;
            return (
              <EdgeArrow
                key={`e${i}`}
                a={P[u]}
                b={P[v]}
                r={R}
                bend={skip > 0 ? (order.indexOf(v) > order.indexOf(u) ? -1 : 1) * (7 + 5 * skip) : 0}
                color={isPush ? C_PATH : fl > 0 ? C_FLOW : 'var(--ink-3)'}
                width={isPush ? 3 : 1.1 + (3.5 * fl) / maxCap}
                opacity={isPush || fl > 0 ? 1 : 0.45}
                label={isPush || (!narrow && fl > 0) ? `${fl}/${caps[i]}` : undefined}
                labelColor={isPush ? 'var(--ink)' : 'var(--ink-3)'}
                underlay={isPush ? { color: C_PATH, width: 9, opacity: 0.22 } : undefined}
              />
            );
          })}
          {isPushBack(fr) && (
            <EdgeArrow a={P[fr.arc!.from]} b={P[fr.arc!.to]} r={R} bend={8} color={C_PATH} width={2} dashed label={`${en?'returns':'devuelve'} ${fr.delta}`} labelShift={8} />
          )}
          {/* vértices */}
          {net.names.map((name, v) => {
            const ex = v === net.s || v === net.t ? 0 : fr.ex[v];
            const hot = (fr.kind === 'relabel' || fr.kind === 'gap') && fr.vertex === v;
            const lifted = fr.kind === 'gap' && fr.lifted.includes(v);
            return (
              <g key={`v${v}`}>
                {ex > 0 && <circle cx={P[v][0]} cy={P[v][1]} r={px(R + 3 + 2.2 * Math.sqrt(ex))} fill={C_EX} opacity={0.2} />}
                <circle cx={P[v][0]} cy={P[v][1]} r={R} fill={ex > 0 ? 'color-mix(in srgb, var(--viz-1) 28%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={hot || lifted ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={hot || lifted ? 2.6 : 1.5} />
                <text x={P[v][0]} y={px(P[v][1] + 4)} textAnchor="middle" style={{ ...txt, fontSize: 12, fontWeight: 700, fill: 'var(--ink)' }}>
                  {name}
                </text>
                {ex > 0 && (
                  <Tag at={[P[v][0], P[v][1] + R + 9]} color={C_EX} size={10.5}>
                    {`e=${ex}`}
                  </Tag>
                )}
                {v === net.t && fr.ex[v] > 0 && (
                  <Tag at={[P[v][0], P[v][1] + R + 9]} color="var(--success-ink)" size={10.5}>
                    {`${en ? 'arrives' : 'llega'} ${fr.ex[v]}`}
                  </Tag>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? "flow f/c" : "flujo f/c", color: C_FLOW, kind: 'line' },
            { label: en ? "current push" : "empuje actual", color: C_PATH, kind: 'line' },
            { label: en ? "excess (retained water)" : "exceso (agua retenida)", color: C_EX, kind: 'area' },
            { label: en ? "source height n" : "altura n de la fuente", color: 'var(--viz-7)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

const isPushBack = (fr: PRFrame) => fr.kind === 'push' && fr.arc !== null && fr.arc.dir === -1;
