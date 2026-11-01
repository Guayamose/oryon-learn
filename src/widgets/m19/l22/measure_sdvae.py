"""Mide el autoencoder SD sobre las mismas ocho imágenes que el ensayo de compresión."""
import io,json,os,math,hashlib
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import pyarrow.parquet as pq
import lpips
from PIL import Image
from torchvision.transforms import ToTensor
from diffusers import AutoencoderKL
torch.set_num_threads(2)


def sha(path):
    digest=hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):digest.update(block)
    return digest.hexdigest()


def main():
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    path=Path(os.environ['ORYON_CIFAR_PARQUET'])/'test-00000-of-00001.parquet'
    rows=next(pq.ParquetFile(path).iter_batches(batch_size=8,columns=['img'])).to_pylist()
    arrays=[]
    for row in rows:
        with Image.open(io.BytesIO(row['img']['bytes'])) as image:
            arrays.append(ToTensor()(image.convert('RGB'))*2-1)
    x=torch.stack(arrays).to(device)
    model=AutoencoderKL.from_pretrained(os.environ['ORYON_VAE'],local_files_only=True).to(device).eval().requires_grad_(False)
    metric=lpips.LPIPS(net='alex',verbose=False).to(device).eval().requires_grad_(False)
    with torch.inference_mode():
        z=model.encode(x).latent_dist.mode()
        raw=model.decode(z).sample
        pred=raw.clamp(-1,1)
        mse=(pred-x).square().mean(dim=(1,2,3))
        psnr=10*torch.log10(4/mse)
        perceptual=metric(pred,x).reshape(-1)
    assets=Path('src/widgets/m19/l22/compression-images');assets.mkdir(parents=True,exist_ok=True)
    for j in range(3):
        rgb=((pred[j].cpu()+1)*127.5).round().byte().permute(1,2,0).numpy()
        Image.fromarray(rgb,'RGB').save(assets/f'sdvae-s{j}.png')
        for c in range(4):
            a=z[j,c].cpu().numpy(); lo,hi=float(a.min()),float(a.max())
            normalized=np.zeros_like(a) if hi==lo else (a-lo)/(hi-lo)
            Image.fromarray(np.rint(255*normalized).astype(np.uint8),'L').save(assets/f'sdvae-s{j}-z{c}.png')
        atlas=Image.new('L',(128,32))
        for c in range(4):
            with Image.open(assets/f'sdvae-s{j}-z{c}.png') as tile:
                atlas.paste(tile.resize((32,32),Image.Resampling.NEAREST),(c*32,0))
        atlas.save(assets/f'sdvae-s{j}-atlas.png')
    ckpt=Path(os.environ['ORYON_VAE'])/'diffusion_pytorch_model.safetensors'
    alex=Path(os.environ['USERPROFILE'])/'.cache/torch/hub/checkpoints/alexnet-owt-7be5be79.pth'
    report={'model':'stabilityai/sd-vae-ft-mse','source':'https://huggingface.co/stabilityai/sd-vae-ft-mse',
            'model_sha256':sha(ckpt),'alexnet_sha256':sha(alex),'parquet_sha256':sha(path),
            'split':'CIFAR-10 test primeras ocho filas','input_shape':[3,32,32],
            'latent_shape':[4,4,4],'posterior':'mode (media)','scaling_factor':float(model.config.scaling_factor),
            'comparison':'decoder directo de z sin escala; salida recortada a [-1,1] antes de ambas métricas',
            'psnr_definition':'10 log10(4/MSE); MSE por imagen en [-1,1]',
            'lpips_definition':'lpips 0.1.4, AlexNet ImageNet, calibración 0.1, RGB [-1,1]',
            'outside_fraction_before_clip':float(((raw < -1)|(raw > 1)).float().mean()),
            'psnr':psnr.cpu().tolist(),'lpips':perceptual.cpu().tolist(),
            'visualization':'Los cuatro canales crudos se normalizan individualmente solo para mostrarlos.'}
    Path('src/widgets/m19/l22/sdvae-compression.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f'VAE f8/c4: PSNR={psnr.mean().item():.4f}, LPIPS={perceptual.mean().item():.6f}',flush=True)
    del model,metric
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__':main()
