"""Check the rendered video for freezes and isolated luminance reversals."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import numpy as np
from PIL import Image

p = argparse.ArgumentParser()
p.add_argument('video')
p.add_argument('--ffmpeg', default='ffmpeg')
p.add_argument('--fps', type=float, default=60)
p.add_argument('--heatmap')
p.add_argument('--camera-probe')
args = p.parse_args()

result = subprocess.run([args.ffmpeg,'-hide_banner','-xerror','-i',args.video,
    '-map','0:v:0','-vf','scale=480:270:flags=area,format=gray','-fps_mode','passthrough',
    '-f','rawvideo','-'],capture_output=True,check=True)
width,height=480,270
frames = np.frombuffer(result.stdout,np.uint8).reshape(-1,height,width)
delta = np.diff(frames.astype(np.int16),axis=0)
motion = np.abs(delta).mean(axis=(1,2))
still = motion[1:] < 2.5
reversal = (np.sign(delta[1:]) != np.sign(delta[:-1]))
peak = np.minimum(np.abs(delta[1:]),np.abs(delta[:-1]))
flashes = (peak > 18) & reversal
heat = flashes[still].mean(0) if np.any(still) else np.zeros((height,width))
isolated = np.mean(flashes,axis=(1,2))
media_info = result.stderr.decode(errors='replace')
video_info = re.search(r'Stream #0:.*Video:.*',media_info)
audio_info = re.search(r'Stream #0:.*Audio:.*',media_info)
report = {
    'video':video_info.group(0).strip() if video_info else '',
    'audio':audio_info.group(0).strip() if audio_info else '',
    'frames':len(frames),'duration_at_fps':len(frames)/args.fps,
    'duplicate_adjacent_frames':int(np.count_nonzero(motion==0)),
    'spatially_flat_frames':int(np.count_nonzero(np.ptp(frames,axis=(1,2))<4)),
    'max_mean_luma_jump':round(float(np.abs(delta.mean(axis=(1,2))).max()),4),
    'near_still_pairs':int(np.count_nonzero(still)),
    'recurring_flicker_pixels':int(np.count_nonzero(heat>.05)),
    'max_global_luma_step':round(float(motion.max()),4),
    'max_isolated_flicker_fraction_when_near_still':round(float(isolated[still].max(initial=0)),6),
}
if args.camera_probe:
    camera=json.loads(Path(args.camera_probe).read_text())['stats']
    def shot(start,end):
        window=[f for i,f in enumerate(camera) if start<=f.get('phase',i/60)<=end+1e-8]
        w=np.array([f['W'] for f in window])
        return {'playback_start':round(window[0].get('playback',start),3),
            'playback_end':round(window[-1].get('playback',end),3),
            'width_first_m':round(float(w[0]),4),
            'width_variation_percent':round(float(np.ptp(w)/w[0]*100),8),
            'distance_start_m':round(window[0]['distance'],3),
            'distance_end_m':round(window[-1]['distance'],3),
            'horizontal_fov_start':round(window[0]['fov'],3),'horizontal_fov_end':round(window[-1]['fov'],3)}
    report['opening_dolly']=shot(0,3.65)
    report['corner_dolly']=shot(13.60,15.10)
    eye = np.array([row['position'] for i,row in enumerate(camera) if 8.4<=row.get('phase',i/60)<=11.6])
    envelope = 2.88*np.maximum(.035,1-(eye[:,1]-.28)/6.65)**.89+.60
    report['min_clearance_proxy_in_macro_m']=round(float(np.min(np.hypot(eye[:,0],eye[:,2])-envelope)),3)
if args.heatmap:
    base=frames[len(frames)//2].astype(np.float32)
    rgb=np.repeat((base*.64)[...,None],3,axis=2)
    warning=np.clip(heat/.08,0,1)
    rgb[...,0]=np.maximum(rgb[...,0],warning*255)
    rgb[...,1:]*=1-.55*warning[...,None]
    Image.fromarray(rgb.astype(np.uint8)).save(args.heatmap)
print(json.dumps(report,indent=2))
