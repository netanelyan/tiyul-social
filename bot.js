import { existsSync, readFileSync } from 'node:fs';
import { loadEnv } from './src/env.js';
loadEnv();

import { Telegraf, Markup } from 'telegraf';
import * as store from './src/store.js';
import { usageReport, forKind } from './src/usage.js';
import * as notify from './src/notify.js';
import { runOnce, dailyTarget } from './src/pipeline.js';
import { toCandidate, RejectedError } from './src/candidate.js';
import { primaryAuthority, enabledSources, registry } from './src/sources/index.js';
import { approvalMessage, decidedMessage, evidenceReport, channelCaption, publishedDescriptions } from './src/format.js';
import { dripDue, drainPerDay as drainPerDayOf, windowsHe } from './src/schedule.js';
import { renderCard, closeBrowser, cardOutputDir } from './src/render/index.js';
import { startAdminServer, createLogTap } from './src/admin/server.js';
import { stagedView, queuedView, heldView } from './src/admin/views.js';
import { publishTelegram, publishTelegramDeck, sendForApproval } from './src/publish/telegram.js';
import { proposeIdeas, titleForRequest, reviseIdea, freeformIdea, freeformFromIdea } from './src/deck/ideas.js';
import { pickAngle } from './src/angles.js';
import { postConfig } from './src/postConfig.js';
import { pickFormat, rotationOn, slotsPerDay, mixShares } from './src/formats/rotation.js';
import { rememberVerdicts } from './src/video/pexels.js';
import { verdictKey } from './src/video/vision.js';
import { holdPlaces, placesOfCandidate } from './src/video/placeMemory.js';
import {
  notePublished as noteMetricsPublished,
  collect as collectMetrics,
  describeCollection,
  weeklyReport,
  hookReport,
  coverReport,
  coverStopRule,
  allRows as metricsRows,
} from './src/metrics/index.js';
import { clipPublicUrl } from './src/publish/imageHosts.js';
import { buildDeck } from './src/deck/build.js';
import { toDeckCandidate, deckTopic, deckId } from './src/deck/candidate.js';
import { deckEchoes, placeNames } from './src/deck/echoes.js';
import { placeOverCap } from './src/pillars.js';
import { canonicalKind } from './src/sources/tiyulplus.js';
import { KINDS, isSourcedKind } from './src/sources/places.js';
import { resolveRequest } from './src/deck/request.js';
import { parseTripArgs, BUDGET_MIN, BUDGET_MAX } from './src/plan/budget.js';
import { startIgWebhook } from './src/igReplies/server.js';
import { startIgPoller } from './src/igReplies/poll.js';
import { buildWithFallback, describeAttempt } from './src/deck/attempt.js';
import { buildFreeformDeck } from './src/deck/build.js';
import { searchConfigured, remaining as searchRemaining, dailyBudget as searchBudget } from './src/search.js';
import {
  instagramConfigured,
  remainingQuota,
  refreshToken,
  tokenDaysLeft,
  authMode,
  describeError,
  isPlatformLimit as isPlatformLimitInstagram,
} from './src/publish/instagram.js';
import {
  publishTikTok,
  tiktokConfigured,
  creatorInfo,
  defaultPrivacy,
  nextPrivacy,
  privacyHe,
  refreshTikTokToken,
  tokenHoursLeft as tiktokHoursLeft,
  refreshTokenDaysLeft as tiktokRefreshDaysLeft,
  describeError as describeTikTokError,
  isCardLevel as isCardLevelTikTok,
  isPlatformLimit as isPlatformLimitTikTok,
  isConfigProblem as isConfigProblemTikTok,
  missingScopes as tiktokMissingScopes,
  authorizeUrl,
  SCOPES as TIKTOK_SCOPES,
  TIKTOK_DAILY_CAP,
} from './src/publish/tiktok.js';
import {
  publishTikTokRouted,
  publishInstagramRouted,
  describeTikTokAny,
  describeInstagramAny,
  isCardLevelTikTokAny,
  isPlatformLimitTikTokAny,
  isPlatformLimitInstagramAny,
  isConfigProblemTikTokAny,
} from './src/publish/tiktokRoute.js';
import {
  getPost as getZernioPost,
  platformPart as zernioPart,
  zernioConfigured,
  isCardLevelZernio,
  metricsIdFor,
} from './src/publish/zernio.js';
import { slotsFor, assign as assignSlate, israelDate } from './src/slate/plan.js';
import { newSlate, approveAll as approveAllSlate, skipItem as skipSlateItem, dueItems as slateDue, markOutcome as markSlateOutcome, expire as expireSlate } from './src/slate/state.js';
import { digestMessage } from './src/slate/digest.js';
import { readInbox, placeInbox, markUsed as markInboxUsed, addToInbox, waitingIds as inboxIds } from './src/slate/inbox.js';
import { buildSlateDecks, buildSlateVideos } from './src/slate/build.js';
import { planLeftovers, readLeftoversPlan, markLeftoversApplied, leftoversReport } from './src/slate/leftovers.js';
import { soundOf, tracks as declaredTracks } from './src/video/tracks.js';
import { rampFor, lastTemplates, recentPlacesFor, recentOpeningsFor, digestTimeFor, recentFormatPicks } from './src/slate/runner.js';
import { openTrends } from './src/trends/store.js';
import { ensureOwnFormats, formatPicker, credit as creditFormats, judge as judgeFormats } from './src/trends/mix.js';
import { runWatcher, watcherDue, describeRun, promoteCardsToTrials } from './src/trends/run.js';
import { weeklyTrendsReport } from './src/trends/report.js';
import {
  publishTargets,
  targetsForKind,
  liveTargets,
  targetsHe,
  TARGET_HE,
  allowedForKind,
  manualForKind,
} from './src/publish/targets.js';
import { imagesEnabled } from './src/images.js';
import { runOverridden, noteOverride, overrideNotes } from './src/override.js';
import { startOAuthServer, stopOAuthServer } from './src/oauthServer.js';
import { reasonHe } from './src/verify.js';
import { LAYOUT_HE } from './src/render/templates.js';

// Kept from BrickDeal for the same reason it exists there: a third-party
// promise chain we never get a reference to can reject, and Node's default
// since v15 is to kill the process. Catching at the boundary is what actually
// stops a crash loop, since the throw isn't in code we can wrap.
process.on('unhandledRejection', (reason) => {
  console.error('unhandled rejection (kept process alive):', reason?.stack || reason);
});
process.on('uncaughtException', (err) => {
  console.error('uncaught exception (kept process alive):', err?.stack || err);
});

const {
  TG_BOT_TOKEN,
  CHANNEL_ID,
  STAGING_CHAT_ID,
  OWNER_ID,
  // SIX HOURS, NOT FOUR. Four spaced the drip to six publishes a day, and with
  // the old budgets, three cards, two decks, Instagram was receiving five
  // image posts a day from an account with single-figure followers. Volume is
  // not penalised on its own, but a run of posts that underperform drags the
  // account-level quality signal that decides how the NEXT one is distributed,
  // so five weak posts a day is a machine for producing that run.
  //
  // Six hours is four publishes a day, which is exactly what the daily budgets
  // below now add up to. That equality is load-bearing rather than tidy: the
  // drip is one queue shared by every kind, so budgets that sum to more than
  // the drip can publish do not post more, they grow a backlog for ever. See
  // the boot check in main().
  POST_INTERVAL_MINUTES = '360',
  RUN_HOUR = '8',
  // Gather repeatedly through the day, not once. Cards should arrive when the
  // news does; the daily cap is what keeps that honest.
  GATHER_EVERY_HOURS = '2',
  // Last hour a gather may start. Nothing should arrive overnight.
  GATHER_UNTIL_HOUR = '22',
  REJECT_DIGEST_HOURS = '6',
  // off | each | digest, and it DEFAULTS TO OFF.
  //
  // A digest every six hours is four messages a day about posts that were
  // filtered out, which is four messages a day about nothing you have to do.
  // The information is not lost and was never only here: /status prints what was
  // rejected today and the reason for each, on demand, which is the right shape
  // for something you consult when the queue looks thin rather than something
  // that interrupts you when it does not.
  REJECT_NOTIFY = 'off',
  QUIET_ALERT_HOURS = '0',
} = process.env;

if (!TG_BOT_TOKEN) {
  console.error('Set TG_BOT_TOKEN in .env');
  process.exit(1);
}
// At least one KIND has to have somewhere to go, or approving something sends
// it nowhere.
//
// Asked per kind rather than globally, which matters now that nothing publishes
// to Telegram. A global check counts CHANNEL_ID as a destination, so a box with
// a channel configured and neither Instagram nor TikTok would start cleanly and
// then silently eat everything approved — which is the exact failure this guard
// was written to prevent, surviving as a check that no longer measures it.
if (!targetsForKind('card').length && !targetsForKind('deck').length) {
  console.error(
    'No publish destination configured. Cards go to Instagram ' +
      '(IG_USER_ID + IG_ACCESS_TOKEN + CARD_PUBLIC_BASE_URL) and decks go to TikTok ' +
      '(npm run tiktok-token, or connect it from the browser). Set up at least one.\n' +
      'CHANNEL_ID no longer counts: Telegram is where you approve posts, not where they publish.'
  );
  process.exit(1);
}
// Fail closed, exactly as BrickDeal does: with no known owner there is nobody
// to lock the bot to, and this bot can publish. Refusing to start beats
// quietly accepting commands from whoever finds the username.
if (!OWNER_ID) {
  console.error('Set OWNER_ID in .env (your Telegram user id) so the bot only responds to you.');
  process.exit(1);
}
if (!STAGING_CHAT_ID) {
  console.error('Set STAGING_CHAT_ID in .env - nothing publishes without an approval tap, so there must be somewhere to send approvals.');
  process.exit(1);
}

// Telegraf times a handler out at 90 seconds by default, and the timeout does
// not merely abandon the handler: it rejects, the rejection reaches
// bot.launch()'s promise, and the catch there exits the process. So a slow
// command was killing the bot.
//
// Every long command now answers immediately and does its work detached (see
// detach below), which is the actual fix. This raises the ceiling anyway,
// because the next long thing somebody adds should degrade into a late reply
// rather than a restart.
const bot = new Telegraf(TG_BOT_TOKEN, {
  handlerTimeout: Number(process.env.HANDLER_TIMEOUT_MS || 600_000),
});

/**
 * Run something slow without holding the update open.
 *
 * A gather takes minutes and a deck takes longer. Awaiting that inside a
 * command handler is what produced "Promise timed out after 90000
 * milliseconds" followed by a restart — mid-gather, so the run was lost and the
 * approval it was about to send never arrived.
 *
 * Errors are reported to the chat rather than thrown, because there is no
 * longer an update to attach them to by the time they happen.
 */
function detach(label, work, chatId = staging) {
  Promise.resolve()
    .then(work)
    .catch(async (e) => {
      console.error(`${label} failed:`, e?.stack || e);
      await notify.send(bot.telegram, chatId, notify.withDetail(`❌ ${label} נכשל`, e)).catch(() => {});
    });
}

/**
 * The same function, with everything it spends billed to one kind of post.
 *
 * Applied to the JOB rather than at the call sites, and the difference is worth
 * being explicit about: `doRun` is reached from the timer, from /run, from
 * /redo and from the admin site, and `buildProposal` from a button, a slash
 * command and an HTTP request. Wrapping the declaration is the only version of
 * this where a caller added next month cannot arrive without a scope — which
 * matters more than it sounds, because the failure is silent. An unwrapped call
 * does not break, it just quietly files its cost under `other` and makes the
 * readout wrong in the direction nobody checks.
 *
 * Nesting is fine and happens: suggestDeck calls pickIdea and both are billed
 * to decks, so the inner scope sets the value it already had.
 */
const billed = (kind, fn) => (...args) => forKind(kind, () => fn(...args));
const staging = STAGING_CHAT_ID;
const intervalMs = Math.max(1, Number(POST_INTERVAL_MINUTES)) * 60_000;
const gatherIntervalMs = Math.max(0.25, Number(GATHER_EVERY_HOURS)) * 3_600_000;

// Without this, an error thrown anywhere in a handler propagates out of
// Telegraf's update loop, rejects the promise bot.launch() returned, and the
// catch on that call exits the process. So a stale callback query — "query is
// too old", which happens whenever you tap a button on a card from before the
// last restart — was enough to restart the bot, which produced more stale
// buttons. Handled here, they stay what they are: one failed tap.
bot.catch((err, ctx) => {
  console.error(`handler error on ${ctx?.updateType || 'update'}:`, err?.stack || err);
});

// String comparison sidesteps float-precision edge cases with large Telegram ids.
const isOwner = (ctx) => String(ctx.from?.id) === String(OWNER_ID);

// Registered before every other handler, so nothing below it — message,
// command, or button tap — runs for anyone else.
bot.use(async (ctx, next) => {
  if (isOwner(ctx)) return next();
  console.log(`blocked non-owner update from ${ctx.from?.id ?? 'unknown'} (${ctx.from?.username || 'no username'})`);
  if (ctx.callbackQuery) {
    // Also clears the spinner on their end; a bare return leaves it turning.
    await ctx.answerCbQuery('⛔ not authorized').catch(() => {});
    return;
  }
  await ctx.reply('⛔ אין הרשאה').catch(() => {});
});

// ---------------------------------------------------------------------------
// Staging
// ---------------------------------------------------------------------------

/** One glyph per kind, used everywhere a list of pending items is printed. */
const kindIcon = (kind) =>
  kind === 'deck' ? '🎞️' : kind === 'clip' ? '🎬' : kind === 'plan' ? '🗺️' : kind === 'post' ? '🧭' : '📰';

function stagingButtons(key, cand) {
  const rows = [
    [Markup.button.callback('✅ אשר ופרסם', `ok:${key}`), Markup.button.callback('❌ דחה', `no:${key}`)],
  ];
  // Editing a headline re-renders one card. On a deck it would re-render every
  // slide at both sizes, and the title lives on the cover alone — so a deck is
  // approved or rejected as a whole, and a wrong title is a re-run.
  // A clip carries no quotes — its only claim is the country, and that is
  // printed on the approval message with the confidence it was named at. So
  // there is nothing to show behind an evidence button and nothing to edit: the
  // line is one field and a wrong one is a re-run, exactly like a deck's title.
  //
  // A PLAN carries no quotes either, and for a different reason worth being
  // blunt about: nothing in it was sourced. It is a proposal, not a set of
  // facts, so an evidence button would open on an empty list and imply the
  // opposite. What replaces it is that the approval card prints the whole
  // itinerary — see planApprovalMessage.
  // A POST carries no evidence button either, and for the opposite reason to a plan's:
  // everything quotable on it IS quoted, on the approval card, under "מה שמצוטט מהדף" -
  // so a button would open on a list the card already printed in full.
  if (cand?.kind !== 'clip' && cand?.kind !== 'plan' && cand?.kind !== 'post') {
    rows.push(
      cand?.kind === 'deck'
        ? [Markup.button.callback('📎 ציטוטים', `ev:${key}`)]
        : [Markup.button.callback('✏️ ערוך כותרת', `edit:${key}`), Markup.button.callback('📎 ציטוטים', `ev:${key}`)]
    );
  }
  // Only when there is a real choice to make. With one privacy level available
  // — the unaudited case, where TikTok offers SELF_ONLY and nothing else — a
  // button that cycles back to the same value is a button that lies about
  // having options.
  if (cand?.tiktok?.options?.length > 1) {
    rows.push([
      Markup.button.callback(`🔒 פרטיות: ${privacyHe(cand.tiktok.privacy)}`, `tp:${key}`),
    ]);
  }
  return Markup.inlineKeyboard(rows);
}

/**
 * Ask TikTok who we would be posting as, and which privacy levels it allows.
 *
 * Done at staging rather than at publish time, because the answer has to be on
 * the card you are looking at when you tap approve — that is TikTok's rule for
 * Direct Post and the reason this call exists. A failure here does not block
 * staging: the card still goes out for approval carrying the reason, and the
 * publish attempt is what fails, loudly, with the same message.
 */
async function attachTikTok(cand) {
  if (!cand.publishTargets?.includes('tiktok')) return cand;
  // A draft has no privacy level to show you. TikTok asks you in the app when
  // you post it, so asking creator_info here would spend a call to display a
  // choice that is not yours to make — and the list it returns is the one the
  // file's header warns is a courtesy rather than a guarantee.
  if (cand.tiktokDraft) return cand;
  try {
    const info = await creatorInfo();
    return {
      ...cand,
      tiktok: {
        username: info.username,
        options: info.options,
        privacy: defaultPrivacy(info.options),
      },
    };
  } catch (e) {
    const detail = describeTikTokError(e);
    console.error('tiktok: creator_info failed:', detail);
    return { ...cand, tiktok: { error: detail, options: [] } };
  }
}

/**
 * Where a post built by a command waits while the slate is on: the next digest.
 *
 * THE OWNER'S ORDER, 12 OCT 2026: one pipeline, the 08:00 digest and then Zernio.
 * So nothing gets an approval card of its own any more. The post goes into the
 * slate inbox (src/slate/inbox.js), the next slate takes it into its earliest
 * slots, and it is approved with the rest of the day in one tap. Said in the chat
 * now, because the command that built it is waiting for an answer.
 *
 * Returns the inbox file, or null with the reason said when it cannot go (a video
 * without licensed sound, a slideshow with no slides for any platform).
 */
async function toNextDigest(cand, { note = null } = {}) {
  const allowed = allowedForKind(cand.kind);
  const platforms = (cand.publishTargets?.length ? cand.publishTargets : allowed).filter((p) => {
    if (!allowed.includes(p) || !['tiktok', 'instagram'].includes(p)) return false;
    if (cand.kind === 'clip') return true;
    if (cand.kind === 'card') return p === 'instagram';
    const n = cand.deck?.urls?.[p]?.length || 0;
    return n >= 2 && (p !== 'instagram' || n <= 10);
  });
  try {
    if (!platforms.length) throw new Error('אין לפוסט הזה פלטפורמה שהוא יכול לצאת אליה');
    const file = addToInbox({ cand, platforms, note: note || '📥 נבנה בפקודה' });
    await notify
      .send(bot.telegram, staging, `📥 נכנס לתוכנית היומית הבאה (${postConfig().slate.digestAt}): ${cand.headline}`)
      .catch(() => {});
    return file;
  } catch (e) {
    await notify.send(bot.telegram, staging, `⛔ לא נכנס לתוכנית: ${cand.headline}\n${e.message.replace(/^slate inbox: /, '')}`).catch(() => {});
    return null;
  }
}

async function stage(candidate) {
  if (postConfig().slate.on) return toNextDigest(candidate);
  const cand = await attachTikTok(candidate);
  const key = store.addStaging(cand);
  try {
    const sent = await sendForApproval(bot.telegram, staging, cand, approvalMessage(cand), stagingButtons(key, cand));
    // WHERE THE CARD LANDED, so a decision made anywhere else can close it.
    //
    // The result of sendForApproval is always the message carrying the BUTTONS —
    // for a deck that is the text under the album, not the album — and without
    // recording it a card approved on the admin site sits in Telegram with live
    // buttons under it forever. Tapping them is safe (takeStaging returns
    // nothing and the tap says "כבר טופל"), but a chat full of cards that look
    // undecided is the same problem /resend was written for, arriving from the
    // other direction.
    // Top-level rather than tucked under `card`, which is the FILE to publish and
    // is read by the publishers. Two unrelated things under one key is how a
    // field gets published by accident.
    store.updateStaging(key, {
      ...cand,
      approvalCard: { chatId: staging, messageId: sent?.message_id ?? null, isPhoto: Boolean(sent?.photo) },
    });
  } catch (e) {
    // A send that fails leaves a post staged and INVISIBLE. It has to be added
    // before the send — the key is what the buttons carry — so the item exists,
    // is counted by /pending, and has no card in the chat to act on. Six of
    // those and the bot looks like it has stopped working while it is in fact
    // waiting for you.
    //
    // The likeliest cause is Telegram refusing a burst: a gather that drafts
    // five cards sends five photos in a row, and 429 is not a rare answer to
    // that. Not worth failing the post over — the post is fine — so it says so
    // and /resend picks it up.
    console.error(`stage: card did not reach you - ${e?.message || e}`);
    await notify
      .send(bot.telegram, staging, `⚠️ פוסט נוצר אבל הכרטיס לא נשלח (${store.stagingSize()} ממתינים) · /resend`)
      .catch(() => {});
    return key;
  }
  // Stamped after the send, so the quiet alarm measures cards that actually
  // arrived — not ones that were built and then failed to reach you.
  store.noteStagedAt();
  return key;
}

// Rewrite the card in place so a decision is visible at a glance and can't be
// double-tapped. Edits whichever of caption/text the message was sent as.
async function markDecided(ctx, statusLine, cand) {
  const isPhoto = Boolean(ctx.callbackQuery?.message?.photo);
  const edit = isPhoto ? ctx.editMessageCaption.bind(ctx) : ctx.editMessageText.bind(ctx);
  await edit(decidedMessage(statusLine, cand)).catch((e) =>
    console.error('approval UX: edit failed:', e.message)
  );
  // A dedicated call — folding reply_markup into the text edit above isn't
  // reliable for actually clearing the keyboard.
  await ctx.editMessageReplyMarkup(undefined).catch(() => {});
}

// ---------------------------------------------------------------------------
// The decisions themselves, with no channel in them
// ---------------------------------------------------------------------------
//
// EXTRACTED SO THERE IS ONE OF EACH. These used to live inside the Telegraf
// handlers, tangled with `ctx` — which was fine while Telegram was the only way
// to approve something and became a fork in the road the moment the admin site
// existed. Two copies of "what approving means" is a promise that they drift,
// and the one that drifts is whichever is used less.
//
// So each returns a plain `{ ok, said, cand }` and touches nothing but the
// store. Telling somebody what happened is the caller's job, because who needs
// telling is exactly what differs between a button tap and an HTTP request.
//
// `by` is who did it, and it is carried for one reason: a card that vanishes out
// of the approval chat with no explanation is indistinguishable from a bug. The
// Telegram card says "אושר באתר · name" when the site was what approved it.

function approveStaged(key, { by = null } = {}) {
  const cand = store.takeStaging(key);
  if (!cand) return { ok: false, said: 'כבר טופל' };
  store.clearPendingEdit(key);

  // Every destination is a real post now and the drip paces it. This used to
  // send the TikTok half to the inbox as a draft the moment you tapped; since 12
  // Oct 2026 TikTok posts publicly through Zernio and a draft is only Zernio's
  // fallback (src/publish/tiktokRoute.js). And with the slate on, nothing is
  // staged for a tap like this at all (see stage), so only a card from before
  // the slate, or the slate switched off, comes through here.
  const targets = cand.pendingTargets?.length ? cand.pendingTargets : cand.publishTargets || [];
  if (targets.length) store.enqueue({ ...cand, pendingTargets: targets });
  return { ok: true, said: `✅ אושר - ${store.queueSize()} בתור`, cand, by };
}

function rejectStaged(key, { by = null } = {}) {
  const cand = store.takeStaging(key);
  if (!cand) return { ok: false, said: 'כבר טופל' };
  store.clearPendingEdit(key);
  // Give the day's quota slot back. A rejected card is not one of "the best two
  // or three a day", and charging the day for it meant rejecting the morning's
  // three ended the day: remaining hit zero, the gather stopped looking, and
  // nothing could publish until tomorrow. offerCeiling() is what stops the
  // refund turning into an endless supply — see tick().
  store.noteRejected(localDay(new Date()));
  return { ok: true, said: '❌ נדחה', cand, by };
}

/**
 * Cycle one staged card's TikTok privacy level.
 *
 * Returns the updated candidate, because whoever asked has a card on screen
 * showing the old value and no way to derive the new one — the cycle order is
 * in nextPrivacy and the options came from TikTok at staging time.
 */
function cyclePrivacy(key) {
  const cand = store.getStaging(key);
  if (!cand) return { ok: false, said: 'כבר טופל' };
  const options = cand.tiktok?.options || [];
  if (options.length < 2) return { ok: false, said: 'אין רמות פרטיות אחרות זמינות' };

  const privacy = nextPrivacy(cand.tiktok.privacy, options);
  const updated = { ...cand, tiktok: { ...cand.tiktok, privacy } };
  store.updateStaging(key, updated);
  return { ok: true, said: `🔒 ${privacyHe(privacy)}`, cand: updated };
}

/**
 * Close a staged card's Telegram message from somewhere that is not Telegram.
 *
 * The bot's own handlers edit through `ctx`, which carries the message. A
 * decision made on the admin site has no ctx, so the ids recorded at staging
 * time are what it edits through — see `approvalCard` in stage().
 *
 * Failures are swallowed to a log line. The decision has already been made and
 * saved; a card that could not be edited is untidy, and throwing here would turn
 * that into an HTTP 500 over an action that in fact succeeded.
 */
async function closeCardElsewhere(cand, statusLine) {
  const at = cand?.approvalCard;
  if (!at?.messageId) return;
  const text = decidedMessage(statusLine, cand);
  try {
    if (at.isPhoto) await bot.telegram.editMessageCaption(at.chatId, at.messageId, undefined, text);
    else await bot.telegram.editMessageText(at.chatId, at.messageId, undefined, text);
  } catch (e) {
    console.error(`admin: could not close the Telegram card - ${e?.message || e}`);
  }
  await bot.telegram.editMessageReplyMarkup(at.chatId, at.messageId, undefined, undefined).catch(() => {});
}

bot.action(/^ok:(.+)$/, async (ctx) => {
  const res = approveStaged(ctx.match[1], { by: 'telegram' });
  if (!res.ok) return ctx.answerCbQuery(res.said);
  await ctx.answerCbQuery(res.said);
  await markDecided(ctx, res.said, res.cand);
});

bot.action(/^no:(.+)$/, async (ctx) => {
  const res = rejectStaged(ctx.match[1], { by: 'telegram' });
  if (!res.ok) return ctx.answerCbQuery(res.said);
  await ctx.answerCbQuery(res.said);
  await markDecided(ctx, res.said, res.cand);
});

bot.action(/^ev:(.+)$/, async (ctx) => {
  const cand = store.getStaging(ctx.match[1]);
  if (!cand) return ctx.answerCbQuery('כבר טופל');
  await ctx.answerCbQuery();
  await notify.send(bot.telegram, staging, evidenceReport(cand));
});

/**
 * Cycle the TikTok privacy level for one staged card.
 *
 * The card is rewritten in place so the level you are about to publish at is
 * always the level printed on the message — a button that changed hidden state
 * would defeat the point of showing it at all.
 */
bot.action(/^tp:(.+)$/, async (ctx) => {
  const key = ctx.match[1];
  const res = cyclePrivacy(key);
  if (!res.ok) return ctx.answerCbQuery(res.said);

  await ctx.answerCbQuery(res.said);
  const isPhoto = Boolean(ctx.callbackQuery?.message?.photo);
  const edit = isPhoto ? ctx.editMessageCaption.bind(ctx) : ctx.editMessageText.bind(ctx);
  await edit(approvalMessage(res.cand), stagingButtons(key, res.cand)).catch((e) =>
    console.error('approval UX: privacy edit failed:', e.message)
  );
});

bot.action(/^edit:(.+)$/, async (ctx) => {
  const key = ctx.match[1];
  const cand = store.getStaging(key);
  if (!cand) return ctx.answerCbQuery('כבר טופל');

  const chatId = ctx.chat.id;
  const cardMessageId = ctx.callbackQuery.message.message_id;
  const cardIsPhoto = Boolean(ctx.callbackQuery.message.photo);

  await ctx.answerCbQuery('✏️ שלח כותרת מתוקנת');
  // Freeze the card mid-edit so it can't be approved against text that's about
  // to change underneath it. The item stays in staging throughout.
  await markDecided(ctx, '✏️ ממתין לכותרת מתוקנת...', cand);

  const prompt = await ctx.reply('✏️ שלח כותרת חדשה לכרטיס שלמעלה (בתשובה להודעה הזו)', {
    reply_parameters: { message_id: cardMessageId },
    ...Markup.forceReply(),
  });

  // Keyed by the staged item, never by chat — several cards can be mid-edit at
  // once without one tap stealing another's reply.
  store.setPendingEdit(key, { chatId, promptMessageId: prompt.message_id, cardMessageId, cardIsPhoto });
});

// --- deck proposals (the text stage, before anything is built) ---------------

bot.action(/^db:(.+):(instagram|tiktok|both)$/, async (ctx) => {
  const key = ctx.match[1];
  const choice = ctx.match[2];
  // Instagram first in the pair, because it is the one that publishes by
  // itself — the approval message previews whichever size comes first, and
  // previewing the crop that needs no further action from you is the useful
  // way round.
  const targets = choice === 'both' ? ['instagram', 'tiktok'] : [choice];
  if (!store.getProposal(key)) return ctx.answerCbQuery('כבר טופל');

  // Said at the tap, not after the build. Choosing a destination that is not
  // connected is allowed — the deck is built and held until it is — but
  // learning that after waiting minutes for twelve renders is the wrong order
  // to find it out in.
  const configured = targetsForKind('deck');
  const missing = targets.filter((t) => !configured.includes(t));
  await ctx.answerCbQuery(missing.length ? `⏳ בונה - ${targetsHe(missing)} עוד לא מחובר, הפוסט ימתין` : '⏳ בונה');
  await ctx.editMessageReplyMarkup(undefined).catch(() => {});

  // Detached for the same reason the command was: a build is minutes of work
  // and holding it inside the handler overran Telegraf's timeout. And wrapped
  // in runOverridden again, because an AsyncLocalStorage context cannot survive
  // the wait for you to tap a button — without this, a deck you asked for by
  // name would be judged by guards the override exists to step over.
  const chatId = ctx.chat.id;
  const messageId = ctx.callbackQuery.message.message_id;
  detach(
    'בניית מצגת',
    () => runOverridden('/deck', () => buildProposal(key, chatId, messageId, targets)),
    chatId
  );
});

bot.action(/^dx:(.+)$/, async (ctx) => {
  const key = ctx.match[1];
  if (!store.getProposal(key)) return ctx.answerCbQuery('כבר טופל');
  store.clearProposal(key);
  await ctx.answerCbQuery('❌ נדחה');
  await ctx.editMessageText(`❌ נדחה\n\n${ctx.callbackQuery.message.text || ''}`).catch(() => {});
  await ctx.editMessageReplyMarkup(undefined).catch(() => {});
});

bot.action(/^dr:(.+)$/, async (ctx) => {
  const key = ctx.match[1];
  if (!store.getProposal(key)) return ctx.answerCbQuery('כבר טופל');

  const proposalMessageId = ctx.callbackQuery.message.message_id;
  await ctx.answerCbQuery('🤖 כתוב מה לשנות');
  const prompt = await ctx.reply('🤖 מה לשנות בהצעה שלמעלה? כתוב בתשובה להודעה הזו', {
    reply_parameters: { message_id: proposalMessageId },
    ...Markup.forceReply(),
  });

  // Same pendingEdit table and the same routing by prompt message id, so two
  // proposals can be mid-revision at once without one reply reaching the other.
  // `kind` is what tells the reply handler which of the two it is holding.
  store.setPendingEdit(key, {
    kind: 'idea',
    chatId: ctx.chat.id,
    promptMessageId: prompt.message_id,
    proposalMessageId,
  });
});

