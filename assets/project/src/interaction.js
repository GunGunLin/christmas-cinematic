import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { duration, TAU } from './timeline.js';

const $=id=>document.getElementById(id);
const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const status=$('status');
const clamp=T.MathUtils.clamp;
const damp=(a,b,lambda,dt)=>T.MathUtils.damp(a,b,lambda,dt);

function photoDatabase() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('pink-christmas',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function databaseAction(database,mode,action) {
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('photos',mode);
    const req=action(tx.objectStore('photos'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}

function photoGallery(scene) {
  const photos=[],group=new T.Group();
  scene.add(group);group.visible=false;
  const frameGeometry=new RoundedBoxGeometry(1,1,.115,3,.05);
  const frameMaterial=new T.MeshPhysicalNodeMaterial({color:0xd99aab,metalness:.92,roughness:.21,clearcoat:.4});
  const innerMaterial=new T.MeshStandardNodeMaterial({color:0xffdfb2,metalness:.76,roughness:.28});
  const cardGeometry=new T.PlaneGeometry(1,1);
  const front=vector(), finish=new T.Quaternion(), rotation=new T.Quaternion();
  const db=photoDatabase().catch(()=>null);
  let selected=null,fade=0,last=0;

  function feature(id) {
    selected=selected?.id===id?null:photos.find(p=>p.id===id)||null;
    for(const p of photos)p.button.setAttribute('aria-pressed', String(p===selected));
  }
  function updateBases() {
    photos.forEach((p,i)=>{
      const angle=(i/Math.max(photos.length,7))*TAU+.28;
      const y=.9+(i%3)*.85;
      p.base.set(Math.sin(angle)*3.45,y,Math.cos(angle)*3.45);
      p.node.position.copy(p.base);
    });
  }
  async function add(record) {
    const bmp=await createImageBitmap(record.blob,{imageOrientation:'flipY'});
    const map=new T.Texture(bmp);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
    const width=bmp.width>=bmp.height?1.04:1.04*bmp.width/bmp.height;
    const height=bmp.height>=bmp.width?1.04:1.04*bmp.height/bmp.width;
    const node=new T.Group(), outer=new T.Mesh(frameGeometry,frameMaterial);
    outer.scale.set(width+.17,height+.17,1);node.add(outer);
    const rim=new T.Mesh(frameGeometry,innerMaterial);
    rim.scale.set(width+.077,height+.077,.57);rim.position.z=.047;node.add(rim);
    const cover=new T.MeshBasicNodeMaterial({map,toneMapped:false});
    const image=new T.Mesh(cardGeometry,cover);
    image.scale.set(width,height,1);image.position.z=.083;node.add(image);
    group.add(node);
    const li=document.createElement('li'), button=document.createElement('button'), del=document.createElement('button');
    button.textContent=record.name;
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>feature(record.id));
    del.textContent='删除';del.setAttribute('aria-label','删除 '+record.name);
    del.addEventListener('click',async()=>{
      const database=await db;
      if(database)await databaseAction(database,'readwrite',store=>store.delete(record.id));
      const index=photos.findIndex(p=>p.id===record.id);
      if(index<0)return;
      if(selected===photos[index])selected=null;
      photos.splice(index,1);node.removeFromParent();li.remove();map.dispose();cover.dispose();bmp.close();updateBases();
    });
    li.append(button,del);$('gallery').append(li);
    photos.push({...record,node,button,base:vector(),blend:0});
    updateBases();
  }
  db.then(async database=>{
    if(!database)return;
    const saved=await databaseAction(database,'readonly',store=>store.getAll());
    for(const record of saved) await add(record).catch(()=>{});
  });
  $('photos').addEventListener('change',async event=>{
    const files=[...event.target.files];
    event.target.value='';
    for(const file of files){
      try{
        const record={id:crypto.randomUUID(),name:file.name,blob:file};
        await add(record);
        const database=await db;
        if(database)await databaseAction(database,'readwrite',store=>store.put(record));
      }catch(e){status.textContent='照片处理失败 · '+e.message;}
    }
    if(files.length&&!status.textContent.startsWith('照片处理失败'))status.textContent='照片已加入场景';
  });
  return {
    setVisible(visible){group.visible=visible;if(!visible)selected=null;},
    pinch(camera,x,y){
      if(selected){feature(selected.id);return;}
      let near=null,dist=Infinity;
      for(const p of photos){
        const screen=p.node.position.clone().project(camera);
        if(screen.z<-1||screen.z>1)continue;
        const d=Math.hypot(screen.x-x,(screen.y-y)*.75);
        if(d<dist){dist=d;near=p;}
      }
      if(near)feature(near.id);
    },
    update(camera, now) {
      const dt=clamp(now-last,0,.05);last=now;
      camera.getWorldDirection(front).multiplyScalar(3.2).add(camera.position);
      finish.copy(camera.quaternion);
      fade=damp(fade,selected?1:0,8,dt);
      for(const [i,p] of photos.entries()){
        p.blend=damp(p.blend,p===selected?1:0,7,dt);
        p.node.position.copy(p.base);
        p.node.position.y+=.13*Math.sin(now*.6+i);
        p.node.position.lerp(front,p.blend);
        const look=new T.Matrix4().lookAt(camera.position,p.node.position,p.node.up);
        rotation.setFromRotationMatrix(look);
        p.node.quaternion.copy(rotation).slerp(finish,p.blend);
        p.node.scale.setScalar(1+p.blend*.85);
      }
    },
  };
}

export function startInteraction(film,dimensions) {
  const gallery=photoGallery(film.scene),video=$('camera-feed'),audio=new Audio('/assets/'+film.soundtrack);
  audio.preload='auto';audio.volume=.82;
  let mode='film',playing=false,muted=false,clock=19.6,fromPoster=true,changed=true,mediaURL;
  let stream=null,detector=null,videoTime=-1,handGeneration=0,detectAt=0,gestureState='',candidate='',candidateFrames=0;
  let lastX=null,lastY=null,drag=null,analyser=null,audioContext=null;
  const audioBins=new Uint8Array(128);
  const cameraState={yaw:7,pitch:3,form:1,energy:0,updatePhotos:cam=>gallery.update(cam,performance.now()/1000)};
  let goalYaw=7,goalPitch=3,goalForm=1;
  const motion=$('form'),play=$('play'),scrub=$('scrub'),canvas=$('frame');
  const report=message=>{status.textContent=message;};

  function audioStart(){
    if(audioContext)audioContext.resume().catch(()=>{});
    else if(window.AudioContext){
      audioContext=new AudioContext();
      const source=audioContext.createMediaElementSource(audio);
      analyser=audioContext.createAnalyser();analyser.fftSize=256;
      source.connect(analyser);analyser.connect(audioContext.destination);
    }
    audio.play().catch(()=>report('点击播放以启用音频。'));
  }
  function seek(t){
    clock=clamp(t,0,duration);
    if(Number.isFinite(audio.duration))audio.currentTime=clock%audio.duration;
    changed=true;display();
  }
  function display(){
    scrub.value=clock;
    $('time').textContent='00:'+String(Math.floor(clock)).padStart(2,'0')+' / 00:20';
    play.textContent=playing?'暂停':'播放';
  }
  function togglePlay(){
    if(playing){playing=false;audio.pause();}
    else {
      if(mode==='film'&&(fromPoster||clock>=duration))seek(0);
      fromPoster=false;playing=true;audioStart();
    }
    display();
  }
  function switchMode(next){
    mode=next;
    const isFilm=mode==='film';
    $('film').setAttribute('aria-pressed',String(isFilm));
    $('hands').setAttribute('aria-pressed',String(!isFilm));
    $('interactive').hidden=isFilm;scrub.hidden=!isFilm;
    gallery.setVisible(!isFilm);
    if(isFilm){
      stopCamera();seek(0);fromPoster=false;playing=true;audioStart();
    }else{
      cameraState.yaw=goalYaw=7;cameraState.pitch=goalPitch=3;
      if(playing&&audio.ended)audioStart();
    }
    changed=true;display();
  }
  function setForm(value){
    goalForm=value;motion.textContent=value?'解构':'聚合';
  }
  function stopCamera(){
    handGeneration++;
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;video.srcObject=null;video.hidden=true;
    $('camera-toggle').textContent='启用手势';
    $('camera-toggle').disabled=false;
    videoTime=-1;gestureState='';candidate='';candidateFrames=0;lastX=lastY=null;
  }
  async function openCamera(){
    if(stream){stopCamera();report('摄像头已关闭');return;}
    const token=++handGeneration;
    $('camera-toggle').disabled=true;report('正在加载手势识别…');
    try{
      if(!detector){
        const {FilesetResolver,HandLandmarker}=await import('@mediapipe/tasks-vision');
        const files=await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm');
        detector=await HandLandmarker.createFromOptions(files,{
          baseOptions:{modelAssetPath:'/assets/hand_landmarker.task',delegate:'CPU'},
          runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.62,minHandPresenceConfidence:.56,minTrackingConfidence:.61,
        });
      }
      if(token!==handGeneration)return;
      const active=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:480},height:{ideal:360},facingMode:'user'},audio:false});
      if(token!==handGeneration){active.getTracks().forEach(t=>t.stop());return;}
      stream=active;
      video.srcObject=stream;await video.play();video.hidden=false;
      $('camera-toggle').textContent='关闭手势';
      report('手势识别已启用');
    }catch(e){if(token===handGeneration){stopCamera();report('摄像头不可用 · '+e.message);}}
    finally{if(token===handGeneration)$('camera-toggle').disabled=false;}
  }
  function classify(points){
    const d=(a,b)=>Math.hypot(points[a].x-points[b].x,points[a].y-points[b].y,
      (points[a].z-points[b].z)*.6);
    const palm=Math.max(.037,d(0,9));
    const fingers=[8,12,16,20].filter(tip=>d(tip,0)>d(tip-2,0)*1.16).length;
    if(d(4,8)<palm*(gestureState==='pinch'?.41:.27)&&(fingers>=2 || gestureState==='pinch'))return 'pinch';
    if(fingers>=4)return 'open';
    if(fingers<=1)return 'fist';
    return 'neutral';
  }
  function handAt(now){
    if(!detector||!stream||video.readyState<2||video.currentTime===videoTime||now-detectAt<48)return;
    detectAt=now;videoTime=video.currentTime;
    const points=detector.detectForVideo(video,now).landmarks[0];
    if(!points){lastX=lastY=null;candidate='';candidateFrames=0;gestureState='';return;}
    const center=points[9],x=1-center.x,y=center.y;
    if(lastX!==null){
      const dx=x-lastX,dy=y-lastY;
      if(Math.abs(dx)>.007)goalYaw+=clamp(dx,-.052,.052)*144;
      if(Math.abs(dy)>.009)goalPitch=clamp(goalPitch+clamp(dy,-.05,.05)*68,-4,21);
    }
    lastX=x;lastY=y;
    const next=classify(points);
    if(next!==candidate){candidate=next;candidateFrames=1;}
    else candidateFrames++;
    if(candidateFrames===3&&next!==gestureState){
      gestureState=next;
      if(next==='fist')setForm(1);
      if(next==='open')setForm(0);
      if(next==='pinch')gallery.pinch(film.camera,1-(points[4].x+points[8].x),
        1-(points[4].y+points[8].y));
    }
  }
  $('film').onclick=()=>switchMode('film');$('hands').onclick=()=>switchMode('hand');
  $('camera-toggle').onclick=openCamera;motion.onclick=()=>setForm(1-goalForm);
  play.onclick=togglePlay;
  $('mute').onclick=()=>{
    muted=!muted;audio.muted=muted;
    $('mute').setAttribute('aria-pressed',String(muted));
    $('mute').textContent=muted?'取消静音':'静音';
  };
  $('full').onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch(e){report(e.message);}
  };
  scrub.oninput=()=>{fromPoster=false;seek(Number(scrub.value));};
  $('music').onchange=event=>{
    const file=event.target.files[0];if(!file)return;
    if(mediaURL)URL.revokeObjectURL(mediaURL);
    mediaURL=URL.createObjectURL(file);audio.src=mediaURL;
    audio.onloadedmetadata=()=>{
      if(mode==='film')audio.currentTime=clock%audio.duration;
      if(playing)audioStart();
    };
    report('音乐已加载 · '+file.name);
  };
  audio.onended=()=>{
    if(mode!=='film'||mediaURL&&clock<duration)audioStart();
  };
  canvas.onpointerdown=e=>{
    if(mode==='film')return;
    drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||mode==='film')return;
    goalYaw+=(e.clientX-drag[0])*.27;goalPitch=clamp(goalPitch+(e.clientY-drag[1])*.14,-4,21);
    drag=[e.clientX,e.clientY];
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
  window.addEventListener('resize',()=>{film.resize(...dimensions());changed=true;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){drag=null;}});
  window.addEventListener('pagehide',()=>{stopCamera();if(mediaURL)URL.revokeObjectURL(mediaURL);});
  report('');display();
  let last=performance.now();
  function tick(now){
    const dt=clamp((now-last)*.001,0,.10);last=now;
    if(mode==='film'){
      if(playing){
        clock=Math.min(duration,clock+dt);
        if(!mediaURL&&Number.isFinite(audio.duration)&&!audio.paused)clock=Math.min(duration,audio.currentTime);
        if(clock>=duration-.015){clock=duration;audio.pause();playing=false;}
        changed=true;display();
      }
      if(changed)film.render(clock);
    }else{
      handAt(now);
      cameraState.yaw=damp(cameraState.yaw,goalYaw,8,dt);
      cameraState.pitch=damp(cameraState.pitch,goalPitch,8,dt);
      cameraState.form=damp(cameraState.form,goalForm,2.55,dt);
      if(analyser&&playing){
        analyser.getByteFrequencyData(audioBins);
        cameraState.energy=damp(cameraState.energy,(audioBins[2]+audioBins[4]+audioBins[7])/(3*255),8,dt);
      }else cameraState.energy=damp(cameraState.energy,0,8,dt);
      film.render(now/1000,cameraState);
    }
    changed=false;requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
