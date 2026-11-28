import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Readout, Legend, RichText } from '@/widgets/kit';

/** Una trayectoria de Y difiere de X en un único instante, no en un intervalo. */
export default function Modification({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  // Los enteros representan centésimas: la cuadrícula es solo una interfaz para elegir la realización y el corte.
  const [u, setU] = useState(37);
  const [t, setT] = useState(60);
  const hit = t === u;
  const U = u / 100;
  const T = t / 100;

  return (
    <Widget locale={locale}
      hint={tr("Elige primero un instante fijo y después cambia la realización. Compara con elegir el instante después de ver U.")}
      onReset={() => { setU(37); setT(60); }}
      controls={
        <>
          <Slider label={tr("Realización de U")} value={u} min={0} max={100} step={1} onChange={setU} format={(v) => (v / 100).toFixed(2)} color="var(--viz-5)" />
          <Slider label={tr("Instante de observación t")} value={t} min={0} max={100} step={1} onChange={setT} format={(v) => (v / 100).toFixed(2)} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="$X_t$" value="0" color="var(--viz-1)" />
          <Readout label={tr("$Y_t$ en esta trayectoria")} value={hit ? '1' : '0'} color="var(--viz-5)" emphasis />
          <Readout label={tr("¿Coinciden las trayectorias completas?")} value="No" />
        </>
      }
    >
      <Legend items={[
        { label: tr("$X_t=0$ y $Y_t=0$ salvo en $U$"), color: 'var(--viz-1)', kind: 'line' },
        { label: '$Y_U=1$', color: 'var(--viz-5)', kind: 'dot' },
        { label: tr("Corte $t$"), color: 'var(--viz-2)', kind: 'dash' },
      ]} />
      <Plot x={[-0.08, 1.08]} y={[-0.3, 1.3]} equal={false} height={220} xStep={0.2} yStep={0.5} xLabel="t" ariaLabel={tr("X es cero siempre; Y es cero salvo en el único punto U, donde vale uno")}>
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-1)" width={3} />
        <Segment from={[T, 0.1]} to={[T, 1.15]} color="var(--viz-2)" width={1.5} dashed />
        <PointMark at={[U, 0]} color="var(--viz-5)" hollow r={5} />
        <PointMark at={[T, hit ? 1 : 0]} color="var(--viz-2)" hollow r={8} />
        <PointMark at={[U, 1]} color="var(--viz-5)" r={6} />
      </Plot>
      <div style={{ padding: '0.6rem 0.25rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        <RichText text={tr("El círculo vacío en $(U,0)$ señala el valor que falta en la gráfica de $Y$; el punto lleno en $(U,1)$ es su único valor distinto de cero. No hay tramo ni salto sostenido.")} />
        <p>{""}{tr("La cuadrícula de centésimas sirve para elegir valores en la pantalla. En el modelo,")}{" "}<RichText text={tr("$U$ es uniforme continuo en $[0,1]$: para todo $t$ fijo, $\\Pr(U=t)=0$. Si eliges $t=U$ después de observar $U$, ya no es un instante fijo independiente de la realización.")} /></p>
      </div>
    </Widget>
  );
}
