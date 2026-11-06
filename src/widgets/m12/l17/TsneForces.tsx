import { useCallback, useEffect, useRef, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Button, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, PanelTitle, GROUP_COLORS, rng } from './lib';
import { sqDists, affinities, Tsne, randomInit, knnIdx } from './tsne';
import { digitsData } from './data';
import { EmbeddingPlot, autoDomain } from './plots';

/*
  Interactivo 5 de m12-l17: fuerzas de atracción y repulsión en directo.
  Pregunta: ¿cómo se forman los grupos, qué hace la exageración temprana y por qué la tasa de aprendizaje y la exageración
  no son independientes?
  Modelo explícito: 250 dígitos de 8×8 (digitsData: 25 por clase), perplejidad 30, inicialización aleatoria N(0, 1e-4²),
  núcleo de Student con ν = 1. Cada cuadro ejecuta pasos de t-SNE (momento 0.5 durante la exageración y 0.8 después,
  ganancias adaptativas) con la exageración y la tasa que elijas. Las flechas son los dos términos del gradiente sobre cada
  punto, con la misma escala: atracción 4 Σ_j e p_ij (1 + d²)⁻¹ (y_j − y_i) y repulsión 4 Σ_j q_ij (1 + d²)⁻¹ (y_i − y_j).
  Las lecturas se calculan sobre la geometría actual: KL(P‖Q) sin exageración, pureza de clase de los 5 vecinos más próximos
  en 2D y fuerzas medias por punto (norma del vector).
*/

const DATA = digitsData();
const N = DATA.X.length;
const COLORS = DATA.lab.map((l) => GROUP_COLORS[l]);
const EXAG_ITERS = 250;
const MAX_ITERS = 1000;
let PD: Float64Array | null = null;
let TOPNB: Int32Array[] | null = null;
function prep() {
  if (!PD) {
    const D2 = sqDists(DATA.X);
    PD = affinities(D2, N, 30).P;
    TOPNB = knnIdx(Float64Array.from({ length: N * N }, (_, k) => -PD![k]), N, 8); // mayores p_ij
  }
  return { P: PD, top: TOPNB! };
}

function purity5(Y: Float64Array): number {
  const D = sqDists(Array.from({ length: N }, (_, i) => [Y[2 * i], Y[2 * i + 1]]));
  const nb = knnIdx(D, N, 5);
  let ok = 0;
  for (let i = 0; i < N; i++) for (const j of nb[i]) if (DATA.lab[j] === DATA.lab[i]) ok++;
  return ok / (5 * N);
}

interface Snap {
  iter: number;
  kl: number;
  attr: Float64Array;
  rep: Float64Array;
  mAttr: number;
  mRep: number;
  mNet: number;
  pur: number;
  p90: number;
}

function glyph(i: number, size: number) {
  const px = size / 8;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`Dígito ${DATA.lab[i]}`} style={{ display: 'block', border: '1px solid var(--viz-grid)' }}>
      {DATA.X[i].map((v, c) => (v > 0 ? <rect key={c} x={(c % 8) * px} y={Math.floor(c / 8) * px} width={px} height={px} fill="var(--ink)" opacity={Math.round((v / 16) * 100) / 100} /> : null))}
    </svg>
  );
}

