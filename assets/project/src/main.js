import { createFilm } from './film.js';
import { themes } from './themes.js';

const flags=new URLSearchParams(location.search);
const offline=flags.has('offline');
const name=flags.get('theme')==='classic'?'classic':'pink';
const theme=themes[name];
document.body.classList.toggle('offline',offline);
const canvas=document.querySelector('#frame');
const status=document.querySelector('#status');
document.title=theme.title;
document.body.dataset.theme=name;
document.querySelector('#production').textContent=theme.title;
document.querySelector('#theme-'+name).setAttribute('aria-current','page');
canvas.setAttribute('aria-label',theme.title+' 三维场景');
const dimensions=()=>{
  if(offline)return [Number(flags.get('w')||3840),Number(flags.get('h')||2160)];
  const width=Math.min(1920,Math.round(innerWidth*Math.min(devicePixelRatio,1.5)));
  return [width,Math.round(width*innerHeight/innerWidth)];
};
try {
  const film=await createFilm(canvas,...dimensions(),{offline,theme,samples:flags.has('fast')?0:4,reflection:!flags.has('no-reflection')});
  window.film=film;
  film.render(19.6);
  window.READY=true;
  if(!offline) {
    const {startInteraction}=await import('./interaction.js');
    startInteraction(film,dimensions);
  }
} catch(e) {
  console.error(e); window.FILM_ERROR=e.stack||e.message;
  status.textContent=e.message;
}
