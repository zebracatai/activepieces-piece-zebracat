import { strict as assert } from 'node:assert';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, test } from 'node:test';

const require = createRequire(import.meta.url);
const zc = require('../dist-test/entry.js');
const piece = require('../src/index.js').zebracat;

const realSend = zc.httpClient.sendRequest;
afterEach(() => {
  zc.httpClient.sendRequest = realSend;
});

// Records every request and answers from a table keyed by "METHOD path".
function stub(answers) {
  const calls = [];
  zc.httpClient.sendRequest = async (request) => {
    calls.push(request);
    const path = request.url.replace('https://api.zebracat.ai/api/v1/public', '');
    const body = answers[`${request.method} ${path}`];
    if (body === undefined) throw new Error(`unexpected ${request.method} ${path}`);
    return { status: 200, headers: {}, body };
  };
  return calls;
}

const planReady = {
  phase: 'plan_ready',
  plan_summary: { rev: 3 },
};
const goodQuote = { pool: 'api', credits: 120, usd: '2.40', sufficient: true };

test('the bundled piece lists every action and trigger', () => {
  assert.deepEqual(Object.keys(piece._actions), [
    'create_video',
    'estimate_price',
    'get_quote',
    'generate_video',
    'get_video',
    'wait_for_video',
    'list_videos',
    'custom_api_call',
  ]);
  assert.deepEqual(Object.keys(piece._triggers), ['video_completed', 'video_failed', 'plan_ready']);
  assert.equal(piece.displayName, 'Zebracat');
});

test('the API key is read in both connection shapes', () => {
  assert.equal(zc.apiKeyOf('sk-a'), 'sk-a');
  assert.equal(zc.apiKeyOf({ type: 'SECRET_TEXT', secret_text: 'sk-b' }), 'sk-b');
  assert.equal(zc.apiKeyOf(undefined), '');
});

test('generate sends the plan revision and an idempotency key', async () => {
  const calls = stub({
    'GET /videos/v1': planReady,
    'GET /videos/v1/quote': goodQuote,
    'POST /videos/v1/generate': { task_id: 'v1', phase: 'generating' },
  });
  const out = await zc.generateVideo.run({ auth: 'sk-test', propsValue: { video_id: 'v1', max_usd: 5 } });
  assert.equal(out.phase, 'generating');
  const post = calls[2];
  assert.deepEqual(post.body, { rev: 3 });
  assert.equal(post.headers['Idempotency-Key'], 'activepieces-generate-v1-3');
  assert.equal(post.headers['X-API-KEY'], 'sk-test');
});

for (const [name, quote, maxUsd, message] of [
  ['over the limit', goodQuote, 1, /over your limit/],
  ['unknown dollar price', { ...goodQuote, usd: null }, 5, /unknown/],
  ['zero dollars with credits', { ...goodQuote, usd: '0.00' }, 5, /unknown/],
  ['balance too low', { ...goodQuote, sufficient: false }, 5, /does not cover/],
]) {
  test(`generate refuses and spends nothing: ${name}`, async () => {
    const calls = stub({ 'GET /videos/v1': planReady, 'GET /videos/v1/quote': quote });
    await assert.rejects(
      zc.generateVideo.run({ auth: 'sk-test', propsValue: { video_id: 'v1', max_usd: maxUsd } }),
      (error) => message.test(error.message) && /Nothing was spent/.test(error.message),
    );
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });
}

test('generate refuses a video whose plan is not ready', async () => {
  const calls = stub({ 'GET /videos/v1': { phase: 'planning' } });
  await assert.rejects(
    zc.generateVideo.run({ auth: 'sk-test', propsValue: { video_id: 'v1', max_usd: 5 } }),
    /still being written/,
  );
  assert.equal(calls.length, 1);
});

