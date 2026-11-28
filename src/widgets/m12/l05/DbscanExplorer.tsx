import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, fitScales, scatterHeight, panelTitle, TXT, colorOfLabel } from './lib';
import { SvgText, PointMarks } from './parts';
import { distMatrix, dbscan, bySize } from './core';
import { moonsNoise, variableDensity, type Dataset } from './data';
import { groupMetrics, isGood } from './metrics';

/*
  Interactivo 1 de m12-l05: núcleo, frontera y ruido.
  Pregunta: ¿existe un par (eps, minPts) que recupere a la vez un grupo denso y uno difuso?
  Modelo explícito: dos conjuntos sintéticos de data.ts. «Dos lunas y ruido»: 70 + 70 puntos con ruido gaussiano 0.07 y 14 puntos
  uniformes. «Densidades distintas»: un grupo gaussiano denso (sigma 0.2) pegado al borde de uno difuso (sigma 0.75) y 14 puntos
  uniformes. DBSCAN de core.ts (el mismo que valida la celda de la lección contra scikit-learn). El panel derecho barre eps con el
  minPts actual y mide, con la verdad generadora, el ruido entre los puntos de grupo y la mezcla entre los dos grupos.
*/

type Key = 'lunas' | 'dens';
const SETS: Record<Key, { ds: Dataset; D: Float64Array; n: number }> = (() => {
  const mk = (ds: Dataset) => ({ ds, D: distMatrix(ds.pts), n: ds.pts.length });
  return { lunas: mk(moonsNoise()), dens: mk(variableDensity()) };
})();
const MIX_LABEL: Record<Key, string> = {
  lunas: 'Luna inferior dentro del cluster de la superior',
  dens: 'Grupo difuso dentro del cluster del denso',
};
const EPS_MAX = 1.2;
const GRID = Array.from({ length: 118 }, (_, i) => Math.round((0.03 + 0.01 * i) * 100) / 100);

