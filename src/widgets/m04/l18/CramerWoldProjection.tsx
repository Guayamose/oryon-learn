import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  linearTicks,
  rng,
  phi,
  Phi,
} from './lib';

/*
  Interactivo 6 de m04-l18: el truco de Cramér-Wold.
  Pregunta: ¿cómo se reduce el TCL en R^d al caso escalar?
  Z = √n (X̄ₙ − μ) para un vector aleatorio no gaussiano (1500 réplicas). Izquierda: la nube, las elipses de nivel de
  Σ (el límite N(0, Σ)) y una dirección u que el usuario gira. Derecha: el histograma de la proyección uᵀZ frente a
  N(0, uᵀΣu). Cramér-Wold dice que basta que esto ocurra en cada dirección; el comprobador de la derecha mide el peor ángulo.
*/

type BaseKey = 'exp' | 'cross' | 'tri';
interface Base {
  label: string;
  cov: [number, number, number]; // Σ11, Σ12, Σ22
  draw: (r: { uniform: () => number }) => [number, number];
}
const SQ12 = Math.sqrt(12);
const BASES: Record<BaseKey, Base> = {
  exp: {
    label: 'Exponencial correlacionada',
    cov: [1, 0.6, 1],
    draw: (r) => {
      const a = -Math.log(1 - r.uniform()) - 1;
      const c = (r.uniform() - 0.5) * SQ12;
      return [a, 0.6 * a + 0.8 * c];
    },
  },
  cross: {
    label: 'Cuatro pasos en cruz',
    cov: [0.5, 0, 0.5],
    draw: (r) => {
      const k = Math.floor(r.uniform() * 4);
      return k === 0 ? [1, 0] : k === 1 ? [-1, 0] : k === 2 ? [0, 1] : [0, -1];
    },
  },
  tri: {
    label: 'Tres pasos a 120°',
    cov: [0.5, 0, 0.5],
    draw: (r) => {
      const k = Math.floor(r.uniform() * 3);
      const a = (Math.PI / 2) + (2 * Math.PI * k) / 3;
      return [Math.cos(a), Math.sin(a)];
    },
  },
};
const OPTIONS = (Object.keys(BASES) as BaseKey[]).map((k) => ({ value: k, label: BASES[k].label }));

const R = 1500;
const SHOWN = 700;
const NBIN = 36;

