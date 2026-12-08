/* Choix d'une équipe : liste déroulante (datalist) + saisie au clavier avec remplissage automatique.
   Le texte saisi se résout en code d'équipe : nom complet (français ou anglais), code à trois lettres, ou partie du nom si une seule équipe correspond ;
   sans accents ni majuscules. */
(function (root) {
  var NM = root.FTNAMES || (typeof require !== 'undefined' ? require('./ft_names.js') : null);
  var norm = NM.fold;
  // renvoie le code, '' (champ vidé) ou null (texte ambigu ou inconnu)
  function resolve(text, teams) {
    var t = norm(text); if (!t) return '';
    var ex = teams.filter(function (x) { return norm(x.fr) === t || norm(x.en) === t || norm(x.code) === t; }); if (ex.length === 1) return ex[0].code;
    var part = teams.filter(function (x) { return norm(x.fr).indexOf(t) >= 0 || norm(x.en).indexOf(t) >= 0; }); if (part.length === 1) return part[0].code;
    var start = part.filter(function (x) { return norm(x.fr).indexOf(t) === 0 || norm(x.en).indexOf(t) === 0; }); if (start.length === 1) return start[0].code;
    return null;
  }
  function datalist(id, teams, label, esc) { return '<datalist id="' + id + '">' + teams.map(function (x) { return '<option value="' + esc(label(x)) + '"></option>'; }).join('') + '</datalist>'; }
  // équipes de la ligue de la franchise pendant la saison y : league = [code, association, division, première saison, dernière saison]
  // (connect/live_data.js:leagueTeams) ; sans cette liste, les équipes actives (x.active !== 0). Sans l'équipe `own` (adversaire) ;
  // un nom porté par deux codes (ANA et MDA « Anaheim Ducks ») n'apparaît qu'une fois (Gabriel, 2026-12-07)
  // équipe absente de la liste de la ligue : son indicateur actif ; membre sans dernière saison : seulement si elle est encore active
  function inLeague(league, teams, code, y) {
    var tm = teams.filter(function (x) { return x.code === code; })[0], rows = (league || []).filter(function (t) { return t[0] === code; });
    if (!rows.length) return !!tm && tm.active !== 0;
    return rows.some(function (t) { return (t[4] != null || !tm || tm.active !== 0) && (y == null || ((t[3] == null || t[3] <= y) && (t[4] == null || t[4] >= y))); });
  }
  function leagueList(league, teams, y, own) {
    var seen = {};
    return teams.filter(function (x) { if (x.code === own || !inLeague(league, teams, x.code, y) || seen[x.en]) return false; seen[x.en] = 1; return true; });
  }
  var api = { norm: norm, resolve: resolve, datalist: datalist, inLeague: inLeague, leagueList: leagueList };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTTC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Fichier ZIP sans dépendance (format « stored », sans compression) : export d'une franchise (connect/ft_export.js).
   files : [{ name: 'chemin/fichier.csv', data: Uint8Array | string }] → Uint8Array du ZIP. Noms en UTF-8 (bit 11). */
(function (root) {
  var CRC = null;
  function crcTable() { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
  function crc32(u8) { if (!CRC) CRC = crcTable(); var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { return new TextEncoder().encode(s); }
  // date et heure DOS (heure locale)
  function dosTime(d) { return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF; }
  function dosDate(d) { return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF; }
  function zip(files, when) {
    var d = when || new Date(), tm = dosTime(d), dt = dosDate(d), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = utf8(f.name), data = typeof f.data === 'string' ? utf8(f.data) : f.data, crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, tm, true); c.setUint16(14, dt, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (a, p) { return a + p.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    var all = parts.concat(central, [new Uint8Array(e.buffer)]), n = all.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(n), p = 0;
    all.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }
  var api = { zip: zip, crc32: crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTZIP = api;
})(typeof window !== 'undefined' ? window : this);

;/* Export d'une franchise complète (page Franchise) : un CSV par table, réunis dans un ZIP (connect/ft_zip.js).
   Décisions de Gabriel (2026-11-18) : toutes les données de la franchise ; noms des joueurs et des équipes à côté des identifiants ;
   séparateur « ; », décimale selon la langue de l'écran (virgule en français), UTF-8 avec BOM (Excel) ; null = cellule vide ;
   fichiers NN_<table>.csv ; data_issue inclus ; logos des équipes personnalisées en fichiers à part (logos/<CODE>.png).
   Lecture seule par client.readerFor(id) (sb.js) : la franchise exportée n'est PAS rendue active. Sécurité : la franchise doit exister
   (1 ligne), chaque ligne porte son franchise_id, chaque ligne enfant a son parent dans l'export ; sinon arrêt, aucun ZIP. */
(function (root) {
  var Z = root.FTZIP || (typeof require !== 'undefined' ? require('./ft_zip.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('./sync_panel.js') : null);
  // [fichier, table, tri, ajouts] ; ajouts : P = nom et clé du joueur après player_id ; T:<col> = nom d'équipe après un code ; I:<col> = code et nom après un id d'équipe
  var TABLES = [
    ['franchise', 'franchise', 'id', ['-owner_id']], ['team', 'team', 'id', ['-logo']], ['franchise_league_team', 'franchise_league_team', 'id', ['-logo', 'T:team_code']],
    ['player', 'player', 'id', []], ['player_stint', 'player_stint', 'id', ['P']], ['position_change', 'position_change', 'id', ['P']],
    ['skater_season_stats', 'skater_season_stats', 'id', ['P']], ['goalie_season_stats', 'goalie_season_stats', 'id', ['P']],
    ['player_rating', 'player_rating', 'player_id,season', ['P']],
    ['role_assignment', 'role_assignment', 'id', ['P']], ['roster_move', 'roster_move', 'id', ['P']], ['team_season_stats', 'team_season_stats', 'id', []],
    ['standing', 'standing', 'id', ['T:team_code']], ['schedule_game', 'schedule_game', 'season,game_no', ['T:opponent_code']],
    ['playoff_series', 'playoff_series', 'id', ['T:team_a_code', 'T:team_b_code', 'I:winner_team_id']],
    ['stanley_cup_result', 'stanley_cup_result', 'season', ['I:champion_team_id', 'I:finalist_team_id', 'P:conn_smythe_player_id']],
    ['stanley_cup_member', 'stanley_cup_member', 'id', ['P']], ['award_win', 'award_win', 'id', ['A', 'P', 'T:team_code']], ['all_star_selection', 'all_star_selection', 'id', ['P', 'T:team_code']],
    ['historical_award_counts', 'historical_award_counts', 'award_code', ['FLAT']], ['retirement', 'retirement', 'id', ['P', 'T:team_code']],
    ['salary_cap_season', 'salary_cap_season', 'season', []], ['contract', 'contract', 'id', ['P']], ['contract_year', 'contract_year', 'contract_id,season', ['C']],
    ['offer_sheet', 'offer_sheet', 'id', ['P']], ['offer_sheet_pick', 'offer_sheet_pick', 'id', ['T:team_code', 'O']], ['trade', 'trade', 'id', ['T:partner_team_code']],
    ['trade_asset', 'trade_asset', 'trade_id,id', ['TR', 'P', 'I:pick_original_team_id']], ['draft_pick_initial', 'draft_pick_initial', 'draft_year,round,original_team_code', ['T:original_team_code']],
    ['draft_pick', 'draft_pick', 'id', ['T:original_team_code', 'P:selected_player_id']], ['draft_lottery', 'draft_lottery', 'draft_year,pick', ['T:team_code']],
    ['draft_top3', 'draft_top3', 'draft_year,pick', ['I:team_id']], ['draft_pick_value', 'draft_pick_value', 'overall_pick', []], ['data_issue', 'data_issue', 'id', ['P']], ['award', 'award', 'id', []],
    ['league_season_hist', 'league_season_hist', 'season,team_code', []], ['cup_final_hist', 'cup_final_hist', 'season', []]   // 109 : classement réel de la ligue (tables facultatives)
  ];
  var CHILD_PARENT = { contract_year: ['contract_id', 'contract'], trade_asset: ['trade_id', 'trade'], offer_sheet_pick: ['offer_sheet_id', 'offer_sheet'] };
  var GLOBAL = { team: 1, award: 1, franchise: 1 };   // sans franchise_id (team : LNH + équipes personnalisées de cette franchise, filtrées par sb.js)
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fileName(i, name) { return pad(i + 1) + '_' + name + '.csv'; }
  // valeur → texte de cellule ; décimale selon la langue ; guillemets si « ; », « " », saut de ligne ou espace en bordure
  function cell(v, lang) {
    if (v === null || v === undefined) return '';
    var s = typeof v === 'number' ? (lang === 'fr' && !Number.isInteger(v) ? String(v).replace('.', ',') : String(v)) : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[;"\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(rows, lang) {
    var cols = []; rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
    return '﻿' + [cols.join(';')].concat(rows.map(function (r) { return cols.map(function (c) { return cell(r[c], lang); }).join(';'); })).join('\r\n') + '\r\n';
  }
  // insère des colonnes juste après une colonne existante (sinon à la fin)
  function after(row, key, add) { var out = {}, done = false; Object.keys(row).forEach(function (k) { out[k] = row[k]; if (k === key) { Object.keys(add).forEach(function (a) { out[a] = add[a]; }); done = true; } }); if (!done) Object.keys(add).forEach(function (a) { out[a] = add[a]; }); return out; }
  function sorter(spec) { var ks = spec.split(','); return function (a, b) { for (var i = 0; i < ks.length; i++) { var x = a[ks[i]], y = b[ks[i]]; if (x === y) continue; if (x == null) return -1; if (y == null) return 1; return x < y ? -1 : 1; } return 0; }; }
  function dataURLBytes(u) { var m = /^data:[^;,]*(;base64)?,(.*)$/.exec(String(u || '')); if (!m) return null; if (!m[1]) return new TextEncoder().encode(decodeURIComponent(m[2])); var b = typeof atob === 'function' ? atob(m[2]) : Buffer.from(m[2], 'base64').toString('binary'), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
  function ext(u) { var m = /^data:image\/([a-z0-9+]+)/i.exec(String(u || '')); return m ? m[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg') : 'png'; }
  function fail(msg, code) { var e = new Error(msg); e.code = code || 'FT_EXPORT'; return e; }

  // reader : { selectAll(table, query) } d'une seule franchise (client.readerFor(id)) ; fid : son id ; lang : 'fr' | 'en'
  // onStep(i, n) avant chaque table ; renvoie [{ name, data }] (CSV et logos)
  async function build(reader, fid, lang, onStep) {
    var R = {}, n = TABLES.length;
    for (var i = 0; i < n; i++) {
      var tb = TABLES[i]; if (onStep) onStep(i + 1, n);
      var q = 'select=*' + (tb[1] === 'franchise' ? '&id=eq.' + fid : '');
      try { R[tb[1]] = (await reader.selectAll(tb[1], q, { count: true })) || []; }
      catch (e) { if (e && (e.status === 404 || /does not exist|not find|PGRST20[05]/.test(e.message || ''))) R[tb[1]] = []; else { e.table = i + 1; throw e; } }   // table facultative absente
    }
    // sécurité : une seule franchise, la bonne ; aucune ligne d'une autre franchise ; enfants rattachés à un parent exporté
    if (R.franchise.length !== 1 || String(R.franchise[0].id) !== String(fid)) throw fail('franchise ' + fid + ' introuvable pour ce compte', 'FT_EXPORT_SCOPE');
    Object.keys(R).forEach(function (t) { if (GLOBAL[t] || CHILD_PARENT[t]) return; R[t].forEach(function (r) { if ('franchise_id' in r && String(r.franchise_id) !== String(fid)) throw fail(t + ' : ligne d\'une autre franchise', 'FT_EXPORT_SCOPE'); }); });
    R.team.forEach(function (r) { if (r.owner_franchise_id != null && String(r.owner_franchise_id) !== String(fid)) throw fail('team : équipe d\'une autre franchise', 'FT_EXPORT_SCOPE'); });
    Object.keys(CHILD_PARENT).forEach(function (t) { var cp = CHILD_PARENT[t], ids = {}; R[cp[1]].forEach(function (p) { ids[p.id] = 1; }); R[t] = R[t].map(function (r) { var x = Object.assign({}, r); delete x[cp[1]]; return x; }); R[t].forEach(function (r) { if (!ids[r[cp[0]]]) throw fail(t + ' : parent absent de l\'export', 'FT_EXPORT_SCOPE'); }); });
    // dictionnaires
    var P = {}, PK = {}; R.player.forEach(function (p) { P[p.id] = p; if (p.legacy_key) PK[p.legacy_key] = p; });
    var TC = {}, TI = {}; R.team.forEach(function (x) { TI[x.id] = x; TC[x.code] = x; });
    var tname = function (code) { var x = TC[code]; return x ? (lang === 'fr' ? x.name_fr || x.name_en : x.name_en || x.name_fr) || '' : ''; };
    var AW = {}; R.award.forEach(function (a) { AW[a.id] = a.code; });
    var CT = {}; R.contract.forEach(function (c) { CT[c.id] = c; }); var TRD = {}; R.trade.forEach(function (x) { TRD[x.id] = x; }); var OS = {}; R.offer_sheet.forEach(function (x) { OS[x.id] = x; });
    var files = [];
    TABLES.forEach(function (tb, i) {
      var rows = R[tb[1]].slice().sort(sorter(tb[2])), adds = tb[3];
      if (adds.indexOf('FLAT') >= 0) {      // honneurs d'avant la franchise : une ligne par joueur au lieu du JSON
        var flat = []; rows.forEach(function (r) { var c = typeof r.counts === 'string' ? JSON.parse(r.counts) : r.counts || {}; Object.keys(c).sort().forEach(function (k) { flat.push({ franchise_id: r.franchise_id, award_code: r.award_code, player_key: k, player_name: PK[k] ? PK[k].full_name : '', count: c[k] }); }); });
        files.push({ name: fileName(i, tb[0]), data: csv(flat, lang) }); return;
      }
      rows = rows.map(function (r0) {
        var r = Object.assign({}, r0);
        adds.forEach(function (a) {
          if (a[0] === '-') { var col = a.slice(1); if (col === 'logo' && r.logo) files.push({ name: 'logos/' + (r.code || r.team_code || r.id) + '.' + ext(r.logo), data: dataURLBytes(r.logo) || new Uint8Array(0) }); delete r[col]; }
          else if (a === 'P' || a.indexOf('P:') === 0) {
            var pc = a === 'P' ? 'player_id' : a.slice(2), p = P[r[pc]] || (a === 'P' && r.player_key ? PK[r.player_key] : null), base = pc.replace(/_id$/, '');
            var add = {}; add[base + '_name'] = p ? p.full_name : ''; if (a === 'P' && !('player_key' in r)) add.player_key = p ? p.legacy_key : '';
            r = after(r, pc in r ? pc : 'player_key', add);
          }
          else if (a.indexOf('T:') === 0) { var c = a.slice(2), o = {}; o[c.replace(/_code$/, '') + '_name'] = r[c] ? tname(r[c]) : ''; r = after(r, c, o); }
          else if (a.indexOf('I:') === 0) { var ic = a.slice(2), tm = TI[r[ic]], o2 = {}, b2 = ic.replace(/_id$/, ''); o2[b2 + '_code'] = tm ? tm.code : ''; o2[b2 + '_name'] = tm ? tname(tm.code) : ''; r = after(r, ic, o2); }
          else if (a === 'A') r = after(r, 'award_id', { award_code: AW[r.award_id] || '' });
          else if (a === 'C') { var ct = CT[r.contract_id]; r = after(r, 'contract_id', { player_id: ct ? ct.player_id : null, player_name: ct && P[ct.player_id] ? P[ct.player_id].full_name : '' }); }
          else if (a === 'O') { var os = OS[r.offer_sheet_id]; r = after(r, 'offer_sheet_id', { player_id: os ? os.player_id : null, player_name: os && P[os.player_id] ? P[os.player_id].full_name : '' }); }
          else if (a === 'TR') { var td = TRD[r.trade_id]; r = after(r, 'trade_id', { traded_on: td ? td.traded_on : null }); }
        });
        return r;
      });
      files.push({ name: fileName(i, tb[0]), data: csv(rows, lang) });
    });
    return files;
  }
  // page Franchise : app.state.exp[fid] = { st: 'run', i, n } → { st: 'done', file } | { st: 'fail', i } | { st: 'login' } ; onUpdate() redessine
  async function run(client, app, fid, onUpdate) {
    var st = app.state, f = app.franchiseList().filter(function (x) { return +x.id === +fid; })[0];
    st.exp = st.exp || {};
    if (!client || !client.signedIn || !client.signedIn() || !f) { st.exp[fid] = { st: 'login' }; onUpdate(); return false; }
    var cur = 0; st.exp[fid] = { st: 'run', i: 0, n: TABLES.length }; onUpdate();
    try {
      var files = await build(client.readerFor(+fid), +fid, st.lang, function (i, n) { cur = i; st.exp[fid] = { st: 'run', i: i, n: n }; onUpdate(); });
      var name = app.expName(f), bytes = Z.zip(files);
      if (typeof document !== 'undefined') FTP.download(name, bytes, 'application/zip');
      st.exp[fid] = { st: 'done', file: name, bytes: bytes }; onUpdate(); return true;
    } catch (e) { st.exp[fid] = { st: 'fail', i: e.table || cur || 1, err: e.message }; onUpdate(); return false; }
  }
  var api = { TABLES: TABLES, build: build, run: run, csv: csv, cell: cell };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTEXPORT = api;
})(typeof window !== 'undefined' ? window : this);

;/* Page « Franchise et historique » : choix de l'équipe et de la première saison, lancement de l'importation automatique de l'historique
   (Hockey-Reference, faite par la base Supabase elle-même) et suivi de l'avancement. */
(function (root) {
  var TC = root.FTTC || (typeof require !== 'undefined' ? require('../connect/team_combo.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var LOGO = root.FTLOGO || (typeof require !== 'undefined' ? require('../connect/ft_logo.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var FSN = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var FH = root.FTHELP || (typeof require !== 'undefined' ? require('../connect/ft_help.js') : null);
  function FE() { return root.FTERR || require('../connect/ft_errors.js'); }   // refus SQL par code FTnnn (dette n° 25)
  var SVG = function (d, c) { return '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + d + '</svg>'; };
  var ICON_ADD = SVG('<path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
      ICON_DL = SVG('<path d="M8 2.5v7.5M4.5 6.8 8 10.2l3.5-3.4M3 13.2h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
      ICON_OK = SVG('<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8.2 7 10.2l4-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 'st'),
      ICON_ERR = SVG('<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', 'st'),
      ICON_LOCK = SVG('<rect x="3.2" y="7" width="9.6" height="6.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/>', 'st'),
      ICON_NEW = SVG('<rect x="1.8" y="1.8" width="12.4" height="12.4" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5v6M5 8h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', 'st');
  var esc = TX.esc;

  function makeSetupApp(DATA, store) {
    var sync = { user: null, busy: false, msg: '', level: '' };
    var state = { custom: [], divs: {}, form: null, showLeague: false, dropped: null, lang: 'fr', team: '', first: (DATA.franchise && DATA.franchise.first) || 2024, job: null, favLang: (DATA.franchise && DATA.franchise.locale) || 'fr', games: (DATA.franchise && DATA.franchise.games) || 82,
      creating: false, saved: null, quota: null, exp: {}, createErr: null };     // plusieurs franchises (maquette docs/maquettes/franchises_multiples.html) : mode création, plafond {used, max}, export par franchise
    function t(key, short) { var e = DATA.labels[key]; if (!e) return key; var v = e[state.lang] || e.en || [key, key]; return short && v[1] ? v[1] : v[0]; }
    function fmt(k, p) { return TX.fill(t(k), p); }
    function say(level, k, p, txt) { sync.level = level; sync.msg = txt != null ? txt : fmt(k, p); }   // txt : message déjà traduit (FTERR)
    // erreur du serveur : code FT0xx (migration 120, e.details en paramètres) → libellé dans la langue de l'écran ; autre refus : texte du serveur
    // dans setup.err_refused ; erreur réseau ou de session : sb.failed (2026-12-08)
    var ERR = { FT005: ['sb.login_needed'], FT006: ['setup.games_invalid'], FT007: ['setup.year_invalid', function (d) { return [d.min, curSeason()]; }],
      FT008: ['setup.cu_err_code'], FT009: ['setup.cu_err_code_used'], FT010: ['setup.cu_err_name'], FT011: ['setup.cu_err_color'], FT012: ['setup.cu_err_logo'],
      FT013: ['setup.cu_err_replaces'], FT014: ['setup.cu_err_hist_franchise'], FT015: ['setup.cu_err_division'], FT016: ['setup.cu_err_size'],
      FT017: ['setup.cu_err_conf', function (d) { return [d.east, d.west]; }], FT018: ['setup.team_dropped', function (d) { return [teamName(d.team), sl(d.season)]; }],
      FT019: ['setup.err_import_running'], FT020: ['setup.err_no_history'], FT021: ['setup.cu_err_hist_replaced'] };
    function fail(e) {
      var fx = e && e.code !== 'FT005' && !(e.code === 'FT011' && e.details && +e.details.color === 3) ? null : FE().text(e, t, { sl: sl });   // FT005 étendu (écritures) et couleur 3 : FTERR
      if (fx) { say('bad', null, null, fx); return; }
      var m = e && ERR[e.code]; if (m) { say('bad', m[0], m[1] ? m[1](e.details || {}) : []); return; }
      var tx = FE().text(e, t, { sl: sl }); if (tx) { say('bad', null, null, tx); return; }   // FT022 à FT088 (migration 123)
      if (e && e.status >= 400 && e.status < 500 && e.code && e.code !== 'FT_SESSION_EXPIRED') { say('bad', 'setup.err_refused', [String(e.message || '').replace(/[\s.]+$/, '')]); return; }
      say('bad', 'sb.failed', [e && e.message]);
    }
    function setField(k, v) {
      if (k === 'team') state.team = String(v).trim().toUpperCase(); else if (k === 'first') { var prevFirst = state.first; state.first = parseInt(v, 10) || state.first; if (state.first !== prevFirst) resetLeague(); state.dropped = null; if (!DATA.hasFranchise && state.team && !inLeague(state.team, state.first)) { state.dropped = teamName(state.team, leagueRows(Math.min(Math.max(state.first, 2014), curSeason())).filter(function (r) { return r.team_code === state.team; })[0] || (DATA.league || []).filter(function (r) { return r.team_code === state.team; })[0]); state.team = ''; } }
      else if (k === 'games') state.games = parseInt(v, 10) || 0;
      else if (k === 'lang' && (v === 'fr' || v === 'en')) { state.favLang = v; state.lang = v; }     // la langue favorite devient aussi la langue affichée
    }
    function gamesOk() { return state.games >= 20 && state.games <= 84 && state.games % 2 === 0; }
    // Matchs par saison : enregistré dans la franchise (la création le reçoit directement)
    async function saveGames(client) {
      if (!gamesOk()) { say('bad', 'setup.games_invalid'); return false; }
      if (!DATA.hasFranchise || !DATA.franchise || !DATA.franchise.id) return true;
      try { await client.rest('PATCH', 'franchise?id=eq.' + DATA.franchise.id, { headers: { Prefer: 'return=minimal' }, body: { games_per_season: state.games } }); DATA.franchise.games = state.games; say('ok', 'setup.games_saved'); return true; }
      catch (e) { fail(e); return false; }
    }
    // Langue favorite : enregistrée dans la franchise (langue d'ouverture sur un nouvel appareil)
    async function saveLang(client) {
      if (!DATA.hasFranchise || !DATA.franchise || !DATA.franchise.id) return true;      // franchise pas encore créée : enregistrée à la création
      try { await client.rest('PATCH', 'franchise?id=eq.' + DATA.franchise.id, { headers: { Prefer: 'return=minimal' }, body: { ui_locale: state.favLang } }); DATA.franchise.locale = state.favLang; say('ok', 'setup.language_saved'); return true; }
      catch (e) { fail(e); return false; }
    }
    function counts() { var p = (state.job && state.job.pages) || {}, total = 0; Object.keys(p).forEach(function (k) { total += p[k]; }); return { total: total, done: (p.done || 0) + (p.skipped || 0) }; }
    function active() { return !!(state.job && (state.job.status === 'queued' || state.job.status === 'running')); }
    function hasJob() { return !!(state.job && state.job.id); }
    async function rpc(client, name, body) {
      try { return (await client.rest('POST', 'rpc/' + name, { body: body || {} })).data; }
      catch (e) {      // migration 50 pas encore exécutée : ancienne fonction sans p_franchise_id (une seule franchise par compte)
        if (!(body && 'p_franchise_id' in body) || !(e.code === 'PGRST202' || /p_franchise_id|Could not find the function/i.test(e.message || ''))) throw e;
        var b = Object.assign({}, body); delete b.p_franchise_id; return (await client.rest('POST', 'rpc/' + name, { body: b })).data;
      }
    }

    async function poll(client) {
      if (state.creating) return state.job;      // mode création : l'importation affichée serait celle de la franchise précédente
      try { state.job = await rpc(client, 'hr_status', { p_franchise_id: client.franchiseId() }); } catch (e) { fail(e); }
      return state.job;
    }
    async function loadLeague(client) {
      var rows = await client.select('league_format', 'select=team_code,season_from,season_to,name_en,name_fr,conference,division&order=season_from,team_code'); if (rows.length) DATA.league = rows;
    }
    // ligne de la table franchise → objet de la page (même forme que franchiseInfo de connect/live_data.js)
    function franchiseOf(x) { return { id: x.id, name: x.name, code: x.abbreviation, colors: [x.color_primary, x.color_secondary, x.color_tertiary], first: x.first_season_start_year, current: x.current_season_start_year }; }
    async function refreshFranchise(client) {
      await loadLeague(client);
      // franchise active seulement ; juste après une création (aucune active), la franchise créée devient la franchise active
      var known = {}; (DATA.franchiseIds || []).forEach(function (id) { known[id] = 1; });
      var all = await client.select('franchise', 'select=*&order=id'), fid = client.franchiseId();
      if (fid == null) { var created = all.filter(function (x) { return !known[x.id]; }); if (created.length === 1) { fid = created[0].id; client.setFranchise(fid); if (store) store.set('ft_franchise', String(fid)); } }
      DATA.franchiseIds = all.map(function (x) { return x.id; });
      DATA.franchises = all.map(franchiseOf);
      var f = all.filter(function (x) { return x.id === fid; })[0];
      if (f) { DATA.franchise = Object.assign(franchiseOf(f), { locale: f.ui_locale, games: f.games_per_season || 82 }); DATA.hasFranchise = true; state.first = f.first_season_start_year; state.games = f.games_per_season || 82; }
    }
    // ---- plusieurs franchises par compte (migration 75) : plafond, mode création, export ----
    // plafond du compte : {used, max} ; null = migration 75 absente ou non connecté (ni compteur ni bouton)
    // les données de la page ne portent que la franchise active : dès que le compte en a plusieurs, la liste est lue ici (tuiles de choix)
    async function loadQuota(client) {
      try { var q = await client.rest('POST', 'rpc/ft_franchise_quota', { body: {} }); q = q && q.data; state.quota = q && q.max ? { used: +q.used || 0, max: +q.max } : null; } catch (e) { state.quota = null; }
      if (needsList()) {
        DATA.listTried = true;   // une tentative par jeu de données (rechargement compris) : jamais de boucle si la lecture échoue
        var all = await client.select('franchise', 'select=id,name,abbreviation,color_primary,color_secondary,color_tertiary,first_season_start_year,current_season_start_year&order=id'); DATA.franchiseIds = all.map(function (x) { return x.id; }); DATA.franchises = all.map(franchiseOf);
      }
      return state.quota;
    }
    function needsList() { return !!(state.quota && state.quota.used > 1 && !DATA.listTried && (DATA.franchises || []).length !== state.quota.used); }
    function canCreate() { return !!(state.quota && state.quota.used < state.quota.max); }
    // « Nouvelle franchise » : la page passe en mode création ; la franchise active est mise de côté (rien n'est écrit dans la base)
    function openNew() {
      if (state.creating || !canCreate()) return false;
      state.saved = { franchise: DATA.franchise, has: DATA.hasFranchise, first: state.first, games: state.games, job: state.job };
      DATA.franchise = null; DATA.hasFranchise = false;       // saveGames / saveLang n'écrivent plus dans la franchise précédente
      state.creating = true; state.createErr = null; state.team = ''; state.dropped = null; state.first = curSeason(); state.games = 82; state.job = null; resetLeague(); state.showLeague = false;
      return true;
    }
    // « Annuler » : retour à la franchise précédente, telle qu'elle était
    function cancelNew() {
      if (!state.creating) return false; var s = state.saved || {};
      DATA.franchise = s.franchise || null; DATA.hasFranchise = !!s.has; state.first = s.first || state.first; state.games = s.games || 82; state.job = s.job || null;
      state.creating = false; state.saved = null; state.createErr = null; state.team = ''; resetLeague(); return true;
    }
    // Export d'une franchise : un CSV par table, réunis dans un ZIP (connect/ft_zip.js, sans dépendance) ; état par franchise dans state.exp[id]
    //   { st: 'run', i, n } → « table i sur n » ; { st: 'done', file } ; { st: 'fail', i } ; { st: 'login' }
    function expName(f) { return 'franchise_' + f.code + '_' + f.first + '-' + (f.current + 1) + '.zip'; }
    function expHTML(f) {
      var x = state.exp[f.id] || {}, run = x.st === 'run', sid = 'fra-exp-' + f.id, ic = { done: ICON_OK, fail: ICON_ERR, login: ICON_ERR }[x.st] || '';
      var h = '<div class="fra-x"><button type="button" class="btn small fra-exp" data-setup="export" data-fid="' + f.id + '"' + (run ? ' aria-disabled="true"' : '') + ' aria-describedby="' + (x.st ? sid : 'fra-exp-note') + '">' + ICON_DL + esc(t('setup.export')) + '</button>';
      if (run) h += '<p class="fra-exp-st" id="' + sid + '" role="status"><span class="bar" aria-hidden="true"><span style="width:' + Math.round(100 * x.i / x.n) + '%"></span></span><span class="muted">' + esc(fmt('setup.export_prep', [x.i, x.n])) + '</span></p>';
      else if (x.st) h += '<p class="fra-exp-st ' + (x.st === 'done' ? 'ok' : 'bad') + '" id="' + sid + '" role="status">' + ic + '<span>' + esc(x.st === 'done' ? fmt('setup.export_done', [x.file]) : x.st === 'fail' ? fmt('setup.export_fail', [x.i]) : t('setup.export_login')) + '</span></p>';
      return h + '</div>';
    }
    function expNoteHTML() { return '<p class="note muted" id="fra-exp-note">' + esc(t('setup.export_note')) + '</p>'; }     // une seule fois sous les tuiles (décrit chaque bouton d'export)
    // compteur « Franchises : 1 sur 3 » et bouton « Nouvelle franchise » ; plafond atteint : bouton inactif (aria-disabled, reste au clavier) + explication
    function newRowHTML() {
      var q = state.quota; if (!q) return '';
      var full = q.used >= q.max, pips = q.max <= 10 ? '<span class="fra-pips" aria-hidden="true">' + Array.apply(null, Array(q.max)).map(function (x, i) { return '<i' + (i < q.used ? ' class="on"' : '') + '></i>'; }).join('') + '</span>' : '';
      return '<div class="fra-new"><span class="fra-cnt">' + pips + '<span>' + esc(fmt('setup.new_count', [q.used, q.max])) + '</span></span>' +
        '<button type="button" class="btn fra-add" data-setup="new-open"' + (full ? ' aria-disabled="true" aria-describedby="fra-full"' : '') + '>' + ICON_ADD + esc(t('setup.new_btn')) + '</button></div>' +
        (full ? '<p class="note fra-full" id="fra-full">' + ICON_LOCK + '<span>' + esc(fmt('setup.new_full', [q.used, q.max])) + '</span></p>' : '');
    }
    // ---- format de la ligue selon l'année de début (2014-15 et après) ----
    var DIVS = ['ATL', 'MET', 'CEN', 'PAC'];
    function curSeason() { var d = new Date(); return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; }     // la saison commence en octobre : de juillet à juin
    function leagueOn() { return !!(DATA.league && DATA.league.length); }
    function leagueRows(season) { return (DATA.league || []).filter(function (r) { return r.season_from <= season && (r.season_to == null || r.season_to >= season); }); }
    function teamName(code, row) { var tm = (DATA.teams || []).filter(function (x) { return x.code === code; })[0] || {}; return state.lang === 'fr' ? ((row && row.name_fr) || tm.fr || (row && row.name_en) || tm.en || code) : ((row && row.name_en) || tm.en || code); }
    function seasonChoices() { var out = [], y = curSeason(); for (; y >= 2014; y--) out.push(y); return out; }
    // bornes de l'année de début [min, max] : ligue chargée (format dès 2014-15, db/120 FT007) jusqu'à la saison en cours ; sinon 1917 à 2100 (ou la 1re saison de la franchise)
    function yearBounds() { if (DATA.hasFranchise && DATA.franchise) return [1917, DATA.franchise.first]; return leagueOn() ? [2014, curSeason()] : [1917, 2100]; }
    function yearOk() { var y = state.first, b = yearBounds(); return y >= b[0] && y <= b[1]; }
    var sl = FSN.label;
    // ---- ligue personnalisée : équipes ajoutées ou remplacées, historique rattaché, divisions ----
    var CODE_RE = /^[A-Z]{3}$/, HEX_RE = /^#[0-9A-Fa-f]{6}$/;
    function allCodes() { return (DATA.teams || []).map(function (x) { return x.code; }); }
    function teamRec(code) { return (DATA.teams || []).filter(function (x) { return x.code === code; })[0]; }
    function replacedCodes() { return state.custom.filter(function (c) { return c.mode === 'replace'; }).map(function (c) { return c.replaces; }); }
    function customByCode(code) { return state.custom.filter(function (c) { return c.code === code; })[0]; }
    function baseDivision(code, season) { var c = customByCode(code); if (c) return c.division; var r = leagueRows(season).filter(function (x) { return x.team_code === code; })[0]; return r ? r.division : null; }
    function confOf(div) { return div === 'ATL' || div === 'MET' ? 'EAST' : 'WEST'; }
    // équipes de la ligue pour la saison : équipes de la LNH (moins les remplacées) + équipes personnalisées, divisions modifiées incluses
    function leagueTeams(season) {
      var rep = replacedCodes(), std = leagueRows(season).filter(function (r) { return rep.indexOf(r.team_code) < 0; }).map(function (r) { var d = state.divs[r.team_code] || r.division; return { code: r.team_code, name: teamName(r.team_code, r), conference: confOf(d), division: d, custom: false }; });
      var cus = state.custom.map(function (c) { var d = state.divs[c.code] || c.division; return { code: c.code, name: state.lang === 'fr' ? (c.name_fr || c.name_en) : (c.name_en || c.name_fr), conference: confOf(d), division: d, custom: true, logo: c.logo || '' }; });
      return std.concat(cus);
    }
    function inLeague(code, season) { if (customByCode(code)) return true; if (replacedCodes().indexOf(code) >= 0) return false; return !leagueOn() || leagueRows(season).some(function (r) { return r.team_code === code; }); }
    // franchises qui ont quitté la ligue cette année-là (leur historique peut être rattaché à une nouvelle équipe)
    function defunctFranchises(season) {
      var live = {}; leagueRows(season).forEach(function (r) { if (replacedCodes().indexOf(r.team_code) < 0) { var t = teamRec(r.team_code); live[(t && t.fc) || r.team_code] = 1; } });
      return (DATA.teams || []).filter(function (t) { return t.fc && t.fc === t.code && t.active === 0 && !live[t.code]; }).map(function (t) { return { code: t.code, name: state.lang === 'fr' ? t.fr : t.en }; });
    }
    function divCounts(season) { var o = { ATL: 0, MET: 0, CEN: 0, PAC: 0 }; leagueTeams(season).forEach(function (x) { o[x.division]++; }); return o; }
    function newForm() { return { mode: 'add', replaces: '', history: 'none', franchise: '', name_fr: '', name_en: '', city_fr: '', city_en: '', code: '', color_1: '#1f4e9c', color_2: '#c8102e', color_3: '', logo: '', division: 'CEN', mine: false, err: null }; }
    function openForm() { state.form = newForm(); state.showLeague = true; }
    function setForm(k, v) {
      var f = state.form; if (!f) return; f[k] = k === 'code' ? String(v).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) : v; f.err = null;
      if (k === 'mode' && v === 'add' && f.history === 'replaced') f.history = 'none';
      if ((k === 'replaces' || k === 'mode') && f.mode === 'replace' && f.replaces) { var d = baseDivision(f.replaces, state.first); if (d) f.division = d; }
    }
    function validateForm(f) {
      var code = String(f.code || '').toUpperCase();
      if (!CODE_RE.test(code)) return 'setup.cu_err_code';
      if (allCodes().indexOf(code) >= 0 || customByCode(code)) return 'setup.cu_err_code_used';
      if (!String(f.name_fr || '').trim() && !String(f.name_en || '').trim()) return 'setup.cu_err_name';
      if (!HEX_RE.test(f.color_1 || '') || !HEX_RE.test(f.color_2 || '') || (f.color_3 && !HEX_RE.test(f.color_3))) return 'setup.cu_err_color';
      if (f.mode === 'replace') { if (!f.replaces || replacedCodes().indexOf(f.replaces) >= 0 || !leagueRows(state.first).some(function (r) { return r.team_code === f.replaces; })) return 'setup.cu_err_replaces'; }
      if (f.history === 'replaced' && f.mode !== 'replace') return 'setup.cu_err_hist_replaced';
      if (f.history === 'franchise' && !defunctFranchises(state.first).some(function (x) { return x.code === f.franchise; })) return 'setup.cu_err_hist_franchise';
      if (DIVS.indexOf(f.division) < 0) return 'setup.cu_err_division';
      if ((f.logo || '').length > 200000) return 'setup.cu_err_logo';
      return null;
    }
    function setFormLogo(dataUrl) { var f = state.form; if (!f) return false; if (dataUrl && !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(dataUrl)) { f.err = 'setup.cu_err_logo'; return false; } if ((dataUrl || '').length > 200000) { f.err = 'setup.cu_err_logo'; return false; } f.logo = dataUrl || ''; f.err = null; return true; }
    function saveForm() {
      var f = state.form; if (!f) return false; var err = validateForm(f); if (err) { f.err = err; return false; }
      var code = f.code.toUpperCase(), nf = String(f.name_fr || '').trim(), ne = String(f.name_en || '').trim();
      state.custom.push({ code: code, name_fr: nf || ne, name_en: ne || nf, city_fr: String(f.city_fr || '').trim() || String(f.city_en || '').trim(), city_en: String(f.city_en || '').trim() || String(f.city_fr || '').trim(),
        color_1: f.color_1, color_2: f.color_2, color_3: f.color_3 || '', logo: f.logo || '', mode: f.mode, replaces: f.mode === 'replace' ? f.replaces : '', history: f.history === 'franchise' ? f.franchise : f.history, division: f.division });
      if (f.mine) { state.team = code; state.dropped = null; }
      state.form = null; return true;
    }
    function removeCustom(code) { state.custom = state.custom.filter(function (c) { return c.code !== code; }); delete state.divs[code]; if (state.team === code) state.team = ''; }
    function setDivision(code, div) { if (DIVS.indexOf(div) < 0) return; if (div === baseDivision(code, state.first)) delete state.divs[code]; else state.divs[code] = div; }
    function resetDivisions() { state.divs = {}; }
    function hasHistory() { var c = customByCode(state.team); return !c || c.history !== 'none'; }
    function payload() {
      var p = { p_team: state.team, p_first_season: state.first, p_games: state.games };
      if (state.custom.length) p.p_custom = state.custom.map(function (c) { return { code: c.code, name_en: c.name_en, name_fr: c.name_fr, city_en: c.city_en, city_fr: c.city_fr, color_1: c.color_1, color_2: c.color_2, color_3: c.color_3, logo: c.logo, mode: c.mode, replaces: c.replaces || null, history: c.history, division: c.division }; });
      var ov = {}; Object.keys(state.divs).forEach(function (code) { if (state.divs[code] !== baseDivision(code, state.first)) ov[code] = state.divs[code]; }); if (Object.keys(ov).length) p.p_divisions = ov;
      return p;
    }
    // équipes proposées dans le menu (avec saisie au clavier) : celles de la ligue de l'année choisie, équipes personnalisées comprises
    function teamChoices() { return leagueOn() ? leagueTeams(state.first).map(function (x) { return { code: x.code, fr: x.name, en: x.name }; }) : DATA.teams.filter(function (x) { return x.active !== 0; }).map(function (x) { return { code: x.code, fr: x.fr, en: x.en }; }); }
    // Aperçu : l'en-tête prend les couleurs (et le logo) de l'équipe choisie, y compris une équipe personnalisée, avant même la création
    function preview() {
      if (DATA.hasFranchise || !state.team) return null;
      var c = customByCode(state.team), tm = teamRec(state.team);
      if (c) return { colors: [c.color_1, c.color_2].concat(HEX_RE.test(c.color_3 || '') ? [c.color_3] : []), team: c.code, logo: c.logo || '' };
      return tm && HEX_RE.test(tm.c1 || '') ? { colors: [tm.c1, HEX_RE.test(tm.c2 || '') ? tm.c2 : tm.c1].concat(HEX_RE.test(tm.c3 || '') ? [tm.c3] : []), team: tm.code, logo: '' } : null;
    }
    function confCounts() { var o = { EAST: 0, WEST: 0 }; leagueTeams(state.first).forEach(function (x) { o[x.conference]++; }); return o; }
    function lotterySize() { return leagueTeams(state.first).length >= 32 ? 16 : 15; }
    // 16 équipes aux séries : 8 par conférence, donc au moins 8 équipes dans chaque conférence
    function conferencesOk() { var c = confCounts(); return c.EAST >= 8 && c.WEST >= 8; }
    function leagueSizeOk() { if (!leagueOn()) return true; var n = leagueTeams(state.first).length; return n >= 16 && n <= 40 && conferencesOk(); }
    function resetLeague() { state.custom = []; state.divs = {}; state.form = null; }

    function modeText(c) { return t(c.mode === 'replace' ? 'setup.cu_mode_replace_short' : 'setup.cu_mode_add_short') + (c.mode === 'replace' ? ' ' + teamName(c.replaces) : ''); }
    function histText(c) { if (c.history === 'none') return t('setup.cu_hist_none_short'); if (c.history === 'replaced') return fmt('setup.cu_hist_replaced_short', [teamName(c.replaces)]); return fmt('setup.cu_hist_franchise_short', [teamName(c.history)]); }
    function formHTML() {
      var f = state.form, std = leagueRows(state.first).filter(function (r) { return replacedCodes().indexOf(r.team_code) < 0; }).map(function (r) { return { code: r.team_code, name: teamName(r.team_code, r) }; }).sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); }), def = defunctFranchises(state.first);
      var inp = function (k, lbl, extra) { return '<label class="fld">' + esc(t(lbl)) + '<input data-cf="' + k + '" value="' + esc(f[k]) + '" autocomplete="off"' + (extra || '') + '></label>'; };
      // couleur 3 facultative (phase 4d) : vide = sélecteur hachuré ; aperçu de l'en-tête avec la règle onColor de live_mount.js
      var col = function (k, lbl, opt) { var on = HEX_RE.test(f[k] || ''); return '<label class="fld col' + (opt ? ' opt' : '') + '">' + esc(t(lbl)) + '<span class="colrow' + (on ? '' : ' unset') + '"><input type="color" data-cf="' + k + '" value="' + esc(on ? f[k] : '#000000') + '"' + (opt ? ' aria-describedby="cu-c3-hint"' : '') + '><input data-cf="' + k + '" value="' + esc(f[k]) + '" maxlength="7" aria-label="' + esc(t(lbl)) + '"></span></label>'; };
      var LM = (typeof FTLM !== 'undefined' && FTLM) || null, fg = LM && HEX_RE.test(f.color_1 || '') ? LM.onColor(f.color_1, f.color_3) : '#FFFFFF';
      var prev = '<div class="cu-prev"><span class="lbl">' + esc(t('setup.cu_preview')) + '</span><span class="cu-bar" style="background:' + esc(HEX_RE.test(f.color_1 || '') ? f.color_1 : '#777777') + ';color:' + fg + ';box-shadow:inset 0 -4px 0 ' + esc(HEX_RE.test(f.color_2 || '') ? f.color_2 : 'transparent') + '"><b>' + esc((state.lang === 'en' ? f.name_en : f.name_fr) || t('setup.cu_title')) + '</b><span>' + esc(f.code || '') + '</span></span></div>';
      var h = '<div class="cust-form"><h4>' + esc(t('setup.cu_title')) + '</h4>';
      h += '<fieldset><legend>' + esc(t('setup.cu_q1')) + '</legend><label><input type="radio" name="cf-mode" data-cf="mode" value="add"' + (f.mode === 'add' ? ' checked' : '') + '> ' + esc(t('setup.cu_mode_add')) + '</label> <label><input type="radio" name="cf-mode" data-cf="mode" value="replace"' + (f.mode === 'replace' ? ' checked' : '') + '> ' + esc(t('setup.cu_mode_replace')) + '</label>';
      if (f.mode === 'replace') h += '<label class="fld">' + esc(t('setup.cu_replaces')) + '<select data-cf="replaces"><option value="">' + esc(t('setup.team_ph')) + '</option>' + std.map(function (x) { return '<option value="' + esc(x.code) + '"' + (f.replaces === x.code ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>';
      h += '</fieldset><fieldset><legend>' + esc(t('setup.cu_q2')) + '</legend><label><input type="radio" name="cf-hist" data-cf="history" value="none"' + (f.history === 'none' ? ' checked' : '') + '> ' + esc(t('setup.cu_hist_none')) + '</label>' +
        (f.mode === 'replace' ? ' <label><input type="radio" name="cf-hist" data-cf="history" value="replaced"' + (f.history === 'replaced' ? ' checked' : '') + '> ' + esc(f.replaces ? fmt('setup.cu_hist_replaced', [teamName(f.replaces)]) : t('setup.cu_hist_replaced_any')) + '</label>' : '') +
        (def.length ? ' <label><input type="radio" name="cf-hist" data-cf="history" value="franchise"' + (f.history === 'franchise' ? ' checked' : '') + '> ' + esc(t('setup.cu_hist_franchise')) + '</label>' : '<p class="note muted">' + esc(t('setup.cu_hist_no_defunct')) + '</p>');
      if (f.history === 'franchise') h += '<label class="fld">' + esc(t('setup.cu_franchise')) + '<select data-cf="franchise"><option value="">' + esc(t('setup.team_ph')) + '</option>' + def.map(function (x) { return '<option value="' + esc(x.code) + '"' + (f.franchise === x.code ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>';
      h += '<p class="note muted">' + esc(t('setup.cu_hist_note')) + '</p></fieldset>';
      h += '<div class="cust-grid">' + inp('name_fr', 'setup.cu_name_fr') + inp('name_en', 'setup.cu_name_en') + inp('city_fr', 'setup.cu_city_fr') + inp('city_en', 'setup.cu_city_en') + inp('code', 'setup.cu_code', ' maxlength="3" style="text-transform:uppercase"') + col('color_1', 'setup.cu_color1') + col('color_2', 'setup.cu_color2') + col('color_3', 'setup.cu_color3', true) + '</div>';
      h += '<p class="cu-c3hint note muted" id="cu-c3-hint">' + esc(t('setup.cu_color3_hint')) + '</p>' + prev;
      h += '<p class="note muted">' + esc(t('setup.cu_names_note')) + '</p>';
      h += '<div class="cust-grid"><label class="fld">' + esc(t('setup.cu_logo')) + '<input type="file" id="cust-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml"></label>' + (f.logo ? '<span class="logo-prev"><img src="' + esc(f.logo) + '" alt=""></span>' : '') +
        '<label class="fld">' + esc(t('setup.cu_division')) + '<select data-cf="division">' + DIVS.map(function (d) { return '<option value="' + d + '"' + (f.division === d ? ' selected' : '') + '>' + esc(t('setup.div_' + d)) + '</option>'; }).join('') + '</select></label></div>';
      h += '<label class="chk"><input type="checkbox" data-cf="mine"' + (f.mine ? ' checked' : '') + '> ' + esc(t('setup.cu_mine')) + '</label>';
      if (f.err) h += '<p class="bad">' + esc(t(f.err)) + '</p>';
      return h + '<div class="acts left"><button class="btn" data-setup="cust-save">' + esc(t('setup.cu_save')) + '</button><button class="btn ghost" data-setup="cust-cancel">' + esc(t('setup.cu_cancel')) + '</button></div></div>';
    }
    function divisionsHTML() {
      var lt = leagueTeams(state.first), counts = divCounts(state.first), h = '<h4>' + esc(t('setup.cu_divs_title')) + '</h4><p class="note muted">' + esc(t('setup.cu_divs_note')) + '</p><div class="divs">';
      DIVS.forEach(function (d) {
        var g = lt.filter(function (x) { return x.division === d; }).sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); });
        h += '<div class="div"><h5>' + esc(t('setup.div_' + d)) + ' <span class="cnt">' + counts[d] + '</span></h5>' + g.map(function (x) { return '<label class="dv' + (x.custom ? ' cust' : '') + (state.divs[x.code] ? ' moved' : '') + '"><span>' + esc(x.name) + '</span><select data-div="' + esc(x.code) + '" aria-label="' + esc(x.name) + '">' + DIVS.map(function (o) { return '<option value="' + o + '"' + (o === d ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div>';
      });
      return h + '</div>' + (Object.keys(state.divs).length ? '<div class="acts left"><button class="btn ghost" data-setup="divs-reset">' + esc(t('setup.cu_divs_reset')) + '</button></div>' : '');
    }
    function leagueCardHTML() {
      var lt = leagueTeams(state.first), h = '<section class="card"><h3>' + esc(t('setup.league')) + '</h3><p class="muted">' + esc(fmt('setup.league_summary', [lt.length, state.custom.length])) + '<br>' + esc(fmt('setup.league_format', [lotterySize(), confCounts().EAST, confCounts().WEST])) + '</p>' + (conferencesOk() ? '' : '<p class="bad">' + esc(fmt('setup.cu_err_conf', [confCounts().EAST, confCounts().WEST])) + '</p>') + '<div class="acts left"><button class="btn ghost" data-setup="league-toggle">' + esc(t(state.showLeague ? 'setup.league_hide' : 'setup.league_show')) + '</button></div>';
      if (!state.showLeague) return h + '</section>';
      h += '<h4>' + esc(t('setup.cu_list')) + '</h4>' + (state.custom.length ? '<ul class="cust">' + state.custom.map(function (c) { return '<li>' + (c.logo ? '<img class="tlogo" src="' + esc(c.logo) + '" alt="">' : '<span class="sw" style="background:' + esc(c.color_1) + '"></span>') + '<b>' + esc(state.lang === 'fr' ? c.name_fr : c.name_en) + '</b> (' + esc(c.code) + ') · ' + esc(modeText(c)) + ' · ' + esc(histText(c)) + (state.team === c.code ? ' · <b>' + esc(t('setup.cu_is_mine')) + '</b>' : '') + ' <button class="x" data-setup="cust-del" data-code="' + esc(c.code) + '" aria-label="' + esc(t('ev.remove')) + '">×</button></li>'; }).join('') + '</ul>' : '<p class="muted">' + esc(t('setup.cu_none')) + '</p>');
      h += state.form ? formHTML() : '<div class="acts left"><button class="btn" data-setup="cust-open">' + esc(t('setup.cu_add')) + '</button></div>';
      return h + divisionsHTML() + '</section>';
    }

    // Crée la franchise si besoin, puis lance l'importation (la base fait le reste toute seule)
    async function start(client) {
      sync.busy = true; sync.msg = '';
      try {
        if (!DATA.hasFranchise && !state.team) { say('warn', 'setup.pick_team'); return false; }
        if (!DATA.hasFranchise && leagueOn() && state.team && !inLeague(state.team, state.first)) { say('warn', 'setup.team_dropped', [teamName(state.team), sl(state.first)]); return false; }
        if (!DATA.hasFranchise && !gamesOk()) { say('warn', 'setup.games_invalid'); return false; }
        if (!yearOk()) { say('warn', 'setup.year_invalid', yearBounds()); return false; }
        var first = state.first; state.noHistory = !DATA.hasFranchise && !hasHistory();
        if (!DATA.hasFranchise) {
          if (!leagueSizeOk()) { var cc = confCounts(); if (leagueOn() && (cc.EAST < 8 || cc.WEST < 8)) say('warn', 'setup.cu_err_conf', [cc.EAST, cc.WEST]); else say('warn', 'setup.cu_err_size'); return false; }
          state.createErr = null;
          try { var newId = await rpc(client, 'create_franchise', payload()); }
          catch (e) { if (e.code !== 'FT004') throw e; var d = e.details || {}; state.quota = { used: +d.used || 0, max: +d.max || 1 }; state.createErr = fmt('setup.err_max', [state.quota.used, state.quota.max]); return false; }
          if (newId != null && client.chooseFranchise) { client.chooseFranchise(newId); if (store) store.set('ft_franchise', String(newId)); }   // la nouvelle franchise devient la franchise active
          state.creating = false; state.saved = null;
          await refreshFranchise(client); await loadQuota(client); state.first = first;
          if (state.favLang !== DATA.franchise.locale) await saveLang(client);
        }
        // équipe sans franchise historique (db/109, décision D bis 4) : importation « ligue seulement » (classement réel de la LNH et honneurs)
        var hr = { p_team: DATA.franchise.code, p_first_season: first, p_replace: true, p_franchise_id: DATA.franchise.id };
        if (state.noHistory) hr.p_league_only = true;
        await rpc(client, 'start_hr_import', hr);
        await poll(client); say('ok', 'setup.started'); return true;
      } catch (e) { fail(e); return false; } finally { sync.busy = false; }
    }
    async function resume(client) {
      sync.busy = true; sync.msg = '';
      try { await rpc(client, 'resume_hr_import', { p_franchise_id: client.franchiseId() }); await poll(client); say('ok', 'setup.started'); return true; }
      catch (e) { fail(e); return false; } finally { sync.busy = false; }
    }
    async function doLogin(client, email, pw) { try { await client.signIn(email, pw); var u = client.user(); sync.user = u ? (u.email || u.id) : null; await loadLeague(client); await loadQuota(client); say('ok', 'sb.connected'); } catch (e) { fail(e); } return !!sync.user; }

    function statusHTML() {
      var j = state.job, c = counts(), pct = c.total ? Math.round(100 * c.done / c.total) : 0, h = '';
      if (!hasJob()) return '<p class="muted">' + esc(t('setup.st_none')) + '</p>';
      var line = { queued: fmt('setup.st_queued'), running: fmt('setup.st_running', [c.done, c.total]), done: fmt('setup.st_done'), failed: fmt('setup.st_failed'), blocked: fmt('setup.st_blocked') }[j.status] || j.status;
      var cls = j.status === 'done' ? 'ok' : (j.status === 'failed' || j.status === 'blocked' ? 'bad' : 'muted');
      if (j.league_only) h += '<h4>' + esc(t('setup.job_league')) + '</h4>';   // db/109 : tâche « ligue seulement »
      h += '<p class="' + cls + '">' + esc(line) + '</p>' + (j.team ? '<p class="note muted">' + esc(fmt(j.league_only ? 'setup.job_info_league' : 'setup.job_info', [j.team, j.first_season, String((j.first_season + 1) % 100).padStart(2, '0')])) + '</p>' : '');
      if (j.status === 'running' || j.status === 'queued') h += '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + pct + '%"></span></div><p class="note muted">' + esc(t('setup.keep_open')) + '</p>';
      if (j.message && j.status !== 'running' && j.status !== 'queued' && j.status !== 'blocked') h += '<p class="note muted">' + esc(j.message) + '</p>';
      if (j.failures && j.failures.length) h += failuresHTML(j.failures);
      return h;
    }
    function failHint(f) { var c = f.http_status; if (c === 403 || c === 429 || c === 503 || /bloqu/.test(f.error || '')) return 'setup.fail_blocked'; if (/aucune r|timeout|délai/i.test(f.error || '') || c === 0) return 'setup.fail_timeout'; return 'setup.fail_other'; }
    function failuresHTML(list) {
      return '<div class="fails"><h4>' + esc(t('setup.failures_title')) + '</h4><ul>' + list.map(function (f) { return '<li><code>' + esc(String(f.url || '').replace('https://www.hockey-reference.com', '')) + '</code> · ' + esc(f.http_status ? 'HTTP ' + f.http_status : '') + (f.error ? ' · ' + esc(f.error) : '') + '<br><span class="muted">' + esc(t(failHint(f))) + '</span></li>'; }).join('') + '</ul></div>';
    }
    // Aide en contexte (connect/ft_help.js), à la place de la carte « mode d'emploi » : contenu selon l'état (création ou franchise existante) ;
    // fermée par défaut, mémorisée dans ft_help_setup. Maquette validée : docs/maquettes/aide_franchise.html.
    var HELP_PARTS = {
      all: { order: ['order_login'] },
      nw: { where: ['nw_where_year', 'nw_where_team', 'nw_where_games'], order: ['nw_order_1', 'nw_order_2'], errors: ['nw_err_team', 'err_games'], alerts: ['nw_al_nohist'] },
      lg: { where: ['lg_where'], order: ['lg_order_1', 'lg_order_2'], errors: ['lg_err_reset', 'lg_err_fields'], alerts: ['lg_al_format', 'lg_al_conf', 'lg_al_divs'] },
      ex: { order: ['ex_order_1', 'ex_order_2'], errors: ['ex_err_year', 'err_games', 'ex_err_active'], alerts: ['ex_al_confirm'] },
      im: { where: ['im_where'], order: ['im_order_1', 'im_order_2', 'im_order_3'], errors: ['im_err_blocked', 'im_err_failed', 'im_err_stuck', 'im_err_names'], alerts: ['im_al_status'] },
      mf: { order: ['mf_order_new', 'mf_order_switch', 'mf_order_export'], errors: ['mf_err_max', 'mf_err_export'], alerts: ['mf_al_full', 'mf_al_name'] }      // plusieurs franchises : dès que le compte en a une
    };
    var HELP_COMMON = ['c_save', 'c_locked', 'c_msg'];
    function helpHTML() {
      var isNew = !(DATA.hasFranchise && DATA.franchise), parts = isNew ? ['all', 'nw'].concat(leagueOn() ? ['lg'] : []).concat(['im']) : ['all', 'ex', 'im'];
      if (franchiseList().length) parts.push('mf');      // franchise existante, ou création d'une 2e : « Annuler », changer, exporter
      var pick = function (k) { var a = []; parts.forEach(function (p) { (HELP_PARTS[p][k] || []).forEach(function (x) { a.push('setup.help_' + x); }); }); return a; };
      var sec = function (k, h, ordered) { var a = pick(k); return a.length ? [{ h: h, items: a, ordered: ordered, lead: !ordered }] : null; };
      var where = pick('where');
      return FH.html({
        screen: 'setup', prefix: 'setup.', t: t, esc: esc, defaults: { open: false, common: false },
        summary: esc(t(isNew ? 'setup.help_sum_new' : 'setup.help_sum_existing')), chip: t(isNew ? 'setup.help_chip_new' : 'setup.help_chip_existing'),
        top: where.length ? { h: 'ev.help_h_where', items: where, lead: true } : null,
        note: isNew ? 'setup.help_note_new' : null,
        cols: [sec('order', 'entry.help_h_order', true), sec('errors', 'entry.help_h_errors', false), sec('alerts', 'entry.help_h_alerts', false)].filter(Boolean),
        common: HELP_COMMON.map(function (x) { return 'setup.help_' + x; })
      });
    }

    // ---- franchise active (maquette docs/maquettes/franchise_active.html, validée le 2026-11-12) : tuiles avec logo ; une seule franchise : son nom et ses saisons ----
    function franchiseList() {
      var sv = state.saved, src = DATA.franchises || (DATA.hasFranchise && DATA.franchise ? [DATA.franchise] : sv && sv.has && sv.franchise ? [sv.franchise] : []);   // mode création : la franchise mise de côté reste listée (rappel + Annuler)
      return src.map(function (f) { var tm = (DATA.teams || []).filter(function (x) { return x.code === f.code; })[0]; return { id: f.id, name: f.name, code: f.code, colors: f.colors || null, first: f.first, current: f.current || f.first, logo: tm && tm.logo }; });
    }
    // écusson sur la couleur de l'équipe : logo personnalisé tel quel ; sinon _light sur pastille blanche (FTLOGO.url), image absente → disque (FTLOGO.err)
    function fraCrest(f) {
      if (f.logo) return '<span class="crest logo"><img src="' + esc(f.logo) + '" alt=""></span>';
      var u = LOGO.url(f.code); if (!u) return '<span class="crest"></span>';
      return '<span class="crest logo"><img src="' + esc(u) + '" alt="" onerror="FTLOGO.err(this)"></span>';
    }
    function fraSeasons(f) { return f.first === f.current ? fmt('setup.active_season1', [sl(f.first)]) : fmt('setup.active_seasons', [sl(f.first), sl(f.current)]); }
    function fraVars(f) { return f.colors && f.colors[0] ? '--o1:' + esc(f.colors[0]) + ';--o2:' + esc(f.colors[1] || f.colors[0]) : ''; }
    function activeHTML(fs, activeId) {
      if (!fs.length) return '';
      // mode création : les tuiles laissent la place au rappel, avec « Annuler » (retour à la franchise précédente)
      if (state.creating) return '<div class="fra fra-mode">' + ICON_NEW + '<p id="fra-mode" role="status">' + esc(t('setup.new_mode')) + '</p><button type="button" class="btn" data-setup="new-cancel">' + esc(t('setup.new_cancel')) + '</button></div>';
      // tuile : <div> (un bouton ne peut pas être dans le <label> du choix) = choix (label) + export (bouton et état)
      if (fs.length === 1) { var f = fs[0]; return '<div class="fra"><span class="fra-lbl">' + esc(t('setup.active')) + '</span><div class="fra-one" style="' + fraVars(f) + '"><div class="fra-pick">' + fraCrest(f) + '<div class="fra-txt"><div class="fra-name">' + esc(f.name) + '</div><div class="fra-meta">' + esc(fraSeasons(f)) + '</div></div></div>' + expHTML(f) + '</div>' + expNoteHTML() + newRowHTML() + '</div>'; }
      return '<div class="fra"><fieldset class="fra-list" aria-describedby="fra-help"><legend class="fra-lbl">' + esc(t('setup.active')) + '</legend><div class="fra-opts">' +
        fs.map(function (f) { return '<div class="fra-opt" style="' + fraVars(f) + '"><label class="fra-pick"><input type="radio" name="ft-active" id="fra-' + f.id + '" value="' + f.id + '"' + (f.id === activeId ? ' checked' : '') + '>' + fraCrest(f) + '<span class="fra-txt"><span class="fra-name">' + esc(f.name) + '</span><span class="fra-meta">' + esc(fraSeasons(f)) + '</span></span></label>' + expHTML(f) + '</div>'; }).join('') +
        '</div></fieldset>' + expNoteHTML() + '<p class="note muted" id="fra-help">' + esc(t('setup.active_help')) + '</p>' + (state.activeMsg ? '<p class="ok" role="status">' + esc(state.activeMsg) + '</p>' : '') + newRowHTML() + '</div>';
    }
    // choix d'une autre franchise active (comptes à plusieurs franchises) : mémorisée, puis la page relit ses données
    function chooseActive(client, id) {
      var f = franchiseList().filter(function (x) { return x.id === +id; })[0]; if (!f || !client) return false;
      client.chooseFranchise(f.id); state.activeMsg = fmt('setup.active_set', [f.name]); return true;
    }
    function view() {
      var f = DATA.franchise, h = '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(f ? f.name : 'Franchise Tracker') + '</div><div class="sub">' + esc(t('setup.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>';
      h += '<main class="entry">' + FTP.panel(t, esc, sync, { noPush: true }) + helpHTML();
      var locked = !!(DATA.hasFranchise && f), cur = locked ? f.code : state.team, list = DATA.teams.filter(function (x) { return x.active !== 0; });
      if (locked && !list.some(function (x) { return x.code === f.code; })) list.push({ code: f.code, en: f.name, fr: f.name });
      h += '<div class="setup-grid' + (!DATA.hasFranchise && leagueOn() ? '' : ' no-league') + '"><div class="ar a-fr"><section class="card"><h3>' + esc(t('setup.franchise')) + '</h3>' + activeHTML(franchiseList(), f && f.id) + '<p class="muted">' + esc(t('setup.intro')) + '</p>';
      var lt = !locked && leagueOn() ? leagueTeams(state.first) : null, firstSel = '<label class="fld">' + esc(t(locked ? 'setup.load_before' : 'setup.first')) + (locked || !leagueOn() ? '<input id="setup-first" type="number" min="1917"' + (locked ? ' max="' + f.first + '"' : '') + ' value="' + state.first + '">' : '<select id="setup-first">' + seasonChoices().map(function (y) { return '<option value="' + y + '"' + (y === state.first ? ' selected' : '') + '>' + esc(sl(y)) + '</option>'; }).join('') + '</select>') + '</label>';
      var teamList = lt ? lt.map(function (x) { return { code: x.code, name: x.name }; }) : list.map(function (x) { return { code: x.code, name: state.lang === 'fr' ? x.fr : x.en }; }), curTeam = teamList.filter(function (x) { return x.code === cur; })[0];
      var teamOpts = TC.datalist('setup-teams', teamList.slice().sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); }), function (x) { return x.name; }, esc);
      h += (locked ? '' : firstSel + (lt ? '<p class="note muted">' + esc(fmt('setup.league_info', [lt.length, sl(state.first)])) + '</p>' : '')) +
        '<label class="fld">' + esc(t('setup.team')) + '<input id="setup-team" class="tcombo" list="setup-teams" autocomplete="off"' + (locked ? ' disabled' : '') + ' value="' + esc(curTeam ? curTeam.name : '') + '" placeholder="' + esc(t('setup.team_ph')) + '">' + teamOpts + '</label>' +
        (state.dropped ? '<p class="note bad">' + esc(fmt('setup.team_dropped', [state.dropped, sl(state.first)])) + '</p>' : '') +
        (locked ? '<p class="note muted">' + esc(t('setup.team_locked')) + '</p>' : '') +
        (locked ? firstSel : '') +
        (locked ? '<p class="note muted">' + esc(fmt('setup.year_note', [f.first])) + '</p>' : '') +
        '<label class="fld">' + esc(t('setup.games')) + '<input id="setup-games" type="number" min="20" max="84" step="2" value="' + state.games + '"></label><p class="note muted">' + esc(t('setup.games_note')) + '</p>' +
        '<label class="fld">' + esc(t('setup.language')) + '<select id="setup-lang"><option value="fr"' + (state.favLang === 'fr' ? ' selected' : '') + '>Français</option><option value="en"' + (state.favLang === 'en' ? ' selected' : '') + '>English</option></select></label><p class="note muted">' + esc(t('setup.language_note')) + '</p></section></div>';
      if (!DATA.hasFranchise && leagueOn()) h += '<div class="ar a-lg">' + leagueCardHTML() + '</div>';
      h += '<div class="ar a-im"><section class="card compact"><h3>' + esc(t('setup.import')) + '</h3>' + statusHTML() + '<div class="acts left">';
      var st = state.job && state.job.status;
      if (!DATA.hasFranchise && state.team && !hasHistory()) h += '<p class="note muted">' + esc(t('setup.cu_no_history_note')) + '</p>';
      if (st === 'blocked' || st === 'failed') h += '<button class="btn" data-setup="resume"' + (sync.busy ? ' disabled' : '') + '>' + esc(t('setup.resume')) + '</button>';
      if (!active()) h += '<button class="btn' + (st === 'blocked' || st === 'failed' ? ' ghost' : '') + '" data-setup="start"' + (sync.busy || !sync.user ? ' disabled' : '') + '>' + esc(t(!DATA.hasFranchise ? 'setup.create_start' : (hasJob() && st !== 'none' ? 'setup.restart' : 'setup.start'))) + '</button>';
      h += '</div>' + (state.createErr ? '<p class="bad fra-err" role="alert">' + ICON_ERR + '<span>' + esc(state.createErr) + '</span></p>' : '') + (hasJob() && DATA.hasFranchise && !active() ? '<p class="note muted">' + esc(t('setup.replace_note')) + '</p>' : '') +
        (hasJob() && st === 'done' ? '<p><a href="#history_fix">' + esc(t('setup.edit_link')) + '</a></p>' : '') + '</section></div></div></main>';
      return h;
    }
    return { loadQuota: loadQuota, needsList: needsList, canCreate: canCreate, openNew: openNew, cancelNew: cancelNew, expName: expName, chooseActive: chooseActive, franchiseList: franchiseList, teamChoices: teamChoices, confCounts: confCounts, lotterySize: lotterySize, conferencesOk: conferencesOk, leagueSizeOk: leagueSizeOk, preview: preview, openForm: openForm, setForm: setForm, setFormLogo: setFormLogo, saveForm: saveForm, validateForm: validateForm, removeCustom: removeCustom, setDivision: setDivision, resetDivisions: resetDivisions, defunctFranchises: defunctFranchises, divCounts: divCounts, payload: payload, hasHistory: hasHistory, leagueTeams: leagueTeams, inLeague: inLeague, seasonChoices: seasonChoices, saveGames: saveGames, saveLang: saveLang, sync: sync, state: state, view: view, t: t, fmt: fmt, setField: setField, poll: poll, start: start, resume: resume, doLogin: doLogin, active: active, counts: counts };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { makeSetupApp: makeSetupApp };

  // volet de la page Franchise (connect/ft_shell.js : monté à sa première ouverture ; sans coquille, tout de suite sur #app)
  if (typeof document !== 'undefined') root.FTSHELL.mountPane('setup', function (rootEl) {
    var DATA0 = JSON.parse(document.getElementById((rootEl.getAttribute && rootEl.getAttribute('data-data')) || 'data').textContent), ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); }, remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    var CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var host = FTLM.run({ DATA0: DATA0, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { setTimeout(function () { ensureQuota(); }, 0); return makeSetupApp(d, st); }, assemble: FTLIVE.assembleSetup });   // quota lu après chaque construction (données reçues)
    FH.bind(rootEl);   // aide en contexte : ouvrir/fermer sans redessiner la page
    rootEl.addEventListener('change', function (e) {
      var el = e.target, a = host.app(); if (!a) return;
      if (el.dataset && el.dataset.cf) { var cf = el.dataset.cf, text = el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'color'; a.setForm(cf, el.type === 'checkbox' ? el.checked : el.value); if (!text) host.draw(); return; }   // champs de texte : pas de redessin (il ferait perdre le curseur)
      if (el.dataset && el.dataset.div) { a.setDivision(el.dataset.div, el.value); host.draw(); return; }
      if (el.id === 'cust-logo') { readLogo(el.files && el.files[0], a); return; }
      if (el.name === 'ft-active') { var fid = +el.value; if (a.chooseActive(host.client, fid)) { focusAfter = 'fra-' + fid; host.reload().then(focusPending); } return; }   // les tuiles reviennent avec la liste relue : le focus suit (focusPending)
      if (el.id === 'setup-team') { var tl = a.teamChoices(), code = TC.resolve(el.value, tl); a.setField('team', code === null ? (a.state.team || '') : code); host.draw(); } else if (el.id === 'setup-first') { a.setField('first', el.value); host.draw(); }   // l'année change les équipes proposées : on redessine
      else if (el.id === 'setup-games') { a.setField('games', el.value); a.saveGames(host.client).then(function () { redraw(); }); }
      else if (el.id === 'setup-lang') { a.setField('lang', el.value); host.draw(); a.saveLang(host.client).then(function () { redraw(); }); }
    });
    // logo : image réduite à 256 px au plus (PNG), stockée avec l'équipe
    function readLogo(file, a) {
      if (!file) return; var fr = new FileReader();
      fr.onload = function () { var img = new Image(); img.onload = function () { var k = Math.min(1, 256 / Math.max(img.width || 256, img.height || 256)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((img.width || 256) * k)); cv.height = Math.max(1, Math.round((img.height || 256) * k)); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); a.setFormLogo(cv.toDataURL('image/png')); host.draw(); };
        img.onerror = function () { a.setFormLogo('data:text/plain;base64,'); host.draw(); }; img.src = fr.result; };
      fr.readAsDataURL(file);
    }
    rootEl.addEventListener('input', function (e) { var el = e.target, a = host.app(); if (a && el.dataset && el.dataset.cf && el.type !== 'checkbox' && el.type !== 'radio' && el.tagName !== 'SELECT' && el.type !== 'color') a.setForm(el.dataset.cf, el.value); });
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null, a = host.app(); if (!b || !a) return;
      if (b.dataset.lang) { a.state.lang = b.dataset.lang; host.draw(); }
      else if (b.dataset.setup === 'league-toggle') { a.state.showLeague = !a.state.showLeague; host.draw(); }
      else if (b.dataset.setup === 'cust-open') { a.openForm(); host.draw(); }
      else if (b.dataset.setup === 'cust-cancel') { a.state.form = null; host.draw(); }
      else if (b.dataset.setup === 'cust-save') { a.saveForm(); host.draw(); }
      else if (b.dataset.setup === 'cust-del') { a.removeCustom(b.dataset.code); host.draw(); }
      else if (b.dataset.setup === 'divs-reset') { a.resetDivisions(); host.draw(); }
      else if (b.dataset.setup === 'new-open') { if (b.getAttribute('aria-disabled') === 'true') return; if (a.openNew()) { host.draw(); var y = document.getElementById('setup-first'); if (y) y.focus(); } }   // focus : 1er champ du formulaire
      else if (b.dataset.setup === 'new-cancel') { var hadErr = !!a.state.createErr; if (a.cancelNew()) { if (hadErr) host.reload(true); host.draw(); var n = rootEl.querySelector('[data-setup="new-open"]'); if (n) n.focus(); } }     // focus : retour sur « Nouvelle franchise »
      else if (b.dataset.setup === 'export') { if (b.getAttribute('aria-disabled') === 'true') return; var fid = b.dataset.fid; FTEXPORT.run(host.client, a, +fid, function () { host.draw(); var x = rootEl.querySelector('[data-setup="export"][data-fid="' + fid + '"]'); if (x && document.activeElement === document.body) x.focus(); }); }
      else if (b.dataset.setup === 'start') {
        if (a.state.job && a.state.job.id && !window.confirm(a.t('setup.confirm'))) return;
        a.sync.busy = true; host.draw(); a.start(host.client).then(function () { host.draw(); });
      } else if (b.dataset.setup === 'resume') { a.sync.busy = true; host.draw(); a.resume(host.client).then(function () { host.draw(); }); }
    });
    // redessin périodique (suivi de l'importation) : le focus revient sur le même élément (sinon il retombe sur la page toutes les 5 s)
    function focusSel() {
      var el = document.activeElement; if (!el || el === document.body || !rootEl.contains(el)) return null;
      if (el.id) return '#' + el.id; if (el.dataset && el.dataset.setup) return '[data-setup="' + el.dataset.setup + '"]' + (el.dataset.fid ? '[data-fid="' + el.dataset.fid + '"]' : '');
      if (el.dataset && el.dataset.cf) return '[data-cf="' + el.dataset.cf + '"]'; if (el.dataset && el.dataset.div) return '[data-div="' + el.dataset.div + '"]'; return null;
    }
    function redraw() { var sel = focusSel(), el = document.activeElement, pos = el && typeof el.selectionStart === 'number' ? [el.selectionStart, el.selectionEnd] : null; host.draw(sel); var n = sel && rootEl.querySelector(sel); if (n && pos && n.setSelectionRange) try { n.setSelectionRange(pos[0], pos[1]); } catch (x) { /* champ sans sélection */ } }
    // quota de franchises (migration 75) : lu dès que la page a ses données, quel que soit le chemin de connexion (session existante, formulaire, rechargement)
    var quotaBusy = false;
    // l'état (quota) survit au rechargement (live_mount), pas la liste : après un changement de franchise, elle est relue
    function ensureQuota() { var a = host.app(); if (!a || quotaBusy || (a.state.quota && !a.needsList()) || !host.client.signedIn()) return; quotaBusy = true; a.loadQuota(host.client).then(function () { quotaBusy = false; if (host.app() && host.app().state.quota) { redraw(); focusPending(); } }, function () { quotaBusy = false; }); }
    var focusAfter = null;
    function focusPending() { var r = focusAfter && document.getElementById(focusAfter); if (r) { r.focus(); focusAfter = null; } }
    // suivi : on interroge la base toutes les 5 secondes tant que la page est ouverte et connectée
    setInterval(function () { var a = host.app(); ensureQuota(); if (a && host.client.signedIn() && !a.sync.busy && (a.active() || !a.state.job)) a.poll(host.client).then(function () { redraw(); }); }, 5000);
    host.start();
    setTimeout(function () { var a = host.app(); if (a && host.client.signedIn()) a.poll(host.client).then(function () { redraw(); }); }, 2500);
  });
})(typeof window !== 'undefined' ? window : this);

;/* Page « Historique : corrections manuelles » : consulter et corriger une valeur de l'historique réel (lignes d'origine « historical »).
   Une valeur modifiée est enregistrée avec l'indicateur « manual » (posé par la base) : une réimportation ne l'écrase plus. */
(function (root) {
  var FTL = root.FTLIVE || (typeof require !== 'undefined' ? require('../connect/live_data.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var HO = root.FTHOMO || (typeof require !== 'undefined' ? require('../connect/homonym_ui.js') : null);   // joueurs homonymes (migration 71)
  var FH = root.FTHELP || (typeof require !== 'undefined' ? require('../connect/ft_help.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var FE = root.FTERR || (typeof require !== 'undefined' ? require('../connect/ft_errors.js') : null);   // refus SQL par code FTnnn → libellé (dette n° 25)
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var COLS = { sk: FTL.HSK, gk: FTL.HGK }, TABLE = { sk: 'skater_season_stats', gk: 'goalie_season_stats' };
  // en-têtes : clés stat.* (même ordre que COLS) ; abréviation affichée, forme longue en infobulle et pour le lecteur d'écran
  var HEAD = { sk: ['gp', 'g', 'a', 'plus_minus', 'pim', 'shots', 'gwg', 'ppg', 'shg', 'ppp', 'shp', 'toi', 'fow', 'fot', 'hits', 'blocks', 'giveaways', 'takeaways'], gk: ['gp', 'w', 'l', 'otl', 'so', 'saves', 'sa', 'ga', 'min', 'pim', 'g', 'a'] };
  var NOTNULL = { sk: ['gp', 'g', 'a', 'plus_minus', 'pim', 'shots', 'gwg', 'ppg', 'shg', 'ppp', 'shp'], gk: ['gp', 'w', 'l', 'otl', 'so', 'pim', 'g', 'a'] };
  var DEC = { sk: ['toi_minutes'], gk: ['minutes'] }, SIGNED = ['plus_minus'], OFFSET = 5;   // une ligne : [id, joueur, saison, période, manuel, ...valeurs]
  var esc = TX.esc;
  // Aide en contexte (connect/ft_help.js) : clé sans point = préfixe hist.help_ ; avec point = clé complète
  var HELP_COLS = {
    sk: { where: ['st_where', 'sk_where_opt'], order: ['st_order_1', 'st_order_2', 'st_order_3', 'st_order_4'], errors: ['st_err_red', 'sk_err_zero', 'st_err_time', 'st_err_find'], alerts: ['st_al_nocheck', 'al_count', 'st_al_manual', 'st_al_restore', 'sk_al_pts'] },
    gk: { where: ['st_where', 'gk_where_opt'], order: ['st_order_1', 'st_order_2', 'st_order_3', 'st_order_4'], errors: ['st_err_red', 'gk_err_zero', 'st_err_time', 'st_err_find'], alerts: ['st_al_nocheck', 'al_count', 'st_al_manual', 'st_al_restore'] },
    pl: { where: ['pl_where', 'pl_where_id'], order: ['pl_order_1', 'pl_order_2', 'pl_order_3', 'pl_order_4'], errors: ['pl_err_chars', 'pl_err_split'], alerts: ['pl_al_same', 'pl_al_scope', 'al_count'] }
  };
  var HELP_COMMON = ['hist.help_c_reload', 'hist.help_c_scope', 'hist.help_c_msg'];
  // case refusée : infobulle qui dit comment corriger, selon la règle de la colonne (voir parse)
  function fixKey(kind, col) {
    if (DEC[kind].indexOf(col) >= 0) return 'hist.fix_dec';
    if (SIGNED.indexOf(col) >= 0) return 'hist.fix_signed';
    if (NOTNULL[kind].indexOf(col) >= 0) return 'hist.fix_int';
    return 'hist.fix_opt';
  }

  // Valeur saisie -> { ok, v }
  function parse(kind, col, raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return NOTNULL[kind].indexOf(col) >= 0 ? { ok: false } : { ok: true, v: null };
    var dec = DEC[kind].indexOf(col) >= 0, signed = SIGNED.indexOf(col) >= 0;
    if (!(dec ? /^-?\d+([.,]\d+)?$/ : /^-?\d+$/).test(s)) return { ok: false };
    var v = parseFloat(s.replace(',', '.')); if (v < 0 && !signed) return { ok: false };
    return { ok: true, v: v };
  }

  function makeHistApp(DATA) {
    var sync = { user: null, busy: false, msg: '', level: '' };
    var seasons0 = DATA.sk.concat(DATA.gk).map(function (r) { return r[2]; });
    var state = { lang: 'fr', kind: 'sk', season: seasons0.length ? Math.max.apply(null, seasons0) : null, gt: 'RS', filter: '', edits: {}, names: {}, homo: {}, hbirth: {} };
    // repli sur l'anglais puis sur la clé, pas sur le français comme FTTEXT.label : gardé tel quel pour ne pas changer le rendu
    function t(key, short) { var e = DATA.labels[key]; if (!e) return key; var v = e[state.lang] || e.en || [key, key]; return short && v[1] ? v[1] : v[0]; }
    function fmt(k, p) { return TX.fill(t(k), p); }
    function say(level, k, p) { sync.level = level; sync.msg = fmt(k, p); }
    function seasons() { var seen = {}; DATA[state.kind].forEach(function (r) { seen[r[2]] = 1; }); return Object.keys(seen).map(Number).sort(function (a, b) { return b - a; }); }
    // ---- noms des joueurs : adapter l'orthographe à celle du jeu (ex. « JJ Peterka » = « John-Jason Peterka ») ----
    function plList() { return DATA.pl || []; }
    function plFind(id) { return plList().filter(function (r) { return r[0] === id; })[0]; }
    function cleanName(raw) { return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim(); }
    // homonymes du nouveau nom (même groupe, même nom simplifié, historiques compris), sauf le joueur lui-même ; HO.norm : même simplification que la base (public.hr_norm)
    function nameCands(id) { var raw = state.names[id], r = plFind(id); if (raw === undefined || !r) return []; var nm = cleanName(raw); return nm && HO.norm(nm) !== HO.norm(r[1]) ? HO.find(DATA.homo || [], nm, r[2], id) : []; }
    function ownBirth(id) { var p = (DATA.homo || []).filter(function (x) { return x.id === id; })[0]; return p && p.birth_date ? String(p.birth_date).slice(0, 10) : ''; }
    function nameBirth(id) { return state.hbirth[id] !== undefined ? String(state.hbirth[id]).trim() : ownBirth(id); }
    // '' (inchangé), 'ok', 'empty', puis pour un homonyme : 'ask' (sans réponse), 'refused' (« Oui » : on ne fusionne pas en renommant), 'nobirth', 'badbirth', 'samebirth'
    function nameState(id) {
      var raw = state.names[id]; if (raw === undefined) return ''; var nm = cleanName(raw), r = plFind(id); if (!r || nm === r[1]) return '';
      if (!nm || nm.length > 80 || /[<>"]/.test(nm)) return 'empty';
      var hc = nameCands(id); if (!hc.length) return 'ok';
      var st = HO.status(hc, state.homo[id]); if (st === 'ask') return 'ask'; if (st === 'yes') return 'refused';
      var b = nameBirth(id); if (!b) return 'nobirth'; if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || isNaN(Date.parse(b))) return 'badbirth';
      return HO.sameBirth(hc, b) ? 'samebirth' : 'ok';
    }
    var NAME_BAD = ['empty', 'ask', 'refused', 'nobirth', 'badbirth', 'samebirth'];
    function homoAnswer(ref, kind, cid) {
      var id = +String(ref).replace(/^pl-/, ''), hc = nameCands(id); if (!hc.length) return false;
      if (kind === 'yes') state.homo[id] = { yes: cid }; else if (kind === 'no') state.homo[id] = { no: hc.map(function (c) { return c.id; }) }; else delete state.homo[id];
      return true;
    }
    function setBirth(ref, v) { state.hbirth[+String(ref).replace(/^pl-/, '')] = String(v == null ? '' : v); }
    function setName(id, raw) { var r = plFind(id); if (!r) return; if (cleanName(raw) === r[1]) delete state.names[id]; else state.names[id] = String(raw); }
    function namesEdited() { return Object.keys(state.names).filter(function (id) { return nameState(+id) !== ''; }).length; }
    function namesInvalid() { return Object.keys(state.names).filter(function (id) { var st = nameState(+id); return NAME_BAD.indexOf(st) >= 0; }).length; }
    function plShown() { var f = HO.norm(state.filter); return plList().filter(function (r) { return !f || HO.norm(r[1]).indexOf(f) >= 0 || HO.norm(state.names[r[0]] || '').indexOf(f) >= 0; }).sort(function (a, b) { return a[1].localeCompare(b[1], state.lang); }); }
    function setField(k, v) {
      if (k === 'kind') { state.kind = v; var s = v === 'pl' ? [] : seasons(); if (s.indexOf(state.season) < 0) state.season = s[0]; }
      else if (k === 'season') state.season = parseInt(v, 10); else if (k === 'gt') state.gt = v; else if (k === 'filter') state.filter = String(v || '');
    }
    function rowsShown() {
      var f = state.filter.trim().toLowerCase();
      // ordre : points (buts + passes) des patineurs, matchs joués des gardiens, puis nom
      function rank(r) { return state.kind === 'sk' ? (r[OFFSET + 1] || 0) + (r[OFFSET + 2] || 0) : (r[OFFSET] || 0); }
      return DATA[state.kind].filter(function (r) { var p = DATA.players[r[1]] || {}; return r[2] === state.season && r[3] === state.gt && (!f || String(p.name || '').toLowerCase().indexOf(f) >= 0); })
        .sort(function (a, b) { return rank(b) - rank(a) || String((DATA.players[a[1]] || {}).name).localeCompare(String((DATA.players[b[1]] || {}).name)); });
    }
    function findRow(kind, id) { return DATA[kind].filter(function (r) { return r[0] === id; })[0]; }
    function ekey(kind, id) { return kind + '|' + id; }
    // valeur décimale affichée dans le format de la langue (1450,5 en français) ; la saisie accepte la virgule ou le point
    function numText(kind, col, v) { if (v == null) return ''; var x = String(v); return state.lang === 'fr' && DEC[kind].indexOf(col) >= 0 ? x.replace('.', ',') : x; }
    function shown(kind, row, ci) { var e = state.edits[ekey(kind, row[0])]; if (e && COLS[kind][ci] in e) return e[COLS[kind][ci]]; return numText(kind, COLS[kind][ci], row[OFFSET + ci]); }
    function setEdit(kind, id, col, raw) {
      var row = findRow(kind, id); if (!row) return;
      var ci = COLS[kind].indexOf(col), orig = row[OFFSET + ci], origS = orig == null ? '' : String(orig), k = ekey(kind, id), e = state.edits[k] || {};
      var pv = parse(kind, col, raw);     // même valeur, écrite avec une virgule ou un point : pas une modification
      if (String(raw).trim() === origS || (pv.ok && pv.v === (orig == null ? null : orig))) delete e[col]; else e[col] = String(raw).trim();
      if (Object.keys(e).length) state.edits[k] = e; else delete state.edits[k];
    }
    function cellState(kind, id, col) { var e = state.edits[ekey(kind, id)]; if (!e || !(col in e)) return ''; return parse(kind, col, e[col]).ok ? 'ed' : 'inv'; }
    function editedRows() { return Object.keys(state.edits).length + namesEdited(); }
    function invalidCount() { var n = namesInvalid(); Object.keys(state.edits).forEach(function (k) { var p = k.split('|'); Object.keys(state.edits[k]).forEach(function (c) { if (!parse(p[0], c, state.edits[k][c]).ok) n++; }); }); return n; }
    function manualCount() { return DATA.sk.concat(DATA.gk).filter(function (r) { return r[4] === 1; }).length; }
    function fixText(kind, col) { return t(fixKey(kind, col)); }
    function helpHTML() {
      var k = state.kind, H = HELP_COLS[k], key = function (x) { return x.indexOf('.') >= 0 ? x : 'hist.help_' + x; };
      return FH.html({
        screen: 'history_edit', prefix: 'hist.', t: t, esc: esc, defaults: { open: false, common: false },
        summary: esc(t('hist.help_sum')), chip: t(k === 'sk' ? 'hist.skaters' : k === 'gk' ? 'hist.goalies' : 'hist.names'),
        top: { h: 'hist.help_h_where', items: H.where.map(key), lead: true },
        note: k === 'pl' ? 'hist.help_pl_note' : null,
        cols: [[{ h: 'entry.help_h_order', items: H.order.map(key), ordered: true }], [{ h: 'entry.help_h_errors', items: H.errors.map(key), lead: true }], [{ h: 'entry.help_h_alerts', items: H.alerts.map(key), lead: true }]],
        common: HELP_COMMON
      });
    }
    function cancel() { state.edits = {}; state.names = {}; state.homo = {}; state.hbirth = {}; sync.msg = ''; }

    async function doPush(client) {
      sync.busy = true; sync.msg = '';
      try {
        if (!editedRows()) { say('warn', 'hist.nothing'); return false; }
        if (invalidCount()) { say('bad', 'hist.invalid'); return false; }
        var keys = Object.keys(state.edits), n = 0;
        var ids = Object.keys(state.names).map(Number).filter(function (id) { return nameState(id) === 'ok'; }), fid = ids.length ? await client.ensureFranchise() : null;
        // renommage contrôlé (ft_rename_player, migration 71) : les lignes liées des autres tables suivent ; homonyme confirmé → distinct_from et date de naissance
        for (var ni = 0; ni < ids.length; ni++) {
          var r0 = plFind(ids[ni]), nm = cleanName(state.names[ids[ni]]), parts = nm.split(' '), first = parts[0], last = parts.slice(1).join(' '), pp = { id: ids[ni], first_name: first, last_name: last }, hc0 = nameCands(ids[ni]);
          if (hc0.length) { pp.distinct_from = state.homo[ids[ni]].no; if (state.hbirth[ids[ni]] !== undefined) pp.birth_date = nameBirth(ids[ni]); }
          await client.rpc('ft_rename_player', { p_franchise_id: fid, p_player: pp });
          r0[1] = nm; if (DATA.players[ids[ni]]) DATA.players[ids[ni]].name = nm;
          (DATA.homo || []).forEach(function (x) { if (x.id === ids[ni]) { x.full_name = nm; if (pp.birth_date) x.birth_date = pp.birth_date; } });
          delete state.names[ids[ni]]; delete state.homo[ids[ni]]; delete state.hbirth[ids[ni]]; n++;
        }
        for (var i = 0; i < keys.length; i++) {
          var p = keys[i].split('|'), kind = p[0], id = +p[1], patch = {};
          Object.keys(state.edits[keys[i]]).forEach(function (c) { patch[c] = parse(kind, c, state.edits[keys[i]][c]).v; });
          await client.patch(TABLE[kind], 'id=eq.' + id, patch);
          var row = findRow(kind, id); Object.keys(patch).forEach(function (c) { row[OFFSET + COLS[kind].indexOf(c)] = patch[c]; }); row[4] = 1; n++;
        }
        state.edits = {}; say('ok', 'hist.saved', [n]); return true;
      } catch (e) { var hm = HO.errText(e, t, true) || FE.text(e, t); if (hm) { sync.level = 'bad'; sync.msg = hm; } else say('bad', 'sb.failed', [e.message]); return false; } finally { sync.busy = false; }
    }
    async function restore(client, kind, id) {
      try { await client.patch(TABLE[kind], 'id=eq.' + id, { manual: false }); findRow(kind, id)[4] = 0; say('ok', 'hist.restored'); return true; }
      catch (e) { say('bad', 'sb.failed', [e.message]); return false; }
    }
    async function doPull(client) {
      try {
        for (var k in TABLE) { var rows = await client.selectAll(TABLE[k], 'select=id,player_id,season,game_type,manual,' + COLS[k].join(',') + '&origin=eq.historical&order=id'); DATA[k] = rows.map(function (s) { return [s.id, s.player_id, s.season, s.game_type, s.manual === true || s.manual === 1 ? 1 : 0].concat(COLS[k].map(function (c) { return s[c] == null ? null : s[c]; })); }); }
        state.edits = {}; say('ok', 'sb.connected');
      } catch (e) { say('bad', 'sb.failed', [e.message]); }
    }
    async function doLogin(client, email, pw) { try { await client.signIn(email, pw); var u = client.user(); sync.user = u ? (u.email || u.id) : null; say('ok', 'sb.connected'); } catch (e) { say('bad', 'sb.failed', [e.message]); } return !!sync.user; }

    function barHTML() {
      var n = editedRows(), bad = invalidCount();
      return (n ? '<span class="' + (bad ? 'bad' : 'warn') + '">' + esc(fmt('hist.edited', [n])) + (bad ? ' · ' + esc(t('hist.invalid')) : '') + '</span>' : '<span class="muted">' + esc(fmt('hist.count_manual', [manualCount()])) + '</span>') +
        (n ? '<div class="acts left"><button class="btn" data-sb="push"' + (sync.busy || bad ? ' disabled' : '') + '>' + esc(t('hist.save')) + '</button><button class="btn ghost" data-hist="cancel">' + esc(t('hist.cancel')) + '</button></div>' : '');
    }
    function view() {
      var f = DATA.franchise, kind = state.kind, rows = kind === 'pl' ? [] : rowsShown(), h = '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(f ? f.name : 'Franchise Tracker') + '</div><div class="sub">' + esc(t('hist.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>';
      h += '<main class="entry">' + FTP.panel(t, esc, sync, { noPush: true }) + helpHTML();
      h += '<section class="card wide"><p class="muted">' + esc(t('hist.intro')) + '</p><div class="acts left">' +
        '<label class="fld">' + esc(t('hist.kind')) + '<select id="hist-kind"><option value="sk"' + (kind === 'sk' ? ' selected' : '') + '>' + esc(t('hist.skaters')) + '</option><option value="gk"' + (kind === 'gk' ? ' selected' : '') + '>' + esc(t('hist.goalies')) + '</option><option value="pl"' + (kind === 'pl' ? ' selected' : '') + '>' + esc(t('hist.names')) + '</option></select></label>' +
        (kind === 'pl' ? '' : '<label class="fld">' + esc(t('hist.season')) + '<select id="hist-season">' + seasons().map(function (s) { return '<option value="' + s + '"' + (s === state.season ? ' selected' : '') + '>' + FS.label(s) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld">' + esc(t('hist.gt')) + '<select id="hist-gt"><option value="RS"' + (state.gt === 'RS' ? ' selected' : '') + '>' + esc(t('hist.rs')) + '</option><option value="PO"' + (state.gt === 'PO' ? ' selected' : '') + '>' + esc(t('hist.po')) + '</option></select></label>') +
        '<label class="fld">' + esc(t('hist.filter')) + '<input id="hist-filter" value="' + esc(state.filter) + '"></label></div><div id="hist-bar" class="hist-bar">' + barHTML() + '</div>';
      if (kind === 'pl') {
        var pr = plShown();
        if (!pr.length) return h + '<p class="muted">' + esc(t('hist.no_names')) + '</p></section></main>';
        h += '<div class="scroll vs"><table class="hist names"><thead><tr><th>' + esc(t('hist.name_col')) + '</th><th>' + esc(t('hist.pos_col')) + '</th><th>' + esc(t('hist.seasons_col')) + '</th><th>' + esc(t('hist.source_col')) + '</th></tr></thead><tbody>';
        pr.forEach(function (r) {
          var raw = state.names[r[0]] !== undefined ? state.names[r[0]] : r[1], st = nameState(r[0]), cl = st === 'ok' ? ' ed' : NAME_BAD.indexOf(st) >= 0 ? ' inv' : '', hc = nameCands(r[0]);
          h += '<tr' + (hc.length ? ' class="has-homo"' : '') + '><td><input class="cell nm-in' + cl + '" data-pid="' + r[0] + '" value="' + esc(raw) + '" aria-label="' + esc(r[1]) + '"' + (cl === ' inv' ? ' aria-invalid="true"' : '') + ' maxlength="80">' + (st === 'empty' ? ' <span class="bad">' + esc(t('hist.name_empty')) + '</span>' : '') + '</td><td>' + esc(r[2]) + '</td><td class="muted">' + (r[7] ? esc(FS.label(r[5]) + ' – ' + FS.label(r[6]) + ' (' + r[7] + ')') : '—') + '</td><td class="muted">' + esc(r[4] === 'historical' ? t('hist.src_hist') : t('hist.src_game')) + (r[3] ? ' · ' + esc(r[3]) : '') + '</td></tr>';
          // homonyme : question « Même joueur ? » sous la ligne ; « Oui » refusé (on ne fusionne pas en renommant), « Non » demande la date de naissance
          if (hc.length) {
            var nm_ = cleanName(state.names[r[0]]), no_ = st === 'nobirth' || st === 'badbirth' || st === 'samebirth' || (st === 'ok' && HO.status(hc, state.homo[r[0]]) === 'no'), o_ = { ref: 'pl-' + r[0], name: nm_, group: r[2], cands: hc, answer: no_ ? 'no' : null, refused: st === 'refused', jumpHint: st === 'ask', dateField: no_ ? { value: nameBirth(r[0]) } : null };
            if (st === 'nobirth') { o_.birthErr = 'val.homonym_birth_missing'; o_.birthErrP = [nm_]; } else if (st === 'badbirth') { o_.birthErr = 'val.date_format'; } else if (st === 'samebirth') { o_.birthErr = 'val.homonym_same_birth'; o_.birthErrP = [nm_, nameBirth(r[0])]; }
            h += '<tr class="homo-row" data-for="' + r[0] + '"><td colspan="4">' + HO.boxHTML(o_, esc, t) + '</td></tr>';
          }
        });
        return h + '</tbody></table></div></section></main>';
      }
      if (!rows.length) return h + '<p class="muted">' + esc(t('hist.no_rows')) + '</p></section></main>';
      h += '<div class="scroll"><table class="hist"><thead><tr><th>' + esc(t('hist.player')) + '</th>' + HEAD[kind].map(function (x) { return '<th class="num" title="' + esc(t('stat.' + x)) + '">' + esc(t('stat.' + x, true)) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var p = DATA.players[r[1]] || { name: '?', pos: '' }, rg = kind === 'sk' && r.length > OFFSET + COLS.sk.length ? r[OFFSET + COLS.sk.length] : null;
        if (rg) p = { name: p.name, pos: rg };   // groupe de poste de la LIGNE (migration 66 : un joueur fusionné F/D garde le groupe de chaque saison)
        h += '<tr' + (r[4] === 1 ? ' class="manual"' : '') + '><td>' + esc(p.name) + (kind === 'sk' ? ' <span class="muted">' + esc(t('pc.' + p.pos) === 'pc.' + p.pos ? p.pos : t('pc.' + p.pos)) + '</span>' : '') + (r[4] === 1 ? ' <span class="badge" title="' + esc(t('hist.manual_tip')) + '">' + esc(t('hist.manual_badge')) + '</span>' : '') + '</td>' +
          COLS[kind].map(function (c, ci) { var cs = cellState(kind, r[0], c); return '<td class="num"><input class="cell ' + cs + '" data-k="' + kind + '" data-id="' + r[0] + '" data-c="' + c + '" value="' + esc(shown(kind, r, ci)) + '" inputmode="decimal" aria-label="' + esc(p.name + ' ' + t('stat.' + HEAD[kind][ci])) + '"' + (cs === 'inv' ? ' title="' + esc(fixText(kind, c)) + '" aria-invalid="true"' : '') + '></td>'; }).join('') +
          '<td>' + (r[4] === 1 ? '<button class="btn ghost small" data-hist="restore" data-k="' + kind + '" data-id="' + r[0] + '" title="' + esc(t('hist.restore_tip')) + '">' + esc(t('hist.restore')) + '</button>' : '') + '</td></tr>';
      });
      return h + '</tbody></table></div></section></main>';
    }
    return { homoAnswer: homoAnswer, setBirth: setBirth, nameCands: nameCands, setName: setName, nameState: nameState, namesEdited: namesEdited, plShown: plShown, sync: sync, state: state, view: view, barHTML: barHTML, t: t, fmt: fmt, setField: setField, setEdit: setEdit, cancel: cancel, doPush: doPush, restore: restore, doPull: doPull, doLogin: doLogin, rowsShown: rowsShown, seasons: seasons, editedRows: editedRows, invalidCount: invalidCount, manualCount: manualCount, cellState: cellState, fixText: fixText, helpHTML: helpHTML };
  }

  var api = { makeHistApp: makeHistApp, parse: parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTHIST = api;

  // volet de la page Franchise (connect/ft_shell.js : monté à sa première ouverture ; sans coquille, tout de suite sur #app)
  if (typeof document !== 'undefined') root.FTSHELL.mountPane('hist', function (rootEl) {
    // ls.set lève quand le stockage est plein : live_mount.js s'en sert pour le détecter (FTTEXT.localStore ne lève pas)
    var DATA0 = JSON.parse(document.getElementById((rootEl.getAttribute && rootEl.getAttribute('data-data')) || 'data').textContent), ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); }, remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    var CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var host = FTLM.run({ DATA0: DATA0, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: makeHistApp, assemble: FTLIVE.assembleHistory });
    rootEl.addEventListener('change', function (e) {
      var el = e.target, a = host.app(); if (!a) return;
      if (el.dataset && el.dataset.homo === 'birth') { a.setBirth(el.dataset.ref, el.value); host.draw('input.cell.date[data-homo="birth"][data-ref="' + el.dataset.ref + '"]'); return; }
      if (el.dataset && el.dataset.pid) { a.setName(+el.dataset.pid, el.value); host.draw(); return; }
      if (el.dataset && el.dataset.c) {       // une cellule : mise à jour sur place pour ne pas perdre le focus
        a.setEdit(el.dataset.k, +el.dataset.id, el.dataset.c, el.value); var cs = a.cellState(el.dataset.k, +el.dataset.id, el.dataset.c); el.className = 'cell ' + cs;
        if (cs === 'inv') { el.title = a.fixText(el.dataset.k, el.dataset.c); el.setAttribute('aria-invalid', 'true'); } else { el.removeAttribute('title'); el.removeAttribute('aria-invalid'); }
        var bar = document.getElementById('hist-bar'); if (bar) bar.innerHTML = a.barHTML(); return;
      }
      if (el.id === 'hist-kind') a.setField('kind', el.value); else if (el.id === 'hist-season') a.setField('season', el.value); else if (el.id === 'hist-gt') a.setField('gt', el.value); else if (el.id === 'hist-filter') a.setField('filter', el.value); else return;
      host.draw('#' + el.id);        // garde le focus sur le champ changé
    });
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null, a = host.app(); if (!b || !a) return;
      if (b.dataset.lang) { a.state.lang = b.dataset.lang; host.draw(); }
      else if (b.dataset.hist === 'cancel') { a.cancel(); host.draw(); }
      else if (b.dataset.homo) { var hr = b.dataset.ref, hk = b.dataset.homo; a.homoAnswer(hr, hk, +b.dataset.id); host.draw(hk === 'no' ? 'input.cell.date[data-homo="birth"][data-ref="' + hr + '"]' : '#homo-' + hr + ' button'); }
      else if (b.dataset.hist === 'restore') { a.restore(host.client, b.dataset.k, +b.dataset.id).then(function () { host.draw(); }); }
    });
    FH.bind(rootEl); HO.bindKeys(rootEl);       // aide : délégation sur rootEl, survit aux redessins
    // Modifications non enregistrées : avertissement du navigateur avant de rafraîchir, fermer l'onglet ou changer de page
    // (« Recharger depuis Supabase » les garde : l'état de la page est recopié)
    window.addEventListener('beforeunload', function (e) { var a = host.app(); if (!a || !(a.editedRows() > 0)) return; e.preventDefault(); e.returnValue = ''; return ''; });
    host.start();
  });
})(typeof window !== 'undefined' ? window : this);
