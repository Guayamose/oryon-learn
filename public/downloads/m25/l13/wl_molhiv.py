"""WL lineal disperso y SVM en el split scaffold oficial de ogbg-molhiv.

python wl_molhiv.py --root dataset --repetitions 10
Las firmas usan SHA-256 determinista (colisiones teóricamente posibles).
El vocabulario se ajusta exclusivamente con grafos de entrenamiento.
"""
import argparse, hashlib
from collections import Counter
import numpy as np, torch
from torch_geometric.data.data import Data,DataEdgeAttr,DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
from ogb.graphproppred import PygGraphPropPredDataset,Evaluator
from sklearn.feature_extraction import DictVectorizer
from sklearn.preprocessing import normalize
from sklearn.svm import LinearSVC

parser=argparse.ArgumentParser();parser.add_argument('--root',default='dataset');parser.add_argument('--repetitions',type=int,default=10);args=parser.parse_args()
with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]):
    dataset=PygGraphPropPredDataset(name='ogbg-molhiv',root=args.root)
split=dataset.get_idx_split(); evaluator=Evaluator(name='ogbg-molhiv')
def digest(value): return hashlib.sha256(repr(value).encode('ascii')).hexdigest()
def features(g):
    colors=[digest(tuple(map(int,row))) for row in g.x.tolist()]; neighbors=[[] for _ in colors]
    for src,dst in g.edge_index.t().tolist(): neighbors[dst].append(src)
    out=Counter()
    for t in range(3):
        out.update(f'{t}:{c}' for c in colors)
        colors=[digest((colors[v],tuple(sorted(colors[u] for u in neighbors[v])))) for v in range(len(colors))]
    return dict(out)
rows=[features(g) for g in dataset]; y=np.array([int(g.y.item()) for g in dataset]); train=split['train'].numpy(); valid=split['valid'].numpy(); test=split['test'].numpy()
vectorizer=DictVectorizer(); Xtrain=normalize(vectorizer.fit_transform([rows[i] for i in train])); Xval=normalize(vectorizer.transform([rows[i] for i in valid])); Xtest=normalize(vectorizer.transform([rows[i] for i in test]));out=[]
def auc(indices,scores): return evaluator.eval({'y_true':y[indices,None],'y_pred':scores.reshape(-1,1)})['rocauc']
for rep in range(args.repetitions):
    candidates=[]
    for c in (.01,1.):
        model=LinearSVC(C=c,dual='auto',random_state=100+rep).fit(Xtrain,y[train]);candidates.append((auc(valid,model.decision_function(Xval)),c,model))
    val,c,model=max(candidates,key=lambda x:(x[0],-x[1]));test_auc=auc(test,model.decision_function(Xtest));out.append(test_auc)
    print('semilla',100+rep,'C',c,'validación',round(val,5),'test',round(test_auc,5),flush=True)
print('RESUMEN WL molhiv n',len(out),'media',round(float(np.mean(out)),5),'desviación poblacional',round(float(np.std(out)),5),'atributos',Xtrain.shape[1],flush=True)
