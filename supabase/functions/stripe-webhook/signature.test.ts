import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyStripeSignature } from './signature';

const secret = 'whsec_test_secret';
const body = '{"id":"evt_1","type":"invoice.paid"}';
const now = 1_800_000_000;
const sign = (t: number, payload = body, key = secret) =>
  createHmac('sha256', key).update(`${t}.${payload}`).digest('hex');

describe('verifyStripeSignature', () => {
  it('accepts a correct signature within the tolerance', async () => {
    expect(await verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, now + 10)).toEqual({ ok: true });
  });

  it('accepts any matching v1 while a secret is rolled', async () => {
    const header = `t=${now},v1=${sign(now, body, 'whsec_old')},v1=${sign(now)},v0=abc`;
    expect(await verifyStripeSignature(body, header, secret, now)).toEqual({ ok: true });
  });

  it('rejects an altered body, a wrong secret and an old timestamp', async () => {
    const header = `t=${now},v1=${sign(now)}`;
    expect(await verifyStripeSignature(`${body} `, header, secret, now)).toEqual({ ok: false, reason: 'mismatch' });
    expect(await verifyStripeSignature(body, header, 'whsec_other', now)).toEqual({ ok: false, reason: 'mismatch' });
    expect(await verifyStripeSignature(body, header, secret, now + 301)).toEqual({ ok: false, reason: 'too_old' });
  });

  it('rejects missing or malformed input', async () => {
    expect(await verifyStripeSignature(body, null, secret, now)).toEqual({ ok: false, reason: 'missing_header' });
    expect(await verifyStripeSignature(body, 'v1=abc', secret, now)).toEqual({ ok: false, reason: 'malformed_header' });
    expect(await verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, ' ', now)).toEqual({ ok: false, reason: 'missing_secret' });
  });
});
