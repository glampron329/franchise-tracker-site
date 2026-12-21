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

;/* Colonnes des tables de l'export d'une franchise, pour l'en-tête d'un CSV de table vide (2026-12-14).
   FICHIER GÉNÉRÉ par connect/make_export_cols.py depuis db/schema.sql : ne pas modifier à la main. */
(function (root) {
  var COLS = {
    franchise: ["id", "name", "abbreviation", "first_season_start_year", "current_season_start_year", "current_game_date", "color_primary", "color_secondary", "color_tertiary", "games_per_season", "ui_locale", "is_expansion"],
    team: ["id", "code", "name_en", "name_fr", "color_1", "color_2", "color_3", "conference", "division", "is_active", "franchise_code", "hr_code"],
    franchise_league_team: ["id", "franchise_id", "team_code", "source", "name_en", "name_fr", "city_en", "city_fr", "color_1", "color_2", "color_3", "logo", "conference", "division", "history_franchise_code", "replaces_team_code", "active_from", "active_to", "team_id"],
    player: ["id", "franchise_id", "legacy_key", "first_name", "last_name", "full_name", "birth_date", "height_in", "weight_lb", "handedness", "player_type", "position_original", "position_current", "position_group", "country", "draft_year", "draft_round", "draft_pick", "draft_team", "nhl_id", "hr_id", "origin", "position_secondary_original"],
    player_stint: ["id", "franchise_id", "player_id", "jersey_number", "status_at_acquisition", "acquired_on", "acquired_via", "departed_on", "departed_via", "rookie_gp_current", "rookie_gp_previous"],
    position_change: ["id", "franchise_id", "player_id", "changed_on", "from_primary", "from_secondary", "to_primary", "to_secondary"],
    skater_season_stats: ["id", "franchise_id", "player_id", "season", "game_type", "origin", "position", "age", "status", "gp", "g", "a", "pts", "plus_minus", "pim", "shots", "gwg", "ppg", "ppp", "shg", "shp", "toi_minutes", "fow", "fot", "hits", "blocks", "giveaways", "takeaways", "oa_start", "oa_end", "manual", "import_job", "hr_pos"],
    goalie_season_stats: ["id", "franchise_id", "player_id", "season", "game_type", "origin", "age", "status", "gp", "w", "l", "otl", "so", "saves", "shots_against", "goals_against", "minutes", "pim", "g", "a", "oa_start", "oa_end", "manual", "import_job"],
    player_rating: ["franchise_id", "player_id", "season", "oa"],
    role_assignment: ["id", "franchise_id", "season", "slot", "player_id"],
    roster_move: ["id", "franchise_id", "season", "moved_on", "player_id", "player_key", "move", "injury_return_on", "games_missed", "waiver_claimed"],
    team_season_stats: ["id", "franchise_id", "season", "game_type", "gp", "w", "l", "otl", "t", "points", "rw", "row_", "gf", "ga", "ppg", "pp_opportunities", "shga", "ppga", "times_shorthanded", "shgf", "home_w", "home_l", "home_otl", "away_w", "away_l", "away_otl", "result", "origin", "manual", "import_job"],
    standing: ["id", "franchise_id", "season", "team_id", "team_code", "overall_rank", "w", "l", "otl", "points", "clinch", "conference", "division", "division_rank", "draft_rank", "gf", "ga", "home_w", "home_l", "home_otl", "away_w", "away_l", "away_otl", "div_w", "div_l", "div_otl", "conf_w", "conf_l", "conf_otl", "oconf_w", "oconf_l", "oconf_otl", "rw", "qp_w", "qp_l", "qp_otl", "clinch_game_no", "qp_rw"],
    schedule_game: ["franchise_id", "season", "game_no", "game_date", "opponent_code", "is_home", "goals_for", "goals_against", "result_type", "clinch_status"],
    playoff_series: ["id", "franchise_id", "season", "round", "conference", "slot", "team_a_id", "team_a_code", "team_b_id", "team_b_code", "wins_a", "wins_b", "winner_team_id"],
    stanley_cup_result: ["franchise_id", "season", "champion_team_id", "finalist_team_id", "conn_smythe_player_id"],
    stanley_cup_member: ["id", "franchise_id", "season", "position_group", "sort_order", "player_key", "player_id"],
    award_win: ["id", "franchise_id", "award_id", "season", "place", "player_id", "player_key", "team_code", "stat_value", "origin", "manual", "import_job"],
    all_star_selection: ["id", "franchise_id", "season", "team_level", "position", "player_id", "player_key", "team_code", "origin", "manual", "import_job"],
    historical_award_counts: ["franchise_id", "award_code", "counts"],
    retirement: ["id", "franchise_id", "retired_season", "player_id", "player_key", "team_code", "position", "hof_nominee", "hof_year", "gp", "g", "a", "plus_minus", "w", "so", "sv_pct", "gaa", "ms_g05", "ms_a075", "ms_p1", "ms_20g", "ms_30g", "ms_50g", "ms_50p", "ms_75p", "ms_100p", "ms_20w", "ms_30w", "ms_c30w", "ms_40w", "ms_wins"],
    salary_cap_season: ["franchise_id", "season", "effective_on", "cap", "floor", "player_min", "ahl_exemption", "player_max_one_way", "player_max_two_way"],
    contract: ["id", "franchise_id", "player_id", "signed_on", "event_type", "contract_type", "first_season", "years", "aav", "start_on", "end_on", "planned_end_on", "age_threshold", "source_row", "chl_contract", "trade_id", "roster_move_id", "offer_sheet_id"],
    contract_year: ["contract_id", "season", "cap_hit", "clause"],
    offer_sheet: ["id", "franchise_id", "signed_on", "player_id", "event_type", "compensation", "partner_team_id", "partner_team_code"],
    offer_sheet_pick: ["id", "franchise_id", "offer_sheet_id", "slot", "team_code", "pick_year", "pick_round"],
    trade: ["id", "franchise_id", "traded_on", "partner_team_id", "partner_team_code", "notes"],
    trade_asset: ["id", "trade_id", "direction", "asset_type", "player_key", "player_id", "pick_year", "pick_round", "pick_original_team_id", "retained_salary", "retained_years"],
    draft_pick_initial: ["franchise_id", "draft_year", "round", "original_team_code", "owned"],
    draft_pick: ["id", "franchise_id", "draft_year", "round", "original_team_id", "original_team_code", "overall_pick", "selected_player_id", "selected_player_key", "status"],
    draft_lottery: ["franchise_id", "draft_year", "pick", "pre_lottery_rank", "team_id", "team_code"],
    draft_top3: ["franchise_id", "draft_year", "pick", "team_id", "player_name", "position", "potential"],
    draft_pick_value: ["franchise_id", "overall_pick", "value"],
    data_issue: ["id", "franchise_id", "entity", "source_sheet", "source_row", "player_id", "code", "severity", "message", "current_value", "suggested_value", "status"],
    award: ["id", "code", "scope"],
    league_season_hist: ["id", "franchise_id", "season", "team_code", "lineage_code", "team_name", "gp", "w", "l", "t", "otl", "points", "division", "conference", "div_rank", "div_size", "result", "po_text", "origin", "manual", "import_job"],
    cup_final_hist: ["id", "franchise_id", "season", "nhl_champion", "nhl_finalist", "champion_name", "finalist_name", "cancelled", "origin", "manual", "import_job"],
    opening_dead_cap: ["id", "franchise_id", "kind", "player_name", "name_key", "player_id", "amount", "seasons", "created_at"],
    nhl_career_record: ["id", "franchise_id", "position_group", "category", "rank", "player_name", "value", "status", "player_id", "manual"],
    record_threshold: ["franchise_id", "code", "season", "playoffs", "career_season", "career_playoffs", "career_season_short", "career_playoffs_short"],
    team_rating_param: ["franchise_id", "grp", "substractor", "multiplier", "addition", "global_weight"],
    team_rating_weight: ["franchise_id", "grp", "slot", "internal_weight"],
    draft_success_rate: ["franchise_id", "band", "pick_from", "pick_to", "regular", "impact", "star"],
    historical_award_player: ["franchise_id", "award_code", "player_id", "times"],
    hall_of_fame: ["id", "franchise_id", "inducted_year", "category", "player_name", "hr_id", "player_id", "origin", "manual", "import_job"]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = COLS; else root.FTEXPORTCOLS = COLS;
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
  var COLS = root.FTEXPORTCOLS || (typeof require !== 'undefined' ? require('./ft_export_cols.js') : {});   // en-tête d'une table vide (généré depuis db/schema.sql)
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
    ['offer_sheet', 'offer_sheet', 'id', ['P', 'T:partner_team_code']], ['offer_sheet_pick', 'offer_sheet_pick', 'id', ['T:team_code', 'O']], ['trade', 'trade', 'id', ['T:partner_team_code']],
    ['trade_asset', 'trade_asset', 'trade_id,id', ['TR', 'P', 'I:pick_original_team_id']], ['draft_pick_initial', 'draft_pick_initial', 'draft_year,round,original_team_code', ['T:original_team_code']],
    ['draft_pick', 'draft_pick', 'id', ['T:original_team_code', 'P:selected_player_id']], ['draft_lottery', 'draft_lottery', 'draft_year,pick', ['T:team_code']],
    ['draft_top3', 'draft_top3', 'draft_year,pick', ['I:team_id']], ['draft_pick_value', 'draft_pick_value', 'overall_pick', []], ['data_issue', 'data_issue', 'id', ['P']], ['award', 'award', 'id', []],
    ['league_season_hist', 'league_season_hist', 'season,team_code', []], ['cup_final_hist', 'cup_final_hist', 'season', []],   // 109 : classement réel de la ligue (tables facultatives)
    ['opening_dead_cap', 'opening_dead_cap', 'id', ['P']],   // 145 : cap mort de départ (table facultative ; player_name saisi gardé tel quel)
    // 2026-12-14 : réglages et références propres à la franchise, lus par les pages ou leurs vues (records réels de la LNH, minimums des records,
    // note d'équipe, taux de réussite du repêchage, honneurs d'avant la franchise reliés aux joueurs, Temple de la renommée) : sans eux,
    // l'export ne permettait pas de reconstruire les Records, les Fiches, l'Analyse ni le Repêchage (connect/test_export_roundtrip.js)
    ['nhl_career_record', 'nhl_career_record', 'position_group,category,rank,id', ['P']], ['record_threshold', 'record_threshold', 'code', []],
    ['team_rating_param', 'team_rating_param', 'grp', []], ['team_rating_weight', 'team_rating_weight', 'grp,slot', []],
    ['draft_success_rate', 'draft_success_rate', 'band', []], ['historical_award_player', 'historical_award_player', 'award_code,player_id', ['P']],
    ['hall_of_fame', 'hall_of_fame', 'inducted_year,id', ['P']]
  ];
  // Tables lues par les pages ou par leurs vues (live_data.js : tableDefs, VERSION_DEPS) et volontairement HORS de l'export, avec la raison.
  // Toute autre table lue doit être dans TABLES (connect/test_export.js le vérifie) : l'export reconstruit la franchise de bout en bout.
  var NOT_EXPORTED = {
    label: 'textes de l\'application (db/seed_labels.sql), identiques pour toutes les franchises',
    ref_player_team_season: 'référence globale Hockey-Reference (reference/ref_player_team_season.csv, db/138)',
    ref_player_alias: 'référence globale Hockey-Reference (db/136)', ref_player_position: 'référence globale Hockey-Reference (db/136)',
    card_cache: 'cache des fiches, recalculé par la base', data_version: 'compteur de versions du cache des pages'
  };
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
  // head : colonnes imposées quand rows est vide (table sans ligne : en-tête seul, 2026-12-14)
  function csv(rows, lang, head) {
    var cols = rows.length ? [] : (head || []).slice(); rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
    return '﻿' + [cols.join(';')].concat(rows.map(function (r) { return cols.map(function (c) { return cell(r[c], lang); }).join(';'); })).join('\r\n') + '\r\n';
  }
  // insère des colonnes juste après une colonne existante (sinon à la fin) ; une colonne ajoutée n'écrase JAMAIS une colonne de la table
  // (2026-12-14 : opening_dead_cap.player_name, nom saisi, était remplacé par le nom de la fiche liée ou vidé)
  function after(row, key, add) { add = Object.keys(add).reduce(function (o, a) { if (!(a in row)) o[a] = add[a]; return o; }, {}); var out = {}, done = false; Object.keys(row).forEach(function (k) { out[k] = row[k]; if (k === key) { Object.keys(add).forEach(function (a) { out[a] = add[a]; }); done = true; } }); if (!done) Object.keys(add).forEach(function (a) { out[a] = add[a]; }); return out; }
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
        files.push({ name: fileName(i, tb[0]), data: csv(flat, lang, ['franchise_id', 'award_code', 'player_key', 'player_name', 'count']) }); return;
      }
      function shape(r0) {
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
      }
      rows = rows.map(shape);
      // table vide : colonnes de la table (COLS), transformées comme une ligne (noms ajoutés, logo et owner_id retirés)
      var head = !rows.length && COLS[tb[1]] ? Object.keys(shape(COLS[tb[1]].reduce(function (o, c) { o[c] = null; return o; }, {}))) : null;
      files.push({ name: fileName(i, tb[0]), data: csv(rows, lang, head) });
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
  var api = { TABLES: TABLES, NOT_EXPORTED: NOT_EXPORTED, GLOBAL: GLOBAL, build: build, run: run, csv: csv, cell: cell };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTEXPORT = api;
})(typeof window !== 'undefined' ? window : this);

;/* Moteur commun des grilles de saisie : logique pure (sans DOM), testable sous Node.
   Collage d'un bloc copié d'un tableur, déplacement vertical, pile d'annulation (Ctrl+Z), résultat d'une écriture. */
