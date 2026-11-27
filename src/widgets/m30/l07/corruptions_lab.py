"""Quince corrupciones en dígitos: dos modelos propios y datos de la figura.

Requiere numpy, scipy, scikit-learn, pillow e imagecorruptions 1.1.2.
Escribe corruption-results.json en el directorio actual. El dataset empaquetado
de sklearn no requiere descargas y se divide antes de ajustar los dos modelos.
"""
import base64,io,json,os
from pathlib import Path
import numpy as np
from PIL import Image
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier
import imagecorruptions.corruptions as corr
from imagecorruptions import corrupt,get_corruption_names

# Adaptaciones de compatibilidad: equivalentes a las opciones antiguas de skimage.
original_gaussian=corr.gaussian
def gaussian_compat(x,*args,multichannel=None,**kwargs):
 if multichannel is not None: kwargs['channel_axis']=-1 if multichannel else None
 return original_gaussian(x,*args,**kwargs)
corr.gaussian=gaussian_compat
if not hasattr(np,'float_'): np.float_=np.float64
# skimage 0.26 crea un generador independiente si no se le pasa rng. Vincúlalo
# a la semilla del caso para que el ruido sal y pimienta también sea reproducible.
original_random_noise=corr.sk.util.random_noise
def random_noise_compat(x,*args,**kwargs):
 kwargs['rng']=int(np.random.randint(0,2**32,dtype=np.uint32))
 return original_random_noise(x,*args,**kwargs)
corr.sk.util.random_noise=random_noise_compat

X,y=load_digits(return_X_y=True)
train,test=train_test_split(np.arange(len(y)),test_size=.25,stratify=y,random_state=17)
X=X/16
model_seed=int(os.environ.get('CORR_MODEL_SEED','31'))
output_path=Path(os.environ.get('CORR_OUTPUT','corruption-results.json'))
models=[LogisticRegression(max_iter=500,random_state=model_seed),MLPClassifier(hidden_layer_sizes=(48,),max_iter=250,random_state=model_seed)]
for m in models: m.fit(X[train],y[train])
clean=[float(np.mean(m.predict(X[test])!=y[test])) for m in models]
print('errores limpios',clean,flush=True)
only=os.environ.get('CORR_ONLY')
result=(json.loads(output_path.read_text(encoding='utf-8')) if only else
        {'models':['Logística','MLP'],'model_seed':model_seed,'clean':clean,'n_test':len(test),'sample_label':int(y[test[0]]),'corruptions':{}})
names=get_corruption_names()
for ni,name in enumerate(names):
 if only and name!=only: continue
 rows=[]
 for level in range(1,6):
  altered=[];first=None
  for j,index in enumerate(test):
   raw=np.uint8(np.round(X[index].reshape(8,8)*255));rgb=np.repeat(raw[:,:,None],3,axis=2)
   image=Image.fromarray(rgb).resize((32,32),Image.Resampling.BICUBIC)
   np.random.seed(100000*ni+10000*level+j)
   image=corrupt(np.array(image),corruption_name=name,severity=level)
   if first is None:
    buf=io.BytesIO();Image.fromarray(image).save(buf,format='PNG');first=base64.b64encode(buf.getvalue()).decode('ascii')
   gray=Image.fromarray(image).convert('L').resize((8,8),Image.Resampling.BICUBIC)
   altered.append(np.asarray(gray,dtype=np.float64).reshape(-1)/255)
  altered=np.asarray(altered);errors=[];predictions=[]
  for m in models:
   probabilities=m.predict_proba(altered);pred=probabilities.argmax(1)
   errors.append(float(np.mean(pred!=y[test])))
   predictions.append({'label':int(pred[0]),'confidence':float(probabilities[0,pred[0]])})
  rows.append({'severity':level,'errors':errors,'predictions':predictions,'png':first})
  print(name,level,errors,flush=True)
 result['corruptions'][name]=rows
 output_path.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')

names=list(result['corruptions']); absolute=[];relative=[]
for name in names:
 rows=result['corruptions'][name];ref=sum(r['errors'][0] for r in rows);candidate=sum(r['errors'][1] for r in rows)
 absolute.append(candidate/ref if ref else float('nan'))
 den=ref-5*clean[0];num=candidate-5*clean[1]
 relative.append(num/den if den>0 else float('nan'))
print('mCE respecto a la logística',float(np.mean(absolute)))
print('mCE relativo; denominadores positivos',sum(np.isfinite(relative)),'de',len(relative),np.nanmean(relative))
