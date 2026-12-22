# Security

What is protected, how, and what is not done yet.

## What is protected

- **Sign-in lasts 24 hours.** Counted from signing in, however much the site is used; then the person signs in again. Change it with `SESSION_HOURS`. The cookie is `httpOnly`, `SameSite=Lax`, and `Secure` when the request came over HTTPS (see the proxy section).
- **Sessions are stored hashed.** The browser holds a random token; the database holds only its SHA-256. A copy of the database holds no usable sessions. Expired sessions are deleted at start and every hour.
- **Nothing without signing in.** Every `/api` route needs a session except `GET /api/health`, `GET /api/accounts` and `POST`/`DELETE /api/session`. Uploaded models, plate files and pictures, thumbnails, G-code and camera streams are all under `/api`. Only the built site (JS, CSS, `index.html`) is public. Admin routes answer 404 to members. A test walks every route without a session and expects 401.
- **Rate limits** (in memory, one instance): sign-in 10/min per address; uploads 30/min per person; other writes 120/min per person; reads 600/min per address; 4 open camera streams per person. Over the limit: `429` with `Retry-After`. Override with `RATE_SIGN_IN_PER_MIN`, `RATE_UPLOAD_PER_MIN`, `RATE_WRITE_PER_MIN`, `RATE_READ_PER_MIN`, `RATE_CAMERAS_PER_USER`.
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

## Not done yet

- **Passwords.** Sign-in is still "pick an account from the list". Anyone who can reach the site can be anyone. Keep it on a trusted network until a login page is added; the code is arranged so that only the sign-in route (`routes/session.ts`) needs to change.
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
| `RATE_*` | see above | Rate limits |