/**
 * Apply an instruction to a proposed deck.
 *
 * The reply is an instruction, not a replacement — "make it autumn", "Osaka
 * instead", "six places" — which is the difference between this and the ✏️
 * button on a card, where what you type IS the new headline.
 *
 * It can only work before the build. Once a deck is rendered its title is baked
 * into the cover JPEG and toDeckCandidate has dropped the photograph that would
 * be needed to draw a new one, so this is the last point at which the words are
 * still words.
 */
async function handleIdeaReply(ctx, key, pending) {
  store.clearPendingEdit(key);
  const proposal = store.getProposal(key);
  if (!proposal) return ctx.reply('ההצעה הזו כבר לא ממתינה');

  const said = (ctx.message.text || ctx.message.caption || '').trim();
  if (!said) {
    store.setPendingEdit(key, pending); // nothing consumed — stay open for a real reply
    return ctx.reply('שלח טקסט (לא תמונה/מדבקה)');
  }

  await ctx.reply('🤖 חושב...');
  const chatId = pending.chatId;
  // Detached: one Opus call, and blocking the update loop on it delays every
  // other button in the chat.
  detach(
    'שינוי הצעה',
    async () => {
      let revised;
      try {
        revised = await reviseIdea(proposal.idea, said);
      } catch (e) {
        // The proposal is untouched and still answerable, so the prompt goes
        // back rather than leaving a dead end — replying again retries.
        store.setPendingEdit(key, pending);
        return bot.telegram.sendMessage(chatId, notify.withDetail('❌ השינוי נכשל', e));
      }
      if (!store.updateProposal(key, { idea: revised })) {
        return bot.telegram.sendMessage(chatId, 'ההצעה הזו כבר לא ממתינה');
      }
      await bot.telegram.sendMessage(chatId, `🤖 עודכן:\n\n${proposalMessage(revised)}`, proposalButtons(key));
    },
    chatId
  );
}

/**
 * Apply an edited headline.
 *
 * Unlike BrickDeal's equivalent, this cannot just swap a line of text: the
 * headline is baked into a rendered JPEG, so the card has to be re-rendered or
 * the image and the caption would disagree — and the image is what publishes.
 */
async function handleEditReply(ctx, key) {
  const pending = store.getPendingEdit(key);
  // Both stages route through the same prompt-id lookup, so this is where they
  // part: an idea is still text and gets revised, a staged card is a rendered
  // JPEG and gets its headline replaced.
  if (pending?.kind === 'idea') return handleIdeaReply(ctx, key, pending);
  store.clearPendingEdit(key);
  const cand = store.getStaging(key);
  if (!pending || !cand) return ctx.reply('הפריט הזה כבר לא ממתין לעריכה');

  const newHeadline = (ctx.message.text || ctx.message.caption || '').replace(/\s+/g, ' ').trim();
  const res = await retitleStaged(key, newHeadline);
  if (!res.ok) {
    store.setPendingEdit(key, pending); // nothing consumed — leave it pending
    return ctx.reply(res.said);
  }

  // The old message carried the old image, so it can't be edited in place —
  // the card is re-sent with fresh buttons instead.
  await resendCard(key, res.cand, pending.chatId);
  await ctx.reply('✏️ הכותרת עודכנה והכרטיס רונדר מחדש - אשר/דחה למעלה');
}

/**
 * Replace one staged card's headline and re-render it.
 *
 * Channel-neutral for the same reason approveStaged is: this is what editing a
 * headline MEANS, and the admin site does it too. What differs is only how the
 * new text arrives — a reply to a forced-reply prompt, or a field in a PUT — and
 * neither of those is a fact about the card.
 *
 * Only a card has a headline to replace. A deck's title lives on its cover and a
 * clip's line is burned into the video, which is why neither offers the button;
 * this refuses them by kind rather than trusting the button to be absent, since
 * an HTTP client can ask for anything.
 */
