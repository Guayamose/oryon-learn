import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, scaleOf, heat, contourSegments, KIND_COLOR, SvgText, rng } from './lib';
import { zooData, fitMahalanobis, fitMcdScore, fitGmm, fitKde, fitKnn, fitLof, fitIForest, fitOcsvm, averagePrecision, rocAuc, precisionAtK, quantileThreshold, type Detector, type Pt } from './core';

/*
  Interactivo 2 de m12-l19: el zoo de detectores.
  Pregunta: ¿qué estructura ve cada detector y cuál es su punto ciego?
  Modelo explícito: 260 puntos en el plano generados con rng(7) (zooData en core.ts): un grupo denso (110 puntos,
  desviación 0.28), un grupo disperso y alargado (130 puntos), 12 atípicos globales, 2 locales junto al grupo denso y un
  microgrupo de 6 puntos. Las 20 etiquetas verdaderas solo se usan para las métricas, nunca para ajustar. Todos los
  detectores se calculan aquí, desde cero (core.ts, contrastado con scikit-learn), sobre los 260 puntos.
*/

type Key = 'maha' | 'mcd' | 'gmm' | 'kde' | 'knn' | 'lof' | 'iforest' | 'ocsvm';
const OPTIONS: { value: Key; label: string }[] = [
  { value: 'maha', label: 'Mahalanobis clásica' },
  { value: 'mcd', label: 'Mahalanobis robusta (MCD)' },
  { value: 'gmm', label: 'Mezcla gaussiana (GMM)' },
  { value: 'kde', label: 'Densidad por núcleos (KDE)' },
  { value: 'knn', label: 'Distancia al k-ésimo vecino' },
  { value: 'lof', label: 'LOF' },
  { value: 'iforest', label: 'Isolation Forest' },
  { value: 'ocsvm', label: 'One-Class SVM (RBF)' },
];

const BLIND: Record<Key, string> = {
  maha: 'Una sola media y una sola elipse para dos grupos: lo que cae dentro es normal aunque esté en un hueco de baja densidad. Los 2 atípicos locales, pegados al grupo denso, quedan dentro y no se detectan.',
  mcd: 'También una sola elipse: la robustez es frente a los atípicos, no frente a que los normales formen dos grupos. Los 2 atípicos locales siguen dentro de ella y no se detectan.',
  gmm: 'Con $K = 4$ un componente se ajusta al microgrupo y le da densidad alta: el modelo aprende la anomalía como si fuera normal (0 de 6 detectados). Con $K = 2$ o $3$ los detecta, pero el atípico local casi no.',
  kde: 'Un solo ancho de banda para todo. Con $h = 0.3$ detecta los atípicos locales pero no el microgrupo (sus 6 puntos se dan densidad entre sí); con $h \\ge 0.6$ ocurre lo contrario. Con $h \\le 0.2$ marca demasiados normales.',
  knn: 'Distancia absoluta: con $k \\ge 10$ detecta el microgrupo (6 puntos) pero no los atípicos locales, que están más cerca de sus vecinos que el borde del grupo disperso; con $k \\le 5$ el microgrupo se ve a sí mismo como vecindario normal.',
  lof: 'Compara cada punto con la densidad de sus vecinos: con $k = 10$ detecta los atípicos locales junto al grupo denso, que ni la distancia ni la elipse ven, pero no el microgrupo (sus vecinos son tan densos como él). Con $k = 40$ detecta las dos cosas; con $k = 1$ es casi inútil.',
  iforest: 'Los cortes son paralelos a los ejes: el mapa se parece a un cruce de bandas rectas alrededor de los grupos. La submuestra decide qué ve: con $\\psi = 64$ aísla los 6 puntos del microgrupo, con $\\psi = 256$ solo 3, y con $\\psi = 16$ pierde atípicos globales.',
  ocsvm: 'Estima el soporte con un núcleo de ancho fijo: es sensible a la escala. Con $\\gamma = 4$ la frontera se pega a cada punto y solo detecta 6 de los 12 atípicos globales; con $\\gamma = 0.1$ la frontera es casi una elipse alrededor de los dos grupos: recupera los 12 globales pero sigue perdiendo uno de los dos locales y la mitad del microgrupo.',
};

