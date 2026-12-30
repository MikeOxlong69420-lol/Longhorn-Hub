# Dad's Texas Football Hub

Standalone static site for Texas Longhorns football, men's basketball, and baseball: a large-type night-game home dashboard, a 3D Gameday at Texas experience, news, injuries, the 2000–2026 football archive, classic games, a Top Plays TV queue, recruiting and portal headlines, 2026–2028 depth charts, the bowl and CFP TV schedule, Pro Horns, historical award winners, 2026–27 basketball, and 2027 baseball.

Live site: [https://mikeoxlong69420-lol.github.io/Longhorn-Hub/](https://mikeoxlong69420-lol.github.io/Longhorn-Hub/)

## Local development

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

Refresh live headlines, injuries, recruiting, and the current Texas schedule:

```bash
npm run refresh
```

## Data

- Historical seasons (2000–2025), classic games, depth charts, 2027 commits, TV schedule, CFP bracket, Pro Horns, and award winners live in `src/data/`.
- Daily-changing headlines, injuries, recruiting/portal items, the 2026 football schedule/record, next game, basketball/baseball records and schedules, and `lastUpdated` live in `public/data/live-data.json`.
- `scripts/refresh-data.mjs` pulls ESPN's public college football and men's basketball APIs (Texas team ID `251`), the college baseball API (Texas team ID `126`), NCAA NET rankings, and Google News RSS. It uses no AI services. If a source fails, the script keeps the previous values for that section.

## GitHub Pages

This repo deploys with GitHub Actions:

- `.github/workflows/deploy.yml` builds and publishes on pushes to `main` and on manual dispatch.
- `.github/workflows/daily-refresh.yml` runs every day at 23:00 UTC, refreshes `live-data.json`, commits any changes, and redeploys Pages in the same workflow. Commits made with `GITHUB_TOKEN` do not trigger the separate deploy workflow, so the refresh job calls the reusable Pages deploy itself.

One-time repo setting after this lands on `main`:

1. Open **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.

The deploy workflow also asks `actions/configure-pages` to enable Pages automatically. If the first deploy fails, confirm that setting and re-run the workflow.
