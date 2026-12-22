# Integration Map — CBZ Reader

How this project connects to the outside world, and what a technical team must
wire up to take it to production.

## External services this build depends on
- None yet — the app currently runs on built-in/demo data.

## Setup still required
- **Сохранение данных между устройствами** — Connect Supabase in Settings → Environment, then ask again.

## Data
Important data currently lives in: **на этом телефоне**.

## Notes
- Secrets are injected at build time via `lib/keys.ts` — see `.env.example` for
  the variable names each integration needs.
- This map reflects the most recent change Snapp reported. Re-export after further
  changes to refresh it.
