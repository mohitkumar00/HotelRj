import {
  RoomPaymentMode,
  RoomStayRecord,
  RoomStayTotals,
} from '../types/roomStay';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Calculates calendar nights between two YYYY-MM-DD strings (minimum 1). */
export function calculateStayNights(checkInDate: string, checkOutDate: string): number {
  if (!checkInDate || !checkOutDate) return 1;
  const [y1, m1, d1] = checkInDate.split('-').map(Number);
  const [y2, m2, d2] = checkOutDate.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 1;
  const start = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2);
  const diffDays = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(1, diffDays);
}

/** Computes itemized stay totals (no GST by default unless gstPercent > 0). */
export function calculateRoomStayTotals(
  stay: Pick<
    RoomStayRecord,
    | 'stayType'
    | 'nightlyRate'
    | 'nights'
    | 'customStayPrice'
    | 'extraCharges'
    | 'discount'
    | 'gstPercent'
    | 'advancePaid'
  >
): RoomStayTotals {
  const roomCharge =
    stay.stayType === 'short_stay'
      ? Math.max(0, Number(stay.customStayPrice) || 0)
      : Math.max(1, Number(stay.nights) || 1) * Math.max(0, Number(stay.nightlyRate) || 0);

  const extrasTotal = (stay.extraCharges || []).reduce(
    (sum, item) => sum + Math.max(0, Number(item.amount) || 0),
    0
  );

  const subtotal = Math.round(roomCharge + extrasTotal);
  const discount = Math.min(subtotal, Math.max(0, Number(stay.discount) || 0));
  const taxable = Math.max(0, subtotal - discount);
  const gstPercent = Math.max(0, Number(stay.gstPercent) || 0);
  const taxAmount = gstPercent > 0 ? Math.round((taxable * gstPercent) / 100) : 0;
  const totalAmount = Math.round(taxable + taxAmount);
  const advancePaid = Math.max(0, Number(stay.advancePaid) || 0);
  const balanceDue = Math.max(0, totalAmount - advancePaid);

  return {
    roomCharge: Math.round(roomCharge),
    extrasTotal: Math.round(extrasTotal),
    subtotal,
    discount: Math.round(discount),
    gstPercent,
    taxAmount,
    totalAmount,
    advancePaid: Math.round(advancePaid),
    balanceDue,
  };
}

/**
 * Combines check-in advance payment mode and checkout balance payment mode into
 * an accurate `bills.payment_method` + `payment_details` breakdown for OwnerInsights.
 */
export function combineAdvanceAndCheckoutPayment(
  advancePaid: number,
  advanceMode: RoomPaymentMode,
  balanceDue: number,
  checkoutMethod: 'cash' | 'upi' | 'card' | 'split',
  splitAmounts: { cashAmount?: number; upiAmount?: number; cardAmount?: number } = {}
): {
  paymentMethod: 'cash' | 'upi' | 'card' | 'split';
  paymentDetails: { cashAmount: number; upiAmount: number; cardAmount: number };
} {
  let cash = 0;
  let upi = 0;
  let card = 0;

  const adv = Math.max(0, Number(advancePaid) || 0);
  if (adv > 0) {
    if (advanceMode === 'UPI') upi += adv;
    else if (advanceMode === 'Card') card += adv;
    else cash += adv;
  }

  const bal = Math.max(0, Number(balanceDue) || 0);
  if (bal > 0) {
    if (checkoutMethod === 'split') {
      cash += Math.max(0, Number(splitAmounts.cashAmount) || 0);
      upi += Math.max(0, Number(splitAmounts.upiAmount) || 0);
      card += Math.max(0, Number(splitAmounts.cardAmount) || 0);
    } else if (checkoutMethod === 'upi') {
      upi += bal;
    } else if (checkoutMethod === 'card') {
      card += bal;
    } else {
      cash += bal;
    }
  }

  cash = Math.round(cash * 100) / 100;
  upi = Math.round(upi * 100) / 100;
  card = Math.round(card * 100) / 100;

  const nonZeroModes = [cash > 0 ? 'cash' : null, upi > 0 ? 'upi' : null, card > 0 ? 'card' : null].filter(
    Boolean
  ) as Array<'cash' | 'upi' | 'card'>;

  const paymentMethod: 'cash' | 'upi' | 'card' | 'split' =
    nonZeroModes.length > 1 ? 'split' : nonZeroModes[0] || 'cash';

  return {
    paymentMethod,
    paymentDetails: { cashAmount: cash, upiAmount: upi, cardAmount: card },
  };
}

