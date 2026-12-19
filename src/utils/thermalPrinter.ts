/**
 * Bulletproof Thermal Receipt & KOT Engine
 * Supports 58mm / 80mm Bluetooth Printers & Android Print Spooler
 * 100% Free - Zero extra apps required
 */

import { Logger } from './logger';

export interface ReceiptItem {
  name: string;
  quantity: number;
  price?: number;
  notes?: string;
}

export interface KOTPrintData {
  tableNumber: string;
  kotNumber: number;
  serverName: string;
  timestamp: string;
  items: ReceiptItem[];
  orderNote?: string;
  isTakeaway?: boolean;
}

export interface BillPrintData {
  tableNumber: string;
  billNumber: string;
  serverName: string;
  timestamp: string;
  items: ReceiptItem[];
  subtotal: number;
  gstRate?: number; // default 5%
  discount?: number;
  discountPercent?: number;
  grandTotal: number;
  paymentMode?: string;
  isTakeaway?: boolean;
}

export type PaperWidth = '58mm' | '80mm';
export const PAPER_WIDTH_STORAGE_KEY = 'hotel_rj_paper_width';

export function getPaperWidth(): PaperWidth {
  try {
    const saved = localStorage.getItem(PAPER_WIDTH_STORAGE_KEY);
    return saved === '80mm' ? '80mm' : '58mm';
  } catch {
    return '58mm';
  }
}

export function setPaperWidth(width: PaperWidth): void {
  try {
    localStorage.setItem(PAPER_WIDTH_STORAGE_KEY, width);
  } catch {}
}

function getReceiptMetrics(paperWidth: PaperWidth) {
  if (paperWidth === '80mm') {
    return {
      pageMm: '80mm',
      contentMm: '72mm',
      baseFontPx: 12,
      subFontPx: 10.5,
      titleFontPx: 17,
      totalFontPx: 15,
      escCols: 48,
    };
  }
  // 58mm (2-inch) rolls have ~48mm printable width; 46mm prevents right-edge clipping
  return {
    pageMm: '58mm',
    contentMm: '46mm',
    baseFontPx: 10.5,
    subFontPx: 9.5,
    titleFontPx: 15,
    totalFontPx: 13.5,
    escCols: 32,
  };
}

