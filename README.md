## 1. Try it locally (no setup)

Double-click `index.html`. Without database keys it runs in **offline demo mode**: it saves only in your
browser and adds a few default Miis so the plaza isn't empty.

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

## Good to know
- **Changing the look:** colors and sizes are CSS variables at the top of 
