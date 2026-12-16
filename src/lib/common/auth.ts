import { HttpMethod } from '@activepieces/pieces-common';
import { PieceAuth } from '@activepieces/pieces-framework';
import { KEY_PAGE, zebracatCall } from './client';

export const zebracatAuth = PieceAuth.SecretText({
  displayName: 'API Key',
  description: `Make a key at ${KEY_PAGE}. It starts with sk-.`,
  required: true,
  validate: async ({ auth }) => {
    try {
      await zebracatCall({ auth, method: HttpMethod.GET, path: '/videos', query: { limit: 1 } });
      return { valid: true };
    } catch (error) {
      return { valid: false, error: (error as Error).message };
    }
  },
});
