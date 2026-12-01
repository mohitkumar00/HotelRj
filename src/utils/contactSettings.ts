import { STORAGE_KEYS } from '../config';

export const DEFAULT_OWNER_PHONE = '7004865824';
export const DEFAULT_FOOD_MANAGER_PHONE = '7654476519';

/** Normalizes a phone string into digits with a 91 country prefix for 10-digit Indian numbers. */
export function formatWhatsAppNumber(rawPhone: string | null | undefined, fallback = DEFAULT_OWNER_PHONE): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  const resolved = digits.length >= 10 ? digits : fallback.replace(/\D/g, '');
  return resolved.length === 10 ? `91${resolved}` : resolved;
}

/** Returns the configured 10-digit/raw Owner / Reception phone number, falling back to DEFAULT_OWNER_PHONE. */
export function getOwnerPhone(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ownerPhone)?.trim();
    if (saved && saved.replace(/\D/g, '').length >= 10) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_OWNER_PHONE;
}

/** Returns the configured Food Manager / Kitchen WhatsApp phone number, falling back to DEFAULT_FOOD_MANAGER_PHONE. */
export function getFoodManagerPhone(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.foodManagerPhone)?.trim();
    if (saved && saved.replace(/\D/g, '').length >= 10) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_FOOD_MANAGER_PHONE;
}

/** Persists Owner and Food Manager phone numbers in localStorage. */
export function saveContactSettings(settings: { ownerPhone?: string; foodManagerPhone?: string }): void {
  try {
    if (settings.ownerPhone !== undefined) {
      const clean = settings.ownerPhone.replace(/\D/g, '');
      if (clean.length >= 10) {
        localStorage.setItem(STORAGE_KEYS.ownerPhone, clean);
      } else {
        localStorage.removeItem(STORAGE_KEYS.ownerPhone);
      }
    }
    if (settings.foodManagerPhone !== undefined) {
      const clean = settings.foodManagerPhone.replace(/\D/g, '');
      if (clean.length >= 10) {
        localStorage.setItem(STORAGE_KEYS.foodManagerPhone, clean);
      } else {
        localStorage.removeItem(STORAGE_KEYS.foodManagerPhone);
      }
    }
  } catch {
    // ignore storage errors
  }
}
