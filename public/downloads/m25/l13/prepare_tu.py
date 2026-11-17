"""Exporta etiquetas de nodo y aristas TU para el laboratorio en Pyodide."""
import argparse,json
from pathlib import Path
import torch
from torch_geometric.datasets import TUDataset
from torch_geometric.data.data import Data,DataEdgeAttr,DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
parser=argparse.ArgumentParser();parser.add_argument('--root',default='dataset');parser.add_argument('--out',default='.');args=parser.parse_args()
for name in ('MUTAG','PROTEINS'):
    with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]): ds=TUDataset(args.root,name)
    graphs=[]
    for g in ds:
        edges=sorted({(min(u,v),max(u,v)) for u,v in g.edge_index.t().tolist() if u!=v})
        graphs.append({'n':g.num_nodes,'edges':edges,'x':[int(x.argmax()) for x in g.x], 'y':int(g.y.item())})
    path=Path(args.out)/f'{name.lower()}.json';path.write_text(json.dumps(graphs,separators=(',',':')),encoding='utf-8')
    print(name,len(graphs),'bytes',path.stat().st_size)
