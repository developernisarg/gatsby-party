# The Case of the Missing Envelope: A Gatsby Scandal

A 1920s mystery party app. Every guest is a detective: they join from their phones, study three rounds
of clues (exhibits) that the host releases during the evening, answer the two big questions (whodunnit?
and what was the motive?) on the Answers page, and watch a live leaderboard. The fastest detective with
both answers right wins the bounty. Everything updates on every screen without refreshing.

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

Limits there: an upload from the host's desk or a phone is at most 4 MB (photos are shrunk in the browser
first). `push_to_site.js` has no size limit: it sends big files in 2 MB pieces, and the site keeps and serves
them in pieces, so a phone playing a video only reads the part it is showing. Phones check for news every
3 seconds instead of holding a live connection; the CDN answers most of those checks.

Made for 40+ guests at once: there is no limit per Wi-Fi, and when many guests save at the same moment
(everyone joining, or submitting answers at the bell), each save is retried on the newest data until it
goes through, so nothing is lost.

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
- **Standings**: live leaderboard, shown once Round II opens (configurable). Highest total score first; a tie
  goes to the earliest correct final submission (the latest timestamp among the detective's correct answers).
- **Photos**: "The Usual Suspects", a photo wall that only the host fills (upload and caption them on the host's desk).

## The host (`/admin.html`)

- **Release** each round by hand, or **set a timer** so it opens by itself.
- **Close answers** on a round to make its answers final (closing the last round closes the case); **re-seal** a round to hide it again.
- **Edit every exhibit**: label, title, text, and upload an image or video (MP4 is safest; iPhone
  `.MOV` files may not play on Android phones).
- **Questions** per round, four styles: written answers, multiple choice, **pick several** (e.g. "Who's who?
  Identify all the suspects", up to a set number of picks; points per right pick, and a set number taken off per wrong pick, so the
  score can go below zero: Bonus Question 1 is +5 / −5) and **a motive for each pick** (follows a pick-several question; accepted answers are lines like
  `Uncle: money / inheritance`, points per right motive). "Points for any answer" gives a question's points to
  any answer at all (Bonus Question 2: 10), and "extra points" lets the host add more for an answer they love
  (Bonus Question 2: +10, the ♥ in the Answers table). Written answers (case, spacing and punctuation ignored; one typo forgiven
  on answers of five or more letters) or multiple choice. Leave accepted answers empty to settle a
  question later. The two main questions (whodunnit, motive) work that way: tick "Main question",
  settle their answers at the reveal, and the standings rank the fastest correct detectives. The side
  bet in Round III ("Make the final guess": Boy or Girl, 20 points) is settled when the envelope is opened.
- **Answers table**: every detective's answers (hover for the time submitted), green or red. Tap a cell to accept or reject an answer
  yourself (for creative spellings). On a question with extra points, tap ♥ to love an answer (tap again to take
  it back); a guest changing that answer clears it.
- **Standings settings**: when guests see them, and whether points count from every open round
  (fully live) or only closed rounds. With fully live scoring a guest could change an answer and watch
  their score move; closing each round as the next opens, or choosing "closed rounds only", prevents that.
- Wire-service announcements to every phone, case-file text, guest moderation, and the suspects' photos.

## Content

The starter case lives in `seed.js`. It is
copied into `data/state.json` on first start; after that, edit everything from the host's desk.
To start over, stop the server and delete `data/state.json`. Uploaded images, videos and photos are
in `data/uploads/`. Party data from the first version of the app is backed up automatically as
`data/state-v1-backup-*.json` the first time this version starts.

The exhibits start blank for you to fill in from the host's desk, except the pictures from the `images/` folder
(Round I Exhibits A to E, Round II Exhibits A to F, Round III Exhibits A, C, D and E), which are copied into `data/uploads/` when the state is first created. The `images/` folder
is not committed, since the repo is public. The starter questions are the two main questions in Round I (who has the envelope, and their motive), the two bonus questions in Round II (who's who, and their game) and the side bet (Boy or Girl?) in Round III.
