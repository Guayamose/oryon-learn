"""Extrae el primer ejemplo de test de la caché uoft-cs/cifar10 a un JSON autónomo."""
import glob
import hashlib
import io
import json
import os
from pathlib import Path
import pyarrow.ipc as ipc
from PIL import Image

pattern=os.path.join(os.environ['USERPROFILE'],'.cache','huggingface','datasets','uoft-cs___cifar10','plain_text','0.0.0','*','cifar10-test.arrow')
paths=glob.glob(pattern)
if len(paths)!=1:
    raise FileNotFoundError('Se necesita la caché local del conjunto uoft-cs/cifar10 test')
with ipc.open_stream(paths[0]) as stream:
    batch=stream.read_next_batch()
    raw=batch.column('img')[0].as_py()['bytes']
    label=batch.column('label')[0].as_py()
image=Image.open(io.BytesIO(raw)).convert('RGB')
assert image.size==(32,32)
rgb=list(image.tobytes())
data={'source':'uoft-cs/cifar10, primer ejemplo de test','source_url':'https://www.cs.toronto.edu/~kriz/cifar.html','test_index':0,'class_id':label,'width':32,'height':32,'sha256_png':hashlib.sha256(raw).hexdigest(),'sha256_rgb':hashlib.sha256(bytes(rgb)).hexdigest(),'rgb':rgb}
Path(__file__).with_name('cifar-test-0.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print('CIFAR-10 test, índice 0, clase',label,'SHA-256 RGB',data['sha256_rgb'])
