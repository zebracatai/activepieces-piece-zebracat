import { zebracatWebhookTrigger } from './webhook';

export const videoCompleted = zebracatWebhookTrigger({
  name: 'video_completed',
  displayName: 'Video Completed',
  description: 'Runs when a video is made and ready to download.',
  event: 'video.completed',
  sampleData: {
    event: 'video.completed',
    data: {
      task_id: 'b3f1c2a4-0000-4000-8000-000000000001',
      phase: 'completed',
      video_type: 'ai_video',
      video_url: 'https://example.com/video.mp4',
      project_id: 12345,
    },
  },
});

export const videoFailed = zebracatWebhookTrigger({
  name: 'video_failed',
  displayName: 'Video Failed',
  description: 'Runs when a video could not be made.',
  event: 'video.failed',
  sampleData: {
    event: 'video.failed',
    data: {
      task_id: 'b3f1c2a4-0000-4000-8000-000000000001',
      phase: 'failed',
      project_id: 12345,
      error: 'The render did not finish.',
    },
  },
});

export const planReady = zebracatWebhookTrigger({
  name: 'plan_ready',
  displayName: 'Video Plan Ready',
  description: 'Runs when a video plan and its price are ready for your OK.',
  event: 'video.plan_ready',
  sampleData: {
    event: 'video.plan_ready',
    data: {
      task_id: 'b3f1c2a4-0000-4000-8000-000000000001',
      phase: 'plan_ready',
      project_id: 12345,
      quote: { pool: 'api', credits: 120, usd: '2.40', sufficient: true },
    },
  },
});
