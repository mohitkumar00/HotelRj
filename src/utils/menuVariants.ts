import { MenuItem, MenuItemVariant } from '../types';
import { parseItemPrice } from './priceUtils';

function slugifyVariant(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Stable cart/order key for a specific variant of a dish. */
export function getVariantItemId(dishId: string, variantLabel: string): string {
  return `${dishId}__${slugifyVariant(variantLabel)}`;
}

/** Resolves a multi-variant dish + chosen option into a standalone line-item MenuItem for KOT/bill/cart. */
export function resolveVariantMenuItem(dish: MenuItem, variant: MenuItemVariant): MenuItem {
  return {
    ...dish,
    id: getVariantItemId(dish.id, variant.label),
    name: `${dish.name} (${variant.label})`,
    price: variant.price,
    dietary: variant.dietary || dish.dietary,
    variants: undefined,
  };
}

/** Formats dish price or min/max variant price for card badges. */
export function formatDishPriceLabel(dish: MenuItem): string {
  if (dish.variants && dish.variants.length > 0) {
    const prices = dish.variants.map((v) => v.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? `₹${min}` : `₹${min} / ₹${max}`;
  }
  return `₹${parseItemPrice(dish.price)}`;
}
