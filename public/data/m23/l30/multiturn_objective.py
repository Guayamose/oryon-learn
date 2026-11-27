"""Objetivo GRPO por episodio; máscara excluye observaciones y padding."""
import math
import torch


def advantages(rewards):
    r=torch.as_tensor(rewards,dtype=torch.float32)
    if r.ndim!=1 or r.numel()<2 or not bool(torch.isfinite(r).all()): raise ValueError('invalid group')
    centered=r-r.mean(); std=r.std(unbiased=False)
    return torch.zeros_like(centered) if float(std)==0 else centered/std


def loss(new,old,reference,mask,adv,clip=.2,beta=.01):
    if new.ndim!=2 or new.shape!=old.shape or new.shape!=reference.shape or new.shape!=mask.shape:
        raise ValueError('incompatible token shapes')
    if adv.shape!=(new.shape[0],) or not 0<clip<1 or not math.isfinite(beta) or beta<0 or not bool(torch.isfinite(adv).all()):
        raise ValueError('invalid parameters')
    if bool(((mask!=0)&(mask!=1)).any()) or bool((mask.sum(-1)==0).any()): raise ValueError('invalid mask')
    selected=mask.bool(); old=old.detach(); reference=reference.detach(); adv=adv.detach()
    if not all(bool(torch.isfinite(x[selected]).all()) for x in (new,old,reference)):
        raise ValueError('non-finite selected log probability')
    logratio=torch.where(selected,new-old,torch.zeros_like(new))
    delta=torch.where(selected,reference-new,torch.zeros_like(new))
    ratio=logratio.exp(); k3=torch.expm1(delta)-delta
    if not bool(torch.isfinite(ratio[selected]).all()) or not bool(torch.isfinite(k3[selected]).all()):
        raise ValueError('non-finite token objective')
    policy=-torch.minimum(ratio*adv[:,None],ratio.clamp(1-clip,1+clip)*adv[:,None])
    lengths=mask.sum(-1)
    policy_loss=((policy*mask).sum(-1)/lengths).mean()
    kl_loss=((k3*mask).sum(-1)/lengths).mean()
    return policy_loss+beta*kl_loss, policy_loss, kl_loss
