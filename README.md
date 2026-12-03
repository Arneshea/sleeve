# Sleeve

A local-first listening-room prototype inspired by the original record-shelf sketch.

## Run

Requires Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

`npm run build` produces a static production build in `dist`.

## Phase 1

- React pixel-art room with CSS/SVG scenery, dense dungeon-blue bricks, a mahogany cabinet, patterned rug, two paintings, and a standing lamp. Day mode uses warm sandstone colors.
- Cursor-reactive blue fire uses a 48×48 canvas at roughly 12 fps, pauses in hidden tabs, and becomes still with reduced motion. No WebGL renderer is loaded.
- Lighting reveals from the pull switch, with an immediate fallback for reduced motion or browsers without view transitions.
- Six fictional demo records with original procedural cover artwork.
- Collection drawers, favorites, shuffle, repeat, seeking, volume, day/night switch.
- Demo transport is silent and explicitly labeled. Choose **Bring your own music** for actual local audio playback. Files stay in the browser and are not uploaded.
- Responsive layout, keyboard controls and reduced-motion support.
- Spotify connection uses Authorization Code with PKCE; see setup below.

Demo favorites, volume, and lighting preferences persist in localStorage. Collections and live playback data remain in memory. Visual assets are bundled locally and fonts use system monospace faces. All application libraries and visual assets used here are free. The footer links to a privacy and controls page.

## Phase 2: Spotify setup

1. Open https://developer.spotify.com/dashboard and create a developer app. Choose Web API and Web Playback SDK where offered. Account/app creation must be completed by the owner, including any terms.
2. Register exactly `http://127.0.0.1:5173/callback` as a redirect URI. Use `127.0.0.1`, not `localhost`, and keep the dev server on port 5173. If using a different port, register the exact URI displayed by the app.
3. Add your Spotify account to the app's permitted users in User Management when required. Premium alone does not remove development-mode restrictions.
4. Click **Connect Spotify**, enter the public **Client ID**, and continue to Spotify to grant permissions. Never enter a Client Secret. Optionally set `VITE_SPOTIFY_CLIENT_ID` in `.env.local` and restart Vite.
5. Select a playlist to start playback in the browser. The account must have Premium and the browser must support protected media. Use Chrome or Edge if the embedded preview does not support Spotify playback.

The Spotify room loads six playlists per page, uses actual cover artwork and track metadata, and supports play/pause, previous/next, seek, volume, player reconnect, library refresh, and disconnect. Track controls honor SDK playback restrictions. Local-file/demo mode is separate; disconnect returns to it. Spotify artwork is displayed intact and linked to Spotify; Spotify-mode vinyl is static, without audio analysis or synchronized effects.

Access and refresh tokens are held in this tab's sessionStorage and cleared on disconnect. The public Client ID stays in localStorage for reuse. OAuth validates random state and a ten-minute expiration, removes callback parameters, and uses S256 PKCE without a secret. API calls refresh once after a 401 and honor Retry-After after rate limits. No backend or paid service is used. Browser storage is accessible to same-origin JavaScript; do not introduce untrusted scripts. Disconnect clears local access; revoke the app at Spotify's account Apps page to remove the grant itself.

Run `node --test tests/spotify-api.test.js` for mocked OAuth, refresh, disconnect-race and rate-limit checks. Live sign-in, playlist access, and streaming still require the owner's app and account; mocked tests do not validate Spotify account eligibility or browser DRM.

## Next phases

1. Owner setup, sign-in, playlist access, and streaming have been tested, with playback confirmed by the owner. Recheck the production browser after deployment; embedded preview SDK loading can fail independently.
2. Expand library browsing and review attribution and current Spotify policies before public distribution.
3. The local pixel room, saved preferences, reduced-motion behavior, and responsive layout are implemented. Real-device performance and a full accessibility audit remain release checks.
4. Resolve Spotify public-access eligibility before promising a public launch. Premium does not remove the development-mode user limit.

No paid service or hosting is configured.
