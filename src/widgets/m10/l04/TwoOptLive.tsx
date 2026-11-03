import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent as RMouseEvent } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, Callout, RichText, LineChart, useAnimationFrame, useNarrow, r2, num, rng, VIZ } from '@/widgets/kit';
import { delta2opt, apply2opt, validMove, tourLength, crossings, tourKey, edgeKey, randomCities, shuffled, type Pt } from './lib';

/*
  Interactivo 2 de m10-l04: 2-opt en directo.
  Pregunta: con el mismo vecindario (2-opt) y el mismo presupuesto de movimientos evaluados, ¿qué hacen hill climbing,
  recocido y tabú? ¿Para qué sirve la memoria del tabú?
  El lector coloca ciudades con clics (o elige un mapa) y reproduce las tres búsquedas desde el mismo recorrido
  aleatorio. Cada panel resalta los pares de aristas que se cruzan, que desaparecen en cuanto el recorrido es un óptimo
  local de 2-opt. La gráfica muestra la longitud frente a los movimientos evaluados. Con tenencia 0 el tabú, que en cada
  iteración da el mejor movimiento no prohibido aunque empeore, entra en un ciclo entre los mismos recorridos; con
  tenencia positiva, la prohibición de reponer aristas recién quitadas rompe el ciclo.
*/

interface Snap {
  tour: number[];
  cost: number;
}
interface Run {
  snaps: Snap[]; // una instantánea por iteración (en recocido, por bloque de M propuestas)
  best: number;
  stopAt: number; // iteración en que se detiene (hill climbing) o −1
}

const COLORS = { hc: VIZ(2), sa: VIZ(1), tabu: VIZ(7) };

function runHC(P: Pt[], t0: number[], iters: number): Run {
  const n = P.length;
  let t = t0.slice();
  let cost = tourLength(t, P);
  const snaps: Snap[] = [{ tour: t, cost }];
  let stopAt = -1;
  for (let it = 1; it <= iters; it++) {
    if (stopAt < 0) {
      let bd = -1e-12;
      let bi = -1;
      let bj = -1;
      for (let i = 0; i < n - 1; i++)
        for (let j = i + 2; j < n; j++) {
          if (!validMove(n, i, j)) continue;
          const d = delta2opt(t, P, i, j);
          if (d < bd) {
            bd = d;
            bi = i;
            bj = j;
          }
        }
      if (bi < 0) stopAt = it - 1;
      else {
        t = apply2opt(t, bi, bj);
        cost += bd;
      }
    }
    snaps.push({ tour: t, cost });
  }
  return { snaps, best: Math.min(...snaps.map((s) => s.cost)), stopAt };
}

function runSA(P: Pt[], t0: number[], iters: number, M: number, seed: number): Run & { T0: number } {
  const n = P.length;
  const r = rng(seed);
  let t = t0.slice();
  let cost = tourLength(t, P);
  // calibración: media de los empeoramientos de 200 movimientos aleatorios desde el recorrido inicial, por 0.3
  let sum = 0;
  let cnt = 0;
  for (let k = 0; k < 200; k++) {
    let i = Math.floor(r.uniform() * n);
    let j = Math.floor(r.uniform() * n);
    if (i > j) [i, j] = [j, i];
    if (!validMove(n, i, j)) continue;
    const d = delta2opt(t, P, i, j);
    if (d > 0) {
      sum += d;
      cnt++;
    }
  }
  const T0 = 0.3 * (cnt ? sum / cnt : 0.1);
  const T1 = T0 / 1000;
  const total = iters * M;
  const alpha = (T1 / T0) ** (1 / total);
  let T = T0;
  let best = cost;
  const snaps: Snap[] = [{ tour: t, cost }];
  for (let it = 1; it <= iters; it++) {
    for (let k = 0; k < M; k++) {
      let i = Math.floor(r.uniform() * n);
      let j = Math.floor(r.uniform() * n);
      const u = r.uniform();
      if (i > j) [i, j] = [j, i];
      if (validMove(n, i, j)) {
        const d = delta2opt(t, P, i, j);
        if (d <= 0 || u < Math.exp(-d / T)) {
          t = apply2opt(t, i, j);
          cost += d;
          if (cost < best) best = cost;
        }
      }
      T *= alpha;
    }
    snaps.push({ tour: t, cost });
  }
  return { snaps, best, stopAt: -1, T0 };
}

