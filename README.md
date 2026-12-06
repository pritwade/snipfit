# Snipfit

Free, unlimited resume match checks. Everything runs in the browser; nothing is uploaded.

## What the prototype does

1. **Job posting cleaner** (`src/lib/cleanJD.ts`): splits a pasted posting into sections and keeps only the parts about the job. It removes the company blurb, benefits, pay, equal-opportunity text, application steps and page text like "Easy Apply". Every removed part is listed and can be switched back on.
2. **Match checker** (`src/lib/match.ts`): compares the cleaned posting with a resume using a curated skills list (`src/lib/skills.ts`) plus words the posting repeats. Skills listed in the requirements count more. Shows the score, missing and matched keywords, years of experience asked for, and weak or repeated wording.

## Run it on your Mac

```bash
cd snipfit
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) and click **Try a sample**.

## Other commands

```bash
npm test        # run the cleaner and matcher tests
npm run build   # production build into dist/
```
