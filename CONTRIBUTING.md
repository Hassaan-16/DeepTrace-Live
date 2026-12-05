# Contributing

`main` and `production` accept pull requests only. Do not push commits straight to either branch.

## Lineage

1. `production` is created from `main` and stays up to date by promotion pull requests that merge `main` into `production`.
2. Cut every feature branch from the current `production` tip: `feature/<short-slug>`.
3. Open a pull request from that feature branch into `main`.
4. After CI is green and the pull request is merged, open a promotion pull request from `main` into `production`.
5. The next feature branch starts from the updated `production`.

Vercel Production builds the `production` branch. A commit reaches the public site only after it has landed on `main` and then been promoted.

## Pull request description

Add a description in your own words. CI only checks that the description has some text. It does not require headings or a fixed layout. The template is a starting point, and empty heading lines alone do not count.

Title form: `feat: <what changed>`.

## Checks

Every push to `feature/**`, and every pull request into `main` or `production`, runs CI. Both protected branches require the latest commit to pass those checks and to be up to date with the base branch before merge.

Local check, once the app is in the repo:

```bash
npm ci
npx tsc --noEmit
npm run build
```
