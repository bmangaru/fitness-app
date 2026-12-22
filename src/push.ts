// Lift's side of the push server (push-server/): where it is, and a few helpers for Setup.
// The card itself talks to the server from native code; see modules/lift-rest.

/** Brian's Cloudflare Worker. Not secret: every request also needs Lift's key. */
export const PUSH_URL = 'https://suite-push.brianmangaru3.workers.dev';

/** A random id for this phone, made once. */
export function newDeviceId() {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 32; i++) s += hex[Math.floor(Math.random() * 16)];
  return s;
}

/** A key looks like the 48-letter code from Part 2, step 6. */
export function looksLikeKey(k: string) {
  return /^[0-9a-f]{32,128}$/i.test(k.trim());
}

/** The server's record of the last push it sent to this phone ("Sent", or Apple's reason). */
export async function lastPush(key: string, device: string): Promise<string> {
  try {
    const res = await fetch(`${PUSH_URL}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-suite-key': key },
      body: JSON.stringify({ app: 'lift', device }),
    });
    if (res.status === 401) return 'The server doesn’t know this key';
    const j: any = await res.json();
    if (!j?.at) return j?.result ?? 'No push sent yet';
    const mins = Math.round((Date.now() - j.at) / 60000);
    return `${j.result} · ${mins < 1 ? 'just now' : `${mins} min ago`}`;
  } catch {
    return 'Couldn’t reach the server';
  }
}