// Global cached bluetooth device connection (if Web Bluetooth is available)
// eslint-disable-next-line prefer-const
let cachedDevice: any = null;
// eslint-disable-next-line prefer-const
let cachedCharacteristic: any = null;

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const BluetoothPrinter = {
  /**
   * Check if Native Android Bridge is available
   */
  isNativeAndroidAvailable(): boolean {
    return typeof window !== 'undefined' && Boolean((window as any).AndroidPrinter);
  },

  /**
   * Check if running inside Windows Electron Desktop App
   */
  isElectron(): boolean {
    return typeof window !== 'undefined' && Boolean((window as any).ElectronAPI?.isElectron);
  },

  /**
   * Query Windows Installed Printers (Bluetooth / USB)
   */
  async getWindowsPrinters(): Promise<Array<{ name: string; displayName?: string; isDefault?: boolean }>> {
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI && typeof electronAPI.getPrinters === 'function') {
      try {
        return await electronAPI.getPrinters();
      } catch (e) {
        console.warn('Could not query Windows printers', e);
      }
    }
    return [];
  },

  /**
   * Open the Windows application logs folder in File Explorer
   */
  openWindowsLogsFolder(): void {
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI && typeof electronAPI.openLogsFolder === 'function') {
      electronAPI.openLogsFolder();
    }
  },

  /**
   * Check if Web Bluetooth is supported in browser
   */
  isWebBluetoothSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  },

  /**
   * Get list of paired Bluetooth devices via native Android bridge
   */
  getPairedDevices(): Array<{ name: string; address: string }> {
    const androidPrinter = (window as any).AndroidPrinter;
    if (androidPrinter && typeof androidPrinter.getPairedBluetoothPrinters === 'function') {
      try {
        const json = androidPrinter.getPairedBluetoothPrinters();
        const parsed = JSON.parse(json);
        if (Array.isArray(parsed)) {
          return parsed.filter((d) => d.address);
        }
      } catch (e: any) {
        Logger.error('Printer', 'Failed to parse paired printers', e);
      }
    }
    return [];
  },

  /**
   * Get name of currently selected/connected printer
   */
  getConnectedDeviceName(): string | null {
    if (cachedDevice && cachedDevice.gatt && cachedDevice.gatt.connected) {
      return cachedDevice.name || 'Thermal Printer';
    }
    const saved = localStorage.getItem('hotel_rj_printer_name');
    return saved || null;
  },

  /**
   * Print Kitchen Order Ticket (KOT)
   * Tries direct Bluetooth SPP first, then Android System PrintManager spooler, then Web print
   */
  async printKOT(data: KOTPrintData): Promise<{ success: boolean; method: string; error?: string }> {
    Logger.info('Printer', `Initiating KOT #${data.kotNumber} for table ${data.tableNumber}`);

    const paperWidth = getPaperWidth();

    // 0. Windows Desktop App (Electron) Silent Background Thermal Print
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI?.isElectron) {
      Logger.info('Printer', `Windows Electron native printer engine detected (${paperWidth})`);
      const selectedDevice = localStorage.getItem('hotel_rj_windows_printer') || '';
      try {
        const res = await electronAPI.printThermal(generateKOTHtml(data, paperWidth), selectedDevice, paperWidth);
        if (res.success) {
          Logger.success('Printer', `KOT #${data.kotNumber} printed via ${res.method}`);
          return { success: true, method: res.method };
        } else {
          Logger.warn('Printer', `Windows print warning: ${res.error}`);
          electronAPI.logWarning('Printer', `Silent print failed: ${res.error}`);
        }
      } catch (err: any) {
        Logger.error('Printer', `Windows print error: ${err?.message}`);
        electronAPI.logError('Printer', 'Windows thermal print error', err?.message);
      }
    }

    const androidPrinter = (window as any).AndroidPrinter;
    if (androidPrinter) {
      Logger.info('Printer', `Android native printer interface found (${paperWidth})`);
      const escpos = generateKOTEscPos(data, paperWidth);
      const base64 = uint8ArrayToBase64(escpos);
      const savedAddress = localStorage.getItem('hotel_rj_printer_address') || '';

      // 1. Attempt Direct Bluetooth SPP
      try {
        Logger.info('Printer', `Attempting Bluetooth direct print (address: "${savedAddress || 'auto'}")`);
        const resJson = androidPrinter.printBluetooth(savedAddress, base64);
        const res = JSON.parse(resJson);
        if (res.success) {
          const device = res.deviceName || 'Bluetooth Printer';
          Logger.success('Printer', `KOT #${data.kotNumber} printed to ${device}`);
          return { success: true, method: `Bluetooth (${device})` };
        } else {
          Logger.warn('Printer', `Bluetooth returned: ${res.error || 'unspecified'}. Trying System Spooler...`);
        }
      } catch (err: any) {
        Logger.warn('Printer', `Bluetooth direct call error: ${err?.message}`);
      }

      // 2. Fallback to Android Native System Print Spooler (PrintManager)
      try {
        Logger.info('Printer', 'Opening Android System Print dialog');
        androidPrinter.printHtml(generateKOTHtml(data, paperWidth), `KOT_${data.tableNumber}_#${data.kotNumber}`);
        return { success: true, method: 'Android System Print Spooler' };
      } catch (err: any) {
        Logger.error('Printer', `Android PrintManager failed: ${err?.message}`);
      }
    }

    // 3. Web Bluetooth (if paired in supported browser)
    if (cachedCharacteristic && cachedDevice?.gatt?.connected) {
      try {
        const escpos = generateKOTEscPos(data, paperWidth);
        await this.sendBytes(escpos);
        Logger.success('Printer', 'KOT printed via Web Bluetooth');
        return { success: true, method: 'Web Bluetooth' };
      } catch (err: any) {
        Logger.warn('Printer', `Web Bluetooth write failed: ${err?.message}`);
      }
    }

    // 4. Browser Print Fallback
    Logger.info('Printer', 'Executing browser print spooler');
    printViaAndroidSpooler(generateKOTHtml(data, paperWidth), paperWidth);
    return { success: true, method: 'Browser Print' };
  },

  /**
   * Print Final Customer Bill (Tax Invoice)
   */
  async printBill(data: BillPrintData): Promise<{ success: boolean; method: string; error?: string }> {
    Logger.info('Printer', `Initiating Bill #${data.billNumber} for table ${data.tableNumber}`);

    const paperWidth = getPaperWidth();

    // 0. Windows Desktop App (Electron) Silent Background Thermal Print
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI?.isElectron) {
      Logger.info('Printer', `Windows Electron native printer engine detected for Bill (${paperWidth})`);
      const selectedDevice = localStorage.getItem('hotel_rj_windows_printer') || '';
      try {
        const res = await electronAPI.printThermal(generateBillHtml(data, paperWidth), selectedDevice, paperWidth);
        if (res.success) {
          Logger.success('Printer', `Bill #${data.billNumber} printed via ${res.method}`);
          return { success: true, method: res.method };
        } else {
          Logger.warn('Printer', `Windows print warning: ${res.error}`);
          electronAPI.logWarning('Printer', `Silent bill print failed: ${res.error}`);
        }
      } catch (err: any) {
        Logger.error('Printer', `Windows print error: ${err?.message}`);
        electronAPI.logError('Printer', 'Windows thermal print bill error', err?.message);
      }
    }

    const androidPrinter = (window as any).AndroidPrinter;
    if (androidPrinter) {
      const escpos = generateBillEscPos(data, paperWidth);
      const base64 = uint8ArrayToBase64(escpos);
      const savedAddress = localStorage.getItem('hotel_rj_printer_address') || '';

      // 1. Direct Bluetooth SPP
      try {
        const resJson = androidPrinter.printBluetooth(savedAddress, base64);
        const res = JSON.parse(resJson);
        if (res.success) {
          const device = res.deviceName || 'Bluetooth Printer';
          Logger.success('Printer', `Bill #${data.billNumber} printed to ${device}`);
          return { success: true, method: `Bluetooth (${device})` };
        } else {
          Logger.warn('Printer', `Bluetooth returned: ${res.error}. Falling back to System Spooler...`);
        }
      } catch (err: any) {
        Logger.warn('Printer', `Bluetooth call error: ${err?.message}`);
      }

      // 2. Android Native PrintManager
      try {
        Logger.info('Printer', 'Opening Android System Print dialog for Bill');
        androidPrinter.printHtml(generateBillHtml(data, paperWidth), `Bill_${data.billNumber}`);
        return { success: true, method: 'Android System Print Spooler' };
      } catch (err: any) {
        Logger.error('Printer', `Android PrintManager failed: ${err?.message}`);
      }
    }

    if (cachedCharacteristic && cachedDevice?.gatt?.connected) {
      try {
        const escpos = generateBillEscPos(data, paperWidth);
        await this.sendBytes(escpos);
        Logger.success('Printer', 'Bill printed via Web Bluetooth');
        return { success: true, method: 'Web Bluetooth' };
      } catch (err: any) {
        Logger.warn('Printer', `Web Bluetooth write failed: ${err?.message}`);
      }
    }

    printViaAndroidSpooler(generateBillHtml(data, paperWidth), paperWidth);
    return { success: true, method: 'Browser Print' };
  },

  /**
   * Print thermal test receipt
   */
  async printTestReceipt(): Promise<{ success: boolean; method: string }> {
    const paperWidth = getPaperWidth();
    Logger.info('Printer', `Initiating Test Print Slip (${paperWidth})`);
    const testData: KOTPrintData = {
      tableNumber: 'TEST',
      kotNumber: 1,
      serverName: 'Hotel RJ POS',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      items: [
        { name: 'Hotel RJ Thermal Printer', quantity: 1, notes: 'Self-Test OK!' },
        { name: `${paperWidth} Paper Roll Configured`, quantity: 1 },
      ],
      orderNote: 'Thermal printing is working properly!',
    };

    return await this.printKOT(testData);
  },

  /**
   * Print any thermal HTML slip (e.g., Staff Salary Slip) via Electron / Android PrintManager / Browser
   */
  async printRawHtmlReceipt(html: string, jobName = 'HotelRJ_Slip'): Promise<{ success: boolean; method: string; error?: string }> {
    const paperWidth = getPaperWidth();
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI?.isElectron && electronAPI.printThermal) {
      const selectedDevice = localStorage.getItem('hotel_rj_windows_printer') || '';
      try {
        const res = await electronAPI.printThermal(html, selectedDevice, paperWidth);
        if (res.success) return { success: true, method: res.method };
      } catch (err: any) {
        Logger.warn('Printer', `Windows raw HTML print warning: ${err?.message}`);
      }
    }

    const androidPrinter = (window as any).AndroidPrinter;
    if (androidPrinter?.printHtml) {
      try {
        androidPrinter.printHtml(html, jobName);
        return { success: true, method: 'Android System Print Spooler' };
      } catch (err: any) {
        Logger.warn('Printer', `Android raw HTML print failed: ${err?.message}`);
      }
    }

    printViaAndroidSpooler(html, paperWidth);
    return { success: true, method: 'Browser Print' };
  },

  /**
   * Print or Save-as-PDF an A4 Tax Invoice
   */
  async printA4Html(html: string, title = 'HotelRJ_Tax_Invoice'): Promise<{ success: boolean; method: string; error?: string }> {
    const electronAPI = (window as any).ElectronAPI;
    if (electronAPI?.isElectron && electronAPI.printA4) {
      try {
        const res = await electronAPI.printA4(html, title);
        return { success: Boolean(res?.success), method: res?.method || 'A4 Print / PDF', error: res?.error };
      } catch (err: any) {
        Logger.warn('Printer', `A4 print error: ${err?.message}`);
      }
    }

    const androidPrinter = (window as any).AndroidPrinter;
    if (androidPrinter?.printHtml) {
      try {
        androidPrinter.printHtml(html, title);
        return { success: true, method: 'Android Print / PDF' };
      } catch (err: any) {
        Logger.warn('Printer', `Android A4 PrintManager failed: ${err?.message}`);
      }
    }

    let printArea = document.getElementById('thermal-print-area');
    if (!printArea) {
      printArea = document.createElement('div');
      printArea.id = 'thermal-print-area';
      document.body.appendChild(printArea);
    }
    let style = document.getElementById('thermal-print-stylesheet') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'thermal-print-stylesheet';
      document.head.appendChild(style);
    }
    style.innerHTML = `
      #thermal-print-area { display: none; }
      @media print {
        body > *:not(#thermal-print-area) { display: none !important; }
        #thermal-print-area {
          display: block !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #fff !important;
          color: #0f172a !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        @page { size: A4; margin: 12mm; }
      }
    `;
    printArea.innerHTML = html;
    setTimeout(() => {
      window.print();
    }, 100);
    return { success: true, method: 'Browser A4 Print / PDF' };
  },

  /**
   * Helper to send raw ESC/POS bytes over Bluetooth characteristic in chunks
   */
  async sendBytes(bytes: Uint8Array): Promise<boolean> {
    if (!cachedCharacteristic) return false;
    const chunkSize = 256;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (cachedCharacteristic.writeValueWithoutResponse) {
        await cachedCharacteristic.writeValueWithoutResponse(chunk);
      } else {
        await cachedCharacteristic.writeValue(chunk);
      }
      await new Promise((r) => setTimeout(r, 20));
    }
    return true;
  },
};

