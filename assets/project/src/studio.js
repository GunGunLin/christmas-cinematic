import * as T from 'three/webgpu';
import { abs, color, exp, float, max, mix, mx_noise_float, positionWorld, reflector, screenUV,
  sin, uv, vec2 } from 'three/tsl';

function panorama() {
  const w=384,h=192,data=new Uint16Array(w*h*4);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const u=(i+.5)/w,v=(j+.5)/h;
    const panel=(x,y,wx,wy)=>{
      const dx=Math.min(Math.abs(u-x),1-Math.abs(u-x))/wx,dy=(v-y)/wy;
      return Math.exp(-Math.pow(dx,8)-Math.pow(dy,8));
    };
    const a=panel(.235,.30,.052,.12)*7.9;
    const b=panel(.68,.37,.085,.080)*3.2;
    const c=panel(.45,.26,.047,.11)*3.85;
    const d=panel(.89,.42,.025,.13)*2.9;
    const e=panel(.12,.61,.13,.043)*.73;
    const x=(j*w+i)*4;
    data[x]=T.DataUtils.toHalfFloat(.094+a+b*.91+c*.95+d+e);
    data[x+1]=T.DataUtils.toHalfFloat(.079+a*.95+b*.75+c*.96+d*.69+e*.82);
    data[x+2]=T.DataUtils.toHalfFloat(.086+a*.94+b*.86+c+d*.73+e*.88);
    data[x+3]=T.DataUtils.toHalfFloat(1);
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.LinearSRGBColorSpace;
  tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearFilter;
  tex.flipY=true;tex.needsUpdate=true;
  return tex;
}

export function makeStudio(scene,palette,{reflection=true}={}) {
  scene.background=new T.Color(palette.background);
  scene.environment=panorama();
  scene.environmentIntensity=.65;
  scene.environmentRotation.y=-.59;
  const key=new T.DirectionalLight(palette.key,1.79);key.position.set(-3,9,7);
  const rim=new T.DirectionalLight(palette.rim,1.32);rim.position.set(3,7,-5);
  const soft=new T.DirectionalLight(0xffdfb5,.52);soft.position.set(5,2,6);
  const ambient=new T.HemisphereLight(palette.ambient,palette.ambientGround,.49);
  scene.add(key,rim,soft,ambient);
  for(const [x,y,z,power] of [[-.5,1.7,1.8,8],[1,3.1,.5,7],[-.62,4.2,1.1,6],[.2,6.6,.3,5]]) {
    const lamp=new T.PointLight(0xffd59e,power,6.5,2);
    lamp.position.set(x,y,z);scene.add(lamp);
  }

  const floorMaterial=new T.MeshBasicNodeMaterial();
  const pos=positionWorld.xz, radius=pos.length();
  const noise=mx_noise_float(positionWorld.mul(1.35));
  const pool=exp(radius.mul(radius).mul(-.065));
  const dust=mx_noise_float(positionWorld.mul(40)).mul(.002);
  const contact=exp(pos.mul(vec2(.95,.73)).length().pow(2).mul(-1.25));
  const base=color(palette.background).add(color(palette.floor).mul(pool.mul(noise.mul(.11).add(.19)))).add(dust);
  if(reflection) {
    const image=reflector({resolutionScale:.28, samples:0, bounces:false});
    const ref=image.uvNode;
    const smear=vec2(.0016, .0055).mul(radius.mul(.09).min(1).add(.32));
    const center=image.sample(ref).rgb;
    const blurred=center.mul(.48).add(image.sample(ref.add(smear)).rgb.mul(.26))
      .add(image.sample(ref.sub(smear)).rgb.mul(.26));
    const mottled=noise.mul(.18).add(.36).mul(exp(radius.mul(-.116))).mul(contact.mul(-.67).add(1));
    floorMaterial.colorNode=base.add(blurred.mul(color(palette.reflection)).mul(mottled));
    const floor=new T.Mesh(new T.PlaneGeometry(152,152),floorMaterial);
    floor.rotation.x=-Math.PI/2;scene.add(floor);
    floor.add(image.target);
  } else {
    floorMaterial.colorNode=base;
    const floor=new T.Mesh(new T.PlaneGeometry(152,152),floorMaterial);
    floor.rotation.x=-Math.PI/2;scene.add(floor);
  }

  // The illuminated haze is fixed in the set and falls away in depth.
  for(const [x,y,z,s,power] of [[0,3.1,-7.9,16,.093],[4,1,-9,18,.045],[-7,1.5,-13,17,.045],[0,.7,-17,31,.042]]) {
    const material=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      blending:T.AdditiveBlending,forceSinglePass:true});
    const uvR=uv().sub(.5).mul(2), r=uvR.mul(vec2(1,1.14)).length();
    material.colorNode=color(palette.haze).mul(.46);
    material.opacityNode=exp(r.mul(r).mul(-6.2)).mul(float(power))
      .mul(positionWorld.y.smoothstep(-1.4,1.5)).mul(sin(uvR.x.mul(6).add(uvR.y.mul(8))).mul(.14).add(.86));
    const haze=new T.Mesh(new T.PlaneGeometry(s,s),material);
    haze.position.set(x,y,z);haze.renderOrder=1;scene.add(haze);
  }
}
