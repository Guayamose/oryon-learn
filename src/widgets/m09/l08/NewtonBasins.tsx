import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText, Legend, LiveTex, useThemeTokens, useWidth, num } from '@/widgets/kit';
import { cssToRgb } from './lib';

/*
  Interactivo 1 de m09-l08: las cuencas fractales de Newton.
  Pregunta: ¿a qué raíz va Newton según el punto de partida, y cómo de sensible es esa elección?
  Cada píxel del plano complejo es un z₀; se itera z ← z − p(z)/p'(z) hasta quedar a menos de 10⁻⁶ de una raíz
  (como mucho 64 iteraciones) y se colorea según la raíz, más oscuro cuantas más iteraciones necesita. Pulsar un
  punto dibuja su órbita y comprueba a qué raíz van sus 8 vecinos a un píxel; los botones acercan la vista
  alrededor de ese punto. Con z³ − 2z + 2 aparecen zonas que no convergen nunca: el 2-ciclo atractor 0 → 1 → 0.
*/

type C = [number, number];
type PolyKey = 'z3' | 'z4' | 'cycle' | 'z3z';

interface PolyDef {
  label: string;
  tex: string;
  /** coeficientes de mayor a menor grado (reales) */
  coef: number[];
  roots: C[];
  init: C;
}

const S3 = Math.sqrt(3) / 2;
const POLYS: Record<PolyKey, PolyDef> = {
  z3: { label: 'z³ − 1', tex: 'p(z) = z^3 - 1', coef: [1, 0, 0, -1], roots: [[1, 0], [-0.5, S3], [-0.5, -S3]], init: [-0.26, 0.15] },
  z4: { label: 'z⁴ − 1', tex: 'p(z) = z^4 - 1', coef: [1, 0, 0, 0, -1], roots: [[1, 0], [0, 1], [-1, 0], [0, -1]], init: [0.62, 0.6] },
  cycle: {
    label: 'z³ − 2z + 2',
    tex: 'p(z) = z^3 - 2z + 2',
    coef: [1, 0, -2, 2],
    roots: [[-1.7692923542386314, 0], [0.8846461771193157, 0.5897428050222055], [0.8846461771193157, -0.5897428050222055]],
    init: [0.02, 0.01],
  },
  z3z: { label: 'z³ − z (raíces reales)', tex: 'p(z) = z^3 - z', coef: [1, 0, -1, 0], roots: [[-1, 0], [0, 0], [1, 0]], init: [0.4472, 0.0] },
};
const ROOT_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const ROOT_TOKEN = [0, 1, 2, 6]; // índices en tokens.viz de los mismos colores, ya resueltos para el canvas
const MAX_IT = 64;
const TOL2 = 1e-12; // |z − r|² < 10⁻¹²

/** Una iteración de Newton para un polinomio real evaluado por Horner en complejo. */
function newtonStep(coef: number[], x: number, y: number): C | null {
  let pr = coef[0];
  let pi = 0;
  let dr = 0;
  let di = 0;
  for (let k = 1; k < coef.length; k++) {
    // p' ← p' z + p ;  p ← p z + a_k
    const ndr = dr * x - di * y + pr;
    const ndi = dr * y + di * x + pi;
    dr = ndr;
    di = ndi;
    const npr = pr * x - pi * y + coef[k];
    const npi = pr * y + pi * x;
    pr = npr;
    pi = npi;
  }
  const den = dr * dr + di * di;
  if (den === 0) return null;
  return [x - (pr * dr + pi * di) / den, y - (pi * dr - pr * di) / den];
}

/** Devuelve [raíz (−1 si no converge), iteraciones] y, si se pide, la órbita. */
function classify(def: PolyDef, x: number, y: number, orbit?: C[]): [number, number] {
  let zx = x;
  let zy = y;
  orbit?.push([zx, zy]);
  for (let it = 1; it <= MAX_IT; it++) {
    const n = newtonStep(def.coef, zx, zy);
    if (!n) return [-1, it];
    zx = n[0];
    zy = n[1];
    orbit?.push([zx, zy]);
    for (let r = 0; r < def.roots.length; r++) {
      const dx = zx - def.roots[r][0];
      const dy = zy - def.roots[r][1];
      if (dx * dx + dy * dy < TOL2) return [r, it];
    }
  }
  return [-1, MAX_IT];
}

interface View {
  cx: number;
  cy: number;
  w: number; // semiancho
}
const HOME: View = { cx: 0, cy: 0, w: 2 };

