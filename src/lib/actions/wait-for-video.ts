import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { zebracatAuth } from '../common/auth';
import { zebracatCall } from '../common/client';
import { videoIdProp } from '../common/props';

const DONE = ['completed', 'failed', 'cancelled'];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const waitForVideo = createAction({
  auth: zebracatAuth,
  name: 'wait_for_video',
  displayName: 'Wait for Video',
  description:
    'Check a video until its plan is ready or it is made. For long renders, the Video Completed trigger is the better fit.',
  props: {
    video_id: videoIdProp,
    until: Property.StaticDropdown({
      displayName: 'Wait Until',
      description: 'Stop at the ready plan (to check the price) or at the finished video.',
      required: true,
      defaultValue: 'plan_ready',
      options: {
        options: [
          { label: 'The plan is ready', value: 'plan_ready' },
          { label: 'The video is made', value: 'completed' },
        ],
      },
    }),
    max_minutes: Property.Number({
      displayName: 'Max Wait (minutes)',
      description: 'Give up after this long, e.g. 8. Keep it under your flow timeout (10 minutes by default).',
      required: false,
      defaultValue: 8,
    }),
  },
  async run({ auth, propsValue }) {
    const videoId = String(propsValue.video_id);
    const until = String(propsValue.until ?? 'plan_ready');
    const deadline = Date.now() + Math.max(Number(propsValue.max_minutes ?? 8), 0.1) * 60_000;
    for (;;) {
      const video = await zebracatCall<Record<string, unknown>>({
        auth,
        method: HttpMethod.GET,
        path: `/videos/${encodeURIComponent(videoId)}`,
      });
      const phase = String(video['phase'] ?? '');
      if (phase === until || DONE.includes(phase) || (until === 'plan_ready' && phase === 'needs_input')) {
        return video;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error(`Video ${videoId} is still ${phase} after the max wait. Run this step again later.`);
      }
      const pollSeconds = Math.max(Number(video['poll_after_s']) || 15, 2);
      await sleep(Math.min(pollSeconds * 1000, remaining));
    }
  },
});
