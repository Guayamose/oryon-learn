import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Select, Readout, Legend, Callout, RichText, rng, num, pct, useNarrow, useWidth, r2 } from '@/widgets/kit';
import { ChartFrame, useChart } from './chart';
import { EUROPE, WORLD, greatCircle, chordDist, planarPoints, doubleCenter, descEig, mdsCoords, procrustes2, stress1, fitBox, slog, slogInv, type Pt } from './lib';

/*
  Interactivo 1 de m12-l15: un mapa a partir de distancias.
  Modelo explícito: 14 capitales (coordenadas aproximadas en lib.ts); las distancias salen de la fórmula del haversine
  (círculo máximo, radio 6371 km) o de la cuerda 3D entre los puntos de la esfera; se dividen entre 1000 (unidades de 1000 km).
  Ruido opcional: cada distancia por pares se multiplica por 1 + sigma z con z normal (rng(11), una vez por par).
  MDS clásico: B = -1/2 J D2 J, dos primeras componentes v_k sqrt(lambda_k); el mapa se gira o refleja (Procrustes) solo para dibujarlo.
*/

type Set = 'eu' | 'world';
type Metric = 'gc' | 'chord';
const C0 = 0.01;

export default function MapFromDistances({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const cityName = (name: string) => en ? ({ Lisboa: 'Lisbon', París: 'Paris', Londres: 'London', Dublín: 'Dublin', Ámsterdam: 'Amsterdam', Berlín: 'Berlin', Roma: 'Rome', Viena: 'Vienna', Varsovia: 'Warsaw', Estocolmo: 'Stockholm', Atenas: 'Athens', 'Nueva York': 'New York', Tokio: 'Tokyo', Sídney: 'Sydney', 'El Cabo': 'Cape Town', Moscú: 'Moscow', Bombay: 'Mumbai', 'Los Ángeles': 'Los Angeles', 'Ciudad de México': 'Mexico City', 'El Cairo': 'Cairo', Pekín: 'Beijing' } as Record<string, string>)[name] ?? name : name;
  const [set, setSet] = useState<Set>('eu');
  const [metric, setMetric] = useState<Metric>('gc');
  const [noise, setNoise] = useState(0);
  const [showTrue, setShowTrue] = useState(false);
  const [a, setA] = useState(0);
  const [b, setB] = useState(6);
  const narrow = useNarrow();
  const [mapRef, mapW] = useWidth<HTMLDivElement>(480, 240);
  const cs = set === 'eu' ? EUROPE : WORLD;
  const n = cs.length;

  const m = useMemo(() => {
    const raw = metric === 'gc' ? greatCircle(cs) : chordDist(cs);
    const D = new Float64Array(n * n);
    const g = rng(11);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const z = g.normal();
        const v = Math.max(0.02, (raw[i * n + j] / 1000) * (1 + noise * z));
        D[i * n + j] = v;
        D[j * n + i] = v;
      }
    const D2 = D.map((v) => v * v);
    const B = doubleCenter(D2, n);
    const e = descEig(B, n);
    const Y0 = mdsCoords(e.values, e.vecs, 2).map((r) => [r[0], r[1]] as Pt);
    const T = planarPoints(cs).map((p) => [p[0] / 1000, p[1] / 1000] as Pt);
    const Y = procrustes2(Y0, T);
    const pos = e.values.filter((v) => v > 0).reduce((s, v) => s + v, 0);
    const neg = e.values.filter((v) => v < 0).reduce((s, v) => s - v, 0);
    return { D, e, Y, T, st: stress1(D, Y), expl: (e.values[0] + e.values[1]) / pos, negMass: neg / (pos + neg) };
  }, [set, metric, noise, cs, n]);

  const H = r2(Math.min(narrow ? 300 : 360, Math.max(220, mapW * (set === 'eu' ? 0.72 : 0.62))));
  const pts = showTrue && set === 'eu' ? [...m.Y, ...m.T] : m.Y;
  const fb = fitBox(pts, mapW, H, 30);

  const sa = Math.min(a, n - 1);
  const sb = Math.min(b, n - 1);
  const dAB = m.D[sa * n + sb];
  const dMap = Math.hypot(m.Y[sa][0] - m.Y[sb][0], m.Y[sa][1] - m.Y[sb][1]);

  // espectro de B en escala simétrica logarítmica
  const lam = m.e.values;
  const uMax = Math.max(...lam.map((v) => Math.abs(slog(v, C0)))) * 1.08 + 0.05;
  const cS = useChart([0, n + 1], [-uMax, uMax], 230, { l: 44, r: 8, t: 8, b: 22 });
  const tickVals = [-100, -10, -1, -0.1, 0, 0.1, 1, 10, 100].filter((v) => Math.abs(slog(v, C0)) < uMax);
  const bw = Math.max(3, Math.min(18, (cS.W - cS.m.l - cS.m.r) / (n + 1) - 3));

  const msg =
    m.negMass < 1e-9
      ? m.expl > 0.995
        ? 'No hay autovalores negativos (salvo redondeo): las distancias son euclídeas, y los dos primeros ejes recogen casi toda la masa, así que el mapa plano es casi exacto.'
        : `No hay autovalores negativos (salvo redondeo): las distancias son euclídeas, pero de puntos de $\\R^3$. Los dos ejes del mapa recogen solo el ${pct(m.expl, 0)} de la masa y el tercero se pierde.`
      : m.negMass < 0.003
        ? `Hay autovalores negativos diminutos (${pct(m.negMass, 2)} de la masa): a esta escala la superficie de la Tierra es casi plana y las distancias sobre ella son casi euclídeas.`
        : m.negMass < 0.05
        ? `Hay autovalores negativos que suman un ${pct(m.negMass, 1)} de la masa espectral: las distancias no son exactamente euclídeas y el mapa es una aproximación.`
        : `Los autovalores negativos suman un ${pct(m.negMass, 0)} de la masa espectral: estas distancias no son de ningún conjunto de puntos del espacio euclídeo, y el MDS clásico no tiene un mapa fiel que dar.`;

  const msgEn = m.negMass < 1e-9 ? (m.expl > 0.995 ? 'There are no negative eigenvalues apart from rounding: distances are Euclidean, and the first two axes capture almost all mass, so the flat map is nearly exact.' : 'There are no negative eigenvalues apart from rounding: distances are Euclidean but correspond to 3D points. The two map axes capture only ' + pct(m.expl, 0) + ' of the mass and the third is lost.') : m.negMass < 0.003 ? 'Tiny negative eigenvalues (' + pct(m.negMass, 2) + ' of mass): at this scale Earth’s surface is nearly flat and its distances nearly Euclidean.' : m.negMass < 0.05 ? 'Negative eigenvalues sum to ' + pct(m.negMass, 1) + ' of spectral mass: distances are not exactly Euclidean and the map is approximate.' : 'Negative eigenvalues sum to ' + pct(m.negMass, 0) + ' of spectral mass: these distances cannot come from any Euclidean point set, so classical MDS cannot give a faithful map.';

  const cityOpts = cs.map((c, i) => ({ value: String(i), label: cityName(c.name) }));

  return (
    <Widget
      onReset={() => {
        setSet('eu');
        setMetric('gc');
        setNoise(0);
        setShowTrue(false);
        setA(0);
        setB(6);
      }}
      hint={en ? "Change the distance table (great-circle or chord, Europe or world, noise) and observe the map returned by classical MDS and negative eigenvalues in $\\mat{B}$." : "Cambia la tabla de distancias (círculo máximo o cuerda, Europa o el mundo, ruido) y mira qué mapa devuelve el MDS clásico y qué autovalores negativos aparecen en $\\mat{B}$."}
      controls={
        <>
          <Segmented
            label={en ? "Cityes" : "Ciudades"}
            value={set}
            onChange={(v: Set) => {
              setSet(v);
              setShowTrue(false);
            }}
            options={[
              { value: 'eu', label: 'Europa' },
              { value: 'world', label: (en ? 'World' : 'Mundo') },
            ]}
          />
          <Segmented
            label={en ? "Distance" : "Distancia"}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'gc', label: (en ? 'Great circle' : 'Círculo máximo') },
              { value: 'chord', label: (en ? '3D chord' : 'Cuerda 3D') },
            ]}
          />
          <Slider label={en ? "Relative noise $\\sigma$ in each distance" : "Ruido relativo $\\sigma$ en cada distancia"} value={noise} min={0} max={0.3} step={0.01} onChange={setNoise} format={(v) => pct(v, 0)} color="var(--viz-8)" />
          <Toggle label={en ? "Overlay flat reference map (Europe)" : "Superponer el mapa plano de referencia (Europa)"} checked={showTrue && set === 'eu'} disabled={set !== 'eu'} onChange={setShowTrue} />
          <Select label={en ? "City A" : "Ciudad A"} value={String(sa)} onChange={(v: string) => setA(Number(v))} options={cityOpts} />
          <Select label={en ? "City B" : "Ciudad B"} value={String(sb)} onChange={(v: string) => setB(Number(v))} options={cityOpts} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Normalized 2D map stress" : "Stress normalizado del mapa 2D"} value={num(m.st, 4)} emphasis />
          <Readout label={en ? "Mass of first 2 axes" : "Masa de los 2 primeros ejes"} value={pct(m.expl, 1)} />
          <Readout label={en ? "Negative spectral mass" : "Masa espectral negativa"} value={pct(m.negMass, 2)} color={m.negMass > 0.003 ? 'var(--viz-8)' : undefined} />
          <Readout label={`${cs[sa].short} ${en ? "to" : "a"} ${cs[sb].short}: ${en ? "table · map" : "tabla · mapa"} (km)`} value={`${num(dAB * 1000, 0)} · ${num(dMap * 1000, 0)}`} />
          <Callout tone={m.negMass < 0.003 ? 'good' : m.negMass < 0.05 ? 'info' : 'warn'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>
            <RichText text={en ? "Map reconstructed by classical MDS from the table (units of 1,000 km)" : "Mapa que reconstruye el MDS clásico a partir de la tabla (unidades de 1000 km)"} />
          </div>
          <div ref={mapRef} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${mapW} ${H}`} width={mapW} height={H} role="img" aria-label={en ? "Map reconstructed by classical MDS" : "Mapa reconstruido por MDS clásico"} style={{ display: 'block', maxWidth: '100%' }}>
              {showTrue &&
                set === 'eu' &&
                m.Y.map((p, i) => (
                  <g key={`t${i}`}>
                    <line x1={fb.sx(p[0])} y1={fb.sy(p[1])} x2={fb.sx(m.T[i][0])} y2={fb.sy(m.T[i][1])} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 2" />
                    <circle cx={fb.sx(m.T[i][0])} cy={fb.sy(m.T[i][1])} r={4.5} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} />
                  </g>
                ))}
              <line x1={fb.sx(m.Y[sa][0])} y1={fb.sy(m.Y[sa][1])} x2={fb.sx(m.Y[sb][0])} y2={fb.sy(m.Y[sb][1])} stroke="var(--viz-5)" strokeWidth={2.2} />
              {m.Y.map((p, i) => (
                <g key={i}>
                  <circle cx={fb.sx(p[0])} cy={fb.sy(p[1])} r={i === sa || i === sb ? 6 : 4.5} fill={i === sa || i === sb ? 'var(--viz-5)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={1.4} />
                  <text
                    x={r2(fb.sx(p[0]) + 7)}
                    y={r2(fb.sy(p[1]) - 6)}
                    style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
                  >
                    {cs[i].short}
                  </text>
                </g>
              ))}
            </svg>
          </div>
          <Legend
            items={[
              { label: (en ? 'city under MDS (reflected and rotated for orientation)' : 'ciudad según el MDS (reflejada y girada para orientarla)'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? 'selected pair' : 'par elegido'), color: 'var(--viz-5)', kind: 'dot' },
              ...(showTrue && set === 'eu' ? [{ label: (en ? 'flat reference map (longitude times cosine of mean latitude)' : 'mapa plano de referencia (longitud por coseno de la latitud media)'), color: 'var(--ink-2)', kind: 'dot' as const }] : []),
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>
            <RichText text={en ? "Eigenvalues of $\\mat{B} = -\\tfrac12\\mat{J}\\mat{D}^{(2)}\\mat{J}$ (signed logarithmic scale)" : "Autovalores de $\\mat{B} = -\\tfrac12\\mat{J}\\mat{D}^{(2)}\\mat{J}$ (escala logarítmica con signo)"} />
          </div>
          <ChartFrame c={cS} xTicks={[1, 5, 10, n]} yTicks={tickVals.map((v) => slog(v, C0))} fmtY={(u) => num(slogInv(u, C0), Math.abs(slogInv(u, C0)) < 1 ? 1 : 0)} ariaLabel={en ? "Eigenvalues of the doubly centered Gram matrix" : "Autovalores de la matriz de Gram doblemente centrada"}>
            {lam.map((v, i) => {
              const y0 = cS.sy(0);
              const y1 = cS.sy(slog(v, C0));
              return (
                <rect
                  key={i}
                  x={r2(cS.sx(i + 1) - bw / 2)}
                  width={r2(bw)}
                  y={Math.min(y0, y1)}
                  height={r2(Math.max(1, Math.abs(y1 - y0)))}
                  fill={v < 0 ? 'var(--viz-8)' : i < 2 ? 'var(--viz-1)' : 'var(--viz-3)'}
                  fillOpacity={0.85}
                />
              );
            })}
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'the two map axes' : 'los dos ejes del mapa'), color: 'var(--viz-1)', kind: 'area' },
              { label: (en ? 'other positive eigenvalues' : 'otros autovalores positivos'), color: 'var(--viz-3)', kind: 'area' },
              { label: (en ? 'negative eigenvalues' : 'autovalores negativos'), color: 'var(--viz-8)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.25rem 0.25rem', lineHeight: 1.35 } as const;
