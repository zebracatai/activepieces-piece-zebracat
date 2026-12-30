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

const account = { type: 'OAUTH2', access_token: 'zoa-test', data: {} };
const accountQuote = { pool: 'account', credits: 120, usd: null, available: 400, sufficient: true };

function refuse(status, body) {
  zc.httpClient.sendRequest = async () => {
    throw new zc.HttpError(undefined, { response: { status, data: body }, message: 'refused' });
  };
}

test('the API key comes first and is unchanged; the account sign-in is second', () => {
  const [key, oauth, ...others] = piece.metadata().auth;
  assert.equal(others.length, 0);
  assert.equal(key.type, 'SECRET_TEXT');
  assert.equal(key.displayName, 'API Key');
  assert.equal(oauth.type, 'OAUTH2');
  assert.equal(piece.metadata().minimumSupportedRelease, '0.93.0');
});

test('the account sign-in uses PKCE and lets each install register itself', () => {
  const oauth = piece.metadata().auth[1];
  assert.equal(oauth.pkce, true);
  assert.equal(oauth.pkceMethod, 'S256');
  assert.equal(oauth.grantType, 'authorization_code');
  assert.deepEqual(oauth.scope, ['video:read', 'video:write']);
  assert.deepEqual(oauth.discovery, { serverUrlProp: 'serverUrl', authUrlProp: 'authUrl', tokenUrlProp: 'tokenUrl' });
  assert.equal(oauth.authUrl, '{authUrl}');
  assert.equal(oauth.tokenUrl, '{tokenUrl}');
  assert.equal(oauth.props.serverUrl.defaultValue, 'https://api.zebracat.ai');
  assert.equal(oauth.props.authUrl.defaultValue, undefined);
  assert.equal(oauth.props.tokenUrl.defaultValue, undefined);
});

test('every list loads with an account sign-in as well as a key', async () => {
  const calls = stub({ 'GET /videos': {}, 'GET /video/types': {}, 'GET /video/languages': {} });
  const steps = Object.values(zc.zebracat._actions).filter((step) => step.name !== 'custom_api_call');
  const lists = steps.flatMap((step) => Object.values(step.props)).filter((prop) => prop.type === 'DROPDOWN');
  assert.ok(lists.length > 0);
  for (const list of lists) {
    assert.deepEqual(list.auth.map((one) => one.type), ['SECRET_TEXT', 'OAUTH2']);
    assert.equal((await list.options({ auth: account })).disabled, false);
    assert.equal(calls.at(-1).headers['Authorization'], 'Bearer zoa-test');
    assert.equal((await list.options({ auth: 'sk-test' })).disabled, false);
    assert.equal(calls.at(-1).headers['X-API-KEY'], 'sk-test');
  }
});

test('the custom API call signs in both ways', async () => {
  const calls = [];
  zc.httpClient.sendRequest = async (request) => {
    calls.push(request);
    return { status: 200, headers: {}, body: {} };
  };
  const call = zc.zebracat._actions.custom_api_call;
  for (const auth of [account, 'sk-test']) {
    await call.run({ auth, propsValue: { url: { url: 'https://api.zebracat.ai/api/v1/public/videos' }, method: 'GET', headers: {}, queryParams: {} } });
  }
  assert.equal(calls[0].headers['Authorization'], 'Bearer zoa-test');
  assert.equal(calls[1].headers['X-API-KEY'], 'sk-test');
});

test('the trigger registers and removes its hook with an account sign-in', async () => {
  const store = memoryStore();
  const calls = stub({ 'POST /webhooks': { id: 'h1', secret: 'whsec' }, 'DELETE /webhooks/h1': {} });
  await zc.videoCompleted.onEnable({ auth: account, webhookUrl: 'https://hooks.test/abc', store });
  await zc.videoCompleted.onDisable({ auth: account, store });
  assert.deepEqual(calls.map((call) => call.headers['Authorization']), ['Bearer zoa-test', 'Bearer zoa-test']);
});

test('a key goes in X-API-KEY, an account token in Authorization, never both', () => {
  assert.deepEqual(zc.authHeaders('sk-a'), { 'X-API-KEY': 'sk-a' });
  assert.deepEqual(zc.authHeaders({ type: 'SECRET_TEXT', secret_text: 'sk-b' }), { 'X-API-KEY': 'sk-b' });
  assert.deepEqual(zc.authHeaders(account), { Authorization: 'Bearer zoa-test' });
});

test('the connection check accepts a working key and explains a refused one', async () => {
  const { validate } = zc.zebracat.metadata().auth[0];
  const calls = stub({ 'GET /videos': { videos: [] } });
  assert.deepEqual(await validate({ auth: 'sk-test' }), { valid: true });
  assert.equal(calls[0].headers['X-API-KEY'], 'sk-test');
  refuse(401, {});
  const refused = await validate({ auth: 'sk-old' });
  assert.equal(refused.valid, false);
  assert.match(refused.error, /did not accept this API key/);
});

