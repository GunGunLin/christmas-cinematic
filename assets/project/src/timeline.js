import { Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu';

export const duration = 20;
export const TAU = Math.PI * 2;
export const smooth = (a, b, t) => MathUtils.smootherstep(t, a, b);
export function random(seed) {
  return () => {
    seed |= 0;
    seed = seed + 0x6D2B79F5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

// Seconds, azimuth, elevation, width at subject, horizontal FOV, target xyz,
// horizontal image shift, signed roll, and focal offset in metres.
const keys = [
  [0,    -4, 1.4, 15.5, 4.3,   0,3.95,0,    .08,0, 0],
  [1,    -3, 1.5, 15.5, 4.6,   0,3.95,0,    .07,0, 0],
  [3.65,  0, 2.3, 15.5, 50,    0,3.94,0,    .02,-.3, 0],
  [4.4,  -6,-1.6, 13.0, 54,    0,2.81,0,   -.04,-1.4,-.45],
  [5.03,-11,-2.1, 11.5, 53,  -.08,2.49,.21,-.06,-1.85,-.5],
  [5.7, -23,-3.4,  9.1, 51,  -.2,3.65,.25, -.08,-2.2,-.7],
  [7.4, -35,  .8,  7.5, 52,  -.3,5.65,.13, -.02,-.6,-.38],
  [8.45,-31, 3.1,  4.4, 60,  -.54,5.08,1.0,.02,1.2,-.2],
  [9.5, -15, 5.2,  3.0, 69,  -.12,4.16,1.17,.03,2.0,-.2],
  [10.6, 16, 1.5,  2.8, 71,   .30,3.75,1.36,-.04,1.1,.15],
  [11.45,41, 3.1,  4.8, 60,   .76,3.89,.72, -.05,-.3,-.3],
  [12.65,48, 1.6, 15.8, 6.5,   0,3.78,0,    0,-.1, 0],
  [13.6, 48, 1.6, 15.8, 5.2,   0,3.78,0,    0,0,0],
  [15.1, 48, 1.6, 15.8, 62,    0,3.78,0,    0,-1.2,0],
  [15.95,39, 3.4, 13.6, 69,    0,3.8,.10,   0,-2,0],
  [17.25,20, 3.0, 15.4, 48,    0,3.97,0,   .12,-.7,0],
  [18.75, 9, 2.5, 16.1, 38,    0,3.89,0,   .30,0,0],
  [20,    6, 2.2, 16.3, 35,    0,3.85,0,   .31,0,0],
];
// Monotone cubic curves retain continuous velocity through camera and retiming keys.
function spline(keys, startRate = 0, endRate = .6) {
  const times = keys.map(row => row[0]);
  const data = keys.map(row => row.slice(1));
  const slopes = data[0].map((_, j) => {
    const secants = times.slice(1).map((t,i) => (data[i+1][j]-data[i][j])/(t-times[i]));
    const m = times.map((_,i) => i===0 ? secants[0]*startRate : i===times.length-1 ? secants.at(-1)*endRate :
      secants[i-1]*secants[i]<=0 ? 0 : (secants[i-1]+secants[i])*.5);
    secants.forEach((d,i) => {
      if (d===0) { m[i]=m[i+1]=0; return; }
      const norm = Math.hypot(m[i]/d,m[i+1]/d);
      if (norm>3) { m[i]*=3/norm; m[i+1]*=3/norm; }
    });
    return m;
  });
  return t => {
    let i=0;
    while(i<times.length-2 && t>=times[i+1]) i++;
    const dt=times[i+1]-times[i];
    const u=MathUtils.clamp((t-times[i])/dt,0,1), v=u*u, w=v*u;
    return data[i].map((a,j) => (2*w-3*v+1)*a + (w-2*v+u)*dt*slopes[j][i]
      + (3*v-2*w)*data[i+1][j] + (w-v)*dt*slopes[j][i+1]);
  };
}

// Map playback seconds to the original animation coordinates, lining up completed moves with the score.
export function createPace(cues, {
  macroEnd=9.65, flatCorner=11.75, returnToTree=15.55, wideHero=18.03
} = {}) {
  const pace = spline([
    [0,0],[.62,1],[cues.open,3.125],[cues.star,7.5],[macroEnd,11.45],
    [flatCorner,13.6],[cues.reveal,15.1],[returnToTree,17.25],[wideHero,18.75],[20,20],
  ],1,1);
  return t => pace(t)[0];
}
export const shot = spline(keys.map(([t,...values]) =>
  [t,...values.map((v,i) => i===2 || i===3 ? Math.log(v) : v)]));

const optical = new Quaternion(), rollQ = new Quaternion();
const axis = new Vector3(0,0,1), target = new Vector3();
const euler = new Euler(0,0,0,'YXZ');
export function cameraAt(camera, t, width, height, interactive, jitter = [0,0]) {
  let [yaw,elev,logW,logF,x,y,z,shift,roll,focus] = shot(t);
  if (interactive) {
    yaw = interactive.yaw; elev = interactive.pitch;
    logW = Math.log(15.5); logF = Math.log(42);
    x = z = shift = roll = focus = 0; y = 3.9;
  }
  const f = MathUtils.degToRad(Math.exp(logF)), W = Math.exp(logW);
  const distance = W / (2 * Math.tan(f / 2)), aspect = width / height;
  euler.set(-MathUtils.degToRad(elev), MathUtils.degToRad(yaw), 0);
  optical.setFromEuler(euler);
  rollQ.identity().slerp(new Quaternion().setFromAxisAngle(axis, MathUtils.degToRad(roll)*2),.5);
  target.set(x,y,z);
  camera.position.set(0,0,distance).applyQuaternion(optical).add(target);
  camera.quaternion.copy(optical).multiply(rollQ);
  const portrait = aspect < 1;
  // Reframe the sensor and keep the existing camera path and focal distance.
  const giftRoom = .075*smooth(3.65,4.20,t)*(1-smooth(5.25,6.20,t));
  const portraitWidth = .536 + giftRoom + .088*smooth(11.65,12.65,t)*(1-smooth(15.2,17.6,t));
  const crop = portrait ? MathUtils.lerp(.80,portraitWidth,smooth(3.2,9,W))*aspect/(9/16) : 1;
  const finalRise = interactive ? 0 : smooth(16.85,18.35,t)*.195;
  camera.aspect = aspect;
  camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(f / 2) * crop / aspect));
  camera.near = Math.max(.055, distance-62);
  camera.far = distance + 70;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] += (portrait ? 0 : -shift) + 2*jitter[0]/width;
  camera.projectionMatrix.elements[9] += (portrait ? -.046-finalRise : 0) + 2*jitter[1]/height;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
  return { distance, focus: distance + focus, W: W*crop, fov: MathUtils.radToDeg(2*Math.atan(Math.tan(f/2)*crop)), target: [x,y,z] };
}

export function actionAt(t) {
  const formation = 1 - smooth(3.5,5.02,t) + smooth(5.12,7.45,t);
  const dissolve = smooth(12.18,13.3,t) * (1-smooth(16.02,17.93,t));
  return { formation, dissolve, rearrange: smooth(13.00,13.76,t),
    star: (.64+.36*smooth(7.24,7.54,t)) + .75*Math.exp(-((t-7.5)**2)/.045) +
      .4*Math.exp(-((t-18.08)**2)/.43) };
}