export default function CramerWoldProjection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial correlacionada":"Correlated exponential","Cuatro pasos en cruz":"Four cross-shaped steps","Tres pasos a 120°":"Three steps at 120°"};
  const narrow = useNarrow();
  const [bk, setBk] = useState<BaseKey>('exp');
  const [ln, setLn] = useState(0.7);
  const [theta, setTheta] = useState(35);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 220);

  const B = BASES[bk];
  const n = Math.max(1, Math.round(10 ** ln));
  const [s11, s12, s22] = B.cov;

  const Z = useMemo(() => {
    const r = rng(seed * 9973 + 3);
    const xs = new Float64Array(R);
    const ys = new Float64Array(R);
    const sq = Math.sqrt(n);
    for (let i = 0; i < R; i++) {
      let a = 0;
      let b = 0;
      for (let k = 0; k < n; k++) {
        const [dx, dy] = B.draw(r);
        a += dx;
        b += dy;
      }
      xs[i] = a / sq;
      ys[i] = b / sq;
    }
    return { xs, ys };
  }, [B, n, seed]);

  const th = (theta * Math.PI) / 180;
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const varProj = ux * ux * s11 + 2 * ux * uy * s12 + uy * uy * s22;
  const sd = Math.sqrt(varProj);

  const projOf = (t: number) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const p = new Float64Array(R);
    for (let i = 0; i < R; i++) p[i] = c * Z.xs[i] + s * Z.ys[i];
    return p;
  };
  const ksOf = (t: number) => {
    const p = projOf(t).sort();
    const v = Math.cos(t) ** 2 * s11 + 2 * Math.cos(t) * Math.sin(t) * s12 + Math.sin(t) ** 2 * s22;
    const sdv = Math.sqrt(v);
    let d = 0;
    for (let i = 0; i < R; i++) {
      const F = Phi(p[i] / sdv);
      d = Math.max(d, Math.abs((i + 1) / R - F), Math.abs(i / R - F));
    }
    return d;
  };
  const proj = useMemo(() => projOf(th), [Z, th]); // eslint-disable-line react-hooks/exhaustive-deps
  const ksHere = useMemo(() => ksOf(th), [Z, th]); // eslint-disable-line react-hooks/exhaustive-deps
  const worst = useMemo(() => {
    let best = 0;
    let at = 0;
    for (let a = 0; a < 180; a += 5) {
      const d = ksOf((a * Math.PI) / 180);
      if (d > best) {
        best = d;
        at = a;
      }
    }
    return { best, at };
  }, [Z]); // eslint-disable-line react-hooks/exhaustive-deps
  const empVar = useMemo(() => {
    let m = 0;
    for (const v of proj) m += v;
    m /= R;
    let s = 0;
    for (const v of proj) s += (v - m) ** 2;
    return s / (R - 1);
  }, [proj]);

  /* ---------- panel A: nube ---------- */
  const lam = Math.sqrt(0.5 * (s11 + s22) + Math.sqrt(0.25 * (s11 - s22) ** 2 + s12 * s12));
  const Wd = 4 * lam;
  const hA = narrow ? 300 : 340;
  const inner = Math.min(wA - 40 - 10, hA - 14 - 32);
  const cx0 = 40 + (wA - 40 - 10 - inner) / 2;
  const mA = { l: cx0, r: wA - cx0 - inner, t: 14, b: hA - 14 - inner };
  const sxA = scaleOf(-Wd, Wd, cx0, cx0 + inner);
  const syA = scaleOf(-Wd, Wd, mA.t + inner, mA.t);
  const L11 = Math.sqrt(s11);
  const L21 = s12 / L11;
  const L22 = Math.sqrt(Math.max(s22 - L21 * L21, 0));
  const ell = (rad: number) => {
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (2 * Math.PI * i) / 120;
      const a = rad * Math.cos(t);
      const b = rad * Math.sin(t);
      px.push(L11 * a);
      py.push(L21 * a + L22 * b);
    }
    return { px, py };
  };
  const e1 = ell(1);
  const e2 = ell(2);

  /* ---------- panel B: histograma de la proyección ---------- */
  const hB = narrow ? 260 : 340;
  const mB = { l: 44, r: 10, t: 14, b: 36 };
  const Wb = 4 * sd;
  const bw = (2 * Wb) / NBIN;
  const hist = useMemo(() => {
    const c = new Float64Array(NBIN);
    for (const v of proj) if (v >= -Wb && v < Wb) c[Math.floor((v + Wb) / bw)]++;
    return Array.from(c, (k) => k / (R * bw));
  }, [proj, Wb, bw]);
  const gx = Array.from({ length: 160 }, (_, i) => -Wb + (2 * Wb * i) / 159);
  const gy = gx.map((x) => phi(x / sd) / sd);
  let yMax = 0;
  for (const v of hist) yMax = Math.max(yMax, v);
  for (const v of gy) yMax = Math.max(yMax, v);
  yMax *= 1.1;
  const sxB = scaleOf(-Wb, Wb, mB.l, wB - mB.r);
  const syB = scaleOf(0, yMax, hB - mB.b, mB.t);

  const reset = () => {
    setBk('exp');
    setLn(0.7);
    setTheta(35);
    setSeed(1);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Gira la dirección $\\vb{u}$: la proyección $\\vb{u}\\T\\vb{Z}$ es escalar y el TCL de una dimensión se aplica a cada una. Con $n$ pequeño, busca el ángulo que peor se parece a una campana.", "Rotate direction $\\vb{u}$: projection $\\vb{u}\\T\\vb{Z}$ is scalar, so the one-dimensional CLT applies to each direction. With small $n$, find the angle least like a bell curve.")}
      controls={
        <>
          <Select label={tr("Ley de $\\vb{X}_i$", "Law of $\\vb{X}_i$")} value={bk} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setBk(v)} />
          <Slider label="$n$" value={ln} min={0} max={2.4} step={0.02} onChange={setLn} format={() => String(n)} />
          <Slider label={tr("Dirección $\\theta$ de $\\vb{u}$", "Direction $\\theta$ of $\\vb{u}$")} value={theta} min={0} max={179} step={1} onChange={setTheta} format={(v) => `${v}°`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra tanda de ", "Another set of ")}{R}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\vb{u}\\T\\mat{\\Sigma}\\vb{u}$ (teórica)", "$\\vb{u}\\T\\mat{\\Sigma}\\vb{u}$ (theoretical)")} value={num(varProj, 3)} />
          <Readout label={tr("Varianza simulada de $\\vb{u}\\T\\vb{Z}$", "Simulated variance of $\\vb{u}\\T\\vb{Z}$")} value={num(empVar, 3)} />
          <Readout label={tr("$D$ de Kolmogorov en esta dirección", "Kolmogorov $D$ in this direction")} value={num(ksHere, 3)} emphasis />
          <Readout label={tr("Peor dirección (cada 5°)", "Worst direction (every 5°)")} value={(locale === 'en' ? `${num(worst.best, 3)} at ${worst.at}°` : `${num(worst.best, 3)} en ${worst.at}°`)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `${SHOWN} replicas of $\\vb{Z} = \\sqrt{n}(\\bar{\\vb{X}}_n - \\vb{\\mu})$ ($n = ${n}$) and ellipses of $\\mat{\\Sigma}$` : `${SHOWN} réplicas de $\\vb{Z} = \\sqrt{n}(\\bar{\\vb{X}}_n - \\vb{\\mu})$ ($n = ${n}$) y elipses de $\\mat{\\Sigma}$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-Wd, Wd, 6)} yTicks={linearTicks(-Wd, Wd, 6)} ariaLabel={tr("Nube de réplicas del vector y dirección de proyección", "Cloud of vector replicas and projection direction")}>
              {Array.from({ length: SHOWN }, (_, i) => (
                <circle key={i} cx={sxA(Z.xs[i])} cy={syA(Z.ys[i])} r={1.8} fill="var(--viz-1)" fillOpacity={0.4} />
              ))}
              <path d={linePath(e2.px, e2.py, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
              <path d={linePath(e1.px, e1.py, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={1.8} />
              <line x1={sxA(-ux * Wd)} y1={syA(-uy * Wd)} x2={sxA(ux * Wd)} y2={syA(uy * Wd)} stroke="var(--viz-7)" strokeWidth={2.2} />
              <circle cx={sxA(ux * Wd * 0.92)} cy={syA(uy * Wd * 0.92)} r={4.5} fill="var(--viz-7)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxA(ux * Wd * 0.92) + 8} y={syA(uy * Wd * 0.92) - 6} color="var(--viz-7)">
                u
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("réplicas de $\\vb{Z}$", "replicas of $\\vb{Z}$"), color: 'var(--viz-1)', kind: 'dot' },
                { label: tr("elipses $1\\sigma$ y $2\\sigma$ de $\\Normal(\\vb{0}, \\mat{\\Sigma})$", "$1\\sigma$ and $2\\sigma$ ellipses of $\\Normal(\\vb{0}, \\mat{\\Sigma})$"), color: 'var(--ink)', kind: 'line' },
                { label: tr("dirección $\\vb{u}$", "direction $\\vb{u}$"), color: 'var(--viz-7)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Projection $\\vb{u}\\T\\vb{Z}$ versus $\\Normal(0, \\vb{u}\\T\\mat{\\Sigma}\\vb{u})$, $\\theta = ${theta}°$` : `Proyección $\\vb{u}\\T\\vb{Z}$ frente a $\\Normal(0, \\vb{u}\\T\\mat{\\Sigma}\\vb{u})$, $\\theta = ${theta}°$`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-Wb, Wb, 6)} yTicks={linearTicks(0, yMax, 4)} xLabel="uᵀZ" yLabel={tr("densidad", "density")} ariaLabel={tr("Histograma de la proyección", "Projection histogram")}>
              {hist.map((d, i) => (
                <rect key={i} x={sxB(-Wb + i * bw)} y={syB(d)} width={Math.max(0.5, sxB(-Wb + (i + 1) * bw) - sxB(-Wb + i * bw) - 0.6)} height={Math.max(0, syB(0) - syB(d))} fill="var(--viz-7)" fillOpacity={0.4} />
              ))}
              <path d={linePath(gx, gy, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2.2} strokeDasharray="6 4" />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("histograma de la proyección", "projection histogram"), color: 'var(--viz-7)', kind: 'area' },
                { label: '$\\Normal(0, \\vb{u}\\T\\mat{\\Sigma}\\vb{u})$', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
