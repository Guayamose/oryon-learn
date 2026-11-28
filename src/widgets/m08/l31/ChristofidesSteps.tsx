import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Widget, Plot, Draggable, Segmented, Slider, Toggle, Button, Readout, Legend, Player, useStepper, RichText, usePlot, VIZ, type Vec2 } from '@/widgets/kit';
import { TSP_H, TSP_W, christofides, px, randomCities, type Pt } from './lib';

/*
  Interactivo 3 de m08-l31: Christofides paso a paso.
  Ciudades arrastrables (n <= 11). Los siete pasos del algoritmo se recalculan en cada movimiento (árbol generador mínimo de Prim,
  emparejamiento perfecto mínimo exacto por recursión, circuito euleriano de Hierholzer, atajos) junto al árbol doblado y el óptimo
  de Held-Karp. Las lecturas comprueban en vivo las tres desigualdades del análisis: w(T) <= OPT, w(M) <= OPT/2 y el cociente <= 3/2.
*/

type Preset = 'azar' | 'circulo' | 'grupos';
const LET = 'ABCDEFGHIJK';
const STEPS = ['ciudades', 'árbol generador', 'grados impares', 'emparejamiento', 'circuito euleriano', 'atajos', 'óptimo'];

const clampTo = (p: Vec2): Vec2 => [Math.min(TSP_W - 3, Math.max(3, p[0])), Math.min(TSP_H - 3, Math.max(3, p[1]))];

function Layer({ children }: { children: (c: ReturnType<typeof usePlot>) => ReactNode }) {
  return <>{children(usePlot())}</>;
}

function build(p: Preset, n: number, seed: number): Pt[] {
  if (p === 'circulo') {
    return Array.from({ length: n }, (_, i): Pt => [px(50 + 40 * Math.cos((2 * Math.PI * i) / n + 0.3)), px(31 + 22 * Math.sin((2 * Math.PI * i) / n + 0.3))]);
  }
  if (p === 'grupos') {
    const r = randomCities(seed + 50, n);
    // dos grupos: se llevan las ciudades hacia dos centros, conservando separación
    return r.map(([x, y], i): Pt => {
      const cx = i % 2 === 0 ? 24 : 76;
      return [px(cx + (x - 50) * 0.42), px(31 + (y - 31) * 0.8)];
    });
  }
  return randomCities(seed, n);
}

const fmt = (x: number) => x.toFixed(1);

