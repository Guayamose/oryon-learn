import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Segmented, Button, Readout, Legend, RichText, Plot, Contours, Draggable, PointMark, useThemeTokens } from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, f2, normalLogLik, logNormalPdf } from './lib';

/*
  Interactivo 2 de m05-l05: la superficie de log-verosimilitud de la normal.
  Pregunta: ¿qué forma tiene ℓ(μ, σ) y por qué conviene reparametrizar σ = e^s antes de optimizar?
  El usuario arrastra los puntos de una muestra (arriba a la izquierda) y mueve un candidato (μ, σ) sobre el mapa de
  contornos (abajo a la izquierda); la superficie 3D muestra ℓ(μ, σ) − ℓ̂ en la misma ventana y se puede alternar entre
  los ejes (μ, σ) y (μ, log σ). En σ la superficie es muy asimétrica (precipicio hacia σ → 0, cola larga hacia la derecha);
  en log σ es casi una parábola. La cresta μ = x̄ es la verosimilitud perfil de σ.
*/

const START = [0.9, 2.0, 2.4, 3.3, 4.6, 6.1];
const XMIN = -2;
const XMAX = 10;
const FLOOR = 12; // la superficie se recorta en ℓ − ℓ̂ = −12
const MIN_SPREAD = 0.3;
// −3.00 ≈ −χ²₂(0.95)/2: contorno de la región de confianza conjunta aproximada al 95 % para (μ, σ)
const CONF = -3;
const LEVELS = [-12, -8, -4.5, CONF, -1, -0.25];

type Param = 'sigma' | 'logsigma';

