import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, LineChart, useNarrow, rng, num } from '@/widgets/kit';
import { randsvd, gaussVec, matvec, norm, luLow, luSolve, gmres, roundTo, unitRoundoff, fmtMax, sci, median, pow10, FORMATS, type Fmt, type Mat, useMounted } from './lib';

/*
  Interactivo 4 de m09-l26: la escalera de precisiones.
  Pregunta: ¿cuándo converge el refinamiento iterativo con una factorización en FP16, BF16 o FP32, y qué cambia GMRES-IR?
  Modelo explícito: A = U diag(s) Vᵀ de 60 × 60 con valores singulares logarítmicos de 1 a 1/κ (semilla fija),
  x gaussiano y b = Ax en FP64. La LU con pivoteo parcial se hace con cada operación redondeada al formato
  elegido (simulación exacta del redondeo, con subnormales y desbordamiento). LU-IR: residuo y suma en FP64,
  correcciones con las sustituciones en el formato bajo (el residuo se escala por su norma infinito, como
  proponen Carson y Higham). GMRES-IR: GMRES en FP64 sobre U⁻¹L⁻¹A d = U⁻¹L⁻¹r, con los factores de precisión baja.
  A la derecha, el error tras 10 pasos de LU-IR frente a κ para los tres formatos, calculado aquí mismo.
*/

const N = 60;
const STEPS = 10;
const C_LU = 'var(--viz-2)';
const C_GM = 'var(--viz-1)';
const C_FMT: Record<Exclude<Fmt, 'fp64'>, string> = { fp16: 'var(--viz-2)', bf16: 'var(--viz-8)', fp32: 'var(--viz-3)' };

function problem(kexp: number) {
  const r = rng(17);
  const A = randsvd(N, N, 10 ** kexp, r);
  const x = gaussVec(N, r);
  return { A, x, b: matvec(A, x) };
}

const errOf = (y: Float64Array, x: Float64Array) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (y[i] - x[i]) ** 2;
  const e = Math.sqrt(s) / norm(x);
  return Number.isFinite(e) ? e : Infinity;
};

function refine(A: Mat, b: Float64Array, x: Float64Array, f: Fmt, scaleExp: number, scaleFix: boolean, withGmres = true) {
  // A almacenada con un factor 10^scaleExp (y b igual: la solución no cambia)
  const sA = 10 ** scaleExp;
  const As: Mat = { m: N, n: N, a: A.a.map((v) => v * sA) };
  const bs = b.map((v) => v * sA);
  let mu = 1;
  if (scaleFix) {
    let amax = 0;
    for (const v of As.a) amax = Math.max(amax, Math.abs(v));
    mu = (0.1 * fmtMax(f)) / amax; // θ = 0.1 como en Higham, Pranesh y Zounon (2019)
  }
  const F = luLow({ m: N, n: N, a: As.a.map((v) => v * mu) }, f);
  // corrección d con (μA) d' = r  ⇒  d = μ d'
  const corrLow = (r: Float64Array) => {
    const th = r.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    if (!(th > 0)) return new Float64Array(N);
    const d = luSolve(F, r.map((v) => v / th), f);
    return d.map((v) => v * th * mu);
  };
  const prec = (v: Float64Array) => luSolve(F, v).map((t) => t * mu);
  const res = (y: Float64Array) => {
    const Ay = matvec(As, y);
    return bs.map((v, i) => v - Ay[i]);
  };
  // LU-IR
  let xl = corrLow(bs);
  const lu: number[] = [errOf(xl, x)];
  for (let k = 0; k < STEPS; k++) {
    const d = corrLow(res(xl));
    xl = xl.map((v, i) => v + d[i]);
    lu.push(errOf(xl, x));
  }
  // GMRES-IR
  let xg = prec(bs);
  const gm: number[] = [errOf(xg, x)];
  const its: number[] = [];
  for (let k = 0; k < (withGmres ? 5 : 0); k++) {
    const r = res(xg);
    if (!r.every(Number.isFinite)) break;
    const { x: d, its: it } = gmres((v) => prec(matvec(As, v)), prec(r), 1e-12, N);
    its.push(it);
    xg = xg.map((v, i) => v + d[i]);
    gm.push(errOf(xg, x));
    if (gm[gm.length - 1] < 1e-14) break;
  }
  let amax = 0;
  for (const v of As.a) amax = Math.max(amax, Math.abs(v * mu));
  return { lu, gm, its, finite: F.finite, amax, underflow: As.a.some((v) => v !== 0 && roundTo(v * mu, f) === 0) };
}

