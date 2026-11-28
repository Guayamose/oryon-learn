import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow } from '@/widgets/kit';
import { num, px, ticksBetween } from './lib';

/*
  Interactivo 5 de m07-l06: «Cuando el modelo no alcanza: KL directa frente a inversa».
  Pregunta: si la familia del modelo no contiene a p, ¿qué q elige la máxima verosimilitud (entropía cruzada) y cuál la KL inversa?
  p es una mezcla de dos gaussianas; q es una gaussiana (μ, σ) discretizada en 241 casillas. El ajuste por entropía cruzada
  (KL directa D(p‖q)) cubre los dos modos con una campana ancha centrada entre ellos (iguala media y varianza); el de la KL
  inversa D(q‖p) se queda con un solo modo. El usuario mueve (μ, σ) a mano y ve las dos divergencias.
*/

const NB = 241;
const XMIN = -6;
const XMAX = 6;
const DX = (XMAX - XMIN) / (NB - 1);
const xs = Array.from({ length: NB }, (_, i) => XMIN + i * DX);
const SD = 0.7;

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_FWD = 'var(--viz-3)';
const C_REV = 'var(--viz-5)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const title = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.1rem 0 0.1rem 0.25rem' } as const;

const gauss = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

function normalizeArr(v: number[]): number[] {
  const s = v.reduce((a, b) => a + b, 0);
  return v.map((x) => x / s);
}
function makeP(a: number, wl: number): number[] {
  return normalizeArr(xs.map((x) => wl * gauss(x, -a, SD) + (1 - wl) * gauss(x, a, SD)));
}
function makeQ(mu: number, sg: number): number[] {
  return normalizeArr(xs.map((x) => gauss(x, mu, sg)));
}
const L = (v: number) => Math.log(Math.max(v, 1e-300));
function klDisc(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < NB; i++) if (p[i] > 1e-300) s += p[i] * (L(p[i]) - L(q[i]));
  return s;
}

