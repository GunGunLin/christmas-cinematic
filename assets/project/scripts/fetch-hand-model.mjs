import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const source = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const target = new URL('../assets/hand_landmarker.task', import.meta.url);
const expectedHash = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');

const existing = await readFile(target).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if (existing) {
  if (fingerprint(existing) !== expectedHash) throw new Error('Local Hand Landmarker model has a different checksum.');
  console.log('Hand Landmarker model verified.');
} else {
  const response = await fetch(source, { signal: AbortSignal.timeout(35_000) });
  if (!response.ok) throw new Error(`Hand Landmarker download failed (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (fingerprint(bytes) !== expectedHash) throw new Error('Hand Landmarker download did not match the pinned checksum.');
  await writeFile(target, bytes, { flag: 'wx' });
  console.log('Hand Landmarker model downloaded and verified.');
}