// ---------------------------------------------------------
// Universal Android Spooler Print Engine (Rock Solid)
// ---------------------------------------------------------

function printViaAndroidSpooler(htmlContent: string, paperWidth: PaperWidth = getPaperWidth()) {
  const m = getReceiptMetrics(paperWidth);
  // Ensure print area exists
  let printArea = document.getElementById('thermal-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'thermal-print-area';
    document.body.appendChild(printArea);
  }

  // Ensure thermal print stylesheet exists and reflects the active paper width
  let style = document.getElementById('thermal-print-stylesheet') as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = 'thermal-print-stylesheet';
    document.head.appendChild(style);
  }
  style.innerHTML = `
      #thermal-print-area {
        display: none;
      }
      @media print {
        body > *:not(#thermal-print-area) {
          display: none !important;
        }
        #thermal-print-area {
          display: block !important;
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: ${m.contentMm} !important;
          max-width: ${m.contentMm} !important;
          margin: 0 !important;
          padding: 2px 3px !important;
          overflow-x: hidden !important;
          font-family: 'Arial', 'Segoe UI', Tahoma, sans-serif !important;
          font-size: ${m.baseFontPx}px !important;
          font-weight: 700 !important;
          line-height: 1.3 !important;
          color: #000 !important;
          background: #fff !important;
          -webkit-print-color-adjust: exact !important;
        }
        #thermal-print-area * {
          color: #000 !important;
        }
        @page {
          size: ${m.pageMm} auto;
          margin: 0;
        }
      }
    `;

  printArea.innerHTML = htmlContent;

  // Small delay to ensure DOM is ready, then trigger print
  setTimeout(() => {
    window.print();
  }, 100);
}

