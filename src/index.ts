import { createCustomApiCallAction } from '@activepieces/pieces-common';
import { createPiece } from '@activepieces/pieces-framework';
import { PieceCategory } from '@activepieces/shared';
import { createVideo } from './lib/actions/create-video';
import { estimatePrice } from './lib/actions/estimate-price';
import { generateVideo } from './lib/actions/generate-video';
import { getQuote } from './lib/actions/get-quote';
import { getVideo } from './lib/actions/get-video';
import { listVideos } from './lib/actions/list-videos';
import { waitForVideo } from './lib/actions/wait-for-video';
import { zebracatAuth } from './lib/common/auth';
import { apiKeyOf, BASE_URL } from './lib/common/client';
import { planReady, videoCompleted, videoFailed } from './lib/triggers';

export { zebracatAuth };

export const zebracat = createPiece({
  displayName: 'Zebracat',
  description:
    'AI video generator API: turn ideas, scripts and links into finished videos, with a price check before anything is made.',
  auth: zebracatAuth,
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://raw.githubusercontent.com/zebracatai/activepieces-piece-zebracat/main/logo.svg',
  authors: ['zebracat'],
  categories: [PieceCategory.ARTIFICIAL_INTELLIGENCE, PieceCategory.MARKETING],
  actions: [
    createVideo,
    estimatePrice,
    getQuote,
    generateVideo,
    getVideo,
    waitForVideo,
    listVideos,
    createCustomApiCallAction({
      auth: zebracatAuth,
      baseUrl: () => BASE_URL,
      authMapping: async (auth) => ({ 'X-API-KEY': apiKeyOf(auth) }),
    }),
  ],
  triggers: [videoCompleted, videoFailed, planReady],
});
