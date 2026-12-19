const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const logger = require('./logger.cjs');
const syncServer = require('./syncServer.cjs');
const db = require('./database.cjs');
const cloudSync = require('./cloudSync.cjs');

// Global Exception Handlers (Writes to Windows logs folder)
process.on('uncaughtException', (error) => {
  logger.error('System', 'Uncaught Exception in Electron Main Process', error);
});

process.on('unhandledRejection', (reason) => {
  logger.error('System', 'Unhandled Promise Rejection in Electron Main Process', reason);
});

let mainWindow = null;

function createWindow() {
  let iconPath = path.join(__dirname, '../dist/icons/hotel-rj-emblem.png');
  if (!fs.existsSync(iconPath)) {
    iconPath = path.join(__dirname, '../public/icons/hotel-rj-emblem.png');
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 1024,
    minHeight: 680,
    title: 'Hotel RJ - Counter POS',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Load the built Vite production app
  const indexPath = path.join(__dirname, '../dist/index.html');
  mainWindow.loadFile(indexPath);

  // Never let the POS window navigate away or open arbitrary windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  // Start the Local Wi-Fi Sync Server for Waiter Android Phones
  try {
    syncServer.start(
      (updatedTables, incomingPatch) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('sync-tables-updated', {
            tables: updatedTables,
            incomingPatch: incomingPatch || null,
          });
        }
      },
      (waitersList) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('sync-waiters-updated', waitersList);
        }
      }
    );
  } catch (err) {
    logger.error('SyncServer', 'Could not initialize local sync server', err);
  }

  // Notify UI renderer whenever Supabase cloud sync merges fresh data
  cloudSync.onDataUpdatedCallback = (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('hotel-ops-updated', data);
    }
  };

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  syncServer.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// -------------------------------------------------------------
// IPC Handlers
// -------------------------------------------------------------

// Silent Background Thermal Printing (Windows Bluetooth or USB)
ipcMain.handle('print-thermal', async (event, { html, deviceName, paperWidth }) => {
  return new Promise((resolve) => {
    try {
      const printWin = new BrowserWindow({
        show: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });

      const is80mm = paperWidth === '80mm';
      const pageMm = is80mm ? '80mm' : '58mm';
      // 58mm rolls have ~48mm printable width (use 46mm for safe margins); 80mm rolls have ~72mm printable width
      const contentMm = is80mm ? '72mm' : '46mm';

      const fullHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              @page { size: ${pageMm} auto; margin: 0; }
              * {
                box-sizing: border-box;
                color: #000 !important;
                -webkit-print-color-adjust: exact;
              }
              body {
                width: ${contentMm};
                max-width: ${contentMm};
                margin: 0;
                padding: 2px 3px;
                overflow-x: hidden;
                font-family: 'Arial', 'Segoe UI', Tahoma, sans-serif;
                font-size: ${is80mm ? '12px' : '10.5px'};
                font-weight: 700;
                line-height: 1.3;
                color: #000;
                background: #fff;
                -webkit-font-smoothing: none;
              }
            </style>
          </head>
          <body>
            ${html}
          </body>
        </html>
      `;

      printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`);

      printWin.webContents.on('did-finish-load', () => {
        printWin.webContents.print(
          {
            silent: true,
            printBackground: true,
            deviceName: deviceName ? deviceName : undefined,
            margins: { marginType: 'none' },
          },
          (success, failureReason) => {
            if (!success) {
              logger.warn('Printer', `Silent print failed for device "${deviceName || 'Default'}": ${failureReason}`);
              resolve({ success: false, error: failureReason });
            } else {
              resolve({ success: true, method: deviceName ? `Windows Printer (${deviceName})` : 'Windows Default Printer' });
            }
            try {
              printWin.close();
            } catch {}
          }
        );
      });

      printWin.webContents.on('did-fail-load', (e, code, desc) => {
        logger.error('Printer', `Failed to render receipt HTML: ${desc}`);
        resolve({ success: false, error: desc });
        try {
          printWin.close();
        } catch {}
      });
    } catch (err) {
      logger.error('Printer', 'Thermal print execution error', err);
      resolve({ success: false, error: err.message });
    }
  });
});

