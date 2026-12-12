"""Tablas exploratorias para researchkit; no garantizan equivalencia ni selección válida."""
import math
import numpy as np
from scipy import stats


def paired_p(a, b):
    d = np.asarray(a, dtype=float) - np.asarray(b, dtype=float)
    if np.all(d == d[0]):
        return 1.0 if d[0] == 0 else 0.0
    return float(stats.ttest_1samp(d, 0).pvalue)


def tied_best_group(scores, alpha=0.05):
    if (not 0 < alpha < 1 or scores.shape[0] < 2 or scores.shape[1] < 1
            or not scores.columns.is_unique or not scores.index.is_unique
            or not np.isfinite(scores.to_numpy(dtype=float)).all()):
        raise ValueError('Se requieren al menos dos pares completos y 0 < alpha < 1')
    best = scores.mean().idxmax()
    comparisons = [(name, paired_p(scores[best], scores[name]))
                   for name in scores.columns if name != best]
    ordered = sorted(comparisons, key=lambda pair: pair[1])
    rejected = set()
    for rank, (name, p) in enumerate(ordered):
        if p <= alpha / (len(ordered) - rank):
            rejected.add(name)
        else:
            break
    return set(scores.columns) - rejected


def table_latex(frame, alpha=0.05):
    """Tabla booktabs; requiere pares completos, etiquetas LaTeX controladas y métrica mayor es mejor."""
    if frame.duplicated(['tarea', 'semilla', 'metodo']).any():
        raise ValueError('Hay filas duplicadas')
    lines = [r'\begin{tabular}{ll}', r'\toprule',
             r'Método y tarea & Media e IC 95\% \\', r'\midrule']
    counts = []
    for task, group in frame.groupby('tarea', sort=True):
        wide = group.pivot(index='semilla', columns='metodo', values='score')
        counts.append(f'{task}: n={len(wide)}')
        keep = tied_best_group(wide, alpha)
        for name in wide.columns:
            values = wide[name].to_numpy()
            se = stats.sem(values)
            half = stats.t.ppf(0.975, len(values)-1) * se
            if not math.isfinite(se):
                raise ValueError('El error estándar debe ser finito')
            if se > 0:
                order = math.floor(math.log10(se))
                if round(se, -order) >= 10**(order + 1):
                    order += 1
                digits = -order
            else:
                digits = 2
            places = max(0, digits)
            mean_text = f'{round(values.mean(), digits):.{places}f}'
            interval_text = f'[{round(values.mean()-half, digits):.{places}f}, {round(values.mean()+half, digits):.{places}f}]'
            label = f'{name} ({task})' + ('*' if name in keep else '')
            lines.append(f'{label} & {mean_text} {interval_text} ' + r'\\')
    lines.extend([r'\bottomrule', r'\end{tabular}',
                  r'{\par\smallskip\footnotesize Medias e intervalos t del 95\%; ' + ', '.join(counts)
                  + r'. *: no rechazo exploratorio pareado con Holm frente al máximo observado, no equivalencia.\par}'])
    return '\n'.join(lines)
