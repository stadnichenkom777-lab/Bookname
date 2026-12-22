# CBZ Reader

Built with [Snapp AI](https://snappai.co). This README documents how to run, configure,
and continue the project outside Snapp.

## Stack
- React Native + Expo
- TypeScript

## Run locally
```bash
npm install
npx expo start
```

## Project structure
- `App.js` / `src/` — app source
- `assets/` — images and fonts

## Environment & secrets
This project never hardcodes real API keys. Values are injected at build time
(see `lib/keys.ts`). To run it yourself, copy `.env.example` to `.env.local` and
fill in your own values. See `INTEGRATIONS.md` for what each service is for.

## Where things stand
See `PRODUCTION-CHECKLIST.md` for what is live, what is demo-only, and what needs
setup before this is production-ready.

## Continuing development
A developer can take this repo, run it locally as above, and continue building.
Features that depend on external services (database, payments, etc.) require the
matching keys from `.env.example` — until then those parts run in demo mode.
