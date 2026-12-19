const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ElectronAPI', {
  isElectron: true,

  // Windows Thermal Printing (Silent background print)
  printThermal: (html, deviceName, paperWidth) => ipcRenderer.invoke('print-thermal', { html, deviceName, paperWidth }),
  printA4: (html, title) => ipcRenderer.invoke('print-a4', { html, title }),

  // Get all Windows installed / paired printers
  getPrinters: () => ipcRenderer.invoke('get-printers'),

  // Open Windows logs directory in File Explorer
  openLogsFolder: () => ipcRenderer.invoke('open-logs-folder'),

  // Logging (Warning and Error only, no order details)
  logWarning: (category, message) => ipcRenderer.send('log-warn', { category, message }),
  logError: (category, message, details) => ipcRenderer.send('log-error', { category, message, details }),

  // Local Wi-Fi Sync Server Info
  getSyncInfo: () => ipcRenderer.invoke('get-sync-info'),

  // Broadcast tables update to sync server
  syncTables: (tables) => ipcRenderer.send('sync-tables', tables),
  getActiveTables: () => ipcRenderer.invoke('get-active-tables'),
  getNextKotNumber: () => ipcRenderer.invoke('get-next-kot-number'),

  // Listen for table updates from other devices (waiter phones)
  onSyncUpdate: (callback) => {
    const handler = (event, tables) => callback(tables);
    ipcRenderer.on('sync-tables-updated', handler);
    return () => ipcRenderer.removeListener('sync-tables-updated', handler);
  },

  // Active connected waiters list
  getWaiters: () => ipcRenderer.invoke('get-waiters'),
  onWaitersUpdate: (callback) => {
    const handler = (event, waiters) => callback(waiters);
    ipcRenderer.on('sync-waiters-updated', handler);
    return () => ipcRenderer.removeListener('sync-waiters-updated', handler);
  },

  // Listen for hotel operations updates (cloud sync data pulls)
  onHotelOpsUpdate: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('hotel-ops-updated', handler);
    return () => ipcRenderer.removeListener('hotel-ops-updated', handler);
  },

  // Prompt to add inbound Windows Firewall rule for port 5050
  fixFirewall: () => ipcRenderer.invoke('fix-firewall'),

  // Local Database & Owner Analytics
  getAnalytics: (query) => ipcRenderer.invoke('get-analytics', query),
  settleBill: (bill) => ipcRenderer.invoke('settle-bill', bill),
  cancelBill: (data) => ipcRenderer.invoke('cancel-bill', data),
  getRecentBills: (options) => ipcRenderer.invoke('get-recent-bills', options),
  saveAuditLog: (log) => ipcRenderer.invoke('save-audit-log', log),
  saveExpense: (expense) => ipcRenderer.invoke('save-expense', expense),
  deleteExpense: (id) => ipcRenderer.invoke('delete-expense', id),
  getBills: () => ipcRenderer.invoke('get-bills'),
  exportBackup: () => ipcRenderer.invoke('export-backup'),

  // Hotel Operations (Dishes, Rooms & Tables Configuration)
  getMenu: () => ipcRenderer.invoke('get-menu'),
  toggleDishAvailability: (dishId, isAvailable) => ipcRenderer.invoke('toggle-dish-availability', { dishId, isAvailable }),
  saveDish: (dishData) => ipcRenderer.invoke('save-dish', dishData),
  deleteDish: (dishId) => ipcRenderer.invoke('delete-dish', dishId),

  getRooms: () => ipcRenderer.invoke('get-rooms'),
  updateRoomStatus: (roomId, status, guestDetails) => ipcRenderer.invoke('update-room-status', { roomId, status, guestDetails }),
  saveRoom: (roomData) => ipcRenderer.invoke('save-room', roomData),
  deleteRoom: (roomId) => ipcRenderer.invoke('delete-room', roomId),

  getTablesConfig: () => ipcRenderer.invoke('get-tables-config'),
  saveTableConfig: (tableData) => ipcRenderer.invoke('save-table-config', tableData),
  deleteTableConfig: (tableId) => ipcRenderer.invoke('delete-table-config', tableId),

  // Banquet & Event Bookings
  getBanquetBookings: () => ipcRenderer.invoke('get-banquet-bookings'),
  saveBanquetBooking: (booking) => ipcRenderer.invoke('save-banquet-booking', booking),
  deleteBanquetBooking: (id) => ipcRenderer.invoke('delete-banquet-booking', id),

  // Staff Directory, Attendance, Advances & Payroll
  getStaff: () => ipcRenderer.invoke('get-staff'),
  saveStaff: (member) => ipcRenderer.invoke('save-staff', member),
  deleteStaff: (id) => ipcRenderer.invoke('delete-staff', id),
  getStaffAttendance: (query) => ipcRenderer.invoke('get-staff-attendance', query),
  saveStaffAttendance: (payload) => ipcRenderer.invoke('save-staff-attendance', payload),
  getStaffAdvances: (query) => ipcRenderer.invoke('get-staff-advances', query),
  saveStaffAdvance: (entry, options) => ipcRenderer.invoke('save-staff-advance', { entry, options }),
  deleteStaffAdvance: (id, options) => ipcRenderer.invoke('delete-staff-advance', { id, options }),
  getStaffPayroll: (query) => ipcRenderer.invoke('get-staff-payroll', query),
  settleStaffPayroll: (record, options) => ipcRenderer.invoke('settle-staff-payroll', { record, options }),
  unlockStaffPayroll: (id, options) => ipcRenderer.invoke('unlock-staff-payroll', { id, options }),

  // Room Stays & Checkout Billing
  getRoomStays: (query) => ipcRenderer.invoke('get-room-stays', query),
  checkInRoomStay: (stayData) => ipcRenderer.invoke('check-in-room-stay', stayData),
  saveRoomStay: (stayData) => ipcRenderer.invoke('save-room-stay', stayData),
  checkoutRoomStay: (payload) => ipcRenderer.invoke('checkout-room-stay', payload),
  cancelRoomStay: (stayId, reason) => ipcRenderer.invoke('cancel-room-stay', { stayId, reason }),

  // Supabase Cloud Sync
  getCloudConfig: () => ipcRenderer.invoke('get-cloud-config'),
  saveCloudConfig: (config) => ipcRenderer.invoke('save-cloud-config', config),
  testCloudConnection: (url, key) => ipcRenderer.invoke('test-cloud-connection', { url, key }),
  syncCloudNow: () => ipcRenderer.invoke('sync-cloud-now'),
  setCloudSession: (session) => ipcRenderer.invoke('set-cloud-session', session),
  getCloudAccessToken: () => ipcRenderer.invoke('get-cloud-access-token'),
  clearCloudSession: () => ipcRenderer.invoke('clear-cloud-session'),
  getSyncToken: () => ipcRenderer.invoke('get-sync-token'),
  getManagerPin: () => ipcRenderer.invoke('get-manager-pin'),
  setManagerPin: (record) => ipcRenderer.invoke('set-manager-pin', record),
});
