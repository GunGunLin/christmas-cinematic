import * as T from 'three/webgpu';
import { attribute, bumpMap, color, float, mix, mx_noise_float, positionLocal,
  sin, smoothstep, uniform, uv } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { actionAt, random, smooth, TAU } from './timeline.js';

const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const lerp = T.MathUtils.lerp;
const UP = V(0,1,0);
export const crown = 6.82;
export const radiusAt = y => 2.88 * Math.pow(Math.max(.035,1-(y-.28)/6.65),.89);
const polar = (r,y,a) => V(Math.sin(a)*r,y,Math.cos(a)*r);
const mat = (color, metalness, roughness, extra) =>
  new T.MeshPhysicalNodeMaterial({color,metalness,roughness,...extra});

function surfaces(palette) {
  const needle = new T.MeshStandardNodeMaterial({ color:0xffffff, vertexColors:true, roughness:.69, side:T.DoubleSide });
  needle.emissiveNode = attribute('color','vec3').mul(.08);
  const chrome = mat(palette.mirror,palette.mirrorMetalness,palette.mirrorRoughness,{clearcoat:.33,clearcoatRoughness:.09});
  const champagne = mat(0xf4d6a0,.87,.24);
  const satin = mat(palette.satin,.14,.32,{sheen:.85,sheenColor:palette.satinSheen,sheenRoughness:.45,side:T.DoubleSide});
  const goldSatin = mat(0xf4d6a0,.31,.28,{sheen:.7,sheenColor:0xffead0,sheenRoughness:.52,side:T.DoubleSide});
  satin.roughnessNode = sin(uv().x.mul(1250)).mul(.039).add(.31);
  const frost = mat(palette.frosted,.47,.48,{clearcoat:.26});
  const grain = mx_noise_float(positionLocal.mul(370));
  frost.roughnessNode = grain.mul(.15).add(.44);
  frost.normalNode = bumpMap(grain,.035);
  const pearl = mat(0xfff4ee,.29,.319,{clearcoat:.36,iridescence:.17});
  const richPaper = mat(palette.paper[0],.14,.51,{sheen:.35,sheenColor:palette.paperSheen});
  const softPaper = mat(palette.paper[1],.17,.45);
  const ivoryPaper = mat(palette.paper[2],.22,.53);
  const glass = mat(palette.glass,.03,.12,{transmission:.84,thickness:.23,ior:1.49,attenuationColor:palette.glassTint,
    attenuationDistance:1.8,dispersion:.2,envMapIntensity:1.5});
  const ribbon = mat(palette.ribbon,.19,.29,{side:T.DoubleSide,transparent:true,opacity:.73,depthWrite:false,
    sheen:.9,sheenColor:palette.ribbonSheen,sheenRoughness:.44,forceSinglePass:true});
  const edgeMask = uv().x.sub(.5).abs().mul(2).smoothstep(.71,.98);
  ribbon.colorNode = mix(color(palette.ribbonCenter),color(palette.ribbonEdge),edgeMask.mul(.79));
  ribbon.opacityNode = edgeMask.mul(.26).add(.62);
  ribbon.emissiveNode = color(palette.ribbonGlow).mul(edgeMask.mul(.22).add(.04));
  ribbon.roughnessNode = sin(uv().y.mul(1900)).mul(.032).add(.31);
  const wire = mat(0x665649,.69,.52);
  const flower = mat(palette.flower,.13,.38,{side:T.DoubleSide,sheen:.86,sheenColor:palette.flowerSheen,clearcoat:.24});
  flower.colorNode = mix(color(palette.petalBase),color(palette.petalTip),uv().y.smoothstep(.05,.76));
  const snow = mat(palette.snowflake,.45,.32,{clearcoat:.4,side:T.DoubleSide});
  const starGain = uniform(1);
  const starGlass = mat(0xffe8cb,.36,.12,{transmission:.55,thickness:.32,ior:1.55,dispersion:.18,clearcoat:1});
  starGlass.emissiveNode = color(0xffd8a2).mul(starGain).mul(.40);
  const starEdge = new T.MeshBasicNodeMaterial();
  starEdge.colorNode = color(0xffead2).mul(starGain.mul(2.1));
  return { needle,chrome,champagne,satin,goldSatin,frost,pearl,richPaper,softPaper,ivoryPaper,
    glass,ribbon,wire,flower,snow,starGain,starGlass,starEdge };
}

