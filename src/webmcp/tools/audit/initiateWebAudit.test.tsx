import { render, waitFor } from '@testing-library/react';
import { useSearchParams, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { checkToolBudget } from '../../lib/budgets';
import { initiateWebAuditTool, normalizeAuditUrl, useInitiateWebAuditTool } from './initiateWebAudit';

const requestLighthouseAudit = vi.hoisted(() => vi.fn());
vi.mock('../../../services/lighthouseAudit.service', () => ({
  requestLighthouseAudit,
  hasFailedDevice: () => false,
}));

let lastPath = '';

/** Minimal stand-in for the audit page's `?url=` prefill. */
function FakeAuditPage({ busy = false }: { busy?: boolean }) {
  const [params] = useSearchParams();
  const url = params.get('url') ?? '';
  return <input type="url" autoComplete="url" aria-label="Website Address" value={busy ? '' : url} disabled={busy} readOnly />;
}

function Harness({ busy = false }: { busy?: boolean }) {
  useInitiateWebAuditTool();
  const location = useLocation();
  lastPath = location.pathname + location.search;
  return (
    <Routes>
      <Route path="/audit" element={<FakeAuditPage busy={busy} />} />
      <Route path="*" element={null} />
    </Routes>
  );
}

async function renderTool(busy = false) {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Harness busy={busy} />
    </MemoryRouter>
  );
  await waitFor(() => expect(getTool('initiate_web_audit')).toBeDefined());
}

describe('initiate_web_audit', () => {
  beforeEach(() => {
    installModelContext();
    requestLighthouseAudit.mockReset();
    lastPath = '';
  });
  afterEach(() => uninstallModelContext());

  it('fits the description and parameter budgets and has no read-only hint', () => {
    expect(checkToolBudget(initiateWebAuditTool)).toEqual([]);
    expect(initiateWebAuditTool).not.toHaveProperty('annotations');
  });

  it('opens the audit page with the address filled in and never runs an audit', async () => {
    await renderTool();
    const result = await callToolJson<{ status: string; url: string; message: string }>('initiate_web_audit', {
      url: 'https://acme.com/shop',
    });
    expect(result).toEqual({ status: 'ready', url: 'https://acme.com/shop', message: 'Ready. Ask the user to press Run audit.' });
    expect(lastPath).toBe(`/audit?url=${encodeURIComponent('https://acme.com/shop')}`);
    expect(requestLighthouseAudit).not.toHaveBeenCalled();
  });

  it('adds https:// to a bare domain', async () => {
    await renderTool();
    const result = await callToolJson<{ url: string }>('initiate_web_audit', { url: '  example.com ' });
    expect(result.url).toBe('https://example.com/');
    expect(requestLighthouseAudit).not.toHaveBeenCalled();
  });

  it('rejects non-web schemes and junk with actionable errors', async () => {
    await renderTool();
    const ftp = await callTool('initiate_web_audit', { url: 'ftp://files.example.com' });
    expect(ftp.isError).toBe(true);
    expect(parseToolText(ftp)).toMatch(/only http and https/i);

    const junk = await callTool('initiate_web_audit', { url: 'not a website' });
    expect(junk.isError).toBe(true);
    expect(parseToolText(junk)).toMatch(/doesn't look like a website address/i);
    expect(lastPath).toBe('/dashboard');
    expect(requestLighthouseAudit).not.toHaveBeenCalled();
  });

  it('reports a busy audit page instead of waiting', async () => {
    await renderTool(true);
    const result = await callTool('initiate_web_audit', { url: 'example.com' });
    expect(result.isError).toBe(true);
    expect(parseToolText(result)).toMatch(/busy/i);
  });
});

describe('normalizeAuditUrl', () => {
  it.each([
    ['example.com', 'https://example.com/'],
    ['http://example.com/a?b=1', 'https://example.com/a?b=1'],
    ['HTTPS://Example.com', 'https://example.com/'],
    ['example.com:8080/x', 'https://example.com:8080/x'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeAuditUrl(input)).toBe(expected);
  });

  it.each(['', '   ', 'javascript:alert(1)', 'mailto:a@b.com', 'localhost..', 'nodot', 'a b.com'])('rejects %j', (input) => {
    expect(() => normalizeAuditUrl(input)).toThrow();
  });
});