async function retitleStaged(key, headline) {
  const cand = store.getStaging(key);
  if (!cand) return { ok: false, said: 'הפריט הזה כבר לא ממתין לעריכה' };
  if (cand.kind === 'deck' || cand.kind === 'clip' || cand.kind === 'plan' || cand.kind === 'post') {
    return { ok: false, said: `אין כותרת לעריכה ב${cand.kind} - זה רינדור מחדש` };
  }

  const text = String(headline || '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, said: 'שלח טקסט (לא תמונה/מדבקה)' };

  const updated = { ...cand, headline: text };
  try {
    updated.card = await renderCard(updated, { id: cand.id, data: cand.data, image: cand.image });
  } catch (e) {
    return { ok: false, said: notify.withDetail('❌ רינדור הכרטיס נכשל', e) };
  }
  updated.channelCaption = channelCaption(updated);
  // One draw for both, like the build path. Editing a headline re-draws the
  // question and the ask, which is harmless, the re-rendered card comes back
  // for approval with the new description printed on it.
  const editedDesc = publishedDescriptions(updated);
  updated.instagramCaption = editedDesc.instagram;
  updated.tiktokCaption = editedDesc.tiktok;
  store.updateStaging(key, updated);
  return { ok: true, said: '✏️ הכותרת עודכנה והכרטיס רונדר מחדש', cand: updated };
}

/**
 * Send a staged card's approval message again, and remember where it landed.
 *
 * Shared by the edit path and by /resend, and it exists mainly to keep
 * `approvalCard` honest: a re-sent card is at a NEW message id, and leaving the
 * old one recorded means a later decision made on the site edits a message that
 * has been superseded — so the stale card keeps its live buttons and the current
 * one never gets closed.
 */
async function resendCard(key, cand, chatId = staging) {
  const sent = await sendForApproval(bot.telegram, chatId, cand, approvalMessage(cand), stagingButtons(key, cand));
  store.updateStaging(key, {
    ...cand,
    approvalCard: { chatId, messageId: sent?.message_id ?? null, isPhoto: Boolean(sent?.photo) },
  });
  return sent;
}

// ---------------------------------------------------------------------------
// Manual submission
// ---------------------------------------------------------------------------

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;

const ingestUrl = billed('card', ingestUrlJob);
async function ingestUrlJob(url, ctx) {
  const authority = primaryAuthority(url);
  if (!authority) {
    return ctx.reply(
      `⛔ ${new URL(url).hostname} לא ברשימת המקורות הראשוניים.\n` +
        'אפשר להוסיף אותו ל-sources.json אם הוא באמת מקור ראשוני.'
    );
  }

  await ctx.reply('⏳ בודק את המקור וכותב טיוטה...');
  const item = {
    sourceId: 'manual',
    sourceName: 'הגשה ידנית',
    authority: 'government',
    lang: 'en',
    pillarHints: [],
    title: url,
    summary: '',
    url,
    publishedAt: null,
  };

  try {
    const cand = await toCandidate(item);
    await stage(cand);
    logReject(null);
  } catch (err) {
    const reason = err instanceof RejectedError ? err.reason : 'error';
    const detail = err instanceof RejectedError ? err.detail : err.message;
    await ctx.reply(`❌ נפסל: ${reasonHe(reason)}\n${detail || ''}`.trim());
  }
}

bot.on('message', async (ctx, next) => {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const editKey = replyToId ? store.findPendingEditByPrompt(replyToId) : null;
  if (editKey) return handleEditReply(ctx, editKey);

  const text = ctx.message?.text || ctx.message?.caption || '';
  const urls = text.match(URL_RE) || [];
  if (!urls.length) return next?.();
  for (const url of urls) await ingestUrl(url, ctx);
});

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

// How many times a card retries a destination that keeps refusing it before it
// is set aside. Without a cap, a destination down for a day is an endless retry
// loop with an alert every drip tick.
const MAX_PUBLISH_ATTEMPTS = 3;

/**
 * Publish one approved item to every destination it still owes.
 *
 * The old rule was "if anything published, do not retry" — retrying the whole
 * item would duplicate the destination that had already succeeded. True, and it
 * threw away the other half of the post. With Instagram returning "API access
 * blocked", every card reached Telegram, was recorded as published, and the
 * Instagram account went dark for days behind one warning line per post that
 * read as a handled edge case.
 *
 * The unit of retry is the destination, not the item. `pendingTargets` is what
 * this card still owes; a destination that has already published is never in it,
 * so retrying cannot duplicate anything, and a destination that failed is not
 * abandoned just because its neighbour worked.
 */

/**
 * What the published log records about a post, in one place.
 *
 * Written from two call sites — the nothing-owed path and the succeeded path —
 * which had drifted into two copies of the same object literal. They must agree:
 * the quota window and the /deck idea prompt both read these fields back, and a
 * field populated on one path and not the other is a guard that works only on
 * whichever path the post happened to take.
 */
const publishedFacts = (cand) => ({
  id: cand.id,
  pillar: cand.pillar,
  tags: cand.tags,
  layout: cand.layout,
  sourceId: cand.sourceId,
  topic: cand.deck ? deckTopic(cand.deck) : null,
  headline: cand.headline || null,
  // WHICH FORMAT, and which hook category, for the rows that have one.
  //
  // Recorded here as well as in the metrics store because the two are read at
  // different moments and only one of them survives a restart with the numbers
  // attached. `/views` reads this ledger to offer the last twelve posts and types a
  // view count against one of them, and until now the shape it could attach was a
  // place and a topic - so a number typed in by hand could not be grouped by format
  // at all, which is the one grouping the owner's own comparison needs.
  format: cand.clip?.format || cand.clip?.shape || cand.deck?.type || cand.kind || null,
  hookCategory: cand.clip?.hookCategory || null,
  // The cover test's style and hook shape, for /views and /report covers.
  coverHook: cand.deck?.coverHook || null,
  coverStyle: cand.deck?.coverStyle || null,
  // HOW LONG THE VIDEO WAS, so `/views` can compute a watch RATIO from a watch time
  // without anybody typing the denominator. It is the one number in the whole
  // measurement that the program already knows and a person would have to look up.
  seconds: cand.clip?.seconds ?? null,
  openLoopId: cand.clip?.openLoopId || null,
  // Where the post was about. A deck names its region; a card names it on the
  // trip, which is the field verify.js already insists every card have.
  //
  // A clip has neither and names its own: a gems reel's `place` is the labels it
  // burned onto the shots, which is what the geographic quota should be measuring
  // for a post about four places.
  place: (cand.deck ? cand.deck.where : cand.trip?.where) || cand.place || null,
  // Which stock video a clip was built from, so the row can answer "have we
  // used this footage". It was read back by /clip long before anything wrote
  // it — see the note in store.recordPublished.
  //
  // Through store.clipPexelsId rather than off `clip.pexelsId` directly, so the
  // clips that predate that field — whose candidate id IS the Pexels id, three
  // of which are in staging right now — record what they were made from too. A
  // published row that says null is a row that cannot stop a repeat, and it is
  // a repeat of something real followers have already been shown.
  pexelsId: store.clipPexelsId(cand),
  // And all of them, because a cuts clip is built from four or five shots and
  // the singular field above can only hold the first. Recording one of five
  // would leave the other four looking unspent to the next batch.
  pexelsIds: store.clipPexelsIds(cand),
  // Which Israeli angle this deck was chosen for, so the next draw can exclude
  // it. Only decks carry one today; everything else records null.
  angle: cand.deck?.idea?.angle || null,
  // Which kind it was, because a carousel post carries a `deck` as well and the
  // deck list must not count it. See store.publishedDecks.
  kind: cand.kind || null,
  // The places a deck carried, so a later deck with the same ones under a new
  // cover is said to be what it is. See src/deck/echoes.js.
  places: cand.kind === 'deck' ? placeNames(cand.deck?.slides) : null,
  // So the row does not claim a post that has not been made. A draft reached
  // the inbox; whether it was ever posted happens in the app, where this
  // process cannot see it.
  tiktokDraft: Boolean(cand.tiktokDraft),
});

async function publishNext(item = null) {
  // `item` is a post already taken out of the queue — /post hands one in after
  // pulling it by position. Everything below is identical either way: a post
  // published out of turn is still the same post, with the same destinations,
  // the same guards and the same retry behaviour.
  const cand = item || store.dequeue();
  if (!cand) return false;

  const configured = publishTargets();

  // What this card was BUILT for, not what happens to be configured now.
  //
  // These are different lists and conflating them is what stopped TikTok ever
  // working. A card is editorially barred from TikTok (targets.js), so
  // candidate.js stamps it `['telegram','instagram']` and bot.js never asks
  // creator_info for it — leaving it, correctly, with no privacy level. Reading
  // the global list here then sent that same card to TikTok anyway, where it
  // died on `no privacy level was chosen at approval`. Every card did. The
  // approval message has always promised the opposite ("what you were shown is
  // what was true when you decided") and this is where that promise was kept.
  //
  // `allowedForKind` is applied as well as the stamp, so a candidate queued
  // before the per-kind rule existed is held to it too rather than being
  // grandfathered into a destination it can never satisfy.
  const allowed = allowedForKind(cand.kind);
  const intended = (cand.publishTargets?.length ? cand.publishTargets : configured).filter((t) =>
    allowed.includes(t)
  );

  // On a first attempt this is everything it was built for; on a retry it is
  // only what failed — still filtered, so a stale pendingTargets cannot
  // resurrect a destination the kind does not allow.
  const owed = (cand.pendingTargets?.length ? cand.pendingTargets : intended).filter(
    (t) => configured.includes(t) && allowed.includes(t)
  );

  // Not silent: a card that owed a destination its kind cannot accept is a
  // candidate built under an older rule, and the queue draining quietly is how
  // this went unnoticed for 45 published posts.
  const disallowed = (cand.pendingTargets?.length ? cand.pendingTargets : cand.publishTargets || [])
    .filter((t) => !allowed.includes(t));
  if (disallowed.length) {
    console.log(
      `publish: ${disallowed.join(', ')} dropped for this ${cand.kind || 'card'} - not a destination this kind publishes to`
    );
  }

  // Nothing to do, and two reasons for it that must not be treated alike.
  if (!owed.length) {
    // The kind has no destination configured AT ALL — TikTok not connected yet,
    // Instagram not set up. That is a fact about the install and a temporary
    // one, not a fact about this post, so the post waits for the destination to
    // arrive rather than being consumed by its absence.
    //
    // This became load-bearing the moment each kind got exactly one
    // destination. Before that, "no destination at all" needed two things to be
    // switched off at once and was genuinely an edge case; now an unconnected
    // TikTok means EVERY approved deck lands here, and the branch below would
    // record each one as published and drop it. Silently, at the drip interval,
    // one slideshow at a time.
    if (!targetsForKind(cand.kind).length) {
      // ...UNLESS EVERYTHING LEFT TO DO IS YOURS ANYWAY.
      //
      // A clip publishes to TikTok and is handed to you for Instagram. With
      // TikTok not connected the first half is genuinely waiting for setup, but
      // the second half is not waiting for anything: the mp4 is rendered, it is
      // hosted, and the only step left was always going to be you opening an
      // app. Holding it would mean the hand-off never fires on a box with no
      // TikTok, which is this box, so the feature would have shipped doing
      // nothing.
      //
      // Completed rather than held, and recorded with every destination false,
      // which is the honest row: this program published it nowhere. What the
      // record buys is that the footage is spent and the clip is not offered
      // again, both of which are true the moment you have the file.
      const manual = manualForKind(cand.kind);
      if (manual.length) {
        store.recordPublished(publishedFacts(cand));
        await notify.send(
          bot.telegram,
          staging,
          notify.published({
            headline: cand.headline,
            succeeded: [],
            failed: [],
            drafted: [],
            manual,
            manualUrl: clipPublicUrl(cand),
          })
        );
        const paste = notify.descriptionToPaste(cand);
        if (paste) await notify.send(bot.telegram, staging, paste);
        return true;
      }

      store.hold(cand, allowed, `no destination configured for a ${cand.kind || 'card'} yet`);
      console.log(`publish: holding ${cand.kind || 'card'} - ${allowed.join(', ')} not configured yet`);
      await notify.send(
        bot.telegram,
        staging,
        notify.publishWaitingForSetup(cand.headline, allowed, store.heldCount())
      );
      return false;
    }

    // Otherwise the destination really was reconfigured away while this sat in
    // the queue, and the kind still has somewhere to go in general. Recording it
    // stops it looping forever as a card that owes nothing.
    store.recordPublished(publishedFacts(cand));
    return false;
  }

  // A destination that has failed enough times running is not worth another
  // call per card: it fails, costs quota, and buries the one alert that matters
  // under a copy of itself. Cards that owe only degraded destinations are held.
  const live = owed.filter((t) => !store.isDegraded(t));
  const skipped = owed.filter((t) => store.isDegraded(t));

  // BEFORE anything goes out, not after. A guard that was stepped over during
  // the gather is only worth recording if the sentence arrives while the post
  // can still be stopped — the point of the override is that a repeat is
  // deliberate, and "deliberate" means you read it first.
  //
  // Sent on every attempt rather than once, because a card that was held for a
  // day and then retried publishes at a moment nobody is watching, and the one
  // notice it got scrolled past yesterday.
  // Two sources, and both matter. The candidate carries what was stepped over
  // when it was BUILT (a quota, the dedupe window); the ambient context carries
  // what is being stepped over to publish it RIGHT NOW (the drip interval, via
  // /next). A card built under an override and published on the timer has only
  // the first; one built normally and rushed out by hand has only the second.
  const overrides = [...new Set([...(cand.overrides || []), ...overrideNotes()])];
  if (overrides.length && live.length) {
    await notify.send(bot.telegram, staging, notify.overrideNotice(cand.headline, overrides));
  }

  const done = {};
  const failed = [];
  // Targets this particular card can never reach, as opposed to targets that
  // are having a bad day. See the catch below.
  const abandoned = [];
  // And a third kind: targets that are fine, and are simply not accepting
  // another post yet. A daily cap is neither a broken destination nor a broken
  // card, and treating it as either loses a post that would publish tomorrow.
  const limited = [];

  const publishers = {
    // A slideshow goes to the channel as an album whichever kind made it. Only
    // reached when CHANNEL_ID is set AND the kind's targets include telegram —
    // neither a deck nor a plan routes there today — so this is the branch that
    // keeps a future channel from receiving an itinerary as one cover image.
    telegram: () =>
      cand.kind === 'deck' || cand.kind === 'plan' || cand.kind === 'post'
        ? publishTelegramDeck(bot.telegram, CHANNEL_ID, cand)
        : publishTelegram(bot.telegram, CHANNEL_ID, cand),
    // A clip is a Reel through Zernio, anything else the Instagram API (the router).
    instagram: async () => {
      const res = await publishInstagramRouted(cand);
      // REMEMBERED HERE, AFTER THE PUBLISH SUCCEEDED, because this is the only
      // moment both halves exist: Instagram has just handed back the media id,
      // and the candidate that knows which page the post was about is still in
      // hand. A comment arriving in three days carries neither.
      //
      // Only for a post that HAS a page. A deck sourced from the map or from
      // Wikidata has no `siteSlug`, no row is written, and a comment on it is
      // ignored rather than answered with a link to somewhere it was not about.
      const slug = cand.deck?.siteSlug || null;
      if (res?.mediaId && slug) {
        store.noteIgPost(res.mediaId, {
          slug,
          destHe: cand.deck?.where || '',
          candidateId: cand.id,
        });
      }
      return res;
    },
    // Through the router: every TikTok post goes publicly through Zernio, a
    // slideshow as a carousel and a clip as a video, and only a Zernio failure
    // that is not a limit falls back to the inbox draft.
    tiktok: () => publishTikTokRouted(cand),
  };
  const errorText = {
    instagram: describeInstagramAny,
    tiktok: describeTikTokAny,
  };
  // Per destination, because only the destination's own client knows which of
  // its error codes mean "this card" rather than "this service".
  const cardLevel = {
    tiktok: isCardLevelTikTokAny,
    instagram: isCardLevelZernio,
  };
  // Same shape, different question: is this destination refusing everyone
  // right now, rather than refusing this card or being broken?
  const platformLimit = {
    tiktok: isPlatformLimitTikTokAny,
    // Graph throttles clear by themselves. Retried as failures they cost three
    // attempts each and then degrade Instagram, which is the wrong answer to a
    // busy afternoon.
    instagram: isPlatformLimitInstagramAny,
  };
  // And a fourth: is this destination refusing everything until somebody goes
  // and fixes the connection?
  // Not Instagram: its photos and its Reels leave by different doors, and a broken
  // Zernio connection standing the whole destination down would hold the photos too.
  const configProblem = {
    tiktok: isConfigProblemTikTokAny,
  };

  for (const target of live) {
    try {
      done[target] = await publishers[target]();
      store.noteTargetOk(target);
      // WHAT THIS POST WAS, RECORDED WITH THE ID THE PLATFORM JUST HANDED BACK.
      //
      // This is the only moment both halves exist. The platform has a media id and the
      // candidate still knows it was a `list` post in the `label` look at 3:4 - and a
      // week later, when the nightly job asks what that media did, neither is derivable
      // from the other. The whole of section 7's report groups by those fields, so a
      // post that publishes without this line is a post whose numbers can never be
      // attributed to a format.
      //
      // Wrapped, because a metrics failure must never look like a failed publish. The
      // post IS live at this point; throwing here would send it down the retry path and
      // publish it twice.
      try {
        // A TikTok post's own id first: the metrics join matches the account's video
        // list on it, and the publishId it used to record matches nothing there. A
        // Zernio post not resolved yet goes under Zernio's id until it is (metricsIdFor).
        const mediaId = metricsIdFor(done[target]);
        // CLIPS ARE RECORDED NOW TOO, and their absence was the gap that made the
        // owner's own comparison impossible to make from inside this program.
        //
        // The three kinds below were recorded because the weekly report groups by
        // post type, look and hook shape, all of which are slideshow fields. So
        // every video this account published went out with no metrics row, and the
        // numbers that started this change - a 6.1% like rate on a twelve second
        // reel against 0.5% on a slideshow - had to be read off the app by hand and
        // typed into a message. The format is now the first thing the row carries.
        if (mediaId && (cand.kind === 'post' || cand.kind === 'deck' || cand.kind === 'plan' || cand.kind === 'clip')) {
          noteMetricsPublished(cand.id, {
            platform: target,
            mediaId,
            shape: {
              kind: cand.kind,
              // WHICH FORMAT, as the rotation names it. One field that answers "was
              // this a gems reel or a slideshow" without the reader having to know
              // that a `clip` with `shape: postcard` is a video and a `post` with
              // `type: verdict` is not.
              format: cand.clip?.format || cand.clip?.shape || cand.deck?.type || cand.kind,
              type: cand.deck?.type || cand.clip?.shape || cand.kind,
              look: cand.deck?.look || cand.deck?.style || null,
              hook: cand.deck?.hook || null,
              // THE HOOK AS TEXT, AND ITS CATEGORY. `hook` above is the id of a
              // template, which is the right thing to group a slideshow by and says
              // nothing about a reel whose line was generated. The text is what the
              // owner actually compares, and the category is what a ranking can
              // group by. See src/hooks/gems.js.
              hookText: cand.clip?.format ? cand.hook || null : cand.deck?.titleHe || cand.hook || null,
              hookCategory: cand.clip?.hookCategory || null,
              // THE COVER TEST'S TWO DIMENSIONS, which /report covers groups by.
              coverHook: cand.deck?.coverHook || null,
              coverStyle: cand.deck?.coverStyle || null,
              // The trend format a slate post was built from, so src/trends/mix.js
              // can credit its numbers to the format. Null for everything else.
              trendFormat: cand.deck?.trendFormat || null,
              // THE VIDEO'S OWN LENGTH AND WHAT IT DID TO HOLD A VIEWER, recorded at
              // publish time because this is the only moment both halves exist. The
              // watch RATIO is the number the ranking turns on and it needs the
              // denominator; typed in a week later it is a number somebody has to
              // remember, and a format whose target length moved makes the memory
              // wrong. `openLoopId` and `counter` are here so the report can answer
              // the question this whole change asks: did the open loop hold anybody.
              seconds: cand.clip?.seconds ?? null,
              openLoopId: cand.clip?.openLoopId || null,
              orderBy: cand.clip?.orderBy || null,
              counter: cand.clip?.counter ? true : false,
              firstCutAt: cand.clip?.firstCutAt ?? null,
              frame: cand.deck?.frame || null,
              caption: cand.captionShape || null,
              where: cand.deck?.where || cand.place || null,
            },
          });
        }
      } catch (e) {
        console.error(`metrics: could not record ${cand.id} on ${target} - ${e.message}`);
      }
    } catch (e) {
      const detail = (errorText[target] || ((x) => x.message))(e);
      console.error(`publish: ${target} failed:`, detail);

      // Instagram can refuse a publish it has already carried out — see the note
      // on publishContainer(). When it does, the container id comes back on the
      // error, and it has to survive onto the queued card: it is the only thing
      // the retry can ask "is this already live?" with, and without it the retry
      // posts a second copy of a post that went out fine.
      if (target === 'instagram' && e?.creationId) cand.instagramCreationId = e.creationId;
      // Zernio's version of the same problem, for either destination it posts
      // to. A create call nobody could confirm either way leaves its
      // idempotency key on the card, and the retry sends it again: Zernio
      // returns the post if it was made rather than making a second one.
      if (e?.unconfirmed && e.idempotencyKey) cand.zernioKeys = { ...(cand.zernioKeys || {}), [target]: e.idempotencyKey };

      // A card this destination can NEVER accept is not an outage, and scoring
      // it as one does real damage.
      //
      // `step: 'config'` is the publisher saying the problem is the card: no
      // privacy level, an image URL that is not https, more than 35 images.
      // Retrying cannot change any of those, and three such cards in a row
      // degraded TikTok — after which perfectly good cards behind them were
      // skipped and held without ever being attempted. That is how six posts
      // staged before TikTok was connected took the whole destination down
      // with them.
      //
      // So the target is dropped for THIS card and for nothing else: the
      // destination keeps its health, the card publishes everywhere it can,
      // and it is reported rather than retried into a hold.
      //
      // Not only what WE refuse before calling out. TikTok decides some of
      // these at its end — an unaudited app asking for a public post is
      // refused at init, and the next card asking for a private one publishes
      // fine, so the destination is healthy and must not be marked otherwise.
      // "Not now" — checked BEFORE the card-level test, because a platform
      // limit arrives as step:'config' from our own preflight and would
      // otherwise be read as a card that can never publish. It can; it just
      // cannot publish yet. The destination keeps its health (nothing is wrong
      // with it), the card keeps its place, and nothing is abandoned.
      if (platformLimit[target]?.(e)) {
        limited.push({ target, message: detail });
        continue;
      }

      if (e?.step === 'config' || cardLevel[target]?.(e)) {
        abandoned.push({ target, message: detail });
        continue;
      }

      // The connection is wrong, and no number of attempts repairs it. Held
      // rather than abandoned — the same deck publishes perfectly once the
      // scope is granted — and the destination is stood down at once instead
      // of after three posts have each spent three calls proving the same
      // thing. `limited` is the right bucket: it means "not now, and not your
      // fault", which is exactly this.
      if (configProblem[target]?.(e)) {
        store.degrade(target, detail);
        limited.push({ target, message: detail });
        continue;
      }

      const health = store.noteTargetFailed(target, detail);
      failed.push({ target, message: detail });
      // The edge, not the state: one escalation per outage rather than one per
      // card. This is the alert that should have arrived on day one.
      if (health.justDegraded) {
        await notify.send(bot.telegram, staging, notify.targetDegraded(target, health, detail));
      }
    }
  }

  const succeeded = live.filter((t) => done[t]);

  // WHAT TIKTOK ACTUALLY GOT, from the publisher's own answer rather than the
  // candidate's flag. A slate post asks for a public post through Zernio and may
  // fall back to a draft; the row and the notice must say which happened, and the
  // daily cap counts only real posts.
  const tiktokWasDraft = done.tiktok ? Boolean(done.tiktok.draft) : Boolean(cand.tiktokDraft);

  if (succeeded.length) {
    store.recordPublished({
      ...publishedFacts({ ...cand, tiktokDraft: tiktokWasDraft }),
      telegram: Boolean(done.telegram),
      instagram: Boolean(done.instagram),
      tiktok: Boolean(done.tiktok),
    });
  }

  // Anything a publisher repaired on the way through — a privacy level the
  // account no longer offers, slides trimmed to TikTok's 35 — is reported
  // whether or not the post otherwise succeeded. A post that went out at a
  // different privacy level than the approval card promised is exactly the
  // thing that must not be discoverable only by looking at TikTok.
  const publisherNotes = [];
  for (const target of succeeded) {
    for (const note of done[target]?.notes || []) {
      publisherNotes.push(`   ${targetsHe([target])}: ${note}`);
    }
  }
  if (publisherNotes.length) {
    await notify.send(bot.telegram, staging, ['ℹ️ שינויים בפרסום', cand.headline, ...publisherNotes].join('\n'));
  }

  // Said once, whichever way the card ends up going — it is the only notice
  // that a destination was given up on, and it must not be lost inside a
  // "retrying" or "held" message about a different target.
  if (abandoned.length) {
    await notify.send(bot.telegram, staging, notify.targetAbandoned(cand.headline, abandoned));
  }

  // What this card still owes after this pass. Abandoned targets are NOT owed:
  // nothing about a later attempt would go differently.
  const stillOwed = [...skipped, ...failed.map((f) => f.target), ...limited.map((l) => l.target)];
  if (!stillOwed.length) {
    // A card whose only remaining target was abandoned has nothing to announce
    // as published — saying "📤 פורסם ל" with an empty list reads as a bug.
    if (succeeded.length) {
      // A deck handed to your inbox did not publish, and saying it did is the
      // one wrong thing to say here: you would read "posted" and not open the
      // app, which is the only place the last step can happen.
      // Which of the destinations took a draft rather than a post. Passed
      // through rather than decided here, so a deck that went to both is
      // reported honestly on each: Instagram published, TikTok is waiting.
      const drafted = tiktokWasDraft && succeeded.includes('tiktok') ? ['tiktok'] : [];
      // And where this post belongs that nothing here can put it. A clip's
      // Instagram half: the API has no draft state, so the copy is yours to
      // make and the message says so with the mp4's own URL on it rather than
      // listing TikTok alone and reading as finished. See targets.js.
      const manual = manualForKind(cand.kind);
      // A video in TikTok's inbox arrived WITHOUT its description: that endpoint
      // takes none (see initRequest in src/publish/tiktok.js), so the caption is
      // pasted in the app, where the sound is picked. This used to ride on the
      // Instagram hand-off's paste message, and it has to outlive it.
      const paste = manual.length > 0 || (cand.kind === 'clip' && drafted.includes('tiktok'));
      await notify.send(
        bot.telegram,
        staging,
        notify.published({
          headline: cand.headline,
          succeeded,
          failed: [],
          drafted,
          manual,
          manualUrl: manual.length ? clipPublicUrl(cand) : null,
          paste,
        })
      );

      // And then the description, alone, in a message of its own.
      //
      // Only when there is something to finish by hand. Telegram's copy takes a
      // whole message, so this one holds the caption and nothing else: a label
      // or an emoji in front of it is a character that has to be deleted in the
      // composer every time, and the time it is not deleted is a post that goes
      // out with a glyph in front of its first line.
      //
      // Second rather than first, because the line above is what says whether
      // anything needs doing at all, and it is the one that should be readable
      // at a glance in a chat full of them.
      if (paste) {
        const paste = notify.descriptionToPaste(cand);
        if (paste) await notify.send(bot.telegram, staging, paste);
      }
    }
    return true;
  }

  // A pass that only ran into a platform limit has not used an attempt. The
  // three-attempt ceiling exists to stop a card failing forever; a card waiting
  // on a daily quota is not failing, and spending its attempts on the wait
  // would drop it just as the quota came free.
  const onlyLimited = limited.length > 0 && failed.length === 0 && skipped.length === 0;
  const attempts = (cand.publishAttempts || 0) + (onlyLimited ? 0 : 1);
  const retryable = onlyLimited || (skipped.length === 0 && attempts < MAX_PUBLISH_ATTEMPTS);

  if (retryable) {
    store.enqueue({ ...cand, publishAttempts: attempts, pendingTargets: stillOwed });
    if (onlyLimited) {
      await notify.send(
        bot.telegram,
        staging,
        notify.platformLimited(cand.headline, limited, store.tiktokCapFreesAt(), succeeded)
      );
    } else {
      await notify.send(
        bot.telegram,
        staging,
        notify.publishRetrying(cand.headline, failed, attempts, MAX_PUBLISH_ATTEMPTS, succeeded)
      );
    }
  } else {
    // Held, not dropped. While a destination is blocked there is nothing useful
    // to retry against — but there will be, and the backlog should still exist
    // when it comes back. /retry replays it.
    store.hold(cand, stillOwed, failed[0]?.message || 'destination unavailable');
    await notify.send(
      bot.telegram,
      staging,
      notify.publishHeld(cand.headline, stillOwed, succeeded, store.heldCount())
    );
  }
  return succeeded.length > 0;
}

// ---------------------------------------------------------------------------
// The daily slate
// ---------------------------------------------------------------------------
//
// THE OWNER'S ONE TAP A DAY. Each morning the day's slideshows are built at once,
// given times (src/slate/plan.js), and sent as one Telegram digest with ✅ אשר הכל
// and a skip per post. Nothing goes out until that tap (or autoApprove in
// post-config.json, off by default). Approved posts then publish at their times
// through publishNext, the same path every post takes, so caps, failures, holds,
// notices and the metrics row are all the existing ones.
//
// The decisions live in src/slate/ as pure functions; this is the wiring: the
// store, Telegram, the builder and the clock. Approve and skip are single
// functions that Telegram and the admin site both call.

/**
 * The leftovers of the per-post approvals, moved into the digest or cancelled, once.
 *
 * data/old-flow.json names each one (src/slate/leftovers.js); this is the half that
 * touches the store, the inbox and the old cards, and it runs at boot because only
 * this process may write the store. Each Telegram card it ends is closed in place,
 * saying where its post went, and the owner gets one message listing all of them.
 */
async function applyLeftovers() {
  if (!postConfig().slate.on) return;
  let plan;
  try {
    plan = readLeftoversPlan();
  } catch (e) {
    console.error(`leftovers: ${e.message}`);
    await notify.send(bot.telegram, staging, `⚠️ data/old-flow.json לא נקרא: ${e.message}`).catch(() => {});
    return;
  }
  if (!plan) return;

  const { moves, cancels } = planLeftovers({ staged: store.stagingItems(), queued: store.queuedItems(), proposals: store.proposalItems() }, plan);
  const take = (x) => {
    if (x.from === 'staging') return store.takeStaging(x.key);
    if (x.from === 'queue') return store.takeQueuedById(x.cand.id);
    return store.clearProposal(x.key);
  };
  const moved = [];
  const cancelled = [];
  for (const m of moves) {
    try {
      addToInbox({ cand: m.cand, platforms: m.platforms, notBefore: m.notBefore, note: m.note });
    } catch (e) {
      // A post the inbox refuses (a video without licensed sound, a slide gone) is
      // cancelled with the inbox's reason rather than left where it was.
      cancels.push({ ...m, why: e.message.replace(/^slate inbox: /, '') });
      continue;
    }
    take(m);
    if (m.from === 'staging') await closeCardElsewhere(m.cand, '📥 עבר לתוכנית היומית');
    moved.push(m);
  }
  for (const c of cancels) {
    take(c);
    if (c.from === 'staging') await closeCardElsewhere(c.cand, `🗑 בוטל: ${c.why}`);
    cancelled.push(c);
  }

  const seen = new Set([...moved, ...cancelled].map((x) => x.cand?.id));
  const gone = [...(plan.move || []), ...(plan.cancel || [])].map((x) => x.id).filter((id) => !seen.has(id));
  const row = (x) => ({ id: x.cand?.id, from: x.from, headline: x.cand?.headline || null, platforms: x.platforms, notBefore: x.notBefore, why: x.why });
  markLeftoversApplied({ at: new Date().toISOString(), moved: moved.map(row), cancelled: cancelled.map(row), gone });
  console.log(`leftovers: ${moved.length} moved to the digest, ${cancelled.length} cancelled, ${gone.length} already gone`);
  await notify.send(bot.telegram, staging, leftoversReport({ moved, cancelled, gone })).catch(() => {});
}

let slateBuilding = false;
let slatePublishing = false;

/** Today's slate for the admin page: the items without the full candidates. */
function slateView(date = israelDate()) {
  const slate = store.getSlate(date);
  if (!slate) return null;
  const { digest, ...rest } = slate;
  return {
    ...rest,
    items: slate.items.map(({ cand, ...it }) => ({
      ...it,
      headline: cand?.headline || '',
      where: cand?.deck?.where || '',
      type: cand?.deck?.type || '',
      slides: cand?.deck?.urls?.tiktok?.length || 0,
    })),
  };
}

/** Approve a day's slate. One implementation for Telegram and the admin site. */
function approveSlate(date, { by = 'telegram' } = {}) {
  const slate = store.getSlate(date);
  if (!slate) return { ok: false, said: 'אין תוכנית לתאריך הזה' };
  if (slate.approved) return { ok: false, said: 'התוכנית כבר מאושרת', slate };
  approveAllSlate(slate, { by });
  store.putSlate(slate);
  // The TikTok drafts go now, not at the next minute's tick.
  runSlate().catch((e) => console.error('slate error:', e.message));
  return { ok: true, said: `אושרו ${slate.items.filter((i) => !i.skipped).length} פוסטים`, slate };
}

/** Skip one post of a day's slate, before or after the approval. */
function skipInSlate(date, n, { by = 'telegram' } = {}) {
  const slate = store.getSlate(date);
  if (!slate) return { ok: false, said: 'אין תוכנית לתאריך הזה' };
  const res = skipSlateItem(slate, n);
  if (res.ok) {
    slate.skippedBy = { ...(slate.skippedBy || {}), [n]: by };
    store.putSlate(slate);
  }
  return { ...res, slate };
}

async function sendSlateDigest(slate) {
  const { media, text, keyboard } = digestMessage(slate);
  if (media.length >= 2) await bot.telegram.sendMediaGroup(staging, media).catch((e) => console.error('slate album:', e.message));
  else if (media.length === 1) {
    const [m] = media;
    const send = m.type === 'video' ? bot.telegram.sendVideo.bind(bot.telegram) : bot.telegram.sendPhoto.bind(bot.telegram);
    // One video a day is the whole slate since 24 Nov 2026, so this preview is how
    // the owner sees what goes out before the skip button stops mattering. When
    // Telegram cannot fetch the URL (WEBPAGE_CURL_FAILED has happened), the file on
    // this box goes up instead, and a failure of both is logged, not swallowed.
    const file = m.type === 'video' ? slate.items.find((it) => it.cand?.kind === 'clip')?.cand.clip?.file : null;
    await send(staging, m.media, { caption: m.caption }).catch(async (e) => {
      if (file && existsSync(file)) await send(staging, { source: file }, { caption: m.caption }).catch((e2) => console.error('slate preview:', e2.message));
      else console.error('slate preview:', e.message);
    });
  }
  const msg = await bot.telegram.sendMessage(staging, text, keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {});
  slate.digest = { chatId: staging, messageId: msg.message_id };
  store.putSlate(slate);
}

/** Redraw the digest after a tap or a publish, so the message is always the truth. */
async function refreshSlateDigest(slate) {
  if (!slate?.digest) return;
  const { text, keyboard } = digestMessage(slate);
  await bot.telegram
    .editMessageText(slate.digest.chatId, slate.digest.messageId, undefined, text, { reply_markup: { inline_keyboard: keyboard } })
    .catch(() => {});
}

/**
 * Which clip formats can be built today with sound, and why not when none can.
 *
 * The owner's rule (12 Oct 2026): a video goes out only with a voiceover or an
 * embedded track licensed for commercial use. The guide speaks, so it needs a
 * voice (src/video/speech.js); every other format needs a declared track
 * (assets/audio/tracks.json). Asked BEFORE building, because a reel is a footage
 * search, a vision call and an encode, and one that cannot be posted is all cost.
 */
async function videoFormatsWithSound() {
  const clipFormats = postConfig().formats.mix.filter((f) => f.kind === 'clip' && f.weight > 0).map((f) => f.id);
  const ok = [];
  let why = null;
  for (const id of clipFormats) {
    const blocked = await videoSoundBlocked(id);
    if (blocked) why = why || blocked;
    else ok.push(id);
  }
  return { ok, why };
}

/**
 * Why a video of this format cannot carry sound today, or null when it can.
 *
 * The guide speaks, so it needs a voice (src/video/speech.js); every other format
 * needs a declared track (assets/audio/tracks.json). Also asked by the commands that
 * build one video, so /gems does not spend a build on a reel that cannot be posted.
 */
async function videoSoundBlocked(id) {
  if (id === 'guide') {
    const { speechReady } = await import('./src/video/speech.js');
    const voice = speechReady();
    return voice.ok ? null : `למדריך אין קול (${voice.why}), וסרטון בלי סאונד לא מתפרסם`;
  }
  try {
    if (declaredTracks().length) return null;
  } catch (e) {
    return `assets/audio/tracks.json: ${e.message}`;
  }
  return 'אין שיר ברישיון לשימוש מסחרי ב-assets/audio/tracks.json, וסרטון בלי סאונד לא מתפרסם';
}

/** For a video command: a reply when the slate is on and the format cannot carry sound. */
async function videoCommandBlocked(ctx, id) {
  if (!postConfig().slate.on) return false;
  const why = await videoSoundBlocked(id);
  if (!why) return false;
  await ctx.reply(`⛔ לא נבנה: ${why}`);
  return true;
}

/**
 * `count` videos for the slate, built and checked. Returns { videos, warnings }.
 *
 * The format is the rotation's weighted draw over the clip formats that can
 * carry sound today, and each one built is checked twice: the candidate names a
 * voice or a declared commercial track (soundOf), and the file has an audio
 * stream in it (audioStreamIn). Either missing and the video is dropped.
 */
async function slateVideos(count) {
  if (!count) return { videos: [], warnings: [] };
  const usable = await videoFormatsWithSound();
  if (!usable.ok.length) return { videos: [], warnings: [`🔇 אין היום סרטון: ${usable.why}`] };
  const { audioStreamIn } = await import('./src/video/overlay.js');
  const unusable = postConfig().formats.mix.filter((f) => !usable.ok.includes(f.id)).map((f) => f.id);
  const { videos, failures } = await buildSlateVideos({
    count,
    pick: (tried) => {
      const f = pickFormat({ exclude: [...unusable, ...benchedFormats(), ...tried] });
      if (f) store.noteFormat(f.id);
      return f?.id || null;
    },
    buildOne: (id) => forKind('clip', () => makeVideo(id)),
    check: async (cand) => {
      const sound = soundOf(cand);
      if (!sound.ok) return sound;
      if (!(await audioStreamIn(cand.clip.file))) return { ok: false, why: 'בקובץ עצמו אין ערוץ שמע' };
      return { ok: true };
    },
    onProgress: (t) => console.log(t),
  });
  return { videos, warnings: failures };
}

/** Build, plan and send one day's slate. */
async function buildSlateFor(date) {
  const cfg = postConfig().slate;
  const slates = store.allSlates();
  const slots = slotsFor(date, cfg, { rampTiktok: rampFor(cfg, slates, date), notBefore: Date.now() });
  // The clips' own slots (slate.videos), on the same clock and the same rules.
  const videoSlots = slotsFor(date, cfg.videos, { notBefore: Date.now(), label: 'סרטון ' });
  if (!slots.tiktok.length && !videoSlots.tiktok.length) {
    const empty = newSlate({ date, items: [], dropped: [...slots.dropped, ...videoSlots.dropped], warnings: ['אין היום שעות פרסום פנויות'] });
    store.putSlate(empty);
    await sendSlateDigest(empty);
    return empty;
  }

  // Posts waiting in data/slate-inbox/ take the day's earliest slots on their
  // platforms, and the slate builds its own posts for the slots left (src/slate/inbox.js).
  const inbox = readInbox();
  const fromInbox = placeInbox(inbox.entries, slots, { date, videoSlots });
  const lastInboxIg = fromInbox.items.filter((it) => it.instagramAt).at(-1);

  const { buildPost } = await import('./src/posts/index.js');
  const { pickDestination } = await import('./src/plan/write.js');
  const { nextShape, destinationsFor } = await import('./src/posts/types.js');
  const rows = JSON.parse(readFileSync(new URL('./destinations.json', import.meta.url), 'utf8')).destinations;
  const published = store.recentPublished();

  // With the trend watcher on, each slot's format comes from src/trends/mix.js:
  // 70% proven (our own types, weighted by their numbers), 30% new formats on
  // trial. Off, the ordinary rotation picks the type, as it always has.
  const tcfg = postConfig().trends;
  const trends = tcfg.on ? trendsStore() : null;
  if (trends) {
    ensureOwnFormats(trends.data, postConfig().posts.types, { seedTrials: tcfg.seedTrials });
    trends.save();
  }
  const pickType = trends
    ? formatPicker(trends.data, { provenShare: tcfg.provenShare, recent: recentFormatPicks(slates, date), fallback: () => nextShape().type })
    : () => nextShape().type;

  const { decks, failures } = await buildSlateDecks({
    count: fromInbox.slots.tiktok.length,
    pickType,
    pickDest: (type, avoid) => pickDestination(avoid, { from: destinationsFor(type, rows) }),
    buildOne: (dest, type, format) =>
      buildPost({
        dest,
        type,
        // A trend format's own opening shape; an own type's format keeps the
        // type's hook pool. Either way the metrics row learns which format it was.
        hookOverride: format?.hook || null,
        trendFormat: format?.formatId?.startsWith('trend:') ? format.formatId : null,
        alternatives: rows.filter((r) => r.country === dest.country && r.id !== dest.id && r.siteSlug).slice(0, 4),
        defaultHe: dest.he,
        regionHe: dest.country,
        targets: targetsForKind('post'),
        onProgress: (text) => console.log(`slate post: ${text}`),
      }).then((r) => r.cand),
    recentPlaces: [
      ...recentPlacesFor(published, slates, date, cfg.destinationRepeatDays, store.recentSuggested()),
      ...fromInbox.items.map((it) => it.cand.deck?.where).filter(Boolean),
    ],
    recentOpenings: recentOpeningsFor(published, slates, date, cfg.openingRepeatDays),
    onProgress: (t) => console.log(t),
  });

  const last = lastTemplates(slates, date);
  const { items, warnings } = assignSlate(
    decks.map((d) => ({ template: d.template })),
    fromInbox.slots,
    { gapMs: cfg.sameDeckGapMinutes * 60_000, last: lastInboxIg ? { ...last, instagram: lastInboxIg.template } : last }
  );

  // THE DAY'S VIDEOS, for the video slots the inbox left. See slateVideos.
  const vids = await slateVideos(fromInbox.videoSlots.tiktok.length);
  const placedVideos = assignSlate(
    vids.videos.map((v) => ({ template: v.template })),
    fromInbox.videoSlots,
    { gapMs: cfg.sameDeckGapMinutes * 60_000 }
  );

  const slate = newSlate({
    date,
    items: [
      ...fromInbox.items,
      ...items.map((it) => {
        const d = decks[it.deck];
        return {
          key: d.cand.id,
          cand: d.cand,
          template: d.template,
          formatId: d.formatId,
          formatKind: d.formatKind,
          tiktokAt: it.tiktokAt,
          instagramAt: it.instagramAt,
        };
      }),
      ...placedVideos.items.map((it) => {
        const v = vids.videos[it.deck];
        return { key: v.cand.id, cand: v.cand, template: v.template, formatId: v.formatId, tiktokAt: it.tiktokAt, instagramAt: it.instagramAt };
      }),
    ],
    autoApprove: cfg.autoApprove,
    warnings: [...inbox.warnings, ...warnings, ...failures, ...vids.warnings, ...placedVideos.warnings],
    dropped: [...slots.dropped, ...videoSlots.dropped],
  });
  store.putSlate(slate);
  fromInbox.files.forEach(markInboxUsed);
  await sendSlateDigest(slate);
  return slate;
}

/**
 * A post published through Zernio is recorded under Zernio's id until the
 * platform resolves its own (TikTok's public URL, Instagram's media id). Swap the
 * platform's id in when it exists, so the metrics join can match it. A private
 * TikTok post has no URL until it is public.
 *
 * And a post Zernio was still processing when the publish gave up waiting (see
 * createAndWait in src/publish/zernio.js) is checked here: if it failed after all,
 * the owner is told once, because nothing else will retry it.
 */
/**
 * The cover test's stop rule, said once when the 14 days are up (coverStopRule in
 * src/metrics/report.js): passed, failed, or "no TikTok numbers to judge by", because
 * the owner asked to be told either way. Only in the week after the window closes, so
 * a forgotten config does not keep announcing a test from months ago.
 */
async function tellCoverStopRule(now = Date.now()) {
  const cfg = postConfig().posts.cover;
  if (!cfg.on || !cfg.startedAt) return;
  const key = `cover-stop:${cfg.startedAt}`;
  const end = Date.parse(`${cfg.startedAt}T00:00:00+03:00`) + cfg.testDays * 86_400_000;
  if (now < end || now > end + 7 * 86_400_000 || store.hasSeen(key)) return;
  const rule = coverStopRule({ now });
  if (!rule.due) return;
  await notify.send(bot.telegram, staging, rule.text);
  store.markSeen(key);
}

async function resolveZernioPosts() {
  if (!zernioConfigured()) return 0;
  const { metricsStore } = await import('./src/metrics/index.js');
  let n = 0;
  const week = Date.now() - 7 * 86_400_000;
  for (const row of metricsStore.allRows()) {
    if (Date.parse(row.at || 0) < week) continue;
    for (const platform of ['tiktok', 'instagram']) {
      const id = row.media?.[platform];
      if (!/^[0-9a-f]{24}$/.test(String(id || '')) || row.shape?.[`zernioFailed_${platform}`]) continue;
      try {
        const part = zernioPart(await getZernioPost(id), platform);
        if (part.postId) {
          const url = platform === 'tiktok' ? { tiktokUrl: part.url } : { instagramUrl: part.url };
          metricsStore.notePublished(row.id, { platform, mediaId: part.postId, shape: { zernioId: id, ...url } });
          n++;
        } else if (['failed', 'cancelled'].includes(part.status)) {
          metricsStore.notePublished(row.id, { platform, mediaId: id, shape: { [`zernioFailed_${platform}`]: part.error || part.status } });
          await notify
            .send(bot.telegram, staging, `🔴 ${TARGET_HE[platform]}: הפוסט שנשלח דרך Zernio נכשל אחרי שנשלח (${id}): ${part.error || part.status}`)
            .catch(() => {});
        }
      } catch (e) {
        console.error(`zernio resolve ${id}: ${e.message}`);
      }
    }
  }
  return n;
}

let lastZernioResolve = 0;

/** One half of one slate post, with its outcome written back to the slate. */
async function publishSlateItem(date, { item, platform }) {
  const slate = store.getSlate(date);
  try {
    markSlateOutcome(slate, item.n, platform, { status: 'publishing', startedAt: new Date().toISOString() });
    store.putSlate(slate);
    const ok = await publishNext({ ...item.cand, pendingTargets: [platform] });
    const after = store.getSlate(date);
    markSlateOutcome(after, item.n, platform, { status: ok ? 'published' : 'failed', at: new Date().toISOString() });
    store.putSlate(after);
    await refreshSlateDigest(after);
  } catch (e) {
    console.error(`slate publish ${item.n}/${platform}:`, e.message);
    const after = store.getSlate(date);
    markSlateOutcome(after, item.n, platform, { status: 'failed', error: e.message });
    store.putSlate(after);
  }
}

/** The slate's minute: expire, build at digest time, publish what is due, resolve URLs. */
async function runSlate(now = Date.now()) {
  const cfg = postConfig().slate;
  // Paused returns before the expiry pass too: an unapproved slate left from
  // before the pause stays as it was, and nothing in it can come due.
  if (!cfg.on || cfg.paused) return;
  const date = israelDate(now);

  for (const s of store.allSlates()) {
    if (s.date < date && s.items.some((it) => ['planned', 'approved'].includes(it.tiktok.status) || ['planned', 'approved'].includes(it.instagram.status))) {
      store.putSlate(expireSlate(s, now));
    }
  }

  const slate = store.getSlate(date);
  if (!slate) {
    if (!slateBuilding && now >= digestTimeFor(date, cfg).getTime()) {
      slateBuilding = true;
      try {
        await buildSlateFor(date);
      } catch (e) {
        console.error('slate build failed:', e.message);
        await notify.send(bot.telegram, staging, `🔴 בניית התוכנית היומית נכשלה: ${e.message}`).catch(() => {});
      } finally {
        slateBuilding = false;
      }
    }
    return;
  }

  // TikTok drafts go out one after another in the same pass, right after the
  // approval; a public post is one per minute, and ends the pass.
  if (!slatePublishing) {
    slatePublishing = true;
    try {
      for (let i = 0; i < 20; i++) {
        const [due] = slateDue(store.getSlate(date), Date.now());
        if (!due) break;
        await publishSlateItem(date, due);
        if (!due.draft) break;
      }
    } finally {
      slatePublishing = false;
    }
  }

  if (now - lastZernioResolve > 15 * 60_000) {
    lastZernioResolve = now;
    resolveZernioPosts().catch((e) => console.error('zernio resolve:', e.message));
  }
}

// ---------------------------------------------------------------------------
// The trend watcher (src/trends/): on its days it looks for formats that work;
// after each metrics pass it scores our own posts by format, 72 hours on.
//
// ONE OBJECT FOR THE WHOLE PROCESS. The watcher holds the store for minutes while
// it reads thumbnails, and the slate and the scoring write to it meanwhile; three
// separate copies would each save over the others. They share this one.

let trendsHandle = null;
const trendsStore = () => (trendsHandle ??= openTrends());
let trendsRunning = false;

async function runTrends(now = Date.now()) {
  const cfg = postConfig().trends;
  if (!cfg.on || trendsRunning) return;
  const t = trendsStore();
  if (!watcherDue(cfg, { now, lastRunAt: t.data.runs?.at(-1)?.at || null })) return;
  trendsRunning = true;
  try {
    ensureOwnFormats(t.data, postConfig().posts.types, { seedTrials: postConfig().trends.seedTrials });
    const run = await runWatcher(cfg, { trends: t.data, now, onProgress: (x) => console.log(x) });
    t.save();
    await notify.send(bot.telegram, staging, describeRun(run, t.data)).catch(() => {});
  } catch (e) {
    // Logged as a run, so a failure waits for the next watcher day rather than
    // retrying every minute.
    console.error('trends run failed:', e.message);
    t.data.runs = [...(t.data.runs || []), { at: new Date(now).toISOString(), error: e.message }].slice(-30);
    t.save();
  } finally {
    trendsRunning = false;
  }
}

/** Score posts 72 hours old by format, drop and promote, and say what changed. */
function scoreTrends() {
  const cfg = postConfig().trends;
  if (!cfg.on) return;
  const t = trendsStore();
  ensureOwnFormats(t.data, postConfig().posts.types, { seedTrials: postConfig().trends.seedTrials });
  const n = creditFormats(t.data, metricsRows(), { minAgeHours: cfg.scoreAfterHours });
  const changes = judgeFormats(t.data, { dropAfter: cfg.dropAfter, minPosts: cfg.minPosts, windowDays: cfg.windowDays, lossBelow: cfg.lossBelow, restDays: cfg.restDays });
  const started = promoteCardsToTrials(t.data, cfg);
  t.save();
  if (n) console.log(`trends: ${n} results credited`);
  const lines = [
    ...changes.map((c) => `${{ dropped: '🗑 ירד', promoted: '✅ הוכח', returned: '↩️ חזר' }[c.change]}: ${c.id} · ${c.why}`),
    ...started.map((id) => `🧪 נכנס לניסיון: ${id}`),
  ];
  if (lines.length) notify.send(bot.telegram, staging, ['📈 פורמטים', ...lines].join('\n')).catch(() => {});
}

bot.action(/^sa:(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
  const res = approveSlate(ctx.match[1], { by: 'telegram' });
  await ctx.answerCbQuery(res.said);
  if (res.slate) await refreshSlateDigest(res.slate);
});

bot.action(/^ss:(\d{4}-\d{2}-\d{2}):(\d+)$/, async (ctx) => {
  const res = skipInSlate(ctx.match[1], Number(ctx.match[2]), { by: 'telegram' });
  await ctx.answerCbQuery(res.said);
  if (res.slate) await refreshSlateDigest(res.slate);
});

// ---------------------------------------------------------------------------
// Gather runs
// ---------------------------------------------------------------------------

let running = false;
let lastRunAt = null;
let lastRunDay = null;
// Epoch 0, so the first tick after a start gathers immediately rather than
// waiting out a full interval.
let lastGatherAt = 0;
let quietAlertSent = false;
// The fallback anchor for the quiet alarm. An install that has never staged or
// published anything has no timestamp to measure from, and "no timestamp" must
// not read as "not quiet" — that is the state a brand new silence starts in.
const bootedAt = Date.now();

// Rolling record of what the filters rejected, so /why and the digest can show
// the actual items rather than a count.
let rejectLog = [];
let rejectQueue = [];
const REJECT_LOG_MAX = 300;
let activity = [];

function logReject(entry) {
  if (!entry) return;
  const row = { ts: Date.now(), ...entry };
  rejectLog.push(row);
  if (rejectLog.length > REJECT_LOG_MAX) rejectLog.shift();
  if (REJECT_NOTIFY === 'each') {
    notify.send(bot.telegram, staging, notify.rejectSingle(row)).catch(() => {});
  } else if (REJECT_NOTIFY === 'digest') {
    rejectQueue.push(row);
  }
}

// The Instagram Login path issues 60-day tokens. Nothing about their expiry is
// visible until publishing simply starts failing, so this runs on boot and once
// a day; refreshToken() itself decides whether it is actually due.
async function maybeRefreshIgToken() {
  if (!instagramConfigured() || authMode() === 'facebook') return;
  try {
    const r = await refreshToken();
    // Routine housekeeping working is not news. It notified on every successful
    // refresh, which is a message that says "nothing needs you" — and TikTok's
    // identical refresh has always been log-only, so the two destinations were
    // reporting the same event at different volumes.
    if (r.refreshed) console.log(`   instagram: token refreshed, ${Math.round(r.daysLeft)} days left`);
  } catch (e) {
    // The failure still notifies. Left alone, publishing stops in 60 days.
    console.error('instagram: token refresh failed:', e.message);
    await notify.send(
      bot.telegram,
      staging,
      notify.withDetail('🔴 חידוש טוקן אינסטגרם נכשל\nאם לא יחודש, הפרסום יפסיק לעבוד. הרץ npm run ig-token.', e)
    );
  }
}

// TikTok's access token lives about a day, so this is not the same kind of
// housekeeping as Instagram's 60-day one: a bot that only refreshed on a daily
// timer would spend part of every day holding a dead token. The publish path
// refreshes too (see liveToken) — this is the belt to that's braces, and the
// place a failure gets reported while there is still time to act on it.
async function maybeRefreshTikTokToken() {
  if (!tiktokConfigured()) return;
  try {
    const r = await refreshTikTokToken();
    if (r.refreshed) console.log(`   tiktok: token refreshed, ${Math.round(r.hoursLeft)}h left`);
  } catch (e) {
    console.error('tiktok: token refresh failed:', e.message);
    await notify.send(
      bot.telegram,
      staging,
      `🔴 חידוש טוקן טיקטוק נכשל: ${describeTikTokError(e)}
אם לא יחודש, הפרסום לטיקטוק יפסיק לעבוד. הרץ npm run tiktok-token.`
    );
  }

  // The refresh token is the one that cannot be renewed from here. A year is
  // long enough to forget it exists entirely, which is why it is worth saying
  // out loud before it lapses rather than after.
  const days = tiktokRefreshDaysLeft();
  if (days != null && days <= 14) {
    await notify.send(
      bot.telegram,
      staging,
      `🔑 טוקן הרענון של טיקטוק פג בעוד ${days} ימים - הרץ npm run tiktok-token כדי לחדש`
    );
  }
}

/**
 * Ask Instagram whether it is actually reachable, at boot.
 *
 * A read-only quota call, which hits the same Graph endpoint publishing does and
 * fails the same way. Without it the first news of an app-level block arrives at
 * the first publish attempt — which, on a drip of one post every four hours, can
 * be most of a day after the bot came up believing it was fine.
 */
async function probeInstagram() {
  if (!instagramConfigured()) return;
  try {
    await remainingQuota();
    console.log('   instagram: reachable');
  } catch (e) {
    const detail = describeError(e);
    console.error('instagram: unreachable:', detail);
    await notify.send(bot.telegram, staging, notify.targetUnreachableAtBoot('instagram', detail));
  }
}

const doRun = billed('card', doRunJob);
async function doRunJob({ announce = true, target } = {}) {
  if (running) return null;
  running = true;
  try {
    const summary = await runOnce({
      ...(target ? { target } : {}),
      onStaged: async (cand) => {
        await stage(cand);
        // Counted here rather than from the summary, so a card that reached
        // Telegram is what counts against the day — not one that was built and
        // then failed to send.
        store.noteStaged(localDay(new Date()));
        activity.push({ ts: Date.now(), type: 'staged' });
      },
      onRejected: async (r) => {
        logReject(r);
        activity.push({ ts: Date.now(), type: 'rejected', reason: r.reason });
      },
    });
    lastRunAt = Date.now();
    activity.push({ ts: lastRunAt, type: 'run', gathered: summary.gathered });
    // ONLY WHEN SOMETHING HAPPENED OR SOMETHING NEEDS YOU.
    //
    // This fired on every gather, four times a day, and most of them say "40 found, 12
    // ranked, 0 for approval" - which is a correct run with nothing in it. The items it
    // DOES find arrive as their own approval cards, so a report that staged nothing is
    // a notification whose entire content is that there is nothing to do.
    //
    // A run that errored, exhausted its budget or actually staged something still
    // reports, because each of those changes what you would do next.
    const worthSaying =
      summary.staged > 0 || summary.budgetExhausted || (summary.sourceErrors || []).length > 0;
    if (announce && worthSaying) await notify.send(bot.telegram, staging, notify.runReport(summary));
    return summary;
  } finally {
    running = false;
  }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/**
 * A gather the owner asked for.
 *
 * `/run` is the daily target; `/run 7` is however many you say, and everything
 * in the way of getting there gives way — the topic quotas, the dedupe window,
 * the daily cap itself. Each bypass is collected as it happens and travels on
 * the candidate to the approval card and to Telegram before the post goes out.
 *
 * The bot is not deciding whether the owner may do this. It is making sure the
 * owner knows they did.
 */
bot.command('run', async (ctx) => {
  if (running) return ctx.reply('⏳ כבר רץ סבב איסוף');

  const asked = Number((ctx.message?.text || '').trim().split(/\s+/)[1]);
  const target = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 25) : null;

  await ctx.reply(
    target
      ? `⏳ מריץ סבב - עד ${target} פריטים (עוקף את המכסה היומית ${dailyTarget()})`
      : `⏳ מריץ סבב - עד ${dailyTarget()} פריטים`
  );

  detach(
    'סבב איסוף',
    () => runOverridden('/run', () => doRun(target ? { target } : {})),
    ctx.chat.id
  );
});

// Re-run the same sources from scratch.
//
// /run alone will not do this: every item the previous run touched is marked
// seen, so a change to the layout or the copy rules stays invisible until
// tomorrow's news arrives. This forgets the claims first, which is what you
// want while iterating on how the cards look — and nothing else, so the
// Instagram token and the published log both survive.
bot.command('redo', async (ctx) => {
  if (running) return ctx.reply('⏳ כבר רץ סבב איסוף');
  const cleared = store.clearStaging();
  const forgotten = store.forgetAllSeen();
  await ctx.reply(
    `🔄 שכחתי ${forgotten} פריטים שכבר נראו${cleared ? ` וניקיתי ${cleared} ממתינים` : ''} - מריץ מחדש` +
      `\n(${store.publishedCount()} פוסטים שכבר פורסמו לא יחזרו)`
  );
  detach('סבב איסוף', () => runOverridden('/redo', () => doRun()), ctx.chat.id);
});

// Both queues, because both are waiting on the same thing — a tap from you.
// Counting only the built ones would report "0 pending" at the exact moment
// three proposed decks were sitting unanswered.
bot.command('pending', (ctx) => {
  const rows = store.stagingItems();
  if (!rows.length && !store.proposalSize()) return ctx.reply('✅ אין ממתינים');

  // Listed, not counted. The count and the number of cards in the chat can
  // disagree — a send that failed leaves a staged post with nothing to tap —
  // and a count is the one shape that cannot show you which.
  const lines = rows.map(({ cand }, i) => `${i + 1}. ${kindIcon(cand.kind)} ${cand.headline}`);
  ctx.reply(
    [
      `⏳ ${rows.length} ממתינים לאישור:`,
      ...lines,
      store.proposalSize() ? `💡 ${store.proposalSize()} הצעות ממתינות לבנייה` : null,
      rows.length ? 'אם אין כרטיס בצ׳אט: /resend' : null,
    ]
      .filter(Boolean)
      .join('\n')
  );
});

/**
 * `/reel <n>`: the same staged slideshow, as one vertical video.
 *
 * ON A POST THAT IS ALREADY BUILT, which is the whole appeal: the slides are drawn,
 * measured and sitting on disk, so this costs one ffmpeg pass and no API calls. It
 * answers a question nobody can answer by arguing, which is whether this account's
 * slideshows do better when the app is handed an mp4.
 *
 * It does NOT replace the carousel and it does not change what will publish. The file
 * is produced and its path is reported, for the owner to post by hand alongside or
 * instead. See the note at the top of src/video/slideReel.js for why it is not simply
 * switched on, and posts.video in post-config.json for how to.
 */
bot.command('reel', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/reel(@\S+)?\s*/, '').trim();
  const rows = store.stagingItems();
  const n = Number(arg.match(/\d+/)?.[0]);

  const reelable = rows
    .map(({ cand }, i) => ({ cand, i }))
    .filter(({ cand }) => (cand?.deck?.tiktok || []).some((s) => s?.file));

  if (!reelable.length) return ctx.reply('אין פוסט ממתין עם שקופיות שאפשר לקודד לסרטון.');
  if (!Number.isInteger(n) || n < 1 || n > rows.length) {
    return ctx.reply(
      [
        'שימוש: /reel <מספר מתוך /pending>',
        '',
        ...reelable.map(({ cand, i }) => `${i + 1}. ${cand.deck.tiktok.length} שקופיות · ${cand.headline}`),
      ].join(NL)
    );
  }

  const cand = rows[n - 1]?.cand;
  const files = (cand?.deck?.tiktok || []).map((s) => s.file).filter(Boolean);
  if (!files.length) return ctx.reply(`לפוסט ${n} אין שקופיות מקודדות על הדיסק.`);

  await ctx.reply(`⏳ מקודד ${files.length} שקופיות לסרטון...`);
  detach('סרטון משקופיות', async () => {
    const { buildSlideReel } = await import('./src/video/slideReel.js');
    const built = await buildSlideReel(files, { id: `pr${cand.id}` });
    await notify.send(
      bot.telegram,
      ctx.chat.id,
      [
        `🎞️ ${built.seconds} שניות · ${built.slides} שקופיות${built.dropped ? ` · ${built.dropped} ירדו בגלל אורך` : ''}`,
        built.file,
        '',
        'הקרוסלה לא השתנתה. זה קובץ נוסף, להעלאה ביד, כדי להשוות.',
      ].join(NL)
    ).catch(() => {});
  }, ctx.chat.id);
});

