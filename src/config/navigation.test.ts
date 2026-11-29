import { describe, expect, it } from 'vitest';
import { getHeaderMenuItems, getSidebarMenuItems } from './navigation';

const ids = (items: { id: string }[]): string[] => items.map((item) => item.id);

describe('navigation', () => {
  it('gives signed-out visitors Pricing before Sign In in the header and drawer', () => {
    for (const items of [getHeaderMenuItems(false), getSidebarMenuItems(false)]) {
      expect(ids(items).slice(-2)).toEqual(['pricing', 'sign-in']);
      expect(items.find((item) => item.id === 'pricing')?.path).toBe('/pricing');
    }
  });

  it('leaves the signed-in nav unchanged', () => {
    for (const items of [getHeaderMenuItems(true), getSidebarMenuItems(true)]) {
      expect(ids(items)).toEqual(['dashboard', 'audit', 'letters']);
    }
  });
});