export const HOTEL_GSTIN = '20BGPPJ2962J1ZA';

/** Formats a 58mm thermal checkout receipt for a room stay. */
export function generateRoomBillThermalHtml(
  stay: RoomStayRecord,
  billNumber: string | number,
  hotelName = 'HOTEL RJ'
): string {
  const totals = calculateRoomStayTotals(stay);
  const stayDesc =
    stay.stayType === 'short_stay'
      ? 'Short Stay / Day Use'
      : `${stay.nights} Night${stay.nights === 1 ? '' : 's'} @ Rs.${stay.nightlyRate}`;

  const extrasHtml = (stay.extraCharges || [])
    .map(
      (ex) =>
        `<div style="display:flex; justify-content:space-between;"><span>${escapeHtml(ex.label)}</span><span>Rs.${Math.round(ex.amount)}</span></div>`
    )
    .join('');

  return `
    <div style="text-align:center; border-bottom:1.5px dashed #000; padding-bottom:6px; margin-bottom:6px; font-weight:700; color:#000;">
      <div style="font-weight:900; font-size:15px;">${escapeHtml(hotelName)}</div>
      <div style="font-size:10px; font-weight:700;">Suriya Road, Bagodar, Giridih</div>
      <div style="font-size:10.5px; font-weight:900;">GSTIN: ${HOTEL_GSTIN}</div>
      <div style="font-size:12px; font-weight:900; margin-top:2px;">${totals.taxAmount > 0 ? 'TAX INVOICE (ROOM STAY)' : 'ROOM STAY INVOICE'}</div>
      <div style="font-size:11px; font-weight:700;">Bill #${escapeHtml(String(billNumber))} • ${escapeHtml(stay.roomName || stay.roomId)}</div>
    </div>
    <div style="font-size:11.5px; font-weight:700; margin-bottom:6px; color:#000;">
      <div><strong>Guest:</strong> ${escapeHtml(stay.guestName)}</div>
      ${stay.guestPhone ? `<div><strong>Phone:</strong> ${escapeHtml(stay.guestPhone)}</div>` : ''}
      ${stay.customerGstin ? `<div><strong>Customer GSTIN:</strong> ${escapeHtml(stay.customerGstin)}</div>` : ''}
      <div><strong>Check-In:</strong> ${escapeHtml(stay.checkInDate)}</div>
      ${stay.checkOutDate ? `<div><strong>Check-Out:</strong> ${escapeHtml(stay.checkOutDate)}</div>` : ''}
    </div>
    <div style="border-top:1.5px dashed #000; border-bottom:1.5px dashed #000; padding:4px 0; font-size:11.5px; font-weight:700; color:#000;">
      <div style="display:flex; justify-content:space-between;">
        <span>${escapeHtml(stayDesc)}</span>
        <span>Rs.${totals.roomCharge}</span>
      </div>
      ${extrasHtml}
      ${totals.discount > 0 ? `<div style="display:flex; justify-content:space-between;"><span>Discount</span><span>-Rs.${totals.discount}</span></div>` : ''}
      ${totals.taxAmount > 0 ? `<div style="display:flex; justify-content:space-between;"><span>GST (${totals.gstPercent}%)</span><span>Rs.${totals.taxAmount}</span></div>` : ''}
    </div>
    <div style="padding-top:5px; font-weight:bold; font-size:13px; display:flex; justify-content:space-between;">
      <span>TOTAL BILL</span>
      <span>Rs.${totals.totalAmount}</span>
    </div>
    ${
      totals.advancePaid > 0
        ? `<div style="font-size:11px; display:flex; justify-content:space-between; margin-top:3px;"><span>Advance Paid (${escapeHtml(stay.advancePaymentMode)})</span><span>-Rs.${totals.advancePaid}</span></div>
           <div style="font-size:12px; font-weight:bold; display:flex; justify-content:space-between; margin-top:2px;"><span>BALANCE PAID</span><span>Rs.${totals.balanceDue}</span></div>`
        : ''
    }
    <div style="margin-top:8px; font-size:10px; text-align:center;">
      <div>Payment: ${escapeHtml((stay.paymentMethod || 'cash').toUpperCase())}</div>
      <div style="margin-top:4px;">Thank you for staying with us!</div>
    </div>
  `;
}

