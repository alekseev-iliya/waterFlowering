# WaterFlowering sync preview

This is a separate, test-only Worker. The original site and the backup-only preview are unchanged. Use sample plants until you've tested on both devices.

- D1 holds the shared list. The browser keeps a saved snapshot and a durable queue. Changes made offline sync when the app is open and reconnected; unsynced changes are lost if site data is cleared.
- Open Cloud sync and enter the same household key in both browsers. It's retained for the tab session, not in the database or the local copy. Private API requests fail closed if the Worker has no key or database.
- Import accepts the original v1 JSON backup and adds missing IDs without replacing existing plants. Download is still available.
- An older queued watering can never overwrite a later watering date. Simultaneous interval edits use server arrival order. Replayed changes are deduplicated.

## Test

```sh
node --test test/sync.test.mjs
```

These tests use Node's SQLite with a D1-compatible adapter, not production Cloudflare.

## Deploy

Use the free Workers plan. Run these from this directory:

1. Run `npx wrangler d1 create waterflowering-sync-preview` and replace the placeholder database ID in `wrangler.jsonc` with the returned ID. Do not bind a production database.
2. Run `npx wrangler d1 migrations apply waterflowering-sync-preview --remote`.
3. Configure a random household key of at least 24 characters as the `HOUSEHOLD_KEY` Worker secret, e.g. `npx wrangler secret put HOUSEHOLD_KEY`. Never commit the key. Run `npx wrangler deploy`. Unauthenticated requests and environments missing the key or D1 binding cannot read or write plant data.
4. Sign in with the same test key in two separate browser profiles. Add a test plant, verify it in the second profile, then mark it watered while offline and verify it after reconnecting.
