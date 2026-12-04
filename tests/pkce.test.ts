import { describe, expect, it } from 'vitest';
import { challengeFromVerifier, randomString } from '../src/auth/pkce';

describe('pkce', () => {
  it('matches the RFC 7636 test vector', async () => {
    expect(await challengeFromVerifier('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
  it('generates verifiers of the right length and charset', () => {
    const v = randomString(64);
    expect(v).toHaveLength(64);
    expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/);
    expect(randomString(64)).not.toBe(v);
  });
});
