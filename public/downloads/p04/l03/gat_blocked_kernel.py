"""Experimental GAT aggregation with recomputation; requires real-scale profiling."""
import torch
import torch.nn.functional as F
from torch.utils.checkpoint import checkpoint
from torch_geometric.utils import add_self_loops, remove_self_loops, softmax

def chunked(layer, x, edge, chunk_size):
    assert layer.lin is not None and layer.res is None and layer.dropout == 0
    n = x.size(0)
    edge, _ = remove_self_loops(edge)
    edge, _ = add_self_loops(edge, num_nodes=n)
    src, dst = edge
    projected = layer.lin(x).view(n, layer.heads, layer.out_channels)
    a_src = (projected * layer.att_src).sum(-1)
    a_dst = (projected * layer.att_dst).sum(-1)
    alpha = softmax(F.leaky_relu(a_src[src] + a_dst[dst], layer.negative_slope), dst, num_nodes=n)
    def aggregate(x_proj, coeff, source, target):
        values = x_proj[source] * coeff.unsqueeze(-1)
        return x_proj.new_zeros((n, layer.heads, layer.out_channels)).index_add(0, target, values)
    out = projected.new_zeros((n, layer.heads, layer.out_channels))
    for begin in range(0, src.numel(), chunk_size):
        s = slice(begin, begin + chunk_size)
        out = out + checkpoint(aggregate, projected, alpha[s], src[s], dst[s], use_reentrant=False)
    out = out.reshape(n, -1) if layer.concat else out.mean(dim=1)
    return out + layer.bias if layer.bias is not None else out
