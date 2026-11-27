"""Continue the documented GAT CPU experiment with bounded edge messages.

The checkpoint must originate from the explicitly verified epoch-2 migration;
the unmodified benchmark continues to validate graph, settings and source.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import sys
import torch
from torch_geometric.nn import GATConv
from gat_blocked_kernel import chunked

p=argparse.ArgumentParser()
p.add_argument('--checkpoint',required=True)
p.add_argument('--origin-checkpoint',required=True)
p.add_argument('--migration',required=True)
p.add_argument('--output',required=True)
args=p.parse_args()
checkpoint=Path(args.checkpoint)
origin=Path(args.origin_checkpoint)
benchmark=Path('public/downloads/p04/l03/benchmark.py')
kernel=Path(__file__).with_name('gat_blocked_kernel.py')
runner=Path(__file__)
digest=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
migration=json.loads(Path(args.migration).read_text(encoding='utf-8'))
state=torch.load(checkpoint,map_location='cpu',weights_only=True)
original_sha=digest(origin); kernel_sha=digest(kernel); runner_sha=digest(runner)
assert original_sha==migration['original_checkpoint_sha256']==migration['copied_checkpoint_sha256']
assert kernel_sha==migration['experimental_kernel_sha256']
assert state['source_hash']==digest(benchmark)==migration['original_source_sha256']
assert state['identity']==migration['dataset_identity_sha256']
assert state['torch']==str(torch.__version__)==migration['torch']
assert state['device']=='cpu'==migration['device']
assert state['config']==migration['config']=={'strategy':'full','model':'gat','epochs':100,'patience':15,'seeds':5}
provenance=state['experimental_kernel']
assert provenance['kernel_sha256']==kernel_sha and provenance['origin_checkpoint_sha256']==original_sha
if 'continuation_runner_sha256' in provenance:
    assert provenance['continuation_runner_sha256']==runner_sha
    assert provenance['first_epoch_wrapper_sha256']==migration['experimental_wrapper_sha256']
else:
    assert provenance['wrapper_sha256']==migration['experimental_wrapper_sha256']
    assert state['seed']==0 and state['epoch']==2
    assert digest(checkpoint)=='698c27e1746bc3c4ea4887e0be71d60079bd6a45dd846496f10ea4be62e23f91'
provenance={'name':'checkpointed-edge-chunks-cpu','chunk_size':65536,'kernel_sha256':kernel_sha,
            'first_epoch_wrapper_sha256':migration['experimental_wrapper_sha256'],
            'continuation_runner_sha256':runner_sha,'origin_checkpoint_sha256':original_sha}
manifest=checkpoint.with_name(checkpoint.name+'.runner.json')
if manifest.exists():
    assert json.loads(manifest.read_text(encoding='utf-8'))==provenance
else:
    manifest.write_text(json.dumps(provenance,indent=2),encoding='utf-8')

old_forward=GATConv.forward
def forward(self,x,edge_index,edge_attr=None,size=None,return_attention_weights=None):
    if self.training and torch.is_grad_enabled():
        assert edge_attr is None and size is None and return_attention_weights is None and isinstance(x,torch.Tensor)
        return chunked(self,x,edge_index,65536)
    return old_forward(self,x,edge_index,edge_attr,size,return_attention_weights)
GATConv.forward=forward
old_save=torch.save
def save_with_provenance(obj,*a,**kw):
    if isinstance(obj,dict) and 'source_hash' in obj and 'config' in obj:
        obj=dict(obj);obj['experimental_kernel']=provenance
    return old_save(obj,*a,**kw)
torch.save=save_with_provenance
sys.argv=[str(benchmark),'--model','gat','--strategy','full','--epochs','100','--patience','15',
          '--seeds','5','--device','cpu','--checkpoint',str(checkpoint),'--output',args.output,'--resume']
runpy.run_path(str(benchmark),run_name='__main__')
