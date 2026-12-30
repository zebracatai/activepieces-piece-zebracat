import { HttpMethod } from '@activepieces/pieces-common';
import { PieceAuth, Property } from '@activepieces/pieces-framework';
import { OAuth2GrantType } from '@activepieces/shared';
import { API_HOST, KEY_PAGE, zebracatCall } from './client';

const apiKeyAuth = PieceAuth.SecretText({
  displayName: 'API Key',
  description: `Make a key at ${KEY_PAGE}. It starts with sk-. Videos are paid from your API balance.`,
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

// Every Activepieces install has its own callback address, so none can share a client id. With
// `discovery`, Activepieces registers its own client with Zebracat on Connect and fills in both
// addresses. They must have no default: a filled-in authUrl turns the registration off.
// The published framework types do not list `discovery` yet, hence the separate object.
const selfRegistration = {
  discovery: { serverUrlProp: 'serverUrl', authUrlProp: 'authUrl', tokenUrlProp: 'tokenUrl' },
};

const accountAuth = PieceAuth.OAuth2({
  ...selfRegistration,
  displayName: 'Zebracat account',
  description:
    'Press Connect and sign in on the Zebracat page that opens. Videos are paid from your plan credits.',
  required: true,
  grantType: OAuth2GrantType.AUTHORIZATION_CODE,
  authUrl: '{authUrl}',
  tokenUrl: '{tokenUrl}',
  scope: ['video:read', 'video:write'],
  pkce: true,
  pkceMethod: 'S256',
  props: {
    serverUrl: Property.ShortText({
      displayName: 'Zebracat Address',
      description: 'Leave this as it is.',
      required: true,
      defaultValue: API_HOST,
    }),
    authUrl: Property.ShortText({
      displayName: 'Sign-in Address',
      description: `Filled in by Connect. By hand: ${API_HOST}/api/oauth/authorize`,
      required: true,
    }),
    tokenUrl: Property.ShortText({
      displayName: 'Token Address',
      description: `Filled in by Connect. By hand: ${API_HOST}/api/oauth/token`,
      required: true,
    }),
  },
});

// The key stays first: Activepieces shows the first one when someone adds a connection.
export const zebracatAuth = [apiKeyAuth, accountAuth];