const BLIND_EN: Record<Key, string> = {
  "maha": "A single mean and ellipse for two groups: anything inside is considered normal even in a low-density gap. The two local outliers beside the dense group lie inside and are missed.",
  "mcd": "Again a single ellipse: robustness addresses outliers, not two groups of normal points. The two local outliers remain inside and are missed.",
  "gmm": "With $K = 4$, a component fits the microcluster and assigns it high density: the model learns the anomaly as normal (0 of 6 detected). With $K = 2$ or $3$ it detects these, but barely detects the local outlier.",
  "kde": "One bandwidth for everything. With $h = 0.3$ it detects local outliers but not the microcluster (its six points give one another density); with $h ≥ 0.6$ the opposite happens. With $h ≤ 0.2$ it flags too many normal points.",
  "knn": "Absolute distance: with $k ≥ 10$ it detects the six-point microcluster but not local outliers, which are closer to their neighbors than the edge of the sparse group; with $k ≤ 5$ the microcluster sees itself as a normal neighborhood.",
  "lof": "It compares each point with its neighbors’ density: with $k = 10$ it detects local outliers beside the dense group that distance and ellipse miss, but not the microcluster (its neighbors are equally dense). With $k = 40$ it detects both; with $k = 1$ it is almost useless.",
  "iforest": "Cuts are axis-parallel: the map resembles intersecting straight bands around the groups. The subsample determines what it sees: with $ψ = 64$ it isolates all six microcluster points, with $ψ = 256$ only three, and with $ψ = 16$ it misses global outliers.",
  "ocsvm": "It estimates support with a fixed-width kernel and is sensitive to scale. With $γ = 4$ the boundary hugs each point and detects only 6 of 12 global outliers; with $γ = 0.1$ the boundary is almost an ellipse around both groups: it recovers all 12 global outliers but still misses one of two local ones and half of the microcluster."
};

const XR = [-5, 5] as const;
const YR = [-3.8, 3.8] as const;
const NX = 46;
const NY = 36;
const SEED = 7;

interface Params {
  k: number;
  bw: number;
  comps: number;
  hfrac: number;
  psi: number;
  nu: number;
  gamma: number;
}
const INIT: Params = { k: 10, bw: 0.3, comps: 4, hfrac: 0.75, psi: 256, nu: 0.1, gamma: 0.5 };

function fitDetector(key: Key, X: Pt[], p: Params): Detector {
  switch (key) {
    case 'maha':
      return fitMahalanobis(X);
    case 'mcd':
      return fitMcdScore(X, p.hfrac, rng(11));
    case 'gmm':
      return fitGmm(X, p.comps, rng(12));
    case 'kde':
      return fitKde(X, p.bw);
    case 'knn':
      return fitKnn(X, p.k);
    case 'lof':
      return fitLof(X, p.k);
    case 'iforest':
      return fitIForest(X, 100, p.psi, rng(13));
    case 'ocsvm':
      return fitOcsvm(X, p.nu, p.gamma);
  }
}

