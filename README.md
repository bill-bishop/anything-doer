# anything-doer

LLM-powered one-off scripts to fulfill arbitrary user requests

A tiny CLI that loops:

1) Show last run output (if any)
2) Build + show the *exact* next model input (request + optional notes + numbered past runs)
3) Let the user edit/append/reset **while seeing that next input update**
4) Generate a one-off Node.js module (string) that exports `main(args)`
5) Write it to `.oneoff-runs/<timestamp>__step####.js`
6) Dynamically import it, run `main()`, normalize `{attemptDescription, success, done, relevantOutput}`
7) Append the result to history, repeat

## Requirements
- Node.js 18+

## Run
```bash
npm install
npm start
```

Scripts are written to `./.oneoff-runs/`.

