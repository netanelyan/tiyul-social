import { allRows, rates } from './store.js';
import { available as tiktokAvailable } from './tiktok.js';
import { postConfig } from '../postConfig.js';

// The weekly report, and what it deliberately refuses to do.
//
// IT RANKS ON SAVES AND SHARES PER VIEW, NOT ON LIKES. The whole evidence base for this
// change is that the posts that work are saved and forwarded: every winner runs at 47
// to 95% saves per like, and our own prettiest deck ran at 22% with zero shares. A
// report that led with likes would rank the old posts top and quietly steer the account
// back to where it started.
//
// AND IT NEVER CHANGES A WEIGHT. It suggests, in words, and the edit is made by hand in
// post-config.json. Two reasons, and the second is the real one:
//
//   A week is a small sample. Four posts of a type is not evidence that the type works,
//   and an auto-tuner acting on four posts would chase noise into a corner and stay
//   there - the format that got unlucky twice never gets a third chance to prove
//   otherwise.
//
//   And the weights are an editorial position, not a parameter. "This account leads
//   with itineraries" is a decision about what the account IS. A number that drifts on
//   its own is a decision nobody made and nobody can find the argument for, which is
//   the opposite of what post-config.json's comments exist for.

/**
 * Rows published in the window, with their rates resolved and ONE of them chosen to
 * rank on.
 *
 * TIKTOK WINS WHERE IT EXISTS, and that is the whole point of letting numbers be typed
 * in. These posts are made for TikTok - the formats were read off TikTok, the drafts
 * land in TikTok's inbox - and ranking them on Instagram because Instagram is the
 * platform with an API would be measuring the wrong thing carefully. Instagram is the
 * fallback, not the default.
 *
 * `on` says which was used and `byHand` whether somebody typed it, because a ranking
 * built partly on read-off-the-screen numbers should say so rather than looking like it
 * came from an API.
 */
export function window(days = 7, { rows = null, now = Date.now() } = {}) {
  const cutoff = now - days * 86_400_000;
  return (rows || allRows())
    .filter((r) => Date.parse(r.at || '') >= cutoff)
    .map((r) => {
      const ig = rates(r.stats?.instagram);
      const tt = rates(r.stats?.tiktok);
      const useTt = tt.views != null;
      return {
        ...r,
        ig,
        tt,
        best: useTt ? tt : ig,
        on: useTt ? 'tiktok' : ig.views != null ? 'instagram' : null,
        byHand: (useTt ? r.stats?.tiktok?.by : r.stats?.instagram?.by) === 'hand',
      };
    });
}

/**
 * Group the window by one dimension of the shape and rank it.
 *
 * MEAN OF THE RATES, not the rate of the totals. Summing saves and dividing by summed
 * views lets one post that reached twenty thousand people decide the whole row - which
 * is exactly the post least like the others. The mean of per-post rates asks what a
 * typical post of this type did, which is the question the weights answer.
 *
 * A group with fewer than `min` posts is still reported, with its count, rather than
 * hidden: "plan: 1 post" is information, and a row that vanishes looks like a type that
 * was never tried.
 */
