import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout } from '@/widgets/kit';
import layer6 from './ladder-level-5.png?url';
import layer11 from './ladder-level-10.png?url';
import layer16 from './ladder-level-15.png?url';
import layer20 from './ladder-level-19.png?url';

type Level = '6' | '11' | '16' | '20';
const images: Record<Level, string> = { '6': layer6, '11': layer11, '16': layer16, '20': layer20 };
const options: { value: Level; label: string }[] = [
  { value: '6', label: '6' }, { value: '11', label: '11' },
  { value: '16', label: '16' }, { value: '20', label: '20' },
];

/** Imágenes publicadas por Dittadi; no se ejecuta un modelo en el navegador. */
export default function HierarchicalResampling({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [level, setLevel] = useState<Level>('6');
  const [row, setRow] = useState(1);
  const top = 66 * (row - 1);
  return <Widget locale={locale} layout="bottom"
    hint={tr("Cambia el nivel y recorre las filas. Compara las ocho muestras de una misma fila.")}
    onReset={() => { setLevel('6'); setRow(1); }}
    controls={<>
      <Segmented label={tr("Nivel remuestreado")} value={level} options={options} onChange={setLevel} />
      <Slider label={tr("Fila de la cuadrícula")} value={row} min={1} max={8} step={1} onChange={setRow} />
    </>}
    readouts={<>
      <Readout label={tr("Nivel elegido")} value={`${level} / 20`} emphasis />
      <Readout label={tr("Fila")} value={`${row} / 8`} />
    </>}
  >
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      <svg viewBox={`0 ${top} 530 68`} role="img"
        aria-label={`${en ? "Eight published samples in row " : "Ocho muestras publicadas en la fila "}${row}${en ? " while varying level " : " al variar el nivel "}${level}`} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'hidden' }}>
        <image href={images[level]} x="0" y="0" width="530" height="530" />
      </svg>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.7rem 0 0' }}>
        {"\n        "}{tr("En cada fila los niveles superiores son comunes; el elegido se muestrea ocho veces y los inferiores toman sus medias condicionales, que pueden cambiar con él. El nivel 20 es el más alto: sus muestras son independientes. Las filas y las cuadrículas de distintos niveles usan contextos distintos, así que no siguen la misma identidad. Son muestras publicadas, no una generación nueva al mover el control.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {"\n        "}{tr("Fuente:")}{" "}<a href="https://github.com/addtt/ladder-vae-pytorch/tree/a27d45ce1c9b7b1cba49813f86c7fe99529179b5#hierarchical-representations" target="_blank" rel="noreferrer">Andrea Dittadi, Ladder VAE, CelebA 64×64</a>{""}{tr(". Imágenes distribuidas con la licencia MIT del repositorio. Las diferencias observadas describen este modelo y estas muestras, no una regla universal sobre identidad y textura.")}{"\n      "}</p>
    </div>
  </Widget>;
}
