import { KEY_PAGE } from './client';

export interface Quote {
  usd?: string | null;
  credits?: number;
  sufficient?: boolean;
  pool?: string;
}

export const NOT_READY: Record<string, string> = {
  planning: 'Its plan is still being written. Add a Wait for Video step before this one.',
  needs_input: 'Its plan has a question for you. Answer it in Zebracat first.',
  generating: 'It is already being made.',
  rendering: 'It is already being made.',
  completed: 'It is already made.',
  failed: 'It failed.',
  cancelled: 'It was cancelled.',
};

export function checkPrice(quote: Quote | undefined, maxUsd: number): { ok: boolean; reason?: string } {
  if (!quote) return { ok: false, reason: 'Zebracat has no price for this plan yet.' };
  if (!Number.isFinite(maxUsd) || maxUsd < 0) {
    return { ok: false, reason: 'Set a price limit in US dollars to let this step make the video.' };
  }
  const cents = quote.usd === null || quote.usd === undefined ? NaN : Math.round(Number(quote.usd) * 100);
  if (!Number.isFinite(cents) || (cents === 0 && (quote.credits ?? 0) > 0)) {
    return { ok: false, reason: 'The dollar price is unknown, so it cannot be checked against your limit.' };
  }
  if (!quote.sufficient) {
    return { ok: false, reason: `Your API balance does not cover $${quote.usd}. Top it up at ${KEY_PAGE}.` };
  }
  // The limit rounds down, so a limit of $2.999 never lets a $3.00 video through.
  if (cents > Math.floor(maxUsd * 100 + 1e-9)) {
    return { ok: false, reason: `The price, $${quote.usd}, is over your limit of $${maxUsd.toFixed(2)}.` };
  }
  return { ok: true };
}
