/**
 * MailRoom notifier (Google Apps Script)
 *
 * Every few minutes it looks for new GasSim bug reports and new PlannerMayhem
 * emails in your Gmail (read-only) and sends a push notification to the ntfy
 * app on your phone. Tapping the notification opens MailRoom.
 *
 * Run setup() once. Run stop() to turn notifications off. See NOTIFY.md.
 */

const CONFIG = {
  NTFY_SERVER: 'https://ntfy.sh',
  // Your private ntfy topic. Anyone who knows it can read your notifications,
  // so use a long random name and don't put it in the public repo.
  NTFY_TOPIC: '',
  APP_URL: 'https://felixthepro.github.io/MailRoom/',
  CHECK_EVERY_MINUTES: 5, // 1, 5, 10, 15 or 30
  // 'full'  = title + subject + short preview
  // 'short' = only "New GasSim bug report" / "New PlannerMayhem email"
  DETAIL: 'full',
};

const PM = 'hello@plannermayhem.eu';
const RULES = [
  {
    key: 'gassim', label: 'GasSim', tag: 'beetle',
    q: 'from:me subject:(GasSim bug)',
    match: m => /^GasSim\s+\S+\s+bug/i.test(m.subject),
  },
  {
    key: 'planner', label: 'PlannerMayhem', tag: 'envelope',
    q: '{to:' + PM + ' deliveredto:' + PM + '}',
    match: m => m.from.toLowerCase().indexOf(PM) < 0, // only mail sent to you, not mail you sent
  },
];
const OVERLAP_SECONDS = 600; // re-check a little of the past window, in case Gmail indexes a message late
const MAX_SEEN = 400;

/** Run once: checks the settings, starts the timer, and sends a test notification. */
function setup() {
  topic_();
  stop();
  ScriptApp.newTrigger('checkMail').timeBased().everyMinutes(CONFIG.CHECK_EVERY_MINUTES).create();
  // remember what's already there, so you're only told about mail that arrives from now on
  const seen = [];
  RULES.forEach(r => list_(r.q, 0).forEach(id => seen.push(id)));
  const props = PropertiesService.getScriptProperties();
  props.setProperty('seen', JSON.stringify(seen.slice(-MAX_SEEN)));
  props.setProperty('lastCheck', String(Math.floor(Date.now() / 1000)));
  send_('MailRoom notifications are on',
    'You\'ll get a message here for new GasSim bug reports and PlannerMayhem emails (checked every ' + CONFIG.CHECK_EVERY_MINUTES + ' min).',
    'white_check_mark', '');
  Logger.log('All set. Checking every %s minutes. Already-existing emails marked as seen: %s', CONFIG.CHECK_EVERY_MINUTES, seen.length);
}

/** Turns notifications off (removes the timer). */
function stop() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkMail')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

/** Sends one test notification without changing anything. */
function sendTest() {
  send_('MailRoom test', 'If you can read this, notifications work.', 'bell', '');
}

/** Runs on the timer. */
function checkMail() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // a previous run is still busy
  try {
    const props = PropertiesService.getScriptProperties();
    const now = Math.floor(Date.now() / 1000);
    const since = Number(props.getProperty('lastCheck')) || now;
    const seen = JSON.parse(props.getProperty('seen') || '[]');
    const seenSet = {};
    seen.forEach(id => seenSet[id] = true);

    RULES.forEach(r => {
      const fresh = [];
      list_(r.q, since - OVERLAP_SECONDS).forEach(id => {
        if (seenSet[id]) return;
        seenSet[id] = true; seen.push(id);
        const m = meta_(id);
        if (m && r.match(m)) fresh.push(m);
      });
      notify_(r, fresh.reverse()); // oldest first
    });

    props.setProperty('seen', JSON.stringify(seen.slice(-MAX_SEEN)));
    props.setProperty('lastCheck', String(now));
  } finally {
    lock.releaseLock();
  }
}

/* ---------- helpers ---------- */

function topic_() {
  const t = String(CONFIG.NTFY_TOPIC || '').trim();
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(t)) {
    throw new Error('Set CONFIG.NTFY_TOPIC to a long random name (12-64 letters, digits, - or _), then run setup() again.');
  }
  return t;
}

function list_(q, afterSeconds) {
  const query = q + ' -in:drafts' + (afterSeconds ? ' after:' + afterSeconds : '');
  const res = Gmail.Users.Messages.list('me', { q: query, maxResults: 25 });
  return (res.messages || []).map(m => m.id);
}

function meta_(id) {
  try {
    const m = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'Subject'] });
    const h = name => ((m.payload && m.payload.headers) || []).filter(x => x.name.toLowerCase() === name.toLowerCase()).map(x => x.value)[0] || '';
    return { id: id, from: h('From'), subject: h('Subject') || '(no subject)', snippet: decode_(m.snippet || '') };
  } catch (e) {
    return null; // deleted in the meantime
  }
}

function notify_(r, msgs) {
  if (!msgs.length) return;
  const click = CONFIG.APP_URL + '#' + r.key;
  if (CONFIG.DETAIL === 'short' || msgs.length > 3) {
    const n = msgs.length;
    const what = r.key === 'gassim' ? (n === 1 ? 'New GasSim bug report' : n + ' new GasSim bug reports')
                                    : (n === 1 ? 'New PlannerMayhem email' : n + ' new PlannerMayhem emails');
    send_('MailRoom', what, r.tag, click);
    return;
  }
  msgs.forEach(m => {
    const g = /^GasSim\s+(\S+)\s+bug:?\s*(.*)$/i.exec(m.subject);
    if (g) send_('GasSim ' + g[1] + ' bug', g[2] || '(no description)', r.tag, click);
    else send_('PlannerMayhem · ' + who_(m.from), m.subject + (m.snippet ? '\n' + m.snippet.slice(0, 140) : ''), r.tag, click);
  });
}

function send_(title, message, tag, click) {
  const body = { topic: topic_(), title: title, message: message, tags: [tag], priority: 4 };
  if (click) body.click = click;
  const res = UrlFetchApp.fetch(CONFIG.NTFY_SERVER, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) Logger.log('ntfy answered %s: %s', res.getResponseCode(), res.getContentText());
}

function who_(from) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(from || '');
  return m ? (m[1] || m[2]) : (from || 'someone');
}

function decode_(s) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
