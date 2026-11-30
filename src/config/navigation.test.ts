import { describe, expect, it } from 'vitest';
import { getHeaderMenuItems, getSidebarMenuItems } from './navigation';

const ids = (items: { id: string }[]): string[] => items.map((item) => item.id);

describe('navigation', () => {
  it('keeps Pricing out of the main nav; signed-out visitors end on Sign In', () => {
    for (const items of [getHeaderMenuItems(false), getSidebarMenuItems(false)]) {
      expect(ids(items)).toEqual(['dashboard', 'audit', 'letters', 'sign-in']);
    }
  });

  it('leaves the signed-in nav unchanged', () => {
    for (const items of [getHeaderMenuItems(true), getSidebarMenuItems(true)]) {
      expect(ids(items)).toEqual(['dashboard', 'audit', 'letters']);
    }
  });
});
