# DeepTrace Live

Recorded analyst walkthrough of one finished case. The public site plays sample video, a Gulf oil picture, stored tracks and slicks, and one drift run. Opening the site does not start a model server or a GPU.

The research project stays separate. This repository does not contain training weights or the FastAPI service.

## Branches

```text
production -- create feature/* from here
feature/*  -- pull request, CI required --> main
main       -- promotion pull request, CI required --> production
production -- Vercel Production
```

- `main` is the protected integration branch. The only way in is a pull request whose latest commit has passed CI.
- `production` is created from `main` and is updated only by a promotion pull request. The live site is this branch.
- Feature branches are named `feature/<short-slug>`, one small change each, and are opened against `main` with the pull request template.

The first commit that added these rules landed on `main` before protection was turned on. After that, direct pushes to `main` and `production` are rejected.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Local app

The Next.js app arrives in `feature/import-next-app`. After that branch is promoted:

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Leave `NEXT_PUBLIC_API_URL` unset. Drift, debris, and oil in this deployment are the prepared case, not a live inference call.

## Case window

The prepared drift run is forward 7 days from `2026-03-18T06:40:00Z`. Gulf oil and debris sightings in the case sit on 18 Mar 2026. The catalogue coverage text stays `2024-01-01` through `2026-10-01`.
