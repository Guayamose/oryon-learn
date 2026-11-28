import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import {
  Widget,
  Select,
  Slider,
  Button,
  Toggle,
  Readout,
  Callout,
  RichText,
  ControlGroup,
  Legend,
  useAnimationFrame,
  useWidth,
  num,
  r2,
  rng,
  ROLE,
} from '@/widgets/kit';
import {
  GRAPHS,
  bruteForceMaxCut,
  mixingSolve,
  sdpObjective,
  alignPrincipal,
  project,
  unproject,
  dot3,
  cross3,
  unit3,
  planeBasis,
  cutProb,
  type Edge,
  type Vec3,
} from './lib';

/*
  Interactivo 3 de m06-l04: cortar un grafo con una SDP.
  Pregunta: ¿cómo un hiperplano aleatorio convierte vectores unitarios en un corte, y por qué vale al menos 0.878 de la cota?
  Sobre un grafo pequeño editable se resuelve la relajación (vectores unitarios sobre la esfera, método de mezcla), el
  lector mueve el hiperplano y ve cómo reparte los vértices y qué corte resulta; la probabilidad de separar cada arista
  es θ/π, y el histograma de muchos hiperplanos se compara con la cota SDP y con el óptimo de fuerza bruta.
*/

const ALPHA = 0.87856;
const SIDE_A = 'var(--viz-1)';
const SIDE_B = 'var(--viz-2)';
const CX = 160;
const CY = 160;
const R = 128;

const rotateAbout = (v: Vec3, axis: Vec3, ang: number): Vec3 => {
  const k = unit3(axis);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const kv = cross3(k, v);
  const kd = dot3(k, v);
  return [v[0] * c + kv[0] * s + k[0] * kd * (1 - c), v[1] * c + kv[1] * s + k[1] * kd * (1 - c), v[2] * c + kv[2] * s + k[2] * kd * (1 - c)];
};

const AZ0 = 0.5;
const EL0 = 0.32;

/**
 * Dirección inicial del hiperplano para un conjunto de vectores: entre direcciones pseudoaleatorias fijas, la que deja
 * el asa visible (r o −r) más lejos de todos los vértices en pantalla, para que ningún vértice quede tapado.
 */