export default function TsneForces() {
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('4');
  const [exagOn, setExagOn] = useState(true);
  const [alpha, setAlpha] = useState(12);
  const [logEta, setLogEta] = useState(Math.log10(21));
  const [mode, setMode] = useState<'none' | 'attr' | 'rep' | 'both'>('both');
  const [boot, setBoot] = useState({ seed: 1, iters: 330, k: 0 });
  const seed = boot.seed;
  const [sel, setSel] = useState<number | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const T = useRef<Tsne | null>(null);
  const par = useRef({ exagOn, alpha, eta: Math.pow(10, logEta) });
  par.current = { exagOn, alpha, eta: Math.pow(10, logEta) };

  const measure = useCallback(() => {
    const t = T.current;
    if (!t) return;
    const e = par.current.exagOn && t.iter < EXAG_ITERS ? par.current.alpha : 1;
    t.params.exag = par.current.alpha;
    t.params.eta = par.current.eta;
    const f = t.forces(e);
    const kl = t.kl();
    let mA = 0;
    let mR = 0;
    let mN = 0;
    const mag: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = Math.hypot(f.attr[2 * i], f.attr[2 * i + 1]);
      const r = Math.hypot(f.rep[2 * i], f.rep[2 * i + 1]);
      mA += a / N;
      mR += r / N;
      mN += Math.hypot(f.attr[2 * i] + f.rep[2 * i], f.attr[2 * i + 1] + f.rep[2 * i + 1]) / N;
      mag.push(a, r);
    }
    mag.sort((x, y) => x - y);
    setSnap({ iter: t.iter, kl, attr: f.attr, rep: f.rep, mAttr: mA, mRep: mR, mNet: mN, pur: purity5(t.Y), p90: mag[Math.floor(0.9 * (mag.length - 1))] || 1e-12 });
  }, []);

  const stepOnce = useCallback(
    (k: number) => {
      const t = T.current;
      if (!t) return;
      for (let s = 0; s < k && t.iter < MAX_ITERS; s++) {
        t.params.exag = par.current.alpha;
        t.params.eta = par.current.eta;
        t.step({ exag: par.current.exagOn && t.iter < EXAG_ITERS });
      }
      measure();
      if (t.iter >= MAX_ITERS) setPlaying(false);
    },
    [measure],
  );

  // (re)inicio: 330 iteraciones ya hechas (pasada la exageración) para que el estado inicial enseñe algo
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const { P } = prep();
      const g = rng(boot.seed);
      T.current = new Tsne(P, N, randomInit(N, () => g.normal()), { eta: par.current.eta, exag: par.current.alpha, exagIters: EXAG_ITERS });
      if (boot.iters > 0) stepOnce(boot.iters);
      else measure();
    });
    return () => window.cancelAnimationFrame(id);
  }, [boot, stepOnce, measure]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      stepOnce(Number(speed));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, stepOnce]);

  const W = Math.max(260, w);
  const ph = Math.round(Math.min(W, 560) * 0.86);
  const pw = Math.min(W, 640);
  const Y = T.current ? T.current.Y : new Float64Array(2 * N);
  const dom = autoDomain(Y, N, pw, ph);
  // píxeles por unidad de fuerza, igual para las dos flechas: el percentil 90 de las normas mide 20 px
  // en pantallas estrechas, flechas más cortas (el percentil 90 mide 20 px a partir de 560 px de ancho)
  const aScale = Math.max(0.6, Math.min(1, pw / 560));
  const aMax = Math.round(36 * aScale);
  const gain = snap ? (20 * aScale) / snap.p90 : 0;
  const arrows = snap && mode !== 'none' ? [...(mode === 'attr' || mode === 'both' ? [{ v: snap.attr, color: 'var(--viz-1)', gain, max: aMax }] : []), ...(mode === 'rep' || mode === 'both' ? [{ v: snap.rep, color: 'var(--viz-8)', gain, max: aMax }] : [])] : undefined;
  const { top } = prep();
  const links = sel != null && T.current ? { i: sel, js: Array.from(top[sel]), color: 'var(--ink)' } : undefined;
  const phase = snap ? (exagOn && snap.iter < EXAG_ITERS ? `exageración ×${alpha}` : 'libre') : '';
  const fmt = (v: number) => (v === 0 ? '0' : v.toExponential(2).replace('e-', 'e−').replace('e+', 'e'));
  const iterLabel = snap ? `${snap.iter} / ${MAX_ITERS}` : '0';

  return (
    <Widget
      onReset={() => {
        setPlaying(false);
        setSpeed('4');
        setExagOn(true);
        setAlpha(12);
        setLogEta(Math.log10(21));
        setMode('both');
        setSel(null);
        setBoot((b) => ({ seed: 1, iters: 330, k: b.k + 1 }));
      }}
      hint="Pulsa un punto para ver sus 8 vecinos con más $p_{ij}$ y su dígito. Prueba a subir $\eta$ a 200 con la exageración activa, o a apagar la exageración, y compara."
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setPlaying((p) => !p)} disabled={!!snap && snap.iter >= MAX_ITERS}>
              {playing ? 'Pausa' : 'Ejecutar'}
            </Button>
            <Button onClick={() => stepOnce(1)}>Un paso</Button>
            <Button onClick={() => stepOnce(10)}>10 pasos</Button>
            <Button
              onClick={() => {
                setPlaying(false);
                setBoot((b) => ({ seed: b.seed, iters: 0, k: b.k + 1 }));
              }}
            >
              Desde la iteración 0
            </Button>
            <Button
              onClick={() => {
                setPlaying(false);
                setBoot((b) => ({ seed: (b.seed % 9) + 1, iters: 330, k: b.k + 1 }));
              }}
            >
              Otra semilla ({seed})
            </Button>
          </div>
          <Toggle label="Exageración temprana (las 250 primeras iteraciones)" checked={exagOn} onChange={setExagOn} />
          <Slider label="Exageración $\alpha$" value={alpha} min={1} max={30} step={1} onChange={setAlpha} disabled={!exagOn} format={(v) => String(v)} />
          <Slider label="Tasa de aprendizaje $\eta$" value={logEta} min={0.7} max={2.7} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 0)} />
          <Segmented label="Flechas" value={mode} options={[{ value: 'none', label: 'Ninguna' }, { value: 'attr', label: 'Atracción' }, { value: 'rep', label: 'Repulsión' }, { value: 'both', label: 'Ambas' }]} onChange={setMode} />
          <Segmented label="Velocidad (pasos por cuadro)" value={speed} options={[{ value: '1', label: '1' }, { value: '4', label: '4' }, { value: '12', label: '12' }]} onChange={setSpeed} />
        </>
      }
      readouts={
        <>
          <Readout label="Iteración" value={iterLabel} />
          <Readout label="Fase" value={phase} />
          <Readout label="$\mathrm{KL}(P\,\|\,Q)$" value={snap ? num(snap.kl, 3) : '...'} emphasis />
          <Readout label="Pureza de clase de los 5 vecinos en 2D" value={snap ? num(snap.pur, 3) : '...'} />
          <Readout label="Atracción media por punto" value={snap ? fmt(snap.mAttr) : '...'} color="var(--viz-1)" />
          <Readout label="Repulsión media por punto" value={snap ? fmt(snap.mRep) : '...'} color="var(--viz-8)" />
          <Readout label="Fuerza neta media por punto" value={snap ? fmt(snap.mNet) : '...'} />
          {sel != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
              {glyph(sel, 44)}
              <span>punto {sel}: dígito {DATA.lab[sel]}</span>
            </div>
          )}
        </>
      }
      layout="side"
    >
      <div ref={ref}>
        <PanelTitle text="250 dígitos (64 dimensiones) en el plano, color = clase" />
        <EmbeddingPlot Y={Y} n={N} w={pw} h={ph} colors={COLORS} r={3} dom={dom} selected={sel} onPick={(i) => setSel((s) => (s === i ? null : i))} pad={mode === 'none' ? 0 : aMax - 2} arrows={arrows} links={links} ariaLabel="Incrustación de t-SNE de 250 dígitos con flechas de fuerzas" />
        <Legend
          items={[
            { label: 'atracción (hacia los vecinos con $p_{ij}$ grande)', color: 'var(--viz-1)', kind: 'arrow' },
            { label: 'repulsión (lejos de todos, según $q_{ij}$)', color: 'var(--viz-8)', kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
