import { useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { components, edgeGeom, hierholzerSnaps, r2, type Edge, type Pt } from './lib';

/*
  Interactivo 3 de m01-l14: los puentes de Königsberg editables.
  Pregunta: ¿cuándo se pueden cruzar todos los puentes exactamente una vez, y cómo se construye el paseo?
  El lector pone y quita puentes pulsando los huecos del mapa (los 7 de 1736 vienen puestos). En vivo: grados de las
  cuatro zonas con su paridad y el veredicto de Euler. Con 0 o 2 zonas impares (y todo conexo), Hierholzer construye
  el recorrido: camina hasta atascarse, vuelve a salir desde un punto del recorrido con puentes libres y empalma.
  Cada subrecorrido lleva su color, en el mapa y en el multigrafo abstracto de Euler.
*/

const NAMES = ['A', 'B', 'C', 'D'];
const FULL = ['A (orilla norte)', 'B (orilla sur)', 'C (isla de Kneiphof)', 'D (zona este)'];
const name = (v: number) => NAMES[v];
const TOUR = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)'];

const MW = 600;
const MH = 340;

// curvas de los brazos del río al este: cúbicas de (440, 118) a (610, 62) y su simétrica
const cubic = (t: number, p0: Pt, p1: Pt, p2: Pt, p3: Pt): { p: Pt; ang: number } => {
  const u = 1 - t;
  const p: Pt = [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
  const d = [
    3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]),
    3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]),
  ];
  return { p: [r2(p[0]), r2(p[1])], ang: (Math.atan2(d[1], d[0]) * 180) / Math.PI };
};
const NE: [Pt, Pt, Pt, Pt] = [[440, 118], [500, 118], [540, 100], [610, 62]];
const SE: [Pt, Pt, Pt, Pt] = [[440, 242], [500, 242], [540, 260], [610, 298]];

interface Slot {
  u: number;
  v: number;
  at: Pt;
  rot: number; // grados: orientación del tablero del puente
  historic: boolean;
}

const SLOTS: Slot[] = (() => {
  const s: Slot[] = [];
  // A-C sobre el brazo norte y B-C sobre el brazo sur
  [235, 305].forEach((x) => s.push({ u: 0, v: 2, at: [x, 118], rot: 90, historic: true }));
  [235, 305].forEach((x) => s.push({ u: 1, v: 2, at: [x, 242], rot: 90, historic: true }));
  s.push({ u: 2, v: 3, at: [440, 165], rot: 0, historic: true });
  const ne = cubic(0.4, ...NE);
  const se = cubic(0.4, ...SE);
  s.push({ u: 0, v: 3, at: ne.p, rot: ne.ang + 90, historic: true });
  s.push({ u: 1, v: 3, at: se.p, rot: se.ang + 90, historic: true });
  // huecos para puentes nuevos
  s.push({ u: 0, v: 2, at: [375, 118], rot: 90, historic: false });
  s.push({ u: 1, v: 2, at: [375, 242], rot: 90, historic: false });
  s.push({ u: 2, v: 3, at: [440, 203], rot: 0, historic: false });
  const ne2 = cubic(0.78, ...NE);
  const se2 = cubic(0.78, ...SE);
  s.push({ u: 0, v: 3, at: ne2.p, rot: ne2.ang + 90, historic: false });
  s.push({ u: 1, v: 3, at: se2.p, rot: se2.ang + 90, historic: false });
  s.push({ u: 0, v: 1, at: [105, 180], rot: 90, historic: false });
  return s;
})();

const HISTORIC = SLOTS.map((sl) => sl.historic);

// posiciones del multigrafo abstracto (como en el dibujo clásico: C a la izquierda, D a la derecha)
const GW = 260;
const GH = 300;
const GP: Pt[] = [[130, 42], [130, 258], [68, 150], [192, 150]];

