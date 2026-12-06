# The Case of the Missing Envelope: A Gatsby Scandal

A 1920s mystery party app. Guests join from their phones, work through three rounds of evidence
that the host (the "Inspector") releases during the evening, file answers on one shared statement
page, and watch a live leaderboard. Everything updates on every screen without refreshing.

## Run it

```
npm install
npm start
```

The console prints the address guests open (phones must be on the same Wi-Fi) and the
**Inspector's PIN** for `/admin.html`. Choose your own PIN with `ADMIN_PIN`
(PowerShell: `$env:ADMIN_PIN='1922'; npm start`); change the port with `PORT`.
If Windows Firewall asks, allow Node on private networks.

## Guests (`/`)

- **Case**: the case file (story) and the three rounds. Sealed rounds show a lock, or a countdown
  if the Inspector set a timer.
- **Round page**: six exhibit tiles. Tap one and it opens to show its text, image or video; arrows
  move between exhibits, and examined tiles get a stamp. "Enter Your Answers" leads to the statement.
- **Statement**: one page holding the questions of every open round. Answers can be amended as often
  as guests like until the Inspector closes that round. Guests are never told whether they are right.
- **Standings**: live leaderboard, shown once Round II opens (configurable).
- **Photos**: a shared photo wall.

## The Inspector (`/admin.html`)

- **Release** each round by hand, or **set a timer** so it opens by itself.
- **Close answers** on a round to make statements for it final; **re-seal** a round to hide it again.
- **Edit every exhibit**: label, title, text, and upload an image or video (MP4 is safest; iPhone
  `.MOV` files may not play on Android phones).
- **Questions** per round: written answers (case, spacing and punctuation ignored; one typo forgiven
  on answers of five or more letters) or multiple choice. Leave accepted answers empty to settle a
  question later. The Wager works that way: set its answer when the envelope is opened and
  the standings update live.
- **Statements table**: every guest's answers, green or red. Tap a cell to accept or reject an answer
  yourself (for creative spellings).
- **Standings settings**: when guests see them, and whether points count from every open round
  (fully live) or only closed rounds. With fully live scoring a guest could change an answer and watch
  their score move; closing each round as the next opens, or choosing "closed rounds only", prevents that.
- Wire-service announcements to every phone, case-file text, guest and photo moderation.

## Content

The starter case lives in `seed.js`. It is
copied into `data/state.json` on first start; after that, edit everything from the Inspector's Desk.
To start over, stop the server and delete `data/state.json`. Uploaded images, videos and photos are
in `data/uploads/`. Party data from the first version of the app is backed up automatically as
`data/state-v1-backup-*.json` the first time this version starts.

The exhibits start blank for you to fill in from the Inspector's Desk, except the pictures from the `images/` folder
(Round I Exhibits A, C, D, E and F, Round II Exhibit C), which are copied into `data/uploads/` when the state is first created. The `images/` folder
is not committed, since the repo is public. The only starter question is the Wager (Boy or Girl?) in Round III.
