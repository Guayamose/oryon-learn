import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, pct, fitScales, CLUSTER_COLORS, NEUTRAL, TXT } from './lib';
import { euclid, linkage, cutK, purity, METHOD_LABEL, ENGLISH_METHOD_LABEL, methodName, type Method, type Pt } from './core';
import { twoBlobs, twoMoons, twoBars, denseAndDiffuse, bridgePoints, type Dataset } from './data';

/*
  Interactivo 3 de m12-l03: ruido en el puente.
  Pregunta: ¿qué enlaces se dejan engañar por unos pocos puntos de ruido entre dos grupos, y cuáles no?
  Modelo explícito: cuatro conjuntos de dos grupos (dos nubes gaussianas, dos lunas, dos barras paralelas, una nube densa junto a una
  difusa; data.ts), cuatro enlaces (core.ts, comprobado contra scipy) y un corte en k clusters. El «puente» automático reparte m puntos
  de ruido por igual en el segmento que une las dos parejas de puntos centrales más próximas entre los grupos; además puedes añadir
  puntos con un clic. Medida: pureza de los puntos originales (sin contar el ruido) respecto de los dos grupos que generaron los datos:
  cada cluster se asigna a su clase mayoritaria.
*/

type Key = 'blobs' | 'lunas' | 'barras' | 'densidad';
const KEYS: Key[] = ['blobs', 'lunas', 'barras', 'densidad'];
const ENGLISH_NAME: Record<Key, string> = { blobs: 'Two blobs', lunas: 'Two moons', barras: 'Two bars', densidad: 'Dense and diffuse' };
const NAME: Record<Key, string> = { blobs: 'Dos nubes', lunas: 'Dos lunas', barras: 'Dos barras', densidad: 'Densa y difusa' };
const BASE: Record<Key, Dataset> = { blobs: twoBlobs(1403, 80), lunas: twoMoons(1401, 70), barras: twoBars(1402, 80), densidad: denseAndDiffuse(1404, 80) };
const METHODS: Method[] = ['single', 'complete', 'average', 'ward'];
const MAX_MANUAL = 24;

