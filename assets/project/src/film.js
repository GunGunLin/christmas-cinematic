import * as T from 'three/webgpu';
import { abs, color, exp, float, mix, pass, screenUV, smoothstep, texture, uniform,
  vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { cameraAt, createPace, smooth } from './timeline.js';
import pinkSpectrum from '../assets/score-analysis.json' with { type: 'json' };
import classicSpectrum from '../assets/classic-score-analysis.json' with { type: 'json' };
import { makeStudio } from './studio.js';
import { makeTree } from './tree.js';
import { makeParticles } from './particles.js';
import { themes } from './themes.js';

function lettering(portrait) {
  const canvas=document.createElement('canvas');
  canvas.width=3072;canvas.height=1728;
  const c=canvas.getContext('2d');
  if(portrait) {
    canvas.width=1080;canvas.height=1920;
    const gold=c.createLinearGradient(0,1385,0,1655);
    gold.addColorStop(0,'#fffaf1');gold.addColorStop(1,'#f2d5b7');
    c.fillStyle=gold;c.textAlign='center';c.textBaseline='alphabetic';
    c.shadowColor='#d89e6c';c.shadowBlur=22;
    c.font='italic 500 165px Cormorant, Georgia';
    c.fillText('Merry',546,1495);
    c.font='italic 500 181px Cormorant, Georgia';
    c.fillText('Christmas',535,1640,902);
    c.shadowBlur=10;c.lineWidth=1.4;
    const line=c.createLinearGradient(257,0,823,0);
    line.addColorStop(0,'#f2d5b700');line.addColorStop(.5,'#f7dfc4');line.addColorStop(1,'#f2d5b700');
    c.strokeStyle=line;
    c.beginPath();c.moveTo(257,1702);c.lineTo(521,1702);c.moveTo(559,1702);c.lineTo(823,1702);c.stroke();
    c.beginPath();c.moveTo(540,1688);c.lineTo(548,1702);c.lineTo(540,1716);c.lineTo(532,1702);c.closePath();c.fill();
    return canvasTexture(canvas);
  }
  const sx=canvas.width/1600; c.scale(sx,sx);
  const x=359;
  const gradient=c.createLinearGradient(0,287,0,562);
  gradient.addColorStop(0,'#fffaf1');gradient.addColorStop(.5,'#fff2e6');
  gradient.addColorStop(1,'#eec7a8');
  c.textAlign='center';c.textBaseline='alphabetic';
  c.shadowColor='#e8af83';c.shadowBlur=18*sx;
  c.fillStyle=gradient;c.font='italic 500 144px Cormorant, Georgia';
  c.fillText('Merry',x+2,400); c.fillText('Christmas',x,511);
  c.shadowBlur=10*sx;c.lineWidth=.85;
  const line=c.createLinearGradient(100,0,615,0);
  line.addColorStop(0,'#f4c29600');line.addColorStop(.45,'#f7dfc4');line.addColorStop(1,'#f4c29600');
  c.strokeStyle=line;
  c.beginPath();c.moveTo(111,586);c.bezierCurveTo(276,604,327,532,544,572);c.stroke();
  c.beginPath();c.moveTo(208,622);c.lineTo(332,622);c.moveTo(386,622);c.lineTo(502,622);c.stroke();
  c.fillStyle='#fff2d6';
  c.beginPath();c.moveTo(x,609);c.quadraticCurveTo(x+2,620,x+13,622);
  c.quadraticCurveTo(x+2,624,x,635);c.quadraticCurveTo(x-2,624,x-13,622);
  c.quadraticCurveTo(x-2,620,x,609);c.fill();
  return canvasTexture(canvas);
}

function canvasTexture(canvas) {
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.flipY=false;
  return map;
}

function makePipeline(renderer, scene, camera, controls, titleMap, options) {
  const beauty=pass(scene,camera,{samples:options.samples});
  const image=beauty.getTextureNode('output');
  const depth=beauty.getTextureNode('depth');
  const viewZ=beauty.getViewZNode().negate();
  const uv=screenUV;
  const focusZone=viewZ.sub(controls.focus).abs().div(viewZ.max(.36));
  const coc=focusZone.mul(controls.lens).mul(.0045).min(.005);
  const center=image.sample(uv).rgb;
  const pos=controls.invVP.mul(vec4(uv.x.mul(2).sub(1),float(1).sub(uv.y.mul(2)),depth.sample(uv).r,1));
  const prev=controls.prevVP.mul(pos);
  const prevUV=prev.xy.div(prev.w).mul(vec2(.5,-.5)).add(.5);
  const motion=uv.sub(prevUV).clamp(-.015,.015).mul(controls.shutter);
  const amount=controls.lens.mul(.72).min(.72);
  const gather=(x,y,m) => image.sample(uv.add(vec2(x,y).mul(coc)).add(motion.mul(m))).rgb;
  const filtered=center.mul(.40).add(gather(1,.24,-.62).mul(.15))
    .add(gather(-.96,-.24,.62).mul(.15)).add(gather(.23,-1.55,-.26).mul(.15))
    .add(gather(-.23,1.55,.26).mul(.15));
  const exposed=mix(center,filtered,amount.add(controls.motion).clamp(0,1));
  const glow=bloom(image,.155,.56,1.48);
  const frameR=uv.sub(.5).mul(vec2(1,.81)).length();
  const vignette=exp(frameR.pow(3.2).mul(-1.68));
  const letterUV=uv.sub(vec2(.0, controls.title.sub(1).mul(.016)));
  const title=titleMap.sample(letterUV);
  const exposure = controls.lens.mul(.215).oneMinus();
  const composite=exposed.mul(exposure).add(glow.rgb).mul(vignette);
  // Lettering is composited as its own emissive layer, in the render canvas.
  const grade=mix(composite,title.rgb.mul(1.38),title.a.mul(controls.title));
  return new T.RenderPipeline(renderer,vec4(grade,1));
}

export async function createFilm(canvas,w,h,options={}) {
  if (!navigator.gpu) throw new Error('浏览器未提供 WebGPU，请在支持 WebGPU 的 Chrome 中打开本地地址。');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) throw new Error('Chrome 未找到可用的 WebGPU 适配器。');
  const renderer=new T.WebGPURenderer({canvas,antialias:true,outputType:T.UnsignedByteType,
    powerPreference:'high-performance',alpha:false});
  renderer.setPixelRatio(1);renderer.setSize(w,h,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.80;
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('当前渲染后端未启用原生 WebGPU。');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(), prev=new T.PerspectiveCamera();
  const controls={clock:uniform(0),focus:uniform(10),lens:uniform(0),kick:uniform(0),width:uniform(w),
    title:uniform(0),invVP:uniform(new T.Matrix4()),prevVP:uniform(new T.Matrix4()),
    shutter:uniform(0),motion:uniform(0)};
  const theme=options.theme||themes.pink;
  const spectrum=theme===themes.classic?classicSpectrum:pinkSpectrum;
  const {cues}=spectrum;
  const phaseAt=createPace(cues,theme.pacing);
  const events=Object.values(cues);
  makeStudio(scene,theme.set,{reflection:options.reflection!==false});
  const tree=makeTree(scene,theme);
  const particles=makeParticles(scene,tree.bulbs,tree.anchors,tree.reveals,controls,theme.particles);
  await document.fonts.load('italic 500 110px Cormorant');
  const titleTextures=new Map();
  const titleTexture=(portrait)=>{
    if(!titleTextures.has(portrait)) titleTextures.set(portrait,lettering(portrait));
    return titleTextures.get(portrait);
  };
  const titleMap=texture(titleTexture(w<h));
  const pipeline=makePipeline(renderer,scene,camera,controls,titleMap,options);
  let width=w,height=h;
  const capture=options.offline
    ? new T.RenderTarget(w,h,{type:T.UnsignedByteType,format:T.RGBAFormat,depthBuffer:false})
    : null;
  const gpu=renderer.backend.device;
  const stride=Math.ceil(w*4/256)*256;
  const staging=capture ? gpu.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}) : null;
  const probes=[[0,.15,0],[0,7.90,0],[-2.8,.2,0],[2.8,.2,0],[2.2,2.9,-3],[-2.9,3.6,4],[.22,4.3,1.42]];
  function render(seconds,state=null,jitter=[0,0]) {
    const playback=Math.max(0,Math.min(seconds,20));
    const t=phaseAt(playback);
    const lens=cameraAt(camera,t,width,height,state,jitter);
    cameraAt(prev,phaseAt(playback-1/60),width,height,state,jitter);
    controls.clock.value=state?seconds:t;
    controls.focus.value=lens.focus;
    controls.lens.value=(smooth(7.13,8.8,t)*(1-smooth(10.8,12.25,t)))*1.42+.12;
    const row=spectrum.frames[Math.min(spectrum.frames.length-1,Math.round(playback*60))];
    const downbeat=Math.max(...events.map(beat=>Math.exp(-((playback-beat)**2)/.08)));
    controls.kick.value=state?state.energy:(row?.[1]||0)*.66+downbeat*.5;
    controls.title.value=state?0:smooth(cues.title-.12,cues.title+.47,playback);
    controls.invVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    controls.prevVP.value.multiplyMatrices(prev.projectionMatrix,prev.matrixWorldInverse);
    controls.shutter.value=state?0:.57;
    controls.motion.value=state?0:.57;
    tree.update(t,state);particles.update(state?seconds:t,state,playback);
    state?.updatePhotos?.(camera);
    // TSL render passes are cached by frame ID. Offline samples are independent
    // of the browser animation clock, so start a node frame for every sample.
    if (options.offline) renderer.inspector.nodeFrame.update();
    pipeline.render();
  }
  async function readFrame(t,consume) {
    renderer.setRenderTarget(capture);
    try { render(t); }
    finally { renderer.setRenderTarget(null); }
    const source=renderer.backend.get(capture.texture).texture;
    const commands=gpu.createCommandEncoder();
    commands.copyTextureToBuffer({texture:source},{buffer:staging,bytesPerRow:stride},
      {width:w,height:h,depthOrArrayLayers:1});
    gpu.queue.submit([commands.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    try { return consume(new Uint8Array(staging.getMappedRange()),stride); }
    finally { staging.unmap(); }
  }
  return {
    scene,camera,renderer,render,readFrame, soundtrack:theme.soundtrack,
    resize(w,h){
      width=w;height=h;controls.width.value=w;
      titleMap.value=titleTexture(w<h);
      renderer.setSize(w,h,false);
    },
    probe(t){
      const phase=phaseAt(t);
      const data=cameraAt(prev,phase,width,height,null);
      return {...data,phase,playback:t,position:prev.position.toArray(),
        screen:probes.map(p=>new T.Vector3(...p).project(prev).toArray())};
    },
    info:{backend:renderer.backend.constructor.name,architecture:adapter.info.architecture,
      vendor:adapter.info.vendor,isFallback:adapter.info.isFallbackAdapter,maxSize:adapter.limits.maxTextureDimension2D}
  };
}
