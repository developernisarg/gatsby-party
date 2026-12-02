# The Gatsby Party

A Roaring Twenties party app for one evening: guests join from their phones, solve puzzles for
points, read clues as the host releases them, and fill a shared photo gallery. Everything updates
live on every screen.

## Run it

```
npm install
npm start
```

The console prints:

- the address guests open (e.g. `http://192.168.1.20:3000`; phones must be on the same Wi-Fi),
- the **host PIN** for `/host.html`.

Set your own PIN with the `HOST_PIN` environment variable (PowerShell: `$env:HOST_PIN='1922'; npm start`).
Change the port with `PORT`. If Windows Firewall asks, allow Node on private networks so phones can connect.

## Guests (`/`)

- **Clues**: the case introduction and every clue the host has released, newest glowing.
- **Puzzles**: type an answer; case, spacing and punctuation are ignored. First solver gets +50% points.
- **Photos**: upload from the camera roll with a caption; big photos are shrunk on the phone first.
- **Scores**: live leaderboard and the "Society Pages" feed of solves and host announcements.

## Host (`/host.html`)

- Release / hide / edit / add clues and puzzles (hidden ones are invisible to guests until released).
- Send announcements that pop up on every phone.
- Adjust scores, remove guests, remove photos.
- Edit the party title and introduction.

## Content

The starter mystery, *The Case of Daisy's Missing Pearls*, lives in `seed.js` (the thief is in the
answers of the last puzzle, so don't show guests this file). It is copied into `data/state.json` on
first start; after that, edit through the host page. To start a fresh party, stop the server and
delete `data/state.json` (photos are in `data/uploads/`).
