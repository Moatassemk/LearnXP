// Password hashing with Node's built-in scrypt (no native dependencies, no plain-text passwords in the database).
// Stored format: scrypt$<salt hex>$<derived key hex>
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(String(password), salt, KEY_LENGTH);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = await scrypt(String(password), salt, KEY_LENGTH);
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

// Used for unknown emails so a wrong email costs the same time as a wrong password.
const DUMMY_HASH = 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);
export const burnPasswordCheck = (password) => verifyPassword(password, DUMMY_HASH);