// ---------------------------------------------------------
// HTML Receipts (Formatted for 58mm / 80mm paper)
// ---------------------------------------------------------

export function generateKOTHtml(data: KOTPrintData, paperWidth: PaperWidth = getPaperWidth()): string {
  const m = getReceiptMetrics(paperWidth);
  const isTakeaway = data.isTakeaway || data.tableNumber.toLowerCase().includes('takeaway') || data.tableNumber.toLowerCase().includes('parcel');

  const itemsHtml = data.items
    .map(
      (it) => `
    <div style="display: flex; justify-content: space-between; gap: 4px; font-weight: 800; font-size: ${m.baseFontPx + 1}px; margin: 3px 0; color: #000;">
      <span style="min-width: 0; overflow-wrap: anywhere;">${it.quantity}x ${it.name}</span>
    </div>
    ${it.notes ? `<div style="font-size: ${m.subFontPx}px; font-weight: 700; font-style: italic; color: #000; padding-left: 6px; overflow-wrap: anywhere;">Note: ${it.notes}</div>` : ''}
  `
    )
    .join('');

  return `
    <div style="width: 100%; max-width: ${m.contentMm}; margin: 0 auto; overflow-x: hidden; overflow-wrap: anywhere; font-size: ${m.baseFontPx}px;">
      <div style="text-align: center; font-weight: 900; font-size: ${m.titleFontPx - 1}px; letter-spacing: 1px;">K. O. T.</div>
      <div style="text-align: center; font-weight: 800; font-size: ${m.baseFontPx}px;">HOTEL RJ RESTAURANT</div>
      ${isTakeaway ? `<div style="text-align: center; background: #000; color: #fff !important; font-weight: 900; padding: 2px; font-size: ${m.baseFontPx}px; margin: 4px 0;">*** TAKEAWAY / PARCEL ***</div>` : ''}
      <div style="border-top: 1.5px solid #000; margin: 4px 0;"></div>
      <div style="font-size: ${m.titleFontPx - 1}px; font-weight: 900; text-align: center; margin: 2px 0;">TABLE: ${data.tableNumber}</div>
      <div style="display: flex; justify-content: space-between; gap: 4px; flex-wrap: wrap; font-size: ${m.subFontPx}px; font-weight: 700;">
        <span>KOT #: ${data.kotNumber}</span>
        <span style="white-space: nowrap;">${data.timestamp}</span>
      </div>
      <div style="font-size: ${m.subFontPx}px; font-weight: 700;">Server: <strong>${data.serverName}</strong></div>
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      <div style="display: flex; justify-content: space-between; font-weight: 900; font-size: ${m.subFontPx}px;">
        <span>ITEMS TO COOK</span>
        <span style="flex-shrink: 0;">QTY</span>
      </div>
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      ${itemsHtml}
      <div style="border-top: 1.5px dashed #000; margin: 5px 0;"></div>
      ${data.orderNote ? `<div style="margin: 4px 0; font-size: ${m.subFontPx}px; font-weight: 700;"><strong>SPECIAL NOTE:</strong> ${data.orderNote}</div><div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>` : ''}
      <div style="text-align: center; font-size: ${m.subFontPx}px; font-weight: 700; margin-top: 6px;">--- Sent to Kitchen ---</div>
    </div>
  `;
}