export default function BridgeNoise({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const names = en ? ENGLISH_NAME : NAME;
  const labels = en ? ENGLISH_METHOD_LABEL : METHOD_LABEL;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [k, setK] = useState(2);
  const [m, setM] = useState(0);
  const [manual, setManual] = useState<Record<Key, Pt[]>>({ blobs: [], lunas: [], barras: [], densidad: [] });
  const [sel, setSel] = useState<Key>('lunas'); // conjunto que se ve en pantallas estrechas

  const bridges = useMemo(() => Object.fromEntries(KEYS.map((key, i) => [key, bridgePoints(BASE[key], m, 90 + i)])) as Record<Key, Pt[]>, [m]);

  // por conjunto: puntos totales, grupo (-1 = ruido) y las cuatro particiones
  const res = useMemo(() => {
    const out = {} as Record<Key, { pts: Pt[]; group: number[]; labels: Record<Method, number[]>; pur: Record<Method, number> }>;
    for (const key of KEYS) {
      const extra = bridges[key].concat(manual[key]);
      const pts = BASE[key].pts.concat(extra);
      const group = BASE[key].group.concat(extra.map(() => -1));
      const use = group.map((g) => g >= 0);
      const n = pts.length;
      const D = euclid(pts);
      const labels = {} as Record<Method, number[]>;
      const pur = {} as Record<Method, number>;
      for (const me of METHODS) {
        labels[me] = cutK(linkage(D, n, me), n, k);
        pur[me] = purity(labels[me], group, use);
      }
      out[key] = { pts, group, labels, pur };
    }
    return out;
  }, [bridges, manual, k]);

  const ok = (me: Method) => KEYS.filter((key) => res[key].pur[me] >= 0.95).length;
  const noiseCount = (key: Key) => bridges[key].length + manual[key].length;

  const rows = narrow ? [sel] : KEYS;
  const cols = narrow ? 2 : 4;
  const gap = 8;
  const Wc = Math.max(110, Math.floor((Math.max(240, w) - gap * (cols - 1)) / cols));
  const Hc = Math.round(Wc * (narrow ? 0.78 : 0.74));
  const scales = useMemo(() => Object.fromEntries(KEYS.map((key) => [key, fitScales(BASE[key].pts, Wc, Hc, 9)])) as Record<Key, ReturnType<typeof fitScales>>, [Wc, Hc]);

  const addAt = (key: Key, e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * Wc;
    const py = ((e.clientY - r.top) / r.height) * Hc;
    const s = scales[key];
    // inversa de las escalas lineales de fitScales
    const x0 = s.sx(0);
    const x1 = s.sx(1);
    const y0 = s.sy(0);
    const y1 = s.sy(1);
    const pt: Pt = [Math.round(((px - x0) / (x1 - x0)) * 1000) / 1000, Math.round(((py - y0) / (y1 - y0)) * 1000) / 1000];
    setManual((cur) => (cur[key].length >= MAX_MANUAL ? cur : { ...cur, [key]: [...cur[key], pt] }));
  };

  const reset = () => {
    setK(2);
    setM(0);
    setManual({ blobs: [], lunas: [], barras: [], densidad: [] });
  };

  const totalNoise = KEYS.reduce((a, key) => a + noiseCount(key), 0);
  const msg =
    totalNoise === 0
      ? (en ? `With no noise at k = ${k}: single ${ok("single")} of 4, complete ${ok("complete")}, average ${ok("average")}, and Ward ${ok("ward")}. Moons and bars are not ball shaped. Compact-cluster criteria fail, while single linkage succeeds by looking at separation. Add bridge points to see what changes.` : `Sin ruido, con k = ${k}: simple ${ok('single')} de 4, completo ${ok('complete')}, medio ${ok('average')} y Ward ${ok('ward')}. Las lunas y las barras no son «bolas»: los criterios que buscan clusters compactos fallan, y el simple acierta porque solo mira la separación. Ahora añade puntos al puente.`)
      : (en ? `With ${totalNoise} total noise points: single ${ok("single")} of 4, complete ${ok("complete")}, average ${ok("average")}, and Ward ${ok("ward")}. A dataset counts as separated when purity is at least 95%.` : `Con ${totalNoise} puntos de ruido en total: simple ${ok('single')} de 4, completo ${ok('complete')}, medio ${ok('average')} y Ward ${ok('ward')}. Un conjunto cuenta como separado si la pureza es de al menos el 95 %.`);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Add points to the bridge and see when each linkage stops separating the two groups. You can also click inside any plot to add a noise point to that dataset." : "Sube el número de puntos del puente y mira cuándo cada enlace deja de separar los dos grupos. También puedes pulsar dentro de cualquier gráfico para poner un punto de ruido en ese conjunto."}
      controls={
        <>
          <Slider label={en ? "Clusters at the cut $k$" : "Clusters del corte $k$"} value={k} min={2} max={4} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? "Noise points on the bridge" : "Puntos de ruido en el puente"} value={m} min={0} max={10} step={1} onChange={setM} format={(v) => String(v)} color="var(--viz-8)" />
          {narrow && <Segmented<Key> label={en ? "Data" : "Datos"} value={sel} onChange={setSel} options={KEYS.map((key) => ({ value: key, label: names[key] }))} />}
          <Button onClick={() => setManual({ blobs: [], lunas: [], barras: [], densidad: [] })} disabled={KEYS.every((key) => manual[key].length === 0)}>
            Quitar los puntos pulsados
          </Button>
        </>
      }
      readouts={
        <>
          {METHODS.map((me) => (
            <Readout key={me} label={(en ? `${methodName(me, locale)} linkage: datasets separated` : `Enlace ${methodName(me, locale)}: conjuntos separados`)} value={(en ? `${ok(me)} of 4` : `${ok(me)} de 4`)} emphasis={me === 'single'} />
          ))}
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.55rem' }}>
        {narrow ? null : (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }}>
            {METHODS.map((me) => (
              <div key={me} style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 700, color: 'var(--ink)', textAlign: 'center' }}>
                {labels[me]}
              </div>
            ))}
          </div>
        )}
        {rows.map((key) => (
          <div key={key}>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
              {names[key]} ({BASE[key].pts.length} {en ? 'points' : 'puntos'}{noiseCount(key) ? `, ${noiseCount(key)} ${en ? 'noise points' : 'de ruido'}` : ''})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }}>
              {METHODS.map((me) => {
                const r = res[key];
                const cnt = new Map<number, number>();
                r.labels[me].forEach((l) => cnt.set(l, (cnt.get(l) ?? 0) + 1));
                const order = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
                const color = new Map<number, string>();
                order.slice(0, CLUSTER_COLORS.length).forEach(([l], i) => color.set(l, CLUSTER_COLORS[i]));
                const good = r.pur[me] >= 0.95;
                const s = scales[key];
                return (
                  <div key={me} style={{ minWidth: 0 }}>
                    {narrow && <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 700, color: 'var(--ink)', margin: '0 0 0.1rem 0.2rem' }}>{labels[me]}</div>}
                    <svg
                      viewBox={`0 0 ${Wc} ${Hc}`}
                      width="100%"
                      height={Hc}
                      role="img"
                      aria-label={(en ? `${names[key]} with ${methodName(me, locale)} linkage: purity ${pct(r.pur[me], 0)}` : `${names[key]} con enlace ${methodName(me, locale)}: pureza ${pct(r.pur[me], 0)}`)}
                      style={{ display: 'block', cursor: 'crosshair', background: 'var(--viz-surface)', border: `1.5px solid ${good ? 'var(--viz-3)' : 'var(--viz-8)'}`, borderRadius: 6 }}
                      onPointerDown={(e) => addAt(key, e)}
                    >
                      {r.pts.map((p, i) => {
                        const noise = r.group[i] < 0;
                        const c = color.get(r.labels[me][i]) ?? NEUTRAL;
                        return noise ? (
                          <circle key={i} cx={s.sx(p[0])} cy={s.sy(p[1])} r={3.4} fill="none" stroke={c} strokeWidth={2} />
                        ) : (
                          <circle key={i} cx={s.sx(p[0])} cy={s.sy(p[1])} r={2.7} fill={c} />
                        );
                      })}
                      <text x={5} y={Hc - 5} style={{ ...TXT, fontSize: 10.5, fontWeight: 700, fill: good ? 'var(--viz-3)' : 'var(--viz-8)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                        {`pureza ${pct(r.pur[me], 0)}`}
                      </text>
                    </svg>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <Legend
        items={[
          { label: (en ? "original point (color shows cluster)" : 'punto original (color = cluster)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "bridge noise (ring)" : 'ruido del puente (aro)'), color: 'var(--ink-2)', kind: 'dot' },
          { label: (en ? "recovered both groups" : 'recuperó los dos grupos'), color: 'var(--viz-3)', kind: 'line' },
          { label: (en ? "failed to recover both groups" : 'no los recuperó'), color: 'var(--viz-8)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