/**
 * Send the approval cards again.
 *
 * For the case where a post exists and its card does not. Spaced out on
 * purpose: the likeliest reason the first attempt failed is that several went
 * at once and Telegram refused the burst, and resending at the same rate would
 * reproduce exactly that.
 */
bot.command('resend', async (ctx) => {
  const rows = store.stagingItems();
  if (!rows.length) return ctx.reply('אין ממתינים');

  await ctx.reply(`📨 שולח מחדש ${rows.length} כרטיסים...`);
  detach(
    'שליחה מחדש',
    async () => {
      let sent = 0;
      for (const { key, cand } of rows) {
        try {
          // Through resendCard, so the recorded message id follows the card it
          // is on. Sent directly, a re-send left `approvalCard` pointing at the
          // message that failed — and a later decision on the admin site would
          // then close the wrong one and leave this one live.
          await resendCard(key, cand);
          sent += 1;
        } catch (e) {
          console.error(`resend: ${cand.headline} - ${e?.message || e}`);
        }
        // A second and a half between cards. The per-chat burst limit is what
        // is being worked around, and a deck is an album plus a message.
        await new Promise((r) => setTimeout(r, 1500));
      }
      await notify.send(bot.telegram, staging, `📨 ${sent}/${rows.length} נשלחו`);
    },
    ctx.chat.id
  );
});
/**
 * What is waiting, in the order it will go out.
 *
 * It used to answer with a count, which tells you there are four posts and
 * nothing about whether you want all four. The list is numbered because the
 * numbers are what /post takes — printing a list nobody can act on is half a
 * command.
 */
bot.command('queue', (ctx) => {
  const rows = store.queuedItems();
  if (!rows.length) return ctx.reply('📦 התור ריק');

  // Long enough to see the near future, short enough to stay one message. A
  // backlog of thirty is a different problem and /status is where it shows.
  const SHOWN = 12;
  const lines = rows.slice(0, SHOWN).map((c, i) => {
    // What it will ACTUALLY publish to: the pending list filtered by what this
    // kind is allowed. A card queued before the routing rule changed still
    // carries telegram, and printing it promises a destination that will be
    // dropped at publish time.
    const owed = (c.pendingTargets?.length ? c.pendingTargets : c.publishTargets || []).filter((t) =>
      allowedForKind(c.kind).includes(t)
    );
    const where = targetsHe(owed);
    const kind = kindIcon(c.kind);
    return `${i + 1}. ${kind} ${c.headline}\n   ${where || 'אין יעד'}`;
  });

  ctx.reply(
    [
      `📦 ${rows.length} בתור לפרסום:`,
      '',
      ...lines,
      rows.length > SHOWN ? `\n…ועוד ${rows.length - SHOWN}` : null,
      '',
      '/post 2 לפרסם אחד מסוים · /next לפרסם את הבא',
    ]
      .filter((l) => l !== null)
      .join('\n')
  );
});

/**
 * Publish one specific queued post, now, out of turn.
 *
 * The same act as /next with a choice attached, so it carries the same
 * disclosure: publishing ahead of the drip steps over POST_INTERVAL_MINUTES,
 * and how far over is worth saying out loud. It adds one of its own — this
 * post jumped the queue, which is a thing you did on purpose and which the
 * posts behind it did not.
 */
/**
 * Publish one queued post now: a chosen one, or simply the next.
 *
 * Both /post and /next, and the admin site's publish button, because they are
 * one act with one disclosure. Publishing ahead of the drip steps over
 * POST_INTERVAL_MINUTES and a chosen post jumps the queue, and both of those are
 * recorded as overrides rather than done quietly — which is the whole reason this
 * runs inside runOverridden.
 *
 * `background` is for the admin site. An Instagram publish is tens of seconds of
 * uploading, and an HTTP request held open that long is indistinguishable from a
 * server that has died — so the site gets an immediate answer and reads the
 * outcome out of the Telegram chat and the log, both of which it shows.
 */
async function publishQueued(n = null, { background = false } = {}) {
  // Taken out BEFORE publishing, so a slow publish cannot have the drip pick
  // the same post up underneath it. If publishing then fails, the post follows
  // the ordinary failure path — held or requeued — exactly as it would have
  // from the drip.
  const item = n == null ? null : store.takeQueuedAt(n);
  if (n != null && !item) return { ok: false, said: `אין פריט ${n} בתור - /queue לרשימה` };

  const sinceLast = store.lastPublishedAt() ? Date.now() - store.lastPublishedAt() : null;
  const run = () =>
    runOverridden(n == null ? '/next' : '/post', async () => {
      if (n != null) noteOverride('סדר התור', `#${n} לפני התור`);
      if (sinceLast !== null && sinceLast < intervalMs) {
        noteOverride('מרווח', `${Math.round(sinceLast / 60_000)}/${POST_INTERVAL_MINUTES} דק׳`);
      }
      return publishNext(item);
    });

  if (background) {
    detach('פרסום', run);
    return { ok: true, said: `⏳ מפרסם${item ? `: ${item.headline}` : ' את הבא'}`, headline: item?.headline || null };
  }
  const ok = await run();
  return {
    ok,
    said: ok ? (n == null ? '📤 פורסם הפריט הבא' : '📤 פורסם') : n == null ? 'התור ריק' : 'לא פורסם - ראו את ההודעה שלמעלה',
    headline: item?.headline || null,
  };
}

bot.command('post', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/post(@\S+)?\s*/, '').trim();
  const n = Number(arg);
  if (!arg || !Number.isInteger(n) || n < 1) {
    return ctx.reply('שימוש: /post 2 - המספר מהרשימה ב-/queue');
  }
  const peek = store.queuedItems()[n - 1];
  if (peek) await ctx.reply(`⏳ מפרסם: ${peek.headline}`);
  const res = await publishQueued(n);
  await ctx.reply(res.said);
});

/**
 * Publish the next queued post now, rather than at the next drip.
 *
 * The drip is POST_INTERVAL_MINUTES apart so the channel does not arrive in
 * bursts. Asking for the next one immediately steps over that, and how far over
 * is worth saying: "posted 10 minutes after the last one instead of 240" is the
 * difference between a deliberate double-post and one you will be surprised by.
 */
bot.command('next', async (ctx) => {
  const res = await publishQueued(null);
  await ctx.reply(res.said);
});

bot.command('held', (ctx) => {
  const rows = store.heldItems();
  if (!rows.length) return ctx.reply('✅ אין פוסטים מוחזקים');
  const lines = rows.map(
    (h, i) => `${i + 1}. ${h.cand.headline}\n   חסר: ${targetsHe(h.targets)}${h.error ? `\n   ${h.error}` : ''}`
  );
  ctx.reply(
    [
      `⏸️ ${rows.length} פוסטים מוחזקים:`,
      '',
      ...lines,
      '',
      '/retry כדי לנסות שוב · /clear_held כדי לוותר עליהם',
    ].join('\n')
  );
});

/**
 * Give up on the held backlog, and un-degrade the destinations it was stuck on.
 *
 * /retry is the "I have fixed it" signal and it assumes the held cards can
 * succeed once the destination is back. Some cannot: a card is frozen at
 * approval with what its destinations said then, and for TikTok that includes
 * the privacy level, which is read once at staging and never again. A card
 * approved while TikTok was unreachable has none, so it fails the instant it
 * is picked up — and /retry re-enqueues it verbatim, so it fails identically
 * every time while re-degrading TikTok behind it.
 *
 * Clearing the degraded flag is itself something only /retry does, so without
 * this there is no way out of that loop: every attempt to un-block the
 * destination drags the unpublishable cards back in with it.
 *
 * What is discarded is only what a destination still OWED. Every target that
 * already published did so before the card was held, so nothing that went out
 * is affected — only the copy that was never going to be made.
 */
function clearHeldNow() {
  const rows = store.heldItems();
  if (!rows.length) return { ok: false, said: '✅ אין פוסטים מוחזקים' };

  const lost = new Set();
  for (const h of rows) for (const t of h.targets) lost.add(t);

  const n = store.clearHeld();
  // The point of the command. Un-degrading is what lets the NEXT post reach
  // the destination, and it is the half that /retry could not deliver on its
  // own here.
  for (const t of liveTargets()) store.clearDegraded(t);

  return {
    ok: true,
    said: [
      `🗑️ ${n} פוסטים מוחזקים נמחקו.`,
      `ויתרנו על: ${targetsHe([...lost])}`,
      'מה שכבר פורסם נשאר. כל היעדים סומנו כתקינים - הפוסט הבא ינסה מחדש.',
    ].join('\n'),
  };
}

bot.command('clear_held', async (ctx) => {
  await ctx.reply(clearHeldNow().said);
});

/**
 * Put every held post back on the queue and un-degrade the destinations that
 * were refusing them.
 *
 * This is the deliberate "I have fixed it" signal. Nothing here retries by
 * itself once a destination is marked degraded, because while Instagram is
 * blocked at the API a retry is a wasted call and a repeated alert — so
 * something has to say the block is gone, and it should be you.
 */
/**
 * The "I have fixed it" signal: everything held goes back on the queue and every
 * destination is marked healthy again.
 *
 * Nothing retries by itself once a destination is degraded, because while
 * Instagram is blocked at the API a retry is a wasted call and a repeated alert.
 * So something has to say the block is gone, and it should be a person — which
 * is now a person in either channel.
 */
async function retryHeldNow({ background = false } = {}) {
  const rows = store.releaseHeld();
  const targets = new Set();
  for (const h of rows) for (const t of h.targets) targets.add(t);
  // Also clear anything degraded but with nothing held behind it.
  for (const t of liveTargets()) targets.add(t);
  for (const t of targets) store.clearDegraded(t);

  for (const h of rows) store.enqueue({ ...h.cand, publishAttempts: 0, pendingTargets: h.targets });

  if (!rows.length) {
    return { ok: true, said: 'אין מה להחזיר לתור. סימנתי את כל היעדים כתקינים - הפרסום הבא ינסה שוב.', released: 0 };
  }
  if (background) {
    detach('פרסום אחרי retry', () => publishNext());
    return { ok: true, said: `🔁 ${rows.length} פוסטים חזרו לתור. מפרסם את הראשון...`, released: rows.length };
  }
  const ok = await publishNext();
  return {
    ok,
    said: `🔁 ${rows.length} פוסטים חזרו לתור.\n${ok ? '📤 עבד' : 'עדיין נכשל - /held לפרטים'}`,
    released: rows.length,
  };
}

bot.command('retry', async (ctx) => {
  const rows = store.heldCount();
  if (rows) await ctx.reply(`🔁 מחזיר ${rows} פוסטים לתור...`);
  const res = await retryHeldNow();
  await ctx.reply(res.said);
});

bot.command('clear_pending', (ctx) => {
  const n = store.clearStaging();
  ctx.reply(`🧹 נוקו ${n} פריטים ממתינים`);
});

/**
 * The registry, with how each feed is actually behaving.
 *
 * `/sources` lists them; `/sources off <id>` and `/sources on <id>` switch one
 * without editing sources.json on the server and restarting. The declaration in
 * the file stays the place a source is turned off FOR GOOD, with its probe
 * result recorded; this is the switch for right now.
 */
bot.command('sources', (ctx) => {
  const { sources } = registry();
  const parts = (ctx.message?.text || '').trim().split(/\s+/);
  const verb = parts[1]?.toLowerCase();
  const id = parts[2];

  if (verb === 'on' || verb === 'off') {
    if (!id) return ctx.reply(`שימוש: /sources ${verb} <id>`);
    const src = sources.find((s) => s.id === id);
    if (!src) return ctx.reply(`אין מקור בשם "${id}" - /sources לרשימה`);
    if (verb === 'on' && !src.enabled) {
      return ctx.reply(
        `"${id}" מוצהר כבוי ב-sources.json ולא ניתן להדליק אותו מכאן.\nהסיבה שנרשמה: ${src.note?.split('.')[0] || '—'}`
      );
    }
    store.setSourceEnabled(id, verb === 'on');
    if (verb === 'on') store.clearSourceDegraded(id);
    return ctx.reply(verb === 'on' ? `✅ "${id}" הודלק` : `⬜ "${id}" כובה (זמנית, עד /sources on ${id})`);
  }

  const mark = (s) => {
    if (store.isSourceOff(s.id)) return '⏸️';
    if (store.isSourceDegradedLatched(s.id)) return '🔴';
    const h = store.sourceHealth(s.id);
    if (h.failures) return '🟡';
    return '✅';
  };

  const on = sources
    .filter((s) => s.enabled)
    .map((s) => {
      const h = store.sourceHealth(s.id);
      const bits = [`${mark(s)} ${s.id}`];
      if (h.lastOkAt) bits.push(`${h.lastItems ?? '?'} פריטים לפני ${notify.humanDuration(Date.now() - h.lastOkAt)}`);
      else if (h.failures) bits.push('עוד לא הצליח');
      if (store.isSourceDegradedLatched(s.id)) {
        const due = store.sourceRecoveryDueAt(s.id);
        bits.push(
          `הושבת אחרי ${h.failures} כשלונות` +
            (due ? `, ניסיון חוזר בעוד ${notify.humanDuration(Math.max(0, due - Date.now()))}` : '')
        );
      } else if (h.failures) {
        bits.push(`${h.failures} כשלונות ברצף`);
      }
      const line = bits.join(' · ');
      return h.lastError && (h.failures || store.isSourceDegradedLatched(s.id))
        ? `${line}\n     ⛔ ${h.lastError.slice(0, 120)}`
        : line;
    });

  const off = sources.filter((s) => !s.enabled).map((s) => `⬜ ${s.id} - ${s.note?.split('.')[0] || 'כבוי'}`);

  ctx.reply(
    [
      `📚 מקורות - ${enabledSources().length} פעילים מתוך ${sources.length} מוצהרים`,
      ...on,
      '',
      'מוצהרים כבויים:',
      ...off,
      '',
      '/sources off <id> · /sources on <id>',
    ].join('\n')
  );
});

bot.command('mix', (ctx) => ctx.reply(notify.mixReport(store.recentPublished())));
bot.command('usage', (ctx) => ctx.reply(usageReport(), { parse_mode: 'Markdown' }));

bot.command('why', (ctx) => {
  const arg = Number((ctx.message.text || '').split(' ')[1]);
  const n = Number.isFinite(arg) && arg > 0 ? Math.min(Math.floor(arg), 25) : 10;
  const items = rejectLog.slice(-n).reverse();
  if (!items.length) return ctx.reply('✅ שום דבר לא נפסל לאחרונה');
  ctx.reply(notify.rejectDigest(items, 'האחרונות'));
});

bot.command('status', async (ctx) => {
  const dayAgo = Date.now() - 24 * 3_600_000;
  const recent = activity.filter((a) => a.ts >= dayAgo);
  const day = localDay(new Date());
  const rejectedByReason = {};
  for (const r of rejectLog.filter((r) => r.ts >= dayAgo)) {
    rejectedByReason[r.reason] = (rejectedByReason[r.reason] || 0) + 1;
  }
  await ctx.reply(
    notify.statusReport({
      sourceCount: enabledSources().length,
      stagingSize: store.stagingSize(),
      queueSize: store.queueSize(),
      gathered: recent.filter((a) => a.type === 'run').reduce((s, a) => s + (a.gathered || 0), 0),
      staged: recent.filter((a) => a.type === 'staged').length,
      rejected: recent.filter((a) => a.type === 'rejected').length,
      rejectedByReason,
      publishedToday: store.publishedToday(),
      lastRunAgoMs: lastRunAt ? Date.now() - lastRunAt : null,
      postIntervalMinutes: POST_INTERVAL_MINUTES,
      stagedToday: store.stagedToday(day) - store.rejectedToday(day),
      rejectedToday: store.rejectedToday(day),
      remainingToday: remainingToday(day),
      dailyTarget: dailyTarget(),
      nextGatherInMin: Math.max(0, Math.round((gatherIntervalMs - (Date.now() - lastGatherAt)) / 60000)),
      heldCount: store.heldCount(),
      targetHealth: Object.fromEntries(liveTargets().map((t) => [t, store.targetHealth(t)])),
      targets: liveTargets(),
    })
  );

  // Everything that is NOT a card reports separately, because "why is it only
  // cards" has an answer here that no other line in the status can give, and
  // every one of those answers is a correct timer rather than a broken one.
  //
  // A deck or a clip may be
  // held by its BACKLOG cap, which is the one that stays shut for days: it is
  // released by tapping approve or reject, not by waiting. Four undecided clips
  // against a ceiling of three is a timer that stopped offering clips a week ago
  // with nothing anywhere saying so, and the fix is a tap.
  //
  // One message for the three of them, not three. The whole point of a status is
  // that it is the place you come to ask.
  const other = [];
  if (DECKS_PER_DAY > 0) {
    other.push(
      `🃏 דקים: ${decksToday}/${DECKS_PER_DAY} היום`,
      backlogLine(decksWaiting(), DECK_BACKLOG_MAX, '/deck שולח הצעה עכשיו')
    );
  }
  if (CLIPS_PER_DAY > 0) {
    other.push(
      `🎥 קליפים: ${clipsToday}/${CLIPS_PER_DAY} היום`,
      backlogLine(clipsWaiting(), CLIP_BACKLOG_MAX, '/clip בונה אחד עכשיו')
    );
  }
  if (other.length) await ctx.reply(other.join('\n'));
});

bot.command('igquota', async (ctx) => {
  if (!instagramConfigured()) return ctx.reply('אינסטגרם לא מוגדר');
  const health = store.targetHealth('instagram');
  const days = tokenDaysLeft();

  // Everything knowable without asking Instagram anything. Reported first and
  // unconditionally, because the moment the API refuses is exactly the moment
  // you want to know whether the token is the reason — and an earlier version
  // put the token line after the call that throws, so it never printed then.
  const local = [];
  if (days != null) {
    local.push(
      days > 0
        ? `🔑 הטוקן תקף עוד ${days} ימים (מתחדש אוטומטית)`
        : `🔑 הטוקן פג לפני ${Math.abs(days)} ימים - npm run ig-token`
    );
  }
  if (health.lastOkAt) local.push(`✅ פורסם לאחרונה לפני ${notify.humanDuration(Date.now() - health.lastOkAt)}`);
  else local.push('⚪ עוד לא פורסם לאינסטגרם מהמכונה הזו');
  if (health.failures) local.push(`⚠️ ${health.failures} כשלונות ברצף`);

  try {
    const left = await remainingQuota();
    ctx.reply(
      [left == null ? 'לא התקבלה מכסה מ-Graph API' : `📸 נותרו ${left} פרסומים ב-24 השעות הקרובות`, ...local].join('\n')
    );
  } catch (e) {
    // The full diagnostic, not just Graph's sentence. "API access blocked" on
    // its own names a symptom; the code and subcode are what identify it — and
    // a live token printed next to it rules out the first thing you would guess.
    ctx.reply([`🔴 ${describeError(e)}`, '', ...local].join('\n'));
  }
});

/**
 * Build one slideshow.
 *
 * `/deck` lets the model choose what to make; `/deck Prague museum` names it
 * outright, which is what you want when you are testing a change or when the
 * channel needs a specific destination this week.
 *
 * Deliberately on demand rather than on the daily timer. A deck costs an idea
 * call, a search per place and a drafting call per place, and the failure modes
 * (a thin region, an exhausted search budget) are ones you want to read about
 * while you are sitting there, not discover in a digest.
 */
/**
 * Every Pexels video this account has already spent.
 *
 * The store's ledger is the durable answer and would do on its own. The four
 * collections read on top of it are what makes the fix retroactive: a clip
 * staged by scripts/clip-redo.js, a card restored from a backup, anything that
 * put a built candidate somewhere without going through buildClips, is footage
 * that has been seen and is not in the ledger. Cheap to ask — these are all in
 * memory — and the cost of being wrong is being handed the same video twice,
 * which is the complaint.
 *
 * Strings throughout. Pexels ids are numbers in the API and the set is tested
 * against `String(v.id)` in findClips, and a Set of numbers silently matches
 * nothing.
 */
function clipFootageSeen() {
  const seen = store.usedClipIds();
  const add = (cand) => {
    // Clips built before `clip.pexelsId` existed used the Pexels id AS the
    // candidate id. Three of those are in staging, and they are precisely the
    // footage that must not be offered again. store.clipPexelsId knows both
    // shapes and checks the kind, and it is the same function the published log
    // records through — one rule, not a copy per reader.
    // Plural: a cuts clip is several shots and every one of them is footage
    // this account has shown.
    for (const id of store.clipPexelsIds(cand)) seen.add(id);
  };
  for (const { cand } of store.stagingItems()) add(cand);
  for (const cand of store.queuedItems()) add(cand);
  for (const h of store.heldItems()) add(h.cand);
  for (const p of store.recentPublished()) {
    // Rows written before `pexelsIds` existed carry only the singular field.
    for (const id of p.pexelsIds?.length ? p.pexelsIds : p.pexelsId ? [p.pexelsId] : []) {
      seen.add(String(id));
    }
  }
  return seen;
}

/** Spend the footage a finished batch was built from, every shot of every clip. */
const spendClipFootage = (clips) => {
  for (const c of clips) for (const id of store.clipPexelsIds(c)) store.markClipUsed(id);
  // And which SHAPE each one was, in build order, which is what makes the two
  // shapes alternate across days instead of only inside one batch. Recorded here
  // beside the footage because it is the same moment and the same rule: a clip
  // that was built is spent, whatever is done with it next.
  for (const c of clips) store.noteClipShape(c.clip?.shape || 'held');
  // AND WHICH PLACES IT NAMED, so the next reels do not name them again. Recorded when
  // BUILT rather than when published, like the footage and for the same reason: a
  // rejected reel still used up the place, and offering the same valley again tomorrow
  // is the repeat this is here to stop. Here rather than in each format, because it
  // used to be in the gems reel only: Hallstatt was in four reels on 4 and 5 Oct and
  // the memory heard about the two that were gems reels, not the cuts video or the
  // montage. See src/video/placeMemory.js.
  for (const c of clips) store.notePlacesNamed(placesOfCandidate(c));
};

/**
 * What other reels named recently, in the form the postcard and clip builders take.
 *
 * Read here and passed in, because src/video/clip.js must not import the store: the lab
 * scripts import clip.js, and a second process that loads the store rewrites it. The
 * gems reel reads the same memory itself, as it always has.
 */
const placeMemoryNow = () => holdPlaces(store.placesNamedSince(postConfig().gems.placeMemoryDays));

/**
 * `/clip` — build short vertical videos and stage them for approval.
 *
 * `/clip` builds one, `/clip 3` builds three. Each arrives as a playable video
 * in the chat with approve and reject under it, and an approved clip goes to
 * the account's TikTok inbox as a DRAFT rather than as a post: the API has no
 * field for choosing a sound, and sound is the one thing that cannot be changed
 * after publishing. The same bargain decks make, for the same reason.
 *
 * On demand rather than on the timer, like /deck. A batch costs a vision call
 * per candidate, a writing call per clip, and an ffmpeg encode per clip — and
 * the interesting failures (nothing scored above the destination gate, a source
 * that would not decode) are ones to read while sitting here.
 */
/**
 * A postcard reel, now.
 *
 * `/postcard` draws the next destination from the rotation; `/postcard פראג` names one.
 *
 * ITS OWN COMMAND RATHER THAN A SHAPE OF /clip, for the reason given at the top of
 * src/video/postcard.js: the three clip shapes are functions of a Pexels pool and this
 * one is a function of a destination page. `/clip postcard` would have to accept a
 * destination argument that means nothing to the other three.
 */
bot.command('postcard', async (ctx) => {
  if (await videoCommandBlocked(ctx, 'postcard')) return;
  const { buildPostcardCandidate, postcardApprovalMessage } = await import('./src/video/postcard.js');

  // NO DESTINATION ARGUMENT, and that is the format rather than a limitation. The reel's
  // places are whatever the vision judge could name with confidence out of the day's
  // footage - see buildPostcardCandidate. Asking for a destination would be asking for
  // a claim the judge might not support.
  await ctx.reply('⏳ בונה גלויות...');
  detach('גלויות', () =>
    forKind('clip', async () => {
      const cand = await buildPostcardCandidate({ seen: clipFootageSeen(), places: placeMemoryNow() });
      spendClipFootage([cand]);
      await stage(cand);
      await notify.send(bot.telegram, ctx.chat.id, postcardApprovalMessage(cand)).catch(() => {});
    })
  );
});

/**
 * A hidden gems reel, now.
 *
 * NO DESTINATION ARGUMENT, for the same reason /postcard has none: the places are
 * whatever the vision judge could name out of the day's footage, and asking for a
 * destination would be asking for a claim the judge might not support.
 *
 * `/gems nohook` builds with the template hooks only and skips the model call. Useful
 * when iterating on the shape rather than on the words, and it is also exactly what
 * the format does on a box with no ANTHROPIC_API_KEY, so it is worth being able to
 * see on a box that has one.
 */
