# The Case of the Missing Envelope: A Gatsby Scandal

A 1920s mystery party app. Every guest is a detective: they join from their phones, study three rounds
of clues (exhibits) that the host releases during the evening, answer the two big questions (whodunnit?
and what was the motive?) on the Answers page. The fastest detective with both answers right wins the
bounty. Everything updates on every screen without refreshing.

## Run it

```
npm install
npm start
```

The console prints the address guests open (phones must be on the same Wi-Fi) and the
**host's PIN** for `/admin.html`. Choose your own PIN with `ADMIN_PIN`
(PowerShell: `$env:ADMIN_PIN='1922'; npm start`); change the port with `PORT`.
If Windows Firewall asks, allow Node on private networks.

## On Netlify (a website anyone can open)

`netlify.toml` sets it up: the pages in `public/` are static files and `/api/*` and `/uploads/*` go to one
function (`netlify/functions/api.mjs`) running the same game (`core.js`). Party data and uploads are kept in
Netlify Blobs, so there is no database to set up.

1. In Netlify, Project configuration > Environment variables: add `ADMIN_PIN` (the host's PIN). That is the only setting.
2. Deploy (every push to `main` deploys).
3. Copy this computer's party up (exhibits, questions, photos; guests are left behind unless `--keep-guests`):
   `$env:ADMIN_PIN='<pin>'; node tools/push_to_site.js https://<site>.netlify.app`

Limits there: an upload from the host's desk is at most 4 MB (photos are shrunk in the browser
first). `push_to_site.js` has no size limit: it sends big files in 2 MB pieces, and the site keeps and serves
them in pieces, so a phone playing a video only reads the part it is showing. Phones check for news every
3 seconds instead of holding a live connection; the CDN answers most of those checks.

Made for 40+ guests at once: there is no limit per Wi-Fi, and when many guests save at the same moment
(everyone joining, or submitting answers at the bell), each save is retried on the newest data until it
goes through, so nothing is lost.

## On Vercel (the same site, another host)

`vercel.json` sets it up: the pages in `public/` are static files and `/api/*` and `/uploads/*` go to one
function (`api/index.mjs`) running the same game. The party is kept in Upstash Redis and photos and videos
in Vercel Blob; phones load pictures and video straight from Blob's CDN.

1. On vercel.com: Add New > Project, import this GitHub repository (leave the framework as "Other").
2. In the project, Storage: create an **Upstash for Redis** database and a **Blob** store (public), and
   connect both to the project. Their settings are added for you.
3. Settings > Environment Variables: add `ADMIN_PIN` (the host's PIN). Then redeploy, so the stores and
   the PIN are picked up.
4. Copy this computer's party up: `$env:ADMIN_PIN='<pin>'; node tools/push_to_site.js https://<project>.vercel.app`

Limits there: an upload from the host's desk is at most 4 MB (Vercel takes at most 4.5 MB per request;
photos are shrunk in the browser first). `push_to_site.js` sends big files in 2 MB pieces and the site
puts them back together into one file. Same 40+ guests design as on Netlify. Every push to `main` deploys
both sites.

## Guests (`/`)

- **Case**: a "Hello, Detective" welcome, the case summary and rules, and the three rounds. Sealed rounds show a lock, or a countdown
  if the host set a timer.
- **Round page**: the round's exhibit tiles (five in Rounds I and III, six in Round II). Tap one and it opens to show its text, image or video; arrows
  move between exhibits, and examined tiles get a stamp. "Submit Your Answers" leads to the Answers page.
- **Answers**: the two big questions first (60 and 80 points), then the bonus questions of the open rounds, under
  headings without round numbers ("Bonus Questions", or the round's own heading, e.g. "The Final Guess"). Answers can be
  changed as often as guests like; each is time-stamped when it changes. The main questions stay open until
  the host closes the last round (closing the case); other questions close with their round. Guests are
  never told whether they are right.
- **Photos**: "The Usual Suspects", a photo wall guests can only look at; the host fills it (upload and caption them on
  the host's desk). Guests never upload anything: joining and answering are all a phone sends.

## The host (`/admin.html`)

The host's desk does three things, and edits or deletes nothing:

- **Wire Service**: send an announcement to every phone; the ones already sent are listed below it.
- **The Rounds**: release a round, or re-seal it to hide it again (guests' answers are kept).
- **Photos**: add photos to the Photos tab, with an optional caption. Every photo is turned into a JPEG of at
  most 1800 px and 3 MB in the browser first, so big phone pictures and screenshots go through; an iPhone
  HEIC photo works where the browser can open it (Safari), and anywhere else the page asks for a JPEG.

Exhibits, questions, the case file and guests are set in `seed.js` and through the host API (`/api/admin/...`,
PIN in the `x-admin-pin` header); there are no answer timers, closing of answers or answer rulings on the desk.

## Questions and scoring

Four styles: written answers (case, spacing and punctuation ignored; one typo forgiven on answers of five or
more letters), multiple choice, **pick several** (points per right pick, and a set number taken off per wrong
pick, so the score can go below zero: Bonus Question 1 is +5 / −5) and **a motive for each pick** (follows a
pick-several question; accepted answers are lines like `Uncle: money / inheritance`, points per right motive).
"Points for any answer" gives a question's points to any answer at all (Bonus Question 2: 10). The two main
questions (whodunnit, motive: 60 and 80 points) are settled at the reveal; the side bet in Round III ("Make the
final guess": Boy or Girl, 20 points) is settled when the envelope is opened.

## Content

The starter case lives in `seed.js`. It is
copied into `data/state.json` on first start; after that, edit everything from the host's desk.
To start over, stop the server and delete `data/state.json`. Uploaded images, videos and photos are
in `data/uploads/`. Party data from the first version of the app is backed up automatically as
`data/state-v1-backup-*.json` the first time this version starts.

The exhibits start blank for you to fill in from the host's desk, except the pictures from the `images/` folder
(Round I Exhibits A to E, Round II Exhibits A to F, Round III Exhibits A, C, D and E), which are copied into `data/uploads/` when the state is first created. The `images/` folder
is not committed, since the repo is public. The starter questions are the two main questions in Round I (who has the envelope, and their motive), the two bonus questions in Round II (who's who, and their game) and the side bet (Boy or Girl?) in Round III.