export default function NormalLikelihoodSurface({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const t = useThemeTokens();
  const [xs, setXs] = useState<number[]>(START);
  const [mu, setMu] = useState(4.6);
  const [sigma, setSigma] = useState(1.0);
  const [param, setParam] = useState<Param>('sigma');
  const [drag, setDrag] = useState(-1);
  const [refS, wS] = useWidth<HTMLDivElement>(420, 260);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const n = xs.length;
  const xbar = xs.reduce((a, b) => a + b, 0) / n;
  const ss = xs.reduce((a, b) => a + (b - xbar) ** 2, 0);
  const sh = Math.sqrt(ss / n);
  const lhat = normalLogLik(n, xbar, ss, xbar, sh);

  const W = 2.5 * sh;
  const muLo = xbar - W;
  const muHi = xbar + W;
  const sLo = sh / 3;
  const sHi = 3 * sh;
  const isLog = param === 'logsigma';
  const toY = useCallback((s: number) => (isLog ? Math.log(s) : s), [isLog]);
  const fromY = useCallback((y: number) => (isLog ? Math.exp(y) : y), [isLog]);
  const yLo = toY(sLo);
  const yHi = toY(sHi);

  const relLL = useCallback((m: number, s: number) => normalLogLik(n, xbar, ss, m, s) - lhat, [n, xbar, ss, lhat]);

  // clamp del candidato a la ventana
  const cm = Math.min(muHi, Math.max(muLo, mu));
  const cs = Math.min(sHi, Math.max(sLo, sigma));
  const cLL = relLL(cm, cs);

  /* superficie 3D: x ∈ [−3, 3] ↔ μ, y ∈ [−3, 3] ↔ σ o log σ, z ∈ [0, 3] ↔ ℓ − ℓ̂ ∈ [−FLOOR, 0] */
  const toX = (m: number) => ((m - muLo) / (muHi - muLo)) * 6 - 3;
  const toYY = (s: number) => ((toY(s) - yLo) / (yHi - yLo)) * 6 - 3;
  const ZH = 2.4;
  const toZ = (v: number) => ZH + (Math.max(v, -FLOOR) / FLOOR) * ZH;
  const surf = useCallback(
    (X: number, Y: number) => {
      const m = muLo + ((X + 3) / 6) * (muHi - muLo);
      const s = fromY(yLo + ((Y + 3) / 6) * (yHi - yLo));
      return toZ(relLL(m, s));
    },
    [muLo, muHi, yLo, yHi, fromY, relLL], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ridge = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 80; i++) {
      const y = yLo + ((yHi - yLo) * i) / 80;
      const s = fromY(y);
      pts.push([toX(xbar), toYY(s), toZ(relLL(xbar, s)) + 0.04]);
    }
    return pts;
  }, [yLo, yHi, xbar, fromY, relLL, isLog, muLo, muHi]); // eslint-disable-line react-hooks/exhaustive-deps

  /* asimetría en el máximo: caída de ℓ en σ̂ ∓ 0.5 σ̂ (eje σ) o en log σ̂ ∓ ln 1.5 (eje log σ) */
  const stepL = isLog ? sh / 1.5 : 0.5 * sh;
  const stepR = isLog ? 1.5 * sh : 1.5 * sh;
  const dropL = -relLL(xbar, stepL);
  const dropR = -relLL(xbar, stepR);

  /* ---------- panel de datos ---------- */
  const hS = 150;
  const mS = { l: 12, r: 12, t: 10, b: 30 };
  const sxS = scaleOf(XMIN, XMAX, mS.l, wS - mS.r);
  const base = hS - mS.b - 12;
  const dens = useMemo(() => {
    const xsG = Array.from({ length: 160 }, (_, i) => XMIN + ((XMAX - XMIN) * i) / 159);
    const top = Math.exp(logNormalPdf(0, 0, Math.min(sh, cs)));
    const syD = scaleOf(0, top * 1.05, base, mS.t + 6);
    return { xsG, syD, cand: xsG.map((x) => Math.exp(logNormalPdf(x, cm, cs))), mle: xsG.map((x) => Math.exp(logNormalPdf(x, xbar, sh))) };
  }, [sh, cs, cm, xbar, base]); // eslint-disable-line react-hooks/exhaustive-deps

  const moveTo = (i: number, x: number) => {
    const v = Math.min(XMAX - 0.2, Math.max(XMIN + 0.2, x));
    const next = xs.map((q, j) => (j === i ? v : q));
    const m = next.reduce((a, b) => a + b, 0) / next.length;
    const sp = Math.sqrt(next.reduce((a, b) => a + (b - m) ** 2, 0) / next.length);
    if (sp >= MIN_SPREAD) setXs(next);
  };
  const onMove = (e: PointerEvent<SVGGElement>, i: number) => {
    if (drag !== i || !svgRef.current) return;
    const rct = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rct.left) * wS) / rct.width;
    moveTo(i, XMIN + ((px - mS.l) / (wS - mS.l - mS.r)) * (XMAX - XMIN));
  };
  const onKey = (e: KeyboardEvent<SVGGElement>, i: number) => {
    const s = e.shiftKey ? 0.02 : 0.2;
    if (e.key === 'ArrowLeft') moveTo(i, xs[i] - s);
    else if (e.key === 'ArrowRight') moveTo(i, xs[i] + s);
    else return;
    e.preventDefault();
  };

  const addPoint = () => {
    if (n >= 12) return;
    const k = n;
    setXs([...xs, Math.round((xbar + (k % 2 ? 1 : -1) * sh * (0.4 + 0.25 * (k % 3))) * 100) / 100]);
  };
  const removePoint = () => {
    if (n <= 3) return;
    setXs(xs.slice(0, -1));
  };
  const reset = () => {
    setXs(START);
    setMu(4.6);
    setSigma(1.0);
    setParam('sigma');
  };

  const xT = linearTicks(XMIN, XMAX, 6);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag sample points: the maximum moves. Move candidate $(\\mu, \\sigma)$ on the map. Switch between $\\sigma$ and $\\log\\sigma$ and compare surface shapes (same data and values, different axes).' : 'Arrastra los puntos de la muestra: el máximo se mueve. Mueve el candidato $(\\mu, \\sigma)$ sobre el mapa. Alterna entre $\\sigma$ y $\\log\\sigma$ y compara la forma de la superficie (mismos datos, mismos valores, otros ejes).'}
      controls={
        <>
          <Segmented<Param>
            label={en ? 'Scale parameter axis' : 'Eje del parámetro de escala'}
            value={param}
            options={[
              { value: 'sigma', label: '$\\sigma$' },
              { value: 'logsigma', label: '$\\log\\sigma$' },
            ]}
            onChange={setParam}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={addPoint} disabled={n >= 12}>
              + {en ? 'Add point' : 'Añadir punto'}
            </Button>
            <Button onClick={removePoint} disabled={n <= 3}>
              − {en ? 'Remove point' : 'Quitar punto'}
            </Button>
            <Button onClick={() => { setMu(xbar); setSigma(sh); }} variant="primary">
              {en ? 'Candidate at maximum' : 'Candidato en el máximo'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$n$ | $\bar x = \hat\mu$" value={`${n} | ${f2(xbar, 3)}`} emphasis color="var(--viz-2)" />
          <Readout label="$\hat\sigma = \sqrt{\sum(x_i - \bar x)^2/n}$" value={f2(sh, 3)} emphasis color="var(--viz-2)" />
          <Readout label="$\ell(\hat\mu, \hat\sigma)$" value={f2(lhat, 3)} />
          <Readout label={en ? 'Candidate $(\\mu, \\sigma)$' : 'Candidato $(\\mu, \\sigma)$'} value={`(${f2(cm, 2)}, ${f2(cs, 2)})`} />
          <Readout label={en ? 'Candidate $\\ell(\\mu, \\sigma) - \\hat\\ell$' : '$\\ell(\\mu, \\sigma) - \\hat\\ell$ del candidato'} value={f2(cLL, 3)} emphasis color="var(--viz-1)" />
          <Readout label={isLog ? (en ? 'Drop in $\\ell$ at $\\log\\sigma \\mp 0.405$ (left | right)' : 'Caída de $\\ell$ en $\\log\\sigma \\mp 0.405$ (izq | der)') : (en ? 'Drop in $\\ell$ at $\\hat\\sigma \\mp 0.5\\hat\\sigma$ (left | right)' : 'Caída de $\\ell$ en $\\hat\\sigma \\mp 0.5\\hat\\sigma$ (izq | der)')} value={`${f2(dropL, 2)} | ${f2(dropR, 2)}`} />
          <Readout label={en ? 'Asymmetry: left / right drop' : 'Asimetría: caída izq / der'} value={f2(dropL / dropR, 2)} emphasis />
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Sample (drag points) and two normals: candidate and maximum likelihood' : 'La muestra (arrastra los puntos) y dos normales: la candidata y la de máxima verosimilitud'} />
          </div>
          <div ref={refS} style={{ minWidth: 0 }}>
            <svg ref={svgRef} viewBox={`0 0 ${wS} ${hS}`} width={wS} height={hS} role="img" aria-label={en ? 'Editable sample and candidate and maximum-likelihood normals' : 'Muestra editable y normales candidata y de máxima verosimilitud'} style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}>
              {xT.map((tk, i) => (
                <g key={i}>
                  <line x1={sxS(tk.v)} x2={sxS(tk.v)} y1={mS.t} y2={base + 12} stroke="var(--viz-grid)" />
                  <text x={sxS(tk.v)} y={hS - 10} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
                    {tk.label}
                  </text>
                </g>
              ))}
              <line x1={mS.l} x2={wS - mS.r} y1={base + 12} y2={base + 12} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <path d={linePath(dens.xsG, dens.mle, sxS, dens.syD)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeDasharray="6 4" />
              <path d={linePath(dens.xsG, dens.cand, sxS, dens.syD)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              {xs.map((x, i) => (
                <g
                  key={i}
                  tabIndex={0}
                  role="slider"
                  aria-label={`${en ? 'observation' : 'dato'} ${i + 1}`}
                  aria-valuenow={Math.round(x * 100) / 100}
                  aria-valuemin={XMIN}
                  aria-valuemax={XMAX}
                  style={{ cursor: 'ew-resize', outline: 'none' }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag(i);
                  }}
                  onPointerMove={(e) => onMove(e, i)}
                  onPointerUp={() => setDrag(-1)}
                  onPointerCancel={() => setDrag(-1)}
                  onKeyDown={(e) => onKey(e, i)}
                >
                  <circle cx={sxS(x)} cy={base + 1 - (i % 3) * 9} r={13} fill="transparent" />
                  <circle cx={sxS(x)} cy={base + 1 - (i % 3) * 9} r={6} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={2} />
                </g>
              ))}
              <line x1={sxS(xbar)} x2={sxS(xbar)} y1={base + 12} y2={base + 20} stroke="var(--viz-2)" strokeWidth={3} />
              <SvgText x={sxS(xbar)} y={hS - 1} anchor="middle" color="var(--viz-2)" size={10.5}>
                {en ? 'mean' : 'media'}
              </SvgText>
            </svg>
          </div>
          <div style={panelTitle}>
            <RichText text={en ? `Contour map of $\\ell - \\hat\\ell$ in $(\\mu, ${isLog ? '\\log\\sigma' : '\\sigma'})$; levels $-0.25$, $-1$, $-3$ (highlighted: approximate $95\\,\\%$ joint region), $-4.5$, $-8$, $-12$` : `Mapa de contornos de $\\ell - \\hat\\ell$ en $(\\mu, ${isLog ? '\\log\\sigma' : '\\sigma'})$; niveles $-0.25$, $-1$, $-3$ (resaltado: región conjunta aprox. al $95\\,\\%$), $-4.5$, $-8$, $-12$`} />
          </div>
          <Plot
            x={[muLo, muHi]}
            y={[yLo, yHi]}
            equal={false}
            height={narrow ? 210 : 230}
            xLabel="μ"
            yLabel={isLog ? 'log σ' : 'σ'}
            margin={{ left: 44, bottom: 34, top: 8, right: 10 }}
            ariaLabel={en ? 'Normal log-likelihood contour map' : 'Mapa de contornos de la log-verosimilitud normal'}
          >
            <Contours f={(m, y) => relLL(m, fromY(y))} levels={LEVELS} color={(lv) => (lv === CONF ? 'var(--viz-3)' : 'var(--viz-1)')} width={1.5} resolution={110} />
            <PointMark at={[xbar, toY(sh)]} color="var(--viz-2)" r={6} />
            <Draggable
              value={[cm, toY(cs)]}
              onChange={([m, y]) => {
                setMu(m);
                setSigma(fromY(y));
              }}
              constrain={([m, y]) => [Math.min(muHi, Math.max(muLo, m)), Math.min(yHi, Math.max(yLo, y))]}
              color="var(--ink)"
              r={7}
              name={en ? 'candidate (μ, σ)' : 'candidato (μ, σ)'}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Surface $\\ell(\\mu, ${isLog ? '\\log\\sigma' : '\\sigma'}) - \\hat\\ell$, clipped at $-12$ (rotate with mouse)` : `Superficie $\\ell(\\mu, ${isLog ? '\\log\\sigma' : '\\sigma'}) - \\hat\\ell$, recortada en $-12$ (gira con el ratón)`} />
          </div>
          <Scene3D height={narrow ? 320 : 470} extent={3} camera={[3.2, -10.6, 6.4]} axisLabels={false} ariaLabel={en ? 'Normal log-likelihood surface' : 'Superficie de log-verosimilitud de la normal'}>
            <Surface f={surf} x={[-3, 3]} y={[-3, 3]} resolution={64} />
            <Curve3D points={ridge} color={t.viz[4]} width={3} />
            <Points3D points={[[toX(xbar), toYY(sh), ZH]]} color={t.viz[1]} size={0.15} />
            <Points3D points={[[toX(cm), toYY(cs), toZ(cLL)]]} color={t.ink} size={0.17} />
            <Label3D at={[0.6, -3.7, 0]} tex={String.raw`\mu`} color={t.ink2} />
            <Label3D at={[-3.8, 0.8, 0]} tex={isLog ? String.raw`\log\sigma` : String.raw`\sigma`} color={t.ink2} />
          </Scene3D>
          <Legend
            items={[
              { label: en ? String.raw`candidate $(\mu, \sigma)$` : String.raw`candidato $(\mu, \sigma)$`, color: 'var(--ink)', kind: 'dot' },
              { label: en ? 'maximum $(\\bar x, \\hat\\sigma)$' : 'máximo $(\\bar x, \\hat\\sigma)$', color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? 'ridge $\\mu = \\bar x$ (profile of $\\sigma$)' : 'cresta $\\mu = \\bar x$ (perfil de $\\sigma$)', color: 'var(--viz-5)', kind: 'line' },
              { label: en ? 'contour $-3$: joint region $\\approx 95\\,\\%$' : 'contorno $-3$: región conjunta $\\approx 95\\,\\%$', color: 'var(--viz-3)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
