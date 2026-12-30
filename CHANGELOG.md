# Changelog

## 0.2.1

- Generate Video no longer reads a price that is not known yet as free. It makes nothing and asks for a plan with a length. This covers API keys and account sign-ins.
- When Zebracat cannot read your balance, the error says so instead of asking you to add credit.

## 0.2.0

- Sign in with your Zebracat account instead of an API key. Videos made this way are paid from your plan credits. API key connections work as before.
- Generate Video has a second limit, **Price Limit (credits)**, for account sign-ins. An API key still needs **Price Limit (USD)**: without it, nothing is made.
- Needs Activepieces 0.93.0 or newer. Older releases can keep using 0.1.0.

## 0.1.0

- First release.
