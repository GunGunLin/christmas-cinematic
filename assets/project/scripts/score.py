"""Original deterministic score and 60 Hz waveform/spectral analysis."""
import argparse
import json
import wave
from pathlib import Path
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('--theme', choices=['pink', 'classic'], default='pink')
classic = parser.parse_args().theme == 'classic'
ROOT = Path(__file__).resolve().parents[1] / 'assets'
FS = 48000
SECONDS = 20
N = SECONDS * FS
BPM = 108
BEAT = 60 / BPM
CUES = {name: beat * BEAT for name, beat in [('open',4.5),('star',11),('reveal',22 if classic else 24),('title',30)]}
rng = np.random.default_rng(20261205)
audio = np.zeros((N, 2), dtype=np.float64)

def note(midi, start, length, amplitude, kind, pan=0):
    n = int(FS * length)
    x = np.arange(n) / FS
    f = 440 * 2**((midi-69)/12)
    phase = 2*np.pi*f*x
    if kind == 'felt':
        s = sum(a*np.sin(phase*h+ph)*np.exp(-x*d) for a,h,ph,d in [
            (.70,1,0,1.5),(.32,2.002,.2,2.4),(.15,3.01,0,5),(.095,4.035,.2,9),(.05,6.2,0,16)])
        envelop = np.minimum(1,x*150)
    elif kind == 'pluck':
        s = (np.sin(phase)*np.exp(-x*5.1) + .35*np.sin(phase*2.003)*np.exp(-x*10)
             + .14*np.sin(phase*3.009)*np.exp(-x*16))
        envelop = np.minimum(1,x*106)
    elif kind == 'bell':
        s = sum(a*np.sin(phase*h)*np.exp(-x*d) for a,h,d in [
            (.58,1,1.3),(.3,2.01,2.1),(.16,2.76,3.4),(.10,4.10,5.5),(.08,5.42,8.5)])
        envelop = np.minimum(1,x*240)
    else:
        s = (np.sin(phase+.17*np.sin(2*np.pi*4.1*x)) + .3*np.sin(2.004*phase+.9)
             + .152*np.sin(3.003*phase+1.4)) * (.89+.11*np.sin(2*np.pi*.83*x+midi))
        envelop = np.sin(np.pi*np.minimum(x/.59,1)/2)**2
    fade=np.minimum(1,(length-x)*5)
    write(s*envelop*fade*amplitude,start,pan)

def write(values, start, pan):
    index = int(start*FS)
    usable = min(len(values),N-index)
    if usable <= 0:
        return
    audio[index:index+usable] += values[:usable,None]*np.sqrt([(1-pan)/2,(1+pan)/2])

def wash(start,length,amplitude,pan):
    x=np.arange(int(length*FS))/FS
    envelope=np.sin(np.pi*x/length)**2
    f0,f1=110,780
    phase=2*np.pi*(f0*x+(f1-f0)*x*x/(2*length))
    q=rng.standard_normal(len(x))
    noise=q-np.concatenate(([0],q[:-1]))
    shiver=sum(np.sin(phase*(i*.178+1)+i)*(.22/i) for i in range(1,9))
    write(envelope*(shiver+.018*noise)*amplitude,start,pan)

def sleigh(start, amplitude, pan):
    x=np.arange(int(FS*.22))/FS
    q=rng.standard_normal(len(x))
    bright=(q-np.concatenate(([0],q[:-1])))*.18
    rings=sum(np.sin(2*np.pi*f*x+phase)*g for f,phase,g in [
        (2163,.2,.29),(3069,1.8,.24),(4089,.3,.19),(5361,2,.08)])
    write((bright+rings)*np.minimum(1,x*900)*np.exp(-x*33)*amplitude,start,pan)

chords=[[53,60,64,67,69],[50,57,60,64,65],[46,53,57,60,64],[48,55,58,62,65],
        [50,57,60,65,69],[46,53,60,62,65],[48,55,60,64,67],[53,60,64,67,69],[53,60,64,69,72]]
melody=[
    [77,None,76,72,74,None,69,None],[72,None,76,None,77,81,79,None],
    [77,None,74,72,69,None,72,None],[74,77,82,None,79,77,76,None],
    [81,None,84,86,84,81,79,None],[82,84,86,None,89,88,86,None],
    [84,86,88,91,89,None,84,None],[89,None,88,84,81,None,84,None],
    [81,None,79,None,77,None,None,None]]