export function generateBillHtml(data: BillPrintData, paperWidth: PaperWidth = getPaperWidth()): string {
  const m = getReceiptMetrics(paperWidth);
  const isTakeaway = data.isTakeaway || data.tableNumber.toLowerCase().includes('takeaway') || data.tableNumber.toLowerCase().includes('parcel');

  const itemsHtml = data.items
    .map((it) => {
      const amt = ((it.price || 0) * it.quantity).toFixed(2);
      return `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 4px; margin: 3px 0; font-size: ${m.baseFontPx}px; font-weight: 700; color: #000;">
        <span style="flex: 1; min-width: 0; overflow-wrap: anywhere;">${it.name} x${it.quantity}</span>
        <span style="flex-shrink: 0; white-space: nowrap; text-align: right;">₹${amt}</span>
      </div>
      ${it.notes ? `<div style="font-size: ${m.subFontPx}px; font-weight: 700; font-style: italic; color: #000; padding-left: 6px; overflow-wrap: anywhere;">(${it.notes})</div>` : ''}
    `;
    })
    .join('');

  const discountAmt = data.discount && data.discount > 0 ? data.discount : 0;
  const taxableAmt = Math.max(0, data.subtotal - discountAmt);
  const gstAmt = data.gstRate ? (taxableAmt * data.gstRate) / 100 : 0;

  return `
    <div style="width: 100%; max-width: ${m.contentMm}; margin: 0 auto; overflow-x: hidden; overflow-wrap: anywhere; font-size: ${m.baseFontPx}px;">
      <div style="text-align: center; font-weight: 900; font-size: ${m.titleFontPx}px; letter-spacing: 0.5px;">HOTEL RJ</div>
      <div style="text-align: center; font-size: ${m.subFontPx}px; font-weight: 700;">Where Comfort Meets Great Taste</div>
      <div style="text-align: center; font-size: ${m.subFontPx}px; font-weight: 700;">Suriya Road, Bagodar, Giridih (Jharkhand)</div>
      <div style="text-align: center; font-size: ${m.subFontPx}px; font-weight: 700;">Tel: 7004865824 / 7004153034</div>
      <div style="text-align: center; font-size: ${m.subFontPx}px; font-weight: 900; margin-top: 2px;">GSTIN: 20BGPPJ2962J1ZA</div>
      <div style="border-top: 1.5px solid #000; margin: 4px 0;"></div>
      <div style="text-align: center; font-weight: 900; font-size: ${m.baseFontPx}px;">${(data.gstRate && data.gstRate > 0) ? 'TAX INVOICE' : 'RETAIL INVOICE / GUEST BILL'}</div>
      ${isTakeaway ? `<div style="text-align: center; font-weight: 900; font-size: ${m.subFontPx}px; margin: 2px 0;">[ TAKEAWAY PACKING ]</div>` : ''}
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      <div style="display: flex; justify-content: space-between; gap: 4px; flex-wrap: wrap; font-size: ${m.subFontPx}px; font-weight: 700;">
        <span>Table: <strong>${data.tableNumber}</strong></span>
        <span style="white-space: nowrap;">Bill #: <strong>${data.billNumber}</strong></span>
      </div>
      <div style="display: flex; justify-content: space-between; gap: 4px; flex-wrap: wrap; font-size: ${m.subFontPx}px; font-weight: 700; margin-top: 1px;">
        <span>Date: ${data.timestamp}</span>
        <span>Staff: ${data.serverName}</span>
      </div>
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      <div style="display: flex; justify-content: space-between; gap: 4px; font-weight: 900; font-size: ${m.baseFontPx}px;">
        <span style="min-width: 0;">ITEM</span>
        <span style="flex-shrink: 0; white-space: nowrap;">AMOUNT</span>
      </div>
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      ${itemsHtml}
      <div style="border-top: 1.5px dashed #000; margin: 4px 0;"></div>
      <div style="display: flex; justify-content: space-between; gap: 4px; font-size: ${m.baseFontPx}px; font-weight: 700;">
        <span style="min-width: 0;">Subtotal:</span>
        <span style="flex-shrink: 0; white-space: nowrap;">₹${data.subtotal.toFixed(2)}</span>
      </div>
      ${
        discountAmt > 0
          ? `
      <div style="display: flex; justify-content: space-between; gap: 4px; font-size: ${m.baseFontPx}px; color: #000; font-weight: 800;">
        <span style="min-width: 0;">Discount ${data.discountPercent ? `(${data.discountPercent}%)` : ''}:</span>
        <span style="flex-shrink: 0; white-space: nowrap;">-₹${discountAmt.toFixed(2)}</span>
      </div>`
          : ''
      }
      ${
        data.gstRate
          ? `
      <div style="display: flex; justify-content: space-between; gap: 4px; font-size: ${m.baseFontPx}px; font-weight: 700;">
        <span style="min-width: 0;">GST (${data.gstRate}%):</span>
        <span style="flex-shrink: 0; white-space: nowrap;">₹${gstAmt.toFixed(2)}</span>
      </div>`
          : ''
      }
      <div style="border-top: 1.5px solid #000; margin: 4px 0;"></div>
      <div style="display: flex; justify-content: space-between; gap: 4px; font-weight: 900; font-size: ${m.totalFontPx}px;">
        <span style="min-width: 0;">TOTAL:</span>
        <span style="flex-shrink: 0; white-space: nowrap;">₹${data.grandTotal.toFixed(2)}</span>
      </div>
      ${
        data.paymentMode
          ? `
      <div style="display: flex; justify-content: space-between; gap: 4px; font-size: ${m.baseFontPx}px; font-weight: 700; margin-top: 2px;">
        <span style="min-width: 0;">Paid via:</span>
        <span style="flex-shrink: 0; white-space: nowrap; font-weight: 900;">${data.paymentMode}</span>
      </div>`
          : ''
      }
      <div style="border-top: 1.5px solid #000; margin: 4px 0;"></div>
      <div style="text-align: center; margin-top: 6px; font-size: ${m.subFontPx}px; font-weight: 700;">
        <strong>Scan & Pay via UPI:</strong><br/>
        <strong>hotelrj.info@okaxis</strong><br/>
        (PhonePe / Google Pay / Paytm)
      </div>
      <div style="text-align: center; margin-top: 6px; font-size: ${m.subFontPx}px; font-weight: 900;">
        Thank You! Visit Again Hotel RJ!
      </div>
    </div>
  `;
}

