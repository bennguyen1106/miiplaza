/*!
 * Mii Plaza
 * ---------
 * Visitors save the Mii they make in the Mii Editor, and everyone's Miis walk
 * around a shared plaza together.
 *
 * HOW IT WORKS
 *   The Mii Editor shows a "Mii URL" at the bottom. That link holds the whole Mii
 *   as a long code. Visitors paste it here, we save the code, and a free Mii
 *   picture service draws the Mii from it.
 *
 * WHAT'S IN THIS FILE (top to bottom)
 *   1. Settings and the things Miis say
 *   2. Small helpers
 *   3. Reading Mii codes (birthday, colors, name...)   <- you shouldn't need to touch this
 *   4. Loading Mii pictures
 *   5. Saving Miis (online with Supabase, or offline in this browser)
 *   6. Miis in the plaza: walking, turning, blinking, saying hi
 *   7. The page itself: tabs, the My Mii tab, the plaza, profile cards
 *
 * EASY THINGS TO CHANGE: search this file for "EASY TO CHANGE".
 * Keys, title and links go in config.js, and colors in avatar-lobby.css.
 */
(function () {
  'use strict';

  /* ======================= 1. SETTINGS ======================= */
  // Default settings. Don't edit them here: anything in config.js overrides these.
  const CFG = Object.assign({
    supabaseUrl: '',
    supabaseAnonKey: '',
    table: 'miis',
    maxInLobby: 40,
    title: 'Plaza',
    editorUrl: 'https://mii-editor.nekoweb.org/',
    renderUrl: 'https://mii-unsecure.ariankordi.net/miis/image.png',
  }, window.AVATAR_LOBBY_CONFIG || {});

  // The 12 Wii favorite colors, in the order Mii data stores them.
  const FAV = ['#D21E14', '#FF6E19', '#FFD820', '#78D220', '#007830', '#0A48B4', '#3CAADE', '#F55A7D', '#7328AD', '#483818', '#E0E0E0', '#181814'];
  // EASY TO CHANGE: what Miis say. EMOTES are random thoughts; GREETS and REPLIES
  // are used when two Miis meet. Add or remove any words or emoji.
  const EMOTES = ['♪', '✨', '😊', 'hehe', '☀️', 'lol', '…', '!?', '😴', '♡'];
  const GREETS = ['hi!', 'hey!', 'hello!', '👋', 'yo!', 'hiya!'];
  const REPLIES = ['hi!!', 'hey there', '👋', 'hello!', '😊', 'sup'];

  /* ======================= 2. SMALL HELPERS ======================= */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // Restart a one-shot CSS animation class.
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  // Find the Mii code (148 letters/numbers) inside whatever was pasted, usually the
  // full Mii URL, and fix any impossible values in it.
  function parseMii(text) {
    const m = String(text || '').match(/[0-9a-fA-F]{148}/);
    return m ? repairMii(m[0].toLowerCase()) : null;
  }

  /* ======================= 3. READING MII CODES ======================= */
  // You shouldn't need to touch this section. It reads and fixes the Mii data.
  /*
   * Wii Mii data is 74 bytes; each field is a run of bits, most significant first.
   * The Mii Editor's randomizer can produce values a real Mii can't have (a mole
   * size of 15, February 30th...) and the renderer rejects those, so repairMii
   * clamps every field into its valid range: [startBit, width, min, max].
   */
  const MII_FIELDS = [
    [11, 4, 0, 11], [176, 8, 0, 127], [184, 8, 0, 127],                                  // favorite color, height, weight
    [259, 3, 0, 5], [262, 4, 0, 11], [272, 7, 0, 71],                                    // skin, face features, hair
    [288, 5, 0, 23], [294, 4, 0, 11], [307, 4, 0, 8], [311, 5, 3, 18], [316, 4, 0, 12],  // eyebrows
    [320, 6, 0, 47], [328, 3, 0, 7], [331, 5, 0, 18], [336, 3, 0, 5], [340, 3, 0, 7], [343, 4, 0, 12], // eyes
    [352, 4, 0, 11], [356, 4, 0, 8], [360, 5, 0, 18],                                    // nose
    [368, 5, 0, 23], [373, 2, 0, 2], [375, 4, 0, 8], [379, 5, 0, 18],                    // mouth
    [384, 4, 0, 8], [388, 3, 0, 5], [392, 3, 0, 7], [395, 5, 0, 20],                     // glasses
    [407, 4, 0, 8], [411, 5, 0, 16], [417, 4, 0, 8], [421, 5, 0, 30], [426, 5, 0, 16],   // mustache, mole
  ];
  const DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const toBytes = (hex) => hex.match(/../g).map((h) => parseInt(h, 16));
  const getBits = (b, start, w) => {
    let v = 0;
    for (let i = start; i < start + w; i++) v = (v << 1) | ((b[i >> 3] >> (7 - (i & 7))) & 1);
    return v;
  };
  const setBits = (b, start, w, v) => {
    for (let i = start + w - 1; i >= start; i--, v >>= 1) {
      const mask = 1 << (7 - (i & 7));
      b[i >> 3] = v & 1 ? b[i >> 3] | mask : b[i >> 3] & ~mask;
    }
  };
  // Names are 10 UTF-16 characters: the nickname at byte 2, the creator at byte 54.
  const readName = (b, from) => {
    let s = '';
    for (let i = from; i < from + 20; i += 2) {
      const c = (b[i] << 8) | b[i + 1];
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return cleanName(s);
  };

  function repairMii(hex) {
    const b = toBytes(hex);
    for (const [start, w, min, max] of MII_FIELDS) {
      const v = getBits(b, start, w);
      if (v < min || v > max) setBits(b, start, w, clamp(v, min, max));
    }
    // Birthday (month bits 2-5, day bits 6-10): either both unset or a real date.
    const month = getBits(b, 2, 4), day = getBits(b, 6, 5);
    if (!((!month && !day) || (month >= 1 && month <= 12 && day >= 1 && day <= DAYS[month]))) {
      setBits(b, 2, 4, 0); setBits(b, 6, 5, 0);
    }
    return b.map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  const isMii = (hex) => typeof hex === 'string' && /^[0-9a-f]{148}$/.test(hex);
  const miiName = (hex) => readName(toBytes(hex), 2);

  // Profile info stored inside the Mii data itself.
  // Names shown on the profile card for each favorite color.
  const COLOR_NAMES = ['Red', 'Orange', 'Yellow', 'Lime', 'Green', 'Blue', 'Light blue', 'Pink', 'Purple', 'Brown', 'White', 'Black'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function miiInfo(hex) {
    const b = toBytes(hex);
    const month = getBits(b, 2, 4), day = getBits(b, 6, 5), color = getBits(b, 11, 4) % 12;
    return {
      gender: getBits(b, 1, 1) ? 'Female' : 'Male',
      birthday: month >= 1 && month <= 12 && day ? `${MONTHS[month - 1]} ${day}` : '',
      color: FAV[color],
      colorName: COLOR_NAMES[color],
      height: getBits(b, 176, 8) / 127,
      weight: getBits(b, 184, 8) / 127,
      creator: readName(b, 54),
    };
  }
  // "just now", "5 min ago", "2 days ago": used for "Last in plaza".
  function timeAgo(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (!isFinite(s)) return '';
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' hours ago';
    const d = Math.round(s / 86400);
    return d === 1 ? 'yesterday' : d + ' days ago';
  }

  // Clean up names and bios before showing them: remove hidden characters and
  // extra spaces, and cut them to length.
  // EASY TO CHANGE: BIO_MAX is the longest a bio can be. If you change it, also
  // change maxlength="80" in the page HTML below and the limit in supabase-setup.sql.
  const BIO_MAX = 80;
  function cleanBio(t) {
    return String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, BIO_MAX);
  }
  function cleanName(n) {
    return String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  }
  const faceUrl = (hex) => `${CFG.renderUrl}?data=${hex}&type=face&width=270`;

  /* ======================= 4. LOADING MII PICTURES ======================= */
  // The Mii picture service is sometimes slow or briefly down, so retry an image
  // a few times before giving up.
  function loadWithRetry(img, url, onFail) {
    let tries = 0;
    img.onerror = () => {
      if (img.dataset.url !== url) return;  // a newer image replaced this one
      if (++tries <= 3) setTimeout(() => { if (img.dataset.url === url) img.src = url + '&retry=' + tries; }, 1200 * tries);
      else if (onFail) onFail();
    };
    img.dataset.url = url;
    img.src = url;
  }

  /* ======================= 5. SAVING MIIS ======================= */
  // Two ways to save, with the same functions (loadMine, loadAll, save, subscribe):
  //   supabaseStore: online, shared with every visitor (needs the keys in config.js)
  //   localStore:    offline demo, saved only in this browser
  // Loads the Supabase library from the internet only when it's needed.
  function loadScript(src) {
    return new Promise((res, rej) => {
      const el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = res; el.onerror = () => rej(new Error('Could not load ' + src));
      document.head.appendChild(el);
    });
  }

  // Online saving. Each visitor gets an anonymous login, so each browser has
  // exactly one Mii slot.
  async function supabaseStore() {
    if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
    const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const r = await sb.auth.signInAnonymously();
      if (r.error) throw r.error;
      session = r.data.session;
    }
    const uid = session.user.id, T = CFG.table, COLS = 'id,name,mii,bio,updated_at';
    return {
      mode: 'online',
      myId: uid,
      async loadMine() {
        const { data, error } = await sb.from(T).select(COLS).eq('id', uid).maybeSingle();
        if (error) throw error;
        return data;
      },
      async loadAll() {
        const { data, error } = await sb.from(T).select(COLS)
          .order('updated_at', { ascending: false }).limit(CFG.maxInLobby);
        if (error) throw error;
        return data || [];
      },
      async save(name, mii, bio) {
        const { error } = await sb.from(T).upsert({ id: uid, name, mii, bio: bio || '', updated_at: new Date().toISOString() });
        if (error) throw error;
      },
      subscribe(cb) {
        sb.channel('al-' + T)
          .on('postgres_changes', { event: '*', schema: 'public', table: T }, () => cb())
          .subscribe();
        setInterval(cb, 30000);
      },
    };
  }

  // Offline saving in this browser (used when there are no Supabase keys).
  function localStore() {
    const K = 'al_local_miis', KID = 'al_local_id';
    let id = localStorage.getItem(KID);
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'u' + Math.random().toString(36).slice(2);
      localStorage.setItem(KID, id);
    }
    const read = () => { try { return JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) { return []; } };
    const write = (a) => localStorage.setItem(K, JSON.stringify(a));
    return {
      mode: 'local',
      myId: id,
      async loadMine() { return read().find((r) => r.id === id) || null; },
      async loadAll() {
        return read().sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')).slice(0, CFG.maxInLobby);
      },
      async save(name, mii, bio) {
        const all = read().filter((r) => r.id !== id);
        all.push({ id, name, mii, bio: bio || '', updated_at: new Date().toISOString() });
        write(all);
      },
      subscribe(cb) { window.addEventListener('storage', (e) => { if (e.key === K) cb(); }); },
    };
  }

  /* ======================= 6. MIIS IN THE PLAZA ======================= */
  // Each Mii in the plaza is an "Actor". Positions are stored as fractions
  // (nx, ny from 0 to 1) so the plaza works at any size: ny 0 is the horizon,
  // ny 1 is the front edge. update() runs about 60 times a second.
  // Each Mii is drawn as a vertical strip of 8 views, turning 45° per frame:
  // 0 front, 2 facing right, 4 back, 6 facing left.
  const SPRITE_W = 80, SPRITE_H = 136, FRAMES = 8;
  const stripUrl = (hex, expr) =>
    `${CFG.renderUrl}?data=${hex}&type=all_body&width=200&instanceCount=${FRAMES}&instanceRotationMode=model` +
    (expr ? `&expression=${expr}` : '');
  // How big a Mii looks: smaller far away (ny 0), bigger up close (ny 1).
  const depthScale = (ny) => 0.55 + 0.7 * ny;

  const spot = (nx, ny) => [clamp(nx, 0, 1), clamp(ny, 0, 1)];

  // Screen direction -> frame. dy > 0 means walking toward the viewer.
  function frameFor(dx, dy) {
    const deg = Math.atan2(dx, dy) * 180 / Math.PI;
    return ((Math.round(deg / 45) % FRAMES) + FRAMES) % FRAMES;
  }

  class Actor {
    constructor(app, rec, isMe) {
      this.app = app; this.id = rec.id; this.isMe = isMe;
      [this.nx, this.ny] = isMe ? [0.5, 0.82] : spot(Math.random(), Math.random());
      this.state = 'idle'; this.t = 0.5 + Math.random() * 2.5;
      // EASY TO CHANGE: walking speed in pixels per second (each Mii gets a bit of randomness).
      this.speed = 55 + Math.random() * 25; this.manualUntil = 0;
      this.frame = 0; this.target = 0; this.turnT = 0;
      this.blinkT = 2 + Math.random() * 4; this.exprUntil = 0;
      const el = document.createElement('div');
      el.className = 'al-actor' + (isMe ? ' al-me' : '');
      el.dataset.id = rec.id;
      el.innerHTML = '<div class="al-shadow"></div><div class="al-sprite"><div class="al-body"></div></div><div class="al-tag"></div><div class="al-bubble"></div>';
      this.el = el;
      this.sprite = el.querySelector('.al-sprite');
      this.body = el.querySelector('.al-body');
      this.tag = el.querySelector('.al-tag');
      this.bubble = el.querySelector('.al-bubble');
      this.setRecord(rec);
    }
    setRecord(rec) {
      if (!isMii(rec.mii)) return;
      const name = cleanName(rec.name) || miiName(rec.mii) || 'Mii';
      const bio = cleanBio(rec.bio);
      const key = rec.mii + '|' + name + '|' + bio;
      if (key === this.key) return;
      this.key = key;
      const hex = repairMii(rec.mii);
      this.rec = { name, hex, bio, updatedAt: rec.updated_at };
      // Normal look loads right away; smile and blink load a bit later.
      const make = (expr) => {
        const img = new Image();
        img.alt = ''; img.draggable = false; img.decoding = 'async';
        img.className = 'al-face-' + (expr || 'normal');
        return img;
      };
      const normal = make(), smile = make('smile'), blink = make('blink');
      this.imgs = { normal, smile, blink };
      this.ready = { smile: false, blink: false };
      this.body.replaceChildren(normal, smile, blink);
      loadWithRetry(normal, stripUrl(hex));
      setTimeout(() => {
        for (const e of ['smile', 'blink']) {
          const img = this.imgs[e];
          img.onload = () => { if (this.imgs[e] === img) this.ready[e] = true; };
          img.src = stripUrl(hex, e);
        }
      }, 1500 + Math.random() * 6000);
      this.showExpr('normal');
      this.tag.textContent = (this.isMe ? '★ ' : '') + name;
      this.tag.style.borderColor = miiInfo(hex).color;
    }
    showExpr(e) {
      if (e !== 'normal' && !(this.ready && this.ready[e])) e = 'normal';
      this.body.dataset.expr = e;
    }
    smile(ms) {
      this.showExpr('smile');
      this.exprUntil = performance.now() + (ms || 1800);
    }
    face(k) { this.target = k; }
    faceToward(o) {
      const g = this.app.geo;
      this.face(frameFor((o.nx - this.nx) * g.fw, (o.ny - this.ny) * g.fh));
    }
    walkTo(nx, ny) {
      [this.tx, this.ty] = spot(nx, ny);
      const g = this.app.geo;
      this.face(frameFor((this.tx - this.nx) * g.fw, (this.ty - this.ny) * g.fh));
      this.state = 'walk';
      this.sprite.classList.add('al-walking');
    }
    idle(t) {
      this.state = 'idle'; this.t = t;
      this.sprite.classList.remove('al-walking');
    }
    say(text, ms) {
      this.bubble.textContent = text;
      this.bubble.classList.add('al-show');
      clearTimeout(this.bt);
      this.bt = setTimeout(() => this.bubble.classList.remove('al-show'), ms || 2200);
    }
    wiggle() { if (this.state !== 'walk') replay(this.sprite, 'al-wiggle'); }
    hop() { replay(this.sprite, 'al-hop'); }
    // The Mii's "brain": what to do next when it's standing still. The numbers
    // are chances: below 0.55 = walk (55%), up to 0.68 = look around (13%), and so on.
    // EASY TO CHANGE: tweak them to make Miis walk more or chat more.
    decide() {
      const r = Math.random();
      if (r < 0.55) this.walkTo(this.nx + (Math.random() - 0.5) * 0.7, this.ny + (Math.random() - 0.5) * 0.7);
      else if (r < 0.68) { this.face(pick([7, 0, 1, 2, 6])); this.idle(1.5 + Math.random() * 2); }  // look around
      else if (r < 0.76) { this.face(0); this.smile(); this.wiggle(); this.idle(2 + Math.random() * 2); }
      else if (r < 0.83) { this.face(0); this.hop(); this.idle(1.5 + Math.random() * 2); }
      else if (r < 0.92) { this.say(pick(EMOTES)); this.idle(2 + Math.random() * 2); }
      else { this.face(0); this.idle(1.5 + Math.random() * 3); }
    }
    // Called when a Mii reaches where it was walking. Sometimes it greets the
    // closest Mii nearby: both turn to each other, smile and say hi.
    arrive() {
      this.idle(1 + Math.random() * 3.5);
      if (Math.random() < 0.5) this.face(0);
      if (Math.random() < 0.45) {
        const g = this.app.geo;
        let best = null, bd = 110;
        for (const o of this.app.actors.values()) {
          if (o === this || o.state === 'walk') continue;
          const dist = Math.hypot((o.nx - this.nx) * g.fw, (o.ny - this.ny) * g.fh);
          if (dist < bd) { bd = dist; best = o; }
        }
        if (best) {
          // Turn to each other, smile, and say hi.
          this.faceToward(best); this.smile(2200); this.hop(); this.say(pick(GREETS)); this.t = 2.8;
          setTimeout(() => {
            if (best.state !== 'walk' && this.app.actors.has(best.id)) {
              best.faceToward(this); best.smile(2000); best.wiggle(); best.say(pick(REPLIES));
              best.t = Math.max(best.t, 2.5);
            }
          }, 700);
        }
      }
    }
    // Runs every frame: move, turn a step, handle smiles and blinks, redraw.
    update(dt) {
      const g = this.app.geo, now = performance.now();
      if (this.state === 'walk') {
        const dx = (this.tx - this.nx) * g.fw, dy = (this.ty - this.ny) * g.fh;
        // Farther away looks slower on screen.
        const dist = Math.hypot(dx, dy), step = this.speed * depthScale(this.ny) * dt;
        if (dist <= step || dist < 0.5) { this.nx = this.tx; this.ny = this.ty; this.arrive(); }
        else { this.nx += (dx / dist) * step / g.fw; this.ny += (dy / dist) * step / g.fh; }
      } else {
        this.t -= dt;
        if (this.t <= 0) {
          if (this.isMe && now < this.manualUntil) this.t = 1;
          else this.decide();
        }
      }
      // Turn one 45° step at a time, the short way round.
      if (this.frame !== this.target) {
        this.turnT -= dt;
        if (this.turnT <= 0) {
          const diff = (this.target - this.frame + FRAMES) % FRAMES;
          this.frame = (this.frame + (diff <= FRAMES / 2 ? 1 : FRAMES - 1)) % FRAMES;
          this.turnT = 0.06;
          this.body.style.setProperty('--f', this.frame);
        }
      }
      // Expressions: go back to normal after a smile, blink now and then.
      if (this.exprUntil && now > this.exprUntil) { this.exprUntil = 0; this.showExpr('normal'); }
      this.blinkT -= dt;
      if (this.blinkT <= 0) {
        this.blinkT = 2.5 + Math.random() * 4;  // EASY TO CHANGE: seconds between blinks
        if (!this.exprUntil && this.ready && this.ready.blink) {
          this.showExpr('blink');
          this.exprUntil = now + 140;
        }
      }
      this.place();
    }
    // Put the Mii on screen at its position, scaled for distance.
    place() {
      const g = this.app.geo;
      const px = g.x0 + this.nx * g.fw, py = g.y0 + this.ny * g.fh;
      const sc = depthScale(this.ny);
      this.el.style.transform = `translate(${(px - SPRITE_W / 2).toFixed(1)}px,${(py - SPRITE_H).toFixed(1)}px) scale(${sc.toFixed(3)})`;
      this.el.style.zIndex = String(Math.round(py));
      // Distant Miis fade slightly into the haze.
      this.el.style.filter = this.ny < 0.35 ? `saturate(${(0.75 + this.ny * 0.7).toFixed(2)}) brightness(${(1.06 - this.ny * 0.17).toFixed(2)})` : '';
    }
  }

  /* ======================= 7. THE PAGE ======================= */
  // EASY TO CHANGE: the HTML below holds all the text on the page (tab names,
  // instructions, button labels, profile card labels). Edit the words freely.
  const TEMPLATE = `
    <div class="al-head">
      <div class="al-title"><span class="al-title-text"></span><span class="al-count"></span></div>
      <div class="al-nav">
        <button type="button" data-view="lobby">Plaza</button>
        <button type="button" data-view="mine">My Mii</button>
      </div>
    </div>
    <div class="al-banner" hidden></div>
    <div class="al-loading">Loading…</div>
    <div class="al-view al-lobby" data-v="lobby" hidden>
      <div class="al-sky"><div class="al-cloud al-c1"></div><div class="al-cloud al-c2"></div><div class="al-cloud al-c3"></div></div>
      <div class="al-floor"></div>
      <div class="al-actors"></div>
      <div class="al-hint">Click the ground to walk around · click a Mii to see their profile</div>
      <div class="al-card" hidden>
        <button type="button" class="al-card-close" aria-label="Close">×</button>
        <div class="al-card-top">
          <div class="al-card-face"><img alt=""></div>
          <div><div class="al-card-name"></div><div class="al-card-you" hidden>★ That's you!</div></div>
        </div>
        <p class="al-card-bio" hidden></p>
        <dl class="al-card-rows">
          <div data-row="birthday"><dt>🎂 Birthday</dt><dd class="al-v-birthday"></dd></div>
          <div><dt>Favorite color</dt><dd><span class="al-swatch-sm"></span><span class="al-v-color"></span></dd></div>
          <div><dt>Gender</dt><dd class="al-v-gender"></dd></div>
          <div><dt>Height</dt><dd><span class="al-bar"><i class="al-v-height"></i></span></dd></div>
          <div><dt>Build</dt><dd><span class="al-bar"><i class="al-v-weight"></i></span></dd></div>
          <div data-row="creator"><dt>Made by</dt><dd class="al-v-creator"></dd></div>
          <div data-row="seen"><dt>Last in plaza</dt><dd class="al-v-seen"></dd></div>
        </dl>
      </div>
    </div>
    <div class="al-view al-mine" data-v="mine" hidden>
      <div class="al-editor"><div class="al-editor-crop"><iframe title="Mii Editor" scrolling="no" allow="clipboard-write; clipboard-read" sandbox="allow-scripts allow-forms allow-same-origin"></iframe></div></div>
      <div class="al-save">
        <h3>Save your Mii</h3>
        <ol>
          <li>Make your Mii in the editor.</li>
          <li>Click the <b>Mii URL</b> bar at the bottom of the editor, then press <kbd>Ctrl</kbd>+<kbd>A</kbd> and <kbd>Ctrl</kbd>+<kbd>C</kbd>.</li>
          <li>Press <b>Paste my Mii</b>.</li>
        </ol>
        <button type="button" class="al-btn al-paste" data-act="paste">📋 Paste my Mii</button>
        <input class="al-code" type="text" placeholder="…or paste the Mii URL here" autocomplete="off" spellcheck="false">
        <div class="al-check">
          <div class="al-face"><img alt="" hidden></div>
          <div class="al-check-text">Your Mii will show up here.</div>
        </div>
        <label class="al-bio">
          <span>Short bio <em>(optional)</em></span>
          <textarea rows="2" maxlength="80" placeholder="e.g. loves pizza and mario kart 🍕"></textarea>
          <small class="al-bio-count">0 / 80</small>
        </label>
        <button type="button" class="al-btn al-primary" data-act="save" disabled>Save &amp; enter plaza</button>
      </div>
    </div>`;

  // Builds one plaza inside the given element and wires up everything.
  function mount(root) {
    if (root.__alMounted) return;
    root.__alMounted = true;
    root.classList.add('al-root');
    root.innerHTML = TEMPLATE;
    const $ = (s) => root.querySelector(s);
    const lobbyEl = $('.al-lobby'), actorsEl = $('.al-actors'), countEl = $('.al-count');
    const frame = $('.al-editor iframe'), codeEl = $('.al-code'), saveBtn = $('[data-act="save"]');
    const faceImg = $('.al-face img'), checkText = $('.al-check-text'), bannerEl = $('.al-banner');
    const bioEl = $('.al-bio textarea'), bioCount = $('.al-bio-count');
    $('.al-title-text').textContent = CFG.title;

    const app = { store: null, me: null, pending: null, view: null, actors: new Map(), records: [], geo: { x0: 0, fw: 1, y0: 0, fh: 1 } };
    const banner = (msg) => { bannerEl.textContent = msg; bannerEl.hidden = !msg; };

    // Work out the plaza's size on screen (runs again whenever it's resized).
    function measure() {
      const W = lobbyEl.clientWidth, H = lobbyEl.clientHeight;
      if (!W || !H) return;
      const y0 = H * 0.36;
      app.geo = { x0: 34, fw: Math.max(1, W - 68), y0, fh: Math.max(1, H - 14 - y0) };
      app.actors.forEach((a) => a.place());
    }

    // Switch between the two tabs: 'lobby' (the plaza) and 'mine' (My Mii).
    function setView(v) {
      if (v === 'lobby' && !app.me) v = 'mine';
      app.view = v;
      root.querySelectorAll('.al-view').forEach((el) => { el.hidden = el.dataset.v !== v; });
      root.querySelectorAll('.al-nav button').forEach((b) => {
        b.classList.toggle('al-on', b.dataset.view === v);
        if (b.dataset.view === 'lobby') b.disabled = !app.me;
      });
      if (v === 'lobby') measure();
      else {
        // Load the editor lazily, starting from the saved Mii if there is one.
        const src = CFG.editorUrl + (app.me ? '?mii=' + app.me.mii : '');
        if (frame.dataset.src !== src) { frame.dataset.src = src; frame.src = src; }
        bioEl.value = app.me ? app.me.bio || '' : bioEl.value;
        checkCode();
        saveBtn.textContent = app.me ? 'Save changes' : 'Save & enter plaza';
      }
    }
    root.querySelector('.al-nav').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (b && !b.disabled) setView(b.dataset.view);
    });

    /* ---- My Mii tab: pasting, the bio box and the save button ---- */
    // Save is allowed for a newly pasted Mii, or (once you have a Mii) a changed bio.
    function updateSaveBtn() {
      const bioChanged = app.me && cleanBio(bioEl.value) !== (app.me.bio || '');
      saveBtn.disabled = !(app.pending || bioChanged);
      bioCount.textContent = bioEl.value.length + ' / ' + BIO_MAX;
    }
    bioEl.addEventListener('input', updateSaveBtn);

    function checkCode() {
      faceImg.dataset.url = '';  // cancel retries of a previous preview
      const hex = parseMii(codeEl.value);
      app.pending = hex;
      updateSaveBtn();
      if (!codeEl.value.trim()) {
        faceImg.hidden = true;
        checkText.textContent = app.me ? 'Paste a new Mii URL to change your Mii, or just edit your bio.' : 'Your Mii will show up here.';
        return;
      }
      if (!hex) {
        faceImg.hidden = true; checkText.textContent = "That doesn't look like a Mii URL. Copy the whole link from the Mii URL bar."; return;
      }
      faceImg.hidden = false;
      loadWithRetry(faceImg, faceUrl(hex), () => {
        faceImg.hidden = true;
        checkText.textContent = "The Mii picture service isn't responding right now. You can still save, and your Mii will show up once it's back.";
      });
      if (app.me && hex === app.me.mii) {
        // Usually means the copy in the editor didn't go through and the clipboard
        // still holds the old link.
        app.pending = null; updateSaveBtn();
        checkText.textContent = "That's the Mii you already saved. If you changed it, copy the Mii URL again (or right-click it → Copy), then paste.";
        return;
      }
      checkText.textContent = 'Hi, ' + (miiName(hex) || 'Mii') + '!';
    }
    codeEl.addEventListener('input', checkCode);

    // One-click paste: read the clipboard after the Mii URL was copied in the editor.
    function usePasted(text) {
      if (parseMii(text)) { codeEl.value = text.trim(); checkCode(); return; }
      faceImg.hidden = true;
      checkText.textContent = 'No Mii URL on your clipboard yet. Copy it from the Mii URL bar first.';
    }
    $('[data-act="paste"]').addEventListener('click', async () => {
      try {
        usePasted(await navigator.clipboard.readText());
      } catch (err) {
        // Clipboard access blocked: fall back to a normal paste into the box.
        codeEl.value = ''; codeEl.focus();
        faceImg.hidden = true;
        checkText.textContent = 'Press Ctrl+V to paste it in the box above.';
      }
    });
    // Ctrl+V anywhere on the My Mii tab works too.
    document.addEventListener('paste', (e) => {
      if (app.view !== 'mine' || e.target === codeEl) return;
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (parseMii(text)) { e.preventDefault(); usePasted(text); }
    });

    saveBtn.addEventListener('click', async () => {
      const hex = app.pending || (app.me && app.me.mii);
      if (!hex) return;
      const name = miiName(hex) || 'Mii', bio = cleanBio(bioEl.value);
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try {
        await app.store.save(name, hex, bio);
        app.me = { id: app.store.myId, name, mii: hex, bio, updated_at: new Date().toISOString() };
        codeEl.value = ''; bioEl.value = bio; checkCode();
        setView('lobby');
        await refresh();
        const a = app.actors.get(app.me.id);
        if (a) { a.hop(); a.say('hi everyone!'); }
      } catch (err) {
        console.error('[mii-plaza]', err);
        banner('Could not save your Mii. Please try again.');
      } finally {
        updateSaveBtn();
        saveBtn.textContent = app.me ? 'Save changes' : 'Save & enter plaza';
      }
    });

    /* ---- The plaza: loading everyone's Miis ---- */
    async function refresh() {
      try { app.records = await app.store.loadAll(); }
      catch (err) { console.error('[mii-plaza]', err); return; }
      syncActors();
    }
    let refreshTimer = 0;
    const refreshSoon = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 400); };

    // Make the plaza match the saved Miis: add new ones, update changed ones,
    // and remove ones that are gone.
    function syncActors() {
      let recs = app.records.filter((r) => r && r.id && isMii(r.mii));
      if (app.me) recs = recs.filter((r) => r.id !== app.me.id).concat([app.me]);
      const seen = new Set();
      for (const r of recs) {
        seen.add(r.id);
        let a = app.actors.get(r.id);
        if (!a) {
          a = new Actor(app, r, r.id === app.store.myId);
          app.actors.set(r.id, a);
          actorsEl.appendChild(a.el);
          a.place();
        } else a.setRecord(r);
      }
      for (const [id, a] of app.actors) {
        if (!seen.has(id)) {
          a.el.remove(); app.actors.delete(id);
          if (app.cardId === id) hideCard();
        }
      }
      countEl.textContent = app.actors.size + ' here';
    }

    /* ---- Profile card (shown when you click a Mii) ---- */
    const card = $('.al-card');
    const cardFace = card.querySelector('.al-card-face img');
    const q = (sel) => card.querySelector(sel);
    // Fill a value; rows marked data-row hide themselves when the value is empty.
    const fill = (key, text) => {
      q('.al-v-' + key).textContent = text;
      const row = q(`[data-row="${key}"]`);
      if (row) row.hidden = !text;
    };
    function showCard(a) {
      if (!a.rec) return;
      const info = miiInfo(a.rec.hex);
      app.cardId = a.id;
      loadWithRetry(cardFace, faceUrl(a.rec.hex));
      q('.al-card-name').textContent = a.rec.name;
      q('.al-card-you').hidden = !a.isMe;
      q('.al-card-bio').textContent = a.rec.bio; q('.al-card-bio').hidden = !a.rec.bio;
      card.style.setProperty('--fav', info.color);
      q('.al-swatch-sm').style.background = info.color;
      q('.al-v-height').style.width = Math.round(info.height * 100) + '%';
      q('.al-v-weight').style.width = Math.round(info.weight * 100) + '%';
      fill('birthday', info.birthday);
      fill('color', info.colorName);
      fill('gender', info.gender);
      fill('creator', info.creator);
      fill('seen', a.isMe ? 'right now' : timeAgo(a.rec.updatedAt));
      card.hidden = false;
      replay(card, 'al-pop');
    }
    function hideCard() { card.hidden = true; app.cardId = null; }
    card.querySelector('.al-card-close').addEventListener('click', hideCard);

    // Clicking in the plaza: on a Mii opens its profile card; on the ground
    // walks your own Mii there.
    lobbyEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.al-card')) return;
      const hit = e.target.closest('.al-actor');
      if (hit) {
        const a = app.actors.get(hit.dataset.id);
        if (a) {
          a.hop(); a.face(0); a.smile(2500);
          if (a.state !== 'walk') a.t = Math.max(a.t, 3);
          a.say(a.isMe ? pick(['that\'s me!', '✨', 'hi!']) : pick(['!', 'hehe', 'hi!', '?']));
          showCard(a);
        }
        return;
      }
      hideCard();
      const me = app.actors.get(app.store && app.store.myId);
      if (!me) return;
      const r = lobbyEl.getBoundingClientRect(), g = app.geo;
      const nx = clamp((e.clientX - r.left - g.x0) / g.fw, 0, 1);
      const ny = clamp((e.clientY - r.top - g.y0) / g.fh, 0, 1);
      const ping = document.createElement('div');
      ping.className = 'al-ping';
      ping.style.left = (g.x0 + nx * g.fw) + 'px';
      ping.style.top = (g.y0 + ny * g.fh) + 'px';
      lobbyEl.appendChild(ping);
      setTimeout(() => ping.remove(), 700);
      me.manualUntil = performance.now() + 15000;
      me.walkTo(nx, ny);
      lobbyEl.classList.add('al-touched');
    });

    let last = performance.now();
    // The animation loop: updates every Mii about 60 times a second, but only
    // while the plaza tab is showing and the browser tab is visible.
    function tick(t) {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (app.view === 'lobby' && !document.hidden) app.actors.forEach((a) => a.update(dt));
      requestAnimationFrame(tick);
    }

    // Start-up: connect to the database (or fall back to offline mode), load
    // your saved Mii, open the right tab, then load everyone else.
    (async function init() {
      if (CFG.supabaseUrl && CFG.supabaseAnonKey) {
        try { app.store = await supabaseStore(); }
        catch (err) {
          console.error('[mii-plaza]', err);
          banner('Could not reach the online plaza, so this is offline demo mode.');
        }
      }
      if (!app.store) {
        app.store = localStore();
        if (!CFG.supabaseUrl) banner('Offline demo mode: only you can see this plaza. Add Supabase keys in config.js to go online.');
      }
      try {
        const mine = await app.store.loadMine();
        if (mine && isMii(mine.mii)) app.me = { id: mine.id, name: cleanName(mine.name) || miiName(mine.mii), mii: mine.mii, bio: cleanBio(mine.bio), updated_at: mine.updated_at };
      } catch (err) { console.error('[mii-plaza]', err); }
      $('.al-loading').remove();
      setView(app.me ? 'lobby' : 'mine');
      if (app.me) app.store.save(app.me.name, app.me.mii, app.me.bio).catch(() => {});
      await refresh();
      app.store.subscribe(refreshSoon);
      requestAnimationFrame(tick);
    })();
  }

  window.AvatarLobby = { mount, parseMii, miiName, repairMii };
  const auto = () => document.querySelectorAll('[data-avatar-lobby]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
  else auto();
})();