export default function ChristofidesSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('azar');
  const [n, setN] = useState(9);
  const [seed, setSeed] = useState(3);
  const [pts, setPts] = useState<Pt[]>(() => randomCities(3, 9));
  const [showDoubled, setShowDoubled] = useState(false);
  // empieza en el último paso (ciclo, óptimo y cocientes); «reproducir» construye el algoritmo desde las ciudades
  const stepper = useStepper(STEPS.length, { interval: 1500, startAtEnd: true });
  const s = stepper.step;

  const run = useMemo(() => christofides(pts), [pts]);
  const { d, tree, odd, matching, multi, euler, tour, doubledTour, opt } = run;
  const ratioC = run.tourLen / run.optLen;
  const ratioD = run.doubledLen / run.optLen;

  const load = (p: Preset, k = n, sd = seed) => {
    setPreset(p);
    setN(k);
    setSeed(sd);
    setPts(build(p, k, sd));
    stepper.setPlaying(false);
    stepper.setStep(STEPS.length - 1);
  };
  const reset = () => {
    setShowDoubled(false);
    load('azar', 9, 3);
  };
  const move = (i: number, v: Vec2) => setPts((q) => q.map((p, j) => (j === i ? ([px(v[0]), px(v[1])] as Pt) : p)));

  const inMulti = new Set(multi.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));

  const explain = (() => {
    const pair = matching.map(([a, b]) => `${LET[a]}${LET[b]}`).join(', ');
    switch (s) {
      case 0:
        return en ? `${n} cities with Euclidean distance (satisfying the triangle inequality). Drag any city to recompute everything. The goal is a minimum-length tour through all cities; the exact optimum, computed with Held–Karp, is $${fmt(run.optLen)}$.` : `${n} ciudades con distancia euclídea (cumple la desigualdad triangular). Arrastra cualquiera y observa cómo se recalcula todo. Se quiere un ciclo que pase por todas con longitud mínima; el óptimo exacto, calculado con Held-Karp, mide $${fmt(run.optLen)}$.`;
      case 1:
        return en ? `**Step 1.** Minimum spanning tree $T$, of length $${fmt(run.treeLen)}$. Removing an edge from an optimal Hamiltonian cycle leaves a spanning tree, so $w(T) \\le \\mathrm{OPT}$: here $${fmt(run.treeLen)} \\le ${fmt(run.optLen)}$. This is the first lower bound.` : `**Paso 1.** Árbol generador mínimo $T$, de longitud $${fmt(run.treeLen)}$. Quitando una arista a un ciclo hamiltoniano óptimo queda un árbol generador, así que $w(T) \\le \\mathrm{OPT}$: aquí $${fmt(run.treeLen)} \\le ${fmt(run.optLen)}$. Es la primera cota inferior.`;
      case 2:
        return en ? `**Step 2.** The odd-degree vertices of $T$ are ${odd.map((v) => LET[v]).join(', ')}: ${odd.length} total. There are always an even number (handshake lemma), so they can be matched. Without fixing them, $T$ has no Eulerian circuit.` : `**Paso 2.** Los vértices de grado impar de $T$ son ${odd.map((v) => LET[v]).join(', ')}: ${odd.length} en total. Siempre hay un número par (lema del apretón de manos) y por eso se pueden emparejar. Sin arreglarlos, $T$ no admite un circuito euleriano.`;
      case 3:
        return en ? `**Step 3.** A minimum-weight perfect matching $M$ among them: ${pair}, with $w(M) = ${fmt(run.matchLen)}$. Shortcutting the optimal tour to those ${odd.length} vertices gives two alternating perfect matchings; the better weighs at most half: $w(M) \\le \\mathrm{OPT}/2 = ${fmt(run.optLen / 2)}$. Here $w(M)/\\mathrm{OPT} = ${(run.matchLen / run.optLen).toFixed(3)}$.` : `**Paso 3.** Emparejamiento perfecto de peso mínimo $M$ entre ellos: ${pair}, con $w(M) = ${fmt(run.matchLen)}$. El ciclo óptimo, atajado a esos ${odd.length} vértices, se parte en dos emparejamientos perfectos alternos y el mejor pesa como mucho la mitad: $w(M) \\le \\mathrm{OPT}/2 = ${fmt(run.optLen / 2)}$. Aquí $w(M)/\\mathrm{OPT} = ${(run.matchLen / run.optLen).toFixed(3)}$.`;
      case 4:
        return en ? `**Step 4.** $T + M$ is a connected multigraph with all degrees even and an Eulerian circuit of length $w(T) + w(M) = ${fmt(run.treeLen + run.matchLen)}$ (Hierholzer): ${euler.map((v) => LET[v]).join(' → ')}. Some cities are visited more than once.` : `**Paso 4.** $T + M$ es un multigrafo conexo con todos los grados pares, y tiene un circuito euleriano de longitud $w(T) + w(M) = ${fmt(run.treeLen + run.matchLen)}$ (Hierholzer): ${euler.map((v) => LET[v]).join(' → ')}. Pasa por algunas ciudades más de una vez.`;
      case 5:
        return en ? `**Step 5.** Traverse the circuit and skip every previously visited city. By the triangle inequality, each shortcut cannot increase length (dashed lines): Hamiltonian tour ${tour.map((v) => LET[v]).join(' → ')} has length $${fmt(run.tourLen)} \\le ${fmt(run.treeLen + run.matchLen)}$.` : `**Paso 5.** Se recorre el circuito y se salta toda ciudad ya visitada. Por la desigualdad triangular, cada atajo no alarga (trazos discontinuos): el ciclo hamiltoniano ${tour.map((v) => LET[v]).join(' → ')} mide $${fmt(run.tourLen)} \\le ${fmt(run.treeLen + run.matchLen)}$.`;
      default:
        return en ? `Christofides: $${fmt(run.tourLen)}$, or $${ratioC.toFixed(3)}\\,\\mathrm{OPT}$, below $\\tfrac32\\,\\mathrm{OPT} = ${fmt(1.5 * run.optLen)}$. The doubled tree (enable comparison) gives $${fmt(run.doubledLen)}$, or $${ratioD.toFixed(3)}\\,\\mathrm{OPT}$, with guarantee 2. Drag cities to seek the worst ratio: neither exceeds its bound.` : `Christofides: $${fmt(run.tourLen)}$, es decir, $${ratioC.toFixed(3)}\\,\\mathrm{OPT}$, por debajo de $\\tfrac32\\,\\mathrm{OPT} = ${fmt(1.5 * run.optLen)}$. El árbol doblado (activa la comparación) da $${fmt(run.doubledLen)}$, o $${ratioD.toFixed(3)}\\,\\mathrm{OPT}$, con garantía 2. Arrastra ciudades para buscar el peor cociente que consigas: ni este ni el otro superan su cota.`;
    }
  })();

  const label = (i: number) => LET[i];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the cities and advance through the steps. At “optimum”, enable comparison with the doubled tree and look for the worst ratio." : "Arrastra las ciudades; avanza por los pasos. En «óptimo» activa la comparación con el árbol doblado y busca el peor cociente."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Cities" : "Ciudades"}
            value={preset}
            onChange={(p) => load(p, n, seed)}
            options={[
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
              { value: 'circulo', label: en ? 'Circle' : 'Círculo' },
              { value: 'grupos', label: en ? 'Two clusters' : 'Dos grupos' },
            ]}
          />
          <Slider label={en ? "Number of cities $n$" : "Número de ciudades $n$"} value={n} min={5} max={11} step={1} onChange={(k) => load(preset, k)} format={(v) => String(v)} />
          <Button onClick={() => load('azar', n, seed + 1)}>{en ? 'Another instance' : 'Otra instancia'}</Button>
          <Toggle label={en ? "Compare with doubled tree" : "Comparar con el árbol doblado"} checked={showDoubled} onChange={setShowDoubled} color={VIZ(7)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$w(T)$ versus OPT" : "$w(T)$ frente a OPT"} value={s >= 1 ? `${fmt(run.treeLen)} ≤ ${fmt(run.optLen)}` : '·'} color={VIZ(1)} />
          <Readout label={en ? "$w(M) / \\mathrm{OPT}$ (bound ½)" : "$w(M) / \\mathrm{OPT}$ (cota ½)"} value={s >= 3 ? (run.matchLen / run.optLen).toFixed(3) : '·'} color={VIZ(2)} />
          <Readout label="Christofides" value={s >= 5 ? fmt(run.tourLen) : '·'} color={VIZ(5)} emphasis />
          <Readout label={en ? "Christofides / OPT (bound 1.5)" : "Christofides / OPT (cota 1.5)"} value={s >= 5 ? ratioC.toFixed(3) : '·'} />
          <Readout label={en ? "Doubled tree / OPT (bound 2)" : "Árbol doblado / OPT (cota 2)"} value={s >= 5 ? ratioD.toFixed(3) : '·'} color={VIZ(7)} />
          <Readout label={en ? "Optimum (Held–Karp)" : "Óptimo (Held-Karp)"} value={fmt(run.optLen)} color="var(--ink-2)" />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[0, TSP_W]} y={[0, TSP_H]} grid={false} ticks={false} axes={false} ariaLabel={en ? "Cities in the plane with the stages of Christofides’ algorithm" : "Ciudades en el plano con las etapas del algoritmo de Christofides"}>
          <Layer>
            {({ sx, sy }) => {
              const P = (i: number): [number, number] => [px(sx(pts[i][0])), px(sy(pts[i][1]))];
              const out: ReactElement[] = [];
              // aristas que los atajos saltan (solo paso 5), para mostrar qué se evita
              if (s === 5) {
                tour.forEach((v, i) => {
                  const w = tour[(i + 1) % tour.length];
                  const key = `${Math.min(v, w)}-${Math.max(v, w)}`;
                  if (!inMulti.has(key)) {
                    out.push(<line key={`sc${i}`} x1={P(v)[0]} y1={P(v)[1]} x2={P(w)[0]} y2={P(w)[1]} stroke={VIZ(5)} strokeWidth={2.4} strokeDasharray="6 4" strokeLinecap="round" />);
                  }
                });
              }
              // óptimo
              if (s >= 6) {
                opt.forEach((v, i) => {
                  const w = opt[(i + 1) % opt.length];
                  out.push(<line key={`op${i}`} x1={P(v)[0]} y1={P(v)[1]} x2={P(w)[0]} y2={P(w)[1]} stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />);
                });
              }
              if (s >= 6 && showDoubled) {
                doubledTour.forEach((v, i) => {
                  const w = doubledTour[(i + 1) % doubledTour.length];
                  out.push(<line key={`db${i}`} x1={P(v)[0]} y1={P(v)[1]} x2={P(w)[0]} y2={P(w)[1]} stroke={VIZ(7)} strokeWidth={2} strokeDasharray="8 4" strokeLinecap="round" opacity={0.9} />);
                });
              }
              // ciclo final (pasos 5 y 6) o circuito (paso 4)
              if (s >= 5) {
                tour.forEach((v, i) => {
                  const w = tour[(i + 1) % tour.length];
                  const key = `${Math.min(v, w)}-${Math.max(v, w)}`;
                  if (s === 5 && !inMulti.has(key)) return;
                  out.push(<line key={`tr${i}`} x1={P(v)[0]} y1={P(v)[1]} x2={P(w)[0]} y2={P(w)[1]} stroke={VIZ(5)} strokeWidth={3} strokeLinecap="round" opacity={s >= 6 ? 0.95 : 1} />);
                });
              }
              // árbol
              if (s >= 1 && s <= 4) {
                tree.forEach(([a, b], i) => {
                  out.push(<line key={`t${i}`} x1={P(a)[0]} y1={P(a)[1]} x2={P(b)[0]} y2={P(b)[1]} stroke={VIZ(1)} strokeWidth={3} strokeLinecap="round" />);
                });
              }
              // emparejamiento, con una curvatura suave para no tapar una arista del árbol
              if (s >= 3 && s <= 4) {
                matching.forEach(([a, b], i) => {
                  const A = P(a);
                  const B = P(b);
                  const mx = (A[0] + B[0]) / 2;
                  const my = (A[1] + B[1]) / 2;
                  const nx = -(B[1] - A[1]);
                  const ny = B[0] - A[0];
                  const L = Math.hypot(nx, ny) || 1;
                  const off = 0.16 * Math.hypot(B[0] - A[0], B[1] - A[1]);
                  const cx = px(mx + (nx / L) * off);
                  const cy = px(my + (ny / L) * off);
                  out.push(<path key={`m${i}`} d={`M ${A[0]} ${A[1]} Q ${cx} ${cy} ${B[0]} ${B[1]}`} fill="none" stroke={VIZ(2)} strokeWidth={3} strokeLinecap="round" />);
                });
              }
              // vértices
              const oddSet = new Set(odd);
              pts.forEach((_, i) => {
                const a = P(i);
                if (s >= 2 && s <= 3 && oddSet.has(i)) {
                  out.push(<circle key={`od${i}`} cx={a[0]} cy={a[1]} r={15} fill="none" stroke={VIZ(2)} strokeWidth={2.6} />);
                }
              });
              pts.forEach((_, i) => {
                const a = P(i);
                out.push(
                  <text key={`lb${i}`} x={px(a[0] + 12)} y={px(a[1] - 11)} style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, pointerEvents: 'none' }}>
                    {label(i)}
                  </text>,
                );
              });
              return <g>{out}</g>;
            }}
          </Layer>
          {pts.map((p, i) => (
            <Draggable key={i} value={p} onChange={(v) => move(i, v)} constrain={clampTo} color={s >= 2 && s <= 3 && odd.includes(i) ? VIZ(2) : 'var(--ink)'} r={5.5} name={`${en ? 'city' : 'ciudad'} ${label(i)}`} />
          ))}
        </Plot>
        <Legend
          items={[
            { label: en ? 'minimum spanning tree' : 'árbol generador mínimo', color: VIZ(1), kind: 'line' },
            { label: en ? 'odd degree and matching' : 'grado impar y emparejamiento', color: VIZ(2), kind: 'line' },
            { label: en ? 'Christofides tour' : 'ciclo de Christofides', color: VIZ(5), kind: 'line' },
            { label: en ? 'optimum' : 'óptimo', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'doubled tree' : 'árbol doblado', color: VIZ(7), kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => en ? ['cities', 'spanning tree', 'odd degrees', 'matching', 'Eulerian circuit', 'shortcuts', 'optimum'][k] : STEPS[k]} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '7.2em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
