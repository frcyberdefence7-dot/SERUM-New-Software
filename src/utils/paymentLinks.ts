export interface UpiPayParams {
  upiId: string;
  merchantName?: string;
  amount: number;
  bookingCode: string;
  invoiceNumber: string;
}

export function buildUpiQuery({
  upiId,
  merchantName,
  amount,
  bookingCode,
  invoiceNumber,
}: UpiPayParams): string {
  const safePa = (upiId || 'lifecare.diagnostics@upi').trim();
  const safePn = (merchantName || 'LIFE CARE DIAGNOSTIC CENTRE').trim();
  const params = new URLSearchParams({
    pa: safePa,
    pn: safePn,
    am: Math.max(0, amount).toFixed(2),
    cu: 'INR',
    tn: `${invoiceNumber} ${bookingCode}`.slice(0, 50),
  });
  return params.toString();
}

export function buildPhonePePayUrl(payload: UpiPayParams): string {
  return `phonepe://pay?${buildUpiQuery(payload)}`;
}

export function buildGenericUpiPayUrl(payload: UpiPayParams): string {
  return `upi://pay?${buildUpiQuery(payload)}`;
}
