import { describe, expect, it } from 'vitest';
import {
  FILTERED,
  MAX_STRING_LENGTH,
  scrubBreadcrumb,
  scrubEvent,
  scrubLog,
  scrubSpan,
  scrubText,
  scrubUrl,
  scrubValue,
} from './pii-scrub';

describe('scrubText', () => {
  it('replaces emails, JWTs, bearer tokens, API keys and phone numbers', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop';
    const text = `user jane.doe@example.com token ${jwt} Authorization: Bearer abc.def key sk_live_1234567890abcd call 555-123-4567`;
    const result = scrubText(text);
    expect(result).not.toContain('jane.doe@example.com');
    expect(result).not.toContain(jwt);
    expect(result).not.toContain('sk_live_1234567890abcd');
    expect(result).not.toContain('555-123-4567');
    expect(result).toContain('[email]');
    expect(result).toContain('[token]');
    expect(result).toContain('[key]');
    expect(result).toContain('[phone]');
  });

  it('strips query strings and fragments from URLs inside text', () => {
    expect(scrubText('GET https://univia.help/shared/letter#tok123 failed')).toBe(
      'GET https://univia.help/shared/letter failed',
    );
  });

  it('truncates long text such as letter content', () => {
    const result = scrubText('a '.repeat(1000));
    expect(result.length).toBeLessThan(MAX_STRING_LENGTH + 20);
    expect(result).toMatch(/\[truncated\]$/);
  });

  it('leaves ordinary error messages readable', () => {
    expect(scrubText('Failed to fetch dynamically imported module')).toBe(
      'Failed to fetch dynamically imported module',
    );
  });
});

describe('scrubUrl', () => {
  it('drops query and hash and replaces ids', () => {
    expect(
      scrubUrl('https://x.supabase.co/rest/v1/user_profiles?select=*&email=eq.a@b.co#frag'),
    ).toBe('https://x.supabase.co/rest/v1/user_profiles');
    expect(scrubUrl('/audit/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab')).toBe('/audit/:id');
    expect(scrubUrl('/unsubscribe?token=secret')).toBe('/unsubscribe');
    expect(scrubUrl('/verify/record/AbCdEfGhIjKlMnOpQrStUv')).toBe('/verify/record/:id');
  });
});

describe('scrubValue', () => {
  it('drops sensitive keys and scrubs nested strings', () => {
    expect(
      scrubValue({
        email: 'a@b.co',
        content: 'Dear business owner…',
        nested: { note: 'contact a@b.co', count: 3 },
        list: ['x@y.io'],
      }),
    ).toEqual({
      email: FILTERED,
      content: FILTERED,
      nested: { note: 'contact [email]', count: 3 },
      list: ['[email]'],
    });
  });
});

describe('scrubEvent', () => {
  it('keeps only the user id and strips request detail', () => {
    const event = scrubEvent({
      message: 'Failed for a@b.co',
      transaction: '/audit/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab',
      server_name: 'host',
      user: { id: 'u1', email: 'a@b.co', ip_address: '1.2.3.4' },
      request: {
        url: 'https://univia.help/shared/letter#token',
        headers: { 'User-Agent': 'UA', Referer: 'https://univia.help/?email=a@b.co', Cookie: 'c' },
        data: 'body',
      },
      exception: { values: [{ type: 'Error', value: 'bad a@b.co' }] },
      extra: { letter_text: 'Dear…', ok: 'fine' },
      spans: [{ description: 'GET https://x.supabase.co/rest/v1/t?email=eq.a@b.co', data: { 'http.query': 'q', url: 'https://x/y?z=1' } }],
    });

    expect(event.message).toBe('Failed for [email]');
    expect(event.transaction).toBe('/audit/:id');
    expect(event.server_name).toBeUndefined();
    expect(event.user).toEqual({ id: 'u1' });
    expect(event.request).toEqual({ url: 'https://univia.help/shared/letter', headers: { 'User-Agent': 'UA' } });
    expect(event.exception?.values?.[0].value).toBe('bad [email]');
    expect(event.extra).toEqual({ letter_text: FILTERED, ok: 'fine' });
    expect(event.spans?.[0]).toEqual({
      description: 'GET https://x.supabase.co/rest/v1/t',
      data: { url: 'https://x/y' },
    });
  });
});