test('create stops at the plan and estimate is a dry run', async () => {
  const calls = stub({ 'POST /videos': { task_id: 'v1' } });
  const props = { brief: '3 tips for better sleep', input_kind: 'idea', aspect: 'vertical', seconds: 30 };
  await zc.createVideo.run({ auth: 'sk-test', propsValue: props });
  await zc.estimatePrice.run({ auth: 'sk-test', propsValue: props });
  assert.equal(calls[0].body.auto_generate, false);
  assert.equal(calls[0].body.dry_run, undefined);
  assert.deepEqual(calls[0].body.options, { aspect: 'vertical', seconds: 30 });
  assert.equal(calls[1].body.dry_run, true);
});

test('the price limit rounds down, never up', () => {
  assert.equal(zc.checkPrice({ ...goodQuote, usd: '3.00' }, 2.999).ok, false);
  assert.equal(zc.checkPrice({ ...goodQuote, usd: '2.30' }, 2.3).ok, true);
});

test('errors read in plain words', () => {
  assert.match(zc.describeError(401, {}), /did not accept this API key/);
  assert.match(zc.describeError(402, { topup_url: 'https://x.test/top' }), /https:\/\/x\.test\/top/);
  assert.equal(zc.describeError(409, { error: 'Plan changed.', hint: 'Fetch it again.' }), 'Plan changed. Fetch it again.');
});

function signed(secret, body, ts = Math.floor(Date.now() / 1000), id = 'd1') {
  const raw = JSON.stringify(body);
  const signature = createHmac('sha256', secret).update(`${id}.${ts}.${raw}`).digest('hex');
  return {
    raw,
    headers: {
      'X-Webhook-Id': id,
      'X-Webhook-Timestamp': String(ts),
      'X-Webhook-Signature-Timestamped': signature,
    },
  };
}

test('a signed delivery passes; a forged, stale or unsigned one does not', () => {
  const body = { event: 'video.completed', data: { task_id: 'v1' } };
  const ok = signed('whsec', body);
  assert.equal(zc.isSignedByZebracat('whsec', ok.headers, ok.raw), true);
  assert.equal(zc.isSignedByZebracat('whsec', ok.headers, Buffer.from(ok.raw)), true);
  assert.equal(zc.isSignedByZebracat('other', ok.headers, ok.raw), false);
  assert.equal(zc.isSignedByZebracat(undefined, ok.headers, ok.raw), false);
  assert.equal(zc.isSignedByZebracat('whsec', ok.headers, undefined), false);
  const old = signed('whsec', body, Math.floor(Date.now() / 1000) - 600);
  assert.equal(zc.isSignedByZebracat('whsec', old.headers, old.raw), false);
});

function memoryStore() {
  const data = new Map();
  return {
    data,
    put: async (key, value) => data.set(key, value),
    get: async (key) => data.get(key) ?? null,
    delete: async (key) => data.delete(key),
  };
}

test('the trigger registers a hook, checks signatures and removes the hook', async () => {
  const store = memoryStore();
  const calls = stub({
    'POST /webhooks': { id: 'h1', secret: 'whsec' },
    'DELETE /webhooks/h1': {},
  });
  const trigger = zc.videoCompleted;
  await trigger.onEnable({ auth: 'sk-test', webhookUrl: 'https://hooks.test/abc', store });
  assert.deepEqual(calls[0].body, { url: 'https://hooks.test/abc', name: 'Activepieces', events: ['video.completed'] });

  const body = { event: 'video.completed', data: { task_id: 'v1' } };
  const ok = signed('whsec', body);
  assert.deepEqual(await trigger.run({ store, payload: { body, headers: ok.headers, rawBody: ok.raw } }), [body]);
  const bad = signed('nope', body);
  assert.deepEqual(await trigger.run({ store, payload: { body, headers: bad.headers, rawBody: bad.raw } }), []);
  const other = { event: 'video.failed', data: {} };
  const otherSigned = signed('whsec', other);
  assert.deepEqual(
    await trigger.run({ store, payload: { body: other, headers: otherSigned.headers, rawBody: otherSigned.raw } }),
    [],
  );

  await trigger.onDisable({ auth: 'sk-test', store });
  assert.equal(calls[1].method, 'DELETE');
  assert.equal(store.data.size, 0);
});