export default function DetectorZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [key, setKey] = useState<Key>('lof');
  const [p, setP] = useState<Params>(INIT);
  const [cont, setCont] = useState(0.08);
  const [showMap, setShowMap] = useState(true);
  const set = (patch: Partial<Params>) => setP((q) => ({ ...q, ...patch }));

  const data = useMemo(() => zooData(rng(SEED)), []);
  const relevant: Partial<Params> = useMemo(() => {
    switch (key) {
      case 'mcd':
        return { hfrac: p.hfrac };
      case 'gmm':
        return { comps: p.comps };
      case 'kde':
        return { bw: p.bw };
      case 'knn':
      case 'lof':
        return { k: p.k };
      case 'iforest':
        return { psi: p.psi };
      case 'ocsvm':
        return { nu: p.nu, gamma: p.gamma };
      default:
        return {};
    }
  }, [key, p]);
  const relKey = JSON.stringify(relevant);

  const fit = useMemo(() => {
    const det = fitDetector(key, data.X, p);
    const grid = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) grid[j * NX + i] = det.score([XR[0] + ((XR[1] - XR[0]) * i) / (NX - 1), YR[0] + ((YR[1] - YR[0]) * j) / (NY - 1)]);
    const sorted = [...det.train].sort((a, b) => a - b);
    return { det, grid, sorted };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, relKey, data]);

  const res = useMemo(() => {
    const { det } = fit;
    const tau = quantileThreshold(det.train, cont);
    const flagged = det.train.map((s) => s >= tau);
    const nPos = data.y.filter(Boolean).length;
    const byKind = (kd: string) => {
      let tot = 0;
      let hit = 0;
      data.kind.forEach((k, i) => {
        if (k === kd) {
          tot++;
          if (flagged[i]) hit++;
        }
      });
      return [hit, tot] as const;
    };
    return {
      tau,
      flagged,
      ap: averagePrecision(det.train, data.y),
      auc: rocAuc(det.train, data.y),
      pk: precisionAtK(det.train, data.y, nPos),
      nFlag: flagged.filter(Boolean).length,
      glob: byKind('global'),
      loc: byKind('local'),
      micro: byKind('micro'),
    };
  }, [fit, cont, data]);

  const W = Math.max(260, w);
  const H = Math.round(W * (narrow ? 0.76 : 0.7));
  const mg = 8;
  const sx = scaleOf(XR[0], XR[1], mg, W - mg);
  const sy = scaleOf(YR[0], YR[1], H - mg, mg);
  const cw = (W - 2 * mg) / (NX - 1);
  const ch = (H - 2 * mg) / (NY - 1);

  const rank = (s: number) => {
    const a = fit.sorted;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (a[m] < s) lo = m + 1;
      else hi = m;
    }
    return lo / a.length;
  };
  const segs = useMemo(() => contourSegments(fit.grid, NX, NY, res.tau), [fit, res.tau]);
  const gx = (i: number) => sx(XR[0] + ((XR[1] - XR[0]) * i) / (NX - 1));
  const gy = (j: number) => sy(YR[0] + ((YR[1] - YR[0]) * j) / (NY - 1));

  return (
    <Widget
      onReset={() => {
        setKey('lof');
        setP(INIT);
        setCont(0.08);
        setShowMap(true);
      }}
      hint={en ? "Change the detector and see which anomalies are missed: dashed rings indicate unflagged points." : "Cambia de detector y mira qué anomalías se escapan: las del anillo discontinuo no se marcan."}
      controls={
        <>
          <Select label="Detector" value={key} options={en ? OPTIONS.map(o => ({ ...o, label: ({ maha: 'Classical Mahalanobis', mcd: 'Robust Mahalanobis (MCD)', gmm: 'Gaussian mixture (GMM)', kde: 'Kernel density (KDE)', knn: 'Distance to k-th neighbor', lof: 'LOF', iforest: 'Isolation Forest', ocsvm: 'One-Class SVM (RBF)' } as Record<Key, string>)[o.value] })) : OPTIONS} onChange={setKey} />
          {(key === 'knn' || key === 'lof') && <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={p.k} min={1} max={40} step={1} onChange={(v) => set({ k: v })} format={(v) => String(v)} />}
          {key === 'kde' && <Slider label={en ? "Bandwidth $h$" : "Ancho de banda $h$"} value={p.bw} min={0.08} max={1.2} step={0.01} onChange={(v) => set({ bw: v })} format={(v) => num(v, 2)} />}
          {key === 'gmm' && <Slider label={en ? "Components $K$" : "Componentes $K$"} value={p.comps} min={1} max={6} step={1} onChange={(v) => set({ comps: v })} format={(v) => String(v)} />}
          {key === 'mcd' && <Slider label={en ? "Support $h/n$" : "Soporte $h/n$"} value={p.hfrac} min={0.5} max={1} step={0.05} onChange={(v) => set({ hfrac: v })} format={(v) => num(v, 2)} />}
          {key === 'iforest' && <Slider label={en ? "Subsample $\\psi$" : "Submuestra $\\psi$"} value={p.psi} min={8} max={256} step={8} onChange={(v) => set({ psi: v })} format={(v) => String(Math.min(v, data.X.length))} />}
          {key === 'ocsvm' && (
            <>
              <Slider label={en ? "Outlier fraction $\\nu$" : "Fracción de atípicos $\\nu$"} value={p.nu} min={0.01} max={0.5} step={0.01} onChange={(v) => set({ nu: v })} format={(v) => num(v, 2)} />
              <Slider label={en ? "Kernel width $\\gamma$" : "Anchura del núcleo $\\gamma$"} value={p.gamma} min={0.05} max={4} step={0.05} onChange={(v) => set({ gamma: v })} format={(v) => num(v, 2)} />
            </>
          )}
          <Slider label={en ? "Assumed contamination (threshold)" : "Contaminación asumida (umbral)"} value={cont} min={0.01} max={0.3} step={0.01} onChange={setCont} format={(v) => pct(v, 0)} color="var(--viz-8)" />
          <Toggle label={en ? "Score map" : "Mapa de puntuaciones"} checked={showMap} onChange={setShowMap} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Average precision (PR-AUC)" : "Precisión media (PR-AUC)"} value={num(res.ap, 3)} emphasis color="var(--viz-1)" />
          <Readout label="ROC-AUC" value={num(res.auc, 3)} />
          <Readout label={en ? "Precision at $k = 20$" : "Precisión en $k = 20$"} value={pct(res.pk, 0)} />
          <Readout label={en ? "Flagged / true anomalies" : "Marcados / anomalías reales"} value={`${res.nFlag} / 20`} />
          <Readout label={en ? "Global · local · microcluster detected" : "Globales · locales · microgrupo detectados"} value={`${res.glob[0]}/${res.glob[1]} · ${res.loc[0]}/${res.loc[1]} · ${res.micro[0]}/${res.micro[1]}`} />
          <Callout tone="info">
            <RichText text={en ? BLIND_EN[key] : BLIND[key]} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={panelTitle}>
          <RichText text={en ? "260 points with 20 anomalies. Background: score percentile. Line: threshold." : "260 puntos con 20 anomalías. Fondo: percentil de la puntuación. Línea: umbral."} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Dataset points and selected detector score map" : "Puntos del conjunto de datos con el mapa de puntuaciones del detector elegido"} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={0} y={0} width={W} height={H} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
          {showMap &&
            Array.from({ length: NY - 1 }, (_, j) =>
              Array.from({ length: NX - 1 }, (_, i) => {
                const s = (fit.grid[j * NX + i] + fit.grid[j * NX + i + 1] + fit.grid[(j + 1) * NX + i] + fit.grid[(j + 1) * NX + i + 1]) / 4;
                return <rect key={`${i}-${j}`} x={gx(i)} y={gy(j + 1)} width={Math.ceil(cw) + 0.5} height={Math.ceil(ch) + 0.5} fill={heat(rank(s))} />;
              }),
            )}
          {segs.map((s, i) => (
            <line key={i} x1={sx(XR[0] + ((XR[1] - XR[0]) * s[0]) / (NX - 1))} y1={sy(YR[0] + ((YR[1] - YR[0]) * s[1]) / (NY - 1))} x2={sx(XR[0] + ((XR[1] - XR[0]) * s[2]) / (NX - 1))} y2={sy(YR[0] + ((YR[1] - YR[0]) * s[3]) / (NY - 1))} stroke="var(--ink)" strokeWidth={1.6} />
          ))}
          {data.X.map((q, i) => {
            const anom = data.y[i];
            const col = KIND_COLOR[data.kind[i]];
            return (
              <g key={i}>
                {res.flagged[i] && <circle cx={sx(q[0])} cy={sy(q[1])} r={anom ? 8 : 5.5} fill="none" stroke="var(--ink)" strokeWidth={1.4} />}
                {anom && !res.flagged[i] && <circle cx={sx(q[0])} cy={sy(q[1])} r={8} fill="none" stroke={col} strokeWidth={1.4} strokeDasharray="3 2" />}
                <circle cx={sx(q[0])} cy={sy(q[1])} r={anom ? 3.8 : 2.6} fill={col} fillOpacity={anom ? 1 : 0.75} stroke="var(--viz-surface)" strokeWidth={0.6} />
              </g>
            );
          })}
          <SvgText x={sx(-1.7)} y={sy(0.2) - 28} anchor="middle" size={10.5}>
            {en ? 'dense group' : 'grupo denso'}
          </SvgText>
          <SvgText x={sx(1.8)} y={sy(0.4) - 52} anchor="middle" size={10.5}>
            {en ? 'sparse group' : 'grupo disperso'}
          </SvgText>
        </svg>
        <Legend
          items={[
            { label: (en ? "normal (dense)" : 'normales (denso)'), color: KIND_COLOR.denso, kind: 'dot' },
            { label: (en ? "normal (sparse)" : 'normales (disperso)'), color: KIND_COLOR.disperso, kind: 'dot' },
            { label: 'global', color: KIND_COLOR.global, kind: 'dot' },
            { label: 'local', color: KIND_COLOR.local, kind: 'dot' },
            { label: (en ? "microcluster" : 'microgrupo'), color: KIND_COLOR.micro, kind: 'dot' },
            { label: (en ? "flagged (solid ring); unflagged anomaly (dashed)" : 'marcado (anillo continuo); anomalía no marcada (discontinuo)'), color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
