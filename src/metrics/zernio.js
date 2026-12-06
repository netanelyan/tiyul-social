import { postAnalytics, zernioConfigured } from '../publish/zernio.js';

// What a post did, read from Zernio, the service that publishes it.
//
// TikTok's own API cannot tell this app anything (see ./tiktok.js: the video.list
// scope was never granted), but Zernio's connection to the same account can, and
// it reports more than views: average watch time, how many watched to the end,
// where the views came from, and the share of viewers still watching at every
// second. That last one is the number the videos are made by: on 30 Nov 2026 it
// showed 21-52% of viewers gone before the first second, and which openings kept
// them.

export const configured = (env = process.env) => zernioConfigured(env);

const r2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);

/** One post's numbers in the shape the metrics store keeps. Pure, for the tests. */
export function statsOf(a = {}, { seconds = null } = {}) {
  // Instagram sends an empty curve; only TikTok fills it.
  const curve = a.retentionCurve && Object.keys(a.retentionCurve).length ? a.retentionCurve : null;
  const at = (s) => (curve && curve[String(s)] != null ? r2(Number(curve[String(s)])) : null);
  return {
    views: a.views ?? null,
    likes: a.likes ?? null,
    comments: a.comments ?? null,
    shares: a.shares ?? null,
    saved: a.saves ?? null,
    follows: a.follows ?? null,
    // Zernio's field names say Reels, but it fills them for TikTok too.
    watchSeconds: a.igReelsAvgWatchTime ? Math.round(a.igReelsAvgWatchTime / 100) / 10 : null,
    completion: a.completionRate ? Math.round(a.completionRate * 1000) / 1000 : null,
    // Still watching at 1, 3, 10 and 20 seconds (TikTok only).
    hold: curve ? { 1: at(1), 3: at(3), 10: at(10), 20: at(20) } : null,
    // And at every second, curve[s] for second s: where in the script people
    // left (the nightly run's post-mortem, PIPELINE.md step 1a).
    curve: curve ? Array.from({ length: Math.max(...Object.keys(curve).map(Number).filter(Number.isFinite)) + 1 }, (_, s) => at(s)) : null,
    forYou: a.impressionSources?.forYou != null ? r2(a.impressionSources.forYou) : null,
    seconds,
  };
}

/** The account's recent posts on one platform: [{ postId, at, kind, text, stats }]. */
export async function recent(platform, opts = {}) {
  const rows = await postAnalytics(platform, opts);
  return rows.map(({ post, part, analytics }) => ({
    postId: part.postId,
    at: post.publishedAt || null,
    kind: post.mediaType || null,
    text: String(post.content || '').slice(0, 120),
    stats: statsOf(analytics),
  }));
}
