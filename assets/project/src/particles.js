import * as T from 'three/webgpu';
import { abs, attribute, color, cos, exp, float, mix, modelViewMatrix, pow, sin,
  smoothstep, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { actionAt, random, smooth, TAU } from './timeline.js';
import { markTargets } from './particle-mark.js';

function sprites(scene, count, properties, order=5) {
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  geometry.instanceCount=count;
  for(const [name,[array,components]] of Object.entries(properties)) {
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(array),components));
  }
  const material=new T.SpriteNodeMaterial({transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,forceSinglePass:true});
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=order;
  scene.add(mesh);
  return material;
}

export function makeParticles(scene, bulbs, anchors, reveals, uniforms, palette) {
  const { clock:t, focus, kick, width, lens }=uniforms;
  const glowLevel=uniform(1), bloomPower=uniform(1), snowPower=uniform(1);
  const nebula=uniform(0), layout=uniform(0), wave=uniform(0), treePresence=uniform(1), spin=uniform(0);
  const extraTurn=uniform(0), markAmount=uniform(0);
  const rng=random(439707);
  const pos=[], extras=[];
  const yawed=(p,theta) => vec3(p.x.mul(cos(theta)).add(p.z.mul(sin(theta))),p.y,
    p.z.mul(cos(theta)).sub(p.x.mul(sin(theta))));
  for(const [p,r,f] of bulbs) { pos.push(p.x,p.y,p.z);extras.push(r,f,rng()); }
  const lamp=sprites(scene,bulbs.length,{lampPos:[pos,3],lampData:[extras,3]},7);
  const bulb=attribute('lampData','vec3'), bulbP=attribute('lampPos','vec3');
  const isStar=bulb.x.greaterThan(.18);
  const bulbBorn=smoothstep(bulbP.y.mul(.33).add(4.62),bulbP.y.mul(.33).add(5.26),t);
  const bulbDepth=varying(modelViewMatrix.mul(vec4(yawed(bulbP,spin),1)).z.negate());
  const defocus=abs(bulbDepth.sub(focus)).div(bulbDepth.max(.22)).mul(lens);
  const flare=defocus.mul(.17).min(.20);
  lamp.positionNode=yawed(bulbP,spin);
  lamp.scaleNode=vec2(bulb.x.mul(2.85).add(flare),bulb.x.mul(2.85).add(flare));
  const strobe=sin(t.mul(float(2.3).add(bulb.z.mul(5.7))).add(bulb.y.mul(114))).mul(.5).add(.5);
  const d=uv().sub(.5).mul(2), r=d.length();
  const core=exp(r.mul(r).mul(-22).div(defocus.mul(11).add(1)));
  const corona=exp(r.mul(r).mul(-7.6)).mul(.14);
  const rays=exp(d.x.abs().mul(-76)).mul(exp(d.y.abs().mul(-5.4)))
    .add(exp(d.y.abs().mul(-76)).mul(exp(d.x.abs().mul(-5.4)))).mul(.13);
  const tone=mix(color(0xffc486),color(0xfff4e7),bulb.y);
  lamp.colorNode=tone.mul(strobe.mul(.58).add(.69)).mul(kick.mul(.30).add(1)).mul(glowLevel).mul(2.20);
  lamp.opacityNode=core.add(corona).add(rays).mul(smoothstep(.1,.58,bulbDepth))
    .mul(bloomPower).mul(treePresence).mul(mix(bulbBorn,1,smoothstep(3.6,3.9,t).oneMinus()))
    .mul(isStar.select(smoothstep(6.95,7.52,t).add(smoothstep(3.5,3.8,t).oneMinus()).min(1),1))
    .div(defocus.mul(2).add(1));

  const N=32500, target=[], data=[];
  for(let i=0;i<N;i++) {
    const p=anchors[Math.floor(rng()*anchors.length)];
    const noise=.045+rng()*.07;
    target.push(p.x+(rng()-.5)*noise,p.y+(rng()-.5)*noise,p.z+(rng()-.5)*noise);
    data.push(rng(),rng(),rng(),rng());
  }
  const starProperties={treeAnchor:[target,3],seed:[data,4]};
  if(palette.particleMark) starProperties.markTarget=[markTargets(N,palette.particleMark.paths),4];
  const stars=sprites(scene,N,starProperties,8);
  const seed=attribute('seed','vec4'), p=attribute('treeAnchor','vec3');
  const a=seed.x.mul(TAU*4.5).add(t.mul(.33)).add(extraTurn).add(seed.y.mul(.32)).add(seed.z.mul(.52));
  const radial=seed.x.mul(3.7).add(1.08).add(seed.y.sub(.5).mul(1.25));
  const waveOffset=sin(seed.x.mul(36).sub(t.mul(2.1))).mul(.12);
  const xx=cos(a).mul(radial).add(waveOffset);
  const yy=sin(a).mul(radial).mul(.69).add(3.74).add(seed.y.sub(.5).mul(.49));
  const arcDepth=sin(seed.x.mul(8.5).add(seed.y.mul(1.7))).mul(6.7)
    .add(seed.z.sub(.5).mul(5.0)).add(seed.x.mul(-3.5));
  const depth=arcDepth.mul(layout).add(seed.y.sub(.5).mul(.16));
  const spread=yawed(vec3(xx,yy,depth),float(.83776));
  const birthA=p.y.mul(3.8).sub(t.mul(6.4)).add(seed.x.mul(1.06));
  const birthR=p.y.mul(-.34).add(3.49).add(seed.z.mul(.47));
  const ribbon=yawed(vec3(sin(birthA).mul(birthR),
    p.y.add(sin(birthA.mul(.63)).mul(.25)).add(seed.y.sub(.5).mul(.49)),
    cos(birthA).mul(birthR)),spin);
  const localFormation=wave.mul(smoothstep(-.6,.7,p.y.sub(t.mul(2.23).sub(10.95))).mul(.67).add(.33));
  const forming=mix(yawed(p,spin),ribbon,localFormation);
  let place=mix(forming,spread,nebula);
  let markScale=float(1), markOpacity=float(1), markBlend=float(0);
  if(palette.particleMark) {
    const mark=attribute('markTarget','vec4');
    const gather=smoothstep(mark.y.mul(-.021).add(.22),.98,markAmount).mul(mark.w);
    const bend=markAmount.mul(markAmount.oneMinus()).mul(mark.w);
    const curve=vec3(sin(seed.x.mul(TAU)).mul(.66),cos(seed.z.mul(TAU)).mul(.46),seed.y.sub(.5).mul(1.5));
    const destination=yawed(mark.xyz.add(curve.mul(bend)),float(.83776));
    place=mix(place,destination,gather);
    markScale=mix(1,.71,gather);
    markOpacity=mix(1,mix(.087,.64,mark.w),markAmount);
    markBlend=gather;
  }
  stars.positionNode=place;
  const z=varying(modelViewMatrix.mul(vec4(place,1)).z.negate());
  const blur=abs(z.sub(focus)).div(z.max(.3)).mul(lens);
  const size=seed.w.pow(3).mul(.087).add(.021).add(blur.mul(.07).min(.13)).mul(markScale);
  const aa=width.div(1500).max(1);
  const stretch=mix(nebula.mul(1.20).add(1),1.12,markBlend);
  stars.scaleNode=vec2(size.mul(aa.pow(-.16)).mul(stretch),size.mul(.93));
  const band=sin(seed.x.mul(196).sub(t.mul(3.6)).add(seed.z.mul(16))).mul(.5).add(.5);
  const hot=band.pow(5);
  const nebulaColor=mix(color(palette.nebula[0]),color(palette.nebula[1]),seed.y.mul(.8).add(hot.mul(.2)))
    .mul(hot.mul(2.4).add(1.1)).mul(kick.mul(.48).add(.87));
  stars.colorNode=palette.particleMark
    ? mix(nebulaColor,mix(color(0xda9d54),color(0xffe7b5),seed.z).mul(hot.mul(1.45).add(2.16)),markBlend)
    : nebulaColor;
  stars.opacityNode=exp(r.mul(r).mul(-5.8)).mul(smoothstep(.22,.92,z))
    .mul(mix(.047,seed.x.mul(.53).add(.34),nebula).add(localFormation.mul(.39)))
    .mul(hot.mul(.71).add(.20)).div(blur.mul(2).add(1)).mul(bloomPower).mul(markOpacity);

  const revealOrigin=[],revealSurface=[],revealTiming=[],revealSeed=[];
  const revealRandom=random(724193);
  for(const {end,point,start,duration,radius,attached} of reveals){
    revealOrigin.push(point.x,point.y,point.z);
    revealSurface.push(end.x,end.y,end.z);
    revealTiming.push(start,duration,radius,attached?1:0);
    revealSeed.push(revealRandom(),revealRandom(),revealRandom(),revealRandom());
  }
  const glitter=sprites(scene,reveals.length,{
    revealOrigin:[revealOrigin,3],revealSurface:[revealSurface,3],
    revealTiming:[revealTiming,4],revealSeed:[revealSeed,4]
  },8);
  const origin=attribute('revealOrigin','vec3'), surface=attribute('revealSurface','vec3');
  const timing=attribute('revealTiming','vec4'), glint=attribute('revealSeed','vec4');
  const timeFromBirth=t.sub(timing.x);
  const individualDelay=glint.y.mul(.13);
  const arrival=smoothstep(individualDelay.sub(.44),timing.y.mul(.83).add(individualDelay.mul(.38)),timeFromBirth);
  const loose=arrival.oneMinus();
  const angle=glint.x.mul(TAU).add(arrival.mul(5.6)).add(origin.y.mul(.57));
  const radius=timing.z.mul(glint.z.mul(.88).add(.72)).mul(loose.pow(1.4));
  const swirl=vec3(cos(angle).mul(radius),
    loose.mul(timing.z).mul(glint.y.mul(1.05).add(.48)).add(sin(angle.mul(1.28)).mul(radius).mul(.28)),
    sin(angle).mul(radius));
  const edge=mix(origin,surface,smoothstep(.20,.92,arrival)).add(swirl);
  const world=yawed(edge,spin.mul(timing.w));
  glitter.positionNode=world;
  const revealDepth=varying(modelViewMatrix.mul(vec4(world,1)).z.negate());
  const shimmer=sin(glint.x.mul(83).add(t.mul(19.0))).mul(.26).add(.74);
  const whitePeak=exp(arrival.sub(.82).pow(2).mul(-51)).mul(glint.z.pow(3));
  const revealSize=glint.w.pow(2).mul(.047).add(.024).mul(whitePeak.mul(1.0).add(1));
  glitter.scaleNode=vec2(revealSize.mul(glint.x.mul(.65).add(.85)),revealSize);
  glitter.colorNode=mix(color(palette.assembly[0]),color(palette.assembly[1]),glint.x).mul(whitePeak.mul(1.65).add(2.5));
  glitter.opacityNode=exp(r.mul(r).mul(-6.5))
    .mul(smoothstep(individualDelay.sub(.48),individualDelay.sub(.29),timeFromBirth))
    .mul(smoothstep(timing.y.add(.18),timing.y.sub(.035),timeFromBirth))
    .mul(smoothstep(.2,1.15,revealDepth)).mul(shimmer).mul(.82);

  const flakes=[], flakeData=[], B=1520;
  for(let i=0;i<B;i++){
    const special=i<95;
    flakes.push((rng()-.5)*(special?24:37),rng(),special?(rng()-.37)*29:(rng()-.68)*39);
    flakeData.push(rng(),rng(),rng(),special?1:0);
  }
  const snow=sprites(scene,B,{flake:[flakes,3],flakeData:[flakeData,4]},9);
  const fl=attribute('flake','vec3'), sd=attribute('flakeData','vec4');
  const life=fl.y.sub(t.mul(sd.y.mul(.029).add(.025))).fract();
  const snowP=vec3(fl.x.add(sin(t.mul(.47).add(sd.x.mul(38))).mul(.46)),
    life.mul(14).add(.09),fl.z.add(cos(t.mul(.25).add(sd.z.mul(34))).mul(.46)));
  const snowZ=varying(modelViewMatrix.mul(vec4(snowP,1)).z.negate());
  const snowBlur=abs(snowZ.sub(focus)).div(snowZ.max(.4)).mul(lens).clamp(0,1.2);
  const snowSize=sd.x.pow(3).mul(.072).add(.025)
    .add(sd.w.mul(sd.y.pow(3).mul(.63).add(.15))).add(snowBlur.mul(sd.w.mul(.47).add(.08)));
  snow.positionNode=snowP;
  snow.scaleNode=vec2(snowSize,snowSize.mul(mix(1,.91,sd.w)));
  const disc=abs(d.x).max(abs(d.x.mul(.5).add(d.y.mul(.866)))).max(abs(d.x.mul(.5).sub(d.y.mul(.866))));
  const bokeh=disc.smoothstep(.95,.55).mul(.68).add(exp(disc.sub(.63).pow(2).mul(-33)).mul(.20));
  const flakesAlpha=exp(r.mul(r).mul(-8)).mul(.85);
  snow.colorNode=mix(color(palette.snow[0]),color(palette.snow[1]),sd.z).mul(mix(1.5,.63,sd.w));
  snow.opacityNode=mix(flakesAlpha,bokeh,sd.w)
    .mul(mix(.48,.23,sd.w)).mul(smoothstep(.002,.06,life)).mul(smoothstep(.99,.90,life))
    .mul(smoothstep(.5,1.8,snowZ)).mul(snowPower)
    .mul(mix(1,.43,sd.w.mul(markAmount)));

  const ground=[],gd=[];
  for(let i=0;i<970;i++){
    const a=rng()*TAU,r=.24+Math.pow(rng(),.62)*15;
    ground.push(Math.sin(a)*r,.018+rng()*.09,Math.cos(a)*r);
    gd.push(rng(),rng(),rng());
  }
  const sparks=sprites(scene,970,{ground:[ground,3],groundData:[gd,3]},6);
  const g=attribute('groundData','vec3');
  sparks.positionNode=attribute('ground','vec3');
  const gs=g.y.pow(6).mul(.069).add(.014);
  sparks.scaleNode=vec2(gs,gs);
  sparks.colorNode=mix(color(palette.ground[0]),color(palette.ground[1]),g.z).mul(1.9);
  sparks.opacityNode=exp(r.mul(r).mul(-6)).mul(sin(t.mul(2.1).add(g.x.mul(88))).mul(.35).add(.65));
  return {
    update(seconds,state,playback){
      const {formation,dissolve,rearrange}=actionAt(seconds);
      glitter.visible=!state && seconds>3.75 && seconds<8.06;
      wave.value=state?0:1-formation;
      nebula.value=state?1-state.form:dissolve;
      layout.value=state?1:rearrange;
      if(palette.particleMark && !state) {
        const {gather,formed,release,dispersed}=palette.particleMark;
        markAmount.value=smooth(gather,formed,playback)*(1-smooth(release,dispersed,playback));
      } else markAmount.value=0;
      extraTurn.value=state?0:(palette.extraTurn||0)*smooth(13.8,16.72,seconds);
      treePresence.value=state?state.form:(1-dissolve)*(.24+.76*formation);
      spin.value=state?0:-.045*Math.sin(seconds*.35);
      glowLevel.value=state?1:1-.33*smooth(7.4,8.95,seconds)*(1-smooth(11.1,12.1,seconds));
      bloomPower.value=1;
      snowPower.value=1;
    },
  };
}
