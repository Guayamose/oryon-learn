"""Generate a reproducible probe/control and concept-erasure example.

Runs locally with NumPy and scikit-learn. Types are repeated between train and
test intentionally: the control measures memorization of type assignments.
"""
import json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import accuracy_score
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline

rng=np.random.default_rng(14)
types=120; repeats=8; d=24
identity=rng.normal(size=(types,d))
task=(identity[:,0]+.7*identity[:,1]>0).astype(int)
control=rng.integers(0,2,size=types)
ids=np.repeat(np.arange(types),repeats)
X=identity[ids]+rng.normal(scale=.25,size=(len(ids),d))
train=(np.tile(np.arange(repeats),types)<6)
curves=[]
for width in [0,16,64,256]:
    row={'width':width}
    for name,target in [('task',task),('control',control)]:
        if width==0:
            probe=make_pipeline(StandardScaler(),LogisticRegression(C=1,max_iter=1000,random_state=14))
        else:
            probe=make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(width,),alpha=.001,
                max_iter=300,random_state=14,early_stopping=False))
        probe.fit(X[train],target[ids[train]])
        row[name]=float(accuracy_score(target[ids[~train]],probe.predict(X[~train])))
    row['selectivity']=row['task']-row['control'];curves.append(row)

# A population with equal conditional means but different variances. Linear
# squared-loss prediction cannot beat a constant; a nonlinear classifier can.
z=rng.integers(0,2,2400)
angles=rng.uniform(0,2*np.pi,len(z));radius=np.where(z==0,1.,2.)+rng.normal(0,.08,len(z))
points=np.c_[radius*np.cos(angles),radius*np.sin(angles),rng.normal(0,.15,len(z))]
points[:,2]+=1.5*z
split=np.arange(len(z))%3!=0
mean=points[split].mean(0);centered=points[split]-mean
cov=centered.T@centered/len(centered)
cross=centered.T@(z[split]-z[split].mean())/len(centered)
# Binary LEACE: erase whitened covariance with label and unwhiten.
eig,U=np.linalg.eigh(cov);sqrt=(U*np.sqrt(eig))@U.T;invsqrt=(U/np.sqrt(eig))@U.T
direction=invsqrt@cross;direction/=np.linalg.norm(direction)
P=np.eye(3)-np.outer(direction,direction)
erased=(points-mean)@invsqrt@P@sqrt+mean
scores={}
for label,A in [('original',points),('erased',erased)]:
    for kind,model in [('linear',LogisticRegression(max_iter=1000)),('nonlinear',
       MLPClassifier(hidden_layer_sizes=(32,),max_iter=500,random_state=14))]:
        model.fit(A[split],z[split]);scores[f'{label}_{kind}']=float(model.score(A[~split],z[~split]))
payload={'seed':14,'type_count':types,'train_occurrences':int(train.sum()),
 'test_occurrences':int((~train).sum()),'curves':curves,'erasure_scores':scores,
 'points':points[::20].round(4).tolist(),'erased':erased[::20].round(4).tolist(),
 'labels':z[::20].tolist(),'covariance_after':float(np.linalg.norm((erased[split]-erased[split].mean(0)).T@(z[split]-z[split].mean())/split.sum()))}
Path(__file__).with_name('probe-data.json').write_text(json.dumps(payload,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in payload.items() if k not in ('points','erased','labels')},indent=2))
