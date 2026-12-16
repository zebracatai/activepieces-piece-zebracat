import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';

export const listVideos = createAction({
  auth: zebracatAuth,
  name: 'list_videos',
  displayName: 'List Videos',
  description: 'List your recent videos, newest first.',
  props: {
    status: Property.ShortText({
      displayName: 'Status',
      description: 'Only videos with this status, e.g. completed.',
      required: false,
    }),
    limit: Property.Number({
      displayName: 'Limit',
      description: 'How many videos to return, from 1 to 100.',
      required: false,
      defaultValue: 20,
    }),
    offset: Property.Number({
      displayName: 'Offset',
      description: 'How many videos to skip, for paging.',
      required: false,
    }),
  },
  async run({ auth, propsValue }) {
    const limit = Math.min(Math.max(Math.floor(propsValue.limit ?? 20), 1), 100);
    return await zebracatCall({
      auth,
      method: HttpMethod.GET,
      path: '/videos',
      query: { limit, offset: propsValue.offset ?? undefined, status: propsValue.status ?? undefined },
    });
  },
});