/** Formats a WhatsApp-friendly Room Stay Checkout Bill message. */
export function generateRoomBillWhatsAppText(
  stay: RoomStayRecord,
  billNumber: string | number,
  hotelName = 'Hotel RJ'
): string {
  const totals = calculateRoomStayTotals(stay);
  const stayLabel =
    stay.stayType === 'short_stay'
      ? 'Short Stay / Day Use (Custom Tariff)'
      : `${stay.nights} Night(s) × ₹${stay.nightlyRate.toLocaleString('en-IN')}`;
  const extrasLines = (stay.extraCharges || [])
    .map((ex) => `• ${ex.label}: ₹${Math.round(ex.amount).toLocaleString('en-IN')}`)
    .join('\n');

  return `🏨 *${hotelName.toUpperCase()} — ROOM CHECKOUT BILL*
GSTIN: ${HOTEL_GSTIN}
━━━━━━━━━━━━━━━━━━━━━━
🧾 *Bill #:* ${billNumber}
🛏️ *Room:* ${stay.roomName || stay.roomId}
👤 *Guest:* ${stay.guestName}
${stay.customerGstin ? `🏢 *Customer GSTIN:* ${stay.customerGstin}\n` : ''}📅 *Check-In:* ${stay.checkInDate}${stay.checkOutDate ? ` → *Check-Out:* ${stay.checkOutDate}` : ''}

💰 *Charges:*
• ${stayLabel}: ₹${totals.roomCharge.toLocaleString('en-IN')}
${extrasLines ? `${extrasLines}\n` : ''}${totals.discount > 0 ? `• Discount: -₹${totals.discount.toLocaleString('en-IN')}\n` : ''}${totals.taxAmount > 0 ? `• GST (${totals.gstPercent}%): ₹${totals.taxAmount.toLocaleString('en-IN')}\n` : ''}
💵 *TOTAL STAY BILL: ₹${totals.totalAmount.toLocaleString('en-IN')}*
${totals.advancePaid > 0 ? `• Advance Paid (${stay.advancePaymentMode}): ₹${totals.advancePaid.toLocaleString('en-IN')}\n• Balance Settled: ₹${totals.balanceDue.toLocaleString('en-IN')}\n` : ''}✅ *Payment Mode:* ${(stay.paymentMethod || 'cash').toUpperCase()}
━━━━━━━━━━━━━━━━━━━━━━
Thank you for staying at ${hotelName}!`;
}

