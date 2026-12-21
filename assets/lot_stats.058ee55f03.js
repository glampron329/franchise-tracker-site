/* Saisie : colonnes, statistiques dérivées et règles de validation (sans interface, testable avec Node). */
(function (root) {
  // calculs communs (SV%) : connect/ft_stats.js, chargé avant ce fichier dans les pages
  var FS = typeof module !== 'undefined' && module.exports ? require('../connect/ft_stats.js') : root.FTSTATS;
  var SK = ['gp', 'g', 'a', 'pm', 'pim', 's', 'gwg', 'ppg', 'ppp', 'shg', 'shp', 'toi', 'fow', 'fot', 'hits', 'bks', 'gv', 'tk', 'oa'];
  var GK = ['gp', 'w', 'l', 'otl', 'so', 'sv', 'sa', 'min', 'pim', 'g', 'a', 'oa'];
  var TM_RS = ['gp', 'w', 'l', 'otl', 'rw', 'row', 'gf', 'ga', 'ppg', 'tpp', 'shga', 'ppga', 'tsh', 'shgf', 'hw', 'hl', 'ho', 'aw', 'al', 'ao'];
  var TM_PO = ['gp', 'w', 'l', 'gf', 'ga', 'ppg', 'tpp', 'shga', 'ppga', 'tsh', 'shgf', 'hw', 'hl', 'aw', 'al'];
  // clé de libellé de chaque colonne (table label)
  var LBL = { gp: 'stat.gp', g: 'stat.g', a: 'stat.a', pm: 'stat.plus_minus', pim: 'stat.pim', s: 'stat.shots', gwg: 'stat.gwg', ppg: 'stat.ppg', ppp: 'stat.ppp', shg: 'stat.shg', shp: 'stat.shp',
              toi: 'stat.toi', fow: 'stat.fow', fot: 'stat.fot', hits: 'stat.hits', bks: 'stat.blocks', gv: 'stat.giveaways', tk: 'stat.takeaways', oa: 'stat.oa',
              w: 'stat.w', l: 'stat.l', otl: 'stat.otl', so: 'stat.so', sv: 'stat.saves', sa: 'stat.sa', min: 'stat.min', rw: 'stat.rw', row: 'stat.row', gf: 'stat.gf', ga: 'stat.ga',
              tpp: 'stat.tpp', shga: 'stat.shga', ppga: 'stat.ppga', tsh: 'stat.tsh', shgf: 'stat.shgf', hw: 'stat.home_w', hl: 'stat.home_l', ho: 'stat.home_otl', aw: 'stat.away_w', al: 'stat.away_l', ao: 'stat.away_otl' };
  var DECIMAL = { toi: 1, min: 1 };

  // Ordre des colonnes à l'écran, comme dans le jeu : « @nom » = colonne calculée (en lecture seule), le reste = cellule à saisir
  var LAYOUT = {
    sk: ['gp', 'g', 'a', '@pts', 'pm', 'pim', 's', '@shot_pct', 'gwg', 'ppg', 'ppp', 'shg', 'shp', '@toi_per_game', 'toi', 'fow', 'fot', '@fo_pct', 'hits', 'bks', 'gv', 'tk', '@oa_start', 'oa', '@oa_avg'],
    gk: ['gp', 'w', 'l', 'otl', 'so', '@sv_pct', '@gaa', 'sv', 'sa', '@ga', 'min', 'pim', 'g', 'a', '@pts', '@oa_start', 'oa', '@oa_avg'],
    tm_rs: ['gp', '@pts', 'w', 'l', 'otl', 'rw', 'row', '@pts_pct', 'gf', '@gf_pg', 'ga', '@ga_pg', 'ppg', 'tpp', '@pp_pct', 'shga', 'ppga', 'tsh', '@pk_pct', 'shgf', 'hw', 'hl', 'ho', 'aw', 'al', 'ao'],
    tm_po: ['gp', 'w', 'l', 'gf', '@gf_pg', 'ga', '@ga_pg', 'ppg', 'tpp', '@pp_pct', 'shga', 'ppga', 'tsh', '@pk_pct', 'shgf', 'hw', 'hl', 'aw', 'al']
  };
  // colonnes calculées de chaque onglet, dans l'ordre des tableaux renvoyés par rowInfo().derived
  var DER = { sk: ['pts', 'shot_pct', 'toi_per_game', 'fo_pct', 'oa_start', 'oa_avg'], gk: ['ga', 'sv_pct', 'gaa', 'pts', 'oa_start', 'oa_avg'], tm: ['pts', 'pts_pct', 'pp_pct', 'pk_pct', 'gf_pg', 'ga_pg'] };
  var DLBL = { pts: 'stat.pts', shot_pct: 'stat.shot_pct', toi_per_game: 'stat.toi_per_game', fo_pct: 'stat.fo_pct', sv_pct: 'stat.sv_pct', gaa: 'stat.gaa', ga: 'stat.ga', pts_pct: 'stat.pts_pct', gf_pg: 'stat.gf_pg', ga_pg: 'stat.ga_pg', pp_pct: 'stat.pp_pct', pk_pct: 'stat.pk_pct', oa_start: 'stat.oa_start', oa_avg: 'stat.oa_avg' };
  var LINKED = { oa_start: 1 };   // colonnes calculées qui sont en fait liées à une autre saisie
  function layout(tab, po) { return tab === 'sk' ? LAYOUT.sk : tab === 'gk' ? LAYOUT.gk : (po ? LAYOUT.tm_po : LAYOUT.tm_rs); }
  // Matchs attendus pour les patineurs : 18 patineurs par match. Saison régulière terminée = 82 matchs ; sinon matchs de l'équipe saisis.
  var SKATERS_PER_GAME = 18, GAMES = 82;   // GAMES : matchs de la saison régulière (paramètre de la franchise)
  function setGames(n) { GAMES = n >= 20 && n <= 84 && n % 2 === 0 ? n : 82; }
  function seasonGames() { return GAMES; }
  function skaterGpCheck(sumGp, games) {
    if (!games) return null;
    var expected = SKATERS_PER_GAME * games; return { sum: sumGp, expected: expected, games: games, ok: sumGp === expected };
  }

  function n(v) { return v === null || v === undefined || v === '' || isNaN(v) ? null : +v; }
  function z(v) { return n(v) || 0; }

  function skaterDerived(v) {
    var g = z(v.g), a = z(v.a), s = n(v.s), gp = z(v.gp), toi = n(v.toi), fot = n(v.fot);
    return { pts: g + a, shotPct: s ? g / s : null, toiPerGame: gp && toi ? toi / gp : null, foPct: fot ? z(v.fow) / fot : null };
  }
  function goalieDerived(v) {
    var sa = n(v.sa), sv = n(v.sv), min = n(v.min), ga = sa != null && sv != null ? sa - sv : null;
    // tirs saisis sans arrêts : SV% et MBA vides (« — »), pas 0 (décision C3 du 2026-11-11)
    return { ga: ga, svPct: FS.svPct(sv, sa), gaa: min && ga != null ? ga * 60 / min : null, pts: z(v.g) + z(v.a) };
  }
  function teamDerived(v, po) {
    var w = z(v.w), l = z(v.l), otl = po ? 0 : z(v.otl), gp = z(v.gp);
    return { pts: po ? null : 2 * w + otl, ptsPct: !po && gp ? (2 * w + otl) / (2 * gp) : null, ppPct: n(v.tpp) ? z(v.ppg) / v.tpp : null, pkPct: n(v.tsh) ? 1 - z(v.ppga) / v.tsh : null, gfpg: gp ? z(v.gf) / gp : null, gapg: gp ? z(v.ga) / gp : null };
  }

  // Alerte : { c: colonne, level: 'err'|'warn', k: clé de message, p: paramètres }
  function validateSkater(v, po) {
    var out = [], max = po ? 28 : GAMES, gp = n(v.gp), d = skaterDerived(v);
    function add(c, level, k, p) { out.push({ c: c, level: level, k: k, p: p || [] }); }
    SK.forEach(function (c) { if (c !== 'pm' && c !== 'oa' && n(v[c]) !== null && n(v[c]) < 0) add(c, 'err', 'val.negative'); });
    if (gp !== null && gp > max) add('gp', 'err', 'val.gp_range', [max]);
    if (!gp) { if (['g', 'a', 's', 'pim', 'hits', 'toi'].some(function (c) { return z(v[c]) > 0; })) add('gp', 'err', 'val.stats_without_gp'); return out; }
    if (n(v.s) !== null && z(v.g) > n(v.s)) add('g', 'err', 'val.goals_gt_shots');
    if (z(v.gwg) > z(v.g)) add('gwg', 'err', 'val.gwg_gt_g');
    if (z(v.ppg) > z(v.g)) add('ppg', 'err', 'val.ppg_gt_g');
    if (z(v.shg) > z(v.g)) add('shg', 'err', 'val.shg_gt_g');
    if (n(v.ppp) !== null && z(v.ppp) < z(v.ppg)) add('ppp', 'err', 'val.pp_lt');
    if (n(v.shp) !== null && z(v.shp) < z(v.shg)) add('shp', 'err', 'val.sh_lt');
    if (z(v.ppp) + z(v.shp) > d.pts) add('ppp', 'err', 'val.special_gt_pts');
    if (z(v.fow) > z(v.fot)) add('fow', 'err', 'val.fow_gt_fot');
    if (n(v.toi) === null || (n(v.toi) === 0 && z(v.gp) > 0)) add('toi', 'warn', 'val.toi_missing');   // TOI 0 = non suivi, comme l'import
    else if (v.toi / gp > 60) add('toi', 'err', 'val.toi_high');
    if (n(v.oa) !== null && (v.oa < 40 || v.oa > 99)) add('oa', 'warn', 'val.oa_range');
    return out;
  }
  function validateGoalie(v, po) {
    var out = [], max = po ? 28 : GAMES, gp = n(v.gp), d = goalieDerived(v);
    function add(c, level, k, p) { out.push({ c: c, level: level, k: k, p: p || [] }); }
    GK.forEach(function (c) { if (c !== 'oa' && n(v[c]) !== null && n(v[c]) < 0) add(c, 'err', 'val.negative'); });
    if (gp !== null && gp > max) add('gp', 'err', 'val.gp_range', [max]);
    if (!gp) { if (z(v.sa) > 0 || z(v.min) > 0) add('gp', 'err', 'val.stats_without_gp'); return out; }
    if (z(v.w) + z(v.l) + z(v.otl) > gp) add('gp', 'err', 'val.wlo_gt_gp');
    if (z(v.so) > gp) add('so', 'err', 'val.so_gt_gp');
    if (n(v.sa) !== null && n(v.sv) !== null && n(v.sv) > n(v.sa)) add('sv', 'err', 'val.saves_gt_sa');
    if (n(v.sa) !== null && n(v.sv) === null) add('sv', 'warn', 'val.sa_no_saves');
    if (n(v.min) !== null && v.min / gp > 75) add('min', 'err', 'val.min_high');
    if (n(v.min) === null) add('min', 'warn', 'val.min_missing');
    return out;
  }
  // done : saison régulière terminée (saison passée) → chaque côté doit compter la moitié des matchs (41 sur 82, comme l'Excel ; décision de Gabriel du 2026-12-10)
  function validateTeam(v, po, skaterGoals, done) {
    var out = [], gp = n(v.gp);
    function add(c, level, k, p) { out.push({ c: c, level: level, k: k, p: p || [] }); }
    if (gp === null) return out;
    var rec = z(v.w) + z(v.l) + (po ? 0 : z(v.otl));
    if (rec !== gp) add('gp', 'err', 'val.record_sum', [rec, gp]);
    if (!po && gp > GAMES) add('gp', 'err', 'val.gp_range', [GAMES]);
    if (z(v.ppg) > n(v.tpp) && n(v.tpp) !== null) add('ppg', 'err', 'val.ppg_gt_tpp');
    if (z(v.ppga) > n(v.tsh) && n(v.tsh) !== null) add('ppga', 'err', 'val.ppga_gt_tsh');
    var home = z(v.hw) + z(v.hl) + (po ? 0 : z(v.ho)), away = z(v.aw) + z(v.al) + (po ? 0 : z(v.ao));
    if (n(v.hw) !== null && home + away !== gp) add('hw', 'warn', 'val.home_away_sum', [home + away, gp]);
    if (n(v.hw) !== null && z(v.hw) + z(v.aw) !== z(v.w)) add('hw', 'warn', 'val.home_away_wins', [z(v.hw) + z(v.aw), z(v.w)]);
    if (done && !po && teamFromHomeAway(v, false)) { var half = GAMES / 2; if (home !== half) add('hw', 'warn', 'val.home_games_half', [home, half]); if (away !== half) add('aw', 'warn', 'val.away_games_half', [away, half]); }
    if (skaterGoals !== null && skaterGoals !== undefined && n(v.gf) !== null && skaterGoals !== z(v.gf)) add('gf', 'warn', 'val.team_goals_mismatch', [skaterGoals, z(v.gf)]);
    return out;
  }
  // Équipe : MJ, V, D et DP calculés des cases Domicile et Étranger (décision de Gabriel du 2026-12-10) ; lecture seule à l'écran.
  // Aucune case Domicile/Étranger remplie : null (la valeur enregistrée reste affichée).
  var TM_CALC = { gp: 1, w: 1, l: 1, otl: 1 };
  function teamFromHomeAway(v, po) {
    var ks = po ? ['hw', 'hl', 'aw', 'al'] : ['hw', 'hl', 'ho', 'aw', 'al', 'ao'];
    if (ks.every(function (c) { return n(v[c]) === null; })) return null;
    var w = z(v.hw) + z(v.aw), l = z(v.hl) + z(v.al), otl = po ? 0 : z(v.ho) + z(v.ao);
    return { gp: w + l + otl, w: w, l: l, otl: otl };
  }
  var api = { TM_CALC: TM_CALC, teamFromHomeAway: teamFromHomeAway, LINKED: LINKED, DER: DER, DLBL: DLBL, layout: layout, skaterGpCheck: skaterGpCheck, setGames: setGames, seasonGames: seasonGames, SK: SK, GK: GK, TM_RS: TM_RS, TM_PO: TM_PO, LBL: LBL, DECIMAL: DECIMAL, n: n, z: z, skaterDerived: skaterDerived, goalieDerived: goalieDerived, teamDerived: teamDerived,
              validateSkater: validateSkater, validateGoalie: validateGoalie, validateTeam: validateTeam };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTE = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif : calculs communs des onglets Match d'ouverture, Hiérarchie et Contrats (sans DOM).
   Contrat de la vue : docs/maquettes/analyse_effectif_gabarit.md (règles de Gabriel du 2026-11-30).
   Entrée : R = tables brutes de FTLIVE.loadAll (déjà lues pour la franchise active) ; chaque table est filtrée ici par franchise_id.
   Niveaux : NHL, AHL, CHL (junior sous contrat, dans son équipe junior), RIGHTS (non signé, droits de repêchage). */
(function (root) {
  var CORE = root.FT || (typeof require !== 'undefined' ? require('../common/core.js') : null);
  // âge en années révolues (connect/ft_stats.js:ageOn) : lu à l'appel (ordre de chargement des scripts de la page indifférent)
  function stats() { return root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null); }

  var CONTRACT_MAX = 50;                               // contrats par saison, LNH + LAH (LCH et Droits exclus) ; avertissement seulement (Gabriel, 2026-11-30)
  var ROSTER_MAX = 23;                                  // effectif actif (blessés exclus), décision du 2026-11-30
  var ROSTER_MIN = { F: 12, D: 6, G: 2 };               // minimums par groupe (Parameters « Roster per position », Minimum)
  var RIGHTS_YEARS = 3;                                 // droits de repêchage : 3 ans, jusqu'au 30 juin (année du repêchage + 3)

  // ---------- outils de dates (chaînes ISO 'AAAA-MM-JJ', comparables telles quelles) ----------
  // Année de CONTRAT d'une date (1er juillet ; connect/ft_stats.js:contractYearOf) : niveaux, masse, droits et salaire retenu suivent
  // les contrats, pas la frontière de saisie du 16 septembre (décision du 2026-12-13).
  function seasonOf(d) { return stats().contractYearOf(d); }
  function iso(y, m, dd) { return y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0'); }
  // jour du repêchage et de la loterie (23 juin) : seule définition en JS (l'équivalent côté base est dans la migration 79) ; aussi la date d'un séjour « Draft » sans date
  function draftDay(y) { return iso(y, 6, 23); }
  // nombre signé (2026-12-02) : un seul arrondi, celui de nf (Intl, symétrique comme l'Excel : −0,75 → −0,8) ; un texte nul (« 0,0 ») sans signe ;
  // noPlus : pas de « + » pour une valeur positive. Seule définition : Analyse › Transactions (history_ui) et Contrats (analysis_ui).
  function isZeroTxt(txt) { return !/[1-9]/.test(txt); }
  function signed(x, d, nf, noPlus) { if (x == null) return '—'; var txt = nf(Math.abs(x), d); return (isZeroTxt(txt) ? '' : x > 0 ? (noPlus ? '' : '+') : '−') + txt; }
  function maxDate(a, b) { return !a ? b : !b ? a : (a > b ? a : b); }
  function grpOfPos(p) { return p === 'G' ? 'G' : (p === 'LD' || p === 'RD' || p === 'D') ? 'D' : 'F'; }
  function prevDay(d) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
  // tables compactes { c: colonnes, r: lignes } (analysis_data.json, clé t des pages Saisie et Effectif) → lignes objets
  function expand(T) {
    var R = {}; Object.keys(T || {}).forEach(function (n) { var c = T[n].c || []; R[n] = (T[n].r || []).map(function (row) { var o = {}; c.forEach(function (k, i) { o[k] = row[i]; }); return o; }); });
    return R;
  }

  // ---------- tables de la franchise ----------
  // first : 1re saison de la franchise (franchise.first_season_start_year) ; sans elle, le cap mort de départ est ignoré (openingFor)
  function scope(R, fid, first) {
    function f(t) { return (R[t] || []).filter(function (r) { return r.franchise_id == null || r.franchise_id === fid; }); }
    var S = {};
    ['player', 'player_stint', 'player_rating', 'role_assignment', 'roster_move', 'position_change', 'contract', 'v_contract_year_level',
      'salary_cap_season', 'trade', 'draft_pick', 'draft_lottery', 'skater_season_stats', 'goalie_season_stats', 'schedule_game',
      'team_rating_param', 'team_rating_weight', 'opening_dead_cap'].forEach(function (t) { S[t] = f(t); });
    S.first = first == null || first === '' ? null : +first;
    // contract_year et trade_asset n'ont pas de franchise_id : rattachés par leur parent
    var cids = {}; S.contract.forEach(function (c) { cids[c.id] = 1; });
    S.contract_year = (R.contract_year || []).filter(function (y) { return cids[y.contract_id]; });
    var tids = {}; S.trade.forEach(function (t) { tids[t.id] = t; });
    S.trade_asset = (R.trade_asset || []).filter(function (a) { return tids[a.trade_id]; });
    S.tradeById = tids;
    S.P = {}; S.player.forEach(function (p) { S.P[p.id] = p; });
    return S;
  }
  // index par joueur (séjours, mouvements) et bornes du calendrier par saison, calculés une fois par portée (propriété non énumérable)
  function index(S) {
    if (S._ix) return S._ix;
    var ix = { st: {}, mv: {}, sched: {}, memo: {} };
    (S.player_stint || []).forEach(function (x) { (ix.st[x.player_id] = ix.st[x.player_id] || []).push(x); });
    (S.roster_move || []).forEach(function (m) { if (m.player_id != null) (ix.mv[m.player_id] = ix.mv[m.player_id] || []).push(m); });
    (S.schedule_game || []).forEach(function (g) {
      if (!g.game_date) return; var b = ix.sched[g.season];
      if (!b) ix.sched[g.season] = [g.game_date, g.game_date]; else { if (g.game_date < b[0]) b[0] = g.game_date; if (g.game_date > b[1]) b[1] = g.game_date; }
    });
    Object.defineProperty(S, '_ix', { value: ix, enumerable: false, configurable: true });
    return ix;
  }
  // premier et dernier match de la saison régulière s : min et max de schedule_game.game_date ; saison sans calendrier : 1er octobre et
  // 20 avril (même repli que le salaire imputé, ft_private.cap_hit_prorata ; règle de niveau unique, décisions de Gabriel du 2026-11-30)
  function seasonBounds(S, s) {
    var b = index(S).sched[s];
    return b ? { first: b[0], last: b[1], schedule: true } : { first: iso(s, 10, 1), last: iso(s + 1, 4, 20), schedule: false };
  }

  // ---------- date par défaut : comme Parameters!Active date ----------
  function defaultDate(S, fr) {
    var d = iso(fr.first_season_start_year, 9, 14);
    S.contract.forEach(function (c) { d = maxDate(d, c.signed_on); });
    S.trade.forEach(function (t) { d = maxDate(d, t.traded_on); });
    S.position_change.forEach(function (p) { d = maxDate(d, p.changed_on); });
    S.roster_move.forEach(function (m) { d = maxDate(d, m.moved_on); });
    var ly = 0; S.draft_lottery.forEach(function (l) { if (l.draft_year > ly) ly = l.draft_year; });
    if (ly) d = maxDate(d, draftDay(ly));
    return d;
  }

  // date de référence des pages (Analyse, Saisie, Effectif) : date par défaut s'il y a des contrats ou un alignement, sinon 14 septembre de la saison en cours
  function referenceDate(S, first, current) {
    return S.contract.length || S.role_assignment.length ? defaultDate(S, { first_season_start_year: first || 2000 }) : iso(current || first || 2000, 9, 14);
  }

  // ---------- poste à une date (position_change, sinon poste d'origine) ----------
  function positionAt(S, pid, d) {
    var p = S.P[pid] || {}, prim = p.position_original, sec = p.position_secondary_original || null, last = null;
    S.position_change.forEach(function (c) { if (c.player_id === pid && c.changed_on <= d && (!last || c.changed_on > last.changed_on)) last = c; });
    if (last) { prim = last.to_primary || prim; sec = last.to_secondary || null; }
    return { primary: prim, secondary: sec && sec !== prim ? sec : null };
  }

  // ---------- cotes ----------
  function ratingsIndex(S) {
    var start = {}, end = {};
    S.player_rating.forEach(function (r) { start[r.player_id + '|' + r.season] = r.oa; });
    S.skater_season_stats.concat(S.goalie_season_stats).forEach(function (r) {
      if (r.game_type && r.game_type !== 'RS' && r.game_type !== 'regular') return;
      if (r.oa_end != null) end[r.player_id + '|' + r.season] = r.oa_end;
      if (r.oa_start != null && start[r.player_id + '|' + r.season] == null) start[r.player_id + '|' + r.season] = r.oa_start;
    });
    return { start: start, end: end };
  }
  // cote affichée pour la saison s : cote de la saison ; sinon fin de la saison précédente ; sinon début de la précédente
  function ratingFor(RI, pid, s) {
    var k = pid + '|' + s, k0 = pid + '|' + (s - 1);
    if (RI.start[k] != null) return { oa: RI.start[k], from: 'season' };
    if (RI.end[k0] != null) return { oa: RI.end[k0], from: 'prev_end' };
    if (RI.start[k0] != null) return { oa: RI.start[k0], from: 'prev_start' };
    return { oa: null, from: null };
  }
  // cote de classement de la projection : pour la saison s, puis chacune des 3 précédentes, la cote de fin si connue, sinon celle du début ;
  // null si aucune de ces 4 saisons n'a de cote
  function rankRating(RI, pid, s) {
    for (var y = s; y >= s - 3; y--) { var e = RI.end[pid + '|' + y]; if (e != null) return e; if (RI.start[pid + '|' + y] != null) return RI.start[pid + '|' + y]; }
    return null;
  }

  // ---------- contrats ----------
  function contractIndex(S) {
    var byId = {}; S.contract.forEach(function (c) { byId[c.id] = c; });
    var bySeason = {};          // pid|season -> ligne de v_contract_year_level (saisons comptées) + contrat
    S.v_contract_year_level.forEach(function (v) {
      var c = byId[v.contract_id]; if (!c) return;
      var k = v.player_id + '|' + v.season, cur = bySeason[k];
      if (!cur || c.signed_on > cur.c.signed_on) bySeason[k] = { v: v, c: c };
    });
    var clause = {}; S.contract_year.forEach(function (y) { if (y.clause) clause[y.contract_id + '|' + y.season] = y.clause; });
    return { byId: byId, bySeason: bySeason, clause: clause };
  }
  function signedBy(S, pid, d) { return S.contract.some(function (c) { return c.player_id === pid && c.contract_type && c.signed_on <= d; }); }

  // présent à la date : arrivé au plus tard ce jour, pas encore parti (un joueur cédé quitte la vue le jour de son départ)
  function activeAt(S, pid, d) { return (index(S).st[pid] || []).some(function (s) { return (!s.acquired_on || s.acquired_on <= d) && (!s.departed_on || d < s.departed_on); }); }
  function stintAt(S, pid, d) { var o = null; (index(S).st[pid] || []).forEach(function (s) { if ((!s.acquired_on || s.acquired_on <= d) && (!s.departed_on || d <= s.departed_on)) o = s; }); return o; }

  // ---------- droits de repêchage ----------
  function draftYearOf(S, pid) {
    var y = null; S.draft_pick.forEach(function (p) { if (p.selected_player_id === pid && p.status === 'selected') y = p.draft_year; });
    if (y == null && S.P[pid] && S.P[pid].draft_year) y = S.P[pid].draft_year;
    return y;
  }
  // années restantes à la date d (null : pas sous droits) ; repêché le 25 juin 2027 → 3, 2, 1 en 2027-28, 2028-29, 2029-30
  function rightsYears(S, pid, d) {
    var y = draftYearOf(S, pid); if (y == null) return null;
    if (d > iso(y + RIGHTS_YEARS, 6, 30)) return null;
    return Math.max(1, Math.min(RIGHTS_YEARS, y + RIGHTS_YEARS - seasonOf(d)));
  }

  // ---------- blessure à la date ----------
  function injuredAt(S, pid, d) {
    return (index(S).mv[pid] || []).some(function (m) { return m.move === 'injury' && m.moved_on <= d && (!m.injury_return_on || m.injury_return_on > d); });
  }

  function lineupOf(S, s) { var o = {}; S.role_assignment.forEach(function (r) { if (r.season === s && r.player_id != null) o[r.player_id] = r.slot; }); return o; }
  function hasLineup(S, s) { return S.role_assignment.some(function (r) { return r.season === s && r.player_id != null; }); }
  function lotteryOn(S, y) { return S.draft_lottery.some(function (l) { return l.draft_year === y; }) ? draftDay(y) : null; }

  // Mode automatique à la date d : projection de la saison Y dès la loterie Y (23 juin) et tant que l'alignement de Y n'est pas saisi.
  function autoMode(S, d) {
    var y = +d.slice(0, 4), lot = lotteryOn(S, y);
    if (lot && d >= lot && !hasLineup(S, y)) return { mode: 'projection', season: y };
    return { mode: 'date', season: seasonOf(d) };
  }

  // ---------- niveau à la date (règles 1 à 8 du gabarit) ----------
  // levelMap : { joueur: niveau } de tous les joueurs sous contrat pour la saison de d (présents ou non à d) ; levelsAt : lignes des joueurs présents à d.
  // Alignement de la saison saisi : les événements datés avant le premier match (calendrier, seasonBounds) sont ignorés pour le niveau
  // (l'alignement d'ouverture les remplace ; décision 3 de la règle de niveau unique, Gabriel, 2026-11-30).
  // opts.before : niveau juste avant les événements du jour d (événements datés strictement avant d ; avertissement LCH de la page Effectif).
  function levelMap(S, d, opts) {
    opts = opts || {};
    var s = seasonOf(d), CI = opts.CI || contractIndex(S);
    var lineup = lineupOf(S, s), start = iso(s, 7, 1), lv = {};
    if (hasLineup(S, s)) { var f = seasonBounds(S, s).first; if (f > start) start = f; }
    // joueurs sous contrat pour la saison s, présents dans l'équipe à un moment de la saison jusqu'à d
    // admissible à la LCH pour la saison : v_contract_year_level.chl_eligible (migration 103, seule définition : case « Contrat LCH » + moins de 20 ans au 31 décembre)
    function elig(pid) { return chlEligible(CI, pid, s); }
    function base(pid) { return elig(pid) ? 'CHL' : 'AHL'; }
    Object.keys(CI.bySeason).forEach(function (k) {
      var pid = +k.split('|')[0]; if (+k.split('|')[1] !== s) return;
      lv[pid] = lineup[pid] ? 'NHL' : base(pid);
    });
    // événements de la saison, dans l'ordre : arrivées (agent libre, transaction, ballottage) et mouvements
    var ev = [];
    S.player_stint.forEach(function (st) {
      if (!st.acquired_on || st.acquired_on < start || st.acquired_on > d || (opts.before && st.acquired_on >= d)) return;
      if (st.acquired_via === 'Free Agent' || st.acquired_via === 'Trade') ev.push({ on: st.acquired_on, pid: st.player_id, kind: 'arrive' });
    });
    // une blessure saisie place le joueur en LNH (seules les blessures LNH sont saisies ; décision du 2026-11-30)
    S.roster_move.forEach(function (m) { if (m.player_id != null && m.moved_on >= start && m.moved_on <= d && !(opts.before && m.moved_on >= d)) ev.push({ on: m.moved_on, pid: m.player_id, kind: m.move, claimed: m.waiver_claimed }); });
    ev.sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : 0; });
    // effectif plein : 23 joueurs LNH en santé, sauf si le groupe du joueur est sous son minimum (12 A / 6 D / 2 G)
    function rosterFull(on, pid) {
      var n = 0, g = (S.P[pid] || {}).position_group || 'F', ng = 0;
      Object.keys(lv).forEach(function (p) { if (lv[p] === 'NHL' && activeAt(S, +p, on) && !injuredAt(S, +p, on)) { n++; if ((S.P[p] || {}).position_group === g) ng++; } });
      return n >= ROSTER_MAX && ng >= ROSTER_MIN[g];
    }
    ev.forEach(function (e) {
      if (!CI.bySeason[e.pid + '|' + s]) return;        // sans contrat pour la saison : groupe Droits (règle 7)
      if (e.kind === 'call_up' || e.kind === 'waiver_claim' || e.kind === 'injury') lv[e.pid] = 'NHL';
      else if (e.kind === 'send_down') lv[e.pid] = elig(e.pid) ? 'CHL' : 'AHL';   // admissible renvoyé : LCH jusqu'à la fin de la saison (sauf mouvement plus récent)
      else if (e.kind === 'arrive' && !lineup[e.pid] && elig(e.pid)) lv[e.pid] = 'CHL';   // admissible reçu : déjà dans son équipe junior
      else if (e.kind === 'arrive' && !lineup[e.pid]) {
        var c = CI.bySeason[e.pid + '|' + s];
        if (!c) return;                                  // reçu sans contrat : groupe Droits (plus bas)
        if (c.c.contract_type === 'one_way') lv[e.pid] = 'NHL';
        else lv[e.pid] = !rosterFull(e.on, e.pid) ? 'NHL' : 'AHL';
      }
    });
    return lv;
  }
  function levelsAt(S, d, opts) {
    opts = opts || {};
    var s = seasonOf(d), CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S), lv = levelMap(S, d, { CI: CI });
    var out = [];
    Object.keys(lv).forEach(function (k) {
      var pid = +k; if (!activeAt(S, pid, d)) return;
      var e = CI.bySeason[pid + '|' + s];
      out.push(row(S, CI, RI, pid, d, s, lv[k], e));
    });
    rightsRows(S, CI, RI, d, s, out);
    return out;
  }

  function row(S, CI, RI, pid, d, s, level, e) {
    var p = S.P[pid] || {}, pos = positionAt(S, pid, d), r = ratingFor(RI, pid, s), st = stintAt(S, pid, d);
    return { pid: pid, first: p.first_name, last: p.last_name, name: p.full_name || ((p.first_name || '') + ' ' + (p.last_name || '')).trim(),
             pos: pos.primary, sec: pos.secondary, grp: p.position_group || grpOfPos(pos.primary), level: level,
             aav: e ? e.c.aav : null, cap_hit: e ? e.v.cap_hit : null, ctype: e ? e.c.contract_type : null,
             clause: e ? (CI.clause[e.c.id + '|' + s] || null) : null, oa: r.oa, oa_from: r.from,
             injured: level !== 'RIGHTS' && injuredAt(S, pid, d), jersey: st ? st.jersey_number : null, rights: null };
  }
  // non signés sous droits, présents dans l'équipe à la date
  function rightsRows(S, CI, RI, d, s, out) {
    var seen = {}; out.forEach(function (r) { seen[r.pid] = 1; });
    S.player.forEach(function (p) {
      if (seen[p.id] || p.origin === 'historical' || !activeAt(S, p.id, d) || signedBy(S, p.id, d)) return;
      var y = rightsYears(S, p.id, d); if (y == null) return;
      var r = row(S, CI, RI, p.id, d, s, 'RIGHTS', null); r.rights = y; out.push(r);
    });
  }

  // ---------- projection de la saison suivante (ordre d'attribution du gabarit) ----------
  // cur : saison en cours S (projection de S+1) ; d : date de référence (effectif LNH de S à cette date)
  function projection(S, d, opts) {
    opts = opts || {};
    var CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S);
    var cur = opts.season != null ? opts.season - 1 : seasonOf(d), nxt = cur + 1;
    var now = opts.now;
    var dNow = d > iso(cur + 1, 6, 30) ? iso(cur + 1, 6, 30) : d;   // après le 1er juillet : fin de la saison cur
    if (!now) { now = {}; levelsAt(S, dNow, { CI: CI, RI: RI }).forEach(function (r) { now[r.pid] = r.level; }); }
    // gardiens : 2 au plus si l'alignement de la saison en cours en a 2 (projection enchaînée : nombre de gardiens LNH projetés)
    var gPrev = 0;
    if (hasLineup(S, cur)) { var lineupPrev = lineupOf(S, cur); Object.keys(lineupPrev).forEach(function (p) { if (/^G_/.test(lineupPrev[p])) gPrev++; }); }
    else Object.keys(now).forEach(function (p) { if (now[p] === 'NHL' && (S.P[p] || {}).position_group === 'G') gPrev++; });
    var gMax = gPrev === 2 ? 2 : Infinity;
    var dn = iso(nxt, 10, 1), cand = [];
    Object.keys(CI.bySeason).forEach(function (k) {
      var pid = +k.split('|')[0]; if (+k.split('|')[1] !== nxt) return;
      var st = S.player_stint.filter(function (x) { return x.player_id === pid; });
      if (st.length && st.every(function (x) { return x.departed_on && x.departed_on <= d; })) return;   // parti à la date
      var e = CI.bySeason[k], p = S.P[pid] || {}, grp = p.position_group || 'F';
      var tier = now[pid] === 'NHL' ? 1 : e.c.contract_type === 'one_way' ? 2 : 3;
      var junior = chlEligible(CI, pid, nxt);            // admissible : peut gagner une place LNH, sinon LCH (Gabriel, 2026-11-30)
      cand.push({ pid: pid, grp: grp, tier: tier, rank: rankRating(RI, pid, cur), junior: junior, e: e });
    });
    cand.sort(function (a, b) { return a.tier - b.tier || (b.rank == null ? -1 : a.rank == null ? 1 : b.rank - a.rank) || a.pid - b.pid; });
    var nhl = {}, n = 0, byG = { F: 0, D: 0, G: 0 };
    ['F', 'D', 'G'].forEach(function (g) {
      cand.forEach(function (c) { if (c.grp === g && byG[g] < Math.min(ROSTER_MIN[g], g === 'G' ? gMax : Infinity) && !nhl[c.pid]) { nhl[c.pid] = 1; byG[g]++; n++; } });
    });
    cand.forEach(function (c) { if (n < ROSTER_MAX && !nhl[c.pid] && !(c.grp === 'G' && byG.G >= gMax)) { nhl[c.pid] = 1; byG[c.grp]++; n++; } });
    var out = cand.map(function (c) {
      var r = row(S, CI, RI, c.pid, dn, nxt, nhl[c.pid] ? 'NHL' : (c.junior ? 'CHL' : 'AHL'), c.e);
      var rr = rankRating(RI, c.pid, cur); if (rr != null) { r.oa = rr; r.oa_from = RI.end[c.pid + '|' + cur] != null ? 'prev_end' : RI.start[c.pid + '|' + cur] != null ? 'prev_start' : 'older'; }
      r.injured = false; r.tier = c.tier; return r;
    });
    rightsRows(S, CI, RI, iso(nxt, 7, 1) > d ? iso(nxt, 7, 1) : d, nxt, out);
    return { season: nxt, rows: out };
  }
  // projection enchaînée sur n saisons après la saison de d (Contrats, décision du 2026-11-30) : chaque saison part des niveaux projetés de la précédente
  function projectionChain(S, d, n, opts) {
    opts = opts || {};
    var CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S), out = [], now = null, s0 = seasonOf(d);
    for (var i = 1; i <= n; i++) {
      var p = projection(S, d, { CI: CI, RI: RI, season: s0 + i, now: now });
      out.push(p); now = {}; p.rows.forEach(function (r) { now[r.pid] = r.level; });
    }
    return out;
  }

  // ---------- bilan : nombre de contrats et masse salariale LNH ----------
  function capRow(S, s) { var best = null; S.salary_cap_season.forEach(function (c) { if (c.season <= s && (!best || c.season > best.season)) best = c; }); return best; }
  // salaire retenu sur les joueurs cédés (trade_asset out) pour la saison s ; d (facultatif) : seules les transactions datées au plus tard à d
  // (règle 4 du cap mort, Gabriel, 2026-12-01 : Hiérarchie à une date ; projection et grille : toutes)
  // dernière saison d'un contrat : saison de planned_end_on (glissement d'un contrat d'entrée compris) ; sans planned_end_on : first_season + years − 1
  // (connect/ft_stats.js, seule règle ; cap mort d'un rachat, Analyse › Transactions)
  function contractEnd(c) { return stats().contractEnd(c); }
  // saison d'une transaction : celle de sa date, ou la SUIVANTE si elle est faite après le dernier match de la saison régulière
  // (seasonBounds : calendrier, sinon 20 avril). Seule définition (décision de Gabriel du 2026-12-01) : salaire retenu (Contrats, cap mort,
  // Hiérarchie) et Analyse › Transactions (analysis/trades_core.js).
  function tradeSeason(S, d) { var s = seasonOf(d); return d > seasonBounds(S, s).last ? s + 1 : s; }
  function retainedFor(S, s, d) {
    var t = 0;
    S.trade_asset.forEach(function (a) {
      if (a.direction !== 'out' || !a.retained_salary) return;
      var tr = S.tradeById[a.trade_id]; if (!tr || (d && tr.traded_on > d)) return;
      var s0 = tradeSeason(S, tr.traded_on), n = a.retained_years || 1;
      if (s >= s0 && s < s0 + n) t += +a.retained_salary;
    });
    return t;
  }

  // ---------- cap mort d'un rachat (décisions de Gabriel du 2026-12-01 ; gabarit, « Cap mort des rachats » ; formules.md, « Cap mort d'un rachat ») ----------
  // b : ligne de rachat (contract, event_type 'buy_out' : player_id, signed_on). Contrat racheté : dernier contrat du joueur avec termes
  // (contract_type non nul, hors rachat et libération) signé strictement avant le rachat. Âge : années révolues à la date du rachat (FTSTATS.ageOn).
  // f = 2/3 à 26 ans et plus, sinon 1/3. B0 = année civile de la date du rachat ; n = saison de fin (planned_end_on, glissement d'un contrat
  // d'entrée compris ; sans planned_end_on : first_season + years − 1) − B0 + 1 ; montant round(aav × f / 2) pendant 2n saisons (B0 à B0 + 2n − 1).
  // Retour : { pid, buyout_id, date, contract_id, aav, age, f, first, last, n, amount, reason } ; reason : null, 'no_contract', 'no_birth' ou
  // 'no_years' (n ≤ 0), avec amount 0, first et last null.
  function buyoutOf(S, b) {
    var pid = b.player_id, d = b.signed_on, c = null;
    S.contract.forEach(function (x) {
      if (x.player_id !== pid || !x.contract_type || x.event_type === 'buy_out' || x.event_type === 'release' || !x.signed_on || !(x.signed_on < d)) return;
      if (!c || x.signed_on > c.signed_on || (x.signed_on === c.signed_on && +x.id > +c.id)) c = x;
    });
    var o = { pid: pid, buyout_id: b.id, date: d, contract_id: c ? c.id : null, aav: c ? +c.aav || 0 : null, age: null, f: null, first: null, last: null, n: null, amount: 0, reason: null };
    if (!c) { o.reason = 'no_contract'; return o; }
    var p = S.P[pid] || {}, age = stats().ageOn(p.birth_date, d);
    if (age == null) { o.reason = 'no_birth'; return o; }
    var k = age >= 26 ? 2 : 1, b0 = +d.slice(0, 4);
    var end = contractEnd(c);
    o.age = age; o.f = k / 3; o.n = end == null ? null : end - b0 + 1;
    if (o.n == null || o.n <= 0) { o.reason = 'no_years'; return o; }
    o.amount = Math.round(o.aav * k / 6);              // aav × f / 2, en entiers (f = k / 3)
    o.first = b0; o.last = b0 + 2 * o.n - 1;
    return o;
  }
  // rachats qui pèsent sur la saison s : { total, items } ; d (facultatif) : seuls les rachats datés au plus tard à d (règle 4)
  function buyoutFor(S, s, d) {
    var items = [];
    S.contract.forEach(function (b) {
      if (b.event_type !== 'buy_out' || !b.signed_on || (d && b.signed_on > d)) return;
      var o = buyoutOf(S, b); if (o.amount && s >= o.first && s <= o.last) items.push(o);
    });
    return { total: items.reduce(function (a, o) { return a + o.amount; }, 0), items: items };
  }
  // cap mort de départ (Situation initiale › Cap mort de départ, migration 145 ; décisions de Gabriel du 2026-12-13) : montant par saison saisi,
  // compté pour la saison s si first ≤ s < first + seasons (s : année de contrat, seasonOf). Connu dès le début : compte à toute date (règle 4).
  function openingFor(S, s) {
    var o = { buyout: 0, retained: 0 };
    if (S.first == null) return o;
    (S.opening_dead_cap || []).forEach(function (x) {
      if (s < S.first || s >= S.first + (+x.seasons || 0)) return;
      if (x.kind === 'buy_out') o.buyout += +x.amount || 0; else if (x.kind === 'retained') o.retained += +x.amount || 0;
    });
    return o;
  }
  // cap mort de la saison s : rachats + salaire retenu (saisis dans la franchise et de départ) ; d : comme buyoutFor et retainedFor
  function deadFor(S, s, d) {
    var op = openingFor(S, s), r = retainedFor(S, s, d) + op.retained, b = buyoutFor(S, s, d).total + op.buyout;
    return { retained: r, buyout: b, total: r + b };
  }
  function chlEligible(CI, pid, s) { var e = CI.bySeason[pid + '|' + s]; return !!(e && (e.v.chl_eligible === true || e.v.chl_eligible === 1)); }
  // rows : lignes de levelsAt ou de projection ; s : saison de la masse ; d : date de référence (lignes de levelsAt : cap mort daté au plus tard
  // à d, règle 4 du 2026-12-01) ; sans d (projection) : tous les rachats et retenues connus
  function summary(S, rows, s, d) {
    var cnt = { NHL: { S: 0, G: 0 }, AHL: { S: 0, G: 0 }, CHL: { S: 0, G: 0 } }, pay = { S: 0, G: 0 };
    var cap = capRow(S, s), ex = cap && cap.ahl_exemption != null ? +cap.ahl_exemption : 0;
    rows.forEach(function (r) {
      if (r.level === 'RIGHTS' || !r.ctype) return;
      var k = r.grp === 'G' ? 'G' : 'S'; cnt[r.level][k]++;
      pay[k] += payImpact(r, 'aav', ex);   // LNH : AAV ; enfoui (un volet) : AAV − exemption LAH ; deux volets : 0 (seule règle : payImpact)
    });
    var dd = deadFor(S, s, d), dead = dd.total;
    var n50 = cnt.NHL.S + cnt.NHL.G + cnt.AHL.S + cnt.AHL.G;   // limite de 50 : LCH et Droits exclus
    return { count: cnt, payroll: { S: pay.S, G: pay.G, dead: dead, dead_buyout: dd.buyout, dead_retained: dd.retained, total: pay.S + pay.G + dead }, cap: cap, limit: { n: n50, max: CONTRACT_MAX, over: Math.max(0, n50 - CONTRACT_MAX) } };
  }

  // ---------- Match d'ouverture ----------
  function ratingParams(S) {
    if (!S.team_rating_param.length || !CORE) return CORE ? CORE.TEAM_RATING_DEFAULT : null;
    var P = JSON.parse(JSON.stringify(CORE.TEAM_RATING_DEFAULT));
    S.team_rating_param.forEach(function (r) { var g = P[r.grp]; if (!g) return; g.substractor = +r.substractor; g.multiplier = +r.multiplier; g.addition = +r.addition; g.global = +r.global_weight; });
    ['F', 'D', 'G'].forEach(function (g) {
      var w = S.team_rating_weight.filter(function (r) { return r.grp === g; }).sort(function (a, b) { return a.slot - b.slot; });
      if (w.length) P[g].weights = w.map(function (r) { return +r.internal_weight; });
    });
    return P;
  }
  function opening(S, s) {
    var RI = ratingsIndex(S), slots = {};
    S.role_assignment.forEach(function (r) { if (r.season === s) slots[r.slot] = r.player_id; });
    function cell(slot) {
      var pid = slots[slot]; if (pid == null) return undefined;
      var p = S.P[pid] || {}, oa = RI.start[pid + '|' + s];
      var st = null; S.player_stint.forEach(function (x) { if (x.player_id === pid && (!st || (x.acquired_on || '') > (st.acquired_on || ''))) st = x; });
      return { slot: slot, pid: pid, name: p.full_name, first: p.first_name, last: p.last_name, jersey: st ? st.jersey_number : null, oa: oa == null ? null : oa };
    }
    var F = [1, 2, 3, 4].map(function (i) { return ['LW', 'C', 'RW'].map(function (x) { return cell('L' + i + '_' + x); }); });
    var D = [1, 2, 3].map(function (i) { return ['LD', 'RD'].map(function (x) { return cell('P' + i + '_' + x); }); });
    var G = [[cell('G_STARTER')], [cell('G_BACKUP')]];
    function oas(u) { return u.map(function (c) { return c === undefined ? undefined : c.oa; }); }
    var tr = CORE ? CORE.teamRating({ F: F.map(oas), D: D.map(oas), G: G.map(oas) }, ratingParams(S)) : null;
    function avg(u) { var v = u.filter(function (c) { return c && c.oa != null; }); return v.length ? v.reduce(function (a, c) { return a + c.oa; }, 0) / v.length : null; }
    return { season: s, F: F, D: D, G: G, extras: ['X1', 'X2', 'X3'].map(cell), captains: ['CAPTAIN', 'A1', 'A2', 'A3'].map(cell),
             unitAvg: { F: F.map(avg), D: D.map(avg), G: G.map(avg) }, rating: tr,
             seasons: Array.from(new Set(S.role_assignment.map(function (r) { return r.season; }))).sort(),
             noRatings: !S.player_rating.some(function (r) { return r.season === s; }) };
  }

  // ---------- niveau de chaque joueur pour chaque saison sous contrat : seule définition (règle de niveau unique, décisions de Gabriel du 2026-11-30) ----------
  // d0 : date de référence (saison S0). Clés : les saisons comptées de v_contract_year_level (contractIndex). Retour : { '<joueur>|<saison>': niveau }
  // (NHL, AHL, CHL ; jamais lu de la vue, qui n'a plus de colonne level).
  //  - saison passée (< S0) : niveau (levelsAt) au dernier match du calendrier de la saison régulière (seasonBounds ; sans calendrier : 20 avril) ;
  //  - saison en cours (S0) : niveau à d0 ;
  //  - dans les deux cas, joueur parti avant cette date : niveau la veille de son départ ; arrivé après : niveau le jour de son arrivée ;
  //  - saisons futures (> S0) : projection enchaînée (projectionChain, à partir de d0) ; joueur absent de la projection : règle de base (LCH si
  //    admissible, sinon LAH).
  function levelsBySeason(S, d0, opts) {
    opts = opts || {};
    var ix = index(S), memo = ix.memo['sl|' + d0]; if (memo) return memo;
    var CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S), S0 = seasonOf(d0), out = {}, maps = {}, maxS = S0, chain = [];
    // intersaison (loterie Y saisie, alignement Y pas encore) : la saison Y est projetée, comme la Hiérarchie (autoMode ; Gabriel, 2026-11-30)
    var am = autoMode(S, d0), P0 = am.mode === 'projection' && am.season === S0 ? S0 : S0 + 1;
    function at(d) { return maps[d] || (maps[d] = levelMap(S, d, { CI: CI })); }
    function base(pid, s) { return chlEligible(CI, pid, s) ? 'CHL' : 'AHL'; }
    Object.keys(CI.bySeason).forEach(function (k) {
      var pid = +k.split('|')[0], s = +k.split('|')[1];
      if (s >= P0) { if (s > maxS) maxS = s; return; }
      var ref = s < S0 ? seasonBounds(S, s).last : d0, lo = iso(s, 7, 1), hi = iso(s + 1, 6, 30), d = ref, st = null, later = null;
      (ix.st[pid] || []).forEach(function (x) {
        if (x.departed_on && x.departed_on <= lo) return;                      // séjour terminé avant la saison
        if (!x.acquired_on || x.acquired_on <= ref) { if (!st || (x.acquired_on || '') > (st.acquired_on || '')) st = x; }
        else if (x.acquired_on <= hi && (!later || x.acquired_on < later)) later = x.acquired_on;
      });
      if (st && st.departed_on && st.departed_on <= ref) d = prevDay(st.departed_on);   // parti avant : la veille de son départ
      else if (!st && later) d = later;                                                  // arrivé après : le jour de son arrivée
      if (d < lo) d = lo;
      out[k] = at(d)[pid] || base(pid, s);
    });
    if (maxS >= P0) {
      var now = null;
      for (var y = P0; y <= maxS; y++) {
        var pj = projection(S, d0, { CI: CI, RI: RI, season: y, now: now });
        chain.push(pj); now = {}; pj.rows.forEach(function (r) { now[r.pid] = r.level; });
      }
      chain.forEach(function (p) { p.rows.forEach(function (r) { var k = r.pid + '|' + p.season; if (CI.bySeason[k] && r.level !== 'RIGHTS') out[k] = r.level; }); });
    }
    Object.keys(CI.bySeason).forEach(function (k) { if (!(k in out)) out[k] = base(+k.split('|')[0], +k.split('|')[1]); });
    return (ix.memo['sl|' + d0] = { levels: out, chain: chain, s0: S0 });
  }
  function seasonLevels(S, d0, opts) { return levelsBySeason(S, d0, opts).levels; }

  // ---------- grille des Contrats : 8 saisons à partir de start (ajout de l'intégration du 2026-11-30, logique de la maquette approuvée) ----------
  // d0 : date de référence (date choisie, saison S0). Niveau de chaque cellule : seasonLevels (saison passée au dernier match, saison en cours à d0,
  // saisons futures projetées et enchaînées). Joueurs retenus : présents à la date de référence de la 1re saison (d0 pour S0, dernier match pour une
  // saison passée ; projection pour une saison future), plus ceux sous contrat dans une saison suivante de la grille (projetés pour une saison future).
  // Retour : { start, seasons, grid: [{ pid, first, last, name, pos, grp, rights, oa, years: [{ aav, cap_hit, ctype, clause, level, proj } | null] }], caps, dead, deadDetail }
  function contractGrid(S, start, d0, opts) {
    opts = opts || {};
    var CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S), S0 = seasonOf(d0), past = start <= S0, N = 8;
    var SL = levelsBySeason(S, d0, { CI: CI, RI: RI }), L = SL.levels, proj = {};
    SL.chain.forEach(function (p) { var m = {}; p.rows.forEach(function (r) { m[r.pid] = r; }); proj[p.season] = m; });
    var ref = start < S0 ? seasonBounds(S, start).last : d0;
    var lv0 = {}; if (past) levelsAt(S, ref, { CI: CI, RI: RI }).forEach(function (r) { lv0[r.pid] = r; });
    if (!past && !proj[start]) { var extra = projectionChain(S, d0, start - S0, { CI: CI, RI: RI }); extra.forEach(function (p) { if (!proj[p.season]) { var m = {}; p.rows.forEach(function (r) { m[r.pid] = r; }); proj[p.season] = m; } }); }
    var seasons = []; for (var i = 0; i < N; i++) seasons.push(start + i);
    var l0 = past ? lv0 : proj[start] || {}, pids = {};
    Object.keys(CI.bySeason).forEach(function (k) {
      var p = +k.split('|')[0], y = +k.split('|')[1];
      if (y < start || y >= start + N) return;
      if (y > S0 ? (proj[y] || {})[p] : y === start ? lv0[p] : true) pids[p] = 1;
    });
    Object.keys(l0).forEach(function (p) { if (l0[p].level === 'RIGHTS') pids[p] = 1; });
    function refOf(y) { return y < S0 ? seasonBounds(S, y).last : y === S0 ? d0 : iso(y, 10, 1); }
    var grid = Object.keys(pids).map(Number).sort(function (a, b) { return a - b; }).map(function (pid) {
      var p = S.P[pid] || {}, base = l0[pid] || seasons.map(function (y) { return (proj[y] || {})[pid]; }).filter(Boolean)[0];
      if (!base) { var y1 = seasons.filter(function (y) { return CI.bySeason[pid + '|' + y]; })[0]; base = row(S, CI, RI, pid, refOf(y1), y1, null, CI.bySeason[pid + '|' + y1]); }
      return { pid: pid, first: p.first_name, last: p.last_name, name: p.full_name, pos: base.pos || p.position_original, grp: p.position_group,
        rights: base.level === 'RIGHTS' ? base.rights : null, oa: base.oa == null ? null : base.oa,
        years: seasons.map(function (y) {
          var e = CI.bySeason[pid + '|' + y]; if (!e) return null;
          return { aav: e.c.aav, cap_hit: e.v.cap_hit, ctype: e.c.contract_type, clause: CI.clause[e.c.id + '|' + y] || null, level: L[pid + '|' + y], proj: y > S0, last: contractEnd(e.c) };
        }) };
    });
    var caps = seasons.map(function (y) { var c = capRow(S, y); return c && { season: y, cap: c.cap, floor: c.floor, ahl_exemption: c.ahl_exemption, from: c.season }; });
    var dd = seasons.map(function (y) { return deadFor(S, y); });   // grille : tous les rachats et retenues connus (règle 4 du 2026-12-01)
    // joueurs sous contrat au premier match de chaque saison (Gabriel, 2026-12-01) : saison passée ou en cours = contrat compté pour la saison
    // et avec l'équipe le jour du premier match du calendrier (seasonBounds) ; saison projetée = joueurs sous contrat projetés (hors Droits)
    // contrat signé au plus tard le jour du premier match, sauf un joueur acquis par transaction (traded_for), dont le contrat peut être daté
    // après son arrivée (Gabriel, 2026-12-01)
    var nFirst = seasons.map(function (y) {
      var g1 = null; S.schedule_game.forEach(function (g) { if (g.season === y && g.game_date && (!g1 || g.game_date < g1)) g1 = g.game_date; });
      var n = 0, f = stats().contractRefDate(y, g1), pr = proj[y], signed = {};   // 15 octobre, ou 1er match s'il est plus tôt (Début de saison, 2026-12-01)
      if (!pr) S.v_contract_year_level.forEach(function (v) {
        var c = CI.byId[v.contract_id]; if (v.season !== y || !c) return;
        if (c.event_type === 'traded_for' || c.event_type === 'waiver_claim' || (c.signed_on && c.signed_on <= f)) signed[v.player_id] = 1;
      });
      Object.keys(CI.bySeason).forEach(function (k) {
        var pid = +k.split('|')[0]; if (+k.split('|')[1] !== y) return;
        if (pr ? (pr[pid] && pr[pid].level !== 'RIGHTS') : (signed[pid] && activeAt(S, pid, f))) n++;
      });
      return n;
    });
    return { start: start, s0: S0, seasons: seasons, grid: grid, caps: caps, dead: dd.map(function (x) { return x.total; }), deadDetail: dd, nFirst: nFirst };
  }

  // ---------- Analyse › Contrats : impact d'une saison de contrat sur la masse LNH (Bilan et saison suivante, une seule règle) ----------
  // y : case de contractGrid ; el : 'aav' (salaire annuel) ou 'cap' (impact sur le plafond, cap_hit) ; ex : exemption LAH de la saison (capRow).
  // LNH = montant ; un volet en LAH ou LCH = max(0, montant − exemption) ; deux volets hors LNH = 0 ; aucune case = 0.
  function payImpact(y, el, ex) {
    if (!y) return 0; var v = (el === 'cap' ? y.cap_hit : y.aav) || 0;
    if (y.level === 'NHL') return v;
    return y.ctype === 'one_way' ? Math.max(0, v - (ex || 0)) : 0;
  }

  // ---------- Statut à l'échéance d'un contrat : UFA ou RFA deviné (Gabriel, 2026-12-12 ; seule définition, .claude/skills/ft-formules/formules.md,
  // « Statut à l'échéance (RFA ou UFA deviné) ») ----------
  // UFA groupe 3 : au moins 27 ans au 30 juin qui suit la fin du contrat (opts.ufaAge) OU au moins 7 saisons accumulées (saison régulière avec au moins
  //   40 MJ dans la LNH, 30 pour un gardien) ;
  // UFA groupe 6 : au moins 25 ans à la fin du contrat (même 30 juin) ET au moins 3 saisons professionnelles (saisons avec une entrée de statistiques)
  //   ET moins de 80 MJ dans la LNH en carrière (28 pour un gardien) ;
  // sinon RFA. Naissance inconnue : UFA groupe 3 si 7 saisons accumulées, sinon null (âge nécessaire aux autres règles).
  // o : { birth, grp ('G' : gardien), last (dernière saison du contrat), gp : { saison: MJ en saison régulière } } ; les saisons après last sont ignorées.
  // Retour : { status: 'ufa' | 'rfa' | null, group: 3 | 6 | null, why: 'age' | 'seasons' | null, age, accrued, pro, nhlGp }.
  // opts.ufaAge : remplace SEULEMENT le seuil d'âge du groupe 3 (27 ans) ; les saisons accumulées (7 × 40 MJ, 30 pour un gardien) et toutes les
  // conditions du groupe 6 (25 ans, 3 saisons, moins de 80 ou 28 MJ) restent celles de FA_RULE. Valeur absente, vide ou non numérique : 27.
  var FA_RULE = { g3Age: 27, g3Seasons: 7, accruedGp: 40, accruedGpG: 30, g6Age: 25, g6Pro: 3, g6Gp: 80, g6GpG: 28 };
  function faStatus(o, opts) {
    opts = opts || {}; var R = FA_RULE, gk = o.grp === 'G', ua = typeof opts.ufaAge === 'number' || (typeof opts.ufaAge === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(opts.ufaAge)) ? +opts.ufaAge : NaN, ufa = isFinite(ua) ? ua : R.g3Age, gp = o.gp || {};
    var age = stats().ageOn(o.birth, iso(o.last + 1, 6, 30)), accrued = 0, pro = 0, tot = 0;
    Object.keys(gp).forEach(function (s) { if (+s > o.last) return; var n = +gp[s] || 0; pro++; tot += n; if (n >= (gk ? R.accruedGpG : R.accruedGp)) accrued++; });
    var out = { status: null, group: null, why: null, age: age, accrued: accrued, pro: pro, nhlGp: tot };
    if (age != null && age >= ufa) { out.status = 'ufa'; out.group = 3; out.why = 'age'; }
    else if (accrued >= R.g3Seasons) { out.status = 'ufa'; out.group = 3; out.why = 'seasons'; }
    else if (age == null) return out;
    else if (age >= R.g6Age && pro >= R.g6Pro && tot < (gk ? R.g6GpG : R.g6Gp)) { out.status = 'ufa'; out.group = 6; }
    else out.status = 'rfa';
    return out;
  }
  // même statut, lu dans les tables de la portée S (FTROSTER.scope) : MJ par saison = lignes de skater_season_stats (gardien : goalie_season_stats)
  // du joueur. La fonction filtre elle-même (2026-12-12, point 8) : saison régulière seulement (game_type vide, 'RS' ou 'regular', comme ratingsIndex)
  // et lignes de la franchise seulement (origin vide ou 'franchise' : pas les saisons d'avant la franchise, origin = 'historical') ; des tables
  // brutes (séries comprises) donnent donc le même statut. Matchs AVEC L'ÉQUIPE seulement : limite connue, formules.md.
  function faStatusOf(S, pid, last, opts) {
    var p = S.P[pid] || {}, gk = p.position_group === 'G', gp = {};
    ((gk ? S.goalie_season_stats : S.skater_season_stats) || []).forEach(function (r) {
      if (r.player_id !== pid || r.season == null) return;
      if (r.game_type && r.game_type !== 'RS' && r.game_type !== 'regular') return;
      if (r.origin && r.origin !== 'franchise') return;
      gp[r.season] = (gp[r.season] || 0) + (+r.gp || 0);
    });
    return faStatus({ birth: p.birth_date, grp: gk ? 'G' : p.position_group, last: last, gp: gp }, opts);
  }

  // ---------- Contrats qui se terminent à la fin de la saison s0 : SEULE définition (2026-12-12, point 7 ; formules.md, « Contrats qui se terminent ») ----------
  // Lue par offseason (panneau « Saison morte » d'Effectif › Contrats) et nextSeason (Analyse › Contrats › Saison suivante).
  // Joueurs avec l'équipe le 30 juin s0+1, DERNIER jour de la saison de contrat, ce jour compris (atExpiry : un joueur libéré à l'échéance, séjour
  // terminé le 30 juin par Release, est encore là ; échangé ce jour-là : non ; un joueur parti avant le 30 juin, échangé ou libéré, n'y est pas), dont le contrat compté pour s0
  // (v_contract_year_level, le plus récent : contractIndex) finit en s0 (contractEnd : glissement d'un contrat d'entrée compris). Hors droits de
  // signature (pas de contrat). Les joueurs déjà prolongés (contrat signé qui commence en s0+1) en font partie.
  // Niveau : celui du 30 juin (levelMap) ; âge : au 1er juillet s0+1 (seul calcul de cet âge) ; statut : faStatusOf (âge au 30 juin s0+1).
  // Ordre : LNH, LAH, LCH, salaire annuel décroissant, nom (expiringOrder). Retour : [{ pid, name, first, last, pos, grp, level, aav, age, status, group, why }].
  // avec l'équipe le 30 juin d : présent (activeAt) ou libéré à l'échéance ce jour-là (départ le 30 juin, motif Release) ; un joueur ÉCHANGÉ le 30 juin
  // n'y est plus (convention d'activeAt : un joueur cédé quitte la vue le jour de son départ ; stats-validator, 2026-12-12)
  function atExpiry(S, pid, d) { return activeAt(S, pid, d) || (index(S).st[pid] || []).some(function (s) { return s.departed_on === d && s.departed_via === 'Release' && (!s.acquired_on || s.acquired_on <= d); }); }
  function expiringContracts(S, s0, opts) {
    opts = opts || {};
    var d = iso(s0 + 1, 6, 30), CI = opts.CI || contractIndex(S), RI = opts.RI || ratingsIndex(S), lv = levelMap(S, d, { CI: CI }), out = [];
    Object.keys(CI.bySeason).forEach(function (k) {
      var pid = +k.split('|')[0], e = CI.bySeason[k]; if (+k.split('|')[1] !== s0 || contractEnd(e.c) !== s0 || !atExpiry(S, pid, d)) return;
      var r = row(S, CI, RI, pid, d, s0, lv[pid] || null, e), st = faStatusOf(S, pid, s0, opts);
      out.push({ pid: pid, name: r.name, first: r.first, last: r.last, pos: r.pos, grp: r.grp, level: r.level, aav: e.c.aav == null ? null : +e.c.aav,
        age: stats().ageOn((S.P[pid] || {}).birth_date, iso(s0 + 1, 7, 1)), status: st.status, group: st.group, why: st.why });
    });
    return out.sort(expiringOrder('aav'));
  }
  // ordre des contrats qui se terminent : LNH, LAH, LCH, montant (clé k) décroissant, nom de famille, id
  function expiringOrder(k) {
    var LO = { NHL: 0, AHL: 1, CHL: 2 }, lo = function (x) { return LO[x.level] == null ? 3 : LO[x.level]; };
    return function (x, y) { return lo(x) - lo(y) || (y[k] || 0) - (x[k] || 0) || String(x.last || x.name || '').localeCompare(String(y.last || y.name || '')) || x.pid - y.pid; };
  }
  // Effectif › Contrats, panneau « Saison morte » (série du 2026-12-12, point 3) : les contrats qui se terminent (expiringContracts), tels quels
  function offseason(S, s0, opts) { return expiringContracts(S, s0, opts); }

  // ---------- Analyse › Contrats : saison suivante (dette 22, variante 2 de docs/maquettes/dettes_26_22.html, approuvée par Gabriel le 2026-12-09) ----------
  // Pont de la masse LNH de la saison S0 (saison de la date de référence, C.s0) à S0+1, à partir d'une grille contractGrid qui contient S0 et S0+1.
  // Masse d'une saison = Σ payImpact des cases + cap mort (C.dead), exactement comme le Bilan. Décomposition, joueur par joueur (case S0 = a, case S0+1 = b) :
  //   expiring : a sans b, joueur de expiringContracts (contrat qui finit en S0, avec l'équipe le 30 juin S0+1), sans contrat signé pour S0+1 → − impact(a)
  //   left     : a sans b, autre cas : contrat qui continue après S0, ou joueur parti entre la date de référence et le 30 juin S0+1  → − impact(a)
  //   up       : a et b, niveau hors LNH en S0, LNH en S0+1 (projection)                                  → impact(b) − impact(a)
  //   down     : a et b, LNH en S0, hors LNH en S0+1                                                      → impact(b) − impact(a)
  //   change   : a et b, autre écart (montant d'un nouveau contrat déjà signé, exemption LAH)             → impact(b) − impact(a)
  //   new      : b sans a (contrat déjà signé qui commence en S0+1)                                      → + impact(b)
  //   dead     : cap mort(S0+1) − cap mort(S0)
  //   plan     : montants prévus (opts.plan, { pid: dollars }) des joueurs dont le contrat se termine ; comptés en entier dans la masse LNH
  // start + Σ étapes = engaged + plan = end (au dollar près). Plafond et plancher : ceux de S0+1 (capRow : dernière saison saisie reconduite, Gabriel, 2026-12-09).
  // Âge (1er juillet S0+1) et statut à l'échéance deviné (faStatusOf ; opts.ufaAge : seuil d'âge du groupe 3 seulement) : ceux de expiringContracts.
  // Retour : null si la grille ne contient pas S0 et S0+1 ; sinon { season, next, start, engaged, plan, nPlan, end, cap, floor, capFrom, space, vsFloor, steps, expiring }.
  function nextSeason(S, C, opts) {
    opts = opts || {}; var el = opts.el === 'cap' ? 'cap' : 'aav', plan = opts.plan || {};
    var i = C.seasons.indexOf(C.s0); if (i < 0 || i + 1 >= C.seasons.length) return null;
    var s0 = C.seasons[i], s1 = s0 + 1, c0 = C.caps[i], c1 = C.caps[i + 1];
    var ex0 = c0 && c0.ahl_exemption != null ? +c0.ahl_exemption : 0, ex1 = c1 && c1.ahl_exemption != null ? +c1.ahl_exemption : 0;
    var pay0 = C.dead[i] || 0, pay1 = C.dead[i + 1] || 0, exp = [], B = { left: [0, 0], up: [0, 0], down: [0, 0], change: [0, 0], 'new': [0, 0] };
    var XP = {}; expiringContracts(S, s0, opts).forEach(function (x) { XP[x.pid] = x; });
    C.grid.forEach(function (g) {
      var a = g.years[i], b = g.years[i + 1], ia = payImpact(a, el, ex0), ib = payImpact(b, el, ex1);
      pay0 += ia; pay1 += ib;
      // a sans b : contrat qui se termine (joueur de expiringContracts, seule définition) ; sinon départ (stats-validator, 2026-12-09) : contrat qui
      // continue après S0, ou joueur parti (transaction, libération) entre la date de référence et le 30 juin S0+1 → − impact(a) dans « partis »
      if (a && !b) {
        var x = XP[g.pid]; if (!x) { B.left[0] -= ia; B.left[1]++; return; }
        var pv = +plan[g.pid];
        exp.push({ pid: g.pid, name: g.name, first: g.first, last: g.last, pos: g.pos, level: a.level, ctype: a.ctype, amount: (el === 'cap' ? a.cap_hit : a.aav), aav: a.aav,
          impact: ia, age: x.age, status: x.status, group: x.group, plan: pv > 0 ? Math.round(pv) : null });
        return;
      }
      var k = !a && b ? 'new' : !a || !b ? null : a.level !== 'NHL' && b.level === 'NHL' ? 'up' : a.level === 'NHL' && b.level !== 'NHL' ? 'down' : ib !== ia ? 'change' : null;
      if (k) { B[k][0] += ib - ia; B[k][1]++; }
    });
    exp.sort(expiringOrder('amount'));
    var planned = exp.filter(function (e) { return e.plan; }), pTot = planned.reduce(function (s, e) { return s + e.plan; }, 0), dDead = (C.dead[i + 1] || 0) - (C.dead[i] || 0);
    var steps = [{ k: 'start', v: pay0 }, { k: 'expiring', v: -exp.reduce(function (s, e) { return s + e.impact; }, 0), n: exp.length }, ];
    if (B.left[1]) steps.push({ k: 'left', v: B.left[0], n: B.left[1] });
    steps.push({ k: 'up', v: B.up[0], n: B.up[1] });
    if (B.down[1]) steps.push({ k: 'down', v: B.down[0], n: B.down[1] });
    if (B.change[1]) steps.push({ k: 'change', v: B.change[0], n: B.change[1] });
    steps.push({ k: 'new', v: B['new'][0], n: B['new'][1] });
    if (dDead) steps.push({ k: 'dead', v: dDead });
    if (planned.length) steps.push({ k: 'plan', v: pTot, n: planned.length });
    var end = pay1 + pTot; steps.push({ k: 'end', v: end });
    var cap = c1 ? c1.cap : null, floor = c1 ? c1.floor : null;
    return { season: s0, next: s1, start: pay0, engaged: pay1, plan: pTot, nPlan: planned.length, end: end, cap: cap, floor: floor, capFrom: c1 ? c1.from : null,
      space: cap == null ? null : cap - end, vsFloor: floor == null ? null : end - floor, steps: steps, expiring: exp };
  }

  var api = { draftDay: draftDay, signed: signed, isZeroTxt: isZeroTxt, CONTRACT_MAX: CONTRACT_MAX, seasonOf: seasonOf, scope: scope, defaultDate: defaultDate,
              payImpact: payImpact, nextSeason: nextSeason, faStatus: faStatus, faStatusOf: faStatusOf, offseason: offseason, expiringContracts: expiringContracts, FA_RULE: FA_RULE,
              ratingsIndex: ratingsIndex, contractIndex: contractIndex, rightsYears: rightsYears,
              autoMode: autoMode, levelsAt: levelsAt, projection: projection, projectionChain: projectionChain, summary: summary, opening: opening, ratingParams: ratingParams,
              contractEnd: contractEnd, tradeSeason: tradeSeason, retainedFor: retainedFor, buyoutOf: buyoutOf, buyoutFor: buyoutFor, openingFor: openingFor, deadFor: deadFor, contractGrid: contractGrid, seasonLevels: seasonLevels, seasonBounds: seasonBounds, levelMap: levelMap, expand: expand, referenceDate: referenceDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTROSTER = api;
})(typeof window !== 'undefined' ? window : this);