function runTabu(P: Pt[], t0: number[], iters: number, tenure: number): Run {
  const n = P.length;
  let t = t0.slice();
  let cost = tourLength(t, P);
  let best = cost;
  const until = new Map<string, number>();
  const snaps: Snap[] = [{ tour: t, cost }];
  for (let it = 1; it <= iters; it++) {
    let bd = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < n - 1; i++)
      for (let j = i + 2; j < n; j++) {
        if (!validMove(n, i, j)) continue;
        const d = delta2opt(t, P, i, j);
        if (d >= bd) continue;
        // atributo tabú: no reponer una arista quitada hace menos de «tenure» iteraciones; aspiración si mejora el mejor
        const a = t[i];
        const b = t[i + 1];
        const c = t[j];
        const e = t[(j + 1) % n];
        const tabu = (until.get(edgeKey(a, c)) ?? 0) > it || (until.get(edgeKey(b, e)) ?? 0) > it;
        if (tabu && !(cost + d < best - 1e-9)) continue;
        bd = d;
        bi = i;
        bj = j;
      }
    if (bi >= 0) {
      until.set(edgeKey(t[bi], t[bi + 1]), it + tenure + 1);
      until.set(edgeKey(t[bj], t[(bj + 1) % n]), it + tenure + 1);
      t = apply2opt(t, bi, bj);
      cost += bd;
      if (cost < best) best = cost;
    }
    snaps.push({ tour: t, cost });
  }
  return { snaps, best, stopAt: -1 };
}

/** Periodo más corto con el que se repite el recorrido al final de la ejecución (hasta 40), o 0. */
function finalPeriod(snaps: Snap[], upto: number): { period: number; since: number } {
  const keys = snaps.slice(0, upto + 1).map((s) => tourKey(s.tour));
  const last = keys.length - 1;
  for (let p = 1; p <= 40 && last - 2 * p >= 0; p++) {
    if (keys[last] === keys[last - p] && keys[last - p] === keys[last - 2 * p]) {
      // primera iteración desde la que la secuencia ya es periódica
      let since = last - p;
      while (since - 1 >= 0 && keys[since - 1] === keys[since - 1 + p]) since--;
      return { period: p, since };
    }
  }
  return { period: 0, since: -1 };
}

const MAPS: Record<string, { label: string; make: () => Pt[] }> = {
  random: { label: '30 ciudades al azar', make: () => randomCities(30, 11) },
  random2: { label: '45 ciudades al azar', make: () => randomCities(45, 5) },
  clusters: {
    label: 'Tres grupos',
    make: () => {
      const r = rng(3);
      const centers: Pt[] = [
        [0.22, 0.25],
        [0.75, 0.3],
        [0.45, 0.78],
      ];
      return Array.from({ length: 33 }, (_, k) => {
        const c = centers[k % 3];
        return [Math.min(0.97, Math.max(0.03, c[0] + 0.11 * r.normal())), Math.min(0.97, Math.max(0.03, c[1] + 0.11 * r.normal()))] as Pt;
      });
    },
  },
};