bot.command('gems', async (ctx) => {
  if (await videoCommandBlocked(ctx, 'hidden_gems_video')) return;
  const arg = (ctx.message.text || '').replace(/^\/gems(@\S+)?\s*/, '').trim();
  const write = !/nohook|ללא\s*פתיח/i.test(arg);
  const { buildHiddenGemsCandidate, hiddenGemsApprovalMessage } = await import('./src/video/hiddenGems.js');

  await ctx.reply('⏳ בונה ג׳מים...');
  detach('ג׳מים', () =>
    forKind('clip', async () => {
      const cand = await buildHiddenGemsCandidate({ seen: clipFootageSeen(), write });
      spendClipFootage([cand]);
      store.noteGemHook(cand.clip.hookTemplate);
      await stage(cand);
      await notify.send(bot.telegram, ctx.chat.id, hiddenGemsApprovalMessage(cand)).catch(() => {});
    })
  );
});

/**
 * A "before you book" reel, now. `/before` picks the destination; `/before רומא` names one.
 *
 * The format the account's own numbers asked for: the Santorini hook that reached four
 * times the average, paid off with a fact from the page on every cut. See
 * src/video/before.js.
 */
bot.command('before', async (ctx) => {
  if (await videoCommandBlocked(ctx, 'before_video')) return;
  const asked = (ctx.message.text || '').replace(/^\/before(@\S+)?\s*/, '').trim() || null;
  await ctx.reply(`⏳ בונה לפני שמזמינים${asked ? ` · ${asked}` : ''}...`);
  detach('לפני שמזמינים', () => runOverridden('/before', () => suggestBefore(asked, ctx.chat.id)), ctx.chat.id);
});

/**
 * A narrated guide video, now.
 *
 * `/guide` draws the next destination from the rotation; `/guide פראג` names one.
 *
 * SILENT WHEN NO VOICE IS CONFIGURED, and both the reply and the approval card say so.
 * A muted video that was supposed to have narration looks exactly like a bug, and the
 * one thing worse than a missing feature is a working feature that appears broken. See
 * src/video/speech.js for what a voice needs.
 */
bot.command('guide', async (ctx) => {
  if (await videoCommandBlocked(ctx, 'guide')) return;
  const asked = (ctx.message.text || '').replace(/^\/guide(@\S+)?\s*/, '').trim();
  const { buildNarratedCandidate } = await import('./src/video/narrated.js');
  const { speechReady } = await import('./src/video/speech.js');
  const { resolveDestination, pickDestination } = await import('./src/plan/write.js');

  // PUBLISHED *AND* SUGGESTED. A destination proposed this morning and not yet approved
  // is not in `published`, so without the second list five formats drawing independently
  // can offer the same place all day. See noteSuggestedPlace in src/store.js.
  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];
  const found = asked ? await resolveDestination(asked, { recent }) : null;
  if (asked && !found) {
    await ctx.reply(`❌ לא הצלחתי להבין איזה יעד זה: ${asked}`);
    return;
  }
  const dest = found?.dest || pickDestination(recent);
  if (!dest?.siteSlug) {
    await ctx.reply(`❌ ל${dest?.he || 'יעד הזה'} אין עמוד באתר, ומדריך נבנה מהעמוד`);
    return;
  }

  const voice = speechReady();
  await ctx.reply(`⏳ בונה מדריך · ${dest.he}${voice.ok ? '' : ' · ללא קול'}...`);
  detach('מדריכים', () =>
    forKind('clip', async () => {
      const cand = await buildNarratedCandidate(dest);
      await stage(cand);
      const head = `🎙️ מדריך · ${cand.place} · ${cand.clip.seconds} שניות${cand.clip.narrated ? '' : ' · ללא קול'}`;
      await notify.send(bot.telegram, ctx.chat.id, `${head}\n\n${cand.clip.script}`).catch(() => {});
    })
  );
});

bot.command('clip', async (ctx) => {
  if (await videoCommandBlocked(ctx, 'clip')) return;
  const arg = (ctx.message.text || '').replace(/^\/clip(@\S+)?\s*/, '').trim();
  const { clipShapeArg, buildClips } = await import('./src/video/clip.js');
  const { postConfig } = await import('./src/postConfig.js');
  // The number wherever it is in the argument, so `/clip cuts 2` and `/clip 2
  // cuts` mean the same thing. A bare `/clip cuts` is one clip.
  const count = Math.min(5, Math.max(1, Number((arg.match(/\d+/) || [])[0]) || 1));
  const shape = clipShapeArg(arg);

  await ctx.reply(
    `⏳ בונה ${count} קליפ${count === 1 ? '' : 'ים'}${shape ? ` · ${shape === 'cuts' ? 'חתוך' : 'שוט אחד'}` : ''}...`
  );
  detach(
    'קליפים',
    // Billed to clips by hand, because this one is not a wrapped job: /clip
    // reaches buildClips directly rather than through suggestClip. See `billed`.
    () => forKind('clip', async () => {
      const { clips, considered, nowhere, failed, written, asked, shapes: got } = await buildClips({
        count,
        seen: clipFootageSeen(),
        // Named, or the next in the alternation from whatever was built last.
        shapes: shape ? Array.from({ length: count }, () => shape) : null,
        after: store.lastClipShape(),
        places: placeMemoryNow(),
      });
      // Before they are staged, and before anything can fail. A clip that was
      // built exists — the encode happened and you are about to be shown it —
      // so it is spent whatever the next line does with it.
      spendClipFootage(clips);

      if (!clips.length) {
        // The reason matters and is not guessable from an empty result: "the
        // queries returned nothing" and "everything returned was an anonymous
        // road" are different problems with different fixes.
        const why = nowhere?.length
          ? [`${considered} נבדקו, אף אחד לא עבר את סף היעד:`, ...nowhere.slice(0, 5).map((n) => `   ✗ ${n}`)].join('\n')
          : 'לא נמצאו קליפים מתאימים';
        await notify.send(bot.telegram, ctx.chat.id, `🎬 אין קליפ להציג.
${why}`).catch(() => {});
        return;
      }

      for (const clip of clips) await stage(clip);

      const notes = [];
      if (written < clips.length) notes.push(`⚠️ ${clips.length - written} שורות מהמאגר ולא נכתבו`);
      // A cuts clip that could not be assembled falls through to a single shot,
      // so a "failed" line can sit under a clip that arrived perfectly well. Said
      // plainly, with the reason, because it is the one report that tells you the
      // judge is naming countries and not places — which is a query to fix, not a
      // bug to chase.
      const fellBack = (asked || []).filter((s) => s === 'cuts').length - (got || []).filter((s) => s === 'cuts').length;
      if (fellBack > 0) {
        notes.push(
          `ℹ️ ${fellBack} קליפ${fellBack === 1 ? '' : 'ים'} ירדו מחתוך לשוט אחד - לא נמצאו ${
            postConfig().clips.cuts.cutsMin
          } מקומות ספציפיים שונים`
        );
      }
      const real = (failed || []).filter((f) => !/^cuts: need /.test(f));
      if (real.length) notes.push(`⚠️ ${real.length} נכשלו בבנייה: ${real[0]}`);
      if (notes.length) await notify.send(bot.telegram, ctx.chat.id, notes.join('\n')).catch(() => {});
    }),
    ctx.chat.id
  );
});

/**
 * `/trip` — an AI-written itinerary, as a slideshow.
 *
 * `/trip` picks a destination the feed has not just used, `/trip רומא` names
 * one, and `/trip רומא 5` names the length too. What you name does not have to
 * be in destinations.json and does not have to be in Hebrew: `/trip norway` and
 * `/trip lake como` both resolve, on one cheap model call, to a place the plan
 * can be written for. The argument order is "where, then how long" because that
 * is the order the sentence goes in, and the number
 * is the only part that can be a bare digit — so `/trip 5` is five DAYS
 * somewhere chosen, not five itineraries. That differs from /clip and /deck on
 * purpose: one plan is a post, and five plans is five posts nobody asked to
 * review at once.
 *
 * One model call, one browser, one staged candidate with the whole itinerary
 * printed under the album. An approved plan goes to the TikTok inbox as a draft
 * and to Instagram as a carousel.
 */
const suggestPlan = billed('plan', suggestPlanJob);
async function suggestPlanJob(asked, days, chatId = staging, budgetIls = null) {
  const { writePlan, resolveDestination, pickDestination } = await import('./src/plan/write.js');
  const { toPlanCandidate } = await import('./src/plan/candidate.js');

  // Which destinations the feed has just been about, so the picker can skip
  // them. The same history the deck's repeat notes are counted from, and the
  // resolver gets it too: `/trip norway` is a request for a Norwegian
  // itinerary, and which Norwegian city is the freshness rules' business.
  // PUBLISHED *AND* SUGGESTED. A destination proposed this morning and not yet approved
  // is not in `published`, so without the second list five formats drawing independently
  // can offer the same place all day. See noteSuggestedPlace in src/store.js.
  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];

  // A destination typed by hand is RESOLVED rather than refused. It used to
  // answer "not in destinations.json, add it with the Hebrew spelling",
  // which sent you to edit a JSON file to get a video out of a word the
  // catalogue could already place. See the note in src/plan/write.js.
  const found = asked ? await resolveDestination(asked, { recent }) : null;
  if (asked && !found) {
    await notify.send(bot.telegram, chatId, `❌ לא הצלחתי להבין איזה יעד זה: ${asked}`).catch(() => {});
    return null;
  }
  if (found) console.log(`trip: "${asked}" -> ${found.dest.he} (${found.how})`);

  // THE SITE FIRST, WHEN IT HAS THIS DESTINATION.
  //
  // The destination is chosen before either route runs, by the same weighted,
  // recency-aware picker as before, so what changes here is where the
  // itinerary comes from and not which places this account posts about. The
  // site covers 37 of the 102 rows in destinations.json, so most plans still
  // take the AI route, and a budget is an AI-only request: the site publishes
  // a price band rather than prices, and there is nothing to plan against.
  const { writeSitePlan } = await import('./src/plan/site.js');
  const prefer = postConfig().plans.source.prefer;

  // ONE DESTINATION, CHOSEN ONCE, FOR BOTH ROUTES.
  //
  // The site route needs it up front to know whether there is a page, and if
  // the AI fallback picked its own afterwards then which city you got would
  // depend on which route happened to answer - so a day the site was down
  // would quietly change the subject of the post as well as its source.
  const dest = found?.dest || pickDestination(recent);

  let plan = null;
  if (prefer === 'site' && !budgetIls) {
    plan = await writeSitePlan({ dest, days }).catch((e) => {
      // The site being unreachable is not a reason to refuse a plan: the AI
      // route below is exactly the fallback for it. Logged rather than sent,
      // because it is an infrastructure note and the owner asked for an
      // itinerary.
      console.log(`trip: site route failed (${e.message}), falling back`);
      return null;
    });
    if (plan) console.log(`trip: ${plan.slug} from the site, ${plan.days.length} days`);
  }
  if (plan) {
    const cand = await toPlanCandidate(plan);
    await stage(cand);
    if (plan.dropped?.length) {
      await notify.send(bot.telegram, chatId, `⚠️ ${plan.dropped.length} שורות נפסלו בבנייה`).catch(() => {});
    }
    return cand;
  }

  try {
    plan = await writePlan({ dest, days, budgetIls, recent });
  } catch (e) {
    // A plan that will not fit its budget is a RESULT, not a crash. The
    // planner is told to come back honest and over rather than cheap and
    // false (src/plan/write.js), so this path is reached by the guard working
    // and deserves a sentence somebody can act on: raise the number, cut a
    // day, or pick somewhere nearer.
    if (budgetIls && (e.overBudget || /budget/.test(e.message))) {
      await notify
        .send(
          bot.telegram,
          chatId,
          `❌ ${budgetIls.toLocaleString('en-US')} ₪ לא מספיק ל${found?.dest?.he || 'יעד הזה'} ל-${days || ''} ימים.\n   ${e.message}\n   אפשר להעלות את התקציב, לקצר ביום, או לבחור יעד קרוב יותר.`
        )
        .catch(() => {});
      return null;
    }
    throw e;
  }
  const cand = await toPlanCandidate(plan);
  await stage(cand);

  if (plan.dropped?.length) {
    await notify.send(bot.telegram, chatId, `⚠️ ${plan.dropped.length} שורות נפסלו בבנייה`).catch(() => {});
  }
  return cand;
}

/**
 * One post of the five types, built and staged.
 *
 * THE DESTINATION IS RESOLVED THE SAME WAY /trip RESOLVES ONE, so "/post רומא" and
 * "/post rome" and "/post" all work and the weighted, recency-aware picker decides when
 * nobody said. What differs is everything after: the type, the look, the frame and the
 * caption shape come from the rotation in src/posts/types.js rather than from a fixed
 * format, and every one of the four is recorded so the weekly report can rank by it.
 *
 * `alternatives` is the one thing the rotation cannot decide. An `instead` post needs
 * three destinations in the same region as the one it argues against, and "the same
 * region" is a judgement no field on the page answers - so the alternatives are drawn
 * from the catalogue's own country.
 *
 * UNASKED, THE TYPE IS DRAWN FIRST AND THE DESTINATION SECOND, and it used to be the
 * other way round. A destination drawn from the whole catalogue was a coin toss
 * against the type: the production log held 20 failed unasked post builds by 7 Oct
 * 2026, 8 on a city the site has no page for and 7 on an `instead` post for a country
 * without three other pages, and each failure cost the slot two hours. Now the destination comes from the rows that
 * type can be built for (destinationsFor in src/posts/types.js), and a page that still
 * cannot carry it is passed over for the next one, three tries, the way
 * suggestBefore already did.
 */
const suggestPost = billed('post', suggestPostJob);
async function suggestPostJob(asked, { type = null, look = null, frame = null, days = null } = {}, chatId = staging) {
  const { buildPost } = await import('./src/posts/index.js');
  const { resolveDestination, pickDestination } = await import('./src/plan/write.js');
  const { nextShape, destinationsFor } = await import('./src/posts/types.js');

  // PUBLISHED *AND* SUGGESTED. A destination proposed this morning and not yet approved
  // is not in `published`, so without the second list five formats drawing independently
  // can offer the same place all day. See noteSuggestedPlace in src/store.js.
  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];
  const found = asked ? await resolveDestination(asked, { recent }) : null;
  if (asked && !found) {
    await notify.send(bot.telegram, chatId, `❌ לא הצלחתי להבין איזה יעד זה: ${asked}`).catch(() => {});
    return null;
  }

  // The alternatives for an `instead` post: the catalogue's own rows in the same
  // country that the site actually has a page for.
  const rows = JSON.parse(readFileSync(new URL('./destinations.json', import.meta.url), 'utf8')).destinations;
  const build = (dest, postType) =>
    buildPost({
      dest,
      type: postType,
      look,
      frame,
      days,
      alternatives: rows.filter((r) => r.country === dest.country && r.id !== dest.id && r.siteSlug).slice(0, 4),
      defaultHe: dest.he,
      regionHe: dest.country,
      targets: targetsForKind('post'),
      onProgress: (text) => console.log(`post: ${text}`),
    }).then((r) => r.cand);

  if (!found) {
    const postType = type || nextShape().type;
    const pool = destinationsFor(postType, rows);
    const tried = [];
    const why = [];
    for (let i = 0; i < 3; i++) {
      const dest = pickDestination([...recent, ...tried], { from: pool });
      if (!dest || tried.includes(dest.he)) break;
      tried.push(dest.he);
      try {
        const cand = await build(dest, postType);
        await stage(cand);
        return cand;
      } catch (e) {
        console.log(`post: ${postType}/${dest.he} could not be built, trying another - ${e.message}`);
        why.push(`${dest.he}: ${e.message}`);
      }
    }
    throw new Error(`no destination could carry a ${postType} post - ${why.join('; ') || 'none to draw from'}`);
  }

  const dest = found.dest;

  // A destination with no page on the site cannot carry any of these types - every one
  // of them is built from the page. Said rather than silently swapped: the owner asked
  // for this destination, and choosing a different one without saying so is how a
  // command comes to look like it worked and produce the wrong post.
  if (!dest?.siteSlug && !dest?.id) {
    await notify.send(bot.telegram, chatId, '❌ אין יעד לבנות ממנו').catch(() => {});
    return null;
  }

  const cand = await build(dest, type);

  await stage(cand);
  return cand;
}

/**
 * `/make`, `/make רומא`, `/make list פראג`, `/make plan notes רומא`.
 *
 * NOT `/post`, WHICH IS TAKEN. `/post 2` publishes item 2 from the queue and has meant
 * that since before any of this existed; a second registration of the same name would
 * shadow it, and the command that publishes is not one to break for a naming
 * preference. `/make` also reads correctly beside the others: /deck, /clip and /trip
 * all BUILD something that then waits for a tap, and so does this.
 *
 * Everything before the destination is a modifier and everything after it is the
 * destination, which is what makes all four forms read naturally. A word that is not a
 * known type, look or frame is treated as part of the destination rather than refused -
 * "/make new york" must not fail because "new" is not a look.
 */
bot.command('make', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/make(@\S+)?\s*/, '').trim();
  const words = arg.split(/\s+/).filter(Boolean);

  const cfg = postConfig().posts;
  const types = new Set(cfg.types.map((t) => t.id));
  const looks = new Set(cfg.looks.map((l) => l.id));
  const frames = new Set(cfg.frames.map((f) => f.id));

  let type = null;
  let look = null;
  let frame = null;
  let days = null;
  while (words.length) {
    const w = words[0].toLowerCase();
    if (!type && types.has(w)) type = words.shift().toLowerCase();
    else if (!look && looks.has(w)) look = words.shift().toLowerCase();
    else if (!frame && frames.has(w)) frame = words.shift().toLowerCase();
    else if (!days && /^[1-9]$/.test(w)) days = Number(words.shift());
    else break;
  }
  const asked = words.join(' ').trim();

  await ctx.reply(
    `⏳ ${[type || 'פוסט', look, frame, asked].filter(Boolean).join(' · ')}...`
  );
  detach('פוסט', () => runOverridden('/make', () => suggestPost(asked, { type, look, frame, days }, ctx.chat.id)), ctx.chat.id);
});

/**
 * The weekly report, now.
 *
 * `/report` for the last seven days, `/report 30` for a month. It reads what the
 * collector has already stored rather than fetching, so it is instant and can be asked
 * for as often as you like - and `/report fetch` does a collection pass first, for when
 * something has just published and the numbers are wanted before the next timer.
 */
/**
 * Type in what a post actually did, for the platform no API will say.
 *
 * `/views` lists the recent published posts, numbered. `/views 1 1919 9 1 0` records
 * 1,919 views, 9 likes, 1 save and 0 shares against the first of them.
 *
 * WHY A HUMAN TYPES THIS. Every TikTok post here is a photo carousel, and the Display
 * API's video list needs a scope this app never requested and is documented as
 * returning videos. So the numbers that decide which format works are unreachable by
 * any amount of code, while the owner can read them off the screen in two seconds. A
 * pipeline that ranks its formats on Instagram alone - carefully, hourly - while every
 * post is aimed at TikTok, is measuring the wrong platform well.
 *
 * The reading is marked `by: 'hand'` and the weekly report says so. A typed number and
 * a fetched one are different kinds of evidence and the ranking should not hide which
 * it used.
 */
// A newline, as a constant. Written out because these strings are assembled inside a
// template that a literal one would terminate.
const NL = String.fromCharCode(10);

bot.command('views', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/views(@\S+)?\s*/, '').trim();
  const recent = store.recentPublished().slice(0, 12);

  if (!recent.length) return ctx.reply('עוד לא פורסם כלום.');

  // No arguments: the menu. Numbered, because typing an id is how a command like this
  // stops being used.
  if (!arg) {
    const { allRows } = await import('./src/metrics/index.js');
    const known = new Map(allRows().map((r) => [r.id, r]));
    const lines = ['📊 מה פורסם לאחרונה. להזין: /views <מספר> <צפיות> [לייקים] [שמירות] [שיתופים]', ''];
    for (const [i, p] of recent.entries()) {
      const row = known.get(p.id);
      const tt = row?.stats?.tiktok;
      const seen = tt?.views != null ? `${Number(tt.views).toLocaleString('en-US')} צפיות` : 'אין מספרים';
      const where = [p.tiktok ? 'טיקטוק' : null, p.instagram ? 'אינסטגרם' : null].filter(Boolean).join('+') || '-';
      lines.push(`${i + 1}. ${p.place || p.topic || p.id} · ${where} · ${seen}`);
    }
    return ctx.reply(lines.join(NL));
  }

  // TWO FORMS, AND THE NAMED ONE EXISTS BECAUSE THE POSITIONAL ONE RAN OUT.
  //
  // `/views 1 559 21 1 1 0` is six numbers and was already at the edge of what anybody
  // can type correctly. The retention change added four more that matter more than
  // most of those: average watch time, full watches, and the followers a post won.
  // Ten positional numbers is a form nobody fills in right.
  //
  // So the old form still works exactly as it did, and anything of the shape key=value
  // is read by name. They mix: `/views 1 559 21 watch=3.1 full=5.03` is the two that
  // are easy to remember in order plus the two that are not.
  const words = arg.split(/\s+/).filter(Boolean);
  const named = {};
  const positional = [];
  for (const w of words) {
    const pair = w.match(/^([a-zA-Zא-ת]+)=(-?[\d.,]+)$/);
    if (pair) named[pair[1].toLowerCase()] = Number(pair[2].replace(/,/g, ''));
    else positional.push(Number(String(w).replace(/,/g, '')));
  }

  const [n, pViews, pLikes, pSaved, pShares, pComments] = positional;
  const pick = (...keys) => {
    for (const k of keys) if (Number.isFinite(named[k])) return named[k];
    return undefined;
  };
  const views = pick('views', 'צפיות') ?? pViews;
  const likes = pick('likes', 'לייקים') ?? pLikes;
  const saved = pick('saved', 'saves', 'שמירות') ?? pSaved;
  const shares = pick('shares', 'שיתופים') ?? pShares;
  const comments = pick('comments', 'תגובות') ?? pComments;
  // The four the ranking now turns on. `watch` is the app's average watch time in
  // seconds and `full` its "watched full video" percentage, typed as the app shows
  // them: `watch=3.1 full=5.03`.
  const watchSeconds = pick('watch', 'זמן');
  const fullWatch = pick('full', 'מלא');
  const followers = pick('followers', 'עוקבים');
  // The video's own length comes off the published ledger rather than being typed,
  // so the ratio cannot be computed against the wrong number after a format changes
  // its target. Overridable for a post the ledger predates.
  const lengthSeconds = pick('seconds', 'אורך');

  if (!Number.isInteger(n) || n < 1 || n > recent.length || !Number.isFinite(views)) {
    return ctx.reply(
      [
        `שימוש: /views <מספר 1-${recent.length}> <צפיות> [לייקים] [שמירות] [שיתופים] [תגובות]`,
        'או בשמות: /views 1 views=559 likes=21 watch=3.1 full=5.03 comments=0 followers=0',
        '   watch = זמן צפייה ממוצע בשניות · full = אחוז שצפו עד הסוף',
        '   אלה שני המספרים שהדירוג רץ עליהם עכשיו, לא הלייקים',
      ].join(NL)
    );
  }

  const post = recent[n - 1];
  const { metricsStore } = await import('./src/metrics/index.js');
  metricsStore.noteByHand(
    post.id,
    'tiktok',
    {
      views,
      ...(Number.isFinite(likes) ? { likes } : {}),
      ...(Number.isFinite(saved) ? { saved } : {}),
      ...(Number.isFinite(shares) ? { shares } : {}),
      ...(Number.isFinite(comments) ? { comments } : {}),
      ...(Number.isFinite(watchSeconds) ? { watchSeconds } : {}),
      ...(Number.isFinite(fullWatch) ? { fullWatch } : {}),
      ...(Number.isFinite(followers) ? { followers } : {}),
      // The length, from the ledger unless it was typed. Stored on the reading rather
      // than looked up at report time because a format's target length changes and
      // the ratio has to be against the length this post actually was.
      ...(Number.isFinite(lengthSeconds ?? post.seconds) ? { seconds: lengthSeconds ?? post.seconds } : {}),
    },
    {
      // The shape, recovered from the published ledger for a post recorded before the
      // metrics hook existed. Without it the row has numbers and nothing to group them
      // by, which is a row the report cannot use.
      //
      // THE FORMAT AND THE HOOK TOO, where the ledger kept them. A typed-in number is
      // the only evidence this account has about TikTok, and until now it arrived with
      // a place and a topic attached, which /report hooks cannot group by at all.
      shape: {
        where: post.place || null,
        type: post.topic || null,
        format: post.format || post.clipShape || post.kind || null,
        hookText: post.headline || post.hook || null,
        hookCategory: post.hookCategory || null,
        // From the ledger, so the report can group a hand-typed reading by whether the
        // post had an open loop on it. That grouping is the whole experiment.
        openLoopId: post.openLoopId || null,
        // Only when the ledger has them, so a reading never blanks the publish-time ones.
        ...(post.coverHook ? { coverHook: post.coverHook, coverStyle: post.coverStyle || null } : {}),
      },
      at: post.ts ? new Date(post.ts).toISOString() : null,
    }
  );

  const rate = (x) => (Number.isFinite(x) && views > 0 ? `${((x / views) * 100).toFixed(1)}%` : '—');
  const length = lengthSeconds ?? post.seconds;
  return ctx.reply(
    [
      `✅ נרשם: ${post.place || post.id}`,
      `   ${views.toLocaleString('en-US')} צפיות`,
      // WATCH TIME FIRST, because it is what decides whether there are more views
      // tomorrow. The goal is printed beside it: a reading that does not say what
      // good looks like is a number the reader compares to nothing.
      Number.isFinite(watchSeconds) && Number.isFinite(length)
        ? `   זמן צפייה: ${watchSeconds}ש׳ מתוך ${length}ש׳ = ${((watchSeconds / length) * 100).toFixed(0)}% (היעד 60%)`
        : Number.isFinite(watchSeconds)
          ? `   זמן צפייה: ${watchSeconds}ש׳ (אין אורך בלוג, אפשר seconds=)`
          : null,
      Number.isFinite(fullWatch) ? `   צפייה מלאה: ${fullWatch}% (היעד 30%)` : null,
      Number.isFinite(followers) ? `   עוקבים חדשים: ${followers}` : null,
      Number.isFinite(likes) ? `   לייקים: ${likes} (${rate(likes)} מהצפיות)` : null,
      Number.isFinite(saved) ? `   שמירות: ${saved} (${rate(saved)} מהצפיות)` : null,
      Number.isFinite(shares) ? `   שיתופים: ${shares} (${rate(shares)} מהצפיות)` : null,
      Number.isFinite(comments) ? `   תגובות: ${comments}` : null,
      '',
      'הדירוג ב-/report מעדיף עכשיו את המספרים מטיקטוק.',
      Number.isFinite(likes) ? '/report hooks מדרג פתיחים ופורמטים לפי לייקים לצפייה.' : null,
    ]
      .filter(Boolean)
      .join(NL)
  );
});

bot.command('report', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/report(@\S+)?\s*/, '').trim();
  const days = Math.max(1, Math.min(90, Number(arg.match(/\d+/)?.[0]) || 7));

  if (/fetch|רענן/i.test(arg)) {
    await ctx.reply('⏳ מושך מספרים...');
    const got = await collectMetrics().catch((e) => ({ error: e.message }));
    if (got.error) await ctx.reply(`⚠️ ${got.error}`);
    else await ctx.reply(`📥 ${describeCollection(got)}`);
  }

  // `/report hooks` IS A DIFFERENT QUESTION, NOT A DIFFERENT WINDOW.
  //
  // The weekly table ranks on saves and shares per view and refuses to lead with
  // likes, for the reason written at the top of src/metrics/report.js. This ranks on
  // likes per view and prints views beside them, because that is the comparison the
  // owner's own numbers are, and because the two rankings disagreeing is the finding
  // rather than a problem. Fourteen days by default: a like rate needs more posts
  // under it than a save rate does, since most of the account's posts have single
  // digit like counts and a week of them is noise.
  if (/hooks?|פתיח/i.test(arg)) {
    return ctx.reply(hookReport({ days: Math.max(1, Math.min(90, Number(arg.match(/\d+/)?.[0]) || 14)) }));
  }

  // The cover test's table (src/posts/cover.js): % past 1,000 views and the rates per
  // 1,000, by cover style and by hook shape, and where the 14-day stop rule stands.
  if (/covers?|קאבר/i.test(arg)) return ctx.reply(coverReport({ days }));

  await ctx.reply(weeklyReport({ days }));
});

bot.command('trip', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/trip(@\S+)?\s*/, '').trim();
  const { asked, days, budgetIls, error } = parseTripArgs(arg);

  // A number that could not be read is said so rather than dropped. The old
  // parser took the last digits as days whatever they were, so "/trip פראג 5
  // 1200" quietly planned a trip to a place called "פראג 5" and threw the
  // budget away - a command that looks like it worked and produced the wrong
  // post, which is the worst of the three possible outcomes.
  if (error) {
    await ctx.reply(`⚠️ ${error}`);
    return;
  }

  await ctx.reply(
    `⏳ מתכנן ${asked || 'יעד'}${days ? ` · ${days} ימים` : ''}${budgetIls ? ` · ${budgetIls.toLocaleString('en-US')} ₪` : ''}...`
  );
  detach('מסלול', () => suggestPlan(asked, days, ctx.chat.id, budgetIls), ctx.chat.id);
});

bot.command('deck', async (ctx) => {
  const arg = (ctx.message.text || '').replace(/^\/deck(@\S+)?\s*/, '').trim();

  // `/deck 5` — five SUGGESTIONS, the same convention /run 7 uses for cards.
  //
  // A bare number cannot be a region, so it is unambiguous, and it is the
  // shape already in the muscle memory. Like /run it steps over the daily
  // budget: DECKS_PER_DAY paces what arrives unasked, and asking is not that.
  // It costs one model call and builds nothing — each idea still waits for its
  // own tap.
  // `/deck free <anything>` — a deck the seven categories cannot express.
  //
  // Opt-in rather than a fallback, because what it produces is a different
  // artefact: names and photographs, no sourced facts. That is the right trade
  // for "northern lights in Norway" and the wrong one for "museums in Prague",
  // and the difference should be something you asked for rather than something
  // the resolver decided when it ran out of categories.
  const free = /^free\s+(.+)$/i.exec(arg);
  if (free) {
    const asked = free[1].trim();
    await ctx.reply(`⏳ ${asked}...`);
    detach(
      'רעיון חופשי',
      () =>
        runOverridden('/deck', async () => {
          const idea = await freeformIdea(asked);
          await proposeDeck(idea, [], ctx.chat.id);
        }),
      ctx.chat.id
    );
    return;
  }

  const wanted = Number(arg);
  if (arg && Number.isInteger(wanted) && wanted > 0) {
    const n = Math.min(wanted, 8);
    await ctx.reply(`⏳ ${n} רעיונות...`);
    detach(
      'רעיונות למצגות',
      () => runOverridden('/deck', () => suggestDecks(n, ctx.chat.id)),
      ctx.chat.id
    );
    return;
  }

  if (!searchConfigured()) {
    await ctx.reply(
      '⚠️ חיפוש לא מוגדר (GOOGLE_CSE_KEY, GOOGLE_CSE_CX) - נשתמש רק בעמוד הראשי של כל מקום, מה שבדרך כלל לא מספיק לעובדות'
    );
  }

  // A deck is minutes of work: an idea call, a search and a drafting call per
  // place, then twelve renders. Held inside the handler it overran Telegraf's
  // timeout and took the process down with it.
  // Owner-triggered, so the guards give way — and a deck asked for by name is
  // the case the override was written for. "Two Dolomites decks back to back"
  // is a legitimate request; it is only a problem if it happens without anyone
  // saying so, which is what the disclosure on the approval card prevents.
  detach(
    'בניית מצגת',
    () => runOverridden('/deck', () => buildAndStageDeck(arg, ctx.chat.id)),
    ctx.chat.id
  );
});

