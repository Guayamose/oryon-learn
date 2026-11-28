import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, pctf, ivl, betaPdf, betaI, gammaPdf, gammaCdf, phi, Phi, quantileOf, equalTail, hpdCells, type Hpd } from './lib';

/*
  Interactivo 3 de m05-l21: HPD frente a colas iguales.
  Pregunta: ¿qué región del 95 % es la «mejor» resumen de un posterior, y qué le pasa cuando el posterior es asimétrico
  o bimodal, o cuando se reparametriza?
  El lector elige un posterior (gamma, beta o una mezcla bimodal), ajusta su forma y el nivel. La región HPD es el
  conjunto de nivel {θ : p(θ | x) ≥ c} cuya masa es el nivel (la línea horizontal fija c); el de colas iguales deja la
  misma masa a cada lado. El HPD es más corto, y si hay dos modos se parte en dos trozos. Con «reparametrizar» (log θ en
  la gamma, logit θ en la beta) se ve que el de colas iguales se transforma con la función y el HPD no: el HPD de φ no
  es la imagen del HPD de θ.
  Todo es exacto: funciones de distribución por beta/gamma/normal incompletas, HPD por celdas.
*/

const C_ET = 'var(--viz-1)';
const C_HPD = 'var(--viz-5)';

type Fam = 'gamma' | 'beta' | 'mix';

interface Law {
  pdf: (x: number) => number;
  cdf: (x: number) => number;
  lo: number;
  hi: number;
  /** transformación monótona opcional y su inversa, con derivada de la inversa */
  g?: (t: number) => number;
  gi?: (u: number) => number;
  dgi?: (u: number) => number;
  gName?: string;
}

function makeLaw(fam: Fam, p1: number, p2: number, p3: number, p4: number): Law {
  if (fam === 'gamma') {
    const cdf = (x: number) => gammaCdf(x, p1, 1);
    const hi = quantileOf(cdf, 0, 200, 1 - 1e-5);
    return { pdf: (x) => gammaPdf(x, p1, 1), cdf, lo: 0, hi, g: Math.log, gi: Math.exp, dgi: Math.exp, gName: 'log θ' };
  }
  if (fam === 'beta') {
    const cdf = (x: number) => betaI(x, p2, p3);
    return {
      pdf: (x) => betaPdf(x, p2, p3),
      cdf,
      lo: 0,
      hi: 1,
      g: (t) => Math.log(t / (1 - t)),
      gi: (u) => 1 / (1 + Math.exp(-u)),
      dgi: (u) => {
        const s = 1 / (1 + Math.exp(-u));
        return s * (1 - s);
      },
      gName: 'logit θ',
    };
  }
  // mezcla de dos normales unitarias separadas p4, con peso p1 en la izquierda
  const wL = p1;
  const d = p4;
  return {
    pdf: (x) => wL * phi(x + d / 2) + (1 - wL) * phi(x - d / 2),
    cdf: (x) => wL * Phi(x + d / 2) + (1 - wL) * Phi(x - d / 2),
    lo: -d / 2 - 5,
    hi: d / 2 + 5,
  };
}

/**
 * Afina un HPD de un solo trozo con los dos extremos interiores: resuelve p(a) = p(b) con F(b) − F(a) = nivel por
 * bisección cerca de la solución por celdas, de modo que los extremos salen exactos y no con el error de una celda.
 */
function refineUnimodal(hpd: Hpd, law: { pdf: (x: number) => number; cdf: (x: number) => number; lo: number; hi: number }, level: number): Hpd {
  if (hpd.parts.length !== 1) return hpd;
  const [a0, b0] = hpd.parts[0];
  const tol = 1e-6 * (law.hi - law.lo);
  if (a0 <= law.lo + tol || b0 >= law.hi - tol) return hpd;
  const total = law.cdf(law.hi) - law.cdf(law.lo);
  const need = level * total;
  const bOf = (a: number) => quantileOf(law.cdf, a, law.hi, Math.min(law.cdf(a) + need, law.cdf(law.hi)));
  const g = (a: number) => law.pdf(a) - law.pdf(bOf(a));
  const step = 4 * ((law.hi - law.lo) / 10000);
  let lo = Math.max(law.lo, a0 - step);
  let hi = Math.min(a0 + step, b0);
  if (!(g(lo) < 0 && g(hi) > 0)) return hpd;
  for (let i = 0; i < 50; i++) {
    const mid = 0.5 * (lo + hi);
    if (g(mid) < 0) lo = mid;
    else hi = mid;
  }
  const a = 0.5 * (lo + hi);
  const b = bOf(a);
  return { parts: [[a, b]], length: b - a };
}

const DEFAULTS = { fam: 'gamma' as Fam, k: 3, a: 1.5, b: 12, wL: 0.5, d: 4.4, level: 0.9 };

