import type { MenuItem } from '../types';

export interface WaiterItemRecord {
  item: MenuItem;
  quantity: number;
  notes?: string;
  firedCount: number;
  updatedAt?: number;
}

export interface TableOrder {
  tableId: string;
  serverName: string;
  openedAt: string;
  status: 'vacant' | 'active' | 'kot_sent' | 'billed';
  kotNumber: number;
  items: { [itemId: string]: WaiterItemRecord };
  removedItems?: { [itemId: string]: number };
  generalNote?: string;
  discountPercent?: number;
  updatedAt?: number;
}

function mergeActiveTableOrders(localTable: TableOrder, remoteTable: TableOrder): TableOrder {
  const rTime = remoteTable.updatedAt || 0;
  const lTime = localTable.updatedAt || 0;
  const remoteWins = rTime >= lTime;
  const winner = remoteWins ? remoteTable : localTable;
  const loser = remoteWins ? localTable : remoteTable;

  const mergedRemoved: { [itemId: string]: number } = {
    ...(loser.removedItems || {}),
    ...(winner.removedItems || {}),
  };
  for (const id of Object.keys(mergedRemoved)) {
    mergedRemoved[id] = Math.max(
      loser.removedItems?.[id] || 0,
      winner.removedItems?.[id] || 0
    );
  }

  const mergedItems: { [itemId: string]: WaiterItemRecord } = { ...(winner.items || {}) };

  for (const [id, loserRec] of Object.entries(loser.items || {})) {
    const winnerRec = mergedItems[id];
    const removedAt = mergedRemoved[id] || 0;

    if (!winnerRec) {
      // Preserve item from older/other device only if it has an explicit item-level timestamp
      // and was not explicitly removed/voided more recently.
      if (loserRec.updatedAt && loserRec.updatedAt > removedAt) {
        mergedItems[id] = loserRec;
      }
      continue;
    }

    const wItemTime = winnerRec.updatedAt || 0;
    const lItemTime = loserRec.updatedAt || 0;
    if (lItemTime > wItemTime) {
      mergedItems[id] = {
        ...loserRec,
        firedCount: Math.max(winnerRec.firedCount || 0, loserRec.firedCount || 0),
      };
    } else if ((loserRec.firedCount || 0) > (winnerRec.firedCount || 0)) {
      mergedItems[id] = {
        ...winnerRec,
        firedCount: loserRec.firedCount,
      };
    }
  }

  return {
    ...winner,
    items: mergedItems,
    ...(Object.keys(mergedRemoved).length > 0 ? { removedItems: mergedRemoved } : {}),
  };
}

/**
 * Merges remote table state into local state (authoritative newest timestamp wins).
 * Rules:
 * 1. If remote is explicitly vacant (settled or cancelled) and rTime >= lTime:
 *    - Table is VACANT with items: {}. Never resurrects settled/cancelled items.
 * 2. If local is vacant and strictly newer than remote (lTime > rTime):
 *    - Table remains VACANT with items: {}.
 * 3. If remote is strictly newer (rTime > lTime):
 *    - Remote table is authoritative. If remote is vacant, it stays vacant.
 * 4. If local is strictly newer (lTime > rTime):
 *    - Local table is kept.
 * 5. If timestamps are equal (rTime === lTime):
 *    - If either side is vacant, vacant wins (cleared/settled table).
 *    - Otherwise adopt remote table.
 */
export function mergeTables(
  local: { [key: string]: TableOrder },
  remote: { [key: string]: TableOrder }
): { [key: string]: TableOrder } {
  if (!remote || typeof remote !== 'object') return local;
  const merged: { [key: string]: TableOrder } = { ...local };

  for (const tableId of Object.keys(remote)) {
    const remoteTable = remote[tableId];
    const localTable = merged[tableId];

    if (!localTable) {
      merged[tableId] = remoteTable;
      continue;
    }

    const rTime = remoteTable.updatedAt || 0;
    const lTime = localTable.updatedAt || 0;

    // Rule 1: Remote is explicitly vacant and rTime >= lTime -> table is VACANT
    if (remoteTable.status === 'vacant' && rTime >= lTime) {
      merged[tableId] = {
        ...remoteTable,
        items: {},
      };
      continue;
    }

    // Rule 2: Local is vacant and strictly newer than remote -> local remains VACANT
    if (localTable.status === 'vacant' && lTime > rTime) {
      merged[tableId] = {
        ...localTable,
        items: {},
      };
      continue;
    }

    // Rule 3: Remote is strictly newer -> merge active items without dropping concurrent adds
    if (rTime > lTime) {
      merged[tableId] = mergeActiveTableOrders(localTable, remoteTable);
      continue;
    }

    // Rule 4: Local is strictly newer -> merge active items without dropping concurrent adds
    if (lTime > rTime) {
      merged[tableId] = mergeActiveTableOrders(localTable, remoteTable);
      continue;
    }

    // Rule 5: Timestamps are equal -> vacant wins, or merge active items
    if (remoteTable.status === 'vacant' || localTable.status === 'vacant') {
      const vacantTbl = remoteTable.status === 'vacant' ? remoteTable : localTable;
      merged[tableId] = {
        ...vacantTbl,
        status: 'vacant',
        items: {},
      };
    } else {
      merged[tableId] = mergeActiveTableOrders(localTable, remoteTable);
    }
  }

  return merged;
}
