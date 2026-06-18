# Sweetleaves · Paid Media Command

A self-contained client dashboard that populates from your accumulating weekly report
(GA4 + Google Ads + Dutchie). Built to deploy on Netlify.

## What's in here

```
sweetleaves/
├── index.html                 the dashboard (4 tabs, all charts, no build needed to view)
├── data/
│   ├── sweetleaves_raw.csv     the weekly report exported as CSV  ← you replace this
│   └── sweetleaves.json        parsed data the dashboard reads    ← auto-generated
├── build/
│   └── parse-report.mjs        converts the raw CSV into the JSON
├── netlify.toml                deploy config
└── README.md
```

The dashboard reads `data/sweetleaves.json`. Everything else exists to keep that file
in sync with your spreadsheet.

## Weekly update (about 60 seconds)

1. In the Google Sheet, **File → Download → CSV** (the weekly report tab).
2. Drop it into `data/` and rename it `sweetleaves_raw.csv` (overwrite the old one).
3. Run:

   ```bash
   node build/parse-report.mjs
   ```

   You'll see something like `weeks: 12 (through W24 Jun 15 - 21)`.
4. Redeploy (see below). New weeks appear automatically — no code changes.

If you connect the folder to a Git repo, Netlify runs step 3 for you on every push,
so you only do steps 1, 2, and `git push`.

## Deploying to Netlify

**Easiest — drag and drop:** go to app.netlify.com, drag the whole `sweetleaves`
folder onto the deploy zone. (Run the parser first so the JSON is current.)

**Git-connected (recommended for recurring updates):** push this folder to GitHub,
then "Add new site → Import from Git" in Netlify. The included `netlify.toml`
handles the build.

## Notes

- **Revenue** currently uses GA4 Purchase Revenue. The report's only Dutchie line is
  conversion count. When you have a Dutchie revenue export, add a `Dutchie | Revenue`
  row to the report (or a second CSV) and it flows straight through — the parser keys
  off the source + metric name, so no code change is needed to surface it.
- The dashboard auto-trims future/empty weeks, so it always ends on the last week
  that has data.
- It's a single static `index.html` using Chart.js from CDN. No framework, no install.

## Reusing this for other clients

Copy the `sweetleaves` folder, swap in the new client's CSV, update the client name
in `index.html` (the `<title>`, the logo letter, and the `client` field set in
`build/parse-report.mjs`), then re-run the parser. Same structure, new dashboard.
