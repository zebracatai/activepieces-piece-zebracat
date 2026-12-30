import {
  HttpError,
  HttpMethod,
  httpClient,
  type HttpMessageBody,
} from '@activepieces/pieces-common';

export const API_HOST = 'https://api.zebracat.ai';
export const BASE_URL = `${API_HOST}/api/v1/public`;
export const KEY_PAGE = 'https://studio.zebracat.ai/developers';
export const UPGRADE_PAGE = 'https://studio.zebracat.ai/upgrade';
export const LIFECYCLE_DOCS = 'https://api.zebracat.ai/docs/guides/video-lifecycle';
export const WEBHOOK_DOCS = 'https://api.zebracat.ai/docs/guides/webhooks';

type Query = Record<string, string | number | undefined>;

// The framework hands the key over as a plain string in older releases and as
// { secret_text } in newer ones. Both work.
export function apiKeyOf(auth: unknown): string {
  if (typeof auth === 'string') return auth;
  if (auth && typeof auth === 'object' && 'secret_text' in auth) {
    return String((auth as { secret_text: unknown }).secret_text ?? '');
  }
  return '';
}

export function isAccount(auth: unknown): auth is { access_token: string } {
  return Boolean(auth && typeof auth === 'object' && 'access_token' in auth);
}

export function authHeaders(auth: unknown): Record<string, string> {
  return isAccount(auth) ? { Authorization: `Bearer ${auth.access_token}` } : { 'X-API-KEY': apiKeyOf(auth) };
}

function describeAccountError(status: number, data: Record<string, unknown>): string | undefined {
  if (status === 401) {
    return 'Your Zebracat sign-in has ended. Open the connection in Activepieces and connect it again.';
  }
  if (status === 402) {
    const upgrade = typeof data['upgrade_url'] === 'string' ? data['upgrade_url'] : UPGRADE_PAGE;
    return data['reason'] === 'plan_limit'
      ? `Your Zebracat plan does not include this. See the plans at ${upgrade}.`
      : `Your Zebracat plan credits do not cover this. Get more at ${upgrade}.`;
  }
  if (status === 403 && data['code'] === 'insufficient_scope') {
    return 'This Zebracat sign-in is not allowed to do this. Connect it again with every permission selected, or use an API key.';
  }
  return undefined;
}

export function describeError(status: number, body: unknown, account = false): string {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const accountError = account ? describeAccountError(status, data) : undefined;
  if (accountError) return accountError;
  if (status === 401) {
    return `Zebracat did not accept this API key. Make a new key at ${KEY_PAGE} and update the connection.`;
  }
  if (status === 402) {
    const topUp = typeof data['topup_url'] === 'string' ? data['topup_url'] : KEY_PAGE;
    return `Your Zebracat API balance does not cover this. Top it up at ${topUp}.`;
  }
  if (typeof data['error'] === 'string') {
    return typeof data['hint'] === 'string' ? `${data['error']} ${data['hint']}` : data['error'];
  }
  return `Zebracat answered with HTTP ${status}.`;
}

export async function zebracatCall<T extends HttpMessageBody = Record<string, unknown>>({
  auth,
  method,
  path,
  query,
  body,
  headers,
}: {
  auth: unknown;
  method: HttpMethod;
  path: string;
  query?: Query;
  body?: unknown;
  headers?: Record<string, string>;
}): Promise<T> {
  const queryParams: Record<string, string> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') queryParams[key] = String(value);
  }
  try {
    const response = await httpClient.sendRequest<T>({
      method,
      url: `${BASE_URL}${path}`,
      headers: { ...authHeaders(auth), ...(headers ?? {}) },
      queryParams,
      body,
    });
    return response.body;
  } catch (error) {
    if (error instanceof HttpError) {
      const status = error.response.status;
      const wrapped = new Error(describeError(status, error.response.body, isAccount(auth)));
      (wrapped as Error & { status?: number }).status = status;
      throw wrapped;
    }
    throw error;
  }
}
