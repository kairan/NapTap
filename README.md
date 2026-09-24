# NapTap

NapTap is a baby sleep and feeding tracker for one child. Start and end sleep with one tap, log a breastfeed, bottle, or solid meal, and fix or remove anything in the log. Parents use it on a phone, often at night. There is no account and no cloud sync. The log stays in this browser’s local storage, so a refresh keeps it.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:43123](http://localhost:43123). The dev server listens on `0.0.0.0:43123`.

## What’s stored

Logs live in `localStorage` under the key `naptap.v1` on this origin. Clearing site data removes the history. A missing or unreadable save starts from an empty log instead of crashing.

## Scripts

- `npm run dev` — development server on port 43123
- `npm run lint` — ESLint
- `npm run build` — production build