(function (root) {
  // Un collage est traité comme un bloc dès qu'il contient une tabulation ou un saut de ligne (sinon : collage natif dans la case)
  function isBlock(text) { return /[\t\n\r]/.test(String(text == null ? '' : text)); }

  // Bloc → matrice de lignes et de cellules. Seule la DERNIÈRE ligne vide (saut de ligne final ajouté par le tableur) est ignorée :
  // une ligne vide au milieu du bloc reste une ligne (elle vide les cases correspondantes), sinon les lignes suivantes seraient décalées.
  function parsePaste(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    return lines.map(function (l) { return l.split('\t'); });
  }

  // Ligne d'arrivée après Entrée (move = 1) ou ↑ (move = -1), dans l'ordre des lignes visibles.
  // grow : la grille ajoute une ligne vide en bas (journal) ; descendre depuis la dernière ligne vise la ligne suivante, qui existera après l'écriture.
  function nextRow(list, r, move, grow) {
    var pos = list.indexOf(r); if (pos < 0) return r;
    var p = pos + move;
    if (p < 0) return list[0];
    if (p >= list.length) return grow && move > 0 ? r + 1 : list[list.length - 1];
    return list[p];
  }

  // Cases visées par un collage commençant en (r, c).
  // rows : lignes visibles dans l'ordre ; cols : colonnes dans l'ordre de l'écran (une colonne non modifiable consomme sa valeur sans l'écrire).
  // grow : les lignes manquantes sont créées à la suite (journal) ; sinon le bloc s'arrête à la dernière ligne.
  function pasteTargets(rows, cols, r, c, matrix, grow) {
    var out = [], pos = rows.indexOf(r), c0 = cols.indexOf(c);
    if (c0 < 0) return out;
    if (pos < 0) { if (!grow) return out; rows = [r]; pos = 0; }
    matrix.forEach(function (line, i) {
      var p = pos + i, row = p < rows.length ? rows[p] : grow ? rows[rows.length - 1] + (p - rows.length + 1) : undefined;
      if (row === undefined) return;
      line.forEach(function (val, j) { var col = cols[c0 + j]; if (col !== undefined) out.push({ r: row, c: col, v: val }); });
    });
    return out;
  }

  // Résultat d'une écriture, quelle que soit la forme rendue par la page :
  // true → écrite ; null / undefined → case non modifiable (ignorée sans être comptée comme refusée) ;
  // false → refusée (message générique) ; { ok: false, k, p } → refusée avec un message qui dit comment corriger.
  function result(x) {
    if (x === true || (x && x.ok === true)) return { ok: true };
    if (x === null || x === undefined) return { ok: null };
    if (x && typeof x === 'object') { var o = { ok: false, k: x.k || 'val.bad_value', p: x.p || [] }; if (x.stay) o.stay = true; if (x.revert) o.revert = true; return o; }   // stay : case « Joueur », plusieurs joueurs possibles (Entrée garde le focus) ; revert : la case reprend sa valeur (grid_input.js)
    return { ok: false, k: 'val.bad_value', p: [] };
  }

  // Valeur inchangée : Entrée sans rien modifier ne doit pas créer de saisie
  function same(a, b) { return String(a == null ? '' : a).trim() === String(b == null ? '' : b).trim(); }

  // Pile d'annulation : on y garde l'état des saisies AVANT chaque modification (copie sérialisée)
  function makeUndo(limit) {
    var st = [], max = limit || 50;
    return {
      push: function (s) { if (s == null || st[st.length - 1] === s) return; st.push(s); if (st.length > max) st.shift(); },
      pop: function () { return st.length ? st.pop() : null; },
      clear: function () { st = []; },
      size: function () { return st.length; }
    };
  }

  // Nombre tapé ou collé, selon la langue de l'écran (décision du 2026-11-15) : $ et espaces acceptés partout.
  // Anglais : la virgule sépare les milliers (8,500,000 ; 1,450), le point est décimal ; une virgule hors groupes de 3 chiffres est refusée.
  // Français : l'espace sépare les milliers (8 500 000), la virgule est décimale (2,45) ; le point décimal est aussi accepté.
  // Rend '' (vide), un nombre, ou NaN (refusé).
  function num(raw, lang) {
    var s = String(raw == null ? '' : raw).trim().replace(/[\s\u00a0\u202f$]/g, '');
    if (s === '') return '';
    if (lang === 'en') { if (s.indexOf(',') >= 0) { if (!/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return NaN; s = s.replace(/,/g, ''); } }
    else { if ((s.match(/,/g) || []).length > 1 || (s.indexOf(',') >= 0 && s.indexOf('.') >= 0)) return NaN; s = s.replace(',', '.'); }
    return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
  }
  // Icônes des bulles de case (erreur ⊗, avertissement triangle) : seule définition, pour cellTip ci-dessous (.al-tip),
  // connect/grid_input.js (.gi-tip, valeur refusée) et season/draft_views.js (Choix de départ). Maquette 4i, 2026-12-07.
  var TIP_IC = {
    err: '<svg class="tip-ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    warn: '<svg class="tip-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.9 14.7 13.8H1.3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.2v3.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.8" r="1" fill="currentColor"/></svg>'
  };

  // Bulle du message d'une case en erreur ou en avertissement (maquettes 4i et 4j, acceptées le 2026-12-07) : SEULE définition, pour
  // season/grid_engine.js (grilles et mises en page libres), entry/entry_ui.js (Statistiques, et patch après un recalcul) et events/events_ui.js (Effectif).
  // m : alertes de la case [{ level: 'err'|'warn', k, p }] ; id : identifiant stable de la bulle (tipId) ; text(a) : message traduit ; esc : échappement HTML.
  // Rend { attrs, tip } : attrs à poser sur le champ (aria-describedby, aria-invalid si erreur) ; tip : <span class="al-tip" role="tooltip">.
  // La bulle est ouverte par le CSS (focus, survol) et placée par FTTIP (connect/grid_input.js).
  function tipId(r, c) { return 'al-' + r + '-' + String(c).replace(/[^\w-]/g, '_'); }   // sélecteur stable #al-<ligne>-<colonne>
  function cellTip(m, id, text, esc) {
    if (!m || !m.length) return { attrs: '', tip: '' };
    var err = m.some(function (a) { return a.level === 'err'; });
    return { attrs: ' aria-describedby="' + id + '"' + (err ? ' aria-invalid="true"' : ''),
      tip: '<span class="al-tip' + (err ? '' : ' wn') + '" id="' + id + '" role="tooltip">' + (err ? TIP_IC.err : TIP_IC.warn) + esc(m.map(text).join(' ')) + '</span>' };
  }
  // attributs posés sur le premier champ (input ou select) d'un fragment HTML
  function withAttrs(html, attrs) { return attrs ? String(html).replace(/<(input|select)\b/, '<$1' + attrs) : html; }
  // case <td class="ci…">champ</td> déjà écrite : ajoute la bulle et les attributs ; l'identifiant vient des data-r et data-c du champ
  function withTip(html, m, text, esc) {
    if (!m || !m.length) return html;
    var r = /data-r="([^"]*)"/.exec(html), c = /data-c="([^"]*)"/.exec(html), tp = cellTip(m, tipId(r ? r[1] : '', c ? c[1] : ''), text, esc);
    return withAttrs(html, tp.attrs).replace(/<\/td>$/, tp.tip + '</td>');
  }

  var api = { tipIc: TIP_IC, cellTip: cellTip, tipId: tipId, withTip: withTip, num: num, isBlock: isBlock, parsePaste: parsePaste, nextRow: nextRow, pasteTargets: pasteTargets, result: result, same: same, makeUndo: makeUndo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTGIC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Moteur commun des grilles de saisie : clavier, collage, focus après redessin, annulation (Ctrl+Z), avertissement avant de quitter.
   Branché une fois par page : FTGI.attach({ rootEl, host, adapter }). La logique pure est dans grid_input_core.js (FTGIC).

   adapter (seul write est obligatoire) :
     write(r, c, raw, el)  → true (écrite) | false ou { ok: false, k, p } (refusée) | null (case non modifiable, ignorée)
                             { ok: false, k, p, revert: true } : refus sans texte à garder (case obligatoire vidée) ; seul le message k est annoncé,
                             sans « Valeur refusée : « … » » ni bulle, et la case reprend sa valeur d'avant, comme Échap (revue clavier 7, 2026-12-13)
     rows(c, el)           → lignes visibles dans l'ordre (Entrée, ↑/↓, collage) ; par défaut : l'ordre des cases de la colonne à l'écran
     grow                  → true si la grille ajoute des lignes en bas (journal : une ligne vide attend la saisie suivante)
     cols(c, el)           → colonnes dans l'ordre de l'écran, pour le collage (une colonne non modifiable prend sa valeur sans l'écrire)
     na(r, c)              → true si la case ne s'applique pas (hachurée) : le collage la saute
     snapshot() / restore(s) → copie sérialisée des saisies en attente (Ctrl+Z)
     pending()             → nombre de lignes en attente d'envoi (avertissement avant de quitter)
     patch(r, el)          → facultatif : recalculer la ligne sans tout redessiner après une modification (le focus reste en place)
     redrawEach            → facultatif : redessiner après chaque case collée (cases qui dépendent d'autres cases de la ligne)
     targets(el, matrix)   → facultatif : cases visées par un collage [{ r, c, v }] quand la grille n'est pas un simple tableau (null : calcul habituel)
     onKey(e, el)          → facultatif : raccourcis propres à la page ; rend true s'il a traité la touche
     barKeys()             → facultatif : raccourcis propres à la page, HTML ajouté avant Ctrl+Z dans la barre d'état (<span class="gbar-key">…)
     isCell(el)            → facultatif : élément de la grille géré par le moteur (par défaut : .cell avec data-r et data-c)
     t(k, short)           → libellé (barre d'état et bulles)
     alerts()              → nombre d'alertes de la vue affichée (barre d'état)
     storageOk()           → false si le navigateur a refusé d'enregistrer les saisies (barre en erreur)
     unsaved()             → facultatif : page qui ne garde rien dans le navigateur (Historique) : texte affiché à la place de
                             « Enregistré sur cet ordinateur » tant qu'une saisie attend (maquette campagne_saisie_2026-12-13, approuvée)
     ctx()                 → clé de la vue affichée (onglet, saison…) : une valeur refusée reste attachée à sa vue
     plCtx(el)             → facultatif : contexte FTPC de la case « Joueur » el (input.pcombo[role=combobox][aria-controls=ft-pl]) ou null ;
                             la liste flottante #ft-pl est alors pilotée ici (voir « Case Joueur » plus bas)
     plCommit(el, how)     → facultatif : validation d'une case « Joueur » hors grille (sans data-r : Statistiques › Ajouter un joueur) ;
                             how = 'enter' | 'tab' | 'click' | 'blur' ; rend le résultat ({ ok, stay, hold }) ou rien ; hold : Tab refusé garde le focus
                             (page Fiches, 2026-12-10)
     plCancel(el)          → facultatif : Échap sur une case « Joueur » hors grille refusée ; la page efface son refus et rend true
   Barre d'état (maquette docs/maquettes/saisie_moteur_commun.html, variante A) : dernier enfant de <main>, toujours visible ;
   case refusée : le texte tapé reste, td.err.rej, bulle .gi-tip qui dit comment corriger.
   Revue de design du 2026-12-05 (maquette docs/maquettes/revue_design.html, approuvée) :
   - actions(t, esc, o) : barre d'actions commune des pages de saisie : bouton-menu « Exporter » (menu à divulgation : flèches, Début, Fin, Échap ;
     entrées CSV et sauvegarde avec leur ligne d'explication), séparateur, « Effacer mes saisies » en .btn.danger.
     Sélecteurs stables : .gi-pop > button[data-gi-menu="export"][aria-expanded][aria-controls="gi-export"] ; #gi-export > button.gi-mi[data-act="csv|json"] ;
     button.btn.danger[data-act="reset"].
   - sélecteur segmenté .seg[role=radiogroup] > button[role=radio][aria-checked] : un seul arrêt de Tab, ← → ↑ ↓ Début Fin choisissent ; le focus reste dessus après le redessin.
   - grilles : th.num posé sur l'en-tête des colonnes de chiffres (chiffres à droite) ; repère de lecture th.gi-cur sur l'en-tête de la colonne qui a le focus.
   Bulles des cases (maquette docs/maquettes/4j_bulles_suite.html, acceptée le 2026-12-07) :
   - FTTIP (ci-dessous, seule définition) place en position:fixed toute bulle affichée (.al-tip, .gi-tip) de la page ; branché par attach.
   - FTTIP.reveal : la case qui reçoit le focus n'est jamais sous une colonne collante de sa ligne (scroll-padding-inline mesuré + défilement explicite).
   Case « Joueur » (maquette docs/maquettes/saisie_nom_joueur.html, validée par Gabriel le 2026-12-08) : une seule liste #ft-pl par page, dans
   document.body (hors de la grille redessinée), même règle de placement que FTTIP ; contenu FTPC.listHTML (connect/player_combo.js).
   Lettres : ouvre la liste (un seul joueur possible : choisi d'avance) ; ↑/↓ : parcourent la liste ouverte, sinon changent de ligne ;
   Alt+↓ : toute la liste par groupe de poste (liste fermée seulement) ; Entrée : choisit et descend, plusieurs joueurs possibles (stay) :
   le focus reste et la liste se rouvre ; Tab : choisit et avance toujours (refus si ambigu ou introuvable) ; Échap : ferme la liste, puis
   remet la valeur d'avant ; clic : choisit, le focus reste dans la case. La règle Entrée des <select> (2026-11-11) ne s'y applique pas.
   Case à liste (maquette docs/maquettes/listes_longues.html, variante B approuvée par Gabriel le 2026-12-09) : nationalité, équipe, clause ;
   input.vcombo[role=combobox][aria-controls=ft-vl], liste #ft-vl (contenu FTVC.listHTML, connect/value_combo.js), mêmes touches que la case « Joueur »
   (function combos) ; adapter.vcKind(el) facultatif (sinon la sorte enregistrée par la page au dessin, FTVC.get(data-vd)). FTGI.combos(rootEl, adapter) :
   les mêmes cases dans une page sans grille (Configuration).
   - barre d'état : plus de ligne de correction ; le message de refus de #gbar-live est masqué à l'écran (toujours lu) quand la bulle de la case
     active l'affiche (.gbar-live.tipd) ; --gbar-h suit la hauteur réelle de la barre (ResizeObserver).
*/
(function (root) {
  var C = root.FTGIC || (typeof require !== 'undefined' ? require('./grid_input_core.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var PCX = root.FTPC || (typeof require !== 'undefined' ? require('./player_combo.js') : null);   // case « Joueur » : correspondances et rendu de la liste

  function cellSel(r, c) { return '.cell[data-r="' + r + '"][data-c="' + String(c).replace(/"/g, '\\"') + '"]'; }
  // case à cocher de la grille : valeur « 1 » (cochée) ou « » (vide), comparée à son état au dernier dessin (defaultChecked)
  function isChk(el) { return el.tagName === 'INPUT' && el.type === 'checkbox'; }
  function valueOf(el) { return isChk(el) ? (el.checked ? '1' : '') : el.value; }
  // valeur affichée au dernier dessin : sert à savoir si la case a vraiment été modifiée
  function committed(el) {
    if (isChk(el)) return el.defaultChecked ? '1' : '';
    if (el.tagName === 'SELECT') { for (var i = 0; i < el.options.length; i++) if (el.options[i].defaultSelected) return el.options[i].value; return el.options.length ? el.options[0].value : ''; }
    if (el.dataset && el.dataset.giRaw !== undefined) return el.dataset.giRaw;   // texte refusé remis dans la case : déjà traité, pas « en cours de frappe »
    return el.defaultValue;
  }
  function dirty(el) { return !C.same(valueOf(el), committed(el)); }
  function markCommitted(el) { if (isChk(el)) { el.defaultChecked = el.checked; return; } if (el.tagName === 'SELECT') { for (var i = 0; i < el.options.length; i++) el.options[i].defaultSelected = el.options[i].selected; } else el.defaultValue = el.value; }

  var IC = {
    warn: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1.5 15.2 14H.8L8 1.5Zm-.8 4.3v4.4h1.6V5.8H7.2Zm0 5.6v1.6h1.6v-1.6H7.2Z"/></svg>',
    ok: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="m3 8.5 3.2 3L13 4.5"/></svg>',
    undo: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M5.5 3 2.5 6l3 3M3 6h6.5a4 4 0 0 1 0 8H6"/></svg>',
    dl: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13.5h10"/></g></svg>',
    trash: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5"/></g></svg>',
    disk: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M2.5 2.5h9l2 2v9h-11zM5 2.5v4h6v-4M5 13.5v-4h6v4"/><path stroke="currentColor" stroke-width="2" d="M3 13 13 3"/></svg>'
  };
  var esc = TX.esc;
  // chevron du bouton « Exporter » : celui de la coquille (connect/ft_shell.js), lu à l'appel (chargée avant sur chaque page)
  function chev() { return (root.FTSHELL || require('./ft_shell.js')).CHEV; }

  // ---- barre d'actions commune (Statistiques, Effectif, Début de saison, Résultats, Honneurs, Repêchage…) ----
  // o.csvSub : clé de la ligne d'explication de l'export CSV (null : pas de ligne) ; o.before : HTML placé avant le menu (ex. bouton Importer)
  function actions(t, e, o) {
    o = o || {}; e = e || esc;
    var sub = function (k) { return k ? '<small>' + e(t(k)) + '</small>' : ''; };
    return '<div class="acts gi-acts">' + (o.before || '') + '<div class="gi-pop"><button type="button" class="btn" data-gi-menu="export" aria-expanded="false" aria-controls="gi-export">' + IC.dl + '<span>' + e(t('entry.export')) + '</span>' + chev() + '</button>' +
      '<div class="gi-pop-list" id="gi-export" role="group" aria-label="' + e(t('entry.export')) + '" hidden>' +
      '<button type="button" class="gi-mi" data-act="csv"><span>' + e(t('entry.export_csv')) + '</span>' + sub(o.csvSub === undefined ? 'entry.export_csv_sub' : o.csvSub) + '</button></div></div>' +   // « Sauvegarder les données » (JSON) retiré le 2026-12-14 (Gabriel)
      '<span class="gi-sep" aria-hidden="true"></span><button type="button" class="btn danger" data-act="reset">' + IC.trash + '<span>' + e(t('entry.reset')) + '</span></button></div>';
  }
  // sélecteur segmenté à un seul arrêt de Tab : attributs d'une option (tabindex roulant)
  function radio(on) { return ' role="radio" aria-checked="' + !!on + '" tabindex="' + (on ? 0 : -1) + '"'; }

  // ---- FTTIP : placement des bulles de case (.al-tip : message de la case ; .gi-tip : valeur refusée), maquette 4j ----
  // À chaque focus, survol, défilement (fenêtre ET cadres .scroll, en capture) ou redimensionnement, chaque bulle affichée passe en position:fixed (.fx) :
  // - zone permise : du bas de l'en-tête collant (header.top), ou de la rangée d'onglets collée (.ft-tabs) quand elle est dessous, au haut de la barre d'état (.gbar), 4 px de marge ;
  // - SOUS la case si la bulle y tient, sinon AU-DESSUS si elle y tient, sinon du côté le plus grand (data-side="down|up") ;
  // - à l'horizontale : centrée sur la case et gardée dans la fenêtre (8 px) ; la pointe vise le centre de la case (--tip-ax) ; .al-start : alignée à gauche,
  //   pointe à 22 px (bulle d'un groupe de champs : choix d'un échange) ; un lien dans la bulle (.tip-go) garde le focus du groupe, la bulle reste ouverte ;
  // - case cachée par son cadre qui défile (en-tête collant et colonnes collantes compris : moins de la moitié visible) : bulle cachée (data-out).
  // Le CSS décide seul QUAND une bulle est affichée (focus, survol, une seule à la fois) ; FTTIP décide seulement OÙ.
  var FTTIP = (function () {
    var win = typeof window !== 'undefined' ? window : null, hosts = [], raf = 0, bound = false, GAP = 8, EDGE = 8, START_AX = 22;
    function css(el) { return win.getComputedStyle(el); }
    function band(doc) {
      var h = doc.querySelector('header.top'), g = doc.querySelector('.gbar'), top = 0, bot = win.innerHeight;
      if (h) top = Math.max(0, h.getBoundingClientRect().bottom);
      var tb = doc.querySelector('.ft-tabs'); if (tb) { var rt = tb.getBoundingClientRect(); if (rt.height && rt.bottom > top) top = rt.bottom; }   // rangée d'onglets collée sous l'en-tête (1500 px et moins ; maquette effets_visuels, 2026-12-13)
      if (g) { var r = g.getBoundingClientRect(); if (r.height && r.top < bot && r.bottom > 0) bot = r.top; }
      return { top: top + 4, bot: bot - 4 };
    }
    // partie visible de la case : cadres qui défilent, en-tête collant du tableau, colonnes collantes de la ligne (noms à gauche, pastille à droite)
    function visible(cell, doc) {
      var r = cell.getBoundingClientRect(), t = r.top, b = r.bottom, l = r.left, ri = r.right, p = cell.parentElement;
      for (; p && p !== doc.body; p = p.parentElement) {
        var s = css(p); if (!/(auto|scroll|hidden|clip)/.test(s.overflowY + s.overflowX)) continue;
        var q = p.getBoundingClientRect(), th = p.scrollHeight > p.clientHeight && p.querySelector('thead');
        t = Math.max(t, q.top + (th ? th.getBoundingClientRect().height : 0)); b = Math.min(b, q.bottom); l = Math.max(l, q.left); ri = Math.min(ri, q.right);
      }
      if (cell.tagName === 'TD') { var e = edges(cell); l = Math.max(l, e.l); ri = Math.min(ri, e.r); }
      return (b - t) >= r.height / 2 && (ri - l) >= Math.min(r.width / 2, 24);
    }
    // bords des colonnes collantes de la ligne autour de la case (à l'écran) : l = bord droit des collantes à sa gauche, r = bord gauche des collantes à sa droite
    function edges(td) {
      var l = -Infinity, r = Infinity, mine = false;
      if (td.parentElement) [].forEach.call(td.parentElement.children, function (x) {
        if (x === td) { mine = true; return; }
        if (css(x).position !== 'sticky') return;
        var xr = x.getBoundingClientRect(); if (!xr.width) return;
        if (!mine) l = Math.max(l, xr.right); else r = Math.min(r, xr.left);
      });
      return { l: l, r: r };
    }
    // Case active jamais sous une colonne collante (Prénom et Nom à gauche, pastille d'alertes à droite), à toutes les largeurs :
    // scroll-padding-inline du cadre qui défile = largeur RÉELLE des colonnes collantes de la ligne (mesurée à chaque focus et au redimensionnement),
    // puis correction explicite du défilement si la case dépasse encore (défilement du navigateur déjà fait, ou case plus large que la place).
    var MARGIN = 4;   // place de l'anneau de focus
    function scroller(el) {
      for (var p = el.parentElement; p && p !== el.ownerDocument.body; p = p.parentElement) {
        if (/(auto|scroll)/.test(css(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p;
      }
      return null;
    }
    function reveal(el) {
      if (!win || !win.getComputedStyle || !el || !el.closest) return;
      var td = el.closest('td'); if (!td || css(td).position === 'sticky') return;   // case elle-même collante : toujours visible à l'horizontale
      var sc = scroller(td); if (!sc) return;
      var q = sc.getBoundingClientRect(), x0 = q.left + sc.clientLeft, x1 = x0 + sc.clientWidth, e = edges(td);
      var padL = e.l > x0 ? Math.ceil(e.l - x0) : 0, padR = e.r < x1 ? Math.ceil(x1 - e.r) : 0;
      if (padL) sc.style.scrollPaddingInlineStart = (padL + MARGIN) + 'px'; else sc.style.removeProperty('scroll-padding-inline-start');   // sans colonne collante : la règle CSS s'applique
      if (padR) sc.style.scrollPaddingInlineEnd = (padR + MARGIN) + 'px'; else sc.style.removeProperty('scroll-padding-inline-end');
      var r = td.getBoundingClientRect(), lo = x0 + padL + (padL ? MARGIN : 0), hi = x1 - padR - (padR ? MARGIN : 0), dx = 0;
      if (r.left < lo) dx = r.left - lo;
      else if (r.right > hi) dx = Math.min(r.right - hi, r.left - lo);   // case plus large que la place : son début reste visible
      if (Math.abs(dx) >= 1) sc.scrollLeft += dx;
    }
    function place(tip) {
      var doc = tip.ownerDocument, cell = tip.parentElement; if (!cell) return;
      tip.classList.add('fx');
      var r = cell.getBoundingClientRect(), z = band(doc);
      if (!visible(cell, doc) || r.bottom < z.top || r.top > z.bot) { tip.setAttribute('data-out', ''); return; }
      tip.removeAttribute('data-out');
      var w = tip.offsetWidth, h = tip.offsetHeight, vw = doc.documentElement.clientWidth || win.innerWidth;
      var below = z.bot - r.bottom - GAP, above = r.top - z.top - GAP, down = below >= h || (above < h && below >= above);
      var y = Math.max(z.top, Math.min(down ? r.bottom + GAP : r.top - GAP - h, z.bot - h));
      // .al-start : bulle alignée sur le bord gauche de son groupe, pointe sur le premier champ (choix d'un échange, maquette serie_contrats_repechage B1)
      var st = tip.classList.contains('al-start'), cx = st ? r.left + START_AX : r.left + r.width / 2, x = Math.max(EDGE, Math.min(st ? r.left : cx - w / 2, vw - EDGE - w));
      tip.style.setProperty('--tip-x', Math.round(x) + 'px'); tip.style.setProperty('--tip-y', Math.round(y) + 'px');
      tip.style.setProperty('--tip-ax', Math.round(Math.max(14, Math.min(cx - x, w - 14))) + 'px');
      tip.setAttribute('data-side', down ? 'down' : 'up');
    }
    function update() {
      raf = 0;
      hosts.forEach(function (h) { [].forEach.call(h.querySelectorAll('.al-tip,.gi-tip'), function (tip) { if (css(tip).display !== 'none') place(tip); }); });
    }
    function later() { if (!raf) raf = win.requestAnimationFrame(update); }
    function attach(el) {
      if (!win || !win.getComputedStyle || !win.requestAnimationFrame || !el || typeof el.addEventListener !== 'function' || hosts.indexOf(el) >= 0) return;   // DOM simulé des tests : rien
      hosts.push(el);
      ['focusin', 'focusout', 'mouseover', 'mouseout'].forEach(function (k) { el.addEventListener(k, update); });   // placée avant d'être peinte : pas de saut
      if (!bound) { bound = true; win.addEventListener('scroll', later, { capture: true, passive: true }); win.addEventListener('resize', later); }
    }
    return { attach: attach, reveal: reveal, update: function () { if (hosts.length) update(); } };
  })();

  // ---- Cases à liste flottante (une liste par sorte et par page, dans document.body, hors de la grille redessinée) ----
  // « Joueur » : #ft-pl, contenu FTPC.listHTML (maquette saisie_nom_joueur, validée le 2026-12-08) ; adapter.plCtx(el) → contexte FTPC.
  // Case à liste : #ft-vl, contenu FTVC.listHTML (maquette listes_longues, variante B approuvée le 2026-12-09) : nationalité, équipe, clause ;
  //   sorte de la case : adapter.vcKind(el), sinon celle que la page a enregistrée en dessinant la case (FTVC.get(data-vd)) ; valeur enregistrée : data-v.
  // Mêmes touches pour les deux : lettres (un seul choix possible : choisi d'avance), ↑/↓ (liste ouverte), Alt+↓ (toute la liste), Entrée (choisit et
  // descend ; plusieurs choix : on reste), Tab (choisit et avance toujours), Échap (ferme, puis remet la valeur d'avant), clic (choisit, focus gardé).
  // Les deux listes ne sont jamais ouvertes ensemble. g : services du moteur de grille (attach) ; sans g (page sans grille, Configuration) :
  // seulement des champs hors grille, validés par adapter.plCommit(el, how) et annulés par adapter.plCancel(el).
  function combos(rootEl, ad, g) {
    ad = ad || {};
    var doc = rootEl.ownerDocument || document, win = doc.defaultView || root;
    g = g || {};
    var isCell = g.isCell || function () { return false; }, t = g.t || function (k, sh) { return ad.t ? ad.t(k, sh) : k; };
    var VCX = root.FTVC || (typeof require !== 'undefined' ? require('./value_combo.js') : null);
    function on(x, type, fn, cap) { if (x && typeof x.addEventListener === 'function') x.addEventListener(type, fn, cap); }
    var BOX = { pl: 'ft-pl', vl: 'ft-vl' };
    var PL = { el: null, w: null, ctx: null, act: -1, ids: [], items: [], full: false };
    // sorte de liste d'un champ : 'pl' (« Joueur »), 'vl' (case à liste) ou null
    function which(el) {
      if (!el || el.tagName !== 'INPUT' || !el.getAttribute || el.getAttribute('role') !== 'combobox') return null;
      var a = el.getAttribute('aria-controls');
      return a === 'ft-pl' && ad.plCtx ? 'pl' : a === 'ft-vl' && VCX ? 'vl' : null;
    }
    function isCombo(el) { return !!which(el); }
    function box(w) {
      if (!doc.createElement || !doc.body) return null;
      var id = BOX[w], b = doc.getElementById(id);
      if (!b) {
        b = doc.createElement('div'); b.className = 'pl-list'; b.id = id; b.setAttribute('role', 'listbox'); b.hidden = true; doc.body.appendChild(b);
        var lv = doc.createElement('p'); lv.className = 'vh'; lv.id = id + '-live'; lv.setAttribute('aria-live', 'polite'); doc.body.appendChild(lv);
        // souris : mousedown garde le focus dans la case ; le clic choisit (une option grisée n'a pas de data-i : rien)
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function (e) { var o = e.target.closest ? e.target.closest('.pl-opt[data-i]') : null; if (o && b.plOwner) b.plOwner(+o.dataset.i); });
      }
      return b;
    }
    // listes créées d'avance (vides, cachées) : aria-controls des cases pointe toujours vers un élément présent
    if (doc.createElement && doc.body && typeof doc.createElement('div').setAttribute === 'function') { if (ad.plCtx) box('pl'); if (VCX) box('vl'); }
    function plCtxOf(el) { var c = ad.plCtx(el); if (c && !c.t) c.t = t; return c; }
    function kindOf(el) { return (ad.vcKind && ad.vcKind(el)) || (VCX && el.dataset ? VCX.get(el.dataset.vd) : null); }
    function optId(i) { return PL.w === 'vl' ? 'ft-vl-o' + i : 'ft-pl-o' + PL.ids[i]; }
    // ouvre (ou met à jour) la liste du champ ; full : toute la liste (Alt+↓) ; msg : message en tête (case à liste : plusieurs choix après Entrée)
    function open(el, full, msg) {
      var w = which(el), b = w ? box(w) : null; if (!b) { close(); return; }
      var q = full ? '' : el.value; if (!full && !String(q).trim()) { close(); return; }
      var res, ctx, act = -1, label, live;
      if (w === 'pl') {
        ctx = plCtxOf(el); if (!ctx) { close(); return; }
        var m = PCX.match(q, ctx, true);
        if (!full) { if (ctx.kind === 'open') { var ex = m.on.filter(function (x) { return x.h.rank === 0; }); if (ex.length === 1) act = m.on.indexOf(ex[0]); } else if (m.on.length === 1) act = 0; }   // un seul joueur possible : choisi d'avance
        res = PCX.listHTML(q, ctx, act, full); res.cls = 'pl-list'; label = t('ui.pl_listbox'); live = PCX.countText(res.count, q, ctx);
      } else {
        ctx = kindOf(el); if (!ctx) { close(); return; }
        res = VCX.listHTML(ctx, { q: q, full: full, cur: el.dataset.v, msg: msg, t: t }); res.ids = res.vals; act = res.act; label = t(ctx.lb); live = VCX.countText(res.count, q, t);
      }
      if (PL.el && (PL.el !== el || PL.w !== w)) close();
      // case dans une fenêtre modale (<dialog> ouvert par showModal, fiche d'arrivée) : la liste va dans la fenêtre, sinon elle reste sous la
      // couche du haut (cachée par la fenêtre et son voile, inerte au clic) ; ailleurs, elle revient dans le corps de la page
      var host = (el.closest && el.closest('dialog[open]')) || doc.body;
      if (host && b.parentNode !== host) { host.appendChild(b); var lv0 = doc.getElementById(BOX[w] + '-live'); if (lv0) host.appendChild(lv0); }
      PL = { el: el, w: w, ctx: ctx, act: act, ids: res.ids, items: res.items || [], full: !!full };
      b.className = res.cls; b.innerHTML = res.html; b.hidden = false; b.setAttribute('aria-label', label); b.plOwner = click;
      el.setAttribute('aria-expanded', 'true'); var td = el.closest('td,.lcell,.gi-host'); if (td) td.classList.add('pl-open');
      if (act >= 0) el.setAttribute('aria-activedescendant', optId(act)); else el.removeAttribute('aria-activedescendant');
      var lv = doc.getElementById(BOX[w] + '-live'); if (lv) lv.textContent = live;
      place();
      if (act >= 0) { var o = doc.getElementById(optId(act)); if (o && o.scrollIntoView) o.scrollIntoView({ block: 'nearest' }); }
    }
    function close() {
      var w = PL.w, b = w && doc.getElementById ? doc.getElementById(BOX[w]) : null; if (b) { b.hidden = true; b.innerHTML = ''; }
      if (b && doc.body && b.parentNode !== doc.body) { doc.body.appendChild(b); var lv1 = doc.getElementById(BOX[w] + '-live'); if (lv1) doc.body.appendChild(lv1); }   // sortie d'une fenêtre : la liste survit au redessin
      var el = PL.el; PL = { el: null, w: null, ctx: null, act: -1, ids: [], items: [], full: false }; if (!el) return;
      el.setAttribute('aria-expanded', 'false'); el.removeAttribute('aria-activedescendant'); var td = el.closest('td,.lcell,.gi-host'); if (td) td.classList.remove('pl-open');
    }
    function isOpen(el) { var b = PL.w ? doc.getElementById(BOX[PL.w]) : null; return !!b && !b.hidden && PL.el === el; }
    function setAct(i) {
      var b = PL.w ? doc.getElementById(BOX[PL.w]) : null; if (!b || !PL.el) return; PL.act = i;
      [].forEach.call(b.querySelectorAll('.pl-opt[data-i]'), function (o) { o.setAttribute('aria-selected', String(+o.dataset.i === i)); });
      var st = b.querySelector('.stat'); if (st) st.parentNode.removeChild(st);
      var o = doc.getElementById(optId(i)); if (o) { PL.el.setAttribute('aria-activedescendant', o.id); if (o.scrollIntoView) o.scrollIntoView({ block: 'nearest' }); }
    }
    // texte du choix actif : joueur (étiquette d'homonyme ou nom ; « nouveau joueur » : le texte tapé) ou valeur (son nom, ou son code si le nom est porté deux fois)
    function chosen() {
      if (PL.w === 'vl') { var it = PL.items[PL.act]; return it ? VCX.pickText(PL.ctx, it) : null; }
      var id = PL.ids[PL.act]; if (id === undefined) return null; if (id === 'new') return PL.el.value.trim();
      var p = (PL.ctx.players || []).filter(function (x) { return x.id === id; })[0]; return p ? PCX.pickText(p) : null;
    }
    // « Joueur » : l'identifiant choisi est aussi posé sur la case (data-pick-id), pour une page qui valide hors grille (Fiches, 2026-12-10 : homonymes)
    function take() { var v = PL.act >= 0 ? chosen() : null; if (v != null) { PL.el.value = v; if (PL.w === 'pl' && PL.el.dataset) PL.el.dataset.pickId = String(PL.ids[PL.act]); } return v != null; }
    // placement : sous la case, sinon au-dessus ; dans la fenêtre (même règle que les bulles FTTIP) ; ctx.minW : largeur minimale demandée par la page
    // (Fiches, 2026-12-10 : 400 px, place de la période de la carrière à côté du nom)
    function place() {
      var b = PL.w ? doc.getElementById(BOX[PL.w]) : null, el = PL.el; if (!b || b.hidden || !el || !el.getBoundingClientRect) return;
      var rc = el.getBoundingClientRect(), w = Math.max(rc.width, PL.w === 'vl' ? 300 : (PL.ctx && PL.ctx.minW) || 340), vw = win.innerWidth, vh = win.innerHeight, hgt = b.offsetHeight;
      var x = Math.min(Math.max(8, rc.left), vw - w - 8), below = vh - rc.bottom - 8, y = below >= hgt + 4 || below >= rc.top ? rc.bottom + 4 : rc.top - hgt - 4;
      b.style.setProperty('--pl-x', Math.round(x) + 'px'); b.style.setProperty('--pl-y', Math.round(Math.max(8, y)) + 'px'); b.style.setProperty('--pl-w', Math.round(w) + 'px');
    }
    // valide la case ; → résultat du moteur ({ ok, k, p, stay }) ou null (rien de modifié). La case est marquée comme traitée.
    function commitOf(el, how) {
      if (!isCell(el)) return ad.plCommit ? ad.plCommit(el, how) || null : null;
      var res = g.commit(el); if (res) { if (res.ok !== false) g.markCommitted(el); else if (!res.revert) el.dataset.giRaw = el.value; }
      return res;
    }
    function stayMsg(w, raw) { return w === 'vl' ? TX.fill(t('ui.vl_many'), [String(raw).trim()]) : undefined; }
    function stay(r, c, raw, w) { var nel = g.redraw([cellSel(r, c)]); if (nel) { nel.value = raw; nel.dataset.giRaw = raw; var n = raw.length; try { nel.setSelectionRange(n, n); } catch (x) { /* rien */ } open(nel, false, stayMsg(w, raw)); } }
    function click(i) {
      var el = PL.el; if (!el || i < 0) return; PL.act = i; take(); close();
      if (!isCell(el)) { commitOf(el, 'click'); return; }
      var r = el.dataset.r, c = el.dataset.c; commitOf(el, 'click'); g.redraw([cellSel(r, c)]);
    }
    function key(e, el) {
      var opened = isOpen(el), k = e.key, w = which(el);
      if (k === 'ArrowDown' && e.altKey && !e.ctrlKey && !e.metaKey) { if (w === 'pl') { var cx = plCtxOf(el); if (!cx || cx.kind === 'open') return false; } e.preventDefault(); open(el, true); return true; }
      if (opened && (k === 'ArrowDown' || k === 'ArrowUp') && !e.altKey) {
        e.preventDefault(); var n = PL.ids.length; if (n) setAct(PL.act < 0 ? (k === 'ArrowDown' ? 0 : n - 1) : (PL.act + (k === 'ArrowDown' ? 1 : n - 1)) % n); return true;
      }
      if (k === 'Escape') {
        if (opened) { e.preventDefault(); e.stopPropagation(); close(); return true; }
        if (!isCell(el)) {   // champ hors grille : la page efface d'abord son refus (plCancel → valeur d'avant et bulle retirée), sinon on remet la valeur affichée
          if (ad.plCancel && ad.plCancel(el)) { e.preventDefault(); e.stopPropagation(); return true; }
          if (el.value !== el.defaultValue) { e.preventDefault(); el.value = el.defaultValue; return true; } return false;
        }
        var ky = el.dataset.r + '|' + el.dataset.c, here = g.refusedHere();
        if (!g.dirty(el) && !here[ky]) return false;
        e.preventDefault(); e.stopPropagation(); delete here[ky]; delete el.dataset.giRaw; el.value = el.defaultValue; g.redraw([cellSel(el.dataset.r, el.dataset.c)]); g.refreshBar(); return true;
      }
      if (k === 'Enter' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (opened) take(); close();
        var r = el.dataset.r, c = el.dataset.c, raw = el.value, res = commitOf(el, 'enter');
        if (res && res.ok === false && res.stay) { e.preventDefault(); if (isCell(el)) stay(r, c, raw, w); else { var ne = el.isConnected ? el : el.id && doc.getElementById(el.id); if (ne) { if (doc.activeElement !== ne) ne.focus(); ne.value = raw; try { ne.setSelectionRange(raw.length, raw.length); } catch (x) { /* rien */ } open(ne, false, stayMsg(w, raw)); } } return true; }
        if (!isCell(el)) { e.preventDefault(); return true; }
        return false;   // la suite d'Entrée (descendre) : moteur ou page
      }
      if (k === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        var took = opened && take(); close();
        // le navigateur avance ; sauf refus marqué hold (page Fiches, maquette fiches_choix_joueur approuvée le 2026-12-10 : ambigu ou introuvable, le focus reste)
        if (!isCell(el)) { var rt = took || el.value !== el.defaultValue ? commitOf(el, 'tab') : null; if (rt && rt.ok === false && rt.hold) e.preventDefault(); return true; }
        if (!g.dirty(el)) return true;
        var r1 = el.dataset.r, c1 = el.dataset.c, dir = e.shiftKey ? -1 : 1; commitOf(el, 'tab');
        setTimeout(function () { g.afterTab(r1, c1, dir); }, 0);
        return true;
      }
      return false;
    }
    on(rootEl, 'input', function (e) { var el = e.target; if (isCombo(el)) open(el); });
    on(rootEl, 'focusout', function (e) {
      var el = e.target; if (!isCombo(el)) return;
      setTimeout(function () {
        if (doc.activeElement === el) return;
        if (PL.el === el) close();
        if (!isCell(el) && el.isConnected && el.value !== el.defaultValue && (el.value.trim() || which(el) === 'vl')) commitOf(el, 'blur');   // case hors grille : sortie du champ = validation (case à liste vidée : valeur effacée)
      }, 0);
    });
    // flèche de la case à liste (souris) : focus dans la case, toute la liste ouverte ou fermée
    on(rootEl, 'mousedown', function (e) {
      var bt = e.target && e.target.closest ? e.target.closest('[data-vc-open]') : null; if (!bt) return;
      var inp = bt.parentNode && bt.parentNode.querySelector('input.vcombo'); if (!inp || inp.disabled) return;
      e.preventDefault(); if (doc.activeElement !== inp) inp.focus();
      if (isOpen(inp)) close(); else open(inp, true);
    });
    on(win, 'scroll', function () { if (PL.el) place(); }, true);
    on(win, 'resize', function () { if (PL.el) place(); });
    // touches des champs hors grille (page sans moteur de grille : Configuration)
    if (g.standalone) on(rootEl, 'keydown', function (e) { if (isCombo(e.target)) key(e, e.target); });
    return { isCombo: isCombo, key: key, close: close, open: open, el: function () { return PL.el; }, gone: function () { if (PL.el && !PL.el.isConnected) close(); } };
  }

  function attach(o) {
    var rootEl = o.rootEl, host = o.host, ad = o.adapter, doc = rootEl.ownerDocument || document, win = doc.defaultView || root;
    var undo = C.makeUndo(50), undoApp = null, leaving = false;
    var refused = {}, live = { text: '', bad: false, ic: '' }, bar = null, liveEl = null;
    function on(t, type, fn, cap) { if (t && typeof t.addEventListener === 'function') t.addEventListener(type, fn, cap); }   // DOM simulé des tests : écouteurs absents
    function app() { return host && host.app ? host.app() : null; }
    function isCell(el) { return !!el && (ad.isCell ? ad.isCell(el) : !!(el.classList && el.classList.contains('cell') && el.dataset && el.dataset.r !== undefined && el.dataset.c !== undefined)); }
    function t(k, sh) { return ad.t ? ad.t(k, sh) : k; }
    function fmt(k, p) { return TX.fill(t(k), p); }
    function ctx() { return ad.ctx ? String(ad.ctx()) : ''; }
    function refusedHere() { return refused[ctx()] || (refused[ctx()] = {}); }
    function announce(kind, info) {
      info = info || {};
      if (kind === 'paste') live = info.bad ? { text: fmt('entry.pasted_rejected', [info.ok, info.bad]), bad: true, ic: 'warn', keys: info.keys || [] } : { text: fmt('entry.pasted', [info.ok]), bad: false, ic: 'ok' };
      else if (kind === 'undo') live = { text: t(info.none ? 'entry.undo_empty' : 'entry.undone'), bad: false, ic: info.none ? '' : 'undo' };
      else if (kind === 'refused' && info.revert) live = { text: fmt(info.k, info.p), bad: true, ic: 'warn', revert: true };   // pas de case refusée : le message reste jusqu'à la prochaine annonce ou valeur acceptée
      else if (kind === 'refused') live = { text: fmt('entry.rejected_title', [info.raw]) + ' ' + fmt(info.k, info.p), bad: true, ic: 'warn', key: info.r + '|' + info.c };
      if (ad.announce) ad.announce(kind, info);
      refreshBar();
    }
    // une nouvelle application (nouvelles données reçues, autre franchise) : l'ancienne pile ne s'applique plus
    function checkApp() { var a = app(); if (a !== undoApp) { undo.clear(); undoApp = a; } }
    function grows() { return typeof ad.grow === 'function' ? !!ad.grow() : !!ad.grow; }
    // modification faite hors des cases (bouton ×, « Lier à … ») : elle s'annule aussi par Ctrl+Z
    function edit(fn) { checkApp(); var before = snap(), x = fn(); if (before !== null && snap() !== before) undo.push(before); return x; }
    function snap() { return ad.snapshot ? ad.snapshot() : null; }

    // redessine puis donne le focus à la première case trouvée parmi les sélecteurs
    // focus() ne fait défiler que si la case est entièrement hors de l'écran : une case à moitié sous la barre d'état collante (.gbar) restait
    // cachée. scrollIntoView({ block: 'nearest' }) respecte scroll-padding (revue web-design-guidelines du 2026-12-13)
    function reveal(el) { if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* ancien navigateur */ } } }
    function redraw(sels) {
      host.draw(null);
      for (var i = 0; i < (sels || []).length; i++) { var el = sels[i] && rootEl.querySelector(sels[i]); if (el) { el.focus(); reveal(el); if (el.select) el.select(); return el; } }
      return null;
    }
    // sélecteur de l'élément qui a le focus, pour le retrouver après un redessin
    function activeSel() {
      var ae = doc.activeElement; if (!ae || !rootEl.contains(ae)) return null;
      if (isCell(ae)) return cellSel(ae.dataset.r, ae.dataset.c);
      if (ae.id) return '#' + ae.id;
      return null;
    }

    // écrit une case ; la copie d'avant va dans la pile d'annulation seulement si les saisies ont changé
    function write(el, r, c, raw, before) {
      var res = C.result(ad.write(r, c, raw, el)), key = r + '|' + c;
      if (before !== undefined && before !== null && snap() !== before) undo.push(before);
      if (res.ok === false && res.revert) {   // case obligatoire vidée : rien à garder, la case reprend sa valeur d'avant (comme Échap)
        delete refusedHere()[key]; if (el && el.tagName !== 'SELECT' && !isChk(el)) { delete el.dataset.giRaw; el.value = el.defaultValue; }
        announce('refused', { k: res.k, p: res.p, el: el, r: r, c: c, raw: String(raw), revert: true });
      }
      else if (res.ok === false) { refusedHere()[key] = { raw: String(raw), k: res.k, p: res.p }; announce('refused', { k: res.k, p: res.p, el: el, r: r, c: c, raw: String(raw) }); }
      else { delete refusedHere()[key]; if (res.ok && live.revert) live = { text: '', bad: false, ic: '' }; }
      return res;
    }
    function commit(el) {
      if (!dirty(el)) return null;
      checkApp(); var before = snap();
      return write(el, +el.dataset.r, el.dataset.c, valueOf(el), before);
    }

    on(rootEl, 'change', function (e) {
      var el = e.target; if (!isCell(el)) return;
      var res = commit(el); if (!res) return;
      if (ad.patch && el.tagName !== 'SELECT') { ad.patch(+el.dataset.r, el); if (res.ok) markCommitted(el); return; }
      // avec Tab, le champ suivant n'a pas encore le focus au moment du « change » : on redessine juste après, puis on lui rend le focus
      // si Tab mène hors des cases (dernière case d'une nouvelle ligne : la ligne suivante n'existe qu'après le redessin), on suit l'ordre des cases
      var r0 = el.dataset.r, c0 = el.dataset.c, dir = tabDir;
      setTimeout(function () { afterTab(r0, c0, dir); }, 0);
    });
    // après Tab : redessin, puis focus rendu à la case qui l'a reçu (ou, si elle n'existait qu'après le redessin, à la suivante dans l'ordre des cases)
    function afterTab(r0, c0, dir) {
      var s = activeSel(), got = redraw(s ? [s] : []), ae = doc.activeElement; if (got || !dir || (ae && ae !== doc.body && rootEl.contains(ae))) return;
      var cells = [].filter.call(rootEl.querySelectorAll('.cell'), function (x) { return isCell(x) && !x.disabled && x.offsetParent !== null; }), from = rootEl.querySelector(cellSel(r0, c0)), i = cells.indexOf(from), nx = i < 0 ? null : cells[i + dir];
      if (nx) { nx.focus(); reveal(nx); if (nx.select) nx.select(); }
    }
    var tabDir = 0;   // sens du dernier Tab (1, −1), 0 pour toute autre touche
    on(rootEl, 'keydown', function (e) { tabDir = e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0; }, true);

    on(rootEl, 'keydown', function (e) {
      var el = e.target;
      if (isCombo(el) && plKey(e, el)) return;
      if (ad.onKey && ad.onKey(e, el)) return;
      if (!isCell(el) || el.tagName === 'SELECT') return;                      // liste déroulante : Entrée garde son comportement natif
      if (el.classList.contains('pcombo') && !isCombo(el) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;   // ancien FTPC (datalist) : ↑/↓ parcourent la liste du navigateur
      var move = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!move || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      var r = +el.dataset.r, c = el.dataset.c; commit(el);
      var list = ad.rows ? ad.rows(c, el) : domRows(c), nx = C.nextRow(list, r, move, grows());
      redraw([cellSel(nx, c), cellSel(r, c)]);
    });
    function domRows(c) {
      var seen = {}, out = [];
      [].forEach.call(rootEl.querySelectorAll('.cell[data-c="' + String(c).replace(/"/g, '\\"') + '"]'), function (x) { var r = +x.dataset.r; if (!seen[r]) { seen[r] = 1; out.push(r); } });
      return out;
    }

    on(rootEl, 'paste', function (e) {
      var el = e.target; if (!isCell(el)) return;
      var text = (e.clipboardData || win.clipboardData).getData('text');
      if (!C.isBlock(text)) return;                                             // une seule valeur : collage natif dans la case
      var r = +el.dataset.r, c = el.dataset.c, cols = ad.cols ? ad.cols(c, el) : domCols(el);
      var matrix = C.parsePaste(text), targets = ad.targets ? ad.targets(el, matrix) : null;   // la page peut placer elle-même le bloc (cartes d'échange)
      if (!targets) targets = C.pasteTargets(ad.rows ? ad.rows(c, el) : domRows(c), cols, r, c, matrix, grows());
      if (!targets.length) return;
      e.preventDefault(); checkApp();
      var before = snap(), ok = 0, bad = 0, firstBad = null, badKeys = [];
      targets.forEach(function (x) {
        if (ad.na && ad.na(x.r, x.c)) return;
        var res = C.result(ad.write(x.r, x.c, x.v, null)), key = x.r + '|' + x.c;
        if (res.ok && ad.redrawEach) host.draw(null);   // une case peut en ouvrir ou en hacher d'autres (blessure → retour) : na() lit l'écran à jour
        if (res.ok) { ok++; delete refusedHere()[key]; } else if (res.ok === false) { bad++; badKeys.push(key); if (res.revert) delete refusedHere()[key]; else refusedHere()[key] = { raw: String(x.v), k: res.k, p: res.p }; if (!firstBad) firstBad = { r: x.r, c: x.c, k: res.k, p: res.p }; }
      });
      if (before !== null && snap() !== before) undo.push(before);             // tout le bloc s'annule d'un seul Ctrl+Z
      redraw([cellSel(r, c)]);
      announce('paste', { ok: ok, bad: bad, first: firstBad, keys: badKeys });
    });
    // colonnes par défaut : l'ordre des cases de la ligne à l'écran
    function domCols(el) { var tr = el.closest ? el.closest('tr') : null; return tr ? [].map.call(tr.querySelectorAll('.cell[data-c]'), function (x) { return x.dataset.c; }) : [el.dataset.c]; }

    // Ctrl+Z : annule la dernière modification de la grille. Dans une case dont le texte n'est pas encore validé, l'annulation du champ garde la main.
    on(doc, 'keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'z') return;
      var el = doc.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.type !== 'checkbox' && (!isCell(el) || dirty(el))) return;
      if (el && el !== doc.body && !rootEl.contains(el)) return;
      checkApp(); var s = undo.pop();
      e.preventDefault();
      if (s === null) { announce('undo', { none: true }); return; }
      var keep = activeSel(); refused[ctx()] = {}; ad.restore(s); redraw(keep ? [keep] : []);
      announce('undo', {});
    });

    // un envoi, une lecture de la base, une déconnexion ou « Tout effacer » : les saisies d'avant ne doivent pas revenir par Ctrl+Z
    on(rootEl, 'click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-sb],[data-act="reset"]') : null; if (b) { undo.clear(); refused = {}; }
    }, true);

    // Avertissement avant de quitter le site ou de fermer l'onglet avec des saisies non envoyées.
    // Les liens entre les pages du site ne déclenchent rien : les saisies restent enregistrées sur cet ordinateur.
    on(doc, 'click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a || a.target === '_blank') return;
      try { var u = new URL(a.getAttribute('href'), win.location.href); if (u.origin === win.location.origin || (u.protocol === 'file:' && win.location.protocol === 'file:')) { leaving = true; setTimeout(function () { leaving = false; }, 2000); } } catch (x) { /* adresse invalide : rien */ }
    }, true);
    on(win, 'beforeunload', function (e) {
      if (leaving || !ad.pending || !(ad.pending() > 0)) return;
      e.preventDefault(); e.returnValue = ''; return '';
    });

    // ---- cases refusées : texte tapé conservé, case en erreur, bulle qui dit comment corriger ----
    function applyRefused() {
      var m = refused[ctx()] || {};
      Object.keys(m).forEach(function (key) {
        var i = key.indexOf('|'), r = key.slice(0, i), c = key.slice(i + 1), el = rootEl.querySelector(cellSel(r, c)), x = m[key]; if (!el) return;
        var td = el.closest ? (el.closest('td,.lcell') || el.parentNode) : null,   // case de tableau, ou étiquette d'un champ (carte d'échange)
           id = 'gi-tip-' + r + '-' + String(c).replace(/[^\w-]/g, '_');
        if (el.tagName !== 'SELECT' && !isChk(el) && el.dataset.giRaw === undefined && el.value !== x.raw && el.value === el.defaultValue) el.value = x.raw;   // case fraîchement dessinée : on remet le texte tapé
        if (el.tagName !== 'SELECT' && !isChk(el) && el.value === x.raw) el.dataset.giRaw = x.raw;
        el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', id);
        if (!td || td.querySelector('.gi-tip')) return;
        td.classList.add('err', 'rej'); if (td.tagName !== 'TD' && !td.classList.contains('lcell')) td.classList.add('gi-host');
        var tip = doc.createElement('span'); tip.className = 'gi-tip'; tip.id = id; tip.setAttribute('role', 'tooltip');   // placée par FTTIP
        tip.innerHTML = '<b>' + C.tipIc.err + esc(fmt('entry.rejected_title', [x.raw])) + '</b>' + esc(fmt(x.k, x.p));   // ⊗ : même icône d'erreur que les bulles .al-tip (maquette 4i)
        td.appendChild(tip);
      });
    }
    // ---- barre d'état : toujours visible, dernier enfant de <main> ; la zone d'annonce (aria-live) n'est jamais recréée ----
    function SHX() { return typeof window !== 'undefined' && window.FT_PAGE ? window.FTSHELL : null; }   // coquille : saisies ailleurs et étape suivante (revue 4g)
    function refreshBar() {
      if (!doc.createElement || !rootEl.querySelector) return;
      var a = app(), main = rootEl.querySelector('main');
      if (!a || !main || main.hasAttribute('data-nobar')) { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); return; }   // data-nobar : vue de consultation d'un onglet de saisie (Classement › Historique)
      if (!bar) { bar = doc.createElement('div'); bar.className = 'gbar'; bar.id = 'gbar'; bar.setAttribute('role', 'region'); bar.setAttribute('data-tip', '1');
        liveEl = doc.createElement('span'); liveEl.id = 'gbar-live'; liveEl.setAttribute('role', 'status'); liveEl.setAttribute('aria-live', 'polite'); liveEl.setAttribute('aria-atomic', 'true');
        // --gbar-h suit la hauteur réelle de la barre (retour à la ligne, état d'erreur, petit écran) : scroll-padding-bottom garde la case active au-dessus
        if (win && typeof win.ResizeObserver === 'function') new win.ResizeObserver(function () { var hh = bar.getBoundingClientRect().height; if (hh > 0) doc.documentElement.style.setProperty('--gbar-h', Math.ceil(hh) + 'px'); }).observe(bar); }
      var n = ad.pending ? ad.pending() : 0, here = refused[ctx()] || {}, nRef = Object.keys(here).length, al = (ad.alerts ? ad.alerts() : 0) + nRef, ok = !ad.storageOk || ad.storageOk() !== false;
      var pend = n ? esc(fmt(n === 1 ? 'entry.pending_one' : 'entry.pending_other', [n])).replace(String(n), '<b>' + n + '</b>') : esc(t('entry.pending_none'));
      // la case active est refusée et l'annonce est son refus : sa bulle l'affiche déjà ; l'annonce reste lue (#gbar-live) mais n'est plus montrée dans la barre
      // refus corrigé (case acceptée, annulée ou effacée) : son message quitte la barre aussitôt (décision de Gabriel du 2026-12-10)
      if (live.bad && (live.key ? !here[live.key] : live.keys ? !live.keys.some(function (k) { return here[k]; }) : false)) live = { text: '', bad: false, ic: '' };
      var ae = doc.activeElement, tipd = !!(live.bad && live.key && ae && isCell(ae) && live.key === ae.dataset.r + '|' + ae.dataset.c && here[live.key]);
      var html = (ok ? '' : '<p class="gbar-err" role="alert">' + IC.disk + '<span><b>' + esc(t('ui.storage_error')) + '</b></span></p>') +   // sans bouton de sauvegarde JSON (retiré le 2026-12-14) : le message dit d'enregistrer les modifications
        '<span class="gbar-pend" data-n="' + n + '">' + pend + '</span>' + (n && ok ? (ad.unsaved ? '<span class="gbar-unsaved">' + IC.warn + '<span>' + esc(ad.unsaved()) + '</span></span>' : '<span class="gbar-saved">' + esc(t('entry.saved')) + '</span>') : '') +
        '<span class="gbar-al' + (al ? ' bad' : '') + '">' + (al ? IC.warn + al + ' ' + esc(t(al === 1 ? 'entry.alerts_one' : 'entry.alerts')) : IC.ok + esc(t('entry.no_alerts'))) + '</span>' +
        (SHX() && SHX().barExtra ? SHX().barExtra() : '') + '<span id="gbar-live-slot"></span>' + (ad.barKeys ? ad.barKeys() : '') + '<span class="gbar-key"><kbd>Ctrl</kbd>+<kbd>Z</kbd> ' + esc(t('entry.undo_short')) + '</span>';
      bar.setAttribute('data-state', ok ? 'ok' : 'err'); bar.setAttribute('aria-label', t('entry.status_region'));
      if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; var slot = bar.querySelector('#gbar-live-slot'); slot.parentNode.replaceChild(liveEl, slot); }
      liveEl.className = 'gbar-live' + (live.bad ? ' bad' : '') + (tipd ? ' tipd' : '');
      var lh = live.text ? (live.ic ? IC[live.ic] : '') + '<span>' + esc(live.text) + '</span>' : '';
      if (liveEl.dataset.html !== lh) { liveEl.innerHTML = lh; liveEl.dataset.html = lh; }
      if (bar.parentNode !== main || main.lastElementChild !== bar) main.appendChild(bar);
    }
    // ---- en-têtes des colonnes de chiffres (th.num : à droite, comme leurs valeurs) et repère de lecture (th.gi-cur) ----
    // true : colonne de chiffres ; false : non ; null : case texte dont seul le style calculé dit si elle est à droite (ex. taille)
    function numCell(c) {
      if (!c || !c.classList) return false;
      if (c.classList.contains('num') || c.classList.contains('calc')) return true;
      var el = c.querySelector && c.querySelector('input.cell'); if (!el || el.type === 'checkbox') return false;
      if (/(^|\s)(int|money|num|weight|dec\d*)(\s|$)/.test(el.className) || /^(decimal|numeric)$/.test(el.getAttribute('inputmode') || '')) return true;
      return doc.defaultView && doc.defaultView.getComputedStyle ? null : false;
    }
    function rightAligned(c) { var el = c.querySelector('input.cell'); return !!el && doc.defaultView.getComputedStyle(el).textAlign === 'right'; }
    function headRow(tb) { var h = tb.tHead; return h && h.rows.length ? h.rows[h.rows.length - 1] : null; }
    // Dette n° 30 (2026-12-08) : lire le style calculé juste après un dessin forçait un recalcul des styles de toute la page
    // (Honneurs › Retraites : 13 s à la première ouverture). Les cas sûrs sont posés tout de suite ; les cases texte à vérifier
    // le sont après l'affichage, quand les styles sont déjà calculés (lecture sans recalcul), écritures groupées après les lectures.
    var lateQ = [], lateOn = false;
    function lateTag() {
      lateOn = false; var q = lateQ, put = []; lateQ = [];
      q.forEach(function (x) { if (x[0].isConnected && x[1].isConnected && !x[0].classList.contains('num') && rightAligned(x[1])) put.push(x[0]); });
      put.forEach(function (th) { th.classList.add('num'); });
    }
    function tagNum() {
      var put = [];
      [].forEach.call(rootEl.querySelectorAll('table.grid'), function (tb) {
        var hr = headRow(tb), body = tb.tBodies && tb.tBodies[0]; if (!hr || !body) return;
        var row = [].find.call(body.rows, function (r) { return r.cells.length === hr.cells.length && r.querySelector('.cell'); }); if (!row) return;
        [].forEach.call(hr.cells, function (th, i) { if (th.classList.contains('num')) return; var k = numCell(row.cells[i]); if (k) put.push(th); else if (k === null) lateQ.push([th, row.cells[i]]); });
      });
      put.forEach(function (th) { th.classList.add('num'); });
      if (lateQ.length && !lateOn) { lateOn = true; (win.requestAnimationFrame || setTimeout)(function () { setTimeout(lateTag, 0); }); }
    }
    function markCol(el) {
      [].forEach.call(rootEl.querySelectorAll('th.gi-cur'), function (x) { x.classList.remove('gi-cur'); });
      var td = el && el.closest ? el.closest('td') : null, tb = td ? td.closest('table.grid') : null, hr = tb ? headRow(tb) : null;
      if (hr && hr.cells.length === td.parentNode.cells.length && hr.cells[td.cellIndex]) hr.cells[td.cellIndex].classList.add('gi-cur');
    }
    on(rootEl, 'focusin', function (e) { if (isCell(e.target)) markCol(e.target); });
    // case active entièrement visible à droite des colonnes collantes (et à gauche de la pastille collée à droite) : tout de suite, puis après le défilement du navigateur
    on(rootEl, 'focusin', function (e) { var el = e.target; if (!isCell(el)) return; FTTIP.reveal(el); if (win && win.requestAnimationFrame) win.requestAnimationFrame(function () { if (doc.activeElement === el) FTTIP.reveal(el); }); });
    on(win, 'resize', function () { var ae = doc.activeElement; if (isCell(ae) && rootEl.contains(ae)) FTTIP.reveal(ae); });
    on(rootEl, 'focusout', function () { setTimeout(function () { if (!isCell(doc.activeElement) || !rootEl.contains(doc.activeElement)) markCol(null); }, 0); });

    // ---- menu « Exporter » (bouton à divulgation, non modal) ----
    function menuParts() { var b = rootEl.querySelector('[data-gi-menu]'), l = b ? doc.getElementById(b.getAttribute('aria-controls')) : null; return { b: b, l: l }; }
    function menuSet(open, focus) {
      var m = menuParts(); if (!m.b || !m.l) return;
      m.b.setAttribute('aria-expanded', String(!!open)); m.l.hidden = !open;
      if (open && focus) { var f = m.l.querySelector('.gi-mi'); if (f) f.focus(); } else if (!open && focus) m.b.focus();
    }
    on(rootEl, 'click', function (e) {
      var t0 = e.target && e.target.closest ? e.target : null; if (!t0) return;
      var mb = t0.closest('[data-gi-menu]'); if (mb && mb.dataset && mb.dataset.giMenu) { var m0 = menuParts(); menuSet(!!(m0.l && m0.l.hidden), true); return; }
      if (t0.closest('.gi-mi')) { setTimeout(function () { menuSet(false, true); }, 0); return; }
      // sélecteur segmenté : le focus reste sur l'option choisie après le redessin de la page
      var rb = t0.closest('.seg[role=radiogroup] [role=radio]'); if (rb) refocus(rb);
    });
    on(doc, 'click', function (e) { var m = menuParts(); if (m.l && !m.l.hidden && !(e.target.closest && e.target.closest('.gi-pop'))) menuSet(false, false); });
    on(rootEl, 'focusout', function (e) { var pop = e.target.closest && e.target.closest('.gi-pop'); if (!pop) return; setTimeout(function () { var m = menuParts(); if (m.l && !m.l.hidden && !(doc.activeElement && doc.activeElement.closest && doc.activeElement.closest('.gi-pop'))) menuSet(false, false); }, 0); });
    on(rootEl, 'keydown', function (e) {
      var el = e.target; if (!el || !el.closest) return;
      var pop = el.closest('.gi-pop');
      if (pop) {
        var m = menuParts(), items = m.l ? [].slice.call(m.l.querySelectorAll('.gi-mi')) : [], i = items.indexOf(el), open = m.l && !m.l.hidden;
        if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); menuSet(false, true); return; }
        if (el === m.b && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); menuSet(true, false); (e.key === 'ArrowDown' ? items[0] : items[items.length - 1]).focus(); return; }
        if (i >= 0) {
          var j = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
          if (j >= 0) { e.preventDefault(); items[j].focus(); }
        }
        return;
      }
      var rb = el.closest('.seg[role=radiogroup] [role=radio]'); if (!rb) return;
      var all = [].slice.call(rb.parentNode.querySelectorAll('[role=radio]')), k = all.indexOf(rb);
      var n = { ArrowRight: k + 1, ArrowDown: k + 1, ArrowLeft: k - 1, ArrowUp: k - 1, Home: 0, End: all.length - 1 }[e.key];
      if (n == null) return; e.preventDefault(); n = (n + all.length) % all.length;
      if (all[n] !== rb) all[n].click(); else all[n].focus();
    });
    function refocus(rb) {
      var k = Object.keys(rb.dataset || {})[0], sel = k ? '.seg[role=radiogroup] [role=radio][data-' + k.replace(/[A-Z]/g, function (x) { return '-' + x.toLowerCase(); }) + '="' + String(rb.dataset[k]).replace(/"/g, '\\"') + '"]' : null;
      setTimeout(function () { var x = sel ? rootEl.querySelector(sel) : null; if (x) x.focus(); }, 0);
    }

    // ---- cases à liste flottante : « Joueur » (#ft-pl) et case à liste (#ft-vl) : function combos, plus bas ----
    var CB = combos(rootEl, ad, { isCell: isCell, t: t, commit: commit, dirty: dirty, markCommitted: markCommitted, refusedHere: refusedHere, redraw: redraw, afterTab: afterTab, refreshBar: refreshBar });
    var isCombo = CB.isCombo, plKey = CB.key;

    function render() { if (!rootEl.querySelector) return; CB.gone(); if (app()) applyRefused(); tagNum(); refreshBar(); FTTIP.update(); }   // pas encore de données (page lite avant connexion) : rien à reposer
    // après chaque dessin de la page (ou recalcul d'une ligne) : on repose les cases refusées et la barre
    var pendingRender = false;
    if (typeof MutationObserver !== 'undefined') new MutationObserver(function (ms) {
      if (pendingRender || ms.every(function (m) { return bar && (m.target === bar || bar.contains(m.target)) || (m.target.classList && m.target.classList.contains('gi-tip')) || [].every.call(m.addedNodes, function (x) { return x.classList && x.classList.contains('gi-tip'); }) && m.addedNodes.length && !m.removedNodes.length; })) return;
      pendingRender = true; Promise.resolve().then(function () { pendingRender = false; render(); });
    }).observe(rootEl, { childList: true, subtree: true });
    on(rootEl, 'focusin', function () { refreshBar(); });
    on(rootEl, 'focusout', function () { setTimeout(refreshBar, 0); });
    FTTIP.attach(rootEl);

    return { refresh: render, clearUndo: function () { undo.clear(); }, undoSize: function () { return undo.size(); }, commit: commit, edit: edit };
  }

  if (typeof window !== 'undefined') window.FTTIP = FTTIP;
  // page sans grille (Configuration) : seulement les cases à liste ; adapter = { t, plCommit(el, how), plCancel(el), vcKind(el) }
  function attachCombos(rootEl, adapter) { return combos(rootEl, adapter, { standalone: true }); }
  var api = { attach: attach, combos: attachCombos, tip: FTTIP, cellSel: cellSel, dirty: dirty, esc: esc, actions: actions, radio: radio, IC: IC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTGI = api;
})(typeof window !== 'undefined' ? window : this);

;/* Page « Franchise et historique » : choix de l'équipe et de la première saison, lancement de l'importation automatique de l'historique
   (Hockey-Reference, faite par la base Supabase elle-même) et suivi de l'avancement. */
(function (root) {
  var VC = root.FTVC || (typeof require !== 'undefined' ? require('../connect/value_combo.js') : null);   // case à liste #ft-vl (variante B, Gabriel 2026-12-09 : Configuration comprise)
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var LOGO = root.FTLOGO || (typeof require !== 'undefined' ? require('../connect/ft_logo.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var FSN = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var FH = root.FTHELP || (typeof require !== 'undefined' ? require('../connect/ft_help.js') : null);
  var NAV = root.FTNAV || (typeof require !== 'undefined' ? require('../connect/ft_nav.js') : null);   // saisies en attente d'une franchise (fenêtre de suppression)
  function FE() { return root.FTERR || require('../connect/ft_errors.js'); }   // refus SQL par code FTnnn (dette n° 25)
  var SVG = function (d, c) { return '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + d + '</svg>'; };
  var ICON_ADD = SVG('<path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
      ICON_DL = SVG('<path d="M8 2.5v7.5M4.5 6.8 8 10.2l3.5-3.4M3 13.2h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
      ICON_OK = SVG('<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8.2 7 10.2l4-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 'st'),
      ICON_ERR = SVG('<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', 'st'),
      ICON_LOCK = SVG('<rect x="3.2" y="7" width="9.6" height="6.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/>', 'st'),
      ICON_INFO = SVG('<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7v4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="4.9" r="1" fill="currentColor"/>', 'st'),
      ICON_X = SVG('<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
      ICON_DEL = SVG('<path d="M2.8 4.2h10.4M6.3 4.2V2.8h3.4v1.4M4.2 4.2l.7 9h6.2l.7-9M6.7 6.6v4.4M9.3 6.6v4.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
      ICON_KEEP = SVG('<path d="M8 1.8 13 3.8v3.7c0 3.1-2.1 5.6-5 6.7-2.9-1.1-5-3.6-5-6.7V3.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.6 8 7.3 9.7 10.5 6.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
      ICON_DOT = SVG('<circle cx="8" cy="8" r="4" fill="currentColor"/>'),
      ICON_NEW = SVG('<rect x="1.8" y="1.8" width="12.4" height="12.4" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5v6M5 8h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', 'st');
  var esc = TX.esc;
  // clés du navigateur à effacer après la suppression de la franchise fid : toutes les clés ft_*_f<fid> (saisies en attente ft_entries_v1_f<id>…,
  // choix gardés, résumés) ; ft_franchise si elle désignait cette franchise, et alors aussi ft_team et ft_colors (en-tête de l'accueil)
  function delKeys(keys, fid, get) {
    var re = /^ft_[a-z0-9_]+_f(\d+)$/i, mine = false; try { mine = String(get('ft_franchise') || '') === String(fid); } catch (e) { mine = false; }
    return (keys || []).filter(function (k) { var m = re.exec(k); return m ? +m[1] === +fid : mine && (k === 'ft_franchise' || k === 'ft_team' || k === 'ft_colors'); });
  }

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
      FT019: ['setup.err_import_running'], FT020: ['setup.err_no_history'], FT021: ['setup.cu_err_hist_replaced'],
      FT142: ['setup.games_results_beyond', function (d) { return [d.games, d.count, (d.seasons || []).map(sl).join(', '), d.min]; }] };
    function fail(e) {
      var fx = e && e.code !== 'FT005' && !(e.code === 'FT011' && e.details && +e.details.color === 3) ? null : FE().text(e, t, { sl: sl });   // FT005 étendu (écritures) et couleur 3 : FTERR
      if (fx) { say('bad', null, null, fx); return; }
      var m = e && ERR[e.code]; if (m) { say('bad', m[0], m[1] ? m[1](e.details || {}) : []); return; }
      var tx = FE().text(e, t, { sl: sl }); if (tx) { say('bad', null, null, tx); return; }   // FT022 à FT088 (migration 123)
      if (e && e.status >= 400 && e.status < 500 && e.code && e.code !== 'FT_SESSION_EXPIRED') { say('bad', 'setup.err_refused', [String(e.message || '').replace(/[\s.]+$/, '')]); return; }
      say('bad', 'sb.failed', [e && e.message]);
    }
    function setField(k, v) {
      if (state.fieldErr && ({ team: 'setup-team', first: 'setup-first', games: 'setup-games' })[k] === state.fieldErr.id) state.fieldErr = null;
      if (k === 'team') state.team = String(v).trim().toUpperCase(); else if (k === 'first') { var prevFirst = state.first; state.first = parseInt(v, 10) || state.first; if (state.first !== prevFirst) resetLeague(); state.dropped = null; if (!DATA.hasFranchise && state.team && !inLeague(state.team, state.first)) { state.dropped = teamName(state.team, leagueRows(Math.min(Math.max(state.first, 2014), curSeason())).filter(function (r) { return r.team_code === state.team; })[0] || (DATA.league || []).filter(function (r) { return r.team_code === state.team; })[0]); state.team = ''; } }
      else if (k === 'games') state.games = parseInt(v, 10) || 0;
      else if (k === 'expansion') { var es = expState(); if (es === 'on' || es === 'off') (state.expansionSet = state.expansionSet || {})[state.team] = !!v; }
      else if (k === 'lang' && (v === 'fr' || v === 'en')) { state.favLang = v; state.lang = v; }     // la langue favorite devient aussi la langue affichée
    }
    function gamesOk() { return state.games >= 20 && state.games <= 84 && state.games % 2 === 0; }
    // Matchs par saison : enregistré dans la franchise (la création le reçoit directement)
    async function saveGames(client) {
      if (!gamesOk()) { say('bad', 'setup.games_invalid'); return false; }
      if (!DATA.hasFranchise || !DATA.franchise || !DATA.franchise.id) return true;
      // baisse : refusée si une saison a un résultat au-delà du nouveau nombre (la base refuse aussi, FT142, migration 165)
      if (DATA.franchise.games && state.games < DATA.franchise.games) {
        var beyond = null;
        try { beyond = (await client.rest('GET', 'schedule_game?select=season,game_no&franchise_id=eq.' + DATA.franchise.id + '&game_no=gt.' + state.games + '&result_type=not.is.null&order=season,game_no')).data; }
        catch (e) { beyond = null; }      // lecture impossible : la base tranche à l'enregistrement
        if (beyond && beyond.length) {
          var seasons = [], top = 0; beyond.forEach(function (r) { if (seasons.indexOf(r.season) < 0) seasons.push(r.season); top = Math.max(top, +r.game_no); });
          say('bad', 'setup.games_results_beyond', [state.games, seasons.length, seasons.map(sl).join(', '), top + top % 2]);
          state.games = DATA.franchise.games; return false;
        }
      }
      try { await client.rest('PATCH', 'franchise?id=eq.' + DATA.franchise.id, { headers: { Prefer: 'return=minimal' }, body: { games_per_season: state.games } }); DATA.franchise.games = state.games; say('ok', 'setup.games_saved'); return true; }
      catch (e) { if (e && e.code === 'FT142') state.games = DATA.franchise.games; fail(e); return false; }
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
    function franchiseOf(x) { return { id: x.id, name: x.name, code: x.abbreviation, colors: [x.color_primary, x.color_secondary, x.color_tertiary], first: x.first_season_start_year, current: x.current_season_start_year, expansion: !!x.is_expansion }; }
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
      state.saved = { franchise: DATA.franchise, has: DATA.hasFranchise, first: state.first, games: state.games, job: state.job }; state.delDone = null;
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
    // dlg : bouton de la fenêtre de suppression (ses propres id) ; sinon tuile : export, « Supprimer… », puis l'état de l'export sur sa ligne
    function expHTML(f, dlg) {
      var x = state.exp[f.id] || {}, run = x.st === 'run', sid = (dlg ? 'fdel-exp-' : 'fra-exp-') + f.id, ic = { done: ICON_OK, fail: ICON_ERR, login: ICON_ERR }[x.st] || '';
      var h = '<div class="fra-x"><button type="button" class="btn small fra-exp" data-setup="export" data-fid="' + f.id + '"' + (run ? ' aria-disabled="true"' : '') + ' aria-describedby="' + (x.st ? sid : dlg ? 'fdel-copy-p' : 'fra-exp-note') + '">' + ICON_DL + esc(t('setup.export')) + '</button>' + (dlg ? '' : delBtnHTML(f));
      if (run) h += '<p class="fra-exp-st" id="' + sid + '" role="status"><span class="bar" aria-hidden="true"><span style="width:' + Math.round(100 * x.i / x.n) + '%"></span></span><span class="muted">' + esc(fmt('setup.export_prep', [x.i, x.n])) + '</span></p>';
      else if (x.st) h += '<p class="fra-exp-st ' + (x.st === 'done' ? 'ok' : 'bad') + '" id="' + sid + '" role="status">' + ic + '<span>' + esc(x.st === 'done' ? fmt('setup.export_done', [x.file]) : x.st === 'fail' ? fmt('setup.export_fail', [x.i]) : t('setup.export_login')) + '</span></p>';
      return h + '</div>';
    }
    function expNoteHTML() { return '<p class="note muted" id="fra-exp-note">' + esc(t('setup.export_note')) + '</p>'; }     // une seule fois sous les tuiles (décrit chaque bouton d'export)
    // ---- suppression d'une franchise depuis sa tuile (maquette docs/maquettes/suppression_franchise.html, approuvée le 2026-12-17 ; migration 156) ----
    // Fenêtre de confirmation en une étape : ce qui part, ce qui reste, export CSV suggéré (la suppression attend la fin d'un export), abréviation tapée.
    // state.del = { fid, f, typed, need, st: null | 'run' | 'fail', err, pv (ft_delete_franchise_preview), pvErr, pending } ;
    // state.delDone = { name, span, next } : message dans la carte Franchise après la suppression. Toute franchise est supprimable (active et dernière comprises).
    function activeId() { return DATA.hasFranchise && DATA.franchise ? DATA.franchise.id : null; }
    function delBtnHTML(f) { return '<button type="button" class="btn small fra-del" data-setup="del-open" data-fid="' + f.id + '" aria-haspopup="dialog" aria-label="' + esc(fmt('setup.del_btn_aria', [f.name, fraSeasons(f)])) + '">' + ICON_DEL + esc(t('setup.del_btn')) + '</button>'; }
    function pendingCount(fid) { if (!NAV || !store) return 0; try { return NAV.pending(function (k) { return store.get(k); }, fid).total || 0; } catch (e) { return 0; } }   // clés ft_*_v1_f<id> (magasin de live_mount : clé complète lue telle quelle)
    function errText(e) { return FE().text(e, t, { sl: sl }); }
    function openDel(fid) {
      var f = franchiseList().filter(function (x) { return x.id === +fid; })[0]; if (!f || state.creating) return false;
      state.del = { fid: f.id, f: f, typed: '', need: false, st: null, err: null, pv: null, pvErr: null, pending: pendingCount(f.id) }; state.delDone = null; return true;
    }
    // aperçu du serveur à l'ouverture : historique gardé ou non, importation en cours, franchises restantes, abréviation à taper
    async function loadDelPreview(client) {
      var d = state.del; if (!d) return null;
      try { var r = await client.rest('POST', 'rpc/ft_delete_franchise_preview', { body: { p_franchise_id: d.fid } }); if (state.del === d) { d.pv = (r && r.data) || null; d.pvErr = null; } }
      catch (e) { if (state.del === d) d.pvErr = errText(e) || fmt('sb.failed', [e && e.message]); }
      return d.pv;
    }
    function closeDel() { var d = state.del; if (!d || d.st === 'run') return null; state.del = null; return d.fid; }
    // abréviation attendue : celle du serveur ; sinon celle de l'équipe (vide : nom de la franchise), comme ft_delete_franchise (casse et espaces de bord ignorés)
    function delCode() { var d = state.del; if (!d) return ''; return String((d.pv && d.pv.confirm_code) || d.f.code || d.f.name || '').trim().toUpperCase(); }
    function delCodeOk() { var d = state.del; return !!d && String(d.typed || '').trim().toUpperCase() === delCode(); }
    function delType(v) { var d = state.del; if (!d) return; d.typed = String(v == null ? '' : v); if (delCodeOk()) d.need = false; }
    // suppression bloquée : export de CETTE franchise en cours, ou importation Hockey-Reference en cours (aperçu, ou refus FT141)
    function delWait() { var d = state.del; if (!d) return null; var x = state.exp[d.fid]; if (x && x.st === 'run') return 'export'; if (d.pv && d.pv.import_running) return 'import'; return null; }
    function delOff() { var d = state.del; return !d || d.st === 'run' || !!delWait() || !delCodeOk(); }
    function delVars() { return state.del ? fraVars(state.del.f) : ''; }
    // aide sous la case (role=status, mise à jour sur place pendant la frappe) : { cls, html }
    function delHint() {
      var d = state.del, w = delWait(); if (!d) return { cls: 'hint', html: '' };
      if (w) return { cls: 'hint wait', html: ICON_INFO + '<span>' + esc(w === 'export' ? t('setup.del_wait_export') : fmt('setup.del_wait_import', [d.pv.import_running.pages_left == null ? '?' : d.pv.import_running.pages_left])) + '</span>' };
      if (delCodeOk()) return { cls: 'hint ok', html: ICON_OK + '<span>' + esc(t('setup.del_type_ok')) + '</span>' };
      return { cls: 'hint', html: '<span>' + esc(d.need ? fmt('setup.del_type_need', [delCode()]) : t('setup.del_type_hint')) + '</span>' };
    }
    function fraSpan(f) { return f.first === f.current ? sl(f.first) : sl(f.first) + ' – ' + sl(f.current); }
    function delOthers() {
      var d = state.del, list = franchiseList(), rem = d.pv && d.pv.remaining;
      if (rem) return rem.map(function (r) { var x = list.filter(function (y) { return y.id === r.id; })[0]; return x ? x.name + ' (' + fraSpan(x) + ')' : r.name; });
      return list.filter(function (x) { return x.id !== d.fid; }).map(function (x) { return x.name + ' (' + fraSpan(x) + ')'; });
    }
    // historique réel gardé dans la banque après la suppression : saisons de cette franchise et de la banque existante de l'équipe
    function delHist() {
      var b = state.del && state.del.pv && state.del.pv.bank; if (!b) return null;
      var r = [b.seasons, b.bank_seasons].filter(function (x) { return x && x.length === 2; }); if (!r.length) return null;
      return [Math.min.apply(null, r.map(function (x) { return +x[0]; })), Math.max.apply(null, r.map(function (x) { return +x[1]; }))];
    }
    // contenu de dialog#fdel (en-tête, corps, pied) ; la fenêtre elle-même est hors de la zone redessinée (montage, plus bas)
    function delHTML() {
      var d = state.del; if (!d) return '';
      var f = d.f, n = f.current - f.first + 1, code = delCode(), hi = delHint(), oth = delOthers(), hist = delHist();
      var h = '<div class="fdel-h"><h2 id="fdel-t">' + esc(t('setup.del_title')) + '</h2>' +
        (d.st === 'run' ? '' : '<button type="button" class="btn quiet" data-setup="del-close" aria-label="' + esc(t('setup.del_close')) + '" title="' + esc(t('setup.del_close') + ' (' + t('ui.key_esc') + ')') + '">' + ICON_X + '</button>') +
        '<div class="fdel-who">' + fraCrest(f) + '<div><b>' + esc(f.name) + (f.id === activeId() ? '<span class="fdel-tag">' + ICON_DOT + esc(t('setup.del_active_tag')) + '</span>' : '') + '</b><span>' + esc(fraSeasons(f)) + '</span></div></div></div>';
      var gone = '<li>' + esc(n === 1 ? fmt('setup.del_gone_season1', [sl(f.first)]) : fmt('setup.del_gone_seasons', [n, sl(f.first), sl(f.current)])) + '</li>' + (d.pending ? '<li>' + esc(d.pending === 1 ? t('setup.del_gone_pending1') : fmt('setup.del_gone_pending', [d.pending])) + '</li>' : '');
      var kept = (d.pv ? '<li>' + esc(hist ? fmt('setup.del_kept_hist', [sl(hist[0]), sl(hist[1])]) : t('setup.del_kept_nohist')) + '</li>' : '') +
        '<li>' + esc(oth.length ? fmt('setup.del_kept_others', [oth.join(state.lang === 'en' ? ', ' : ' ; ')]) : t('setup.del_kept_last')) + '</li>';
      h += '<div class="fdel-b" id="fdel-d"><div class="fdel-sum"><div class="gone"><h3>' + ICON_DEL + esc(t('setup.del_gone_h')) + '</h3><ul>' + gone + '</ul></div>' +
        '<div class="kept"><h3>' + ICON_KEEP + esc(t('setup.del_kept_h')) + '</h3><ul>' + kept + '</ul></div></div>' +
        '<section class="fdel-copy" aria-labelledby="fdel-copy-h"><h3 id="fdel-copy-h">' + esc(t('setup.del_copy_h')) + '</h3><p id="fdel-copy-p">' + esc(t('setup.del_copy_p')) + '</p>' + expHTML(f, true) + '</section>' +
        '<div class="fdel-conf"><label for="fdel-code"><span>' + esc(t('setup.del_type')).split('{0}').join('<kbd>' + esc(code) + '</kbd>') + '</span>' +
        '<input id="fdel-code" autocomplete="off" autocapitalize="characters" spellcheck="false" size="' + Math.max(6, code.length + 2) + '" value="' + esc(d.typed || '') + '" aria-describedby="fdel-hint"' + (d.need && !delCodeOk() ? ' aria-invalid="true"' : '') + (d.st === 'run' ? ' readonly' : '') + '></label>' +
        '<p class="' + hi.cls + '" id="fdel-hint" role="status">' + hi.html + '</p></div>' +
        (d.pvErr ? '<p class="fdel-err" role="alert">' + ICON_ERR + '<span>' + esc(d.pvErr) + '</span></p>' : '') +
        (d.st === 'fail' ? '<p class="fdel-err" role="alert">' + ICON_ERR + '<span><b>' + esc(t('setup.del_fail_b')) + '</b> ' + esc(d.err || t('setup.del_fail')) + '</span></p>' : '') + '</div>';
      // pendant la suppression, l'état remplace les boutons (la fonction SQL est une transaction : rien à annuler)
      if (d.st === 'run') return h + '<div class="fdel-f"><p class="fdel-run" id="fdel-run" tabindex="-1" role="status"><span class="bar ind" aria-hidden="true"><span></span></span>' + esc(t('setup.del_running')) + '</p></div>';
      var off = delOff();
      return h + '<div class="fdel-f"><button type="button" class="btn" data-setup="del-cancel">' + esc(t('setup.new_cancel')) + '</button>' +
        '<button type="button" class="btn danger fdel-go" data-setup="del-confirm"' + (off ? ' aria-disabled="true" aria-describedby="fdel-hint"' : '') + '>' + ICON_DEL + esc(t('setup.del_go')) + '</button></div>';
    }
    // « Supprimer définitivement » : { ok, reason } ; réussite : { ok, fid, wasActive, remaining } (la page efface les clés du navigateur et recharge)
    async function confirmDel(client) {
      var d = state.del; if (!d || d.st === 'run' || delWait()) return { ok: false, reason: 'busy' };
      if (!delCodeOk()) { d.need = true; return { ok: false, reason: 'code' }; }
      d.st = 'run'; d.err = null; var r;
      try { r = (await client.rest('POST', 'rpc/ft_delete_franchise', { body: { p_franchise_id: d.fid, p_confirm_code: String(d.typed).trim() } })).data || {}; }
      catch (e) {
        d.st = 'fail';
        if (e && e.code === 'FT141') d.pv = Object.assign({}, d.pv, { import_running: Object.assign({ pages_left: null }, e.details || {}) });   // importation lancée depuis l'ouverture
        d.err = errText(e) || t('setup.del_fail');
        if (e && e.code === 'FT140') { d.need = true; return { ok: false, reason: 'code' }; }
        return { ok: false, reason: 'server' };
      }
      var f = d.f, wasActive = f.id === activeId(), rem = Array.isArray(r.remaining) ? r.remaining : franchiseList().filter(function (x) { return x.id !== f.id; }).map(function (x) { return { id: x.id, name: x.name }; });
      state.del = null; state.activeMsg = null; delete state.exp[f.id];
      state.delDone = { name: f.name, span: fraSpan(f), next: !rem.length ? 'setup.del_done_last' : wasActive && rem.length > 1 ? 'setup.del_done_pick' : null };
      if (r.quota && r.quota.max) state.quota = { used: +r.quota.used || 0, max: +r.quota.max };
      if (DATA.franchises) { DATA.franchises = DATA.franchises.filter(function (x) { return x.id !== f.id; }); DATA.franchiseIds = DATA.franchises.map(function (x) { return x.id; }); }
      if (!rem.length) { state.team = ''; state.dropped = null; state.first = curSeason(); state.games = 82; state.job = null; resetLeague(); state.showLeague = false; }   // retour à « Nouvelle franchise »
      return { ok: true, fid: f.id, wasActive: wasActive, remaining: rem };
    }
    function doneHTML() { var x = state.delDone; return x ? '<p class="fra-done" id="fra-done" role="status">' + ICON_OK + '<span><b>' + esc(fmt('setup.del_done', [x.name, x.span])) + '</b>' + (x.next ? ' ' + esc(t(x.next)) : '') + '</span></p>' : ''; }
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
    // nom de la franchise dans la langue de l'écran, comme les autres pages (équipe connue) ; sinon le nom enregistré (Gabriel, 2026-12-13)
    function frName(f) { return (DATA.teams || []).some(function (x) { return x.code === f.code; }) ? teamName(f.code) : f.name; }
    function teamName(code, row) { var tm = (DATA.teams || []).filter(function (x) { return x.code === code; })[0] || {}; return state.lang === 'fr' ? ((row && row.name_fr) || tm.fr || (row && row.name_en) || tm.en || code) : ((row && row.name_en) || tm.en || code); }
    // Case à liste d'équipes (maquette listes_longues, variante B ; Configuration comprise dans le lot, Gabriel 2026-12-09) : list = [{ code, name }] ;
    // noms français et anglais (équipe de la base ou équipe personnalisée) reconnus, code à 3 lettres aussi ; id : nom de la sorte dans la page
    function teamKind(id, list) {
      return VC.teams(id, (list || []).map(function (x) {
        var tm = (DATA.teams || []).filter(function (y) { return y.code === x.code; })[0], c = customByCode(x.code);
        var fr = (c && c.name_fr) || (tm && tm.fr) || x.name, en = (c && c.name_en) || (tm && tm.en) || x.name;   // nom de la ligue de l'année (Utah 2024 / 2025) dans la langue de l'écran
        return { code: x.code, fr: state.lang === 'fr' ? x.name : fr, en: state.lang === 'en' ? x.name : en, active: 1 };
      }), state.lang);
    }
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
    // case « Équipe d'expansion » (maquette campagne_saisie_2026-12-13, variante B, approuvée par Gabriel) : seulement pour une équipe
    // personnalisée « Ajouter à la ligue » (garde FT029 de create_franchise) ; cochée par défaut sans historique, décochée avec l'historique
    // d'une ancienne franchise ; « Remplacer une équipe » : grisée avec la raison ; équipe de la LNH : rien (null)
    function expState() {
      var c = customByCode(state.team); if (!c) return null; if (c.mode !== 'add') return 'na';
      var set = (state.expansionSet || {})[state.team]; return (set == null ? c.history === 'none' : set) ? 'on' : 'off';
    }
    function hasHistory() { var c = customByCode(state.team); return !c || c.history !== 'none'; }
    function payload() {
      var p = { p_team: state.team, p_first_season: state.first, p_games: state.games };
      if (state.custom.length) p.p_custom = state.custom.map(function (c) { return { code: c.code, name_en: c.name_en, name_fr: c.name_fr, city_en: c.city_en, city_fr: c.city_fr, color_1: c.color_1, color_2: c.color_2, color_3: c.color_3, logo: c.logo, mode: c.mode, replaces: c.replaces || null, history: c.history, division: c.division }; });
      var ov = {}; Object.keys(state.divs).forEach(function (code) { if (state.divs[code] !== baseDivision(code, state.first)) ov[code] = state.divs[code]; }); if (Object.keys(ov).length) p.p_divisions = ov;
      if (expState() === 'on') p.p_expansion = true;   // franchise d'expansion (migration 78) : envoyé seulement quand la case est cochée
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
      // erreur sous la case concernée, annoncée (role=alert), la case reçoit le focus (maquette campagne_saisie_2026-12-13, point 4)
      var EF = f.err ? ({ 'setup.cu_err_code': 'code', 'setup.cu_err_code_used': 'code', 'setup.cu_err_name': 'name_fr', 'setup.cu_err_color': 'color_1', 'setup.cu_err_replaces': 'q1',
        'setup.cu_err_hist_replaced': 'q2', 'setup.cu_err_hist_franchise': 'q2', 'setup.cu_err_division': 'division', 'setup.cu_err_logo': 'logo' })[f.err] || 'any' : null;
      var ep = function (k) { return EF === k ? '<p class="fld-err" id="cu-err" role="alert">' + ICON_ERR + '<span>' + esc(t(f.err)) + '</span></p>' : ''; };
      var ea = function (k) { return EF === k ? ' aria-invalid="true" aria-describedby="cu-err"' : ''; };
      var inp = function (k, lbl, extra) { return '<label class="fld">' + esc(t(lbl)) + '<input data-cf="' + k + '" value="' + esc(f[k]) + '" autocomplete="off"' + (extra || '') + ea(k) + '></label>' + ep(k); };
      // couleur 3 facultative (phase 4d) : vide = sélecteur hachuré ; aperçu de l'en-tête avec la règle onColor de live_mount.js
      var col = function (k, lbl, opt) { var on = HEX_RE.test(f[k] || ''); return '<label class="fld col' + (opt ? ' opt' : '') + '">' + esc(t(lbl)) + '<span class="colrow' + (on ? '' : ' unset') + '"><input type="color" data-cf="' + k + '" value="' + esc(on ? f[k] : '#000000') + '"' + (opt ? ' aria-describedby="cu-c3-hint"' : '') + '><input data-cf="' + k + '" value="' + esc(f[k]) + '" maxlength="7"' + ea(k) + ' aria-label="' + esc(t(lbl)) + '"></span></label>' + ep(k); };
      var LM = (typeof FTLM !== 'undefined' && FTLM) || null, fg = LM && HEX_RE.test(f.color_1 || '') ? LM.onColor(f.color_1, f.color_3) : '#FFFFFF';
      var prev = '<div class="cu-prev"><span class="lbl">' + esc(t('setup.cu_preview')) + '</span><span class="cu-bar" style="background:' + esc(HEX_RE.test(f.color_1 || '') ? f.color_1 : '#777777') + ';color:' + fg + ';box-shadow:inset 0 -4px 0 ' + esc(HEX_RE.test(f.color_2 || '') ? f.color_2 : 'transparent') + '"><b>' + esc((state.lang === 'en' ? f.name_en : f.name_fr) || t('setup.cu_title')) + '</b><span>' + esc(f.code || '') + '</span></span></div>';
      var h = '<div class="cust-form"><h4>' + esc(t('setup.cu_title')) + '</h4>';
      h += '<fieldset><legend>' + esc(t('setup.cu_q1')) + '</legend><label><input type="radio" name="cf-mode" data-cf="mode" value="add"' + (f.mode === 'add' ? ' checked' : '') + '> ' + esc(t('setup.cu_mode_add')) + '</label> <label><input type="radio" name="cf-mode" data-cf="mode" value="replace"' + (f.mode === 'replace' ? ' checked' : '') + '> ' + esc(t('setup.cu_mode_replace')) + '</label>';
      if (f.mode === 'replace') h += '<label class="fld">' + esc(t('setup.cu_replaces')) + VC.cellHTML({ kind: teamKind('cf-replaces', std), v: f.replaces || '', ph: t('setup.team_ph'), attrs: ' data-cf="replaces"' + ea('q1') }, esc, t) + '</label>' + ep('q1');
      h += '</fieldset><fieldset><legend>' + esc(t('setup.cu_q2')) + '</legend><label><input type="radio" name="cf-hist" data-cf="history" value="none"' + (f.history === 'none' ? ' checked' : '') + '> ' + esc(t('setup.cu_hist_none')) + '</label>' +
        (f.mode === 'replace' ? ' <label><input type="radio" name="cf-hist" data-cf="history" value="replaced"' + (f.history === 'replaced' ? ' checked' : '') + '> ' + esc(f.replaces ? fmt('setup.cu_hist_replaced', [teamName(f.replaces)]) : t('setup.cu_hist_replaced_any')) + '</label>' : '') +
        (def.length ? ' <label><input type="radio" name="cf-hist" data-cf="history" value="franchise"' + (f.history === 'franchise' ? ' checked' : '') + '> ' + esc(t('setup.cu_hist_franchise')) + '</label>' : '<p class="note muted">' + esc(t('setup.cu_hist_no_defunct')) + '</p>');
      if (f.history === 'franchise') h += '<label class="fld">' + esc(t('setup.cu_franchise')) + VC.cellHTML({ kind: teamKind('cf-franchise', def), v: f.franchise || '', ph: t('setup.team_ph'), attrs: ' data-cf="franchise"' }, esc, t) + '</label>';
      h += ep('q2') + '<p class="note muted">' + esc(t('setup.cu_hist_note')) + '</p></fieldset>';
      h += '<div class="cust-grid">' + inp('name_fr', 'setup.cu_name_fr') + inp('name_en', 'setup.cu_name_en') + inp('city_fr', 'setup.cu_city_fr') + inp('city_en', 'setup.cu_city_en') + inp('code', 'setup.cu_code', ' maxlength="3" style="text-transform:uppercase" spellcheck="false" autocapitalize="characters"') + col('color_1', 'setup.cu_color1') + col('color_2', 'setup.cu_color2') + col('color_3', 'setup.cu_color3', true) + '</div>';
      h += '<p class="cu-c3hint note muted" id="cu-c3-hint">' + esc(t('setup.cu_color3_hint')) + '</p>' + prev;
      h += '<p class="note muted">' + esc(t('setup.cu_names_note')) + '</p>';
      h += '<div class="cust-grid"><label class="fld">' + esc(t('setup.cu_logo')) + '<input type="file" id="cust-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml"' + ea('logo') + '></label>' + ep('logo') + (f.logo ? '<span class="logo-prev"><img src="' + esc(f.logo) + '" alt=""></span>' : '') +
        '<label class="fld">' + esc(t('setup.cu_division')) + '<select data-cf="division"' + ea('division') + '>' + DIVS.map(function (d) { return '<option value="' + d + '"' + (f.division === d ? ' selected' : '') + '>' + esc(t('setup.div_' + d)) + '</option>'; }).join('') + '</select></label>' + ep('division') + '</div>';
      h += '<label class="chk"><input type="checkbox" data-cf="mine"' + (f.mine ? ' checked' : '') + '> ' + esc(t('setup.cu_mine')) + '</label>';
      if (EF === 'any') h += '<p class="bad" id="cu-err" role="alert">' + esc(t(f.err)) + '</p>';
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

    // ---- historique déjà importé pour l'équipe (banque, migration 157 ; maquette docs/maquettes/suppression_franchise.html, état « banque ») ----
    // Lu à chaque changement de l'équipe ou de la 1re saison (création seulement, connecté) ; une réponse périmée (choix changé entre-temps) est ignorée.
    // Erreur : aucune note (la création reste possible, l'importation lira tout comme avant).
    var bankSeq = 0;
    function bankKey() { return !DATA.hasFranchise && state.team && yearOk() ? state.team + '|' + state.first : null; }
    async function loadBank(client) {
      var key = bankKey(), on = client && (client.signedIn ? client.signedIn() : !!sync.user);
      if (!key || !on) { var had = !!state.bank; state.bank = null; return had; }
      if (state.bank && state.bank.key === key) return false;          // déjà lu (ou en cours) pour ce choix
      var my = ++bankSeq; state.bank = { key: key, plan: null, wait: true };
      var r = null; try { r = await rpc(client, 'ft_history_bank_summary', { p_team: state.team, p_first_season: state.first }); } catch (e) { r = null; }
      if (my !== bankSeq || bankKey() !== key) return false;             // réponse périmée : un autre choix a été fait entre-temps
      state.bank = { key: key, plan: (r && r.plan) || null }; return true;
    }
    function bankHTML() {
      var b = state.bank, p = b && b.key === bankKey() ? b.plan : null, re = p && p.team_bank && Array.isArray(p.reuse) && p.reuse.length === 2 ? p.reuse : null;
      if (!re) return '';                                                 // aucune banque pour l'équipe : pas de note (cas ordinaire)
      var rng = function (a, z) { return a === z ? fmt('setup.bank_one', [sl(a)]) : fmt('setup.bank_range', [sl(a), sl(z)]); };
      var fe = (p.fetch || []).filter(function (x) { return Array.isArray(x) && x.length === 2; });
      var miss = fe.length ? fmt('setup.bank_src', [fe.map(function (x) { return rng(x[0], x[1]); }).join(', ')]) : t('setup.bank_none');
      return '<div class="bank" id="setup-bank">' + ICON_INFO + '<b>' + esc(t('setup.bank_title')) + '</b><ol>' +
        '<li data-bank="reuse"><span>' + esc(t('setup.bank_reuse')) + '</span><span>' + esc(rng(re[0], re[1])) + '</span></li>' +
        '<li data-bank="fetch"><span>' + esc(t('setup.bank_fetch')) + '</span><span>' + esc(miss) + '</span></li></ol></div>';
    }

    // Crée la franchise si besoin, puis lance l'importation (la base fait le reste toute seule)
    async function start(client) {
      sync.busy = true; sync.msg = ''; state.fieldErr = null;
      // erreur d'une case : aussi affichée sous la case, annoncée (role=alert), la case reçoit le focus (maquette campagne_saisie_2026-12-13, variante A)
      var onField = function (id, k, p) { say('warn', k, p); state.fieldErr = { id: id, msg: sync.msg }; return false; };
      try {
        if (!DATA.hasFranchise && !state.team) return onField('setup-team', 'setup.pick_team');
        if (!DATA.hasFranchise && leagueOn() && state.team && !inLeague(state.team, state.first)) return onField('setup-team', 'setup.team_dropped', [teamName(state.team), sl(state.first)]);
        if (!DATA.hasFranchise && !gamesOk()) return onField('setup-games', 'setup.games_invalid');
        if (!yearOk()) return onField('setup-first', 'setup.year_invalid', yearBounds());
        var first = state.first, created = null; state.noHistory = !DATA.hasFranchise && !hasHistory();
        if (!DATA.hasFranchise) {
          if (!leagueSizeOk()) { var cc = confCounts(); if (leagueOn() && (cc.EAST < 8 || cc.WEST < 8)) say('warn', 'setup.cu_err_conf', [cc.EAST, cc.WEST]); else say('warn', 'setup.cu_err_size'); state.createErr = sync.msg; return false; }   // sans case précise : dans la carte Importation (role=alert)
          state.createErr = null;
          try { var newId = await rpc(client, 'create_franchise', payload()); }
          catch (e) { if (e.code !== 'FT004') throw e; var d = e.details || {}; state.quota = { used: +d.used || 0, max: +d.max || 1 }; state.createErr = fmt('setup.err_max', [state.quota.used, state.quota.max]); return false; }
          if (newId != null && client.chooseFranchise) { client.chooseFranchise(newId); if (store) store.set('ft_franchise', String(newId)); }   // la nouvelle franchise devient la franchise active
          state.creating = false; state.saved = null;
          await refreshFranchise(client); await loadQuota(client); state.first = first;
          if (state.favLang !== DATA.franchise.locale) await saveLang(client);
          created = newId != null ? newId : DATA.franchise.id;
        }
        // équipe sans franchise historique (db/109, décision D bis 4) : importation « ligue seulement » (classement réel de la LNH et honneurs)
        if (created) {
          // nouvelle franchise (migration 157) : l'historique déjà importé par ce compte (banque) est repris, puis Hockey-Reference ne lit que ce qui manque
          var fh = { p_franchise_id: created }; if (state.noHistory) fh.p_league_only = true;
          await rpc(client, 'ft_start_history', fh);
          state.bank = null;
        } else {
          // franchise existante (« Recommencer l'importation ») : importation complète, sans la banque
          var hr = { p_team: DATA.franchise.code, p_first_season: first, p_replace: true, p_franchise_id: DATA.franchise.id };
          if (state.noHistory) hr.p_league_only = true;
          await rpc(client, 'start_hr_import', hr);
        }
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
      mf: { order: ['mf_order_new', 'mf_order_switch', 'mf_order_export', 'mf_order_delete'], errors: ['mf_err_max', 'mf_err_export'], alerts: ['mf_al_full', 'mf_al_name'] }      // plusieurs franchises : dès que le compte en a une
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
      return src.map(function (f) { var tm = (DATA.teams || []).filter(function (x) { return x.code === f.code; })[0]; return { id: f.id, name: frName(f), code: f.code, colors: f.colors || null, first: f.first, current: f.current || f.first, logo: tm && tm.logo }; });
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
      if (fs.length === 1) { var f = fs[0]; return '<div class="fra">' + doneHTML() + '<span class="fra-lbl">' + esc(t('setup.active')) + '</span><div class="fra-one" style="' + fraVars(f) + '"><div class="fra-pick">' + fraCrest(f) + '<div class="fra-txt"><div class="fra-name">' + esc(f.name) + '</div><div class="fra-meta">' + esc(fraSeasons(f)) + '</div></div></div>' + expHTML(f) + '</div>' + expNoteHTML() + newRowHTML() + '</div>'; }
      // franchise active supprimée (plusieurs restantes) : aucune tuile cochée, la consigne « Choisis… » en tête de la liste
      return '<div class="fra">' + doneHTML() + '<fieldset class="fra-list" aria-describedby="fra-help"><legend class="fra-lbl">' + esc(t('setup.active')) + '</legend>' + (activeId == null && state.delDone && state.delDone.next === 'setup.del_done_pick' ? '<p class="fra-pickme">' + esc(t('setup.del_done_pick')) + '</p>' : '') + '<div class="fra-opts">' +
        fs.map(function (f) { return '<div class="fra-opt" style="' + fraVars(f) + '"><label class="fra-pick"><input type="radio" name="ft-active" id="fra-' + f.id + '" value="' + f.id + '"' + (f.id === activeId ? ' checked' : '') + '>' + fraCrest(f) + '<span class="fra-txt"><span class="fra-name">' + esc(f.name) + '</span><span class="fra-meta">' + esc(fraSeasons(f)) + '</span></span></label>' + expHTML(f) + '</div>'; }).join('') +
        '</div></fieldset>' + expNoteHTML() + '<p class="note muted" id="fra-help">' + esc(t('setup.active_help')) + '</p>' + (state.activeMsg ? '<p class="ok" role="status">' + esc(state.activeMsg) + '</p>' : '') + newRowHTML() + '</div>';
    }
    // choix d'une autre franchise active (comptes à plusieurs franchises) : mémorisée, puis la page relit ses données
    function chooseActive(client, id) {
      var f = franchiseList().filter(function (x) { return x.id === +id; })[0]; if (!f || !client) return false;
      client.chooseFranchise(f.id); state.activeMsg = fmt('setup.active_set', [f.name]); state.delDone = null; return true;
    }
    function fieldErr(id) { var e = state.fieldErr; return e && e.id === id ? e : null; }
    function errAttrs(id) { return fieldErr(id) ? ' aria-invalid="true" aria-describedby="' + id + '-err"' : ''; }
    function errHTML(id) { var e = fieldErr(id); return e ? '<p class="fld-err" id="' + id + '-err" role="alert">' + ICON_ERR + '<span>' + esc(e.msg) + '</span></p>' : ''; }
    function expansionHTML(locked, f) {
      if (locked) return f && f.expansion ? '<p class="fld-ro">' + ICON_LOCK + '<b>' + esc(t('setup.cu_expansion_ro')) + '</b></p>' : '';
      var es = expState(); if (!es) return '';
      return '<label class="chk sub exp"><input type="checkbox" id="setup-expansion" data-setup="expansion"' + (es === 'on' ? ' checked' : '') + (es === 'na' ? ' disabled' : '') + ' aria-describedby="setup-expansion-h"><span><b>' + esc(t('setup.cu_expansion')) + '</b><span class="hint" id="setup-expansion-h">' + ICON_INFO + '<span>' + esc(t(es === 'na' ? 'setup.cu_expansion_na' : 'setup.cu_expansion_hint')) + '</span></span></span></label>';
    }
    function view() {
      var f = DATA.franchise, h = '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(f ? frName(f) : 'Franchise Tracker') + '</div><div class="sub">' + esc(t('setup.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>';
      h += '<main class="entry">' + FTP.panel(t, esc, sync, { noPush: true }) + helpHTML();
      // plusieurs franchises, aucune active (navigateur neuf, données du site effacées) : les tuiles seulement, pour choisir ; « Nouvelle franchise »
      // ouvre le formulaire de création comme d'habitude. Avant (défaut du 2026-12-16), la page restait vide ; elle ne doit jamais proposer
      // le formulaire de création à la place du choix.
      if (!state.creating && !DATA.hasFranchise && (DATA.pickFranchise || (DATA.franchises || []).length)) {
        return h + '<div class="setup-grid no-league"><div class="ar a-fr"><section class="card"><h3>' + esc(t('setup.franchise')) + '</h3>' + activeHTML(franchiseList(), null) + '</section></div></div></main>';
      }
      var locked = !!(DATA.hasFranchise && f), cur = locked ? f.code : state.team, list = DATA.teams.filter(function (x) { return x.active !== 0; });
      if (locked && !list.some(function (x) { return x.code === f.code; })) list.push({ code: f.code, en: f.name, fr: f.name });
      h += '<div class="setup-grid' + (!DATA.hasFranchise && leagueOn() ? '' : ' no-league') + '"><div class="ar a-fr"><section class="card"><h3>' + esc(t('setup.franchise')) + '</h3>' + (franchiseList().length || state.creating ? '' : doneHTML()) + activeHTML(franchiseList(), f && f.id) + '<p class="muted">' + esc(t('setup.intro')) + '</p>';
      var lt = !locked && leagueOn() ? leagueTeams(state.first) : null, firstSel = '<label class="fld">' + esc(t(locked ? 'setup.load_before' : 'setup.first')) + (locked || !leagueOn() ? '<input id="setup-first" type="number" min="1917"' + (locked ? ' max="' + f.first + '"' : '') + errAttrs('setup-first') + ' value="' + state.first + '">' : '<select id="setup-first"' + errAttrs('setup-first') + '>' + seasonChoices().map(function (y) { return '<option value="' + y + '"' + (y === state.first ? ' selected' : '') + '>' + esc(sl(y)) + '</option>'; }).join('') + '</select>') + '</label>' + errHTML('setup-first');
      var teamList = lt ? lt.map(function (x) { return { code: x.code, name: x.name }; }) : list.map(function (x) { return { code: x.code, name: state.lang === 'fr' ? x.fr : x.en }; }), curTeam = teamList.filter(function (x) { return x.code === cur; })[0];
      h += (locked ? '' : firstSel + (lt ? '<p class="note muted">' + esc(fmt('setup.league_info', [lt.length, sl(state.first)])) + '</p>' : '')) +
        '<label class="fld">' + esc(t('setup.team')) + VC.cellHTML({ kind: teamKind('setup-team', teamList), v: curTeam ? curTeam.code : '', raw: curTeam || !cur ? null : '', cls: 'tcombo', ph: t('setup.team_ph'), disabled: locked, attrs: ' id="setup-team"' + errAttrs('setup-team') }, esc, t) + '</label>' + errHTML('setup-team') +
        expansionHTML(locked, f) + (locked ? '' : bankHTML()) +
        (state.dropped ? '<p class="note bad">' + esc(fmt('setup.team_dropped', [state.dropped, sl(state.first)])) + '</p>' : '') +
        (locked ? '<p class="note muted">' + esc(t('setup.team_locked')) + '</p>' : '') +
        (locked ? firstSel : '') +
        (locked ? '<p class="note muted">' + esc(fmt('setup.year_note', [f.first])) + '</p>' : '') +
        '<label class="fld">' + esc(t('setup.games')) + '<input id="setup-games" type="number" min="20" max="84" step="2"' + errAttrs('setup-games') + ' value="' + state.games + '"></label>' + errHTML('setup-games') + '<p class="note muted">' + esc(t('setup.games_note')) + '</p>' +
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
    return { loadBank: loadBank, bankHTML: bankHTML, openDel: openDel, loadDelPreview: loadDelPreview, closeDel: closeDel, delCode: delCode, delCodeOk: delCodeOk, delType: delType, delWait: delWait, delOff: delOff, delHint: delHint, delHTML: delHTML, delVars: delVars, confirmDel: confirmDel, expState: expState, loadQuota: loadQuota, needsList: needsList, canCreate: canCreate, openNew: openNew, cancelNew: cancelNew, expName: expName, chooseActive: chooseActive, franchiseList: franchiseList, teamChoices: teamChoices, confCounts: confCounts, lotterySize: lotterySize, conferencesOk: conferencesOk, leagueSizeOk: leagueSizeOk, preview: preview, openForm: openForm, setForm: setForm, setFormLogo: setFormLogo, saveForm: saveForm, validateForm: validateForm, removeCustom: removeCustom, setDivision: setDivision, resetDivisions: resetDivisions, defunctFranchises: defunctFranchises, divCounts: divCounts, payload: payload, hasHistory: hasHistory, leagueTeams: leagueTeams, inLeague: inLeague, seasonChoices: seasonChoices, saveGames: saveGames, saveLang: saveLang, sync: sync, state: state, view: view, t: t, fmt: fmt, setField: setField, poll: poll, start: start, resume: resume, doLogin: doLogin, active: active, counts: counts };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { makeSetupApp: makeSetupApp, delKeys: delKeys };

  // volet de la page Franchise (connect/ft_shell.js : monté à sa première ouverture ; sans coquille, tout de suite sur #app)
  if (typeof document !== 'undefined') root.FTSHELL.mountPane('setup', function (rootEl) {
    var DATA0 = JSON.parse(document.getElementById((rootEl.getAttribute && rootEl.getAttribute('data-data')) || 'data').textContent), ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); }, remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    var CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var host = FTLM.run({ DATA0: DATA0, store: ls, cfg: CFG0, rootEl: rootEl, pickFranchise: true, makeApp: function (d, st) { setTimeout(function () { ensureQuota(); }, 0); d.pickFranchise = !!(host && host.client.franchiseId() == null && host.franchises().length); return makeSetupApp(d, st); }, assemble: FTLIVE.assembleSetup });   // quota lu après chaque construction (données reçues)
    FH.bind(rootEl);   // aide en contexte : ouvrir/fermer sans redessiner la page
    rootEl.addEventListener('change', function (e) {
      var el = e.target, a = host.app(); if (!a) return;
      if (el.classList && el.classList.contains('vcombo')) return;   // case à liste : validée par FTGI.combos (plus bas)
      if (el.dataset && el.dataset.cf) { var cf = el.dataset.cf, text = el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'color'; a.setForm(cf, el.type === 'checkbox' ? el.checked : el.value); if (!text) host.draw(); return; }   // champs de texte : pas de redessin (il ferait perdre le curseur)
      if (el.dataset && el.dataset.div) { a.setDivision(el.dataset.div, el.value); host.draw(); return; }
      if (el.id === 'cust-logo') { readLogo(el.files && el.files[0], a); return; }
      if (el.name === 'ft-active') { var fid = +el.value; if (a.chooseActive(host.client, fid)) { focusAfter = 'fra-' + fid; host.reload().then(focusPending); } return; }   // les tuiles reviennent avec la liste relue : le focus suit (focusPending)
      if (el.id === 'setup-first') { a.setField('first', el.value); host.draw(); bankCheck(); }   // l'année change les équipes proposées : on redessine
      else if (el.id === 'setup-expansion') { a.setField('expansion', el.checked); host.draw(); }
      else if (el.id === 'setup-games') { a.setField('games', el.value); a.saveGames(host.client).then(function () { redraw(); }); }
      else if (el.id === 'setup-lang') { a.setField('lang', el.value); host.draw(); a.saveLang(host.client).then(function () { redraw(); }); }
    });
    // Cases à liste (équipe de la franchise, équipe remplacée, histoire) : liste #ft-vl et mêmes touches que les grilles (connect/grid_input.js, FTGI.combos) ;
    // texte résolu en code (nom FR ou EN, code, début non ambigu) ; plusieurs équipes possibles : on reste, liste rouverte ; inconnue : valeur d'avant remise
    FTGI.combos(rootEl, {
      t: function (k, sh) { var a = host.app(); return a ? a.t(k, sh) : k; },
      plCommit: function (el, how) {
        var a = host.app(), k = FTVC.get(el.dataset.vd); if (!a || !k) return null;
        var res = FTVC.resolve(el.value, k, el.dataset.v); if (!res.ok && res.stay) return res;
        var v = res.ok ? res.v : el.dataset.v || '';
        if (el.id === 'setup-team') { a.setField('team', v); bankCheck(); } else if (el.dataset.cf) a.setForm(el.dataset.cf, v);
        if (how === 'tab' || how === 'blur') setTimeout(function () { host.draw(focusSel()); }, 0); else host.draw(el.id ? '#' + el.id : '[data-cf="' + el.dataset.cf + '"]');   // Tab : redessiner APRÈS le déplacement du focus
        return res.ok ? { ok: true } : res;
      }
    });
    // logo : image réduite à 256 px au plus (PNG), stockée avec l'équipe
    function readLogo(file, a) {
      if (!file) return; var fr = new FileReader();
      fr.onload = function () { var img = new Image(); img.onload = function () { var k = Math.min(1, 256 / Math.max(img.width || 256, img.height || 256)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((img.width || 256) * k)); cv.height = Math.max(1, Math.round((img.height || 256) * k)); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); a.setFormLogo(cv.toDataURL('image/png')); host.draw(); };
        img.onerror = function () { a.setFormLogo('data:text/plain;base64,'); host.draw(); }; img.src = fr.result; };
      fr.readAsDataURL(file);
    }
    rootEl.addEventListener('input', function (e) { var el = e.target, a = host.app(); if (a && el.dataset && el.dataset.cf && !el.classList.contains('vcombo') && el.type !== 'checkbox' && el.type !== 'radio' && el.tagName !== 'SELECT' && el.type !== 'color') a.setForm(el.dataset.cf, el.value); });
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null, a = host.app(); if (!b || !a) return;
      if (b.dataset.lang) { a.state.lang = b.dataset.lang; host.draw(); }
      else if (b.dataset.setup === 'league-toggle') { a.state.showLeague = !a.state.showLeague; host.draw(); }
      else if (b.dataset.setup === 'cust-open') { a.openForm(); host.draw(); }
      else if (b.dataset.setup === 'cust-cancel') { a.state.form = null; host.draw(); }
      else if (b.dataset.setup === 'cust-save') { var saved = a.saveForm(); host.draw(); if (!saved) { var ce = rootEl.querySelector('.cust-form [aria-invalid="true"]') || rootEl.querySelector('.cust-form input[name="cf-hist"]:checked'); if (ce) ce.focus(); } }
      else if (b.dataset.setup === 'cust-del') { a.removeCustom(b.dataset.code); host.draw(); }
      else if (b.dataset.setup === 'divs-reset') { a.resetDivisions(); host.draw(); }
      else if (b.dataset.setup === 'new-open') { if (b.getAttribute('aria-disabled') === 'true') return; if (a.openNew()) { host.draw(); var y = document.getElementById('setup-first'); if (y) y.focus(); } }   // focus : 1er champ du formulaire
      else if (b.dataset.setup === 'new-cancel') { var hadErr = !!a.state.createErr; if (a.cancelNew()) { if (hadErr) host.reload(true); host.draw(); var n = rootEl.querySelector('[data-setup="new-open"]'); if (n) n.focus(); } }     // focus : retour sur « Nouvelle franchise »
      else if (b.dataset.setup === 'export') { if (b.getAttribute('aria-disabled') === 'true') return; runExport(a, b.dataset.fid); }
      else if (b.dataset.setup === 'del-open') { openDel(a, b.dataset.fid); }
      else if (b.dataset.setup === 'start') {
        if (a.state.job && a.state.job.id && !window.confirm(a.t('setup.confirm'))) return;
        a.sync.busy = true; host.draw(); a.start(host.client).then(function () { host.draw(); var fe = a.state.fieldErr, el = fe && document.getElementById(fe.id); if (el) el.focus(); });
      } else if (b.dataset.setup === 'resume') { a.sync.busy = true; host.draw(); a.resume(host.client).then(function () { host.draw(); }); }
    });
    // export d'une franchise (tuile ou fenêtre de suppression) : la page et la fenêtre suivent l'avancement
    function runExport(a, fid) {
      FTEXPORT.run(host.client, a, +fid, function () {
        host.draw(); drawDel();
        var x = rootEl.querySelector('[data-setup="export"][data-fid="' + fid + '"]'); if (x && document.activeElement === document.body && !dlg.open) x.focus();
      });
    }
    // ---- fenêtre de suppression d'une franchise : <dialog id="fdel"> natif (showModal : page inerte, Échap = Annuler), HORS de la zone
    // redessinée (le suivi de l'importation redessine la page toutes les 5 s) ; son contenu vient de app.delHTML()
    var dlg = document.createElement('dialog'); dlg.id = 'fdel'; dlg.className = 'fdel'; dlg.setAttribute('aria-labelledby', 'fdel-t'); dlg.setAttribute('aria-describedby', 'fdel-d');
    document.body.appendChild(dlg);
    function dlgSel(el) { return el && dlg.contains(el) ? (el.id ? '#' + el.id : el.dataset && el.dataset.setup ? '[data-setup="' + el.dataset.setup + '"]' : null) : null; }
    // dessine la fenêtre (ou la ferme s'il n'y a plus de suppression ouverte) ; le focus reste sur le même élément (ou va à sel), le curseur de la case aussi
    function drawDel(sel) {
      var a = host.app(), d = a && a.state.del;
      if (!d) { if (dlg.open) dlg.close(); dlg.innerHTML = ''; return; }
      var ae = document.activeElement, keep = sel || dlgSel(ae), pos = ae && ae.id === 'fdel-code' ? [ae.selectionStart, ae.selectionEnd] : null;
      dlg.setAttribute('style', a.delVars()); dlg.dataset.fid = d.fid; dlg.innerHTML = a.delHTML();
      if (!dlg.open) { dlg.classList.remove('still'); try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } } else dlg.classList.add('still');
      var el = keep && dlg.querySelector(keep); if (el) { el.focus(); if (pos && el.id === 'fdel-code' && el.setSelectionRange) try { el.setSelectionRange(pos[0], pos[1]); } catch (x) { /* ignore */ } }
    }
    // pendant la frappe : seuls le bouton et l'aide changent (pas de redessin, la case garde son curseur et l'aide reste la même région annoncée)
    function syncDel() {
      var a = host.app(), go = dlg.querySelector('[data-setup="del-confirm"]'), hint = dlg.querySelector('#fdel-hint'), inp = dlg.querySelector('#fdel-code'); if (!a || !a.state.del) return;
      if (go) { if (a.delOff()) { go.setAttribute('aria-disabled', 'true'); go.setAttribute('aria-describedby', 'fdel-hint'); } else { go.removeAttribute('aria-disabled'); go.removeAttribute('aria-describedby'); } }
      if (hint) { var h = a.delHint(); hint.className = h.cls; hint.innerHTML = h.html; }
      if (inp) { if (a.state.del.need && !a.delCodeOk()) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
    }
    // ouverture : focus sur l'action conseillée et sans danger (Exporter) ; copie déjà faite ou en cours : sur la case de l'abréviation
    function openDel(a, fid) {
      if (!a.openDel(fid)) return; var x = a.state.exp[+fid];
      host.draw(); drawDel(x && x.st ? '#fdel-code' : '[data-setup="export"]');
      a.loadDelPreview(host.client).then(function () { drawDel(); });
    }
    // fermeture (Annuler, ×, Échap) : impossible pendant la suppression ; le focus revient au bouton « Supprimer… » de la tuile
    function closeDel() {
      var a = host.app(), fid = a && a.closeDel(); if (fid == null) return;
      drawDel(); host.draw(); var b = rootEl.querySelector('[data-setup="del-open"][data-fid="' + fid + '"]'); if (b) b.focus();
    }
    function confirmDel() {
      var a = host.app(), d = a && a.state.del; if (!d || d.st === 'run' || a.delWait()) return;
      if (!a.delCodeOk()) { d.need = true; drawDel('#fdel-code'); return; }
      var p = a.confirmDel(host.client); drawDel('#fdel-run');      // le bouton disparaît : le focus va à l'état, dans la fenêtre
      p.then(function (r) {
        if (!r.ok) { drawDel(r.reason === 'code' ? '#fdel-code' : '[data-setup="del-confirm"]'); return; }
        purgeLocal(r.fid); drawDel();      // saisies en attente et choix de cette franchise effacés ; la fenêtre se ferme
        var rem = r.remaining || [];
        // focus : dernière franchise → 1re case de « Nouvelle franchise » ; une seule restante (choisie d'office) → son export ;
        // franchise active supprimée parmi plusieurs → 1re tuile (aucune cochée) ; sinon → la franchise active
        focusAfter = !rem.length ? '#setup-first' : rem.length === 1 ? '[data-setup="export"]' : r.wasActive ? '#fra-' + rem[0].id : '#fra-' + host.client.franchiseId();
        if (r.wasActive) { host.client.setFranchise(null); host.reload(true).then(function () { redraw(); focusPending(); }); }
        else { host.draw(); focusPending(); }
      });
    }
    function purgeLocal(fid) {
      try { var ks = [], L = window.localStorage; for (var i = 0; i < L.length; i++) ks.push(L.key(i)); delKeys(ks, fid, ls.get).forEach(function (k) { ls.remove(k); }); } catch (e) { /* stockage indisponible */ }
    }
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null, a = host.app(); if (!b || !a) return;
      var act = b.dataset.setup, dis = b.getAttribute('aria-disabled') === 'true';
      if (act === 'export') { if (!dis) runExport(a, b.dataset.fid); }
      else if (act === 'del-cancel' || act === 'del-close') closeDel();
      else if (act === 'del-confirm') { if (dis && !a.delWait() && a.state.del && a.state.del.st !== 'run' && !a.delCodeOk()) { a.state.del.need = true; syncDel(); var i = dlg.querySelector('#fdel-code'); if (i) i.focus(); } else if (!dis) confirmDel(); }
    });
    dlg.addEventListener('input', function (e) { var a = host.app(); if (a && e.target.id === 'fdel-code') { a.delType(e.target.value); syncDel(); } });
    // Entrée dans la case : jamais de suppression directe ; elle « descend » au bouton (abréviation juste), sinon l'aide dit quoi taper
    dlg.addEventListener('keydown', function (e) {
      var a = host.app(); if (!a || !a.state.del || e.target.id !== 'fdel-code' || e.key !== 'Enter') return;
      e.preventDefault(); if (a.delCodeOk() && !a.delWait()) { var g = dlg.querySelector('[data-setup="del-confirm"]'); if (g) g.focus(); } else { a.state.del.need = !a.delWait(); syncDel(); }
    });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeDel(); });     // Échap = Annuler (rien pendant la suppression)
    // fermeture forcée par le navigateur (Échap répété) : pendant la suppression, la fenêtre se rouvre ; sinon, comme Annuler
    dlg.addEventListener('close', function () { var a = host.app(), d = a && a.state.del; if (!d) return; if (d.st === 'run') drawDel('#fdel-run'); else closeDel(); });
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
    // historique déjà importé (banque) : lu sans bloquer la saisie ; la page est redessinée seulement si la note change (le focus et le curseur restent)
    function bankCheck() { var a = host.app(); if (a) a.loadBank(host.client).then(function (ch) { if (ch) redraw(); }); }
    function focusPending() { var r = focusAfter && (/^[#\[]/.test(focusAfter) ? rootEl.querySelector(focusAfter) : document.getElementById(focusAfter)); if (r) { r.focus(); focusAfter = null; } }   // id, ou sélecteur (#… / […])
    // suivi : on interroge la base toutes les 5 secondes tant que la page est ouverte et connectée
    setInterval(function () { var a = host.app(); ensureQuota(); bankCheck(); if (a && host.client.signedIn() && !a.sync.busy && (a.active() || !a.state.job)) a.poll(host.client).then(function () { redraw(); }); }, 5000);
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
    // moteur commun : une valeur refusée n'entre pas dans les modifications ; le moteur garde le texte tapé et affiche la bulle (fixKey)
    function write(r, c, raw) {
      var kind = state.kind; if (kind === 'pl' || COLS[kind].indexOf(c) < 0 || !findRow(kind, +r)) return null;
      if (!parse(kind, c, raw).ok) return { ok: false, k: fixKey(kind, c) };
      setEdit(kind, +r, c, raw); return true;
    }
    function rowIds() { return state.kind === 'pl' ? [] : rowsShown().map(function (r) { return r[0]; }); }   // ids numériques : le moteur compare +data-r
    function snapshot() { return JSON.stringify(state.edits); }
    function restoreEdits(sn) { state.edits = JSON.parse(sn || '{}'); }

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
      // grille sur le moteur commun (connect/grid_input.js ; maquette campagne_saisie_2026-12-13, point 5, approuvée par Gabriel) :
      // Entrée et flèches, collage d'un bloc, Ctrl+Z, bulle qui dit comment corriger une valeur refusée ; data-r = id de la ligne
      h += '<div class="scroll"><table class="grid ev hist" aria-label="' + esc(t('hist.title')) + '"><thead><tr><th class="pl">' + esc(t('hist.player')) + '</th>' + HEAD[kind].map(function (x) { return '<th class="num" title="' + esc(t('stat.' + x)) + '">' + esc(t('stat.' + x, true)) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var p = DATA.players[r[1]] || { name: '?', pos: '' }, rg = kind === 'sk' && r.length > OFFSET + COLS.sk.length ? r[OFFSET + COLS.sk.length] : null;
        if (rg) p = { name: p.name, pos: rg };   // groupe de poste de la LIGNE (migration 66 : un joueur fusionné F/D garde le groupe de chaque saison)
        h += '<tr' + (r[4] === 1 ? ' class="manual"' : '') + '><th class="pl">' + esc(p.name) + (kind === 'sk' ? ' <span class="muted">' + esc(t('pc.' + p.pos) === 'pc.' + p.pos ? p.pos : t('pc.' + p.pos)) + '</span>' : '') + (r[4] === 1 ? ' <span class="badge" title="' + esc(t('hist.manual_tip')) + '">' + esc(t('hist.manual_badge')) + '</span>' : '') + '</th>' +
          COLS[kind].map(function (c, ci) { var cs = cellState(kind, r[0], c); return '<td class="ci num' + (cs ? ' ' + cs : '') + '"><input class="cell" data-k="' + kind + '" data-id="' + r[0] + '" data-r="' + r[0] + '" data-c="' + c + '" value="' + esc(shown(kind, r, ci)) + '" inputmode="decimal" autocomplete="off" aria-label="' + esc(p.name + ' ' + t('stat.' + HEAD[kind][ci])) + '"></td>'; }).join('') +
          '<td>' + (r[4] === 1 ? '<button class="btn ghost small" data-hist="restore" data-k="' + kind + '" data-id="' + r[0] + '" title="' + esc(t('hist.restore_tip')) + '">' + esc(t('hist.restore')) + '</button>' : '') + '</td></tr>';
      });
      return h + '</tbody></table></div></section></main>';
    }
    return { cols: function () { return COLS[state.kind] || []; }, write: write, rowIds: rowIds, snapshot: snapshot, restoreEdits: restoreEdits, fixKey: fixKey, homoAnswer: homoAnswer, setBirth: setBirth, nameCands: nameCands, setName: setName, nameState: nameState, namesEdited: namesEdited, plShown: plShown, sync: sync, state: state, view: view, barHTML: barHTML, t: t, fmt: fmt, setField: setField, setEdit: setEdit, cancel: cancel, doPush: doPush, restore: restore, doPull: doPull, doLogin: doLogin, rowsShown: rowsShown, seasons: seasons, editedRows: editedRows, invalidCount: invalidCount, manualCount: manualCount, cellState: cellState, fixText: fixText, helpHTML: helpHTML };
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
      if (el.dataset && el.dataset.r != null && el.dataset.c) return;   // case de la grille : écrite par le moteur commun (FTGI, plus bas)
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
    // moteur commun des grilles (Entrée, flèches, collage, Ctrl+Z, bulle) ; rien n'est gardé dans le navigateur : la barre d'état le dit (unsaved).
    // Sans patch : le moteur redessine la page après chaque case (petites grilles) et rend le focus, ce qui retire aussi la marque d'un refus corrigé
    FTGI.attach({ rootEl: rootEl, host: host, adapter: {
      write: function (r, c, raw) { var a = host.app(); return a ? a.write(r, c, raw) : null; },
      rows: function () { var a = host.app(); return a ? a.rowIds() : []; },
      cols: function () { var a = host.app(); return a ? a.cols() : []; },
      snapshot: function () { return host.app().snapshot(); }, restore: function (sn) { host.app().restoreEdits(sn); },
      pending: function () { var a = host.app(); return a ? a.editedRows() : 0; },
      t: function (k, sh) { return host.app().t(k, sh); },
      ctx: function () { var a = host.app(); return a ? a.state.kind + '|' + a.state.season + '|' + a.state.gt : ''; },
      unsaved: function () { var a = host.app(); return a.fmt('hist.unsaved', [a.t('hist.save')]); }
    } });
    FH.bind(rootEl); HO.bindKeys(rootEl);       // aide : délégation sur rootEl, survit aux redessins
    // Modifications non enregistrées : avertissement du navigateur avant de rafraîchir, fermer l'onglet ou changer de page
    // (« Recharger les données » les garde : l'état de la page est recopié)
    window.addEventListener('beforeunload', function (e) { var a = host.app(); if (!a || !(a.editedRows() > 0)) return; e.preventDefault(); e.returnValue = ''; return ''; });
    host.start();
  });
})(typeof window !== 'undefined' ? window : this);
