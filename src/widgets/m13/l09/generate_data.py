"""Split reproducible de Wisconsin Diagnostic Breast Cancer, dos atributos."""
import json
from pathlib import Path
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.datasets import make_moons
x,y=load_breast_cancer(return_X_y=True)
tr,te=train_test_split(list(range(len(y))),test_size=.5,stratify=y,random_state=1309)
out={'source':'sklearn.datasets.load_breast_cancer, features 0 and 20, split stratified random_state=1309',
     'train':[[float(x[i,0]),float(x[i,20]),int(2*y[i]-1)] for i in tr],
     'test':[[float(x[i,0]),float(x[i,20]),int(2*y[i]-1)] for i in te]}
Path(__file__).with_name('breast-cancer.json').write_text(json.dumps(out,ensure_ascii=False),encoding='utf-8')
X,Y=make_moons(n_samples=1040,noise=.22,random_state=1)
moon={'source':'make_moons, ruido .22 y semilla 1; los primeros 40 entrenan y los otros 1000 son test',
      'train':[[float(x[0]),float(x[1]),int(2*y-1)] for x,y in zip(X[:40],Y[:40])],
      'test':[[float(x[0]),float(x[1]),int(2*y-1)] for x,y in zip(X[40:],Y[40:])]}
Path(__file__).with_name('moons.json').write_text(json.dumps(moon,ensure_ascii=False),encoding='utf-8')
