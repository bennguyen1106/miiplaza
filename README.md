## If its too hard to follow or too much work just ask claude or smth to integrate it
## only "need" to do num 2 and 3, rest is optional changes if u want

## 1. Try it locally (no setup)

Double-click `index.html`. Without database keys it runs in **offline demo mode**: it saves only in your
browser, so only you will see your own Mii.

## 2. Set up the database (free)

The plaza uses [Supabase](https://supabase.com) to store everyone's Miis.

1. Create a free Supabase account and a new project.
2. Go to **Authentication → Sign In / Providers** and turn on **Allow anonymous sign-ins**. Visitors don't
   make accounts; each browser gets its own Mii slot.
3. Go to **SQL Editor**, paste all of `supabase-setup.sql`, and press **Run**.
4. Go to **Project Settings → API**. Copy the **Project URL** and the **anon public** key into `config.js`.

The anon key is meant to be public. The database rules in `supabase-setup.sql` only let each visitor
edit their own Mii.

## 3. Add it to the site

1. Upload folder to the site root as **`lobby`**, so the page is at `monkemilo.com/lobby/`.
2. Open `homepage-snippet.html` and paste its two parts into the homepage `index.html`:
   - The **tile** `<li>` goes in `<ul class="navigation">`, replacing one of the empty `<li></li>` slots.
   - The **popup** (`#container-6`) goes after `#container-5`.
3. The plaza page loads the site's font from `/fonts/contm.ttf` and links Back to `/`.

## Files

| File | What it is |
|---|---|
| `index.html` | The plaza page |
| `avatar-lobby.js` | Everything: saving, the editor tab, the plaza, profiles |
| `avatar-lobby.css` | Styles (all scoped under `.al-root`) |
| `config.js` | Supabase keys and settings |
| `supabase-setup.sql` | One-time database setup |
| `tile.png` | Image for the homepage grid tile |
| `homepage-snippet.html` | Tile and popup code for the homepage |

## How to change things

Most changes are a single line. In `avatar-lobby.js`, search for **`EASY TO CHANGE`** to jump to each spot.

| I want to change... | Where | What to edit |
|---|---|---|
| The title at the top ("Plaza") | `config.js` | `title: 'Plaza'` |
| How many Miis show at once | `config.js` | `maxInLobby: 40` |
| The blue accent color | `avatar-lobby.css`, top | `--al-accent: skyblue;` |
| The plaza's height | `avatar-lobby.css`, top | `--al-lobby-h: 520px;` |
| The sky or floor colors | `avatar-lobby.css` | `.al-sky` and `.al-floor` |
| What Miis say | `avatar-lobby.js` | the `EMOTES`, `GREETS` and `REPLIES` lists |
| Walking speed | `avatar-lobby.js` | `this.speed = 55 + ...`; bigger is faster |
| How often Miis walk, wave or chat | `avatar-lobby.js` | the numbers in `decide()` |
| How often Miis blink | `avatar-lobby.js` | `this.blinkT = 2.5 + ...` (seconds) |
| Words on the page (tabs, buttons, instructions) | `avatar-lobby.js` | the HTML inside `TEMPLATE` |
| Bio length (80 characters) | `avatar-lobby.js` + `supabase-setup.sql` | `BIO_MAX`, `maxlength="80"` and `<= 80` in the SQL |

The top of `avatar-lobby.js` has a map of the whole file, and each section has comments explaining what it does.
You shouldn't need to touch section 3 (reading Mii codes).

## Good to know

- **Removing a bio or Mii:** in Supabase, open **Table Editor → miis** and edit or delete the row.
- **Outside services:** two parts rely on free sites run by other people, the Mii Editor
  (`mii-editor.nekoweb.org`) and the Mii picture service (`mii-unsecure.ariankordi.net`). If either goes
  down, that part stops working, but saved Miis stay safe in the database.
