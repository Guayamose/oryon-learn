"""Dígitos reales, modelo fijo y 1000 particiones de calibración/test."""
from sklearn.datasets import load_digits
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
digits=load_digits();D=digits.data;labels=digits.target
train,pool=train_test_split(np.arange(len(labels)),train_size=800,random_state=30,stratify=labels)
classifier=make_pipeline(StandardScaler(),LogisticRegression(max_iter=400)).fit(D[train],labels[train]);probs=classifier.predict_proba(D[pool]);target=labels[pool]
rg=np.random.default_rng(30);u=rg.random(len(pool));score_all={name:class_scores(probs,u,name,.02,3) for name in ('lac','aps','raps')}
cov={name:[] for name in score_all};sizes={name:[] for name in score_all};difficult={name:[] for name in score_all}
for _ in range(1000):
    ix=rg.permutation(len(pool));cal=ix[:400];test=ix[400:]
    for name,S in score_all.items():
        q=qhat(S[cal,target[cal]],.1);sets=S[test]<=q;covered=sets[np.arange(len(test)),target[test]]
        cov[name].append(covered.mean());sizes[name].append(sets.sum(1).mean());hard=probs[test].max(1)<.8
        if hard.any():difficult[name].append(covered[hard].mean())
for name in score_all:print(name,'cobertura',np.mean(cov[name]),'tamaño',np.mean(sizes[name]),'cobertura difícil',np.mean(difficult[name]))
