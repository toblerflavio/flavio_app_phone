# Flavio App for the phone

The phone side of my private app: a small web app with a page for the day (habits, goals, food, sport
and short notes), the shopping lists, the bucket list and a search through my collections. This repo holds **code only**, plus public lists of
zoos and roller coasters. Without my Google account and my key, the page is an empty app.

## How it works

- Everything is kept on the phone first, so it opens and works without reception.
- It exchanges data with the PC app through two encrypted files per area in Google Drive: the PC
  writes `<area>_pc.json` (what to show), the phone writes `<area>_phone.json` (what was changed).
  The PC confirms changes, then the phone drops them.
- Photos (of meals and of new things in the collections) go one way, to the PC: made smaller here, kept in the phone's database until there
  is reception, then sent as one encrypted file each (`photo_<id>.bin`). Once the PC has a photo,
  the file and the copy on the phone are deleted.
- It may only see files it created itself (`drive.file`), nothing else in the Drive.
- The files are encrypted (AES-GCM) with a key that is made on the PC and typed in here once.
- No foreign code: only this app's own script runs, and it only talks to Google Drive (see the
  Content-Security-Policy in `index.html`).

## Setup

1. Google Cloud Console: a project with the Google Drive API and an OAuth client of type "Web
   application". Authorized redirect URI: the address of the page, with the `/` at the end.
2. Put the client ID (not a secret) into `src/core/config.ts`.
3. GitHub: Settings > Pages > Source: "GitHub Actions". Each push to `main` publishes the page.
4. PC app: Data tab > Phone app > Turn on. Type the key on the phone and log in.

## Development

```bash
npm install
npm run dev
npm test && npm run build
```

`src/core` is shared by all areas (store, encryption, login, Drive, exchange). `src/shopping` is the
shopping page, `src/today` the page for the day, which shows two areas (`yearplan` and `exercise`). The
PC sends a month ahead, so `src/today/logic.ts` works out each day even when the PC stays off.
`src/bucket` is the bucket list: goals to search, add, change and mark as reached, and the entries of
lists and collections to tick or add. `src/collections` is the search through what I have and want, the
wishes, and what is missing in the living dex.

The back gesture leads to the first tab and then out of the app (`src/core/tab.ts`).

`public/lists` holds the zoos and roller coasters to pick from: © OpenStreetMap contributors, under the
[ODbL](https://opendatacommons.org/licenses/odbl/). `node tools/places.mjs <path>` makes them anew from
the PC app's lists and puts the new file names into `index.html`.

A new area is an `Area` with its state and change types, listed in `src/areas.ts`, a page (`TABS` in
`src/App.tsx`), and the matching `phone` part of the module in the PC app.
