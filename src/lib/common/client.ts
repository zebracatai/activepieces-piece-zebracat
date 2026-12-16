import {
  HttpError,
  HttpMethod,
  httpClient,
  type HttpMessageBody,
} from '@activepieces/pieces-common';

export const BASE_URL = 'https://api.zebracat.ai/api/v1/public';
export const KEY_PAGE = 'https://studio.zebracat.ai/developers';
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

export function describeError(status: number, body: unknown): string {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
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
      headers: { 'X-API-KEY': apiKeyOf(auth), ...(headers ?? {}) },
      queryParams,
      body,
    });
    return response.body;
  } catch (error) {
    if (error instanceof HttpError) {
      const status = error.response.status;
      const wrapped = new Error(describeError(status, error.response.body));
      (wrapped as Error & { status?: number }).status = status;
      throw wrapped;
    }
    throw error;
  }
}
