import { HttpMethod } from '@activepieces/pieces-common';
import { createAction } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { videoBody, videoProps } from '../common/props';

export const createVideo = createAction({
  auth: zebracatAuth,
  name: 'create_video',
  displayName: 'Create Video',
  description:
    'Turn an idea, a script or a link into a video plan. Nothing is charged yet: use Generate Video to make it.',
  props: videoProps,
  async run({ auth, propsValue }) {
    return await zebracatCall({
      auth,
      method: HttpMethod.POST,
      path: '/videos',
      body: videoBody(propsValue as Record<string, unknown>, false),
    });
  },
});
