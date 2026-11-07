import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Callout, Legend, RichText, Player, useStepper, useWidth, r2, ROLE } from '@/widgets/kit';
import { ASIA, ASIA_JOINT, bayesBall, condMI, sci, type BallEvent } from './lib';
import { Edge, edgeGeom, nodeFont, type P2 } from './parts';

/*
  Interactivo 1 de m14-l02: la bola de Bayes sobre la red Asia.
  Pregunta: ¿cuándo deja pasar un conjunto observado la información entre dos variables?
  El lector observa nodos con un clic, elige el origen X y el destino Y, y una bola recorre el grafo con las reglas de
  la alcanzabilidad (Koller y Friedman, algoritmo 3.1). A la derecha se compara la respuesta gráfica con la
  información mutua condicional exacta I(X; Y | Z), calculada por enumeración de las 256 entradas de la conjunta de
  Asia (tablas de bnlearn). Ningún dato es aleatorio.
*/

type Tool = 'obs' | 'x' | 'y';
const bit = (i: number) => 1 << i;
const maskSet = (m: number) => new Set([...Array(8).keys()].filter((i) => m & bit(i)));

const PRESETS: Record<string, { label: string; x: number; y: number; z: number[] }> = {
  colision: { label: 'TB y cáncer, sin observar nada', x: 2, y: 3, z: [] },
  descendiente: { label: 'TB y cáncer, observando la disnea', x: 2, y: 3, z: [7] },
  bifurcacion: { label: 'Cáncer y bronquitis (causa común: fumar)', x: 3, y: 4, z: [] },
  bifurcacionObs: { label: 'Cáncer y bronquitis, observando fumar', x: 3, y: 4, z: [1] },
  cadena: { label: 'Fumar y Rayos X, observando TB o C', x: 1, y: 6, z: [5] },
  lejos: { label: 'Viaje y disnea, observando TB o C', x: 0, y: 7, z: [5] },
  indirecto: { label: 'Viaje y fumar, observando Rayos X', x: 0, y: 1, z: [6] },
};

const RULE_TEXT: Record<BallEvent['rule'], string> = {
  start: 'Sale del origen: una bola que parte de X puede ir a sus padres y a sus hijos.',
  'chain-open': 'No está observado y la bola viene de un hijo: cadena o bifurcación abiertas, sigue a padres e hijos.',
  'blocked-up': 'Está observado y la bola viene de un hijo: la cadena o la bifurcación se cierran. La bola se detiene.',
  'down-pass': 'No está observado y la bola viene de un padre: pasa a los hijos. No rebota: un colisionador sin evidencia bloquea.',
  'down-bounce': 'Está observado y la bola viene de un padre: la cadena se cierra, pero el colisionador se abre y la bola rebota a los padres.',
  'down-pass-bounce': 'No está observado, pero tiene un descendiente observado: pasa a los hijos y, además, el colisionador está activo y rebota a los padres.',
  'down-blocked': 'No está observado, la bola viene de un padre y ningún descendiente está observado: se detiene.',
};

