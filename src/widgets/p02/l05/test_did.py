"""Equivalencia dos por dos, errores agrupados y descomposición."""
import numpy as np
import statsmodels.formula.api as smf
from did import panel,twfe,bacon,att_gt

p=panel();estimate,se,weights=twfe(p);rows=bacon(p)
assert np.isclose(sum(r['weight'] for r in rows),1)
assert all(r['weight']>=0 for r in rows)
assert np.isclose(sum(r['weight']*r['estimate'] for r in rows),estimate)
assert (weights.w<0).any()
q=p[p.cohort.isin([0,6]) & p.time.isin([5,6])].copy()
small_ids=q.groupby('cohort').id.unique().apply(lambda a:a[:8]).explode().astype(int)
q=q[q.id.isin(small_ids)].copy();b,s,_=twfe(q)
assert np.isclose(b,att_gt(q,6,6))
ref=smf.ols('y ~ treated + C(id) + C(time)',data=q).fit(cov_type='cluster',cov_kwds={'groups':q.id,'use_correction':False})
assert np.isclose(b,ref.params['treated']) and np.isclose(s,ref.bse['treated'])
print('2×2, error agrupado y suma Bacon: verificados')