export default function DbscanExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [key, setKey] = useState<Key>('lunas');
  const [eps, setEps] = useState(0.25);
  const [minPts, setMinPts] = useState(5);
  const [balls, setBalls] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const { ds, D, n } = SETS[key];

  const res = useMemo(() => dbscan(D, n, eps, minPts), [D, n, eps, minPts]);
  const sized = useMemo(() => bySize(res.labels), [res]);
  const m = useMemo(() => groupMetrics(ds, res.labels), [ds, res]);
  const sweep = useMemo(() => GRID.map((e) => ({ e, m: groupMetrics(ds, dbscan(D, n, e, minPts).labels) })), [ds, D, n, minPts]);
  const good = sweep.filter((s) => isGood(s.m));
  const nCore = res.kind.filter((k) => k === 'core').length;
  const nBorder = res.kind.filter((k) => k === 'border').length;
  const nNoise = res.kind.filter((k) => k === 'noise').length;

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 3) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(170, Math.max(240, w) - gap - Wp);
  const Hp = scatterHeight(ds.pts, Wp, 14, 200, narrow ? 260 : 340);
  const { sx, sy, k } = useMemo(() => fitScales(ds.pts, Wp, Hp, 14), [ds, Wp, Hp]);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Wp / r.width;
    const px = (e.clientX - r.left) * f;
    const py = (e.clientY - r.top) * f;
    let best = -1;
    let bd = 15 * 15;
    ds.pts.forEach((p, i) => {
      const d = (sx(p[0]) - px) ** 2 + (sy(p[1]) - py) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHover(best >= 0 ? best : null);
  };

  const hv = hover;
  const hvCount = hv === null ? 0 : Array.from({ length: n }, (_, j) => D[hv * n + j] <= eps).filter(Boolean).length;
  const hvKind = hv === null ? '' : res.kind[hv] === 'core' ? (en ? "core" : 'núcleo') : res.kind[hv] === 'border' ? (en ? "border" : 'frontera') : (en ? "noise" : 'ruido');
  const ball = Math.round(eps * k * 100) / 100;

  // panel de barrido
  const Hq = narrow ? 210 : Math.min(Hp, 300);
  const mg = { l: 36, r: 10, t: 12, b: 32 };
  const bx = scaleOf(0, EPS_MAX, mg.l, Wq - mg.r);
  const by = scaleOf(0, 100, Hq - mg.b, mg.t);
  const path = (f: (s: (typeof sweep)[number]) => number) => sweep.map((s, i) => `${i ? 'L' : 'M'}${bx(s.e)},${by(100 * f(s))}`).join('');
  const bands: [number, number][] = [];
  good.forEach((s) => {
    const last = bands[bands.length - 1];
    if (last && s.e - last[1] <= 0.011) last[1] = s.e;
    else bands.push([s.e, s.e]);
  });

  const reset = () => {
    setKey('lunas');
    setEps(0.25);
    setMinPts(5);
    setBalls(false);
    setHover(null);
  };
  const win =
    good.length > 0
      ? (en ? `With $\\text{minPts} = ${minPts}$ there is a window of $\\varepsilon$ that separates both groups well: from ${num(bands[0][0], 2)} to ${num(bands[bands.length - 1][1], 2)}.` : `Con $\\text{minPts} = ${minPts}$ hay una ventana de $\\varepsilon$ que separa bien los dos grupos: de ${num(bands[0][0], 2)} a ${num(bands[bands.length - 1][1], 2)}.`)
      : (en ? `With $\\text{minPts} = ${minPts}$ there is no $\\varepsilon$ yielding little noise, no mixing of groups, and two clusters. Try other $\\text{minPts}$.` : `Con $\\text{minPts} = ${minPts}$ no hay ningún $\\varepsilon$ que deje poco ruido, no mezcle los dos grupos y dé dos clusters. Prueba con otros $\\text{minPts}$.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Adjust ε and minPts. Hover over a point to see its ball. In “Different densities”, increase ε until the diffuse group is no longer noise and see what happens to the dense group." : "Mueve ε y minPts. Pasa el ratón sobre un punto para ver su bola. En «Densidades distintas», sube ε hasta que el grupo difuso deje de ser ruido y mira qué le pasa al denso."}
      controls={
        <>
          <Segmented<Key>
            label={en ? "Data" : "Datos"}
            value={key}
            onChange={(v) => {
              setKey(v);
              setHover(null);
            }}
            options={[
              { value: 'lunas', label: (en ? "Two moons and noise" : 'Dos lunas y ruido') },
              { value: 'dens', label: (en ? "Different densities" : 'Densidades distintas') },
            ]}
          />
          <Slider label={en ? "Radius $\\varepsilon$" : "Radio $\\varepsilon$"} value={eps} min={0.03} max={EPS_MAX} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label="$\text{minPts}$" value={minPts} min={2} max={15} step={1} onChange={setMinPts} format={(v) => String(v)} color="var(--viz-1)" />
          <Toggle label={en ? "Draw the ball of every core point" : "Dibujar la bola de todos los núcleos"} checked={balls} onChange={setBalls} />
        </>
      }
      readouts={
        <>
          <Readout label="Clusters" value={String(res.count)} emphasis />
          <Readout label={en ? "Core / border / noise" : "Núcleo / frontera / ruido"} value={`${nCore} / ${nBorder} / ${nNoise}`} />
          <Readout label={en ? "Group points labeled as noise" : "Puntos de grupo etiquetados como ruido"} value={`${num(100 * m.noise, 1)} %`} color="var(--viz-8)" />
          <Readout label={en ? (key === 'lunas' ? 'Lower moon within the upper moon cluster' : 'Diffuse group within the dense group cluster') : MIX_LABEL[key]} value={`${num(100 * m.mix, 1)} %`} color="var(--viz-1)" />
          {hv !== null && <Readout label={en ? "Selected point: $|N_\\varepsilon|$ (including itself)" : "Punto señalado: $|N_\\varepsilon|$ (con él mismo)"} value={`${hvCount}, ${en ? "is" : "es"} ${hvKind}`} />}
          <Callout tone={good.length ? 'good' : 'warn'}>
            <RichText text={win} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 3fr) minmax(0, 2fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Core (disk), border (ring), and noise (cross)" : "Núcleo (disco), frontera (anillo) y ruido (aspa)"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Classification of points as core, border and noise" : "Clasificación de los puntos en núcleo, frontera y ruido"} style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-y' }} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
            {balls &&
              ds.pts.map((p, i) =>
                res.kind[i] === 'core' ? <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={ball} fill={colorOfLabel(sized.labels[i])} opacity={0.07} stroke={colorOfLabel(sized.labels[i])} strokeOpacity={0.25} strokeWidth={0.8} /> : null,
              )}
            {hv !== null && <circle cx={sx(ds.pts[hv][0])} cy={sy(ds.pts[hv][1])} r={ball} fill="var(--viz-5)" opacity={0.12} stroke="var(--viz-5)" strokeWidth={1.8} strokeDasharray="5 3" />}
            <PointMarks pts={ds.pts} sx={sx} sy={sy} labels={sized.labels} kinds={res.kind} />
            {hv !== null && <circle cx={sx(ds.pts[hv][0])} cy={sy(ds.pts[hv][1])} r={6.5} fill="none" stroke="var(--ink)" strokeWidth={1.6} />}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Sweep of $\\varepsilon$ with $\\text{minPts} = ${minPts}$: is there a window?` : `Barrido de $\\varepsilon$ con $\\text{minPts} = ${minPts}$: ¿hay una ventana?`)} />
          </div>
          <svg viewBox={`0 0 ${Wq} ${Hq}`} width={Wq} height={Hq} role="img" aria-label={en ? "Noise and mixing versus epsilon" : "Ruido y mezcla en función de epsilon"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {[0, 25, 50, 75, 100].map((v) => (
                <g key={v}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={by(v)} y2={by(v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={by(v) + 3.8} textAnchor="end" style={TXT}>
                    {v} %
                  </text>
                </g>
              ))}
              {linearTicks(0, EPS_MAX, 4).map((tk) => (
                <text key={tk.v} x={bx(tk.v)} y={Hq - mg.b + 14} textAnchor="middle" style={TXT}>
                  {tk.label}
                </text>
              ))}
              <line x1={mg.l} x2={Wq - mg.r} y1={Hq - mg.b} y2={Hq - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + Wq - mg.r) / 2} y={Hq - 5} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
                ε
              </text>
            </g>
            {bands.map(([a, b], i) => (
              <rect key={i} x={bx(a) - 1} y={mg.t} width={Math.max(3, bx(b) - bx(a) + 2)} height={Hq - mg.b - mg.t} fill="var(--viz-3)" opacity={0.28} />
            ))}
            <path d={path((s) => s.m.noise)} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
            <path d={path((s) => s.m.mix)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            <line x1={bx(eps)} x2={bx(eps)} y1={mg.t} y2={Hq - mg.b} stroke="var(--viz-5)" strokeWidth={2} />
            <SvgText x={bx(eps) + (eps > EPS_MAX * 0.7 ? -5 : 5)} y={by(55)} anchor={eps > EPS_MAX * 0.7 ? 'end' : 'start'} color="var(--viz-5)">
              {`ε = ${num(eps, 2)}`}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "group points that are noise" : 'puntos de grupo que son ruido'), color: 'var(--viz-8)', kind: 'line' },
          { label: (en ? "mixing: second group within first group’s cluster" : 'mezcla: segundo grupo dentro del cluster del primero'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "ε that separates both groups well" : 'ε que separa bien los dos grupos'), color: 'var(--viz-3)', kind: 'area' },
          { label: (en ? "ball of radius ε" : 'bola de radio ε'), color: 'var(--viz-5)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