for i,chord in enumerate(chords):
    start=i*BEAT*4
    for k,n in enumerate(chord):
        note(n-12 if k==0 else n,start+.023*k,3.38,.040 if k==0 else .021,'strings',(-.63+.31*k))
    arpeggio=[0,2,3,4,1,3,2,4] if i<8 else [0,2,3,4,2,4]
    for j,k in enumerate(arpeggio):
        note(chord[k],start+j*BEAT/2,1.82,.12 if j in [0,4] else .061,'felt',-.32+(j%4)*.16)
    if 1 <= i <= 7:
        for j,gain in [(0,.074),(1.5,.047),(2,.064),(3.5,.040)]:
            note(chord[0]-12 if j in [0,2] else chord[1]-12,start+j*BEAT,.76,
                 gain*(1.19 if i in [3,6,7] else 1),'pluck',-.08)
    if 2 <= i <= 7:
        for j,gain in [(1.5,.026),(2.75,.025),(3.5,.032)]:
            sleigh(start+j*BEAT,gain*(1.27 if i==6 else 1),-.28 if j<2 else .35)
    for j,n in enumerate(melody[i]):
        if n is None:
            continue
        note(n,start+j*BEAT/2+.017,2.35,.086 if i<4 else .10,'felt',.18)
        if (i+j)%3==0 or i in [5,6,7] and j%2==0:
            note(n+12,start+j*BEAT/2+.024,1.87,.023,'bell',.51 if j%3 else -.48)
for name,root in [('open',77),('star',82),('reveal',82 if classic else 84),('title',89)]:
    t=CUES[name]
    gain={'open':.087,'star':.093,'reveal':.110,'title':.075}[name]
    for j,n in enumerate([root,root+7,root+12,root+16]):
        note(n,t+j*.029,3.07,gain/(1+j*.36),'bell',-.55+j*.36)
    if name in ['open','reveal']:
        note(root-36,t,.94,.105 if name=='reveal' else .074,'pluck',0)
    if name!='title':
        wash(t-.86,1.29,.15 if name=='reveal' else .085,-.36 if name=='star' else .45)
sleigh(.5*BEAT,.035,.35)
wash(7.05 if classic else 7.5,1.72 if classic else 1.91,.054,-.57)
wash(CUES['reveal']+.57 if classic else 13.9,2.02 if classic else 2.52,.078,.29)

dry=audio.copy()
for i,(delay,gain) in enumerate([(.051,.086),(.091,.118),(.137,.11),(.201,.09),(.283,.068),
      (.379,.047),(.481,.032),(.617,.024),(.723,.016),(.941,.014), (1.16,.009)]):
    k=int(delay*FS)
    audio[k:]+=dry[:-k,::-1 if i%2 else 1]*gain
fade=np.linspace(0,1,int(FS*1.34))**1.45
audio[-len(fade):]*=fade[::-1,None]
audio*=.80/np.max(np.abs(audio))
with wave.open(str(ROOT/('classic-christmas-score.wav' if classic else 'pink-christmas-score.wav')),'wb') as out:
    out.setparams((2,2,FS,N,'NONE','not compressed'))
    out.writeframes((audio*32767).astype('<i2').tobytes())

mono=audio.mean(axis=1)
features=[]
for i in range(1201):
    k=i*800
    samples=mono[max(0,k-1024):min(N,k+1024)]
    padded=np.zeros(2048)
    padded[:len(samples)]=samples
    bins=np.abs(np.fft.rfft(padded*np.hanning(2048)))
    features.append([float(np.sqrt(np.mean(padded**2))), *[float(np.sum(bins[a:b])) for a,b in [(1,11),(11,65),(65,470)]]])
f=np.array(features)
f/=np.maximum(np.percentile(f,95,axis=0),.0001)
f=np.clip(f,0,2)
flux=np.maximum(0,np.diff(f[:,1:],axis=0,prepend=f[:1,1:])).mean(axis=1)
onsets=[round(i/60,3) for i in range(13,len(flux)-13)
        if flux[i]>.142 and flux[i]==max(flux[i-12:i+13])]
(ROOT/('classic-score-analysis.json' if classic else 'score-analysis.json')).write_text(json.dumps({'fps':60,'bpm':BPM,'cues':CUES,'detectedOnsets':onsets,'frames':f.round(4).tolist()},separators=(',',':')))
