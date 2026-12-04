// Settings for the Mii plaza.
// Leave the Supabase fields empty to run in offline demo mode (only you see it).
// Fill them in (see README.md) to make the plaza shared with everyone.
// The anon key is meant to be public; the database rules in supabase-setup.sql
// make sure people can only edit their own Mii.
window.AVATAR_LOBBY_CONFIG = {
  supabaseUrl: '',      // e.g. 'https://abcdxyz.supabase.co'
  supabaseAnonKey: '',  // the "anon public" / publishable key
  title: 'Plaza',       // name shown at the top
  maxInLobby: 40,       // most recently active Miis shown

  // The same editor the /mii page uses.
  editorUrl: 'https://mii-editor.nekoweb.org/',
  // Community Mii image renderer that draws a Mii from its code.
  renderUrl: 'https://mii-unsecure.ariankordi.net/miis/image.png',
};