export function rankBy(entries, field, { min = 2 } = {}) {
  const groups = new Map();
  for (const row of entries) {
    const key = row.shape?.[field];
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  const out = [];
  for (const [key, rows] of groups) {
    const saves = rows.map((r) => r.best.saveRate).filter((n) => n != null);
    const shares = rows.map((r) => r.best.shareRate).filter((n) => n != null);
    const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    out.push({
      key,
      posts: rows.length,
      measured: saves.length,
      saveRate: mean(saves),
      shareRate: mean(shares),
      views: mean(rows.map((r) => r.best.views).filter((n) => n != null)),
      // Whether there is enough here to say anything. Printed rather than used as a
      // filter, because "not enough data yet" is the most useful thing a young report
      // can say.
      thin: saves.length < min,
    });
  }
  // Ranked on saves, with shares breaking the tie. Unmeasured groups sink rather than
  // sorting as zero, which would put them below a format that genuinely failed.
  return out.sort((a, b) => (b.saveRate ?? -1) - (a.saveRate ?? -1) || (b.shareRate ?? -1) - (a.shareRate ?? -1));
}

const pct = (n) => (n == null ? '-' : `${(n * 100).toFixed(1)}%`);
const num = (n) => (n == null ? '-' : Math.round(n).toLocaleString('en-US'));
/** Hebrew counts one thing differently from several. "1 פוסטים" is what a program writes. */
const posts = (n) => (n === 1 ? 'פוסט אחד' : `${n} פוסטים`);

/**
 * The Telegram message.
 *
 * Deliberately plain text with no buttons. Nothing here is actionable by tapping: the
 * action is an edit to post-config.json, made after reading the numbers and looking at
 * the two covers named at the bottom.
 */
export function weeklyReport({ days = 7, rows = null, now = Date.now() } = {}) {
  const entries = window(days, { rows, now });
  const lines = [`📊 ${days} ימים · ${posts(entries.length)}`];

  if (!entries.length) {
    lines.push('', 'לא פורסם כלום בחלון הזה.');
    return lines.join('\n');
  }

  const measured = entries.filter((e) => e.best.saveRate != null).length;
  const onTt = entries.filter((e) => e.on === 'tiktok').length;
  const typed = entries.filter((e) => e.byHand).length;
  lines.push(`   ${measured} מהם עם מספרים · ${onTt} מטיקטוק, ${measured - onTt} מאינסטגרם`);
  if (typed) lines.push(`   ${typed} הוזנו ביד (/views)`);

  // TIKTOK, SAID IN WORDS RATHER THAN AS AN EMPTY TABLE. A section of dashes reads as a
  // bad week; naming the blocker is something somebody can act on.
  const tt = tiktokAvailable();
  if (!tt.ok && !onTt) lines.push(`   טיקטוק: אין מספרים - ${tt.why}. אפשר להזין ביד: /views`);

  for (const [field, titleHe] of [
    ['type', '🗂️ לפי סוג פוסט'],
    ['look', '🎨 לפי מראה'],
    ['hook', '🪝 לפי פתיח'],
    ['frame', '📐 לפי יחס גובה-רוחב'],
  ]) {
    const ranked = rankBy(entries, field);
    if (!ranked.length) continue;
    lines.push('');
    lines.push(`${titleHe} (שמירות / צפיות · שיתופים / צפיות)`);
    for (const r of ranked) {
      lines.push(
        `   ${r.key.padEnd(10)} ${pct(r.saveRate)} · ${pct(r.shareRate)}  (${posts(r.posts)}${r.thin ? ', מעט מדי למסקנה' : ''})`
      );
    }
  }

  // THE TOP AND BOTTOM THREE, BY NAME, because a ranking of types says what to do more
  // of and a list of posts says what actually happened. The covers are named so they
  // can be opened and looked at, which is the only way to tell a bad format from a bad
  // photograph.
  const scored = entries.filter((e) => e.best.saveRate != null).sort((a, b) => b.best.saveRate - a.best.saveRate);
  if (scored.length >= 2) {
    lines.push('');
    lines.push('🏅 הכי נשמרים');
    for (const r of scored.slice(0, 3)) lines.push(`   ${pct(r.best.saveRate)} · ${describe(r)}`);
    lines.push('');
    lines.push('🥀 הכי פחות');
    for (const r of scored.slice(-3).reverse()) lines.push(`   ${pct(r.best.saveRate)} · ${describe(r)}`);
  }

  // THE VIDEOS, BY HOW MANY STAYED. Views say how far TikTok pushed a video; the
  // share still watching at 1, 3 and 10 seconds says whether the opening worked,
  // which is the thing the next video can change (Zernio, ./zernio.js).
  const held = entries.filter((e) => e.stats?.tiktok?.hold).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (held.length) {
    const h = (v) => (v == null ? ' -' : `${Math.round(v * 100)}%`);
    lines.push('');
    lines.push('🎬 סרטונים בטיקטוק: נשארו לצפות אחרי 1 / 3 / 10 שניות');
    for (const e of held) {
      const t = e.stats.tiktok;
      lines.push(`   ${h(t.hold[1])} / ${h(t.hold[3])} / ${h(t.hold[10])} · ${t.views ?? 0} צפיות · ${t.watchSeconds ?? '?'} שנ׳ בממוצע · ${String(e.shape?.hookText || e.id).slice(0, 40)}`);
    }
  }

  // THE REELS, BY HOW MANY SWIPED AWAY IN THE FIRST THREE SECONDS. Instagram's own
  // grade of the opening (./instagram.js, skipRateFor), so the best opening is the
  // LOWEST number and the list runs from it down. Read off Instagram's numbers even
  // where TikTok's lead the rest of this report: no other number here grades the
  // first three seconds on Instagram.
  const skipped = entries.filter((e) => e.ig?.skipRate != null).sort((a, b) => a.ig.skipRate - b.ig.skipRate);
  if (skipped.length) {
    lines.push('');
    lines.push('🎬 ריילס באינסטגרם: כמה גללו הלאה ב-3 השניות הראשונות (פחות זה טוב)');
    for (const e of skipped) {
      lines.push(`   ${pct(e.ig.skipRate)} · ${num(e.ig.views)} צפיות · ${e.ig.watchSeconds ?? '?'} שנ׳ בממוצע · ${String(e.shape?.hookText || e.id).slice(0, 40)}`);
    }
  }

  // The suggestion, as a sentence, never as an edit.
  const byType = rankBy(entries, 'type');
  const solid = byType.filter((r) => !r.thin);
  if (solid.length >= 2) {
    const best = solid[0];
    const worst = solid[solid.length - 1];
    const weight = (id) => postConfig().posts.types.find((t) => t.id === id)?.weight ?? '?';
    lines.push('');
    lines.push('💡 הצעה (לא משנה כלום לבד):');
    lines.push(`   "${best.key}" מוביל ב-${pct(best.saveRate)} - המשקל שלו עכשיו ${weight(best.key)}`);
    lines.push(`   "${worst.key}" אחרון ב-${pct(worst.saveRate)} - המשקל שלו עכשיו ${weight(worst.key)}`);
    lines.push('   העריכה בקובץ post-config.json, ביד.');
  } else {
    lines.push('');
    lines.push('💡 עוד אין מספיק פוסטים מכל סוג כדי להציע שינוי משקלים.');
  }

  return lines.join('\n');
}

/**
 * The hook and format report, ranked by LIKES per view and by views.
 *
 * A SECOND REPORT RATHER THAN A CHANGE TO THE FIRST, and the reason is at the top of
 * this file: weeklyReport refuses to lead with likes because that would have ranked
 * the scenic decks top and steered the account back to where it started. That is
 * still true of the weekly table.
 *
 * It is also not the question the newest numbers ask. Those numbers are a like rate
 * comparison between a twelve second video and a slideshow, 6.1% against 0.5%, where
 * the slideshow had four times the reach. Saves cannot see that: it is about whether
 * a post paid off the promise that got it shown. So this ranks on likes per view,
 * prints views beside it so the trade is visible, and groups by the two dimensions
 * the brief names, the hook and the format.
 *
 * BOTH NUMBERS, ALWAYS, BECAUSE EITHER ONE ALONE PICKS THE WRONG WINNER. A format
 * with a 6% like rate and 197 views and one with 0.5% and 1993 views are 12 likes
 * and 9 likes: ranking on the rate says the first is twelve times better and ranking
 * on views says the second is ten times better, and the honest answer is that they
 * performed about the same and did it in different ways.
 */
export function hookReport({ days = 14, rows = null, now = Date.now() } = {}) {
  const entries = window(days, { rows, now });
  const watched = entries.filter((e) => e.best.watchRatio != null);
  const lines = [
    `🪝 ${days} ימים · ${posts(entries.length)} · דירוג לפי זמן צפייה`,
  ];

  const measured = entries.filter((e) => e.best.likeRate != null);
  if (!measured.length && !watched.length) {
    lines.push('', 'אין מספרים בחלון הזה.', 'אפשר להזין ביד: /views <מספר> watch=3.1 full=5 likes=21');
    return lines.join('\n');
  }
  lines.push(`   ${watched.length} עם זמן צפייה · ${measured.length} עם לייקים`);

  // THE RANKING THAT MATTERS FIRST, AND IT IS NOT LIKES.
  //
  // The post that started all of this had the second best like rate this account has
  // recorded, 3.8%, and TikTok stopped distributing it by hour three. What it also had
  // was a 26% watch ratio and 5% completion. Watch time is the input to distribution;
  // likes are an output of having been distributed, which is why a table led by likes
  // can show a healthy number on a post that the feed has already given up on.
  //
  // So watch ratio leads, completion sits beside it, and the like rate keeps its own
  // table below. Three measures, printed together, because the whole lesson of the
  // last two changes here is that one number at a time picks the wrong winner.
  if (watched.length) {
    for (const [field, titleHe] of [
      ['format', '🎬 לפי פורמט'],
      ['openLoopId', '🪤 לפי לולאה פתוחה'],
      ['hookCategory', '🗂️ לפי קטגוריית פתיח'],
    ]) {
      const ranked = rankWatch(watched, field);
      if (!ranked.length) continue;
      lines.push('');
      lines.push(`${titleHe} (זמן צפייה · צפייה מלאה · אורך)`);
      for (const r of ranked) {
        lines.push(
          `   ${String(r.key).slice(0, 18).padEnd(18)} ${pct(r.watchRatio)} · ${pct(r.fullWatchRate)} · ${r.seconds ? `${r.seconds.toFixed(1)}ש׳` : '-'}  (${posts(r.posts)}${r.thin ? ', מעט מדי' : ''})`
        );
      }
    }

    // THE GOAL, STATED AND MEASURED, because the brief set one: average watch above
    // 60% of the length and full watches above 30%. A report that ranks without
    // saying what good looks like leaves the reader comparing a column to itself.
    const best = rankWatch(watched, 'format')[0];
    if (best) {
      lines.push(
        '',
        `🎯 היעד: 60% זמן צפייה, 30% צפייה מלאה. הכי טוב עכשיו: ${best.key} ב-${pct(best.watchRatio)} ו-${pct(best.fullWatchRate)}`
      );
    }
  }

  for (const [field, titleHe] of [
    ['format', '🎬 לפי פורמט'],
    ['hookCategory', '🗂️ לפי קטגוריית פתיח'],
    ['type', '📄 לפי סוג פוסט'],
  ]) {
    const ranked = rankLikes(measured, field);
    if (!ranked.length) continue;
    lines.push('');
    lines.push(`${titleHe} (לייקים/צפיות · צפיות בממוצע)`);
    for (const r of ranked) {
      lines.push(
        `   ${String(r.key).slice(0, 18).padEnd(18)} ${pct(r.likeRate)} · ${num(r.views)}  (${posts(r.posts)}${r.thin ? ', מעט מדי' : ''})`
      );
    }
  }

  // THE HOOKS THEMSELVES, BY TEXT, which is the half a grouping cannot give you. A
  // category tells you which shape to write more of; the line tells you which line
  // did it, and the brief asks for the hooks to be ranked rather than only the
  // formats. One row per post because a hook text is close to unique per post.
  const byLikes = [...measured].sort((a, b) => b.best.likeRate - a.best.likeRate);
  const name = (r) => r.shape?.hookText || r.shape?.hook || r.shape?.where || r.id;

  // THE HOOKS THEMSELVES, BY WATCH TIME, which is the half a grouping cannot give
  // you: a category tells you which shape to write more of and the line tells you
  // which line did it. Led by watch ratio when there is one, because a hook's job is
  // to be the reason somebody is still there at second eight.
  if (watched.length) {
    const byWatch = [...watched].sort((a, b) => b.best.watchRatio - a.best.watchRatio);
    lines.push('', '🏅 הפתיחים שהחזיקו');
    for (const r of byWatch.slice(0, 5)) {
      lines.push(`   ${pct(r.best.watchRatio)} · ${pct(r.best.fullWatchRate)} מלא · ${name(r)}`);
    }
  }

  lines.push('', '🏅 הפתיחים שעבדו');
  for (const r of byLikes.slice(0, 5)) {
    lines.push(`   ${pct(r.best.likeRate)} · ${num(r.best.views)} צפיות · ${name(r)}`);
  }
  if (byLikes.length > 5) {
    lines.push('', '🥀 והפחות');
    for (const r of byLikes.slice(-3).reverse()) {
      lines.push(`   ${pct(r.best.likeRate)} · ${num(r.best.views)} צפיות · ${name(r)}`);
    }
  }

  // REACH, SEPARATELY, because the two rankings disagree and that disagreement is
  // the finding. A reader who sees only the like rate concludes the slideshows do
  // not work; these two lists together say they reach people and do not land.
  const byViews = [...measured].sort((a, b) => b.best.views - a.best.views);
  if (byViews.length >= 2 && name(byViews[0]) !== name(byLikes[0])) {
    lines.push('', '👀 הכי נצפים (לא אותו דירוג)');
    for (const r of byViews.slice(0, 3)) {
      lines.push(`   ${num(r.best.views)} צפיות · ${pct(r.best.likeRate)} · ${name(r)}`);
    }
  }

  lines.push('', 'הדירוג השבועי ב-/report נשאר על שמירות ושיתופים. שניהם נכונים, ומודדים דברים שונים.');
  return lines.join('\n');
}

/**
 * Group by one shape field and rank on likes per view.
 *
 * MEAN OF THE RATES, not the rate of the totals, for the reason rankBy gives: summing
 * likes and dividing by summed views lets the one post that reached two thousand
 * people decide the row, and that is the post least like the others.
 */
/**
 * Group by one shape field and rank on WATCH RATIO, with completion beside it.
 *
 * Mean of the per-post ratios, for the reason rankBy gives: summing watch seconds and
 * dividing by summed lengths lets the one post that reached two thousand people decide
 * the row, and that is the post least like the others.
 *
 * Completion is reported rather than ranked on, and the two are kept together on
 * purpose. They can disagree: a reel that holds everybody for four seconds of eight
 * and loses them has a 50% ratio and 0% completion, and one that half the viewers
 * watch twice has a ratio over 100%. Both facts are about the same post and a reader
 * who sees one of them draws the wrong conclusion about which second to fix.
 */
export function rankWatch(entries, field, { min = 2 } = {}) {
  const groups = new Map();
  for (const row of entries) {
    const key = row.shape?.[field];
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return [...groups.entries()]
    .map(([key, rows]) => {
      const ratios = rows.map((r) => r.best.watchRatio).filter((n) => n != null);
      return {
        key,
        posts: rows.length,
        watchRatio: mean(ratios),
        fullWatchRate: mean(rows.map((r) => r.best.fullWatchRate).filter((n) => n != null)),
        seconds: mean(rows.map((r) => r.best.seconds).filter((n) => n != null)),
        views: mean(rows.map((r) => r.best.views).filter((n) => n != null)),
        thin: ratios.length < min,
      };
    })
    .sort((a, b) => (b.watchRatio ?? -1) - (a.watchRatio ?? -1));
}

export function rankLikes(entries, field, { min = 2 } = {}) {
  const groups = new Map();
  for (const row of entries) {
    const key = row.shape?.[field];
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return [...groups.entries()]
    .map(([key, rows]) => {
      const likes = rows.map((r) => r.best.likeRate).filter((n) => n != null);
      return {
        key,
        posts: rows.length,
        likeRate: mean(likes),
        views: mean(rows.map((r) => r.best.views).filter((n) => n != null)),
        thin: likes.length < min,
      };
    })
    .sort((a, b) => (b.likeRate ?? -1) - (a.likeRate ?? -1));
}

/** One post, in a line: what it was and where. */
function describe(row) {
  const s = row.shape || {};
  const bits = [s.where, s.type, s.look, s.frame].filter(Boolean);
  // Where the number came from, and whether somebody typed it. A ranking built partly
  // on read-off-the-screen figures must not look like it came from an API.
  const from = row.on === 'tiktok' ? 'טיקטוק' : 'אינסטגרם';
  return `${bits.join(' · ')} · ${num(row.best.views)} צפיות ב${from}${row.byHand ? ' (הוזן ביד)' : ''}`;
}

/* -------------------------------------------------------------------------- */
/* the cover test                                                              */
/* -------------------------------------------------------------------------- */

// The owner's measure for the two weeks of the cover test (src/posts/cover.js): how
// many posts get out of TikTok's first test pool, which this account never leaves at
// 420-570 views, and what the ones shown do per thousand views. TIKTOK NUMBERS ONLY:
// the test is about TikTok's feed, and an Instagram reach beside them would be a
// different question answered in the same column. They are typed in with /views,
// because the API cannot see a carousel (src/metrics/tiktok.js).

const HOOKS_HE = { fact: 'עובדה מפתיעה', money: 'כסף', mistake: 'טעות', swap: 'החלפה', season: 'עונה', truth: 'האמת על', nobodytold: 'אף אחד לא סיפר', wishknew: 'הלוואי שידעתם', savetime: 'לחסוך זמן' };
const STYLES_HE = { bars: 'פסים צהובים', outline: 'קו מתאר לבן' };

/** The cover-test rows since the test started, or in the last `days`, whichever is shorter. */
function coverRows({ days, rows, now }) {
  const start = Date.parse(`${postConfig().posts.cover.startedAt || '1970-01-01'}T00:00:00+03:00`);
  const since = Math.max(start, now - days * 86_400_000);
  return window(Math.ceil((now - since) / 86_400_000) || 1, { rows, now }).filter((r) => r.shape?.coverHook && Date.parse(r.at) >= since);
}

/** One group: posts, how many have TikTok views, the 1,000 pass rate and the rates per 1,000. */
export function coverGroup(entries) {
  const { passViews } = postConfig().posts.cover;
  const seen = entries.filter((e) => e.tt.views != null);
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const per1k = (field) => {
    const xs = seen.map((e) => e.tt[field]).filter((n) => n != null);
    return xs.length ? mean(xs) * 1000 : null;
  };
  const passed = seen.filter((e) => e.tt.views >= passViews).length;
  return {
    posts: entries.length,
    measured: seen.length,
    passed,
    passRate: seen.length ? passed / seen.length : null,
    likes: per1k('likeRate'),
    saves: per1k('saveRate'),
    shares: per1k('shareRate'),
    views: mean(seen.map((e) => e.tt.views)),
  };
}

const per = (n) => (n == null ? '-' : n.toFixed(1));

/**
 * The weekly table: % of posts past 1,000 views, and likes, saves and shares per
 * 1,000 views, by cover style and by hook shape. Then the stop rule's state.
 */
export function coverReport({ days = 7, rows = null, now = Date.now() } = {}) {
  const cfg = postConfig().posts.cover;
  const entries = coverRows({ days, rows, now });
  const lines = [`🖼️ מבחן הקאברים · ${days} ימים · ${posts(entries.length)}`];
  if (!entries.length) {
    lines.push('', 'עוד לא פורסם פוסט עם הקאבר החדש בחלון הזה.');
    return lines.join('\n');
  }
  const measured = entries.filter((e) => e.tt.views != null).length;
  lines.push(`   ${measured} מהם עם מספרים מטיקטוק${measured < entries.length ? ' · השאר: /views' : ''}`);

  const row = (label, g) =>
    `   ${label}: ${g.passRate == null ? '-' : pct(g.passRate)} עברו ${cfg.passViews.toLocaleString('en-US')} (${g.passed}/${g.measured})` +
    ` · ל-1,000 צפיות: ${per(g.likes)} לייקים, ${per(g.saves)} שמירות, ${per(g.shares)} שיתופים` +
    (g.measured < 2 ? ' · מעט מדי למסקנה' : '');

  lines.push('', row('✅ כולם', coverGroup(entries)).trim());
  for (const [field, title, names] of [
    ['coverStyle', '🎨 לפי סגנון', STYLES_HE],
    ['coverHook', '🪝 לפי סוג פתיח', HOOKS_HE],
  ]) {
    const keys = [...new Set(entries.map((e) => e.shape[field]).filter(Boolean))];
    lines.push('', title);
    for (const k of keys) lines.push(row(names[k] || k, coverGroup(entries.filter((e) => e.shape[field] === k))));
  }

  const stop = coverStopRule({ rows, now });
  lines.push('', stop.text);
  return lines.join('\n');
}

/**
 * The owner's stop rule: after `testDays`, if no hook shape has passed `passViews` on
 * TikTok at least `passTimes` times, say so and rethink the content type.
 *
 * Returns { due, triggered, passes, text }. `due` is whether the window has closed;
 * before that the text says how far in the test is and what has passed so far.
 */
export function coverStopRule({ rows = null, now = Date.now() } = {}) {
  const cfg = postConfig().posts.cover;
  if (!cfg.startedAt) return { due: false, triggered: false, passes: {}, text: '⏱️ מבחן הקאברים: אין תאריך התחלה בקובץ.' };
  const start = Date.parse(`${cfg.startedAt}T00:00:00+03:00`);
  const end = start + cfg.testDays * 86_400_000;
  const entries = window(Math.ceil((now - start) / 86_400_000) + 1, { rows, now }).filter(
    (r) => r.shape?.coverHook && Date.parse(r.at) >= start && Date.parse(r.at) < end
  );
  const passes = {};
  for (const e of entries) if (e.tt.views != null && e.tt.views >= cfg.passViews) passes[e.shape.coverHook] = (passes[e.shape.coverHook] || 0) + 1;
  const winners = Object.entries(passes).filter(([, n]) => n >= cfg.passTimes);
  const due = now >= end;
  const said = Object.entries(passes)
    .map(([k, n]) => `${HOOKS_HE[k] || k} ${n}`)
    .join(', ') || 'אף אחד';
  const day = Math.min(cfg.testDays, Math.floor((now - start) / 86_400_000) + 1);
  if (!due) {
    return {
      due,
      triggered: false,
      passes,
      text: `⏱️ יום ${day} מתוך ${cfg.testDays}. עברו ${cfg.passViews.toLocaleString('en-US')} צפיות עד עכשיו: ${said}. הכלל: סוג פתיח אחד לפחות ${cfg.passTimes} פעמים.`,
    };
  }
  // NO NUMBERS IS NOT A FAILED TEST. TikTok's views are typed in by hand, and a
  // fortnight with none typed would otherwise read as "nothing passed".
  const measured = entries.filter((e) => e.tt.views != null).length;
  if (!measured) {
    return { due, triggered: false, blind: true, passes, text: `⚠️ עברו ${cfg.testDays} ימים ואין אף מספר מטיקטוק לפוסטים של המבחן, אז אי אפשר להכריע. להזין עם /views ואז /report covers.` };
  }
  const triggered = !winners.length;
  return {
    due,
    triggered,
    passes,
    text: triggered
      ? `🛑 עברו ${cfg.testDays} ימים ואף סוג פתיח לא עבר ${cfg.passViews.toLocaleString('en-US')} צפיות ${cfg.passTimes} פעמים (${said}). לפי הכלל שקבעת, הגיע הזמן לחשוב מחדש על סוג התוכן.`
      : `✅ עברו ${cfg.testDays} ימים. עברו ${cfg.passViews.toLocaleString('en-US')} צפיות לפחות ${cfg.passTimes} פעמים: ${winners.map(([k, n]) => `${HOOKS_HE[k] || k} (${n})`).join(', ')}.`,
  };
}
