import { random } from './timeline.js';

export function markTargets(count, paths) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  for(const stroke of paths) ctx.fill(new Path2D(stroke));
  const alpha=ctx.getImageData(0,0,240,240).data;
  const inside=[];
  for(let i=0;i<240*240;i++) if(alpha[i*4+3]>192) inside.push(i);

  if(!inside.length) throw new Error('Particle mark paths did not produce a visible mask.');
  const rng=random(672235);
  const out=new Float32Array(4*count);
  for(let i=0;i<count;i++){
    const point=inside[Math.floor(rng()*inside.length)];
    out[i*4]=((point%240)+rng()-120)*.0305;
    out[i*4+1]=(122-Math.floor(point/240)-rng())*.0305+3.78;
    out[i*4+2]=(rng()-.5)*.64;
    out[i*4+3]=rng()<.77?1:0;
  }
  return out;
}
