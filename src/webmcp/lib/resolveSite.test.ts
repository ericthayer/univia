import { describe, expect, it } from 'vitest';
import type { MonitorSite } from '../../services/monitor.service';
import { resolveSite } from './resolveSite';

function site(name: string, origin: string): MonitorSite {
  return { id: `id-${name}`, name, origin, paused: false, created_at: '2026-01-01T00:00:00Z' };
}

const acme = site('Acme', 'https://acme.com');
const acmeShop = site('Acme Shop', 'https://shop.acme.com');
const bakery = site('Corner Bakery', 'https://www.cornerbakery.example');
const sites = [acme, acmeShop, bakery];

describe('resolveSite', () => {
  it('matches an exact name, ignoring case', () => {
    expect(resolveSite('acme', sites)).toEqual({ site: acme });
  });

  it('matches an origin or hostname', () => {
    expect(resolveSite('https://shop.acme.com', sites)).toEqual({ site: acmeShop });
    expect(resolveSite('cornerbakery.example/menu', sites)).toEqual({ site: bakery });
  });

  it('matches a partial name', () => {
    expect(resolveSite('bakery', sites)).toEqual({ site: bakery });
  });

  it('returns candidates when a partial match is ambiguous', () => {
    expect(resolveSite('acm', sites)).toEqual({ candidates: [acme, acmeShop] });
  });

  it('throws an error listing site names when nothing matches', () => {
    expect(() => resolveSite('zebra', sites)).toThrow('No site matches "zebra". Your sites: Acme, Acme Shop, Corner Bakery.');
  });

  it('explains when the user has no sites', () => {
    expect(() => resolveSite('acme', [])).toThrow('You do not monitor any sites yet.');
  });
});