export default function ForwardReverseFit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(2);
  const [wl, setWl] = useState(0.5);
  const [mu, setMu] = useState(-2);
  const [sg, setSg] = useState(0.7);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const p = useMemo(() => makeP(a, wl), [a, wl]);
  // ajuste por entropía cruzada: igualar media y varianza de p (forma cerrada para la familia gaussiana)
  const fwd = useMemo(() => {
    let m = 0;
    for (let i = 0; i < NB; i++) m += p[i] * xs[i];
    let v = 0;
    for (let i = 0; i < NB; i++) v += p[i] * (xs[i] - m) ** 2;
    return { mu: m, sg: Math.sqrt(v) };
  }, [p]);
  // ajuste por KL inversa: búsqueda en rejilla
  const rev = useMemo(() => {
    let best = { mu: 0, sg: 1, d: Infinity };
    for (let m = -4; m <= 4.0001; m += 0.1) {
      for (let s = 0.3; s <= 3.5001; s += 0.1) {
        const q = makeQ(m, s);
        const d = klDisc(q, p);
        if (d < best.d) best = { mu: m, sg: s, d };
      }
    }
    return best;
  }, [p]);

  const q = useMemo(() => makeQ(mu, sg), [mu, sg]);
  const qF = useMemo(() => makeQ(fwd.mu, fwd.sg), [fwd]);
  const qR = useMemo(() => makeQ(rev.mu, rev.sg), [rev]);
  const dUser = { f: klDisc(p, q), r: klDisc(q, p) };
  const dF = { f: klDisc(p, qF), r: klDisc(qF, p) };
  const dR = { f: klDisc(p, qR), r: klDisc(qR, p) };

  // ---------- geometría ----------
  const H = narrow ? 240 : 340;
  const m = { l: 36, r: 12, t: 12, b: 28 };
  const ymax = Math.max(0.1, ...p.map((v) => v / DX), ...q.map((v) => v / DX), ...qR.map((v) => v / DX)) * 1.08;
  const X = (x: number) => m.l + ((x - XMIN) / (XMAX - XMIN)) * (w - m.l - m.r);
  const Y = (d: number) => m.t + (1 - d / ymax) * (H - m.t - m.b);
  const line = (arr: number[]) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${px(X(xs[i]))},${px(Y(v / DX))}`).join('');
  const area = `${line(p)}L${px(X(XMAX))},${px(Y(0))}L${px(X(XMIN))},${px(Y(0))}Z`;
  const yt = ticksBetween(0, ymax, ymax > 0.8 ? 0.4 : 0.2);

  const fit = () => {
    setMu(Math.round(fwd.mu * 10) / 10);
    setSg(Math.round(fwd.sg * 10) / 10);
  };
  const fitRev = () => {
    setMu(Math.round(rev.mu * 10) / 10);
    setSg(Math.round(rev.sg * 10) / 10);
  };

  const note = (() => {
    if (Math.abs(mu - fwd.mu) < 0.15 && Math.abs(sg - fwd.sg) < 0.15)
      return { tone: 'info' as const, text: en ? `Your $q$ is the maximum-likelihood fit: mean ${num(fwd.mu, 2)} and deviation ${num(fwd.sg, 2)}, matching $p$. It covers both modes and places mass in the valley where $p$ has little (hence large $\\KL(q\\,\\|\\,p)$: ${num(dUser.r, 2)}).` : `Tu $q$ es el ajuste de máxima verosimilitud: media ${num(fwd.mu, 2)} y desviación ${num(fwd.sg, 2)}, las de $p$. Cubre los dos modos y reparte masa en el valle donde $p$ casi no tiene (por eso $\\KL(q\\,\\|\\,p)$ es grande: ${num(dUser.r, 2)}).` };
    if (Math.abs(Math.abs(mu) - Math.abs(rev.mu)) < 0.25 && Math.abs(sg - rev.sg) < 0.25)
      return { tone: 'info' as const, text: en ? `Your $q$ covers one mode: $\\KL(q\\,\\|\\,p) = ${num(dUser.r, 2)}$ is low, but $\\KL(p\\,\\|\\,q) = ${num(dUser.f, 2)}$ is high because the other mode is uncovered. Cross-entropy would not choose this.` : `Tu $q$ se ha quedado con un solo modo: $\\KL(q\\,\\|\\,p) = ${num(dUser.r, 2)}$ es baja, pero $\\KL(p\\,\\|\\,q) = ${num(dUser.f, 2)}$ es alta, porque el otro modo queda sin cubrir. La entropía cruzada nunca elegiría esto.` };
    return { tone: 'info' as const, text: en ? 'Move $q$ manually. Notice which divergence rises when $q$ misses a mode and which rises when $q$ spreads across the valley.' : 'Mueve $q$ a mano. Fíjate en cuál de las dos divergencias se dispara cuando $q$ deja un modo sin cubrir y cuál cuando $q$ se ensancha sobre el valle.' };
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setA(2);
        setWl(0.5);
        setMu(-2);
        setSg(0.7);
      }}
      hint={en ? 'Data $p$ have two modes; model $q$ can only be one bell. Request the cross-entropy and reverse-KL fits and compare them.' : 'Los datos $p$ tienen dos modos; el modelo $q$ solo puede ser una campana. Pide el ajuste por entropía cruzada y el de KL inversa, y compara.'}
      controls={
        <>
          <Slider label={en ? 'Mode separation $a$' : 'Separación de los modos $a$'} value={a} min={0.5} max={3} step={0.1} onChange={setA} format={(v) => `±${num(v, 1)}`} color={C_P} />
          <Slider label={en ? 'Left mode weight' : 'Peso del modo izquierdo'} value={wl} min={0.1} max={0.9} step={0.05} onChange={setWl} color={C_P} />
          <Slider label={en ? 'Mean of $q$, $\\mu$' : 'Media de $q$, $\\mu$'} value={mu} min={-4} max={4} step={0.1} onChange={setMu} color={C_Q} format={(v) => num(v, 1)} />
          <Slider label={en ? 'Deviation of $q$, $\\sigma$' : 'Desviación de $q$, $\\sigma$'} value={sg} min={0.3} max={3.5} step={0.1} onChange={setSg} color={C_Q} format={(v) => num(v, 1)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={fit}>
              {en ? 'Fit by cross-entropy' : 'Ajustar por entropía cruzada'}
            </Button>
            <Button onClick={fitRev}>{en ? 'Fit by reverse KL' : 'Ajustar por KL inversa'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Your $q$: $\\KL(p\\,\\|\\,q)$' : 'Tu $q$: $\\KL(p\\,\\|\\,q)$'} value={`${num(dUser.f, 3)} nats`} emphasis />
          <Readout label={en ? 'Your $q$: $\\KL(q\\,\\|\\,p)$' : 'Tu $q$: $\\KL(q\\,\\|\\,p)$'} value={`${num(dUser.r, 3)} nats`} />
          <Readout label={en ? 'Maximum-likelihood fit $(\\mu, \\sigma)$' : 'Ajuste de máx. verosimilitud $(\\mu, \\sigma)$'} value={`(${num(fwd.mu, 2)}, ${num(fwd.sg, 2)})`} color={C_FWD} />
          <Readout label={en ? 'ML: $\\KL(p\\,\\|\\,q)$ / $\\KL(q\\,\\|\\,p)$' : 'MV: $\\KL(p\\,\\|\\,q)$ / $\\KL(q\\,\\|\\,p)$'} value={`${num(dF.f, 3)} / ${num(dF.r, 3)}`} color={C_FWD} />
          <Readout label={en ? 'Reverse KL fit $(\\mu, \\sigma)$' : 'Ajuste de KL inversa $(\\mu, \\sigma)$'} value={`(${num(rev.mu, 1)}, ${num(rev.sg, 1)})`} color={C_REV} />
          <Readout label={en ? 'Reverse KL: $\\KL(p\\,\\|\\,q)$ / $\\KL(q\\,\\|\\,p)$' : 'KL inversa: $\\KL(p\\,\\|\\,q)$ / $\\KL(q\\,\\|\\,p)$'} value={`${num(dR.f, 3)} / ${num(dR.r, 3)}`} color={C_REV} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={title}>
          <RichText text={en ? 'Data $p$ (two-bell mixture) and model $q$ (one bell), densities discretized into 241 bins' : 'Datos $p$ (mezcla de dos campanas) y modelo $q$ (una campana), densidades discretizadas en 241 casillas'} />
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Two-Gaussian mixture and Gaussian fits by forward and reverse KL' : 'Mezcla de dos gaussianas y ajustes gaussianos por KL directa e inversa'} style={{ display: 'block', maxWidth: '100%' }}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={px(Y(v))} y2={px(Y(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={m.l - 6} y={px(Y(v))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(v, 1)}
              </text>
            </g>
          ))}
          {ticksBetween(XMIN, XMAX, 2).map((t) => (
            <text key={t} x={px(X(t))} y={H - m.b + 16} textAnchor="middle" style={txt}>
              {num(t, 0)}
            </text>
          ))}
          <path d={area} fill={C_P} opacity={0.22} />
          <path d={line(p)} fill="none" stroke={C_P} strokeWidth={2.25} />
          <path d={line(qF)} fill="none" stroke={C_FWD} strokeWidth={2} strokeDasharray="7 4" />
          <path d={line(qR)} fill="none" stroke={C_REV} strokeWidth={2} strokeDasharray="2 4" />
          <path d={line(q)} fill="none" stroke={C_Q} strokeWidth={3} strokeLinejoin="round" />
        </svg>
        <Legend
          items={[
            { label: en ? '$p$ (data)' : '$p$ (datos)', color: C_P, kind: 'area' },
            { label: en ? 'your $q$' : 'tu $q$', color: C_Q, kind: 'line' },
            { label: en ? 'best $q$ for $\\KL(p\\,\\|\\,q)$ (maximum likelihood)' : 'mejor $q$ para $\\KL(p\\,\\|\\,q)$ (máx. verosimilitud)', color: C_FWD, kind: 'dash' },
            { label: en ? 'best $q$ for $\\KL(q\\,\\|\\,p)$' : 'mejor $q$ para $\\KL(q\\,\\|\\,p)$', color: C_REV, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
