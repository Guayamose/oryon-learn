"""Plan fechado, ajuste gráfico y prueba de una implicación observable del DAG."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
import networkx as nx
import pandas as pd
from dowhy import CausalModel
from causal_graph import d_separated, minimal_backdoor_sets
from nsw_data import load_data
from save_plan import write_plan


def conditional_permutation(data, draws=999, seed=201):
    """Asociación residual de edad y tratamiento al permutar dentro de educación exacta."""
    group = data.groupby('education', sort=True).indices
    age = data['age'].to_numpy(float)
    treatment = data['treat'].to_numpy(float)
    residual_age = np.empty_like(age)
    residual_t = np.empty_like(treatment)
    for ix in group.values():
        residual_age[ix] = age[ix] - age[ix].mean()
        residual_t[ix] = treatment[ix] - treatment[ix].mean()
    observed = float(np.dot(residual_age, residual_t))
    rng = np.random.default_rng(seed)
    null = []
    for _ in range(draws):
        permuted = residual_t.copy()
        for ix in group.values(): permuted[ix] = rng.permutation(residual_t[ix])
        null.append(float(np.dot(residual_age, permuted)))
    pvalue = (1 + sum(abs(x) >= abs(observed) for x in null))/(draws+1)
    return observed, pvalue


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--project', default='causal_project')
    args = parser.parse_args()
    project = Path(args.project)
    project.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    plan = project / f'plan_{stamp}.json'
    print('Plan previo:', plan, 'SHA-256:', write_plan(plan))
    graph = nx.DiGraph([('age','education'),('education','re75'),('education','treat'),
                       ('education','re78'),('re75','treat'),('re75','re78'),('treat','re78')])
    print('Conjuntos mínimos:', minimal_backdoor_sets(graph,'treat','re78',graph.nodes))
    print('Edad separada de tratamiento dada educación:', d_separated(graph,{'age'},{'treat'},{'education'}))
    skeleton = pd.DataFrame({name:[0.,1.,2.,3.] for name in graph.nodes})
    model = CausalModel(data=skeleton, treatment='treat', outcome='re78', graph=graph)
    identified = model.identify_effect(method_name='minimal-adjustment')
    reference = set(identified.get_backdoor_variables())
    assert reference == {'education','re75'}
    print('DoWhy, ajuste mínimo:', sorted(reference))
    experimental, observational = load_data(project / 'data')
    print('Filas experimental, observacional:',len(experimental),len(observational))
    stat,pvalue = conditional_permutation(observational)
    print('Prueba permutación edad-tratamiento dada educación: estadístico',round(stat,3),'p',pvalue)
    print('La prueba evalúa una asociación concreta, no demuestra ausencia de confusión ni valida el DAG.')


if __name__ == '__main__':
    main()
