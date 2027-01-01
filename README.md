# Security Check-In

Visitor and contractor sign-in for sites with more than one entrance. There is no server and no database: every desk shares one folder.

It started as an attempt to replace a paper log at a site with two entrances, where neither a server nor a database was on offer.

## How it stays correct without a database

- **Each desk only adds lines to a file of its own.** Nothing is ever rewritten, so two desks can't overwrite each other.
- **A sign-out is another line.** Who's inside is worked out by reading every desk's file, so someone can arrive at one gate and leave by another.
- **Every line is saved on the desk's own computer first.** If the shared folder is out of reach, the desk keeps working and sends what it held when the folder is back.
- **Repeats and half-written lines are harmless.** Every line has its own ID and is ignored if it was already read or was cut off.

The files are plain CSV, one per desk per month. Opening one in Excel can lock it; the desk holds new lines until it's closed.

## Use it

[Download the latest version for Windows](https://github.com/jcgarcii/Self-Contained-Electron-App/releases/latest), or [try two desks in your browser](https://labs.ordina-software.com/check-in/).

Unzip the app on each computer and open it. Name the site and the desk, and choose the shared folder. Every person who uses a desk needs permission to write to that folder.

The folder holds names and phone numbers. Limit who can open it, and delete old months when you no longer need them.

## Develop

```sh
npm install
npm start        # the desktop app
npm test         # includes two desks writing at the same time
npm run build    # a Windows zip in dist/
```

`ui/demo.html` runs two desks in a browser with a pretend folder. Serve the repository root to open it.

| | |
|---|---|
| `lib/log.js` | the log format, and working out who's inside |
| `lib/store.js` | the shared folder, and what to do when it's gone |
| `ui/desk.js` | the check-in desk |
| `index.js` | the desktop window and settings |

The typeface is Bricolage Grotesque, under the SIL Open Font License in `ui/fonts/LICENSE`.
