import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_OWNER_PHONE,
  DEFAULT_FOOD_MANAGER_PHONE,
  formatWhatsAppNumber,
  getOwnerPhone,
  getFoodManagerPhone,
  saveContactSettings,
} from './contactSettings';
import { STORAGE_KEYS } from '../config';

describe('contactSettings', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.ownerPhone);
    localStorage.removeItem(STORAGE_KEYS.foodManagerPhone);
  });

  it('returns default numbers when nothing is saved', () => {
    expect(getOwnerPhone()).toBe(DEFAULT_OWNER_PHONE);
    expect(getFoodManagerPhone()).toBe(DEFAULT_FOOD_MANAGER_PHONE);
    expect(DEFAULT_OWNER_PHONE).toBe('7004865824');
    expect(DEFAULT_FOOD_MANAGER_PHONE).toBe('7654476519');
  });

  it('persists and reads updated owner and food manager numbers', () => {
    saveContactSettings({
      ownerPhone: '+91 98765-43210',
      foodManagerPhone: '9123456789',
    });
    expect(getOwnerPhone()).toBe('919876543210');
    expect(getFoodManagerPhone()).toBe('9123456789');
  });

  it('formats 10-digit numbers with 91 prefix and keeps 12-digit numbers intact', () => {
    expect(formatWhatsAppNumber('7654476519')).toBe('917654476519');
    expect(formatWhatsAppNumber('917654476519')).toBe('917654476519');
    expect(formatWhatsAppNumber('', DEFAULT_FOOD_MANAGER_PHONE)).toBe('917654476519');
  });
});
