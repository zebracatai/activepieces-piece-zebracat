import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { isAccount, zebracatCall } from '../common/client';
import { checkCredits, checkPrice, NOT_READY, type Quote } from '../common/price';
import { videoIdProp } from '../common/props';

interface VideoView {
  phase?: string;
  plan_summary?: { rev?: number };
  quote?: Quote;
}

export const generateVideo = createAction({
  auth: zebracatAuth,
  name: 'generate_video',
  displayName: 'Generate Video',
  description:
    'Make a planned video, only if its price is within your limit. This step spends your API balance, or your plan credits with an account sign-in.',
  props: {
    video_id: videoIdProp,
    max_usd: Property.Number({
      displayName: 'Price Limit (USD)',
      description: 'Needed with an API key. The most this video may cost, e.g. 5. Over the limit, nothing is made or charged.',
      required: false,
    }),
    max_credits: Property.Number({
      displayName: 'Price Limit (credits)',
      description:
        'Needed with an account sign-in. The most plan credits this video may cost, e.g. 200. Over the limit, nothing is made or charged.',
      required: false,
    }),
  },
  async run({ auth, propsValue }) {
    const videoId = String(propsValue.video_id);
    const path = `/videos/${encodeURIComponent(videoId)}`;
    const video = await zebracatCall<VideoView>({ auth, method: HttpMethod.GET, path });
    if (video.phase !== 'plan_ready') {
      const why = NOT_READY[video.phase ?? ''] ?? `Its phase is ${video.phase}.`;
      throw new Error(`Video ${videoId} cannot be made now. ${why} Nothing was spent.`);
    }
    const quote = await zebracatCall<Quote>({ auth, method: HttpMethod.GET, path: `${path}/quote` });
    const price = isAccount(auth)
      ? checkCredits(quote, Number(propsValue.max_credits ?? NaN))
      : checkPrice(quote, Number(propsValue.max_usd ?? NaN));
    if (!price.ok) throw new Error(`${price.reason} Nothing was spent.`);
    const rev = video.plan_summary?.rev;
    return await zebracatCall({
      auth,
      method: HttpMethod.POST,
      path: `${path}/generate`,
      body: { rev },
      headers: { 'Idempotency-Key': `activepieces-generate-${videoId}-${rev}` },
    });
  },
});
