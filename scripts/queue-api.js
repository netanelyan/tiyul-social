import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/env.js';
import { addToInbox, entryProblem, inboxDir, readInbox } from '../src/slate/inbox.js';
import { queueEntry } from './queue-videos.js';
import * as zernioStats from '../src/metrics/zernio.js';

// The door the nightly video run comes in through.
//
// The explainers are made by a scheduled Claude run in the cloud (demos/anim/
// PIPELINE.md on the desktop): it downloads the video kit from here, makes one
// fact-checked ~40s video, and uploads it here to be queued. The owner decided
// on 27 Nov 2026 that these post without their approval; the digest's skip
// button is still the stop.
//
//   GET  /status   what is queued (oldest first), every video ever made (by
//                  id), and `newest`: the one queued last, even once a slate
//                  has taken it (the slate posts the newest first, so a run's
//                  video is usually out of the queue by the next night)
//   GET  /stats    what the posted videos did on TikTok and Instagram (from
//                  Zernio), so a run can see which openings kept viewers,
//                  with TikTok's per-second curve and when each line is said
//   GET  /made/<id>.mp4|json|mjs   a made video, its queue json or its script,
//                  so a run can look at the latest video where people left
//   GET  /kit.tgz  the video kit: the desktop's demos/anim (kit-base.tgz,
//                  uploaded by demos/publish-kit.sh) with every patch since
//   POST /video    multipart: video (mp4), meta (the json make.mjs writes),
//                  script (the video's .mjs), and optionally kit: a .tgz of
//                  the anim/ files the run added or changed (a new 3D set, a
//                  fix), so the next nights have them. Queued after what is
//                  waiting.
//
// KIT PATCHES. A run's kit patch is kept in data/video-kit/patches/ and the
// served kit is rebuilt as the base plus every patch in order. The desktop's
// publish-kit.sh pulls the patches into demos/anim first, uploads the result
// as the new base, and moves the patches it folded in to patches/applied/.
//
// Every request needs `Authorization: Bearer $QUEUE_UPLOAD_TOKEN`. Listens on
// 127.0.0.1 only; Caddy forwards cards.tiyulplus.com/queue-api/* here.

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const QUEUE_DIR = path.join(ROOT, 'data', 'video-queue');
const KIT_DIR = path.join(ROOT, 'data', 'video-kit');
const KIT = path.join(KIT_DIR, 'kit.tgz');
const KIT_BASE = path.join(KIT_DIR, 'kit-base.tgz');
const PATCHES = path.join(KIT_DIR, 'patches');
const MAX_VIDEO = 120 * 1024 * 1024;
const MAX_PATCH = 30 * 1024 * 1024;

const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

function authorized(req) {
  const want = Buffer.from(process.env.QUEUE_UPLOAD_TOKEN || '');
  const got = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  return want.length >= 32 && got.length === want.length && timingSafeEqual(got, want);
}

/** The newest stored copy of a made video's file (<id>.mp4, .json or .mjs), or null. */
function madeFile(id, ext) {
  if (!existsSync(QUEUE_DIR)) return null;
  const found = readdirSync(QUEUE_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(QUEUE_DIR, d.name, `${id}.${ext}`))
    .filter((f) => existsSync(f));
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] || null;
}

/** When each line of a video is said, from its queue json (videos made since 6 Dec 2026). */
function linesOf(id) {
  try {
    return JSON.parse(readFileSync(madeFile(id, 'json'), 'utf8')).lines || null;
  } catch {
    return null;
  }
}

/** Every video id that was ever queued from a folder in data/video-queue. */
function madeIds() {
  if (!existsSync(QUEUE_DIR)) return [];
  const ids = new Set();
  for (const dir of readdirSync(QUEUE_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const n of readdirSync(path.join(QUEUE_DIR, dir.name))) if (n.endsWith('.json')) ids.add(n.slice(0, -5));
  }
  return [...ids].sort();
}

