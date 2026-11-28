import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import {
  Widget,
  Plot,
  Segment,
  FunctionGraph,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  useThemeTokens,
  ROLE,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';
import { sphereSample, PlotRect, PlotText, num, useNarrow, useElementWidth } from './lib';

/*
  Interactivo 3 de m04-l12: la paradoja de Borel-Kolmogórov.
  Pregunta: si un punto uniforme de la esfera «está en» el círculo máximo C, ¿cómo se reparte sobre C?
  C es el círculo del plano y = 0 (un meridiano completo respecto del eje z). Se aproxima el suceso nulo {punto ∈ C}
  de dos maneras que se encogen hacia C: una banda de anchura constante (latitud constante respecto del polo e_y) o una
  cuña entre dos meridianos (longitud constante respecto del eje z). Se condiciona a cada una y se mira la posición
  ψ del punto a lo largo de C. La banda da la ley uniforme; la cuña, densidad |cos ψ|/4, que favorece el ecuador. Al
  bajar ε ninguna de las dos cambia: el límite depende de la forma del entorno, no de lo fino que sea.
*/

type Mode = 'banda' | 'cuna';
const N = 150000;
const N_SHOW = 6000;
const BINS = 36;
const DEG = 180 / Math.PI;
const EPS_INIT = 0.14;

/** Nube de puntos de tamaño fijo en píxeles, con colores por punto. */
function ColoredPoints({ positions, colors, size, opacity = 1 }: { positions: Float32Array; colors: Float32Array; size: number; opacity?: number }) {
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  const tex = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.beginPath();
    g.arc(32, 32, 28, 0, 2 * Math.PI);
    g.fillStyle = '#ffffff';
    g.fill();
    const tx = new THREE.CanvasTexture(c);
    tx.needsUpdate = true;
    return tx;
  }, []);
  useEffect(() => {
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeBoundingSphere();
  }, [geom, positions, colors]);
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <points geometry={geom}>
      <pointsMaterial vertexColors size={size} sizeAttenuation={false} transparent opacity={opacity} depthWrite={false} map={tex ?? undefined} alphaTest={0.4} />
    </points>
  );
}

