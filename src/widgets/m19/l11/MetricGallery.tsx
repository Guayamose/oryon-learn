import type { Locale } from '@/lib/i18n';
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
const englishNames: Readonly<Partial<Record<string, string>>> = {
  "Difusión: objetivo L": "Diffusion: objective L",
  "Difusión: objetivo simplificado": "Diffusion: simplified objective"
};
const englishNotes: Readonly<Partial<Record<string, string>>> = {
  "NLL de test reportada como valor": "Reported test NLL",
  "NLL no reportada": "NLL unavailable",
  "Versión sin condición; NLL no reportada": "Unconditional model; NLL unavailable",
  "NLL de test acotada, no valor exacto": "Bound on the test NLL",
  "Cota de NLL estimada por inferencia": "NLL bound estimated by inference",
  "BPD aproximado para la GAN con ruido e inferencia añadidos": "Approximate bpd for the GAN augmented with noise and inference",
  "Modelo variacional con densidad adaptativa": "Variational model with adaptive density",
  "Modelo adversario y variacional con decodificador gaussiano": "Adversarial variational model with a Gaussian decoder",
  "Modelo adversario y variacional con densidad adaptativa": "Adversarial variational model with adaptive density",
  "Media y desviación de cinco ejecuciones": "Mean and standard deviation from five runs",
  "Precisión F₁/₈ y recall F₈ de PRD": "PRD precision F₁/₈ and recall F₈",
  "Imagen repetida: bolas generadas degeneradas": "Repeated image; degenerate generated balls",
  "Ensayo condicionado corto, 128 muestras por grupo": "Short conditional trial with 128 samples per group"
};
const available = (row: Entry, metric: Metric): number | undefined => metric === 'bpd' ? row.bpd : row[metric];
const formatMetric = (value: number, metric: Metric) => num(value, metric === 'kid' || metric === 'precision' || metric === 'cobertura' ? 4 : 2);

