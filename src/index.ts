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
import { authHeaders, BASE_URL } from './lib/common/client';
import { planReady, videoCompleted, videoFailed } from './lib/triggers';

export { zebracatAuth };

export const zebracat = createPiece({
  displayName: 'Zebracat',
  description:
    'AI video generator API: turn ideas, scripts and links into finished videos, with a price check before anything is made.',
  auth: zebracatAuth,
  // The first release that registers its own client for an account sign-in.
  minimumSupportedRelease: '0.93.0',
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
      authMapping: async (auth) => authHeaders(auth),
    }),
  ],
  triggers: [videoCompleted, videoFailed, planReady],
});
