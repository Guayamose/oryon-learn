"""Prototipo de acceso perezoso a CPG por offsets; no inicia entrenamientos."""
import hashlib
import json
from pathlib import Path
import re
import torch
from torch_geometric.data import Data

TOKEN = re.compile(r'[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]')
BUCKETS = 8192
RELATIONS = {'AST':0,'CFG':1,'REACHING_DEF':2}
def bucket(text):
    return int.from_bytes(hashlib.blake2b(text.encode('utf-8'),digest_size=8).digest(),'little') % BUCKETS
def make_data(graph, label):
    feat=[]
    for node in graph['nodes']:
        tokens=TOKEN.findall(node.get('code',''))[:8]
        feat.append([bucket('kind:'+node['kind'])]+[bucket('token:'+v) for v in tokens]+[BUCKETS]*(8-len(tokens)))
    if not feat: return None
    edges=[]; types=[]
    for s,t,relation in graph['edges']:
        if relation in RELATIONS:
            edges.extend([(s,t),(t,s)]); types.extend([RELATIONS[relation],RELATIONS[relation]+3])
    index=torch.tensor(edges,dtype=torch.long).T.contiguous() if edges else torch.empty((2,0),dtype=torch.long)
    return Data(x=torch.tensor(feat,dtype=torch.long),edge_index=index,edge_type=torch.tensor(types,dtype=torch.long),
                y=torch.tensor([label],dtype=torch.float32),idx=torch.tensor([int(graph['index'])]))

class OffsetStore:
    def __init__(self, graph_dir, manifest, labels, selected=None):
        self.files=sorted(Path(graph_dir).glob('*.jsonl'))
        self.labels=labels
        self.locations={}; self.handles={}
        allow=None if selected is None else set(selected)
        seen=set()
        actual={}
        for file_number,path in enumerate(self.files):
            digest=hashlib.sha256()
            with path.open('rb') as stream:
                while True:
                    position=stream.tell(); line=stream.readline()
                    if not line: break
                    digest.update(line)
                    graph=json.loads(line); index=int(graph['index'])
                    if index in seen or not 0 <= index < len(labels): raise ValueError('Índice duplicado o inválido')
                    seen.add(index)
                    if allow is not None and index not in allow: continue
                    if graph['nodes']: self.locations[index]=(file_number,position,len(line))
            actual[path.name]=digest.hexdigest()
        if actual != manifest['graph_sha256']: raise ValueError('Hashes de grafos incompatibles')
        if allow is not None and set(self.locations) != allow: raise ValueError('Faltan grafos seleccionados')
    def get(self,index):
        file_number,position,length=self.locations[index]
        if file_number not in self.handles: self.handles[file_number]=self.files[file_number].open('rb')
        stream=self.handles[file_number];stream.seek(position);line=stream.read(length)
        if len(line)!=length: raise ValueError('Lectura de grafo incompleta')
        graph=json.loads(line)
        if int(graph['index'])!=index: raise ValueError('Offset de otro grafo')
        return make_data(graph,self.labels[index])
    def close(self):
        for stream in self.handles.values(): stream.close()
        self.handles.clear()

class OffsetDataset(torch.utils.data.Dataset):
    def __init__(self, store, indices): self.store,self.indices=store,list(indices)
    def __len__(self): return len(self.indices)
    def __getitem__(self, index): return self.store.get(self.indices[index])