test('an account makes a video within its credit limit', async () => {
  const calls = stub({
    'GET /videos/v1': planReady,
    'GET /videos/v1/quote': accountQuote,
    'POST /videos/v1/generate': { task_id: 'v1', phase: 'generating' },
  });
  await zc.generateVideo.run({ auth: account, propsValue: { video_id: 'v1', max_credits: 120 } });
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.headers['Authorization'], 'Bearer zoa-test');
    assert.equal(call.headers['X-API-KEY'], undefined);
    assert.ok(!call.url.includes('zoa-test'));
  }
});

for (const [name, auth, quote, limits, message] of [
  ['account over the limit', account, accountQuote, { max_credits: 119 }, /over your limit of 119/],
  ['account with only a dollar limit', account, accountQuote, { max_usd: 5 }, /limit in credits/],
  ['account with an empty limit', account, accountQuote, { max_credits: null }, /limit in credits/],
  ['account with an unknown price', account, { ...accountQuote, credits: null }, { max_credits: 500 }, /unknown/],
  ['account short of credits', account, { ...accountQuote, sufficient: false }, { max_credits: 500 }, /do not cover/],
  ['key with only a credit limit', 'sk-test', goodQuote, { max_credits: 500 }, /limit in US dollars/],
  ['key with an empty limit', 'sk-test', goodQuote, { max_usd: null }, /limit in US dollars/],
]) {
  test(`generate refuses and spends nothing: ${name}`, async () => {
    const calls = stub({ 'GET /videos/v1': planReady, 'GET /videos/v1/quote': quote });
    await assert.rejects(
      zc.generateVideo.run({ auth, propsValue: { video_id: 'v1', ...limits } }),
      (error) => message.test(error.message) && /Nothing was spent/.test(error.message),
    );
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });
}

// The API's answer for a plan with no per-scene price: 0 credits, whether the video is free or its price is not known yet.
const zeroQuote = (media_type, seconds, key = false) => ({
  pool: key ? 'api_dollar' : 'account',
  credits: 0,
  credit_part: 'AIVF',
  usd: key ? '0.00' : null,
  basis: 'estimate',
  breakdown: [],
  available: 400,
  sufficient: true,
  why: 'The price follows when Generate writes the screenplay.',
  plan: { rev: 3, media_type, audio_mode: null, seconds, quality: null, model: null, priced_model: null, alternatives: null, provisional: true },
});

for (const [who, auth, limits, key] of [
  ['account', account, { max_credits: 500 }, false],
  ['key', 'sk-test', { max_usd: 5 }, true],
]) {
  for (const [name, quote, message] of [
    ['an AI video of unknown length quoted at 0', zeroQuote('ai_video', null, key), /no price yet.*Length \(seconds\)/],
    ['an AI video quoted at 0 with a length', zeroQuote('ai_video', 30, key), /no price yet/],
    ['motion graphics of unknown length quoted at 0', zeroQuote('motion_graphics', null, key), /no price yet/],
    ['a 3D animation of unknown length quoted at 0', zeroQuote('animation_3d', null, key), /no price yet/],
    ['a balance that could not be read', { ...(key ? goodQuote : accountQuote), available: null, sufficient: null }, /could not read your/],
  ]) {
    test(`generate refuses and spends nothing: ${who}, ${name}`, async () => {
      const calls = stub({
        'GET /videos/v1': planReady,
        'GET /videos/v1/quote': quote,
        'POST /videos/v1/generate': { task_id: 'v1', phase: 'generating' },
      });
      await assert.rejects(
        zc.generateVideo.run({ auth, propsValue: { video_id: 'v1', ...limits } }),
        (error) => message.test(error.message) && /Nothing was spent/.test(error.message),
      );
      assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
    });
  }

  for (const [name, quote] of [
    ['a stock video', zeroQuote('stock', null, key)],
    ['motion graphics paid by the free video', zeroQuote('motion_graphics', 30, key)],
  ]) {
    test(`generate still makes a video that costs 0: ${who}, ${name}`, async () => {
      const calls = stub({
        'GET /videos/v1': planReady,
        'GET /videos/v1/quote': quote,
        'POST /videos/v1/generate': { task_id: 'v1', phase: 'generating' },
      });
      await zc.generateVideo.run({ auth, propsValue: { video_id: 'v1', ...limits } });
      assert.equal(calls.filter((call) => call.method === 'POST').length, 1);
    });
  }
}

for (const [name, status, body, message] of [
  ['ended', 401, {}, /sign-in has ended/],
  ['out of credits', 402, { reason: 'insufficient_credits', upgrade_url: 'https://x.test/up' }, /credits do not cover this.*x\.test\/up/],
  ['plan too small', 402, { reason: 'plan_limit' }, /plan does not include this/],
  ['missing permission', 403, { error: 'insufficient_scope', code: 'insufficient_scope' }, /not allowed to do this/],
  ['other refusal', 409, { error: 'Plan changed.', hint: 'Fetch it again.' }, /^Plan changed\. Fetch it again\.$/],
]) {
  test(`an account error says what to do and hides the token: ${name}`, async () => {
    refuse(status, body);
    await assert.rejects(
      zc.zebracat._actions.list_videos.run({ auth: account, propsValue: {} }),
      (error) => message.test(error.message) && !error.message.includes('zoa-test') && error.status === status,
    );
  });
}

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
