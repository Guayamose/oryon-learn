"""Fixture determinista de dígitos para el interactivo binario autocontenido."""
import json
from pathlib import Path
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
X,y=load_digits(return_X_y=True)
tr,te=train_test_split(range(len(y)),test_size=.3,stratify=y,random_state=16)
data={'train':[[list(map(int,X[i])),int(y[i]==0)] for i in tr[:600]],
      'test':[[list(map(int,X[i])),int(y[i]==0)] for i in te[:250]]}
Path('digit-fixture.json').write_text(json.dumps(data),encoding='utf-8')
