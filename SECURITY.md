# Security

What is protected, how, and what is not done yet.

## What is protected

- **Sign-in lasts 24 hours.** Counted from signing in, however much the site is used; then the person signs in again. Change it with `SESSION_HOURS`. The cookie is `httpOnly`, `SameSite=Lax`, and `Secure` when the request came over HTTPS (see the proxy section).
- **Sessions are stored hashed.** The browser holds a random token; the database holds only its SHA-256. A copy of the database holds no usable sessions. Expired sessions are deleted at start and every hour.
- **Nothing without signing in.** Every `/api` route needs a session except `GET /api/health`, `GET /api/session/mode` and the sign-in routes (`GET /api/accounts` and `POST`/`DELETE /api/session` for the test sign-in; `POST /api/session/password`, `/code`, `/forgot`, `/reset` and `DELETE /api/session` with Zitadel). Uploaded models, plate files and pictures, thumbnails, G-code and camera streams are all under `/api`. Only the built site (JS, CSS, `index.html`) is public. Admin routes answer 404 to members. A test walks every route without a session and expects 401.
- **Rate limits** (in memory, one instance): sign-in 10/min per address (every sign-in step counts); uploads 30/min per person; other writes 120/min per person; reads 600/min per address; 4 open camera streams per person. Over the limit: `429` with `Retry-After`. Override with `RATE_SIGN_IN_PER_MIN`, `RATE_UPLOAD_PER_MIN`, `RATE_WRITE_PER_MIN`, `RATE_READ_PER_MIN`, `RATE_CAMERAS_PER_USER`.
- **Printer secrets are encrypted in the database.** The Bambu access code, the PrusaLink/Moonraker key and the camera address (which may hold a login) are sealed with AES-256-GCM as `enc:v1:<keyId>:<base64>`. Only the server code that talks to printers sees them in plain. Screens get "is set" flags, and the camera address with its login hidden.
- **Headers and CSRF.** `Content-Security-Policy` (own origin only; the page's one inline script is allowed by hash), `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and HSTS on HTTPS requests. Every write to `/api` must come from the site's own address (Origin check). Error answers carry no stack traces; details go to the log.

## The encryption key

The key is **not** in the database and **not** in the data volume. It lives in the host's `.env` (or a file).

- **Make one:** `openssl rand -base64 32`
- **Give it to the app:** `APP_ENCRYPTION_KEY=<that value>` in `.env`, or `APP_ENCRYPTION_KEY_FILE=/run/secrets/pp_key` for a docker secret.
- **No key:** in production the app refuses to start and says so. In development (`NODE_ENV` not `production`) it makes a key in `~/.pretty-print/dev-encryption.key` (outside `DATA_DIR`) and warns loudly. Never reuse that key on a real server.
- **Back it up** somewhere safe, apart from the database backups. A backup of the database alone is then useless to a thief, and a thief of the key alone has nothing to open.
- **If it is lost:** the sealed values can not be opened. Nothing else is lost. The affected printers show as not set up, and an admin enters their access codes, keys and camera addresses again (Printers, then the printer's details).
- **Rotate:** make a new key. Set `APP_ENCRYPTION_KEY=<new>` and `APP_ENCRYPTION_KEYS_OLD=<oldKeyId>:<old key>` (comma-separated for several). On start every value is read with whichever key wrote it and sealed again with the new one; the log says how many. When it reports none left on the old key, remove `APP_ENCRYPTION_KEYS_OLD`. The key id is the 8 characters after `enc:v1:` in a stored value, and the start-up log line `[secrets] key <id>` names the current one.
- **Existing installs:** plain-text secrets are sealed automatically on the first start with a key. The step is safe to repeat.

## TLS is the proxy's job

The app speaks plain HTTP inside docker. HTTPS is ended by a reverse proxy in front of it. The proxy must:

- send `X-Forwarded-Proto` (`https`), `X-Forwarded-For` (the real client) and `X-Forwarded-Host` (the address people typed);
- be the only way in (do not publish the app's port to the network as well);
- allow long-lived responses and not buffer them: camera feeds (`multipart/x-mixed-replace`) and `/api/events` (server-sent events).

Then set `TRUST_PROXY=1` in `.env`. Only then are those headers believed: for the sign-in cookie's `Secure` flag, HSTS, the CSRF Origin check and rate limiting by client address. Without a proxy leave it `0`, or anyone could forge them. `COOKIE_SECURE=1` marks the cookie `Secure` always.

## Sign-in: Zitadel, or the test list

Which sign-in the site has comes from the settings alone:

- **No Zitadel settings:** the test sign-in, "pick an account from the list". Anyone who can reach the site can be anyone. Only for trying it out, on a trusted network.
- **All of `ZITADEL_URL`, `ZITADEL_TOKEN` (or `ZITADEL_TOKEN_FILE`), `ZITADEL_PROJECT_ID` and `APP_URL`:** email and password on our own sign-in page, checked by Zitadel. The account list (`GET /api/accounts`) and the pick route are not mounted at all, and the browser never downloads the picker.
- **Some but not all, or Zitadel refusing the token or not knowing the project:** the app does not start, and says why in its log. A typo never falls back to the open list.

How it works: the browser only talks to our routes (`/api/session/password`, `/code`, `/forgot`, `/reset`). The server calls Zitadel's Session API v2 with a service user's token to check the password and, for people who turned one on, their authenticator app's code. Then it ends Zitadel's session and issues our usual session cookie. Zitadel's lockout after wrong passwords applies. Unknown email and wrong password get the same answer. An account with a second step we cannot ask for (security key, SMS or email codes) is refused rather than let in on the password alone.

Who may sign in: everyone who can sign in to the Zitadel. People with the role `admin` in the Zitadel project are admins (`ZITADEL_ADMIN_ROLE` renames it); everyone else is a member. So who is in Zitadel decides who gets in: remove or deactivate someone there to keep them out. Name, email and role are copied from Zitadel at each sign-in. The first time, an existing account here with the same email is taken over, so people keep their prints. Removing someone in Zitadel stops new sign-ins; a sign-in already open lasts until `SESSION_HOURS` runs out.

Password reset emails link to `APP_URL/reset-password`. `APP_URL` is a setting, never taken from a request, so a forged `Host` cannot point the link elsewhere. Zitadel sends the email, so its SMTP must be set up.

Setting up:

1. A Zitadel. Use one you have, or start the bundled one: set `ZITADEL_MASTERKEY` (exactly 32 characters) in `.env`, then `docker compose --profile zitadel up -d`. It writes a sign-in service user's token to `/zitadel/login-client.pat` inside the app (set `ZITADEL_TOKEN_FILE=/zitadel/login-client.pat`).
2. A service user with the `IAM_LOGIN_CLIENT` role (sessions, users, grants), and its personal access token in `ZITADEL_TOKEN`. The bundled Zitadel makes one.
3. A project (its id in `ZITADEL_PROJECT_ID`) with the role `admin`, granted to the admins. No other role is needed.
4. `ZITADEL_URL` is where the app reaches Zitadel. If that is not Zitadel's public address (e.g. `http://zitadel:8080` inside Docker), set `ZITADEL_INSTANCE_HOST` to the public one (e.g. `192.168.7.17:8080`), or Zitadel will not know which instance is meant.
5. For "Sign in with Google": in Zitadel, an identity provider of the Google type (Settings, Identity Providers), and its id in `ZITADEL_GOOGLE_IDP_ID`. Our page starts the sign-in with Zitadel's IdP intents, Google sends the person back through Zitadel to `APP_URL/api/session/google/back`, and the server checks the intent with a new Zitadel session before signing in. Someone new is linked to the Zitadel user with the same email when Google says that email is verified, or, when their email's domain is in `ZITADEL_GOOGLE_DOMAINS` (e.g. `ashoka.edu.in`), a Zitadel user is made for them. Anyone else with a Google account is refused: since everyone in Zitadel is a member, making accounts for any Google address would let the whole world in. A way back this browser did not start (a link from someone else) is refused, so nobody can be signed in as someone else by a link.

## Not done yet

- **Sign in with Google** goes through Zitadel's Google identity provider (see below). Other providers are not on the sign-in page yet.
- **Disk encryption.** Uploaded files (the `models` and `appdata` volumes) and the Postgres volume are plain on disk. Encrypting them is the host's job (LUKS, an encrypted ZFS dataset, etc.).
- **Database password.** `POSTGRES_PASSWORD` still defaults to `change-me`, and the app warns at start while it is. Set a real one in `.env` (on an existing install, change it in Postgres too: the volume keeps the old one).

## Settings

| Variable | Default | |
|---|---|---|
| `APP_ENCRYPTION_KEY` / `APP_ENCRYPTION_KEY_FILE` | none | Required in production |
| `APP_ENCRYPTION_KEYS_OLD` | none | `keyId:key,...` for rotation |
| `TRUST_PROXY` | `0` | Believe the proxy's `X-Forwarded-*` headers |
| `COOKIE_SECURE` | `0` | Always mark the session cookie `Secure` |
| `SESSION_HOURS` | `24` | Sign-in lifetime |
| `ZITADEL_URL`, `ZITADEL_TOKEN` / `ZITADEL_TOKEN_FILE`, `ZITADEL_PROJECT_ID`, `APP_URL` | none | All set: Zitadel sign-in. None: test sign-in. |
| `ZITADEL_GOOGLE_IDP_ID` | none | The Google identity provider's id in Zitadel: adds "Sign in with Google" |
| `ZITADEL_INSTANCE_HOST` | none | Zitadel's public host, when `ZITADEL_URL` is an inside address |
| `ZITADEL_ADMIN_ROLE` | `admin` | The role key in the Zitadel project that makes someone an admin; everyone else is a member |
| `ZITADEL_GOOGLE_DOMAINS` | none | Comma-separated email domains whose people get a Zitadel user made the first time they sign in with Google |
| `RATE_*` | see above | Rate limits |
