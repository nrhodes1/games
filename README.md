# Merry Mayhem

Party games for the TV, with phones as controllers.

- **Doodle Telephone** (3-10 players): telephone, but with drawings.
- **Franken Family** (3-10): one person draws the head, someone else the body, someone else the legs.
- **Word War** (1-10): everyone plays words on the same board at the same time.

## How to play

1. On the laptop, open <https://nrhodes1.github.io/games/tv.html> in Chrome and click Start.
2. Scan the QR code with your phones.
3. Whoever joins first picks the games.

Keep the TV tab open. The game runs inside it, so refreshing ends the current game (phones will rejoin on their own).

Move the mouse on the TV for themes, mute, skip and full screen. Click a player in the lobby to remove them. To start in Deep Sleep, open <https://nrhodes1.github.io/games/tv.html?theme=dream>. If the laptop can't keep up with the 3D, it switches to a still picture.

Phones connect directly to the TV tab. PeerJS, a free public service, sets up the connection and relays it if needed.

If a phone won't connect, try switching between wifi and mobile data.

## Running it without the website

Needs [Node.js](https://nodejs.org) 20+, with the phones and laptop on the same wifi.

```
npm install
npm start
```

Open <http://localhost:3000/tv>. If phones can't connect:

- Let Node through the laptop's firewall
- Don't use guest wifi or a VPN
- Set the address yourself: `PUBLIC_URL=http://192.168.1.20:3000 npm start`
- Use another port: `PORT=3001 npm start`

To add fake players for testing: `npm run bots -- ABCD 6` (use the code on the TV).

## Changing things

- Drawing prompts: `docs/engine/prompts.js`
- Timers: `SPEEDS` in `docs/engine/telephone.js` and `docs/engine/franken.js`
- Power squares and letter values: `docs/engine/letters.js`
- Backgrounds: `docs/scenes.js`
- Deep Sleep theme: `docs/dream.js` (the 3D worlds), `docs/theme-dream.css` (everything else)

Tests: `npm test`
