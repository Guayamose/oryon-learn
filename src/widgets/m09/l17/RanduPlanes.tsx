import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Button, Callout, RichText, Toggle, useAnimationFrame, useThemeTokens, useWidth, num } from '@/widgets/kit';
import { randu, pcg64Uniforms } from './lib';

/*
  Interactivo 1 de m09-l17: los 15 planos de RANDU.
  Pregunta: ¿qué estructura esconde un congruencial que pasa las pruebas en una dimensión?
  Ternas (u_{3i}, u_{3i+1}, u_{3i+2}) de RANDU (x_{n+1} = 65539 x_n mod 2^31, semilla 1) en el cubo unidad, en proyección
  ortográfica que el lector gira arrastrando. Como 65539² ≡ 6·65539 − 9 (mod 2^31), toda terna cumple
  u₃ − 6u₂ + 9u₁ ∈ ℤ, y ese entero solo puede valer −5, …, 9: 15 planos de normal (9, −6, 1). Al mirar en una dirección
  perpendicular a esa normal, los planos se ven de canto como 15 rectas. PCG64 usa exactamente los números de
  np.random.default_rng(0).random() (lib.ts reproduce PCG64 y la conversión a 53 bits; lo comprueba una celda).
*/

type Gen = 'randu' | 'pcg64';
const DEG = Math.PI / 180;
const NORMAL: [number, number, number] = [9, -6, 1];
const NN = Math.hypot(...NORMAL);
const YAW_PLANES = Math.atan2(9, 6) / DEG; // 56.31°: con elevación 0, la vista es perpendicular a la normal
const INIT = { yaw: 24, pitch: 22 };

const CUBE_EDGES: [number[], number[]][] = (() => {
  const v = [0, 1];
  const out: [number[], number[]][] = [];
  for (const a of v) for (const b of v) {
    out.push([[0, a, b], [1, a, b]]);
    out.push([[a, 0, b], [a, 1, b]]);
    out.push([[a, b, 0], [a, b, 1]]);
  }
  return out;
})();