export default function NewtonBasins({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [poly, setPoly] = useState<PolyKey>('z3');
  const [view, setView] = useState<View>(HOME);
  const [sel, setSel] = useState<C>(POLYS.z3.init);
  const [stats, setStats] = useState<{ frac: number[]; none: number; mean: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tokens = useThemeTokens();
  const [wrapRef, width] = useWidth<HTMLDivElement>(560, 260);
  const size = Math.min(width, 540);
  const def = POLYS[poly];

  // resolución interna: un píxel de cálculo por píxel CSS (hasta 540)
  const N = Math.max(120, Math.round(size));

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.width = N;
    cv.height = N;
    const g = cv.getContext('2d');
    if (!g) return;
    const cols = def.roots.map((_, i) => cssToRgb(tokens.viz[ROOT_TOKEN[i]]));
    const ink = cssToRgb(tokens.ink);
    const img = g.createImageData(N, N);
    const counts = new Array(def.roots.length).fill(0);
    let none = 0;
    let itSum = 0;
    for (let j = 0; j < N; j++) {
      const y = view.cy + view.w - ((j + 0.5) / N) * 2 * view.w;
      for (let i = 0; i < N; i++) {
        const x = view.cx - view.w + ((i + 0.5) / N) * 2 * view.w;
        const [r, it] = classify(def, x, y);
        const o = 4 * (j * N + i);
        itSum += it;
        if (r < 0) {
          none++;
          img.data[o] = ink[0];
          img.data[o + 1] = ink[1];
          img.data[o + 2] = ink[2];
        } else {
          counts[r]++;
          const t = 0.7 * Math.min(1, (it - 1) / 22) ** 0.85;
          const c = cols[r];
          img.data[o] = Math.round(c[0] * (1 - t) + ink[0] * t);
          img.data[o + 1] = Math.round(c[1] * (1 - t) + ink[1] * t);
          img.data[o + 2] = Math.round(c[2] * (1 - t) + ink[2] * t);
        }
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    setStats({ frac: counts.map((c) => c / (N * N)), none: none / (N * N), mean: itSum / (N * N) });
  }, [def, view, N, tokens]);

  const orbit = useMemo(() => {
    const o: C[] = [];
    const [r, it] = classify(def, sel[0], sel[1], o);
    return { pts: o, root: r, it };
  }, [def, sel]);

  // 8 vecinos a un píxel de distancia
  const neighbours = useMemo(() => {
    const h = (2 * view.w) / N;
    let other = 0;
    for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
      const [r] = classify(def, sel[0] + dx * h, sel[1] + dy * h);
      if (r !== orbit.root) other++;
    }
    return { other, h };
  }, [def, sel, view.w, N, orbit.root]);

  const toPx = (z: C): C => [((z[0] - (view.cx - view.w)) / (2 * view.w)) * size, ((view.cy + view.w - z[1]) / (2 * view.w)) * size];
  const fromPx = (px: number, py: number): C => [view.cx - view.w + (px / size) * 2 * view.w, view.cy + view.w - (py / size) * 2 * view.w];

  const choose = (k: PolyKey) => {
    setPoly(k);
    setView(HOME);
    setSel(POLYS[k].init);
  };

  const orbitPts = orbit.pts.slice(0, 40).map(toPx);
  // la polilínea completa, recortada por el contenedor: los segmentos hacia iterados fuera de la vista salen del cuadro
  const clampPx = (v: number) => Math.round(Math.max(-1e5, Math.min(1e5, v)) * 100) / 100;
  const inside = (p: C) => p[0] >= -20 && p[0] <= size + 20 && p[1] >= -20 && p[1] <= size + 20;
  const zoomTxt = (2 * HOME.w) / (2 * view.w);

  return (
    <Widget locale={locale}
      onReset={() => choose('z3')}
      hint={tr("Pulsa un punto para ver su órbita; después acércate a él. La frontera nunca se simplifica: siempre hay puntos de todas las cuencas juntos.", "Click a point to see its orbit; then zoom in on it. The boundary never simplifies: points from all basins remain together.")}
      controls={
        <>
          <Select label={tr("Polinomio", "Polynomial")} value={poly} options={(Object.keys(POLYS) as PolyKey[]).map((k) => ({ value: k, label: locale === 'en' && k === 'z3z' ? 'z³ − z (real roots)' : POLYS[k].label }))} onChange={choose} />
          <LiveTex tex={def.tex} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setView({ cx: sel[0], cy: sel[1], w: view.w / 4 })} disabled={view.w < 1e-11}>
              {tr("Acercar ×4 aquí", "Zoom ×4 here")}
            </Button>
            <Button onClick={() => setView({ ...view, w: Math.min(HOME.w, view.w * 4) })}>{tr("Alejar", "Zoom out")}</Button>
            <Button onClick={() => setView(HOME)}>{tr("Vista completa", "Full view")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("$z_0$ elegido", "Selected $z_0$")} value={`${num(sel[0], 4)} ${sel[1] < 0 ? '−' : '+'} ${num(Math.abs(sel[1]), 4)}i`} />
          <Readout
            label={tr("Destino (iteraciones)", "Destination (iterations)")}
            value={orbit.root < 0 ? `${tr('no converge', 'does not converge')} (${MAX_IT})` : `${tr('raíz', 'root')} ${orbit.root + 1} (${orbit.it})`}
            color={orbit.root < 0 ? 'var(--ink)' : ROOT_COLORS[orbit.root]}
            emphasis
          />
          <Readout label={tr("Vecinos a un píxel que van a otro destino", "Neighbors one pixel away with another destination")} value={`${neighbours.other} ${tr('de', 'of')} 8`} emphasis={neighbours.other > 0} />
          <Readout label={tr("Aumento de la vista", "View magnification")} value={zoomTxt < 1e4 ? `×${num(zoomTxt, 0)}` : `×${zoomTxt.toExponential(1).replace('e+', '·10^')}`} />
          {stats && <Readout label={tr("Píxeles sin converger en la vista", "Pixels not converged in view")} value={`${num(100 * stats.none, 2)} %`} />}
          {stats && <Readout label={tr("Iteraciones medias por píxel", "Mean iterations per pixel")} value={num(stats.mean, 1)} />}
          {poly === 'cycle' && (
            <Callout tone="warn">
              <RichText text={tr("Las zonas del color de la tinta no convergen nunca: caen en el ciclo $0 \\to 1 \\to 0$, que atrae a sus vecinos porque $p''(0) = 0$ hace que la iteración tenga derivada nula en $0$.", "Ink-colored areas never converge: they enter the $0 \\to 1 \\to 0$ cycle, which attracts neighbors because $p''(0) = 0$ gives the iteration zero derivative at $0$.")} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: 540, aspectRatio: '1 / 1', margin: '0 auto', overflow: 'hidden', borderRadius: 4, touchAction: 'manipulation', cursor: 'crosshair' }}>
          <canvas
            ref={canvasRef}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
            aria-label={tr("Cuencas de atracción de Newton en el plano complejo", "Newton basins of attraction in the complex plane")}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setSel(fromPx(((e.clientX - r.left) * size) / r.width, ((e.clientY - r.top) * size) / r.height));
            }}
          />
          <svg viewBox={`0 0 ${size} ${size}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} aria-hidden="true">
            {def.roots.map((z, i) => {
              const p = toPx(z);
              return inside(p) ? <circle key={i} cx={Math.round(p[0] * 100) / 100} cy={Math.round(p[1] * 100) / 100} r={5.5} fill={ROOT_COLORS[i]} stroke="var(--viz-surface)" strokeWidth={2} /> : null;
            })}
            <polyline
              points={orbitPts.map((p) => `${clampPx(p[0])},${clampPx(p[1])}`).join(' ')}
              fill="none"
              stroke="var(--viz-surface)"
              strokeWidth={3.5}
              opacity={0.85}
            />
            <polyline
              points={orbitPts.map((p) => `${clampPx(p[0])},${clampPx(p[1])}`).join(' ')}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={1.4}
            />
            {orbitPts.map((p, k) =>
              inside(p) ? <circle key={k} cx={Math.round(p[0] * 100) / 100} cy={Math.round(p[1] * 100) / 100} r={k === 0 ? 5 : 2.6} fill={k === 0 ? 'var(--viz-surface)' : 'var(--ink)'} stroke="var(--ink)" strokeWidth={k === 0 ? 2 : 0} /> : null,
            )}
          </svg>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              ...def.roots.map((z, i) => ({ label: `${tr('raíz', 'root')} ${i + 1}: ${num(z[0], 3)}${Math.abs(z[1]) > 1e-12 ? ` ${z[1] < 0 ? '−' : '+'} ${num(Math.abs(z[1]), 3)}i` : ''}`, color: ROOT_COLORS[i], kind: 'dot' as const })),
              { label: tr("tono más apagado: más iteraciones", "darker tone: more iterations"), color: 'var(--ink-3)', kind: 'line' as const },
              { label: tr("órbita del punto elegido", "orbit of selected point"), color: 'var(--ink)', kind: 'line' as const },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