;/* Importation d'un calendrier depuis un fichier CSV ou Excel (.xlsx) : lecture des fichiers, reconnaissance des colonnes, des dates et des équipes.
   Sans dépendance : le .xlsx est lu avec DecompressionStream (navigateurs récents et Node 18+). */
(function (root) {
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // ---------- CSV ----------
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, '');
    var first = text.split(/\r?\n/)[0] || '', delim = [';', '\t', ','].map(function (d) { return [d, first.split(d).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var rows = [], row = [], cur = '', q = false, i = 0;
    for (; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  // ---------- XLSX (zip + XML, lecture seule) ----------
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  async function inflateRaw(bytes) { var ds = new DecompressionStream('deflate-raw'), out = new Blob([bytes]).stream().pipeThrough(ds); return new Uint8Array(await new Response(out).arrayBuffer()); }
  async function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Fichier Excel illisible (archive introuvable)');
    var n = u16(b, eocd + 10), p = u32(b, eocd + 16), files = {}, dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (u32(b, p) !== 0x02014b50) break;
      var method = u16(b, p + 10), csize = u32(b, p + 20), nlen = u16(b, p + 28), xlen = u16(b, p + 30), clen = u16(b, p + 32), off = u32(b, p + 42), name = dec.decode(b.subarray(p + 46, p + 46 + nlen));
      files[name] = { method: method, csize: csize, off: off }; p += 46 + nlen + xlen + clen;
    }
    return { files: files, bytes: b, read: async function (name) {
      var f = files[name]; if (!f) return null; var o = f.off, ln = u16(b, o + 26), lx = u16(b, o + 28), start = o + 30 + ln + lx, data = b.subarray(start, start + f.csize);
      return dec.decode(f.method === 0 ? data : await inflateRaw(data)); } };
  }
  function xmlText(s) { return String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(+d); }).replace(/&amp;/g, '&'); }
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref), n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  async function readXlsx(buf) {
    var z = await unzip(buf), shared = [], sst = await z.read('xl/sharedStrings.xml');
    if (sst) (sst.match(/<si\b[\s\S]*?<\/si>/g) || []).forEach(function (si) { shared.push(xmlText((si.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).join(''))); });
    var sheetPath = 'xl/worksheets/sheet1.xml', wb = await z.read('xl/workbook.xml'), rels = await z.read('xl/_rels/workbook.xml.rels');
    if (wb && rels) { var sh = /<sheet\b[^>]*r:id="([^"]+)"/.exec(wb); if (sh) { var rel = new RegExp('<Relationship\\b[^>]*Id="' + sh[1] + '"[^>]*>').exec(rels) || new RegExp('<Relationship\\b[^>]*Target="[^"]*"[^>]*Id="' + sh[1] + '"[^>]*>').exec(rels); var tg = rel && /Target="([^"]+)"/.exec(rel[0]); if (tg) sheetPath = 'xl/' + tg[1].replace(/^\/?(xl\/)?/, ''); } }
    var xml = await z.read(sheetPath); if (!xml) throw new Error('Feuille de calcul introuvable');
    var rows = [];
    (xml.match(/<row\b[\s\S]*?<\/row>/g) || []).forEach(function (rx) {
      var rn = +((/<row\b[^>]*\br="(\d+)"/.exec(rx) || [])[1] || rows.length + 1) - 1, r = rows[rn] = rows[rn] || [];
      (rx.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(function (cx) {
        var ref = (/\br="([A-Z]+\d+)"/.exec(cx) || [])[1]; if (!ref) return; var t = (/\bt="([^"]+)"/.exec(cx) || [])[1], v = (/<v>([\s\S]*?)<\/v>/.exec(cx) || [])[1], val = '';
        if (t === 's') val = shared[+v] || ''; else if (t === 'inlineStr') val = xmlText((/<is>([\s\S]*?)<\/is>/.exec(cx) || [])[1] || ''); else if (t === 'str' || t === 'e') val = xmlText(v || ''); else if (v !== undefined && v !== '') val = isNaN(v) ? xmlText(v) : +v;
        r[colIndex(ref)] = val;
      });
    });
    return rows.map(function (r) { r = r || []; for (var i = 0; i < r.length; i++) if (r[i] === undefined) r[i] = ''; return r; });
  }

  // ---------- dates ----------
  var MONTHS = { janv: 1, janvier: 1, jan: 1, january: 1, fev: 2, fevr: 2, fevrier: 2, feb: 2, february: 2, mars: 3, mar: 3, march: 3, avr: 4, avril: 4, apr: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juil: 7, juillet: 7, jul: 7, july: 7, aout: 8, aug: 8, august: 8, sept: 9, sep: 9, septembre: 9, september: 9, oct: 10, octobre: 10, october: 10, nov: 11, novembre: 11, november: 11, dec: 12, decembre: 12, december: 12 };
  function iso(y, m, d) { var dt = new Date(Date.UTC(y, m - 1, d)); if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  // v : texte ou nombre (numéro de série Excel) ; o.order : 'dmy' ou 'mdy' pour les dates ambiguës ; o.season : année de début de la saison (pour une date sans année)
  function parseDate(v, o) {
    o = o || {}; if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') { if (v > 20000 && v < 90000) { var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); } return null; }
    var s = String(v).trim(), m;
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))) return iso(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(s))) { var a = +m[1], b = +m[2], dmy = a > 12 ? true : b > 12 ? false : (o.order || 'dmy') === 'dmy'; return dmy ? iso(+m[3], b, a) : iso(+m[3], a, b); }
    var t = norm(s).split(' '), day = null, mon = null, yr = null;
    t.forEach(function (w) { if (MONTHS[w] && mon === null) mon = MONTHS[w]; else if (/^\d{4}$/.test(w)) yr = +w; else if (/^\d{1,2}$/.test(w) && day === null) day = +w; });
    if (day !== null && mon !== null) { if (yr === null && o.season) yr = mon >= 8 ? o.season : o.season + 1; if (yr !== null) return iso(yr, mon, day); }
    return null;
  }

  // ---------- équipes ----------
  function buildTeamIndex(teams) {
    var idx = {}, dup = {};
    function add(k, code) { if (!k) return; if (idx[k] && idx[k] !== code) dup[k] = 1; else idx[k] = code; }
    teams.forEach(function (t) {
      add(norm(t.code), t.code);
      [t.en, t.fr].forEach(function (nm) { if (!nm) return; var n = norm(nm), w = n.split(' '); add(n, t.code); for (var k = 1; k <= Math.min(2, w.length - 1); k++) { add(w.slice(-k).join(' '), t.code); add(w.slice(0, k).join(' '), t.code); } });
    });
    Object.keys(dup).forEach(function (k) { delete idx[k]; });
    return idx;
  }
  function matchTeam(v, idx) {
    if (v === null || v === undefined) return null; var s = String(v).replace(/\(.*?\)/g, ' ').replace(/^\s*(@|vs\.?|v\.?|at|contre|à|chez)\s+/i, ' '), n = norm(s).replace(/^(vs|at|contre|a|chez) /, '');
    return n && idx[n] ? idx[n] : null;
  }

  // ---------- lieu du match (domicile / à l'étranger, 2026-12-18) ----------
  // 'H' (domicile : Domicile, Home, D, H, V, VS), 'A' (à l'étranger : Étranger, Extérieur, Away, E, A, @), '' (vide = inconnu), null (illisible)
  function parseVenue(v) {
    var s = String(v == null ? '' : v).trim(); if (s === '') return ''; if (s === '@') return 'A';
    var n = norm(s);
    if (/^(d|h|v|vs|domicile|a domicile|home|maison)$/.test(n)) return 'H';
    if (/^(e|a|at|etranger|a l etranger|exterieur|a l exterieur|away|visiteur)$/.test(n)) return 'A';
    return null;
  }

  // ---------- calendrier : colonnes, lignes, problèmes ----------
  function mapSchedule(matrix, o) {
    o = o || {}; var rows = matrix.filter(function (r) { return r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); }), idx = buildTeamIndex(o.teams || []);
    var hdr = -1, dc = -1, pc = -1, gc = -1, vc = -1, fc = -1, ac = -1, tc = -1, qc = -1;
    for (var i = 0; i < Math.min(rows.length, 6); i++) {
      var h = rows[i].map(norm), d = h.findIndex(function (x) { return /^(date|jour|date du match|game date)$/.test(x); }), p = h.findIndex(function (x) { return /^(adversaire|opponent|opp|equipe|team|equipe adverse|rival|visiteur|opposing team)$/.test(x); });
      if (d >= 0 && p >= 0) { hdr = i; dc = d; pc = p; gc = h.findIndex(function (x) { return /^(match|game|no|n|numero|game no|game number|numero du match|)$/.test(x) && x !== '' ; }); vc = h.findIndex(function (x) { return /^(lieu|venue|home away|h a|domicile etranger|domicile exterieur|dom ext|d e)$/.test(x); });
        // résultat (2026-12-18) : BP, BC et Type facultatifs, seulement avec un en-tête
        fc = h.findIndex(function (x) { return /^(bp|gf|buts pour|goals for)$/.test(x); }); ac = h.findIndex(function (x) { return /^(bc|ga|buts contre|goals against)$/.test(x); }); tc = h.findIndex(function (x) { return /^(type|fin|fin du match|result type|decision)$/.test(x); });
        // qualification pour les séries (163, 2026-12-20) : facultative, seulement avec un en-tête
        qc = h.findIndex(function (x) { return /^(qualification|qualif|qualification pour les series|qualification pour les series p ou q|clinch|clinch status|playoff clinch|playoff clinch p or c)$/.test(x); }); break; }
    }
    var data = rows.slice(hdr + 1);
    if (hdr < 0) {   // sans en-tête : on cherche la colonne des dates et celle des équipes d'après le contenu
      var ncol = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat([0])), best = { d: -1, ds: 0, p: -1, ps: 0 };
      for (var c = 0; c < ncol; c++) {
        var ds = 0, ps = 0; data.slice(0, 40).forEach(function (r) { if (parseDate(r[c], o)) ds++; if (matchTeam(r[c], idx)) ps++; });
        if (ds > best.ds) { best.d = c; best.ds = ds; } if (ps > best.ps) { best.p = c; best.ps = ps; }
      }
      dc = best.d; pc = best.p;
      if (dc >= 0 && pc >= 0) for (var c3 = 0; c3 < ncol && vc < 0; c3++) { if (c3 === dc || c3 === pc) continue; var vs = data.slice(0, 40).map(function (r) { return r[c3]; }).filter(function (x) { return String(x == null ? '' : x).trim() !== ''; }); if (vs.length && vs.every(function (x) { return parseVenue(x); })) vc = c3; }
      if (dc >= 0 && pc >= 0) { for (var c2 = 0; c2 < ncol; c2++) if (c2 !== dc && c2 !== pc && c2 !== vc && data.slice(0, 40).every(function (r) { return r[c2] === '' || r[c2] === undefined || /^\d{1,3}$/.test(String(r[c2]).trim()); }) && data.some(function (r) { return String(r[c2]).trim() !== ''; })) { gc = c2; break; } }
    }
    if (dc < 0 || pc < 0) return { ok: false, rows: [], reason: 'columns' };
    var out = [], seen = {}, prev = null, qClinched = false;
    data.forEach(function (r, k) {
      var rawD = r[dc], rawO = r[pc], rawV = vc >= 0 ? r[vc] : '', home = vc >= 0 ? parseVenue(rawV) : '', date = parseDate(rawD, o), opp = matchTeam(rawO, idx), n = gc >= 0 && /^\d{1,3}$/.test(String(r[gc]).trim()) ? +r[gc] : k + 1, issues = [];
      if (rawD === '' && rawO === '') return;
      if (!date) issues.push('date'); else if (o.window && (date < o.window[0] || date > o.window[1])) issues.push('range'); if (!opp) issues.push('opp'); if (opp && o.myCode && opp === o.myCode) issues.push('self'); if (home === null) issues.push('venue');
      if (seen[n]) issues.push('dup'); seen[n] = 1; if (date && prev && date < prev) issues.push('order'); if (date) prev = date;
      var x = { n: n, date: date, opp: opp, home: home || '', rawDate: rawD, rawOpp: rawO, rawVenue: rawV, issues: issues, gf: '', ga: '', gt: '' };
      if (!o.noResults && (fc >= 0 || ac >= 0)) {   // score illisible, à moitié, égal, ou type illisible : signalé, le match est importé sans score (ou sans type)
        var sc = function (j) { var v = j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : ''; return v === '' ? '' : /^\d{1,2}$/.test(v) ? v : null; }, f = sc(fc), g = sc(ac), ty = tc >= 0 ? parseResultType(r[tc]) : '';
        x.rawScore = [r[fc], r[ac], tc >= 0 ? r[tc] : ''];
        if (f === null || g === null) issues.push('score');
        else if ((f === '') !== (g === '')) issues.push('half');
        else if (f !== '' && +f === +g) issues.push('tie');
        else if (f !== '') {
          x.gf = +f; x.ga = +g;
          if (ty === null) issues.push('gt'); else if ((ty === 'OT' || ty === 'SO') && Math.abs(f - g) !== 1) issues.push('gap'); else x.gt = ty;
          if (!x.gt && Math.abs(f - g) === 1 && issues.indexOf('gap') < 0 && issues.indexOf('gt') < 0) issues.push('gt_missing');   // la grille demandera le type
        }
      }
      if (!o.noResults && qc >= 0) {   // illisible, sans résultat, ou deuxième « Qualifiée » : signalé, le match est importé sans qualification
        var qv = parseClinch(r[qc]), played = x.gf !== '' && x.ga !== '' && (x.gt || Math.abs(x.gf - x.ga) >= 2);
        x.rawQual = r[qc]; x.qual = '';
        if (qv === null || (qv && !played) || (qv === 'CLINCHED' && qClinched)) issues.push('qual');
        else { x.qual = qv; if (qv === 'CLINCHED') qClinched = true; }
      }
      out.push(x);
    });
    var expected = o.games || out.length, bad = out.filter(function (x) { return x.issues.length; }).length;
    // o.noResults (onglet Calendrier, 2026-12-20) : colonnes de résultat reconnues mais ignorées (ignored : gf, ga, type, qual présentes dans le fichier)
    var ign = o.noResults ? [['gf', fc], ['ga', ac], ['type', tc], ['qual', qc]].filter(function (p) { return p[1] >= 0; }).map(function (p) { return p[0]; }) : [];
    return { ok: true, rows: out, expected: expected, count: out.length, bad: bad, headerRow: hdr >= 0, columns: { date: dc, opp: pc, game: gc, venue: vc, gf: fc, ga: ac, type: tc, qual: qc }, scores: !o.noResults && (fc >= 0 || ac >= 0), quals: !o.noResults && qc >= 0, ignored: ign };
  }

  // ---------- résultats des matchs (Statistiques › Résultats des matchs, 2026-12-20) ----------
  // Fichier Date;Adversaire;Lieu;BP;BC;Type;Qualification (Adversaire, Lieu, Type et Qualification facultatifs) associé au calendrier enregistré par la date.
  // o.schedule : lignes du calendrier [{ game, date, opp, home ('H' / 'A' / '') }] ; o.teams, o.order (dmy / mdy) comme mapSchedule.
  // rows : [{ game, line, gf, ga, gt, qual }] associés ; refused : [{ line, date, why, cal, file }] (why : 'date' aucun match à cette date ou date illisible,
  // 'opp' adversaire différent, 'venue' lieu différent, 'score' score illisible, incomplet ou égal, 'gt' type illisible ou incohérent, 'qual' qualification
  // illisible ou deuxième « Qualifiée ») ; venueNote : lignes dont le lieu du fichier est connu alors que le calendrier n'en a pas (acceptées, lieu non écrit) ;
  // empty : lignes sans score (le match garde son résultat). Les colonnes du calendrier ne sont jamais écrites.
  function mapResults(matrix, o) {
    o = o || {}; var rows = matrix.filter(function (r) { return r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); }), idx = buildTeamIndex(o.teams || []);
    var hdr = -1, dc = -1, pc = -1, vc = -1, fc = -1, ac = -1, tc = -1, qc = -1;
    for (var i = 0; i < Math.min(rows.length, 6) && hdr < 0; i++) {
      var h = rows[i].map(norm), d = h.findIndex(function (x) { return /^(date|jour|date du match|game date)$/.test(x); });
      fc = h.findIndex(function (x) { return /^(bp|gf|buts pour|goals for)$/.test(x); }); ac = h.findIndex(function (x) { return /^(bc|ga|buts contre|goals against)$/.test(x); });
      if (d >= 0 && fc >= 0 && ac >= 0) {
        hdr = i; dc = d; pc = h.findIndex(function (x) { return /^(adversaire|opponent|opp|equipe|team|equipe adverse|rival|visiteur|opposing team)$/.test(x); });
        vc = h.findIndex(function (x) { return /^(lieu|venue|home away|h a|domicile etranger|domicile exterieur|dom ext|d e)$/.test(x); });
        tc = h.findIndex(function (x) { return /^(type|fin|fin du match|result type|decision)$/.test(x); });
        qc = h.findIndex(function (x) { return /^(qualification|qualif|qualification pour les series|qualification pour les series p ou q|clinch|clinch status|playoff clinch|playoff clinch p or c)$/.test(x); });
      }
    }
    if (hdr < 0) return { ok: false, rows: [], refused: [], reason: 'columns' };
    var byDate = {}; (o.schedule || []).forEach(function (g) { if (g.date && g.opp) byDate[g.date] = g; });
    var out = [], refused = [], venueNote = 0, empty = 0, seen = {}, clinched = false;
    rows.slice(hdr + 1).forEach(function (r, k) {
      var line = hdr + k + 2, rawD = r[dc], date = parseDate(rawD, o), g = date ? byDate[date] : null, cell = function (j) { return j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : ''; };
      var no = function (why, cal, file) { refused.push({ line: line, date: date || String(rawD == null ? '' : rawD), why: why, cal: cal == null ? '' : cal, file: file == null ? '' : file }); };
      var f = cell(fc), a = cell(ac);
      if (f === '' && a === '') { empty++; return; }
      if (!g || seen[g.game]) return no('date', '', String(rawD == null ? '' : rawD));
      if (pc >= 0 && cell(pc) !== '') { var op = matchTeam(r[pc], idx); if (op !== g.opp) return no('opp', g.opp, cell(pc)); }
      if (vc >= 0 && cell(vc) !== '') { var vn = parseVenue(r[vc]); if (!vn) return no('venue', g.home, cell(vc)); if (!g.home) venueNote++; else if (vn !== g.home) return no('venue', g.home, cell(vc)); }
      if (!/^\d{1,2}$/.test(f) || !/^\d{1,2}$/.test(a) || +f === +a) return no('score', '', f + '-' + a);
      var ty = tc >= 0 ? parseResultType(r[tc]) : ''; if (ty === null || ((ty === 'OT' || ty === 'SO') && Math.abs(f - a) !== 1)) return no('gt', '', cell(tc));
      var q = qc >= 0 ? parseClinch(r[qc]) : ''; if (q === null || (q === 'CLINCHED' && clinched)) return no('qual', '', cell(qc)); if (q === 'CLINCHED') clinched = true;
      seen[g.game] = 1; out.push({ game: g.game, line: line, gf: +f, ga: +a, gt: ty, qual: q });
    });
    return { ok: true, rows: out, refused: refused, venueNote: venueNote, empty: empty, count: out.length + refused.length, columns: { date: dc, opp: pc, venue: vc, gf: fc, ga: ac, type: tc, qual: qc } };
  }

  // ---------- type de fin de match (résultats du calendrier, 2026-12-18) ----------
  // 'REG' (Régulier, Rég., R, FINAL), 'OT' (Prolongation, Prol., P, PR, OT), 'SO' (Fusillade, Fus., F, FUS, SO), '' (vide), null (illisible)
  function parseResultType(v) {
    var n = norm(v); if (n === '') return '';
    if (/^(reg|r|regulier|reglementaire|temps reglementaire|regulation|final)$/.test(n)) return 'REG';
    if (/^(ot|p|pr|prol|prolongation|overtime|final ot)$/.test(n)) return 'OT';
    if (/^(so|f|fus|fusillade|tirs de barrage|shootout|final so)$/.test(n)) return 'SO';
    return null;
  }

  // ---------- qualification pour les séries d'un match du calendrier (migration 163, 2026-12-20) ----------
  // 'POSSIBLE' (Possible, P, avec possibilité, place à assurer), 'CLINCHED' (Qualifiée, Q, C, clinched), '' (vide), null (illisible)
  function parseClinch(v) {
    var n = norm(v); if (n === '') return '';
    if (/^(p|possible|possibilite|avec possibilite|place a assurer|clinching|chance)$/.test(n)) return 'POSSIBLE';
    if (/^(q|c|qualifiee|qualifie|clinched|clinch)$/.test(n)) return 'CLINCHED';
    return null;
  }

  // ---------- classement : un fichier par saison, une ligne par équipe dans l'ordre du classement (2026-12-18) ----------
  // Colonnes reconnues par leur titre : noms de l'export de l'outil (team_code, w, l, otl, gf, ga, home_w … oconf_otl) ou titres
  // courants (Équipe, V, D, DPR, BP, BC). Rang facultatif (overall_rank, Rang) : sinon l'ordre des lignes.
  var STD_ALIAS = { rank: /^(overall rank|rank|rang|rg|pos|position)$/, team: /^(team code|team|equipe|code|club)$/, w: /^(w|v|victoires|wins)$/, l: /^(l|d|defaites|losses)$/,
    otl: /^(otl|dpr|dp|defaites en prolongation|ot losses)$/, gf: /^(gf|bp|buts pour|goals for)$/, ga: /^(ga|bc|buts contre|goals against)$/,
    rw: /^(rw|vr|victoires en temps reglementaire|victoires en temps regulier|regulation wins)$/,   // VR (db/161)
    qno: /^(clinch game no|qualifiee au match n|qualifiee au match no|qualifiee au match|qualif n|clinched in game|clinched in game no|clinch no)$/ };   // n° du match de qualification (db/163)
  var STD_SPLIT = ['home', 'away', 'div', 'conf', 'oconf'], STD_RV = ['w', 'l', 'otl'];
  // fiche V-D-DPR dans une seule colonne (« 12-8-3 », format de la skill ft-resultats-video) : Domicile, Étranger, Division, Association, Autre association
  var STD_REC_ALIAS = { home: /^(domicile|dom|home)$/, away: /^(a l etranger|etranger|exterieur|away|road)$/, div: /^(division|div)$/,
    conf: /^(association|assoc|conference|conf)$/, oconf: /^(autre association|autre assoc|hors association|other conference|other conf)$/ };
  // matchs pour assurer une place en séries (db/163 ; VR et VPR séparés : db/164, Gabriel 2026-12-21) : fiche VR-VPR-D-DPR dans une colonne (« 1-0-2-1 »),
  // ou colonnes de l'export de l'outil qp_rw, qp_w (V = VR + VPR), qp_l, qp_otl. L'ancien format V-D-DPR (3 nombres) ne dit pas si les victoires sont
  // en temps réglementaire : fiche illisible, importée vide et signalée (qp)
  var STD_QP_ALIAS = /^(avec possibilite|place a assurer|matchs pour assurer une place|matchs pour assurer une place en series|playoff spot clinching games|clinching games|clinching)$/;
  function parseRecord(v) { var m = /^(\d{1,3})\s*[-\u2013\u2212]\s*(\d{1,3})\s*[-\u2013\u2212]\s*(\d{1,3})$/.exec(String(v == null ? '' : v).trim()); return m ? [+m[1], +m[2], +m[3]] : null; }
  // fiche de 4 nombres « VR-VPR-D-DPR » (db/164) ; null si illisible (3 nombres compris)
  function parseRecord4(v) { var m = /^(\d{1,3})\s*[-\u2013\u2212]\s*(\d{1,3})\s*[-\u2013\u2212]\s*(\d{1,3})\s*[-\u2013\u2212]\s*(\d{1,3})$/.exec(String(v == null ? '' : v).trim()); return m ? [+m[1], +m[2], +m[3], +m[4]] : null; }
  // Classement d'un fichier (Excel ou CSV) : une ligne par équipe ; V et D obligatoires ; DPR, BP, BC et fiches facultatives.
  // Problèmes d'une ligne : team (équipe non reconnue), league (hors de la ligue cette saison), dup, wl, goals, rec, gp (V + D + DPR ≠ matchs de la saison)
  function mapStandings(matrix, o) {
    o = o || {}; var rows = matrix.filter(function (r) { return r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); }), idx = buildTeamIndex(o.teams || []);
    var hdr = -1, col = {}, rc = {};
    for (var i = 0; i < Math.min(rows.length, 6) && hdr < 0; i++) {
      var h = rows[i].map(function (x) { return norm(x); }), c = {}, cr = {};
      Object.keys(STD_ALIAS).forEach(function (k) { var j = h.findIndex(function (x) { return STD_ALIAS[k].test(x); }); if (j >= 0) c[k] = j; });
      STD_SPLIT.forEach(function (s) { STD_RV.forEach(function (v) { var j = h.indexOf(s + ' ' + v); if (j >= 0) c[s + '_' + v] = j; }); });
      Object.keys(STD_REC_ALIAS).forEach(function (k) { var j = h.findIndex(function (x) { return STD_REC_ALIAS[k].test(x); }); if (j >= 0 && c[k + '_w'] == null) cr[k] = j; });
      ['rw', 'w', 'l', 'otl'].forEach(function (v) { var j = h.indexOf('qp ' + v); if (j >= 0) c['qp_' + v] = j; });
      var jq = h.findIndex(function (x) { return STD_QP_ALIAS.test(x); }); if (jq >= 0 && c.qp_w == null) cr.qp = jq;
      if (c.team != null && c.w != null && c.l != null) { hdr = i; col = c; rc = cr; }
    }
    if (hdr < 0) return { ok: false, rows: [], reason: 'columns' };
    var cell = function (r, j) { return String(r[j] == null ? '' : r[j]).trim(); };
    var num = function (r, k) { if (col[k] == null) return { v: null }; var s = cell(r, col[k]); if (s === '') return { v: null }; return /^\d{1,4}$/.test(s) ? { v: +s } : { v: null, bad: s }; };
    var details = Object.keys(col).filter(function (k) { return k === 'gf' || k === 'ga' || (/_(w|l|otl)$/.test(k) && !/^qp_/.test(k)); });   // VR et qualification à part (hasRw, hasQp, hasQno) : indépendants des autres détails
    Object.keys(rc).forEach(function (k) { if (k !== 'qp') STD_RV.forEach(function (v) { details.push(k + '_' + v); }); });
    var hasQp = rc.qp != null || col.qp_rw != null || col.qp_w != null || col.qp_l != null || col.qp_otl != null, hasQno = col.qno != null;
    var out = [], seen = {};
    rows.slice(hdr + 1).forEach(function (r, k) {
      var raw = r[col.team], team = matchTeam(raw, idx), x = { n: k + 1, team: team, rawTeam: raw, issues: [], raw: {} }, rk = num(r, 'rank');
      if (rk.v != null) x.n = rk.v;
      var add = function (p) { if (x.issues.indexOf(p) < 0) x.issues.push(p); };
      ['w', 'l', 'otl'].forEach(function (c) { var q = num(r, c); x[c] = q.v; if (q.bad != null) add('wl'); });
      ['gf', 'ga'].forEach(function (c) { var q = num(r, c); x[c] = q.v; if (q.bad != null) add('goals'); });
      if ((x.gf == null) !== (x.ga == null)) { x.gf = x.ga = null; add('goals'); }
      var qr = num(r, 'rw'); x.rw = qr.v; if (qr.bad != null || (x.rw != null && x.w != null && x.rw > x.w)) { x.rawRw = qr.bad != null ? qr.bad : x.rw; x.rw = null; add('rw'); }   // VR > V ou illisible : importé vide
      STD_SPLIT.forEach(function (s) {
        var vals;
        if (rc[s] != null) { var t = cell(r, rc[s]); vals = t === '' ? [null, null, null] : parseRecord(t); if (!vals) { vals = [null, null, null]; x.raw[s] = t; add('rec'); } }
        else { vals = STD_RV.map(function (v) { var q = num(r, s + '_' + v); if (q.bad != null) add('rec'); return q.v; }); }
        var nn = vals.filter(function (v) { return v == null; }).length;
        if (nn && nn < 3) { vals = [null, null, null]; add('rec'); }   // fiche partielle : importée vide
        STD_RV.forEach(function (v, j) { x[s + '_' + v] = vals[j]; });
      });
      // qualification (db/163, 164) : fiche illisible (3 nombres compris), partielle, VR > 1, VR > VR de la saison, VPR > V − VR de la saison, V, D ou DPR plus
      // grands que la fiche de la saison → importée vide (qp) ; n° illisible ou hors de 1 à V + D + DPR → vide (qno) ;
      // fiche de 0 match, de plus de matchs que le n°, ou VR = 1 sans n° → fiche vide (qp)
      // x.qp_rw, x.qp_otw, x.qp_l, x.qp_otl : colonnes de la grille (VPR saisi ; qp_w = VR + VPR calculé à l'envoi)
      var QK = ['rw', 'otw', 'l', 'otl'];
      if (hasQp) {
        var qv, qraw = null;
        if (rc.qp != null) { var tq = cell(r, rc.qp); qv = tq === '' ? [null, null, null, null] : parseRecord4(tq); if (!qv) { qv = [null, null, null, null]; qraw = tq; } }
        else {
          // export de l'outil : VPR = qp_w − qp_rw ; export d'avant 164 (sans qp_rw) : V = 0 → VR 0 et VPR 0 (déductible), sinon fiche partielle (signalée, importée vide)
          var qw = num(r, 'qp_w'), qr = num(r, 'qp_rw'), ql = num(r, 'qp_l'), qo = num(r, 'qp_otl');
          [qw, qr, ql, qo].forEach(function (q) { if (q.bad != null) qraw = q.bad; });
          var qrv = qr.v == null && qr.bad == null && qw.v === 0 ? 0 : qr.v;
          qv = [qrv, qw.v != null && qrv != null ? qw.v - qrv : null, ql.v, qo.v];
          if (qv[1] != null && qv[1] < 0) qraw = qrv + '-?-' + ql.v + '-' + qo.v;   // VR > V
        }
        var qn = qv.filter(function (v) { return v == null; }).length, otl0 = x.otl != null ? x.otl : x.w != null && x.l != null && o.games ? o.games - x.w - x.l : null;
        var qbad = qraw != null || (qn && qn < 4);
        if (!qbad && !qn) {
          var rwOk = x.rw != null && x.w != null && x.rw <= x.w;
          qbad = qv[0] > 1 || (rwOk && (qv[0] > x.rw || qv[1] > x.w - x.rw)) || (x.w != null && qv[0] + qv[1] > x.w) || (x.l != null && qv[2] > x.l) || (otl0 != null && qv[3] > otl0);
        }
        if (qbad) { x.raw.qp = qraw != null ? qraw : qv.map(function (v) { return v == null ? '' : v; }).join('-'); qv = [null, null, null, null]; add('qp'); }
        QK.forEach(function (v, j) { x['qp_' + v] = qv[j]; });
      }
      if (hasQno) {
        var qq = num(r, 'qno'), gp0 = x.w != null && x.l != null ? x.w + x.l + (x.otl != null ? x.otl : o.games ? o.games - x.w - x.l : 0) : o.games || null;
        x.clinch_game_no = qq.v; if (qq.bad != null || (qq.v != null && (qq.v < 1 || (gp0 != null && qq.v > gp0)))) { x.rawQno = qq.bad != null ? qq.bad : qq.v; x.clinch_game_no = null; add('qno'); }
      }
      if (hasQp && x.qp_rw != null) {
        var qs = x.qp_rw + x.qp_otw + x.qp_l + x.qp_otl, qno = hasQno ? x.clinch_game_no : null;
        if ((qno != null && (qs < 1 || qs > qno)) || (x.qp_rw === 1 && qno == null)) { x.raw.qp = QK.map(function (v) { return x['qp_' + v]; }).join('-'); QK.forEach(function (v) { x['qp_' + v] = null; }); add('qp'); }
      }
      if (!team) add('team'); else if (o.leagueOk && !o.leagueOk(team)) add('league');
      if (team && seen[team]) add('dup'); if (team) seen[team] = 1;
      if (x.w == null || x.l == null) add('wl');
      else if (o.games && (x.w + x.l + (x.otl || 0) > o.games || (x.otl != null && x.w + x.l + x.otl !== o.games))) add('gp');
      out.push(x);
    });
    out.sort(function (a, b) { return a.n - b.n; });
    return { ok: true, rows: out, expected: o.size || out.length, count: out.length, bad: out.filter(function (x) { return x.issues.length; }).length, details: details, hasRw: col.rw != null, hasOtl: col.otl != null, hasQp: hasQp, hasQno: hasQno,
      gpOff: out.filter(function (x) { return x.issues.indexOf('gp') >= 0; }).length };
  }

  var api = { norm: norm, parseCSV: parseCSV, readXlsx: readXlsx, parseDate: parseDate, buildTeamIndex: buildTeamIndex, matchTeam: matchTeam, parseVenue: parseVenue, mapSchedule: mapSchedule, mapResults: mapResults, parseResultType: parseResultType, mapStandings: mapStandings, parseRecord: parseRecord, parseRecord4: parseRecord4, parseClinch: parseClinch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTIMP = api;
})(typeof window !== 'undefined' ? window : this);

