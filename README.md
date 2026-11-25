# Salpakan — Game of the Generals

An installable, mobile-first PWA for private two-player Game of the Generals battles. Players join with a six-character lobby code, take strictly alternating turns, choose from illustrated piece buttons, and secretly lock in one piece at a time. An impartial arbiter reveals the winner in a result dialog after both players act. Eliminated pieces are tracked by player and rank.

## Run locally

1. Create a Redis database through the Upstash Marketplace in Vercel, or in the Upstash console.
2. Copy `.env.example` to `.env.local` and fill in the database's REST URL and token.
3. Install dependencies with `npm install`.
4. Run `npx vercel dev` to run both the Vite app and Vercel API functions locally.

The API requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Lobby data expires after 24 hours. Do not commit `.env.local` or expose these values in client-side environment variables.

## Deploy to Vercel

Import this project into Vercel, add an Upstash Redis integration/database, and make sure both environment variables above are available to the deployment. Deploy the project; Vercel serves the PWA and `/api` lobby functions from the same origin. On Android, open the deployed URL in a supported browser and choose **Install app** or **Add to Home screen**.

## Piece rules

Each player starts with 21 pieces: one each of the 12 officer ranks, six Privates, two Spies, and one Flag. Higher officer ranks defeat lower ranks; matching ranks eliminate both. A Spy defeats any piece except a Private, a Private defeats a Spy, and a Flag loses to any opposing piece. If the Flag challenges the opposing Flag, the challenging Flag wins.

The rank list and rules are based on the [Game of the Generals article](https://en.wikipedia.org/wiki/Game_of_the_Generals), including its cited rules and piece descriptions. This app acts as an arbiter for individual challenges; it is not a full board-movement game.

## Checks

- `npm test` runs the arbiter rules tests.
- `npm run build` type-checks the code and creates the production PWA bundle.
