import { useState } from 'react';
import { Select, Widget, num } from '@/widgets/kit';
import truncation from './truncation-metrics.json';

type Metric = 'fid' | 'is' | 'bpd' | 'kid' | 'precision' | 'cobertura';
type Study = 'ho' | 'lucas' | 'ansari' | 'choi' | 'truncacion';
type Entry = { name: string; fid?: number; fidSpread?: number; is?: number; isSpread?: number; bpd?: number; bound?: number; boundApprox?: boolean; kid?: number; kidSpread?: number; precision?: number; cobertura?: number; note: string };

// Cifras de la tabla 1 de Ho, Jain y Abbeel (2020), resultados sin condición.
const hoRows: Entry[] = [
  { name: 'Gated PixelCNN', fid: 65.93, is: 4.60, bpd: 3.03, note: 'NLL de test reportada como valor' },
  { name: 'SNGAN', fid: 21.7, is: 8.22, isSpread: 0.05, note: 'NLL no reportada' },
  { name: 'StyleGAN2 + ADA', fid: 3.26, is: 9.74, isSpread: 0.05, note: 'Versión sin condición; NLL no reportada' },
  { name: 'Difusión: objetivo L', fid: 13.51, is: 7.67, isSpread: 0.13, bound: 3.70, note: 'NLL de test acotada, no valor exacto' },
  { name: 'Difusión: objetivo simplificado', fid: 3.17, is: 9.46, isSpread: 0.11, bound: 3.75, note: 'NLL de test acotada, no valor exacto' },
];
// Lucas et al. (2019), tabla 1: el BPD de GAN pertenece al modelo aumentado.
const lucasRows: Entry[] = [
  { name: 'VAE', fid: 171.0, is: 2.0, bound: 4.4, note: 'Cota de NLL estimada por inferencia' },
  { name: 'GAN', fid: 31.4, is: 6.8, bound: 7.0, boundApprox: true, note: 'BPD aproximado para la GAN con ruido e inferencia añadidos' },
  { name: 'V-ADE', fid: 112.0, is: 3.0, bound: 3.5, note: 'Modelo variacional con densidad adaptativa' },
  { name: 'AV-GDE', fid: 58.6, is: 5.1, bound: 4.4, note: 'Modelo adversario y variacional con decodificador gaussiano' },
  { name: 'AV-ADE', fid: 28.0, is: 7.1, bound: 3.9, note: 'Modelo adversario y variacional con densidad adaptativa' },
];
// Ansari et al. (2020), tabla 1: KID se transforma del factor ×10³ del original.
const ansariRows: Entry[] = [
  { name: 'WGAN', fid: 44.11, fidSpread: 1.16, kid: 0.025, kidSpread: 0.001, note: 'Media y desviación de cinco ejecuciones' },
  { name: 'WGAN-GP', fid: 35.91, fidSpread: 0.30, kid: 0.019, kidSpread: 0.001, note: 'Media y desviación de cinco ejecuciones' },
  { name: 'OCF-GAN-GP (normal)', fid: 33.08, fidSpread: 0.26, kid: 0.017, kidSpread: 0.001, note: 'Media y desviación de cinco ejecuciones' },
];
// Choi y Han (2022), tabla 4: son puntuaciones Fβ de PRD, no bolas kNN.
const choiRows: Entry[] = [
  { name: 'StyleGAN2', fid: 9.06, precision: 0.984, cobertura: 0.979, note: 'Precisión F₁/₈ y recall F₈ de PRD' },
  { name: 'MCL-GAN', fid: 7.13, precision: 0.989, cobertura: 0.985, note: 'Precisión F₁/₈ y recall F₈ de PRD' },
];
const truncationRows: Entry[] = truncation.rows.map(row => ({
  name: `StyleGAN2-ADA, ψ = ${num(row.psi, 1)}`,
  fid: row.fid, kid: row.kid, precision: row.precision, cobertura: row.recall,
  note: row.psi === 0 ? 'Imagen repetida: bolas generadas degeneradas' : 'Ensayo condicionado corto, 128 muestras por grupo',
}));
const available = (row: Entry, metric: Metric): number | undefined => metric === 'bpd' ? row.bpd : row[metric];
const formatMetric = (value: number, metric: Metric) => num(value, metric === 'kid' || metric === 'precision' || metric === 'cobertura' ? 4 : 2);

