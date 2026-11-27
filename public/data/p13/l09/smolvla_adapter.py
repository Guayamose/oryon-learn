"""Contrato candidato SmolVLA -> Push-T: se valida por separado antes de usarlo.

La configuración 2D se instala *después* de cargar pesos de arquitectura 32D.
El observador proporciona RGB 96x96, estado XY y acciones XY absolutas en mm.
Las estadísticas proceden solo del split de entrenamiento y se guardan junto al
checkpoint ajustado. No es un adaptador validado hasta ejecutar carga e inferencia.
"""
import numpy as np
import torch
from lerobot.configs.types import FeatureType, PolicyFeature
from lerobot.policies.normalize import Normalize, Unnormalize
from smolvla_loss import masked_physical_loss

IMAGE_KEY='observation.images.camera1'

def training_stats(groups):
    episodes=[episode for group in groups for episode in group]
    if not episodes:raise ValueError('No hay episodios de entrenamiento')
    out={}
    for key in ('observation.state','action'):
        values=np.concatenate([e[key] for e in episodes]).astype(np.float32)
        if values.ndim!=2 or values.shape[1]!=2 or not np.isfinite(values).all():
            raise ValueError(f'{key} debe contener pares finitos')
        mean=values.mean(axis=0);std=values.std(axis=0);std=np.where(std<1e-6,1,std)
        out[key]={'mean':mean,'std':std}
    return out

def configure_2d(policy,stats):
    # No sustituir el módulo interno que aprendió con max_state_dim=max_action_dim=32.
    cfg=policy.config
    if cfg.max_state_dim!=32 or cfg.max_action_dim!=32:raise ValueError('Se esperaba checkpoint con proyecciones 32D')
    cfg.input_features={'observation.state':PolicyFeature(type=FeatureType.STATE,shape=(2,)),
                        IMAGE_KEY:PolicyFeature(type=FeatureType.VISUAL,shape=(3,96,96))}
    cfg.output_features={'action':PolicyFeature(type=FeatureType.ACTION,shape=(2,))}
    cfg.empty_cameras=0
    # Horizonte de la referencia p13: se toman solo ventanas completas de 16.
    # El checkpoint base se entrenó con 50; este cambio requiere validación real.
    cfg.chunk_size=16;cfg.n_action_steps=8
    device=next(policy.model.parameters()).device
    policy.normalize_inputs=Normalize(cfg.input_features,cfg.normalization_mapping,stats).to(device)
    policy.normalize_targets=Normalize(cfg.output_features,cfg.normalization_mapping,stats).to(device)
    policy.unnormalize_outputs=Unnormalize(cfg.output_features,cfg.normalization_mapping,stats).to(device)
    policy.reset()
    return policy

def training_loss(policy,batch):
    """Máscara True significa padding temporal; integra solo las dos acciones físicas."""
    batch=policy.normalize_targets(policy.normalize_inputs(batch))
    images,masks=policy.prepare_images(batch)
    state=policy.prepare_state(batch)
    tokens,language_mask=policy.prepare_language(batch)
    actions=policy.prepare_action(batch)
    losses=policy.model.forward(images,masks,tokens,language_mask,state,actions)
    return masked_physical_loss(losses,batch['actions_id_pad'],physical_dims=2)
