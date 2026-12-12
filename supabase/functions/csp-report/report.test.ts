import { describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, MAX_REPORTS_PER_REQUEST, parseCspReports, readBodyLimited, scrubReportUrl, toSentryBody } from './report';

const token = '0b7c6f2e-9a1d-4c3b-8e5f-1a2b3c4d5e6f';
const policy = "default-src 'self'; report-uri https://example.supabase.co/functions/v1/csp-report";

const legacy = {
  'csp-report': {
    'document-uri': `https://univia.help/unsubscribe?token=${token}#x`,
    referrer: 'https://mail.example.com/inbox?email=jane@example.com',
    'blocked-uri': 'https://evil.example/pixel.gif?code=abc123',
    'violated-directive': 'img-src',
    'effective-directive': 'img-src',
    'original-policy': policy,
    disposition: 'report',
    'source-file': 'https://univia.help/assets/index-abc.js?v=1',
    'script-sample': 'jane@example.com',
    'status-code': 200,
    'line-number': 12,
    'column-number': '7',
    'unexpected-field': 'dropped',
  },
};

describe('parseCspReports', () => {
  it('scrubs a legacy application/csp-report body', () => {
    const result = parseCspReports('application/csp-report', JSON.stringify(legacy));
    expect(result).toEqual({
      ok: true,
      reports: [{
        'document-uri': 'https://univia.help/unsubscribe',
        referrer: 'https://mail.example.com/inbox',
        'blocked-uri': 'https://evil.example/pixel.gif',
        'violated-directive': 'img-src',
        'effective-directive': 'img-src',
        'original-policy': policy,
        disposition: 'report',
        'source-file': 'https://univia.help/assets/index-abc.js',
        'script-sample': '[email]',
        'status-code': 200,
        'line-number': 12,
        'column-number': 7,
      }],
    });
    expect(JSON.stringify(result)).not.toContain(token);
  });

  it('converts a Reporting API batch and keeps only csp-violation entries', () => {
    const batch = [
      {
        type: 'csp-violation',
        url: `https://univia.help/auth/callback?code=${token}`,
        body: {
          documentURL: `https://univia.help/auth/callback?code=${token}`,
          referrer: '',
          blockedURL: 'inline',
          effectiveDirective: 'script-src-elem',
          originalPolicy: policy,
          disposition: 'report',
          sourceFile: `https://univia.help/advent?code=${token}`,
          sample: '',
          statusCode: 200,
          lineNumber: 3,
          columnNumber: 1,
        },
      },
      { type: 'deprecation', body: { id: 'x', message: 'y' } },
    ];
    const result = parseCspReports('application/reports+json; charset=utf-8', JSON.stringify(batch));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.reports).toHaveLength(1);
    expect(result.reports[0]).toMatchObject({
      'document-uri': 'https://univia.help/auth/callback',
      'blocked-uri': 'inline',
      'violated-directive': 'script-src-elem',
      'effective-directive': 'script-src-elem',
      'source-file': 'https://univia.help/advent',
      'line-number': 3,
    });
    expect(JSON.stringify(result)).not.toContain(token);
  });

  it('caps the number of reports taken from one batch', () => {
    const entry = { type: 'csp-violation', body: { documentURL: 'https://univia.help/', effectiveDirective: 'img-src' } };
    const result = parseCspReports('application/reports+json', JSON.stringify(Array(25).fill(entry)));
    expect(result.ok && result.reports.length).toBe(MAX_REPORTS_PER_REQUEST);
  });

  it('rejects an oversized body with 413', () => {
    const big = JSON.stringify({ 'csp-report': { 'script-sample': 'x'.repeat(MAX_BODY_BYTES) } });
    expect(parseCspReports('application/csp-report', big)).toMatchObject({ ok: false, status: 413 });
  });

  it('rejects bad JSON, wrong shapes and other content types with 400', () => {
    expect(parseCspReports('application/csp-report', '{not json')).toMatchObject({ ok: false, status: 400, reason: 'invalid_json' });
    expect(parseCspReports('application/csp-report', '[]')).toMatchObject({ ok: false, status: 400, reason: 'invalid_shape' });
    expect(parseCspReports('application/reports+json', '{}')).toMatchObject({ ok: false, status: 400, reason: 'invalid_shape' });
    expect(parseCspReports('text/plain', JSON.stringify(legacy))).toMatchObject({ ok: false, status: 400, reason: 'unsupported_content_type' });
    expect(parseCspReports(null, JSON.stringify(legacy))).toMatchObject({ ok: false, status: 400 });
  });

  it('accepts application/json in the legacy shape', () => {
    expect(parseCspReports('application/json', JSON.stringify(legacy))).toMatchObject({ ok: true });
  });
});

describe('scrubReportUrl', () => {
  it('keeps keywords and reduces data:/blob: URLs to their scheme', () => {
    expect(scrubReportUrl('eval')).toBe('eval');
    expect(scrubReportUrl('data:image/png;base64,iVBORw0KGgo/AAAA')).toBe('data');
    expect(scrubReportUrl('blob:https://univia.help/0b7c6f2e')).toBe('blob');
  });

  it('drops query, fragment and id-like path segments', () => {
    expect(scrubReportUrl(`https://univia.help/share/${token}?t=1#frag`)).toBe('https://univia.help/share/:id');
  });
});

describe('readBodyLimited', () => {
  it('returns the body under the limit and null over it', async () => {
    const small = new Request('https://x/', { method: 'POST', body: 'hello' });
    expect(await readBodyLimited(small)).toBe('hello');
    const big = new Request('https://x/', { method: 'POST', body: 'x'.repeat(MAX_BODY_BYTES + 1) });
    expect(await readBodyLimited(big)).toBeNull();
  });
});

describe('toSentryBody', () => {
  it('wraps one report in the legacy envelope', () => {
    expect(JSON.parse(toSentryBody({ 'blocked-uri': 'inline' }))).toEqual({ 'csp-report': { 'blocked-uri': 'inline' } });
  });
});