const buildAndStageDeck = billed('deck', buildAndStageDeckJob);
async function buildAndStageDeckJob(arg, chatId) {
  const say = (text) => notify.send(bot.telegram, chatId, text).catch(() => {});

  let idea;
  let alternatives = [];
  try {
    if (arg) {
      // Anything at all: "Prague museum", "mountains Italy", "japan autumn",
      // "הרים בשווייץ". Parsed when it parses and interpreted when it does not,
      // so the command answers with a slideshow rather than with a grammar
      // complaint.
      const req = await resolveRequest(arg);
      alternatives = req.alternatives;
      console.log(`deck: resolving request ${req.where} / ${req.kind}`);
      // A requested deck gets a written cover too. Naming it "Prague · museum"
      // put a filename on the front of a Hebrew slideshow.
      const cover = await titleForRequest({ where: req.where, kind: req.kind, count: req.want }).catch(() => ({
        titleHe: req.titleHe,
      }));
      // `asked` is what YOU typed, kept so the proposal can show it beside what
      // the resolver made of it. A request naming a country is narrowed to the
      // part travellers mean — Austria + trails becomes Tyrol — because a
      // country-wide bounding box returns places that do not belong on one
      // list. That is a defensible rule, and it was invisible: the card showed
      // "Tyrol" with nothing to say where Tyrol had come from.
      //
      // whyNow was the literal English 'asked for directly', which is how an
      // English sentence ended up in the middle of a Hebrew card. Dropped: the
      // asked line says the same thing, in Hebrew, and says something useful.
      // `freeform` is derived from the category here too, and from the same
      // predicate. A deck asked for by name does not go through normaliseIdea,
      // so before this it was the one route that ignored the routing entirely:
      // "/deck mountains Switzerland" went off to source official pages for
      // five summits that do not have any.
      idea = {
        ...cover,
        where: req.where,
        kind: req.kind,
        want: req.want,
        whyNow: null,
        asked: arg,
        freeform: !isSourcedKind(req.kind),
      };
    } else {
      console.log('deck: proposing ideas');
      const picked = await pickIdea();
      if (!picked) return say('❌ לא חזרו רעיונות');
      idea = picked.idea;
      alternatives = picked.alternatives;
    }

    // The idea is now TEXT, and text is where it stops until you say otherwise.
    //
    // Everything below the proposal — sourcing each place, a drafting call per
    // place, twelve renders — takes minutes and real quota, and all of it used
    // to happen before you had seen anything. A deck you did not want cost the
    // whole build and was rejected at the end of it. Now it costs one message.
    return proposeDeck(idea, alternatives, chatId);
  } catch (e) {
    console.error('deck idea failed:', e);
    return say(notify.withDetail('❌ לא הצלחתי להציע מצגת', e));
  }
}

/** The proposal itself: what would be built, and the three ways to answer it. */
/** Did the resolver hand back a different region from the one you named? */
const narrowedFrom = (idea) => {
  const asked = String(idea.asked || '').trim();
  const where = String(idea.where || '').trim().toLowerCase();
  return asked && where && !asked.toLowerCase().includes(where) ? asked : null;
};

/**
 * What this idea repeats of a deck already out or already built, said where the
 * answer is still cheap: before the build has fetched a photograph.
 */
const proposalEchoes = (idea) =>
  deckEchoes(
    { titleHe: idea.titleHe, places: (idea.ownWords ? idea.places : idea.freeformPlaces) || [] },
    { published: store.publishedDecks(), waiting: store.waitingDecks() }
  ).map((line) => `🔁 ${line}`);

function proposalMessage(idea) {
  // `ownWords`, not `freeform`. A deck you described in your own words is what
  // this branch is for — no category, and the request quoted back. Landscape
  // proposals are free-form too now and DO have a category, so they take the
  // ordinary branch below and pick up the no-facts line there. Not `asked`
  // either: a deck requested by name carries that too.
  if (idea.ownWords) {
    return [
      `💡 ${idea.titleHe}`,
      `📍 ${idea.whereEn} · חופשי · ${idea.places.length} מקומות`,
      ...proposalEchoes(idea),
      `🗣 ביקשת "${idea.asked}"`,
      '────────────',
      ...idea.places.map((p, i) => `${i + 1}. ${p.nameHe}${p.noteHe ? ` (${p.noteHe})` : ''}`),
      '',
      '(מצגת חופשית - שמות ותמונות בלבד, בלי שעות, מחירים או עובדות מאומתות)',
    ].join('\n');
  }

  return [
    `💡 ${idea.titleHe}`,
    idea.angleHe,
    `📍 ${idea.where} · ${KINDS[idea.kind]?.he || idea.kind} · ${idea.want} מקומות`,
    ...proposalEchoes(idea),
    // Shown only when the resolver moved. Typing "מסלולים אוסטריה" and being
    // offered Tyrol with no explanation reads as the bot ignoring the request,
    // when it is in fact the documented narrowing doing its job. Suppressed
    // when the request already names the region, where repeating it back costs
    // a line and says nothing.
    narrowedFrom(idea) ? `🗣 ביקשת "${idea.asked}" - צומצם ל-${idea.where}, אזור שמפה יכולה לחפש בו` : null,
    idea.whyNow ? `🗓 ${idea.whyNow}` : null,
    // The content, so the decision here is about the post rather than about a
    // headline. This is the PLAN: the build sources its own places from the
    // site or the map and may not find every one of them, which is why the
    // last line says so rather than letting you discover it at the album.
    idea.places?.length ? '────────────' : null,
    ...(idea.places || []).map((p, i) => `${i + 1}. ${p}`),
    // Two different sentences, because the list means two different things.
    // On a sourced deck it is a plan the build may not be able to keep. On a
    // landscape deck nothing is looked up, so the list IS the slides — and the
    // fact that they will carry no hours and no prices is the thing to know
    // before tapping, not after.
    idea.places?.length
      ? idea.freeform
        ? '\n(שמות ותמונות בלבד - בלי שעות, מחירים או עובדות מאומתות)'
        : '\n(רשימה מתוכננת - הבנייה מאתרת את המקומות בפועל ויכולה להחליף חלק)'
      : null,
  ]
    .filter(Boolean)
    .join('\n');
}

// The destination is chosen here, before anything is built — which is the only
// point at which choosing it saves anything. A deck renders twelve slides
// across two aspect ratios; picking the platform first halves that, and the
// approval card then previews the crop that is actually going out rather than
// the other platform's.
const proposalButtons = (key) =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback('📸 אינסטגרם', `db:${key}:instagram`),
      // A real post through Zernio, from the next digest, like everything else.
      Markup.button.callback('🎵 טיקטוק', `db:${key}:tiktok`),
    ],
    [Markup.button.callback('📸🎵 שניהם', `db:${key}:both`)],
    [Markup.button.callback('🤖 שנה בהוראה', `dr:${key}`), Markup.button.callback('❌ דחה', `dx:${key}`)],
  ]);

/** The ideas whose headline is not already waiting for a tap. */
const withoutWaiting = (ideas) => {
  const waiting = new Set(store.proposalItems().map(({ proposal }) => proposal?.idea?.titleHe).filter(Boolean));
  return (ideas || []).filter((i) => !waiting.has(i.titleHe));
};

/**
 * Ask for ideas and pick the one whose place the feed has least of.
 *
 * Shared by /deck and the daily suggestions, so both get the same reordering
 * and the same fallbacks. It is the cheap half of making a deck — one call, no
 * sourcing, no renders — which is what makes suggesting a few a day reasonable.
 */
const pickIdea = billed('deck', pickIdeaJob);
async function pickIdeaJob() {
  const history = store.recentPublished();

  // ONE ISRAELI ANGLE PER REQUEST, drawn against what recently went out.
  //
  // The angle decides which destination is worth a deck this week; it never
  // becomes a line on a slide, and src/angles.js carries that warning into the
  // prompt. Drawn from the published log rather than held in memory so the
  // exclusion window survives a restart, which on a bot that restarts daily is
  // the difference between a rotation and the same angle every morning.
  const angle = pickAngle(history);

  // Told what is waiting as well as what went out, and held to it: a title already
  // waiting for a tap is dropped here even if the model repeats it anyway. Waiting
  // includes a deck built and still in the queue, which neither of the other two
  // lists can see.
  const ideas = withoutWaiting(
    await proposeIdeas({
      count: 3,
      recent: store.recentTitles(),
      decks: store.publishedDeckTitles(),
      pending: store.proposalTitles(),
      queued: store.waitingDeckTitles(),
      angle,
    })
  );
  if (!ideas.length) return null;

  const fresh = ideas.filter((i) => !placeOverCap(i.where, history));
  const ordered = fresh.length ? [...fresh, ...ideas.filter((i) => !fresh.includes(i))] : ideas;
  if (fresh.length && fresh[0] !== ideas[0]) {
    console.log(`deck: "${ideas[0].where}" is over its share - starting from "${fresh[0].where}" instead`);
  }
  return {
    // Carried on the idea so it reaches the candidate, the approval card and
    // the published row. Without the last of those the next draw cannot
    // exclude it and the rotation is a coin toss.
    idea: { ...ordered[0], angle },
    alternatives: ordered.slice(1).map((i) => ({ where: i.where, kind: i.kind })),
  };
}

/**
 * A few deck ideas a day, unasked, the way cards arrive.
 *
 * Only the IDEA is produced here. Nothing is sourced, drafted or rendered until
 * you tap בנה — which is the whole reason this can run on a timer at all: a
 * suggestion costs one model call, and a deck costs minutes and a search budget.
 *
 * Capped two ways. DECKS_PER_DAY is the day's budget, and a ceiling on
 * unanswered proposals stops a week away from returning fourteen stale ideas —
 * the same reasoning as the daily card cap, which exists because an approval
 * queue you cannot face is a queue you stop reading.
 */
// ONE A DAY, NOT TWO. A deck reaches Instagram as a carousel, and a carousel of
// stock photographs is the format Instagram is least willing to recommend to
// people who do not already follow the account, since April 2026 its
// unoriginal-content rule covers photos and carousels, not only reels, and the
// penalty it carries is exactly "not shown to non-followers". Two a day of the
// weakest format was the largest single share of this account's output. It is
// still worth making; it is not worth making twice a day.
const DECKS_PER_DAY = Math.max(0, Number(process.env.DECKS_PER_DAY ?? '1'));
const DECK_BACKLOG_MAX = Math.max(1, Number(process.env.DECK_BACKLOG_MAX ?? '3'));

/**
 * The proposals the backlog cap counts: the ones from the last two days.
 *
 * Two days, because an idea nobody has tapped in two days has been answered. Counting
 * every proposal ever made meant three ignored ideas held the timer shut until one of
 * them was tapped, and from 3 Oct 2026 that is exactly what happened. See
 * proposalsWaiting in src/store.js.
 */
const DECK_PROPOSAL_STALE_HOURS = Math.max(1, Number(process.env.DECK_PROPOSAL_STALE_HOURS ?? '48'));
const decksWaiting = () => store.proposalsWaiting({ since: Date.now() - DECK_PROPOSAL_STALE_HOURS * 3_600_000 });
let deckDay = null;
let decksToday = 0;
let lastDeckSuggestAt = 0;

/**
 * Clips, on the same daily rhythm as cards and decks.
 *
 * BUILT rather than proposed, which is the one way this differs from a deck. A
 * deck suggestion is a line of text you approve before anything is made,
 * because building one costs minutes and a search budget. A clip cannot be
 * judged that way — "a POV of a mountain pass with a line about flying to
 * Italy" tells you nothing about whether the footage is any good or whether
 * the text landed somewhere legible. So it is built and the finished video
 * arrives with approve and reject under it.
 *
 * The cost of building unasked is real but bounded: the vision judge is capped
 * at visionMaxCandidates thumbnails, then one writing call and one encode per
 * clip. It is a fraction of what a deck spends.
 *
 * Capped the same two ways. CLIPS_PER_DAY is the day's budget, and a ceiling on
 * what is already waiting stops a week away from returning fourteen videos —
 * an approval queue you cannot face is a queue you stop reading.
 *
 * It was THREE A DAY, and the number came from measuring the supply rather than
 * from caution: the 26 destination queries return 1479 unique vertical clips in
 * the allowed duration range, which is well over a year of unique footage at
 * three a day. The catalogue was never the constraint.
 *
 * TWO A DAY NOW, and the reason is that a clip stopped being a TikTok-only
 * artefact. It publishes to Instagram as a reel as well (see targets.js), so
 * three a day went from three TikTok posts to three TikTok posts AND three
 * reels, and the point of slowing the drip was to put LESS on Instagram, not
 * to hold the card and the deck back while the clip quietly took their places.
 *
 * Two is also what makes the budgets add up to the drip. One card, one deck and
 * two clips is four, which is what a six-hour interval publishes in a day.
 */
const CLIPS_PER_DAY = Math.max(0, Number(process.env.CLIPS_PER_DAY ?? '0'));

/**
 * How many postcard reels a day.
 *
 * ONE BY DEFAULT, which is a promotion rather than a default. The three stock clip
 * shapes sit at zero because the owner paused them; this shape exists because a
 * reference video of exactly this format performed and the instruction was to promote
 * it. See src/video/postcard.js for what it is and why it is built from the destination
 * page rather than from stock footage.
 */
const POSTCARDS_PER_DAY = Math.max(0, Number(process.env.POSTCARDS_PER_DAY ?? '1'));
let postcardsToday = 0;
let postcardDay = null;
let lastPostcardAt = 0;

/**
 * How many hidden gems reels a day, when the format rotation is OFF.
 *
 * Zero by default, and that is not the format being paused. With the rotation on,
 * which is the shipped configuration, this counter is not consulted at all and the
 * reel is half the output; see formats.mix in post-config.json. It exists so that
 * turning the rotation off does not silently remove the format, which is the one
 * thing the rollback must not do: `formats.rotation.on: false` plus GEMS_PER_DAY=1
 * is the old independent-counters world with the new format in it.
 */
const GEMS_PER_DAY = Math.max(0, Number(process.env.GEMS_PER_DAY ?? '0'));
let gemsToday = 0;
let gemsDay = null;
let lastGemsAt = 0;

/**
 * One hidden gems reel, staged for approval.
 *
 * The places are whatever the vision judge could name AND no post has named in the
 * last fortnight. See src/video/hiddenGems.js.
 */
async function makeGems() {
  const { buildHiddenGemsCandidate } = await import('./src/video/hiddenGems.js');
  const cand = await buildHiddenGemsCandidate({ seen: clipFootageSeen() });
  spendClipFootage([cand]);
  // WHICH HOOK IT OPENED ON, so the next reel does not open on the same one. The
  // scorer is deterministic and ships the best line every time it is offered, which
  // over four reels is four identical openings. Recorded here beside the footage and
  // the places (both in spendClipFootage), because all three are the same fact: this
  // reel has been built.
  store.noteGemHook(cand.clip.hookTemplate);
  return cand;
}

const suggestGems = billed('clip', async function suggestGemsJob(chatId = staging) {
  const { hiddenGemsApprovalMessage } = await import('./src/video/hiddenGems.js');
  const cand = await makeGems();
  await stage(cand);
  await notify.send(bot.telegram, chatId, hiddenGemsApprovalMessage(cand)).catch(() => {});
  return cand;
});

/** The catalogue rows the site has a page for, which is what every page-built format needs. */
const pagedDestinations = () =>
  JSON.parse(readFileSync(new URL('./destinations.json', import.meta.url), 'utf8')).destinations.filter((r) => r.siteSlug);

/**
 * One "before you book" reel, staged for approval. See src/video/before.js.
 *
 * `asked` names the destination; without it the rotation's own pick. A destination
 * whose page gives too few facts, or whose footage the judge would not place, is
 * passed over for the next one: the first costs one page load, the second a search,
 * and three tries is enough to say the day had nothing rather than to keep paying.
 */
const suggestBefore = billed('clip', async function suggestBeforeJob(asked = null, chatId = staging) {
  const { beforeApprovalMessage } = await import('./src/video/before.js');
  const { resolveDestination } = await import('./src/plan/write.js');

  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];
  const found = asked ? await resolveDestination(asked, { recent }) : null;
  if (asked && !found) {
    await notify.send(bot.telegram, chatId, `❌ לא הצלחתי להבין איזה יעד זה: ${asked}`).catch(() => {});
    return null;
  }
  const cand = await makeBefore(found);
  await stage(cand);
  await notify.send(bot.telegram, chatId, beforeApprovalMessage(cand)).catch(() => {});
  return cand;
});

/** One "before you book" reel, built and spent: `found` names the destination, else the rotation's pick. */
async function makeBefore(found = null) {
  const { buildBeforeCandidate } = await import('./src/video/before.js');
  const { pickDestination } = await import('./src/plan/write.js');
  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];
  const tried = [];
  const why = [];
  for (let i = 0; i < (found ? 1 : 3); i++) {
    // From the rows with a page, so none of the three tries is spent on Milan.
    const dest = found?.dest || pickDestination([...recent, ...tried], { from: pagedDestinations() });
    if (!dest?.siteSlug) {
      why.push(`${dest?.he || '?'}: no page on the site`);
      if (dest?.he) tried.push(dest.he);
      continue;
    }
    tried.push(dest.he);
    try {
      const cand = await buildBeforeCandidate(dest, { seen: clipFootageSeen() });
      spendClipFootage([cand]);
      store.noteSuggestedPlace(dest.he);
      return cand;
    } catch (e) {
      why.push(`${dest.he}: ${e.message}`);
    }
  }
  throw new Error(`no destination could be built - ${why.join('; ')}`);
}

/** One postcard reel, staged for approval. Its places are whatever the judge could name. */
async function makePostcard() {
  const { buildPostcardCandidate } = await import('./src/video/postcard.js');
  const cand = await buildPostcardCandidate({ seen: clipFootageSeen(), places: placeMemoryNow() });
  spendClipFootage([cand]);
  return cand;
}

const suggestPostcard = billed('clip', async function suggestPostcardJob(chatId = staging) {
  const { postcardApprovalMessage } = await import('./src/video/postcard.js');
  const cand = await makePostcard();
  await stage(cand);
  await notify.send(bot.telegram, chatId, postcardApprovalMessage(cand)).catch(() => {});
  return cand;
});

/**
 * How many narrated guides a day.
 *
 * ONE, so every format this project can make is actually offered. Until now the guide
 * existed only behind `/guide`: it was built, tested and deployed, and the rotation
 * never produced one, so the only way to see the format was to remember it was there.
 * A format nobody is shown is a format that does not exist.
 *
 * It is the most expensive thing here per post - a script, a speech call, a subtitle
 * render per line and a multi-input encode - which is the argument for one rather than
 * for none.
 */
const GUIDES_PER_DAY = Math.max(0, Number(process.env.GUIDES_PER_DAY ?? '1'));
let guidesToday = 0;
let guideDay = null;
let lastGuideAt = 0;

/** One narrated guide, staged for approval. Silent when no voice is configured. */
async function makeGuide() {
  const { buildNarratedCandidate } = await import('./src/video/narrated.js');
  const { pickDestination } = await import('./src/plan/write.js');

  const recent = [...store.recentPublished().slice(0, 12).map((p) => p.place), ...store.recentSuggested()];
  const dest = pickDestination(recent, { from: pagedDestinations() });
  if (!dest?.siteSlug) throw new Error('no destination with a page to narrate');
  return buildNarratedCandidate(dest);
}

const suggestGuide = billed('clip', async function suggestGuideJob(chatId = staging) {
  const cand = await makeGuide();
  await stage(cand);
  const head = `🎙️ מדריך · ${cand.place} · ${cand.clip.seconds} שניות${cand.clip.narrated ? '' : ' · ללא קול'}`;
  await notify.send(bot.telegram, chatId, `${head}\n\n${cand.clip.script}`).catch(() => {});
  return cand;
});

/**
 * How many of the five post types arrive unasked, a day.
 *
 * THE HIGHEST OF THE FOUR, because this is what the account is now. A deck is the older
 * format these replace, a clip is what runs on the days nobody films (and is paused -
 * see CLIPS_PER_DAY).
 *
 * Built rather than proposed, so the backlog counts what is STAGED and waiting for a
 * tap. Two posts standing unapproved is a queue somebody has stopped reading, and
 * building a third spends a browser and twenty photographs on something that will join
 * them.
 */
const POSTS_PER_DAY = Math.max(0, Number(process.env.POSTS_PER_DAY ?? '2'));
const POST_BACKLOG_MAX = Math.max(1, Number(process.env.POST_BACKLOG_MAX ?? '2'));
const postsWaiting = () =>
  store.stagingItems().filter(({ cand }) => cand?.kind === 'post').length;
let postsToday = 0;
let postDay = null;
let lastPostSuggestAt = 0;
const CLIP_BACKLOG_MAX = Math.max(1, Number(process.env.CLIP_BACKLOG_MAX ?? '3'));
let clipDay = null;
let clipsToday = 0;
let lastClipSuggestAt = 0;

/**
 * Shot lists per day, and it defaults to ONE.
 *
 * Not because more would be expensive — a plan is one model call, far less than
 * a clip — but because the brief's posting rule is one video a day for at least
 * three weeks without long gaps, and the constraint on that is not how many
 * briefs exist. It is how many videos a person will actually film. A queue of
 * five shot lists a day is a queue you stop opening by Thursday, which is the
 * same failure CLIP_BACKLOG_MAX exists to prevent, arrived at from the other
 * direction.
 *
 * The day's count is read from the store rather than held in a variable here,
 * because unlike clips there is nothing staged to count and a restart would
 * otherwise reset the budget to zero.
 */

/** How many clips are already staged and waiting for a decision. */
const clipsWaiting = () => store.stagingItems().filter(({ cand }) => cand?.kind === 'clip').length;

// --- the format rotation's own slot counter ---------------------------------
//
// One counter instead of four, and the number it counts up to is those four added
// together. See the note in tick() and slotsPerDay in src/formats/rotation.js.
let slotsToday = 0;
let slotDay = null;
// When the next slot may be drawn. After a build STARTS it is one gather interval
// away, as it always was; after a build FAILS it is SLOT_RETRY_MINUTES away and the
// format that failed sits out FORMAT_BENCH_HOURS. See the note in tick().
let nextSlotAt = 0;
const formatFailedAt = new Map();
const SLOT_RETRY_MS = Math.max(1, Number(process.env.SLOT_RETRY_MINUTES ?? '15')) * 60_000;
const FORMAT_BENCH_MS = Math.max(0, Number(process.env.FORMAT_BENCH_HOURS ?? '3')) * 3_600_000;
const benchedFormats = () =>
  [...formatFailedAt].filter(([, at]) => Date.now() - at < FORMAT_BENCH_MS).map(([id]) => id);

/**
 * Build one format by id.
 *
 * THE ONE PLACE THAT MAPS A CONFIGURED NAME TO A FUNCTION. Every id here is a string
 * in post-config.json, so an unknown one is a typo in a file somebody edited rather
 * than a bug, and it is reported as such instead of failing silently: a format that
 * never builds would otherwise look exactly like a format with an unlucky week.
 */
function buildFormat(id) {
  switch (id) {
    case 'hidden_gems_video':
      return suggestGems();
    case 'postcard':
      return suggestPostcard();
    case 'before_video':
      return suggestBefore();
    case 'guide':
      return suggestGuide();
    case 'clip':
      return suggestClip();
    case 'post':
      return suggestPost(null, {});
    default:
      return Promise.reject(
        new Error(`formats.mix names "${id}", which nothing builds - known: hidden_gems_video, postcard, before_video, guide, clip, post`)
      );
  }
}

/**
 * One clip, built and staged.
 *
 * Failures are reported rather than thrown: this runs on a timer, and a day
 * where every candidate scored below the destination gate is a normal outcome
 * worth a sentence, not a crash. Which is also the sentence that tells you a
 * query has gone stale.
 */
const suggestClip = billed('clip', suggestClipJob);
async function suggestClipJob() {
  const cand = await makeStockClip();
  await stage(cand);
  return [cand];
}

/** One stock clip (held, cuts or montage, alternating), built and spent. Throws when none could be. */
async function makeStockClip() {
  const { buildClips } = await import('./src/video/clip.js');
  const { clips, considered, nowhere, written } = await buildClips({
    count: 1,
    seen: clipFootageSeen(),
    // THE ALTERNATION LIVES OR DIES ON THIS LINE. This builds ONE clip, so the
    // batch index is 0 every day, and the shapes used to be chosen by that index
    // — which made every unattended clip this account ever produced a cuts clip
    // and left the held shape reachable only by typing /clip. See nextShapes.
    after: store.lastClipShape(),
    places: placeMemoryNow(),
  });
  spendClipFootage(clips);

  // THROWN, NOT RETURNED. Under the rotation a job that returns has filled its slot, so
  // a clip run that found nothing used to spend one of the day's four and offer nothing
  // for it. A throw gives the slot back, and the caller's catch logs the same line.
  if (!clips.length) {
    const why = nowhere?.length
      ? `${considered} נבדקו, אף אחד לא עבר את סף היעד`
      : 'לא נמצאו קליפים מתאימים';
    throw new Error(`nothing to suggest - ${why}`);
  }

  if (!written) {
    await notify
      .send(bot.telegram, staging, '⚠️ שורת הקליפ נלקחה מהמאגר ולא נכתבה - בדוק את ANTHROPIC_API_KEY')
      .catch(() => {});
  }
  return clips[0];
}

/**
 * One video by its formats.mix id, built and spent but not staged.
 *
 * THE ONE BUILDER PER FORMAT for the slate and for the commands, so a reel built
 * for the morning digest and one asked for with /gems are the same reel.
 */
function makeVideo(id) {
  switch (id) {
    case 'hidden_gems_video':
      return makeGems();
    case 'postcard':
      return makePostcard();
    case 'before_video':
      return makeBefore();
    case 'guide':
      return makeGuide();
    case 'clip':
      return makeStockClip();
    default:
      return Promise.reject(new Error(`formats.mix names "${id}", which is not a video format`));
  }
}

/**
 * N ideas at once, each its own proposal card.
 *
 * One model call for the lot rather than N calls, which is most of why asking
 * for five is reasonable. They are reordered by place share the same way a
 * single suggestion is, so five at once cannot come back as five Kyotos.
 *
 * Each still waits for its own tap: this produces five things to decide about,
 * not five decks.
 */
const suggestDecks = billed('deck', suggestDecksJob);
async function suggestDecksJob(n, chatId) {
  const ideas = withoutWaiting(
    await proposeIdeas({
      count: n,
      recent: store.recentTitles(),
      decks: store.publishedDeckTitles(),
      pending: store.proposalTitles(),
      queued: store.waitingDeckTitles(),
    })
  );
  if (!ideas.length) return notify.send(bot.telegram, chatId, '❌ לא חזרו רעיונות');

  const history = store.recentPublished();
  const fresh = ideas.filter((i) => !placeOverCap(i.where, history));
  const ordered = fresh.length ? [...fresh, ...ideas.filter((i) => !fresh.includes(i))] : ideas;

  for (const idea of ordered) {
    // Alternatives are the OTHER ideas — each proposal keeps its own fallbacks
    // for when its region turns out to be thin.
    const alternatives = ordered
      .filter((o) => o !== idea)
      .slice(0, 2)
      .map((o) => ({ where: o.where, kind: o.kind }));
    await proposeDeck(idea, alternatives, chatId);
  }
  return true;
}

const suggestDeck = billed('deck', suggestDeckJob);
async function suggestDeckJob() {
  const picked = await pickIdea();
  if (!picked) {
    console.log('deck: no ideas came back');
    return false;
  }
  await proposeDeck(picked.idea, picked.alternatives, staging);
  return true;
}

async function proposeDeck(idea, alternatives, chatId) {
  const key = store.addProposal({ idea, alternatives, chatId });
  await bot.telegram.sendMessage(chatId, proposalMessage(idea), proposalButtons(key));
  return key;
}

// What a refused build says, by where its id was found (store.idInUse).
const DECK_TAKEN = {
  published: 'המצגת הזו כבר פורסמה',
  queued: 'המצגת הזו כבר בתור לפרסום',
  staged: 'המצגת הזו כבר ממתינה לאישור',
  held: 'המצגת הזו כבר מוחזקת (/held)',
  inbox: 'המצגת הזו כבר ממתינה לתוכנית היומית',
};

/**
 * Build a proposal that was approved, and stage what comes out.
 *
 * The second half of what used to be one straight-through function. It is
 * reached from a button tap rather than from the command, so it re-enters
 * runOverridden: the override is what lets a deck the owner asked for step over
 * the repeat guards, and an AsyncLocalStorage context does not survive the wait
 * for you to tap a button.
 */
