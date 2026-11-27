"""ACT compacto: posterior de estilo, codificador visual y decoder de acciones.

Las acciones futuras acolchadas se marcan con True en padding. El módulo es
autónomo y no depende del código interno de la plataforma.
"""
import math
import torch
from torch import nn


class ACT(nn.Module):
    def __init__(self, state_dim, action_dim, chunk_size, hidden=128,
                 latent_dim=16, heads=4, layers=2):
        super().__init__()
        self.chunk_size = chunk_size
        self.latent_dim = latent_dim
        self.image = nn.Sequential(
            nn.Conv2d(3, 32, 5, stride=2, padding=2), nn.ReLU(),
            nn.Conv2d(32, 64, 3, stride=2, padding=1), nn.ReLU(),
            nn.Conv2d(64, hidden, 3, stride=2, padding=1), nn.ReLU(),
            nn.AdaptiveAvgPool2d((4, 4)),
        )
        self.image_pos = nn.Parameter(torch.randn(1, 16, hidden) * 0.02)
        self.state = nn.Linear(state_dim, hidden)
        self.action = nn.Linear(action_dim, hidden)
        self.cls = nn.Parameter(torch.zeros(1, 1, hidden))
        self.posterior_pos = nn.Parameter(torch.randn(1, chunk_size + 2, hidden) * 0.02)
        self.posterior = nn.TransformerEncoder(
            nn.TransformerEncoderLayer(hidden, heads, hidden * 4, dropout=0.0,
                                       batch_first=True, norm_first=True), layers,
            enable_nested_tensor=False)
        self.posterior_out = nn.Linear(hidden, 2 * latent_dim)
        self.z = nn.Linear(latent_dim, hidden)
        self.memory_pos = nn.Parameter(torch.randn(1, 18, hidden) * 0.02)
        self.memory = nn.TransformerEncoder(
            nn.TransformerEncoderLayer(hidden, heads, hidden * 4, dropout=0.0,
                                       batch_first=True, norm_first=True), layers,
            enable_nested_tensor=False)
        self.query = nn.Parameter(torch.randn(1, chunk_size, hidden) * 0.02)
        self.decoder = nn.TransformerDecoder(
            nn.TransformerDecoderLayer(hidden, heads, hidden * 4, dropout=0.0,
                                       batch_first=True, norm_first=True), layers)
        self.output = nn.Linear(hidden, action_dim)

    def forward(self, image, state, actions=None, padding=None):
        batch = state.shape[0]
        if actions is None:
            mu = logvar = None
            z = state.new_zeros((batch, self.latent_dim))
        else:
            if padding is None:
                padding = torch.zeros(actions.shape[:2], dtype=torch.bool, device=actions.device)
            tokens = torch.cat((self.cls.expand(batch, -1, -1),
                                self.state(state).unsqueeze(1), self.action(actions)), dim=1)
            mask = torch.cat((padding.new_zeros((batch, 2)), padding), dim=1)
            encoded = self.posterior(tokens + self.posterior_pos, src_key_padding_mask=mask)
            mu, logvar = self.posterior_out(encoded[:, 0]).chunk(2, dim=-1)
            logvar = logvar.clamp(-10, 10)
            z = mu + torch.exp(0.5 * logvar) * torch.randn_like(mu)
        image_tokens = self.image(image).flatten(2).transpose(1, 2) + self.image_pos
        tokens = torch.cat((self.state(state).unsqueeze(1), self.z(z).unsqueeze(1), image_tokens), dim=1)
        memory = self.memory(tokens + self.memory_pos)
        decoded = self.decoder(self.query.expand(batch, -1, -1), memory)
        return self.output(decoded), mu, logvar


def act_loss(predicted, actions, padding, mu, logvar, beta):
    """L1 media por componente válida y KL media por muestra, suma en z."""
    valid = (~padding).unsqueeze(-1)
    denominator = valid.sum() * actions.shape[-1]
    if denominator.item() == 0:
        raise ValueError('La ventana no tiene acciones válidas')
    reconstruction = ((predicted - actions).abs() * valid).sum() / denominator
    kl = 0.5 * (mu.square() + logvar.exp() - 1 - logvar).sum(dim=-1).mean()
    return reconstruction + beta * kl, reconstruction, kl


def temporal_ensemble(chunks, t, m):
    """chunks: pares (instante inicial, tensor [pasos, acción]), en orden arbitrario."""
    if m < 0:
        raise ValueError('m debe ser no negativo')
    valid = sorted(((s, a[t-s]) for s, a in chunks if s <= t < s + len(a)), key=lambda x: x[0])
    if not valid:
        raise ValueError('ningún fragmento cubre el instante')
    values = torch.stack([a for _, a in valid])
    weights = torch.exp(-m * torch.arange(len(valid), dtype=values.dtype, device=values.device))
    return (values * weights[:, None]).sum(dim=0) / weights.sum()