function batchInto(target, records) {
  const bins = new Map();
  for (const {geometry,material,matrix,assembly} of records) {
    if (!bins.has(material)) bins.set(material,[]);
    let geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const key of Object.keys(geo.attributes)) {
      if (!['position','normal','uv'].includes(key)) geo.deleteAttribute(key);
    }
    geo.applyMatrix4(matrix);
    if(assembly) {
      const {point,start,duration}=assembly;
      const count=geo.attributes.position.count;
      const pivot=new Float32Array(count*4), lengths=new Float32Array(count).fill(duration);
      for(let i=0;i<count;i++) pivot.set([point.x,point.y,point.z,start],i*4);
      geo.setAttribute('birthPivot',new T.BufferAttribute(pivot,4));
      geo.setAttribute('birthDuration',new T.BufferAttribute(lengths,1));
    }
    bins.get(material).push(geo);
  }
  for (const [material,parts] of bins) {
    const merged = mergeGeometries(parts);
    parts.forEach(geo => geo.dispose());
    target.add(new T.Mesh(merged,material));
  }
}
function placed(records, geometry, material, position, scale=1, rotation=new T.Quaternion()) {
  const dimensions = typeof scale === 'number' ? V(scale,scale,scale) : scale;
  records.push({geometry,material,matrix:new T.Matrix4().compose(position,rotation,dimensions)});
}
const rotate = (x=0,y=0,z=0) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
const sphere = new T.SphereGeometry(1,24,16);
const smallSphere = new T.SphereGeometry(1,9,6);
const cap = new T.CylinderGeometry(1,1.08,1,12);
const ring = new T.TorusGeometry(1,.16,5,16);
const unitBox = new RoundedBoxGeometry(1,1,1,2,.045);
const branchCylinder = new T.CylinderGeometry(.65,1,1,5,1);
const stemCylinder = new T.CylinderGeometry(1,1,1,6,1);
const crystal = new T.LatheGeometry([
  [0,-1.35],[.39,-.9],[.74,-.28],[.68,.28],[.4,.72],[.28,1.0],[0,1.12],
].map(([x,y]) => new T.Vector2(x,y)), 8);
const ribbed = (() => {
  const geometry = new T.SphereGeometry(1,80,26);
  const p = geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const a=Math.atan2(x,z), s=1+.077*Math.cos(18*a)*Math.sqrt(Math.max(0,1-y*y));
    p.setXYZ(i,x*s,y*1.18,z*s);
  }
  geometry.computeVertexNormals();
  return geometry;
})();

function rod(records, a,b,r,material,geometry=stemCylinder) {
  const direction = b.clone().sub(a);
  placed(records,geometry,material,a.clone().lerp(b,.5),V(r,direction.length(),r),
    new T.Quaternion().setFromUnitVectors(UP,direction.normalize()));
}

