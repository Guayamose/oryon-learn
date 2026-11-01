"""Desmonta un pipeline texto-imagen; el control reducido no contiene pesos aprendidos."""
import json, os
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
from diffusers import DPMSolverMultistepScheduler
torch.set_num_threads(2)


@torch.no_grad()
def manual_sample(unet,scheduler,cond,uncond,initial,steps,w):
    if w<0:raise ValueError('w debe ser no negativo')
    scheduler.set_timesteps(steps,device=initial.device)
    x=initial.clone()*scheduler.init_noise_sigma
    calls=processed=0
    for t in scheduler.timesteps:
        model_x=scheduler.scale_model_input(x,t)
        if w==0:
            eps=unet(model_x,t,encoder_hidden_states=cond).sample
            processed+=len(x)
        else:
            both=unet(torch.cat([model_x,model_x]),t,
                      encoder_hidden_states=torch.cat([uncond,cond])).sample
            null,positive=both.chunk(2)
            eps=positive+w*(positive-null)
            processed+=2*len(x)
        calls+=1
        x=scheduler.step(eps,t,x).prev_sample
    return x,calls,processed


def smoke_test():
    # Componentes diffusers diminutos de pesos aleatorios, no modelos aprendidos.
    from diffusers import UNet2DConditionModel, AutoencoderKL
    torch.manual_seed(2204)
    model=UNet2DConditionModel(sample_size=8,in_channels=4,out_channels=4,
        down_block_types=('DownBlock2D','CrossAttnDownBlock2D'),
        up_block_types=('CrossAttnUpBlock2D','UpBlock2D'),
        block_out_channels=(16,32),layers_per_block=1,cross_attention_dim=16,
        attention_head_dim=4,norm_num_groups=4).eval()
    vae=AutoencoderKL(in_channels=3,out_channels=3,latent_channels=4,sample_size=16,
        down_block_types=('DownEncoderBlock2D','DownEncoderBlock2D'),
        up_block_types=('UpDecoderBlock2D','UpDecoderBlock2D'),
        block_out_channels=(16,32),layers_per_block=1,norm_num_groups=4).eval()
    cond=torch.ones(1,3,16);null=torch.zeros_like(cond)
    initial=torch.randn((1,4,8,8),generator=torch.Generator().manual_seed(2205))
    def scheduler():return DPMSolverMultistepScheduler(num_train_timesteps=40,algorithm_type='dpmsolver++',solver_order=2)
    first,calls,examples=manual_sample(model,scheduler(),cond,null,initial,4,0.)
    repeat,_,_=manual_sample(model,scheduler(),cond,null,initial,4,0.)
    guided,calls2,examples2=manual_sample(model,scheduler(),cond,null,initial,4,3.)
    with torch.inference_mode(): image=vae.decode(guided/vae.config.scaling_factor).sample
    assert torch.equal(first,repeat) and torch.isfinite(guided).all()
    assert (calls,examples,calls2,examples2)==(4,4,4,8) and not torch.equal(first,guided)
    assert image.shape==(1,3,16,16) and torch.isfinite(image).all()
    print('Control diminuto diffusers: UNet condicional, VAE, DPM++ 2M y CFG; pesos aleatorios.',flush=True)


def main():
    smoke_test()
    if os.environ.get('ORYON_SMOKE_ONLY')=='1' or (os.environ.get('ORYON_QUICK')=='1' and not os.environ.get('ORYON_SD_MODEL')):
        return
    from diffusers import StableDiffusionPipeline
    model_id=os.environ.get('ORYON_SD_MODEL','stable-diffusion-v1-5/stable-diffusion-v1-5')
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    dtype=torch.float16 if device.type=='cuda' else torch.float32
    pipe=StableDiffusionPipeline.from_pretrained(model_id,torch_dtype=dtype,
                local_files_only=os.environ.get('ORYON_OFFLINE')=='1').to(device)
    pipe.enable_attention_slicing();pipe.enable_vae_slicing()
    pipe.unet.eval();pipe.vae.eval();pipe.text_encoder.eval()
    # DPM-Solver++ midpoint de segundo orden como en la lección 20.
    scheduler=DPMSolverMultistepScheduler.from_config(pipe.scheduler.config,
               algorithm_type='dpmsolver++',solver_order=2,solver_type='midpoint')
    prompts=[os.environ.get('ORYON_PROMPT','a small red house beside a lake')]
    tokens=pipe.tokenizer(prompts,padding='max_length',max_length=pipe.tokenizer.model_max_length,
                          truncation=True,return_tensors='pt')
    empty=pipe.tokenizer(['']*len(prompts),padding='max_length',max_length=pipe.tokenizer.model_max_length,
                         truncation=True,return_tensors='pt')
    output=Path(os.environ.get('ORYON_OUTPUT_DIR','./text-pipeline'));output.mkdir(parents=True,exist_ok=True)
    with torch.inference_mode():
        cond=pipe.text_encoder(tokens.input_ids.to(device))[0]
        null=pipe.text_encoder(empty.input_ids.to(device))[0]
        gen=torch.Generator(device=device).manual_seed(2216)
        side=512//pipe.vae_scale_factor
        initial=torch.randn((1,pipe.unet.config.in_channels,side,side),device=device,dtype=dtype,generator=gen)
        records=[];baseline=None
        for steps in (15,30):
            for w in (0.,3.):
                latent,calls,examples=manual_sample(pipe.unet,scheduler,cond,null,initial,steps,w)
                decoded=pipe.vae.decode(latent/pipe.vae.config.scaling_factor,return_dict=False)[0]
                checked,flag=pipe.run_safety_checker(decoded,device,cond.dtype)
                denormalize=[True] if flag is None else [not flag[0]]
                image=pipe.image_processor.postprocess(checked,output_type='pil',do_denormalize=denormalize)[0]
                name=f'steps-{steps}-w-{w:g}.png';image.save(output/name)
                pixels=np.asarray(image,dtype=np.float32)/255
                if baseline is None:baseline=pixels.copy()
                mse=float(np.square(pixels-baseline).mean())
                records.append({'steps':steps,'w_ho':w,'guidance_scale':1+w,'calls':calls,
                                'network_examples':examples,'image':name,'safety_result':flag,
                                'pixel_mse_vs_15_steps_w0':mse})
                print(f'{steps} pasos, w={w:g}: llamadas={calls}, ejemplos={examples}, MSE respecto al control={mse:.6f}',flush=True)
    report={'model':model_id,'prompt':prompts[0],'seed':2216,'scheduler':'DPM-Solver++ 2M midpoint',
            'guidance':'epsilon_cond+w*(epsilon_cond-epsilon_null)',
            'vae_scale':float(pipe.vae.config.scaling_factor),'safety_checker_present':pipe.safety_checker is not None,
            'records':records,'note':'Mismas condiciones iniciales; no es benchmark ni una prueba de superioridad.'}
    (output/'report-pipeline.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    del pipe
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__':main()
