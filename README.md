# wyr-game
A party game to get to know people a little better...sometimes more than you'd like.

## Roast protection

Roasts cost money, so `netlify/functions/roast` limits who can use it and how much:

- Requires the Firebase sign-in the game creates automatically.
- Accepts only the game's own questions and nicknames, never custom text.
- Allows 10 requests a minute per connection, 44 roasts a day per host and 150 a day for the whole site. Change the daily limits in `netlify/functions/roast/limits.mjs`.
- When a limit is reached, the game shows its standard roast line and keeps going.

Netlify needs `ANTHROPIC_API_KEY` and `VITE_FIREBASE_PROJECT_ID` available to Functions. Also set a monthly spend limit in the Claude Console as a final backstop.

Run the tests with `npm test`.