function TourPanel({ P, snap, title, color, sub, onAdd }: { P: Pt[]; snap: Snap; title: string; color: string; sub: string; onAdd: (p: Pt) => void }) {
  const S = 300;
  const cr = crossings(snap.tour, P);
  const n = snap.tour.length;
  const onClick = (e: RMouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onAdd([(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]);
  };
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: 'inline-block', flex: '0 0 auto' }} />
        <span>{title}</span>
      </div>
      <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums', marginBottom: 2 }}>
        L = {num(snap.cost, 3)} · {cr.count} cruces{sub ? ` · ${sub}` : ''}
      </div>
      <svg width="100%" viewBox={`0 0 ${S} ${S}`} onClick={onClick} role="img" aria-label={`${title}: longitud ${num(snap.cost, 3)}, ${cr.count} cruces`} style={{ display: 'block', cursor: 'crosshair', background: 'var(--viz-surface)', outline: '1px solid var(--viz-grid)', borderRadius: 4 }}>
        {snap.tour.map((c, k) => {
          const a = P[c];
          const b = P[snap.tour[(k + 1) % n]];
          const bad = cr.edges.has(k);
          return <line key={k} x1={r2(a[0] * S)} y1={r2(a[1] * S)} x2={r2(b[0] * S)} y2={r2(b[1] * S)} stroke={bad ? VIZ(8) : color} strokeWidth={bad ? 3.2 : 2} strokeLinecap="round" />;
        })}
        {P.map((p, k) => (
          <circle key={k} cx={r2(p[0] * S)} cy={r2(p[1] * S)} r={3.6} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.2} />
        ))}
      </svg>
    </div>
  );
}

