import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend, num, useNarrow, useWidth, r2, useThemeTokens } from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';
import { ROLL_LENGTH, bridgeEdges, components, dijkstra, distCorr, distMat, fitBox, getIsomap, getRoll, procrustes2, type Pt, type Pt3 } from './lib';

/*
  Interactivo 2 de m12-l15: desenrollar el Swiss roll.
  Modelo explícito: hoja de 89.4 x 21 (longitud de arco s de una espiral de Arquímedes de t = 1.5π a 4.5π, y altura h)
  enrollada en R^3 como (t cos t, h, t sin t), con una malla de 50 x 12 puntos con jitter (rng, semilla 3), 600 puntos (con
  agujero se quita el rectángulo 30 < s < 60, 5 < h < 16). Isomap: grafo de k vecinos (unión simétrica), caminos mínimos de
  Dijkstra, doble centrado y dos primeras componentes. Las «aristas puente» son las que unen puntos a más de 5 unidades
  sobre la hoja y a más de 2.2 veces su longitud euclídea: se detectan con la verdad de la hoja, que el algoritmo no ve.
  El punto A está en s ≈ 3, h ≈ 10.5; B recorre la hoja a esa altura.
*/

const SC = 0.27;
const to3 = (p: Pt3): Pt3 => [p[0] * SC, p[2] * SC, (p[1] - 10.5) * SC];

function RollPoints({ P, colors, size }: { P: Pt3[]; colors: string[]; size: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    P.forEach((p, i) => {
      o.position.set(p[0], p[1], p[2]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      c.set(colors[i]);
      m.setColorAt(i, c);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [P, colors]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, P.length]}>
      <sphereGeometry args={[size, 10, 10]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
}

function Segments({ pts, color, opacity }: { pts: Float32Array; color: string; opacity: number }) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    return g;
  }, [pts]);
  return (
    <lineSegments geometry={geom}>
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </lineSegments>
  );
}

const ramp = (u: number) => `color-mix(in srgb, var(--viz-5) ${Math.round(u * 100)}%, var(--viz-1))`;

