import { HttpMethod } from '@activepieces/pieces-common';
import { createAction } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { videoIdProp } from '../common/props';

export const getQuote = createAction({
  auth: zebracatAuth,
  name: 'get_quote',
  displayName: 'Get Video Quote',
  description: 'Get the exact price of a planned video and whether your balance covers it.',
  props: { video_id: videoIdProp },
  async run({ auth, propsValue }) {
    return await zebracatCall({
      auth,
      method: HttpMethod.GET,
      path: `/videos/${encodeURIComponent(String(propsValue.video_id))}/quote`,
    });
  },
});
