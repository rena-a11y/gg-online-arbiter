# Salpakan — Game of the Generals

An installable, mobile-first PWA for private two-player Game of the Generals battles. Each lobby admits only a host and one opponent; further join attempts are rejected. Players join with a six-character lobby code, choose from illustrated piece buttons, and secretly lock in one piece each. After locking, each player can privately verify their own choice; the opponent's choice remains hidden until the arbiter resolves the battle. The arbiter then reveals the winner and alternates the challenge lead for the next battle. Each player can see their own discarded ranks; the opponent's ranks remain hidden in the arbiter log and inventory.

## Run locally

1. Create a Redis database through the Upstash Marketplace in Vercel, or in the Upstash console.
2. Copy `.env.example` to `.env.local` and fill in the database's REST URL and token.
3. Install dependencies with `npm install`.
4. Run `npx vercel dev` to run both the Vite app and Vercel API functions locally.

The API requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Lobby data expires after 24 hours. Do not commit `.env.local` or expose these values in client-side environment variables.

## Deploy to Vercel

Import this project into Vercel, add an Upstash Redis integration/database, and make sure both environment variables above are available to the deployment. Deploy the project; Vercel serves the app and `/api` lobby functions from the same origin. On Android, open the deployed URL in a browser to play; no app download is required.

## Piece rules

Each player starts with 21 pieces: one each of the 12 officer ranks, six Privates, two Spies, and one Flag. Higher officer ranks defeat lower ranks; matching ranks eliminate both. A Spy defeats any piece except a Private, a Private defeats a Spy, and a Flag loses to any opposing piece. If the Flag challenges the opposing Flag, the challenging Flag wins.

The rank list and rules are based on the [Game of the Generals article](https://en.wikipedia.org/wiki/Game_of_the_Generals), including its cited rules and piece descriptions. This app acts as an arbiter for individual challenges; it is not a full board-movement game.

## Checks

- `npm test` runs the arbiter rules tests.
- `npm run build` type-checks the code and creates the production PWA bundle.