const buildProposal = billed('deck', buildProposalJob);
async function buildProposalJob(key, chatId, messageId = null, targets = ['instagram']) {
  const say = (text) => notify.send(bot.telegram, chatId, text).catch(() => {});
  const proposal = store.getProposal(key);
  if (!proposal) return say('ההצעה הזו כבר לא ממתינה');
  const { idea, alternatives = [] } = proposal;
  store.clearProposal(key);

  // Progress rewrites the proposal message instead of sending new ones.
  //
  // A deck takes minutes, and silence looks like a hang — that is why these
  // lines existed at all. But each one was a fresh notification, so watching a
  // deck build meant four buzzes to learn three things you could not act on.
  // Editing one message in place keeps the reassurance and costs one
  // notification, which is what the message already spent.
  const progress = async (text) => {
    console.log(`deck: ${text}`);
    if (!messageId) return;
    await bot.telegram.editMessageText(chatId, messageId, undefined, text).catch(() => {});
  };

  try {
    await progress(`⏳ ${idea.titleHe}\n${idea.freeform ? 'מחפש תמונות' : 'מחפש מקורות'}...`);

    // A free-form deck has no sources to find — its places are already named
    // and it carries no facts — so it goes straight to the photographs. There
    // is no fallback ladder either, because there is no region to fall back to.
    // A free-form idea from /deck free already IS the builder's shape; one from
    // a proposal has to be adapted, because its places were chosen when the
    // idea was and must not be asked for a second time.
    const built = idea.freeform
      ? await buildFreeformDeck(idea.ownWords ? idea : freeformFromIdea(idea), {
          // Rewrites the same message, so a seven-place image hunt reports
          // itself without costing seven notifications.
          onProgress: ({ done, of, name, ok }) =>
            progress(`⏳ ${idea.titleHe}
${done}/${of} · ${ok ? '📷' : '✗'} ${name}`),
        })
      : await buildWithFallback(idea, alternatives, {
          // Said out loud, because a deck takes minutes and silence looks like
          // a hang. "Bernese Alps came back with two slides, trying Valais" is
          // also the most useful thing to know afterwards.
          onAttempt: (attempt, i, why) => {
            if (i > 0) progress(`↩️ ${idea.titleHe}\nלא הסתדר, מנסה ${describeAttempt(attempt)}...`);
          },
        });
    if (!built?.slides?.length) {
      // Still a suggestion rather than a dead end: the request was understood,
      // the region just has nothing mappable in it, and the next thing to try
      // is worth saying out loud.
      const next = alternatives[0];
      return say(
        [
          `😕 לא הצלחתי לבנות מצגת על ${idea.where} / ${KINDS[idea.kind]?.he || idea.kind}`,
          next ? `💡 שווה לנסות: /deck ${next.where} ${next.kind}` : '💡 נסה אזור ממוקד יותר, למשל /deck Dolomites trail',
        ].join('\n')
      );
    }

    // THE ID IS CHECKED BEFORE THE RENDER, because the render is what does the damage.
    //
    // Slides are written to disk under the deck's id, and this check used to come
    // after them: a deck whose id was taken wrote over the slides of the deck that
    // had it, and only then was refused. Instagram fetches a carousel's slides when it
    // publishes, so a deck still waiting for Instagram went out with the newer one's.
    // The Thai beaches deck approved on 27 Sep was published on 5 Oct under its own
    // caption and the cover of a Thai islands deck refused on 30 Sep, and the 30 Sep
    // northern lights deck was holding the 8 Oct one's slides when it was taken out of
    // the queue. Queued, staged and held all count as taken: their slides are on disk
    // waiting to be published.
    const id = deckId(built);
    // The slate inbox counts too: a deck waiting there for the next digest has its slides on disk.
    const taken = store.idInUse(id) || (inboxIds().has(id) ? 'inbox' : null);
    if (taken) return say(`⏭️ ${DECK_TAKEN[taken]} (${id}) - /deck שוב לרעיון אחר`);

    // Rendered for the chosen destination only, and staged owing just that one.
    const cand = await toDeckCandidate(built, { targets });

    // The proposal message has done its job. Removing it means the deck arrives
    // as one album and one approval card, with no stale "⏳ building" line left
    // above them contradicting the finished thing underneath.
    if (messageId) await bot.telegram.deleteMessage(chatId, messageId).catch(() => {});
    await stage(cand);

    // No summary message. It said slide count, style and search budget — and
    // the approval card above it already carries the first two in its header,
    // so it was a second notification to repeat what you were already reading.
    // The budget line goes to the log, where a number you check occasionally
    // belongs.
    console.log(
      `deck: staged ${built.slides.length} slides · style ${built.style}` +
        (built.short ? ` · asked for ${idea.want}` : '') +
        (searchConfigured() ? ` · ${searchRemaining()}/${searchBudget()} searches left today` : ' · no search')
    );
  } catch (e) {
    console.error('deck failed:', e);
    // The dropped list is the useful part of a failure here: "nothing had an
    // official page" and "the search budget ran out" look identical otherwise.
    const why = e.deck?.dropped?.length
      ? ['', ...e.deck.dropped.slice(0, 5).map((d) => `   ✗ ${d.place}: ${String(d.why).slice(0, 90)}`)].join('\n')
      : '';
    await say(notify.withDetail(`❌ בניית המצגת נכשלה${why}`, e));
  }
}

/**
 * What a working connection needs, and the two ways to get one.
 *
 * NOT a link. An earlier version of this printed an authorize URL built here,
 * and it could never have worked: the website's callback mints its own `state`,
 * stores it, and checks the one that comes back matches. A link built anywhere
 * else carries a state that callback never issued, so it lands on
 * "הבקשה לא אומתה" every time — which is the callback doing its job.
 *
 * So the bot cannot hand out a browser link. What it can do is say precisely
 * which scopes it needs, because that is the fact that lives on this side: the
 * post mode decides the scope, and the bot is what chooses the post mode.
 */
bot.command('tiktok_connect', (ctx) => {
  const missing = tiktokMissingScopes({ draft: true });
  ctx.reply(
    [
      missing.length
        ? `🔴 החיבור הנוכחי חסר: ${missing.join(', ')}`
        : '✅ החיבור הנוכחי כולל את כל ההרשאות הדרושות',
      '',
      'ההרשאות הדרושות, בדיוק כך:',
      TIKTOK_SCOPES.join(','),
      '',
      'דרך 1 - לתקן את הדף באתר:',
      'ב-/tiktok/connect, הפרמטר scope בקישור ההרשאה צריך להיות המחרוזת שלמעלה.',
      'רק האתר יכול לייצר state שה-callback שלו יקבל, ולכן רק הוא יכול לסיים חיבור בדפדפן.',
      '',
      'דרך 2 - מהטרמינל ב-VPS, עובד עכשיו:',
      'npm run tiktok-token',
      'הסקריפט מדפיס קישור עם ההרשאות הנכונות. פתחו, אשרו, ואז העתיקו את כל',
      'הכתובת מהדפדפן והדביקו בטרמינל. דף ה-callback יראה שגיאת state - זה צפוי,',
      'והקוד עדיין תקף כי הדף לא עשה בו שימוש.',
    ].join('\n'),
    { link_preview_options: { is_disabled: true } }
  );
});

bot.command('tiktok', async (ctx) => {
  if (!tiktokConfigured()) {
    return ctx.reply(
      'טיקטוק לא מחובר.\nהגדר TIKTOK_CLIENT_KEY ו-TIKTOK_CLIENT_SECRET ו-TIKTOK_REDIRECT_URI ב-.env, ואז npm run tiktok-token'
    );
  }

  const health = store.targetHealth('tiktok');
  const hours = tiktokHoursLeft();
  const refreshDays = tiktokRefreshDaysLeft();

  // Everything knowable without asking TikTok anything comes first, for the
  // same reason /igquota does it: when the API refuses, the token state is the
  // first thing you want next to the refusal, not after it.
  const local = [];
  if (hours != null) {
    local.push(
      hours > 0
        ? `🔑 טוקן הגישה תקף עוד ${hours} שעות (מתחדש אוטומטית)`
        : `🔑 טוקן הגישה פג - יתחדש בפרסום הבא, או npm run tiktok-token`
    );
  }
  if (refreshDays != null) local.push(`🔁 טוקן הרענון תקף עוד ${refreshDays} ימים`);

  // The scopes, which nothing reported until a post failed on one. The stored
  // token has carried them all along; they were simply never read back, so a
  // connection that could not publish looked identical to one that could until
  // TikTok said otherwise at init.
  const granted = store.getTikTokToken()?.scope;
  if (granted) {
    local.push(`🔐 הרשאות: ${granted}`);
    // Decks go out as drafts, so video.upload is the one that matters.
    const missing = tiktokMissingScopes({ draft: true });
    if (missing.length) {
      local.push(
        `🔴 חסר: ${missing.join(', ')} - פרסום ייכשל עד חיבור מחדש.`,
        '   רענון טוקן לא מוסיף הרשאות; צריך אישור חדש מול טיקטוק.'
      );
    }
  }
  if (health.lastOkAt) local.push(`✅ פורסם לאחרונה לפני ${notify.humanDuration(Date.now() - health.lastOkAt)}`);
  else local.push('⚪ עוד לא פורסם לטיקטוק מהמכונה הזו');
  if (health.failures) local.push(`⚠️ ${health.failures} כשלונות ברצף`);

  try {
    const info = await creatorInfo();
    const levels = info.options.map(privacyHe).join(', ') || 'לא התקבלו';
    const audit =
      info.options.length === 1 && info.options[0] === 'SELF_ONLY'
        ? '\n⚠️ רק פרסום פרטי זמין - זה מה שאפליקציה לפני אישור (audit) מקבלת'
        : '';
    ctx.reply([`🎵 @${info.username || '?'}`, `🔒 רמות פרטיות זמינות: ${levels}${audit}`, ...local].join('\n'));
  } catch (e) {
    ctx.reply([`🔴 ${describeTikTokError(e)}`, '', ...local].join('\n'));
  }
});

/**
 * Per-destination health, and what is holding anything back.
 *
 * The report that did not exist while TikTok never once published. /status
 * carries a health line, but it is one line among twenty and it reads as
 * healthy whenever *something* went out — which stayed true the whole time,
 * because Telegram and Instagram were fine.
 *
 * Union of the configured destinations and every destination with a stored
 * record, so one that has been switched off while broken still reports rather
 * than vanishing from the list that would have explained it.
 */
bot.command('health', (ctx) => {
  const targets = [...new Set([...liveTargets(), ...store.healthTargets()])];
  const rows = targets.map((target) => ({
    target,
    ...store.targetHealth(target),
    // The stored flag, not the applied one: a destination inside its cooldown
    // and a destination due a probe are different answers to "why is nothing
    // going out", and isDegraded() alone cannot tell them apart.
    degraded: store.isDegradedLatched(target),
    recoveryDueAt: store.recoveryDueAt(target),
  }));

  const extra = [];
  if (tiktokConfigured()) {
    const cap = TIKTOK_DAILY_CAP();
    const used = store.tiktokPostsInLast24h();
    extra.push(`🎵 טיקטוק: ${used}/${cap} פוסטים ב-24 שעות האחרונות`);
    if (used >= cap) {
      const freesAt = store.tiktokCapFreesAt();
      if (freesAt) extra.push(`   המכסה מתפנה בעוד ${notify.humanDuration(Math.max(0, freesAt - Date.now()))}`);
    }
    const hours = tiktokHoursLeft();
    if (hours != null) extra.push(`   🔑 טוקן גישה: ${hours} שעות`);
  }
  if (store.heldCount()) extra.push(`📥 ${store.heldCount()} פוסטים מוחזקים · /held · /retry`);
  if (store.queueSize()) extra.push(`📦 ${store.queueSize()} בתור`);

  ctx.reply(notify.healthReport(rows, extra));
});

/**
 * What the rotation builds and in what proportion.
 *
 * ITS OWN COMMAND BECAUSE THE WEIGHTS ARE RELATIVE AND THE SHARE IS NOT OBVIOUS.
 * Somebody who edits one weight in post-config.json has changed every share, and the
 * only honest way to see what they did is to have the program print it. The run
 * history is printed with it, because "never three in a row" is a rule about the
 * recent past and this is the recent past.
 */
bot.command('formats', (ctx) => {
  const { rotation } = postConfig().formats;
  const shares = mixShares();
  const recent = store.formatHistory().slice(0, 8);
  const lines = [
    rotation.on
      ? `🎛️ הסבב פעיל · ${slotsPerDay()} פוסטים ביום · לא יותר מ-${rotation.maxRun} מאותו פורמט ברצף`
      : '🎛️ הסבב כבוי - כל פורמט רץ על המונה היומי שלו',
    '',
  ];
  for (const s of shares) {
    lines.push(`${s.he.padEnd(10)} ${(s.share * 100).toFixed(0).padStart(3)}%  ${s.id}`);
  }
  const off = postConfig().formats.mix.filter((f) => f.weight === 0);
  if (off.length) lines.push('', `כבויים: ${off.map((f) => f.id).join(', ')}`);
  if (rotation.on) {
    lines.push('', `משבצות היום: ${slotsToday}/${slotsPerDay()}`);
    // The formats sitting out after a failed build, which is the answer to "why has
    // it not offered a gems reel since lunch" that nothing else here gives.
    const benched = benchedFormats();
    if (benched.length) lines.push(`נכשלו לאחרונה ומחכים ${FORMAT_BENCH_MS / 3_600_000} שעות: ${benched.join(', ')}`);
  }
  lines.push('', recent.length ? `אחרונים: ${recent.join(' · ')}` : 'עוד לא נבנה כלום בסבב הזה');
  if (!rotation.on) lines.push('', 'להפעלה: formats.rotation.on ב-post-config.json');
  return ctx.reply(lines.join('\n'));
});

bot.command('help', (ctx) =>
  ctx.reply(
    [
      'מסלול אחד: התוכנית היומית ב-08:00, אישור אחד, ואז Zernio מפרסם. כל מה שנבנה בפקודה נכנס לתוכנית של הבוקר הבא.',
      '',
      'פקודות:',
      '/run - סבב איסוף עכשיו',
      '/run <מספר> - סבב עם יעד גדול יותר, עוקף מכסות (מדווח מה נעקף)',
      '/redo - שכח מה כבר נראה והרץ שוב (לבדיקת שינויים בעיצוב/נוסח)',
      '/status - סטטוס מלא',
      '/health - בריאות כל יעד בנפרד, והשגיאה האחרונה',
      '/pending - רשימת הממתינים לאישור',
      '/resend - שולח שוב את כרטיסי האישור (אם לא הגיעו)',
      '/queue - מה בתור, לפי הסדר, ממוספר',
      '/next - מפרסם את הבא בתור',
      '/post <מספר> - מפרסם אחד מסוים מהתור, מדלג על הסדר',
      '/held - פוסטים מאושרים שממתינים ליעד שנפל',
      '/retry - אחרי שתיקנת: מחזיר אותם לתור',
      '/clear_held - מוותר על המוחזקים ומסמן את היעדים כתקינים',
      '/why [n] - מה נפסל ולמה',
      '/mix - תמהיל הנושאים שפורסמו',
      '/report - דירוג הפורמטים לפי שמירות ושיתופים ביחס לצפיות, לא לפי לייקים',
      '/report 30 - חלון ארוך יותר · /report fetch - מושך מספרים לפני',
      '/report hooks - דירוג פתיחים ופורמטים לפי לייקים לצפייה, עם הצפיות לידם',
      '/report covers - מבחן הקאברים: כמה עברו 1,000 צפיות, ולייקים/שמירות/שיתופים ל-1,000, לפי סגנון וסוג פתיח',
      '   שני הדירוגים נכונים ומודדים דברים שונים: שמירות אומרות אם הפוסט כלי,',
      '   לייקים לצפייה אומרים אם הוא קיים את ההבטחה שבזכותה הוא הוצג',
      '/views - מה פורסם לאחרונה, ממוספר, עם המספרים שכבר נרשמו',
      '/views 1 559 21 watch=3.1 full=5.03 - זמן צפייה ואחוז צפייה מלאה, אלה שהדירוג רץ עליהם',
      '   היעד: 60% מהאורך בזמן צפייה, 30% צפייה מלאה. האורך נלקח מהלוג לבד',
      '/views 1 1919 9 1 0 - צפיות, לייקים, שמירות, שיתופים לפוסט מספר 1',
      '   טיקטוק לא נותן את המספרים האלה ב-API, אז הם נרשמים ביד. הדירוג מעדיף אותם',
      '   על אינסטגרם, כי לשם הפוסטים מכוונים',
      '/sources - רשימת המקורות',
      '/igquota - מכסת אינסטגרם',
      '/usage - כמה טוקנים נשרפו ועל מה, לפי סוג פוסט',
      '/tiktok_connect - קישור חיבור לטיקטוק עם ההרשאות הנכונות',
      '/deck - מציע רעיון למצגת',
      '/deck 5 - חמישה רעיונות בבת אחת (עוקף את המכסה היומית)',
      '/deck Kyoto temple - רעיון על יעד מסוים',
      '/deck free <בקשה> - מצגת חופשית: שמות ותמונות, בלי עובדות מאומתות',
      '/deck <מקום> <קטגוריה> - מצגת מוזמנת, למשל: /deck Prague museum',
      '',
      '/make - פוסט אחד מחמשת הסוגים. הסבב בוחר סוג, מראה, יחס וכיתוב',
      '/make רומא - יעד מסוים, הסבב בוחר את השאר',
      '/make verdict סנטוריני - סוג מסוים',
      '/make plan notes 5 פראג - סוג, מראה, מספר ימים ויעד',
      '   סוגים: plan (מסלול) · list (רשימה ארוכה) · instead (במקום) · verdict (שווה או לא) · map (מפה)',
      '   מראה: route · notes (למסלול) · label (לכולם) · sheet (ל-verdict ול-instead)',
      '   יחס: tall (9:16) · phone (3:4)',
      "   מה שהבוט מזהה נבלע כמשתנה, מה שנשאר הוא היעד - אז /make new york עובד",
      '   list הולך לטיקטוק בלבד: 21 שקופיות לא נכנסות לקרוסלה של אינסטגרם',
      '   instead לוקח את האלטרנטיבות מאותה מדינה לבד',
      '',
      '/tiktok - חיבור טיקטוק, טוקנים ורמות פרטיות',

      '/trip - מסלול שנכתב ב-AI, כמצגת: יעד שלא היה לאחרונה',
      '/trip רומא - מסלול ליעד מסוים',
      '/trip רומא 5 - ולמספר ימים מסוים',
      '/trip פראג 5 1200 - ועם תקציב: הכל כלול, טיסה ולינה ואוכל ותחבורה וכניסות',
      '   השער הוא 600 ₪. מספר קטן ממנו הוא ימים, גדול ממנו הוא תקציב',
      '/clip - קליפ אחד. שלוש צורות מתחלפות בסבב',
      '/postcard - גלויות: 4 מקומות מהעמוד, שם על כל שוט',
      '/guide - מדריך מדובב: קול על תמונות, עם כתוביות',
      '/postcard - גלויות: 4 מקומות מהעמוד, שם על כל שוט',
      '/postcard פראג - גלויות ליעד מסוים',
      '   חתוך: 4-5 מקומות שונים, שם של מקום על כל אחד',
      '   רצף: 12 שוטים של מקום אחד, 1.5ש׳ כל אחד, שורה אחת שלא מתחלפת',
      '   בודד: שוט אחד, 8ש׳, שורה אחת שלא מתחלפת',
      '/clip 3 - שלושה בבת אחת',
      '/clip cuts · /clip montage · /clip held - לבחור צורה במקום לחכות לתורה',
      '   (גם בעברית: /clip חתוך · /clip רצף · /clip בודד)',
      '',
      '/gems - ג׳מים: 8-9 שניות, פתיח עם לולאה פתוחה, 3 שוטים עם שם מקום ומונה',
      '   חיתוך ראשון ב-1.6ש׳, הפתיח נשאר ככותרת, שאלה על השוט האחרון',
      '/gems nohook - בלי קריאה למודל, רק התבניות מהקונפיג',
      '   הפתיח נבחר מתוך 10 מועמדים, מדורגים לפי ספציפיות, סקרנות ויושר',
      '   מקום שהוזכר בפוסט בשבועיים האחרונים לא חוזר',
      '/before - לפני שמזמינים: רילס על יעד אחד, עובדה מהעמוד על כל שוט',
      '/before רומא - ליעד מסוים',
      '   מחיר ליום, מתי לטוס, מה להזמין מראש ומה פחות טוב, 11-16 שניות',
      '/formats - התמהיל: מה הסבב בונה ובאיזה יחס, ומה היה לאחרונה',
      '/reel <מספר> - מקודד פוסט ממתין לסרטון אנכי אחד, בלי לשנות את הקרוסלה',
      '/clear_pending',
      '',
      '',
      'מסלול AI הוא הצעה, לא עובדות מאומתות: אין ציטוטים מאחוריו והמחירים הם',
      'הערכה. הכרטיס מדפיס את כל המסלול כדי שאפשר יהיה לקרוא לפני שמאשרים.',
      '',
      'אפשר גם להדביק כתובת של מקור ראשוני והיא תיבדק ותיכתב.',
      '',
      ...(adminServer
        ? [
            'אותן החלטות קיימות גם באתר הניהול, ומי שמאשר שם מדווח כאן בשמו.',
            'שני הערוצים עובדים על אותו התור - מה שאושר כאן נעלם שם ולהפך.',
          ]
        : []),
    ].join('\n')
  )
);

// ---------------------------------------------------------------------------
// Timers
// ---------------------------------------------------------------------------

// The local date, not the UTC one. `toISOString()` would roll the day over at
// 03:00 Israel time and hand you a fresh daily quota in the middle of the night.
const localDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Hard ceiling on how many cards a day may put in front of you, whatever you do
 * with them.
 *
 * Rejecting a card gives its quota slot back, which is right — a card you turned
 * down is not one of "the best two or three a day", and without the refund three
 * rejections at breakfast guaranteed a day with no posts. But a refund with no
 * ceiling is its own failure: on a day you reject everything, every gather tops
 * the queue back up, and twenty cards a day is exactly how a human gate quietly
 * turns into a rubber stamp.
 */
const offerCeiling = () =>
  Math.max(dailyTarget(), Number(process.env.DAILY_OFFER_CEILING || dailyTarget() * 3));

/**
 * How many more cards today may stage — the smaller of the two limits above.
 *
 * `live` is what is still standing: staged-and-awaiting-you, or approved. Those
 * are the ones that count as today's two or three.
 */
function remainingToday(day) {
  const offered = store.stagedToday(day);
  const live = offered - store.rejectedToday(day);
  return Math.min(dailyTarget() - live, offerCeiling() - offered);
}

/**
 * The alarm that should have caught this and did not.
 *
 * It measured from an in-memory `lastStagedAt` that started as null and was only
 * ever set by a successful staging, behind an `if (lastStagedAt)` guard — so a
 * bot that staged nothing, which is the whole point of the alarm, skipped the
 * check forever, and any restart reset it.
 *
 * It also asked whether anything published, globally. That is the wrong
 * question when there is more than one destination: Telegram publishing every
 * day kept the answer yes while Instagram was blocked at the API and had not
 * published in days. The question is per destination.
 */
function quietCheck() {
  // OFF BY DEFAULT. It told you the bot had been quiet, which is a thing you can see by
  // looking at the chat, and it arrived exactly when there was nothing to act on. Set
  // QUIET_ALERT_HOURS to a number to turn it back on; the logic below is unchanged and
  // still correct for the case where somebody wants it.
  const hours = Number(QUIET_ALERT_HOURS);
  if (!Number.isFinite(hours) || hours <= 0) return;
  const limitMs = hours * 3_600_000;

  const stagedAt = store.lastStagedAt();
  const stagedAgo = Date.now() - (stagedAt ?? bootedAt);

  // A destination with no success on record has never worked on this install, so
  // it measures from boot rather than opting out — never-worked is the loudest
  // case, not an exemption.
  // liveTargets, not publishTargets: a configured Telegram channel receives
  // nothing now, so its lastOkAt is null forever and it would be reported dark
  // from boot onwards, every hour, with no way to ever clear it.
  const darkTargets = liveTargets()
    .map((target) => {
      const okAt = store.lastOkAt(target);
      return { target, ago: Date.now() - (okAt ?? bootedAt), ever: okAt != null };
    })
    .filter((t) => t.ago >= limitMs)
    .map((t) => ({ target: t.target, hoursAgo: Math.floor(t.ago / 3_600_000), ever: t.ever }));

  if (stagedAgo < limitMs && !darkTargets.length) {
    quietAlertSent = false;
    return;
  }
  if (quietAlertSent) return;
  quietAlertSent = true;

  notify
    .send(
      bot.telegram,
      staging,
      notify.quietAlert({
        hours,
        stagedHoursAgo: Math.floor(stagedAgo / 3_600_000),
        everStaged: stagedAt != null,
        darkTargets,
        stagingSize: store.stagingSize(),
        queueSize: store.queueSize(),
        heldCount: store.heldCount(),
      })
    )
    .catch(() => {});
}

function tick() {
  const now = new Date();
  const day = localDay(now);
  const hour = now.getHours();

  // The daily slate has its own clock (src/slate/plan.js) and ignores RUN_HOUR:
  // its digest goes at slate.digestAt, its posts at their slot times.
  runSlate(now.getTime()).catch((e) => console.error('slate error:', e.message));
  runTrends(now.getTime()).catch((e) => console.error('trends error:', e.message));

  // Gather through the day rather than once at RUN_HOUR.
  //
  // One pass a day meant a source publishing at 14:00 waited until 11:00 the
  // next morning, and the only way to see it sooner was to type /run. Cards
  // should arrive when the news does; you approve them when you have time.
  //
  // Three things keep that from becoming a firehose:
  //   - a daily cap on what is standing plus a hard ceiling on what is offered
  //     (see remainingToday), so "the best two or three a day" stays true no
  //     matter how many times it looks, and rejecting the morning's three does
  //     not end the day;
  //   - quiet hours, so nothing arrives overnight;
  //   - the gather itself is free, and it costs a drafting call only when
  //     something genuinely new survives ranking.
  const inHours = hour >= Number(RUN_HOUR) && hour < Number(GATHER_UNTIL_HOUR);
  const remaining = remainingToday(day);
  const due = Date.now() - lastGatherAt >= gatherIntervalMs;

  // WITH THE SLATE ON, IT IS THE ONLY THING THAT MAKES POSTS. The owner's order of
  // 12 Oct 2026: one pipeline, the 08:00 digest and then Zernio. Every timer below
  // made posts that arrived as approval cards of their own (deck ideas, the format
  // rotation's reels, the news gather), so with the slate on none of them runs: the
  // slate builds the day's slideshows and videos, and anything built by a command
  // waits for the next digest (see stage). Switch the slate off and they all come back.
  const slateOn = postConfig().slate.on;

  // The tokens are refreshed once a day whatever else runs. This used to ride on
  // the day's first gather, which does not happen while the slate is on.
  if (inHours && day !== lastRunDay) {
    lastRunDay = day;
    maybeRefreshIgToken().catch(() => {});
    maybeRefreshTikTokToken().catch(() => {});
  }

  // Deck ideas, on the same rhythm as cards and in the same hours. Only the
  // idea — nothing is built until you tap. Spaced by the gather interval so
  // they arrive through the day rather than three at once at 08:00.
  if (deckDay !== day) {
    deckDay = day;
    decksToday = 0;
  }
  if (
    !slateOn &&
    inHours &&
    DECKS_PER_DAY > 0 &&
    decksToday < DECKS_PER_DAY &&
    decksWaiting() < DECK_BACKLOG_MAX &&
    Date.now() - lastDeckSuggestAt >= gatherIntervalMs
  ) {
    lastDeckSuggestAt = Date.now();
    decksToday += 1;
    suggestDeck().catch((e) => console.error('deck suggestion failed:', e.message));
  }

  // THE FORMAT ROTATION, WHICH OWNS THE NEXT FOUR BLOCKS WHEN IT IS ON.
  //
  // One slot, filled by whichever format the weights in post-config.json draw. The
  // four independent counters below are what it replaces, and they are still here and
  // still correct: `formats.rotation.on: false` and the account goes back to two
  // posts, one postcard, one guide and no clips a day, decided by nobody.
  //
  // THE NUMBER OF SLOTS IS THOSE COUNTERS ADDED UP, not a new setting. The brief that
  // asked for this mix also said not to change posting times or frequency, and the
  // easiest way to break the second half while doing the first is to invent a second
  // place that decides how much goes out. See slotsPerDay in src/formats/rotation.js.
  //
  // A FORMAT WHOSE QUEUE IS FULL DOES NOT CONSUME THE SLOT. The backlog caps are the
  // ones each kind already had, and the slot is left for the next tick rather than
  // spent on a format that cannot be staged: three reels standing unapproved is a
  // queue somebody has stopped reading, which is exactly what CLIP_BACKLOG_MAX means.
  if (rotationOn() && !slateOn) {
    if (slotDay !== day) {
      slotDay = day;
      slotsToday = 0;
    }
    const slots = slotsPerDay();
    if (inHours && slots > 0 && slotsToday < slots && Date.now() >= nextSlotAt) {
      const format = pickFormat({ exclude: benchedFormats() });
      const room =
        !format ? false : format.kind === 'post' ? postsWaiting() < POST_BACKLOG_MAX : clipsWaiting() < CLIP_BACKLOG_MAX;
      if (format && room) {
        nextSlotAt = Date.now() + gatherIntervalMs;
        slotsToday += 1;
        // Recorded at CHOICE rather than at success, which is what the run limit
        // needs: a build that failed still means the rotation chose that format, and
        // a history that only recorded successes would offer the same format again
        // immediately after it failed twice.
        store.noteFormat(format.id);
        buildFormat(format.id).catch((e) => {
          console.error(`${format.id} suggestion failed:`, e.message);
          // THE SLOT IS GIVEN BACK, AND THIS IS A REAL CHANGE FROM THE COUNTERS.
          //
          // Each per-kind counter incremented before its build and never rolled back,
          // so a postcard reel that could not be built cost the day its postcard.
          // That was survivable when the four counters were independent and each was
          // one post; under the rotation the gems reel is half the slots and it is
          // the format that fails most, because it needs three places a vision judge
          // will commit to and some mornings the footage does not have them.
          slotsToday = Math.max(0, slotsToday - 1);
          // AND IT IS GIVEN BACK SOON, TO A DIFFERENT FORMAT.
          //
          // The retry used to wait a full gather interval, two hours, so that it would
          // not "run straight into the same empty search". It ran into it anyway, two
          // hours later: the draw was free to pick the format that had just failed, and
          // the gems reel is 40% of the draw. The production log had nine gems
          // failures, seven of them inside one stretch of twelve builds, and all nine
          // named the same unplaceable clip. A day of 14 hours has room for seven
          // tries, so a slot that failed twice was usually a slot lost.
          //
          // So the format that failed sits out FORMAT_BENCH_HOURS, and the slot is
          // drawn again in SLOT_RETRY_MINUTES from what is left. Same number of slots,
          // same daily total; a failure now costs a quarter of an hour instead of a
          // post.
          formatFailedAt.set(format.id, Date.now());
          nextSlotAt = Date.now() + SLOT_RETRY_MS;
        });
      }
    }
  }

  // THE FIVE POST TYPES, on the same rhythm as everything else.
  //
  // This is the account's main output now, so it is the one with the highest daily
  // count and the one the other three are paced around. Built rather than proposed,
  // like a clip: a proposal card for "a plan post about Prague" asks you to decide on
  // something you cannot see, and the whole difficulty with these formats is visual.
  //
  // The rotation picks the type, the look, the frame and the caption shape, and refuses
  // whatever the last few posts used - see src/posts/types.js. Nothing here chooses any
  // of that, which is deliberate: a timer that also made editorial decisions would be
  // two things to reason about at once.
  if (postDay !== day) {
    postDay = day;
    postsToday = 0;
  }
  if (
    !rotationOn() &&
    !slateOn &&
    inHours &&
    POSTS_PER_DAY > 0 &&
    postsToday < POSTS_PER_DAY &&
    postsWaiting() < POST_BACKLOG_MAX &&
    Date.now() - lastPostSuggestAt >= gatherIntervalMs
  ) {
    lastPostSuggestAt = Date.now();
    postsToday += 1;
    suggestPost(null, {}).catch((e) => console.error('post suggestion failed:', e.message));
  }

  // Hidden gems reels, on their own counter, which is zero unless the rotation is
  // off. See GEMS_PER_DAY for why the counter exists at all.
  if (gemsDay !== day) {
    gemsDay = day;
    gemsToday = 0;
  }
  if (
    !rotationOn() &&
    !slateOn &&
    inHours &&
    GEMS_PER_DAY > 0 &&
    gemsToday < GEMS_PER_DAY &&
    clipsWaiting() < CLIP_BACKLOG_MAX &&
    Date.now() - lastGemsAt >= gatherIntervalMs
  ) {
    lastGemsAt = Date.now();
    gemsToday += 1;
    suggestGems().catch((e) => console.error('gems suggestion failed:', e.message));
  }

  // Clips, same hours and same spacing. Built rather than proposed — see the
  // note at CLIPS_PER_DAY — so the guard counts what is already staged and
  // waiting rather than unanswered proposals.
  if (clipDay !== day) {
    clipDay = day;
    clipsToday = 0;
  }
  if (
    !rotationOn() &&
    !slateOn &&
    inHours &&
    CLIPS_PER_DAY > 0 &&
    clipsToday < CLIPS_PER_DAY &&
    clipsWaiting() < CLIP_BACKLOG_MAX &&
    Date.now() - lastClipSuggestAt >= gatherIntervalMs
  ) {
    lastClipSuggestAt = Date.now();
    clipsToday += 1;
    suggestClip().catch((e) => console.error('clip suggestion failed:', e.message));
  }

  // POSTCARDS, ON THEIR OWN BUDGET.
  //
  // Counted separately from clips rather than sharing CLIPS_PER_DAY, because the two
  // are paused and promoted independently and for different reasons. The three stock
  // shapes are paused at the owner's instruction; this shape is the one the owner asked
  // to promote after a reference video of it performed. Sharing a counter would mean
  // un-pausing the stock shapes to run postcards, which is the opposite of both asks.
  if (postcardDay !== day) {
    postcardDay = day;
    postcardsToday = 0;
  }
  if (
    !rotationOn() &&
    !slateOn &&
    inHours &&
    POSTCARDS_PER_DAY > 0 &&
    postcardsToday < POSTCARDS_PER_DAY &&
    clipsWaiting() < CLIP_BACKLOG_MAX &&
    Date.now() - lastPostcardAt >= gatherIntervalMs
  ) {
    lastPostcardAt = Date.now();
    postcardsToday += 1;
    suggestPostcard().catch((e) => console.error('postcard suggestion failed:', e.message));
  }

  // Narrated guides, on their own budget for the same reason postcards are: the three
  // paused stock shapes, the postcard reel and the guide are three different decisions
  // and sharing a counter would couple them.
  if (guideDay !== day) {
    guideDay = day;
    guidesToday = 0;
  }
  if (
    !rotationOn() &&
    !slateOn &&
    inHours &&
    GUIDES_PER_DAY > 0 &&
    guidesToday < GUIDES_PER_DAY &&
    clipsWaiting() < CLIP_BACKLOG_MAX &&
    Date.now() - lastGuideAt >= gatherIntervalMs
  ) {
    lastGuideAt = Date.now();
    guidesToday += 1;
    suggestGuide().catch((e) => console.error('guide suggestion failed:', e.message));
  }

  if (!slateOn && inHours && remaining > 0 && due) {
    lastGatherAt = Date.now();
    // THE TIMER NEVER ANNOUNCES. It used to report the first pass of each day,
    // on the reasoning that the later ones were routine; the first one is
    // routine too. A gather that produced cards announces itself perfectly well
    // by sending the cards, and a gather that produced none is a report saying
    // nothing happened, which is the definition of a message you learn to
    // ignore. /run still reports, because a run you asked for is a question you
    // are waiting on an answer to, and /status answers the same question at any
    // other time.
    doRun({ target: remaining, announce: false }).catch((e) => console.error('gather failed:', e.message));
  }

  quietCheck();
}

