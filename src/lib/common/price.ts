import { KEY_PAGE, UPGRADE_PAGE } from './client';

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

// An account pays in plan credits and its quote has no dollar price, so its limit is in credits.
export function checkCredits(quote: Quote | undefined, maxCredits: number): { ok: boolean; reason?: string } {
  if (!quote) return { ok: false, reason: 'Zebracat has no price for this plan yet.' };
  if (!Number.isFinite(maxCredits) || maxCredits <= 0) {
    return { ok: false, reason: 'Set a price limit in credits to let this step make the video.' };
  }
  const credits = quote.credits;
  if (typeof credits !== 'number' || !Number.isFinite(credits)) {
    return { ok: false, reason: 'The price in credits is unknown, so it cannot be checked against your limit.' };
  }
  if (!quote.sufficient) {
    return { ok: false, reason: `Your plan credits do not cover ${credits} credits. Get more at ${UPGRADE_PAGE}.` };
  }
  if (credits > maxCredits) {
    return { ok: false, reason: `The price, ${credits} credits, is over your limit of ${maxCredits}.` };
  }
  return { ok: true };
}
