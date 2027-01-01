# Oche Cam

A darts scorer for a phone on a tripod or a PC with a webcam, with training drills, a coach and saved progress.

## Updating
Change the files, raise the version in `version.json` and `APP_VERSION` in `players.js`, then upload to this repository.
In the app, "Check for updates" loads the new version.

## Play live

Signed-in players can call each other: one taps Create, the other enters the code. Needs the Apps Script deployment with the `call` actions. Some networks block direct calls.

## Play the computer

Pick a level next to Add player. Works offline in every game.

## Sign-in
`config.js` holds the Google sign-in client ID and the server address. Both are public values. While they are blank, sign-in is hidden. A device stays signed in with a server key (90 days from last use, hash kept in the `Keys` tab); needs the Apps Script deployment with the `keep` action.