function pickR(V: number[][], az = AZ0, el = EL0): Vec3 {
  const g = rng(31);
  let best: Vec3 = unit3([0.35, 0.28, 0.9]);
  let bestD = -1;
  const pts = V.map((v) => project(v as Vec3, az, el));
  for (let t = 0; t < 400; t++) {
    const r = unit3([g.normal(), g.normal(), g.normal()]);
    const p = project(r, az, el);
    const h = p.depth >= 0 ? p : project([-r[0], -r[1], -r[2]], az, el);
    const rad = Math.hypot(h.x, h.y);
    if (rad < 0.45 || rad > 0.8) continue; // ni en el borde ni de frente: el círculo del hiperplano se ve como elipse
    const d = Math.min(...pts.map((q) => Math.hypot(q.x - h.x, q.y - h.y)));
    if (d > bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

const C5_R0: Vec3 = pickR(alignPrincipal(mixingSolve(GRAPHS.c5.n, GRAPHS.c5.edges, 3, 7, 14, 900)));

function circlePaths(e1: Vec3, e2: Vec3, az: number, el: number) {
  const N = 144;
  let front = '';
  let back = '';
  let prev: { x: number; y: number; f: boolean } | null = null;
  for (let i = 0; i <= N; i++) {
    const th = (2 * Math.PI * i) / N;
    const p: Vec3 = [
      Math.cos(th) * e1[0] + Math.sin(th) * e2[0],
      Math.cos(th) * e1[1] + Math.sin(th) * e2[1],
      Math.cos(th) * e1[2] + Math.sin(th) * e2[2],
    ];
    const q = project(p, az, el);
    const cur = { x: r2(CX + R * q.x), y: r2(CY - R * q.y), f: q.depth >= 0 };
    if (cur.f) front += prev && prev.f ? ` L${cur.x} ${cur.y}` : ` M${prev ? prev.x + ' ' + prev.y + ' L' : ''}${cur.x} ${cur.y}`;
    else back += prev && !prev.f ? ` L${cur.x} ${cur.y}` : ` M${prev ? prev.x + ' ' + prev.y + ' L' : ''}${cur.x} ${cur.y}`;
    prev = cur;
  }
  return { front, back };
}

export default function MaxcutRounding({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const graphNames: Record<string, string> = { c5: 'Pentagon C5', k4: 'Complete K4', k33: 'Bipartite K3,3', prism: 'Triangular prism', wheel: 'Wheel with 5 spokes', triangle: 'Triangle' };
  const [gkey, setGkey] = useState('c5');
  const [n, setN] = useState(GRAPHS.c5.n);
  const [edges, setEdges] = useState<Edge[]>(GRAPHS.c5.edges);
  const [pending, setPending] = useState<number | null>(null);
  const [r, setR] = useState<Vec3>(C5_R0);
  const [az, setAz] = useState(AZ0);
  const [el, setEl] = useState(EL0);
  const [batches, setBatches] = useState(3);
  const [spin, setSpin] = useState(false);
  const [showProb, setShowProb] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { mode: 'r' | 'view'; x: number; y: number }>(null);
  const [histRef, HW] = useWidth<HTMLDivElement>(520, 240);

  const edgeKey = edges.map((e) => e.join('-')).join(',');
  const sol = useMemo(() => {
    const m = edges.length;
    const full = m ? mixingSolve(n, edges, n, 11, 6, 600) : [];
    const sdp = m ? sdpObjective(edges, full) : 0;
    const v3raw = m ? mixingSolve(n, edges, 3, 7, 14, 900) : Array.from({ length: n }, (_, i) => [Math.cos(i), Math.sin(i), 0]);
    const V = alignPrincipal(v3raw);
    const val3 = m ? sdpObjective(edges, V) : 0;
    const bf = bruteForceMaxCut(n, edges);
    let E = 0;
    for (const [i, j] of edges) E += cutProb(V[i], V[j]);
    return { sdp, V, val3, bf, E, exact: val3 >= sdp - 1e-6 };
  }, [n, edgeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = edges.length;
  const side = sol.V.map((v) => (dot3(r, v) >= 0 ? 1 : -1));
  const cut = edges.reduce((s, [i, j]) => s + (side[i] !== side[j] ? 1 : 0), 0);

  const trials = useMemo(() => {
    const counts = Array(m + 1).fill(0) as number[];
    let sum = 0;
    let best = 0;
    for (let b = 0; b < batches; b++) {
      const g = rng(5000 + b);
      for (let t = 0; t < 100; t++) {
        const rr: Vec3 = [g.normal(), g.normal(), g.normal()];
        let c = 0;
        const sd = sol.V.map((v) => dot3(rr, v) >= 0);
        for (const [i, j] of edges) if (sd[i] !== sd[j]) c++;
        counts[c]++;
        sum += c;
        if (c > best) best = c;
      }
    }
    return { counts, mean: sum / (batches * 100), best, total: batches * 100 };
  }, [sol, batches, m]); // eslint-disable-line react-hooks/exhaustive-deps

  useAnimationFrame((_t, dt) => setR((cur) => rotateAbout(cur, [0.3, 0.8, 0.5], Math.min(dt, 0.05) * 0.8)), spin);

  const loadGraph = (k: string) => {
    setGkey(k);
    setN(GRAPHS[k].n);
    setEdges(GRAPHS[k].edges);
    setPending(null);
    setBatches(3);
  };

  const changeN = (nn: number) => {
    setN(nn);
    setEdges((prev) => prev.filter(([i, j]) => i < nn && j < nn));
    setPending(null);
    setGkey('custom');
  };

  const clickVertex = (i: number) => {
    if (pending === null) setPending(i);
    else if (pending === i) setPending(null);
    else {
      const a = Math.min(pending, i);
      const b = Math.max(pending, i);
      setEdges((prev) => (prev.some(([p, q]) => Math.min(p, q) === a && Math.max(p, q) === b) ? prev.filter(([p, q]) => !(Math.min(p, q) === a && Math.max(p, q) === b)) : [...prev, [a, b] as Edge]));
      setPending(null);
      setGkey('custom');
      setBatches(3);
    }
  };

  /* panel del grafo */
  const gpos = (i: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: r2(160 + 100 * Math.cos(a)), y: r2(150 + 100 * Math.sin(a)) };
  };

  /* esfera */
  const toDisc = (e: RPointerEvent<SVGSVGElement>): [number, number] => {
    const rc = svgRef.current!.getBoundingClientRect();
    return [(((e.clientX - rc.left) / rc.width) * 320 - CX) / R, -((((e.clientY - rc.top) / rc.height) * 320) - CY) / R];
  };
  const pr = project(r, az, el);
  const handle = pr.depth >= 0 ? pr : project([-r[0], -r[1], -r[2]], az, el);
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    const [sx, sy] = toDisc(e);
    const near = Math.hypot(sx - handle.x, sy - handle.y) * R < 22;
    drag.current = { mode: near ? 'r' : 'view', x: e.clientX, y: e.clientY };
    svgRef.current!.setPointerCapture(e.pointerId);
    setSpin(false);
    if (near) setR(unproject(sx, sy, az, el));
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === 'r') {
      const [sx, sy] = toDisc(e);
      setR(unproject(sx, sy, az, el));
    } else {
      setAz((a) => a + (e.clientX - d.x) * 0.012);
      setEl((v) => Math.max(-1.45, Math.min(1.45, v + (e.clientY - d.y) * 0.012)));
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const s = e.shiftKey ? 0.03 : 0.12;
    const map: Record<string, [Vec3, number]> = { ArrowLeft: [[0, 0, 1], s], ArrowRight: [[0, 0, 1], -s], ArrowUp: [[1, 0, 0], s], ArrowDown: [[1, 0, 0], -s] };
    const a = map[e.key];
    if (a) {
      e.preventDefault();
      setR((cur) => rotateAbout(cur, a[0], a[1]));
    }
  };

  const [e1, e2] = planeBasis(r);
  const hyper = circlePaths(e1, e2, az, el);
  const refs = [
    circlePaths([1, 0, 0], [0, 1, 0], az, el),
    circlePaths([0, 1, 0], [0, 0, 1], az, el),
    circlePaths([1, 0, 0], [0, 0, 1], az, el),
  ];
  const order = sol.V.map((v, i) => ({ i, q: project(v as Vec3, az, el) })).sort((a, b) => a.q.depth - b.q.depth);

  /* histograma */
  const hh = 150;
  const mg = { l: 30, r: 10, t: 14, b: 30 };
  const bw = (HW - mg.l - mg.r) / (m + 1);
  const maxCount = Math.max(1, ...trials.counts);
  const hx = (v: number) => r2(mg.l + (v + 0.5) * bw);
  const marker = (v: number, color: string, dash: string | undefined, w: number) => (
    <line x1={hx(v)} x2={hx(v)} y1={mg.t - 6} y2={hh - mg.b} stroke={color} strokeWidth={w} strokeDasharray={dash} />
  );

  const ratio = sol.sdp > 0 ? sol.bf.value / sol.sdp : 1;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        loadGraph('c5');
        setR(C5_R0);
        setAz(AZ0);
        setEl(EL0);
        setSpin(false);
      }}
      hint={en ? 'Click two vertices to add or remove an edge. Drag the point on the sphere to move the hyperplane and the background to rotate the view.' : 'Pulsa dos vértices para añadir o quitar una arista. Arrastra el punto de la esfera para mover el hiperplano y el fondo para girar la vista.'}
      controls={
        <>
          <Select label={en ? 'Graph' : 'Grafo'} value={gkey in GRAPHS ? gkey : 'c5'} options={Object.entries(GRAPHS).map(([k, g]) => ({ value: k, label: en ? graphNames[k] : g.label }))} onChange={loadGraph} />
          <Slider label={en ? 'Vertices $n$' : 'Vértices $n$'} value={n} min={3} max={6} step={1} onChange={changeN} format={(v) => String(v)} />
          <ControlGroup title={en ? 'Random hyperplane' : 'Hiperplano aleatorio'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                onClick={() => {
                  const g = rng(Math.floor(performance.now()) % 100000);
                  setSpin(false);
                  setR(unit3([g.normal(), g.normal(), g.normal()]));
                }}
              >
                {en ? 'Sample' : 'Sortear'}
              </Button>
              <Button onClick={() => setSpin((s) => !s)}>{spin ? (en ? 'Stop' : 'Detener') : (en ? 'Rotate' : 'Girar')}</Button>
              <Button onClick={() => setBatches((b) => Math.min(b + 10, 300))}>{en ? 'Sample 1000 more' : 'Lanzar 1000 más'}</Button>
            </div>
            <Toggle label={en ? String.raw`Show $\theta_{ij}/\pi$ on edges` : String.raw`Mostrar $\theta_{ij}/\pi$ en las aristas`} checked={showProb} onChange={setShowProb} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'SDP bound' : 'Cota SDP'} value={num(sol.sdp, 3)} emphasis />
          <Readout label={en ? 'Optimum (brute force)' : 'Óptimo (fuerza bruta)'} value={String(sol.bf.value)} />
          <Readout label={en ? 'Current hyperplane cut' : 'Corte del hiperplano actual'} value={`${cut} ${en ? 'of' : 'de'} ${m}`} />
          <Readout label={en ? String.raw`Exact $\mathbb{E}[\text{cut}]$` : String.raw`$\mathbb{E}[\text{corte}]$ exacta`} value={num(sol.E, 3)} />
          <Readout label={en ? `Mean of ${trials.total} hyperplanes` : `Media de ${trials.total} hiperplanos`} value={num(trials.mean, 3)} />
          <Readout label={en ? String.raw`$0.878 \times$ SDP bound` : String.raw`$0.878 \times$ cota SDP`} value={num(ALPHA * sol.sdp, 3)} />
          <Readout label={en ? 'Optimum / bound' : 'Óptimo / cota'} value={num(ratio, 3)} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.75rem', alignItems: 'start' }}>
        {/* grafo */}
        <div style={{ minWidth: 0 }}>
          <svg viewBox="0 0 320 300" style={{ width: '100%', height: 'auto', display: 'block' }} role="group" aria-label={en ? 'Graph with the cut produced by the hyperplane' : 'Grafo con el corte producido por el hiperplano'}>
            {edges.map(([i, j], k) => {
              const a = gpos(i);
              const b = gpos(j);
              const cutE = side[i] !== side[j];
              const p = cutProb(sol.V[i], sol.V[j]);
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const L = Math.hypot(dx, dy) || 1;
              return (
                <g key={k}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={cutE ? ROLE.w : 'var(--ink-3)'} strokeWidth={cutE ? 4 : 1.75} strokeDasharray={cutE ? undefined : '5 4'} strokeLinecap="round" />
                  {showProb && (
                    <text
                      x={r2(mx + (-dy / L) * 9)}
                      y={r2(my + (dx / L) * 9)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
                    >
                      {num(p, 2)}
                    </text>
                  )}
                </g>
              );
            })}
            {Array.from({ length: n }, (_, i) => {
              const q = gpos(i);
              return (
                <g
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={`${en ? 'vertex' : 'vértice'} ${i + 1}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => clickVertex(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      clickVertex(i);
                    }
                  }}
                >
                  {pending === i && <circle cx={q.x} cy={q.y} r={22} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" />}
                  <circle cx={q.x} cy={q.y} r={16} fill={side[i] === 1 ? SIDE_A : SIDE_B} stroke="var(--viz-surface)" strokeWidth={2.5} />
                  <text x={q.x} y={q.y} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 700, fill: '#fff', pointerEvents: 'none' }}>
                    {i + 1}
                  </text>
                </g>
              );
            })}
            <text x={160} y={292} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, fill: 'var(--ink-2)' }}>
              {en ? `current cut: ${cut} of ${m} edges` : `corte actual: ${cut} de ${m} aristas`}
            </text>
          </svg>
        </div>

        {/* esfera */}
        <div style={{ minWidth: 0 }}>
          <svg
            ref={svgRef}
            viewBox="0 0 320 320"
            style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', cursor: 'grab', outline: 'none' }}
            role="application"
            tabIndex={0}
            aria-label={en ? 'Sphere with SDP solution vectors and random hyperplane. Arrow keys move the hyperplane.' : 'Esfera con los vectores de la solución SDP y el hiperplano aleatorio. Flechas del teclado: mover el hiperplano.'}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKey}
          >
            <circle cx={CX} cy={CY} r={R} fill="var(--surface-2)" stroke="var(--ink-3)" strokeWidth={1.5} />
            {refs.map((p, i) => (
              <path key={i} d={p.front} fill="none" stroke="var(--line-strong)" strokeWidth={1} />
            ))}
            <path d={hyper.back} fill="none" stroke={ROLE.w} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.6} />
            {order
              .filter((o) => o.q.depth < 0)
              .map((o) => (
                <circle key={`b${o.i}`} cx={r2(CX + R * o.q.x)} cy={r2(CY - R * o.q.y)} r={6.5} fill={side[o.i] === 1 ? SIDE_A : SIDE_B} opacity={0.5} />
              ))}
            <path d={hyper.front} fill="none" stroke={ROLE.w} strokeWidth={3} />
            {order
              .filter((o) => o.q.depth >= 0)
              .map((o) => (
                <g key={`f${o.i}`}>
                  <circle cx={r2(CX + R * o.q.x)} cy={r2(CY - R * o.q.y)} r={10} fill={side[o.i] === 1 ? SIDE_A : SIDE_B} stroke="var(--viz-surface)" strokeWidth={2} />
                  <text x={r2(CX + R * o.q.x)} y={r2(CY - R * o.q.y)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 700, fill: '#fff', pointerEvents: 'none' }}>
                    {o.i + 1}
                  </text>
                </g>
              ))}
            <line x1={CX} y1={CY} x2={r2(CX + R * pr.x)} y2={r2(CY - R * pr.y)} stroke={ROLE.w} strokeWidth={2} strokeDasharray={pr.depth >= 0 ? undefined : '3 3'} opacity={pr.depth >= 0 ? 0.9 : 0.5} />
            <circle cx={CX} cy={CY} r={2.5} fill="var(--ink-2)" />
            <g style={{ cursor: 'pointer' }}>
              <circle cx={r2(CX + R * handle.x)} cy={r2(CY - R * handle.y)} r={20} fill="transparent" />
              <circle cx={r2(CX + R * handle.x)} cy={r2(CY - R * handle.y)} r={7.5} fill="var(--viz-surface)" stroke={ROLE.w} strokeWidth={3} />
              <text x={r2(CX + R * handle.x + 12)} y={r2(CY - R * handle.y - 12)} style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 15, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                {pr.depth >= 0 ? 'r' : '−r'}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* histograma */}
      <div ref={histRef} style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          {en ? `Cut size for ${trials.total} random hyperplanes` : `Tamaño del corte de ${trials.total} hiperplanos aleatorios`}
        </div>
        <svg width={HW} height={hh} viewBox={`0 0 ${HW} ${hh}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Histogram of cut size with random hyperplanes' : 'Histograma del tamaño del corte con hiperplanos aleatorios'}>
          <line x1={mg.l} x2={HW - mg.r} y1={hh - mg.b} y2={hh - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {trials.counts.map((cnt, v) => {
            const h = ((hh - mg.b - mg.t) * cnt) / maxCount;
            return (
              <g key={v}>
                <rect x={r2(mg.l + v * bw + bw * 0.12)} y={r2(hh - mg.b - h)} width={r2(bw * 0.76)} height={r2(h)} fill={ROLE.u} opacity={v === cut ? 1 : 0.55} rx={2} />
                <text x={hx(v)} y={hh - mg.b + 14} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                  {v}
                </text>
              </g>
            );
          })}
          {marker(ALPHA * sol.sdp, 'var(--viz-7)', '2 3', 2)}
          {marker(sol.sdp, 'var(--viz-6)', '5 3', 2)}
          {marker(sol.bf.value, 'var(--ink)', undefined, 2)}
          {marker(sol.E, ROLE.w, undefined, 2.5)}
          <text x={4} y={mg.t + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)' }}>
            {en ? 'frequency' : 'frecuencia'}
          </text>
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? 'exact $\\mathbb{E}[\\text{cut}]$' : '$\\mathbb{E}[\\text{corte}]$ exacta', color: ROLE.w, kind: 'line' },
          { label: en ? 'optimum' : 'óptimo', color: 'var(--ink)', kind: 'line' },
          { label: en ? 'SDP bound' : 'cota SDP', color: 'var(--viz-6)', kind: 'dash' },
          { label: en ? '$0.878\\times$ bound' : '$0.878\\times$ cota', color: 'var(--viz-7)', kind: 'dash' },
          { label: en ? 'side A' : 'lado A', color: SIDE_A, kind: 'dot' },
          { label: en ? 'side B' : 'lado B', color: SIDE_B, kind: 'dot' },
        ]}
      />
      {!sol.exact && (
        <Callout tone="warn">
          <RichText text={en ? 'The best solution on the sphere $S^2$ is below the full SDP: more than 3 dimensions are needed here, so the sphere shows a slightly weaker relaxation.' : 'La mejor solución sobre la esfera $S^2$ queda por debajo de la SDP completa: aquí hacen falta más de 3 dimensiones y la esfera solo muestra una relajación algo más débil.'} />
        </Callout>
      )}
      {sol.exact && m > 0 && (
        <Callout tone="info">
          <RichText text={en ? `The exact expectation ${num(sol.E, 3)} is at least $0.878\\times$ ${num(sol.sdp, 3)} = ${num(ALPHA * sol.sdp, 3)}, and the SDP bound is at least the optimum ${sol.bf.value}.` : `La esperanza exacta ${num(sol.E, 3)} es al menos $0.878\\times$ ${num(sol.sdp, 3)} = ${num(ALPHA * sol.sdp, 3)}, y la cota SDP es al menos el óptimo ${sol.bf.value}.`} />
        </Callout>
      )}
    </Widget>
  );
}
