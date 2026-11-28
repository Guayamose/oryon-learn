import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Button, Toggle, Readout, Legend, RichText, useAnimationFrame } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  rng,
  intFmt,
  p2,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  linearTicks,
  logTicks,
  sphereBand,
  ballBand,
} from './lib';

/*
  Interactivo 4 de m04-l22: la piel de la naranja.
  Pregunta: ¿dónde está el volumen de la bola y el área de la esfera en alta dimensión?
  Izquierda: la esfera de ℝ³ en proyección ortográfica (SVG, sin WebGL), que se gira arrastrando. 1200 puntos uniformes
  sobre ella; en aguamarina los de la banda |⟨x, a⟩| ≤ t alrededor del ecuador de eje a («Otro ecuador» cambia a). El
  anillo naranja es la silueta de la corteza 1 − ε ≤ ‖x‖ ≤ 1 de la bola. Derecha: frente a d, la fracción de volumen de
  la corteza 1 − (1 − ε)^d, la masa de la banda en la esfera y en la bola (leyes beta exactas) y la cota inferior de
  la masa que está a la vez en la corteza y en la banda.
*/

type V3 = [number, number, number];
type M3 = [V3, V3, V3];
const D_LIST = [2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
const NPTS = 1200;

const mul = (A: M3, B: M3): M3 => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j])) as M3;
const apply = (A: M3, v: V3): V3 => [A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2], A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2], A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2]];
const rotX = (a: number): M3 => [
  [1, 0, 0],
  [0, Math.cos(a), -Math.sin(a)],
  [0, Math.sin(a), Math.cos(a)],
];
const rotY = (a: number): M3 => [
  [Math.cos(a), 0, Math.sin(a)],
  [0, 1, 0],
  [-Math.sin(a), 0, Math.cos(a)],
];
// vista inicial: el eje z (el polo del ecuador por defecto) hacia arriba e inclinado 25° hacia el observador
const R0: M3 = mul(rotY(0.35), rotX(-0.92));
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const s = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / s, a[1] / s, a[2] / s];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export default function OrangePeel({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [rot, setRot] = useState<M3>(R0);
  const [axis, setAxis] = useState<V3>([0, 0, 1]);
  const [axisSeed, setAxisSeed] = useState(0);
  const [t, setT] = useState(0.1);
  const [eps, setEps] = useState(0.05);
  const [di, setDi] = useState(1); // d = 3
  const [spin, setSpin] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 230);
  const [refA, wA] = useWidth<HTMLDivElement>(320, 230);
  const d = D_LIST[di];

  useAnimationFrame((_, dt) => setRot((R) => mul(rotY(0.45 * dt), R)), spin);

  const pts = useMemo(() => {
    const r = rng(2022);
    const out: V3[] = [];
    for (let i = 0; i < NPTS; i++) out.push(unit([r.normal(), r.normal(), r.normal()]));
    return out;
  }, []);

  const inBand = useMemo(() => pts.map((p) => Math.abs(dot(p, axis)) <= t), [pts, axis, t]);
  const fracBand = inBand.filter(Boolean).length / NPTS;

  /* ---------- panel A: la esfera ---------- */
  const S = Math.min(wA, narrow ? 300 : 340);
  const c = S / 2;
  const rad = S * 0.42;
  const proj = (v: V3) => {
    const w = apply(rot, v);
    return { x: p2(c + rad * w[0]), y: p2(c - rad * w[1]), z: w[2] };
  };
  const P = pts.map(proj);
  // circunferencias de la banda (⟨x, a⟩ = ±t) y del ecuador, partidas en tramos delanteros y traseros
  const b1 = unit(Math.abs(axis[0]) < 0.9 ? cross(axis, [1, 0, 0]) : cross(axis, [0, 1, 0]));
  const b2 = cross(axis, b1);
  const circle = (h: number) => {
    const rr = Math.sqrt(Math.max(0, 1 - h * h));
    const front: string[] = [];
    const back: string[] = [];
    let curF = '';
    let curB = '';
    for (let i = 0; i <= 120; i++) {
      const ph = (2 * Math.PI * i) / 120;
      const v: V3 = [0, 1, 2].map((k) => h * axis[k] + rr * (Math.cos(ph) * b1[k] + Math.sin(ph) * b2[k])) as V3;
      const q = proj(v);
      if (q.z >= 0) {
        curF += `${curF ? 'L' : 'M'}${q.x},${q.y}`;
        if (curB) back.push(curB);
        curB = '';
      } else {
        curB += `${curB ? 'L' : 'M'}${q.x},${q.y}`;
        if (curF) front.push(curF);
        curF = '';
      }
    }
    if (curF) front.push(curF);
    if (curB) back.push(curB);
    return { front: front.join(''), back: back.join('') };
  };
  const edges = [circle(t), circle(-t)];
  const eq = circle(0);
  const pole = proj(axis);
  const poleN = proj([-axis[0], -axis[1], -axis[2]]);
  const rIn = rad * (1 - eps);
  const ring = `M${p2(c - rad)},${p2(c)}a${p2(rad)},${p2(rad)} 0 1,0 ${p2(2 * rad)},0a${p2(rad)},${p2(rad)} 0 1,0 ${p2(-2 * rad)},0ZM${p2(c - rIn)},${p2(c)}a${p2(rIn)},${p2(rIn)} 0 1,0 ${p2(2 * rIn)},0a${p2(rIn)},${p2(rIn)} 0 1,0 ${p2(-2 * rIn)},0Z`;

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    drag.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    setRot((R) => mul(rotY(dx * 0.012), mul(rotX(dy * 0.012), R)));
  };
  const onUp = () => {
    drag.current = null;
  };

  const newAxis = () => {
    const r = rng(77 + 13 * (axisSeed + 1));
    setAxisSeed((s) => s + 1);
    setAxis(unit([r.normal(), r.normal(), r.normal()]));
  };

  /* ---------- panel B: fracciones frente a d ---------- */
  const lx = useMemo(() => Array.from({ length: 181 }, (_, i) => Math.log10(2) + ((3 - Math.log10(2)) * i) / 180), []);
  const shell = lx.map((l) => 1 - Math.pow(1 - eps, 10 ** l));
  const sBand = lx.map((l) => sphereBand(10 ** l, t));
  const bBand = lx.map((l) => ballBand(10 ** l, t));
  const both = lx.map((_, i) => Math.max(0, shell[i] + bBand[i] - 1));
  const hB = narrow ? 240 : 300;
  const mB = { l: 40, r: 12, t: 16, b: 36 };
  const sxB = scaleOf(Math.log10(2), 3, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1.04, hB - mB.b, mB.t);
  const shellD = 1 - Math.pow(1 - eps, d);
  const sBandD = sphereBand(d, t);
  const bBandD = ballBand(d, t);
  const bothD = Math.max(0, shellD + bBandD - 1);

  const reset = () => {
    setRot(R0);
    setAxis([0, 0, 1]);
    setT(0.1);
    setEps(0.05);
    setDi(1);
    setSpin(false);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the sphere to rotate it. In $\\R^3$ the band $\\abs{\\langle x, a\\rangle} \\le t$ contains exactly fraction $t$ of its area. Raise $d$ on the right: the shell and band simultaneously retain almost all mass." : "Arrastra la esfera para girarla. En $\\R^3$ la banda $\\abs{\\langle x, a\\rangle} \\le t$ tiene exactamente una fracción $t$ del área. Sube $d$ a la derecha: la corteza y la banda se quedan con casi toda la masa, y a la vez."}
      controls={
        <>
          <Slider label={en ? "Band half-width $t$" : "Semianchura de la banda $t$"} value={t} min={0.02} max={0.5} step={0.01} onChange={setT} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Slider label={en ? "Shell thickness $\\eps$" : "Grosor de la corteza $\\eps$"} value={eps} min={0.01} max={0.3} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label={en ? "Dimension $d$ (right panel)" : "Dimensión $d$ (panel derecho)"} value={di} min={0} max={D_LIST.length - 1} step={1} onChange={setDi} format={() => intFmt(d)} />
          <Button onClick={newAxis}>{en ? "Another equator" : "Otro ecuador"}</Button>
          <Toggle label={en ? "Rotate automatically" : "Girar sola"} checked={spin} onChange={setSpin} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Points on the sphere in" : "Puntos de la esfera de"} $\\R^3$ ${en ? "in the band" : "en la banda"} (${NPTS})`} value={`${pct(fracBand, 1)} (${en ? "exact" : "exacto"}: ${pct(Math.min(1, t), 0)})`} color="var(--viz-3)" />
          <Readout label={`${en ? "Volume in shell" : "Volumen en la corteza"}, $1 - (1-\\eps)^{${d}}$`} value={pct(shellD, 1)} emphasis color="var(--viz-2)" />
          <Readout label={`${en ? "Sphere area in" : "Área de la esfera de"} $\\R^{${d}}$ ${en ? "within the band" : "en la banda"}`} value={pct(sBandD, 1)} emphasis color="var(--viz-3)" />
          <Readout label={`${en ? "Ball volume in" : "Volumen de la bola de"} $\\R^{${d}}$ ${en ? "within the band" : "en la banda"}`} value={pct(bBandD, 1)} />
          <Readout label={en ? "Volume in both shell and band (at least)" : "Volumen en la corteza y en la banda a la vez (al menos)"} value={pct(bothD, 1)} color="var(--viz-5)" />
        </>
      }
    >
      <div style={twoCols(narrow, 0.95)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The sphere in $\\R^3$: equatorial band and shell outline" : "La esfera de $\\R^3$: banda ecuatorial y silueta de la corteza"} />
          </div>
          <div ref={refA} style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <svg
              viewBox={`0 0 ${S} ${S}`}
              width={S}
              height={S}
              role="img"
              aria-label={en ? "Rotatable sphere with equatorial band highlighted" : "Esfera que se puede girar con la banda ecuatorial resaltada"}
              style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'grab', userSelect: 'none' }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <path d={ring} fill="var(--viz-2)" fillOpacity={0.2} fillRule="evenodd" />
              <circle cx={c} cy={c} r={p2(rIn)} fill="none" stroke="var(--viz-2)" strokeWidth={1.2} strokeDasharray="4 3" />
              {edges.map((e, i) => (
                <path key={`eb${i}`} d={e.back} fill="none" stroke="var(--viz-3)" strokeWidth={1} strokeOpacity={0.45} strokeDasharray="3 3" />
              ))}
              <path d={eq.back} fill="none" stroke="var(--ink-3)" strokeWidth={0.8} strokeOpacity={0.4} strokeDasharray="2 3" />
              {P.map((q, i) =>
                q.z < 0 ? <circle key={i} cx={q.x} cy={q.y} r={1.3} fill={inBand[i] ? 'var(--viz-3)' : 'var(--ink-3)'} opacity={inBand[i] ? 0.4 : 0.18} /> : null,
              )}
              <circle cx={c} cy={c} r={p2(rad)} fill="var(--viz-surface)" fillOpacity={0.35} stroke="var(--ink-2)" strokeWidth={1.4} />
              <path d={eq.front} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeOpacity={0.6} strokeDasharray="2 3" />
              {P.map((q, i) =>
                q.z >= 0 ? <circle key={i} cx={q.x} cy={q.y} r={inBand[i] ? 2.6 : 2} fill={inBand[i] ? 'var(--viz-3)' : 'var(--ink-3)'} opacity={inBand[i] ? 0.95 : 0.55} /> : null,
              )}
              {edges.map((e, i) => (
                <path key={`ef${i}`} d={e.front} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
              ))}
              <line x1={poleN.x} y1={poleN.y} x2={pole.x} y2={pole.y} stroke="var(--ink-2)" strokeWidth={1} strokeOpacity={0.5} />
              <circle cx={pole.x} cy={pole.y} r={3.5} fill="var(--ink)" opacity={pole.z >= 0 ? 0.9 : 0.35} />
              <SvgText x={pole.x + 6} y={pole.y - 6} color="var(--ink-2)">
                a
              </SvgText>
              <SvgText x={c + rad * 0.72} y={p2(c + rad * 0.98)} color="var(--viz-2)" size={10.5}>
                corteza
              </SvgText>
            </svg>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Fraction of mass versus dimension" : "Fracción de la masa frente a la dimensión"} ($t = ${num(t, 2)}$, $\\eps = ${num(eps, 2)}$)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={logTicks(Math.log10(2), 3)} yTicks={linearTicks(0, 1, 4)} xLabel={en ? "dimension d (log scale)" : "dimensión d (escala logarítmica)"} ariaLabel={en ? "Fraction of volume in shell and band versus dimension" : "Fracción del volumen en la corteza y en la banda frente a la dimensión"}>
              <path d={linePath(lx, shell, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
              <path d={linePath(lx, sBand, sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={2.4} />
              <path d={linePath(lx, bBand, sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={1.5} strokeDasharray="5 3" />
              <path d={linePath(lx, both, sxB, syB)} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
              <line x1={sxB(Math.log10(d))} x2={sxB(Math.log10(d))} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.55} />
              {[shellD, sBandD, bothD].map((v, i) => (
                <circle key={i} cx={sxB(Math.log10(d))} cy={syB(v)} r={4} fill={['var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'][i]} stroke="var(--viz-surface)" strokeWidth={1.4} />
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "volume in shell" : 'volumen en la corteza'), color: 'var(--viz-2)', kind: 'line' },
                { label: (en ? "sphere area in band" : 'área de la esfera en la banda'), color: 'var(--viz-3)', kind: 'line' },
                { label: (en ? "ball volume in band" : 'volumen de la bola en la banda'), color: 'var(--viz-3)', kind: 'dash' },
                { label: (en ? "shell and band simultaneously (lower bound)" : 'corteza y banda a la vez (cota inferior)'), color: 'var(--viz-5)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