export default function RanduPlanes({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [gen, setGen] = useState<Gen>('randu');
  const [n, setN] = useState(3000);
  const [yaw, setYaw] = useState(INIT.yaw);
  const [pitch, setPitch] = useState(INIT.pitch);
  const [spin, setSpin] = useState(false);
  const [colorPlanes, setColorPlanes] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 260);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const t = useThemeTokens();

  const H = Math.round(Math.min(w, 470));

  const pts = useMemo(() => {
    const u = gen === 'randu' ? randu(1, 3 * 6000) : pcg64Uniforms(3 * 6000);
    const out: { p: [number, number, number]; k: number; frac: number }[] = [];
    for (let i = 0; i < 6000; i++) {
      const p: [number, number, number] = [u[3 * i], u[3 * i + 1], u[3 * i + 2]];
      const s = p[2] - 6 * p[1] + 9 * p[0];
      const k = Math.round(s);
      out.push({ p, k, frac: Math.abs(s - k) });
    }
    return out;
  }, [gen]);

  const shown = pts.slice(0, n);
  const distinct = useMemo(() => {
    const ks = new Set<number>();
    let fr = 0;
    for (const q of shown) {
      ks.add(q.k);
      fr += q.frac;
    }
    return { count: ks.size, min: Math.min(...ks), max: Math.max(...ks), meanFrac: fr / shown.length };
  }, [shown]);

  // dirección de la vista y base de la pantalla
  const y = yaw * DEG;
  const p = pitch * DEG;
  const d: [number, number, number] = [Math.cos(p) * Math.cos(y), Math.cos(p) * Math.sin(y), Math.sin(p)];
  const e1: [number, number, number] = [-Math.sin(y), Math.cos(y), 0];
  const e2: [number, number, number] = [-Math.sin(p) * Math.cos(y), -Math.sin(p) * Math.sin(y), Math.cos(p)];
  const angleToPlanes = Math.asin(Math.min(1, Math.abs(d[0] * NORMAL[0] + d[1] * NORMAL[1] + d[2] * NORMAL[2]) / NN)) / DEG;
  const edgeOn = gen === 'randu' && angleToPlanes < 0.6;

  useAnimationFrame((_t, dt) => setYaw((v) => (v + 14 * dt) % 360), spin);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, H);
    const scale = Math.min(w, H) / 1.95;
    const proj = (q: number[]) => {
      const c = [q[0] - 0.5, q[1] - 0.5, q[2] - 0.5];
      return [w / 2 + scale * (c[0] * e1[0] + c[1] * e1[1] + c[2] * e1[2]), H / 2 - scale * (c[0] * e2[0] + c[1] * e2[1] + c[2] * e2[2])];
    };
    // aristas del cubo
    ctx.strokeStyle = t.axis;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    for (const [a, b] of CUBE_EDGES) {
      const A = proj(a);
      const B = proj(b);
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.stroke();
    }
    // rótulos de los ejes
    ctx.globalAlpha = 1;
    ctx.fillStyle = t.ink2;
    ctx.font = '13px system-ui, -apple-system, "Segoe UI", sans-serif';
    const labels: [string, number[]][] = [['u₁', [1.08, 0, 0]], ['u₂', [0, 1.08, 0]], ['u₃', [0, 0, 1.08]]];
    for (const [s, q] of labels) {
      const P = proj(q);
      ctx.fillText(s, P[0] - 6, P[1] + 4);
    }
    // puntos
    const sz = w < 420 ? 2 : 2.4;
    for (const q of shown) {
      const P = proj(q.p);
      ctx.fillStyle = colorPlanes ? t.viz[(((q.k + 5) % 8) + 8) % 8] : t.viz[0];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(P[0] - sz / 2, P[1] - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }, [w, H, shown, yaw, pitch, colorPlanes, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (ev: React.PointerEvent) => {
    (ev.target as Element).setPointerCapture?.(ev.pointerId);
    drag.current = { x: ev.clientX, y: ev.clientY, yaw, pitch };
    setSpin(false);
  };
  const onMove = (ev: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = ev.clientX - drag.current.x;
    const dy = ev.clientY - drag.current.y;
    setYaw((((drag.current.yaw - dx * 0.4) % 360) + 360) % 360);
    setPitch(Math.max(-89, Math.min(89, drag.current.pitch + dy * 0.4)));
  };
  const onUp = () => {
    drag.current = null;
  };

  const reset = () => {
    setGen('randu');
    setN(3000);
    setYaw(INIT.yaw);
    setPitch(INIT.pitch);
    setSpin(false);
    setColorPlanes(false);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Arrastra sobre el cubo para girarlo, o pulsa «Girar». Busca el ángulo en que la nube se parte en láminas.", "Drag the cube to rotate it, or press “Rotate”. Find the angle where the cloud splits into sheets.")}
      controls={
        <>
          <Segmented
            label={tr("Generador", "Generator")}
            value={gen}
            options={[
              { value: 'randu', label: 'RANDU' },
              { value: 'pcg64', label: 'PCG64' },
            ]}
            onChange={(v) => setGen(v)}
          />
          <Slider label={tr("Ternas", "Triples")} value={n} min={500} max={6000} step={250} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={tr("Giro horizontal", "Horizontal rotation")} value={yaw} min={0} max={360} step={0.1} onChange={(v) => { setSpin(false); setYaw(v); }} format={(v) => `${num(v, 1)}°`} />
          <Slider label={tr("Elevación", "Elevation")} value={pitch} min={-89} max={89} step={0.1} onChange={(v) => { setSpin(false); setPitch(v); }} format={(v) => `${num(v, 1)}°`} />
          <Toggle label={tr("Colorear por el entero $u_3 - 6u_2 + 9u_1$", "Color by the integer $u_3 - 6u_2 + 9u_1$")} checked={colorPlanes} onChange={setColorPlanes} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setSpin((s) => !s)}>
              {spin ? tr("Parar", "Stop") : tr("Girar", "Rotate")}
            </Button>
            <Button
              onClick={() => {
                setSpin(false);
                setYaw(YAW_PLANES);
                setPitch(0);
              }}
            >
              {tr("Mirar de canto a los planos", "View the planes edge-on")}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ángulo entre la vista y los planos de normal $(9, -6, 1)$", "Angle between the view and the planes with normal $(9, -6, 1)$")} value={`${num(angleToPlanes, 1)}°`} emphasis={edgeOn} />
          {gen === 'randu' ? (
            <Readout label={tr("Planos (valores distintos del entero)", "Planes (distinct integer values)")} value={`${distinct.count}: ${tr('de', 'from')} ${num(distinct.min, 0)} ${tr('a', 'to')} ${num(distinct.max, 0)}`} />
          ) : (
            <Readout label={tr("Distancia media de $u_3 - 6u_2 + 9u_1$ al entero más próximo", "Mean distance of $u_3 - 6u_2 + 9u_1$ to the nearest integer")} value={num(distinct.meanFrac, 3)} />
          )}
          <Readout label={tr("Separación entre planos, $1/\\sqrt{118}$", "Spacing between planes, $1/\\sqrt{118}$")} value={gen === 'randu' ? num(1 / Math.sqrt(118), 4) : tr("no hay planos", "no planes")} />
          {edgeOn && (
            <Callout tone="warn">
              <RichText text={tr("Vista de canto: todas las ternas caen en 15 planos paralelos separados $0.092$. Entre ellos no hay ni un punto.", "Edge-on view: all triples lie on 15 parallel planes separated by $0.092$. There is not a single point between them.")} />
            </Callout>
          )}
          {gen === 'pcg64' && (
            <Callout tone="info">
              <RichText text={tr("Son los números de `np.random.default_rng(0).random()`. La combinación $u_3 - 6u_2 + 9u_1$ no es entera: su distancia media al entero más próximo ronda $0.25$, la media de un uniforme en $[0, 0.5]$.", "These are the numbers from `np.random.default_rng(0).random()`. The combination $u_3 - 6u_2 + 9u_1$ is not an integer: its mean distance to the nearest integer is around $0.25$, the mean of a uniform distribution on $[0, 0.5]$.")} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ width: '100%', minWidth: 0 }}>
        <canvas
          ref={canvasRef}
          style={{ width: w, height: H, display: 'block', touchAction: 'none', cursor: drag.current ? 'grabbing' : 'grab' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="img"
          aria-label={tr("Ternas de salidas consecutivas del generador en el cubo unidad, en proyección que se puede girar", "Triples of consecutive generator outputs in the unit cube, shown in a rotatable projection")}
        />
      </div>
    </Widget>
  );
}