export default function SwissRollIsomap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [k, setK] = useState(10);
  const [sB, setSB] = useState(60);
  const [hole, setHole] = useState(false);
  const [edges, setEdges] = useState(true);
  const [truth, setTruth] = useState(false);
  const kk = useDeferredValue(k);
  const narrow = useNarrow();
  const tok = useThemeTokens();
  const [wRef, W] = useWidth<HTMLDivElement>(640, 260);

  const roll = getRoll(hole);
  const f = getIsomap(hole, kk);
  const n = roll.X.length;

  const pick = (s: number, h: number) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = (roll.S[i][0] - s) ** 2 + (roll.S[i][1] - h) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  const A = useMemo(() => pick(3, 10.5), [roll]); // eslint-disable-line react-hooks/exhaustive-deps
  const B = useMemo(() => pick(sB, 10.5), [roll, sB]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => {
    const bridges = bridgeEdges(roll, f.graph.edges);
    const comp = components(f.graph.adj, n);
    const dj = dijkstra(f.graph.adj, n, A);
    const path: number[] = [];
    if (Number.isFinite(dj.dist[B])) for (let v = B; v >= 0; v = dj.pred[v]) path.push(v);
    path.reverse();
    const m = f.keep.length;
    const S = f.keep.map((i) => roll.S[i]);
    const DY = distMat(f.Y);
    const corrTruth = distCorr(distMat(S), DY, m);
    const corrGraph = distCorr(f.DG, DY, m);
    const Yal = procrustes2(f.Y, S);
    return { bridges, ncomp: comp.sizes.length, geo: dj.dist[B], path, corrTruth, corrGraph, Yal };
  }, [roll, f, n, A, B]);

  const dEuc = Math.hypot(roll.X[A][0] - roll.X[B][0], roll.X[A][1] - roll.X[B][1], roll.X[A][2] - roll.X[B][2]);
  const dSheet = Math.hypot(roll.S[A][0] - roll.S[B][0], roll.S[A][1] - roll.S[B][1]);

  const P3 = useMemo(() => roll.X.map(to3), [roll]);
  const colors = useMemo(() => roll.S.map((s) => {
    const u = s[0] / ROLL_LENGTH;
    const a = new THREE.Color(tok.viz[0]);
    return `#${a.lerp(new THREE.Color(tok.viz[4]), u).getHexString()}`;
  }), [roll, tok]);
  const edgeBuf = useMemo(() => {
    const out = new Float32Array(f.graph.edges.length * 6);
    f.graph.edges.forEach(([a, b], i) => {
      out.set(P3[a], i * 6);
      out.set(P3[b], i * 6 + 3);
    });
    return out;
  }, [f, P3]);
  const bridgeBuf = useMemo(() => {
    const out = new Float32Array(stats.bridges.length * 6);
    stats.bridges.forEach((ei, i) => {
      const [a, b] = f.graph.edges[ei];
      out.set(P3[a], i * 6);
      out.set(P3[b], i * 6 + 3);
    });
    return out;
  }, [stats.bridges, f, P3]);

  const pathPts = stats.path.map((i) => P3[i]);
  const H2 = r2(Math.min(260, Math.max(150, W * 0.34)));
  const pos2 = new Map<number, Pt>();
  f.keep.forEach((v, i) => pos2.set(v, stats.Yal[i]));
  const allP: Pt[] = truth ? [...stats.Yal, ...f.keep.map((i) => roll.S[i])] : stats.Yal;
  const fb = fitBox(allP, W, H2, 14);

  const nb = stats.bridges.length;
  const ratioErr = stats.geo / dSheet;
  // ¿atraviesa la recta de A a B sobre la hoja el rectángulo quitado (30 < s < 60, 5 < h < 16)?
  const crosses =
    hole &&
    Array.from({ length: 61 }, (_, i) => i / 60).some((u) => {
      const s = roll.S[A][0] + u * (roll.S[B][0] - roll.S[A][0]);
      const h = roll.S[A][1] + u * (roll.S[B][1] - roll.S[A][1]);
      return s > 30 && s < 60 && h > 5 && h < 16;
    });
  const msg =
    stats.ncomp > 1
      ? `Con $k = ${kk}$ el grafo se parte en ${stats.ncomp} componentes y Isomap solo puede incrustar la mayor (descarta ${f.dropped} puntos).`
      : nb > 0
        ? `Hay ${nb} aristas puente (rojo) que atraviesan el hueco entre capas. Los caminos mínimos las usan como atajos, la geodésica estimada se acorta y el desenrollado se destroza (correlación ${num(stats.corrTruth, 3)} con la hoja real).`
        : crosses
          ? `El grafo no tiene atajos, pero el dominio no es convexo: la recta de la hoja entre $A$ y $B$ cruza el agujero, el camino mínimo tiene que rodearlo y la geodésica es ${num(ratioErr, 2)} veces esa recta. En general, ninguna configuración plana conserva a la vez estas distancias y las demás, e Isomap deforma el mapa alrededor del hueco.`
          : hole
            ? 'El grafo no tiene atajos y la recta de la hoja entre $A$ y $B$ no cruza el hueco, así que el camino mínimo la sigue. Lleva $B$ al otro lado del agujero ($s$ mayor que 60) y compara.'
          : `Sin atajos, el camino mínimo del grafo (aguamarina) sigue la hoja y su longitud, ${num(stats.geo, 1)}, se acerca a la distancia real sobre ella, ${num(dSheet, 1)}. La recta del espacio, ${num(dEuc, 1)}, atraviesa varias capas.`;

  const msgEn = stats.ncomp > 1 ? 'With k = ' + kk + ', the graph splits into ' + stats.ncomp + ' components and Isomap embeds only the largest (dropping ' + f.dropped + ' points).' : nb > 0 ? 'There are ' + nb + ' red bridge edges crossing between layers. Shortest paths use them as shortcuts, shortening estimated geodesics and damaging the unrolling (correlation ' + num(stats.corrTruth, 3) + ' with the true sheet).' : crosses ? 'There are no shortcuts, but the domain is nonconvex: the sheet line from A to B crosses the hole, so the shortest path goes around it and the geodesic is ' + num(ratioErr, 2) + ' times as long. In general no planar configuration preserves all these distances, and Isomap distorts the map around the hole.' : hole ? 'There are no shortcuts and the sheet line from A to B avoids the hole, so the shortest path follows it. Move B across the hole (s greater than 60) and compare.' : 'Without shortcuts, the shortest graph path follows the sheet and its length, ' + num(stats.geo, 1) + ', approaches the true sheet distance, ' + num(dSheet, 1) + '. The straight spatial line, ' + num(dEuc, 1) + ', crosses several layers.';

  return (
    <Widget
      onReset={() => {
        setK(10);
        setSB(60);
        setHole(false);
        setEdges(true);
        setTruth(false);
      }}
      hint={en ? "Drag to rotate the scene. Move $B$ to compare straight-line and geodesic distances; increase $k$ until red edges appear." : "Gira la escena arrastrando. Mueve $B$ para comparar la recta con la geodésica y sube $k$ hasta que aparezcan aristas rojas."}
      controls={
        <>
          <Slider label={en ? "Graph neighbors $k$" : "Vecinos $k$ del grafo"} value={k} min={4} max={30} step={1} onChange={setK} color="var(--viz-1)" format={(v) => String(v)} />
          <Slider label={en ? "Position of $B$ on the sheet (arc length $s$)" : "Posición de $B$ sobre la hoja (longitud de arco $s$)"} value={sB} min={8} max={86} step={1} onChange={setSB} color="var(--viz-3)" format={(v) => String(v)} />
          <Toggle label={en ? "Hole in the sheet (nonconvex domain)" : "Agujero en la hoja (dominio no convexo)"} checked={hole} onChange={setHole} />
          <Toggle label={en ? "Draw neighbor graph" : "Dibujar el grafo de vecinos"} checked={edges} onChange={setEdges} />
          <Toggle label={en ? "Overlay the true unrolled sheet" : "Superponer la hoja real desenrollada"} checked={truth} onChange={setTruth} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Straight line $\\lVert A - B\\rVert$ en $\\R^3$" : "Recta $\\lVert A - B\\rVert$ en $\\R^3$"} value={num(dEuc, 1)} />
          <Readout label={en ? "Graph geodesic" : "Geodésica del grafo"} value={num(stats.geo, 1)} emphasis />
          <Readout label={en ? "True distance on sheet" : "Distancia real sobre la hoja"} value={num(dSheet, 1)} />
          <Readout label={en ? "Bridge edges · components" : "Aristas puente · componentes"} value={`${nb} · ${stats.ncomp}`} color={nb > 0 ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "Distance correlation with the sheet" : "Correlación de distancias con la hoja"} value={num(stats.corrTruth, 4)} />
          <Readout label={en ? "Residual variance $1 - R^2$ versus geodesic" : "Varianza residual $1 - R^2$ frente a la geodésica"} value={num(1 - stats.corrGraph ** 2, 4)} />
          <Callout tone={nb > 0 || stats.ncomp > 1 ? 'warn' : 'good'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panel}>
          <RichText text={en ? `The ${n} points in $\\R^3$, colored by position along the sheet` : `Los ${n} puntos en $\\R^3$, coloreados por su posición a lo largo de la hoja`} />
        </div>
        <Scene3D height={narrow ? 300 : 360} camera={[7.2, -9.4, 5.6]} extent={4} grid={false} axes={false} ariaLabel={en ? "Three-dimensional Swiss roll with neighbor graph" : "Swiss roll en tres dimensiones con su grafo de vecinos"}>
          <RollPoints P={P3} colors={colors} size={0.075} />
          {edges && <Segments pts={edgeBuf} color={tok.ink3} opacity={0.4} />}
          {nb > 0 && <Segments pts={bridgeBuf} color={tok.viz[7]} opacity={1} />}
          {stats.bridges.slice(0, 14).map((ei) => {
            const [a, b] = f.graph.edges[ei];
            return <Line key={ei} points={[P3[a], P3[b]]} color={tok.viz[7]} lineWidth={2.6} />;
          })}
          <Line points={[P3[A], P3[B]]} color={tok.ink2} lineWidth={2} dashed dashSize={0.18} gapSize={0.12} />
          {pathPts.length > 1 && <Line points={pathPts} color={tok.viz[2]} lineWidth={3.4} />}
          {[A, B].map((i) => (
            <mesh key={i} position={P3[i]}>
              <sphereGeometry args={[0.17, 16, 16]} />
              <meshStandardMaterial color={tok.viz[2]} />
            </mesh>
          ))}
        </Scene3D>
        <Legend
          items={[
            { label: (en ? 'straight line between $A$ and $B$ (through air)' : 'recta entre $A$ y $B$ (a través del aire)'), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? 'shortest graph path' : 'camino mínimo del grafo'), color: 'var(--viz-3)', kind: 'line' },
            { label: (en ? 'bridge edge between layers' : 'arista puente entre capas'), color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
        <div style={{ ...panel, marginTop: '0.7rem' }}>
          <RichText text={en ? `Two-dimensional Isomap embedding (rotated and reflected to align with the true sheet)${truth ? '; rings show the true sheet' : ''}` : `Incrustación de Isomap en dos dimensiones (girada y reflejada para alinearla con la hoja real)${truth ? '; los aros son la hoja real' : ''}`} />
        </div>
        <div ref={wRef} style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${W} ${H2}`} width={W} height={H2} role="img" aria-label={en ? "Isomap embedding" : "Incrustación de Isomap"} style={{ display: 'block', maxWidth: '100%' }}>
            {truth &&
              f.keep.map((i, j) => (
                <g key={`t${i}`}>
                  <line x1={fb.sx(stats.Yal[j][0])} y1={fb.sy(stats.Yal[j][1])} x2={fb.sx(roll.S[i][0])} y2={fb.sy(roll.S[i][1])} stroke="var(--ink-3)" strokeWidth={0.7} strokeOpacity={0.5} />
                  <circle cx={fb.sx(roll.S[i][0])} cy={fb.sy(roll.S[i][1])} r={2.6} fill="none" stroke="var(--ink-2)" strokeWidth={0.9} />
                </g>
              ))}
            {f.keep.map((i, j) => (
              <circle key={i} cx={fb.sx(stats.Yal[j][0])} cy={fb.sy(stats.Yal[j][1])} r={3} fill={ramp(roll.S[i][0] / ROLL_LENGTH)} />
            ))}
            {stats.path.length > 1 && (
              <polyline
                points={stats.path.filter((v) => pos2.has(v)).map((v) => `${fb.sx((pos2.get(v) as Pt)[0])},${fb.sy((pos2.get(v) as Pt)[1])}`).join(' ')}
                fill="none"
                stroke="var(--viz-3)"
                strokeWidth={2}
              />
            )}
            {[A, B].map((i) =>
              pos2.has(i) ? <circle key={`ab${i}`} cx={fb.sx((pos2.get(i) as Pt)[0])} cy={fb.sy((pos2.get(i) as Pt)[1])} r={6} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={1.5} /> : null,
            )}
          </svg>
        </div>
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.25rem 0.25rem', lineHeight: 1.35 } as const;
