# Helix Premium licensing — owner guide

- Free: up to 20 paced test clients.
- Premium: up to 100 paced test clients and Follow a player.
- Minimum connection interval remains 4 seconds. Use only on servers you own or have explicit permission to test.
- Customers request a license from **@KL_Anonymous** on Telegram.

## Issue a premium token (owner only)

Keep the Ed25519 private key outside the public GitHub repository and outside customer downloads. The matching public key is embedded in `license.js`; the private key must match it.

```bash
node scripts/issue-license.js /secure/path/helix-owner-private.pem 365
```

The second argument is the validity period in days (1–3650). Every issued premium token grants 100 clients and Follow a player. The command prints one signed token. Copy that token and send it privately to the customer through Telegram. They paste it into Helix → Bot Fleet → Helix Premium → Premium license token → Activate premium.

Never send customers the private signing key. Never commit the private key, `.env`, `.helix-license.json`, or customer tokens.

## Security limits

Tokens use Ed25519 signatures: customers cannot create valid tokens or change the 100-client entitlement without the private key. However, this is offline licensing. A user who controls their own machine can patch local application code to bypass local checks. No client-side DRM can make a distributed open-source application uncrackable. For stronger enforcement, run activation and entitlement checks through a licensing API you control, and keep the signing key only on that server.