function PrecisionLadderInner() {
  const [fmt, setFmt] = useState<Exclude<Fmt, 'fp64'>>('fp16');
  const [kexp, setKexp] = useState(3);
  const [scaleExp, setScaleExp] = useState(0);
  const [scaleFix, setScaleFix] = useState(false);
  const narrow = useNarrow();
  const P = useMemo(() => problem(kexp), [kexp]);
  const out = useMemo(() => refine(P.A, P.b, P.x, fmt, scaleExp, scaleFix), [P, fmt, scaleExp, scaleFix]);
  const uf = unitRoundoff(fmt);
  const ku = 10 ** kexp * uf;
  const limit = Math.max(10 ** kexp * 2 ** -53, 2 ** -53);

  // mapa: error tras 10 pasos de LU-IR frente a κ, para los tres formatos (sin escalado)
  const map = useMemo(() => {
    const grid = Array.from({ length: 21 }, (_, i) => i * 0.5);
    const probs = grid.map((ke) => problem(ke));
    const series = (['fp16', 'bf16', 'fp32'] as const).map((f) => ({
      f,
      points: grid.map((ke, gi) => {
        const p = probs[gi];
        const o = refine(p.A, p.b, p.x, f, 0, false, false);
        const e = o.lu[o.lu.length - 1];
        return [10 ** ke, Math.min(Math.max(Number.isFinite(e) ? e : 1e3, 1e-16), 1e3)] as [number, number];
      }),
    }));
    return series;
  }, []);

  const tail = out.lu.slice(1, 6).filter((e) => Number.isFinite(e) && e > 0);
  const ratios = tail.slice(1).map((e, i) => e / tail[i]);
  const rho = ratios.length ? median(ratios) : NaN;
  const luFinal = out.lu[out.lu.length - 1];
  const gmFinal = out.gm[out.gm.length - 1];
  const verdict = !out.finite
    ? { tone: 'warn' as const, text: `La factorización en ${FORMATS[fmt].label} ha desbordado: hay entradas infinitas o NaN en los factores. Activa el escalado.` }
    : out.underflow && scaleExp < -3
      ? { tone: 'warn' as const, text: `Hay entradas de $\\mat{A}$ que se redondean a 0 en ${FORMATS[fmt].label} (subdesbordamiento). Escalar las lleva al centro del rango.` }
      : luFinal < 10 * limit
        ? { tone: 'good' as const, text: `LU-IR converge a la precisión de FP64: $\\kappa u_f$ vale ${sci(ku)}${ku < 1 ? ', menor que 1' : ', algo mayor que 1, pero la cota es de peor caso'}.` }
        : gmFinal < 10 * limit
          ? { tone: 'info' as const, text: `LU-IR no llega ($\\kappa u_f$ vale ${sci(ku)}), pero GMRES-IR sí, con ${out.its.join(', ')} iteraciones de GMRES por paso (de ${N} posibles).` }
          : { tone: 'warn' as const, text: 'Ni LU-IR ni GMRES-IR llegan: con estos factores el problema precondicionado sigue mal condicionado.' };

  const clampE = (e: number) => Math.min(Math.max(Number.isFinite(e) ? e : 1e3, 1e-17), 1e3);

  return (
    <Widget
      onReset={() => {
        setFmt('fp16');
        setKexp(3);
        setScaleExp(0);
        setScaleFix(false);
      }}
      hint="Sube $\kappa(\mat{A})$ hasta que $\kappa u_f$ pase de 1 y mira qué curva se rompe. Después, en FP16, multiplica $\mat{A}$ por $10^6$ o por $10^{-7}$ y activa el escalado."
      controls={
        <>
          <Segmented label="Formato de la factorización" value={fmt} options={[{ value: 'fp16', label: 'FP16' }, { value: 'bf16', label: 'BF16' }, { value: 'fp32', label: 'FP32' }]} onChange={setFmt} />
          <Slider label="$\kappa(\mat{A})$" value={kexp} min={0} max={10} step={0.25} onChange={setKexp} format={(v) => `10^${Number.isInteger(v) ? v : num(v, 2)}`} />
          <Slider label="Escala: $\mat{A}$ multiplicada por" value={scaleExp} min={-8} max={8} step={1} onChange={setScaleExp} format={(v) => `10^${v}`} />
          <Toggle label="Escalar antes de redondear ($\theta = 0.1$)" checked={scaleFix} onChange={setScaleFix} />
        </>
      }
      readouts={
        <>
          <Readout label="$u_f$ del formato" value={sci(uf)} />
          <Readout label="$\kappa(\mat{A})\,u_f$" value={sci(ku)} emphasis color={ku < 1 ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label="Contracción observada de LU-IR por paso" value={Number.isFinite(rho) ? num(rho, 3) : 'no aplica'} />
          <Readout label="Error final: LU-IR / GMRES-IR" value={`${sci(luFinal)} / ${sci(gmFinal)}`} />
          <Readout label={`Iteraciones de GMRES por paso (de $n = ${N}$)`} value={out.its.length ? out.its.join(', ') : 'no aplica'} />
          <Readout label={`Mayor $|a_{ij}|$ almacenada, máximo de ${FORMATS[fmt].label}`} value={`${sci(out.amax)}, ${sci(fmtMax(fmt))}`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 240 : 300}
            series={[
              { name: `LU-IR, factores ${FORMATS[fmt].label}`, points: out.lu.map((e, k) => [k, clampE(e)] as [number, number]), color: C_LU },
              { name: 'GMRES-IR', points: out.gm.map((e, k) => [k, clampE(e)] as [number, number]), color: C_GM },
              { name: 'κ u₆₄ (límite de FP64)', points: [[0, limit], [STEPS, limit]], color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 'paso de refinamiento', domain: [0, STEPS] }}
            y={{ label: '‖x̂ − x‖ / ‖x‖', log: true, format: pow10, domain: [1e-17, 1e3] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 240 : 300}
            marker={10 ** kexp}
            series={map.map((s) => ({ name: `LU-IR ${FORMATS[s.f].label}`, points: s.points, color: C_FMT[s.f] }))}
            x={{ label: 'κ(A)', log: true, format: pow10, domain: [1, 1e10] }}
            y={{ label: 'error tras 10 pasos', log: true, format: pow10, domain: [1e-16, 1e3] }}
          />
        </div>
      </div>
    </Widget>
  );
}

export default function PrecisionLadder() {
  const mounted = useMounted();
  return mounted ? <PrecisionLadderInner /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}
