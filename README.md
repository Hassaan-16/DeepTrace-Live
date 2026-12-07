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

Branch protection is not turned on yet. Keep using pull requests. Direct pushes to `main` and `production` still work until protection is added later.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Local app

```bash
npm ci
npm run dev
```

or run with start.bat (create and run the .bat file)

Open http://localhost:3000. Do not set `NEXT_PUBLIC_API_URL`.

## Vercel Hobby

Import `Hassaan-16/DeepTrace-Live` at https://vercel.com/new. Use the Hobby plan.

- Production branch: `production`
- Leave environment variables empty. Do not set `NEXT_PUBLIC_API_URL`.
- Pull requests into `main` and `production` get preview deployments.
- The public URL updates when a promotion pull request from `main` into `production` is merged.

After the project exists, put the production URL here.

## Merge order

Merge each feature into `main`, then merge `main` into `production`, before opening the next feature. The branches are stacked in this order:

1. `feature/import-next-app`
2. `feature/sample-media`
3. `feature/freeze-catalog`
4. `feature/debris-playback`
5. `feature/oil-scene`
6. `feature/drift-window`
7. `feature/remove-live-entry`
8. `feature/scripted-jobs`
9. `feature/honest-copy`
10. `feature/vercel-production`

## Case window

The prepared drift run is forward 7 days from `2026-03-18T06:40:00Z`. Gulf oil and debris sightings in the case sit on 18 Mar 2026. The catalogue coverage text stays `2024-01-01` through `2026-10-01`.
