# Self-hosted Jitsi Meet for WryxHub calls

WryxHub uses **Convex for call metadata, invitations, presence and Watch Party
sync**, and a **self-hosted Jitsi Meet deployment for audio/video media only**.
There is no anonymous/public fallback: if Jitsi is not configured, the call UI
shows "Call media is unavailable" and the Convex-backed roster/chat still work.

## 1. Deploy Jitsi Meet

Follow the official [self-hosting guide](https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-selfhosting/)
for a Debian/Ubuntu host. At minimum you need a public HTTPS domain (for
example `meet.your-domain.com`) with valid certificates and ports 443 (HTTPS/WSS)
and 10000/UDP (media) reachable by your users.

The browser loads `https://<JITSI_DOMAIN>/external_api.js`, so the domain must be
reachable from every client and must allow embedding from your app origin.

## 2. Enable JWT authentication on Jitsi

Convex mints a short-lived HS256 JWT for each participant. Configure Jitsi to
require that token:

`/etc/prosody/conf.avail/meet.your-domain.com.cfg.lua`

```lua
VirtualHost "meet.your-domain.com"
    authentication = "token"
    app_id = "wryxhub"
    jwt_secret = "<the same JITSI_JWT_SECRET you set in Convex>"
```

Then add a token-verified guest host used by the Jitsi web client:

```lua
Component "conference.meet.your-domain.com" "muc"
    storage = "memory"
    modules_enabled = { "muc_meeting_id", "muc_domain_mapper" }
    admins = { "focus@auth.meet.your-domain.com" }

VirtualHost "auth.meet.your-domain.com"
    authentication = "internal_plain"
```

Reload Prosody (`sudo systemctl reload prosody`) and confirm anonymous users can
no longer create a room. The JWT payload WryxHub signs contains `iss`, `aud`,
`sub`, `iat`, `nbf`, `exp`, `room`, and a `user` object with `name`, `email` and
moderator flags for the call host.

> Keep `JITSI_JWT_SECRET` secret. It is only stored in the Convex deployment,
> never in the React app, source control, or `.env.local`.

## 3. Set the Convex deployment variables

```bash
npx convex env set JITSI_DOMAIN meet.your-domain.com
npx convex env set JITSI_JWT_SECRET "$(openssl rand -hex 32)"
npx convex env set JITSI_APP_ID wryxhub     # optional; defaults to "wryxhub"
```

`JITSI_APP_ID` must match Jitsi's `app_id`. The JWT secret must match
`jwt_secret` byte-for-byte.

Changing these variables does not require a redeploy, but already-open calls
pick up the new token only on their next refresh (within ten minutes).

## 4. How the app uses it

- `convex/jitsi.ts#getRoomConfig` checks `calls.permissionFor` first. Only an
  invited or joined call participant can receive a token, and the token is
  scoped to that call's single Jitsi room with host/guest moderator claims.
- Tokens are valid for one hour. The call screen refreshes during the final ten
  minutes; because the Jitsi IFrame API has no documented in-place JWT update,
  a refreshed token remounts the meeting into the same room. Convex call state
  (roster, chat, Watch Party) is unaffected.
- `src/lib/calling/jitsi.ts` loads `external_api.js` from the configured domain
  and uses only documented Jitsi commands/events (`toggleShareScreen`,
  `toggleRaiseHand`, `audioMuteStatusChanged`, `screenSharingStatusChanged`,
  `errorOccurred`, etc.).
- Local demo mode (no `VITE_CONVEX_URL`) never calls Jitsi; it renders a clear
  "media unavailable" state so no fake call is presented as functional.

## 5. Verify

1. Sign in as two workspace users in two browsers.
2. Start a direct call from Inbox; the recipient gets a ringing card.
3. Accept on the recipient side; both stages show connected Jitsi video.
4. Toggle mic/camera/screen share and raise hand on both sides.
5. Start a Watch Party as the host and confirm guests follow play/pause/seek.
6. Force a token refresh (wait or rotate the secret) and confirm the call
   rejoins the same room without losing Convex chat/roster state.
7. Decline a call and confirm the caller sees the missed-call state.

Typecheck and build do **not** verify media; step 5-7 must be done against a real
Jitsi deployment and two browsers.
