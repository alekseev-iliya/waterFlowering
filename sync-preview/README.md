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

## Telegram reminders (optional)

1. Create a dedicated bot in [@BotFather](https://t.me/BotFather) with `/newbot`. Each intended recipient must open it and press Start in a private chat. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_IDS` as Worker secrets. The latter is a comma-separated list of the verified positive private chat IDs. Leave one or both secrets unset to disable sending.
2. Apply D1 migration 0002 to the same database used by sync. It adds only a per-day delivery ledger; it does not edit plants.
3. Deploy the Worker and enable Cron `0 10 * * *` (13:00 Moscow). Use the Wrangler config for CLI deployments; when deploying the generated `dashboard-worker.mjs` through the dashboard, add the same Cron Trigger there manually.
4. Only synced, active plants whose last watering date plus interval equals the Moscow date are included. Empty days send nothing. A watering synced before 13:00 advances that plant's next date, so it will not be in the reminder. The bot does not send overdue or catch-up messages.

The worker makes no bot API calls when credentials are absent. An ambiguous Telegram response is not retried on the same day to avoid sending duplicate reminders.