/** Compara estudios separados sin convertir las ausencias ni las cotas en medidas exactas. */
export default function MetricGallery({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [metric, setMetric] = useState<Metric>('fid');
  const [study, setStudy] = useState<Study>('ho');
  const rows = study === 'ho' ? hoRows : study === 'lucas' ? lucasRows : study === 'ansari' ? ansariRows : study === 'choi' ? choiRows : truncationRows;
  const labels: Record<Metric, string> = {
    fid: 'FID', is: 'Inception Score', bpd: (en ? "Test NLL (bits/dim)" : 'NLL de test (bits/dim)'), kid: 'KID',
    precision: study === 'truncacion' ? (en ? "kNN precision (k = 3)" : 'Precisión kNN (k = 3)') : study === 'choi' ? (en ? "PRD precision (F₁/₈)" : 'Precisión PRD (F₁/₈)') : (en ? "Precision" : 'Precisión'),
    cobertura: study === 'truncacion' ? (en ? "kNN recall (k = 3)" : 'Recall kNN (k = 3)') : study === 'choi' ? (en ? "PRD recall (F₈)" : 'Recall PRD (F₈)') : 'Recall',
  };
  const ranked = [...rows].sort((a, b) => {
    const av = available(a, metric), bv = available(b, metric);
    if (av === undefined) return bv === undefined ? 0 : 1;
    if (bv === undefined) return -1;
    return metric === 'is' || metric === 'precision' || metric === 'cobertura' ? bv - av : av - bv;
  });
  const values = rows.map(row => available(row, metric)).filter((x): x is number => x !== undefined);
  const maxValue = values.length ? Math.max(...values) : 1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Select a study and ranking metric. Compare models within that study and check for bounds and missing measurements." : "Elige un estudio y ordena por cada métrica. Compara los resultados dentro del mismo cuadro y revisa las cotas y ausencias."} onReset={() => { setMetric('fid'); setStudy('ho'); }}
    controls={<><Select label={en ? "Study" : "Estudio"} value={study} onChange={setStudy} options={[{ value: 'ho', label: 'Ho 2020' }, { value: 'lucas', label: 'Lucas 2019' }, { value: 'ansari', label: (en ? "Ansari 2020: FID and KID" : 'Ansari 2020: FID y KID') }, { value: 'choi', label: (en ? "Choi 2022: FID and PRD" : 'Choi 2022: FID y PRD') }, { value: 'truncacion', label: (en ? "Short trial: truncation" : 'Ensayo corto: truncamiento') }]} /><Select label={en ? "Rank by" : "Ordenar por"} value={metric} onChange={setMetric} options={(Object.keys(labels) as Metric[]).map(value => ({ value, label: labels[value] }))} /></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.55rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>CIFAR-10 {study === 'truncacion' ? 'conditioned on the cat class' : 'without conditioning'}. The ranking uses results from the selected study. Lower FID, KID and NLL are better, while higher IS, precision and recall are better.</> : <>CIFAR-10 {study === 'truncacion' ? 'condicionado a la clase gato' : 'sin condición'}: cifras del estudio seleccionado, sin ordenar entre estudios distintos. Las barras representan valores, no calidad: menor es mejor para FID, KID y NLL; mayor para IS, precisión y recall.</>}</p>
      {!values.length && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{metric === 'bpd' ? (en ? "There are no exact NLL values to rank. Bounds appear without a ranking." : 'No hay NLL exacta para ordenar; las cotas se muestran sin clasificar.') : (en ? `The selected study does not report ${labels[metric]} for these models.` : `El estudio seleccionado no informa de ${labels[metric]} para estos modelos.`)}</p>}
      <div style={{ display: 'grid', gap: '0.55rem' }}>
        {ranked.map((row) => {
          const value = available(row, metric);
          const isBound = metric === 'bpd' && row.bound !== undefined;
          return <div key={row.name} style={{ padding: '0.55rem', border: '1px solid var(--line-strong)', borderRadius: 6, minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
              <strong>{en ? englishNames[row.name] ?? row.name : row.name}</strong>
              <span style={{ color: 'var(--ink-2)' }}>{value !== undefined ? `${labels[metric]}: ${formatMetric(value, metric)}` : isBound ? `NLL ${row.boundApprox ? '≈ ' : '≤ '}${num(row.bound!, 2)} (${en ? 'bound' : 'cota'})` : (en ? "No data" : 'Sin dato')}</span>
            </div>
            {value !== undefined && <div aria-hidden="true" style={{ height: 7, marginTop: 5, background: 'var(--surface-3)', borderRadius: 5, overflow: 'hidden' }}><div style={{ height: '100%', width: `${100 * value / maxValue}%`, background: 'var(--viz-1)' }} /></div>}
            <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: 5 }}>
              FID {row.fid === undefined ? (en ? "no data" : 'sin dato') : `${num(row.fid, 2)}${row.fidSpread !== undefined ? ` ± ${num(row.fidSpread, 2)}` : ''}`} · IS {row.is === undefined ? (en ? "no data" : 'sin dato') : `${num(row.is, 2)}${row.isSpread !== undefined ? ` ± ${num(row.isSpread, 2)}` : ''}`} · KID {row.kid === undefined ? (en ? "no data" : 'sin dato') : `${num(row.kid, 4)}${row.kidSpread !== undefined ? ` ± ${num(row.kidSpread, 4)}` : ''}`} · {study === 'truncacion' ? 'kNN' : 'PRD'} {row.precision === undefined ? (en ? "no data" : 'sin dato') : `${num(row.precision, 4)} / ${num(row.cobertura!, 4)}`} · NLL {row.bpd !== undefined ? num(row.bpd, 2) : row.bound !== undefined ? `${row.boundApprox ? '≈ ' : '≤ '}${num(row.bound, 2)} (${en ? 'bound' : 'cota'})` : (en ? "no data" : 'sin dato')} · {en ? englishNotes[row.note] ?? row.note : row.note}
            </div>
          </div>;
        })}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        {en ? <>{study === 'ho' ? <>Source: <a href="https://arxiv.org/html/2006.11239">Ho, Jain and Abbeel, Table 1 and Section 4.1</a>. Their table compiles results from several papers. The dataset alone does not establish that feature extraction or sampling protocols match. For the simplified diffusion objective, the FID of 3.17 uses the training set as its reference. The paper reports 5.24 against the test set.</> : study === 'lucas' ? <>Source: <a href="https://proceedings.neurips.cc/paper_files/paper/2019/file/959ab9a0695c467e7caf75431a872e5c-Paper.pdf">Lucas et al., Table 1 and Section 5</a>. Their test comparison estimates bpd for a frozen generator augmented with noise and an inference network. The estimate applies to that augmented model.</> : study === 'ansari' ? <>Source: <a href="https://conferences.computer.org/cvpr/pdfs/CVPR2020-1XMljIyuXWg2zC9bnL19Tw/716800h476/716800h476.pdf">Ansari, Scarlett and Soh, Table 1</a>. These are means and standard deviations from five runs. The original table scales KID by 1,000, a factor removed here.</> : study === 'choi' ? <>Source: <a href="https://papers.neurips.cc/paper_files/paper/2022/file/beac6bfb7eac3d651307c16ac747df01-Paper-Conference.pdf">Choi and Han, Table 4 and Section 5.2</a>. The two values are PRD curve scores F₁/₈ and F₈, reported in that order. The kNN-ball precision and recall scores are a separate metric.</> : <>Recorded trial: the first 128 cats in the CIFAR-10 test set and 128 generated cats per ψ, with class 3, matched seeds and constant noise. Features come from the 2,048-dimensional Inception representation with clean-fid bicubic resizing. Precision and recall use k = 3 nearest-neighbor balls. At ψ = 0, the generated image repeats and the balls degenerate. The 2,048-dimensional covariance estimates have rank at most 127. At this sample size, FID is biased and the metrics are unstable. This run does not measure variation across training seeds. Inception scores do not define absolute quality on CIFAR-10, and these conditional results do not establish a general trend or support comparisons with the unconditional studies. See <code>measure-truncation.py</code> and <code>truncation-metrics.json</code> in the lesson directory.</>} NLL bounds remain separate from the exact-value rankings. Missing values are left blank and each panel uses a single study. The gallery displays recorded scores.</> : <>{study === 'ho' ? <>Fuente: <a href="https://arxiv.org/html/2006.11239">Ho, Jain y Abbeel, tabla 1 y sección 4.1</a>. Su cuadro compila resultados de trabajos diferentes; la coincidencia de conjunto no garantiza el mismo protocolo de extracción ni de muestreo. Para la difusión simplificada el FID 3,17 usa entrenamiento como referencia y el artículo comunica 5,24 con test.</> : study === 'lucas' ? <>Fuente: <a href="https://proceedings.neurips.cc/paper_files/paper/2019/file/959ab9a0695c467e7caf75431a872e5c-Paper.pdf">Lucas y colaboradores, tabla 1 y sección 5</a>. En su comparación sobre test, el BPD de GAN se aproxima añadiendo ruido y una red de inferencia al generador congelado: no es la verosimilitud de la GAN implícita.</> : study === 'ansari' ? <>Fuente: <a href="https://conferences.computer.org/cvpr/pdfs/CVPR2020-1XMljIyuXWg2zC9bnL19Tw/716800h476/716800h476.pdf">Ansari, Scarlett y Soh, tabla 1</a>. Son medias y desviaciones de cinco ejecuciones; la tabla multiplica KID por 1000, aquí se muestra sin ese factor.</> : study === 'choi' ? <>Fuente: <a href="https://papers.neurips.cc/paper_files/paper/2022/file/beac6bfb7eac3d651307c16ac747df01-Paper-Conference.pdf">Choi y Han, tabla 4 y sección 5.2</a>. Las cifras llamadas precisión y recall son F₁/₈ y F₈ de curvas PRD, no las métricas de bolas kNN; en la fila se dan en ese orden.</> : <>Ensayo propio medido: los primeros 128 gatos de CIFAR-10 test y 128 generados por ψ, clase 3, mismas semillas y ruido constante. Inception de 2048 características con redimensionado bicúbico de clean-fid; precisión y recall usan bolas kNN con k = 3 y no son PRD. Con ψ = 0 se repite la misma imagen y las bolas de las muestras generadas son degeneradas. Las covarianzas en dimensión 2048 tienen rango como máximo 127; con tan pocas muestras el FID está sesgado y las métricas son inestables. No se midió variabilidad entre semillas de entrenamiento, Inception no define una calidad absoluta en CIFAR y estos resultados no se comparan con los estudios sin condición ni garantizan una tendencia general. Procedencia: <code>measure-truncation.py</code> y <code>truncation-metrics.json</code>, en la carpeta de la lección.</>} Las cotas de NLL no se ordenan como valores exactos. Las cifras ausentes no se rellenan ni se mezclan entre estudios. Los valores son puntuaciones, no imágenes generadas por este interactivo.</>}
      </p>
    </div>
  </Widget>;
}