// A4 Tax Invoice Print / Save as PDF Dialog (Electron)
ipcMain.handle('print-a4', async (event, { html, title }) => {
  return new Promise((resolve) => {
    try {
      const printWin = new BrowserWindow({
        width: 850,
        height: 1100,
        show: false,
        title: title || 'Hotel RJ - Tax Invoice',
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });

      const fullHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>${title || 'Hotel RJ - Tax Invoice'}</title>
            <style>
              @page { size: A4; margin: 12mm; }
              * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              body { margin: 0; padding: 0; background: #fff; color: #0f172a; }
            </style>
          </head>
          <body>
            ${html}
          </body>
        </html>
      `;

      printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`);
      printWin.webContents.on('did-finish-load', () => {
        printWin.webContents.print(
          {
            silent: false,
            printBackground: true,
            pageSize: 'A4',
          },
          (success, failureReason) => {
            resolve(success ? { success: true, method: 'A4 Print / PDF' } : { success: false, error: failureReason || 'Cancelled' });
            try {
              printWin.close();
            } catch {}
          }
        );
      });
      printWin.webContents.on('did-fail-load', (e, code, desc) => {
        resolve({ success: false, error: desc });
        try {
          printWin.close();
        } catch {}
      });
    } catch (err) {
      resolve({ success: false, error: err.message });
    }
  });
});

// Get installed Windows printers (Bluetooth & USB)
ipcMain.handle('get-printers', async () => {
  try {
    if (!mainWindow) return [];
    const list = await mainWindow.webContents.getPrintersAsync();
    return list.map((p) => ({
      name: p.name,
      displayName: p.displayName,
      isDefault: p.isDefault,
      status: p.status,
    }));
  } catch (err) {
    logger.warn('Printer', 'Could not query Windows printers', err.message);
    return [];
  }
});

// Open Logs Folder in Windows File Explorer
ipcMain.handle('open-logs-folder', async () => {
  try {
    const dir = logger.getLogsDirectory();
    await shell.openPath(dir);
    return { success: true, path: dir };
  } catch (err) {
    logger.error('System', 'Failed to open logs folder', err);
    return { success: false, error: err.message };
  }
});

// Logging IPC from renderer (Strictly WARN and ERROR only)
ipcMain.on('log-warn', (event, { category, message }) => {
  logger.warn(category || 'App', message);
});

ipcMain.on('log-error', (event, { category, message, details }) => {
  logger.error(category || 'App', message, details);
});

// Sync server info
ipcMain.handle('get-sync-info', () => {
  return syncServer.getServerInfo();
});

ipcMain.handle('get-sync-token', () => {
  return syncServer.syncToken;
});

// Manager PIN persistence in local DB
ipcMain.handle('get-manager-pin', () => {
  return db.getManagerPin();
});

ipcMain.handle('set-manager-pin', (event, record) => {
  return db.setManagerPin(record);
});

// Sync tables broadcast from counter window
ipcMain.on('sync-tables', (event, tables) => {
  syncServer.updateState(tables);
});

// Get persisted active tables state from Counter DB
ipcMain.handle('get-active-tables', () => {
  return syncServer.tablesState;
});

// Allocate next global daily KOT number
ipcMain.handle('get-next-kot-number', () => {
  return db.getNextKotNumber();
});

// Get connected waiters list
ipcMain.handle('get-waiters', () => {
  return syncServer.getWaitersList();
});

// Prompt to fix Windows Defender Firewall for Port 5050 and set Wi-Fi to Private
ipcMain.handle('fix-firewall', async () => {
  const { exec } = require('child_process');
  return new Promise((resolve) => {
    const psScript = `Set-NetConnectionProfile -InterfaceAlias ''Wi-Fi'' -NetworkCategory Private -ErrorAction SilentlyContinue; netsh advfirewall firewall add rule name=\\\"Hotel RJ Counter POS (Port 5050)\\\" dir=in action=allow protocol=TCP localport=5050 profile=any`;
    const psCmd = `powershell -Command "Start-Process powershell -ArgumentList '-NoProfile -Command ${psScript}' -Verb RunAs"`;
    exec(psCmd, (err) => {
      if (err) {
        logger.error('Firewall', 'Failed to prompt for firewall rule', err);
        resolve({ success: false, error: err.message });
      } else {
        logger.warn('Firewall', 'Windows Firewall rule and Private network profile prompt initiated');
        resolve({ success: true, message: 'Firewall rule & Private Wi-Fi configured' });
      }
    });
  });
});

