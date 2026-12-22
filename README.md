# Merry Mayhem

Party games for the family: the TV shows the action, phones are the controllers.

- **Doodle Telephone** (3 to 10 players): write, draw, guess, draw, guess, then watch it all fall apart.
- **Franken Family** (3 to 10 players): one person draws a head, the next a body, the next the legs, each seeing only a sliver of the part above. Then name it, bring it to life and vote.
- **Word Brawl** (1 to 10 players): everyone plays words on one shared board at the same time. Every tile in your word turns your colour, even stolen ones.

## Party time

Nothing to install:

1. On the laptop, open **<https://nrhodes1.github.io/games/tv.html>** in Chrome, click **Start the party!**, then **Full screen**. Plug in HDMI or share the screen.
2. Everyone scans the QR code.
3. The first person to join is in charge and picks the game on their phone.

The game runs inside that TV tab, so keep it open and in front. Refreshing it ends the current game, but everyone's phone rejoins the lobby.

Move the mouse on the TV to switch between the three looks (Toy Town, North Pole Disco, Candy Kitchen), mute, skip a round or return to the lobby. Click a character in the lobby to remove that player. If a phone locks or refreshes, it goes back to its seat.

Phones connect straight to the TV tab. The free public PeerJS service introduces them (so it sees the party code and network addresses), and relays the traffic if a direct connection isn't possible.

## Backup: run it from the laptop

Use this if the internet or the PeerJS service is down. You need [Node.js](https://nodejs.org) 20 or newer, and phones must be on the same wifi as the laptop.

```
npm install     # once, needs internet
npm start
```

Then open <http://localhost:3000/tv>.

## Try it on your own

With the laptop version running, fill the room with pretend relatives (use the code on the TV):

```
npm run bots -- ABCD 6
```

## If phones can't connect

On the web version, try switching the phone between wifi and mobile data. On the laptop version:

- Allow Node through the laptop's firewall when it asks.
- Guest wifi often stops devices from seeing each other. Use the main network, or a phone hotspot that the laptop and all the phones join.
- Turn off any VPN on the laptop.
- If the address on the TV looks wrong, set it: `PUBLIC_URL=http://192.168.1.20:3000 npm start`
- If port 3000 is busy: `PORT=3001 npm start`

## Making it yours

- Prompt ideas: `docs/engine/prompts.js` (one per line; add family in-jokes)
- Timers: `SPEEDS` in `docs/engine/telephone.js` and `docs/engine/franken.js`
- Characters: `docs/shared.js`. Backdrops: `docs/scenes.js`

`npm test` runs the rules tests.