// ---------------------------------------------------------
// ESC/POS Command Byte Generator
// ---------------------------------------------------------

const ESC = '\x1B';
const GS = '\x1D';

const CMD = {
  INIT: `${ESC}@`,
  ALIGN_LEFT: `${ESC}a\x00`,
  ALIGN_CENTER: `${ESC}a\x01`,
  ALIGN_RIGHT: `${ESC}a\x02`,
  BOLD_ON: `${ESC}E\x01`,
  BOLD_OFF: `${ESC}E\x00`,
  DOUBLE_ON: `${GS}!\x11`,
  DOUBLE_OFF: `${GS}!\x00`,
  FEED_3: `\n\n\n`,
  CUT: `${GS}V\x41\x03`,
};

function strToBytes(str: string): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

function line32(left: string, right: string = '', width = 32): string {
  const spaceCount = Math.max(1, width - left.length - right.length);
  return left + ' '.repeat(spaceCount) + right + '\n';
}

function generateKOTEscPos(data: KOTPrintData, paperWidth: PaperWidth = getPaperWidth()): Uint8Array {
  const cols = getReceiptMetrics(paperWidth).escCols;
  const eqLine = '='.repeat(cols) + '\n';
  const dashLine = '-'.repeat(cols) + '\n';
  let s = '';
  s += CMD.INIT;
  s += CMD.ALIGN_CENTER;
  s += CMD.BOLD_ON;
  s += eqLine;
  s += `${CMD.DOUBLE_ON}K. O. T.${CMD.DOUBLE_OFF}\n`;
  s += 'HOTEL RJ RESTAURANT\n';
  if (data.isTakeaway || data.tableNumber.toLowerCase().includes('parcel') || data.tableNumber.toLowerCase().includes('takeaway')) {
    s += '*** TAKEAWAY / PARCEL ***\n';
  }
  s += eqLine;
  s += CMD.BOLD_OFF;

  s += CMD.ALIGN_LEFT;
  s += `${CMD.BOLD_ON}${CMD.DOUBLE_ON}TABLE: ${data.tableNumber}${CMD.DOUBLE_OFF}${CMD.BOLD_OFF}\n`;
  s += line32(`KOT: #${data.kotNumber}`, `Time: ${data.timestamp}`, cols);
  s += line32(`Server: ${data.serverName}`, '', cols);
  s += dashLine;
  s += line32('QTY  ITEM', '', cols);
  s += dashLine;

  s += CMD.BOLD_ON;
  for (const item of data.items) {
    s += line32(`${item.quantity}x  ${item.name}`, '', cols);
    if (item.notes) {
      s += `     * NOTE: ${item.notes}\n`;
    }
  }
  s += CMD.BOLD_OFF;

  s += dashLine;
  if (data.orderNote) {
    s += `SPECIAL INSTRUCTIONS:\n${data.orderNote}\n`;
    s += dashLine;
  }

  s += CMD.ALIGN_CENTER;
  s += '--- Sent to Kitchen ---\n';
  s += CMD.FEED_3;
  s += CMD.CUT;

  return strToBytes(s);
}

