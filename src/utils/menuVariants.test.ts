import { describe, it, expect } from 'vitest';
import { getVariantItemId, resolveVariantMenuItem, formatDishPriceLabel } from './menuVariants';
import { MenuItem } from '../types';
import { MENU_CATEGORIES } from '../data/menuData';

describe('menuVariants helpers', () => {
  const sampleDish: MenuItem = {
    id: 'nvm-1',
    name: 'Chicken Masala',
    price: 150,
    dietary: 'non-veg',
    category: 'non-veg-main-course',
    variants: [
      { label: 'Half (2 Pcs)', price: 150 },
      { label: 'Full (4 Pcs)', price: 280 },
    ],
  };

  it('builds deterministic variant cart keys', () => {
    expect(getVariantItemId('nvm-1', 'Half (2 Pcs)')).toBe('nvm-1__half-2-pcs');
    expect(getVariantItemId('nvm-1', 'Full (4 Pcs)')).toBe('nvm-1__full-4-pcs');
  });

  it('resolves variant item with combined display name, price, and dietary override', () => {
    const hongKong: MenuItem = {
      id: 'ndl-14',
      name: 'Hong Kong Noodles',
      price: 180,
      dietary: 'veg',
      category: 'chinese-non-veg',
      variants: [
        { label: 'Veg', price: 180, dietary: 'veg' },
        { label: 'Non-Veg', price: 220, dietary: 'non-veg' },
      ],
    };

    const resolved = resolveVariantMenuItem(hongKong, hongKong.variants![1]);
    expect(resolved.id).toBe('ndl-14__non-veg');
    expect(resolved.name).toBe('Hong Kong Noodles (Non-Veg)');
    expect(resolved.price).toBe(220);
    expect(resolved.dietary).toBe('non-veg');
    expect(resolved.variants).toBeUndefined();
  });

  it('formats min/max range for variant items and single price for regular items', () => {
    expect(formatDishPriceLabel(sampleDish)).toBe('₹150 / ₹280');
    expect(
      formatDishPriceLabel({
        id: 'sal-1',
        name: 'Green Salad',
        price: 80,
        dietary: 'veg',
        category: 'veg-starters',
      })
    ).toBe('₹80');
  });

  it('has unique menu item ids across revised MENU_CATEGORIES', () => {
    const ids = new Set<string>();
    for (const cat of MENU_CATEGORIES) {
      for (const item of cat.items) {
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
      }
    }
    expect(ids.size).toBe(325);
    expect(MENU_CATEGORIES.length).toBe(12);
    expect(MENU_CATEGORIES.map((c) => c.title)).toEqual([
      'Veg Starters & Snacks',
      'Non-Veg Starters & Kebabs',
      'Chinese Veg',
      'Chinese Non-Veg',
      'Veg Main Course',
      'Non-Veg Main Course',
      'Rice & Biryani',
      'Tandoori Roti & Breads',
      'Hot Soups',
      'Tea, Coffee & Beverages',
      'Signature Mocktails & Shakes',
      'Custom & Hotel Services',
    ]);
  });
});
