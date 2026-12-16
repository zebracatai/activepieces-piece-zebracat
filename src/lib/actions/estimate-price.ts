import { HttpMethod } from '@activepieces/pieces-common';
import { createAction } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { videoBody, videoProps } from '../common/props';

export const estimatePrice = createAction({
  auth: zebracatAuth,
  name: 'estimate_price',
  displayName: 'Estimate Video Price',
  description: 'Get a free price estimate for a video before you create it. Nothing is made or charged.',
  props: videoProps,
  async run({ auth, propsValue }) {
    return await zebracatCall({
      auth,
      method: HttpMethod.POST,
      path: '/videos',
      body: videoBody(propsValue as Record<string, unknown>, true),
    });
  },
});
