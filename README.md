# $VIBEZ

Landing page for $VIBEZ, a meme token on Solana. The site is a static HTML page with Vercel serverless API routes; no frontend build step is required.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
```

The API routes require the deployment environment variables listed below, so a static file server alone will not provide live Telegram, X, or participant-submission verification.

## Deploy

Vercel serves `index.html` from the project root and deploys the `api/` directory as serverless functions. `vercel.json` adds baseline security headers.

Cloudflare Workers uses a separate static-assets build. Run `node scripts/build-worker.mjs` to create `dist/` from the explicit public allowlist (`index.html`, `airdrop.js`, and `logo.jpg`). API handlers, Supabase migrations, secrets, and repository configuration are deliberately excluded from that public directory. The GitHub Actions workflow checks the allowlist and required logo references on pull requests and pushes to `main`.

## Required Vercel environment variables

Configure these as encrypted or sensitive server-side variables in Preview and Production. Never put these values in browser JavaScript.

- `TELEGRAM_BOT_TOKEN` — bot token used to validate Telegram Login Widget signatures and check channel membership.
- `X_API_BEARER_TOKEN` — app-only X API bearer token used to verify the submitted reply post against the official Vibez launch post.
- `X_OAUTH_CLIENT_ID` and `X_OAUTH_CLIENT_SECRET` — confidential X OAuth 2.0 app credentials for participant sign-in (PKCE).
- `X_OAUTH_REDIRECT_URI` — exact callback registered in the X Developer Portal; defaults to `https://www.vibecoinonsol.online/api/x-auth/callback`.
- `X_OAUTH_SESSION_SECRET` — random 32-byte (64 hex characters) key used to encrypt participant OAuth tokens at rest.
- `SUPABASE_URL` — Supabase project URL (or `NEXT_PUBLIC_SUPABASE_URL` as a fallback).
- `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` — server-side key used to write participant records. Keep it out of all client-side code. New `sb_secret_*` keys are sent as the `apikey` header and are not treated as JWT Bearer tokens.
- `RATE_LIMIT_SECRET` — optional dedicated secret for HMAC-hashing rate-limit identifiers. If unset, the configured Supabase server key is used as the HMAC secret; set a separate random value in Preview and Production for key separation.

Optional:
- `TELEGRAM_CHAT_ID` — channel to check; defaults to `@vibecoinonsoll`.

Add the Telegram bot as an administrator of the channel and configure the bot's website domain with BotFather.

## Database setup

Apply the SQL migrations in `supabase/migrations/` to the linked Supabase project before accepting submissions. The participant table has row-level security enabled and grants table access only to `service_role`.

## Airdrop verification behavior

- The browser validates input formats and stores unfinished task progress in local storage.
- Telegram login signatures and channel membership are checked server-side.
- Follow, like, and repost tasks require participant X OAuth 2.0 authorization and are checked server-side against the X API. The browser cannot mark these tasks complete itself.
- OAuth uses PKCE, short-lived state, an HttpOnly/Secure/SameSite session cookie, encrypted token storage, and refresh-token rotation. Disconnect removes the server-side OAuth session.
- The submitted X post is checked server-side for a direct `replied_to` reference to the official Vibez launch post (`2125564862365364671`); the username in the submitted URL must match the post author.
- Submission independently rechecks the participant's X follow, like, and repost status and the X reply link on the server. It ignores client-supplied task-completion flags.
- Submission requires consent, a valid Telegram login and current channel membership, a connected X account with all required actions verified, a valid email, and a valid Solana address.
- Participant records are written to `public.airdrop_entries` by the server. Duplicate wallet addresses are upserted.

## Project settings

- **Contract address:** set `CONTRACT_ADDRESS` in the first inline script in `index.html` when the token contract is live.
- **Airdrop tasks:** edit the `TASKS` array in `airdrop.js`.

## Disclaimer

$VIBEZ is a meme coin with no intrinsic value or expectation of financial return. Cryptocurrency trading carries substantial risk of loss and is not suitable for everyone. Always DYOR.

## Legal pages

- Terms of Service: https://www.vibecoinonsol.online/terms
- Privacy Policy: https://www.vibecoinonsol.online/privacy-policy

These public-facing legal notices describe the current website and airdrop flow. Review and update them whenever data collection, campaign rules, providers, or verification behavior changes. They are general website notices, not a substitute for jurisdiction-specific legal advice.
