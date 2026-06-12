# Survey Live Tracker

This version includes:
- Excel/CSV upload for survey links
- Dashboard list of all links
- Manual and automatic backstage link checking
- Link statuses: Live, Broken, Unknown/Blocked, Not Checked
- Last checked timestamp
- Payment hold tracking for survey submissions
- CSV export

## Best way to run it

Install Node.js, then open a terminal inside this folder and run:

```bash
npm install
npm start
```

Then open:

```text
http://localhost:3000
```

## Why server mode matters

Real link checking needs the included Node server. If you open `index.html` directly, many survey websites will block browser-based checks because of CORS/security rules. Server mode checks the links backstage and gives a more reliable status.

## Link status meaning

- **Live**: the link opened or redirected normally.
- **Broken**: the link returned an error such as 404/500 or DNS failure.
- **Unknown**: the website blocked the checker, required login, rate-limited the request, or did not give a clear response.

## Recommended upload columns

`Survey Link, Worker, Participant, Submitted Date, Notes`