export default function HpdVsEqualTail({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [fam, setFam] = useState<Fam>(DEFAULTS.fam);
  const [k, setK] = useState(DEFAULTS.k);
  const [a, setA] = useState(DEFAULTS.a);
  const [b, setB] = useState(DEFAULTS.b);
  const [wL, setWL] = useState(DEFAULTS.wL);
  const [d, setD] = useState(DEFAULTS.d);
  const [level, setLevel] = useState(DEFAULTS.level);
  const [reparam, setReparam] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const law = useMemo(() => makeLaw(fam, fam === 'mix' ? wL : k, a, b, d), [fam, k, a, b, wL, d]);
  const canRepar = !!law.g;
  const inPhi = reparam && canRepar;

  // espacio de trabajo: θ o φ = g(θ)
  const work = useMemo(() => {
    if (!inPhi || !law.g || !law.gi || !law.dgi) return { pdf: law.pdf, cdf: law.cdf, lo: law.lo, hi: law.hi };
    const gi = law.gi;
    const dgi = law.dgi;
    const qa = quantileOf(law.cdf, law.lo, law.hi, 1e-4);
    const qb = quantileOf(law.cdf, law.lo, law.hi, 1 - 1e-4);
    return { pdf: (u: number) => law.pdf(gi(u)) * dgi(u), cdf: (u: number) => law.cdf(gi(u)), lo: law.g(qa) - 0.4, hi: law.g(qb) + 0.4 };
  }, [law, inPhi]);

  const res = useMemo(() => {
    const et = equalTail(work.cdf, work.lo, work.hi, level);
    const hpd = refineUnimodal(hpdCells(work.cdf, work.lo, work.hi, level, 10000), work, level);
    // en el espacio φ, comparación con la imagen del HPD de θ
    let image: [number, number][] | null = null;
    let hpdTheta: [number, number][] | null = null;
    if (inPhi && law.g) {
      const h = refineUnimodal(hpdCells(law.cdf, law.lo, law.hi, level, 10000), law, level);
      const g = law.g;
      const img = (x: number, left: boolean) => (left && x <= law.lo + 1e-9 ? work.lo : !left && fam === 'beta' && x >= law.hi - 1e-9 ? work.hi : g(x));
      hpdTheta = h.parts;
      image = h.parts.map(([x0, x1]) => [img(x0, true), img(x1, false)] as [number, number]);
    }
    const mass = hpd.parts.reduce((s, [x0, x1]) => s + work.cdf(x1) - work.cdf(x0), 0);
    return { et, hpd, mass, image, hpdTheta };
  }, [work, level, inPhi, law, fam]);

  // geometría de la densidad
  const K = 400;
  const xs = useMemo(() => Array.from({ length: K + 1 }, (_, i) => work.lo + ((work.hi - work.lo) * (i + 0.5)) / (K + 1)), [work]);
  const ys = useMemo(() => xs.map(work.pdf), [xs, work]);
  const finite = ys.filter(Number.isFinite);
  const ymax = Math.min(Math.max(...finite), 8) * 1.1;
  const h1 = w < 420 ? 240 : 270;
  const m1 = { l: 40, r: 14, t: 14, b: 34 };
  const sx = scaleOf(work.lo, work.hi, m1.l, w - m1.r);
  const sy = scaleOf(0, ymax, h1 - m1.b, m1.t);
  const xt = linearTicks(work.lo, work.hi, w < 420 ? 4 : 6);
  const yt = linearTicks(0, ymax, 4).map((t) => ({ ...t, label: f2(t.v, t.v < 1 ? 2 : 1) }));

  // umbral c del HPD: densidad en los extremos interiores de la región
  const thr = useMemo(() => {
    const edges: number[] = [];
    for (const [x0, x1] of res.hpd.parts) {
      for (const e of [x0, x1]) if (e > work.lo + 1e-6 * (work.hi - work.lo) && e < work.hi - 1e-6 * (work.hi - work.lo)) edges.push(work.pdf(e));
    }
    return edges.length ? edges.reduce((s, v) => s + v, 0) / edges.length : NaN;
  }, [res, work]);

  // panel de intervalos
  const h2 = inPhi ? 104 : 78;
  const m2 = { l: 40, r: 14, t: 6, b: 4 };
  const sx2 = scaleOf(work.lo, work.hi, m2.l, w - m2.r);
  const rowY = (i: number) => m2.t + 14 + i * 24;

  const lenEt = res.et[1] - res.et[0];
  const lenHpd = res.hpd.length;
  const shorter = 1 - lenHpd / lenEt;
  const split = res.hpd.parts.length > 1;
  const sym = Math.abs(shorter) < 0.005;

  const reset = () => {
    setFam(DEFAULTS.fam);
    setK(DEFAULTS.k);
    setA(DEFAULTS.a);
    setB(DEFAULTS.b);
    setWL(DEFAULTS.wL);
    setD(DEFAULTS.d);
    setLevel(DEFAULTS.level);
    setReparam(false);
  };

  const status = split
    ? { tone: 'warn' as const, text: `Posterior con dos modos: el HPD se parte en ${res.hpd.parts.length} trozos (longitud total ${f2(lenHpd, 2)}) y el de colas iguales, ${f2(lenEt, 2)}, incluye la zona intermedia, de densidad baja.` }
    : sym
      ? { tone: 'info' as const, text: 'Posterior casi simétrico y unimodal: el HPD y el de colas iguales coinciden.' }
      : { tone: 'good' as const, text: `El HPD es un ${pctf(shorter, 0)} más corto que el de colas iguales con la misma probabilidad (${pctf(level, 0)}): toma los puntos de mayor densidad.` };
  const statusEn = split
    ? `A posterior with two modes: the HPD splits into ${res.hpd.parts.length} pieces (total length ${f2(lenHpd, 2)}), while the equal-tailed interval, ${f2(lenEt, 2)} long, includes the low-density area between them.`
    : sym ? 'The posterior is nearly symmetric and unimodal: the HPD and equal-tailed intervals coincide.'
      : `The HPD is ${pctf(shorter, 0)} shorter than the equal-tailed interval at the same probability (${pctf(level, 0)}): it takes the points of highest density.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Lower the gamma shape to 1 (an exponential): the HPD reaches 0. Switch to the mixture and separate the modes: the HPD splits. Enable reparameterization for gamma or beta and compare the dotted bar (image of the HPD for $\\theta$) with the solid one.' : 'Baja la forma de la gamma a 1 (una exponencial): el HPD llega hasta 0. Pasa a la mezcla y separa los modos: el HPD se parte. Activa «reparametrizar» con la gamma o la beta y compara la barra punteada (imagen del HPD de $\\theta$) con la sólida.'}
      controls={
        <>
          <Segmented<Fam> label="Posterior" value={fam} options={[{ value: 'gamma', label: 'Gamma' }, { value: 'beta', label: 'Beta' }, { value: 'mix', label: en ? 'Bimodal mixture' : 'Mezcla bimodal' }]} onChange={(v) => { setFam(v); if (v === 'mix') setReparam(false); }} />
          {fam === 'gamma' && <Slider label={en ? 'Shape $k$ (rate 1)' : 'Forma $k$ (tasa 1)'} value={k} min={0.6} max={15} step={0.1} onChange={setK} format={(v) => f2(v, 1)} />}
          {fam === 'beta' && (
            <>
              <Slider label={en ? 'Parameter $a$' : 'Parámetro $a$'} value={a} min={0.3} max={30} step={0.1} onChange={setA} format={(v) => f2(v, 1)} />
              <Slider label={en ? 'Parameter $b$' : 'Parámetro $b$'} value={b} min={0.3} max={30} step={0.1} onChange={setB} format={(v) => f2(v, 1)} />
            </>
          )}
          {fam === 'mix' && (
            <>
              <Slider label={en ? 'Separation of modes' : 'Separación de los modos'} value={d} min={0} max={8} step={0.1} onChange={setD} format={(v) => f2(v, 1)} />
              <Slider label={en ? 'Weight of the left mode' : 'Peso del modo izquierdo'} value={wL} min={0.1} max={0.9} step={0.05} onChange={setWL} format={(v) => f2(v, 2)} />
            </>
          )}
          <Slider label={en ? 'Level $1-\\alpha$' : 'Nivel $1-\\alpha$'} value={level} min={0.5} max={0.99} step={0.01} onChange={setLevel} format={(v) => pctf(v, 0)} />
          <Toggle label={canRepar ? (en ? `Reparameterize: show the density of ${law.gName}` : `Reparametrizar: ver la densidad de ${law.gName}`) : (en ? 'Reparameterize (gamma and beta only)' : 'Reparametrizar (solo gamma y beta)')} checked={inPhi} onChange={setReparam} disabled={!canRepar} />
        </>
      }
      readouts={
        <>
          <ReadRow label={`${en ? 'Equal tails' : 'Colas iguales'} ${pctf(level, 0)}${inPhi ? ` ${en ? 'in' : 'en'} ${law.gName}` : ''}`} value={`${ivl(res.et[0], res.et[1])} · ${en ? 'length' : 'longitud'} ${f2(lenEt, 3)}`} color={C_ET} />
          <ReadRow label={`HPD ${pctf(level, 0)}${inPhi ? ` ${en ? 'in' : 'en'} ${law.gName}` : ''}`} value={`${res.hpd.parts.map(([x0, x1]) => ivl(x0, x1)).join(' ∪ ')} · ${en ? 'length' : 'longitud'} ${f2(lenHpd, 3)}`} color={C_HPD} emphasis />
          <ReadRow label={en ? 'HPD mass · density at threshold $c$' : 'Masa del HPD · densidad en el umbral $c$'} value={`${pctf(res.mass, 1)} · ${Number.isFinite(thr) ? f2(thr, 3) : en ? 'boundary' : 'borde'}`} />
          {inPhi && res.hpdTheta && (
            <ReadRow label={en ? 'HPD of $\\theta$ (original scale)' : 'HPD de $\\theta$ (en la escala original)'} value={res.hpdTheta.map(([x0, x1]) => ivl(x0, x1)).join(' ∪ ')} />
          )}
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={inPhi ? (en ? `Posterior density of $\\varphi$ = ${law.gName}: the region with density above $c$ is the HPD` : `Densidad posterior de $\\varphi$ = ${law.gName}: la región con densidad por encima de $c$ es el HPD`) : (en ? 'Posterior density: the region with density above $c$ is the HPD' : 'Densidad posterior: la región con densidad por encima de $c$ es el HPD')} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h1}
          m={m1}
          sx={sx}
          sy={sy}
          xTicks={xt}
          yTicks={yt}
          xLabel={inPhi ? 'φ' : 'θ'}
          ariaLabel={en ? 'Posterior density with the HPD threshold line and both intervals' : 'Densidad posterior con la línea de umbral del HPD y los dos intervalos'}
          overlay={Number.isFinite(thr) && thr <= ymax ? <SvgText x={w - m1.r - 2} y={sy(thr) - 5} anchor="end" color={C_HPD}>{`c = ${f2(thr, 3)}`}</SvgText> : null}
        >
          {res.hpd.parts.map(([x0, x1], i) => {
            const sel = xs.filter((x) => x >= x0 && x <= x1);
            const seg = [x0, ...sel, x1];
            return <path key={i} d={areaPath(seg, seg.map(work.pdf).map((v) => Math.min(v, ymax * 1.2)), 0, sx, sy)} fill={C_HPD} opacity={0.2} />;
          })}
          {res.et.map((e, i) => (
            <line key={i} x1={sx(e)} x2={sx(e)} y1={sy(0)} y2={sy(Math.min(work.pdf(e), ymax * 1.2))} stroke={C_ET} strokeWidth={1.6} strokeDasharray="3 3" />
          ))}
          <path d={linePath(xs, ys, sx, sy)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
          {Number.isFinite(thr) && <line x1={m1.l} x2={w - m1.r} y1={sy(thr)} y2={sy(thr)} stroke={C_HPD} strokeWidth={1.4} />}
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? `The ${pctf(level, 0)} regions on the same axis` : `Las regiones al ${pctf(level, 0)} sobre el mismo eje`} />
      </div>
      <svg viewBox={`0 0 ${w} ${h2}`} width={w} height={h2} role="img" aria-label={en ? 'Equal-tailed interval and HPD region' : 'Intervalo de colas iguales y región HPD'} style={{ display: 'block', maxWidth: '100%' }}>
        <line x1={sx2(res.et[0])} x2={sx2(res.et[1])} y1={rowY(0)} y2={rowY(0)} stroke={C_ET} strokeWidth={8} strokeLinecap="round" />
        {res.hpd.parts.map(([x0, x1], i) => (
          <line key={i} x1={sx2(x0)} x2={sx2(x1)} y1={rowY(1)} y2={rowY(1)} stroke={C_HPD} strokeWidth={8} strokeLinecap="round" />
        ))}
        {inPhi && res.image && res.image.map(([x0, x1], i) => (
          <line key={i} x1={sx2(x0)} x2={sx2(x1)} y1={rowY(2)} y2={rowY(2)} stroke={C_HPD} strokeWidth={8} strokeLinecap="round" strokeDasharray="1 11" opacity={0.9} />
        ))}
        <SvgText x={m2.l + 2} y={rowY(0) - 6} color={C_ET} size={10.5}>{en ? 'equal tails' : 'colas iguales'}</SvgText>
        <SvgText x={m2.l + 2} y={rowY(1) - 6} color={C_HPD} size={10.5}>HPD</SvgText>
        {inPhi && <SvgText x={m2.l + 2} y={rowY(2) - 6} color={C_HPD} size={10.5}>{en ? 'image of θ HPD' : 'imagen del HPD de θ'}</SvgText>}
      </svg>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'equal tails' : 'colas iguales', color: C_ET, kind: 'dash' },
            { label: en ? 'HPD (line at $c$)' : 'HPD (nivel de la línea $c$)', color: C_HPD, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
