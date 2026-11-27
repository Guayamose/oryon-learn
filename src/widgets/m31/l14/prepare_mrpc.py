"""Codifica GLUE MRPC en características binarias de hash sin distribuir frases originales."""
import base64, io, json, zlib
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.linear_model import SGDClassifier
from sklearn.metrics import accuracy_score

def prepare(train_path,dev_path):
    train=pd.read_parquet(train_path);dev=pd.read_parquet(dev_path)
    vectorizer=HashingVectorizer(n_features=256,alternate_sign=False,norm=None,binary=True)
    result={}
    for name,frame in [('train',train),('dev',dev)]:
        result[name+'_a']=vectorizer.transform(frame['sentence1']).toarray().astype(np.uint8)
        result[name+'_b']=vectorizer.transform(frame['sentence2']).toarray().astype(np.uint8)
        result[name+'_y']=frame['label'].to_numpy(dtype=np.uint8)
    buf=io.BytesIO();np.savez_compressed(buf,**result)
    return result,base64.b64encode(buf.getvalue()).decode('ascii')

def features(a,b):
    return np.hstack([a,b,np.abs(a.astype(np.int8)-b.astype(np.int8)),a*b]).astype(float)

if __name__=='__main__':
    import sys
    arrays,encoded=prepare(sys.argv[1],sys.argv[2])
    Path('mrpc_features.b64').write_text(encoded,encoding='ascii')
    a,b,y=arrays['train_a'],arrays['train_b'],arrays['train_y'];ad,bd,yd=arrays['dev_a'],arrays['dev_b'],arrays['dev_y']
    print('formas train/dev',len(y),len(yd),'etiquetas',np.bincount(y),np.bincount(yd),'base64',len(encoded))
    for name,X,Xdev in [('solo primera',a,ad),('par hash',features(a,b),features(ad,bd))]:
        clf=SGDClassifier(loss='log_loss',alpha=.001,max_iter=1000,tol=.001,random_state=31)
        clf.fit(X,y);p=clf.predict_proba(Xdev)
        print(name,'accuracy',accuracy_score(yd,p.argmax(axis=1)),'prob shape',p.shape)
    print('mayoritaria',max(np.mean(yd==0),np.mean(yd==1)))
