import { HttpMethod } from '@activepieces/pieces-common';
import { createAction } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { videoIdProp } from '../common/props';

export const getVideo = createAction({
  auth: zebracatAuth,
  name: 'get_video',
  displayName: 'Get Video',
  description: 'Get a video’s phase, price, and its download and editor links once it is made.',
  props: { video_id: videoIdProp },
  async run({ auth, propsValue }) {
    return await zebracatCall({
      auth,
      method: HttpMethod.GET,
      path: `/videos/${encodeURIComponent(String(propsValue.video_id))}`,
    });
  },
});
