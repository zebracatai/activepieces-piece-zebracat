import { HttpMethod } from '@activepieces/pieces-common';
import { Property } from '@activepieces/pieces-framework';
import { zebracatAuth } from './auth';
import { zebracatCall } from './client';

const NEEDS_CONNECTION = { disabled: true, options: [], placeholder: 'Connect your Zebracat account first' };

export const videoIdProp = Property.Dropdown({
  auth: zebracatAuth,
  displayName: 'Video',
  description: 'Pick a recent video, or map the video ID from an earlier step.',
  required: true,
  refreshers: [],
  options: async ({ auth }) => {
    if (!auth) return NEEDS_CONNECTION;
    const page = await zebracatCall<{ videos?: Array<Record<string, unknown>> }>({
      auth,
      method: HttpMethod.GET,
      path: '/videos',
      query: { limit: 50 },
    });
    return {
      disabled: false,
      options: (page.videos ?? []).map((video) => ({
        label: `${String(video['task_id'])} (${String(video['status'] ?? 'unknown')})`,
        value: String(video['task_id']),
      })),
    };
  },
});

export const videoProps = {
  brief: Property.LongText({
    displayName: 'Brief',
    description: 'What the video is about: an idea, a full script or a link, e.g. "3 tips for better sleep".',
    required: true,
  }),
  input_kind: Property.StaticDropdown({
    displayName: 'Brief Type',
    description: 'Tell Zebracat how to read the brief.',
    required: true,
    defaultValue: 'idea',
    options: {
      options: [
        { label: 'Idea', value: 'idea' },
        { label: 'Script', value: 'script' },
        { label: 'Link to an article or page', value: 'url' },
      ],
    },
  }),
  media_type: Property.Dropdown({
    auth: zebracatAuth,
    displayName: 'Video Type',
    description: 'The look of the video. Leave empty to let Zebracat choose.',
    required: false,
    refreshers: [],
    options: async ({ auth }) => {
      if (!auth) return NEEDS_CONNECTION;
      const list = await zebracatCall<{ types?: Array<Record<string, unknown>> }>({
        auth,
        method: HttpMethod.GET,
        path: '/video/types',
      });
      return {
        disabled: false,
        options: (list.types ?? [])
          .filter((type) => type['available'] !== false)
          .map((type) => ({
            label: `${String(type['label'] ?? type['media_type'])}${type['paid_only'] ? ' (paid plans)' : ''}`,
            value: String(type['media_type']),
          })),
      };
    },
  }),
  aspect: Property.StaticDropdown({
    displayName: 'Aspect',
    description: 'Vertical for Shorts, Reels and TikTok, horizontal for YouTube.',
    required: false,
    options: {
      options: [
        { label: 'Vertical (9:16)', value: 'vertical' },
        { label: 'Horizontal (16:9)', value: 'horizontal' },
        { label: 'Square (1:1)', value: 'square' },
      ],
    },
  }),
  seconds: Property.Number({
    displayName: 'Length (seconds)',
    description: 'About how long the video should be, e.g. 30.',
    required: false,
  }),
  language: Property.Dropdown({
    auth: zebracatAuth,
    displayName: 'Language',
    description: 'The voice-over language. Leave empty to match the brief.',
    required: false,
    refreshers: [],
    options: async ({ auth }) => {
      if (!auth) return NEEDS_CONNECTION;
      const rows = await zebracatCall<Record<string, { language?: string }>>({
        auth,
        method: HttpMethod.GET,
        path: '/video/languages',
      });
      const names = new Set<string>();
      for (const row of Object.values(rows ?? {})) {
        if (row && typeof row.language === 'string') names.add(row.language);
      }
      return {
        disabled: false,
        options: [...names].sort().map((name) => ({ label: name, value: name })),
      };
    },
  }),
  quality: Property.StaticDropdown({
    displayName: 'Quality',
    description: 'Higher quality costs more.',
    required: false,
    options: {
      options: [
        { label: 'Quick', value: 'quick' },
        { label: 'Balanced', value: 'balanced' },
        { label: 'Cinematic', value: 'cinematic' },
      ],
    },
  }),
};

export function videoBody(props: Record<string, unknown>, dryRun: boolean) {
  const options: Record<string, unknown> = {};
  for (const key of ['media_type', 'aspect', 'seconds', 'language', 'quality']) {
    const value = props[key];
    if (value !== undefined && value !== null && value !== '') options[key] = value;
  }
  return {
    brief: props['brief'],
    input_kind: props['input_kind'] ?? 'idea',
    options,
    auto_generate: false,
    ...(dryRun ? { dry_run: true } : {}),
  };
}
