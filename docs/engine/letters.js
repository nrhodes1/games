// Tile values (as in Scrabble) and the power squares. Used by the rules and both screens.
export const VALUES = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10 };

export const PICKPOCKET = 10;
// weight = how often it turns up
export const POWERS = {
  double: { name: 'x2', does: 'double points', weight: 4 },
  bomb: { name: 'Bomb', does: 'takes nearby tiles', weight: 3 },
  shield: { name: 'Shield', does: "can't be stolen", weight: 3 },
  freeze: { name: 'Snowflake', does: 'freezes top rival', weight: 2 },
  thief: { name: 'Pickpocket', does: `steals ${PICKPOCKET} points`, weight: 2 },
};