/** Formats a proper A4 Tax Invoice HTML document for Room Stay checkout & tax claims. */
export function generateRoomBillA4Html(
  stay: RoomStayRecord,
  billNumber: string | number,
  hotelName = 'HOTEL RJ'
): string {
  const totals = calculateRoomStayTotals(stay);
  const isTaxInvoice = totals.taxAmount > 0 || Boolean(stay.customerGstin);
  const taxableValue = Math.max(0, totals.subtotal - totals.discount);
  const halfRate = totals.gstPercent > 0 ? totals.gstPercent / 2 : 0;
  const cgstAmt = totals.taxAmount > 0 ? Math.round((totals.taxAmount / 2) * 100) / 100 : 0;
  const sgstAmt = totals.taxAmount > 0 ? Math.round((totals.taxAmount - cgstAmt) * 100) / 100 : 0;

  const stayQty = stay.stayType === 'short_stay' ? 1 : stay.nights;
  const stayRate = stay.stayType === 'short_stay' ? stay.customStayPrice : stay.nightlyRate;
  const stayLabel =
    stay.stayType === 'short_stay'
      ? `${stay.roomName || stay.roomId} — Short Stay / Day Use`
      : `${stay.roomName || stay.roomId} — Room Accommodation (${stay.nights} Night${stay.nights === 1 ? '' : 's'})`;

  const extraRows = (stay.extraCharges || [])
    .map(
      (ex, idx) => `
      <tr>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">${idx + 2}</td>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">${escapeHtml(ex.label)}</td>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">996311</td>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">1</td>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:right;">₹${Math.round(ex.amount).toLocaleString('en-IN')}</td>
        <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:600;">₹${Math.round(ex.amount).toLocaleString('en-IN')}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="font-family:'Segoe UI',Arial,sans-serif; color:#0f172a; max-width:780px; margin:0 auto; padding:24px; border:1px solid #cbd5e1; background:#fff;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:14px; margin-bottom:16px;">
        <div>
          <h1 style="margin:0; font-size:24px; font-weight:800; letter-spacing:0.5px;">${escapeHtml(hotelName)}</h1>
          <div style="font-size:12px; color:#475569; margin-top:3px;">Where Comfort Meets Great Taste</div>
          <div style="font-size:12px; color:#334155; margin-top:2px;">Suriya Road, Bagodar, Giridih, Jharkhand — 825322</div>
          <div style="font-size:12px; color:#334155;">Phone: 7004865824 / 7004153034 • Email: hotelrj.info@gmail.com</div>
          <div style="font-size:13px; font-weight:700; color:#0f172a; margin-top:4px;">GSTIN: ${HOTEL_GSTIN}</div>
        </div>
        <div style="text-align:right;">
          <div style="display:inline-block; padding:4px 12px; background:#0f172a; color:#fff; font-weight:800; font-size:13px; letter-spacing:1px; border-radius:4px;">
            ${isTaxInvoice ? 'TAX INVOICE' : 'GUEST INVOICE'}
          </div>
          <div style="font-size:12px; margin-top:8px;"><strong>Invoice No:</strong> #${escapeHtml(String(billNumber))}</div>
          <div style="font-size:12px; margin-top:2px;"><strong>Invoice Date:</strong> ${escapeHtml(stay.checkOutDate || stay.checkInDate)}</div>
          <div style="font-size:12px; margin-top:2px;"><strong>Room:</strong> ${escapeHtml(stay.roomName || stay.roomId)}</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; gap:16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:12px 14px; margin-bottom:18px; font-size:12.5px;">
        <div>
          <div style="font-size:10.5px; text-transform:uppercase; letter-spacing:0.6px; color:#64748b; font-weight:700; margin-bottom:4px;">Billed To / Guest Details</div>
          <div style="font-weight:700; font-size:14px;">${escapeHtml(stay.guestName)}</div>
          ${stay.guestPhone ? `<div style="color:#334155; margin-top:2px;">Phone: ${escapeHtml(stay.guestPhone)}</div>` : ''}
          ${stay.customerGstin ? `<div style="color:#0f172a; font-weight:700; margin-top:4px;">Customer GSTIN: ${escapeHtml(stay.customerGstin)}</div>` : ''}
        </div>
        <div style="text-align:right;">
          <div style="font-size:10.5px; text-transform:uppercase; letter-spacing:0.6px; color:#64748b; font-weight:700; margin-bottom:4px;">Stay Details</div>
          <div><strong>Check-In:</strong> ${escapeHtml(stay.checkInDate)}</div>
          <div><strong>Check-Out:</strong> ${escapeHtml(stay.checkOutDate || '—')}</div>
          <div><strong>Payment Mode:</strong> ${escapeHtml((stay.paymentMethod || 'cash').toUpperCase())}</div>
        </div>
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:12.5px; margin-bottom:18px;">
        <thead>
          <tr style="background:#f1f5f9; border-top:1.5px solid #0f172a; border-bottom:1.5px solid #0f172a;">
            <th style="padding:8px 10px; text-align:center; width:40px;">#</th>
            <th style="padding:8px 10px; text-align:left;">Description</th>
            <th style="padding:8px 10px; text-align:center; width:80px;">SAC</th>
            <th style="padding:8px 10px; text-align:center; width:60px;">Qty</th>
            <th style="padding:8px 10px; text-align:right; width:100px;">Rate</th>
            <th style="padding:8px 10px; text-align:right; width:110px;">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">1</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">${escapeHtml(stayLabel)}</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">996311</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:center;">${stayQty}</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:right;">₹${Math.round(stayRate).toLocaleString('en-IN')}</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:600;">₹${totals.roomCharge.toLocaleString('en-IN')}</td>
          </tr>
          ${extraRows}
        </tbody>
      </table>

      <div style="display:flex; justify-content:flex-end;">
        <table style="width:300px; border-collapse:collapse; font-size:12.5px;">
          <tr>
            <td style="padding:5px 8px; color:#475569;">Subtotal</td>
            <td style="padding:5px 8px; text-align:right; font-weight:600;">₹${totals.subtotal.toLocaleString('en-IN')}</td>
          </tr>
          ${totals.discount > 0 ? `
          <tr>
            <td style="padding:5px 8px; color:#059669;">Discount</td>
            <td style="padding:5px 8px; text-align:right; color:#059669; font-weight:600;">-₹${totals.discount.toLocaleString('en-IN')}</td>
          </tr>` : ''}
          ${totals.taxAmount > 0 ? `
          <tr>
            <td style="padding:5px 8px; color:#475569;">Taxable Value</td>
            <td style="padding:5px 8px; text-align:right; font-weight:600;">₹${taxableValue.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="padding:5px 8px; color:#475569;">CGST (${halfRate}%)</td>
            <td style="padding:5px 8px; text-align:right;">₹${cgstAmt.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding:5px 8px; color:#475569;">SGST (${halfRate}%)</td>
            <td style="padding:5px 8px; text-align:right;">₹${sgstAmt.toFixed(2)}</td>
          </tr>` : ''}
          <tr style="border-top:2px solid #0f172a; border-bottom:2px solid #0f172a; background:#f8fafc;">
            <td style="padding:8px; font-weight:800; font-size:14px;">Grand Total</td>
            <td style="padding:8px; text-align:right; font-weight:800; font-size:15px;">₹${totals.totalAmount.toLocaleString('en-IN')}</td>
          </tr>
          ${totals.advancePaid > 0 ? `
          <tr>
            <td style="padding:5px 8px; color:#475569;">Advance Paid (${escapeHtml(stay.advancePaymentMode)})</td>
            <td style="padding:5px 8px; text-align:right;">-₹${totals.advancePaid.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="padding:5px 8px; font-weight:700;">Balance Paid</td>
            <td style="padding:5px 8px; text-align:right; font-weight:700;">₹${totals.balanceDue.toLocaleString('en-IN')}</td>
          </tr>` : ''}
        </table>
      </div>

      <div style="margin-top:36px; padding-top:14px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:flex-end; font-size:11.5px; color:#475569;">
        <div>
          <div>Thank you for staying with ${escapeHtml(hotelName)}!</div>
          <div style="margin-top:2px;">Subject to Giridih Jurisdiction. Computer generated invoice.</div>
        </div>
        <div style="text-align:right;">
          <div style="font-weight:700; color:#0f172a;">For ${escapeHtml(hotelName)}</div>
          <div style="margin-top:24px; border-top:1px solid #94a3b8; padding-top:3px;">Authorized Signatory</div>
        </div>
      </div>
    </div>
  `;
}
