import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { WEB_CLIENT_ID } from './config';

// Full Sheets scope: lets the app open any sheet the account can access (e.g. the one the
// desktop app uses) by its link/ID, and create new ones.
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

export function configureGoogle() {
  GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, scopes: [SCOPE] });
}

async function currentEmail(): Promise<string> {
  await accessToken(); // throws if nobody is signed in
  const u = GoogleSignin.getCurrentUser();
  return u?.user.email ?? 'Signed in';
}

export async function trySilent(): Promise<string | null> {
  try {
    const r = await GoogleSignin.signInSilently();
    return r.type === 'success' ? await currentEmail() : null;
  } catch {
    return null;
  }
}

/** Returns the email, or null if the person closed the account picker. */
export async function signIn(): Promise<string | null> {
  await GoogleSignin.hasPlayServices();
  const r = await GoogleSignin.signIn();
  return r.type === 'success' ? await currentEmail() : null;
}

export async function signOut() {
  token = null;
  try {
    await GoogleSignin.signOut();
  } catch {}
}

let token: string | null = null;
let inflight: Promise<string> | null = null;

/**
 * Returns a valid access token. Concurrent callers share one getTokens() call, because the
 * library warns and drops the earlier promise if it is called twice at once. `force` drops the
 * cached token first (used after Google rejects it with a 401).
 */
export async function accessToken(force = false): Promise<string> {
  if (force && token) {
    const stale = token;
    token = null;
    await GoogleSignin.clearCachedAccessToken(stale).catch(() => undefined);
  }
  if (!inflight) {
    inflight = GoogleSignin.getTokens()
      .then((t) => {
        token = t.accessToken;
        return t.accessToken;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