// -------------------------------------------------------------
// Database & Analytics IPC Handlers
// -------------------------------------------------------------
ipcMain.handle('get-analytics', async (event, query) => {
  return db.getAnalytics(query);
});

ipcMain.handle('export-backup', async () => {
  return db.exportBackup();
});

ipcMain.handle('settle-bill', async (event, bill) => {
  try {
    const record = db.saveSettledBill(bill);
    if (bill && bill.tableId) {
      const currentTable = syncServer.tablesState[bill.tableId];
      const vacantTable = {
        tableId: bill.tableId,
        serverName: bill.serverName || 'Staff',
        openedAt: '',
        status: 'vacant',
        kotNumber: currentTable ? (currentTable.kotNumber || 1) + 1 : 1,
        items: {},
        generalNote: '',
        updatedAt: Date.now(),
      };
      syncServer.updateState({ [bill.tableId]: vacantTable });
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-tables-updated', {
          tables: syncServer.tablesState,
          incomingPatch: { [bill.tableId]: vacantTable },
        });
      }
    }
    if (cloudSync && cloudSync.isConfigured()) {
      setTimeout(() => cloudSync.syncAll().catch((err) => logger.warn('CloudSync', 'Sync error on bill settle', err)), 100);
    }
    return { success: true, bill: record };
  } catch (err) {
    logger.error('Database', 'Error settling bill', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-audit-log', async (event, log) => {
  try {
    const record = db.saveAuditLog(log);
    if (cloudSync && cloudSync.isConfigured()) {
      setTimeout(() => cloudSync.syncAll().catch(() => {}), 200);
    }
    return { success: true, log: record };
  } catch (err) {
    logger.error('Database', 'Error saving audit log', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-expense', async (event, expense) => {
  try {
    const record = db.saveExpense(expense);
    if (cloudSync && cloudSync.isConfigured()) {
      try {
        await cloudSync.pushToCloud();
      } catch (e) {
        logger.warn('CloudSync', 'Error pushing expense to cloud: ' + e.message);
      }
    }
    return { success: true, expense: record };
  } catch (err) {
    logger.error('Database', 'Error saving expense', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-expense', async (event, id) => {
  try {
    db.deleteExpense(id);
    if (cloudSync && cloudSync.isConfigured()) {
      try {
        const dRes = await cloudSync.deleteFromCloud('expenses', 'id', id);
        if (dRes && dRes.success) {
          db.removePendingDeletion('expenses', id);
        }
      } catch (e) {
        logger.warn('CloudSync', 'Error deleting expense from cloud: ' + e.message);
      }
    }
    return { success: true };
  } catch (err) {
    logger.error('Database', 'Error deleting expense', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('cancel-bill', async (event, { billId, reason, cancelledBy }) => {
  const result = db.cancelBill(billId, reason, cancelledBy);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.syncAll().catch((err) => console.warn('[CloudSync] Background sync error on bill cancel:', err));
  }
  return result;
});

ipcMain.handle('get-recent-bills', async (event, { limit } = {}) => {
  return db.getRecentBills(limit || 60);
});

ipcMain.handle('get-bills', async () => {
  return db.data.settledBills.slice(0, 50);
});

// -------------------------------------------------------------
// Hotel Operations IPC Handlers (Dishes, Rooms, Tables Config)
// -------------------------------------------------------------
ipcMain.handle('get-menu', async () => {
  return db.getMenu();
});

ipcMain.handle('toggle-dish-availability', async (event, { dishId, isAvailable }) => {
  const result = db.toggleDishAvailability(dishId, isAvailable);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing dish availability: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('save-dish', async (event, dishData) => {
  const originalId = dishData?.originalId;
  const result = db.saveDish(dishData, originalId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      if (result.renamedFrom) {
        await cloudSync.deleteFromCloud('menu_items', 'id', result.renamedFrom);
      }
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing saved dish: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('delete-dish', async (event, dishId) => {
  const result = db.deleteDish(dishId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const targetId = result.deletedId || dishId;
      const dRes = await cloudSync.deleteFromCloud('menu_items', 'id', targetId);
      if (dRes && dRes.success) {
        db.removePendingDeletion('menu_items', targetId);
      }
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting dish from cloud: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('get-rooms', async () => {
  return db.getRooms();
});

ipcMain.handle('update-room-status', async (event, { roomId, status, guestDetails }) => {
  const result = db.updateRoomStatus(roomId, status, guestDetails);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing room status: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('save-room', async (event, roomData) => {
  const originalId = roomData?.originalId;
  const result = db.saveRoom(roomData, originalId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      if (result.renamedFrom) {
        await cloudSync.deleteFromCloud('rooms', 'id', result.renamedFrom);
      }
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing saved room: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('delete-room', async (event, roomId) => {
  const result = db.deleteRoom(roomId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const targetId = result.deletedId || roomId;
      const dRes = await cloudSync.deleteFromCloud('rooms', 'id', targetId);
      if (dRes && dRes.success) {
        db.removePendingDeletion('rooms', targetId);
      }
      if (targetId !== roomId) {
        await cloudSync.deleteFromCloud('rooms', 'id', roomId);
      }
      const alt = targetId.toLowerCase().replace(/\s+/g, '-');
      if (alt !== targetId.toLowerCase()) {
        await cloudSync.deleteFromCloud('rooms', 'id', alt);
      }
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting room from cloud: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('get-tables-config', async () => {
  return db.getTablesConfig();
});

ipcMain.handle('save-table-config', async (event, tableData) => {
  const originalId = tableData?.originalId;
  const result = db.saveTableConfig(tableData, originalId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      if (result.renamedFrom) {
        await cloudSync.deleteFromCloud('tables_config', 'id', result.renamedFrom);
      }
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing saved table: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('delete-table-config', async (event, tableId) => {
  const result = db.deleteTableConfig(tableId);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const targetId = result.deletedId || tableId;
      const dRes = await cloudSync.deleteFromCloud('tables_config', 'id', targetId);
      if (dRes && dRes.success) {
        db.removePendingDeletion('tables_config', targetId);
      }
      if (targetId !== tableId) {
        await cloudSync.deleteFromCloud('tables_config', 'id', tableId);
      }
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting table config from cloud: ' + e.message);
    }
  }
  return result;
});

// Banquet & Event Bookings IPC Handlers
ipcMain.handle('get-banquet-bookings', async () => {
  return db.getBanquetBookings();
});

ipcMain.handle('save-banquet-booking', async (event, booking) => {
  const result = db.saveBanquetBooking(booking);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing banquet booking: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('delete-banquet-booking', async (event, id) => {
  const result = db.deleteBanquetBooking(id);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const dRes = await cloudSync.deleteFromCloud('banquet_bookings', 'id', id);
      if (dRes && dRes.success) {
        db.removePendingDeletion('banquet_bookings', id);
      }
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting banquet booking from cloud: ' + e.message);
    }
  }
  return result;
});

// -------------------------------------------------------------
// Staff Directory, Attendance, Advances & Payroll IPC Handlers
// -------------------------------------------------------------
ipcMain.handle('get-staff', async () => db.getStaffMembers());

ipcMain.handle('save-staff', async (event, member) => {
  const result = db.saveStaffMember(member);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing staff member: ' + e.message));
  }
  return result;
});

ipcMain.handle('delete-staff', async (event, id) => {
  const result = db.deleteStaffMember(id);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const dRes = await cloudSync.deleteFromCloud('staff_members', 'id', id);
      if (dRes && dRes.success) db.removePendingDeletion('staff_members', id);
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting staff member from cloud: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('get-staff-attendance', async (event, query) => db.getStaffAttendance(query));

ipcMain.handle('save-staff-attendance', async (event, payload) => {
  const result = db.saveStaffAttendance(payload);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing staff attendance: ' + e.message));
  }
  return result;
});

ipcMain.handle('get-staff-advances', async (event, query) => db.getStaffAdvances(query));

ipcMain.handle('save-staff-advance', async (event, { entry, options }) => {
  const result = db.saveStaffAdvance(entry, options);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing staff advance: ' + e.message));
  }
  return result;
});

ipcMain.handle('delete-staff-advance', async (event, { id, options }) => {
  const result = db.deleteStaffAdvance(id, options);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      const dRes = await cloudSync.deleteFromCloud('staff_advances', 'id', id);
      if (dRes && dRes.success) db.removePendingDeletion('staff_advances', id);
      if (result.deletedExpenseId) {
        const eRes = await cloudSync.deleteFromCloud('expenses', 'id', result.deletedExpenseId);
        if (eRes && eRes.success) db.removePendingDeletion('expenses', result.deletedExpenseId);
      }
    } catch (e) {
      logger.warn('CloudSync', 'Error deleting staff advance from cloud: ' + e.message);
    }
  }
  return result;
});

ipcMain.handle('get-staff-payroll', async (event, query) => db.getStaffPayroll(query));

ipcMain.handle('settle-staff-payroll', async (event, { record, options }) => {
  const result = db.settleStaffPayroll(record, options);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing staff payroll: ' + e.message));
  }
  return result;
});

ipcMain.handle('unlock-staff-payroll', async (event, { id, options }) => {
  const result = db.unlockStaffPayroll(id, options);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    try {
      if (result.deletedExpenseId) {
        const eRes = await cloudSync.deleteFromCloud('expenses', 'id', result.deletedExpenseId);
        if (eRes && eRes.success) db.removePendingDeletion('expenses', result.deletedExpenseId);
      }
      await cloudSync.pushToCloud();
    } catch (e) {
      logger.warn('CloudSync', 'Error syncing unlocked staff payroll: ' + e.message);
    }
  }
  return result;
});

// -------------------------------------------------------------
// Room Stays & Checkout Billing IPC Handlers
// -------------------------------------------------------------
ipcMain.handle('get-room-stays', async (event, query) => db.getRoomStays(query));

ipcMain.handle('check-in-room-stay', async (event, stayData) => {
  const result = db.checkInRoomStay(stayData);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing room check-in: ' + e.message));
  }
  return result;
});

ipcMain.handle('save-room-stay', async (event, stayData) => {
  const result = db.saveRoomStay(stayData);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing room stay: ' + e.message));
  }
  return result;
});

ipcMain.handle('checkout-room-stay', async (event, payload) => {
  const result = db.checkoutRoomStay(payload);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing room checkout: ' + e.message));
  }
  return result;
});

ipcMain.handle('cancel-room-stay', async (event, { stayId, reason }) => {
  const result = db.cancelRoomStay(stayId, reason);
  if (result.success && cloudSync && cloudSync.isConfigured()) {
    cloudSync.pushToCloud().catch((e) => logger.warn('CloudSync', 'Error syncing room stay cancel: ' + e.message));
  }
  return result;
});

// -------------------------------------------------------------
// Supabase Cloud Sync IPC Handlers
// -------------------------------------------------------------
ipcMain.handle('get-cloud-config', async () => {
  return cloudSync.getPublicConfig();
});

ipcMain.handle('save-cloud-config', async (event, config) => {
  return cloudSync.saveConfig(config);
});

ipcMain.handle('test-cloud-connection', async (event, { url, key }) => {
  return cloudSync.testConnection(url, key);
});

ipcMain.handle('sync-cloud-now', async () => {
  return cloudSync.syncAll();
});

ipcMain.handle('set-cloud-session', async (event, session) => {
  return cloudSync.setSession(session);
});

ipcMain.handle('get-cloud-access-token', async () => {
  return cloudSync.getAccessToken();
});

ipcMain.handle('clear-cloud-session', async () => {
  return cloudSync.clearSession();
});