export default function Konigsberg({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const noteText = (s: string) => !en ? s : s.replace('Recorrido completo:', 'Complete walk:').replace('Recorrido ', 'Walk ').replace('cruza a', 'crosses to').replace('Se sale de', 'Start from').replace('Atascado en', 'Stuck at').replace('no le quedan puentes libres', 'no unused bridges remain there').replace('Pero quedan puentes sin cruzar', 'But uncrossed bridges remain').replace('está en el recorrido y aún tiene puentes libres: se sale de nuevo desde ahí', 'is on the walk and still has unused bridges: start again there').replace('De vuelta en', 'Back at').replace('el ciclo nuevo se empalma en el recorrido, que ya usa', 'the new cycle is spliced into the walk, which now uses').replace('puentes.', 'bridges.');
  const [on, setOn] = useState<boolean[]>(HISTORIC);
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const wide = width >= 640;
  // escala de los rótulos del mapa: en móvil el mapa se encoge y los textos crecen en unidades del dibujo
  const mapW = wide ? (width * 1.75) / 2.75 : width;
  const fs = r2(Math.min(1.8, Math.max(1, (600 / mapW) * 0.8)));

  const active = SLOTS.map((sl, i) => ({ ...sl, i })).filter((x) => on[x.i]);
  const edges: Edge[] = active.map((x) => [x.u, x.v]);
  const slotOfEdge = active.map((x) => x.i);
  const deg = [0, 0, 0, 0];
  for (const [u, v] of edges) {
    deg[u]++;
    deg[v]++;
  }
  const odd = [0, 1, 2, 3].filter((v) => deg[v] % 2 === 1);
  const comp = components({ n: 4, edges, directed: false });
  const withEdges = [0, 1, 2, 3].filter((v) => deg[v] > 0);
  const connected = withEdges.length > 0 && withEdges.every((v) => comp[v] === comp[withEdges[0]]);
  const isolated = [0, 1, 2, 3].filter((v) => deg[v] === 0);
  const possible = connected && (odd.length === 0 || odd.length === 2);
  const start = odd.length === 2 ? odd[0] : withEdges[0] ?? 0;

  const key = on.map((b) => (b ? 1 : 0)).join('');
  const snaps = useMemo(() => (possible ? hierholzerSnaps(4, edges, start, name) : []), [key, possible, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepper = useStepper(Math.max(1, snaps.length), { interval: 700 });
  const s = possible ? snaps[Math.min(stepper.step, snaps.length - 1)] : null;

  const toggle = (i: number) => {
    setOn((o) => o.map((b, j) => (j === i ? !b : b)));
    stepper.reset();
  };

  // color y número de cada arista activa según el estado de Hierholzer
  const tourOf = (e: number) => (s && s.used.has(e) ? s.used.get(e)! : -1);
  const orderOf = (e: number) => (s && s.phase === 'done' ? s.circuitEdges.indexOf(e) + 1 : 0);
  const inSub = (e: number) => !!s && s.subEdges.includes(e);

  // --- mapa ---
  const water = 'var(--viz-1)';
  const river = (
    <g fill="none" stroke={water} opacity={0.22} strokeWidth={36} strokeLinecap="round" strokeLinejoin="round">
      <path d="M -20 180 L 165 180" />
      <path d={`M 165 180 C 170 125, 200 118, 250 118 L 440 118 C 500 118, 540 100, 610 62`} />
      <path d={`M 165 180 C 170 235, 200 242, 250 242 L 440 242 C 500 242, 540 260, 610 298`} />
      <path d="M 440 118 L 440 242" />
    </g>
  );
  const landLabel = (v: number, at: Pt): ReactNode => {
    const isOdd = deg[v] % 2 === 1;
    const here = s && s.current === v;
    return (
      <g key={`L${v}`}>
        {here && <rect x={r2(at[0] - 58 * fs)} y={r2(at[1] - 26 * fs)} width={r2(116 * fs)} height={r2(50 * fs)} rx={10} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} />}
        <text x={at[0]} y={at[1]} textAnchor="middle" style={{ font: `700 ${r2(22 * fs)}px var(--font-serif, var(--font-sans))`, fill: 'var(--ink)' }}>
          {NAMES[v]}
        </text>
        <text x={at[0]} y={r2(at[1] + 17 * fs)} textAnchor="middle" style={{ font: `600 ${r2(11.5 * fs)}px var(--font-sans)`, fill: isOdd ? 'var(--viz-8)' : 'var(--ink-2)' }}>
          {`${en ? 'degree' : 'grado'} ${deg[v]}${isOdd && fs < 1.2 ? (en ? ' · odd' : ' · impar') : ''}`}
        </text>
      </g>
    );
  };

  const bridges = SLOTS.map((sl, i) => {
    const e = slotOfEdge.indexOf(i);
    const isOn = e >= 0;
    const t = isOn ? tourOf(e) : -1;
    const ord = isOn ? orderOf(e) : 0;
    const color = !isOn ? 'none' : t >= 0 ? TOUR[t % TOUR.length] : 'var(--ink-2)';
    return (
      <g
        key={`b${i}`}
        transform={`translate(${sl.at[0]} ${sl.at[1]}) rotate(${r2(sl.rot)})`}
        onClick={() => toggle(i)}
        style={{ cursor: 'pointer' }}
        tabIndex={0}
        role="button"
        aria-pressed={isOn}
        aria-label={en ? `${isOn ? 'remove' : 'add'} bridge between ${name(sl.u)} and ${name(sl.v)}` : `${isOn ? 'quitar' : 'poner'} puente entre ${name(sl.u)} y ${name(sl.v)}`}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            toggle(i);
          }
        }}
      >
        <rect x={-30} y={-12} width={60} height={24} fill="transparent" />
        <rect
          x={-26}
          y={-7}
          width={52}
          height={14}
          rx={4}
          fill={isOn ? color : 'var(--viz-surface)'}
          fillOpacity={isOn ? (t >= 0 ? 0.95 : 0.85) : 0.6}
          stroke={isOn ? (inSub(e) ? 'var(--accent)' : color) : 'var(--ink-3)'}
          strokeWidth={isOn && inSub(e) ? 2.5 : 1.3}
          strokeDasharray={isOn ? undefined : '4 3'}
        />
        {ord > 0 && (
          <g transform={`rotate(${r2(-sl.rot)})`}>
            <circle r={r2(10 * fs)} fill="var(--bg)" stroke={color} strokeWidth={2} />
            <text y={r2(4 * fs)} textAnchor="middle" style={{ font: `700 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink)' }}>
              {ord}
            </text>
          </g>
        )}
        {!isOn && (
          <text y={4} textAnchor="middle" transform={`rotate(${r2(-sl.rot)})`} style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
            +
          </text>
        )}
      </g>
    );
  });

  const map = (
    <svg viewBox={`0 0 ${MW} ${MH}`} width="100%" style={{ display: 'block', overflow: 'hidden', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Schematic map of Königsberg with the Pregel river, island and bridges' : 'Mapa esquemático de Königsberg con el río Pregel, la isla y los puentes'}>
      {river}
      {landLabel(0, [300, 52])}
      {landLabel(1, [300, 302])}
      {landLabel(2, [300, 186])}
      {landLabel(3, [535, 186])}
      <text x={10} y={150} style={{ font: `italic ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
        {en ? 'Pregel river' : 'río Pregel'}
      </text>
      {bridges}
    </svg>
  );

  // --- multigrafo abstracto ---
  const pairCount = new Map<string, number>();
  const pairIdx: number[] = edges.map(([u, v]) => {
    const k = `${Math.min(u, v)}-${Math.max(u, v)}`;
    const c = pairCount.get(k) ?? 0;
    pairCount.set(k, c + 1);
    return c;
  });
  const graph = (
    <svg viewBox={`0 0 ${GW} ${GH}`} width="100%" style={{ display: 'block', maxWidth: 300, margin: '0 auto', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Euler multigraph: one vertex per area and one edge per bridge' : 'Multigrafo de Euler: un vértice por zona y una arista por puente'}>
      {edges.map(([u, v], e) => {
        const k = pairCount.get(`${Math.min(u, v)}-${Math.max(u, v)}`)!;
        const off = (pairIdx[e] - (k - 1) / 2) * 30;
        const [a, b] = u < v ? [u, v] : [v, u];
        const geo = edgeGeom(GP[a], GP[b], 17, 17, off);
        const t = tourOf(e);
        const ord = orderOf(e);
        const color = t >= 0 ? TOUR[t % TOUR.length] : 'var(--ink-3)';
        return (
          <g key={e}>
            <path d={geo.d} fill="none" stroke={color} strokeWidth={t >= 0 ? 3.5 : 2} strokeLinecap="round" />
            {inSub(e) && <path d={geo.d} fill="none" stroke="var(--accent)" strokeWidth={8} opacity={0.25} strokeLinecap="round" />}
            {ord > 0 && (
              <g>
                <circle cx={geo.mid[0]} cy={geo.mid[1]} r={9} fill="var(--bg)" stroke={color} strokeWidth={1.8} />
                <text x={geo.mid[0]} y={r2(geo.mid[1] + 3.8)} textAnchor="middle" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>
                  {ord}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {GP.map((p, v) => (
        <g key={v}>
          {s && s.current === v && <circle cx={p[0]} cy={p[1]} r={22} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
          <circle cx={p[0]} cy={p[1]} r={16} fill="var(--viz-surface)" stroke={deg[v] % 2 ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={2.5} />
          <text x={p[0]} y={r2(p[1] + 5)} textAnchor="middle" style={{ font: '700 15px var(--font-sans)', fill: 'var(--ink)' }}>
            {NAMES[v]}
          </text>
          <text x={r2(p[0] + (v === 2 ? -6 : v === 3 ? 6 : 22))} y={r2(p[1] + (v < 2 ? 5 : 34))} textAnchor={v === 2 ? 'end' : 'start'} style={{ font: '600 11px var(--font-sans)', fill: deg[v] % 2 ? 'var(--viz-8)' : 'var(--ink-2)' }}>
            {`${en ? 'degree' : 'grado'} ${deg[v]}`}
          </text>
        </g>
      ))}
    </svg>
  );

  // secuencia del recorrido con colores por subrecorrido
  const seq = s && s.circuit.length > 1 && (
    <div style={{ font: '600 0.92rem var(--font-mono)', lineHeight: 1.7, overflowWrap: 'anywhere' }}>
      {s.circuit.map((v, i) => (
        <span key={i}>
          {i > 0 && <span style={{ color: TOUR[(s.used.get(s.circuitEdges[i - 1]) ?? 0) % TOUR.length], fontWeight: 800 }}> → </span>}
          {NAMES[v]}
        </span>
      ))}
    </div>
  );

  const verdict = (() => {
    if (en) {
      if (!edges.length) return { tone: 'info' as const, text: 'There are no bridges. Select gaps marked + to add them.' };
      if (!connected) return { tone: 'warn' as const, text: 'The bridges do not connect all areas they touch: no walk can cross them all.' };
      if (odd.length === 0) return { tone: 'good' as const, text: 'Every area has even degree: an Eulerian **circuit** returns to its starting point.' };
      if (odd.length === 2) return { tone: 'good' as const, text: `Exactly two areas have odd degree, ${name(odd[0])} and ${name(odd[1])}: an Eulerian **trail** starts at one and ends at the other.` };
      return { tone: 'warn' as const, text: `${odd.length} areas have odd degree (${odd.map(name).join(', ')}): impossible. Each intermediate visit uses two bridges, so only the start and end can be odd.` };
    }
    if (!edges.length) return { tone: 'info' as const, text: 'No hay puentes. Pulsa los huecos marcados con + para ponerlos.' };
    if (!connected) return { tone: 'warn' as const, text: 'Los puentes no conectan todas las zonas que tocan: ningún paseo puede cruzarlos todos.' };
    if (odd.length === 0) return { tone: 'good' as const, text: 'Todas las zonas tienen grado par: hay un **circuito** euleriano, que vuelve al punto de partida.' };
    if (odd.length === 2) return { tone: 'good' as const, text: `Exactamente dos zonas impares, ${name(odd[0])} y ${name(odd[1])}: hay un **recorrido** euleriano, que empieza en una y acaba en la otra.` };
    return { tone: 'warn' as const, text: `${odd.length} zonas de grado impar (${odd.map(name).join(', ')}): imposible. Cada paso intermedio por una zona gasta dos puentes, así que solo el inicio y el final pueden ser impares.` };
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setOn(HISTORIC);
        stepper.reset();
      }}
      hint={en ? 'Select a bridge to remove it, or a gap (+) to add one. When a walk exists, play Hierholzer’s algorithm.' : 'Pulsa un puente para quitarlo y un hueco (+) para poner uno nuevo. Cuando el paseo es posible, reproduce el algoritmo de Hierholzer.'}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              onClick={() => {
                setOn(HISTORIC);
                stepper.reset();
              }}
            >
              {en ? 'The seven bridges of 1736' : 'Los 7 puentes de 1736'}
            </Button>
            <Button
              onClick={() => {
                setOn(SLOTS.map((sl, i) => HISTORIC[i] || (sl.u === 0 && sl.v === 1)));
                stepper.reset();
              }}
            >
              {en ? 'Add an A-B bridge' : 'Añadir un puente A-B'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Degrees (A, B, C, D)' : 'Grados (A, B, C, D)'} value={deg.join(', ')} />
          <Readout label={en ? 'Odd-degree areas' : 'Zonas de grado impar'} value={odd.length ? `${odd.length}: ${odd.map(name).join(', ')}` : '0'} emphasis />
          <Readout label={en ? 'Bridges' : 'Puentes'} value={String(edges.length)} />
          {isolated.length > 0 && edges.length > 0 && <Readout label={en ? 'Areas without bridges' : 'Zonas sin puentes'} value={isolated.map(name).join(', ')} />}
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1.75fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.75rem 1rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>{map}</div>
          <div style={{ minWidth: 0 }}>{graph}</div>
        </div>
        <div style={{ marginTop: '0.6rem', minHeight: 30 }}>
          {possible ? (
            <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${snaps.length}`} />
          ) : (
            <div style={{ font: '0.86rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'Hierholzer’s algorithm activates when there are 0 or 2 odd areas and the bridges form a connected whole.' : 'El algoritmo de Hierholzer se activa cuando hay 0 o 2 zonas impares y los puentes forman un todo conexo.'}</div>
          )}
        </div>
        {s && (
          <div style={{ marginTop: '0.4rem', minHeight: 64 }}>
            <div style={{ font: '0.88rem var(--font-sans)', color: 'var(--ink)', marginBottom: '0.2rem' }}>
              <RichText text={noteText(s.note)} />
            </div>
            {seq}
          </div>
        )}
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: en ? 'bridge not yet crossed' : 'puente aún sin cruzar', color: 'var(--ink-2)', kind: 'line' },
              { label: en ? 'first walk' : 'primer recorrido', color: TOUR[0], kind: 'line' },
              { label: en ? 'cycles spliced later' : 'ciclos empalmados después', color: TOUR[1], kind: 'line' },
              { label: en ? 'odd degree' : 'grado impar', color: 'var(--viz-8)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ marginTop: '0.25rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-3)' }}>{(en ? ['A (north bank)', 'B (south bank)', 'C (Kneiphof island)', 'D (eastern area)'] : FULL).join(' · ')}</div>
      </div>
    </Widget>
  );
}
