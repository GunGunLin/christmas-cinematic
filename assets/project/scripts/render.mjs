import { chromium } from 'playwright-core';
import { createWriteStream, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { themes } from '../src/themes.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const option=(name,fallback)=>args.find(s=>s.startsWith('--'+name+'='))?.split('=').slice(1).join('=')??fallback;
const preview=args.includes('--preview');
const probe=args.includes('--probe');
const portrait=args.includes('--portrait');
const themeName=option('theme','pink');
if(!Object.hasOwn(themes,themeName))throw new Error('Unknown theme: '+themeName);
const {stem,soundtrack}=themes[themeName];
const outputStem=stem+(portrait?'_Portrait':'');
const w=+option('width',portrait?(preview?540:1080):(preview?960:3840));
const h=+option('height',portrait?w*16/9:w*9/16), fps=+option('fps',60);
const videoQuality=['-crf',portrait ? (preview?'21':'18') : (preview?'18':'16')];
if(portrait) videoQuality.push('-maxrate',preview?'4000k':'12000k','-bufsize',preview?'6000k':'18000k');
const from=+option('from',0), to=+option('to',20), frames=Math.round((to-from)*fps);
const stills=option('stills','').split(',').filter(Boolean).map(Number);
const out=resolve(root,option('out',preview?`renders/${outputStem}_Preview.mp4`:`${outputStem}_Cinematic${portrait?'_1080p':'_4K'}.mp4`));
const stage=out+'.in-progress.mp4';
const standardChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome=process.env.CHROME || (existsSync(standardChrome)?standardChrome:null);
const ff=process.env.FFMPEG || 'ffmpeg';
const audio=resolve(root,'assets',soundtrack);
mkdirSync(dirname(out),{recursive:true});
mkdirSync(resolve(root,'renders'),{recursive:true});
let encoder,encoderDone,server,browser,elementary;
function ffmpeg(options) {
  const p=spawn(ff,['-hide_banner','-loglevel','warning','-y',...options],{stdio:['pipe','inherit','inherit']});
  p.stdin.on('error',()=>{});
  const done=once(p,'exit').then(([code])=>{if(code!==0)throw new Error('FFmpeg exit '+code);});
  done.catch(()=>{});
  return [p,done];
}

try {
  server=await serve(0,(req,res)=>{
    if(req.method!=='POST'||!req.url?.startsWith('/__frame')) return false;
    const stream=elementary||encoder?.stdin;
    if(!stream || stream.destroyed){res.writeHead(503).end();return true;}
    req.pipe(stream,{end:false});
    req.once('end',()=>res.writeHead(204).end());
    return true;
  });
  const flags=['--enable-unsafe-webgpu','--enable-features=WebGPUDeveloperFeatures',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required'];
  if(args.includes('--software')) flags.push('--use-angle=swiftshader','--enable-unsafe-swiftshader');
  browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),args:flags,
    headless:!args.includes('--headed')});
  const page=await browser.newPage({viewport:{width:Math.min(w,1280),height:Math.min(h,720)}});
  const seen=new Set();
  const log=(type,msg)=>{
    if(seen.has(msg))return;seen.add(msg);
    if(seen.size<30) console.error('['+type+'] '+msg.slice(0,1450));
  };
  page.on('pageerror',e=>log('page',e.stack||e.message));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))log(m.type(),m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}/?offline&theme=${themeName}&w=${w}&h=${h}${args.includes('--fast')?'&fast':''}${args.includes('--no-reflection')?'&no-reflection':''}`);
  await page.waitForFunction(()=>window.READY||window.FILM_ERROR,{},{timeout:120000});
  const result=await page.evaluate(()=>({info:window.film?.info,error:window.FILM_ERROR}));
  if(result.error)throw new Error(result.error);
  console.log('WebGPU',result.info,`${w}×${h} ${fps}fps`);

  if(probe) {
    const report=await page.evaluate(()=>{
      const stats=[];
      for(let i=0;i<=1200;i++) stats.push(window.film.probe(i/60));
      return {stats,frames:stats.length};
    });
    writeFileSync(resolve(root,portrait?`renders/${outputStem}_camera-probe.json`:themeName==='pink'?'renders/camera-probe.json':'renders/classic-camera-probe.json'),JSON.stringify(report));
  }
  for(const t of stills){
    const file=resolve(root,'renders',`${outputStem}_${t.toFixed(2).replace('.','_')}s.png`);
    const png=await page.evaluate(async ({t,w,h})=>{
      const still=new OffscreenCanvas(w,h);
      const ctx=still.getContext('2d');
      const result=await window.film.readFrame(t,(bytes,stride)=>{
        const rgba=new Uint8ClampedArray(w*h*4);
        for(let j=0;j<h;j++)rgba.set(bytes.subarray(j*stride,j*stride+w*4),j*w*4);
        ctx.putImageData(new ImageData(rgba,w,h),0,0);
        return still.convertToBlob({type:'image/png'});
      });
      const reader=new FileReader();
      return await new Promise((resolve,reject)=>{
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(result);
      });
    },{t,w,h});
    writeFileSync(file,Buffer.from(png,'base64'));
    console.log('Still',t,file);
  }
  if(args.includes('--stills-only')||probe) process.exitCode=0;
  else {
    const bitrate=+option('bitrate',w>=3840?68000000:w>=1920?23000000:8200000);
    const config=await page.evaluate(async({w,h,fps,bitrate})=>{
      if(!window.VideoEncoder)return null;
      for(const codec of (w>=3840?['avc1.640034','avc1.640033']:['avc1.64002A','avc1.640028'])){
        const config={codec,width:w,height:h,framerate:fps,bitrate,
          hardwareAcceleration:'prefer-hardware',latencyMode:'realtime',avc:{format:'annexb'}};
        const result=await VideoEncoder.isConfigSupported(config).catch(()=>null);
        if(result?.supported)return result.config;
      }
      return null;
    },{w,h,fps,bitrate});
    const useCodec=!!config&&!args.includes('--jpeg')&&(!portrait||preview);
    const rawPath=out+'.h264';
    if(useCodec) elementary=createWriteStream(rawPath);
    else {
      [encoder,encoderDone]=ffmpeg(['-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','-',
        '-ss',String(from),'-i',audio,'-frames:v',String(frames),'-t',String(to-from),
        '-c:v','libx264','-preset','veryfast',...videoQuality,
        '-profile:v','high','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709',
        '-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','320k','-movflags','+faststart',stage]);
    }
    console.log(useCodec?'Hardware H.264 intermediate':'JPEG pipe → FFmpeg',config?.codec||'');
    await page.exposeFunction('renderProgress',info=>console.log(info));
    await page.evaluate(async({config,frames,fps,from,useCodec,w,h})=>{
      const transfer=useCodec?null:new OffscreenCanvas(w,h);
      const context=transfer?.getContext('2d');
      const chunks=[];
      let sentFrames=0;
      const send=async body=>{
        const result=await fetch('/__frame',{method:'POST',body});
        if(!result.ok)throw new Error('Frame transport HTTP '+result.status);
      };
      let encoder, failure;
      if(useCodec){
        encoder=new VideoEncoder({
          output(chunk){
            const expected=Math.round(sentFrames++*1e6/fps);
            if(chunk.timestamp!==expected)failure=new Error('VideoEncoder emitted an unexpected timestamp: '+chunk.timestamp+' instead of '+expected);
            const bytes=new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);chunks.push(bytes);
          },error(error){failure=error;}
        });
        encoder.configure(config);
      }
      const start=performance.now();
      for(let i=0;i<frames;i++){
        if(failure)throw failure;
        const t=from+i/fps;
        if(useCodec) {
          await window.film.readFrame(t,(bytes,stride)=>{
            const frame=new VideoFrame(bytes,{timestamp:Math.round(i*1e6/fps),format:'RGBA',
              codedWidth:w,codedHeight:h,layout:[{offset:0,stride}],
              duration:Math.round((i+1)*1e6/fps)-Math.round(i*1e6/fps),alpha:'discard',
              colorSpace:{primaries:'bt709',transfer:'iec61966-2-1',matrix:'rgb',fullRange:true}});
            encoder.encode(frame,{keyFrame:i%(fps*2)===0});
            frame.close();
          });
          if(encoder.encodeQueueSize>7) await new Promise(r=>encoder.addEventListener('dequeue',r,{once:true}));
          if(chunks.length>=8) await send(new Blob(chunks.splice(0)));
        } else {
          const jpeg=await window.film.readFrame(t,(bytes,stride)=>{
            const rgba=new Uint8ClampedArray(w*h*4);
            for(let j=0;j<h;j++)rgba.set(bytes.subarray(j*stride,j*stride+w*4),j*w*4);
            context.putImageData(new ImageData(rgba,w,h),0,0);
            return transfer.convertToBlob({type:'image/jpeg',quality:.975});
          });
          await send(jpeg);
        }
        if(i%Math.max(24,fps*2)===0 || i===frames-1) {
          await window.renderProgress(`frame ${i+1}/${frames} · ${((performance.now()-start)/1000).toFixed(1)}s`);
        }
      }
      if(useCodec){
        await encoder.flush(); if(failure)throw failure;
        if(sentFrames!==frames)throw new Error('VideoEncoder emitted '+sentFrames+' of '+frames+' frames');
        if(chunks.length)await send(new Blob(chunks.splice(0)));
        encoder.close();
      }
    },{config,frames,fps,from,useCodec,w,h});
    if(useCodec) {
      elementary.end();await once(elementary,'finish');
      // Decode the transport stream and author the delivery MP4 at fixed times.
      console.log('FFmpeg · encoding delivery MP4');
      const [,done]=ffmpeg(['-fflags','+genpts','-r',String(fps),'-f','h264','-i',rawPath,'-ss',String(from),'-i',audio,
        '-map','0:v:0','-map','1:a:0','-vf','setpts=N/FRAME_RATE/TB,setsar=1','-r',String(fps),'-fps_mode','cfr',
        '-c:v','libx264','-preset','veryfast',...videoQuality,'-profile:v','high','-pix_fmt','yuv420p',
        '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','iec61966-2-1',
        '-c:a','aac','-b:a','320k','-t',String(to-from),'-movflags','+faststart',stage]);
      await done;
      const {unlinkSync}=await import('node:fs');unlinkSync(rawPath);
    } else { encoder.stdin.end();await encoderDone; }
    renameSync(stage,out);
    console.log('Wrote',out);
  }
} finally {
  if(encoder && !encoder.stdin.destroyed)encoder.stdin.end();
  if(elementary && !elementary.destroyed)elementary.end();
  await browser?.close();
  server?.close();
}
