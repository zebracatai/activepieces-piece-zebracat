# Zebracat piece for Activepieces

The [Zebracat](https://www.zebracat.ai/?utm_source=activepieces&utm_medium=referral&utm_campaign=dev-listings) piece for [Activepieces](https://www.activepieces.com). Zebracat is an AI video generator with an API: give it an idea, a script or a link to an article, and it plans a short video with voiceover and captions, tells you the price, and makes it once you say yes. With this piece, text to video becomes one step in any Activepieces flow, so you can run faceless YouTube Shorts, TikTok and Reels channels on autopilot, turn new blog posts into videos, or make a video for every row in a sheet.

API reference: [docs.zebracat.ai](https://docs.zebracat.ai)

## Install

On a self-hosted Activepieces, open **Platform Admin > Catalogue > Pieces**, choose **Install Piece**, pick the npm registry and enter:

```
@zebracat/piece-zebracat
```

Older versions have the same button under **Settings > My Pieces**. Activepieces' [community pieces guide](https://www.activepieces.com/docs/build-pieces/sharing-pieces/community) has the details.

To install from a file instead, run `npm pack @zebracat/piece-zebracat` and upload the `.tgz` on the same screen.

## Sign in

Add a **Zebracat** connection in Activepieces. There are two ways, and planning and quotes are free with both.

- **API key**: make one on the [Developers page](https://studio.zebracat.ai/developers) and paste it. It starts with `sk-`. Videos are paid from your API balance.
- **Zebracat account**: press **Try another method**, choose **Custom OAuth2 App (Advanced)**, press **Next**, then **Connect**, and sign in on the Zebracat page that opens. Leave the address as it is; there is no client ID to fill in. Videos are paid from your plan credits.

This version needs Activepieces 0.93.0 or newer. On an older one, install version `0.1.0`, which takes an API key.

## Actions

| Action | What it does | Spends money? |
|---|---|---|
| Create Video | Plans a video from an idea, your script, or a link. Options: shape (9:16, 16:9, 1:1), length, video type, spoken language, quality. | No |
| Estimate Video Price | A price estimate for a brief, before anything is created. | No |
| Get Video Quote | The exact price of a planned video, and whether you can cover it. | No |
| Generate Video | Makes a planned video, only if the exact price is known, you can cover it, and it is at or under the price limit you set: in US dollars with an API key, in credits with an account. | Yes, up to your limit |
| Get Video | The video's phase, plan, price and, once made, the MP4 link and the link to open it in the Zebracat editor. | No |
| Wait for Video | Checks the video until the plan is ready or the MP4 is finished. | No |
| List Videos | Your recent videos, newest first. | No |
| Custom API Call | Any other call to the [Zebracat API](https://docs.zebracat.ai), with your sign-in added. Posting to social accounts needs an API key. | Depends on the call |

## Triggers

| Trigger | Runs when |
|---|---|
| Video Plan Ready | A plan and its price are ready for your OK. |
| Video Completed | A video is made and ready to download. |
| Video Failed | A video could not be made. |

Activepieces registers the webhook with Zebracat when you publish the flow and removes it when you turn the flow off. Every delivery's signature is checked, and deliveries older than five minutes are dropped.

## Example flow

A video from every new row in a sheet, made only after the price is checked:

1. **Google Sheets > New Row**: a row with a topic.
2. **Zebracat > Create Video**: brief from the topic column, vertical, 30 seconds.
3. **Zebracat > Wait for Video**: until the plan is ready.
4. **Zebracat > Generate Video**: a price limit, such as 30 US dollars with an API key or 200 credits with an account. The plan says what this video costs; above the limit nothing is made.
5. A second flow starts on **Zebracat > Video Completed** and sends `data.video_url` wherever it should go: Slack, Drive, YouTube.

Rendering can take longer than a flow's time limit (10 minutes by default on self-hosted), so the Video Completed trigger is the safer way to pick up the finished MP4.

## Development

```
npm install
npm run typecheck
npm run build   # bundles src/index.ts into src/index.js
npm test
npm pack        # the .tgz Activepieces installs
```

## Links

- [Zebracat](https://www.zebracat.ai/?utm_source=activepieces&utm_medium=referral&utm_campaign=dev-listings): AI video generator
- [API docs](https://docs.zebracat.ai)
- [Zebracat API page](https://www.zebracat.ai/api?utm_source=activepieces&utm_medium=referral&utm_campaign=dev-listings)

Questions: support@zebracat.ai

## License

[MIT](LICENSE.md)