function generateBillEscPos(data: BillPrintData, paperWidth: PaperWidth = getPaperWidth()): Uint8Array {
  const cols = getReceiptMetrics(paperWidth).escCols;
  const eqLine = '='.repeat(cols) + '\n';
  const dashLine = '-'.repeat(cols) + '\n';
  let s = '';
  s += CMD.INIT;
  s += CMD.ALIGN_CENTER;
  s += CMD.BOLD_ON;
  s += `${CMD.DOUBLE_ON}HOTEL RJ${CMD.DOUBLE_OFF}\n`;
  s += 'Where Comfort Meets Great Taste\n';
  s += 'Suriya Road, Bagodar (Giridih)\n';
  s += 'Ph: 7004865824 / 7004153034\n';
  s += 'GSTIN: 20BGPPJ2962J1ZA\n';
  s += eqLine;
  s += (data.gstRate && data.gstRate > 0) ? 'TAX INVOICE\n' : 'RETAIL INVOICE / GUEST BILL\n';
  if (data.isTakeaway || data.tableNumber.toLowerCase().includes('parcel') || data.tableNumber.toLowerCase().includes('takeaway')) {
    s += '[ TAKEAWAY PARCEL ]\n';
  }
  s += eqLine;
  s += CMD.BOLD_OFF;

  s += CMD.ALIGN_LEFT;
  s += CMD.BOLD_ON;
  s += line32(`Bill: ${data.billNumber}`, `Table: ${data.tableNumber}`, cols);
  s += line32(`Date: ${data.timestamp}`, `Staff: ${data.serverName}`, cols);
  s += dashLine;
  s += line32('ITEM', 'AMT', cols);
  s += dashLine;

  const maxNameLen = cols >= 48 ? 30 : 16;
  for (const item of data.items) {
    const itemAmt = ((item.price || 0) * item.quantity).toFixed(2);
    const itemNameShort = item.name.length > maxNameLen ? item.name.substring(0, maxNameLen - 1) + '.' : item.name;
    const leftCol = `${itemNameShort} x${item.quantity}`;
    s += line32(leftCol, `Rs.${itemAmt}`, cols);
  }

  s += dashLine;
  s += line32('Subtotal:', `Rs.${data.subtotal.toFixed(2)}`, cols);
  if (data.discount && data.discount > 0) {
    const discLabel = data.discountPercent ? `Discount (${data.discountPercent}%):` : 'Discount:';
    s += line32(discLabel, `-Rs.${data.discount.toFixed(2)}`, cols);
  }
  if (data.gstRate && data.gstRate > 0) {
    const taxableAmt = Math.max(0, data.subtotal - (data.discount || 0));
    const gstAmt = (taxableAmt * data.gstRate) / 100;
    s += line32(`GST (${data.gstRate}%):`, `Rs.${gstAmt.toFixed(2)}`, cols);
  }
  s += eqLine;
  s += CMD.BOLD_ON;
  s += `${CMD.DOUBLE_ON}${line32('TOTAL:', `Rs.${data.grandTotal.toFixed(2)}`, Math.floor(cols / 2))}${CMD.DOUBLE_OFF}`;
  s += CMD.BOLD_OFF;
  s += eqLine;
  if (data.paymentMode) {
    s += line32('Paid via:', data.paymentMode, cols);
    s += dashLine;
  }

  s += CMD.ALIGN_CENTER;
  s += 'Pay via UPI: hotelrj.info@okaxis\n';
  s += 'Scan UPI QR at counter / table\n';
  s += 'Thank you! Visit Again Hotel RJ\n';
  s += CMD.FEED_3;
  s += CMD.CUT;

  return strToBytes(s);
}