;/* Statistiques › Patineurs : importation d'un fichier relevé sur l'écran des statistiques du jeu (sans interface, testable avec Node).
   Règles de Gabriel (2026-12-21) :
   1. jamais d'écrasement : un joueur qui a déjà une valeur (enregistrée ou en attente) pour la saison est gardé tel quel ;
   2. un joueur qui n'est plus avec l'équipe à la fin de la saison (échange, LAH, junior) : à saisir à la main ;
   3. un joueur dont les matchs joués dépassent les matchs qu'il pouvait jouer avec l'équipe (calendrier à compter de son arrivée,
      moins les matchs manqués sur blessure et les matchs passés dans la LAH ou la LCH) : à saisir à la main (le jeu compte aussi
      ses matchs avec son ancienne équipe).
   Rien n'est écrit ici : mapSkaters renvoie les lignes à appliquer et la liste des joueurs à saisir à la main. */
(function (root) {
  var E = root.FTE || (typeof require !== 'undefined' ? require('./entry_core.js') : null);
  var IMP = root.FTIMP || (typeof require !== 'undefined' ? require('../season/import_tools.js') : null);
  var FR = root.FTROSTER || (typeof require !== 'undefined' ? require('../analysis/roster_core.js') : null);

  // en-têtes reconnus (abréviations du jeu en anglais, de l'outil en français et en anglais) → colonne de la saisie (E.SK)
  // « +/- », « % » et « / » sont réécrits avant la normalisation (IMP.norm retire la ponctuation)
  var ALIAS = {
    name: ['player', 'joueur', 'nom', 'name', 'skater', 'patineur'],
    pos: ['pos', 'position', 'poste'],
    gp: ['gp', 'pj', 'mj', 'matchs joues', 'games played'],
    g: ['g', 'b', 'buts', 'goals'],
    a: ['a', 'passes', 'assists'],
    pts: ['p', 'pts', 'points'],
    pm: ['pm', 'plus minus', 'differentiel'],
    pim: ['pim', 'pun', 'punitions', 'minutes de punition', 'penalty minutes'],
    s: ['s', 't', 'tirs', 'shots', 'sog'],
    shot_pct: ['s pct', 't pct', 'sh pct'],
    gwg: ['gwg', 'bg', 'buts gagnants', 'game winning goals'],
    ppg: ['ppg', 'ban', 'buts en avantage numerique', 'power play goals'],
    ppp: ['ppp', 'pan', 'points en avantage numerique', 'power play points'],
    shg: ['shg', 'bin', 'bdn', 'buts en desavantage numerique', 'short handed goals', 'shorthanded goals'],
    shp: ['shp', 'pin', 'pdn', 'points en desavantage numerique', 'short handed points', 'shorthanded points'],
    toi: ['min', 'toi', 'temps de glace', 'temps de glace total', 'time on ice'],
    toi_pg: ['toi g', 'tg m', 'tg pm', 'toi gp', 'temps de glace par match'],
    fow: ['fow', 'maf g', 'mg', 'mises en jeu gagnees', 'faceoffs won'],
    fot: ['fot', 'maf', 'mj totales', 'mises en jeu', 'faceoffs taken', 'faceoffs'],
    fo_pct: ['fo pct', 'maf pct', 'mg pct'],
    hits: ['hits', 'mee', 'mises en echec', 'hit'],
    bks: ['bks', 'blk', 'tb', 'tirs bloques', 'blocked shots', 'blocks'],
    gv: ['gv', 'rev', 'revirements', 'giveaways'],
    tk: ['tk', 'rec', 'recuperations', 'takeaways']
  };
  function hnorm(s) { return IMP.norm(String(s == null ? '' : s).replace(/\+\s*\/\s*-/g, ' pm ').replace(/%/g, ' pct ').replace(/\//g, ' ')); }
  function headerMap(row) {
    var h = row.map(hnorm), m = {};
    Object.keys(ALIAS).forEach(function (k) { var j = h.findIndex(function (x) { return ALIAS[k].indexOf(x) >= 0; }); if (j >= 0) m[k] = j; });
    return m;
  }
  var INT = ['gp', 'g', 'a', 'pm', 'pim', 's', 'gwg', 'ppg', 'ppp', 'shg', 'shp', 'fow', 'fot', 'hits', 'bks', 'gv', 'tk'];

  // ---------- correspondance des noms : « T. Toffoli » (écran du jeu) ou « Tyler Toffoli » ----------
  function nameKey(s) { return IMP.norm(s); }
  function matchPlayers(raw, players) {
    var n = nameKey(raw); if (!n) return [];
    var full = players.filter(function (p) { return nameKey(p.name) === n; });
    if (full.length) return full;
    var m = /^([a-z])(?:[a-z]*)\s+(.+)$/.exec(n); if (!m) return players.filter(function (p) { return nameKey(p.last || '') === n; });
    var ini = m[1], last = m[2];
    return players.filter(function (p) {
      var pl = nameKey(p.last || p.name.split(' ').slice(1).join(' ')), pf = nameKey(p.name).charAt(0);
      return pl === last && pf === ini;
    });
  }

  var FS = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);
  function seasonOfDay(d) { return FS.seasonOf(d); }   // saison d'une date (16 septembre au 15 septembre), seule définition

  // ---------- matchs que le joueur pouvait jouer avec l'équipe pendant la saison ----------
  // Pour chaque match du calendrier : avec l'équipe ce jour-là (séjour, jour d'arrivée et jour de départ compris), pas blessé
  // (matchs manqués : strictement après la blessure et strictement avant le retour, comme events_core.missedGames), et dans la LNH
  // (niveau de la règle unique, FTROSTER.levelMap, avant ou après les mouvements du jour : le doute profite au joueur). Le niveau ne
  // sert que si l'alignement d'ouverture de la saison est saisi et que le joueur a un contrat pour la saison (sinon, inconnu : ignoré).
  // Retour : { games, total, from, end: { with, nhl }, mid } (mid : arrivé après le premier match) ; games null si la saison n'a pas de calendrier.
  function availability(S, pid, season) {
    var dates = (S.schedule_game || []).filter(function (g) { return g.season === season && g.game_date; }).map(function (g) { return g.game_date; }).sort();
    var stints = (S.player_stint || []).filter(function (s) { return s.player_id === pid; });
    var inj = (S.roster_move || []).filter(function (m) { return m.player_id === pid && m.move === 'injury'; });
    var lineup = (S.role_assignment || []).some(function (r) { return r.season === season && r.player_id != null; });
    var CI = FR.contractIndex(S), hasC = !!CI.bySeason[pid + '|' + season], LV = availability.cache = availability.cache || { S: null, m: {} };
    if (LV.S !== S) { LV.S = S; LV.m = {}; }
    function lvl(d, before) { var k = d + (before ? 'b' : ''); if (!LV.m[k]) LV.m[k] = FR.levelMap(S, d, { CI: CI, before: before }); return LV.m[k][pid]; }
    function withTeam(d) { return stints.some(function (s) { return (!s.acquired_on || s.acquired_on <= d) && (!s.departed_on || d <= s.departed_on); }); }
    // blessure sans date de retour : limitée à la saison de la blessure (une blessure ouverte d'une saison passée ne retire rien)
    function injured(d) { return inj.some(function (m) { return m.moved_on < d && (m.injury_return_on ? d < m.injury_return_on : seasonOfDay(m.moved_on) === season); }); }
    function nhl(d) { if (!lineup || !hasC) return true; var a = lvl(d, false), b = lvl(d, true); return a === 'NHL' || b === 'NHL' || (a == null && b == null); }
    var B = FR.seasonBounds(S, season), last = B.last;
    // avec l'équipe au dernier match de la saison (un départ après la saison, libération du 30 juin ou échange au repêchage, ne compte pas)
    var end = { with: withTeam(last), nhl: nhl(last) };
    var mid = stints.some(function (s) { return s.acquired_on && s.acquired_on > B.first && s.acquired_on <= last; });
    if (!dates.length) return { games: null, total: 0, from: null, end: end, mid: mid };
    var n = 0, from = null;
    dates.forEach(function (d) { if (withTeam(d) && !injured(d) && nhl(d)) { n++; if (!from) from = d; } });
    return { games: n, total: dates.length, from: from, end: end, mid: mid };
  }

  // ---------- lecture du fichier ----------
  // o : { players: DATA.skaters, S: tables de la franchise (FTROSTER.scope), season, mode (0 saison régulière, 1 séries), hasData(pid) → bool }
  // Retour : { ok, rows: [{ pid, name, line, vals, note }], kept: [...], manual: [{ name, file (nom tel qu'écrit dans le fichier), line, why, p, pid }], count }
  //   why : 'unknown' (aucun joueur de ce nom), 'ambiguous' (plusieurs), 'gone' (plus avec l'équipe), 'gp_over' (p: [MJ, matchs possibles]),
  //         'no_schedule' (arrivé en cours de saison, calendrier absent), 'bad' (p: [colonne, valeur]), 'invalid' (p: [clé du message]), 'twice'
  function mapSkaters(matrix, o) {
    var rows = matrix.filter(function (r) { return r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); });
    var hdr = -1, H = null;
    for (var i = 0; i < Math.min(rows.length, 6) && hdr < 0; i++) { var m = headerMap(rows[i]); if (m.name !== undefined && m.gp !== undefined && m.g !== undefined) { hdr = i; H = m; } }
    if (hdr < 0) return { ok: false, rows: [], kept: [], manual: [], reason: 'columns' };
    var out = [], kept = [], manual = [], seen = {}, season = o.season, po = o.mode === 1;
    rows.slice(hdr + 1).forEach(function (r, k) {
      var line = hdr + k + 2, cell = function (c) { return H[c] === undefined ? '' : String(r[H[c]] == null ? '' : r[H[c]]).trim(); }, name = cell('name'), raw = name;
      if (!name) return;
      function no(why, p, pid) { manual.push({ name: name, file: raw, line: line, why: why, p: p || [], pid: pid == null ? null : pid }); }
      var cand = matchPlayers(name, o.players || []);
      if (cand.length > 1 && o.S) { var act = cand.filter(function (p) { return (o.S.player_stint || []).some(function (s) { return s.player_id === p.id; }); }); if (act.length) cand = act; }
      if (!cand.length) return no('unknown');
      if (cand.length > 1) return no('ambiguous', [cand.length]);
      var p = cand[0]; name = p.name;
      if (seen[p.id]) return no('twice', [seen[p.id]], p.id);
      seen[p.id] = line;
      // jamais d'écrasement : la règle passe avant les autres (le joueur est déjà saisi, il n'y a rien à faire)
      if (o.hasData && o.hasData(p.id)) { kept.push({ pid: p.id, name: name, line: line }); return; }
      var v = {}, bad = null;
      INT.forEach(function (c) { if (bad) return; var x = cell(c); if (x === '') { v[c] = null; return; } x = x.replace(/^\u2212/, '-'); if (!/^-?\d+$/.test(x) || (c !== 'pm' && x.charAt(0) === '-')) bad = [c, x]; else v[c] = +x; });
      if (!bad) {
        var tm = cell('toi'), tp = cell('toi_pg');
        if (tm !== '') { var tv = +tm.replace(',', '.'); if (isNaN(tv) || tv < 0) bad = ['toi', tm]; else v.toi = Math.round(tv * 10) / 10; }
        else if (tp !== '') { var mm = /^(\d{1,2}):([0-5]\d)$/.exec(tp); if (!mm || !v.gp) bad = ['toi', tp]; else v.toi = Math.round((+mm[1] + mm[2] / 60) * v.gp * 10) / 10; }
        else v.toi = null;
      }
      if (bad) return no('bad', bad, p.id);
      if (!v.gp) return no('bad', ['gp', cell('gp')], p.id);
      var errs = E.validateSkater(v, po).filter(function (a) { return a.level === 'err'; });
      if (errs.length) return no('invalid', [errs[0].k], p.id);
      var note = null;
      if (!po && o.S) {
        var av = availability(o.S, p.id, season);
        if (!av.end.with || !av.end.nhl) return no('gone', [], p.id);
        if (av.games == null) { if (av.mid) return no('no_schedule', [], p.id); }
        else {
          // plafond des matchs : seulement pour un joueur arrivé en cours de saison (règle de Gabriel ; pour un joueur présent dès le premier
          // match, aucun match avec une autre équipe n'est possible, et les dates de blessure ou de LAH incomplètes refuseraient à tort)
          if (av.mid && v.gp > av.games) return no('gp_over', [v.gp, av.games], p.id);
          if (av.games < av.total) note = { k: 'part', p: [av.games, av.total] };   // arrivé en cours de saison, blessé ou passé par la LAH : à vérifier
        }
      }
      var vals = {}; Object.keys(v).forEach(function (c) { if (v[c] !== null && v[c] !== undefined) vals[c] = v[c]; });
      out.push({ pid: p.id, name: name, line: line, vals: vals, note: note });
    });
    return { ok: true, rows: out, kept: kept, manual: manual, count: out.length + kept.length + manual.length, columns: H };
  }

  var api = { mapSkaters: mapSkaters, availability: availability, matchPlayers: matchPlayers, headerMap: headerMap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTSKIMP = api;
})(typeof window !== 'undefined' ? window : this);

;/* Début de saison et saison morte : modèles de lignes et règles de validation (sans interface, testable avec Node). */
(function (root) {
  var FSTAT = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);   // isDate
  var FP = root.FTPOS || (typeof require !== 'undefined' ? require('../connect/ft_pos.js') : null);   // postes, groupes et types de joueur
  var SLOTS = ['CAPTAIN', 'A1', 'A2', 'A3', 'L1_LW', 'L1_C', 'L1_RW', 'L2_LW', 'L2_C', 'L2_RW', 'L3_LW', 'L3_C', 'L3_RW', 'L4_LW', 'L4_C', 'L4_RW', 'P1_LD', 'P1_RD', 'P2_LD', 'P2_RD', 'P3_LD', 'P3_RD', 'G_STARTER', 'G_BACKUP', 'X1', 'X2', 'X3'];
  var ALLSTAR = []; [1, 2].forEach(function (l) { ['F', 'F', 'F', 'D', 'D', 'G'].forEach(function (p) { ALLSTAR.push([l, p]); }); });
  function A(c, level, k, p) { return { c: c, level: level, k: k, p: p || [] }; }
  // ≠ FTSTATS.num : une chaîne de blancs donne 0 dans les saisies du mode franchise ; vide dans l'historique (hist_ui parse) — décision de Gabriel du 2026-12-08
  function num(v) { return v === null || v === undefined || v === '' || isNaN(v) ? null : +v; }
  var isDate = FSTAT.isDate;
  function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
  var KEY = /^[FDG] - .+/;

  // ---- alignement ----
  function slotGroup(slot) { return slot.charAt(0) === 'L' ? 'F' : slot.charAt(0) === 'P' ? 'D' : slot.indexOf('G_') === 0 ? 'G' : (slot === 'CAPTAIN' || slot.charAt(0) === 'A') ? 'S' : 'X'; }
  function slotMeta(slot) {
    var m;
    if (slot === 'CAPTAIN' || /^A\d$/.test(slot)) return { id: 'lead', kind: 'lead', list: 'S' };
    if ((m = /^L(\d)_/.exec(slot))) return { id: 'L' + m[1], kind: 'fwd', list: 'F' };
    if ((m = /^P(\d)_/.exec(slot))) return { id: 'P' + m[1], kind: 'def', list: 'D' };
    if (slot.indexOf('G_') === 0) return { id: 'G', kind: 'gk', list: 'G' };
    return { id: 'X', kind: 'ext', list: 'X' };
  }
  var LEADERS = ['CAPTAIN', 'A1', 'A2', 'A3'], MAX_LEADERS = 3;
  // vrai si un joueur du groupe pos (F, D, G) peut occuper l'emplacement : même groupe pour un trio, une paire ou un gardien ;
  // tout sauf un gardien pour le capitaine et les adjoints ; tous pour les réservistes
  function posFits(slot, pos) { var g = slotGroup(slot); return g === 'F' || g === 'D' || g === 'G' ? pos === g : g === 'S' ? pos !== 'G' : true; }
  function validateRoles(rows, ctx) {
    var used = {}, lead = {}, out = [], filledLead = rows.filter(function (r) { return LEADERS.indexOf(r.slot) >= 0 && r.pid; });
    rows.forEach(function (r) { var g = slotGroup(r.slot); if (r.pid && g !== 'S') used[r.pid] = (used[r.pid] || 0) + 1; if (r.pid && g === 'S') lead[r.pid] = (lead[r.pid] || 0) + 1; });
    var lastLead = filledLead.length > MAX_LEADERS ? filledLead[filledLead.length - 1].slot : null;
    rows.forEach(function (r) {
      var a = [], g = slotGroup(r.slot);
      if (r.pid) {
        var pos = ctx.posOf(r.pid);
        if (!posFits(r.slot, pos)) a.push(A('pid', 'err', 'val.slot_position'));
        if (g !== 'S' && used[r.pid] > 1) a.push(A('pid', 'err', 'val.duplicate_player'));
        if (g === 'S' && lead[r.pid] > 1) a.push(A('pid', 'err', 'val.duplicate_leader'));
        if (!ctx.covered(r.pid)) a.push(A('pid', 'err', 'val.no_contract'));
        if (lastLead === r.slot) a.push(A('pid', 'err', 'val.leaders_max', [MAX_LEADERS]));
      } else if (r.pname) a.push(A('pid', 'err', 'val.player_missing'));
      out.push(a);
    }); return out;
  }
  // ---- cotes ----
  function validateRatings(rows, ctx) {
    return rows.map(function (r) {
      var a = [], v = num(r.oa);
      if (v === null) return a;
      if (v < 40 || v > 99) a.push(A('oa', 'err', 'val.rating_range'));
      var prev = ctx.prevRef ? ctx.prevRef(r.pid) : ctx.prevOa(r.pid);
      if (prev != null) { var d = v - prev; if (d > 15 || d < -10) a.push(A('oa', 'warn', 'val.rating_jump', [(d > 0 ? '+' : '') + d])); }
      return a;
    });
  }
  // ---- calendrier ----
  // matchs attendus contre chaque adversaire (Gabriel, 2026-12-20 : nombre de matchs variable) : de la partie entière de la moyenne
  // (matchs ÷ adversaires) à la moyenne arrondie au-dessus + 1 (rivaux de division) ; 82 matchs, 32 équipes → 2 à 4 ; null sans nombre de matchs ou de ligue
  function opponentBounds(games, leagueSize) {
    if (!games || !leagueSize || leagueSize < 2) return null;
    var avg = games / (leagueSize - 1); return [Math.max(1, Math.floor(avg)), Math.ceil(avg) + 1];
  }
  function validateSchedule(rows, ctx) {
    var counts = {}; rows.forEach(function (r) { if (r.opp) counts[r.opp] = (counts[r.opp] || 0) + 1; });
    var ob = opponentBounds(ctx.games, ctx.leagueSize);
    return rows.map(function (r, i) {
      var a = [];
      if (r.date && !isDate(r.date)) a.push(A('date', 'err', 'val.date_format'));
      if (isDate(r.date) && ctx.season && (r.date < ctx.season + '-09-01' || r.date > (ctx.season + 1) + '-04-30')) a.push(A('date', 'err', 'val.date_season', [ctx.season + '-09-01', (ctx.season + 1) + '-04-30']));
      if (r.otext && !r.opp) a.push(A('opp', 'err', 'val.team_unknown'));
      if (r.opp && r.opp === ctx.myCode) a.push(A('opp', 'err', 'val.opponent_self'));
      if (isDate(r.date) && i > 0 && isDate(rows[i - 1].date)) {
        var d = days(rows[i - 1].date, r.date);
        if (d < 0) a.push(A('date', 'err', 'val.date_order')); else if (d === 0) a.push(A('date', 'warn', 'val.same_day')); else if (d > 16) a.push(A('date', 'warn', 'val.gap_long', [d]));
      }
      if (ob && r.opp && (counts[r.opp] > ob[1] || counts[r.opp] < ob[0]) && rows.every(function (x) { return x.opp; })) a.push(A('opp', 'warn', 'val.opponent_count', [counts[r.opp], ob[0], ob[1]]));
      return a;
    });
  }
  // ---- résultats des matchs (Statistiques › Résultats des matchs, 2026-12-20 ; avant : colonnes du Calendrier) : score, type, qualification ----
  function validateResults(rows) {
    var qa = qualErrors(rows);
    return rows.map(function (r, i) { return resultErrors(r, i, rows).concat(qa[i]); });
  }
  // ---- qualification pour les séries (migration 163, 2026-12-20) : r.qual = 'POSSIBLE' (match pour assurer une place), 'CLINCHED' (match de qualification), '' ----
  // erreurs (refus de la base) : marque sans résultat (schedule_game_clinch_check), deuxième « Qualifiée » (schedule_game_clinch_once) ;
  // avertissement : « Possible » après le match de qualification (dans l'ordre des n° de match)
  var Q_K = { POSSIBLE: 'pre.q_pos', CLINCHED: 'pre.q_clinch' };
  function qualErrors(rows) {
    var out = rows.map(function () { return []; }), first = null;
    rows.forEach(function (r, i) { if (r.qual === 'CLINCHED' && first == null) first = r; });
    rows.forEach(function (r, i) {
      var q = r.qual, n = r.game != null && r.game !== '' ? r.game : i + 1; if (q !== 'POSSIBLE' && q !== 'CLINCHED') return;
      if (gameResult(r) == null) out[i].push(A('qual', 'err', 'val.sched_q_nores', [n, { k: Q_K[q], s: 1 }]));
      if (q === 'CLINCHED' && r !== first) out[i].push(A('qual', 'err', 'val.sched_q_two', [first.game != null ? first.game : rows.indexOf(first) + 1, n]));
      else if (q === 'POSSIBLE' && first && rows.indexOf(first) < i) out[i].push(A('qual', 'warn', 'val.sched_q_after', [n, first.game != null ? first.game : rows.indexOf(first) + 1]));
    });
    return out;
  }
  // fiche de la franchise dans ses matchs marqués (ligne de la franchise au Classement, 163 ; VR et VPR : 164) : VR, VPR, D, DPR des matchs
  // « Possible » ou « Qualifiée » qui ont un résultat (gameResult ; victoire en temps réglementaire = gameType 'REG', sinon VPR) ; w = VR + VPR ;
  // n° = n° du premier match « Qualifiée » ; null si aucun match de la saison n'est marqué
  // un « Possible » après le match de qualification (avertissement val.sched_q_after) n'est pas compté
  function qualRecord(rows) {
    var m = rows.filter(function (r) { return r.qual === 'POSSIBLE' || r.qual === 'CLINCHED'; }); if (!m.length) return null;
    var o = { rw: 0, otw: 0, w: 0, l: 0, otl: 0, no: null }, c = m.filter(function (r) { return r.qual === 'CLINCHED'; })[0];
    m.forEach(function (r) {
      if (r.qual === 'POSSIBLE' && c && rows.indexOf(c) < rows.indexOf(r)) return;
      var res = gameResult(r); if (!res) return;
      if (res === 'W') { o.w++; o[gameType(r) === 'REG' ? 'rw' : 'otw']++; } else o[res === 'L' ? 'l' : 'otl']++;
    });
    if (c) o.no = num(c.game); return o;
  }
  // ---- résultat d'un match du calendrier (migration 160, 2026-12-18) ----
  // Score du jeu, du point de vue de la franchise (fusillade : but gagnant compris) ; type REG / OT / SO, vide = déduit REG si l'écart est d'au moins 2.
  function score(v) { return v == null || String(v).trim() === '' ? null : num(v); }   // un score n'est jamais 0 par défaut
  function gameType(r) { var f = score(r.gf), g = score(r.ga); return (r.gt === 'REG' || r.gt === 'OT' || r.gt === 'SO' ? r.gt : '') || (f != null && g != null && Math.abs(f - g) >= 2 ? 'REG' : ''); }
  // 'W', 'L', 'OTL' ou null (score incomplet, égalité, type manquant)
  function gameResult(r) {
    var f = score(r.gf), g = score(r.ga), ty = gameType(r); if (f == null || g == null || f === g || !ty) return null;
    return f > g ? 'W' : ty === 'REG' ? 'L' : 'OTL';
  }
  // BP et BC comptés au classement : le but gagnant de la fusillade ne compte pas (formules.md, DIFF › Fusillade)
  function countedGoals(r) {
    var f = score(r.gf), g = score(r.ga); if (gameResult(r) == null) return null;
    if (gameType(r) === 'SO') { if (f > g) f--; else g--; }
    return [f, g];
  }
  // fiche, BP, BC, domicile et étranger des matchs joués ; venue : 'H' / 'A' (lieu de la grille)
  function resultSummary(rows) {
    // rw : victoires en temps réglementaire (VR) ; row : victoires sans fusillade (VRP = VR + victoires en prolongation) ; venueAll : lieu connu pour chaque match joué
    var o = { gp: 0, w: 0, l: 0, otl: 0, rw: 0, row: 0, gf: 0, ga: 0, home: [0, 0, 0], away: [0, 0, 0], venueAll: true };
    rows.forEach(function (r) {
      var res = gameResult(r); if (!res) return; var k = ['W', 'L', 'OTL'].indexOf(res), cg = countedGoals(r), ty = gameType(r);
      o.gp++; o[['w', 'l', 'otl'][k]]++; o.gf += cg[0]; o.ga += cg[1];
      if (res === 'W' && ty === 'REG') o.rw++; if (res === 'W' && ty !== 'SO') o.row++;
      if (r.home === 'H') o.home[k]++; else if (r.home === 'A') o.away[k]++; else o.venueAll = false;
    });
    o.pts = 2 * o.w + o.otl; return o;
  }
  // stats d'équipe de la saison régulière tirées des Résultats des matchs (Gabriel, 2026-12-20) : seulement quand chacun des `games` matchs
  // du calendrier a un résultat ; sinon null. Domicile / étranger : null si un lieu manque (restent à saisir). Une seule définition :
  // Statistiques › Équipe (cases verrouillées) et ligne de la franchise au Classement.
  function teamFromResults(rows, games) {
    if (!games || !rows || rows.length < games) return null;
    var played = rows.slice(0, games).filter(function (r) { return gameResult(r) != null; }).length; if (played !== games) return null;
    var o = resultSummary(rows.slice(0, games)), v = o.venueAll;
    return { gp: o.gp, w: o.w, l: o.l, otl: o.otl, rw: o.rw, row: o.row, gf: o.gf, ga: o.ga,
      hw: v ? o.home[0] : null, hl: v ? o.home[1] : null, ho: v ? o.home[2] : null, aw: v ? o.away[0] : null, al: v ? o.away[1] : null, ao: v ? o.away[2] : null };
  }
  function resultErrors(r, i, rows) {
    var a = [], f = score(r.gf), g = score(r.ga), bad = function (v) { return v !== '' && v != null && (score(v) == null || score(v) < 0 || score(v) % 1); };
    if (bad(r.gf)) a.push(A('gf', 'err', 'val.bad_score')); if (bad(r.ga)) a.push(A('ga', 'err', 'val.bad_score')); if (a.length) return a;
    if (f != null && g == null) return [A('ga', 'err', 'val.res_need_ga')];
    if (g != null && f == null) return [A('gf', 'err', 'val.res_need_gf')];
    if (f == null) {
      if (r.gt) a.push(A('gt', 'err', 'val.res_type_only'));
      else if (r.date && r.opp && rows.slice(i + 1).some(function (x) { return score(x.gf) != null && score(x.ga) != null; })) a.push(A('gf', 'warn', 'val.res_hole'));
      return a;
    }
    if (f === g) return [A('ga', 'err', 'val.res_tie', [f, g])];
    if (!r.gt && Math.abs(f - g) === 1) return [A('gt', 'err', 'val.res_type_missing')];
    if ((r.gt === 'OT' || r.gt === 'SO') && Math.abs(f - g) !== 1) a.push(A('gt', 'err', 'val.res_gap', [f, g]));
    return a;
  }
  // ---- plafond ----
  // Salaire maximum : 20 % du plafond, arrondi au multiple de 5 000 $ supérieur (même calcul que l'ancien classeur : ARRONDI.AU.MULTIPLE puis + 5 000 $ si l'arrondi est inférieur)
  function maxSalary(cap) { cap = Math.round(cap); return cap > 0 ? Math.floor((cap + 24999) / 25000) * 5000 : null; }
  function validateCap(rows, ctx) {
    return rows.map(function (r, i) {
      var a = [], cap = num(r.cap), floor = num(r.floor), min = num(r.min), m2 = num(r.max2), prev = i > 0 ? num(rows[i - 1].cap) : null, started = [r.cap, r.floor, r.min, r.max2].some(function (v) { return v !== '' && v != null; });
      if (started) { if (cap === null) a.push(A('cap', 'err', 'val.required')); if (floor === null) a.push(A('floor', 'err', 'val.required')); if (min === null) a.push(A('min', 'err', 'val.required')); }
      if (cap !== null && cap <= 0) a.push(A('cap', 'err', 'val.positive'));
      if (cap && floor && floor >= cap) a.push(A('floor', 'err', 'val.cap_floor'));
      // variation du plafond : un décimal, affiché au format de la langue par le moteur (fmt)
      if (cap && prev) { var g = (cap / prev - 1) * 100; if (g < -5 || g > 15) a.push(A('cap', 'warn', 'val.cap_growth', [Math.round(g * 10) / 10])); }
      if (cap && i > 0 && prev === null && rows.slice(0, i).some(function (x) { return num(x.cap) !== null; })) a.push(A('cap', 'warn', 'val.cap_gap'));
      if (cap && min && (min / cap < 0.005 || min / cap > 0.012)) a.push(A('min', 'warn', 'val.cap_min_ratio'));
      if (min && m2 && m2 < min) a.push(A('max2', 'err', 'val.cap_two_way'));
      if (i === 0) { var ah = num(r.ahl); if (r.ahl !== '' && r.ahl != null && (ah === null || ah < 100000 || ah > 3000000)) a.push(A('ahl', 'warn', 'val.ahl_range')); }
      return a;
    });
  }
  // ---- loterie et top 3 ----
  function validateLottery(rows, ctx) {
    var seenR = {}, n = ctx.leagueSize; rows.forEach(function (r) { if (r.pre !== '' && r.pre != null) seenR[r.pre] = (seenR[r.pre] || 0) + 1; });
    return rows.map(function (r) {
      var a = [], pre = num(r.pre), orig = pre !== null ? ctx.rankTeam(pre) : null;
      if (pre === null) { if (r.owner) a.push(A('pre', 'err', 'val.required')); return a; }
      if (pre < 1 || pre > n) a.push(A('pre', 'err', 'val.lottery_range', [n]));
      if (seenR[r.pre] > 1) a.push(A('pre', 'err', 'val.lottery_dup'));
      if (!orig && !r.owner) a.push(A('owner', 'err', 'val.lottery_team_needed'));
      if (orig && r.owner && r.owner === orig) a.push(A('owner', 'warn', 'val.lottery_owner_same'));
      if (r.pick - pre > 2 || pre - r.pick > 10) a.push(A('pre', 'warn', 'val.lottery_move'));
      return a;
    });
  }
  function validateTop3(rows, ctx) {
    var seen = {}; rows.forEach(function (r) { var k = String(r.name || '').trim().toLowerCase(); if (k) seen[k] = (seen[k] || 0) + 1; });
    return rows.map(function (r) {
      var a = [], has = r.name || r.pos || r.potential;
      if (!has) return a;
      if (!r.name) a.push(A('name', 'err', 'val.required')); else if (seen[String(r.name).trim().toLowerCase()] > 1) a.push(A('name', 'warn', 'val.top3_dup'));
      if (r.name && !r.pos) a.push(A('pos', 'err', 'val.required'));
      if (r.name && !r.team) a.push(A('team', 'warn', 'val.top3_no_team'));
      return a;
    });
  }
  var PICK_GROUP_ALL = ['F', 'D', 'G'];
  var PICK_POS = FP.POSITIONS, GROUP = FP.GROUP, PTYPES = FP.PTYPES;
  // taille en pouces et poids en livres (valeurs internes ; l'écran les affiche en cm et en kg en français)
  function validatePicks(rows, ctx) {
    var seen = {}; rows.forEach(function (r) { if (r.year !== '' && r.overall !== '' && r.overall != null) { var k = r.year + '|' + r.overall; seen[k] = (seen[k] || 0) + 1; } });
    var cols = ['year', 'round', 'overall', 'first', 'last', 'pos', 'height', 'weight', 'birth', 'country', 'ptype'];
    // Repêchage › Sélections une année à la fois (2026-12-10) : une ligne tirée d'un choix détenu (_kind 'gen') porte déjà l'année, la ronde et
    // le rang ; elle n'est contrôlée que si une case du joueur est remplie. Ligne libre « Autre choix » : aussi dès que la ronde, le rang ou l'équipe l'est.
    var player = ['first', 'last', 'pos', 'pos2', 'height', 'weight', 'birth', 'hand', 'country', 'ptype'];
    return rows.map(function (r) {
      var a = [], look = r._kind === 'gen' ? player : r._kind === 'other' ? player.concat(['round', 'overall', 'orig']) : cols;
      if (!look.some(function (c) { return r[c] !== '' && r[c] != null; })) return a;
      var lenient = !!r.key && !r._edited, yr = num(r.year), rd = num(r.round), ov = num(r.overall), max = ctx.draftSize, wt = num(r.weight), ht = num(r.height);
      if (yr === null) a.push(A('year', 'err', 'val.required')); else if ((ctx.draftYears || []).indexOf(yr) < 0) { var dy = ctx.draftYears || []; a.push(A('year', 'err', 'val.draft_year_range', [yr, dy[0], dy[dy.length - 1]])); }   // année de la ligne et années valides : Sélections n'a plus de colonne Année (2026-12-10)
      if (rd === null || rd < 1 || rd > 7) a.push(A('round', 'err', 'val.round_range', [7]));
      // rang estimé (≈ N, r._est) : jamais envoyé, à confirmer ; équipe d'origine d'un choix tapé : obligatoire (sinon FT076)
      if (ov === null) { if (r._est != null) a.push(A('overall', 'err', 'val.pick_rank_unknown', [yr])); else if (!lenient) a.push(A('overall', 'err', 'val.required')); } else if (ov < 1 || ov > max) a.push(A('overall', 'warn', 'val.round_pick', [max]));
      if ((r._kind === 'other' || r._kind === 'stray') && !r.orig) a.push(A('orig', 'err', 'val.required'));
      if (ov !== null && yr !== null && seen[r.year + '|' + r.overall] > 1) a.push(A('overall', 'err', 'val.pick_dup'));
      var nT = ctx.leagueSize || 32; if (ov !== null && rd !== null && rd >= 1 && rd <= 7 && ov >= 1 && ov <= max && (ov <= (rd - 1) * nT || ov > rd * nT)) a.push(A('overall', 'warn', 'val.pick_round', [rd, (rd - 1) * nT + 1, rd * nT, nT]));   // le choix est un rang global : 15e choix de la 2e ronde = 47e
      if (!r.first) a.push(A('first', 'err', 'val.required')); if (!r.last) a.push(A('last', 'err', 'val.required'));
      if (!r.pos) { if (!lenient) a.push(A('pos', 'err', 'val.required')); } else if (PICK_POS.indexOf(r.pos) < 0) a.push(A('pos', 'err', 'val.position_unknown'));
      // la date de naissance est facultative à la saisie (elle peut être ajoutée plus tard avec « Modifier joueur »)
      if (r.birth) { if (!isDate(r.birth)) a.push(A('birth', 'err', 'val.date_format')); else if (yr !== null && (ctx.draftYears || []).indexOf(yr) >= 0) { var age = FSTAT.ageOn(r.birth, yr + '-06-27'); if (age === null || age < 17 || age > 22) a.push(A('birth', 'warn', 'val.draft_age', [age === null ? 0 : age, yr]));   /* {1} : année du repêchage (Sélections n'a plus de colonne Année, 2026-12-10) */ } }
      if (ht !== null && (ht < 60 || ht > 84)) a.push(A('height', 'warn', 'val.height_range'));   // même plage qu'Événements (5'0" à 7'0", décision du 2026-11-16)
      if (wt !== null && (wt < 120 || wt > 300)) a.push(A('weight', 'warn', 'val.weight_range'));
      if (r.ptype && r.pos && GROUP[r.pos] && PTYPES[GROUP[r.pos]].indexOf(r.ptype) < 0 && Object.keys(PTYPES).some(function (g) { return PTYPES[g].indexOf(r.ptype) >= 0; })) a.push(A('ptype', 'warn', 'val.ptype_pos'));
      return a;
    });
  }
  // ---- trophées, étoiles, Coupe Stanley, retraites ----
  // trophées : poste imposé pour certains (Norris : D ; Selke : F ; Vézina et Jennings : G ; Jack Adams : aucun) ; valeur seulement pour Art-Ross (points), Jennings (MBA) et Richard (buts)
  var AWARD_POS = { norris: 'D', selke: 'F', vezina: 'G', jennings: 'G' };
  function awardKey(code, pos, name) { name = String(name == null ? '' : name).trim(); if (!name) return ''; return code === 'jack_adams' ? name : (pos ? pos + ' - ' + name : ''); }
  function validateAwards(rows, ctx) {
    return rows.map(function (r) {
      var a = [], slots = [['', r.pos, r.name], ['2', r.pos2, r.name2], ['3', r.pos3, r.name3]];
      slots.forEach(function (s) {
        var pos = s[1], name = String(s[2] == null ? '' : s[2]).trim();
        if (!name) return;
        if (r.code !== 'jack_adams' && !pos) a.push(A('pos' + s[0], 'err', 'val.required'));
        else if (pos && PICK_GROUP_ALL.indexOf(pos) < 0) a.push(A('pos' + s[0], 'err', 'val.position_unknown'));
        else if (AWARD_POS[r.code] && pos !== AWARD_POS[r.code]) a.push(A('pos' + s[0], 'err', 'val.award_pos', [AWARD_POS[r.code]]));
        if (s[0] && !String(r.name || '').trim()) a.push(A('name' + s[0], 'warn', 'val.award_extra_alone'));
      });
      var main = awardKey(r.code, r.pos, r.name);
      if (!main) return a;
      if (r.team && !ctx.teamOk(r.team)) a.push(A('team', 'err', 'val.team_code'));
      var v = num(r.value);
      if (r.code === 'jennings') { if (v !== null && (v < 0.5 || v > 6)) a.push(A('value', 'warn', 'val.gaa_range')); var v2 = num(r.val2); if (v2 !== null && (v2 < 0.5 || v2 > 6)) a.push(A('val2', 'warn', 'val.gaa_range')); }
      if (v !== null && r.team === ctx.myCode && (r.code === 'art_ross' || r.code === 'rocket_richard')) {
        var st = ctx.statsOf(main); if (st) { var exp = r.code === 'art_ross' ? st[0] : st[1]; if (exp !== v) a.push(A('value', 'err', 'val.value_mismatch', [exp])); }
      }
      return a;
    });
  }
  function validateAllStar(rows, ctx) {
    var seen = {}; rows.forEach(function (r) { if (r.key) seen[r.key] = (seen[r.key] || 0) + 1; });
    return rows.map(function (r) { var a = []; if (r.key && !KEY.test(r.key)) a.push(A('key', 'err', 'val.key_format')); if (r.key && seen[r.key] > 1) a.push(A('key', 'err', 'val.allstar_dup')); if (r.team && !ctx.teamOk(r.team)) a.push(A('team', 'err', 'val.team_code')); return a; });
  }
  function validateCup(rows, ctx) {
    return rows.map(function (r) {
      var a = [], po = ctx.poResult();
      if (r.champion && !ctx.teamOk(r.champion)) a.push(A('champion', 'err', 'val.team_code'));
      var sw = ctx.seriesWinner ? ctx.seriesWinner() : ''; if (r.champion && sw && r.champion !== sw) a.push(A('champion', 'warn', 'val.cup_vs_series', [ctx.teamLabel(sw)]));
      if (r.champion && po) { if (r.champion === ctx.myCode && po !== 'champion') a.push(A('champion', 'warn', 'val.cup_vs_playoffs', [{ k: 'result.' + po }])); if (r.champion !== ctx.myCode && po === 'champion') a.push(A('champion', 'warn', 'val.cup_vs_playoffs', [{ k: 'result.' + po }])); }
      return a;
    });
  }
  function retireKey(pos, name) { name = String(name == null ? '' : name).trim(); return name ? (GROUP[pos] || 'F') + ' - ' + name : ''; }
  // rows : toutes les retraites (toutes les saisons, Retraites saisies saison par saison depuis le 2026-12-09) ; doublon dans une même saison : erreur ;
  // même joueur dans deux saisons différentes : avertissement val.retire_dup_other (décision de Gabriel du 2026-12-09), {0} = l'autre saison
  var HOF_MAX = 4;   // intronisations par année au plus
  function validateRetire(rows, ctx) {
    var seen = {}, seasons = {}, hofN = {}; rows.forEach(function (r) { if (r.name && r.season !== '' && r.season != null) { var pk = retireKey(r.pos, r.name), k = r.season + '|' + pk; seen[k] = (seen[k] || 0) + 1; (seasons[pk] = seasons[pk] || {})[+r.season] = 1; } var hy = num(r.hof); if (r.name && hy !== null) hofN[hy] = (hofN[hy] || 0) + 1; });
    return rows.map(function (r) {
      var a = [], cols = ['season', 'team', 'pos', 'name', 'hof', 'gp', 'g', 'a', 'pm', 'w', 'so', 'svp', 'gaa'];
      if (!cols.some(function (c) { return r[c] !== '' && r[c] != null; })) return a;
      var lenient = r.id != null && r.id !== '' && !r._edited, se = num(r.season), hof = num(r.hof), gp = num(r.gp), sv = num(r.svp), gaa = num(r.gaa), goalie = r.pos === 'G', skater = r.pos && r.pos !== 'G';
      // vue « Avant la franchise » (_sk < 1re saison, décision du 2026-12-10) : une saison d'avant la franchise y est attendue ; ailleurs, la 1re saison à la suivante
      var preView = ctx.franchiseFirst && r._sk != null && +r._sk < ctx.franchiseFirst;
      if (se === null) a.push(A('season', 'err', 'val.required')); else if (ctx.franchiseFirst && (preView ? se >= ctx.franchiseFirst : se < ctx.franchiseFirst || se > ctx.franchiseCurrent + 1)) a.push(A('season', 'warn', preView ? 'val.retire_pre_range' : 'val.retire_season_range'));
      if (!r.name || !String(r.name).trim()) a.push(A('name', 'err', 'val.required'));
      if (!r.pos) { if (!lenient) a.push(A('pos', 'err', 'val.required')); } else if (GROUP[r.pos] === undefined) a.push(A('pos', 'err', 'val.position_unknown'));
      if (r.team && !ctx.teamOk(r.team)) a.push(A('team', 'err', 'val.team_code'));
      if (se !== null && r.name && seen[r.season + '|' + retireKey(r.pos, r.name)] > 1) a.push(A('name', 'err', 'val.retire_dup'));
      if (se !== null && r.name) { var oth = Object.keys(seasons[retireKey(r.pos, r.name)] || {}).map(Number).filter(function (y) { return y !== se; }).sort(function (x, y) { return x - y; }); if (oth.length) a.push(A('name', 'warn', 'val.retire_dup_other', [oth.map(function (y) { return String(y + 1); }).join(', ')]   /* année de retraite (fin de saison), comme la colonne */)); }
      if (hof !== null && se !== null) { var d = hof - (se + 1); if (d < 0 || d > 14) a.push(A('hof', 'warn', 'val.hof_delay', [d])); }   // l'intronisation suit la retraite de 1 à 15 ans après le début de la dernière saison, soit 0 à 14 ans après l'année de retraite (année de fin, affichée depuis le 2026-12-10)
      if (hof !== null && r.nominee !== 'yes') a.push(A('nominee', 'warn', 'val.hof_without_nominee'));
      // intronisation (décision du 2026-12-10) : année passée ou de fin de la saison en cours, au plus 4 par année ; bloquant, sauf sur une ligne
      // enregistrée non modifiée ou dont l'année n'a pas changé (données d'avant la règle ; même tolérance que db/132)
      var hofKept = r.id != null && r.id !== '' && hof !== null && num(r._hof0) === hof;   // année enregistrée inchangée : tolérée, comme le déclencheur 132
      if (hof !== null && !lenient && !hofKept && ctx.franchiseCurrent && hof > ctx.franchiseCurrent + 1) a.push(A('hof', 'err', 'val.hof_future', [ctx.franchiseCurrent + 1]));
      // déjà intronisé dans la réalité avant la franchise (Gabriel, 2026-12-12) : à réintroniser seulement s'il a joué des matchs de plus dans le jeu ;
      // l'intronisation du jeu remplace alors la réelle (règle in_game, migration 139). Saisie nouvelle ou année changée seulement.
      var real = hof !== null && !hofKept && r.name && ctx.realHof ? ctx.realHof(r.name) : null;
      if (real != null) a.push(A('hof', 'warn', 'val.hof_real_before', [real]));
      if (hof !== null && !lenient && !hofKept && hofN[hof] > HOF_MAX) a.push(A('hof', 'err', 'val.hof_year_full', [HOF_MAX, hof, hofN[hof]]));
      if (gp !== null && (gp < 1 || gp > 2500)) a.push(A('gp', 'warn', 'val.career_gp_range'));   // MJ de carrière : clé propre (val.gp_range attend un maximum {0})
      if (sv !== null && (sv < 0.8 || sv > 0.99)) a.push(A('svp', 'warn', 'val.svp_range'));
      if (gaa !== null && (gaa < 0.5 || gaa > 6)) a.push(A('gaa', 'warn', 'val.gaa_range'));
      var SKM = ['m05', 'm075', 'mp1', 'm20g', 'm30g', 'm50g', 'm50p', 'm75p', 'm100p'], GKM = ['m20w', 'm30w', 'mc30w', 'm40w', 'mwins'];
      if (goalie && (filled0(r.g) || filled0(r.a) || filled0(r.pm) || SKM.some(function (c) { return filled0(r[c]); }))) a.push(A('pos', 'warn', 'val.stats_wrong_pos'));
      if (skater && (filled0(r.w) || filled0(r.so) || filled0(r.svp) || filled0(r.gaa) || GKM.some(function (c) { return filled0(r[c]); }))) a.push(A('pos', 'warn', 'val.stats_wrong_pos'));
      SKM.concat(GKM).forEach(function (c) { var v = num(r[c]); if (v !== null && (v < 0 || v > 30)) a.push(A(c, 'warn', 'val.milestone_range')); });
      return a;
    });
  }
  function filled0(v) { return v !== '' && v != null; }

  // ---- séries éliminatoires : reconstruction du tableau à partir du classement et des victoires ----
  var SERIES_ORDER = [[1, 'WEST', 1], [1, 'WEST', 2], [1, 'WEST', 3], [1, 'WEST', 4], [1, 'EAST', 1], [1, 'EAST', 2], [1, 'EAST', 3], [1, 'EAST', 4], [2, 'WEST', 1], [2, 'WEST', 2], [2, 'EAST', 1], [2, 'EAST', 2], [3, 'WEST', 1], [3, 'EAST', 1], [4, 'FINAL', 1]];
  // divisions de chaque association, dans l'ordre du tableau des séries ; aussi les seules divisions reconnues par le classement
  var DIVS = { WEST: ['CEN', 'PAC'], EAST: ['MET', 'ATL'] };
  // teams : [[code, rang, points, association, division, rang dans la division], ...]
  function seeds(teams, conf) {
    var ts = teams.filter(function (t) { return t[3] === conf; }), d1 = DIVS[conf][0], d2 = DIVS[conf][1], top = {};
    ts.forEach(function (t) { if ((t[4] === d1 || t[4] === d2) && (t[5] === 1 || t[5] === 2 || t[5] === 3)) top[t[4] + t[5]] = t; });
    if (Object.keys(top).length < 6) return null;
    var used = {}; Object.keys(top).forEach(function (k) { used[top[k][0]] = 1; });
    var wc = ts.filter(function (t) { return !used[t[0]]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 2);   // quatrièmes as : ordre du Classement (qui suit les points ; un écart déclenche val.std_order) — décision du 2026-11-17
    if (wc.length < 2) return null;
    var A = top[d1 + 1], B = top[d2 + 1], betterA = A[1] <= B[1], wa = betterA ? wc[1] : wc[0], wb = betterA ? wc[0] : wc[1];
    return [top[d1 + 2], top[d1 + 3], top[d1 + 1], wa, top[d2 + 2], top[d2 + 3], top[d2 + 1], wb];
  }
  function decided(a, b) { return a !== null && b !== null && a !== '' && b !== '' && ((+a === 4 && +b >= 0 && +b < 4) || (+b === 4 && +a >= 0 && +a < 4)); }
  function better(x, y) { return x[1] <= y[1] ? [x, y] : [y, x]; }
  // wins : 15 paires [victoires équipe 1, victoires équipe 2] dans l'ordre de SERIES_ORDER (valeurs vides acceptées)
  function computeBracket(teams, wins) {
    var out = SERIES_ORDER.map(function (o, i) { var w = wins[i] || [null, null]; return { round: o[0], conf: o[1], slot: o[2], a: null, b: null, wa: num(w[0]), wb: num(w[1]), winner: null }; });
    function winnerOf(s) { return decided(s.wa, s.wb) ? (s.wa === 4 ? s.a : s.b) : null; }
    var champs = {};
    ['WEST', 'EAST'].forEach(function (conf, ci) {
      var sd = seeds(teams, conf), r1 = out.slice(ci * 4, ci * 4 + 4), r2 = out.slice(8 + ci * 2, 10 + ci * 2), cf = out[12 + ci];
      r1.forEach(function (s, p) { if (sd) { s.a = sd[2 * p]; s.b = sd[2 * p + 1]; } s.winner = winnerOf(s); });
      r2.forEach(function (s, p) { var x = r1[2 * p].winner, y = r1[2 * p + 1].winner; if (x && y) { var o = better(x, y); s.a = o[0]; s.b = o[1]; } s.winner = winnerOf(s); });
      if (r2[0].winner && r2[1].winner) { var o2 = better(r2[0].winner, r2[1].winner); cf.a = o2[0]; cf.b = o2[1]; } cf.winner = winnerOf(cf); champs[conf] = cf.winner;
    });
    var f = out[14]; if (champs.WEST && champs.EAST) { f.a = champs.WEST; f.b = champs.EAST; } f.winner = winnerOf(f);
    return out;
  }
  function validateSeries(rows, ctx) {
    var br = computeBracket(ctx.standings || [], rows.map(function (r) { return [r.wa, r.wb]; })), out = [];
    var anyRow = rows.some(function (r) { return r.wa !== '' && r.wa != null || r.wb !== '' && r.wb != null; });
    rows.forEach(function (r, i) {
      var a = [], has = (r.wa !== '' && r.wa != null) || (r.wb !== '' && r.wb != null), b = br[i];
      if (has) {
        if (r.wa === '' || r.wa == null || r.wb === '' || r.wb == null) a.push(A('wa', 'err', 'val.series_pair'));
        else if (!decided(num(r.wa), num(r.wb))) a.push(A('wa', 'err', 'val.series_winner'));
        if (!b.a || !b.b) a.push(A('wa', 'warn', ctx.standings && ctx.standings.length ? 'val.series_teams_unknown' : 'val.series_standings_missing'));
      }
      out.push(a);
    });
    var champ = br[14].winner, my = ctx.myCode;
    if (champ && ctx.cupChampionName && ctx.teamName && ctx.teamName(champ[0]) !== ctx.cupChampionName) out[14].push(A('wa', 'warn', 'val.series_champion', [ctx.cupChampionLabel || ctx.cupChampionName]));
    if (anyRow && ctx.poStats) {
      var g = 0, w = 0, played = false;
      br.forEach(function (s) { if (s.a && s.b && decided(s.wa, s.wb)) { if (s.a[0] === my) { g += s.wa + s.wb; w += s.wa; played = true; } if (s.b[0] === my) { g += s.wa + s.wb; w += s.wb; played = true; } } });
      var complete = br[14].winner !== null, last = -1; br.forEach(function (s, i) { if ((s.a && s.a[0] === my) || (s.b && s.b[0] === my)) last = i; });
      if (complete && ((played && (g !== ctx.poStats[0] || w !== ctx.poStats[1])) || (!played && ctx.poStats[0] > 0))) { var idx = last >= 0 ? last : 0; out[idx].push(A('wa', 'warn', 'val.series_vs_team_stats', [ctx.poStats[0], ctx.poStats[1]])); }
    }
    return out;
  }

  // ---- classement de la ligue (onglet Classement de Saison morte) ----
  // rows : lignes de la grille dans l'ordre du rang ({ team, w, l }) ; ctx : { games, myCode, own ({ w, l } de la fiche Équipe, ou null), confDiv(code) → [conf, div], teamOk(code), teamLabel(code), seasonLabel }.
  // Règles (onglet Standings de l'Excel, décisions de Gabriel du 2026-11-16) : DPR = MJ − V − D (calculé, jamais saisi) ; PTS = 2 V + DPR ;
  // P = rang 1 de la ligue (champion de la saison) ; Z = la mieux classée de l'autre association ; Y = la 1re de chacune des autres divisions ;
  // X = 2e et 3e de chaque division ; W = 2 suivantes de l'association (quatrièmes as) — règle de Gabriel du 2026-12-15 ;
  // rang de repêchage = équipes non qualifiées comptées depuis le bas (1 = la pire), donc adapté au nombre d'équipes.
  // fiches facultatives du classement (db/159) : colonnes <fiche>_w, _l, _otl ; conf = association, division comprise ; oconf = autre association
  var SPLITS = ['home', 'away', 'div', 'conf', 'oconf'], RV = ['w', 'l', 'otl'];
  function recFull(x) { return x.w != null && x.l != null && x.otl != null; }
  function recAny(x) { return x.w != null || x.l != null || x.otl != null; }
  // erreurs de détails d'une ligne (mêmes règles que les CHECK de db/159) : fiche tout ou rien, BP et BC ensemble, valeurs ≥ 0,
  // fiche seule ≤ total, domicile + étranger = total, association + autre association = total, division ≤ association
  function splitErrors(x, lbl, ctx) {
    var a = [], tot = { w: x.w, l: x.l, otl: x.otl }, sp = x.sp, bad = {}, totOk = tot.w != null && tot.l != null && tot.otl != null && tot.w >= 0 && tot.l >= 0 && tot.otl >= 0;   // total faux (V + D > MJ) : son erreur suffit, pas de comparaison en cascade
    var col = function (k, v) { return k + '_' + v; }, F = function (k) { return { k: 'std.rec_' + k }; }, V = function (v) { return { k: 'stat.' + v, s: 1 }; };
    var ownErr = function (k, c, inco) { a.push(A(c, 'err', inco ? 'val.std_own_incoherent' : 'val.std_own_partial', [lbl, ctx.seasonLabel])); };   // ligne de la franchise : la fiche Équipe fait foi, c'est elle qu'il faut corriger
    // VR : entier ≥ 0, jamais plus que V (erreur ; ligne de la franchise : la fiche Équipe est à corriger)
    if (x.rw != null) { if (x.rw < 0 || x.rw % 1) a.push(A('rw', 'err', 'val.std_det_negative', [lbl, { k: 'stat.rw' }])); else if (x.w != null && x.w >= 0 && x.rw > x.w) a.push(A('rw', 'err', x.auto.rw ? 'val.std_own_rw_over' : 'val.std_rw_over', x.auto.rw ? [lbl, ctx.seasonLabel, x.rw, x.w] : [lbl, x.rw, x.w])); }
    if ((x.gf == null) !== (x.ga == null)) { if (x.auto.goals) ownErr('goals', 'gf'); else a.push(A(x.gf == null ? 'gf' : 'ga', 'err', 'val.std_gfga_partial', [lbl])); }
    else if (x.gf != null) { var gn = [['gf', x.gf], ['ga', x.ga]].filter(function (g) { return g[1] < 0 || g[1] % 1; })[0]; if (gn) a.push(A(gn[0], 'err', 'val.std_det_negative', [lbl, { k: 'stat.' + gn[0] }])); }
    SPLITS.forEach(function (k) {
      var r = sp[k]; if (!recAny(r)) return;
      if (!recFull(r)) { bad[k] = 1; var miss = RV.filter(function (v) { return r[v] == null; })[0]; if (x.auto[k]) ownErr(k, col(k, miss)); else a.push(A(col(k, miss), 'err', 'val.std_rec_partial', [lbl, F(k)])); return; }
      var neg = RV.filter(function (v) { return r[v] < 0 || r[v] % 1; })[0]; if (neg) { bad[k] = 1; if (x.auto[k]) ownErr(k, col(k, neg)); else a.push(A(col(k, neg), 'err', 'val.std_det_negative', [lbl, { k: (k === 'home' || k === 'away' ? 'stat.' : 'std.') + k + '_' + neg }])); return; }
      if (totOk) { var over = RV.filter(function (v) { return r[v] > tot[v]; })[0]; if (over) { bad[k] = 1; if (x.auto[k]) ownErr(k, col(k, over), true); else a.push(A(col(k, over), 'err', 'val.std_rec_over', [lbl, F(k), V(over), r[over], tot[over]])); } }
    });
    [['home', 'away', 'val.std_rec_split_ha'], ['conf', 'oconf', 'val.std_rec_split_conf']].forEach(function (p) {
      var x1 = sp[p[0]], x2 = sp[p[1]]; if (!totOk || bad[p[0]] || bad[p[1]] || !recFull(x1) || !recFull(x2)) return;
      var v = RV.filter(function (q) { return x1[q] + x2[q] !== tot[q]; })[0]; if (!v) return;
      if (x.auto[p[0]] && x.auto[p[1]]) ownErr(p[0], col(p[0], v), true); else a.push(A(col(x.auto[p[0]] ? p[1] : p[0], v), 'err', p[2], [lbl, V(v), x1[v] + x2[v], tot[v]]));
    });
    if (!bad.div && !bad.conf && recFull(sp.div) && recFull(sp.conf)) { var dv = RV.filter(function (q) { return sp.div[q] > sp.conf[q]; })[0]; if (dv) a.push(A('div_' + dv, 'err', 'val.std_rec_div_over', [lbl, V(dv), sp.div[dv], sp.conf[dv]])); }
    return a;
  }
  // matchs pour assurer une place (VR, VPR, D, DPR : qp_rw, qp_otw de la grille ; en base qp_rw, qp_w = VR + VPR, qp_l, qp_otl) et n° du match de
  // qualification (clinch_game_no) : mêmes règles que les CHECK de db/163 et db/164 (fiche tout ou rien, ≥ 0 ; V, D, DPR ≤ la fiche de la saison ;
  // VR ≤ 1 et ≤ VR de la saison ; VPR ≤ V − VR de la saison ; VR = 1 ⇒ n° ; n° de 1 à V + D + DPR, seulement pour une équipe qualifiée ; 1 ≤ fiche ≤ n°) ;
  // avertissement : équipe de la franchise qualifiée alors que son calendrier a des matchs marqués mais aucun « Qualifiée »
  var QV = ['rw', 'otw', 'l', 'otl'];
  function qualStdErrors(x, lbl, ctx) {
    var a = [], r = x.qp, tot = { w: x.w, l: x.l, otl: x.otl }, totOk = tot.w != null && tot.l != null && tot.otl != null && tot.w >= 0 && tot.l >= 0 && tot.otl >= 0;
    var F = { k: 'std.rec_qp' }, V = function (v) { return { k: 'stat.' + v, s: 1 }; }, recOk = false;
    if (QV.some(function (v) { return r[v] != null; })) {
      var miss = QV.filter(function (v) { return r[v] == null; })[0], neg = QV.filter(function (v) { return r[v] != null && (r[v] < 0 || r[v] % 1); })[0];
      var rwOk = x.rw != null && x.rw >= 0 && totOk && x.rw <= tot.w, over;
      if (miss) a.push(A('qp_' + miss, 'err', 'val.std_qp_partial', [lbl]));
      else if (neg) a.push(A('qp_' + neg, 'err', 'val.std_det_negative', [lbl, F]));
      else if (r.rw > 1) a.push(A('qp_rw', 'err', 'val.std_qp_rw_max', [lbl, r.rw]));
      else if (rwOk && r.rw > x.rw) a.push(A('qp_rw', 'err', 'val.std_rec_over', [lbl, F, V('rw'), r.rw, x.rw]));
      else if (rwOk && r.otw > tot.w - x.rw) a.push(A('qp_otw', 'err', 'val.std_qp_otw_over', [lbl, r.otw, tot.w - x.rw]));
      else if (totOk && r.w > tot.w) a.push(A('qp_otw', 'err', 'val.std_rec_over', [lbl, F, V('w'), r.w, tot.w]));
      else if ((over = totOk ? ['l', 'otl'].filter(function (v) { return r[v] > tot[v]; })[0] : null)) a.push(A('qp_' + over, 'err', 'val.std_rec_over', [lbl, F, V(over), r[over], tot[over]]));
      else recOk = true;
      if (recOk && r.rw === 1 && x.qno == null) a.push(A('qp_rw', 'err', 'val.std_qp_rw_noqno', [lbl]));
    }
    if (x.qno != null) {
      var lim = totOk ? tot.w + tot.l + tot.otl : ctx.games;
      if (x.qno < 1 || x.qno % 1 || x.qno > lim) a.push(A('clinch_game_no', 'err', 'val.std_qno_range', [lbl, x.qno, lim]));
      else {
        if (x.ok && !x.q) a.push(A('clinch_game_no', 'err', 'val.std_qno_nolet', [lbl]));
        if (recOk) { var n = r.w + r.l + r.otl; if (n === 0) a.push(A('qp_rw', 'err', 'val.std_qp_zero', [lbl, x.qno])); else if (n > x.qno) a.push(A('qp_rw', 'err', 'val.std_qp_gt_no', [lbl, n, x.qno])); }
      }
    }
    if (x.auto.qp && x.q && x.qno == null) a.push(A('clinch_game_no', 'warn', 'val.std_own_sched', [{ k: 'std.clinch_' + x.q, s: 1 }]));
    return a;
  }
  function standCalc(rows, ctx) {
    var seen = {}, out = rows.map(function (r, i) {
      var code = r.team || '', own = !!code && code === ctx.myCode && !!ctx.own, w = own ? ctx.own.w : num(r.w), l = own ? ctx.own.l : num(r.l);
      var cd = code ? ctx.confDiv(code) : null, dup = code && seen[code] != null ? seen[code] : null; if (code && dup == null) seen[code] = i;
      var otl = own && ctx.own.otl != null ? ctx.own.otl : w != null && l != null ? ctx.games - w - l : null;   // ligne de la franchise : la fiche Équipe fait foi (DPR compris)
      var known = !!(cd && DIVS[cd[0]] && DIVS[cd[0]].indexOf(cd[1]) >= 0);   // association et division connues
      var o = own ? ctx.own : null, og = !!(o && (o.gf != null || o.ga != null)), gf = og ? num(o.gf) : num(r.gf), ga = og ? num(o.ga) : num(r.ga), sp = {}, auto = {};   // BP et BC : les deux de la fiche Équipe, ou les deux de la grille
      SPLITS.forEach(function (k) { var a = o && (k === 'home' || k === 'away') && o[k] ? o[k] : null; auto[k] = !!a; sp[k] = a ? { w: num(a.w), l: num(a.l), otl: num(a.otl) } : { w: num(r[k + '_w']), l: num(r[k + '_l']), otl: num(r[k + '_otl']) }; });
      auto.goals = og;
      var orw = !!(o && o.rw != null), rw = orw ? num(o.rw) : num(r.rw); auto.rw = orw;   // VR (db/161) : de la fiche Équipe pour la ligne de la franchise quand elle l'a
      // matchs pour assurer une place en séries et n° du match de qualification (163) : ligne de la franchise reprise de son calendrier (ctx.ownQual) quand un match y est marqué
      // fiche de la grille : VR, VPR, D, DPR (qp_rw, qp_otw) ; w = VR + VPR (qp_w en base, db/164), vide si l'un des deux manque
      var Q = code && code === ctx.myCode && ctx.ownQual ? ctx.ownQual : null, qp = Q ? { rw: Q.rw, otw: Q.otw, l: Q.l, otl: Q.otl } : { rw: num(r.qp_rw), otw: num(r.qp_otw), l: num(r.qp_l), otl: num(r.qp_otl) }; auto.qp = !!Q;
      qp.w = qp.rw != null && qp.otw != null ? qp.rw + qp.otw : null;
      return { i: i, code: code, own: own, w: w, l: l, otl: otl, pts: otl != null ? 2 * w + otl : null, conf: cd ? cd[0] : '', div: cd ? cd[1] : '', dup: dup, ok: !!(code && known && dup == null && ctx.teamOk(code) && w != null && l != null), q: '', dr: null, wc: null, draft: null,   // ligne incomplète : ni lettre ni rang
        gf: gf, ga: ga, diff: gf != null && ga != null ? gf - ga : null, sp: sp, auto: auto, rw: rw, qp: qp, qno: Q ? Q.no : num(r.clinch_game_no) };   // détails facultatifs (db/159) : BP, BC, DIFF (calculé, jamais stocké) et fiches ; auto : repris de la fiche Équipe (ligne de la franchise)
    });
    var ok = out.filter(function (x) { return x.ok; }), lead = {}, inDiv = {};
    ok.forEach(function (x) { if (!lead[x.conf]) lead[x.conf] = x; inDiv[x.div] = (inDiv[x.div] || 0) + 1; if (inDiv[x.div] <= 3) { x.dr = inDiv[x.div]; x.q = x.dr === 1 ? 'Y' : 'X'; } });
    Object.keys(DIVS).forEach(function (c) { var n = 0; ok.forEach(function (x) { if (x.conf === c && !x.q && n < 2) { x.wc = ++n; x.q = 'W'; } }); });
    if (ok.length && ok[0] === out[0]) { out[0].q = 'P'; Object.keys(lead).forEach(function (c) { if (c !== out[0].conf) lead[c].q = 'Z'; }); }
    var d = 0; for (var k = out.length - 1; k >= 0; k--) if (out[k].ok && !out[k].q) out[k].draft = ++d;
    return out;
  }
  function validateStandings(rows, ctx) {
    var C = standCalc(rows, ctx), any = rows.some(function (r) { return r.team || (r.w !== '' && r.w != null) || (r.l !== '' && r.l != null); });
    var lbl = function (x) { return ctx.teamLabel(x); };
    var out = C.map(function (x, i) {
      var a = []; if (!any) return a;
      if (!x.code) a.push(A('team', 'err', 'val.std_team_missing', [i + 1]));
      else if (!ctx.teamOk(x.code) || !x.conf || !DIVS[x.conf] || DIVS[x.conf].indexOf(x.div) < 0) a.push(A('team', 'err', 'val.std_team_outside', [lbl(x.code), ctx.seasonLabel]));
      else if (x.dup != null) a.push(A('team', 'err', 'val.std_team_dup', [lbl(x.code), x.dup + 1]));
      if (x.code && !x.own) {
        if (x.w == null || x.l == null) a.push(A(x.w == null ? 'w' : 'l', 'err', 'val.std_wl_missing', [lbl(x.code)]));
        else if (x.w < 0 || x.l < 0) a.push(A(x.w < 0 ? 'w' : 'l', 'err', 'val.std_wl_negative', [lbl(x.code)]));
        else if (x.w + x.l > ctx.games) a.push(A('w', 'err', 'val.std_gp_over', [lbl(x.code), x.w + x.l, ctx.games]));
        if (x.code === ctx.myCode && !ctx.own) a.push(A('w', 'warn', 'val.std_own_manual', [lbl(x.code), ctx.seasonLabel]));
      }
      if (x.code) a = a.concat(splitErrors(x, lbl(x.code), ctx), qualStdErrors(x, lbl(x.code), ctx));
      return a;
    });
    // équipe classée devant une équipe qui a plus de points (orange, sur la mieux classée des deux)
    // à égalité de points, l'équipe qui a le plus de VR passe devant (bris d'égalité, Gabriel 2026-12-19) : orange sur la mieux classée, VR connus et valides seulement
    var rwOk = function (z) { return z.rw != null && z.rw >= 0 && z.rw % 1 === 0 && (z.w == null || z.rw <= z.w); };
    for (var i = 0; i + 1 < C.length; i++) {
      var x = C[i], y = C[i + 1]; if (x.pts == null || y.pts == null || x.dup != null || y.dup != null) continue;
      if (y.pts > x.pts) out[i].push(A('team', 'warn', 'val.std_order', [lbl(x.code), x.pts, lbl(y.code), y.pts]));
      else if (y.pts === x.pts && rwOk(x) && rwOk(y) && y.rw > x.rw) out[i].push(A('team', 'warn', 'val.std_tiebreak', [lbl(x.code), x.pts, lbl(y.code), x.rw, y.rw]));
    }
    var full = C.length && C.every(function (x) { return x.w != null && x.l != null; }), sw = 0, slo = 0; C.forEach(function (x) { sw += x.w || 0; slo += (x.l || 0) + (x.otl || 0); });
    if (any && full && sw !== slo) out[0].push(A('w', 'warn', 'val.std_sum', [sw, slo]));
    leagueWarnings(C, ctx, out, lbl);
    return out;
  }
  // avertissements de ligue des détails (orange) : seulement quand toutes les équipes classées ont la donnée
  function leagueWarnings(C, ctx, out, lbl) {
    var T = C.filter(function (x) { return x.code && x.dup == null; }); if (!T.length || T.length !== C.length) return;
    var sum = function (xs, f) { return xs.reduce(function (n, x) { return n + f(x); }, 0); }, lo = function (r) { return r.l + r.otl; };
    if (T.every(function (x) { return x.gf != null && x.ga != null; })) { var g1 = sum(T, function (x) { return x.gf; }), g2 = sum(T, function (x) { return x.ga; }); if (g1 !== g2) out[0].push(A('gf', 'warn', 'val.std_lg_gfga', [g1, g2])); }
    var full = function (k) { return T.every(function (x) { return recFull(x.sp[k]); }); }, half = ctx.games / 2, done = T.every(function (x) { return x.w != null && x.l != null && x.otl != null && x.w + x.l + x.otl === ctx.games; });
    if (full('home') && done && ctx.games % 2 === 0) T.forEach(   // saison terminée, calendrier pair (comme val.home_games_half de la fiche Équipe)
      function (x) { var n = x.sp.home.w + x.sp.home.l + x.sp.home.otl; if (n !== half && !x.auto.home) out[x.i].push(A('home_w', 'warn', 'val.std_lg_home', [lbl(x.code), n, half, ctx.games])); });
    if (full('home') && full('away')) {
      var hw = sum(T, function (x) { return x.sp.home.w; }), al = sum(T, function (x) { return lo(x.sp.away); });
      if (hw !== al) out[0].push(A('home_w', 'warn', 'val.std_lg_ha', [hw, al]));   // l'autre sens (V à l'étranger contre D + DPR à domicile) en découle quand chaque équipe a joué autant à domicile qu'à l'étranger (avertissement val.std_lg_home)
    }
    [['div', 'div', 'val.std_lg_div'], ['conf', 'conf', 'val.std_lg_conf']].forEach(function (p) {
      if (!full(p[0])) return; var G = {};
      T.forEach(function (x) { if (!x[p[1]]) return; var g = G[x[p[1]]] || (G[x[p[1]]] = { w: 0, l: 0, i: x.i }); g.w += x.sp[p[0]].w; g.l += lo(x.sp[p[0]]); });
      Object.keys(G).sort().forEach(function (k) { if (G[k].w !== G[k].l) out[G[k].i].push(A(p[0] + '_w', 'warn', p[2], [{ k: (p[1] === 'div' ? 'div.' : 'conf.') + k }, G[k].w, G[k].l])); });
    });
    if (full('oconf')) {
      var E = T.filter(function (x) { return x.conf === 'EAST'; }), W = T.filter(function (x) { return x.conf === 'WEST'; });
      var ew = sum(E, function (x) { return x.sp.oconf.w; }), wl = sum(W, function (x) { return lo(x.sp.oconf); }), ww = sum(W, function (x) { return x.sp.oconf.w; }), el = sum(E, function (x) { return lo(x.sp.oconf); });
      if (E.length && W.length) { if (ew !== wl) out[0].push(A('oconf_w', 'warn', 'val.std_lg_oconf', [{ k: 'conf.EAST' }, ew, { k: 'conf.WEST' }, wl])); if (ww !== el) out[0].push(A('oconf_w', 'warn', 'val.std_lg_oconf', [{ k: 'conf.WEST' }, ww, { k: 'conf.EAST' }, el])); }
    }
  }
  var api = { retireKey: retireKey, standCalc: standCalc, STD_SPLITS: SPLITS, validateStandings: validateStandings, awardKey: awardKey, AWARD_POS: AWARD_POS, PICK_GROUP: GROUP, maxSalary: maxSalary, slotMeta: slotMeta, posFits: posFits, SERIES_ORDER: SERIES_ORDER, computeBracket: computeBracket, validateSeries: validateSeries, SLOTS: SLOTS, ALLSTAR: ALLSTAR, slotGroup: slotGroup, num: num, isDate: isDate, validateRoles: validateRoles, validateRatings: validateRatings, validateSchedule: validateSchedule, validateResults: validateResults, opponentBounds: opponentBounds, qualRecord: qualRecord, gameType: gameType, gameResult: gameResult, countedGoals: countedGoals, resultSummary: resultSummary, teamFromResults: teamFromResults,
              validateCap: validateCap, validateLottery: validateLottery, validateTop3: validateTop3, validatePicks: validatePicks, validateAwards: validateAwards, validateAllStar: validateAllStar, validateCup: validateCup, validateRetire: validateRetire, HOF_MAX: HOF_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTS = api;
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

;/* Écran de saisie : grille clavier d'abord, statistiques calculées en direct, alertes, enregistrement local, export. */
(function (root) {
  var E = root.FTE || (typeof require !== 'undefined' ? require('./entry_core.js') : null);
  var GIC = root.FTGIC || (typeof require !== 'undefined' ? require('../connect/grid_input_core.js') : null);
  // format commun du SV% (connect/ft_stats.js, chargé avant ce fichier dans les pages)
  var FSTAT = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);
  // niveau de chaque joueur par saison : seule règle (analysis/roster_core.js:seasonLevels, chargé avant ce fichier dans la page)
  var FR = root.FTROSTER || (typeof require !== 'undefined' ? require('../analysis/roster_core.js') : null);
  // barre d'actions commune (menu Exporter, Effacer) et sélecteur segmenté : moteur commun des grilles (revue de design du 2026-12-05)
  var GI = root.FTGI || (typeof require !== 'undefined' ? require('../connect/grid_input.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);   // panel(), download()
  // modules communs (connect/page_builder.py COMMON) : texte, nombres, saisons, aide, étiquettes d'homonymes
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var FE = root.FTERR || (typeof require !== 'undefined' ? require('../connect/ft_errors.js') : null);   // refus SQL par code FTnnn → libellé (dette n° 25)
  var UN = root.FTUNITS || (typeof require !== 'undefined' ? require('../connect/ft_units.js') : null);
  var FSN = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var FH = root.FTHELP || (typeof require !== 'undefined' ? require('../connect/ft_help.js') : null);
  var HO = root.FTHOMO || (typeof require !== 'undefined' ? require('../connect/homonym_ui.js') : null);
  var PC = root.FTPC || (typeof require !== 'undefined' ? require('../connect/player_combo.js') : null);   // case « Joueur » unique (Ajouter un joueur)
  // Résultats des matchs (onglet gm, 2026-12-20) : validations et calculs de season/season_core.js (seule définition), lecture des fichiers de season/import_tools.js
  var S = root.FTS || (typeof require !== 'undefined' ? require('../season/season_core.js') : null);
  var IMP = root.FTIMP || (typeof require !== 'undefined' ? require('../season/import_tools.js') : null);
  // Statistiques › Patineurs : importation d'un fichier du jeu (règles de Gabriel du 2026-12-21, maquette docs/maquettes/import_patineurs.html)
  var SKI = root.FTSKIMP || (typeof require !== 'undefined' ? require('./skater_import.js') : null);
  var esc = TX.esc;
  var STORE_KEY = 'ft_entries_v1';
  // icônes des avis (même dessin que connect/grid_input.js) : information, avertissement
  var IC_INFO = '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.9v.1"/></g></svg>';
  var IC_OK = '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.2"/><path d="m5.3 8.2 1.9 1.9 3.6-3.8"/></g></svg>';
  var IC_KEEP = '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></g></svg>';
  var IC_UP = '<svg viewBox="0 0 16 16" aria-hidden="true" width="15" height="15"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10.5V2.8M4.8 5.8 8 2.6l3.2 3.2M2.8 10.5v2.7h10.4v-2.7"/></g></svg>';
  var IC_WARN = '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 2 14.5 13.5h-13z"/><path d="M8 6.5v3.2M8 11.4v.2" stroke-linecap="round"/></g></svg>';

  function makeEntryApp(DATA, store) {
    var skMap = {}, gkMap = {};
    DATA.skaters.forEach(function (p) { skMap[p.id] = p; }); DATA.goalies.forEach(function (p) { gkMap[p.id] = p; });
    var entries = { sk: {}, gk: {}, tm: {}, extra: { sk: {}, gk: {} }, removed: { sk: {}, gk: {} } };
    try { var saved = store && store.get(STORE_KEY); if (saved) entries = JSON.parse(saved); } catch (e) { /* stockage indisponible */ }
    if (!entries || typeof entries !== 'object') entries = {};
    ['sk', 'gk', 'tm'].forEach(function (k) { if (!entries[k]) entries[k] = {}; });   // stockage créé par le transfert des résultats (ft_nav.moveResults : { gm } seul)
    if (!entries.extra) entries.extra = { sk: {}, gk: {} };
    if (!entries.removed) entries.removed = { sk: {}, gk: {} };
    if (!entries.order) entries.order = { sk: {}, gk: {} };
    if (!entries.gm) entries.gm = {};   // Résultats des matchs : gm[saison][n°] = { gf, ga, gt, qual, d, o } (d, o : date et adversaire du calendrier au moment de la saisie)
    var TEAMS = {}; (DATA.teams || []).forEach(function (tm) { TEAMS[tm.en] = tm; });
    var state = { lang: 'fr', tab: 'sk', mode: 0, season: DATA.franchise.current, msg: '' };

    function t(key, short) { var e = DATA.labels[key]; if (!e) return key; var v = e[state.lang] || e.en || [key, key]; return short && v[1] ? v[1] : v[0]; }
    function fmt(k, p) { return TX.fill(t(k), p); }
    function nf(x, d) { return UN.nf(x, d, state.lang); }
    function pct(x) { return x == null ? '—' : nf(x * 100, 1) + ' %'; }
    function mmss(x) { return UN.mmss(x); }   // connect/ft_units.js (seule définition, 2026-12-13)
    function tn(en) { var tm = TEAMS[en]; return tm ? (state.lang === 'fr' && tm.fr ? tm.fr : tm.en) : en; }
    function key() { return state.season + '|' + state.mode; }
    function cols() { return state.tab === 'sk' ? E.SK : state.tab === 'gk' ? E.GK : state.tab === 'gm' ? GM_COLS : (state.mode ? E.TM_PO : E.TM_RS); }
    function isPl() { return state.tab === 'sk' || state.tab === 'gk'; }   // onglets de joueurs (lignes = joueurs) ; Équipe et Résultats des matchs : non
    function seasonLabel(y) { return state.mode === 0 || state.tab === 'gm' ? y + '-' + String((y + 1) % 100).padStart(2, '0') : String(y + 1); }

    // ---- Résultats des matchs (onglet gm ; Gabriel, 2026-12-20 ; maquette docs/maquettes/resultats_matchs.html, plan resultats_matchs_plan.md) ----
    // Lignes : calendrier de la saison (DATA.schedule, saisi dans Début de saison › Calendrier) avec les résultats en attente appliqués. Date, adversaire et
    // lieu en lecture seule ; BP, BC, Type, Qualification saisis ici. Saison régulière seulement.
    var GM_COLS = ['gf', 'ga', 'gt', 'qual'], GM_LBL = { gf: 'stat.gf', ga: 'stat.ga', gt: 'col.game_type', qual: 'col.qual' };
    var RES_K = { W: 'pre.res_w', L: 'pre.res_l', OTL: 'pre.res_otl' }, GT_K = { REG: 'pre.gt_reg', OT: 'pre.gt_ot', SO: 'pre.gt_so' }, Q_K = { POSSIBLE: 'pre.q_pos', CLINCHED: 'pre.q_clinch' };
    var TCODE = {}; (DATA.teams || []).forEach(function (tm) { TCODE[tm.code] = tm; });
    var gmVer = 0, MEMO = {};   // gmVer : change à chaque enregistrement local ou relecture (persist) ; MEMO : calculs coûteux par saison
    function memo(k, f) { var kk = gmVer + '|' + k; if (!(kk in MEMO)) { if (Object.keys(MEMO).length > 400) MEMO = {}; MEMO[kk] = f(); } return MEMO[kk]; }
    function nGames() { return DATA.franchise.games || 82; }
    function homeOf(v) { return v === true ? 'H' : v === false ? 'A' : ''; }
    function codeName(code) { var tm = TCODE[code]; return tm ? (state.lang === 'fr' && tm.fr ? tm.fr : tm.en) : code || ''; }
    function gmEnt(y) { return entries.gm[String(y)] || {}; }
    function gmHasCal(y) { return ((DATA.schedule || {})[String(y)] || []).length > 0; }
    function gmRows(y) {
      return memo('rows|' + y, function () {
        var b = {}, e = gmEnt(y), out = []; ((DATA.schedule || {})[String(y)] || []).forEach(function (x) { b[x[0]] = x; });
        for (var g = 1; g <= nGames(); g++) {
          var x = b[g], r = { game: g, date: x ? x[1] || '' : '', opp: x ? x[2] || '' : '', home: x ? homeOf(x[3]) : '', gf: x && x[4] != null ? String(x[4]) : '', ga: x && x[5] != null ? String(x[5]) : '', gt: x && x[6] ? x[6] : '', qual: x && x[7] ? x[7] : '' };
          r.nocal = !(r.date && r.opp); r.base = { gf: r.gf, ga: r.ga, gt: r.gt, qual: r.qual };
          var o = e[g]; if (o) { GM_COLS.forEach(function (c) { if (o[c] !== undefined) r[c] = o[c]; }); r.pend = true; r.stale = (o.d !== undefined && o.d !== r.date) || (o.o !== undefined && o.o !== r.opp); }   // d / o absents (saisie reprise de l'ancien Calendrier) : calendrier enregistré
          out.push(r);
        }
        return out;
      });
    }
    // alertes des cases de résultat (S.validateResults si season_core la fournit, sinon les alertes de résultat de S.validateSchedule) ;
    // saisie en attente dont le match a changé au calendrier (date ou adversaire), ou n'y est plus : erreur, rien n'est envoyé pour ce match
    function gmAlerts(y) {
      return memo('al|' + y, function () {
        var rows = gmRows(y), ctx = { season: y, myCode: DATA.franchise.code, games: nGames() };
        var all = S.validateResults ? S.validateResults(rows, ctx) : S.validateSchedule(rows, ctx);
        return all.map(function (a, i) { var r = rows[i], out = a.filter(function (x) { return GM_LBL[x.c]; }); if (r.pend && (r.stale || r.nocal)) out.unshift({ c: 'gf', level: 'err', k: 'val.gm_cal_changed', p: [r.game] }); return out; });
      });
    }
    function gmQShown(y) { return state.gmQ != null ? state.gmQ : gmRows(y).some(function (r) { return !!r.qual; }); }
    function gmLayout() { return gmQShown(state.season) ? GM_COLS : ['gf', 'ga', 'gt']; }
    // valeur saisie : BP et BC entiers (vide permis), Type 'REG' / 'OT' / 'SO' (R, P, F…), Qualification 'POSSIBLE' / 'CLINCHED' (P, Q, C…)
    function gmParse(c, raw) {
      if (c === 'gt') return IMP.parseResultType(raw);
      if (c === 'qual') return IMP.parseClinch(raw);
      var s0 = String(raw == null ? '' : raw).trim(); if (s0 === '') return '';
      var v = GIC.num(s0, state.lang); return /^\d{1,2}$/.test(String(v)) ? String(+v) : null;
    }
    function gmSet(g, patch) {
      var y = String(state.season), rows = gmRows(state.season), r = rows[g - 1]; if (!r || r.nocal) return false;
      var e = entries.gm[y] = entries.gm[y] || {}, o = e[g] || { gf: r.gf, ga: r.ga, gt: r.gt, qual: r.qual, d: r.date, o: r.opp };
      Object.keys(patch).forEach(function (c) { o[c] = patch[c]; });
      if (GM_COLS.every(function (c) { return (o[c] || '') === (r.base[c] || ''); })) delete e[g]; else e[g] = o;   // revenu à la valeur enregistrée : plus rien en attente
      if (!Object.keys(e).length) delete entries.gm[y];
      return true;
    }
    function gmGameRes(r) { return S.gameResult(r); }
    // stats d'équipe de la saison régulière tirées des résultats (S.teamFromResults, seule définition) : null tant qu'un match n'a pas de résultat,
    // ou qu'un résultat a une erreur (refusé à l'envoi des Résultats des matchs : rien n'est verrouillé ni envoyé d'après lui, stats-validator 2026-12-20)
    function teamRes(y) { return memo('tr|' + y, function () { if (!S || !S.teamFromResults || gmAlerts(y).some(function (a) { return a.some(function (x) { return x.level === 'err'; }); })) return null; return S.teamFromResults(gmRows(y), nGames()); }); }
    var RES_COLS = ['gp', 'w', 'l', 'otl', 'rw', 'row', 'gf', 'ga', 'hw', 'hl', 'ho', 'aw', 'al', 'ao'];
    function savedTeam(y) { return (DATA.tm || {})[y + '|0'] || null; }
    // colonnes verrouillées de la saison (saison régulière) et écarts avec les stats d'équipe enregistrées : [{ c, old, now }]
    function lockOf(y) { var tr = teamRes(y), o = {}; if (tr) RES_COLS.forEach(function (c) { if (tr[c] != null) o[c] = tr[c]; }); return o; }
    function teamDiffs(y) {
      return memo('df|' + y, function () {
        var lk = lockOf(y), sv = savedTeam(y), out = []; if (!sv) return out;
        Object.keys(lk).forEach(function (c) { var old = sv[E.TM_RS.indexOf(c)]; if (old != null && old !== lk[c]) out.push({ c: c, old: old, now: lk[c] }); });
        return out;
      });
    }
    // valeurs calculées à envoyer : rien d'enregistré, ou une valeur enregistrée différente
    function teamResPending(y) { var lk = lockOf(y), sv = savedTeam(y); if (!Object.keys(lk).length) return false; return !sv || Object.keys(lk).some(function (c) { return sv[E.TM_RS.indexOf(c)] !== lk[c]; }); }
    function soWins(y) { return gmRows(y).filter(function (r) { return S.gameResult(r) === 'W' && S.gameType(r) === 'SO'; }).length; }

    // ---- valeurs : saisies de l'utilisateur d'abord, sinon valeurs de la base ----
    function baseRows(tab) { return (DATA[tab] || {})[key()] || []; }
    function baseRow(tab, pid) { var r = baseRows(tab).filter(function (x) { return x[0] === pid; })[0]; return r || null; }
    function value(tab, pid, c) {
      var ov = entries[tab][key()] && entries[tab][key()][pid] && entries[tab][key()][pid][c];
      if (ov !== undefined) return ov === '' ? null : ov;
      var r = baseRow(tab, pid), list = tab === 'sk' ? E.SK : E.GK, i = list.indexOf(c);
      return r && i >= 0 ? r[i + 1] : null;
    }
    function teamValue(c) {
      var ov = entries.tm[key()] && entries.tm[key()][c];
      if (ov !== undefined) return ov === '' ? null : ov;
      var r = (DATA.tm || {})[key()], i = E.TM_RS.indexOf(c);
      return r && i >= 0 ? r[i] : null;
    }
    function rowValues(pid) { var o = {}; cols().forEach(function (c) { o[c] = value(state.tab, pid, c); }); return o; }
    function rawTeamValues() { var o = {}; (state.mode ? E.TM_PO : E.TM_RS).forEach(function (c) { o[c] = teamValue(c); }); return o; }
    // MJ, V, D, DP : calculés des cases Domicile et Étranger (E.teamFromHomeAway) ; sans elles, valeur enregistrée
    // priorité (2026-12-20) : saison régulière dont chaque match a un résultat → valeurs des Résultats des matchs (verrouillées) ; sinon Domicile / Étranger ; sinon enregistré
    function teamValues() {
      var o = rawTeamValues(), lk = state.mode === 0 ? lockOf(state.season) : {}, h = E.teamFromHomeAway(o, state.mode === 1);
      if (h) Object.keys(E.TM_CALC).forEach(function (c) { if (c in o && !(c in lk)) o[c] = h[c]; });
      Object.keys(lk).forEach(function (c) { o[c] = lk[c]; });
      return o;
    }
    function lockCol(c) { return state.tab === 'tm' && state.mode === 0 && (c in lockOf(state.season)); }
    function calcCol(c) { return state.tab === 'tm' && (!!E.TM_CALC[c] || lockCol(c)); }
    function calcText(c, v) { var x = (v || teamValues())[c]; return x == null ? '—' : nf(x); }

    // ---- alignement présumé d'une saison sans données : joueurs de niveau LNH selon FTROSTER.seasonLevels (saison passée : au dernier match ;
    // saison en cours : à la date de référence, comme l'Analyse de l'effectif ; saisons futures : projection enchaînée), tables de la clé t ----
    var presumed = null;
    function presumedRoster(season) {
      if (!presumed) {
        presumed = {};
        if (DATA.t) {
          var F = DATA.franchise, S = FR.scope(FR.expand(DATA.t), null), L = FR.seasonLevels(S, FR.referenceDate(S, F.first, F.current));
          Object.keys(L).forEach(function (k) { if (L[k] !== 'NHL') return; var p = +k.split('|')[0], y = k.split('|')[1], a = presumed[y] = presumed[y] || []; if (a.indexOf(p) < 0) a.push(p); });
        }
      }
      return presumed[String(season)] || [];
    }
    // ---- liste des lignes de la grille ----
    var prefilledFlag = false;
    // ordre alphabétique par nom de famille, puis par nom complet (demande de Gabriel du 2026-12-15) ; sans nom de famille connu, le nom complet
    function byLastName(map) { return function (a, b) { var x = map[a], y = map[b]; return (x.last || x.name).localeCompare(y.last || y.name, state.lang) || x.name.localeCompare(y.name, state.lang); }; }
    function pidsOf(tab, flag) {
      var map = tab === 'sk' ? skMap : gkMap, list = [];
      baseRows(tab).forEach(function (r) { list.push(r[0]); });
      // alignement présumé (presumedRoster) : toujours affiché, même après un envoi où certains joueurs n'ont aucune statistique ;
      // seul le bouton × (entries.removed) les retire (décision de Gabriel du 2026-12-10). Saison sans données : tout trié par nom de famille.
      var pre = list.length === 0, extraPre = presumedRoster(state.season).filter(function (p) { return map[p] && list.indexOf(p) < 0; });
      if (!pre) extraPre.sort(byLastName(map));
      extraPre.forEach(function (p) { list.push(p); });
      var ex = (entries.extra[tab] || {})[key()] || []; ex.forEach(function (p) { if (list.indexOf(p) < 0) list.push(p); });
      Object.keys(entries[tab][key()] || {}).forEach(function (p) { if (list.indexOf(+p) < 0) list.push(+p); });
      if (pre) list.sort(byLastName(map));
      if (flag) prefilledFlag = pre;
      var rm = removedList(tab); if (rm.length) list = list.filter(function (p) { return rm.indexOf(p) < 0; });
      var ord = (entries.order[tab] || {})[key()];       // ordre choisi à la main (glisser-déposer) : les joueurs ajoutés ensuite se placent à la fin
      if (ord && ord.length) { var pos = {}; ord.forEach(function (p, i) { pos[p] = i; }); var rest = list.filter(function (p) { return pos[p] === undefined; }); list = list.filter(function (p) { return pos[p] !== undefined; }).sort(function (a, b) { return pos[a] - pos[b]; }).concat(rest); }
      return list;
    }
    function pids() { return pidsOf(state.tab, true); }
    // Réordonner : le joueur de la ligne « from » est placé à la position « to » ; l'ordre est conservé sur cet appareil (affichage seulement, rien n'est envoyé)
    function hasOrder() { return isPl() && !!((entries.order[state.tab] || {})[key()] || []).length; }
    function moveRow(from, to) {
      var tab = state.tab; if (!isPl()) return false;
      var ids = pids().slice(); if (from < 0 || from >= ids.length || to < 0 || to >= ids.length || from === to) return false;
      var p = ids.splice(from, 1)[0]; ids.splice(to, 0, p);
      entries.order[tab] = entries.order[tab] || {}; entries.order[tab][key()] = ids; persist(); return true;
    }
    function resetOrder() { if (!isPl()) return; if (entries.order[state.tab]) delete entries.order[state.tab][key()]; persist(); }
    function removedList(tab) { return (entries.removed[tab] || {})[key()] || []; }
    function removedCount() { return !isPl() ? 0 : removedList(state.tab).length; }
    function pidName(r) { var id = pids()[r], m = state.tab === 'sk' ? skMap : gkMap; return id !== undefined && m[id] ? m[id].name : ''; }
    // Retire un joueur de la saison affichée (alignement présumé ou ligne déjà enregistrée) ; la ligne enregistrée est supprimée de la base au prochain envoi
    function needsConfirmRemove(r) { var id = pids()[r]; if (id === undefined) return false; var e = entries[state.tab][key()]; return !!baseRow(state.tab, id) || !!(e && e[id] && Object.keys(e[id]).length); }
    function removePlayer(r) {
      var tab = state.tab; if (!isPl()) return false;
      var p = pids()[r]; if (p === undefined) return false;
      var k = key(); entries.removed[tab] = entries.removed[tab] || {};
      var rl = entries.removed[tab][k] = entries.removed[tab][k] || []; if (rl.indexOf(p) < 0) rl.push(p);
      if (entries[tab][k]) delete entries[tab][k][p];
      if (entries.extra[tab] && entries.extra[tab][k]) entries.extra[tab][k] = entries.extra[tab][k].filter(function (x) { return x !== p; });
      persist(); return true;
    }
    function restoreRemoved() { if (!isPl()) return; if (entries.removed[state.tab]) delete entries.removed[state.tab][key()]; persist(); }

    // valeurs d'équipe calculées des Résultats des matchs (saison régulière) qui diffèrent de la fiche enregistrée : écrites dans entries.tm pour que
    // tous les compteurs (en-tête, menu, barre d'état) les comptent ; entries.tmCalc[saison] garde ce qui a été écrit ainsi, retiré quand la valeur
    // redevient égale à l'enregistré ou que le verrou tombe (résultats incomplets)
    function syncCalc() {
      var cal = entries.tmCalc || {}, ys = {};
      Object.keys(DATA.schedule || {}).concat(Object.keys(cal)).forEach(function (y) { ys[y] = 1; });
      Object.keys(ys).forEach(function (y) {
        var k = y + '|0', lk = lockOf(+y), sv = savedTeam(+y), tm = entries.tm[k] || {}, mine = cal[y] || {}, next = {};
        Object.keys(mine).forEach(function (c) { if (tm[c] === mine[c]) delete tm[c]; });
        Object.keys(lk).forEach(function (c) { var old = sv ? sv[E.TM_RS.indexOf(c)] : null; if (old !== lk[c]) { tm[c] = lk[c]; next[c] = lk[c]; } });
        if (Object.keys(tm).length) entries.tm[k] = tm; else delete entries.tm[k];
        if (Object.keys(next).length) cal[y] = next; else delete cal[y];
      });
      if (Object.keys(cal).length) entries.tmCalc = cal; else delete entries.tmCalc;
    }
    function persist() { gmVer++; syncCalc(); try { store && store.set(STORE_KEY, JSON.stringify(entries)); state.msg = 'ok'; } catch (e) { state.msg = 'err'; } }
    function storageOk() { return state.msg !== 'err'; }
    // valeur refusée : message qui dit comment corriger (moteur commun)
    // mm:ss par match sans matchs joués : la conversion en minutes totales est impossible, on le dit (val.toi_needs_gp)
    function needsGp(r, c, raw) { if (c !== 'toi' && c !== 'min') return false; var pr = parse(c, raw), ids = state.tab === 'tm' ? null : pids(); return !!(pr && pr.m && ids && !E.n(value(state.tab, ids[r], 'gp'))); }
    function mk(c, v) { var o = {}; o[c] = v; return o; }
    function refusal(c, raw, r) { if (state.tab === 'gm') return { ok: false, k: c === 'gt' ? 'val.bad_gt' : c === 'qual' ? 'val.bad_qual' : 'val.bad_score', p: [] }; return { ok: false, k: r !== undefined && needsGp(r, c, raw) ? 'val.toi_needs_gp' : c === 'toi' || c === 'min' ? 'val.bad_toi' : E.DECIMAL[c] ? 'val.bad_decimal' : 'val.bad_int', p: [] }; }
    function parse(c, raw) {
      var s = String(raw == null ? '' : raw).trim();   // nombres : format de la langue de l'écran (FTGIC.num)
      if (s === '') return '';
      var m = /^(\d+):(\d{2})$/.exec(s);
      return { m: m, s: m ? s : GIC.num(s, state.lang) };
    }
    // Enregistre une cellule. toi : « mm:ss » = temps par match, converti en minutes totales
    function setCell(r, c, raw) {
      if (state.tab === 'gm') { if (!GM_LBL[c]) return false; var gv = gmParse(c, raw); if (gv === null || !gmSet(r + 1, mk(c, gv))) return false; persist(); return true; }
      if (calcCol(c)) return false;   // MJ, V, D, DP de l'équipe : calculés ; saison complète : valeurs des Résultats des matchs
      var tab = state.tab, k = key(), ids = tab === 'tm' ? null : pids(), p = ids ? ids[r] : null;
      var pr = parse(c, raw), v;
      if (pr === '') v = '';
      else if (pr.m && (c === 'toi' || c === 'min')) { var gp = E.n(ids ? value(tab, p, 'gp') : null); if (!gp) return false; v = Math.round((+pr.m[1] + pr.m[2] / 60) * gp * 10) / 10; }   // sans MJ : refusé, refusal() explique
      else if (isNaN(pr.s)) return false;
      else v = E.DECIMAL[c] ? Math.round(+pr.s * 10) / 10 : Math.round(+pr.s);
      if (tab === 'tm') { entries.tm[k] = entries.tm[k] || {}; entries.tm[k][c] = v; }
      else { entries[tab][k] = entries[tab][k] || {}; entries[tab][k][p] = entries[tab][k][p] || {}; entries[tab][k][p][c] = v; }
      persist(); return true;
    }
    function applyPaste(r, c, text) {
      var lines = String(text).replace(/\r/g, '').split('\n').filter(function (x) { return x.trim() !== ''; });
      var lay = state.tab === 'gm' ? gmLayout() : E.layout(state.tab, state.mode === 1), c0 = lay.indexOf(c), ids = state.tab === 'tm' ? [0] : state.tab === 'gm' ? gmRows(state.season) : pids(), n = 0;
      lines.forEach(function (line, i) { line.split('\t').forEach(function (cell, j) { var col = lay[c0 + j]; if (c0 < 0 || col === undefined || col.charAt(0) === '@' || calcCol(col) || r + i >= ids.length) return; if (setCell(r + i, col, cell)) n++; }); });
      return n;
    }
    function underContract(id) { return ((DATA.contracted || {})[String(state.season)] || []).indexOf(id) >= 0; }
    // étiquette d'homonyme « Nom (D · 2026-27 – 2030-31) » (connect/homonym_ui.js) : seulement si un autre joueur porte le même nom
    var LBLC = { lang: null, m: {} };
    function plLabel(p) { if (LBLC.lang !== state.lang) LBLC = { lang: state.lang, m: HO.labels(DATA.homo || [], t) }; return LBLC.m[p.id] || p.name; }
    // Joueurs proposés à l'ajout : sous contrat pendant la saison affichée et pas déjà dans la liste
    function addable() { var tab = state.tab; if (!isPl()) return []; var shown = pids(); return (tab === 'sk' ? DATA.skaters : DATA.goalies).filter(function (p) { return underContract(p.id) && shown.indexOf(p.id) < 0; }).map(function (p) { return plLabel(p); }).sort(function (a, b) { return a.localeCompare(b, state.lang); }); }
    // ---- Ajouter un joueur : case « Joueur » unique (FTPC, maquette docs/maquettes/saisie_nom_joueur.html validée le 2026-12-08) ----
    // joueurs proposés : sous contrat pendant la saison affichée (critère gardé, décision 2 de Gabriel), du type de l'onglet ; liste #ft-pl : connect/grid_input.js
    function plCtx(withShown) {
      var tab = state.tab; if (!isPl()) return null;
      var list = tab === 'sk' ? DATA.skaters : DATA.goalies, only = {}; list.forEach(function (p) { if (underContract(p.id)) only[p.id] = 1; });
      if (LBLC.lang !== state.lang) plLabel({ id: null });
      var players = PC.people(list.map(function (p) { return { id: p.id, name: p.name, g: tab === 'gk' ? 'G' : p.pos || p.grp || null }; }), { homo: DATA.homo, labels: LBLC.m });
      // proposés et reconnus : pas les joueurs déjà affichés (comme addable) ; withShown : tous les joueurs sous contrat (nom déjà affiché → sa ligne, voir addPick)
      if (!withShown) { var shown = pids(); Object.keys(only).forEach(function (id) { if (shown.indexOf(+id) >= 0) delete only[id]; }); }
      return { players: players, only: only, date: null, season: state.season, kind: 'closed', offKey: 'entry.not_under_contract', t: t };
    }
    // nom validé (Entrée, Tab, clic, sortie du champ) → résultat du moteur ; un nom inconnu, ambigu ou sans contrat est refusé (bulle sous la case)
    function addPick(name) {
      var tab = state.tab, raw = String(name == null ? '' : name).trim(), res = !isPl() ? { ok: false, k: 'val.bad_player_list', p: [raw] } : PC.resolvePick(raw, plCtx());
      if (isPl() && !res.ok && !res.stay) { var r2 = PC.resolvePick(raw, plCtx(true)); if (r2.ok && r2.pid != null && pids().indexOf(r2.pid) >= 0) res = r2; }   // joueur déjà affiché : on va à sa ligne
      if (!res.ok) { state.addRej = { at: tab + '|' + key(), raw: raw, k: res.k, p: res.p }; if (res.k === 'entry.not_under_contract') say('warn', res.k, res.p); return res; }
      state.addRej = null; if (res.pid == null) return res;
      var p = (tab === 'sk' ? skMap : gkMap)[res.pid];
      var rl = (entries.removed[tab] || {})[key()]; if (rl && rl.indexOf(p.id) >= 0) rl.splice(rl.indexOf(p.id), 1);     // un joueur retiré qu'on rajoute redevient visible
      entries.extra[tab][key()] = entries.extra[tab][key()] || []; if (entries.extra[tab][key()].indexOf(p.id) < 0 && pids().indexOf(p.id) < 0) entries.extra[tab][key()].push(p.id);
      persist(); return res;
    }
    function addPlayer(name) { var r = addPick(name); return !!(r.ok && r.pid != null); }
    function addRej() { var x = state.addRej; return x && x.at === state.tab + '|' + key() ? x : null; }
    // champ « Ajouter un joueur » : combobox de la liste #ft-pl ; refus : texte gardé, bulle .gi-tip (comme une case de grille)
    function addHTML() {
      var rj = addRej();
      return '<label class="gi-host' + (rj ? ' err rej' : '') + '">' + esc(t('entry.add_player')) + '<input id="addp" class="gi-add" value="' + esc(rj ? rj.raw : '') + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ft-pl" autocomplete="off" spellcheck="false" placeholder="' + esc(t('entry.add_player_ph')) + '"' + (rj ? ' aria-invalid="true" aria-describedby="gi-tip-addp"' : '') + '>' +
        (rj ? '<span class="gi-tip" id="gi-tip-addp" role="tooltip"><b>' + GIC.tipIc.err + esc(fmt('entry.rejected_title', [rj.raw])) + '</b>' + esc(fmt(rj.k, rj.p)) + '</span>' : '') + '</label>';
    }
    function reset() { entries = { sk: {}, gk: {}, tm: {}, gm: {}, extra: { sk: {}, gk: {} }, removed: { sk: {}, gk: {} }, order: { sk: {}, gk: {} } }; persist(); }
    // Saisies en attente = LIGNES à envoyer (toutes saisons) : joueurs avec au moins une case saisie, statistiques d'équipe saisies, lignes enregistrées retirées
    function countEntries() {
      var n = 0;
      ['sk', 'gk'].forEach(function (tb) {
        Object.keys(entries[tb]).forEach(function (k) { Object.keys(entries[tb][k]).forEach(function (p) { if (Object.keys(entries[tb][k][p]).length) n++; }); });
        Object.keys(entries.removed[tb] || {}).forEach(function (k) { var base = (DATA[tb] || {})[k] || []; entries.removed[tb][k].forEach(function (p) { if (base.some(function (x) { return x[0] === p; })) n++; }); });
      });
      Object.keys(entries.tm).forEach(function (k) { if (Object.keys(entries.tm[k]).length) n++; });
      Object.keys(entries.gm).forEach(function (y) { n += Object.keys(entries.gm[y]).length; });   // un match par résultat en attente
      // stats d'équipe calculées des Résultats des matchs : déjà dans entries.tm (syncCalc), comptées avec la fiche
      return n;
    }
    // Ctrl+Z : copie des saisies (moteur commun connect/grid_input.js)
    function snapshot() { return JSON.stringify(entries); }
    function restore(s) { try { entries = JSON.parse(s); } catch (e) { return false; } persist(); return true; }

    // ---- calculs par ligne ----
    function skaterGoals() {
      var tot = 0, any = false;
      pidsOf('sk').forEach(function (p) { var g = E.n(value('sk', p, 'g')); if (g !== null) { tot += g; any = true; } });
      return any ? tot : null;
    }
    // 18 patineurs par match : somme des matchs joués attendue (saison régulière terminée = 82 matchs ; sinon matchs de l'équipe saisis)
    function gpCheck() {
      if (state.tab !== 'sk') return null;
      var po = state.mode === 1, tg = E.n(teamValues().gp), games = !po && state.season <= DATA.franchise.current ? E.seasonGames() : tg, sum = 0;
      pidsOf('sk').forEach(function (p) { sum += E.z(value('sk', p, 'gp')); });
      return E.skaterGpCheck(sum, games);
    }
    function extraAlerts() { var c = gpCheck(); return c && !c.ok ? 1 : 0; }
    function alertCount() {
      if (state.tab === 'gm') return gmAlerts(state.season).reduce(function (s0, a) { return s0 + a.length; }, 0);
      var n = extraAlerts(), rowsN = state.tab === 'tm' ? 1 : pids().length;
      for (var r = 0; r < rowsN; r++) n += rowInfo(r).alerts.length;
      return n;
    }
    // Cote globale de départ. Saison régulière : cote de début de saison (Début de saison › Cotes). Séries (Gabriel, 2026-12-21) : cote de
    // fin de la saison régulière de la même saison, saisie en attente comprise (règle de l'Excel) ; à défaut, cote de début de saison.
    function rsEndOa(y, pid) {
      var k = y + '|0', v = null;
      [['sk', E.SK], ['gk', E.GK]].forEach(function (tl) {
        if (v !== null || ((entries.removed[tl[0]] || {})[k] || []).indexOf(pid) >= 0) return;   // ligne retirée en attente : ignorée
        var ov = entries[tl[0]][k] && entries[tl[0]][k][pid] && entries[tl[0]][k][pid].oa;
        if (ov !== undefined) { v = E.n(ov); return; }
        var r = ((DATA[tl[0]] || {})[k] || []).filter(function (x) { return x[0] === pid; })[0];
        if (r && r[tl[1].indexOf('oa') + 1] != null) v = r[tl[1].indexOf('oa') + 1];
      });
      return v;
    }
    function startOa(pid) {
      var e = state.mode === 1 ? rsEndOa(state.season, +pid) : null; if (e !== null) return e;
      var m = (DATA.ratings || {})[String(state.season)], v = m ? m[String(pid)] : undefined; return v === undefined || v === null ? null : v;
    }
    function oaPair(pid, v) { var st = startOa(pid), en = E.n(v.oa); return [st === null ? '—' : nf(st), st !== null && en !== null ? nf((st + en) / 2, 1) : '—']; }
    function rowInfo(r) {
      var tab = state.tab, po = state.mode === 1, v, d, al;
      if (tab === 'gm') { var gr = gmRows(state.season)[r]; return { derived: [gr ? gmGameRes(gr) : null], alerts: gmAlerts(state.season)[r] || [] }; }
      if (tab === 'sk') { var id = pids()[r]; v = rowValues(id); d = E.skaterDerived(v); al = E.validateSkater(v, po); return { derived: [nf(d.pts), pct(d.shotPct), mmss(d.toiPerGame), pct(d.foPct)].concat(oaPair(id, v)), alerts: al }; }
      if (tab === 'gk') { var gid = pids()[r]; v = rowValues(gid); d = E.goalieDerived(v); al = E.validateGoalie(v, po); return { derived: [nf(d.ga), FSTAT.fmtSvPct(d.svPct, state.lang), nf(d.gaa, 2), nf(d.pts)].concat(oaPair(gid, v)), alerts: al }; }
      v = teamValues(); d = E.teamDerived(v, po); al = E.validateTeam(v, po, skaterGoals(), state.season < DATA.franchise.current);
      return { derived: [po ? '—' : nf(d.pts), po ? '—' : pct(d.ptsPct), pct(d.ppPct), pct(d.pkPct), nf(d.gfpg, 2), nf(d.gapg, 2)], alerts: al };
    }

    function alertsText(al) { return al.map(function (a) { return t(E.LBL[a.c] || a.c, true) + ' : ' + fmt(a.k, a.p); }).join('\n'); }
    function cellClass(al, c) { var m = al.filter(function (a) { return a.c === c; }); return m.some(function (a) { return a.level === 'err'; }) ? ' err' : m.length ? ' warn' : ''; }
    // bulle du message de la case (maquette 4j) : FTGIC.cellTip, seule définition ; même bulle après un recalcul de la ligne (patch)
    function cellTip(al, c, r) { return GIC.cellTip(al.filter(function (a) { return a.c === c; }), GIC.tipId(r, c), function (a) { return fmt(a.k, a.p); }, esc); }

    function inputCell(r, c, val, al) {
      var shown = val == null ? '' : String(val), tp = cellTip(al, c, r);
      return '<td class="ci' + cellClass(al, c) + '"><input class="cell" inputmode="decimal" autocomplete="off" data-r="' + r + '" data-c="' + c + '" value="' + esc(shown) + '" aria-label="' + esc(t(E.LBL[c] || c)) + '"' + tp.attrs + '>' + tp.tip + '</td>';
    }
    // case verrouillée (valeur des Résultats des matchs) : point neutre (variante A) ; valeur qui remplacera l'enregistré : .chg, icône et infobulle
    function lockCell(c, v) {
      var n = nGames(), d = teamDiffs(state.season).filter(function (x) { return x.c === c; })[0];
      var tip = fmt('entry.tm_src', [n, n]) + (d ? ' — ' + fmt('entry.tm_diff_cell', [nf(d.old), nf(d.now)]) : '');
      return '<td class="num d lk' + (d ? ' chg' : '') + '" data-src="games" data-calc="' + c + '"' + (d ? ' data-old="' + d.old + '"' : '') + ' title="' + esc(tip) + '">' + (d ? '<span class="chg-ic">' + IC_WARN + '</span>' : '') + esc(calcText(c, v)) + '</td>';
    }
    var HOME = ['hw', 'hl', 'ho'];
    function groupRow(lay) {          // onglet Équipe : « DOMICILE » et « ÉTRANGER » au-dessus de leurs trois colonnes
      var h = '<tr class="grp"><th></th>', i = 0;
      while (i < lay.length) {
        var c = lay[i];
        if (c === 'hw' || c === 'aw') { var home = c === 'hw', n = 0; while (i + n < lay.length && ['hw', 'hl', 'ho', 'aw', 'al', 'ao'].indexOf(lay[i + n]) >= 0 && (HOME.indexOf(lay[i + n]) >= 0) === home) n++; h += '<th class="grp" colspan="' + n + '" title="' + esc(t(home ? 'stat.home' : 'stat.away')) + '">' + esc(t(home ? 'stat.home' : 'stat.away', true)) + '</th>'; i += n; }
        else { h += '<th></th>'; i++; }
      }
      return h + '<th></th></tr>';
    }
    // icône Fiche après le nom (revue 4g) : hors de la tabulation (Tab va de case en case) ; au clavier, « / » trouve le joueur
    function cardIcon(tab, pid, name) {
      var SH = typeof window !== 'undefined' && window.FT_PAGE ? window.FTSHELL : null; if (!SH || tab === 'tm') return '';
      var lb = esc(fmt('nav.open_card', [name]));
      return '<a class="ft-card" data-pid="' + pid + '" href="' + esc(SH.cardHref(pid, tab === 'gk' ? 'G' : 'F')) + '" tabindex="-1" aria-label="' + lb + '" title="' + lb + '">' + SH.icon('card') + '</a>';
    }
    // ---- Résultats des matchs : rendu ----
    function gmDate(d) { if (!d) return ''; var q = String(d).split('-'); try { return new Intl.DateTimeFormat(state.lang === 'en' ? 'en-CA' : 'fr-CA', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.UTC(+q[0], +q[1] - 1, +q[2])); } catch (e) { return d; } }
    function gmLogo(code) { var L = root.FTLOGO, c = (DATA.tcol || {})[code] || [], tm = TCODE[code] || {}; return L && code ? L.chip(code, { c1: c[0], c2: c[1], custom: tm.logo, esc: esc, noCode: true, cls: 'tlogo' }) : ''; }
    function gmVenue(h) { return h === 'H' ? t('pre.venue_home', true) : h === 'A' ? t('pre.venue_away', true) : ''; }
    function rsChip(res) { return res ? '<span class="rs" data-rs="' + res + '" title="' + esc(t(RES_K[res])) + '">' + esc(t(RES_K[res], true)) + '</span>' : ''; }
    function gmShown(c, v) { return c === 'gt' ? (v ? t(GT_K[v], true) : '') : c === 'qual' ? (v ? t(Q_K[v], true) : '') : v == null ? '' : String(v); }
    function gmInput(r, row, c, al) {
      var tp = cellTip(al, c, r), cls = c === 'gt' ? ' gty' + (!row.gt && S.gameType(row) === 'REG' ? ' ded' : '') : c === 'qual' ? ' qst' : ' sc';
      var ph = c === 'gt' ? (row.gt ? '' : S.gameType(row) === 'REG' ? t('pre.gt_reg', true) : t('pre.gt_ph')) : c === 'qual' ? (row.qual ? '' : t('pre.q_ph')) : '';
      return '<td class="ci' + cellClass(al, c) + (c === 'gt' ? ' gty' : c === 'qual' ? ' qst' : ' sc') + '"><input class="cell' + cls + '" inputmode="' + (c === 'gf' || c === 'ga' ? 'numeric' : 'text') + '" autocomplete="off" data-r="' + r + '" data-c="' + c + '"' + (c === 'qual' ? ' data-v="' + esc(row.qual || '') + '"' : '') +
        ' value="' + esc(gmShown(c, row[c])) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' aria-label="' + esc(t(GM_LBL[c]) + ' · ' + fmt('gm.next_go', [row.game])) + '"' + tp.attrs + '>' + tp.tip + '</td>';
    }
    function gmGridHTML() {
      var y = state.season, rows = gmRows(y), als = gmAlerts(y), lay = gmLayout(), body = '', tot = 0;
      rows.forEach(function (row, r) {
        var al = als[r] || []; tot += al.length;
        body += '<tr data-row="' + r + '" class="' + (row.nocal ? 'nocal' : '') + (row.qual ? ' qrow' : '') + '"><td class="ro num gno">' + row.game + '</td>' +
          (row.nocal ? '<td class="ro" colspan="3">' + esc(t('gm.nocal_row')) + '</td>' :
            '<td class="ro dt">' + esc(gmDate(row.date)) + '</td><td class="ro opp" data-opp="' + esc(row.opp) + '">' + gmLogo(row.opp) + esc(codeName(row.opp)) + '</td><td class="ro vn">' + esc(gmVenue(row.home)) + '</td>') +
          lay.map(function (c) { return row.nocal ? '<td class="na' + (c === 'gf' ? ' gf' : '') + '"></td>' : gmInput(r, row, c, al); }).join('') +
          '<td class="ro rsc" data-r="' + r + '">' + rsChip(row.nocal ? null : gmGameRes(row)) + '</td>' +
          '<td class="al" data-al="1" title="' + esc(alertsText(al)) + '">' + (al.length ? '<span class="badge' + (al.some(function (a) { return a.level === 'err'; }) ? ' bad' : '') + '">' + al.length + '</span>' : '') + '</td></tr>';
      });
      var head = '<tr class="grps"><th colspan="4" data-g="cal" title="' + esc(t('gm.grp_cal')) + '">' + esc(t('gm.grp_cal', true)) + '</th><th colspan="' + (lay.length + 1) + '" data-g="res" title="' + esc(t('gm.grp_res')) + '">' + esc(t('gm.grp_res', true)) + '</th><th></th></tr>' +
        '<tr class="cols"><th class="num gno" title="' + esc(t('col.game')) + '">' + esc(t('col.game', true)) + '</th><th>' + esc(t('col.date', true)) + '</th><th>' + esc(t('col.opponent', true)) + '</th><th class="vn" title="' + esc(t('col.venue')) + '">' + esc(t('col.venue', true)) + '</th>' +
        lay.map(function (c) { return '<th class="' + (c === 'gt' ? 'gty' : c === 'qual' ? 'qst' : 'num sc' + (c === 'gf' ? ' gf' : '')) + '" title="' + esc(t(GM_LBL[c])) + '">' + esc(t(GM_LBL[c], true)) + '</th>'; }).join('') +
        '<th class="rsh d" title="' + esc(t('col.game_result') + ' · ' + t('entry.calc_tag')) + '">' + esc(t('col.game_result', true)) + '</th><th></th></tr>';
      return { html: '<div class="scroll" id="scrollmain"><table class="grid games" id="grid" aria-label="' + esc(t('nav.t.stats.games')) + '"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: tot };
    }
    function recText(a) { return a.join('-'); }
    // résumé : fiche, PTS, MJ, VR, VRP, BP et BC (sans le but gagnant des fusillades), DIFF, domicile, étranger, puis la qualification si la colonne est affichée
    function gmSumHTML(rows) {
      var s0 = S.resultSummary(rows), n = rows.filter(function (r) { return !r.nocal; }).length, df = s0.gf - s0.ga; if (!s0.gp) return '';
      var it = function (k, v, tip, aria) { return '<span title="' + esc(tip || t(k)) + '"><span class="k">' + esc(t(k, true)) + '</span><b' + (aria ? ' aria-label="' + esc(aria) + '"' : '') + '>' + esc(v) + '</b></span>'; };
      var h = '<p class="rs-sum" data-w="' + s0.w + '" data-l="' + s0.l + '" data-otl="' + s0.otl + '" data-rw="' + s0.rw + '" data-row="' + s0.row + '">' +
        '<span class="rec" title="' + esc(t('pre.res_sum_rec')) + '"><span class="k">' + esc(t('pre.res_sum_rec', true)) + '</span><b aria-label="' + esc(fmt('std.h.rec_aria', [s0.w, s0.l, s0.otl])) + '">' + recText([s0.w, s0.l, s0.otl]) + '</b></span>' +
        it('stat.pts', String(s0.pts)) + it('stat.gp', fmt('pre.res_sum_gp', [s0.gp, n])) + it('stat.rw', String(s0.rw)) + it('stat.row', String(s0.row)) + '<span class="sep" aria-hidden="true"></span>' +
        it('stat.gf', String(s0.gf), t('pre.res_gf_tip')) + it('stat.ga', String(s0.ga)) + it('stat.gd', (df > 0 ? '+' : df < 0 ? '\u2212' : '') + Math.abs(df)) + (s0.home.concat(s0.away).some(function (x) { return x > 0; }) ? '<span class="sep" aria-hidden="true"></span>' +   // aucun lieu connu au calendrier : pas de fiches Domicile / Étranger à 0-0-0
        it('std.rec_home', recText(s0.home), null, fmt('std.h.rec_aria', s0.home)) + it('std.rec_away', recText(s0.away), null, fmt('std.h.rec_aria', s0.away)) : '') + '</p>';
      if (gmQShown(state.season)) {
        var qg = rows.filter(function (r) { return r.qual === 'CLINCHED'; })[0], np = rows.filter(function (r) { return r.qual === 'POSSIBLE'; }).length;
        h += '<p class="q-sum" data-q="' + (qg ? qg.game : '') + '" data-p="' + np + '"><span class="k">' + esc(t('pre.q_col')) + '</span><b>' + esc(qg ? fmt('pre.q_sum', [qg.game, gmDate(qg.date)]) : t('pre.q_sum_none')) + '</b><span>' + esc(fmt(np === 1 || (np === 0 && state.lang !== 'en') ? 'pre.q_sum_p_1' : 'pre.q_sum_p', [np])) + '</span></p>';
      }
      return h;
    }
    // haut de l'onglet : résumé, prochain match sans résultat, saison complète, matchs pas encore au calendrier
    function gmTopHTML() {
      var y = state.season, rows = gmRows(y), cal = rows.filter(function (r) { return !r.nocal; }), h = '', sm = gmSumHTML(rows);
      if (sm) h += '<div class="summary sched-sum">' + sm + '</div>';
      var nx = null; for (var i = 0; i < rows.length; i++) if (!rows[i].nocal && !gmGameRes(rows[i])) { nx = rows[i]; break; }
      var cl = '<a class="lnk" href="preseason.html#schedule">' + esc(t('gm.cal_link')) + '</a>';
      if (nx) h += '<div class="gm-next"><span class="k">' + esc(t('gm.next')) + '</span><b>' + esc(fmt('gm.next_txt', [nx.game, gmDate(nx.date), gmVenue(nx.home), codeName(nx.opp)])) + '</b><button type="button" class="btn" data-act="gm-go" data-go="' + (nx.game - 1) + '">' + esc(fmt('gm.next_go', [nx.game])) + '</button>' + cl + '</div>';
      else if (teamRes(y)) { var nd = teamDiffs(y).length; h += '<p class="gm-done" data-diff="' + nd + '">' + IC_INFO + '<span>' + esc(t('gm.done')) + (nd ? ' <span class="w">' + esc(fmt('gm.done_diff', [nd])) + '</span>' : '') + ' <a href="stats.html#team" data-act="gm-team">' + esc(t('gm.done_go')) + '</a></span></p>'; }
      var nc = rows.length - cal.length; if (nc && cal.length) h += '<p class="note muted">' + esc(fmt('gm.nocal_sum', [nc])) + ' ' + cl + '</p>';
      if (!cal.some(function (r) { return gmGameRes(r); }) && cal.length) h += '<p class="note muted">' + esc(t('gm.nores')) + '</p>';
      return h;
    }
    function gmEmptyHTML() {
      return '<div class="ft-empty" data-state="nocal"><p class="lead">' + esc(fmt('gm.empty_h', [seasonLabel(state.season)])) + '</p><p>' + esc(t('gm.empty')) + '</p><a class="btn" href="preseason.html#schedule">' + esc(t('gm.empty_go')) + '</a></div>';
    }
    // ---- importation des résultats (IMP.mapResults : association par date, lignes en désaccord refusées une à une ; rien n'est enregistré avant « Appliquer ») ----
    var WHY = { opp: 'imp.gm_issue_opp', venue: 'imp.gm_issue_venue', date: 'imp.gm_issue_date', score: 'val.bad_score', gt: 'val.bad_gt', qual: 'val.bad_qual' };
    function stageImport(matrix, file) {
      var y = state.season, res = IMP.mapResults(matrix, { schedule: gmRows(y).filter(function (r) { return !r.nocal; }).map(function (r) { return { game: r.game, date: r.date, opp: r.opp, home: r.home }; }), season: y, teams: DATA.teams || [], order: state.lang === 'fr' ? 'dmy' : 'mdy' });
      state.gmImp = { file: file, season: y, res: res }; return res;
    }
    function stageImportError(file, msg) { state.gmImp = { file: file, season: state.season, err: msg }; }
    function applyImport() {
      var im = state.gmImp; if (!im || !im.res || im.season !== state.season) return 0; var n = 0;
      (im.res.rows || []).forEach(function (x) { var p = {}; GM_COLS.forEach(function (c) { if (x[c] !== undefined && x[c] !== null) p[c] = String(x[c]); }); if (gmSet(x.game, p)) n++; });
      state.gmImp = null; persist(); return n;
    }
    function gmImpHTML() {
      var im = state.gmImp; if (!im || im.season !== state.season) return '';
      var h = '<section class="imp-box gm" aria-live="polite"><h4>' + esc(t('imp.gm_title')) + ' · ' + esc(im.file || '') + '</h4>';
      if (im.err || (im.res && im.res.ok === false)) return h + '<p class="bad">' + esc(t('imp.no_columns')) + '</p><div class="acts left"><button class="btn ghost" data-act="gm-imp-cancel">' + esc(t('imp.cancel')) + '</button></div></section>';
      var r = im.res || {}, ok = (r.rows || []).length, bad = r.refused || [];
      h += '<p>' + esc(fmt('imp.gm_summary', [ok + bad.length, seasonLabel(im.season), ok, bad.length])) + '</p><p class="vn-note">' + esc(t('imp.gm_keep')) + '</p>' + (r.venueNote ? '<p class="vn-note" data-n="' + r.venueNote + '">' + esc(fmt('imp.gm_venue_note', [r.venueNote])) + '</p>' : '');
      if (bad.length) h += '<p class="warn">' + IC_WARN + esc(t('imp.gm_refused')) + '</p><table class="imp-prev"><thead><tr><th>' + esc(t('col.date', true)) + '</th><th>' + esc(t('imp.gm_col_cal')) + '</th><th>' + esc(t('imp.gm_col_file')) + '</th><th>' + esc(t('imp.gm_col_why')) + '</th></tr></thead><tbody>' +
        bad.map(function (x) { return '<tr class="ref"><td>' + esc(x.date ? gmDate(x.date) : String(x.line == null ? '' : '#' + x.line)) + '</td><td>' + esc(x.cal == null ? '' : String(x.cal)) + '</td><td class="diff">' + esc(x.file == null ? '' : String(x.file)) + '</td><td class="why"><span>' + IC_WARN + esc(fmt(WHY[x.why] || 'imp.gm_issue_date', [x.cal == null ? '' : String(x.cal)])) + '</span></td></tr>'; }).join('') + '</tbody></table>';
      return h + '<div class="acts left">' + (ok ? '<button class="btn" data-act="gm-imp-apply">' + esc(fmt('imp.apply', [seasonLabel(im.season)])) + '</button>' : '') + '<button class="btn ghost" data-act="gm-imp-cancel">' + esc(t('imp.cancel')) + '</button></div></section>';
    }
    // ---- importation des patineurs (SKI.mapSkaters ; rien n'est enregistré avant « Importer dans … » ; un joueur déjà saisi n'est jamais remplacé) ----
    var SK_EVENTS = 'roster.html#trades';   // joueur inconnu : à créer dans Effectif (décision de Gabriel du 2026-12-21)
    var skS = null;
    function skTables() { if (!skS && DATA.t && FR) skS = FR.scope(FR.expand(DATA.t), null); return skS; }
    // déjà saisi pour la saison et le moment affichés : ligne enregistrée, ou une valeur en attente
    function skHasData(pid) {
      if (baseRow('sk', pid)) return true;
      var e = entries.sk[key()] && entries.sk[key()][pid];
      return !!(e && Object.keys(e).some(function (c) { return e[c] !== '' && e[c] != null; }));
    }
    function stageSkImport(matrix, file) {
      var res = SKI.mapSkaters(matrix, { players: DATA.skaters, S: skTables(), season: state.season, mode: state.mode, hasData: skHasData });
      state.skImp = { file: file, season: state.season, mode: state.mode, res: res, applied: false }; return res;
    }
    function stageSkImportError(file, msg) { state.skImp = { file: file, season: state.season, mode: state.mode, err: msg }; }
    function applySkImport() {
      var im = state.skImp; if (!im || !im.res || im.applied || im.season !== state.season || im.mode !== state.mode) return 0;
      var k = key(), n = 0;
      (im.res.rows || []).forEach(function (x) {
        if (skHasData(x.pid)) return;   // saisi entre l'aperçu et l'application : gardé
        entries.sk[k] = entries.sk[k] || {}; entries.sk[k][x.pid] = {};
        Object.keys(x.vals).forEach(function (c) { entries.sk[k][x.pid][c] = x.vals[c]; });
        var rl = (entries.removed.sk || {})[k]; if (rl) entries.removed.sk[k] = rl.filter(function (p) { return p !== x.pid; });
        n++;
      });
      im.applied = true; im.done = n; persist(); return n;
    }
    function skRowOf(pid) { return pidsOf('sk').indexOf(pid); }
    function skWhy(m) {
      var p = m.why === 'invalid' ? [t(m.p[0])] : m.why === 'bad' ? [t(E.LBL[m.p[0]] || m.p[0], true), m.p[1]] : m.p;
      return '<b>' + esc(fmt('imp.sk_why_' + m.why, p)) + '</b><span>' + esc(fmt('imp.sk_fix_' + m.why, p)) + '</span>';
    }
    function skManTable(man) {
      return '<div class="imp-wrap"><table class="imp-prev sk"><thead><tr><th class="ln">' + esc(t('imp.sk_col_line')) + '</th><th>' + esc(t('imp.sk_col_who')) + '</th><th>' + esc(t('imp.sk_col_why')) + '</th><td aria-hidden="true"></td></tr></thead><tbody>' +
        man.map(function (m) {
          var known = m.pid != null, who = esc(known ? m.name : m.file) + (known && m.file !== m.name ? '<span class="as">' + esc(fmt('imp.sk_file_as', [m.file])) + '</span>' : '');
          var act = m.why === 'unknown' ? '<a class="btn small" href="' + SK_EVENTS + '">' + esc(t('imp.sk_events')) + '</a>'
            : known && skRowOf(m.pid) >= 0 ? '<button type="button" class="btn small" data-act="sk-imp-go" data-pid="' + m.pid + '" aria-label="' + esc(t('imp.sk_go') + ' : ' + m.name) + '">' + esc(t('imp.sk_go')) + '</button>' : '';
          return '<tr data-why="' + m.why + '" data-line="' + m.line + '"><td class="ln">' + m.line + '</td><td class="plf">' + who + '</td><td class="why">' + skWhy(m) + '</td><td class="go">' + act + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    function skImpHTML() {
      var im = state.skImp; if (state.tab !== 'sk' || !im || im.season !== state.season || im.mode !== state.mode) return '';
      var head = '<h4 id="sk-imp-h" tabindex="-1">' + esc(t('imp.sk_title')) + ' <span class="f">' + esc(im.file || '') + '</span></h4>', sl = esc(seasonLabel(im.season));
      if (im.err || !im.res || im.res.ok === false) return '<section class="imp-box sk" data-state="bad" aria-labelledby="sk-imp-h">' + head + '<p class="bad">' + esc(t('imp.sk_no_columns')) + '</p><div class="acts left"><button type="button" class="btn ghost" data-act="sk-imp-cancel">' + esc(t('imp.cancel')) + '</button></div></section>';
      var r = im.res, ok = r.rows.length, kept = r.kept.length, man = r.manual.length;
      if (im.applied) return '<section class="imp-box sk" data-state="done" aria-labelledby="sk-imp-h">' + head + '<p class="ok">' + IC_OK + '<span>' + esc(fmt('imp.sk_done', [im.done])) + '</span></p>' +
        (man ? '<h5>' + IC_WARN + esc(fmt('imp.sk_done_man', [man])) + '</h5>' + skManTable(r.manual) : '') +
        '<div class="acts left"><button type="button" class="btn ghost" data-act="sk-imp-close">' + esc(t('imp.sk_close')) + '</button></div></section>';
      var tally = '<ul class="imp-tally">' + [['ok', ok, IC_OK], ['kept', kept, IC_KEEP], ['man', man, IC_WARN]].map(function (x) {
        return '<li data-k="' + x[0] + '" data-n="' + x[1] + '">' + x[2] + '<span><b>' + x[1] + '</b> ' + esc(t('imp.sk_t_' + x[0])) + '</span></li>'; }).join('') + '</ul>';
      var h = '<section class="imp-box sk" data-state="preview" aria-labelledby="sk-imp-h">' + head + '<p class="lead">' + esc(fmt('imp.sk_read', [r.count, seasonLabel(im.season)])) + '</p>' + tally + '<p class="vn-note">' + esc(t('imp.sk_keep')) + '</p>';
      if (man) h += '<h5>' + IC_WARN + esc(fmt('imp.sk_man_h', [man])) + '</h5>' + skManTable(r.manual);
      h += r.rows.filter(function (x) { return x.note; }).map(function (x) { return '<p class="imp-chk" data-pid="' + x.pid + '">' + IC_INFO + '<span>' + esc(fmt('imp.sk_chk', [x.name, x.note.p[0], x.note.p[1]])) + '</span></p>'; }).join('');
      var VC = ['gp', 'g', 'a', 'pts', 'pm', 'pim', 's'];
      if (ok) h += '<details class="imp-more" data-imp="ok"><summary>' + esc(t('imp.sk_ok_h')) + ' <span class="n">(' + ok + ')</span></summary><div class="imp-wrap"><table class="imp-prev vals"><thead><tr><th>' + esc(t('ui.player')) + '</th>' +
        VC.map(function (c) { var lk = c === 'pts' ? 'stat.pts' : E.LBL[c]; return '<th class="num" title="' + esc(t(lk)) + '">' + esc(t(lk, true)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        r.rows.map(function (x) { var v = x.vals, z = function (c) { return v[c] == null ? '' : v[c]; }; return '<tr' + (x.note ? ' class="chk"' : '') + '><td>' + esc(x.name) + '</td><td class="num">' + z('gp') + '</td><td class="num">' + z('g') + '</td><td class="num">' + z('a') + '</td><td class="num d">' + ((v.g || 0) + (v.a || 0)) + '</td><td class="num">' + (v.pm > 0 ? '+' : '') + z('pm') + '</td><td class="num">' + z('pim') + '</td><td class="num">' + z('s') + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
      if (kept) h += '<details class="imp-more" data-imp="kept"><summary>' + esc(t('imp.sk_kept_h')) + ' <span class="n">(' + kept + ')</span></summary><p>' + esc(t('imp.sk_kept_p')) + '</p><ul class="names">' +
        r.kept.map(function (x) { return '<li>' + esc(x.name) + '</li>'; }).join('') + '</ul></details>';
      if (!ok) h += '<p class="vn-note">' + esc(t('imp.sk_none')) + '</p>';
      return h + '<div class="acts left">' + (ok ? '<button type="button" class="btn" data-act="sk-imp-apply">' + esc(fmt('imp.apply', [seasonLabel(im.season)])) + '</button>' : '') +
        '<button type="button" class="btn ghost" data-act="sk-imp-cancel">' + esc(t('imp.cancel')) + '</button></div></section>';
    }
    // ---- Statistiques › Équipe : note de source, légende, avis des écarts (saison régulière) ----
    function srcNoteHTML() {
      if (state.tab !== 'tm' || state.mode !== 0) return '';
      var y = state.season, tr = teamRes(y), rows = gmRows(y), n = nGames();
      if (tr) { var nv = tr.hw == null ? rows.filter(function (r) { return !r.nocal && !r.home; }).length : 0;   // lieu inconnu pour nv matchs : fiches Domicile / Étranger restent à saisir
        return '<div class="src-note" data-n="' + n + '">' + IC_INFO + '<p>' + esc(fmt('entry.tm_src_note', [n])) + ' <a href="stats.html#games" data-act="gm-open">' + esc(t('entry.tm_src_go')) + '</a>' +
          (nv ? '</p><p class="src-venue" data-n="' + nv + '">' + esc(fmt('entry.tm_src_venue', [nv])) : '') + '</p></div>'; }
      var pl = rows.filter(function (r) { return gmGameRes(r); }).length;
      return pl ? '<p class="note muted src-part" data-n="' + pl + '">' + esc(fmt('entry.tm_src_partial', [pl, n])) + ' <a href="stats.html#games" data-act="gm-open">' + esc(t('entry.tm_src_go')) + '</a></p>' : '';
    }
    function lockKeyHTML() { return Object.keys(state.tab === 'tm' && state.mode === 0 ? lockOf(state.season) : {}).length ? '<p class="lk-key"><span><i class="mk" aria-hidden="true"></i>' + esc(t('entry.tm_key_lock')) + '</span><span><i class="band" aria-hidden="true"></i>' + esc(t('entry.calc_tag')) + '</span></p>' : ''; }
    function diffHTML() {
      if (state.tab !== 'tm' || state.mode !== 0) return '';
      var y = state.season, d = teamDiffs(y); if (!d.length) return '';
      var g = d.filter(function (x) { return x.c === 'gf'; })[0], so = soWins(y);
      return '<section class="src-diff" data-n="' + d.length + '" aria-labelledby="src-diff-h"><h3 id="src-diff-h">' + IC_WARN + esc(t('entry.tm_diff_h')) + '</h3><table><thead><tr><th>' + esc(t('entry.tm_diff_stat')) + '</th><th>' + esc(t('entry.tm_diff_old')) + '</th><th>' + esc(t('entry.tm_diff_new')) + '</th></tr></thead><tbody>' +
        d.map(function (x) { return '<tr data-c="' + x.c + '"><td>' + esc(t(E.LBL[x.c])) + '</td><td class="old">' + esc(nf(x.old)) + '</td><td class="new">' + esc(nf(x.now)) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<p>' + esc(t('entry.tm_diff_body')) + '</p>' + (g && so && g.old - g.now === so ? '<p>' + esc(fmt('entry.tm_diff_so', [so])) + '</p>' : '') + '</section>';
    }
    function gridHTML() {
      if (state.tab === 'gm') return gmGridHTML();
      var tab = state.tab, po = state.mode === 1, lay = E.layout(tab, po), DN = E.DER[tab], body = '', alertsTotal = extraAlerts();
      var rowsN = tab === 'tm' ? 1 : pids().length;
      for (var r = 0; r < rowsN; r++) {
        var info = rowInfo(r), v = tab === 'tm' ? teamValues() : rowValues(pids()[r]);
        alertsTotal += info.alerts.length;
        var plain = tab === 'tm' ? tn(DATA.franchise.name) : (tab === 'sk' ? skMap : gkMap)[pids()[r]].name;
        var pos = tab === 'sk' ? ' <span class="muted">' + esc(t('pc.' + skMap[pids()[r]].pos) === 'pc.' + skMap[pids()[r]].pos ? skMap[pids()[r]].pos : t('pc.' + skMap[pids()[r]].pos)) + '</span>' : '';
        var rm = tab === 'tm' ? '' : '<button type="button" class="rm" data-rm="' + r + '" title="' + esc(t('entry.remove_player')) + '" aria-label="' + esc(t('entry.remove_player') + ' : ' + plain) + '">×</button>';
        var dh = tab === 'tm' ? '' : '<span class="dh" draggable="true" role="img" data-drag="' + r + '" title="' + esc(t('entry.drag_hint')) + '" aria-label="' + esc(t('entry.drag_hint') + ' : ' + plain) + '">⠿</span>';
        body += '<tr data-row="' + r + '"><th class="pl"><div class="plin">' + dh + '<span class="nm">' + esc(plain) + pos + '</span>' + (tab === 'tm' ? '' : cardIcon(tab, pids()[r], plain)) + rm + '</div></th>' +
          lay.map(function (c) {
            if (c.charAt(0) === '@') { var di = DN.indexOf(c.slice(1)); return '<td class="num d" data-d="' + di + '">' + esc(info.derived[di]) + '</td>'; }
            if (lockCol(c)) return lockCell(c, v);
            if (calcCol(c)) return '<td class="num d" data-calc="' + c + '">' + esc(calcText(c, v)) + '</td>';
            return inputCell(r, c, v[c], info.alerts);
          }).join('') +
          '<td class="al" data-al="1" title="' + esc(alertsText(info.alerts)) + '">' + (info.alerts.length ? '<span class="badge' + (info.alerts.some(function (a) { return a.level === 'err'; }) ? ' bad' : '') + '">' + info.alerts.length + '</span>' : '') + '</td></tr>';
      }
      var head = '<tr class="cols' + (tab === 'tm' ? ' has-grp' : '') + '"><th>' + esc(t(tab === 'tm' ? 'entry.team_stats' : 'ui.player')) + '</th>' + lay.map(function (c) {
        if (c.charAt(0) === '@') { var k = E.DLBL[c.slice(1)]; return '<th class="num d" title="' + esc(t(k) + ' · ' + t(E.LINKED[c.slice(1)] ? 'entry.linked_tag' : 'entry.calc_tag')) + '">' + esc(t(k, true)) + '</th>'; }
        if (lockCol(c)) return '<th class="num d lk" title="' + esc(t(E.LBL[c]) + ' · ' + t('entry.tm_key_lock')) + '">' + esc(t(E.LBL[c], true)) + '</th>';
        if (calcCol(c)) return '<th class="num d" title="' + esc(t(E.LBL[c]) + ' · ' + t('entry.calc_tag')) + '">' + esc(t(E.LBL[c], true)) + '</th>';
        return '<th class="num" title="' + esc(t(E.LBL[c] || c)) + '">' + esc(t(E.LBL[c] || c, true)) + '</th>';
      }).join('') + '<th></th></tr>';
      var orderNote = hasOrder() ? '<p class="note muted">' + esc(t('entry.order_custom')) + ' <button type="button" class="linkbtn" data-act="order-reset">' + esc(t('entry.order_reset')) + '</button></p>' : '';
      var removedNote = removedCount() ? '<p class="note muted">' + esc(fmt('entry.removed_note', [removedCount()])) + ' <button type="button" class="linkbtn" data-act="restore">' + esc(t('entry.restore_removed')) + '</button></p>' : '';
      return { html: removedNote + orderNote + '<div class="scroll-top" id="scrolltop" role="presentation" aria-label="' + esc(t('entry.scroll_top')) + '"><div></div></div><div class="scroll" id="scrollmain"><table class="grid" id="grid" aria-label="' + esc(t('entry.tab_' + state.tab)) + '"><thead>' + (tab === 'tm' ? groupRow(lay) : '') + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: alertsTotal };
    }
    // Aide en contexte (connect/ft_help.js) : bloc de l'onglet actif (« Où trouver », puis ordre, erreurs, alertes), bloc « Pour tous les onglets » replié dessous.
    // Fermée par défaut ; l'état ouvert/fermé est mémorisé dans ft_help_entry. Maquette validée : docs/maquettes/aide_saisie.html.
    var HELP_COLS = {
      sk: { where: ['sk_where', 'where_oa'], order: ['sk_order_1', 'sk_order_2', 'sk_order_3'], errors: ['sk_err_1', 'sk_err_2', 'sk_err_3'], alerts: ['sk_al_gp', 'sk_al_goals', 'sk_al_totals'] },
      gk: { where: ['gk_where', 'where_oa'], order: ['gk_order_1', 'gk_order_2'], errors: ['gk_err_1', 'gk_err_2', 'gk_err_3'], alerts: ['gk_al_totals'] },
      tm: { where: ['tm_where', 'tm_where_split'], order: ['tm_order_1', 'tm_order_2', 'tm_order_3'], errors: ['tm_err_1', 'tm_err_2', 'tm_err_3'], alerts: ['tm_al_goals', 'tm_al_games'] }
    };
    var HELP_COMMON = ['period', 'prefilled', 'numbers', 'paste', 'badge', 'refused', 'bar'];
    var HELP_GM = { where: ['gm.help_where'], order: ['gm.help_order_1', 'gm.help_order_2', 'gm.help_order_3', 'gm.help_order_4'], errors: ['gm.help_err_1', 'gm.help_err_2', 'gm.help_err_3', 'gm.help_err_4'], alerts: ['gm.help_al_hole', 'gm.help_al_nocal', 'gm.help_al_sum', 'gm.help_al_diff'] };
    function helpHTML() {
      var H = 'entry.help_', gm = state.tab === 'gm', c = gm ? HELP_GM : HELP_COLS[state.tab], k = function (a) { return gm ? a : a.map(function (x) { return H + x; }); };
      return FH.html({
        screen: 'entry', prefix: 'entry.', t: t, esc: esc, defaults: { open: false, common: false },
        top: { h: H + 'h_where', items: k(c.where), lead: true },
        summary: esc(t(gm ? 'gm.hint' : 'entry.hint')), chip: gm ? t('nav.t.stats.games', true) : t('entry.tab_' + state.tab),
        note: state.tab === 'tm' && state.mode === 1 ? H + 'tm_po' : null,
        cols: [[{ h: H + 'h_order', items: k(c.order), ordered: true }], [{ h: H + 'h_errors', items: k(c.errors), lead: true }], [{ h: H + 'h_alerts', items: k(c.alerts), lead: true }]],
        common: HELP_COMMON.map(function (x) { return H + 'c_' + x; })
      });
    }
    function totalsHTML() {
      if (state.tab === 'gm') return '';
      if (state.tab === 'tm') { var dn = state.mode === 0 && teamResPending(state.season) ? RES_COLS.filter(function (c) { return lockCol(c); }).length : 0; return dn ? '<span class="pend-calc">' + esc(fmt('entry.tm_diff_pend', [teamDiffs(state.season).length || dn])) + '</span>' : ''; }
      var tab = state.tab, ids = pids(), sums = {}, c;
      var show = tab === 'sk' ? ['gp', 'g', 'a', 'pm'] : ['gp', 'w', 'l', 'otl', 'so'];
      show.forEach(function (c2) { sums[c2] = 0; });
      ids.forEach(function (p) { show.forEach(function (c2) { sums[c2] += E.z(value(tab, p, c2)); }); });
      var h = '<span><b>' + esc(t('entry.totals')) + '</b></span>' + show.map(function (c2) { return '<span>' + esc(t(E.LBL[c2], true)) + ' <b>' + nf(sums[c2]) + '</b></span>'; }).join('');
      if (tab === 'sk') {
        var tg = E.n(teamValue('gf')), sg = skaterGoals();
        h += '<span class="' + (tg !== null && sg !== tg ? 'bad' : '') + '">' + esc(t('entry.goals_check')) + ' <b>' + nf(sg) + ' / ' + nf(tg) + '</b></span>';
        var gc = gpCheck(); if (gc) h += '<span class="' + (gc.ok ? '' : 'bad') + '" title="' + esc(fmt('entry.gp_check_hint', [gc.games, nf(gc.expected)])) + '">' + esc(t('entry.gp_check')) + ' <b>' + nf(gc.sum) + ' / ' + nf(gc.expected) + '</b></span>';
      }
      return h;
    }

    function view() {
      var g = gridHTML(), seasons = [];
      for (var y = DATA.franchise.first; y <= DATA.franchise.current + 1; y++) seasons.push(y);
      var opts = seasons.map(function (y) { return '<option value="' + y + '"' + (y === state.season ? ' selected' : '') + '>' + esc(seasonLabel(y)) + '</option>'; }).join('');
      var tabs = ['sk', 'gk', 'gm', 'tm'].map(function (k) { return '<button data-tab="' + k + '" aria-pressed="' + (state.tab === k) + '">' + esc(k === 'gm' ? t('nav.t.stats.games', true) : t('entry.tab_' + k)) + '</button>'; }).join('');
      var gm = state.tab === 'gm', hasCal = gmHasCal(state.season);
      var moments = '<button type="button" data-mode="0"' + GI.radio(state.mode === 0) + '>' + esc(t('entry.moment_rs')) + '</button><button type="button" data-mode="1"' + GI.radio(state.mode === 1) + '>' + esc(t('entry.moment_po')) + '</button>';
      return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(tn(DATA.franchise.name)) + '</div><div class="sub">' + esc(t('entry.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group" aria-label="' + esc(t('ui.language')) + '"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>' +
        '<main class="entry">' + FTP.panel(t, esc, sync) + '<section class="pick">' +
        (typeof window !== 'undefined' && window.FT_PAGE ? '' : '<div class="slicer"><span class="lbl">' + esc(t('entry.type')) + '</span><div class="seg page" role="group" aria-label="' + esc(t('entry.type')) + '">' + tabs + '</div></div>') +   // coquille : onglets dans la rangée commune
        (gm ? '' : '<div class="slicer"><span class="lbl">' + esc(t('entry.period')) + '</span><div class="seg page" role="radiogroup" aria-label="' + esc(t('entry.period')) + '">' + moments + '</div></div>') +   // Résultats des matchs : saison régulière seulement
        '<label>' + esc(t('ui.season')) + '<select id="sn">' + opts + '</select></label>' +
        (isPl() ? addHTML() : '') +
        GI.actions(t, esc, state.tab === 'sk' && SKI ? { before: '<button type="button" class="btn" data-act="sk-import">' + IC_UP + '<span>' + esc(t('imp.sk_button')) + '</span></button><input type="file" id="skfile" accept=".csv,.txt,.xlsx" hidden>' } : gm ? { before: (hasCal ? '<button type="button" class="btn q-col-tg" data-act="gm-q" aria-pressed="' + gmQShown(state.season) + '" title="' + esc(t('pre.q_col_tip')) + '">' + esc(t('pre.q_col')) + '</button>' + (IMP.mapResults ? '<button type="button" class="btn" data-act="gm-import">' + esc(t('imp.gm_button')) + '</button><input type="file" id="gmfile" accept=".csv,.txt,.xlsx" hidden>' : '') : ''), csvSub: 'entry.export_csv_sub_tab' } : undefined) + '</section>' +
        '<section class="card wide">' + (prefilledFlag && isPl() ? '<p class="note">' + esc(t('entry.prefilled')) + '</p>' : '') + helpHTML() +
        (gm ? (hasCal ? gmImpHTML() + '<div id="gmtop">' + gmTopHTML() + '</div>' + g.html : gmEmptyHTML()) : skImpHTML() + srcNoteHTML() + g.html + lockKeyHTML() + diffHTML()) +
        '<div class="foot" id="totals">' + totalsHTML() + '</div>' +   // saisies en attente et alertes : barre d'état du moteur commun (connect/grid_input.js)
        '<p class="note muted">' + esc(t('entry.local_note')) + '</p></section></main>';
    }


    // ---- synchronisation avec Supabase ----
    E.setGames(DATA.franchise.games);
    var sync = { user: null, busy: false, msg: '', level: '' };
    var SK_DB = ['gp', 'g', 'a', 'plus_minus', 'pim', 'shots', 'gwg', 'ppg', 'ppp', 'shg', 'shp', 'toi_minutes', 'fow', 'fot', 'hits', 'blocks', 'giveaways', 'takeaways', 'oa_end'];
    var GK_DB = ['gp', 'w', 'l', 'otl', 'so', 'saves', 'shots_against', 'minutes', 'pim', 'g', 'a', 'oa_end'];
    var TM_DB_RS = { gp: 'gp', w: 'w', l: 'l', otl: 'otl', rw: 'rw', row: 'row_', gf: 'gf', ga: 'ga', ppg: 'ppg', tpp: 'pp_opportunities', shga: 'shga', ppga: 'ppga', tsh: 'times_shorthanded', shgf: 'shgf', hw: 'home_w', hl: 'home_l', ho: 'home_otl', aw: 'away_w', al: 'away_l', ao: 'away_otl' };
    var NOT_NULL = { gp: 1, g: 1, a: 1, plus_minus: 1, pim: 1, shots: 1, gwg: 1, ppg: 1, ppp: 1, shg: 1, shp: 1, w: 1, l: 1, otl: 1, so: 1 };
    function dbVal(db, v) { return v == null || v === '' ? (NOT_NULL[db] ? 0 : null) : v; }
    // Lignes à envoyer pour l'onglet courant : seulement celles qui ont des saisies, complétées par les valeurs de la base
    // Résultats des matchs : une opération « update » par match en attente (match : saison, n°, date et adversaire vus à la saisie ; set : les 4 colonnes de résultat) ;
    // les colonnes du calendrier ne sont jamais écrites (plan db-architect, 2026-12-20) ; un match dont le calendrier a changé n'est pas envoyé (erreur)
    // Envoi des Résultats des matchs (décision de Gabriel, 2026-12-20) : une opération update par match en attente ; saison complète et sans erreur
    // (teamRes non null) dont les stats d'équipe enregistrées diffèrent : le même lot écrit la ligne RS de team_season_stats (MJ, V, D, DPR, VR, VRP, BP, BC ;
    // domicile et étranger seulement si tous les lieux sont connus ; supériorité numérique jamais touchée). Saison d'origine historique : refusé (out.hist)
    var TEAM_PUSH = ['gp', 'w', 'l', 'otl', 'rw', 'row', 'gf', 'ga'], TEAM_PUSH_VN = ['hw', 'hl', 'ho', 'aw', 'al', 'ao'];
    function gmTeamRow(y, fid) {
      var tr = teamRes(y); if (!tr || !teamResPending(y)) return null;
      var row = { franchise_id: fid, season: y, game_type: 'RS' };
      TEAM_PUSH.concat(tr.hw != null ? TEAM_PUSH_VN : []).forEach(function (c) { row[TM_DB_RS[c]] = tr[c]; });
      return row;
    }
    function gmOps(y, fid) {
      var rows = gmRows(y), als = gmAlerts(y), out = { errors: 0, ops: [], games: [], team: null, hist: false };
      rows.forEach(function (r, i) {
        if (!r.pend) return; var err = (als[i] || []).filter(function (a) { return a.level === 'err'; }).length; out.errors += err; if (err) return;
        var res = S.gameResult(r);
        out.ops.push({ op: 'update', table: 'schedule_game', match: { season: y, game_no: r.game, game_date: r.date, opponent_code: r.opp },
          set: { goals_for: res ? +r.gf : null, goals_against: res ? +r.ga : null, result_type: res ? S.gameType(r) : null, clinch_status: res && (r.qual === 'POSSIBLE' || r.qual === 'CLINCHED') ? r.qual : null } });
        out.games.push(r.game);
      });
      var tr = out.errors ? null : gmTeamRow(y, fid);
      if (tr && (DATA.tmHist || []).indexOf(y) >= 0) out.hist = true;
      else if (tr) { out.team = tr; out.ops.push({ op: 'upsert', table: 'team_season_stats', conflict: 'franchise_id,season,game_type', rows: [tr] }); }
      return out;
    }
    function pushPayload(franchiseId) {
      var tab = state.tab, gt = state.mode ? 'PO' : 'RS', out = { errors: 0, rows: [], table: null, conflict: null, deletes: [] };
      if (tab === 'gm') { var go = gmOps(state.season, franchiseId); out.table = 'schedule_game'; out.errors = go.errors; out.ops = go.ops; out.games = go.games; out.team = go.team; out.hist = go.hist; return out; }
      if (tab === 'sk' || tab === 'gk') {
        var list = tab === 'sk' ? E.SK : E.GK, dbc = tab === 'sk' ? SK_DB : GK_DB, ids = Object.keys(entries[tab][key()] || {});
        out.table = tab === 'sk' ? 'skater_season_stats' : 'goalie_season_stats'; out.conflict = 'franchise_id,player_id,season,game_type';
        ids.forEach(function (p) {
          var v = {}; list.forEach(function (c) { v[c] = value(tab, +p, c); });
          var al = tab === 'sk' ? E.validateSkater(v, state.mode === 1) : E.validateGoalie(v, state.mode === 1); out.errors += al.filter(function (a) { return a.level === 'err'; }).length;
          var row = { franchise_id: franchiseId, player_id: +p, season: state.season, game_type: gt, origin: 'franchise' }; list.forEach(function (c, i) { row[dbc[i]] = dbVal(dbc[i], v[c]); });
          var os = startOa(+p); if (os !== null) row.oa_start = os;
          out.rows.push(row);
        });
        removedList(tab).forEach(function (p) { if (baseRow(tab, p)) out.deletes.push({ table: out.table, match: { player_id: +p, season: state.season, game_type: gt, origin: 'franchise' } }); });   // franchise_id imposé par ft_apply_batch
      } else {
        var tv = teamValues(), has = Object.keys(entries.tm[key()] || {}).length > 0 || (state.mode === 0 && teamResPending(state.season));   // valeurs calculées des Résultats des matchs à enregistrer
        out.table = 'team_season_stats'; out.conflict = 'franchise_id,season,game_type';
        if (has) {
          var al2 = E.validateTeam(tv, state.mode === 1, skaterGoals(), state.season < DATA.franchise.current); out.errors += al2.filter(function (a) { return a.level === 'err'; }).length;
          var row2 = { franchise_id: franchiseId, season: state.season, game_type: gt };
          cols().forEach(function (c) { var d = TM_DB_RS[c]; if (d) row2[d] = dbVal(d, tv[c]); });
          if (state.mode === 1) row2.otl = 0; out.rows.push(row2);
        }
      }
      return out;
    }
    function selectQuery(tab) {
      var gt = state.mode ? 'PO' : 'RS', f = 'season=eq.' + state.season + '&game_type=eq.' + gt;
      if (tab === 'sk') return { table: 'skater_season_stats', q: 'select=player_id,' + SK_DB.join(',') + '&origin=eq.franchise&' + f + '&order=player_id' };
      if (tab === 'gk') return { table: 'goalie_season_stats', q: 'select=player_id,' + GK_DB.join(',') + '&origin=eq.franchise&' + f + '&order=player_id' };
      if (tab === 'gm') return { table: 'schedule_game', q: 'select=game_no,game_date,opponent_code,is_home,goals_for,goals_against,result_type,clinch_status&season=eq.' + state.season + '&order=game_no' };
      return { table: 'team_season_stats', q: 'select=' + E.TM_RS.map(function (c) { return TM_DB_RS[c]; }).join(',') + '&' + f };
    }
    // Remplace la « base » de l'écran par les lignes reçues de Supabase et efface les saisies locales correspondantes
    function applyPulled(tab, rowsIn) {
      var k = key(), dbc = tab === 'sk' ? SK_DB : GK_DB;
      if (tab === 'gm') {   // calendrier relu : même forme que live_data.js:schedOf ; les résultats en attente restent (ceux envoyés ont été retirés par doPush)
        DATA.schedule = DATA.schedule || {};
        DATA.schedule[String(state.season)] = rowsIn.map(function (x) { var g = [x.game_no, x.game_date, x.opponent_code, x.is_home == null ? null : x.is_home]; if (x.result_type) { g.push(x.goals_for, x.goals_against, x.result_type); if (x.clinch_status) g.push(x.clinch_status); } return g; });
        persist(); return rowsIn.length;
      }
      if (tab === 'tm') { var r = rowsIn[0]; if (r) { DATA.tm[k] = E.TM_RS.map(function (c) { var v = r[TM_DB_RS[c]]; return v === undefined ? null : v; }); } else delete DATA.tm[k]; delete entries.tm[k]; }
      else { DATA[tab][k] = rowsIn.map(function (r) { return [r.player_id].concat(dbc.map(function (c) { return r[c] === undefined ? null : r[c]; })); }); delete entries[tab][k];
        // joueurs ajoutés à la main sans statistique : gardés à l'écran (seul × les retire) ; ceux reçus de la base n'en ont plus besoin
        var ex = (entries.extra[tab] || {})[k]; if (ex) { var got = rowsIn.map(function (r) { return r.player_id; }), keep = ex.filter(function (p) { return got.indexOf(p) < 0; }); if (keep.length) entries.extra[tab][k] = keep; else delete entries.extra[tab][k]; } }
      persist(); return rowsIn.length;
    }
    function setPlayers(list) {   // list : [{id, name, last, grp}] depuis la table player (full_name, last_name, position_group)
      skMap = {}; gkMap = {}; DATA.skaters = []; DATA.goalies = [];
      list.forEach(function (p) { var o = { id: p.id, name: p.name, last: p.last || '', pos: p.grp }; if (p.grp === 'G') { gkMap[p.id] = o; DATA.goalies.push(o); } else { skMap[p.id] = o; DATA.skaters.push(o); } });
    }


    function say(level, k, p) { sync.level = level; sync.msg = fmt(k, p); }
    async function doLogin(client, email, pw) {
      sync.busy = true; try { await client.signIn(email, pw); var u = client.user(); sync.user = u ? (u.email || u.id) : null; say('ok', 'sb.connected'); } catch (e) { say('bad', 'sb.failed', [e.message]); } sync.busy = false;
      return !!sync.user;
    }
    function doLogout(client) { client.signOut(); sync.user = null; sync.msg = ''; }
    async function doPull(client, quiet) {
      sync.busy = true;
      try {
        var pl = await client.select('player', 'select=id,full_name,last_name,position_group&origin=eq.franchise&order=full_name'); setPlayers(pl.map(function (p) { return { id: p.id, name: p.full_name, last: p.last_name || '', grp: p.position_group }; }));
        var sq = selectQuery(state.tab), rows = await client.select(sq.table, sq.q), n = applyPulled(state.tab, rows);
        if (!quiet) say('ok', 'sb.pulled', [n]);
      } catch (e) { say('bad', 'sb.failed', [e.message]); }
      sync.busy = false;
    }
    async function doPush(client) {
      sync.busy = true;
      try {
        var fid = await client.ensureFranchise();
        if (fid == null) { say('bad', 'sb.no_franchise'); return false; }
        var pl = pushPayload(fid);
        if (pl.ops) {   // Résultats des matchs : un appel, une opération par match ; un match non écrit (calendrier changé entre-temps) garde sa saisie
          if (pl.errors) { say('bad', 'sb.errors_block'); return false; }
          if (pl.hist) { say('bad', 'sb.gm_team_hist', [seasonLabel(state.season)]); return false; }   // comme chargement_sql.js : rien n'est envoyé
          if (!pl.ops.length) { say('warn', 'sb.nothing'); return false; }
          var rr = await client.rpc('ft_apply_batch', { p_franchise_id: fid, p_ops: pl.ops }), y0 = String(state.season), done0 = 0, ng = pl.games.length;
          (Array.isArray(rr) ? rr : []).forEach(function (x, i) { if (i < ng && x && +x.written > 0 && entries.gm[y0]) { delete entries.gm[y0][pl.games[i]]; done0++; } });
          if (entries.gm[y0] && !Object.keys(entries.gm[y0]).length) delete entries.gm[y0];
          var rt = Array.isArray(rr) ? rr[ng] : null;
          if (pl.team && rt && +rt.written > 0) {   // stats d'équipe écrites : fiche locale à jour (onglet Équipe non relu ici), les valeurs calculées en attente tombent (syncCalc)
            var tk = y0 + '|0', sv = (DATA.tm[tk] || E.TM_RS.map(function () { return null; })).slice();
            E.TM_RS.forEach(function (c, j) { var d = TM_DB_RS[c]; if (d in pl.team) sv[j] = pl.team[d]; }); DATA.tm[tk] = sv;
          }
          persist(); await doPull(client, true);
          var tw = pl.team && rt && +rt.written > 0 ? 1 : 0;
          if (done0 < ng || (pl.team && !tw)) say('warn', 'sb.pushed', [done0 + tw]); else say('ok', 'sb.pushed', [done0 + tw]);
          return done0 + tw > 0;
        }
        if (!pl.rows.length && !pl.deletes.length) { say('warn', 'sb.nothing'); return false; }
        if (pl.errors) { say('bad', 'sb.errors_block'); return false; }
        // un seul appel transactionnel : tout l'envoi réussit ou rien n'est écrit (ft_apply_batch regroupe lui-même les lignes par liste de colonnes)
        var ops = []; if (pl.rows.length) ops.push({ op: 'upsert', table: pl.table, conflict: pl.conflict, rows: pl.rows });
        pl.deletes.forEach(function (d) { ops.push({ op: 'delete', table: d.table, match: d.match }); });
        await client.rpc('ft_apply_batch', { p_franchise_id: fid, p_ops: ops });
        await doPull(client, true); say('ok', 'sb.pushed', [pl.rows.length + pl.deletes.length]);
        return true;
      } catch (e) { var fx = FE.text(e, t); if (fx) { sync.level = 'bad'; sync.msg = fx; } else say('bad', 'sb.failed', [e.message]); return false; } finally { sync.busy = false; }
    }

    // ---- export ----
    // nom du fichier dans la langue de l'écran (2026-12-14) : équipe, page, onglet, saison, saison régulière ou séries
    function csvName() { return FTP.fileName([DATA.franchise.code, t('nav.g.stats'), t('nav.t.stats.' + ({ sk: 'skaters', gk: 'goalies', tm: 'team', gm: 'games' })[state.tab], true), FSN.label(state.season), t(state.mode ? 'ui.playoffs' : 'ui.regular_season')], 'csv'); }
    function csvRows(fid) {   // fid : franchise active (franchise_id des lignes) ; inconnue : vide, jamais 1 en dur (2026-12-08)
      if (fid == null) fid = '';
      var tab = state.tab, k = key(), out = [], list = tab === 'sk' ? E.SK : E.GK;
      if (tab === 'gm') {   // résultats en attente de la saison : colonnes de schedule_game écrites par l'envoi
        out.push('franchise_id,season,game_no,game_date,opponent_code,goals_for,goals_against,result_type,clinch_status');
        gmOps(state.season, fid).ops.forEach(function (o) { if (!o.match) return; var m = o.match, st = o.set; out.push([fid, m.season, m.game_no, m.game_date, m.opponent_code, st.goals_for == null ? '' : st.goals_for, st.goals_against == null ? '' : st.goals_against, st.result_type || '', st.clinch_status || ''].join(',')); });
        return out.join('\r\n') + '\r\n';
      }
      if (tab === 'tm') {   // Équipe (2026-12-14 : sortait avec les colonnes des gardiens) : une ligne de team_season_stats, comme l'envoi (pushPayload)
        var tc = cols().filter(function (c) { return TM_DB_RS[c]; }), tv = teamValues();
        out.push(['franchise_id', 'season', 'game_type', 'origin'].concat(tc.map(function (c) { return TM_DB_RS[c]; })).join(','));
        if (Object.keys(entries.tm[k] || {}).length || (state.mode === 0 && teamResPending(state.season))) out.push([fid, state.season, state.mode ? 'PO' : 'RS', 'franchise'].concat(tc.map(function (c) { var v = state.mode === 1 && c === 'otl' ? 0 : tv[c]; return v == null ? '' : v; })).join(','));
        return out.join('\r\n') + '\r\n';
      }
      var dbc = tab === 'sk' ? SK_DB : GK_DB;
      var head = ['franchise_id', 'player_id', 'season', 'game_type', 'origin'].concat(dbc);
      out.push(head.join(','));
      Object.keys(entries[tab][k] || {}).forEach(function (p) {
        var vals = list.map(function (c) { var v = value(tab, +p, c); return v == null ? '' : v; });
        out.push([fid, p, state.season, state.mode ? 'PO' : 'RS', 'franchise'].concat(vals).join(','));
      });
      return out.join('\r\n') + '\r\n';
    }

    { var s0 = JSON.stringify(entries); syncCalc(); if (JSON.stringify(entries) !== s0) { try { store && store.set(STORE_KEY, JSON.stringify(entries)); } catch (e) { state.msg = 'err'; } } }   // résultats déjà complets à l'ouverture
    return { calcCol: calcCol, calcText: function (c) { return calcText(c); }, season: function () { return state.season; }, setSeason: function (y) { state.season = y; }, doLogin: doLogin, doLogout: doLogout, doPull: doPull, doPush: doPush, sync: sync, pushPayload: pushPayload, state: state, entries: function () { return entries; }, view: view, t: t, setCell: setCell, applyPaste: applyPaste, addPlayer: addPlayer, addPick: addPick, addRejected: function () { return !!addRej(); }, clearAddRej: function () { state.addRej = null; }, plCtx: plCtx, addable: addable, moveRow: moveRow, resetOrder: resetOrder, hasOrder: hasOrder, reset: reset, rowInfo: rowInfo, totalsHTML: totalsHTML,
             gmRows: function () { return gmRows(state.season); }, gmAlerts: function () { return gmAlerts(state.season); }, gmLayout: gmLayout, gmToggleQ: function () { state.gmQ = !gmQShown(state.season); }, teamDiffs: function () { return teamDiffs(state.season); }, lockCol: lockCol,
             gmChip: function (r) { var row = gmRows(state.season)[r]; return row && !row.nocal ? rsChip(gmGameRes(row)) : ''; }, gmTop: gmTopHTML,
             gmCell: function (r, c) { var row = gmRows(state.season)[r] || {}; return { ded: c === 'gt' && !row.gt && S.gameType(row) === 'REG', ph: c === 'gt' ? (row.gt ? '' : S.gameType(row) === 'REG' ? t('pre.gt_reg', true) : t('pre.gt_ph')) : c === 'qual' ? (row.qual ? '' : t('pre.q_ph')) : '', v: row[c] || '', shown: gmShown(c, row[c]) }; },
             stageImport: stageImport, stageImportError: stageImportError, applyImport: applyImport, cancelImport: function () { state.gmImp = null; },
             stageSkImport: stageSkImport, stageSkImportError: stageSkImportError, applySkImport: applySkImport, closeSkImport: function () { state.skImp = null; }, skRowOf: skRowOf, skImpHTML: skImpHTML, setLang: function (l) { state.lang = l; },
             pids: pids, startOa: startOa, alertCount: alertCount, removePlayer: removePlayer, restoreRemoved: restoreRemoved, needsConfirmRemove: needsConfirmRemove, removedCount: removedCount, pidName: pidName, gpCheck: gpCheck, helpHTML: helpHTML, fmt: fmt, csvRows: csvRows, csvName: csvName, countEntries: countEntries, storageOk: storageOk, refusal: refusal, snapshot: snapshot, restore: restore, value: value, cols: cols, alertsText: alertsText, cellTip: cellTip, cellClass: cellClass };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { makeEntryApp: makeEntryApp };

  // ---------- Montage dans la page ----------
  if (typeof document !== 'undefined') {
    var DATA = JSON.parse(document.getElementById('data').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); }, remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    var rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeEntryApp(d, st || ls); }, assemble: FTLIVE.assembleEntry });
    function activeFid() { var c = host && host.client; return c && c.franchiseId ? c.franchiseId() : null; }
    var app = new Proxy({}, { get: function (_, k) { var a = host.app(); return a ? a[k] : undefined; } });
    FH.bind(rootEl);   // aide en contexte : ouvrir/fermer sans redessiner la page
    // sélecteur de l'élément qui a le focus (case, bouton d'action, champ à identifiant), pour le retrouver après un dessin
    function focusAt() {
      var a = document.activeElement; if (!a || !rootEl.contains(a)) return null;
      if (a.id) return '#' + a.id;
      if (a.dataset && a.dataset.r != null && a.dataset.c != null) return 'input.cell[data-r="' + a.dataset.r + '"][data-c="' + a.dataset.c + '"]';
      var k = ['data-gi-menu', 'data-act', 'data-mode', 'data-tab'];
      for (var i = 0; i < k.length; i++) if (a.hasAttribute(k[i])) return '[' + k[i] + '="' + a.getAttribute(k[i]) + '"]';
      return null;
    }
    function draw(focus) { host.draw(focus ? 'input.cell[data-r="' + focus[0] + '"][data-c="' + focus[1] + '"]' : null); }
    function patch(r) {
      var tr = rootEl.querySelector('tr[data-row="' + r + '"]'); if (!tr) return;
      var info = app.rowInfo(r), gmt = app.state.tab === 'gm';
      if (gmt) { var rc = tr.querySelector('td.rsc'); if (rc) rc.innerHTML = app.gmChip(r); var top = rootEl.querySelector('#gmtop'); if (top) top.innerHTML = app.gmTop(); }
      tr.querySelectorAll('td.d[data-d]').forEach(function (td) { td.textContent = info.derived[+td.dataset.d]; });
      tr.querySelectorAll('td[data-calc]').forEach(function (td) { td.textContent = app.calcText(td.dataset.calc); });   // MJ, V, D, DP de l'équipe
      // bulle recréée (maquette 4j) ; une valeur toujours refusée retrouve sa bulle .gi-tip et sa classe .rej par le moteur commun (applyRefused)
      tr.querySelectorAll('td.ci').forEach(function (td) {
        var inp = td.querySelector('input'), c = inp.dataset.c, tp = app.cellTip(info.alerts, c, r);
        td.className = 'ci' + app.cellClass(info.alerts, c) + (gmt ? (c === 'gt' ? ' gty' : c === 'qual' ? ' qst' : ' sc') : '');
        if (gmt && (c === 'gt' || c === 'qual')) { var gc = app.gmCell(r, c); inp.placeholder = gc.ph; inp.classList.toggle('ded', !!gc.ded); if (c === 'qual') { inp.dataset.v = gc.v; tr.classList.toggle('qrow', !!gc.v); } if (document.activeElement !== inp) inp.value = gc.shown; }
        [].forEach.call(td.querySelectorAll('.al-tip,.gi-tip'), function (x) { x.remove(); });
        inp.removeAttribute('aria-describedby'); inp.removeAttribute('aria-invalid');
        if (tp.tip) { var m = /aria-describedby="([^"]+)"/.exec(tp.attrs); inp.setAttribute('aria-describedby', m[1]); if (/aria-invalid/.test(tp.attrs)) inp.setAttribute('aria-invalid', 'true'); td.insertAdjacentHTML('beforeend', tp.tip); }
      });
      var al = tr.querySelector('td.al'); al.title = app.alertsText(info.alerts); al.innerHTML = info.alerts.length ? '<span class="badge' + (info.alerts.some(function (a) { return a.level === 'err'; }) ? ' bad' : '') + '">' + info.alerts.length + '</span>' : '';
      var tot = rootEl.querySelector('#totals'); if (tot) tot.innerHTML = app.totalsHTML();
    }
    rootEl.addEventListener('change', function (e) {
      var el = e.target;
      if (el.id === 'sn') { app.state.season = +el.value; app.state.gmQ = null; draw(); }
      else if (el.id === 'gmfile' && el.files && el.files[0]) { readGmImport(el.files[0]).then(function () { el.value = ''; draw(); }); }
      else if (el.id === 'skfile' && el.files && el.files[0]) { readImport(el.files[0], app.stageSkImport, app.stageSkImportError).then(function () { el.value = ''; draw(); skFocus('#sk-imp-h'); }); }
    });
    // Résultats des matchs et Patineurs : fichier Excel (.xlsx) ou CSV lu par season/import_tools.js, aperçu avant « Importer dans … »
    async function readImport(file, stage, stageErr) {
      var name = file.name || '';
      try {
        var matrix;
        if (/\.xlsx$/i.test(name)) matrix = await FTIMP.readXlsx(await file.arrayBuffer());
        else if (/\.xls$/i.test(name)) { stageErr(name, 'xls'); return; }
        else matrix = FTIMP.parseCSV(await file.text());
        stage(matrix, name);
      } catch (err) { stageErr(name, String(err && err.message || err)); }
    }
    function readGmImport(file) { return readImport(file, app.stageImport, app.stageImportError); }
    // focus après le dessin (aperçu ouvert : son titre ; fermé : le bouton Importer)
    function skFocus(sel) { var el = rootEl.querySelector(sel); if (el && el.focus) el.focus(); }
    // cases Type et Qualification à une touche (comme le Calendrier, season/grid_engine.js) : Type R/T → Rég., P/O → Prol., F/S → Fus. ;
    // Qualification P → Possible, Q / C → Qualifiée ; Espace passe à la valeur suivante ; Suppr ou Retour arrière vide la case
    var ONE_KEY = { gty: { parse: function (k) { return FTIMP.parseResultType(k); }, next: { REG: 'OT', OT: 'SO' }, first: 'REG', keys: { t: 'REG', o: 'OT', s: 'SO' } }, qst: { parse: function (k) { return FTIMP.parseClinch(k); }, next: { POSSIBLE: 'CLINCHED' }, first: 'POSSIBLE', keys: {} } };
    function oneKey(e, el) {
      var kind = el && el.classList ? (el.classList.contains('gty') ? 'gty' : el.classList.contains('qst') ? 'qst' : '') : '';
      if (!kind || app.state.tab !== 'gm' || el.dataset.r === undefined || e.altKey || e.ctrlKey || e.metaKey) return false;
      var K = ONE_KEY[kind], k = e.key, rr = +el.dataset.r, cc = el.dataset.c, cur = (app.gmRows()[rr] || {})[cc] || '', v;
      if (k === ' ' || k === 'Spacebar') v = K.next[cur] || K.first;
      else if (k === 'Delete' || k === 'Backspace') v = '';
      else if (k.length === 1) { var pv = K.keys[k.toLowerCase()] || K.parse(k); if (pv === null || pv === '') return false; v = pv; }
      else return false;
      e.preventDefault(); e.stopPropagation();
      if (v !== cur) gi.edit(function () { app.setCell(rr, cc, v); });
      draw([rr, cc]); return true;
    }
    // clavier, collage, focus, Ctrl+Z et avertissement avant de quitter : moteur commun (connect/grid_input.js)
    var gi = FTGI.attach({ rootEl: rootEl, host: host, adapter: {
      write: function (r, c, raw) { return c.charAt(0) === '@' ? null : app.setCell(r, c, raw) || app.refusal(c, raw, r); },
      // Ajouter un joueur : case « Joueur » unique hors grille (liste #ft-pl) ; l'ajout s'annule par Ctrl+Z
      plCtx: function (el) { return el.id === 'addp' ? app.plCtx() : null; },
      // Échap sur Ajouter un joueur refusé : valeur d'avant (vide) et refus effacé, comme une case de grille
      plCancel: function (el) { if (el.id !== 'addp' || !app.addRejected()) return false; app.clearAddRej(); host.draw('#addp'); return true; },
      plCommit: function (el, how) {
        var res = null; gi.edit(function () { res = app.addPick(el.value); });
        if (res.ok === false && res.stay && how !== 'tab' && how !== 'blur') { host.draw('#addp'); return res; }   // plusieurs joueurs possibles : bulle, le focus reste, le moteur rouvre la liste
        if (how === 'tab' || how === 'blur') { setTimeout(function () { host.draw(focusAt()); }, 0); return res; }   // Tab : le navigateur avance ; on redessine après en gardant le focus où il est arrivé
        var r = res.ok && res.pid != null ? app.pids().indexOf(res.pid) : -1, c0 = E.layout(app.state.tab, app.state.mode === 1).filter(function (c) { return c.charAt(0) !== '@' && !app.calcCol(c); })[0];
        if (r >= 0) draw([r, c0]); else host.draw('#addp');   // choisi : on descend à sa ligne ; refus : la bulle s'affiche sur le champ
        return res;
      },
      t: function (k, sh) { return app.t(k, sh); },
      alerts: function () { return app.alertCount(); },
      storageOk: function () { return app.storageOk(); },
      ctx: function () { return app.state.tab + '|' + app.state.season + '|' + app.state.mode; },
      rows: function () { var n = app.state.tab === 'tm' ? 1 : app.state.tab === 'gm' ? app.gmRows().length : app.pids().length, out = []; for (var i = 0; i < n; i++) out.push(i); return out; },
      cols: function () { return app.state.tab === 'gm' ? app.gmLayout() : E.layout(app.state.tab, app.state.mode === 1); },
      snapshot: function () { return app.snapshot(); }, restore: function (s) { app.restore(s); },
      pending: function () { return app.countEntries ? app.countEntries() : 0; },   // page --lite : aucune app avant la connexion
      patch: function (r) { patch(r); },
      onKey: function (e, el) {   // Alt + flèche : déplace le joueur d'une ligne ; Résultats des matchs : Type et Qualification à une touche
        if (oneKey(e, el)) return true;
        if (!e.altKey || !el.classList || !el.classList.contains('cell') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return false;
        e.preventDefault(); var r = +el.dataset.r, c = el.dataset.c, mv = e.key === 'ArrowDown' ? 1 : -1;
        if (gi.edit(function () { if (FTGI.dirty(el)) app.setCell(r, c, el.value); return app.moveRow(r, r + mv); })) draw([r + mv, c]); return true;
      }
    } });
    // Glisser-déposer : la poignée ⠿ de la cellule du nom déplace le joueur ; Alt + flèche haut / bas fait la même chose au clavier
    var dragFrom = null;
    function rowOf(el) { return el && el.closest ? el.closest('tr[data-row]') : null; }
    rootEl.addEventListener('dragstart', function (e) { var h = e.target.closest && e.target.closest('[data-drag]'); if (!h) return; dragFrom = +h.dataset.drag; try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (x) { /* ignore */ } var tr = rowOf(h); if (tr) tr.classList.add('dragging'); });
    rootEl.addEventListener('dragover', function (e) { if (dragFrom === null) return; var tr = rowOf(e.target); if (!tr) return; e.preventDefault(); rootEl.querySelectorAll('tr.drop-before,tr.drop-after').forEach(function (x) { x.classList.remove('drop-before', 'drop-after'); }); var r = +tr.dataset.row; tr.classList.add(r < dragFrom ? 'drop-before' : 'drop-after'); });
    rootEl.addEventListener('drop', function (e) { if (dragFrom === null) return; var tr = rowOf(e.target), app = host.app(); e.preventDefault(); if (tr && app && gi.edit(function () { return app.moveRow(dragFrom, +tr.dataset.row); })) { dragFrom = null; draw(); } else dragFrom = null; });
    rootEl.addEventListener('dragend', function () { dragFrom = null; rootEl.querySelectorAll('tr.dragging,tr.drop-before,tr.drop-after').forEach(function (x) { x.classList.remove('dragging', 'drop-before', 'drop-after'); }); });
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rm !== undefined) { var rr = +b.dataset.rm; if (app.needsConfirmRemove(rr) && !window.confirm(app.fmt('entry.confirm_remove', [app.pidName(rr)]))) return; gi.edit(function () { app.removePlayer(rr); }); }
      else if (b.dataset.act === 'restore') { gi.edit(function () { app.restoreRemoved(); }); }
      else if (b.dataset.act === 'order-reset') { gi.edit(function () { app.resetOrder(); }); }
      else if (b.dataset.act === 'gm-q') { app.gmToggleQ(); }
      else if (b.dataset.act === 'gm-go') { draw([+b.dataset.go, 'gf']); return; }
      else if (b.dataset.act === 'gm-import') { var fi = rootEl.querySelector('#gmfile'); if (fi) fi.click(); return; }
      else if (b.dataset.act === 'gm-imp-apply') { gi.edit(function () { app.applyImport(); }); }
      else if (b.dataset.act === 'gm-imp-cancel') { app.cancelImport(); }
      else if (b.dataset.act === 'sk-import') { var sf = rootEl.querySelector('#skfile'); if (sf) sf.click(); return; }
      else if (b.dataset.act === 'sk-imp-apply') { gi.edit(function () { app.applySkImport(); }); draw(); skFocus('#sk-imp-h'); return; }
      else if (b.dataset.act === 'sk-imp-cancel' || b.dataset.act === 'sk-imp-close') { app.closeSkImport(); draw(); skFocus('[data-act="sk-import"]'); return; }
      else if (b.dataset.act === 'sk-imp-go') { var rr2 = app.skRowOf(+b.dataset.pid); if (rr2 >= 0) draw([rr2, 'gp']); return; }
      else if (b.dataset.lang) app.state.lang = b.dataset.lang; else if (b.dataset.mode) app.state.mode = +b.dataset.mode; else if (b.dataset.tab) app.state.tab = b.dataset.tab;
      else if (b.dataset.act === 'csv') { FTP.download(app.csvName(), FTP.excelCsv(app.csvRows(activeFid()), app.state.lang), 'text/csv;charset=utf-8'); return; }
      else if (b.dataset.act === 'reset') { if (window.confirm(app.t('entry.confirm_reset'))) app.reset(); else return; }
      else return;
      draw();
    });
    // Barre de défilement des colonnes au-dessus de la grille, synchronisée avec celle du bas
    var syncing = false;
    function syncScroll() {
      var top = rootEl.querySelector('#scrolltop'), main = rootEl.querySelector('#scrollmain'), tbl = rootEl.querySelector('#grid'); if (!top || !main || !tbl) return;
      top.firstChild.style.width = tbl.scrollWidth + 'px'; top.style.display = tbl.scrollWidth > main.clientWidth + 1 ? '' : 'none';
      if (!top.dataset.wired) {
        top.dataset.wired = '1';
        top.addEventListener('scroll', function () { if (syncing) { syncing = false; return; } syncing = true; main.scrollLeft = top.scrollLeft; });
        main.addEventListener('scroll', function () { if (syncing) { syncing = false; return; } syncing = true; top.scrollLeft = main.scrollLeft; });
      }
      top.scrollLeft = main.scrollLeft;
    }
    // absents sous Node (connect/page_vm.js, test_pages_live.js)
    if (typeof MutationObserver !== 'undefined') new MutationObserver(function () { syncScroll(); }).observe(rootEl, { childList: true, subtree: true });
    if (typeof window.addEventListener === 'function') window.addEventListener('resize', syncScroll);
    host.start();
  }
})(typeof window !== 'undefined' ? window : this);
