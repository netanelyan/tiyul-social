import { postConfig } from '../postConfig.js';
import * as store from '../store.js';
import { graphHost, currentToken } from '../publish/instagram.js';
import { handleComment } from './server.js';

// The comments, read instead of waited for.
//
// WHY THIS EXISTS BESIDE ./server.js. The webhook is how Meta would rather tell
// us about a comment, and its setup page says what that costs: "Advanced Access
// is required for `comments` and `live_comments` notifications", and the app
// must be Live (developers.facebook.com/documentation/instagram-platform/
// webhooks/setup, read 15 Dec 2026). Advanced Access is App Review plus
// business verification, on top of the DNS record and the Caddy route the
// webhook needs. Reading the comments on our own posts needs none of that:
// instagram_business_manage_comments on an account the app's owner owns is
// Standard Access. So this asks, every few minutes, and hands each comment to
// the same handleComment() the webhook uses, which is where every rule lives:
// the switch, our own comments, posts we have no record of, the keyword, the
// once-per-comment claim and the hourly cap.
//
// CHEAP BY CONSTRUCTION. One request reads the comment count of the account's
// recent media; only a post whose count went up since the last look is asked
// for its comments. A quiet hour is twelve requests in all.
//
// Both may run. If the webhook is ever set up as well, the claim in the store is
// what stops a comment being answered twice, exactly as it stops a redelivery.

const VER = process.env.IG_API_VERSION || 'v21.0';

// Meta's private reply has to go out within seven days of the comment. A post
// older than that can still be commented on, but nothing here can answer it.
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// What the last look saw, per media id. In memory on purpose: after a restart
// the first pass reads every post that has comments at all, and the store's
// claims make that re-read harmless.
const seen = new Map();

/** For the tests. */
export const __reset = () => seen.clear();

async function graph(path, params) {
  const token = currentToken();
  if (!token) throw new Error('no Instagram token');
  const qs = new URLSearchParams({ ...params, access_token: token });
  const res = await fetch(`${graphHost()}/${VER}/${path}?${qs}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.error) {
    const e = body?.error || {};
    throw new Error(`${e.message || `HTTP ${res.status}`}${e.code ? ` (code ${e.code})` : ''}`);
  }
  return body;
}

/** The account's recent media with their comment counts, newest first. */
export async function recentCounts({ limit = 30 } = {}) {
  const body = await graph(`${process.env.IG_USER_ID}/media`, {
    fields: 'id,comments_count,timestamp',
    limit: String(limit),
  });
  return (body?.data || []).map((m) => ({
    mediaId: String(m.id),
    count: Number(m.comments_count) || 0,
    at: Date.parse(m.timestamp || '') || 0,
  }));
}

/**
 * One post's top-level comments, in the shape handleComment takes.
 *
 * Top-level only: a reply under a comment is somebody talking to the commenter,
 * and our own receipt ("שלחנו לך בהודעה") is one of those. `from` may come back
 * without an id for a commenter who has no role on the app; the store then keys
 * the claim on the comment alone, which is still once per comment.
 */
export async function commentsOn(mediaId, { pages = 3 } = {}) {
  const out = [];
  let after = null;
  for (let i = 0; i < pages; i++) {
    const body = await graph(`${mediaId}/comments`, {
      fields: 'id,text,timestamp,username,from',
      limit: '50',
      ...(after ? { after } : {}),
    });
    for (const c of body?.data || []) {
      out.push({
        commentId: c.id ? String(c.id) : null,
        mediaId: String(mediaId),
        userId: c.from?.id ? String(c.from.id) : null,
        username: c.from?.username || c.username || '',
        text: c.text || '',
        at: Date.parse(c.timestamp || '') || 0,
      });
    }
    after = body?.paging?.next ? body?.paging?.cursors?.after : null;
    if (!after) break;
  }
  return out.filter((c) => c.commentId);
}

// The outcomes that happen to nearly every comment and say nothing worth a log line.
const QUIET = new Set(['did not ask', 'already answered', 'our own comment', 'replies are off', 'waiting']);

/**
 * One look: every answerable post whose comment count went up, every comment on it
 * that has not been answered and is young enough to answer.
 */
export async function pollOnce({ now = Date.now(), onLog = console.log, deps = {} } = {}) {
  const tally = { posts: 0, comments: 0, replied: 0 };
  if (!postConfig().igReplies.on) return { ...tally, skipped: 'replies are off' };
  if (!currentToken() || !process.env.IG_USER_ID) return { ...tally, skipped: 'no Instagram token or IG_USER_ID' };

  const media = (await recentCounts()).filter((m) => now - m.at < WINDOW_MS && store.igPost(m.mediaId));
  for (const m of media) {
    if (m.count <= (seen.get(m.mediaId) ?? 0)) continue;
    tally.posts++;
    let comments;
    try {
      comments = await commentsOn(m.mediaId);
    } catch (e) {
      onLog(`ig replies: could not read comments on ${m.mediaId} - ${e.message}`);
      continue;
    }
    // Oldest first, so a person who asked twice is answered for the first ask.
    let waits = false;
    for (const c of comments.sort((x, y) => x.at - y.at)) {
      if (c.at && now - c.at > WINDOW_MS) continue;
      if (store.igReplied(c.commentId, { mediaId: c.mediaId, userId: c.userId })) continue;
      tally.comments++;
      try {
        const why = await handleComment(c, { now, deps });
        if (why.startsWith('replied')) tally.replied++;
        if (why === 'waiting') waits = true;
        if (!QUIET.has(why)) onLog(`ig replies: ${c.username || c.userId || 'someone'} on ${c.mediaId} - ${why}`);
      } catch (e) {
        onLog(`ig replies: handler threw on ${c.commentId}: ${e.message}`);
      }
    }
    // Recorded after the pass, so a post whose read failed is tried again next time,
    // and not while a comment on it waits its turn (server.js, holdFor).
    if (!waits) seen.set(m.mediaId, m.count);
  }
  return tally;
}

let timer = null;

/**
 * Look every few minutes. IG_REPLIES_POLL=0 turns it off, for a box where the
 * webhook is set up and the extra requests are not wanted.
 */
export function startIgPoller({ everyMs = 5 * 60_000, onLog = console.log } = {}) {
  if (/^(0|false|no|off)$/i.test(String(process.env.IG_REPLIES_POLL ?? ''))) {
    onLog('ig replies: polling off (IG_REPLIES_POLL=0)');
    return null;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await pollOnce({ onLog });
    } catch (e) {
      onLog(`ig replies: ${e.message}`);
    } finally {
      running = false;
    }
  };
  timer = setInterval(tick, everyMs);
  timer.unref?.();
  setTimeout(tick, 60_000).unref?.();
  onLog(`ig replies: reading comments every ${Math.round(everyMs / 60_000)} min`);
  return timer;
}

export function stopIgPoller() {
  if (timer) clearInterval(timer);
  timer = null;
}
