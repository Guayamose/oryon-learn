import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Button, Callout } from '@/widgets/kit';

type Kind = 'none' | 'existencia' | 'comparacion' | 'mecanismo' | 'generalidad' | 'garantia';
const CASES: { source: string; url: string; excerpt: string; question: string; answer: Kind; evidence: string }[] = [
  { source: 'Adam', url: 'https://arxiv.org/abs/1412.6980', excerpt: '“compares favorably to other stochastic optimization methods”', question: '¿Qué tipo de afirmación destaca esta frase?', answer: 'comparacion', evidence: 'El artículo presenta resultados empíricos frente a otros optimizadores. El alcance depende de tareas, ajustes y métricas.' },
  { source: 'Adam', url: 'https://arxiv.org/abs/1412.6980', excerpt: '“a regret bound”', question: '¿Qué tipo de evidencia exige esta afirmación?', answer: 'garantia', evidence: 'El resumen afirma una cota en optimización convexa online. Reddi y colaboradores identificaron problemas en ese análisis y dieron un contraejemplo; consulta el texto de la lección.' },
  { source: 'Batch Normalization', url: 'https://proceedings.mlr.press/v37/ioffe15.html', excerpt: '“14 times fewer training steps”', question: '¿Qué aspecto contiene esta cifra?', answer: 'comparacion', evidence: 'El resumen refiere la cifra a un modelo de clasificación concreto y una precisión comparable; no establece una razón universal.' },
  { source: 'Batch Normalization', url: 'https://proceedings.mlr.press/v37/ioffe15.html', excerpt: '“This slows down the training”', question: '¿Qué tipo de afirmación es la explicación causal en su contexto?', answer: 'mecanismo', evidence: 'El texto relaciona cambios de distribución de entradas con entrenamiento lento. Una mejora empírica por sí sola no identifica la causa.' },
  { source: 'ResNet', url: 'https://arxiv.org/abs/1512.03385', excerpt: '“3.57% error on the ImageNet test set”', question: '¿Qué demuestra como mínimo ese resultado concreto?', answer: 'existencia', evidence: 'El resumen atribuye la cifra a un ensemble. Demuestra un resultado obtenido bajo esas condiciones, no que todos los modelos individuales lo alcancen.' },
  { source: 'ResNet', url: 'https://arxiv.org/abs/1512.03385', excerpt: '“many visual recognition tasks”', question: '¿Qué aspecto subraya el alcance de esta expresión?', answer: 'generalidad', evidence: 'La expresión invita a examinar la variedad de tareas cubiertas. Los experimentos informados delimitan la evidencia disponible, no todas las tareas posibles.' },
  { source: 'Lottery Ticket', url: 'https://arxiv.org/abs/1803.03635', excerpt: '“contain subnetworks”', question: '¿Qué forma tiene la hipótesis sobre esos objetos?', answer: 'existencia', evidence: 'El trabajo identifica subredes con inicializaciones concretas y estudia arquitecturas y datos determinados; no demuestra que cualquier subred funcione.' },
];
const OPTIONS: { value: Kind; label: string }[] = [
  { value: 'none', label: 'Elige una categoría' }, { value: 'existencia', label: 'Existencia' },
  { value: 'comparacion', label: 'Comparación' }, { value: 'mecanismo', label: 'Mecanismo' },
  { value: 'generalidad', label: 'Generalidad' }, { value: 'garantia', label: 'Garantía' },
];

/** Clasifica aspectos concretos de fragmentos de resúmenes y revisa el alcance de la evidencia. */
export default function ClaimSorter({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<Kind>('none');
  const item = CASES[index];
  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra el fragmento a una categoría o pulsa una caja. Revisa la evidencia y el alcance.")}
    onReset={() => { setIndex(0); setChoice('none'); }}
    controls={<Button onClick={() => { setIndex((index + 1) % CASES.length); setChoice('none'); }}>{""}{tr("Siguiente fragmento")}{""}</Button>}>
    <p style={{ color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{index + 1} {tr("de")} {CASES.length} · <a href={item.url} target="_blank" rel="noreferrer">{item.source}{""}{tr(", resumen original")}{""}</a></p>
    <blockquote draggable onDragStart={(event) => event.dataTransfer.setData('text/plain', item.excerpt)}
      style={{ margin: '0.5rem 0', padding: '0.5rem 0.8rem', borderLeft: '3px solid var(--line-strong)', cursor: 'grab' }}>{item.excerpt}</blockquote>
    <p>{tr(item.question)}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.7rem' }}>
      {OPTIONS.filter(option => option.value !== 'none').map(option => <button key={option.value} type="button"
        aria-pressed={choice === option.value} onClick={() => setChoice(option.value)}
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); setChoice(option.value); }}
        style={{ padding: '0.5rem 0.7rem', color: 'var(--ink)', background: choice === option.value ? 'var(--accent-soft)' : 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-sm)', cursor: 'pointer' }}>
        {tr(option.label)}
      </button>)}
    </div>
    {choice !== 'none' && <Callout tone={choice === item.answer ? 'good' : 'info'}>
      {choice === item.answer ? tr("La categoría elegida encaja con el aspecto preguntado. ") : tr("Revisa el aspecto preguntado: ")}
      {tr(item.evidence)}
    </Callout>}
    <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{""}{tr("Una frase puede sostener más de un tipo de afirmación; aquí clasificas el aspecto indicado, no el artículo entero.")}{""}</p>
  </Widget>;
}
