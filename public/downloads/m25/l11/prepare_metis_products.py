"""Preparar particiones METIS reproducibles de ogbn-products en Windows.

Requiere la caché oficial OGB ya procesada y ORYON_PRODUCTS_ROOT apuntando a su carpeta.
Descarga el ejecutable conda-forge de METIS 5.1.0 (Apache-2.0), comprueba hashes,
reserva 64 MiB de pila en una copia y genera un grafo simple sin bucles.
El proceso requiere varios GB de RAM y disco y puede tardar minutos.
"""
import hashlib,os,struct,subprocess,tarfile,urllib.request
from pathlib import Path
import numpy as np
import torch
from scipy import sparse
from torch_geometric.data import Data
from torch_geometric.data.data import DataEdgeAttr,DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
from ogb.nodeproppred import PygNodePropPredDataset

if os.name!='nt':raise RuntimeError('Este preparador usa gpmetis.exe de Windows; en otros sistemas usa METIS compatible.')
root=Path(os.environ['ORYON_PRODUCTS_ROOT']).resolve(); root.mkdir(parents=True,exist_ok=True)
processed=root/'ogbn_products'/'processed'/'geometric_data_processed.pt'
if not processed.exists():raise FileNotFoundError('Descarga y procesa ogbn-products con OGB antes de preparar las particiones')
url='https://conda.anaconda.org/conda-forge/win-64/metis-5.1.0-h0e60522_1006.tar.bz2'
archive=root/'metis-5.1.0-win64.tar.bz2'
if not archive.exists():urllib.request.urlretrieve(url,archive)
sha=lambda b:hashlib.sha256(b).hexdigest()
if sha(archive.read_bytes())!='8c5dbd56c3f365e8172717bd8c51264e09c3515b099d6e1dce90f85742a0a2f7':raise ValueError('Hash del paquete METIS no coincide')
with tarfile.open(archive,'r:bz2') as t:
    original=t.extractfile('Library/bin/gpmetis.exe').read();license_text=t.extractfile('info/licenses/LICENSE.txt').read()
if sha(original)!='5c9ba6a3534bd0ccd8874db0c552f2abdc594d6da29cc930f0fd2ce44265638e':raise ValueError('Hash de gpmetis original no coincide')
(root/'gpmetis-original.exe').write_bytes(original);(root/'METIS-LICENSE.txt').write_bytes(license_text)
b=bytearray(original);o=struct.unpack_from('<I',b,0x3c)[0]
assert b[o:o+4]==b'PE\0\0' and struct.unpack_from('<H',b,o+24)[0]==0x20b and struct.unpack_from('<Q',b,o+24+72)[0]==1048576
struct.pack_into('<Q',b,o+24+72,64*1024*1024)
assert sha(b)=='88de3eeec72df92b3366d19dc3f957bcea63c7e4f172840323e24772c3299edc'
exe=root/'gpmetis-stack64.exe';exe.write_bytes(b)

path=root/'products-metis.graph'; parts=Path(str(path)+'.part.1500')
if not path.exists():
    with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]):graph=PygNodePropPredDataset(name='ogbn-products',root=str(root))[0]
    n=graph.num_nodes;edge=graph.edge_index.numpy();mask=edge[0]!=edge[1];rows=edge[0,mask].astype(np.int32);cols=edge[1,mask].astype(np.int32);del graph,edge,mask
    A=sparse.coo_matrix((np.ones(len(rows),dtype=np.uint8),(rows,cols)),shape=(n,n)).tocsr();del rows,cols
    A.sum_duplicates();A.data[:]=1;A.sort_indices();assert A.nnz%2==0
    with path.open('w',encoding='ascii',buffering=1024*1024) as f:
        f.write(f'{n} {A.nnz//2}\n')
        for i in range(n):f.write(' '.join(map(str,A.indices[A.indptr[i]:A.indptr[i+1]]+1))+'\n')
    del A
if not parts.exists():subprocess.run([str(exe),'-seed=42',str(path),'1500'],check=True)
membership=np.loadtxt(parts,dtype=np.int32);counts=np.bincount(membership,minlength=1500)
if len(membership)!=2449029 or len(counts)!=1500 or counts.min()==0:raise ValueError('Asignación incompatible')
cut=0;degree=0
with path.open(encoding='ascii') as f:
    n,m=map(int,next(f).split());assert n==len(membership)
    for i,line in enumerate(f):
        neighbors=np.fromstring(line,sep=' ',dtype=np.int32)-1 if line.strip() else np.empty(0,dtype=np.int32)
        degree+=len(neighbors);cut+=np.count_nonzero(membership[neighbors]!=membership[i])
assert degree==2*m and cut%2==0
print('asignación',parts,'SHA256',sha(parts.read_bytes()),'tamaño min/max',counts.min(),counts.max(),'balance máximo',counts.max()/counts.mean(),'corte',cut//2)
