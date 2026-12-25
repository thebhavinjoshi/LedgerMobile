import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

// Local lock screen. Only a salted, slow hash of the password is kept, in Android's encrypted storage.
const KEY = 'ledger.lock';
const ROUNDS = 20000;

type Stored = { username: string; salt: string; hash: string };

async function read(): Promise<Stored | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Stored;
  } catch {
    return null;
  }
}

async function digest(password: string, salt: string) {
  const out = await pbkdf2Async(sha256, utf8ToBytes(password), utf8ToBytes(salt), { c: ROUNDS, dkLen: 32 });
  return bytesToHex(out);
}

export async function lockStatus() {
  const s = await read();
  return { configured: !!s, username: s?.username ?? '' };
}

export async function lockSetup(username: string, password: string) {
  const salt = bytesToHex(Crypto.getRandomBytes(16));
  const stored: Stored = { username: username.trim(), salt, hash: await digest(password, salt) };
  await SecureStore.setItemAsync(KEY, JSON.stringify(stored));
}

export async function lockVerify(username: string, password: string) {
  const s = await read();
  if (!s) return false;
  const hash = await digest(password, s.salt);
  return hash === s.hash && username.trim().toLowerCase() === s.username.toLowerCase();
}

export async function lockChange(current: string, next: string) {
  const s = await read();
  if (!s || (await digest(current, s.salt)) !== s.hash) throw new Error('The current password is wrong.');
  await lockSetup(s.username, next);
}