/** Compara estudios separados sin convertir las ausencias ni las cotas en medidas exactas. */
export default function MetricGallery() {
  const [metric, setMetric] = useState<Metric>('fid');
  const [study, setStudy] = useState<Study>('ho');
  const rows = study === 'ho' ? hoRows : study === 'lucas' ? lucasRows : study === 'ansari' ? ansariRows : study === 'choi' ? choiRows : truncationRows;
  const labels: Record<Metric, string> = {
    fid: 'FID', is: 'Inception Score', bpd: 'NLL de test (bits/dim)', kid: 'KID',
    precision: study === 'truncacion' ? 'Precisión kNN (k = 3)' : study === 'choi' ? 'Precisión PRD (F₁/₈)' : 'Precisión',
    cobertura: study === 'truncacion' ? 'Recall kNN (k = 3)' : study === 'choi' ? 'Recall PRD (F₈)' : 'Recall',
  };
  const ranked = [...rows].sort((a, b) => {
    const av = available(a, metric), bv = available(b, metric);
    if (av === undefined) return bv === undefined ? 0 : 1;
    if (bv === undefined) return -1;
    return metric === 'is' || metric === 'precision' || metric === 'cobertura' ? bv - av : av - bv;
  });
  const values = rows.map(row => available(row, metric)).filter((x): x is number => x !== undefined);
  const maxValue = values.length ? Math.max(...values) : 1;
  return <Widget layout="bottom" hint="Elige un estudio y ordena por cada métrica. Compara los resultados dentro del mismo cuadro y revisa las cotas y ausencias." onReset={() => { setMetric('fid'); setStudy('ho'); }}
    controls={<><Select label="Estudio" value={study} onChange={setStudy} options={[{ value: 'ho', label: 'Ho 2020' }, { value: 'lucas', label: 'Lucas 2019' }, { value: 'ansari', label: 'Ansari 2020: FID y KID' }, { value: 'choi', label: 'Choi 2022: FID y PRD' }, { value: 'truncacion', label: 'Ensayo corto: truncamiento' }]} /><Select label="Ordenar por" value={metric} onChange={setMetric} options={(Object.keys(labels) as Metric[]).map(value => ({ value, label: labels[value] }))} /></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.55rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>CIFAR-10 {study === 'truncacion' ? 'condicionado a la clase gato' : 'sin condición'}: cifras del estudio seleccionado, sin ordenar entre estudios distintos. Las barras representan valores, no calidad: menor es mejor para FID, KID y NLL; mayor para IS, precisión y recall.</p>
      {!values.length && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{metric === 'bpd' ? 'No hay NLL exacta para ordenar; las cotas se muestran sin clasificar.' : `El estudio seleccionado no informa de ${labels[metric]} para estos modelos.`}</p>}
      <div style={{ display: 'grid', gap: '0.55rem' }}>
        {ranked.map((row) => {
          const value = available(row, metric);
          const isBound = metric === 'bpd' && row.bound !== undefined;
          return <div key={row.name} style={{ padding: '0.55rem', border: '1px solid var(--line-strong)', borderRadius: 6, minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
              <strong>{row.name}</strong>
              <span style={{ color: 'var(--ink-2)' }}>{value !== undefined ? `${labels[metric]}: ${formatMetric(value, metric)}` : isBound ? `NLL ${row.boundApprox ? '≈ ' : '≤ '}${num(row.bound!, 2)} (cota)` : 'Sin dato'}</span>
            </div>
            {value !== undefined && <div aria-hidden="true" style={{ height: 7, marginTop: 5, background: 'var(--surface-3)', borderRadius: 5, overflow: 'hidden' }}><div style={{ height: '100%', width: `${100 * value / maxValue}%`, background: 'var(--viz-1)' }} /></div>}
            <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: 5 }}>
              FID {row.fid === undefined ? 'sin dato' : `${num(row.fid, 2)}${row.fidSpread !== undefined ? ` ± ${num(row.fidSpread, 2)}` : ''}`} · IS {row.is === undefined ? 'sin dato' : `${num(row.is, 2)}${row.isSpread !== undefined ? ` ± ${num(row.isSpread, 2)}` : ''}`} · KID {row.kid === undefined ? 'sin dato' : `${num(row.kid, 4)}${row.kidSpread !== undefined ? ` ± ${num(row.kidSpread, 4)}` : ''}`} · {study === 'truncacion' ? 'kNN' : 'PRD'} {row.precision === undefined ? 'sin dato' : `${num(row.precision, 4)} / ${num(row.cobertura!, 4)}`} · NLL {row.bpd !== undefined ? num(row.bpd, 2) : row.bound !== undefined ? `${row.boundApprox ? '≈ ' : '≤ '}${num(row.bound, 2)} (cota)` : 'sin dato'} · {row.note}
            </div>
          </div>;
        })}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        {study === 'ho' ? <>Fuente: <a href="https://arxiv.org/html/2006.11239">Ho, Jain y Abbeel, tabla 1 y sección 4.1</a>. Su cuadro compila resultados de trabajos diferentes; la coincidencia de conjunto no garantiza el mismo protocolo de extracción ni de muestreo. Para la difusión simplificada el FID 3,17 usa entrenamiento como referencia y el artículo comunica 5,24 con test.</> : study === 'lucas' ? <>Fuente: <a href="https://proceedings.neurips.cc/paper_files/paper/2019/file/959ab9a0695c467e7caf75431a872e5c-Paper.pdf">Lucas y colaboradores, tabla 1 y sección 5</a>. En su comparación sobre test, el BPD de GAN se aproxima añadiendo ruido y una red de inferencia al generador congelado: no es la verosimilitud de la GAN implícita.</> : study === 'ansari' ? <>Fuente: <a href="https://conferences.computer.org/cvpr/pdfs/CVPR2020-1XMljIyuXWg2zC9bnL19Tw/716800h476/716800h476.pdf">Ansari, Scarlett y Soh, tabla 1</a>. Son medias y desviaciones de cinco ejecuciones; la tabla multiplica KID por 1000, aquí se muestra sin ese factor.</> : study === 'choi' ? <>Fuente: <a href="https://papers.neurips.cc/paper_files/paper/2022/file/beac6bfb7eac3d651307c16ac747df01-Paper-Conference.pdf">Choi y Han, tabla 4 y sección 5.2</a>. Las cifras llamadas precisión y recall son F₁/₈ y F₈ de curvas PRD, no las métricas de bolas kNN; en la fila se dan en ese orden.</> : <>Ensayo propio medido: los primeros 128 gatos de CIFAR-10 test y 128 generados por ψ, clase 3, mismas semillas y ruido constante. Inception de 2048 características con redimensionado bicúbico de clean-fid; precisión y recall usan bolas kNN con k = 3 y no son PRD. Con ψ = 0 se repite la misma imagen y las bolas de las muestras generadas son degeneradas. Las covarianzas en dimensión 2048 tienen rango como máximo 127; con tan pocas muestras el FID está sesgado y las métricas son inestables. No se midió variabilidad entre semillas de entrenamiento, Inception no define una calidad absoluta en CIFAR y estos resultados no se comparan con los estudios sin condición ni garantizan una tendencia general. Procedencia: <code>measure-truncation.py</code> y <code>truncation-metrics.json</code>, en la carpeta de la lección.</>} Las cotas de NLL no se ordenan como valores exactos. Las cifras ausentes no se rellenan ni se mezclan entre estudios. Los valores son puntuaciones, no imágenes generadas por este interactivo.
      </p>
    </div>
  </Widget>;
}