/** Keep a run's kit patch and rebuild the served kit from the base and every patch. */
function applyKitPatch(buf, id) {
  if (buf.length > MAX_PATCH) throw new Error(`kit patch is ${buf.length} bytes, over ${MAX_PATCH}`);
  mkdirSync(PATCHES, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${id}.tgz`;
  const tmpPatch = path.join(PATCHES, `.${name}`);
  writeFileSync(tmpPatch, buf);
  const entries = execFileSync('tar', ['-tzf', tmpPatch], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  const bad = entries.filter((e) => !e.startsWith('anim/') || e.split('/').includes('..') || /node_modules|\.venv|\/frames\//.test(e));
  if (!entries.length || bad.length) {
    rmSync(tmpPatch, { force: true });
    throw new Error(bad.length ? `kit patch has paths outside anim/: ${bad.slice(0, 3).join(', ')}` : 'kit patch is empty');
  }
  renameSync(tmpPatch, path.join(PATCHES, name));
  // The first patch makes the kit uploaded so far the base.
  if (!existsSync(KIT_BASE)) copyFileSync(KIT, KIT_BASE);
  const work = mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  try {
    execFileSync('tar', ['-xzf', KIT_BASE, '-C', work]);
    for (const p of readdirSync(PATCHES).filter((n) => n.endsWith('.tgz')).sort()) execFileSync('tar', ['-xzf', path.join(PATCHES, p), '-C', work]);
    execFileSync('tar', ['-czf', `${KIT}.new`, '-C', work, 'anim']);
    renameSync(`${KIT}.new`, KIT);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return entries.filter((e) => !e.endsWith('/'));
}

function status() {
  // Oldest first, whatever order the slate posts them in (newest first since 14
  // Dec 2026): the nightly briefs read `queued` in this order.
  const queued = readInbox()
    .entries.filter((e) => e.entry.cand?.clip?.format === 'queue')
    .sort((a, b) => String(a.entry.addedAt || '').localeCompare(String(b.entry.addedAt || '')))
    .map((e) => e.entry.cand.id.replace(/^queue-/, ''));
  const patches = existsSync(PATCHES) ? readdirSync(PATCHES).filter((n) => n.endsWith('.tgz')) : [];
  return { queued, made: madeIds(), newest: newestQueued(), kitPatches: patches };
}

/** The video queued last, waiting or already taken by a slate (used/), by its addedAt. */
function newestQueued() {
  let best = null;
  for (const dir of [inboxDir(), path.join(inboxDir(), 'used')]) {
    if (!existsSync(dir)) continue;
    for (const n of readdirSync(dir).filter((x) => x.startsWith('queue-') && x.endsWith('.json'))) {
      let e = null;
      try {
        e = JSON.parse(readFileSync(path.join(dir, n), 'utf8'));
      } catch {
        continue;
      }
      if (e?.cand?.clip?.format !== 'queue') continue;
      if (!best || String(e.addedAt || '') > String(best.addedAt || '')) best = e;
    }
  }
  return best ? best.cand.id.replace(/^queue-/, '') : null;
}

/**
 * Each posted video's numbers, newest first: views, likes, comments, shares,
 * follows, average watch, and on TikTok the share of viewers still watching at
 * 1, 3, 10 and 20 seconds (`hold`). Read from Zernio at most every 30 minutes.
 */
let statsCache = null;
async function stats() {
  if (statsCache && Date.now() - statsCache.at < 30 * 60_000) return statsCache.body;
  const errors = {};
  const byPost = async (platform) => {
    try {
      return new Map((await zernioStats.recent(platform)).map((p) => [p.postId, p.stats]));
    } catch (e) {
      errors[platform] = e.message;
      return new Map();
    }
  };
  const [tt, ig] = [await byPost('tiktok'), await byPost('instagram')];
  let rows = {};
  try {
    rows = JSON.parse(readFileSync(process.env.METRICS_PATH || path.join(ROOT, 'data', 'metrics.json'), 'utf8')).posts || {};
  } catch {}
  const videos = Object.values(rows)
    .filter((r) => r.shape?.format === 'queue')
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .map((r) => ({
      id: r.id.replace(/^queue-/, ''),
      headline: r.shape?.hookText || null,
      seconds: r.shape?.seconds ?? null,
      postedAt: r.at,
      lines: linesOf(r.id.replace(/^queue-/, '')),
      tiktok: tt.get(r.media?.tiktok) || null,
      instagram: ig.get(r.media?.instagram) || null,
    }));
  const body = {
    readAt: new Date().toISOString(),
    note: 'hold = share of TikTok viewers still watching at 1/3/10/20 s, curve = the same at every second (curve[s]); lines = when each narration line is said (videos made since 6 Dec 2026); watchSeconds = average watch; completion = share who watched to the end. Videos under two days old are still collecting views.',
    videos,
    ...(Object.keys(errors).length ? { errors } : {}),
  };
  statsCache = { at: Date.now(), body };
  return body;
}

async function upload(req) {
  const form = await new Request('http://local/', { method: 'POST', headers: req.headers, body: req, duplex: 'half' }).formData();
  const video = form.get('video');
  const meta = JSON.parse(await form.get('meta').text());
  const script = form.get('script');
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(meta.id || '')) throw new Error('meta.id must be a-z, 0-9 and dashes');
  for (const field of ['headline', 'caption', 'seconds']) if (!meta[field]) throw new Error(`meta has no ${field}`);
  if (meta.seconds < 20 || meta.seconds > 75) throw new Error(`a ${meta.seconds}s video is outside 20-75s`);
  if (!video || video.size < 100_000 || video.size > MAX_VIDEO) throw new Error('video missing or the wrong size');
  if (status().made.includes(meta.id)) throw new Error(`${meta.id} was already made`);

  const date = new Date().toISOString().slice(0, 10);
  const dir = path.join(QUEUE_DIR, `auto-${date}-${meta.id}`);
  mkdirSync(dir, { recursive: true });
  const src = path.join(dir, `${meta.id}.mp4`);
  writeFileSync(src, Buffer.from(await video.arrayBuffer()));
  writeFileSync(path.join(dir, `${meta.id}.json`), JSON.stringify(meta, null, 2));
  if (script) writeFileSync(path.join(dir, `${meta.id}.mjs`), Buffer.from(await script.arrayBuffer()));

  const outDir = process.env.CARD_OUTPUT_DIR;
  const base = String(process.env.CARD_PUBLIC_BASE_URLS || process.env.CARD_PUBLIC_BASE_URL || '').split(',')[0].trim().replace(/\/+$/, '');
  const name = `queue-${meta.id}.mp4`;
  const entry = queueEntry(meta, { file: path.join(outDir, name), url: `${base}/${encodeURIComponent(name)}`, addedAt: new Date().toISOString() });
  const problem = entryProblem(entry);
  if (problem) throw new Error(problem);
  copyFileSync(src, entry.cand.clip.file);
  addToInbox(entry);
  const out = { queued: meta.id, waiting: status().queued.length };
  // The video is queued either way; a kit patch that cannot be used is reported back.
  const kit = form.get('kit');
  if (kit && kit.size) {
    try {
      out.kitFiles = applyKitPatch(Buffer.from(await kit.arrayBuffer()), meta.id);
    } catch (e) {
      out.kitError = e.message;
    }
  }
  return out;
}

function main() {
  loadEnv();
  if ((process.env.QUEUE_UPLOAD_TOKEN || '').length < 32) throw new Error('QUEUE_UPLOAD_TOKEN (32+ chars) is not set');
  if (!process.env.CARD_OUTPUT_DIR) throw new Error('CARD_OUTPUT_DIR is not set');
  const port = Number(process.env.QUEUE_API_PORT || 4610);
  createServer(async (req, res) => {
    const route = `${req.method} ${new URL(req.url, 'http://local').pathname.replace(/^\/queue-api/, '')}`;
    try {
      if (!authorized(req)) return send(res, 401, { error: 'unauthorized' });
      if (route === 'GET /status') return send(res, 200, status());
      if (route === 'GET /stats') return send(res, 200, await stats());
      const made = route.match(/^GET \/made\/([a-z0-9][a-z0-9-]{1,40})\.(mp4|json|mjs)$/);
      if (made) {
        const file = madeFile(made[1], made[2]);
        if (!file) return send(res, 404, { error: `no ${made[1]}.${made[2]} kept` });
        res.writeHead(200, { 'content-type': { mp4: 'video/mp4', json: 'application/json', mjs: 'text/javascript; charset=utf-8' }[made[2]], 'content-length': statSync(file).size });
        return createReadStream(file).on('error', () => res.destroy()).pipe(res);
      }
      if (route === 'GET /kit.tgz') {
        if (!existsSync(KIT)) return send(res, 404, { error: 'no kit uploaded yet' });
        res.writeHead(200, { 'content-type': 'application/gzip' });
        return res.end(readFileSync(KIT));
      }
      if (route === 'POST /video') {
        const out = await upload(req);
        console.log(`queue-api: queued ${out.queued} (${out.waiting} waiting)`);
        return send(res, 200, out);
      }
      return send(res, 404, { error: `no route ${route}` });
    } catch (e) {
      console.error(`queue-api: ${route}: ${e.message}`);
      return send(res, 400, { error: e.message });
    }
  }).listen(port, '127.0.0.1', () => console.log(`queue-api: listening on 127.0.0.1:${port}`));
}

main();
