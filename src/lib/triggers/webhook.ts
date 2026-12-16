import { HttpMethod } from '@activepieces/pieces-common';
import { createTrigger, TriggerStrategy } from '@activepieces/pieces-framework';
import { createHmac, timingSafeEqual } from 'crypto';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';

const MAX_AGE_SECONDS = 300;

function header(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
    if (key.toLowerCase() === name) return Array.isArray(value) ? String(value[0]) : String(value);
  }
  return undefined;
}

// Zebracat signs "{delivery id}.{timestamp}.{raw body}" with the hook secret (HMAC-SHA256, hex).
export function isSignedByZebracat(
  secret: string | null | undefined,
  headers: unknown,
  rawBody: unknown,
  nowSeconds = Date.now() / 1000,
): boolean {
  const signature = header(headers, 'x-webhook-signature-timestamped');
  const id = header(headers, 'x-webhook-id');
  const timestamp = header(headers, 'x-webhook-timestamp');
  const body = typeof rawBody === 'string' ? rawBody : Buffer.isBuffer(rawBody) ? rawBody : undefined;
  if (!secret || !signature || !id || !timestamp || body === undefined) return false;
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(nowSeconds - sentAt) > MAX_AGE_SECONDS) return false;
  const expected = createHmac('sha256', secret).update(`${id}.${timestamp}.`).update(body).digest('hex');
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export function zebracatWebhookTrigger({
  name,
  displayName,
  description,
  event,
  sampleData,
}: {
  name: string;
  displayName: string;
  description: string;
  event: string;
  sampleData: Record<string, unknown>;
}) {
  const storeKey = `zebracat_${name}`;
  return createTrigger({
    auth: zebracatAuth,
    name,
    displayName,
    description,
    type: TriggerStrategy.WEBHOOK,
    props: {},
    sampleData,
    async onEnable(context) {
      const hook = await zebracatCall<{ id: string; secret: string }>({
        auth: context.auth,
        method: HttpMethod.POST,
        path: '/webhooks',
        body: { url: context.webhookUrl, name: 'Activepieces', events: [event] },
      });
      await context.store.put(storeKey, { id: hook.id, secret: hook.secret });
    },
    async onDisable(context) {
      const hook = await context.store.get<{ id?: string }>(storeKey);
      if (hook?.id) {
        await zebracatCall({
          auth: context.auth,
          method: HttpMethod.DELETE,
          path: `/webhooks/${encodeURIComponent(hook.id)}`,
        });
      }
      await context.store.delete(storeKey);
    },
    async run(context) {
      const hook = await context.store.get<{ secret?: string }>(storeKey);
      const payload = context.payload as { body: unknown; headers: unknown; rawBody?: unknown };
      if (!isSignedByZebracat(hook?.secret, payload.headers, payload.rawBody)) return [];
      const body = payload.body as { event?: string } | undefined;
      if (body?.event !== event) return [];
      return [body];
    },
  });
}