describe('scrubBreadcrumb and scrubLog', () => {
  it('drops raw console arguments and scrubs fetch URLs', () => {
    expect(
      scrubBreadcrumb({
        category: 'console',
        message: 'Error fetching profile for a@b.co',
        data: { arguments: [{ email: 'a@b.co' }], logger: 'console' },
      }),
    ).toEqual({ category: 'console', message: 'Error fetching profile for [email]', data: { logger: 'console' } });

    expect(scrubBreadcrumb({ category: 'fetch', data: { url: 'https://x/y?token=1', method: 'GET' } })).toEqual({
      category: 'fetch',
      data: { url: 'https://x/y', method: 'GET' },
    });
  });

  it('scrubs log messages and attributes', () => {
    expect(
      scrubLog({ level: 'error', message: 'failed for a@b.co', attributes: { email: 'a@b.co', count: 2 } }),
    ).toEqual({ level: 'error', message: 'failed for [email]', attributes: { email: FILTERED, count: 2 } });
  });
});

describe('scrubSpan', () => {
  it('scrubs span names and URL attributes', () => {
    expect(
      scrubSpan({
        name: 'GET https://x.supabase.co/rest/v1/user_profiles?email=eq.a@b.co',
        trace_id: '31c7a05982b14c9d881ebfd449f9877d',
        attributes: {
          'url.full': 'https://univia.help/audit/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab?token=x',
          'url.query': '?token=x',
          'sentry.op': 'http.client',
        },
      }),
    ).toEqual({
      name: 'GET https://x.supabase.co/rest/v1/user_profiles',
      trace_id: '31c7a05982b14c9d881ebfd449f9877d',
      attributes: { 'url.full': 'https://univia.help/audit/:id', 'sentry.op': 'http.client' },
    });
  });

  it('keeps Sentry trace ids in text', () => {
    expect(scrubText('trace 31c7a05982b14c9d881ebfd449f9877d')).toBe('trace 31c7a05982b14c9d881ebfd449f9877d');
  });
});

describe('review fixes', () => {
  it('strips attribute values from UI breadcrumbs (aria-label can hold file names)', () => {
    expect(
      scrubBreadcrumb({
        category: 'ui.click',
        message: 'body > LetterCard > button.MuiButton[aria-label="View Jane Doe demand letter.pdf"]',
      }).message,
    ).toBe('body > LetterCard > button.MuiButton[aria-label]');
  });

  it('drops Supabase Storage object paths after the bucket', () => {
    expect(
      scrubUrl(
        'https://x.supabase.co/storage/v1/object/sign/demand-letters/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab/abc/Jane_Doe.pdf?token=t',
      ),
    ).toBe('https://x.supabase.co/storage/v1/object/sign/demand-letters/:path');
    expect(scrubUrl('https://x.supabase.co/storage/v1/object/demand-letters/u/l/Jane_Doe.pdf')).toBe(
      'https://x.supabase.co/storage/v1/object/demand-letters/:path',
    );
    expect(scrubText('upload of Jane_Doe.pdf failed')).toBe('upload of [file] failed');
  });

  it('redacts sensitive keys inside serialized objects in log text', () => {
    const browser = scrubText('Save failed {"content":"Dear Jane Doe, you are hereby","full_name":"Jane Doe","code":"42"}');
    expect(browser).not.toContain('Jane');
    expect(browser).toContain('"code":"42"');

    const deno = scrubText('{ event: "letter_failed", full_name: "Jane Doe", content: \'Dear Jane\', requestId: "r1" }');
    expect(deno).not.toContain('Jane');
    expect(deno).toContain('event: "letter_failed"');
    expect(deno).toContain('requestId: "r1"');

    expect(
      scrubLog({ level: 'error', message: 'x {"letter_text":"Dear Jane"}', attributes: {} }).message,
    ).not.toContain('Jane');
  });

  it('keeps generated request ids in the request_id tag only', () => {
    const id = '3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab';
    const event = scrubEvent({ tags: { request_id: id, other: id }, message: `failed ${id}` });
    expect(event.tags).toEqual({ request_id: id, other: '[token]' });
    expect(event.message).toBe('failed [token]');
  });
});