/** Fija el punto al que mira la cámara. */
function LookAt({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void; enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    return () => window.removeEventListener('wheel', onWheel, { capture: true });
  }, [controls, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function BorelKolmogorov({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const t = useThemeTokens();
  const [mode, setMode] = useState<Mode>('banda');
  const [eps, setEps] = useState(EPS_INIT);
  const narrowPage = useNarrow();
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;

  const S = useMemo(() => sphereSample(N, 11), []);

  // pertenencia al entorno de C y posición ψ ∈ (−π, π] a lo largo de C
  const { inSet, psi, count } = useMemo(() => {
    const inSet = new Uint8Array(N);
    const psi = new Float32Array(N);
    let count = 0;
    const sinE = Math.sin(eps);
    for (let i = 0; i < N; i++) {
      const x = S.x[i];
      const y = S.y[i];
      const z = S.z[i];
      let ok: boolean;
      if (mode === 'banda') {
        // distancia angular a C menor que ε: |y| < sin ε. Se proyecta ortogonalmente sobre el plano de C.
        ok = Math.abs(y) < sinE;
        psi[i] = Math.atan2(z, x);
      } else {
        // longitud a menos de ε del meridiano λ = 0 o del λ = π. Se gira alrededor del eje z hasta C.
        ok = Math.atan2(Math.abs(y), Math.abs(x)) < eps;
        psi[i] = Math.atan2(z, (x >= 0 ? 1 : -1) * Math.hypot(x, y));
      }
      if (ok) {
        inSet[i] = 1;
        count++;
      }
    }
    return { inSet, psi, count };
  }, [S, mode, eps]);

  const hist = useMemo(() => {
    const h = new Array<number>(BINS).fill(0);
    for (let i = 0; i < N; i++) {
      if (!inSet[i]) continue;
      const k = Math.min(BINS - 1, Math.floor(((psi[i] + Math.PI) / (2 * Math.PI)) * BINS));
      h[k]++;
    }
    const w = (2 * Math.PI) / BINS;
    return h.map((c) => (count ? c / (count * w) : 0));
  }, [inSet, psi, count]);

  // P(|latitud| < 30° | entorno): en C la latitud es arcsin(sin ψ)
  let near = 0;
  for (let i = 0; i < N; i++) if (inSet[i] && Math.abs(Math.sin(psi[i])) < 0.5) near++;
  const pNear = count ? near / count : 0;
  const pSetTheory = mode === 'banda' ? Math.sin(eps) : (2 * eps) / Math.PI;

  // geometría de la escena
  const { positions, colors } = useMemo(() => {
    const positions = new Float32Array(N_SHOW * 3);
    const colors = new Float32Array(N_SHOW * 3);
    const cIn = new THREE.Color(mode === 'banda' ? t.viz[0] : t.viz[1]);
    const cOut = new THREE.Color(t.ink3).lerp(new THREE.Color(t.surface), 0.35);
    for (let i = 0; i < N_SHOW; i++) {
      positions.set([S.x[i] * 1.004, S.y[i] * 1.004, S.z[i] * 1.004], i * 3);
      const c = inSet[i] ? cIn : cOut;
      colors.set([c.r, c.g, c.b], i * 3);
    }
    return { positions, colors };
  }, [S, inSet, mode, t]);
  // los puntos del entorno se dibujan otra vez, más grandes, para que destaquen
  const inside = useMemo(() => {
    const idx: number[] = [];
    for (let i = 0; i < N_SHOW * 4 && idx.length < 2500; i++) if (inSet[i]) idx.push(i);
    const pos = new Float32Array(idx.length * 3);
    const col = new Float32Array(idx.length * 3);
    const c = new THREE.Color(mode === 'banda' ? t.viz[0] : t.viz[1]);
    idx.forEach((i, k) => {
      pos.set([S.x[i] * 1.008, S.y[i] * 1.008, S.z[i] * 1.008], k * 3);
      col.set([c.r, c.g, c.b], k * 3);
    });
    return { pos, col };
  }, [S, inSet, mode, t]);

  const circle = useMemo(() => Array.from({ length: 181 }, (_, k): Vec3 => {
    const a = (k / 180) * 2 * Math.PI;
    return [1.012 * Math.cos(a), 0, 1.012 * Math.sin(a)];
  }), []);
  const boundaries = useMemo(() => {
    const out: Vec3[][] = [];
    if (mode === 'banda') {
      for (const s of [1, -1]) out.push(Array.from({ length: 121 }, (_, k): Vec3 => {
        const a = (k / 120) * 2 * Math.PI;
        return [1.006 * Math.cos(eps) * Math.cos(a), 1.006 * s * Math.sin(eps), 1.006 * Math.cos(eps) * Math.sin(a)];
      }));
    } else {
      for (const l of [eps, -eps, Math.PI + eps, Math.PI - eps]) out.push(Array.from({ length: 61 }, (_, k): Vec3 => {
        const ph = -Math.PI / 2 + (k / 60) * Math.PI;
        return [1.006 * Math.cos(ph) * Math.cos(l), 1.006 * Math.cos(ph) * Math.sin(l), 1.006 * Math.sin(ph)];
      }));
    }
    return out;
  }, [mode, eps]);
  const equator = useMemo(() => Array.from({ length: 121 }, (_, k): Vec3 => {
    const a = (k / 120) * 2 * Math.PI;
    return [1.003 * Math.cos(a), 1.003 * Math.sin(a), 0];
  }), []);

  const setColor = mode === 'banda' ? ROLE.u : 'var(--viz-2)';
  const reset = () => {
    setMode('banda');
    setEps(EPS_INIT);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={tr("Cambia la forma del entorno y estréchalo con $\\varepsilon$; gira la esfera arrastrando.", "Change the neighborhood shape and narrow it with $\\varepsilon$; drag to rotate the sphere.")}
      controls={
        <>
          <Segmented
            label={tr("Entorno de $C$", "Neighborhood of $C$")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'banda', label: tr("Banda de anchura constante", "Constant-width band") },
              { value: 'cuna', label: tr("Cuña entre meridianos", "Wedge between meridians") },
            ]}
          />
          <Slider label={tr("Anchura $\\varepsilon$", "Width $\\varepsilon$")} value={eps} min={0.02} max={0.5} step={0.01} format={(v) => `${num(v * DEG, 1)}°`} onChange={setEps} color={setColor} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Probabilidad del entorno", "Neighborhood probability")} value={num(count / N, 4)} />
          <Readout label={tr("Teórica", "Theoretical")} value={num(pSetTheory, 4)} />
          <Readout label={tr("Puntos dentro", "Points inside")} value={(locale === 'en' ? `${count} of ${N}` : `${count} de ${N}`)} />
          <Readout label={tr("$\\Pr(\\abs{\\text{latitud}} < 30° \\given \\text{entorno})$", "$\\Pr(\\abs{\\text{latitude}} < 30° \\given \\text{neighborhood})$")} value={num(pNear, 3)} emphasis color={setColor} />
          <Readout label={tr("Límite: banda / cuña", "Limit: band / wedge")} value={`${num(1 / 3, 3)} / ${num(0.5, 3)}`} />
          <Callout tone="info">
            <RichText
              text={
                mode === 'banda'
                  ? tr("La banda tiene la misma anchura en todo $C$: cada arco de $C$ recibe masa proporcional a su longitud y la ley condicional es uniforme, $1/(2\\pi)$.", "The band has the same width throughout $C$: each arc of $C$ receives mass proportional to its length, and the conditional law is uniform, $1/(2\\pi)$.")
                  : tr("La cuña es ancha en el ecuador y se estrecha hasta un punto en los polos: los arcos de $C$ cerca del ecuador reciben más masa y la densidad es $\\abs{\\cos\\psi}/4$.", "The wedge is wide at the equator and narrows to a point at the poles: arcs of $C$ near the equator receive more mass and the density is $\\abs{\\cos\\psi}/4$.")
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: tr("círculo máximo $C$", "great circle $C$"), color: 'var(--viz-5)', kind: 'line' },
            { label: mode === 'banda' ? tr("puntos en la banda", "points in the band") : tr("puntos en la cuña", "points in the wedge"), color: setColor, kind: 'dot' },
            { label: tr("ecuador ($z = 0$)", "equator ($z = 0$)"), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 300 : 340} extent={1} grid={false} axes={false} camera={narrow ? [3.4, -2.2, 1.6] : [3.0, -1.9, 1.4]} ariaLabel={tr("Puntos uniformes en la esfera y el entorno del círculo máximo C", "Uniform points on the sphere and the neighborhood of great circle C")}>
          <LookAt target={[0, 0, 0]} />
          <mesh>
            <sphereGeometry args={[0.99, 48, 32]} />
            <meshStandardMaterial color={t.surface} transparent opacity={0.55} roughness={0.9} depthWrite={false} />
          </mesh>
          <ColoredPoints positions={positions} colors={colors} size={2.2} opacity={0.75} />
          <ColoredPoints positions={inside.pos} colors={inside.col} size={3.6} />
          <Line points={equator} color={t.ink3} lineWidth={1} dashed dashSize={0.05} gapSize={0.04} />
          {boundaries.map((b, i) => (
            <Line key={i} points={b} color={mode === 'banda' ? t.viz[0] : t.viz[1]} lineWidth={1.3} />
          ))}
          <Line points={circle} color={t.viz[4]} lineWidth={3} />
          <Line points={[[0, 0, -1.35], [0, 0, 1.35]]} color={t.axis} lineWidth={1.2} />
        </Scene3D>
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Ley condicional de la posición $\\psi$ a lo largo de $C$ (densidad por radián)", "Conditional law of position $\\psi$ along $C$ (density per radian)")} />
      </div>
      <Plot x={[-180, 180]} y={[-0.05, 0.34]} equal={false} height={narrowPage ? 170 : 190} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 4 }} ariaLabel={tr("Histograma de la posición a lo largo de C frente a las dos leyes límite", "Histogram of position along C compared with the two limiting laws")}>
        {hist.map((d, k) => {
          const a = -180 + (k * 360) / BINS;
          return <PlotRect key={k} x0={a + 0.6} x1={a + 360 / BINS - 0.6} y0={0} y1={d} fill={setColor} opacity={0.55} />;
        })}
        <Segment from={[-180, 0]} to={[180, 0]} color="var(--viz-axis)" width={1.2} />
        <FunctionGraph f={() => 1 / (2 * Math.PI)} color="var(--ink-2)" width={1.8} dashed opacity={mode === 'banda' ? 1 : 0.55} />
        <FunctionGraph f={(d) => Math.abs(Math.cos(d / DEG)) / 4} color="var(--viz-8)" width={1.8} dashed opacity={mode === 'cuna' ? 1 : 0.55} samples={240} />
        {[-180, -90, 0, 90, 180].map((d) => (
          <PlotText key={d} at={[d, -0.025]} anchor={d === -180 ? 'start' : d === 180 ? 'end' : 'middle'} style={{ fontWeight: 400, fontSize: 11 }}>
            {`${d === 0 ? '0' : d > 0 ? d : `−${-d}`}°`}
          </PlotText>
        ))}
        <PlotText at={[0, 0.3]} offset={[0, 0]} style={{ fontWeight: 500, fontSize: 11, fill: 'var(--viz-8)' }}>
          |cos ψ| / 4
        </PlotText>
        <PlotText at={[135, 1 / (2 * Math.PI)]} offset={[0, -11]} style={{ fontWeight: 500, fontSize: 11 }}>
          1 / (2π)
        </PlotText>
      </Plot>
      <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.1rem 0.25rem 0' }}>
        <RichText text={tr("$\\psi = 0°$ y $\\pm 180°$: ecuador; $\\pm 90°$: polos.", "$\\psi = 0°$ and $\\pm 180°$: equator; $\\pm 90°$: poles.")} />
      </div>
    </Widget>
  );
}
