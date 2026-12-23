// The suite's push server. Each app asks it to update a Live Activity at an exact time; at that
// moment it sends an ActivityKit push through Apple's push service (APNs), then forgets it.
//
//   POST /schedule  { app, device, token, updates: [{ at, state, staleDate?, end?, alert? }] }
//                   alert: { title, body, sound? } wakes the screen and pops the card up large.
//   POST /cancel    { app, device }
//   POST /status    { app, device }     → the last push's result
//   POST /selftest  { app }             → sends to a fake phone to check the Apple key works
//
// Every POST needs the header X-Suite-Key with that app's own secret.
// "state" is passed through as is: each app sends its own Live Activity ContentState.
// Dates in a state must already be Apple-style: seconds since 2001-01-01.

import { DurableObject } from 'cloudflare:workers';

/** The apps it serves. Each one's secret is a Cloudflare secret named in `secret`. */
const APPS = {
  lift: { topic: 'com.brianmangaru.lift', secret: 'LIFT_SECRET' },
  // commute: { topic: '<Commute's bundle id>', secret: 'COMMUTE_SECRET' },
};

const APNS_HOST = 'https://api.push.apple.com'; // TestFlight and App Store builds
const MAX_UPDATES = 20;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Constant-time compare, so the key can't be guessed letter by letter. */
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') return new Response('Suite push server is running.');
    if (request.method !== 'POST') return json({ error: 'Not found' }, 404);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Send JSON' }, 400);
    }
    const app = APPS[body?.app];
    if (!app) return json({ error: 'Unknown app' }, 400);
    const secret = env[app.secret];
    if (!secret || !same(request.headers.get('x-suite-key') ?? '', secret)) return json({ error: 'Wrong key' }, 401);

    if (url.pathname === '/selftest') {
      // A made-up phone: Apple answering "BadDeviceToken" means the key and connection work.
      const r = await sendPush(env, app.topic, '0'.repeat(64), { aps: { timestamp: Math.floor(Date.now() / 1000), event: 'update', 'content-state': {} } });
      const ok = r.status === 400 && r.reason === 'BadDeviceToken';
      return json({ ok, apple: r, meaning: ok ? 'Everything works: Apple accepted the key and only refused the made-up phone.' : explain(r) });
    }

    const device = String(body.device ?? '');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) return json({ error: 'Bad device id' }, 400);
    const stub = env.PLANS.get(env.PLANS.idFromName(`${body.app}:${device}`));

    if (url.pathname === '/schedule') {
      const token = String(body.token ?? '');
      if (!/^[0-9a-f]{32,200}$/i.test(token)) return json({ error: 'Bad push token' }, 400);
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, MAX_UPDATES) : [];
      const clean = updates
        .filter((u) => Number.isFinite(u?.at) && u.state && typeof u.state === 'object')
        .map((u) => ({ at: u.at, state: u.state, staleDate: Number.isFinite(u.staleDate) ? u.staleDate : null, end: !!u.end, alert: cleanAlert(u.alert) }));
      if (!clean.length) return json({ error: 'No updates' }, 400);
      await stub.plan({ topic: app.topic, token, updates: clean });
      return json({ ok: true, scheduled: clean.length });
    }
    if (url.pathname === '/cancel') {
      await stub.cancel();
      return json({ ok: true });
    }
    if (url.pathname === '/status') return json(await stub.status());
    return json({ error: 'Not found' }, 404);
  },
};

/** One app + phone: its planned updates, and an alarm for the next one. Deleted once done. */
export class PushPlan extends DurableObject {
  async plan(p) {
    p.updates.sort((a, b) => a.at - b.at);
    await this.ctx.storage.put('plan', p);
    await this.ctx.storage.setAlarm(Math.max(Date.now(), p.updates[0].at));
  }

  async cancel() {
    await this.ctx.storage.delete('plan');
    await this.ctx.storage.deleteAlarm();
  }

  async status() {
    return (await this.ctx.storage.get('last')) ?? { result: 'No push sent yet' };
  }

  async alarm() {
    const p = await this.ctx.storage.get('plan');
    if (!p) return;
    const now = Date.now();
    const due = p.updates.filter((u) => u.at <= now + 500);
    const later = p.updates.filter((u) => u.at > now + 500);
    for (const u of due) {
      const aps = { timestamp: Math.floor(Date.now() / 1000), event: u.end ? 'end' : 'update', 'content-state': u.state };
      if (u.staleDate) aps['stale-date'] = Math.floor(u.staleDate / 1000);
      if (u.end) aps['dismissal-date'] = Math.floor(Date.now() / 1000) + 60;
      // A Live Activity alert: lights up the screen, shows the card large, plays the sound.
      if (u.alert) aps.alert = u.alert;
      const r = await sendPush(this.env, p.topic, p.token, { aps });
      await this.ctx.storage.put('last', { result: r.status === 200 ? 'Sent' : `${r.status} ${r.reason ?? ''}`.trim(), at: Date.now() });
    }
    if (later.length) {
      await this.ctx.storage.put('plan', { ...p, updates: later });
      await this.ctx.storage.setAlarm(later[0].at);
    } else {
      // Nothing left to send: forget the token and the card's text.
      await this.ctx.storage.delete('plan');
    }
  }
}

/** Only short text fields, so a bad request can't send anything odd. */
function cleanAlert(a) {
  if (!a || typeof a !== 'object') return null;
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const out = { title: str(a.title, 80), body: str(a.body, 160) };
  if (!out.title && !out.body) return null;
  const sound = str(a.sound, 64);
  if (/^[\w .-]+\.(wav|caf|aiff)$/i.test(sound)) out.sound = sound;
  return out;
}

// ---------------- Apple ----------------

let cachedJwt = null; // { token, at }

/** Apple's sign-in token for the push service: signed with the .p8 key, reused for 50 minutes. */
async function providerToken(env) {
  if (cachedJwt && Date.now() - cachedJwt.at < 50 * 60_000) return cachedJwt.token;
  const pem = String(env.APNS_KEY ?? '');
  const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ alg: 'ES256', kid: env.APNS_KEY_ID });
  const claims = enc({ iss: env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
  const token = `${head}.${claims}.${b64url(new Uint8Array(sig))}`;
  cachedJwt = { token, at: Date.now() };
  return token;
}

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sendPush(env, topic, deviceToken, payload) {
  let auth;
  try {
    auth = await providerToken(env);
  } catch (e) {
    return { status: 0, reason: `Couldn't read the Apple key: ${e?.message ?? e}` };
  }
  try {
    const res = await fetch(`${APNS_HOST}/3/device/${deviceToken}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${auth}`,
        'apns-push-type': 'liveactivity',
        'apns-topic': `${topic}.push-type.liveactivity`,
        'apns-priority': '10',
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    let reason;
    if (res.status !== 200) {
      try {
        reason = (await res.json()).reason;
      } catch {}
    }
    if (reason === 'ExpiredProviderToken' || reason === 'InvalidProviderToken') cachedJwt = null;
    return { status: res.status, reason };
  } catch (e) {
    return { status: 0, reason: `Couldn't reach Apple: ${e?.message ?? e}` };
  }
}

function explain(r) {
  switch (r.reason) {
    case 'InvalidProviderToken':
      return 'Apple refused the key: check the Key ID and that APNS_KEY holds the whole .p8 file.';
    case 'TopicDisallowed':
    case 'BadTopic':
      return 'The key doesn’t cover this app. Check the key is Team Scoped.';
    default:
      return r.status === 0 ? r.reason : 'Unexpected answer from Apple. Send this whole reply to Claude.';
  }
}