export default function BayesBall() {
  const [X, setX] = useState(2);
  const [Y, setY] = useState(3);
  const [zmask, setZmask] = useState(bit(7));
  const [tool, setTool] = useState<Tool>('obs');
  const [preset, setPreset] = useState('descendiente');
  const [note, setNote] = useState('');
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const Z = useMemo(() => maskSet(zmask), [zmask]);
  const ball = useMemo(() => bayesBall(ASIA.parents, X, Z), [X, Z]);
  const T = ball.events.length;
  const stepper = useStepper(T, { interval: 650 });
  const step = Math.min(stepper.step, T - 1);

  // al cambiar la consulta se muestra el recorrido completo; el reproductor permite verlo crecer
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(T - 1);
  }, [ball]); // eslint-disable-line react-hooks/exhaustive-deps

  const connected = ball.reach.has(Y);
  const Zlist = [...Z].sort((a, b) => a - b);
  const mi = useMemo(() => condMI(ASIA_JOINT, 8, X, Y, Zlist), [X, Y, zmask]); // eslint-disable-line react-hooks/exhaustive-deps
  const independent = Math.abs(mi) < 1e-12;
  const bothParentsObs = Z.has(2) && Z.has(3);

  const click = (i: number) => {
    setPreset('');
    setNote('');
    if (tool === 'x') {
      if (i === Y) setY(X);
      setX(i);
      setZmask((m) => m & ~bit(i));
    } else if (tool === 'y') {
      if (i === X) setX(Y);
      setY(i);
      setZmask((m) => m & ~bit(i));
    } else {
      if (i === X || i === Y) {
        setNote('El origen y el destino no se observan: cámbialos con las herramientas «Origen X» y «Destino Y».');
        return;
      }
      setZmask((m) => m ^ bit(i));
    }
  };

  const applyPreset = (k: string) => {
    const p = PRESETS[k];
    if (!p) return;
    setPreset(k);
    setNote('');
    setX(p.x);
    setY(p.y);
    setZmask(p.z.reduce((m, i) => m | bit(i), 0));
  };

  const reset = () => applyPreset('descendiente');

  // geometría
  const narrow = width < 440;
  const H = Math.round(Math.min(Math.max(width * 0.64, 270), 350));
  const R = narrow ? 19 : 22;
  const padX = R + 12;
  const padTop = R + 16;
  const padBot = R + 8;
  const pts: P2[] = ASIA.pos.map(([fx, fy]) => [r2(padX + fx * (width - 2 * padX)), r2(padTop + fy * (H - padTop - padBot))]);

  // estado hasta el paso actual
  const upto = ball.events.slice(0, step + 1);
  const visitedNodes = new Set<number>();
  const used = new Map<string, { from: number; to: number }>();
  upto.forEach((e) => {
    if (!Z.has(e.node)) visitedNodes.add(e.node);
    if (e.from !== null) used.set(`${e.from}-${e.node}`, { from: e.from, to: e.node });
  });
  const cur = ball.events[step];
  const done = step >= T - 1;
  const parentName = (v: number | null) => (v === null ? '' : ASIA.labels[v]);

  const stepText = cur
    ? `Paso ${step + 1} de ${T}: la bola ${cur.from === null ? 'sale de' : `llega a «${ASIA.labels[cur.node]}» desde «${parentName(cur.from)}» (${cur.dir === 'up' ? 'subiendo, desde un hijo' : 'bajando, desde un padre'})`}${cur.from === null ? ` «${ASIA.labels[cur.node]}»` : ''}. ${RULE_TEXT[cur.rule]}${cur.next.length ? ` Siguientes: ${cur.next.map((v) => `«${ASIA.labels[v]}»`).join(', ')}.` : ''}`
    : '';

  return (
    <Widget
      onReset={reset}
      hint="Elige una herramienta y haz clic en los nodos: observar (sombrea), origen $X$ o destino $Y$. Después reproduce la bola paso a paso."
      controls={
        <>
          <Segmented<Tool>
            label="Qué hace un clic en un nodo"
            value={tool}
            onChange={setTool}
            options={[
              { value: 'obs', label: 'Observar' },
              { value: 'x', label: 'Origen $X$' },
              { value: 'y', label: 'Destino $Y$' },
            ]}
          />
          <Select
            label="Consultas de ejemplo"
            value={preset as string}
            onChange={applyPreset}
            options={[...(preset === '' ? [{ value: '', label: 'Consulta propia' }] : []), ...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: p.label }))]}
          />
          <Button
            onClick={() => {
              setZmask(0);
              setPreset('');
              setNote('');
            }}
          >
            Quitar las observaciones
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Camino activo entre $X$ e $Y$" value={connected ? 'sí: no están d-separados' : 'no: d-separados'} emphasis color={connected ? ROLE.w : ROLE.e2} />
          <Readout label="Observados, $Z$" value={Zlist.length ? Zlist.map((i) => ASIA.labels[i]).join(', ') : 'ninguno'} />
          <Readout label="$I(X;Y \mid Z)$ exacta (nats)" value={independent ? '0' : sci(mi, 2)} />
          {note && (
            <Callout tone="warn">
              <RichText text={note} />
            </Callout>
          )}
          {connected && !independent && (
            <Callout tone="info">
              <RichText text="Hay un camino activo y la información mutua es positiva: la tabla confirma que son dependientes." />
            </Callout>
          )}
          {!connected && independent && (
            <Callout tone="good">
              <RichText text="d-separados, y la enumeración de la conjunta lo confirma: $I = 0$ salvo redondeo." />
            </Callout>
          )}
          {connected && independent && (
            <Callout tone="warn">
              <RichText
                text={
                  bothParentsObs
                    ? 'No están d-separados, pero $I = 0$. El grafo solo garantiza independencias, no dependencias: aquí «TB o C» es una función determinista de sus padres, y con TB y cáncer observados no queda nada por aprender de ella.'
                    : 'No están d-separados, pero $I = 0$: una independencia que el grafo no garantiza y que depende de los números.'
                }
              />
            </Callout>
          )}
          {!connected && !independent && <Callout tone="warn"><RichText text="Imposible: d-separados y dependientes contradiría el teorema de solidez." /></Callout>}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Red Asia con la bola de Bayes">
          {/* aristas de la red */}
          {ASIA.parents.map((ps, c) => ps.map((p) => <Edge key={`e${p}-${c}`} a={pts[p]} b={pts[c]} ra={R} rb={R} color="var(--ink-3)" width={1.5} />))}
          {/* aristas recorridas por la bola, con el sentido del recorrido */}
          {[...used.values()].map(({ from, to }) => {
            const g = edgeGeom(pts[from], pts[to], R, R, 0, 2);
            const mx = r2((g.s[0] + g.e[0]) / 2);
            const my = r2((g.s[1] + g.e[1]) / 2);
            const s = 6;
            const tri = `${r2(mx + g.ux * s)},${r2(my + g.uy * s)} ${r2(mx - g.ux * s - g.uy * s * 0.7)},${r2(my - g.uy * s + g.ux * s * 0.7)} ${r2(mx - g.ux * s + g.uy * s * 0.7)},${r2(my - g.uy * s - g.ux * s * 0.7)}`;
            return (
              <g key={`u${from}-${to}`}>
                <line x1={r2(g.s[0])} y1={r2(g.s[1])} x2={r2(g.e[0])} y2={r2(g.e[1])} stroke={ROLE.w} strokeWidth={4} strokeLinecap="round" opacity={0.75} />
                <polygon points={tri} fill={ROLE.w} />
              </g>
            );
          })}
          {/* nodos */}
          {pts.map((p, i) => {
            const obs = Z.has(i);
            const isX = i === X;
            const isY = i === Y;
            const reached = visitedNodes.has(i) && !isX;
            const stroke = isX ? ROLE.u : isY ? ROLE.e1 : reached ? ROLE.w : 'var(--ink-3)';
            const sw = isX || isY ? 3.5 : reached ? 3 : 1.5;
            return (
              <g
                key={i}
                role="button"
                tabIndex={0}
                aria-label={`${ASIA.labels[i]}${obs ? ' (observado)' : ''}${isX ? ' (origen)' : ''}${isY ? ' (destino)' : ''}`}
                onClick={() => click(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    click(i);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <circle cx={p[0]} cy={p[1]} r={R} fill={obs ? 'var(--ink-2)' : 'var(--surface)'} stroke={stroke} strokeWidth={sw} />
                <text x={p[0]} y={r2(p[1] + 3.8)} textAnchor="middle" fontSize={narrow ? 9.5 : 10.5} style={{ ...nodeFont, fill: obs ? 'var(--ink-inverse)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {ASIA.labels[i]}
                </text>
                {(isX || isY) && (
                  <text x={p[0]} y={r2(p[1] - R - 6)} textAnchor="middle" fontSize={12} style={{ ...nodeFont, fill: isX ? ROLE.u : ROLE.e1 }}>
                    {isX ? 'X' : 'Y'}
                  </text>
                )}
              </g>
            );
          })}
          {/* la bola */}
          {cur && !done && (
            <g>
              <circle cx={pts[cur.node][0]} cy={pts[cur.node][1]} r={r2(R + 6)} fill="none" stroke={ROLE.w} strokeWidth={2} strokeDasharray="3 3" />
              <text x={r2(pts[cur.node][0] + R + 8)} y={r2(pts[cur.node][1] - R + 2)} fontSize={13} style={{ ...nodeFont, fill: ROLE.w }}>
                {cur.dir === 'up' ? '↑' : '↓'}
              </text>
            </g>
          )}
        </svg>
      </div>
      <Legend
        items={[
          { label: 'observado', color: 'var(--ink-2)', kind: 'dot' },
          { label: 'origen $X$', color: ROLE.u, kind: 'dot' },
          { label: 'destino $Y$', color: ROLE.e1, kind: 'dot' },
          { label: 'recorrido de la bola', color: ROLE.w, kind: 'arrow' },
        ]}
      />
      <div style={{ marginTop: '0.4rem' }}>
        <Player stepper={stepper} label={(s) => `paso ${s + 1} de ${T}`} />
      </div>
      <div style={{ font: '400 0.82rem/1.45 var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0.1rem 0', minHeight: '3.6em' }}>
        <RichText text={stepText} />
      </div>
    </Widget>
  );
}