function sheet(sections, widthSegments=5) {
  const positions=[], uvData=[], indices=[];
  for (let i=0;i<sections.length;i++) {
    const [center,across,width,bulge] = sections[i];
    const outward = across.clone().cross(sections[Math.min(i+1,sections.length-1)][0]
      .clone().sub(sections[Math.max(i-1,0)][0])).normalize();
    for(let j=0;j<=widthSegments;j++) {
      const u=j/widthSegments, p=center.clone().addScaledVector(across,(u-.5)*width);
      p.addScaledVector(outward,bulge*Math.sin(u*Math.PI));
      positions.push(p.x,p.y,p.z); uvData.push(u,i/(sections.length-1));
      if(i && j) {
        const v=i*(widthSegments+1)+j, prev=v-widthSegments-1;
        indices.push(v-1,prev-1,v, v,prev-1,prev);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvData,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

function bow(records, origin, scale, rotation, material, tails=true) {
  const transform = p => p.multiplyScalar(scale).applyQuaternion(rotation).add(origin);
  const across = a => a.applyQuaternion(rotation).normalize();
  for (const side of [-1,1]) {
    const segments = [];
    for(let i=0;i<=24;i++) {
      const a=i/24*TAU;
      segments.push([transform(V(side*(.12+.62*(1-Math.cos(a))),.10+.33*(1-Math.cos(a)),.35*Math.sin(a))),
        across(V(.10*side*Math.sin(a),.85,.45*Math.cos(a))),scale*(.18+.34*Math.sin(a/2)),.07*scale]);
    }
    const geo=sheet(segments);
    placed(records,geo,material,V());
    if(tails) {
      const tail=[];
      for(let i=0;i<=14;i++) {
        const u=i/14;
        tail.push([transform(V(side*(.12+u*.83+Math.sin(u*4)*.12),-u*.97,.15+.2*Math.sin(u*4))),
          across(V(.86,.32*side,-.35*Math.sin(u*6))), scale*(.28+.06*u),.035*scale]);
      }
      placed(records,sheet(tail),material,V());
    }
  }
  placed(records,sphere,material,origin,V(.2,.16,.19).multiplyScalar(scale),rotation);
}

const petal = (() => {
  const sections = [];
  for(let i=0;i<=15;i++) {
    const u=i/15;
    sections.push([V(.11*u*u,u,.14*Math.sin(u*3.5)+.23*u*u*u),V(1,0,.12*u).normalize(),
      Math.max(.009,.72*Math.pow(Math.sin(Math.PI*u),.67)),.13*Math.sin(Math.PI*u)]);
  }
  return sheet(sections,8);
})();
function poinsettia(records,p,a,size,m) {
  const face=rotate(-.13,a,.12);
  for(let ringIndex=0;ringIndex<2;ringIndex++) {
    const count=ringIndex ? 5 : 7;
    for(let i=0;i<count;i++) {
      const q=face.clone().multiply(rotate(.16+ringIndex*.23,0,i/count*TAU+ringIndex*.36));
      placed(records,petal,m.flower,p,size*(ringIndex?.64:1),q);
    }
  }
  for(let i=0;i<11;i++) {
    const a=i*2.39996,r=Math.sqrt(i/11)*.16;
    const local=V(Math.cos(a)*r,Math.sin(a)*r,.075).multiplyScalar(size).applyQuaternion(face);
    placed(records,smallSphere,i%3?m.champagne:m.pearl,p.clone().add(local),size*(.045+(i%3)*.008));
  }
}
function snowflake(records,p,a,size,m) {
  const face=rotate(-.10,a,.13);
  const point=(x,y,z=0) => V(x,y,z).multiplyScalar(size).applyQuaternion(face).add(p);
  for(let j=0;j<6;j++) {
    const th=j*TAU/6, vx=Math.sin(th),vy=Math.cos(th), sx=vy,sy=-vx;
    rod(records,p,point(vx,vy),size*.032,m.snow);
    for(const u of [.48,.70,.87]) {
      for(const side of [-1,1]) {
        rod(records,point(vx*u,vy*u),point(vx*(u+.16)+sx*.135*side,vy*(u+.16)+sy*.135*side,.014),size*.025,m.snow);
      }
    }
    placed(records,smallSphere,m.pearl,point(vx,vy),size*.043);
  }
  placed(records,smallSphere,m.champagne,p,size*.086);
}

function berry(records,p,a,size,m,rng,bulbs) {
  const q=rotate(.18,a+.35,.24);
  const root=p.clone().add(V(0,-.17,-.10).applyQuaternion(q));
  const center=p.clone().add(V(0,.42,0).multiplyScalar(size).applyQuaternion(q));
  rod(records,root,center,.011,m.champagne);
  for(let i=0;i<6;i++) {
    const unit=i/5, side=i%2 ? 1 : -1;
    const stem=root.clone().lerp(center,.21+.72*unit);
    const tip=stem.clone().add(V(side*(.16+.22*(1-unit)),.1+.15*rng(),.05+.14*rng()).multiplyScalar(size).applyQuaternion(q));
    rod(records,stem,tip,.009,m.champagne);
    placed(records,smallSphere,i%3===0?m.pearl:m.chrome,tip,V(.045,.071,.046).multiplyScalar(size),q);
    if(i%2===0) bulbs.push([tip.clone().add(V(0,.042,0)),.045,.2+rng()]);
  }
}

function sphereDecoration(records,p,a,size,type,m) {
  if(type===3) {
    const q=rotate(.1,a,.07);
    placed(records,crystal,m.glass,p,V(size*.80,size*1.29,size*.8),q);
    const top=p.clone().add(V(0,size*1.42,0));
    placed(records,cap,m.champagne,top,V(size*.19,size*.16,size*.19),q);
    for(let j=0;j<3;j++) {
      const th=j*TAU/3;
      rod(records,p.clone().add(polar(size*.58,-size*.37,th)),p.clone().add(polar(size*.42,size*.60,th+.29)),size*.009,m.pearl);
    }
    return;
  }
  const profile=type===2 ? ribbed : sphere;
  const material=[m.chrome,m.frost,m.satin,m.glass,m.pearl][type];
  placed(records,profile,material,p,size,rotate(0,a,.07));
  const top=p.clone().add(V(0,size*(type===2?1.2:1.01),0));
  placed(records,cap,m.champagne,top,V(size*.19,size*.16,size*.19));
  placed(records,ring,m.champagne,top.clone().add(V(0,size*.15,0)),size*.118,rotate(0,a));
  rod(records,top,top.clone().add(V(0,size*.43,0)),.006,m.champagne);
}

function vertexFoliage(sections, m, rng, anchors, palette) {
  const colors = palette.map(c=>new T.Color(c));
  for (const [band,group] of sections.entries()) {
    const vertices=[], normals=[], tones=[], records=[];
    const needleTri=(root,dir,len,w,c) => {
      const side=dir.clone().cross(UP).normalize().multiplyScalar(w), tip=root.clone().addScaledVector(dir,len);
      const shoulder=root.clone().addScaledVector(dir,len*.44);
      const a=shoulder.clone().add(side), b=shoulder.clone().sub(side);
      const crest=shoulder.clone().addScaledVector(dir.clone().cross(side).normalize(),w*.62);
      for(const tri of [[root,a,crest],[a,tip,crest],[tip,b,crest],[b,root,crest]]) {
        const n=tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize();
        for(const v of tri) { vertices.push(v.x,v.y,v.z); normals.push(n.x,n.y,n.z); tones.push(c.r,c.g,c.b); }
      }
    };
    const count=Math.round(18-band*.82);
    for(let j=0;j<count;j++) {
      const a=TAU*j/count+band*2.39996+(rng()-.5)*.21;
      const h=.43+band*.478+(rng()-.5)*.39;
      const maxR=radiusAt(h)*(.81+.22*rng());
      const root=polar(.10+rng()*.09,h+.23,a), tip=polar(maxR,h-.12+.35*rng(),a);
      const mid=root.clone().lerp(tip,.54); mid.y-=.22*(maxR/2.65);
      const stem=new T.QuadraticBezierCurve3(root,mid,tip);
      for(let k=0;k<9;k++) rod(records,stem.getPoint(k/9),stem.getPoint((k+1)/9),(.007+.004*maxR)*(1-k*.077),m.wire,branchCylinder);
      for(let k=0;k<15;k++) {
        const u=.14+k*.058, side=k%2?1:-1;
        const p=stem.getPoint(u), tangent=stem.getTangent(u);
        const twigLen=(.45+.45*rng())*(.33+.31*maxR)*Math.sin(Math.PI*(.12+.83*u));
        const twigDir=polar(1,.32+.46*rng(),a+side*(.32+.76*(1-u))).normalize();
        const twigTip=p.clone().addScaledVector(twigDir,twigLen);
        rod(records,p,twigTip,.0058,m.wire,branchCylinder);
        for(let n=0;n<21;n++){
          const s=(n+.6)/22;
          const center=p.clone().lerp(twigTip,s);
          const angle=a+(n%2?1:-1)*(.48+.99*rng());
          const dir=polar(.9,.48+rng()*.95,angle).addScaledVector(tangent,.44).normalize();
          const len=(.095+.15*rng())*(.7+.31*maxR)*(1-.30*s);
          const index=Math.min(colors.length-1,Math.floor(rng()*4+s*1.37+u*1.6));
          needleTri(center,dir,len,.011+.007*rng(),colors[index]);
          if (n%7===0) anchors.push(center.clone().addScaledVector(dir,len*.7));
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    group.add(new T.Mesh(geo,m.needle));
    batchInto(group,records);
  }
}

export function ribbonPath(u) {
  const h=.47+u*6.09, a=2.46+u*TAU*4.08;
  return polar(radiusAt(h)+lerp(.27,.13,u)+.078*Math.cos(a*2),h,a);
}
function bandsForRibbon(m,bands) {
  for(let j=0;j<bands.length;j++) {
    const sections=[];
    for(let k=0;k<=47;k++) {
      const u=(j+k/47)/bands.length, p=ribbonPath(u), a=2.46+u*TAU*4.08;
      const angle=.22*Math.sin(u*23)+.12;
      const across=V(Math.sin(a)*angle,1,Math.cos(a)*angle).normalize();
      sections.push([p,across,lerp(.365,.20,u)+.018*Math.cos(a*4),.035+.012*Math.cos(a)]);
    }
    const mesh=new T.Mesh(sheet(sections,9),m.ribbon);
    mesh.renderOrder=3;
    bands[j].add(mesh);
  }
}
function pentagram(m) {
  const star=new T.Group(), records=[];
  const points=Array.from({length:10},(_,i)=>{
    const a=i*TAU/10,r=i%2?.34:.83;
    return V(Math.sin(a)*r,Math.cos(a)*r,0);
  });
  const positions=[];
  for(const face of [-1,1]) {
    const peak=V(0,.005,face*.245);
    points.forEach((p,i) => {
      const q=points[(i+1)%10], a=p.clone().add(V(0,0,face*.035)),b=q.clone().add(V(0,0,face*.035));
      const tri=face===1 ? [peak,b,a] : [peak,a,b];
      tri.forEach(v=>positions.push(v.x,v.y,v.z));
      rod(records,a,b,.012,m.starEdge);
      rod(records,peak,a,i%2?.007:.010,m.starEdge);
      if(face===1) rod(records,p.clone().add(V(0,0,-.035)),a,.010,m.starEdge);
    });
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.computeVertexNormals();
  star.add(new T.Mesh(geo,m.starGlass)); batchInto(star,records);
  star.position.set(0,7.31,0);
  return star;
}

function revealSamples(out, records, point, start, duration, radius, count, rng, transform) {
  const candidates=records.map(({geometry,matrix})=>{
    if(!geometry.boundingSphere) geometry.computeBoundingSphere();
    const scale=new T.Vector3().setFromMatrixScale(matrix);
    const area=geometry.boundingSphere.radius**2*(scale.x*scale.y+scale.y*scale.z+scale.z*scale.x);
    return {geometry,matrix,area};
  });
  let total=0;
  const weights=candidates.map(part=>total+=part.area);
  for(let i=0;i<count;i++){
    const chosen=rng()*total;
    const index=weights.findIndex(weight=>chosen<weight);
    const {geometry,matrix}=candidates[index];
    const attr=geometry.attributes.position, triangles=geometry.index;
    const face=3*Math.floor(rng()*(triangles?triangles.count:attr.count)/3);
    const vertex=id=>V().fromBufferAttribute(attr,triangles?triangles.getX(id):id);
    const a=vertex(face), b=vertex(face+1), c=vertex(face+2);
    const q=Math.sqrt(rng()),v=rng();
    const end=a.multiplyScalar(1-q).addScaledVector(b,q*(1-v)).addScaledVector(c,q*v).applyMatrix4(matrix);
    if(transform) end.applyMatrix4(transform);
    out.push({end,point,start,duration,radius,attached:!transform});
  }
}

function parcels(m,reveals,rng) {
  const specs=[
    [-2.87,.61,.34,1.21,1.21,1.02,-.10,0],[-2.3,.302,1.54,.94,.604,.84,.21,1],
    [-1.48,.245,2.44,.68,.49,.62,-.13,2],[1.21,.32,2.4,1.25,.64,.91,.13,1],
    [2.58,.485,1.41,1.13,.97,.99,-.13,0],[3.08,.36,.37,1.00,.72,1.03,.25,1],
    [2.15,.2,2.64,.67,.4,.66,-.12,0],[-2.85,.236,-.77,.92,.472,.77,.38,2],
    [.39,.3,-2.66,1.08,.6,.91,-.19,0],
  ];
  const starts=[4.34,4.48,4.62,4.77,4.96,5.06,4.90,4.68,4.84];
  return specs.map(([x,y,z,w,h,d,yaw,k],i)=>{
    const group=new T.Group(), records=[];
    const paper=[m.richPaper,m.softPaper,m.ivoryPaper][k], ribbon=k===0?m.goldSatin:m.satin;
    const lid=h*.19, band=w*.15;
    placed(records,unitBox,paper,V(0,h*.48,0),V(w,h*.96,d));
    placed(records,unitBox,paper,V(0,h-lid*.26,0),V(w*1.06,lid,d*1.06));
    placed(records,unitBox,ribbon,V(0,h+lid*.26,0),V(w*1.065,.014,band));
    placed(records,unitBox,ribbon,V(0,h+lid*.27,0),V(band,.014,d*1.065));
    for(const dir of [-1,1]) {
      placed(records,unitBox,ribbon,V(dir*(w*.501),h*.47,0),V(.014,h*.91,band));
      placed(records,unitBox,ribbon,V(0,h*.47,dir*d*.501),V(band,h*.91,.014));
      placed(records,unitBox,ribbon,V(dir*w*.531,h-lid*.26,0),V(.015,lid,band));
      placed(records,unitBox,ribbon,V(0,h-lid*.26,dir*d*.531),V(band,lid,.015));
    }
    const bowGroup=new T.Group(), bowRecords=[];
    const bowY=h+lid*.25;
    bow(bowRecords,V(),w*.36,rotate(-.18,.16,.06),ribbon,false);
    batchInto(group,records);batchInto(bowGroup,bowRecords);
    bowGroup.position.y=bowY;group.add(bowGroup);
    group.position.set(x,0,z); group.rotation.y=yaw;group.updateMatrix();
    const start=starts[i], duration=.31;
    revealSamples(reveals,records,V(x,h*.5,z),start,duration,w*.79,178,rng,group.matrix);
    const bowMatrix=group.matrix.clone().multiply(new T.Matrix4().makeTranslation(0,bowY,0));
    revealSamples(reveals,bowRecords,V(x,bowY,z),start+.18,.26,w*.44,68,rng,bowMatrix);
    return {group,bowGroup,start,duration};
  });
}

export function makeTree(scene, theme) {
  const m=surfaces(theme.ornaments), rng=random(92425), effectRng=random(217109);
  const tree=new T.Group(), ornaments=new T.Group(), bands=[], anchors=[], bulbs=[], reveals=[];
  const gifts=parcels(m,reveals,effectRng);
  scene.add(tree,...gifts.map(gift=>gift.group));tree.add(ornaments);
  const assemblyTime=uniform(0), assemblyPresence=uniform(1), animatedMaterials=new Map(), ornamentRecords=[];
  function addOrnament(records,point,start,duration,radius,count) {
    for(const entry of records) {
      if(!animatedMaterials.has(entry.material)) {
        const material=entry.material.clone();
        // NodeMaterial.clone copies the graph, and PhysicalMaterial.copy preserves the PBR inputs.
        T.MeshPhysicalMaterial.prototype.copy.call(material,entry.material);
        const pivot=attribute('birthPivot','vec4'), span=attribute('birthDuration','float');
        const absent=smoothstep(pivot.y.mul(.058).add(3.6),pivot.y.mul(.066).add(4.2),assemblyTime);
        const born=smoothstep(pivot.w.add(.10),pivot.w.add(span),assemblyTime);
        const size=absent.oneMinus().add(born).mul(assemblyPresence);
        material.positionNode=pivot.xyz.add(positionLocal.sub(pivot.xyz).mul(size.max(.0001)));
        const settles = smoothstep(pivot.w.add(span.mul(.53)),pivot.w.add(span.mul(1.29)),assemblyTime);
        const bloomAtContact=born.mul(settles.oneMinus()).mul(.24);
        material.emissiveNode=(material.emissiveNode||color(0x000000))
          .add(color(0xffd9ae).mul(bloomAtContact));
        animatedMaterials.set(entry.material,material);
      }
      ornamentRecords.push({...entry,material:animatedMaterials.get(entry.material),assembly:{point,start,duration}});
    }
    revealSamples(reveals,records,point,start,duration,radius,count,effectRng);
  }
  for(let i=0;i<14;i++){const g=new T.Group(); bands.push(g); tree.add(g);}
  vertexFoliage(bands,m,rng,anchors,theme.foliage);
  bandsForRibbon(m,bands);
  const bandRecords=bands.map(()=>[]);
  for(let i=0;i<bands.length;i++) {
    rod(bandRecords[i],V(0,.06+i*.49,0),V(0,.567+i*.49,0),.117*(1-i*.035),m.wire,branchCylinder);
  }
  for(let i=0;i<13;i++) {
    const y=.61+i*.471,count=Math.round(11-i*.44), r=radiusAt(y);
    for(let j=0;j<count;j++) {
      const a=j/count*TAU+i*2.39996+(rng()-.5)*.31;
      const p=polar(r*(.93+.11*rng()),y+(rng()-.5)*.29,a);
      const kind=(j+i*2)%10;
      const size=(.13+.13*rng())*(.77+.26*r/2.6);
      const records=[];
      if(kind===1) snowflake(records,p.clone().add(polar(.15,0,a)),a,size*1.62,m);
      else if(kind===4) poinsettia(records,p.clone().add(polar(.15,0,a)),a,size*1.74,m);
      else if(kind===6) berry(records,p,a,.8+.33*rng(),m,rng,bulbs);
      else sphereDecoration(records,p,a,size,[0,0,1,2,0,3,1,4,0,2][kind],m);
      const delay=.025*j+.115*(1-Math.cos(a+.39));
      addOrnament(records,p,5.08+p.y*.318+delay,.30,size*2.25,25);
    }
  }
  const heroes=[
    [.23,1.04,.29,0],[-.54,1.62,.25,2],[.72,2.14,.34,5],[-.27,2.89,.32,6],
    [.47,3.45,.23,0],[-.58,3.91,.30,7],[.14,4.29,.26,3],[.10,5.25,.28,5],
    [-.39,5.86,.17,0],[.82,4.58,.31,5],[.49,3.97,.24,3],[-.68,4.77,.23,3],
    [1.19,3.57,.29,0],[.92,3.19,.35,7],[-.77,1.01,.26,0],[.85,1.12,.25,1],
  ];
  for(const [a,y,s,type] of heroes) {
    const p=polar(radiusAt(y)+.20,y,a);
    const records=[];
    if(type===5) poinsettia(records,p,a,s*1.45,m);
    else if(type===6) snowflake(records,p,a,s*1.25,m);
    else if(type===7) bow(records,p,s,rotate(-.10,a,-.22),m.satin);
    else sphereDecoration(records,p,a,s,type,m);
    const start=5.12+y*.315+.19*(1-Math.cos(a+.5));
    addOrnament(records,p,start,.36,s*2.65,108);
  }
  batchInto(ornaments,ornamentRecords);
  bands.forEach((band,i)=>batchInto(band,bandRecords[i]));
  const star=pentagram(m);
  tree.add(star);
  for(let i=0;i<870;i++) {
    const u=(i+rng()*.6)/870, y=.28+u*6.42, a=i*2.399963+rng()*.28;
    const r=radiusAt(y)*(.72+.32*rng());
    bulbs.push([polar(r,y,a),.032+.069*Math.pow(rng(),3),rng()]);
  }
  bulbs.push([V(0,7.31,.19),.24,1]);

  function update(t, state) {
    const phase=actionAt(t);
    const strength=state ? state.form : 1-phase.dissolve;
    const yaw=state ? 0 : -.045*Math.sin(t*.35);
    tree.rotation.y=yaw;
    for(const [i,band] of bands.entries()) {
      const build=state ? 1 : 1-smooth(3.56+i*.043,4.61+i*.041,t)+smooth(4.95+i*.151,5.45+i*.153,t);
      const collapse=smooth(.04,.64,strength)*build;
      band.visible=collapse>.009;
      band.scale.set(Math.max(.002,collapse), Math.max(.04,collapse*.48+.52), Math.max(.002,collapse));
      const y=.40+i*.47;
      band.position.y=y*(1-band.scale.y);
    }
    assemblyTime.value=state?0:t;
    assemblyPresence.value=smooth(.04,.64,strength);
    ornaments.visible=assemblyPresence.value>.009;
    star.visible=strength>.14;
    const starBuild=state ? 1 : 1-smooth(4.02,4.82,t)+smooth(7.07,7.58,t);
    star.scale.setScalar(Math.max(.001,starBuild*smooth(.1,.74,strength)));
    star.rotation.y=.16*Math.sin(t*.52);
    m.starGain.value=(state?1.04:phase.star)*starBuild;
    for(const [i,{group,bowGroup,start,duration}] of gifts.entries()) {
      const disassembly=1-smooth(3.6+i*.015,4.12+i*.009,t);
      const born=smooth(start+.075,start+duration,t);
      const build=state?1:disassembly+born;
      const factor=build*(.35+.65*smooth(.05,.85,strength));
      group.visible=factor>.01;
      group.scale.set(Math.max(.001,factor),Math.max(.001,factor*.97+.03*factor*factor),Math.max(.001,factor));
      const tied=state?1:disassembly+smooth(start+.25,start+.44,t);
      bowGroup.scale.setScalar(Math.max(.001,tied));
    }
  }
  return {update, bulbs, anchors, tree, gifts, reveals};
}
