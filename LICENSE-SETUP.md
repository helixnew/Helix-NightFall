# NIGHTFALL Premium keys (v1.2.0)

The dashboard contacts the NIGHTFALL Cloudflare license service when a key is activated and periodically while running. Free mode is 20 clients. Premium is 100 clients and Follow Player. The server enforces the limit; changing browser UI values does not unlock Premium.

## User activation
1. Start NIGHTFALL normally.
2. Open the dashboard and sign in with the dashboard token.
3. Paste the key supplied by the owner into the Premium License field and activate it.
4. Keep internet access available so revocations and expiry can be checked. A previously verified key has a short five-minute network-outage grace period.

The key is stored locally in `.nightfall-license.json` with restricted file permissions. Do not share that file or your key. To remove a key, stop the app and delete `.nightfall-license.json`.

## Owner security
The public app contains only the public license API URL. Never put `OWNER_API_SECRET`, owner scripts, Cloudflare credentials, or private keys in this public repository. Issue and revoke keys only from the separate private owner package. Rotate any owner secret that was ever pasted into chat or committed to Git.