function sendRejectDigest() {
  if (REJECT_NOTIFY !== 'digest' || !rejectQueue.length) return;
  const items = rejectQueue;
  rejectQueue = [];
  return notify.send(bot.telegram, staging, notify.rejectDigest(items, REJECT_DIGEST_HOURS));
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The admin site's half of the bridge
// ---------------------------------------------------------------------------
//
// Everything the site can do, as one object handed to the server. The server
// does routing, auth and JSON and knows nothing about posting; this knows nothing
// about HTTP. See the long note at the top of src/admin/server.js for why the two
// live in ONE process rather than two.
//
// Every action here is the SAME function the Telegram handler calls. That is the
// whole point of the extraction above: "approve" cannot come to mean two
// different things, because there is only one of it.
//
// WHAT HAPPENS ON THE SITE IS ANNOUNCED IN TELEGRAM. Not as a courtesy — as the
// only way the two channels can be trusted together. A card that quietly left the
// approval queue is indistinguishable from a bug, and the owner reads Telegram.

const adminOps = {
  mediaDir: () => cardOutputDir(),

  async state() {
    const day = localDay(new Date());
    const dayAgo = Date.now() - 24 * 3_600_000;
    const recent = activity.filter((a) => a.ts >= dayAgo);
    const rejectedByReason = {};
    for (const r of rejectLog.filter((r) => r.ts >= dayAgo)) {
      rejectedByReason[r.reason] = (rejectedByReason[r.reason] || 0) + 1;
    }
    const healthTargets = [...new Set([...liveTargets(), ...store.healthTargets()])];

    return {
      // Called with explicit arguments rather than passed straight to `.map`.
      // Both take an options object last, and `.map` would hand them the index
      // and the array — which happens to be harmless today and is the kind of
      // thing that stops being harmless the moment an option is added.
      pending: store.stagingItems().map((row) => stagedView(row)),
      slate: postConfig().slate.on ? slateView() : null,
      proposals: store.proposalItems().map(({ key, proposal }) => ({
        key,
        text: proposalMessage(proposal.idea),
        title: proposal.idea?.titleHe || '',
        proposedAt: proposal.proposedAt || null,
      })),
      queue: store.queuedItems().map((c, i) => queuedView(c, i)),
      // The Hebrew is added here because targetsHe lives with the bot's other
      // wording, and views.js is meant to stay free of anything but the shape.
      held: store.heldItems().map((h, i) => ({ ...heldView(h, i), missingHe: targetsHe(h.targets || []) })),
      // The same report /status prints, as text, for the same reason `text` is on
      // a staged card: one rendering, not two.
      status: notify.statusReport({
        sourceCount: enabledSources().length,
        stagingSize: store.stagingSize(),
        queueSize: store.queueSize(),
        gathered: recent.filter((a) => a.type === 'run').reduce((s, a) => s + (a.gathered || 0), 0),
        staged: recent.filter((a) => a.type === 'staged').length,
        rejected: recent.filter((a) => a.type === 'rejected').length,
        rejectedByReason,
        publishedToday: store.publishedToday(),
        lastRunAgoMs: lastRunAt ? Date.now() - lastRunAt : null,
        postIntervalMinutes: POST_INTERVAL_MINUTES,
        stagedToday: store.stagedToday(day) - store.rejectedToday(day),
        rejectedToday: store.rejectedToday(day),
        remainingToday: remainingToday(day),
        dailyTarget: dailyTarget(),
        nextGatherInMin: Math.max(0, Math.round((gatherIntervalMs - (Date.now() - lastGatherAt)) / 60000)),
        heldCount: store.heldCount(),
        targetHealth: Object.fromEntries(liveTargets().map((t) => [t, store.targetHealth(t)])),
        targets: liveTargets(),
      }),
      health: notify.healthReport(
        healthTargets.map((target) => ({
          target,
          ...store.targetHealth(target),
          degraded: store.isDegradedLatched(target),
          recoveryDueAt: store.recoveryDueAt(target),
        })),
        []
      ),
      usage: usageReport(),
      // The budgets and the backlog caps, which are the answer to "why is nothing
      // being suggested" and are invisible in every other view.
      budgets: {
        cards: { today: store.stagedToday(day) - store.rejectedToday(day), perDay: dailyTarget() },
        decks: { today: decksToday, perDay: DECKS_PER_DAY, waiting: decksWaiting(), max: DECK_BACKLOG_MAX },
        clips: { today: clipsToday, perDay: CLIPS_PER_DAY, waiting: clipsWaiting(), max: CLIP_BACKLOG_MAX },
        clipShapes: store.clipShapeHistory().slice(0, 6),
      },
    };
  },

  async evidence(key) {
    const cand = store.getStaging(key);
    if (!cand) return { ok: false, said: 'כבר טופל' };
    return { ok: true, text: evidenceReport(cand) };
  },

  // The day's slate: the same two functions the Telegram buttons call, announced
  // in the chat under the admin's name, and the digest redrawn either way.
  slate() {
    return { ok: true, slate: slateView() };
  },

  async approveSlate({ by }) {
    const res = approveSlate(israelDate(), { by });
    if (!res.ok) return res;
    await refreshSlateDigest(res.slate);
    await notify.send(bot.telegram, staging, `🌐 ${by} אישר באתר את התוכנית היומית: ${res.said}`).catch(() => {});
    return { ok: true, said: res.said };
  },

  async skipSlate(n, { by }) {
    const res = skipInSlate(israelDate(), n, { by });
    if (!res.ok) return res;
    await refreshSlateDigest(res.slate);
    await notify.send(bot.telegram, staging, `🌐 ${by} דילג באתר: ${res.said}`).catch(() => {});
    return { ok: true, said: res.said };
  },

  async approve(key, { by }) {
    const res = approveStaged(key, { by });
    if (!res.ok) return res;
    // The Telegram card is closed from here, saying who did it, because a card
    // that vanishes with no explanation reads as a fault. Awaited so a failure to
    // edit is logged before the response goes out, not after.
    await closeCardElsewhere(res.cand, `${res.said} · באתר · ${by}`);
    await notify
      .send(bot.telegram, staging, `🌐 ${by} אישר באתר: ${res.cand.headline}\n${res.said}`)
      .catch(() => {});
    return { ok: true, said: res.said };
  },

  async reject(key, { by }) {
    const res = rejectStaged(key, { by });
    if (!res.ok) return res;
    await closeCardElsewhere(res.cand, `${res.said} · באתר · ${by}`);
    await notify.send(bot.telegram, staging, `🌐 ${by} דחה באתר: ${res.cand.headline}`).catch(() => {});
    return { ok: true, said: res.said };
  },

  async privacy(key) {
    const res = cyclePrivacy(key);
    if (!res.ok) return res;
    // The Telegram card prints the level it will publish at, so it has to be
    // rewritten — with its buttons intact, because the card is still undecided.
    const at = res.cand.approvalCard;
    if (at?.messageId) {
      const text = approvalMessage(res.cand);
      const markup = stagingButtons(key, res.cand);
      const edit = at.isPhoto
        ? bot.telegram.editMessageCaption(at.chatId, at.messageId, undefined, text, markup)
        : bot.telegram.editMessageText(at.chatId, at.messageId, undefined, text, markup);
      await edit.catch((e) => console.error(`admin: privacy edit failed - ${e.message}`));
    }
    return { ok: true, said: res.said, privacy: privacyHe(res.cand.tiktok.privacy) };
  },

  async retitle(key, headline, { by }) {
    const res = await retitleStaged(key, headline);
    if (!res.ok) return res;
    // Re-sent rather than edited: the old message carries the old image. The new
    // message id is recorded by resendCard, which is what keeps a later decision
    // pointing at the card actually on screen.
    await resendCard(key, res.cand).catch((e) => console.error(`admin: resend failed - ${e.message}`));
    await notify
      .send(bot.telegram, staging, `🌐 ${by} שינה כותרת באתר: ${res.cand.headline}`)
      .catch(() => {});
    return { ok: true, said: res.said, item: stagedView({ key, cand: res.cand }) };
  },

  async buildProposal(key, targets, { by }) {
    const proposal = store.getProposal(key);
    if (!proposal) return { ok: false, said: 'ההצעה הזו כבר לא ממתינה' };
    const want = Array.isArray(targets) && targets.length ? targets : ['instagram'];
    const legal = want.filter((t) => t === 'instagram' || t === 'tiktok');
    if (!legal.length) return { ok: false, said: 'יעד לא חוקי' };

    await notify
      .send(bot.telegram, staging, `🌐 ${by} אישר בנייה באתר: ${proposal.idea?.titleHe || key}`)
      .catch(() => {});
    // runOverridden for the same reason the button does it: an override does not
    // survive the wait for a decision, and a deck asked for by name must not be
    // judged by the repeat guards it was meant to step over.
    detach('בניית מצגת', () => runOverridden('/deck', () => buildProposal(key, staging, null, legal)));
    return { ok: true, said: `⏳ בונה · ${targetsHe(legal)}` };
  },

  async rejectProposal(key, { by }) {
    if (!store.getProposal(key)) return { ok: false, said: 'ההצעה הזו כבר לא ממתינה' };
    const title = store.getProposal(key)?.idea?.titleHe || key;
    store.clearProposal(key);
    await notify.send(bot.telegram, staging, `🌐 ${by} דחה הצעה באתר: ${title}`).catch(() => {});
    return { ok: true, said: '❌ נדחה' };
  },

  async publish(n, { by }) {
    const res = await publishQueued(n == null ? null : Number(n), { background: true });
    if (res.ok) {
      await notify.send(bot.telegram, staging, `🌐 ${by} פרסם באתר${res.headline ? `: ${res.headline}` : ''}`).catch(() => {});
    }
    return res;
  },

  async retryHeld({ by }) {
    const res = await retryHeldNow({ background: true });
    await notify.send(bot.telegram, staging, `🌐 ${by} לחץ retry באתר\n${res.said}`).catch(() => {});
    return res;
  },

  async clearHeld({ by }) {
    const res = clearHeldNow();
    if (res.ok) await notify.send(bot.telegram, staging, `🌐 ${by} ניקה מוחזקים באתר\n${res.said}`).catch(() => {});
    return res;
  },

  /**
   * Ask for something to be built.
   *
   * Every one of these is minutes of work and several are money, so they are
   * detached and the answer is "started". The outcome arrives as a staged card in
   * both channels, which is the only report that matters.
   */
  async build(body, { by }) {
    const what = String(body?.what || '').toLowerCase();
    const count = Math.min(5, Math.max(1, Number(body?.count) || 1));

    if (what === 'gather') {
      if (running) return { ok: false, said: '⏳ כבר רץ סבב איסוף' };
      await notify.send(bot.telegram, staging, `🌐 ${by} הריץ איסוף באתר`).catch(() => {});
      detach('סבב איסוף', () => runOverridden('/run', () => doRun({ announce: true })));
      return { ok: true, said: '⏳ מריץ סבב איסוף' };
    }

    if (what === 'clip') {
      const { clipShapeArg, buildClips } = await import('./src/video/clip.js');
      const shape = clipShapeArg(String(body?.shape || ''));
      await notify
        .send(bot.telegram, staging, `🌐 ${by} ביקש ${count} קליפ(ים) באתר${shape ? ` · ${shape}` : ''}`)
        .catch(() => {});
      // Billed by hand for the same reason the /clip command is: this reaches
      // buildClips without going through a wrapped job.
      detach('קליפים', () => forKind('clip', async () => {
        const { clips } = await buildClips({
          count,
          seen: clipFootageSeen(),
          shapes: shape ? Array.from({ length: count }, () => shape) : null,
          after: store.lastClipShape(),
        });
        spendClipFootage(clips);
        if (!clips.length) {
          await notify.send(bot.telegram, staging, '🎬 אין קליפ להציג').catch(() => {});
          return;
        }
        for (const clip of clips) await stage(clip);
      }));
      return { ok: true, said: `⏳ בונה ${count} קליפ(ים)` };
    }

    if (what === 'deck') {
      await notify.send(bot.telegram, staging, `🌐 ${by} ביקש הצעת מצגת באתר`).catch(() => {});
      detach('הצעת מצגת', () => runOverridden('/deck', () => suggestDecks(count, staging)));
      return { ok: true, said: '⏳ מכין הצעה' };
    }

    if (what === 'trip') {
      const asked = String(body?.dest || '').trim();
      const days = body?.days ? Number(body.days) : null;
      // The site has its own field for this rather than reusing the command's
      // parser: a form with a box labelled "תקציב" has nothing to disambiguate,
      // so the 600 ₪ floor that separates days from money in /trip would only
      // be in the way here. The range is still checked, because a typo in a
      // number box is as easy as one in a chat line.
      const asks = Number(body?.budget) || 0;
      const budgetIls = asks >= BUDGET_MIN && asks <= BUDGET_MAX ? Math.round(asks) : null;
      if (asks && !budgetIls) {
        return { ok: false, said: `תקציב חייב להיות בין ${BUDGET_MIN} ל-${BUDGET_MAX.toLocaleString('en-US')} ₪` };
      }
      await notify
        .send(
          bot.telegram,
          staging,
          `🌐 ${by} ביקש מסלול באתר: ${asked || 'יעד כלשהו'}${budgetIls ? ` · ${budgetIls.toLocaleString('en-US')} ₪` : ''}`
        )
        .catch(() => {});
      detach('מסלול', () => runOverridden('/trip', () => suggestPlan(asked, days, staging, budgetIls)));
      return { ok: true, said: `⏳ מתכנן ${asked || 'יעד'}${budgetIls ? ` · ${budgetIls.toLocaleString('en-US')} ₪` : ''}` };
    }

    return { ok: false, said: `לא יודע לבנות "${what}"` };
  },
};

// The running admin site, so shutdown can close it. Null when ADMIN_USERS is
// unset, which is how the site stays off.
let adminServer = null;
let logTap = null;

async function main() {
  // BEFORE the first console.log, so the boot lines are in the buffer the admin
  // site shows. Started after them, an admin who cannot read pm2 logs gets a
  // window that begins just past the most informative part of the run — the
  // destinations, the budgets, and any warning about them.
  logTap = createLogTap();
  console.log('starting tiyul+ ...');

  // The vision judge's verdicts outlive one build, so a reel that failed this morning
  // does not pay to look at the same 24 thumbnails again this afternoon. Installed
  // before the first tick can reach a footage search. See rememberVerdicts.
  rememberVerdicts({
    get: (id) => store.clipVerdict(id, verdictKey()),
    put: (list) => store.noteClipVerdicts(list, verdictKey()),
  });

  // BEFORE Telegram, deliberately.
  //
  // The site is the second channel, and the moment it is most worth having is
  // the moment the first one is unreachable — a revoked token, a network that
  // cannot see api.telegram.org. Started after getMe, an unreachable Telegram
  // takes the site down with it and there is nowhere left to look at the queue.
  //
  // Everything it announces to Telegram is already `.catch(() => {})`, so an
  // action taken while the chat is unreachable still happens; it just goes
  // unannounced, which is the right direction.
  adminServer = startAdminServer(adminOps, { log: logTap });

  // launch() never resolves during normal operation — it *is* the long-poll
  // loop. Awaiting it queues everything after it behind a promise that only
  // settles at shutdown, which looks exactly like a startup hang. Confirm
  // connectivity with getMe() instead, then fire launch() without awaiting.
  const me = await bot.telegram.getMe();
  bot.botInfo = me;
  bot.launch().catch((e) => {
    console.error('bot polling stopped with an error:', e.message);
    process.exit(1);
  });

  console.log(`bot live (@${me.username})`);
  console.log(`   owner lock: ON (only ${OWNER_ID})`);
  console.log(`   sources: ${enabledSources().length} enabled`);
  // Per kind, because that is now the whole rule and a combined list would be a
  // lie in both directions: it would name Telegram, which receives nothing, and
  // it would not say that a card and a deck go to different places.
  console.log(`   cards to: ${targetsForKind('card').join(' + ') || 'NOWHERE (Instagram not configured)'}`);
  console.log(`   decks to: ${targetsForKind('deck').join(' + ') || 'NOWHERE (TikTok not connected)'}`);
  console.log('   telegram: approval only - nothing publishes to a channel');
  console.log(`   images: ${imagesEnabled() ? 'a provider is configured' : 'text-led cards only'}`);
  // Connecting TikTok from a browser instead of pasting a code into a terminal.
  // In this process rather than a service of its own, so pm2 supervises it and
  // so the token it writes goes through the same store this process holds open.
  startOAuthServer();
  // The Instagram comment listener. Returns null and says so when either
  // secret is missing, exactly as the admin site does with no users: an
  // endpoint that sends direct messages must not come up unauthenticated.
  startIgWebhook();
  // And the same answers without the webhook: it reads the comments on our own
  // recent posts every five minutes (./src/igReplies/poll.js says why). Does
  // nothing while igReplies.on is false.
  startIgPoller();
  console.log(`   daily run at ${RUN_HOUR}:00 · target ${dailyTarget()} · drip every ${POST_INTERVAL_MINUTES} min`);
  // WHAT IT WILL ACTUALLY BUILD, which stopped being the per-kind counters the day
  // the format rotation went in. The banner kept printing them, so a box with the
  // guide format switched off in formats.mix still announced "1 guides" at boot, and
  // the only way to know better was to read the config. A status line that disagrees
  // with the program is worse than no status line.
  if (postConfig().slate.on && postConfig().slate.paused) {
    console.log('   daily slate: PAUSED - nothing is built or published (slate.paused in post-config.json)');
    console.log('   (format rotation, deck ideas and the news gather stay off too)');
  } else if (postConfig().slate.on) {
    const v = postConfig().slate.videos.slots;
    console.log(`   daily slate: the only path - digest at ${postConfig().slate.digestAt}, then Zernio`);
    console.log(`   videos: ${v.tiktok.length} TikTok + ${v.instagram.length} Reels a day, only with licensed sound`);
    console.log('   (format rotation, deck ideas and the news gather are off while the slate is on)');
  } else if (rotationOn()) {
    const mix = mixShares()
      .map((s) => `${s.id} ${(s.share * 100).toFixed(0)}%`)
      .join(' · ');
    const off = postConfig().formats.mix.filter((f) => f.weight === 0).map((f) => f.id);
    console.log(`   ${slotsPerDay()} posts a day, by the rotation: ${mix}`);
    if (off.length) console.log(`   switched off: ${off.join(', ')}`);
    console.log(`   (per-kind counters ignored while formats.rotation.on is true)`);
  } else {
    console.log(
      `   suggestions per day: ${dailyTarget()} cards · ${POSTS_PER_DAY} posts · ${DECKS_PER_DAY} decks · ${CLIPS_PER_DAY} clips · ${POSTCARDS_PER_DAY} postcards · ${GUIDES_PER_DAY} guides`
    );
  }

  // Do the budgets fit down the drip?
  //
  // Every kind that publishes shares ONE queue, drained one post every
  // POST_INTERVAL_MINUTES. So the daily budgets are a production rate and the
  // interval is a drain rate, and if production exceeds drain the difference
  // does not become more posts, it becomes a queue that grows by the
  // difference every day, for ever, publishing steadily staler things.
  //
  // Nothing enforces this and nothing should: a day of /run or /clip
  // deliberately steps over the budgets, and a backlog you asked for is not a
  // misconfiguration. What was missing is that the standing rates could
  // disagree with each other silently, and a drip that is permanently four
  // posts behind looks exactly like a drip that is working.
  {
    // POSTS ARE COUNTED HERE TOO, and leaving them out was the kind of omission this
    // check exists to catch. They are the largest standing budget of the four - two a
    // day against one card and one deck - so a drip that was comfortably ahead of
    // production became exactly level with it the moment they were switched on, and
    // the one line that would have said so was not counting them.
    const perDay = dailyTarget() + POSTS_PER_DAY + DECKS_PER_DAY + CLIPS_PER_DAY;
    // Inside the posting windows, not around the clock: the drip only publishes
    // there now, so 1440 / interval overstated what it drains by half or more.
    const drainPerDay = drainPerDayOf(intervalMs);
    // Not while the slate is on: none of those budgets runs then, and the queue
    // holds only a slate post waiting to be retried.
    if (!postConfig().slate.on && perDay > drainPerDay) {
      console.log(
        `   ⚠️ budgets produce ${perDay}/day and the drip publishes ${drainPerDay}/day inside the windows (${windowsHe()}) - ` +
          `the queue will grow by ${perDay - drainPerDay} a day. Lower a budget or shorten POST_INTERVAL_MINUTES.`
      );
    }
  }
  console.log(`   posts to: ${targetsForKind('post').join(' + ') || 'NOWHERE (nothing connected)'}`);
  console.log(`   clips to: ${targetsForKind('clip').join(' + ') || 'NOWHERE (TikTok not connected)'}`);

  // Checked at boot rather than discovered at the first clip of the day.
  // Without an encoder the clip half of this bot cannot work at all, and the
  // failure otherwise surfaces hours later as one line in a log nobody is
  // reading — on a box where clips have never run, which is exactly when it
  // happens.
  // Where the sound comes from.
  //
  // Only a warning when the config ASKS for a bed and there is nothing to play.
  // With the bed off, which is the default, every reel is rendered silent and
  // the sound is chosen by hand in each app. If Instagram is ever made a clip
  // target, the reel there publishes as it is, and the line below and each
  // approval card say so. See clips.audio in post-config.json.
  //
  // Gated on whether reels are BUILT, not on CLIPS_PER_DAY alone. That counter
  // is the legacy path and sits at 0 on the box while the rotation builds reels
  // all day, so both checks below stayed silent on the one install they were for.
  const { postConfig: bootConfig } = await import('./src/postConfig.js');
  const { formats } = bootConfig();
  const reelsBuilt =
    CLIPS_PER_DAY > 0 || Boolean(formats.rotation?.on && formats.mix.some((f) => f.kind === 'clip' && f.weight > 0));
  if (reelsBuilt) {
    const { tracks, audioDir } = await import('./src/video/tracks.js');
    const wantsAudio = bootConfig().clips.audio.on;
    try {
      const found = tracks();
      if (!wantsAudio) {
        console.log(
          targetsForKind('clip').includes('instagram')
            ? '   audio: no bed mixed in - Instagram reels publish silent, TikTok drafts get a sound in the app'
            : '   audio: no bed mixed in - the sound is chosen by hand in each app'
        );
      } else if (found.length) {
        console.log(`   audio: ${found.length} track(s) declared in ${audioDir()}`);
      } else {
        console.log(
          `   ⚠️ audio: no track declared in ${audioDir()}/tracks.json - no video can be posted until one licensed for commercial use is`
        );
      }
    } catch (e) {
      // A manifest that names a missing file, or a track with no licence, is a
      // deliberate throw. Reported here rather than at the first clip of the
      // day, which is hours later and in a log nobody is reading.
      console.log(`   ⚠️ audio: ${e.message}`);
    }
  }

  if (reelsBuilt) {
    const { ffmpegReady } = await import('./src/video/overlay.js');
    const ff = await ffmpegReady();
    if (ff.ok) {
      console.log(`   ffmpeg: ${ff.version.replace(/^ffmpeg version /, '').split(' ')[0]} (${ff.path})`);
    } else {
      console.error(`   ⚠️ ffmpeg: ${ff.error}`);
      await notify
        .send(bot.telegram, staging, `⚠️ קליפים מושבתים - ${ff.error}`)
        .catch(() => {});
    }
  }

  await maybeRefreshIgToken();
  await maybeRefreshTikTokToken();
  await probeInstagram();

  // Once, the first time this code boots with data/old-flow.json present. See applyLeftovers.
  await applyLeftovers().catch((e) => console.error('leftovers failed:', e.message));

  // THE DRIP, ON THE CLOCK. It was a bare setInterval of POST_INTERVAL_MINUTES
  // counted from boot, so the hour a post went out was set by the last restart
  // and Shabbat did not exist. Now it is asked every fifteen minutes and goes
  // only inside a posting window, outside Shabbat, and at least the interval
  // after the last publish: the rules BRIEF.md always said src/schedule.js kept.
  setInterval(() => {
    if (!dripDue({ lastPublishedAt: store.lastPublishedAt(), intervalMs }).ok) return;
    publishNext().catch((e) => console.error('publish error:', e.message));
  }, 15 * 60_000);

  setInterval(tick, 60_000);
  setInterval(
    () => sendRejectDigest()?.catch?.((e) => console.error('reject digest error:', e.message)),
    Math.max(1, Number(REJECT_DIGEST_HOURS)) * 3_600_000
  );

  // THE NUMBERS, RE-READ RATHER THAN READ ONCE.
  //
  // A post's figures are still moving a week after it went out: most of a carousel's
  // views arrive after the first day and saves keep arriving for longer. A single
  // reading taken the morning after would rank every format by how fast it starts
  // rather than by how well it does, which is a different question and the wrong one.
  //
  // Hourly rather than nightly, and the interval is the whole reason this is cheap: the
  // collector only asks about posts published in the last thirty days and only writes
  // what it actually got, so a pass on a quiet week is a handful of requests. "Nightly"
  // would also mean a single moment that can be missed by a restart.
  setInterval(() => {
    collectMetrics()
      .then((got) => console.log(`metrics: ${describeCollection(got)}`))
      .catch((e) => console.error('metrics error:', e.message))
      .then(() => scoreTrends())
      .catch((e) => console.error('trends scoring error:', e.message))
      .then(() => tellCoverStopRule())
      .catch((e) => console.error('cover stop rule error:', e.message));
  }, Math.max(1, Number(process.env.METRICS_EVERY_HOURS || 6)) * 3_600_000);

  // THE WEEKLY REPORT, on a timer rather than a weekday, because a bot that has been
  // up for three days should send one rather than wait for Sunday. It ranks on saves
  // and shares per view and it never changes a weight - see src/metrics/report.js for
  // why that is a rule and not an omission.
  if (Number(process.env.METRICS_REPORT_DAYS || 7) > 0) {
    setInterval(() => {
      try {
        notify.send(bot.telegram, staging, weeklyReport({ days: 7 })).catch(() => {});
        if (postConfig().posts.cover.on) notify.send(bot.telegram, staging, coverReport({ days: 7 })).catch(() => {});
        // The formats' own week: top three by saves, trials, drops, the best post.
        if (postConfig().trends.on) notify.send(bot.telegram, staging, weeklyTrendsReport(trendsStore().data, metricsRows())).catch(() => {});
      } catch (e) {
        console.error('metrics report error:', e.message);
      }
    }, Math.max(1, Number(process.env.METRICS_REPORT_DAYS || 7)) * 86_400_000);
  }

  await notify.send(
    bot.telegram,
    staging,
    notify.startupPing({
      sourceCount: enabledSources().length,
      queueSize: store.queueSize(),
      stagingSize: store.stagingSize(),
      targets: liveTargets(),
      images: imagesEnabled(),
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

const shutdown = async (sig) => {
  // Release the port before anything slower. pm2 restart sends SIGTERM and then
  // starts the replacement; a socket still held here greets the new process
  // with EADDRINUSE, and the connect endpoint would be the one thing that did
  // not come back from a routine restart.
  await stopOAuthServer();
  // The admin port, for exactly the same reason and with the same failure: pm2
  // restart sends SIGTERM and starts the replacement immediately, and a socket
  // still held here greets it with EADDRINUSE. The bot would come back and the
  // site would be the one thing that did not.
  if (adminServer) {
    await new Promise((resolve) => adminServer.close(resolve));
    adminServer = null;
  }
  await closeBrowser();
  bot.stop(sig);
};
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
