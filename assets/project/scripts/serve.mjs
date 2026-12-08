import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.woff2':'font/woff2','.wav':'audio/wav','.wasm':'application/wasm',
  '.mp4':'video/mp4','.png':'image/png','.jpg':'image/jpeg'};
export async function serve(port = 4173, special) {
  const server = createServer((req,res) => {
    if (special?.(req,res)) return;
    try {
      const url = new URL(req.url,'http://localhost');
      const file = resolve(root, '.'+(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
      if (!file.startsWith(root.endsWith(sep) ? root : root+sep)) { res.writeHead(403).end(); return; }
      const size = statSync(file).size;
      const type = mime[extname(file)] || 'application/octet-stream';
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (range) {
        const start = Number(range[1]), end = Math.min(size-1, range[2] ? Number(range[2]) : size-1);
        if (start > end) { res.writeHead(416,{'Content-Range':`bytes */${size}`}).end(); return; }
        res.writeHead(206,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});
        createReadStream(file,{start,end}).pipe(res);
        return;
      }
      res.writeHead(200,{'Content-Type':type,'Content-Length':size,'Accept-Ranges':'bytes'});
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve,reject) => server.listen(port,'127.0.0.1',resolve).once('error',reject));
  return server;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT || 4173));
  console.log(`Pink Christmas · http://127.0.0.1:${server.address().port}`);
}
