import type { PaymentRequestStatus } from '../types';

/**
 * UPI deep links (NPCI "upi://pay" format). On a phone this opens the user's UPI
 * app (GPay, PhonePe, Paytm, BHIM...) with the payee, amount and note filled in.
 * The same string encoded as a QR code can be scanned from any UPI app.
 */
export interface UpiPayment {
  upiId: string;
  payeeName?: string | null;
  amount: number;
  note: string;
}

export function buildUpiLink({ upiId, payeeName, amount, note }: UpiPayment): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName || upiId,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: note.slice(0, 50),
  });
  // UPI apps expect %20 for spaces, not '+', and some only read the VPA with a literal '@'
  return `upi://pay?${params.toString().replace(/\+/g, '%20').replace(/%40/g, '@')}`;
}

/** Phones and tablets have UPI apps that can handle upi:// links; desktops do not. */
export function isMobileDevice(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export const formatINR = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Today in the user's own time zone, as YYYY-MM-DD. */
export function todayISO(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const STATUS_BADGE: Record<PaymentRequestStatus, { variant: 'warning' | 'success' | 'danger'; label: string }> = {
  pending: { variant: 'warning', label: 'Waiting for approval' },
  approved: { variant: 'success', label: 'Approved' },
  rejected: { variant: 'danger', label: 'Rejected' },
};
