import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './passwordCrypto';

test('hashPassword and verifyPassword securely validate scrypt digests', () => {
  const hash = hashPassword('TallyPrime@2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('TallyPrime@2026', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('signSessionToken and verifySessionToken reject tampered tokens', () => {
  const token = signSessionToken({
    userId: 1,
    uid: 'local:admin',
    username: 'admin',
    role: 'Admin',
  });
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.username, 'admin');
  assert.equal(payload.role, 'Admin');

  // Tamper signature
  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySessionToken(tampered), null);
});
