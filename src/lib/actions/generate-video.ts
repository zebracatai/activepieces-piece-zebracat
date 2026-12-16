import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { checkPrice, NOT_READY, type Quote } from '../common/price';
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
    'Make a planned video, only if its price is within your limit. This step spends your API balance.',
  props: {
    video_id: videoIdProp,
    max_usd: Property.Number({
      displayName: 'Price Limit (USD)',
      description: 'The most this video may cost, e.g. 5. Over the limit, nothing is made or charged.',
      required: true,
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
    const price = checkPrice(quote, Number(propsValue.max_usd));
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
