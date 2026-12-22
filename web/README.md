# Owner app

The Next.js app that restaurant and motel owners use. [The main README](../README.md) says what it does and how to add
an owner.

```powershell
npm install
npm run dev -- --port 3100
```

It needs the backend on port 8000. If that runs elsewhere, set `BACKEND_URL` when you start or build this app: requests to
`/api` are passed on to it. **See a demo** on the front page works without a backend.

- `src/app/(app)`: one folder per screen. `src/app/(legal)`: privacy and terms.
- `src/lib/backend.ts` talks to the real backend, and `src/lib/api.ts` serves the demo's sample data. `src/hooks/use-data.ts`
  picks between them.
- `src/lib/live`: live calls, real or made up.
- `src/lib/brand.ts`: the product's name, and the company details for the legal pages.

Check with `npm run lint` and `npm run build`. `Dockerfile` is what the server builds.