export default function TwoOptLive() {
  const [mapKey, setMapKey] = useState('random');
  const [P, setP] = useState<Pt[]>(() => MAPS.random.make());
  const [seed, setSeed] = useState(1);
  const [iters, setIters] = useState(120);
  const [tenure, setTenure] = useState(0);
  const [it, setIt] = useState(120);
  const [playing, setPlaying] = useState(false);
  const narrow = useNarrow();

  const n = P.length;
  const M = (n * (n - 3)) / 2; // tamaño del vecindario 2-opt
  const t0 = useMemo(() => shuffled(n, rng(100 + seed)), [n, seed]);
  const hc = useMemo(() => runHC(P, t0, iters), [P, t0, iters]);
  const sa = useMemo(() => runSA(P, t0, iters, M, seed), [P, t0, iters, M, seed]);
  const tb = useMemo(() => runTabu(P, t0, iters, tenure), [P, t0, iters, tenure]);

  useEffect(() => {
    setIt(iters);
    setPlaying(false);
  }, [P, t0, iters, tenure]);

  useAnimationFrame(
    (_t, dt) => {
      setIt((v) => {
        const nv = Math.min(iters, v + Math.max(1, Math.round(dt * 30)));
        if (nv >= iters) setPlaying(false);
        return nv;
      });
    },
    playing,
  );

  const cyc = finalPeriod(tb.snaps, it);
  const hcStop = hc.stopAt >= 0 && hc.stopAt <= it;

  const addCity = (p: Pt) => {
    if (P.length >= 60) return;
    setP((q) => [...q, [Math.min(0.98, Math.max(0.02, p[0])), Math.min(0.98, Math.max(0.02, p[1]))]]);
  };

  const evals = (k: number) => (k * M) / 1000;
  const series = [
    { name: 'hill climbing', color: COLORS.hc, points: hc.snaps.slice(0, it + 1).map((s, k) => [evals(k), s.cost] as [number, number]) },
    { name: 'recocido', color: COLORS.sa, points: sa.snaps.slice(0, it + 1).map((s, k) => [evals(k), s.cost] as [number, number]) },
    { name: `tabú (tenencia ${tenure})`, color: COLORS.tabu, points: tb.snaps.slice(0, it + 1).map((s, k) => [evals(k), s.cost] as [number, number]) },
  ];
  const yAll = [...hc.snaps, ...sa.snaps, ...tb.snaps].map((s) => s.cost);
  const yHi = Math.min(Math.max(...yAll), 2.2 * Math.min(...yAll));

  const callout = (() => {
    if (it < iters) return null;
    if (cyc.period > 0)
      return {
        tone: 'warn' as const,
        text: `Desde la iteración ${cyc.since} el tabú repite los mismos ${cyc.period} recorridos una y otra vez: sin memoria, el mejor movimiento desde el vecino deshace el anterior. Sube la tenencia.`,
      };
    const bestOther = Math.min(hc.snaps[it].cost, sa.snaps[it].cost);
    if (tenure > 0 && tb.best < hc.snaps[it].cost - 1e-9)
      return { tone: 'good' as const, text: `Con tenencia ${tenure} el tabú no cicla y su mejor recorrido (${num(tb.best, 3)}) mejora el óptimo local de hill climbing (${num(hc.snaps[it].cost, 3)}).${tb.best < bestOther - 1e-9 ? ' Aquí también al recocido.' : ''}` };
    return null;
  })();

  const cols = narrow ? 1 : 3;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMapKey('random');
        setP(MAPS.random.make());
        setSeed(1);
        setIters(120);
        setTenure(0);
      }}
      hint="Haz clic en cualquier panel para añadir una ciudad. Pulsa «Reproducir» para ver la búsqueda desde el recorrido aleatorio y cambia la tenencia del tabú."
      controls={
        <>
          <Select
            label="Mapa"
            value={mapKey}
            options={Object.keys(MAPS).map((k) => ({ value: k, label: MAPS[k].label }))}
            onChange={(k) => {
              setMapKey(k);
              setP(MAPS[k].make());
            }}
          />
          <Slider label="Tenencia tabú" value={tenure} min={0} max={30} step={1} onChange={setTenure} format={(v) => `${v} iteraciones`} />
          <Slider label="Presupuesto (iteraciones de M movimientos)" value={iters} min={20} max={300} step={10} onChange={setIters} format={(v) => String(v)} />
          <Slider label="Instante" value={it} min={0} max={iters} step={1} onChange={(v) => { setPlaying(false); setIt(v); }} format={(v) => `${v} / ${iters}`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (it >= iters) setIt(0);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Pausa' : 'Reproducir'}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>Otro recorrido inicial</Button>
            <Button onClick={() => setP((q) => (q.length > 5 ? q.slice(0, -1) : q))}>Quitar la última ciudad</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Ciudades $n$ / vecindario $M = n(n-3)/2$" value={`${n} / ${M}`} />
          <Readout label="Movimientos evaluados por cada método" value={`${num(evals(it), 1)} mil`} />
          <Readout label="Mejor longitud: hill climbing" value={num(Math.min(...hc.snaps.slice(0, it + 1).map((s) => s.cost)), 3)} color={COLORS.hc} />
          <Readout label="Mejor longitud: recocido" value={num(Math.min(...sa.snaps.slice(0, it + 1).map((s) => s.cost)), 3)} color={COLORS.sa} />
          <Readout label="Mejor longitud: tabú" value={num(Math.min(...tb.snaps.slice(0, it + 1).map((s) => s.cost)), 3)} color={COLORS.tabu} />
          <Readout label="Ciclo del tabú al final" value={cyc.period ? `periodo ${cyc.period}` : 'ninguno'} emphasis={cyc.period > 0} />
          {callout && (
            <Callout tone={callout.tone}>
              <RichText text={callout.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: narrow ? 10 : 12 } as CSSProperties}>
        <TourPanel P={P} snap={hc.snaps[it]} title="Hill climbing (mayor pendiente)" color={COLORS.hc} sub={hcStop ? `óptimo local en la iteración ${hc.stopAt}` : ''} onAdd={addCity} />
        <TourPanel P={P} snap={sa.snaps[it]} title="Recocido simulado" color={COLORS.sa} sub={`T₀ = ${num(sa.T0, 3)}`} onAdd={addCity} />
        <TourPanel P={P} snap={tb.snaps[it]} title="Búsqueda tabú" color={COLORS.tabu} sub={`tenencia ${tenure}`} onAdd={addCity} />
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <LineChart series={series} x={{ label: 'movimientos 2-opt evaluados (miles)', domain: [0, evals(iters)] }} y={{ label: 'longitud', domain: [Math.min(...yAll) * 0.97, yHi] }} height={narrow ? 200 : 230} endDots />
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend items={[{ label: 'par de aristas que se cruzan', color: VIZ(8), kind: 'line' }]} />
      </div>
    </Widget>
  );
}
