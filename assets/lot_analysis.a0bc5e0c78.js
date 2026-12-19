/* Logique de la fiche joueur : indépendante de l'interface, testable avec Node. */
(function (root) {
  // Colonnes d'une ligne de statistiques (tableau compact)
  var C = { pid: 0, season: 1, type: 2, gp: 3, g: 4, a: 5, pm: 6, pim: 7, s: 8, ppp: 9, shp: 10,
            toi: 11, fow: 12, fot: 13, hits: 14, bks: 15, gv: 16, tk: 17, age: 18, grp: 19 };   // grp : groupe de poste de la ligne (F/D)
  var MIN_GP_POPULATION = 200;   // population des seuils : carrières de 200 matchs et plus
  var MIN_FACEOFFS = 200;        // % de mises au jeu : au moins 200 mises au jeu

  function sum(rows, f) { var t = 0; for (var i = 0; i < rows.length; i++) t += rows[i][f] || 0; return t; }
  function pct(sorted, p) {
    if (!sorted.length) return null;
    var k = (sorted.length - 1) * p, f = Math.floor(k), c = Math.min(f + 1, sorted.length - 1);
    return sorted[f] + (sorted[c] - sorted[f]) * (k - f);
  }

  // Saisons où chaque famille de statistiques est réellement suivie (les anciennes saisons contiennent des 0)
  function advTracked(r) { return (r[C.hits] || 0) + (r[C.bks] || 0) + (r[C.gv] || 0) + (r[C.tk] || 0) > 0; }
  function toiTracked(r) { return r[C.toi] != null && r[C.toi] > 0; }

  // Les six mesures du profil statistique pour un ensemble de lignes (un joueur, un mode)
  function profile(rows, pos) {
    var gp = sum(rows, C.gp), pts = sum(rows, C.g) + sum(rows, C.a);
    var adv = rows.filter(advTracked), toi = rows.filter(toiTracked);
    var advGP = sum(adv, C.gp), toiGP = sum(toi, C.gp);
    var tk = sum(adv, C.tk), gv = sum(adv, C.gv);
    var fot = sum(rows, C.fot), fow = sum(rows, C.fow);
    var seasons = rows.filter(function (r) { return r[C.gp] > 0; }).length;
    var D = pos === 'D';
    return {
      gp: gp, seasons: seasons,
      ppg: gp ? pts / gp : null,
      puck: tk + gv ? tk / (tk + gv) : null,
      phys: advGP ? (D ? sum(adv, C.hits) : sum(adv, C.hits) + sum(adv, C.bks)) / advGP : null,
      slot4: D ? (advGP ? sum(adv, C.bks) / advGP : null) : (fot >= MIN_FACEOFFS ? fow / fot : null),
      toiPerGame: toiGP ? sum(toi, C.toi) / toiGP : null,
      pmSeason: seasons ? sum(rows, C.pm) / seasons : null
    };
  }

  var KEYS = ['ppg', 'puck', 'phys', 'slot4', 'toiShare', 'pmSeason'];

  // Seuils recalculés à partir des données : médiane, 90e centile, maximum, par poste
  function thresholds(players, rowsByPlayer) {
    var vals = { F: {}, D: {} }, toiMax = { F: 0, D: 0 };
    KEYS.forEach(function (k) { vals.F[k] = []; vals.D[k] = []; });
    // population : par joueur ET groupe de poste de la ligne (un joueur fusionné F/D compte dans chaque groupe pour ses saisons de ce groupe), comme v_radar_thresholds_skater
    var units = []; players.forEach(function (p) { var by = {}; (rowsByPlayer[p.id] || []).forEach(function (r) { if (r[C.type] !== 0) return; var g0 = grpOf(r, p.pos); (by[g0] = by[g0] || []).push(r); }); Object.keys(by).forEach(function (g0) { units.push([g0, by[g0]]); }); });
    units.forEach(function (u) {
      var rs = u[1];
      if (sum(rs, C.gp) < MIN_GP_POPULATION) return;
      var g = u[0], pr = profile(rs, g);
      KEYS.forEach(function (k) { if (k !== 'toiShare' && pr[k] != null) vals[g][k].push(pr[k]); });
      // maximum de temps de glace par match sur une saison d'au moins 20 matchs
      rs.forEach(function (r) { if (r[C.gp] >= 20 && toiTracked(r)) toiMax[g] = Math.max(toiMax[g], r[C.toi] / r[C.gp]); });
    });
    var out = { F: {}, D: {}, toiMax: toiMax };
    ['F', 'D'].forEach(function (g) {
      KEYS.forEach(function (k) {
        if (k === 'toiShare') return;
        var xs = vals[g][k].slice().sort(function (a, b) { return a - b; });
        out[g][k] = { p50: pct(xs, 0.5), p90: pct(xs, 0.9), max: xs[xs.length - 1], min: xs[0], n: xs.length };
      });
      out[g].toiShare = { p50: 0.7, p90: 0.9, max: 1, min: 0, n: 0 };   // part du max de temps de glace : seuils d'origine
    });
    return out;
  }

  // 0 à 50 jusqu'à la médiane, 50 à 90 jusqu'au 90e centile, 90 à 100 jusqu'au maximum
  function score(v, t, lowAnchor) {
    if (v == null || !t || t.p50 == null) return null;
    var lo = lowAnchor == null ? 0 : lowAnchor;
    if (v <= t.p50) return t.p50 === lo ? 50 : Math.max(0, 50 * (v - lo) / (t.p50 - lo));
    if (v <= t.p90) return 50 + 40 * (v - t.p50) / (t.p90 - t.p50);
    return Math.min(100, 90 + 10 * (v - t.p90) / (t.max - t.p90));
  }

  // Scores des six axes d'un joueur
  function radar(rows, pos, th) {
    var g = pos === 'D' ? 'D' : 'F', pr = profile(rows, g), T = th[g];
    var m = {
      ppg: pr.ppg, puck: pr.puck, phys: pr.phys, slot4: pr.slot4,
      toiShare: pr.toiPerGame != null && th.toiMax[g] ? pr.toiPerGame / th.toiMax[g] : null,
      pmSeason: pr.pmSeason
    };
    var out = {};
    KEYS.forEach(function (k) { out[k] = { value: m[k], score: score(m[k], T[k], k === 'pmSeason' ? T[k].min : 0) }; });
    return out;
  }

  // Records de la franchise : meilleur total de carrière et meilleure saison, par mode
  function records(players, rowsByPlayer, type) {
    var career = { gp: [0, null], g: [0, null], a: [0, null], pts: [0, null], pm: [-1e9, null] };
    var season = { gp: [0, null], g: [0, null], a: [0, null], pts: [0, null], pm: [-1e9, null] };
    players.forEach(function (p) {
      var rs = (rowsByPlayer[p.id] || []).filter(function (r) { return r[C.type] === type; });
      if (!rs.length) return;
      var t = { gp: sum(rs, C.gp), g: sum(rs, C.g), a: sum(rs, C.a), pm: sum(rs, C.pm) }; t.pts = t.g + t.a;
      Object.keys(career).forEach(function (k) { if (t[k] > career[k][0]) career[k] = [t[k], p.name]; });
      rs.forEach(function (r) {
        var s = { gp: r[C.gp], g: r[C.g], a: r[C.a], pm: r[C.pm] }; s.pts = s.g + s.a;
        Object.keys(season).forEach(function (k) { if (s[k] > season[k][0]) season[k] = [s[k], p.name]; });
      });
    });
    return { career: career, season: season };
  }

  // Groupe de poste d'une ligne (F/D) ; ligne sans groupe : celui du joueur
  function grpOf(r, pos) { return r[C.grp] === 'D' || r[C.grp] === 'F' ? r[C.grp] : (pos === 'D' ? 'D' : 'F'); }

  // ---- note d'équipe du Match d'ouverture (OpeningNightRoster!P3:P37, poids de Parameters!D21:H31 ; fiche ft-formules) ----
  // Valeurs par défaut de l'Excel ; la base les garde par franchise (migration 84). Un groupe : poids internes des unités
  // (lignes, paires, partant / substitut), soustracteur, multiplicateur, addition et poids global.
  var TEAM_RATING_DEFAULT = {
    F: { weights: [13.3, 10, 6.6, 3.3], size: 3, substractor: 80, multiplier: 2, addition: 80, global: 0.35 },
    D: { weights: [25, 17.5, 7.5], size: 2, substractor: 80, multiplier: 2, addition: 80, global: 0.35 },
    G: { weights: [75, 25], size: 1, substractor: 80, multiplier: 2, addition: 78, global: 0.30 } };
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  // Moyenne des cotes d'une unité, comme MOYENNE : cotes absentes ignorées ; aucune cote -> 0 (SIERREUR).
  function unitAvg(ratings) { var v = (ratings || []).filter(isNum); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; }
  // Note d'un groupe (0-100). units : une liste de cotes par unité, dans l'ordre (ligne 1, 2…).
  // Gardiens (une cote par unité) : un gardien sans cote est ignoré et le poids des autres est ramené à 100
  // (décision du 2026-11-23 ; l'Excel donnait 0 au groupe) ; aucun gardien coté -> 0.
  function groupRating(units, g) {
    var t = 0, wsum = 0;
    for (var i = 0; i < g.weights.length; i++) {
      var u = (units || [])[i] || [];
      if (g.size === 1) { if (isNum(u[0])) { t += u[0] * g.weights[i]; wsum += g.weights[i]; } }
      else t += unitAvg(u) * g.size * g.weights[i];
    }
    if (g.size === 1) { if (!wsum) return 0; t = t * 100 / wsum; }
    return Math.max(Math.min((t / 100 - g.substractor) * g.multiplier + g.addition, 100), 0);
  }
  // roster = { F: [[LW, C, RW] × 4 lignes], D: [[LD, RD] × 3 paires], G: [[partant], [substitut]] } (cotes de la saison).
  // Une case vide (undefined) n'a pas de joueur ; null = joueur aligné sans cote pour la saison : il est ignoré
  // (décision du 2026-11-23) et listé dans out.missing ({ grp, unit, slot }, indices à partir de 0) pour l'avertissement.
  function teamRating(roster, params) {
    var P = params || TEAM_RATING_DEFAULT, r = roster || {}, missing = [];
    ['F', 'D', 'G'].forEach(function (grp) {
      (r[grp] || []).forEach(function (u, i) { (u || []).forEach(function (v, j) { if (v === null) missing.push({ grp: grp, unit: i, slot: j }); }); });
    });
    var out = { F: groupRating(r.F, P.F), D: groupRating(r.D, P.D), G: groupRating(r.G, P.G), missing: missing };
    out.team = P.F.global * out.F + P.D.global * out.D + P.G.global * out.G;
    return out;
  }

  var api = { C: C, sum: sum, profile: profile, thresholds: thresholds, score: score, radar: radar, records: records, KEYS: KEYS, grpOf: grpOf, teamRating: teamRating, TEAM_RATING_DEFAULT: TEAM_RATING_DEFAULT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FT = api;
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

;/* Saisie : colonnes, statistiques dérivées et règles de validation (sans interface, testable avec Node). */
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

;/* Repêchage (phase 4d) : choix détenus, ordre de sélection, valeur des choix, analyse du repêchage. Sans interface, testable avec Node.
   Entrée : les données de la page Repêchage (assembleSeason de connect/live_data.js = season/build_season_data.py) :
     D.franchise { code, first }, D.league { size }, D.standings { saison : [[équipe, rang, PTS, association, division, rang div.]] },
     D.ranks { saison : { équipe : rang de repêchage } }, D.base.lottery { année : [[rang tiré, rang avant loterie, équipe]] },
     D.base.picks { année : [ronde, équipe d'origine, rang global, clé, statut, …, id du joueur] }, D.base.top3,
     D.draft { initial, trades, offers, values, po, board } (voir draftData dans live_data.js).
   Sources Excel : DraftPicks (Q5:V188, LET « Owned picks » ; GetDraftRank, module VBA DraftRanksFunctions), DraftRanks (AH4:BF227 ;
   GetTeamByDraftRank ; rangs des séries H229:AF312), DraftBoard (P6:AE213). Référence en cache : season/fixtures/draft_reference.json. */
(function (root) {
  var FE = typeof module !== 'undefined' && module.exports ? require('../entry/entry_core.js') : root.FTE;   // goalieDerived (SV%, MBA)
  var SEASONS = 25, ROUNDS = 7, PLAYOFF_TEAMS = 16;   // durée d'une franchise (ft_private.franchise_seasons, db/78), rondes, équipes aux séries
  // Repêchage terminé : une saisie datée du 24 juin de l'année du repêchage ou après (seule constante JS ; même coupure que la migration 140,
  // ft_private.draft_reset_blockers : make_date(année, 6, 24)). Effectif › Transactions : avertissement val.pick_draft_over (FTV.pickWarning).
  var DRAFT_DONE = '-06-24';
  function draftDone(year) { return year + DRAFT_DONE; }
  function draftOver(year, date) { return !!date && String(date) >= draftDone(year); }

  // Années de repêchage de la franchise : première saison + 1 à + 25 (DraftPicks!B5 ; ft_private.draft_years).
  function draftYears(first) { var a = []; for (var y = first + 1; y <= first + SEASONS; y++) a.push(y); return a; }

  // Barème par défaut (décision du 2026-11-19, docs/maquettes/pick_value_fit.py) : 0,713 + 99,287 · p^−0,297 · e^(−0,0398 (p − 1)),
  // arrondi au centième. Même formule : ft_private.pick_value_default (db/78), import_xlsm.py pick_value_default.
  function pickValueDefault(p) {
    var x = Number((0.713 + 99.287 * Math.pow(p, -0.297) * Math.exp(-0.0398 * (p - 1))).toPrecision(15));
    return Math.round(x * 100 + 1e-9) / 100;
  }
  // Barème de la franchise (draft_pick_value) ; rang absent : valeur par défaut.
  function valueOf(values) { var m = {}; (values || []).forEach(function (v) { if (v[1] != null) m[v[0]] = +v[1]; }); return function (p) { return p == null ? null : m[p] != null ? m[p] : pickValueDefault(p); }; }

  function key(y, r, t) { return y + '|' + r + '|' + t; }
  // nombre d'équipes de la ligue (32 si inconnu)
  function leagueSize(D) { return (D.league && D.league.size) || 32; }

  // ---- Ordre (DraftRanks) ----
  // Vainqueur d'une série [ronde, association, rang, équipe A, équipe B, victoires A, victoires B] : 4 victoires (seule définition :
  // playoffRanks ci-dessous, records/league_core.js:playoffs) ; null tant que la série n'est pas finie.
  function seriesWinner(x) { return x[5] >= 4 ? x[3] : x[6] >= 4 ? x[4] : null; }
  // Rang des 16 équipes des séries (DraftRanks!C297:C312) : 1 = champion, 2 = finaliste, 3-4 = perdants des finales d'association
  // (le mieux classé en saison d'abord), 5-16 = éliminés aux rondes 1 et 2 : champions de division d'abord (rang div. 1), puis les
  // autres, chacun dans l'ordre du classement (H285:H296). Série gagnée = 4 victoires. null si les séries ne sont pas finies.
  function playoffRanks(series, standing) {
    if (!series || !standing) return null;
    var st = {}; standing.forEach(function (s) { st[s[0]] = { rank: s[1], divWinner: s[5] === 1 }; });
    var out = {}, losers = { 1: [], 2: [], 3: [] }, champ = null, done = true;
    series.forEach(function (x) {
      var a = x[3], b = x[4], w = seriesWinner(x), l = w === a ? b : w === b ? a : null;
      if (!w || !l) { done = false; return; }
      if (x[0] === 4) { champ = w; out[w] = 1; out[l] = 2; } else losers[x[0]].push(l);
    });
    if (!done || !champ || series.length !== 15) return null;
    var byRank = function (a, b) { return (st[a] ? st[a].rank : 99) - (st[b] ? st[b].rank : 99); };
    losers[3].sort(byRank).forEach(function (t, i) { out[t] = 3 + i; });
    var early = losers[1].concat(losers[2]);
    early.filter(function (t) { return st[t] && st[t].divWinner; }).sort(byRank).concat(early.filter(function (t) { return !(st[t] && st[t].divWinner); }).sort(byRank))
      .forEach(function (t, i) { out[t] = 5 + i; });
    return out;
  }
  // Ordre de sélection d'une année (équipe d'origine de chaque rang global), comme GetTeamByDraftRank :
  //   rang r dans la ronde ≤ nombre d'équipes hors séries (taille − 16) : 1re ronde = résultat de la loterie (rang tiré r) ;
  //   rondes suivantes = rang avant la loterie r (sinon rang de repêchage du classement) ;
  //   r > taille − 16 : équipe des séries de rang taille + 1 − r (le champion choisit en dernier).
  // Classement et séries de la saison année − 1. Retour : { year, size, status : 'final' | 'partial' | 'none', picks : [{ overall, round, rank, team }] }.
  function draftOrder(D, year) {
    var n = leagueSize(D), np = n - PLAYOFF_TEAMS, season = String(year - 1);
    // Pas de blocage par la date du jeu (écart voulu avec DraftRanks!AH4, 2026-12-05) : le classement, les séries et la loterie ne sont
    // saisis qu'en fin de saison, donc l'ordre se calcule dès qu'ils existent ('partial' tant qu'il en manque).
    var lot = (D.base && D.base.lottery && D.base.lottery[String(year)]) || [], byPick = {}, byPre = {}, owner = {};
    var dr = {}, rk = (D.ranks && D.ranks[season]) || {}; Object.keys(rk).forEach(function (t) { if (rk[t] != null) dr[rk[t]] = t; });
    // équipe de la loterie (draft_lottery.team_code) = DÉTENTEUR du choix tiré (celle saisie s'il a été échangé, sinon l'équipe du rang
    // tiré : écran Loterie, season/screens_cfg.js lotteryOwner). L'équipe d'ORIGINE est celle du rang avant la loterie (classement) :
    // c'est elle qui fixe l'ordre des rondes 2 à 7 (Gabriel, 2026-12-12 : le 34e choix de San José revient à Calgary, pas à Montréal
    // qui détenait le 1er choix de Calgary). Sans classement, repli sur l'équipe saisie (comportement d'avant).
    lot.forEach(function (l) {
      if (!l[2]) return; var o = (l[1] != null && dr[l[1]]) || l[2];
      byPick[l[0]] = o; if (l[1] != null) byPre[l[1]] = o; if (o !== l[2]) owner[l[0]] = l[2];
    });
    var pr = playoffRanks(D.draft && D.draft.po && D.draft.po[season], D.standings && D.standings[season]), poBy = {};
    if (pr) Object.keys(pr).forEach(function (t) { poBy[pr[t]] = t; });
    var picks = [], known = 0;
    for (var round = 1; round <= ROUNDS; round++) for (var r = 1; r <= n; r++) {
      var t = r <= np ? (round === 1 ? byPick[r] : byPre[r] || dr[r]) || null : poBy[n + 1 - r] || null;
      if (t) known++;
      picks.push(Object.assign({ overall: (round - 1) * n + r, round: round, rank: r, team: t }, round === 1 && r <= np && owner[r] ? { owner: owner[r] } : {}));
    }
    return { year: year, size: n, status: known === picks.length ? 'final' : known ? 'partial' : 'none', picks: picks };
  }
  // Ordre final d'une saison (LeagueResults, type « Final Playoffs », décision de Gabriel du 2026-12-03 : « comme l'Excel ») :
  // 1 à 16 : équipes des séries (playoffRanks : champion, finaliste, finales d'association, puis éliminés aux rondes 1 et 2 ; même ordre
  // que la 1re ronde du repêchage suivant, inversée) ; 17 à taille : non qualifiées, rang AVANT la loterie inversé (LeagueResults!F10 :
  // 33 − rang cherché dans la colonne Lottery de la matrice de loterie ; la pire équipe du classement est la dernière), jamais le choix
  // tiré : draft_lottery.pre_lottery_rank de l'année saison + 1, sinon rang de repêchage du classement (standing.draft_rank, même
  // valeur), sinon rang général (meilleur classement d'abord). Comme draftOrder, sans la date du jeu (draftOrder garde,
  // lui, le choix tiré). Retour : { pos : { équipe : position }, basis : 'lottery' | 'draft_rank' | 'standing' } ;
  // null si les séries ne sont pas finies.
  function finalOrder(D, season) {
    var s = String(season);
    var st = (D.standings && D.standings[s]) || [], pr = playoffRanks(D.draft && D.draft.po && D.draft.po[s], st);
    if (!pr) return null;
    var pos = {}; Object.keys(pr).forEach(function (t) { pos[t] = pr[t]; });
    var nq = st.filter(function (x) { return pos[x[0]] == null; }), lot = (D.base && D.base.lottery && D.base.lottery[String(season + 1)]) || [], byTeam = {}, rk = (D.ranks && D.ranks[s]) || {};
    var byRk = {}; Object.keys(rk).forEach(function (t) { if (rk[t] != null) byRk[rk[t]] = t; });
    // [choix, rang avant la loterie, détenteur] : l'équipe d'origine est celle du rang avant la loterie (voir draftOrder)
    lot.forEach(function (l) { if (l[2] && l[1] != null) byTeam[byRk[l[1]] || l[2]] = l[1]; });
    var all = function (f) { return nq.length && nq.every(function (x) { return f(x[0]) != null; }); };
    var basis = all(function (t) { return byTeam[t]; }) ? 'lottery' : all(function (t) { return rk[t]; }) ? 'draft_rank' : 'standing';
    var key = basis === 'lottery' ? function (x) { return -byTeam[x[0]]; } : basis === 'draft_rank' ? function (x) { return -rk[x[0]]; } : function (x) { return x[1] == null ? 99 : x[1]; };
    nq.slice().sort(function (a, b) { return key(a) - key(b); }).forEach(function (x, i) { pos[x[0]] = PLAYOFF_TEAMS + 1 + i; });
    return { pos: pos, basis: basis };
  }
  // Rang global du choix (année, ronde, équipe d'origine) dans l'ordre (GetDraftRank) ; null si inconnu.
  function overallOf(order, round, team) { for (var i = 0; i < order.picks.length; i++) { var p = order.picks[i]; if (p.round === round && p.team === team) return p.overall; } return null; }

  // ---- Choix détenus (DraftPicks « Owned picks ») ----
  // Registre chronologique : choix de départ (draft_pick_initial), règle par défaut (chaque équipe détient ses propres choix : les
  // nôtres, de la 1re année de repêchage jusqu'à la dernière citée, même au-delà des 25 années des choix de départ), échanges
  // (trade_asset de type choix), compensations des offres hostiles (offre signée : nous cédons les choix ; non alignée : nous les
  // recevons). Écart voulu avec l'Excel : un choix cédé puis récupéré n'est compté qu'une fois (l'Excel l'additionne).
  // Anomalies (signalées, jamais corrigées) : choix cédé sans être détenu, choix reçu déjà détenu, statut « traded » avec un rang.
  function ledger(D) {
    var dd = D.draft || {}, code = D.franchise.code, first = D.franchise.first, held = {}, lost = {}, issues = [], last = first + SEASONS, hist = {}, init = {};
    (dd.trades || []).forEach(function (t) { if (t[3] > last) last = t[3]; }); (dd.offers || []).forEach(function (o) { if (o[2] > last) last = o[2]; });
    var mk = function (y, r, t, o) { return Object.assign({ year: y, round: r, team: t }, o); };
    (dd.initial || []).forEach(function (x) { var k = key(x[0], x[1], x[2]); if (x[3]) init[k] = 1; if (x[3]) held[k] = mk(x[0], x[1], x[2], { via: 'initial', on: null, from: null }); else lost[k] = mk(x[0], x[1], x[2], { via: 'initial', on: null, to: null }); });
    for (var y = first + 1; y <= last; y++) for (var r = 1; r <= ROUNDS; r++) { var k0 = key(y, r, code); if (!held[k0] && !lost[k0]) { held[k0] = mk(y, r, code, { via: 'default', on: null, from: null }); init[k0] = 1; } }
    var ev = [];
    (dd.trades || []).forEach(function (t, i) { ev.push({ on: t[0], i: i, dir: t[2], y: t[3], r: t[4], t: t[5], via: 'trade', who: t[1], id: t[6] == null ? null : t[6] }); });
    (dd.offers || []).forEach(function (o, i) { ev.push({ on: o[0], i: 10000 + i, dir: o[1] === 'unmatched' ? 'in' : 'out', y: o[2], r: o[3], t: o[4], via: 'offer_sheet', who: o[6] == null ? null : o[6], id: o[5] == null ? null : o[5] }); });   // o[6] : équipe de l'offre (141 ; null avant)
    ev.sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : a.i - b.i; });
    ev.forEach(function (e) {
      var k = key(e.y, e.r, e.t);
      (hist[k] = hist[k] || []).push({ dir: e.dir, who: e.who, on: e.on, via: e.via, id: e.id });
      if (e.dir === 'in') {
        if (held[k]) issues.push({ kind: 'in_already_held', year: e.y, round: e.r, team: e.t, on: e.on, via: e.via });
        held[k] = mk(e.y, e.r, e.t, { via: e.via, on: e.on, from: e.who }); delete lost[k];
      } else {
        if (!held[k]) issues.push({ kind: 'out_not_held', year: e.y, round: e.r, team: e.t, on: e.on, via: e.via });
        delete held[k]; lost[k] = mk(e.y, e.r, e.t, { via: e.via, on: e.on, to: e.who });
      }
    });
    var sortP = function (a, b) { return a.year - b.year || a.round - b.round || (a.team < b.team ? -1 : a.team > b.team ? 1 : 0); };
    return { held: Object.keys(held).map(function (k) { return held[k]; }).sort(sortP), lost: Object.keys(lost).map(function (k) { return lost[k]; }).sort(sortP), issues: issues, hist: hist, init: init };
  }
  // Détenteur d'un choix pour l'onglet Ordre : nous ; l'équipe à qui nous l'avons cédé ; null si cédé sans destinataire connu (offre
  // hostile saisie sans équipe, avant la migration 141) ; sinon l'équipe d'origine (seuls les échanges de notre franchise sont saisis : ceux des autres équipes sont inconnus).
  function holderFn(D, L) {
    var h = {}, l = {}; L.held.forEach(function (p) { h[key(p.year, p.round, p.team)] = 1; }); L.lost.forEach(function (p) { l[key(p.year, p.round, p.team)] = p; });
    return function (y, r, t) { var k = key(y, r, t); if (h[k]) return { team: D.franchise.code, mine: true }; if (l[k]) return { team: l[k].to || null, mine: false }; return { team: t, mine: false }; };
  }
  // Rang projeté d'un choix dont l'ordre est inconnu : ordre inverse du dernier classement connu (taille + 1 − rang au classement) ;
  // sans classement : milieu de la ronde (taille / 2, arrondi vers le bas). basis : 'exact' | 'projected' | 'middle'.
  function projectFn(D) {
    var seasons = Object.keys(D.standings || {}).map(Number).sort(function (a, b) { return b - a; }), lastSt = seasons.length ? D.standings[String(seasons[0])] : [], rk = {};
    lastSt.forEach(function (s) { if (s[1] != null) rk[s[0]] = s[1]; });
    var n = leagueSize(D);
    return function (round, team) { var r = rk[team] != null ? n + 1 - rk[team] : null; return r != null ? { overall: (round - 1) * n + r, basis: 'projected' } : { overall: (round - 1) * n + Math.floor(n / 2), basis: 'middle' }; };
  }

  // Rang global d'un choix (seule définition ; Choix détenus et Analyse de l'effectif › Transactions) : rang réel du choix exercé
  // (rec = draft_pick.overall_pick, rang du jeu, quel que soit le statut) ; sinon l'ordre calculé (order : draftOrder) ; sinon le rang projeté
  // (project : projectFn). basis : 'recorded' | 'exact' | 'projected' | 'middle' ; computed : rang calculé (anomalie order_vs_recorded).
  // Ordre partiel (loterie pas encore tirée) : un choix sans rang calculé prend le rang de la même équipe dans une autre ronde de l'ordre
  // (rang avant la loterie), pour ne pas tomber sur un rang déjà attribué ; sinon la projection.
  function sameTeamRank(order, round, team) {
    if (!order || !order.picks.length) return null; var n = order.picks.length / ROUNDS;
    for (var i = 0; i < order.picks.length; i++) { var p = order.picks[i]; if (p.team === team && p.round !== round) return { overall: (round - 1) * n + p.rank, basis: 'projected' }; }
    return null;
  }
  function pickRank(rec, order, project, round, team) {
    var ov = order ? overallOf(order, round, team) : null, pr = rec == null && ov == null ? sameTeamRank(order, round, team) || project(round, team) : null;
    return { overall: rec != null ? rec : ov != null ? ov : pr.overall, basis: rec != null ? 'recorded' : ov != null ? 'exact' : pr.basis, computed: ov };
  }

  // ---- Analyse (DraftBoard) ----
  // Choix de l'équipe (joueurs repêchés par elle, draft_team) et carrière en saison régulière avec l'équipe : P = B + A ; gardiens :
  // SV% et MBA par entry_core.goalieDerived (null sans tirs ou sans minutes ; l'Excel affiche 0, IFERROR).
  function boardPicks(D) {
    return ((D.draft && D.draft.board) || []).map(function (b) {
      var g = b[4] === 'G', o = { player_id: b[0], year: b[1], round: b[2], pick: b[3], pos: b[4], first: b[5], last: b[6], gp: b[7], pos2: b[16] || null, gp_hist: b[17] || 0 };
      if (g) { var d = FE.goalieDerived({ sv: b[13], sa: b[14], min: b[15] }); o.w = b[11]; o.so = b[12]; o.sv_pct = d.svPct; o.gaa = d.gaa; }
      else { o.g = b[8]; o.a = b[9]; o.pts = (b[8] || 0) + (b[9] || 0); o.pm = b[10]; }
      return o;
    });
  }

  // ---- Analyse : filtres communs (Gabriel, 2026-11-23) ----
  // Lignes retenues parmi les choix de l'équipe (boardPicks ou successPicks), pour les tableaux et le tableau des choix de l'Analyse.
  // pos = groupe F / D / G ou poste exact (C, LW, RW, LD, RD, G) ; year ; round (reçus en texte ou en nombre).
  // recent = false retire les deux années de repêchage les plus récentes de la liste (joueurs pas encore eu le temps de jouer) ;
  // since = première année de repêchage retenue : seulement les joueurs repêchés en mode franchise (Gabriel, 2026-11-23, option 1 :
  // le nombre de joueurs repêchés baisse aussi).
  var GROUP = { C: 'F', LW: 'F', RW: 'F', F: 'F', LD: 'D', RD: 'D', D: 'D', G: 'G' };
  function boardRows(picks, f) {
    f = f || {};
    var ys = []; (picks || []).forEach(function (p) { if (ys.indexOf(p.year) < 0) ys.push(p.year); }); ys.sort(function (a, b) { return b - a; });
    var recent = f.recent === false ? ys.slice(0, 2) : [];
    return (picks || []).filter(function (p) {
      if (recent.indexOf(p.year) >= 0) return false;
      if (f.since != null && p.year < f.since) return false;
      if (f.year != null && f.year !== '' && p.year !== +f.year) return false;
      if (f.round != null && f.round !== '' && p.round !== +f.round) return false;
      if (f.pos) { if (f.pos === 'F' || f.pos === 'D' || f.pos === 'G') { if (GROUP[p.pos] !== f.pos) return false; } else if (p.pos !== f.pos) return false; }
      return true;
    });
  }

  // ---- Analyse : valeur réalisée et indicateurs de succès (phase 4h, Gabriel, 2026-12-06 ; gabarit docs/maquettes/archives/4h_repechage_valeur_gabarit.md) ----
  // Niveaux : SEULE définition = v_player_draft_result (résultat retenu de la fiche, 0 / 0,5 / 1 ; db/113), jamais recalculés ici.
  // D.draft.res = [[id, rég., impact, vedette, rég. avec l'équipe, impact avec l'équipe, vedette avec l'équipe, PJ de carrière]] ;
  // D.draft.honors = [[id, coupes, trophées, étoiles, Temple]] (v_player_awards, portée « all ») ; D.draft.rates = [[rang de, rang à | null,
  // régulier, impact, vedette]] (draft_success_rate). res absent (null) = vue non lue : état d'erreur de l'Analyse.
  var YOUNG = 4;   // choix récent : saison en cours − année de repêchage < 4 (compté, hachuré)
  var LEVELS = ['regular', 'impact', 'star'];
  // taux attendus du rang p : [régulier, impact, vedette] ; null hors barème des taux
  function rateOf(rates, p) {
    if (p == null) return null;
    for (var i = 0; i < (rates || []).length; i++) { var r = rates[i]; if (p >= r[0] && (r[1] == null || p <= r[1])) return [+r[2], +r[3], +r[4]]; }
    return null;
  }
  // Clé de conversion : valeur d'un niveau = moyenne du barème V(p) sur les rangs 1 à N, pondérée par le taux attendu du niveau
  // K_L = Σ V(p)·t_L(p) ÷ Σ t_L(p). Suit le barème (draft_pick_value) et les taux ; aucune table de conversion.
  function levelKey(val, rates, N) {
    var K = {};
    LEVELS.forEach(function (L, i) {
      var sw = 0, sv = 0;
      for (var p = 1; p <= N; p++) { var t = rateOf(rates, p); if (!t) continue; sw += t[i]; sv += t[i] * val(p); }
      K[L] = sw ? sv / sw : null;
    });
    return K;
  }
  // Niveaux emboîtés : un niveau supérieur atteint compte aussi pour les niveaux inférieurs. lv = [rég., impact, vedette] (0, 0,5, 1).
  function nestLevels(lv) { if (!lv) return [0, 0, 0]; var a = +lv[0] || 0, b = +lv[1] || 0, c = +lv[2] || 0; return [Math.max(a, b, c), Math.max(b, c), c]; }
  // marches de la clé : [K_rég., K_imp − K_rég., K_ved − K_imp]
  function steps(K) { return [K.regular, K.impact - K.regular, K.star - K.impact]; }
  // Valeur réalisée : Σ niveau emboîté × marche. Jamais joué ou jamais régulier = 0.
  // Ordre de la clé (alerte, Gabriel 2026-12-06) : premier niveau qui vaut moins que celui du dessous, ['impact', 'regular'] ou ['star', 'impact'] ; null si
  // la clé monte (ou est incomplète). Les valeurs restent calculées ; les taux ne se modifient qu'en SQL (draft_success_rate).
  function keyInversion(K) { if (!K || K.regular == null || K.impact == null || K.star == null) return null;
    return K.impact < K.regular ? ['impact', 'regular'] : K.star < K.impact ? ['star', 'impact'] : null; }
  function realizedValue(lv, K) { var e = nestLevels(lv), s = steps(K); return e[0] * s[0] + e[1] * s[1] + e[2] * s[2]; }
  // Valeur attendue du rang p avec la même clé : Σ taux du rang × marche (décision 2 du 2026-12-06). null sans taux.
  function expectedValue(rates, p, K) { var t = rateOf(rates, p), s = steps(K); return t ? t[0] * s[0] + t[1] * s[1] + t[2] * s[2] : null; }

  // Joueurs de l'Analyse enrichis : lv / lvT (niveaux carrière / avec l'équipe, emboîtés), gpc (PJ de carrière, ≥ PJ avec l'équipe),
  // honneurs, valeur attendue et réalisée (null sans rang global ou sans taux : hors du graphique, compté dans les tableaux).
  function successPicks(D, picks) {
    var dd = D.draft || {}, res = {}, hon = {}, rates = dd.rates || [], n = leagueSize(D);
    (dd.res || []).forEach(function (r) { res[r[0]] = r; }); (dd.honors || []).forEach(function (h) { hon[h[0]] = h; });
    var K = levelKey(valueOf(dd.values), rates, ROUNDS * n), cur = D.franchise && D.franchise.current;
    var out = (picks || boardPicks(D)).map(function (p) {
      var r = res[p.player_id], h = hon[p.player_id] || [], lv = nestLevels(r ? r.slice(1, 4) : null), lvT = nestLevels(r ? r.slice(4, 7) : null);
      var e = expectedValue(rates, p.pick, K), ok = e != null && K.regular != null && K.impact != null && K.star != null;   // un niveau sans taux : aucune valeur
      return Object.assign({}, p, { lv: lv, lvT: lvT, gpc: Math.max(r && r[7] != null ? +r[7] : 0, p.gp || 0), cup: +h[1] || 0, trophy: +h[2] || 0, allstar: +h[3] || 0, hof: +h[4] || 0,
        exp: ok ? e : null, real: ok ? realizedValue(lv, K) : null, young: cur != null && cur - p.year < YOUNG });
    });
    return { picks: out, K: K, missing: dd.res == null };
  }
  // Valeur attendue et réalisée par année de repêchage (choix avec rang), cumulées dans l'ordre des années.
  function valueSeries(picks, f) {
    var by = {}, norank = 0;
    boardRows(picks, f).forEach(function (p) {
      if (p.exp == null) { norank++; return; }
      var o = by[p.year] = by[p.year] || { year: p.year, n: 0, exp: 0, real: 0, young: !!p.young }; o.n++; o.exp += p.exp; o.real += p.real;
    });
    var ce = 0, cr = 0;
    var years = Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (y) { var o = by[y]; ce += o.exp; cr += o.real; return Object.assign(o, { cexp: ce, creal: cr }); });
    var old = years.filter(function (o) { return !o.young; }), sum = function (a, k) { return a.reduce(function (s, o) { return s + o[k]; }, 0); };
    return { years: years, exp: ce, real: cr, norank: norank, young: years.filter(function (o) { return o.young; }).map(function (o) { return o.year; }), exp_old: sum(old, 'exp'), real_old: sum(old, 'real') };
  }
  // Carrière (scope 'career') ou avec l'équipe ('team') : joueurs avec ≥ 1 et ≥ 100 PJ, puis niveaux (un niveau à 0,5 = un demi-joueur).
  // % : 0 à 100, null si aucun joueur (jamais 0).
  function careerSummary(picks, f, scope) {
    var rows = boardRows(picks, f), S = { n: rows.length, gp1: 0, gp100: 0, regular: 0, impact: 0, star: 0 };
    rows.forEach(function (p) { var gp = scope === 'team' ? p.gp || 0 : p.gpc, lv = scope === 'team' ? p.lvT : p.lv;
      if (gp >= 1) S.gp1++; if (gp >= 100) S.gp100++; S.regular += lv[0]; S.impact += lv[1]; S.star += lv[2]; });
    ['gp1', 'gp100', 'regular', 'impact', 'star'].forEach(function (k) { S[k + '_pct'] = S.n ? 100 * S[k] / S.n : null; });
    return S;
  }
  // Honneurs (toute la carrière, avant la franchise compris) : joueurs avec ≥ 1 (nombre, %) et total des honneurs.
  function honorsSummary(picks, f) {
    var rows = boardRows(picks, f), S = { n: rows.length };
    ['cup', 'trophy', 'allstar', 'hof'].forEach(function (k) { var pl = 0, tot = 0; rows.forEach(function (p) { if (p[k] > 0) { pl++; tot += p[k]; } }); S[k] = pl; S[k + '_total'] = tot; S[k + '_pct'] = S.n ? 100 * pl / S.n : null; });
    return S;
  }

  // ---- Choix de départ : validation avant l'envoi (mêmes règles que ft_private.initial_pick_error et
  // ft_private.initial_empty_rounds, migration 78) ----
  // picks : [{ year, round, team, owned }] (format de assemble().initial). own : code de l'équipe ; years : années de repêchage ;
  // teams : codes des équipes de la ligue de la franchise (actives ; comme ft_private.in_league, pas toutes les équipes connues). Erreurs : ronde, année, équipe hors ligue, choix d'une autre équipe à « non », doublon.
  // Avertissement (permis, jamais bloquant ; Gabriel, 2026-11-23) : ton choix à « non » et aucun choix détenu dans la même
  // ronde et la même année → val.pick0_none_round.
  function validateInitial(picks, own, years, teams) {
    var errors = [], warnings = [], seen = {}, held = {}, inLeague = {};
    (teams || []).forEach(function (t) { inLeague[t] = 1; });
    var y0 = Math.min.apply(null, years), y1 = Math.max.apply(null, years);
    // Comme ft_save_initial_picks : code en majuscules, « owned » absent = détenu, ronde et année entières (json_int).
    var rows = (picks || []).map(function (p) { return { year: +p.year, round: +p.round, team: String(p.team == null ? '' : p.team).trim().toUpperCase(), owned: p.owned == null ? true : !!p.owned }; });
    rows.forEach(function (p, i) {
      var e = null;
      if (!(Math.floor(p.round) === p.round && p.round >= 1 && p.round <= ROUNDS)) e = 'val.pick0_round';
      else if (!(Math.floor(p.year) === p.year && p.year >= y0 && p.year <= y1)) e = 'val.pick0_year';
      else if (!p.team || !inLeague[p.team]) e = 'val.pick0_team';
      else if (p.team !== own && !p.owned) e = 'val.pick0_not_own';
      else if (seen[key(p.year, p.round, p.team)]) e = 'val.pick0_dup';
      if (e) errors.push({ i: i, key: e, year: p.year, round: p.round, team: p.team });
      seen[key(p.year, p.round, p.team)] = 1;
      if (p.owned && !e) held[p.year + '|' + p.round] = 1;   // une ligne en erreur ne compte pas comme choix détenu
    });
    var warned = {};
    rows.forEach(function (p) {
      var k = p.year + '|' + p.round;
      if (p.team === own && !p.owned && !held[k] && !warned[k]) { warned[k] = 1; warnings.push({ key: 'val.pick0_none_round', year: p.year, round: p.round, team: own }); }
    });
    warnings.sort(function (a, b) { return a.year - b.year || a.round - b.round; });
    return { errors: errors, warnings: warnings };
  }

  // Choix exercés (2026-12-10, seule définition pour Choix détenus, l'anomalie order_vs_recorded et Saisie › Sélections) : ligne de draft_pick
  // par choix (année, ronde, équipe d'origine), tous statuts, la dernière ligne l'emporte ; year : une seule année.
  function exercisedMap(D, year) {
    var m = {}, P = (D.base && D.base.picks) || {};
    Object.keys(P).forEach(function (y) { if (year == null || +y === +year) P[y].forEach(function (p) { m[key(+y, p[0], p[1])] = p; }); });
    return m;
  }
  // Rang enregistré ≠ rang calculé pour un choix détenu (anomalie order_vs_recorded : séries en base à vérifier)
  function rankAnomaly(x, order, project, p) {
    var rec = x && x[2] != null ? x[2] : null, rk = pickRank(rec, order, project, p.round, p.team);
    return { rk: rk, bad: rec != null && rk.computed != null && rec !== rk.computed };
  }

  // ---- Choix détenus (onglet de consultation) : chaque choix passé par l'équipe et son parcours ----
  // Un choix par (année, ronde, équipe d'origine) : détenu au départ (init), mouvements datés (hist : in = acquis de, out = cédé à),
  // détenu aujourd'hui (held), exercé (overall et joueur, depuis draft_pick ; poste secondaire depuis l'Analyse).
  function pickTimeline(D, A) {
    var L = ledger(D), pl = {}, pos2 = {}, out = [], code = D.franchise.code;
    (A || assemble(D)).board.picks.forEach(function (b) { pos2[b.player_id] = b.pos2; });
    pl = exercisedMap(D);
    var heldK = {}; L.held.forEach(function (p) { heldK[key(p.year, p.round, p.team)] = 1; });
    var all = {}; L.held.concat(L.lost).forEach(function (p) { all[key(p.year, p.round, p.team)] = p; });
    Object.keys(all).forEach(function (k) {
      var p = all[k], x = pl[k], used = x && x[4] === 'selected' && x[2] != null;
      out.push({ year: p.year, round: p.round, team: p.team, mine: p.team === code, init: !!L.init[k], hist: (L.hist[k] || []).slice(), held: !!heldK[k] && !used, used: !!(heldK[k] && used),
        overall: used ? x[2] : null, player: used ? ((x[5] || '') + ' ' + (x[6] || '')).trim() : null, pos: used ? x[7] || null : null, player_id: used ? x[x.length - 1] : null, pos2: used ? pos2[x[x.length - 1]] || null : null });
    });
    out.sort(function (a, b) { return a.year - b.year || a.round - b.round || (a.mine ? -1 : b.mine ? 1 : a.team < b.team ? -1 : 1); });
    return out;
  }

  // ---- Assemblage pour la page Repêchage (onglets Choix détenus, Ordre, Analyse) et Point de départ (Choix de départ) ----
  function assemble(D) {
    var L = ledger(D), val = valueOf(D.draft && D.draft.values), holder = holderFn(D, L), project = projectFn(D), orders = {}, years = {};
    var n = leagueSize(D);
    draftYears(D.franchise.first).forEach(function (y) { years[y] = 1; }); L.held.concat(L.lost).forEach(function (p) { years[p.year] = 1; });
    Object.keys(years).forEach(function (y) { orders[y] = draftOrder(D, +y); });
    var exercised = exercisedMap(D);
    var issues = L.issues.slice();
    Object.keys(exercised).forEach(function (k) { var p = exercised[k]; if (p[4] === 'traded' && p[2] != null) issues.push({ kind: 'traded_with_pick', year: +k.split('|')[0], round: p[0], team: p[1], overall: p[2] }); });
    // rang global : celui du choix exercé (draft_pick.overall_pick, rang réel du jeu) s'il existe ; sinon l'ordre calculé ; sinon le rang
    // projeté. Rang calculé ≠ rang enregistré : anomalie order_vs_recorded (séries en base à vérifier).
    var owned = L.held.map(function (p) {
      var x = exercised[key(p.year, p.round, p.team)], an = rankAnomaly(x, orders[p.year], project, p), rk = an.rk, ov = rk.computed;
      if (an.bad) issues.push({ kind: 'order_vs_recorded', year: p.year, round: p.round, team: p.team, overall: x[2], computed: ov });
      return Object.assign({}, p, { overall: rk.overall, basis: rk.basis, computed_overall: ov, value: val(rk.overall),
        status: x ? x[4] : null, player_id: x ? x[x.length - 1] : null });
    });
    // 1re ronde : détenteur saisi à la loterie (p.owner), si nos échanges ne disent rien
    var ordersOut = {}; Object.keys(orders).forEach(function (y) { var o = orders[y]; ordersOut[y] = { status: o.status, picks: o.picks.map(function (p) { var h = p.team ? holder(+y, p.round, p.team) : { team: null, mine: false }; if (p.owner && !h.mine && h.team === p.team) h = { team: p.owner, mine: false }; return { overall: p.overall, round: p.round, rank: p.rank, team: p.team, holder: h.team, mine: h.mine, value: val(p.overall) }; }) }; });
    var values = []; for (var p = 1; p <= ROUNDS * n; p++) values.push({ overall: p, value: val(p), standard: pickValueDefault(p) });
    return { years: draftYears(D.franchise.first), initial: ((D.draft && D.draft.initial) || []).map(function (x) { return { year: x[0], round: x[1], team: x[2], owned: !!x[3] }; }),
             owned: owned, lost: L.lost, issues: issues, orders: ordersOut, values: values, board: { top3: (D.base && D.base.top3) || {}, picks: boardPicks(D) } };
  }

  var api = { ROUNDS: ROUNDS, DRAFT_DONE: DRAFT_DONE, draftDone: draftDone, draftOver: draftOver, draftYears: draftYears, pickValueDefault: pickValueDefault, valueOf: valueOf, seriesWinner: seriesWinner, playoffRanks: playoffRanks, draftOrder: draftOrder, finalOrder: finalOrder, overallOf: overallOf, projectFn: projectFn, pickRank: pickRank, ledger: ledger, boardRows: boardRows, validateInitial: validateInitial, YOUNG: YOUNG, rateOf: rateOf, levelKey: levelKey, nestLevels: nestLevels, realizedValue: realizedValue, keyInversion: keyInversion, expectedValue: expectedValue, successPicks: successPicks, valueSeries: valueSeries, careerSummary: careerSummary, honorsSummary: honorsSummary, pickTimeline: pickTimeline, exercisedMap: exercisedMap, rankAnomaly: rankAnomaly, pickKey: key, assemble: assemble };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTDRAFT = api;
})(typeof window !== 'undefined' ? window : this);

;/* Pays : nom anglais (tel qu'enregistré dans la base), nom français, code ISO pour le drapeau.
   Pays d'époque (HIST, migration 95) : lieux de naissance de Hockey-Reference pour les joueurs d'avant la franchise ; [nom anglais,
   nom français, code de Hockey-Reference] ; sans drapeau ; absents des listes de saisie (options). Seule liste : db/make_supabase_scripts.py
   la relit pour écrire public.hr_country (db/supabase/95_player_country.sql) : code de Hockey-Reference = code ISO en majuscules, ou celui de HIST ;
   DE = West Germany pour une naissance avant le 3 octobre 1990, sinon Germany (règle écrite dans hr_country). */
(function (root) {
  var LIST = [
    ['Argentina', 'Argentine', 'ar'], ['Armenia', 'Arménie', 'am'], ['Australia', 'Australie', 'au'], ['Austria', 'Autriche', 'at'], ['Bahamas', 'Bahamas', 'bs'], ['Belarus', 'Biélorussie', 'by'], ['Belgium', 'Belgique', 'be'], ['Bermuda', 'Bermudes', 'bm'],
    ['Brazil', 'Brésil', 'br'], ['Bulgaria', 'Bulgarie', 'bg'], ['Cameroon', 'Cameroun', 'cm'], ['Canada', 'Canada', 'ca'], ['Chile', 'Chili', 'cl'], ['China', 'Chine', 'cn'], ['Colombia', 'Colombie', 'co'], ['Croatia', 'Croatie', 'hr'],
    ['Czechia', 'Tchéquie', 'cz'], ['Denmark', 'Danemark', 'dk'], ['Estonia', 'Estonie', 'ee'], ['Finland', 'Finlande', 'fi'], ['France', 'France', 'fr'], ['Georgia', 'Géorgie', 'ge'], ['Germany', 'Allemagne', 'de'], ['Ghana', 'Ghana', 'gh'],
    ['Great Britain', 'Grande-Bretagne', 'gb'], ['Greece', 'Grèce', 'gr'], ['Haiti', 'Haïti', 'ht'], ['Hungary', 'Hongrie', 'hu'], ['Iceland', 'Islande', 'is'], ['India', 'Inde', 'in'], ['Ireland', 'Irlande', 'ie'], ['Israel', 'Israël', 'il'],
    ['Italy', 'Italie', 'it'], ['Jamaica', 'Jamaïque', 'jm'], ['Japan', 'Japon', 'jp'], ['Kazakhstan', 'Kazakhstan', 'kz'], ['Latvia', 'Lettonie', 'lv'], ['Lithuania', 'Lituanie', 'lt'], ['Luxembourg', 'Luxembourg', 'lu'], ['Mexico', 'Mexique', 'mx'],
    ['Moldova', 'Moldavie', 'md'], ['Netherlands', 'Pays-Bas', 'nl'], ['New Zealand', 'Nouvelle-Zélande', 'nz'], ['Nigeria', 'Nigeria', 'ng'], ['Norway', 'Norvège', 'no'], ['Poland', 'Pologne', 'pl'], ['Portugal', 'Portugal', 'pt'], ['Romania', 'Roumanie', 'ro'],
    ['Russia', 'Russie', 'ru'], ['Serbia', 'Serbie', 'rs'], ['Slovakia', 'Slovaquie', 'sk'], ['Slovenia', 'Slovénie', 'si'], ['South Africa', 'Afrique du Sud', 'za'], ['South Korea', 'Corée du Sud', 'kr'], ['Spain', 'Espagne', 'es'], ['Sweden', 'Suède', 'se'],
    ['Switzerland', 'Suisse', 'ch'], ['Taiwan', 'Taïwan', 'tw'], ['Trinidad and Tobago', 'Trinité-et-Tobago', 'tt'], ['Turkey', 'Turquie', 'tr'], ['Ukraine', 'Ukraine', 'ua'], ['United States', 'États-Unis', 'us'], ['Venezuela', 'Venezuela', 've']
  ].map(function (c) { return { en: c[0], fr: c[1], iso: c[2] }; });
  var HIST = [['Czechoslovakia', 'Tchécoslovaquie', 'CS'], ['East Germany', 'RDA', 'DD'], ['Soviet Union', 'URSS', 'SU'], ['West Germany', 'RFA', ''], ['Yugoslavia', 'Yougoslavie', 'YU']
  ].map(function (c) { return { en: c[0], fr: c[1], iso: '', hr: c[2], hist: true }; });
  var BY = {}; LIST.concat(HIST).forEach(function (c) { BY[c.en] = c; });
  function name(en, lang) { var c = BY[en]; return c ? (lang === 'fr' ? c.fr : c.en) : en; }
  function options(lang) { return LIST.slice().sort(function (a, b) { return (lang === 'fr' ? a.fr : a.en).localeCompare(lang === 'fr' ? b.fr : b.en, lang); }).map(function (c) { return [c.en, lang === 'fr' ? c.fr : c.en]; }); }
  function flagURL(en) { var c = BY[en]; return c && c.iso ? 'https://flagcdn.com/w40/' + c.iso + '.png' : ''; }
  var api = { LIST: LIST, HIST: HIST, name: name, options: options, flagURL: flagURL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif › Évolution (Excel TeamEvolution) et Composition (Excel _HelperTeamInfoHighlights, graphiques 1 et 2).
   Sans interface, testable avec Node (analysis/test_team_history_core.js). Contrat : docs/maquettes/analyse_effectif_gabarit.md,
   section « Évolution, Composition, Transactions » (décisions de Gabriel du 2026-12-01).
   Entrée R : tables brutes en objets (FTROSTER.expand de DATA.t ; analysis/build_analysis_data.py ou live_data.js:assembleAnalysis), fid : franchise.
   Population (les deux onglets) : lignes de v_player_season_profile du mode franchise, saison régulière, PJ > 0 (TeamEvolution!D4 : GP > 0),
   une ligne = un joueur-saison-groupe (F, D ou G : groupe de la LIGNE).
   Aucune formule recopiée : l'âge (âge au 31 janvier) et la cote moyenne « OA Avg » (rating_avg) sont lus dans v_player_season_profile, la cote
   pondérée par le temps de glace dans v_team_season (avg_rating_toi, _f, _d, _g) : seules définitions (décision de Gabriel du 2026-12-01).
   Ici : moyennes simples (AVERAGEIFS de l'Excel : valeur vide ignorée) et total pondéré par le nombre de joueurs de chaque groupe
   (SUMPRODUCT de TeamEvolution!M4, S4, AE4, AK4). */
(function (root) {
  'use strict';
  var GRP = ['F', 'D', 'G'], MEAS = ['n', 'age', 'oas', 'oae', 'oaa', 'toi', 'h', 'w'];
  // modes d'arrivée (player_stint.acquired_via) ; « Other » : vide ou inconnu (filet de sécurité, Gabriel 2026-12-01). Une offre hostile
  // gagnée par nous arrive par un contrat d'agent libre (séjour « Free Agent ») : elle compte donc dans Agent libre.
  var MODES = ['Start', 'Draft', 'Free Agent', 'Trade', 'Waivers', 'Other'];

  // lignes de la franchise fid (toutes si fid est nul ; ligne sans franchise_id : gardée) ; aussi analysis/trades_core.js
  function mine(fid) { return function (r) { return fid == null || r.franchise_id == null || r.franchise_id === fid; }; }
  function avg(a) { var n = 0, s = 0; a.forEach(function (x) { if (x != null && !isNaN(x)) { s += +x; n++; } }); return n ? s / n : null; }

  // population : [{ pid, s, g, age, oaa, oas, oae }] ; cotes de départ et de fin = celles enregistrées avec les statistiques de la ligne
  // (oa_start, oa_end : même source que rating_avg de v_player_season_profile ; décision de Gabriel du 2026-12-01). oa_start est lu sous le nom
  // evo_oa_start (live_data.js:AN_TABLES) : sous son nom, roster_core.ratingsIndex le lirait aussi (Match d'ouverture, Hiérarchie inchangés).
  function population(R, fid) {
    var f = mine(fid), st = {};
    // ligne de statistiques du mode franchise (même joueur et même saison qu'une ligne historique possible : la population ne lit que franchise)
    var fr = function (r) { return f(r) && (r.origin == null || r.origin === 'franchise'); };
    (R.skater_season_stats || []).filter(fr).forEach(function (r) { st['S|' + r.player_id + '|' + r.season] = r; });
    (R.goalie_season_stats || []).filter(fr).forEach(function (r) { st['G|' + r.player_id + '|' + r.season] = r; });
    return (R.v_player_season_profile || []).filter(f).filter(function (r) {
      return (r.game_type == null || r.game_type === 'RS') && (r.origin == null || r.origin === 'franchise') && r.gp > 0;
    }).map(function (r) {
      var x = st[r.kind + '|' + r.player_id + '|' + r.season] || {};
      return { pid: r.player_id, s: r.season, g: r.kind === 'G' ? 'G' : r.position_group === 'D' ? 'D' : 'F', age: r.age, oaa: r.rating_avg,
        oas: x.evo_oa_start == null ? null : x.evo_oa_start, oae: x.oa_end == null ? null : x.oa_end };
    });
  }
  function seasons(pop) { var o = {}; pop.forEach(function (r) { o[r.s] = 1; }); return Object.keys(o).map(Number).sort(function (a, b) { return a - b; }); }

  // Évolution : [{ season, F: { n, age, oas, oae, oaa, toi, h, w }, D, G, T }] ; h en pouces, w en livres (affichage : cm et kg en français)
  function evolution(R, fid) {
    var pop = population(R, fid), P = {}, TS = {};
    (R.player || []).filter(mine(fid)).forEach(function (p) { P[p.id] = p; });
    (R.v_team_season || []).filter(mine(fid)).forEach(function (r) { if (r.game_type == null || r.game_type === 'RS') TS[r.season] = r; });
    return seasons(pop).map(function (s) {
      var o = { season: s }, ts = TS[s] || {};
      GRP.forEach(function (g) {
        var rs = pop.filter(function (r) { return r.s === s && r.g === g; }), tk = 'avg_rating_toi_' + g.toLowerCase();
        o[g] = { n: rs.length, age: avg(rs.map(function (r) { return r.age; })), oas: avg(rs.map(function (r) { return r.oas; })), oae: avg(rs.map(function (r) { return r.oae; })),
          oaa: avg(rs.map(function (r) { return r.oaa; })), toi: ts[tk] == null ? null : +ts[tk],
          h: avg(rs.map(function (r) { return P[r.pid] ? P[r.pid].height_in : null; })), w: avg(rs.map(function (r) { return P[r.pid] ? P[r.pid].weight_lb : null; })) };
      });
      var T = { n: o.F.n + o.D.n + o.G.n };
      // total pondéré par le nombre de joueurs (SUMPRODUCT de l'Excel) pour les mesures sans colonne de total dans v_team_season ; la taille
      // garde la moyenne exacte en pouces (l'Excel arrondit d'abord chaque groupe au pouce : écart noté dans DECISIONS.md, Gabriel 2026-12-01)
      ['age', 'h', 'w'].forEach(function (k) {
        var num = 0, den = 0; GRP.forEach(function (g) { if (o[g][k] != null && o[g].n) { num += o[g][k] * o[g].n; den += o[g].n; } });
        T[k] = den ? num / den : null;
      });
      // cotes de départ et de fin : moyenne de toutes les cotes saisies de la saison (chaque groupe pondéré par ses joueurs AVEC une cote)
      ['oas', 'oae'].forEach(function (k) { var v = []; pop.forEach(function (r) { if (r.s === s && r[k] != null) v.push(r[k]); }); T[k] = avg(v); });
      // cotes moyennes du total : lues dans v_team_season (seules définitions) : avg_rating_excel (TeamEvolution!S) et avg_rating_toi (!Y). Saison
      // sans ligne dans la vue (saison en cours sans ligne d'équipe) : « — » (voulu, DECISIONS.md 2026-12-01)
      T.oaa = ts.avg_rating_excel == null ? null : +ts.avg_rating_excel;
      T.toi = ts.avg_rating_toi == null ? null : +ts.avg_rating_toi;
      o.T = T; return o;
    });
  }

  // dernier séjour du joueur qui touche la saison s (1er juillet s au 30 juin s + 1)
  function lastStintIn(stints, s) {
    var a = s + '-07-01', b = (s + 1) + '-06-30', best = null;
    (stints || []).forEach(function (x) {
      if (x.acquired_on && x.acquired_on > b) return; if (x.departed_on && x.departed_on < a) return;
      if (!best || (x.acquired_on || '') > (best.acquired_on || '')) best = x;
    });
    return best;
  }
  // Composition : { saison : { modes: { F: { mode: n }, D, G }, nat: { F: { pays: n }, D, G }, other: [pid] } } ; pays vide = '' (non saisi)
  function makeup(R, fid) {
    var pop = population(R, fid), P = {}, ST = {}, out = {};
    (R.player || []).filter(mine(fid)).forEach(function (p) { P[p.id] = p; });
    (R.player_stint || []).filter(mine(fid)).forEach(function (x) { (ST[x.player_id] = ST[x.player_id] || []).push(x); });
    pop.forEach(function (r) {
      var o = out[r.s] = out[r.s] || { modes: { F: {}, D: {}, G: {} }, nat: { F: {}, D: {}, G: {} }, other: [] };
      var st = lastStintIn(ST[r.pid], r.s), m = st ? st.acquired_via : null;
      if (!m || MODES.indexOf(m) < 0 || m === 'Other') { m = 'Other'; o.other.push(r.pid); }
      o.modes[r.g][m] = (o.modes[r.g][m] || 0) + 1;
      var c = (P[r.pid] && P[r.pid].country) || ''; o.nat[r.g][c] = (o.nat[r.g][c] || 0) + 1;
    });
    return out;
  }
  // comptes d'une saison pour un groupe (F, D, G ou T = total)
  function counts(M, s, g) {
    var x = M[s], o = {};
    MODES.forEach(function (m) { o[m] = !x ? 0 : g === 'T' ? GRP.reduce(function (a, k) { return a + (x.modes[k][m] || 0); }, 0) : (x.modes[g][m] || 0); });
    return o;
  }
  function nations(M, s, g) {
    var x = M[s], o = {}; if (!x) return o;
    GRP.forEach(function (k) { if (g !== 'T' && g !== k) return; Object.keys(x.nat[k]).forEach(function (c) { o[c] = (o[c] || 0) + x.nat[k][c]; }); });
    return o;
  }

  var api = { MEAS: MEAS, MODES: MODES, mine: mine, population: population, evolution: evolution, makeup: makeup, counts: counts, nations: nations, lastStintIn: lastStintIn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTHIST = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif › Transactions (Excel TradeSearch, avec ajouts approuvés par Gabriel le 2026-12-01). Sans interface, testable avec
   Node (analysis/test_trades_core.js). Contrat : docs/maquettes/analyse_effectif_gabarit.md, section « Évolution, Composition, Transactions ».
   build(R, fid, D, teamIds) → { trades, byId, chains(a), tree(k, gen), pickName… }
     R : tables brutes en objets (FTROSTER.expand de DATA.t) ; fid : franchise ; D : données du repêchage (DATA.draft : sous-ensemble de la
     page Repêchage) ; teamIds : [[id, code]] (DATA.team_ids).
   Réutilisé, jamais recopié : valeur d'un choix = barème draft_pick_value (season/draft_core.js:valueOf) au rang global : rang réel du choix
   exercé (draft_pick.overall_pick), sinon l'ordre calculé (draftOrder, overallOf), sinon le rang projeté (projectFn) — même règle que
   Repêchage › Choix détenus ; registre des choix : draft_core.js:ledger ; salaire retenu :
   roster_core.js:retainedFor ; âge à la date de la transaction : connect/ft_stats.js:ageOn.
   Masse salariale : AAV du contrat en vigueur à la date de la transaction (signé au plus tard ce jour-là ; les prolongations signées après ne
   comptent pas), saisons du contrat de first_season à roster_core.contractEnd (planned_end_on : glissement d'un contrat d'entrée
   compris), saison complète (pas de prorata), de la saison de la transaction jusqu'à la dernière saison avec un montant, 8 saisons au plus.
   Saison d'une transaction : roster_core.tradeSeason (la SUIVANTE si elle est faite après le dernier match de la saison régulière ; décision
   de Gabriel du 2026-12-01) : résumé, impact et salaire retenu, comme l'onglet Contrats. Saison où elle est classée et affichée (shown) :
   connect/ft_stats.js:seasonOf, frontière du 16 septembre (décision du 2026-12-13). Un joueur reçu dont le contrat
   commence la saison suivante n'a aucun salaire pour la saison de la transaction (voulu, DECISIONS.md).
   Un joueur reçu avec retenue : contrat saisi pour notre part seulement (décision du 2026-11-30), affiché tel quel ; un joueur cédé avec retenue :
   la retenue est un coût pour nous pendant retained_years.
   N° d'une transaction : rang dans la franchise par date puis id, jamais trade.id. events_core.tradeGroups n'est pas réutilisable : il regroupe
   les LIGNES de saisie d'un formulaire (date | partenaire | groupe) dans l'ordre de la saisie, alors qu'ici chaque transaction enregistrée est
   déjà une ligne de trade ; le rang par (date, id) donne le même ordre que la liste « Déjà saisi » de l'écran Effectif › Transactions. */
(function (root) {
  'use strict';
  var req = typeof module !== 'undefined' && module.exports;
  var FR = req ? require('./roster_core.js') : root.FTROSTER, DC = req ? require('../season/draft_core.js') : root.FTDRAFT, FS = req ? require('../connect/ft_stats.js') : root.FTSTATS;
  var mine = (req ? require('./team_history_core.js') : root.FTHIST).mine;
  var MAX_SEASONS = 8, MAX_GEN = 4, DEF_GEN = 2;

  function byDate(a, b) { return a.traded_on < b.traded_on ? -1 : a.traded_on > b.traded_on ? 1 : a.id - b.id; }
  function pickKey(y, r, t) { return y + '-' + r + '-' + t; }

  function build(R, fid, D, teamIds) {
    var f = mine(fid), code = {}; (teamIds || []).forEach(function (x) { code[x[0]] = x[1]; });
    var S = FR.scope(R, fid);   // portée de la franchise pour roster_core (calendrier, contrats, saisons comptées)
    var FIRST = D && D.franchise ? D.franchise.first : null;   // 1re saison de la franchise : saison affichée (shown)
    var TRADES = (R.trade || []).filter(f).slice().sort(byDate), TBY = {}, NO = {};
    TRADES.forEach(function (t, i) { TBY[t.id] = t; NO[t.id] = i + 1; });
    var ASSETS = (R.trade_asset || []).filter(function (a) { return TBY[a.trade_id]; }), AOF = {};
    ASSETS.forEach(function (a) { (AOF[a.trade_id] = AOF[a.trade_id] || []).push(a); });
    Object.keys(AOF).forEach(function (k) { AOF[k].sort(function (a, b) { return (a.id || 0) - (b.id || 0); }); });
    var P = {}; (R.player || []).filter(f).forEach(function (p) { P[p.id] = p; });
    var CT = {}; S.contract.forEach(function (c) { (CT[c.player_id] = CT[c.player_id] || []).push(c); });
    var ST = {}; (R.player_stint || []).filter(f).forEach(function (x) { (ST[x.player_id] = ST[x.player_id] || []).push(x); });
    Object.keys(ST).forEach(function (k) { ST[k].sort(function (a, b) { return (a.acquired_on || '') < (b.acquired_on || '') ? -1 : 1; }); });
    var DP = {}, PICK_OF = {}, PLAYER_OF = {};
    (R.draft_pick || []).filter(f).forEach(function (d) {
      var k = pickKey(d.draft_year, d.round, d.original_team_code); DP[k] = d;
      if (d.selected_player_id && d.status === 'selected') { PICK_OF[d.selected_player_id] = 'k' + k; PLAYER_OF['k' + k] = { pid: d.selected_player_id, overall: d.overall_pick, year: d.draft_year }; }
    });

    // ---------- valeur d'un choix ----------
    var hasD = !!(D && D.franchise && D.franchise.code), VAL = DC.valueOf(D && D.draft && D.draft.values), L = hasD ? DC.ledger(D) : { held: [], lost: [], hist: {}, init: {} };
    var PROJ = DC.projectFn(hasD ? D : {}), ORD = {};   // sans données du repêchage : milieu de la ronde, taille de la ligue par défaut de draft_core
    function order(y) { if (!hasD) return null; if (!(y in ORD)) ORD[y] = DC.draftOrder(D, y); return ORD[y]; }
    // rang : season/draft_core.js:pickRank (seule définition, comme Choix détenus : rang réel du choix exercé, quel que soit son statut)
    function pickInfo(y, r, t) {
      var x = DP[pickKey(y, r, t)], rk = DC.pickRank(x && x.overall_pick != null ? x.overall_pick : null, order(y), PROJ, r, t);
      return { overall: rk.overall, basis: rk.basis, value: VAL(rk.overall) };
    }

    // ---------- contrats en vigueur à la date d (signés au plus tard ce jour-là) : { saison ≥ s0 : contrat } ----------
    // Saisons d'un contrat : first_season à roster_core.contractEnd (planned_end_on : glissement d'un contrat d'entrée compris ; seule
    // définition). Pas roster_core.contractIndex : v_contract_year_level ne compte que les saisons passées AVEC l'équipe (la saison qui suit
    // le départ d'un joueur cédé n'y est plus), alors que l'impact d'une transaction porte sur tout le contrat du joueur cédé.
    // Glissement d'un contrat d'entrée : contractEnd avec planned_end_on, moins contractEnd sans.
    function slideOf(c) { if (!c || c.event_type !== 'entry_level' || !c.planned_end_on) return 0; var e = FR.contractEnd(c), e0 = FR.contractEnd(Object.assign({}, c, { planned_end_on: null })); return e != null && e0 != null && e > e0 ? e - e0 : 0; }
    function contractsAt(pid, d, s0) {
      var by = {};
      (CT[pid] || []).forEach(function (c) {
        var end = FR.contractEnd(c); if (!c.contract_type || c.signed_on > d || c.first_season == null || end == null) return;
        for (var y = +c.first_season; y <= end; y++) if (y >= s0 && (!by[y] || c.signed_on > by[y].signed_on)) by[y] = c;
      });
      return { by: by, rows: function (c) { var a = [], e = FR.contractEnd(c); for (var y = +c.first_season; y <= e; y++) a.push(y); return a; } };
    }
    function lite(pid) { var p = P[pid] || {}; return { pid: pid, name: p.full_name || '?', first: p.first_name, last: p.last_name, pos: p.position_original || p.position_group, grp: p.position_group }; }

    // ---------- transactions ----------
    var LIST = TRADES.map(function (t) {
      var s0 = FR.tradeSeason(S, t.traded_on);
      var assets = (AOF[t.id] || []).map(function (a, i) {
        var aid = a.id != null ? a.id : t.id + '.' + i;
        if (a.asset_type === 'player') {
          var CA = contractsAt(a.player_id, t.traded_on, s0), by = CA.by, yrs = Object.keys(by).map(Number).sort(function (x, y) { return x - y; }), c0 = yrs.length ? by[yrs[0]] : null, cr = c0 ? CA.rows(c0) : [];
          var p = P[a.player_id] || {};
          return Object.assign(lite(a.player_id), { aid: aid, dir: a.direction, kind: 'player', age: FS.ageOn(p.birth_date, t.traded_on),
            aav: yrs.map(function (y) { return [y, by[y].aav == null ? null : +by[y].aav]; }), cfirst: cr.length ? cr[0] : null, cyears: cr.length || null,
            cend: yrs.length ? yrs[yrs.length - 1] : null, unsigned: !yrs.length,   // aucun contrat en vigueur : droits de signature (Gabriel, 2026-12-01)
            yearN: cr.length ? s0 - cr[0] + 1 : null,   // rang de la saison de la transaction dans le contrat (« An n/N » ; < 1 : le contrat commence plus tard)
            slid: slideOf(c0),   // saisons de glissement d'un contrat d'entrée (0 : aucun)
            ret: a.retained_salary ? { amount: +a.retained_salary, years: a.retained_years || 1 } : null, raw: a });
        }
        var team = code[a.pick_original_team_id] || null, pi = pickInfo(a.pick_year, a.pick_round, team), sel = PLAYER_OF['k' + pickKey(a.pick_year, a.pick_round, team)];
        return { aid: aid, dir: a.direction, kind: 'pick', year: a.pick_year, round: a.pick_round, team: team, overall: pi.overall, basis: pi.basis, value: pi.value, player: sel ? lite(sel.pid) : null };
      });
      return { id: t.id, no: NO[t.id], on: t.traded_on, season: s0, shown: FS.seasonOf(t.traded_on, FIRST), partner: t.partner_team_code || null, assets: assets };
    });
    var BY = {}; LIST.forEach(function (x) { BY[x.id] = x; });

    function pickValue(tr, dir) { return tr.assets.filter(function (a) { return a.kind === 'pick' && a.dir === dir; }).reduce(function (s, a) { return s + (a.value || 0); }, 0); }
    function hasPicks(tr) { return tr.assets.some(function (a) { return a.kind === 'pick'; }); }
    // impact sur NOTRE masse (AAV) : reçu +, cédé −, retenue sur un cédé + (coût) ; rows : [{ a, m: { saison: montant }, sg, ret }]
    function cap(tr) {
      var rows = [], s0 = tr.season, maxS = s0;
      tr.assets.forEach(function (a) {
        if (a.kind !== 'player') return; var sg = a.dir === 'in' ? 1 : -1, m = {}, any = false;
        a.aav.forEach(function (x) { if (x[0] < s0 + MAX_SEASONS && x[1] != null) { m[x[0]] = sg * x[1]; any = true; if (x[0] > maxS) maxS = x[0]; } });
        if (any) rows.push({ a: a, m: m, sg: sg, ret: false });
        if (a.ret && a.dir === 'out') {   // roster_core.retainedFor sur cette seule ligne : même règle que le cap mort des Contrats
          var one = { trade_asset: [a.raw], tradeById: TBY, schedule_game: S.schedule_game }, r = {}, n = 0;   // calendrier : roster_core.tradeSeason
          for (var y = s0; y < s0 + MAX_SEASONS; y++) { var v = FR.retainedFor(one, y); if (v) { r[y] = v; n++; if (y > maxS) maxS = y; } }
          if (n) rows.push({ a: a, m: r, sg: 1, ret: true });
        }
      });
      return { rows: rows, s0: s0, maxS: maxS, net: function (y) { var s = 0, any = false; rows.forEach(function (x) { if (x.m[y] != null) { s += x.m[y]; any = true; } }); return any ? s : null; } };
    }

    // ---------- parcours d'un élément (étapes chronologiques) ----------
    var EV = {};   // clé d'élément ('p' + id, 'k' + AAAA-R-ÉQ) → mouvements par transaction
    function keyOf(a) { return a.asset_type === 'player' ? 'p' + a.player_id : 'k' + pickKey(a.pick_year, a.pick_round, code[a.pick_original_team_id] || null); }
    ASSETS.forEach(function (a) { var t = TBY[a.trade_id], k = keyOf(a); (EV[k] = EV[k] || []).push({ tid: t.id, on: t.traded_on, dir: a.direction, who: t.partner_team_code || null }); });
    Object.keys(EV).forEach(function (k) { EV[k].sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : a.tid - b.tid; }); });
    var draftDay = FR.draftDay;   // jour du repêchage et de la loterie : seule définition (analysis/roster_core.js)
    function heldNow(y, r, t) { return L.held.some(function (p) { return p.year === y && p.round === r && p.team === t; }); }
    function pickSteps(y, r, t, depth) {
      var k = y + '|' + r + '|' + t, steps = [];
      if (L.init[k]) steps.push({ t: 'pick_init', team: t });
      (L.hist[k] || []).forEach(function (h) { if (h.via === 'trade' && h.id != null) steps.push({ t: 'trade', tid: h.id, no: NO[h.id], on: h.on, dir: h.dir, who: h.who }); });
      var dp = PLAYER_OF['k' + pickKey(y, r, t)];
      // choix exercé par NOUS : le joueur repêché, puis sa suite ; choix cédé : pas d'étape « exercé par l'autre équipe » (donnée incertaine, Gabriel 2026-12-01)
      if (dp && heldNow(y, r, t)) { steps.push({ t: 'drafted_with', on: draftDay(y), overall: dp.overall, p: lite(dp.pid) }); if (depth < 2) steps.push.apply(steps, playerSteps(dp.pid, depth + 1, true)); }
      else if (heldNow(y, r, t)) { var pi = pickInfo(y, r, t); steps.push({ t: 'pick_held', overall: pi.overall, basis: pi.basis }); }
      return steps;
    }
    function playerSteps(pid, depth, fromPick) {
      var st = ST[pid] || [], ev = EV['p' + pid] || [], steps = [];
      st.forEach(function (x, i) {
        var tin = x.acquired_via === 'Trade' ? ev.filter(function (e) { return e.dir === 'in' && e.on === x.acquired_on; })[0] : null;
        if (x.acquired_via === 'Draft') {
          var pk = PICK_OF[pid], d = pk ? DP[pk.slice(1)] : null;
          // provenance du choix (transactions qui l'ont apporté) : étapes normales AVANT « Choix exercé », ordre chronologique de haut en bas
          // (Gabriel, 2026-12-02) ; « Choix exercé » est daté du séjour « Draft » (acquired_on), sinon du jour du repêchage (draftDay)
          if (!fromPick && d && depth < 2) {
            steps.push.apply(steps, pickSteps(d.draft_year, d.round, d.original_team_code, 9).filter(function (s) { return s.t !== 'drafted_with' && s.t !== 'pick_held'; }));
            steps.push({ t: 'pick_origin', on: x.acquired_on || draftDay(d.draft_year), y: d.draft_year, r: d.round, team: d.original_team_code });
          }
          if (!fromPick) steps.push({ t: 'drafted', on: x.acquired_on, overall: d ? d.overall_pick : null });
        } else if (tin) steps.push({ t: 'trade', tid: tin.tid, no: NO[tin.tid], on: tin.on, dir: 'in', who: tin.who });
        else steps.push({ t: 'arr', via: x.acquired_via, on: x.acquired_on });
        if (x.departed_on) {
          var tout = x.departed_via === 'Trade' ? ev.filter(function (e) { return e.dir === 'out' && e.on === x.departed_on; })[0] : null;
          steps.push(tout ? { t: 'trade', tid: tout.tid, no: NO[tout.tid], on: tout.on, dir: 'out', who: tout.who } : { t: 'dep', via: x.departed_via, on: x.departed_on });
        } else if (i === st.length - 1) steps.push({ t: 'stay' });
      });
      return steps;
    }
    function chain(a) { return a.kind === 'player' ? playerSteps(a.pid, 0, false) : pickSteps(a.year, a.round, a.team, 0); }

    // ---------- arbre des transactions (arbre généalogique) ----------
    // Nœud = joueur ou choix ; lien = transaction (ou repêchage avec un choix). Provenance (au-dessus) : ce qui a été cédé pour l'obtenir,
    // récursivement ; devenir (au-dessous) : ce qui a été obtenu en le cédant, puis la suite. Racine : tous ses séjours et mouvements.
    // gen : nombre de générations (2 par défaut, 4 au plus, décision du 2026-12-01) ; un nœud coupé porte more = true (« Suite masquée »).
    function node(k) {
      if (k[0] === 'p') { var p = lite(+k.slice(1)); return { k: k, t: 'p', pid: p.pid, name: p.name, pos: p.pos, grp: p.grp }; }
      var q = k.slice(1).split('-'), y = +q[0], r = +q[1], pi = pickInfo(y, r, q[2]); return { k: k, t: 'k', year: y, round: r, team: q[2], overall: pi.overall, basis: pi.basis };
    }
    function edge(tid) { var x = TBY[tid]; return { t: 'trade', tid: x.id, no: NO[x.id], on: x.traded_on, who: x.partner_team_code || null }; }
    function items(tid, dir) { return (AOF[tid] || []).filter(function (a) { return a.direction === dir; }).map(keyOf); }
    function cut(n, evs, d, max, walk) {
      var more = d >= max && evs.some(function (e) { return e.items.length; });
      n.evs = evs.map(function (e) { return { e: e.e, items: d >= max ? [] : e.items.map(function (c) { return walk(c, e.e.on, d + 1, max); }) }; });
      if (more) n.evs = n.evs.filter(function (e) { return !e.e.tid && e.e.t !== 'draft'; });
      n.more = more; return n;
    }
    function up(k, before, d, max) {
      var n = node(k), evs = [], ev = EV[k] || [];
      if (n.t === 'p') {
        var st = ST[n.pid] || []; if (before) { var s = st.filter(function (x) { return (x.acquired_on || '') <= before; }).pop(); st = s ? [s] : []; }
        st.forEach(function (x) {
          var tin = x.acquired_via === 'Trade' ? ev.filter(function (e) { return e.dir === 'in' && e.on === x.acquired_on; })[0] : null;
          if (tin) evs.push({ e: edge(tin.tid), items: items(tin.tid, 'out') });
          else if (x.acquired_via === 'Draft') { var pk = PICK_OF[n.pid], pq = pk ? pk.slice(1).split('-') : null; if (pq && !heldNow(+pq[0], +pq[1], pq[2])) pk = null;   // choix détenu par nous (comme pickSteps)
            var dd = pk ? PLAYER_OF[pk] : null; evs.push({ e: { t: 'draft', on: x.acquired_on, overall: dd ? dd.overall : null, year: dd ? dd.year : +String(x.acquired_on || '').slice(0, 4) || null }, items: pk ? [pk] : [] }); }
          else evs.push({ e: { t: 'origin', via: x.acquired_via, on: x.acquired_on }, items: [] });
        });
      } else {
        var ins = ev.filter(function (e) { return e.dir === 'in' && (!before || e.on <= before); }); if (before) ins = ins.slice(-1);
        if (L.init[[n.year, n.round, n.team].join('|')] && !(before && ins.length)) evs.push({ e: { t: 'origin', via: 'pick_init' }, items: [] });
        ins.forEach(function (e) { evs.push({ e: edge(e.tid), items: items(e.tid, 'out') }); });
      }
      return cut(n, evs, d, max, up);
    }
    function down(k, after, d, max) {
      var n = node(k), evs = [], ev = EV[k] || [];
      if (n.t === 'p') {
        var st = ST[n.pid] || []; if (after) { var s = st.filter(function (x) { return (x.acquired_on || '') >= after; })[0]; st = s ? [s] : []; }
        st.forEach(function (x) {
          if (!x.departed_on) { evs.push({ e: { t: 'fate', via: 'stay' }, items: [] }); return; }
          var to = x.departed_via === 'Trade' ? ev.filter(function (e) { return e.dir === 'out' && e.on === x.departed_on; })[0] : null;
          evs.push(to ? { e: edge(to.tid), items: items(to.tid, 'in') } : { e: { t: 'fate', via: x.departed_via, on: x.departed_on }, items: [] });
        });
      } else {
        var outs = ev.filter(function (e) { return e.dir === 'out' && (!after || e.on >= after); }); if (after) outs = outs.slice(0, 1);
        outs.forEach(function (e) { evs.push({ e: edge(e.tid), items: items(e.tid, 'in') }); });
        var dp = PLAYER_OF[k], held = heldNow(n.year, n.round, n.team);   // exercé par NOUS seulement (comme pickSteps)
        if (dp && held && (!after || !outs.length)) evs.push({ e: { t: 'draft', on: draftDay(dp.year), overall: dp.overall, year: dp.year }, items: ['p' + dp.pid] });
        if (!evs.length && held) evs.push({ e: { t: 'fate', via: 'pick_held' }, items: [] });
      }
      return cut(n, evs, d, max, down);
    }
    function tree(k, gen) {
      var max = Math.max(1, Math.min(MAX_GEN, +gen || DEF_GEN)), root = node(k), u = up(k, null, 0, max), w = down(k, null, 0, max);
      var linked = !!((EV[k] || []).length || PLAYER_OF[k] || (root.t === 'p' && PICK_OF[root.pid] && (EV[PICK_OF[root.pid]] || []).length));
      return { root: root, up: u.evs, down: w.evs, linked: linked };
    }
    // éléments proposés dans l'arbre : joueurs avec un séjour, choix échangés ou exercés par nous
    function treeItems() {
      var pl = Object.keys(ST).map(function (p) { return node('p' + p); }), pk = {};
      Object.keys(EV).concat(Object.keys(PLAYER_OF)).forEach(function (k) { if (k[0] === 'k') pk[k] = 1; });
      return { players: pl, picks: Object.keys(pk).map(node).sort(function (a, b) { return b.year - a.year || a.round - b.round || (a.team < b.team ? -1 : 1); }) };
    }
    function hasItem(k) { return !!(k && (k[0] === 'p' ? ST[k.slice(1)] : EV[k] || PLAYER_OF[k])); }

    return { trades: LIST, byId: BY, pickValue: pickValue, hasPicks: hasPicks, cap: cap, chain: chain, tree: tree, treeItems: treeItems, hasItem: hasItem, node: node, pickInfo: pickInfo };
  }

  var api = { build: build, pickKey: pickKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTTRADES = api;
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

;/* Analyse de l'effectif : rendu des onglets Évolution (evolution), Composition (makeup) et Transactions (trades), appelé par analysis/analysis_ui.js.
   Maquette approuvée par Gabriel le 2026-12-01 (docs/maquettes/analyse_historique.*) ; contrat : docs/maquettes/analyse_effectif_gabarit.md.
   make(c) → { view(tab), tools(tab), isEmpty(tab), act(ds), choose(ctl, v), input(ctl, v), charts() } : HTML en chaîne (testable sans navigateur,
   analysis/test_analysis_ui.js) ; calculs : analysis/team_history_core.js (FTHIST) et analysis/trades_core.js (FTTRADES).
   c : { DATA, R (tables en objets), fid, state, t, pl, nf, money, loc, seg, sel, msg, note, ourCode, ourName() }.
   Graphiques : spécification commune (charts()) dessinée par drawCharts(el, specs) : Apache ECharts 6.1.0 s'il est chargé (page_builder.CHART_PAGES),
   sinon repli SVG avec la même spécification. Couleurs lues dans le thème affiché (variables CSS), jamais écrites ici.
   Sélecteurs stables : [data-ctl][data-v] (boutons), select[data-ctl], input[data-ctl], button[data-tr], button[data-path], button[data-tree], button[data-root] ;
   filtre Joueur des Transactions : input.fc-pick#ah-fp[data-ctl=fp][data-id] (case de recherche de noms, liste #ft-pl), button.fc-pick-x[data-act=fp-clear].
   Refonte des Transactions (maquette docs/maquettes/historique_transactions.*, approuvée par Gabriel le 2026-12-17 ; repères HT-1 à HT-7) :
   bandeau réductible button[data-ctl=fold] / #ah-more (.ah-tools[data-fold]) ; tête de liste .ah-tl-head ; liste à un seul arrêt de Tab (.ah-tl button[tabindex="0"]) ;
   vue étroite (< 760 px) : détail plein écran .ah-tr[data-open="1"], button[data-ctl=trback] ; historique du navigateur par root.FTAH_NAV (analysis_ui.js). */
(function (root) {
  'use strict';
  var req = typeof module !== 'undefined' && module.exports;
  var FH = req ? require('./team_history_core.js') : root.FTHIST, FT = req ? require('./trades_core.js') : root.FTTRADES;
  var FTC = req ? require('../season/countries.js') : root.FTC;
  var FU = req ? require('../connect/ft_units.js') : root.FTUNITS;   // taille et poids
  var FTLOGO = req ? require('../connect/ft_logo.js') : root.FTLOGO;   // logo d'équipe
  var PC = req ? require('../connect/player_combo.js') : root.FTPC;   // filtre Joueur : recherche de noms commune (FTPC.hit, contexte 'card')
  var TEXT = req ? require('../connect/ft_text.js') : root.FTTEXT, FST = req ? require('../connect/ft_stats.js') : root.FTSTATS, FSE = req ? require('../connect/ft_season.js') : root.FTSEASON;
  var esc = TEXT.esc, fill = TEXT.fill, sl = FSE.label, okDate = FST.okDate;
  var GRPS = ['F', 'D', 'G', 'T'], MEAS = FH.MEAS;
  // nombre signé : seule définition dans analysis/roster_core.js (signed, isZeroTxt), partagée avec l'onglet Contrats
  var FRC = req ? require('./roster_core.js') : root.FTROSTER, signed = FRC.signed, isZeroTxt = FRC.isZeroTxt;
  // icônes (aussi celles de analysis/analysis_ui.js) : classe ae-ic par défaut
  function svg(d, cls) { return '<svg class="' + (cls == null ? 'ae-ic' : cls) + '" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + d + '</g></svg>'; }
  var IC = {
    out: svg('<path d="M3 8h9M9 4.5 12.5 8 9 11.5"/>'), in: svg('<path d="M13 8H4M7 4.5 3.5 8 7 11.5"/>'),
    card: svg('<circle cx="8" cy="5.6" r="2.6"/><path d="M3 14c.6-2.8 2.7-4.2 5-4.2s4.4 1.4 5 4.2"/>', ''), ticket: svg('<path d="M2.5 4.5h11v2a1.5 1.5 0 0 0 0 3v2h-11v-2a1.5 1.5 0 0 0 0-3z"/><path d="M9.5 4.5v7" stroke-dasharray="1.5 1.5"/>', ''),
    chev: svg('<path d="M4 6l4 4 4-4"/>', ''), up: svg('<path d="M8 13V3.5M4 7.5 8 3.5l4 4"/>'), dn: svg('<path d="M8 3v9.5M4 8.5l4 4 4-4"/>'),
    tree: svg('<rect x="5.5" y="1.8" width="5" height="3.4" rx="1"/><rect x="1.5" y="10.8" width="5" height="3.4" rx="1"/><rect x="9.5" y="10.8" width="5" height="3.4" rx="1"/><path d="M8 5.2v2.8M4 10.8V8h8v2.8"/>', ''),
    swap: svg('<path d="M2.5 5h10M10.2 2.6 12.6 5l-2.4 2.4M13.5 11h-10M5.8 8.6 3.4 11l2.4 2.4"/>'),
    lock: svg('<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>'), warnS: svg('<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6.2v3.6M8 11.6v.2"/>'),
    empty: svg('<path d="M2 13.5h12M3.5 11V9M7 11V6.5M10.5 11V8M14 11V4.5" stroke-dasharray="2 2"/>', 'ic'),
    go: svg('<path d="M6 3.5 10.5 8 6 12.5"/>', 'ic-go'), prev: svg('<path d="M10 3.5 5.5 8 10 12.5"/>', 'ic-go'),   // HT-4, HT-5
    sliders: svg('<path d="M2.5 4.5h5M10.5 4.5h3M2.5 11.5h2M7.5 11.5h6"/><circle cx="9" cy="4.5" r="1.5"/><circle cx="6" cy="11.5" r="1.5"/>', 'ic-fl'),   // HT-1
    find: svg('<circle cx="7" cy="7" r="4.6"/><path d="m10.5 10.5 3.5 3.5"/>', 'ic-find'), x: svg('<path d="M4 4l8 8M12 4l-8 8"/>', '')
  };

  function make(c) {
    var t = c.t, pl = c.pl, nf = c.nf, money = c.money, S = c.state, D = c.DATA, F = D.franchise || {};
    var EXP = F.expansion === 1 || F.expansion === true;
    var TEAMC = {}; (D.team_ids || []).forEach(function (x) { TEAMC[x[1]] = [x[2], x[3]]; });
    var TEAMS = {}; (D.teams || []).forEach(function (x) { TEAMS[x.code] = x; });
    var memo = {};
    function once(k, fn) { if (!(k in memo)) memo[k] = fn(); return memo[k]; }
    function EV() { return once('ev', function () { return FH.evolution(c.R, c.fid); }); }
    function MK() { return once('mk', function () { return FH.makeup(c.R, c.fid); }); }
    function TX() { return once('tx', function () { return FT.build(c.R, c.fid, D.draft, D.team_ids); }); }
    function lang() { return S.lang; }
    function ordL(n, fem) { var en = lang() === 'en', k = en ? (n % 100 >= 11 && n % 100 <= 13 ? 'n' : n % 10 === 1 ? 1 : n % 10 === 2 ? 2 : n % 10 === 3 ? 3 : 'n') : (n === 1 ? (fem ? '1f' : 1) : 'n'); return t('ui.ord_' + k, [n]); }
    function tname(code) { var x = TEAMS[code]; return x ? (lang() === 'en' ? x.en : x.fr || x.en) : (code || '?'); }
    function pc(p) { return t('pc.' + p, true); }
    function grpName(g) { return g === 'T' ? t('ui.total') : t('pre.grp_' + g); }
    function grpShort(g) { return g === 'T' ? t('ui.total') : pc(g); }
    // libellé d'une mesure (ah.ev.m.<mesure>) ; abréviation = texte court (ux-writer ; cotes : clés propres, décision de Gabriel du 2026-12-01)
    function mLbl(m, short) { var k = 'ah.ev.m.' + m; return short ? t(k, true) : t(k); }
    function ts(k, a) { return fill(t(k, true), a); }   // texte court avec valeurs
    // signe après arrondi : un seul arrondi, celui de nf (Intl, symétrique comme l'Excel : −0,75 → −0,8) ;
    // une valeur qui s'arrondit à 0 s'affiche sans signe
    function sgn(x, d) { return signed(x, d, nf); }
    function dlong(d) { return new Intl.DateTimeFormat(c.loc(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')); }
    function dshort(d) { return new Intl.DateTimeFormat(c.loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')); }
    function pct(p) { return new Intl.NumberFormat(c.loc(), { style: 'percent', maximumFractionDigits: 0 }).format(p); }
    // pastille d'équipe : logo LNH ou logo personnalisé, repli sur le disque aux couleurs (connect/ft_logo.js)
    function teamChip(code, o) {
      var x = TEAMC[code] || [], lg = TEAMS[code] && TEAMS[code].logo; o = o || {};
      return FTLOGO.chip(code, { c1: o.c1 || x[0], c2: o.c2 || x[1], title: o.title || tname(code), custom: lg, esc: esc });
    }
    var CHARTS = [];

    // ---------- unités (CONVENTIONS : pouces et livres stockés ; cm et kg en français, pieds-pouces et lb en anglais) ----------
    // connect/ft_units.js : pieds-pouces (moyennes au dixième) ; conversion pouces → cm et livres → kg en français, valeurs stockées en anglais
    function ftin(inch, d) { return inch == null ? '—' : FU.fmtHeight(inch, 'en', { dec: d ? 1 : 0, style: 'text', nf: nf }); }
    function conv(m, v) { return v == null ? null : (m === 'h' || m === 'w') && lang() === 'fr' ? FU.toMetric(m, v) : v; }
    function fmtM(m, v) {
      if (v == null || isNaN(v)) return '—';
      if (m === 'n') return nf(v, 0);
      if (m === 'h' && lang() === 'en') return ftin(v, 1);
      if (m === 'h' || m === 'w') return nf(conv(m, v), 1);
      return nf(v, 2);
    }
    function unitOf(m) { return m === 'n' ? t('ah.ev.unit.n') : m === 'age' ? t('ah.ev.unit.age') : m === 'h' ? t('ah.ev.unit.h') : m === 'w' ? t('ah.ev.unit.w') : t('col.rating'); }
    function withUnit(m, v) { var s = fmtM(m, v); if (v == null) return s; return m === 'h' && lang() === 'en' ? s : m === 'n' || m === 'age' || m === 'h' || m === 'w' ? s + ' ' + unitOf(m) : s; }
    function chartFmt(m) { return function (v) { return m === 'h' && lang() === 'en' ? ftin(v, 1) : nf(v, m === 'n' ? 0 : m === 'h' || m === 'w' ? 1 : 2); }; }
    // axes : même nombre de décimales sur tout l'axe ; étendue < 3 → 1 décimale, sinon entiers
    function axFmt(m, d) { return function (v) { return m === 'h' && lang() === 'en' ? ftin(v) : nf(v, d); }; }
    function axDec(m, series) { if (m === 'n') return 0; var lo = Infinity, hi = -Infinity; series.forEach(function (s) { s.data.forEach(function (v) { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); }); return hi - lo < 3 ? 1 : 0; }
    function lineSpec(id, m, series, compact, alt) {
      var E = EV();
      return { id: id, kind: 'line', compact: !!compact, cats: E.map(function (o) { return sl(o.season); }), yName: m === 'h' && lang() === 'en' ? t('ah.ev.unit.h') : unitOf(m), scale: m !== 'n', min: m === 'n' ? 0 : undefined,
        step: m === 'h' && lang() === 'en' ? 1 : undefined, fmt: chartFmt(m), axFmt: axFmt(m, axDec(m, series)), alt: alt, series: series };
    }

    // =================== 1. Évolution ===================
    function evTools() {
      return '<div class="fc-tools"><div class="fc-row">' + c.seg('ev', t('ah.view'), [['chart', t('ah.view_chart')], ['tiles', t('ah.view_tiles')], ['table', t('ah.view_table')]], S.ev) +
        (S.ev === 'chart' ? c.sel('m', t('ah.ev.measure'), MEAS.map(function (m) { return [m, mLbl(m)]; }), S.m, 'era') : '') +
        (S.ev === 'tiles' ? c.seg('tg', t('col.group'), GRPS.map(function (g) { return [g, grpShort(g), grpName(g)]; }), S.tg) : '') + '</div></div>';
    }
    function legendLine(key, name) {
      var st = LSTYLE[key], col = 'var(--' + st.c + ')';
      return '<li><svg viewBox="0 0 28 12" aria-hidden="true"><path d="M1 6h26" stroke="' + col + '" stroke-width="' + st.w + '"' + (st.dash ? ' stroke-dasharray="' + st.dash.join(' ') + '"' : '') + ' fill="none"/>' + (st.sym !== 'none' ? '<circle cx="14" cy="6" r="3" fill="' + col + '"/>' : '') + '</svg><b>' + esc(name) + '</b></li>';
    }
    function evNotes() { return c.note(t('ah.ev.pop')) + c.note(t('ah.ev.total_rule')); }
    function evChart() {
      var E = EV(), m = S.m, first = E[0], last = E[E.length - 1], peak = null;
      if (['oas', 'oae', 'oaa', 'toi'].indexOf(m) >= 0) E.forEach(function (o) { if (o.T[m] != null && (!peak || o.T[m] > peak.T[m])) peak = o; });
      var take = t('ah.ev.take', [withUnit(m, first.T[m]), sl(first.season)]) + (peak ? ' ' + t('ah.ev.peak', [withUnit(m, peak.T[m]), sl(peak.season)]) : '');
      CHARTS = [lineSpec('ch-ev', m, ['T', 'F', 'D', 'G'].map(function (g) { return { key: g, name: grpName(g), short: grpShort(g), data: E.map(function (o) { return conv(m, o[g][m]); }) }; }), false,
        t('ah.ev.chart_alt', [mLbl(m), sl(first.season), sl(last.season)]))];
      return '<section class="ah-card" aria-labelledby="h-ev"><h2 class="ah-title" id="h-ev">' + esc(t('ah.ev.title', [mLbl(m), withUnit(m, last.T[m]), sl(last.season)])) + '</h2><p class="ah-take">' + esc(take) + '</p>' +
        '<ul class="ah-legend" aria-hidden="true">' + ['T', 'F', 'D', 'G'].map(function (g) { return legendLine(g, grpName(g)); }).join('') + '</ul>' +
        '<div class="ah-chart" id="ch-ev" data-chart="ev"></div></section>' + evNotes();
    }
    // vue Tuiles (bento) : toutes les mesures, une tuile par mesure, une seule ligne (groupe choisi, Total par défaut ; Gabriel 2026-12-01)
    function evTiles() {
      var E = EV(), g = S.tg, first = E[0], last = E[E.length - 1];
      CHARTS = MEAS.map(function (m) { return lineSpec('ch-t-' + m, m, [{ key: 'X', name: grpName(g), short: grpShort(g), data: E.map(function (o) { return conv(m, o[g][m]); }) }], true, t('ah.ev.tile_alt', [mLbl(m), grpName(g), sl(first.season), sl(last.season)])); });
      var u = function (m) { return m === 'n' || m === 'age' || m === 'w' || (m === 'h' && lang() !== 'en') ? unitOf(m) : ''; };
      return '<p class="ah-take">' + esc(t('ah.ev.tiles_sub', [grpName(g)])) + '</p><div class="ah-tiles">' + MEAS.map(function (m) {
        return '<section class="ah-tile" aria-labelledby="h-t-' + m + '"><h2 id="h-t-' + m + '">' + esc(mLbl(m)) + '</h2><p class="v"><b>' + esc(fmtM(m, last[g][m])) + '</b>' + (u(m) && last[g][m] != null ? '<span class="u">' + esc(u(m)) + '</span>' : '') + '<span class="s">' + esc(sl(last.season)) + '</span></p>' +
          '<p class="f">' + esc(t('ah.ev.take', [withUnit(m, first[g][m]), sl(first.season)])) + '</p><div class="ah-chart tile" id="ch-t-' + m + '" data-chart="t-' + m + '"></div></section>'; }).join('') + '</div>' + evNotes();
    }
    function evTable() {
      var E = EV(), best = {}; CHARTS = [];
      ['oas', 'oae', 'oaa', 'toi'].forEach(function (m) { var b = null; E.forEach(function (o) { if (o.T[m] != null && (b == null || o.T[m] > b)) b = o.T[m]; }); best[m] = b; });
      var h = '<div class="ft-scroll ah-ev-wrap" tabindex="0" role="region" aria-label="' + esc(t('nav.t.analysis.evolution')) + '"><table class="ft-stats ah-ev"><thead><tr class="grp"><th scope="col" rowspan="2">' + esc(t('ui.season')) + '</th>' +
        MEAS.map(function (m) { var u = m === 'h' || m === 'w' ? ' (' + unitOf(m) + ')' : ''; return '<th scope="colgroup" colspan="4" title="' + esc(mLbl(m)) + '">' + esc(mLbl(m, true) + u) + '</th>'; }).join('') + '</tr><tr>' +
        MEAS.map(function () { return GRPS.map(function (g, i) { return '<th scope="col" class="' + (i === 0 ? 'g0' : '') + (g === 'T' ? ' tot' : '') + '"><abbr title="' + esc(grpName(g)) + '">' + esc(grpShort(g)) + '</abbr></th>'; }).join(''); }).join('') + '</tr></thead><tbody>';
      E.slice().reverse().forEach(function (o, ri, arr) {
        h += '<tr class="' + (ri === arr.length - 1 ? 'last' : '') + '" data-season="' + o.season + '"><th scope="row">' + sl(o.season) + '</th>' + MEAS.map(function (m) { return GRPS.map(function (g, i) {
          var v = o[g][m], b = g === 'T' && best[m] != null && v != null && Math.abs(v - best[m]) < 1e-9;
          return '<td class="' + (i === 0 ? 'g0' : '') + (g === 'T' ? ' tot' : '') + (v == null ? ' nil' : '') + '">' + (b ? '<span class="best" title="' + esc(t('ah.ev.best')) + '">' + fmtM(m, v) + '</span>' : fmtM(m, v)) + '</td>'; }).join(''); }).join('') + '</tr>';
      });
      return h + '</tbody></table></div><p class="ah-ev-note"><span><span class="best">' + nf(best.oaa, 2) + '</span>' + esc(t('ah.ev.best')) + '</span><span>' + esc(t('ah.ev.units')) + '</span></p>' + evNotes();
    }
    function evView() { return S.ev === 'table' ? evTable() : S.ev === 'tiles' ? evTiles() : evChart(); }

    // =================== 2. Composition ===================
    function modeName(m) { return m === 'Other' ? t('ah.mk.other') : m === 'Start' ? t(EXP ? 'ah.mk.m_expansion' : 'via.start') : t({ Draft: 'via.draft', 'Free Agent': 'via.free_agent', Trade: 'via.trade', Waivers: 'via.waivers' }[m]); }
    function modeCls(m) { return 'ah-m-' + m.replace(' ', ''); }
    function mkSeasons() { return Object.keys(MK()).map(Number).sort(function (a, b) { return a - b; }); }
    function mkTools() {
      var ys = mkSeasons(); if (ys.indexOf(S.ms) < 0) S.ms = ys[ys.length - 1];
      return '<div class="fc-tools"><div class="fc-row">' + c.seg('mg', t('col.group'), GRPS.map(function (g) { return [g, grpShort(g), grpName(g)]; }), S.mg) +
        c.sel('ms', t('ui.season'), ys.slice().reverse().map(function (y) { return [y, sl(y)]; }), S.ms, 'short') + '</div></div>';
    }
    function barRow(lb, n, tot, cls, extra) {
      var p = tot ? n / tot : 0;
      return '<li class="' + (n ? '' : 'zero') + (extra || '') + '"><span class="lb">' + lb + '</span><span class="tr"><i class="' + cls + '" style="width:' + (p * 100).toFixed(1) + '%"></i></span><span class="n">' + n + '</span><span class="p">' + (n ? pct(p) : '—') + '</span></li>';
    }
    function cname(code) { return code ? FTC.name(code, lang()) : t('ah.mk.nat_none'); }
    function mkView() {
      var M = MK(), ys = mkSeasons(), last = ys[ys.length - 1], g = S.mg, li = ys.length - 1;
      var MS = FH.MODES.filter(function (m) { return m !== 'Other' || ys.some(function (y) { return FH.counts(M, y, 'T').Other; }); });   // « Autre » seulement s'il n'est pas vide
      var data = ys.map(function (s) { return FH.counts(M, s, g); }), totals = data.map(function (o) { return MS.reduce(function (a, m) { return a + o[m]; }, 0); });
      var cur = FH.counts(M, S.ms, g), tot = MS.reduce(function (a, m) { return a + cur[m]; }, 0);
      var pctD = totals[li] ? pct(data[li].Draft / totals[li]) : '—';
      CHARTS = [{ id: 'ch-mk', kind: 'stack', cats: ys.map(sl), yName: t('ah.players'), totals: totals, fmt: function (v) { return nf(v, 0); }, alt: t('ah.mk.chart_alt', [sl(ys[0]), sl(last)]),
        series: MS.map(function (m) { return { key: m, name: modeName(m), data: data.map(function (o) { return o[m]; }) }; }) }];
      var legend = '<ul class="ah-legend" aria-hidden="true">' + MS.map(function (m) { return '<li><span class="sw ' + modeCls(m) + '"></span><b>' + esc(modeName(m)) + '</b></li>'; }).join('') + '</ul>';
      var tbl = '<details class="ah-data"><summary>' + esc(t('ah.mk.data')) + '</summary><div class="ft-scroll" tabindex="0" role="region" aria-label="' + esc(t('ah.mk.data')) + '"><table class="ft-stats"><thead><tr><th scope="col">' + esc(t('ui.season')) + '</th>' +
        MS.map(function (m) { return '<th scope="col">' + esc(modeName(m)) + '</th>'; }).join('') + '<th scope="col">' + esc(t('ui.total')) + '</th></tr></thead><tbody>' +
        ys.slice().reverse().map(function (s) { var o = FH.counts(M, s, g), n = MS.reduce(function (a, m) { return a + o[m]; }, 0); return '<tr><th scope="row">' + sl(s) + '</th>' + MS.map(function (m) { return '<td>' + o[m] + '</td>'; }).join('') + '<td><b>' + n + '</b></td></tr>'; }).join('') + '</tbody></table></div></details>';
      var h = '<section class="ah-card" aria-labelledby="h-mk1"><h2 class="ah-title" id="h-mk1">' + esc(t('ah.mk.h1')) + '</h2>' +
        '<p class="ah-take">' + esc(t('ah.mk.take1', [grpName(g), sl(last), data[li].Draft, totals[li], pctD])) + '</p>' + legend + '<div class="ah-chart" id="ch-mk" data-chart="mk"></div>' + tbl + '</section>';
      // détail d'une saison, avec les pourcentages ; nationalité : 7 premiers pays, puis « N autres pays » (un seul restant : nommé ; Gabriel 2026-12-01)
      var nat = FH.nations(M, S.ms, g), keys = Object.keys(nat).sort(function (a, b) { return nat[b] - nat[a] || cname(a).localeCompare(cname(b), lang()); }), ntot = keys.reduce(function (a, k) { return a + nat[k]; }, 0);
      var cut = keys.length === 8 ? 8 : 7, shown = keys.slice(0, cut), rest = keys.slice(cut), restN = rest.reduce(function (a, k) { return a + nat[k]; }, 0);
      var flag = function (code) { var u = code ? FTC.flagURL(code) : ''; return u ? '<img src="' + esc(u) + '" alt="" onerror="var s=document.createElement(\'span\');s.className=\'nf\';this.replaceWith(s)">' : '<span class="nf"></span>'; };   // repli : case neutre si le drapeau ne charge pas
      h += '<div class="ah-grid">' +
        '<section class="ah-card" aria-labelledby="h-mk2"><h2 class="ah-title" id="h-mk2">' + esc(t('ah.mk.h2', [sl(S.ms)])) + '</h2><p class="ah-take">' + esc(t('ah.mk.sub', [grpName(g), tot])) + '</p><ul class="ah-bars">' +
          MS.map(function (m) { return barRow('<span class="sw ' + modeCls(m) + '"></span>' + esc(modeName(m)), cur[m], tot, modeCls(m)); }).join('') + barRow(esc(t('ui.total')), tot, tot, '', ' tot') + '</ul></section>' +
        '<section class="ah-card" aria-labelledby="h-mk3"><h2 class="ah-title" id="h-mk3">' + esc(t('ah.mk.h3', [sl(S.ms)])) + '</h2><p class="ah-take">' + esc(t('ah.mk.sub', [grpName(g), ntot])) + '</p><ul class="ah-bars">' +
          shown.map(function (k) { return barRow(flag(k) + esc(cname(k)), nat[k], ntot, 'nat'); }).join('') +
          (rest.length ? barRow('<span class="nf"></span>' + esc(pl('ah.mk.nat_more', rest.length, [rest.length])), restN, ntot, 'nat') : '') + barRow(esc(t('ui.total')), ntot, ntot, '', ' tot') + '</ul></section></div>';
      return h + c.note(t('ah.mk.rule')) + (MS.indexOf('Other') >= 0 ? c.note(t('ah.mk.rule_other')) : '') + (EXP ? c.note(t('ah.mk.rule_exp')) : '');
    }

    // =================== 3. Transactions ===================
    function pickKey(a) { return FT.pickKey(a.year, a.round, a.team); }
    function pickName(a) { return t('ah.tr.pick_name', [a.year, ordL(a.round, true), a.team]); }
    function all() { return TX().trades.slice().reverse(); }   // de la plus récente à la plus ancienne
    // ---------- filtre Joueur (maquette docs/maquettes/echanges_filtre_joueur.html, approuvée par Gabriel le 2026-12-12, les 3 recommandations) ----------
    // Joueurs proposés : ceux des transactions et ceux repêchés avec un choix échangé (« repêché avec un choix échangé »). Règle commune des Fiches
    // (FTPC.hit : un mot du nom commence par le texte, sans accents). S.fpid : joueur choisi (filtre exact, ?pid=) ; sinon S.fp : texte (filtre partiel).
    function people() {
      return once('pp', function () {
        var R = c.R, PR = {}, NO = {}, by = {}, out = [];
        (R.player || []).forEach(function (p) { PR[p.id] = p; });
        (R.player_stint || []).slice().sort(function (a, b) { return (a.acquired_on || '') < (b.acquired_on || '') ? -1 : 1; }).forEach(function (x) { if (x.jersey_number != null) NO[x.player_id] = x.jersey_number; });
        function add(a, tid, kind) {
          var o = by[a.pid]; if (!o) { var r = PR[a.pid] || {}; o = by[a.pid] = { id: a.pid, name: a.name, first: a.first || null, last: a.last || null, g: a.grp || null, pos: a.pos || null, no: NO[a.pid] == null ? null : NO[a.pid], st: [], label: null, o: r.origin || 'franchise', n: 0, trs: {} }; out.push(o); }
          if (kind === 'p') o.n++; o.trs[tid] = 1;
        }
        TX().trades.forEach(function (tr) { tr.assets.forEach(function (a) { if (a.kind === 'player') add(a, tr.id, 'p'); else if (a.player) add(a.player, tr.id, 'k'); }); });
        return { list: out, by: by };
      });
    }
    function pmeta(p) { var n = Object.keys(p.trs).length; return p.n ? pl('ah.tr.sep', n, [n]) : t('ah.tr.f_via_pick'); }
    function pickCtx() { return { kind: 'card', players: people().list, exclude: null, meta: pmeta, minW: 400, near: 'ah.tr.f_near', enterKey: 'ah.tr.f_keys_enter', t: t }; }
    function chosenP() { var p = S.fpid != null ? people().by[S.fpid] : null; if (S.fpid != null && !p) S.fpid = null; if (p) S.fp = p.name; return p || null; }   // ?pid= d'un joueur absent des transactions : ignoré
    // joueurs visés : { pid: 1 } (choisi : lui seul ; texte : tous les joueurs proposés dont un mot commence par le texte), ou null sans filtre
    function targets() {
      var p = chosenP(), o = {}; if (p) { o[p.id] = 1; return o; }
      var n = PC.norm(S.fp); if (!n) return null;
      people().list.forEach(function (x) { if (PC.hit(x, n)) o[x.id] = 1; }); return o;
    }
    function filtered() {
      var T = targets(), no = +S.fn || null;
      return all().filter(function (tr) {
        if (no && tr.no !== no) return false;
        if (S.ft && tr.partner !== S.ft) return false;
        if (S.fd1 && okDate(S.fd1) && tr.on < S.fd1) return false;
        if (S.fd2 && okDate(S.fd2) && tr.on > S.fd2) return false;
        if (S.fk && !tr.assets.some(function (a) { return a.kind === 'pick' && pickKey(a) === S.fk; })) return false;
        if (T && !tr.assets.some(function (a) { return a.kind === 'player' ? T[a.pid] : a.player && T[a.player.pid]; })) return false;
        return true;
      });
    }
    // HT-1 : vue étroite (contenu < 760 px : téléphone, tablette en portrait) ; bandeau réduit par défaut en vue étroite, ouvert sinon.
    // S.fold : null (défaut), true, false ; remis à null au changement d'onglet (analysis_ui.view) ; jamais dans localStorage ni dans l'adresse.
    function narrow() { try { return !!(root.matchMedia && root.matchMedia('(max-width: 759.98px)').matches); } catch (e) { return false; } }
    // liste vide à cause d'un filtre caché : le bandeau s'ouvre (Gabriel, 2026-12-17)
    function folded() { if (S.tm !== 'tree' && !LIST.length && hiddenOn()) return false; return S.fold != null ? !!S.fold : narrow(); }
    // filtres cachés par la réduction qui sont actifs (le filtre Joueur reste visible : il n'est pas compté)
    function hiddenOn() { return S.tm === 'tree' ? (+S.gen !== 2 ? 1 : 0) : ['fk', 'ft', 'fd1', 'fd2', 'fn'].filter(function (k) { return S[k]; }).length; }
    function foldBtn() {
      var f = folded(), n = hiddenOn(), lb = S.tm === 'tree' ? t('ah.tr.options') : t('ah.tr.filters');
      return '<button type="button" class="btn ah-fbtn" data-ctl="fold" data-v="1" aria-expanded="' + !f + '" aria-controls="ah-more"' + (n ? ' aria-describedby="ah-fn"' : '') + '>' + IC.sliders + '<span>' + esc(lb) + '</span>' +
        (n ? '<span class="ah-fn" id="ah-fn"><span aria-hidden="true">' + n + '</span><span class="vh">' + esc(pl(S.tm === 'tree' ? 'ah.tr.options_on' : 'ah.tr.filters_on', n, [n])) + '</span></span>' : '') + IC.chev + '</button>';
    }
    function modeSeg() { return c.seg('tm', t('ah.view'), [['list', t('ah.tr.mode_list')], ['tree', t('ah.tr.mode_tree')]], S.tm); }
    function trTools(list) {
      if (S.tm === 'tree') return treeTools();
      var picks = {}, teams = {};
      TX().trades.forEach(function (tr) { if (tr.partner) teams[tr.partner] = 1; tr.assets.forEach(function (a) { if (a.kind !== 'player') picks[pickKey(a)] = a; }); });
      var pk = Object.keys(picks).sort(function (a, b) { var x = picks[a], y = picks[b]; return y.year - x.year || x.round - y.round || (x.team < y.team ? -1 : 1); });
      var dIn = function (k, lbl) { var bad = S[k] && !okDate(S[k]); return '<label class="fc-fld"><span>' + esc(lbl) + '</span><input class="ae-date" data-ctl="' + k + '" value="' + esc(S[k]) + '" placeholder="' + esc(t('ui.date_ph')) + '" inputmode="numeric" autocomplete="off"' + (bad ? ' aria-invalid="true" aria-describedby="err-' + k + '"' : '') + '></label>'; };
      var bad = ['fd1', 'fd2'].filter(function (k) { return S[k] && !okDate(S[k]); }), any = S.fp || S.fpid != null || S.fk || S.ft || S.fd1 || S.fd2 || S.fn;
      var T = S.fpid == null ? targets() : null, np = T ? Object.keys(T).length : 0;   // filtre partiel : nombre de joueurs visés
      // HT-1 : rangée principale (Affichage, Joueur, bouton Filtres) toujours visible ; rangée des autres filtres repliable (#ah-more) ;
      // le compteur passe en tête de la liste (HT-2). Bandeau ouvert en vue étroite : il n'est plus collant (CSS, .ah-tools[data-fold="0"]).
      var f = folded(), nh = hiddenOn(), fd = TOOLS_FOCUS; TOOLS_FOCUS = null;
      return '<div class="fc-tools ah-tools" data-mode="list" data-fold="' + (f ? 1 : 0) + '"><div class="fc-row ah-tools-main">' + modeSeg() + playerFld() + foldBtn() + '</div>' +
        '<div class="fc-row ah-tools-more" id="ah-more"' + (f ? ' hidden' : '') + ' role="group" aria-label="' + esc(t('ah.tr.filters')) + '">' +
        c.sel('fk', t('ui.pick'), [['', t('ah.tr.f_all')]].concat(pk.map(function (k) { return [k, pickName(picks[k])]; })), S.fk) +
        c.sel('ft', t('ah.tr.f_team'), [['', t('ah.tr.f_all')]].concat(Object.keys(teams).sort().map(function (k) { return [k, k + ' ' + tname(k)]; })), S.ft, 'short') +
        dIn('fd1', t('ah.tr.f_from')) + dIn('fd2', t('ah.tr.f_to')) +
        '<label class="fc-fld ah-fno"><span>' + esc(t('pl.col_no')) + '</span><input class="ah-fld-num" data-ctl="fn" value="' + esc(S.fn) + '" inputmode="numeric" autocomplete="off"></label></div>' +   // « Effacer les filtres » : en tête de la liste (HT-2), juste après dans l'ordre de Tab
        (bad.length ? '<p class="ae-derr" id="err-' + bad[0] + '" role="alert">' + IC.warnS + esc(t('an.dp.date_bad')) + '</p>' : '') + '</div>';
    }
    // case Joueur : nom du joueur choisi (bouton « Effacer le joueur » à la place de la loupe), ou texte du filtre partiel
    function playerFld() {
      var p = chosenP(), on = !!(p || S.fp);
      return '<div class="fc-fld"><span id="lb-fp">' + esc(t('ui.player')) + '</span><span class="fc-pickf"><input class="fc-pick pcombo" id="ah-fp" data-ctl="fp"' + (p ? ' data-id="' + p.id + '"' : '') +
        ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ft-pl" aria-labelledby="lb-fp" autocomplete="off" spellcheck="false" value="' + esc(p ? p.name : S.fp) + '" placeholder="' + esc(t('ah.tr.f_player_ph')) + '">' +
        (on ? '<button type="button" class="fc-pick-x" data-act="fp-clear" aria-label="' + esc(t('ah.tr.f_player_clear')) + '" title="' + esc(t('ah.tr.f_player_clear')) + '">' + IC.x + '</button>' : IC.find) + '</span></div>';
    }
    // nom de famille dans le résumé ; joueur visé : lettres trouvées surlignées (<mark>, comme la liste #ft-pl), nom entier pour un joueur choisi
    function mark(a, T) {
      var last = a.last || a.name, off = a.name.length - last.length; if (!T || !T[a.pid]) return esc(last);
      if (S.fpid != null) return '<mark>' + esc(last) + '</mark>';
      var h = PC.hit(people().by[a.pid] || a, PC.norm(S.fp)), mk = h ? h.marks.map(function (m) { return [m[0] - off, m[1] - off]; }).filter(function (m) { return m[0] >= 0; }) : [];
      return mk.length ? PC.marked(last, mk) : esc(last);
    }
    function summary(tr, dir, T) {
      var a = tr.assets.filter(function (x) { return x.dir === dir && x.kind === 'player'; }).map(function (x) { return mark(x, T); }), ks = tr.assets.filter(function (x) { return x.dir === dir && x.kind === 'pick'; }), np = ks.length;
      if (np) {   // choix dont le joueur repêché est visé : « 2 choix (dont Reza) »
        var pk = pl('ah.tr.picks', np, [np]), who = T ? ks.filter(function (x) { return x.player && T[x.player.pid]; }) : [];
        a.push(who.length ? esc(t('ah.tr.picks_incl', [pk, '\u0000'])).replace('\u0000', who.map(function (x) { return mark(x.player, T); }).join(', ')) : esc(pk));
      }
      return a.length ? a.join(', ') : '<span class="nil">' + esc(t('ah.tr.nothing')) + '</span>';
    }
    // HT-2 : tête de la liste = compteur (annoncé) et, si un filtre est actif, « Effacer les filtres » ; même hauteur que la tête du détail (HT-5)
    function listHead(list) {
      var any = S.fp || S.fpid != null || S.fk || S.ft || S.fd1 || S.fd2 || S.fn, T = S.fpid == null ? targets() : null, np = T ? Object.keys(T).length : 0;
      return '<div class="ah-tl-head"><p class="ah-count" role="status"><b>' + esc(t('ah.tr.count', [list.length, TX().trades.length])) + '</b> ' + esc(t('ah.tr.count_lbl')) +
        (np ? '<span class="who">' + esc(pl('ah.tr.f_players', np, [S.fp.trim(), np])) + '</span>' : '') + '</p>' +
        (any ? '<button type="button" class="ah-lnk" data-ctl="fclear" data-v="2">' + IC.x + esc(t('rec.filters_clear')) + '</button>' : '<span class="ah-ord">' + esc(t('ah.tr.order')) + '</span>') + '</div>';
    }
    function listView(list, cur) {
      var X = TX(), T = targets(), h = '<div class="ah-tl-wrap">' + listHead(list) + '<div class="ah-tl-scroll" tabindex="-1"><ol class="ah-tl" aria-label="' + esc(t('ah.tr.list')) + '">', last = null, by = {};
      list.forEach(function (tr) { by[tr.shown] = (by[tr.shown] || 0) + 1; });   // classement : frontière du 16 septembre (trades_core, shown)
      list.forEach(function (tr) {
        if (tr.shown !== last) { h += '<li class="sep" aria-hidden="true"><b>' + sl(tr.shown) + '</b><span>' + esc(pl('ah.tr.sep', by[tr.shown], [by[tr.shown]])) + '</span></li>'; last = tr.shown; }
        var dv = X.pickValue(tr, 'in') - X.pickValue(tr, 'out');
        var on = !!(cur && cur.id === tr.id);   // HT-3 : un seul arrêt de Tab (la transaction affichée), ↑ ↓ Début Fin dans la liste
        h += '<li><button type="button" data-tr="' + tr.id + '" aria-current="' + on + '" tabindex="' + (on ? 0 : -1) + '"><span class="no">' + tr.no + '</span><span class="hd">' + teamChip(tr.partner) + '<span class="d">' + esc(dshort(tr.on)) + '</span></span>' +
          (X.hasPicks(tr) ? '<span class="val" title="' + esc(t('ah.tr.val_tip')) + '">' + esc(sgn(dv, 1)) + '</span>' : '<span class="val"></span>') +
          '<span class="sm"><span>' + IC.in + '<span class="vh">' + esc(t('dir.in')) + '</span></span><span>' + summary(tr, 'in', T) + '</span><span>' + IC.out + '<span class="vh">' + esc(t('dir.out')) + '</span></span><span>' + summary(tr, 'out', T) + '</span></span>' + IC.go + '</button></li>';
      });
      return h + '</ol></div></div>';
    }
    // « Corriger dans Effectif › Transactions » (revue 4g) : ouvre la saison de la transaction (events_ui.js, ?tr=<id>)
    function fixLink(tr) {
      var SH = root.FTSHELL, q = SH && SH.search && root.location ? SH.search(root.location.search || '') : '';
      return '<a class="ft-xlink" data-to="roster.trades" href="roster.html' + (q ? q + '&' : '?') + 'tr=' + tr.id + '#trades">' + esc(t('nav.fix_in', [t('nav.g.roster') + ' › ' + t('nav.t.roster.trades')])) + (SH ? SH.icon('go') : '') + '</a>';
    }
    function cardHref(a) { return 'cards.html?pid=' + a.pid + '#' + (a.grp === 'G' || a.pos === 'G' ? 'goalie' : 'player'); }
    function ownedHref(a) { return 'draft.html?pick=' + encodeURIComponent(pickKey(a)) + '#owned'; }
    function rankTxt(basis, overall) { return overall == null ? '' : t(basis === 'recorded' || basis === 'exact' ? 'ah.tr.pick_rank' : basis === 'middle' ? 'ah.tr.pick_mid' : 'ah.tr.pick_proj', [ordL(overall)]); }
    function plink(p) { return '<a class="ah-lnk" href="' + cardHref(p) + '">' + esc(p.name) + '</a>'; }
    function stepHtml(st, tr) {
      var here = st.t === 'trade' && st.tid === tr.id, d = st.on ? esc(dshort(st.on)) : '', x = '', cls = here ? 'here' : '';
      if (st.t === 'trade') x = esc(t(st.dir === 'in' ? 'ah.tr.in_h' : 'ah.tr.out_h', [st.who || '?'])) + (here ? ' <span class="here-tag">' + esc(t('ah.st.here')) + '</span>' : ' <button type="button" class="ah-lnk" data-tr="' + st.tid + '">' + esc(t('ah.st.tr', [st.no])) + '</button>');
      else if (st.t === 'pick_init') x = esc(t('ah.st.pick_init', [st.team]));
      else if (st.t === 'drafted_with') x = esc(t('ah.st.drafted_with', ['\u0000', '\u0001'])).replace('\u0000', esc(st.overall ? ordL(st.overall) : '?')).replace('\u0001', plink(st.p));
      else if (st.t === 'drafted') x = esc(st.overall ? t('ah.st.drafted', [ordL(st.overall)]) : t('ah.st.drafted_nopk'));
      else if (st.t === 'pick_origin') { var pa = { year: st.y, round: st.r, team: st.team }; x = esc(t('ah.st.pick_origin', ['\u0000'])).replace('\u0000', '<a class="ah-lnk" href="' + ownedHref(pa) + '">' + esc(pickName(pa)) + '</a>'); }
      else if (st.t === 'arr') x = esc(arrTxt(st.via));
      else if (st.t === 'dep') x = esc(depTxt(st.via));
      else if (st.t === 'stay') { x = esc(t('ah.st.stay')); cls += ' fut'; }
      else if (st.t === 'pick_held') { x = esc(t('ah.st.pick_held', [rankTxt(st.basis, st.overall)])); cls += ' fut'; }
      else return '';
      return '<li class="' + cls + '"><span class="d">' + d + '</span><span class="x">' + x + '</span></li>';   // ordre chronologique, sans sous-étapes (Gabriel, 2026-12-02)
    }
    // arrivée et départ d'un séjour (player_stint.acquired_via / departed_via) ; valeur imprévue : « Autre »
    function arrTxt(v) { return v === 'Start' ? t(EXP ? 'ah.st.arr.StartExp' : 'ah.st.arr.Start') : v === 'Free Agent' || v === 'Waivers' ? t('ah.st.arr.' + v) : v === 'Trade' ? t('via.trade') : v === 'Draft' ? t('ah.st.drafted_nopk') : t('ah.mk.other'); }
    function depTxt(v) { return v === 'Release' || v === 'Retirement' || v === 'Buy Out' ? t('ah.st.dep.' + v) : v === 'Waivers' ? t('via.waivers') : v === 'Offer Sheet' ? t('os.unmatched') : v === 'Trade' ? t('via.trade') : t('ah.mk.other'); }
    function treeBtn(k, nm) { return '<button type="button" class="ah-lnk" data-tree="' + esc(k) + '" title="' + esc(t('ah.tree.btn_tip', [nm])) + '">' + IC.tree + esc(t('ah.tr.mode_tree')) + '</button>'; }
    function itemHtml(a, tr) {
      var open = !!S.open[a.aid], h, nm = a.kind === 'player' ? a.name : pickName(a), pathId = 'path-' + a.aid;
      var acts = '<button type="button" class="ah-lnk" data-path="' + esc(a.aid) + '" aria-expanded="' + open + '" aria-controls="' + pathId + '" title="' + esc(t('ah.tr.path_tip', [nm])) + '">' + IC.chev + esc(t('ah.tr.path')) + '</button>';
      if (a.kind === 'player') {
        var chips = [];
        if (a.age != null) chips.push('<span>' + esc(t('ah.tr.age', [a.age])) + '</span>');
        if (a.unsigned) chips.push('<span>' + esc(t('ah.tr.unsigned')) + '</span>');
        else {
          var n = a.yearN;
          chips.push('<span title="' + esc(t('ah.tr.exp', [sl(a.cend)])) + '">' + esc(ts('ah.tr.exp', [sl(a.cend)])) + '</span>');
          var yt = t('ah.tr.year_n', [n, a.cyears]) + (a.slid ? ' ; ' + pl('ah.tr.slid', a.slid, [a.slid]) : '');   // glissement d'un contrat d'entrée (Gabriel, 2026-12-01)
          chips.push(n >= 1 ? '<span title="' + esc(yt) + '">' + esc(ts('ah.tr.year_n', [n, a.cyears])) + '</span>' : '<span>' + esc(t('ah.tr.starts', [sl(a.cfirst)])) + '</span>');
        }
        acts = '<a class="ah-lnk" href="' + cardHref(a) + '" title="' + esc(t('ah.tr.card_tip', [a.name])) + '">' + IC.card + esc(t('ah.tr.card')) + '</a>' + acts + treeBtn('p' + a.pid, a.name);
        var ret = '';
        if (a.ret && a.dir === 'in') ret = '<p class="ah-it-ret">' + IC.lock + '<span>' + esc(pl('ah.tr.ret_in', a.ret.years, [money(a.ret.amount), tr.partner, a.ret.years])) + '</span></p>';
        if (a.ret && a.dir === 'out') ret = '<p class="ah-it-ret cost">' + IC.warnS + '<span>' + esc(pl('ah.tr.ret_out', a.ret.years, [money(a.ret.amount), a.ret.years])) + '</span></p>';
        var aav = a.aav.length ? a.aav[0][1] : null;
        h = '<div class="ah-it-top"><abbr class="ps" title="' + esc(t('pc.long_' + a.pos)) + '">' + esc(pc(a.pos)) + '</abbr><span class="nm"><a href="' + cardHref(a) + '" tabindex="-1">' + esc(a.name) + '</a></span>' +
          (a.unsigned || aav == null ? '' : '<span class="v" title="' + esc(t('col.aav')) + '"><small>' + esc(t('col.aav', true)) + '</small>' + esc(money(aav)) + '</span>') + '</div><p class="ah-it-meta ah-chips">' + chips.join('') + '</p>' + ret;
      } else {
        acts = '<a class="ah-lnk" href="' + ownedHref(a) + '" title="' + esc(t('ah.tr.owned_tip')) + '">' + IC.ticket + esc(t('nav.t.draft.owned')) + '</a>' + acts + treeBtn('k' + pickKey(a), pickName(a));
        h = '<div class="ah-it-top"><span class="ps">' + esc(t('ui.pick')) + '</span><span class="nm">' + esc(pickName(a)) + '</span><span class="v" title="' + esc(t('ah.tr.value_tip', [a.overall == null ? '—' : a.overall])) + '"><small>' + esc(t('ah.tr.value')) + '</small>' + nf(a.value, 2) + '</span></div><p class="ah-it-meta">' + esc(rankTxt(a.basis, a.overall)) + '</p>';
      }
      return '<li class="ah-it ah-k-' + a.kind + '" data-aid="' + esc(a.aid) + '">' + h + '<div class="ah-it-acts">' + acts + '</div>' +
        (open ? '<ol class="ah-path" id="' + pathId + '">' + TX().chain(a).map(function (s) { return stepHtml(s, tr); }).join('') + '</ol>' : '') + '</li>';
    }
    function capTable(tr) {
      var C = TX().cap(tr), rows = C.rows;
      if (!rows.length) return '<section class="ah-cap" aria-labelledby="h-cap"><h3 class="ae-h" id="h-cap">' + esc(t('ah.tr.cap_h')) + '</h3>' + c.note(t('ah.tr.cap_none')) + '</section>';
      var ys = []; for (var y = C.s0; y <= C.maxS; y++) ys.push(y);
      var cell = function (v) { return v == null ? '<td class="nil">—</td>' : '<td>' + esc(sgn(v / 1e6, 3)) + '</td>'; };
      return '<section class="ah-cap" aria-labelledby="h-cap"><h3 class="ae-h" id="h-cap">' + esc(t('ah.tr.cap_h')) + '<span class="sub">' + esc(t('ah.tr.cap_sub')) + '</span></h3><div class="ft-scroll" tabindex="0" role="region" aria-labelledby="h-cap"><table class="ft-stats ah-capt"><thead><tr><th scope="col"><span class="vh">' + esc(t('ah.tr.cap_h')) + '</span>' + esc(t('an.musd').replace('{0}', '').trim()) + '</th>' +
        ys.map(function (x) { return '<th scope="col">' + sl(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r) { var lb = r.ret ? t('ah.tr.cap_row_ret', [r.a.name]) : r.a.name, sub = !r.ret && r.a.ret && r.a.dir === 'in' ? t('ah.tr.cap_ret_mark', [tr.partner]) : '';
          return '<tr><th scope="row"><span class="dir" aria-hidden="true">' + (r.sg > 0 ? '+' : '−') + '</span>' + esc(lb) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</th>' + ys.map(function (x) { return cell(r.m[x]); }).join('') + '</tr>'; }).join('') +
        '</tbody><tfoot><tr><th scope="row">' + esc(t('ah.tr.cap_net')) + '</th>' + ys.map(function (x) { var v = C.net(x); return '<td>' + (v == null ? '—' : esc(sgn(v / 1e6, 3))) + '</td>'; }).join('') + '</tr></tfoot></table></div>' +
        c.note(t('ah.tr.cap_note')) + '</section>';
    }
    // chiffre du résumé : signe et flèche ; vert = favorable à l'équipe (masse en baisse, valeur des choix en hausse), ambre = défavorable ;
    // le mot (hausse, baisse, gain, perte) n'est lu que par les lecteurs d'écran (décision de Gabriel du 2026-12-01 : « sans mots »)
    function stat(v, kind, d) {   // masse : montant abrégé signé selon la langue (« −1,160 M $ » / « −$1.160M », FTUNITS.money)
      if (v == null || isZeroTxt(nf(Math.abs(kind === 'pay' ? v / 1e6 : v), d))) return '<span class="ah-net zero">' + esc(t('ah.tr.flat')) + '</span>';   // valeur arrondie à 0 : ni flèche ni couleur
      var fav = kind === 'pay' ? v < 0 : v > 0, word = kind === 'pay' ? t(v > 0 ? 'ah.tr.sr_up' : 'ah.tr.sr_down') : t(v > 0 ? 'ah.tr.sr_gain' : 'ah.tr.sr_loss');
      return '<span class="ah-net ' + (fav ? 'fav' : 'unf') + '">' + (v > 0 ? IC.up : IC.dn) + '<b>' + esc(kind === 'pay' ? money(v, { abbr: 'M', dec: d, sign: true }) : sgn(v, d)) + '</b><span class="vh">' + esc(word) + '</span></span>';
    }
    function teamBlock(tr, mine, pay, val) {
      var X = TX(), dir = mine ? 'in' : 'out', as = tr.assets.filter(function (a) { return a.dir === dir; }), code = mine ? c.ourCode : tr.partner, nm = mine ? c.ourName() : tname(tr.partner);
      var chip = mine ? teamChip(code, { c1: 'var(--base1)', c2: 'var(--base2)', title: nm }) : teamChip(code);
      return '<section class="ah-team' + (mine ? ' mine' : '') + '" aria-labelledby="h-tm-' + dir + '"><div class="ah-team-h"><h3 id="h-tm-' + dir + '">' + chip + '<span>' + esc(nm) + '</span></h3>' +
        // HT-6 : deux chiffres côte à côte, libellé court au-dessus (texte long en infobulle), chiffre dessous : le libellé n'écrase plus le chiffre
        '<dl class="ah-stats"><div title="' + esc(t('ah.tr.sum_pay') + ' — ' + t('ah.tr.sum_pay_sub', [sl(tr.season)])) + '"><dt>' + esc(t('ah.tr.sum_pay', true)) + '<small>' + esc(ts('ah.tr.sum_pay_sub', [sl(tr.season)])) + '</small></dt><dd>' + stat(pay, 'pay', 3) + '</dd></div>' +
        '<div title="' + esc(t('ah.tr.sum_val')) + '"><dt>' + esc(t('ah.tr.sum_val', true)) + '<small>' + esc(t('ah.tr.sum_val_sub')) + '</small></dt><dd>' + (X.hasPicks(tr) ? stat(val, 'val', 2) : '<span class="ah-net zero">' + esc(t('ah.tr.nothing')) + '</span>') + '</dd></div></dl></div>' +
        '<h4 class="ah-recv">' + (mine ? IC.in : IC.out) + esc(t(mine ? 'ah.tr.in_h' : 'ah.tr.out_h', [tname(tr.partner)])) + '</h4>' +
        (as.length ? '<ul class="ah-items">' + as.map(function (a) { return itemHtml(a, tr); }).join('') + '</ul>' : '<p class="ah-it-meta">' + esc(t('ah.tr.nothing')) + '</p>') +
        (mine ? '' : c.note(t('ah.tr.sum_partner_note'))) + '</section>';
    }
    function detailView(tr, list) {
      var X = TX(), i = list.indexOf(tr), older = list[i + 1], newer = list[i - 1], C = X.cap(tr), pay = C.net(tr.season) || 0, val = X.pickValue(tr, 'in') - X.pickValue(tr, 'out');
      var allOpen = tr.assets.every(function (a) { return S.open[a.aid]; });
      // HT-5 : tête du détail alignée sur la tête de la liste ; Précédente / Suivante collés au n° (près de la liste), icône + mot ;
      // vue étroite : « Retour à la liste » en premier (même tête, collée sous l'en-tête). « Déplier tous les parcours » passe au-dessus des éléments.
      var nav = '<div class="ah-td-nav"><button type="button" class="btn small" data-ctl="trnav" data-v="older" title="' + esc(t('ah.tr.prev_tip')) + '"' + (older ? '' : ' aria-disabled="true"') + '>' + IC.prev + '<span>' + esc(t('ah.tr.prev')) + '</span></button>' +
        '<button type="button" class="btn small" data-ctl="trnav" data-v="newer" title="' + esc(t('ah.tr.next_tip')) + '"' + (newer ? '' : ' aria-disabled="true"') + '><span>' + esc(t('ah.tr.next')) + '</span>' + IC.go + '</button></div>';
      return '<article class="ah-td" aria-labelledby="h-td" data-trade="' + tr.id + '"><div class="ah-td-head">' +
        '<button type="button" class="btn small ah-back" data-ctl="trback" data-v="1" aria-label="' + esc(t('ah.tr.back_list')) + '">' + IC.prev + '<span aria-hidden="true">' + esc(t('ah.tr.back_list', true)) + '</span></button>' +
        '<h2 class="ah-td-no" id="h-td" tabindex="-1"><span>' + esc(t('ah.tr.no')) + '</span><b>' + tr.no + '</b></h2>' + nav + '</div>' +
        '<div class="ah-td-body"><p class="ah-td-meta"><span>' + esc(t('ah.tr.date_season', [dlong(tr.on), sl(tr.shown)])) + '</span>' + fixLink(tr) + '</p><div class="ah-sum">' + teamBlock(tr, true, pay, val) + teamBlock(tr, false, -pay, -val) + '</div>' +
        '<p class="ah-paths"><button type="button" class="ah-lnk" data-ctl="paths" data-v="' + (allOpen ? 'close' : 'open') + '">' + IC.chev + esc(t(allOpen ? 'ah.tr.paths_close' : 'ah.tr.paths_open')) + '</button></p>' +
        capTable(tr) + '</div></article>';
    }

    // ---------- arbre des transactions (provenance au-dessus, devenir au-dessous) ----------
    // HT-7 : étiquette de la case centrale selon le cas (Gabriel, 2026-12-17) : choix → « Choix de repêchage » (asset.pick) ;
    // joueur repêché par l'équipe avec un choix (arête « draft » dans la provenance) → « Joueur repêché » (ah.tree.root) ; autre joueur → « Joueur » (ui.player)
    var ROOTUP = null;
    function rootLbl(n) { return n.t !== 'p' ? t('asset.pick') : (ROOTUP || []).some(function (ev) { return ev.e && ev.e.t === 'draft'; }) ? t('ah.tree.root') : t('ui.player'); }
    function nodeName(n) { return n.t === 'p' ? n.name : pickName(n); }
    function gCard(n, isRoot) {
      var nm = nodeName(n), lk = n.t === 'p' ? '<a class="ah-lnk" href="' + cardHref(n) + '" title="' + esc(t('ah.tr.card_tip', [nm])) + '">' + IC.card + esc(t('ah.tr.card')) + '</a>'
        : '<a class="ah-lnk" href="' + ownedHref(n) + '" title="' + esc(t('ah.tr.owned_tip')) + '">' + IC.ticket + esc(t('nav.t.draft.owned')) + '</a>';
      var pill = n.t === 'p' ? '<abbr class="ps" title="' + esc(t('pc.long_' + n.pos)) + '">' + esc(pc(n.pos)) + '</abbr>' : '<span class="ps">' + esc(t('ui.pick')) + '</span>';
      var sub = n.t === 'k' && n.overall ? '<span class="gt-sub">' + esc(rankTxt(n.basis, n.overall)) + '</span>' : '';
      return '<div class="gt-card' + (isRoot ? ' root' : '') + '" data-node="' + esc(n.k) + '">' + (isRoot ? '<span class="gt-rootlbl">' + esc(rootLbl(n)) + '</span>' : '') + '<span class="gt-top">' + pill +
        (isRoot ? '<b class="gt-nm">' + esc(nm) + '</b>' : '<button type="button" class="gt-nm" data-root="' + esc(n.k) + '" title="' + esc(t('ah.tree.center', [nm])) + '">' + esc(nm) + '</button>') + '</span>' + sub + '<span class="gt-acts">' + lk + '</span>' +
        (n.more ? '<span class="gt-more">' + esc(t('ah.tree.more')) + '</span>' : '') + '</div>';
    }
    function gEdge(e) {
      if (e.t === 'trade') return '<button type="button" class="gt-edge" data-tr="' + e.tid + '" title="' + esc(t('ah.tree.edge_tip', [e.no])) + '">' + IC.swap + '<b>' + esc(t('ah.st.tr', [e.no])) + '</b><span>' + esc(dshort(e.on)) + '</span>' + teamChip(e.who) + '</button>';
      if (e.t === 'draft') return '<span class="gt-edge draft">' + IC.ticket + '<b>' + esc(e.overall ? t('ah.tree.edge_draft', [e.year, ordL(e.overall)]) : t('ah.tree.drafted_pre', [e.year])) + '</b></span>';
      var txt = e.t === 'origin' ? (e.via === 'pick_init' ? t('dft.own_det_start') : e.via === 'Start' ? (EXP ? t('ah.st.arr.StartExp') : t('via.start')) : arrTxt(e.via))
        : e.via === 'stay' ? t('ah.st.stay') : e.via === 'pick_held' ? t('ah.tree.fate_held') : depTxt(e.via);
      return '<span class="gt-edge leaf">' + esc(txt) + (e.on ? '<span>' + esc(dshort(e.on)) + '</span>' : '') + '</span>';
    }
    function upEv(ev) { return '<li class="gt-ev">' + (ev.items.length ? '<ul class="gt-up">' + ev.items.map(upItem).join('') + '</ul>' : '') + gEdge(ev.e) + '</li>'; }
    function upItem(n) { return '<li>' + (n.evs.length ? '<ul class="gt-up">' + n.evs.map(upEv).join('') + '</ul>' : '') + gCard(n) + '</li>'; }
    function downEv(ev) { return '<li class="gt-ev">' + gEdge(ev.e) + (ev.items.length ? '<ul class="gt-down">' + ev.items.map(downItem).join('') + '</ul>' : '') + '</li>'; }
    function downItem(n) { return '<li>' + gCard(n) + (n.evs.length ? '<ul class="gt-down">' + n.evs.map(downEv).join('') + '</ul>' : '') + '</li>'; }
    function treeRoot() {
      var X = TX(); if (X.hasItem(S.root)) return S.root;
      var tr = X.trades[X.trades.length - 1], a = tr && tr.assets[0]; S.root = a ? (a.kind === 'player' ? 'p' + a.pid : 'k' + pickKey(a)) : null; return S.root;
    }
    function treeTools() {
      var o = TX().treeItems(), rk = treeRoot();
      var pls = o.players.map(function (n) { return [n.k, n.name + ' (' + pc(n.pos || 'C') + ')']; }).sort(function (a, b) { return a[1].localeCompare(b[1], lang()); });
      var f = folded();   // HT-1 : en arborescence, la rangée repliable ne contient que Générations
      return '<div class="fc-tools ah-tools" data-mode="tree" data-fold="' + (f ? 1 : 0) + '"><div class="fc-row ah-tools-main">' + modeSeg() +
        '<label class="fc-fld"><span>' + esc(t('ah.tree.item')) + '</span><select class="fc-sel era" data-ctl="root"><optgroup label="' + esc(t('ah.players')) + '">' +
          pls.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === rk ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</optgroup><optgroup label="' + esc(t('ah.tree.picks')) + '">' +
          o.picks.map(function (n) { return '<option value="' + esc(n.k) + '"' + (n.k === rk ? ' selected' : '') + '>' + esc(pickName(n)) + '</option>'; }).join('') + '</optgroup></select></label>' +
        foldBtn() + '</div><div class="fc-row ah-tools-more" id="ah-more"' + (f ? ' hidden' : '') + '>' +
        c.sel('gen', t('ah.tree.gen'), [1, 2, 3, 4].map(function (n) { return [n, String(n)]; }), S.gen, 'short') + '</div></div>';
    }
    function treeView() {
      CHARTS = []; var rk = treeRoot(); if (!rk) return '';
      var T = TX().tree(rk, S.gen), nm = nodeName(T.root); ROOTUP = T.up;
      var h = '<section class="ah-card gt-card-wrap" aria-labelledby="h-tree"><h2 class="ah-title" id="h-tree">' + esc(t('ah.tree.title', [nm])) + '</h2><p class="ah-take">' + esc(t('ah.tree.legend')) + '</p>';
      if (!T.linked) h += c.msg('', t('ah.tree.none_lead', [nm]), t('ah.tree.none_body'), '', 'nolink');
      h += '<div class="gt-wrap" tabindex="0" role="region" aria-label="' + esc(t('ah.tree.title', [nm])) + '"><div class="gt">' +
        '<p class="gt-band up">' + IC.up + esc(t('ah.tree.up')) + '</p>' + (T.up.length ? '<ul class="gt-up gt-root-up">' + T.up.map(upEv).join('') + '</ul>' : '') + gCard(T.root, true) +
        (T.down.length ? '<ul class="gt-down gt-root-down">' + T.down.map(downEv).join('') + '</ul>' : '') + '<p class="gt-band down">' + IC.dn + esc(t('ah.tree.down')) + '</p></div></div></section>';
      return h + c.note(t('ah.tree.rule'));
    }
    var LIST = [], TOOLS_FOCUS = null;
    function trToolsHtml() { LIST = filtered(); return trTools(LIST); }
    function trView() {
      if (S.tm === 'tree') return treeView();
      var list = LIST, cur = list.filter(function (x) { return x.id === S.tr; })[0] || list[0] || null; CHARTS = [];
      if (cur) S.tr = cur.id;
      if (!list.length) S.trOpen = false;
      if (!list.length) return '<div class="ft-empty" role="status" data-state="nomatch">' + IC.empty + '<p class="lead">' + esc(t('ah.tr.none')) + '</p><button type="button" class="btn primary" data-ctl="fclear" data-v="1">' + esc(t('rec.filters_clear')) + '</button></div>';
      // HT-4 : vue étroite, détail en plein écran (data-open="1") ; en vue large, data-open est sans effet (liste et détail côte à côte)
      return '<div class="ah-tr" data-open="' + (S.trOpen ? 1 : 0) + '">' + listView(list, cur) + detailView(cur, list) + '</div>';
    }

    // =================== page ===================
    function isEmpty(tab) { return tab === 'trades' ? !TX().trades.length : !EV().length; }
    function emptyView(tab) {
      var k = tab === 'trades' ? ['ah.tr.empty_lead', 'ah.tr.empty_body', 'ah.tr.empty_go', 'roster.html#trades'] : ['ah.ev.empty_lead', 'ah.ev.empty_body', 'card.empty_go_sk', 'stats.html'];
      return '<div class="ft-empty" role="status" data-state="empty">' + IC.empty + '<p class="lead">' + esc(t(k[0])) + '</p><p>' + esc(t(k[1])) + '</p><a class="btn primary" href="' + k[3] + '">' + esc(t(k[2])) + '</a></div>';
    }
    function view(tab) {
      CHARTS = [];
      if (tab === 'evolution') return evTools() + evView();
      if (tab === 'makeup') return mkTools() + mkView();
      return trToolsHtml() + trView();
    }
    // boutons : retourne le sélecteur à qui rendre le focus, ou null
    function act(ds) {
      var cl = ds.ctl, v = ds.v;
      if (ds.tr != null) { var id = +ds.tr; if (!TX().byId[id]) return null; S.tm = 'list'; S.tr = id; if (!filtered().some(function (x) { return x.id === id; })) { S.fp = S.fk = S.ft = S.fd1 = S.fd2 = S.fn = ''; S.fpid = null; }
        // HT-4 : vue étroite → détail en plein écran, une entrée d'historique (bouton Précédent = retour à la liste), focus sur le titre du détail
        if (narrow()) { if (!S.trOpen) { S.trOpen = true; if (root.FTAH_NAV) root.FTAH_NAV.open(id); } else if (root.FTAH_NAV) root.FTAH_NAV.swap(id); return '#h-td'; }
        return '.ah-tl [data-tr="' + id + '"]'; }
      if (cl === 'trback') { if (!S.trOpen) return null; S.trOpen = false; if (v !== 'pop' && root.FTAH_NAV) root.FTAH_NAV.back(); return '.ah-tl [data-tr="' + S.tr + '"]'; }   // HT-4
      if (cl === 'fold') { S.fold = !folded(); if (!S.fold) TOOLS_FOCUS = 1; return '[data-ctl="fold"]'; }   // HT-1 : état jamais enregistré
      if (ds.tree != null) { if (!TX().hasItem(ds.tree)) return null; S.tm = 'tree'; S.root = ds.tree; return 'select[data-ctl="root"]'; }
      if (ds.root != null) { if (!TX().hasItem(ds.root)) return null; S.root = ds.root; return 'select[data-ctl="root"]'; }
      if (ds.path != null) { var p = String(ds.path); if (S.open[p]) delete S.open[p]; else S.open[p] = 1; return 'button[data-path="' + p + '"]'; }
      if (cl === 'ev') { if (['chart', 'tiles', 'table'].indexOf(v) < 0) return null; S.ev = v; return '[data-ctl="ev"][data-v="' + v + '"]'; }
      if (cl === 'tg' || cl === 'mg') { if (GRPS.indexOf(v) < 0) return null; S[cl] = v; return '[data-ctl="' + cl + '"][data-v="' + v + '"]'; }
      if (cl === 'tm') { if (v !== 'list' && v !== 'tree') return null; S.tm = v; S.trOpen = false; return '[data-ctl="tm"][data-v="' + v + '"]'; }
      if (cl === 'fclear') { S.fp = S.fk = S.ft = S.fd1 = S.fd2 = S.fn = ''; S.fpid = null; return v === '2' ? '.ah-tl button[tabindex="0"]' : 'input[data-ctl="fp"]'; }
      if (cl === 'trnav') { var L2 = filtered(), i = L2.map(function (x) { return x.id; }).indexOf(S.tr), n = L2[v === 'older' ? i + 1 : i - 1]; if (!n) return null; S.tr = n.id; if (S.trOpen && root.FTAH_NAV) root.FTAH_NAV.swap(n.id); return '[data-ctl="trnav"][data-v="' + v + '"]'; }
      if (cl === 'paths') { var tr = TX().byId[S.tr]; if (!tr) return null; tr.assets.forEach(function (a) { if (v === 'open') S.open[a.aid] = 1; else delete S.open[a.aid]; }); return '[data-ctl="paths"]'; }
      return null;
    }
    function choose(cl, v) {
      if (cl === 'm') { if (MEAS.indexOf(v) < 0) return null; S.m = v; return 'select[data-ctl="m"]'; }
      if (cl === 'ms') { var s = +v; if (!MK()[s]) return null; S.ms = s; return 'select[data-ctl="ms"]'; }
      if (cl === 'root') { if (!TX().hasItem(v)) return null; S.root = v; return 'select[data-ctl="root"]'; }
      if (cl === 'gen') { var g = +v; if ([1, 2, 3, 4].indexOf(g) < 0) return null; S.gen = g; return 'select[data-ctl="gen"]'; }
      if (cl === 'fk' || cl === 'ft') { S[cl] = String(v || ''); return 'select[data-ctl="' + cl + '"]'; }
      return null;
    }
    // filtre Joueur validé (Entrée, Tab, clic sur un nom, champ quitté) ; id : joueur pris dans la liste #ft-pl (filtre exact).
    // Texte : nom exact unique, sinon seul nom possible → ce joueur (exact) ; sinon filtre partiel sur le texte, jamais de refus ; vide : filtre retiré.
    // → 'input[data-ctl="fp"]' si le filtre a changé, sinon null
    function pick(raw, id) {
      var P = people(), txt = String(raw == null ? '' : raw).trim(), fp0 = S.fp, id0 = S.fpid, one = null;
      if (id != null && P.by[id]) one = P.by[id];
      else if (txt) {
        var cur = chosenP(); if (cur && PC.norm(txt) === PC.norm(cur.name)) one = cur;   // nom affiché validé tel quel
        else { var m = PC.match(txt, pickCtx()), ex = m.on.filter(function (x) { return x.h.rank === 0; }); one = ex.length === 1 ? ex[0].p : !ex.length && m.on.length === 1 ? m.on[0].p : null; }
      }
      if (one) { S.fpid = one.id; S.fp = one.name; } else { S.fpid = null; S.fp = txt; }
      return S.fp === fp0 && S.fpid === id0 ? null : 'input[data-ctl="fp"]';
    }
    // champs texte (Entrée ou champ quitté) : joueur, dates, n°
    function input(cl, v) {
      if (cl === 'fp') return pick(v, null);
      if (['fd1', 'fd2', 'fn'].indexOf(cl) < 0) return null;
      v = String(v == null ? '' : v).trim(); if (cl === 'fn' && v && !/^\d+$/.test(v)) v = '';
      if (S[cl] === v) return null; S[cl] = v; return 'input[data-ctl="' + cl + '"]';
    }
    // texte annoncé après un changement de filtre (« 12 sur 174 transactions affichées »)
    function shown() { return t('ah.tr.count', [filtered().length, TX().trades.length]) + ' ' + t('ah.tr.count_lbl'); }
    return { view: view, isEmpty: isEmpty, emptyView: emptyView, act: act, choose: choose, input: input, pick: pick, pickCtx: pickCtx, shown: shown, charts: function () { return CHARTS; } };
  }

  // ---------- dessin des graphiques (navigateur) : ECharts si chargé, sinon repli SVG ; même spécification ----------
  var LSTYLE = { X: { c: 'ink1', w: 2.4, dash: null, sym: 'none' }, T: { c: 'ink1', w: 3, dash: null, sym: 'circle' }, F: { c: 'ink2', w: 2, dash: null, sym: 'none' }, D: { c: 'fg', w: 1.6, dash: [6, 4], sym: 'none' }, G: { c: 'muted', w: 1.6, dash: [2, 3], sym: 'none' } };
  var EDGE = { c1: 'ink1', c1b: 'ink1', c2: 'ink2', c2b: 'ink2', panel2: 'muted' };
  var MFILL = { Other: 'panel2', Start: 'hatch', Draft: 'c1', 'Free Agent': 'c1b', Trade: 'c2', Waivers: 'c2b' };
  var CX = null, EC = [];
  function resolve(doc, expr) {
    if (!CX) { var cv = doc.createElement('canvas'); cv.width = cv.height = 1; CX = cv.getContext('2d', { willReadFrequently: true }); }
    var p = doc.createElement('span'); p.style.color = expr; p.style.display = 'none'; doc.body.appendChild(p); var col = getComputedStyle(p).color; p.remove();
    if (!CX) return col; CX.clearRect(0, 0, 1, 1); CX.fillStyle = '#000'; CX.fillStyle = col; CX.fillRect(0, 0, 1, 1); var d = CX.getImageData(0, 0, 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function palette(doc) {
    var r = function (e) { return resolve(doc, e); };
    return { ink1: r('var(--ink1)'), ink2: r('var(--ink2)'), c1: r('var(--c1)'), c2: r('var(--c2)'), fg: r('var(--fg)'), muted: r('var(--muted)'), line: r('var(--line)'), lineS: r('var(--line-strong)'), panel: r('var(--panel)'), panel2: r('var(--panel-2)'),
      c1b: r('color-mix(in srgb,var(--c1) 40%,var(--panel))'), c2b: r('color-mix(in srgb,var(--c2) 40%,var(--panel))'), font: getComputedStyle(doc.body).fontFamily };
  }
  function ecDraw(lib, el, s, P, totalLbl) {
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches, ch = lib.init(el, null, { renderer: 'svg' }); EC.push(ch);
    var base = { animation: !reduce, textStyle: { fontFamily: P.font, color: P.muted, fontSize: 11 }, aria: { enabled: true, label: { description: s.alt } },
      tooltip: { trigger: 'axis', backgroundColor: P.panel, borderColor: P.lineS, textStyle: { color: P.fg, fontFamily: P.font, fontSize: 12 }, confine: true,
        formatter: function (ps) { var i = ps[0].dataIndex; return '<b>' + esc(s.cats[i]) + '</b><br>' + s.series.map(function (x) { return esc(x.name) + ' : <b>' + esc(x.data[i] == null ? '—' : s.fmt(x.data[i])) + '</b>'; }).join('<br>') + (s.totals ? '<br>' + esc(totalLbl) + ' : <b>' + s.totals[i] + '</b>' : ''); } },
      grid: s.compact ? { left: 44, right: 14, top: 10, bottom: 32 } : { left: 58, right: s.kind === 'line' ? 64 : 16, top: 18, bottom: 30 },
      xAxis: { type: 'category', data: s.cats, axisTick: { show: false }, axisLine: { lineStyle: { color: P.lineS } }, axisLabel: { color: P.muted, interval: function (i) { return catEvery(s, el.clientWidth)(i); } } },   // même cadence que le repli SVG (largeur lue à chaque dessin, resize compris) : la dernière saison toujours nommée
      yAxis: { type: 'value', name: s.compact ? '' : s.yName, splitNumber: s.compact ? 3 : undefined, nameLocation: 'middle', nameGap: 44, nameTextStyle: { color: P.muted, fontStyle: 'italic' }, scale: !!s.scale, min: s.min, interval: s.step, splitLine: { lineStyle: { color: P.line } }, axisLabel: { color: P.muted, formatter: s.axFmt || s.fmt } } };
    if (s.kind === 'line') {
      base.series = s.series.map(function (x) { var st = LSTYLE[x.key], col = P[st.c];
        return { name: x.name, type: 'line', data: x.data, connectNulls: false, symbol: st.sym, symbolSize: 6, itemStyle: { color: col }, lineStyle: { color: col, width: st.w, type: st.dash || 'solid' }, emphasis: { disabled: true }, z: x.key === 'T' ? 5 : 3,
          endLabel: { show: !s.compact, formatter: x.short, color: col, fontWeight: 700, fontSize: 12, distance: 6 }, labelLayout: { moveOverlap: 'shiftY' } }; });
    } else {
      base.tooltip.axisPointer = { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,.08)' } };
      var lastIdx = s.cats.map(function (_, i) { var j = -1; s.series.forEach(function (x, k) { if (x.data[i]) j = k; }); return j; });
      base.series = s.series.map(function (x, k) { var f = MFILL[x.key];
        var it = f === 'hatch' ? { color: P.panel2, borderColor: P.muted, borderWidth: 1, decal: { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [1.5, 3], rotation: -Math.PI / 4, color: P.muted } } : { color: P[f], borderColor: P[EDGE[f]], borderWidth: 1 };
        return { name: x.name, type: 'bar', stack: 'm', barMaxWidth: 30, data: x.data, itemStyle: it, emphasis: { disabled: true },
          label: { show: true, position: 'top', color: P.fg, fontWeight: 600, fontSize: 11, formatter: function (p) { return lastIdx[p.dataIndex] === k ? String(s.totals[p.dataIndex]) : ''; } } }; });
    }
    ch.setOption(base);
  }
  // étiquettes de l'axe des saisons (revue de design, suite, 2b, 2026-12-06) : une sur « every », comptée depuis la DERNIÈRE saison (toujours nommée, jamais collée
  // à sa voisine) ; même règle pour ECharts (axisLabel.interval) et pour le repli SVG. Marges : celles de svgDraw et du grid d'ecDraw.
  function catEvery(s, W) {
    var n = s.cats.length, pw = Math.max(W || 0, 200) - (s.compact ? 44 + 14 : 58 + (s.kind === 'line' ? 64 : 16));
    var every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / (s.compact ? 56 : 48)))));
    return function (i) { return (n - 1 - i) % every === 0; };
  }
  function nice(lo, hi, n) { if (hi === lo) hi = lo + 1; var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = n / span * step; if (err <= 0.15) step *= 10; else if (err <= 0.35) step *= 5; else if (err <= 0.75) step *= 2; return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step: step }; }
  function svgDraw(el, s, P) {
    var W = Math.max(el.clientWidth, 200), H = Math.max(el.clientHeight, 120), Lm = s.compact ? 44 : 58, Rm = s.compact ? 14 : s.kind === 'line' ? 64 : 16, T = s.compact ? 10 : 18, B = s.compact ? 32 : 30, pw = W - Lm - Rm, ph = H - T - B, n = s.cats.length, bw = pw / Math.max(n, 1), g = '';
    var vals = []; if (s.kind === 'line') s.series.forEach(function (x) { x.data.forEach(function (v) { if (v != null) vals.push(v); }); }); else s.totals.forEach(function (v) { vals.push(v); });
    if (!vals.length) vals = [0, 1];
    var lo = s.scale ? Math.min.apply(null, vals) : 0, hi = Math.max.apply(null, vals); if (s.min != null) lo = s.min; var nn = nice(lo, hi, s.compact ? 3 : 5); if (s.step) nn = { lo: Math.floor(lo), hi: Math.ceil(hi), step: s.step };
    var y = function (v) { return T + ph * (1 - (v - nn.lo) / ((nn.hi - nn.lo) || 1)); }, x = function (i) { return Lm + i * bw + bw / 2; };
    for (var v = nn.lo; v <= nn.hi + 1e-9; v += nn.step) g += '<line class="gl" x1="' + Lm + '" x2="' + (W - Rm) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text x="' + (Lm - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + esc((s.axFmt || s.fmt)(v)) + '</text>';
    if (!s.compact) g += '<text class="axn" transform="translate(12 ' + (T + ph / 2) + ') rotate(-90)" text-anchor="middle">' + esc(s.yName) + '</text>';
    if (s.kind === 'line') {
      var ends = [];
      s.series.slice().reverse().forEach(function (sr) {
        var st = LSTYLE[sr.key], col = P[st.c], path = '', on = false, li = -1;
        sr.data.forEach(function (val, i) { if (val == null) { on = false; return; } path += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(val).toFixed(1); on = true; li = i; });
        g += '<path d="' + path + '" fill="none" stroke="' + col + '" stroke-width="' + st.w + '"' + (st.dash ? ' stroke-dasharray="' + st.dash.join(' ') + '"' : '') + ' stroke-linejoin="round"><title>' + esc(sr.name) + '</title></path>';
        if (st.sym !== 'none') sr.data.forEach(function (val, i) { if (val != null) g += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(val).toFixed(1) + '" r="2.8" fill="' + col + '"><title>' + esc(s.cats[i] + ' : ' + sr.name + ' ' + s.fmt(val)) + '</title></circle>'; });
        if (li >= 0 && !s.compact) ends.push({ y: y(sr.data[li]), x: x(li), txt: sr.short, col: col });
      });
      ends.sort(function (a, b) { return a.y - b.y; }); for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
      ends.forEach(function (e) { g += '<text class="end" x="' + (e.x + 8).toFixed(1) + '" y="' + (e.y + 4).toFixed(1) + '" style="fill:' + e.col + '">' + esc(e.txt) + '</text>'; });
    } else {
      var top = s.cats.map(function () { return 0; });
      s.series.forEach(function (sr) { var f = MFILL[sr.key];
        sr.data.forEach(function (val, i) { if (!val) return; var y0 = y(top[i]), y1 = y(top[i] + val); top[i] += val; var w = Math.min(bw * 0.62, 30), xx = x(i) - w / 2;
          g += '<rect x="' + xx.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (y0 - y1).toFixed(1) + '" fill="' + (f === 'hatch' ? 'url(#ah-hatch)' : P[f]) + '" stroke="' + (f === 'hatch' ? P.muted : P[EDGE[f]]) + '" stroke-width="1"><title>' + esc(s.cats[i] + ' : ' + sr.name + ' ' + val) + '</title></rect>'; }); });
      s.totals.forEach(function (v, i) { g += '<text class="tot" x="' + x(i).toFixed(1) + '" y="' + (y(v) - 5).toFixed(1) + '" text-anchor="middle">' + v + '</text>'; });
    }
    var show = catEvery(s, W), xl = s.compact ? H - 8 : H - 10;   // années comptées depuis la dernière saison, toujours nommée (revue de design, suite, 2b)
    s.cats.forEach(function (cc, i) { if (show(i)) g += '<text x="' + x(i).toFixed(1) + '" y="' + xl + '" text-anchor="middle">' + esc(cc) + '</text>'; });
    g += '<line class="base" x1="' + Lm + '" x2="' + (W - Rm) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '"/>';
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(s.alt) + '"><defs><pattern id="ah-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" fill="' + P.panel2 + '"/><line x1="0" y1="0" x2="0" y2="4.5" stroke="' + P.muted + '" stroke-width="1.5"/></pattern></defs>' + g + '</svg>';
  }
  // dessine les graphiques de la vue affichée dans rootEl ; retourne true si le repli SVG a servi (message ui.chart_fallback)
  function drawCharts(rootEl, specs, totalLbl) {
    EC.forEach(function (ch) { try { ch.dispose(); } catch (e) { /* déjà retiré */ } }); EC = [];
    if (!specs || !specs.length || !rootEl.ownerDocument) return false;
    var doc = rootEl.ownerDocument, P = palette(doc), lib = root.echarts || null, fell = false;
    specs.forEach(function (s) {
      var el = rootEl.querySelector('#' + s.id); if (!el) return;
      if (lib) { try { ecDraw(lib, el, s, P, totalLbl); return; } catch (e) { /* repli SVG */ } }
      svgDraw(el, s, P); fell = true;
    });
    return fell;
  }
  function resizeCharts() { EC.forEach(function (ch) { try { ch.resize(); } catch (e) { /* ignore */ } }); return EC.length; }

  var api = { make: make, drawCharts: drawCharts, resizeCharts: resizeCharts, signed: signed, svg: svg, IC: IC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTAHUI = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif (analysis.html) : onglets Match d'ouverture (opening), Hiérarchie (depth) et Contrats (contracts).
   Maquette approuvée par Gabriel le 2026-11-30 (docs/maquettes/analyse_effectif.*) ; contrat : docs/maquettes/analyse_effectif_gabarit.md.
   makeApp(DATA, store) → { state, view(), act(), choose(), setDate(), t, sync, chart() } : le rendu retourne du HTML (testable sans navigateur,
   analysis/test_analysis_ui.js). Calculs : analysis/roster_core.js (FTROSTER) en direct, à partir des tables brutes de DATA.t
   (analysis/build_analysis_data.py ou FTLIVE.assembleAnalysis) ; note d'équipe : common/core.js:teamRating.
   Onglets = state.tab, synchronisé avec la coquille (connect/ft_shell.js, attribut « tab »).
   Sélecteurs stables (le rendu remplace innerHTML ; le focus revient par sélecteur) :
     [data-ctl][data-v] (boutons), select[data-ctl], input[data-ctl=date], button[data-sec-pid], div.ae-slot[data-slot], li.ae-dp[data-pid], tr[data-pid], svg[data-chart]
     input[data-ctl=plan][data-pid] et tr[data-exp] (Contrats › Saison suivante : montant prévu, joueur), svg[data-bridge]
     input[data-ctl=fp] (Transactions, filtre Joueur : liste #ft-pl de connect/grid_input.js, FTGI.combos ; joueur choisi : ?pid=<id> dans l'adresse)
   Navigateur : clés localStorage ft_depth_sec_v1_f<franchise> (postes secondaires affichés), ft_analysis_v1_f<franchise> (choix des Contrats)
   et ft_pj_plan_v1_f<franchise> (montants prévus de la saison suivante, jamais envoyés à la base). */
(function (root) {
  'use strict';
  var FR = root.FTROSTER || (typeof require !== 'undefined' ? require('./roster_core.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var FU = root.FTUNITS || (typeof require !== 'undefined' ? require('../connect/ft_units.js') : null);   // montants et nombres
  var AH = root.FTAHUI || (typeof require !== 'undefined' ? require('./history_ui.js') : null);   // Évolution, Composition, Transactions
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var FST = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);
  var FSE = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var SH = root.FTSHELL || (typeof require !== 'undefined' ? require('../connect/ft_shell.js') : null);
  var NAV = root.FTNAV || (typeof require !== 'undefined' ? require('../connect/ft_nav.js') : null);   // compte des saisies en attente (Retour aux contrats)
  var esc = TX.esc, fill = TX.fill, sl = FSE.label, okDate = FST.okDate, svg = AH.svg;
  var IC = {
    msg: svg('<circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v4M8 4.9v.2"/>', 'ic'), warn: svg('<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6.2v3.6M8 11.6v.2"/>', 'ic'),
    empty: AH.IC.empty, swap: AH.IC.swap, warnS: AH.IC.warnS,
    inj: svg('<rect x="2.3" y="2.3" width="11.4" height="11.4" rx="2.2"/><path d="M8 5v6M5 8h6"/>'),
    reset: svg('<path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4"/><path d="M4.6 1.8v2.8h2.8"/>'),
    info: svg('<circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v4M8 4.9v.2"/>')
  };
  var TABS = ['opening', 'depth', 'contracts', 'evolution', 'makeup', 'trades'], AH_TABS = ['evolution', 'makeup', 'trades'], POS = ['LW', 'C', 'RW', 'LD', 'RD', 'G'], LV = ['NHL', 'AHL', 'CHL', 'RIGHTS'], LV3 = ['NHL', 'AHL', 'CHL'];
  var CHOICES = ['el', 'fp', 'fa', 'so'];   // choix des Contrats gardés d'une visite à l'autre

  function makeApp(DATA, store) {
    var F = DATA.franchise || {}, FID = (store && store.franchiseId != null ? store.franchiseId : F.id) || 0;
    var sync = { user: null, busy: false, msg: '', level: '' };
    var Rr = FR.expand(DATA.t), S = FR.scope(Rr, F.id == null ? null : F.id, F.first);
    var CI = FR.contractIndex(S), RI = FR.ratingsIndex(S), OPT = { CI: CI, RI: RI };
    var D0 = FR.referenceDate(S, F.first, F.current);
    var OP_SEASONS = Array.from(new Set(S.role_assignment.map(function (r) { return r.season; }))).sort(function (a, b) { return b - a; });
    var OP_DEF = OP_SEASONS.indexOf(F.current) >= 0 ? F.current : OP_SEASONS[0];
    var SECKEY = 'ft_depth_sec_v1_f' + FID, CHOKEY = 'ft_analysis_v1_f' + FID, PJKEY = 'ft_pj_plan_v1_f' + FID;
    var sec = {}, o = SH.readChoices(store, SECKEY); if (o && !Array.isArray(o)) Object.keys(o).forEach(function (k) { if (/^\d+$/.test(k) && o[k]) sec[k] = 1; });
    // montants prévus de la saison suivante (dette 22, Gabriel, 2026-12-09) : { "<saison S0+1>": { "<joueur>": dollars } }, dans ce navigateur seulement
    var plans = {}, p0 = SH.readChoices(store, PJKEY);
    if (p0 && !Array.isArray(p0)) Object.keys(p0).forEach(function (y) { var m = p0[y]; if (!/^\d{4}$/.test(y) || !m || typeof m !== 'object') return; Object.keys(m).forEach(function (k) { var v = +m[k]; if (/^\d+$/.test(k) && v > 0 && isFinite(v)) (plans[y] = plans[y] || {})[k] = Math.round(v); }); });
    var state = { lang: 'fr', tab: 'opening', season: OP_DEF, date: D0, dateTxt: D0, dateErr: false, mode: null, cs: null, el: 'aav', fp: '', fa: '', so: 'sal', sec: sec, plans: plans, planErr: {} };
    // Évolution, Composition, Transactions : état propre (analysis/history_ui.js) ; ?tr=<id> (lien « Transaction » de Repêchage › Choix détenus) ;
    // ?pid=<id> : filtre Joueur des Transactions sur ce joueur (maquette echanges_filtre_joueur, approuvée le 2026-12-12)
    var AS = { lang: 'fr', ev: 'chart', m: 'oaa', tg: 'T', mg: 'T', ms: null, tr: null, fp: '', fpid: null, fk: '', ft: '', fd1: '', fd2: '', fn: '', open: {}, tm: 'list', root: null, gen: 2, fold: null, trOpen: false };   // fold, trOpen : jamais enregistrés (remis à zéro au changement d'onglet)
    var q0 = root.location && /[?&]tr=(\d+)/.exec(root.location.search || ''); if (q0) AS.tr = +q0[1];
    // lien ?tr=<id> en vue étroite (téléphone) : le détail s'ouvre en plein écran ; « Retour à la liste » mène à la liste
    if (q0) { try { AS.trOpen = !!(root.matchMedia && root.matchMedia('(max-width: 759.98px)').matches); } catch (e) { AS.trOpen = false; } }
    if (root.location) AS.fpid = SH.pidParam(root.location.search || '');
    var HI = null;
    // arrivée depuis Effectif › Contrats, panneau Saison morte (#depth/proj[/<joueur>], Gabriel 2026-12-13, maquette saison_morte_hierarchie
    // approuvée le 2026-12-14) : projection S+1 pour cette visite (state.fproj ; state.mode reste le choix de l'utilisateur et n'est jamais
    // mémorisé) ; joueur : le Retour ramène à sa ligne du panneau
    (function () {
      var h = ''; try { h = decodeURIComponent(String((typeof location !== 'undefined' && location.hash) || '').slice(1)); } catch (e) { h = ''; }
      var m = /^depth\/proj(?:\/(\d+))?$/.exec(h); if (m) { state.tab = 'depth'; state.fproj = true; state.bpid = m[1] ? +m[1] : null; }
    })();
    function hist() { if (!HI) HI = AH.make({ DATA: DATA, R: Rr, fid: F.id == null ? null : F.id, state: AS, t: t, pl: pl, nf: nf, money: money, loc: loc, seg: seg, sel: sel, msg: msg, note: note, ourCode: F.code, ourName: teamName }); AS.lang = state.lang; return HI; }
    var c0 = SH.readChoices(store, CHOKEY);
    if (c0) { if (c0.el === 'aav' || c0.el === 'cap') state.el = c0.el; if (POS.indexOf(c0.fp) >= 0) state.fp = c0.fp; if (LV.indexOf(c0.fa) >= 0) state.fa = c0.fa; if (['sal', 'lvl', 'pos'].indexOf(c0.so) >= 0) state.so = c0.so; }
    function saveChoices() { SH.saveChoices(store, CHOKEY, state, CHOICES); }
    var memo = {};
    function cached(k, fn) { if (!(k in memo)) memo[k] = fn(); return memo[k]; }

    // ---------- libellés et mise en forme ----------
    // t(clé, true) : texte court ; t(clé, [valeurs]) : {0}, {1}… remplacés
    function t(k, a) { var s = TX.label(DATA.labels, k, state.lang, a === true); return Array.isArray(a) ? fill(s, a) : s; }
    function pl(k, n, a) { return t(k + (n === 1 ? '_one' : '_other'), a); }
    function tb(k, v) { return esc(t(k, ['\u0000'])).replace('\u0000', '<b>' + esc(v) + '</b>'); }   // valeur en gras dans le libellé
    function loc() { return state.lang === 'en' ? 'en-CA' : 'fr-CA'; }
    function nf(x, d) { return FU.nf(x, d, state.lang); }
    function money(x, o) { return FU.money(x, state.lang, o); }   // 8 500 000 $ / $8,500,000 ; o : options de FTUNITS.money (abrégé, signe)
    function m3(x) { return x == null ? '—' : nf(x / 1e6, 3); }
    function m1(x) { return money(x, { abbr: 'M', dec: 1 }); }   // « 124,0 M $ » / « $124.0M »
    // millions signés : même règle que les Transactions (FR.signed : un seul arrondi par nf, « 0,0 » sans signe) ; plus : « + » devant un positif
    function sgnM(x, plus) { return FR.signed(x / 1e6, 1, nf, !plus); }
    function pc(p) { return t('pc.' + p, true); }
    function pcl(p) { return t('pc.long_' + p); }
    function posAbbr(p) { return '<abbr title="' + esc(pcl(p)) + '">' + esc(pc(p)) + '</abbr>'; }
    function short(r) { return (r.first ? r.first.charAt(0) + '. ' : '') + (r.last || r.name || ''); }
    function lvName(l) { return t('level.' + l); }
    function dfmt(d) { return new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')); }
    var TEAMS = {}; (DATA.teams || []).forEach(function (x) { TEAMS[x.code] = x; });
    function teamName() { var tm = TEAMS[F.code]; return tm ? (state.lang === 'en' ? tm.en : tm.fr || tm.en) : (F.name || ''); }

    // ---------- contrôles ----------
    function seg(ctl, label, opts, cur) { return SH.seg('ctl', ctl, label, opts, cur); }
    function sel(ctl, label, opts, cur, cls) { return SH.sel('ctl', ctl, label, opts, cur, cls); }
    function msg(kind, lead, body, act, st) {
      return '<div class="ft-msg ae-msg"' + (kind ? ' data-kind="' + kind + '"' : '') + ' role="' + (kind === 'err' ? 'alert' : 'status') + '"' + (st ? ' data-state="' + st + '"' : '') + '>' + (kind === 'warn' || kind === 'err' ? IC.warn : IC.msg) +
        '<div><b>' + esc(lead) + '</b>' + (body ? '<br>' + esc(body) : '') + '</div>' + (act ? '<div class="acts">' + act + '</div>' : '') + '</div>';
    }
    function note(txt) { return '<p class="ae-note">' + IC.info + '<span>' + esc(txt) + '</span></p>'; }

    // =================== 1. Match d'ouverture ===================
    function openingData() { var s = state.season; return cached('op|' + s, function () { return FR.opening(S, s); }); }
    function posLbl(slot) { var m = /_(LW|C|RW|LD|RD)$/.exec(slot); return m ? pcl(m[1]) : t('slot.' + slot); }
    function slotHtml(c, key, capt, sideLbl) {
      if (!c) return '<div class="ae-slot empty" data-slot="' + esc(key) + '">' + esc(t('an.op.empty_slot')) + '</div>';
      var miss = c.oa == null, mk = capt[c.pid];
      var mark = mk ? '<span class="ae-cap" title="' + esc(t(mk === 'C' ? 'slot.CAPTAIN' : 'card.capt_a')) + '">' + esc(t(mk === 'C' ? 'card.capt_c' : 'card.capt_a', true)) + '</span>' : '';
      return '<div class="ae-slot' + (miss ? ' miss' : '') + '" data-slot="' + esc(c.slot) + '" data-pid="' + c.pid + '">' +
        (c.jersey != null ? '<span class="num" title="' + esc(t('an.op.jersey', [c.jersey])) + '">' + esc(c.jersey) + '</span>' : '<span class="num none" title="' + esc(t('an.op.no_num')) + '">' + esc(t('an.op.no_num', true)) + '</span>') +
        '<span class="pn"><span class="pos">' + esc(sideLbl ? t('slot.' + c.slot) : posLbl(c.slot)) + '</span><span class="nm">' + esc(c.name) + mark + '</span></span>' +
        (miss ? '<span class="oa miss" title="' + esc(t('an.op.no_oa')) + '">' + IC.warnS + '—<span class="vh">' + esc(t('an.op.no_oa')) + '</span></span>' : '<span class="oa" title="' + esc(t('pre.col_oa')) + '">' + esc(c.oa) + '</span>') + '</div>';
    }
    function scoreBox(cls, label, v, wTxt) {
      return '<div' + (cls ? ' class="' + cls + '"' : '') + '><p class="k">' + esc(label) + '</p><p class="v' + (v == null ? ' na' : '') + '">' + (v == null ? '—' : esc(nf(v, 1))) + '</p>' +
        (v != null ? '<div class="meter" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, v)).toFixed(1) + '%"></i></div>' : '') + (wTxt ? '<p class="w">' + esc(wTxt) + '</p>' : '') + '</div>';
    }
    function openingView() {
      var o = openingData(), r = o.noRatings ? null : o.rating, W = FR.ratingParams(S), capt = {}, h = '';
      o.captains.slice(0, 3).forEach(function (c) { if (c) capt[c.pid] = c.slot === 'CAPTAIN' ? 'C' : 'A'; });
      var pct = function (x) { return new Intl.NumberFormat(loc(), { style: 'percent' }).format(x); };
      if (o.noRatings) h += msg('warn', t('an.op.norat_lead', [sl(o.season)]), t('an.op.norat_body'), '<a class="btn primary" href="preseason.html#ratings" data-go="ratings">' + esc(t('an.op.miss_go')) + '</a>', 'noratings');
      else {
        var names = []; ['F', 'D', 'G'].forEach(function (g) { o[g].forEach(function (u) { u.forEach(function (c) { if (c && c.oa == null) names.push(c.name + ' (' + t('slot.' + c.slot) + ')'); }); }); });
        if (names.length) h += msg('warn', pl('an.op.miss_lead', names.length, [names.length, sl(o.season)]), pl('an.op.miss_body', names.length, [names.join(', ')]), '<a class="btn" href="preseason.html#ratings" data-go="ratings">' + esc(t('an.op.miss_go')) + '</a>', 'missing');
      }
      h += '<section class="ae-score" aria-label="' + esc(t('an.op.team')) + '">' + scoreBox('team', t('an.op.team'), r ? r.team : null) +
        ['F', 'D', 'G'].map(function (g) { return scoreBox('', t('pre.grp_' + g), r ? r[g] : null, W && W[g] ? t('an.op.weight', [pct(W[g].global)]) : ''); }).join('') + '</section>';
      function group(key, units, lbl, n) {
        return '<section class="ae-grp" data-grp="' + key + '" aria-labelledby="h-' + key + '"><h3 class="ae-h" id="h-' + key + '">' + esc(t('pre.grp_' + key)) + '<span class="score">' + tb('an.op.group_score', r ? nf(r[key], 1) : '—') + '</span></h3>' +
          units.map(function (u, i) { var avg = o.unitAvg[key][i];
            return '<div class="ae-unit" style="--n:' + n + '"><div class="lab"><b>' + esc(lbl(i)) + '</b><span>' + (n > 1 ? tb('an.op.avg', avg == null ? '—' : nf(avg, 1)) : '') + '</span></div>' +
              u.map(function (c, j) { return slotHtml(c, key + i + j, capt); }).join('') + '</div>'; }).join('') + '</section>';
      }
      var left = group('F', o.F, function (i) { return t('an.op.line', [i + 1]); }, 3) + group('D', o.D, function (i) { return t('an.op.pair', [i + 1]); }, 2) +
        group('G', o.G, function (i) { return t(i === 0 ? 'slot.G_STARTER' : 'slot.G_BACKUP'); }, 1);
      var right = '<section class="ae-grp ae-side" aria-labelledby="h-lead"><h3 class="ae-h" id="h-lead">' + esc(t('pre.pan_lead')) + '</h3>' + o.captains.slice(0, 3).map(function (c, i) { return '<div class="ae-unit">' + slotHtml(c, 'cap' + i, {}, true) + '</div>'; }).join('') + '</section>' +
        '<section class="ae-grp ae-side" aria-labelledby="h-x"><h3 class="ae-h" id="h-x">' + esc(t('pre.pan_ext')) + '<span class="sub">' + esc(t('an.op.extras_sub')) + '</span></h3>' + o.extras.map(function (c, i) { return '<div class="ae-unit">' + slotHtml(c, 'x' + i, capt, true) + '</div>'; }).join('') + '</section>';
      return h + '<div class="ae-op"><div>' + left + '</div><div>' + right + '</div></div>';
    }
    function openingTools() { return '<div class="fc-tools"><div class="fc-row">' + sel('season', t('ui.season'), OP_SEASONS.map(function (y) { return [y, sl(y)]; }), state.season, 'short') + '</div></div>'; }

    // =================== 2. Hiérarchie ===================
    function auto() { return cached('auto|' + state.date, function () { return FR.autoMode(S, state.date); }); }
    function projSeason() { var a = auto(); return a.mode === 'projection' ? a.season : FR.seasonOf(state.date) + 1; }
    function effMode() { return state.mode || (state.fproj || auto().mode === 'projection' ? 'proj' : 'date'); }
    // saison morte (même règle que le panneau de Contrats : repêchage de fin de saison fait, saison S pas encore commencée ; DATA.franchise.after_draft
    // et .started les remplacent dans les tests) : bouton « Retour aux contrats »
    function offseason() {
      if (F.after_draft != null) return !!F.after_draft && !F.started;
      if (!SH || !SH.afterDraft || !SH.afterDraft() || (SH.started && SH.started())) return false;
      var cur = SH.seasonNow ? SH.seasonNow() : null; return cur == null || cur === F.current;
    }
    // contrats en attente de la franchise : le NOMBRE seulement (compteur de l'onglet Contrats, connect/ft_nav.js), jamais leur contenu
    function ctPending() {
      if (!NAV || !store || typeof store.get !== 'function') return 0;
      try { var p = NAV.pending(function (k) { return store.get(k); }, null); return (p.roster && p.roster.tabs && p.roster.tabs.contracts) || 0; } catch (e) { return 0; }
    }
    function backHref() { return 'roster.html#contracts/os' + (state.bpid != null ? '/' + state.bpid : ''); }
    // bandeau : ouverte depuis le panneau Saison morte, en projection, avec des contrats en attente (ils ne sont pas ajoutés à la projection)
    function pendBanner() {
      var n = state.fproj && effMode() === 'proj' && offseason() ? ctPending() : 0; if (!n) return '';
      return '<p class="ae-note ae-pend" id="ae-pend" role="status" data-pend="' + n + '">' + IC.warn + '<span>' + esc(pl('an.dp.pend', n, [n])) + '</span></p>';
    }
    function backLink() {
      if (!offseason()) return '';
      var bn = state.fproj && effMode() === 'proj' && ctPending() > 0;
      return '<a class="btn quiet ae-back" href="' + backHref() + '" data-back="ct" aria-label="' + esc(t('an.dp.back_ct_aria', [(F.current || 0) + 1])) + '"' + (bn ? ' aria-describedby="ae-pend"' : '') + '>' + (SH && SH.icon ? SH.icon('doc') : '') + esc(t('an.dp.back_ct')) + '</a>';
    }
    function depthData() {
      var d = state.date;
      if (effMode() === 'proj') return cached('proj|' + d, function () { var p = FR.projection(S, d, { CI: CI, RI: RI, season: projSeason() }); return { rows: p.rows, sum: FR.summary(S, p.rows, p.season), season: p.season, proj: true }; });
      return cached('at|' + d, function () { var rows = FR.levelsAt(S, d, OPT), s = FR.seasonOf(d); return { rows: rows, sum: FR.summary(S, rows, s, d), season: s, proj: false }; });
    }
    function chip(r, dd) {
      var moved = !!state.sec[r.pid] && !!r.sec, name = r.name || short(r);
      var oaT = r.oa_from === 'prev_end' ? t('an.oa_prev_end', [sl(dd.season - 1), sl(dd.season)]) : r.oa_from === 'prev_start' ? t('an.oa_prev_start', [sl(dd.season - 1), sl(dd.season)]) : t('pre.col_oa');
      // Variante A (2026-11-30) : « Non signé » et « poste secondaire » ne sont lus que par les lecteurs d'écran (.vh) ;
      // la rangée de bande dit déjà « Non signés », le contour tireté (li.sec) et le bouton ⇄ enfoncé marquent le poste secondaire.
      var mv = moved ? '<span class="ae-moved vh">' + esc(t('an.dp.sec_moved')) + '</span>' : '', rights = r.level === 'RIGHTS';
      var fl = rights ? '<span class="vh">' + esc(t('an.unsigned')) + '</span>' + mv : '';
      if (r.injured) fl += '<span class="ae-inj" title="' + esc(t('an.injured')) + '">' + IC.inj + '<span class="vh">' + esc(t('an.injured')) + '</span></span>';
      if (rights && r.rights) fl += '<span class="ae-rt" data-y="' + r.rights + '" title="' + esc(pl('an.rights_tip', r.rights, [r.rights, dd.season + r.rights])) + '">' + esc(pl('an.rights', r.rights, [r.rights])) + '</span>';
      if (r.sec) { var tip = moved ? t('an.dp.sec_back', [name, pcl(r.pos)]) : t('an.dp.sec_to', [name, pcl(r.sec)]);
        fl += '<button type="button" class="ae-secb" data-sec-pid="' + r.pid + '" aria-pressed="' + moved + '" aria-label="' + esc(tip) + '" title="' + esc(tip) + '">' + IC.swap + esc(pc(moved ? r.pos : r.sec)) + '</button>'; }
      return '<li class="ae-dp' + (r.injured ? ' inj' : '') + (moved ? ' sec' : '') + '" data-pid="' + r.pid + '"><span class="lv-bar" aria-hidden="true"></span><span class="nm" title="' + esc(name) + '">' + esc(short(r)) + '</span>' +
        '<span class="oa' + (r.oa_from && r.oa_from !== 'season' ? ' prev' : '') + '" title="' + esc(oaT) + '">' + (r.oa == null ? '—' : esc(r.oa)) + '</span>' +
        (rights ? '' : '<span class="sal">' + esc(money(r.aav)) + (moved ? ' ' + mv : '') + '</span>') + '<span class="fl">' + fl + '</span></li>';
    }
    function depthView() {
      var dd = depthData(), h = pendBanner();
      if (!state.mode && !state.fproj && dd.proj) h += msg('', t('an.dp.auto_lead', [sl(dd.season)]), t('an.dp.auto_body', [dd.season, sl(dd.season)]), '<button type="button" class="btn" data-ctl="mode" data-v="date">' + esc(t('an.dp.mode_date')) + '</button>', 'auto');
      var cols = {}; POS.forEach(function (p) { cols[p] = {}; LV.forEach(function (l) { cols[p][l] = []; }); });
      dd.rows.forEach(function (r) { var p = state.sec[r.pid] && r.sec ? r.sec : r.pos; if (cols[p] && cols[p][r.level]) cols[p][r.level].push(r); });
      POS.forEach(function (p) { LV.forEach(function (l) { cols[p][l].sort(function (a, b) { return (b.oa == null ? -1 : b.oa) - (a.oa == null ? -1 : a.oa) || String(a.last || '').localeCompare(String(b.last || '')) || a.pid - b.pid; }); }); });
      var th = '<thead><tr>' + POS.map(function (p) { return '<th scope="col">' + posAbbr(p) + '</th>'; }).join('') + '</tr></thead>';
      var body = LV.map(function (l) {
        var all = dd.rows.filter(function (r) { return r.level === l; }), n = all.length, inj = all.filter(function (r) { return r.injured; }).length;
        var info = !n ? t('an.dp.band_none') : l === 'NHL' && !dd.proj ? t('an.dp.band_nhl', [n, n - inj]) + (inj ? ', ' + pl('an.dp.band_inj', inj, [inj]) : '') : pl('an.dp.band', n, [n]);
        return '<tbody class="lv-' + l + '"><tr class="band"><th colspan="6" scope="rowgroup" id="band-' + l + '"><span class="lv-bar" aria-hidden="true"></span><b>' + esc(lvName(l)) + '</b>' + (l === 'RIGHTS' ? esc(t('level.RIGHTS_long')) + ' ; ' : '') + esc(info) + '</th></tr>' +
          (n ? '<tr>' + POS.map(function (p) { var c = cols[p][l]; return c.length ? '<td headers="band-' + l + '"><ol aria-label="' + esc(lvName(l) + ', ' + pcl(p)) + '">' + c.map(function (r) { return chip(r, dd); }).join('') + '</ol></td>' : '<td class="none"><span class="vh">' + esc(t('an.dp.band_none')) + '</span></td>'; }).join('') + '</tr>' : '') + '</tbody>';
      }).join('');
      h += '<div class="ae-dc-wrap"><table class="ae-dc" data-season="' + dd.season + '">' + th + body + '</table></div>';
      h += '<p class="ae-legend">' + LV.map(function (l) { return '<span class="lv-' + l + '"><i class="sw lv-bar"></i>' + esc(lvName(l)) + '</span>'; }).join('') +
        '<span>' + IC.inj + esc(t('an.injured')) + '</span><span><i style="font-style:italic">88</i> ' + esc(t('an.dp.legend_oa')) + '</span><span>' + IC.swap + esc(t('an.dp.legend_sec')) + '</span><span><i class="ae-sw-sec" aria-hidden="true"></i>' + esc(t('an.dp.sec_moved')) + '</span></p>';
      if (dd.proj) h += note(t('an.dp.proj_note', [sl(dd.season)]));
      if (offseason()) h += note(t('an.dp.help_os'));
      return h + depthSummary(dd);
    }
    // limite de 50 contrats par saison (LNH + LAH, LCH exclus) : compte et avertissement seulement (Gabriel, 2026-11-30)
    function limitLine(L) {
      if (!L) return '';
      return '<p class="ae-limit' + (L.over ? ' ae-bad' : '') + '" data-limit="' + L.n + '" title="' + esc(t('an.ct.limit_hint')) + '">' + esc(t('an.ct.limit_count', [L.n])) +
        (L.over ? ' ' + IC.warnS + ' <span>' + esc(pl('an.ct.over_limit', L.over, [L.over])) + '</span>' : '') + '</p>';
    }
    function depthSummary(dd) {
      var c = dd.sum.count, p = dd.sum.payroll, cap = dd.sum.cap, tot = function (l) { return c[l].S + c[l].G; };
      var cnt = '<section aria-labelledby="h-cnt" data-sum="count"><h3 id="h-cnt">' + esc(t('an.dp.contracts')) + '</h3><table class="ae-mini"><thead><tr><th scope="col"><span class="vh">' + esc(t('ui.player')) + '</span></th>' +
        LV3.map(function (l) { return '<th scope="col">' + esc(lvName(l)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        [['S', 'hist.skaters'], ['G', 'hist.goalies']].map(function (k) { return '<tr><th scope="row">' + esc(t(k[1])) + '</th>' + LV3.map(function (l) { return '<td class="ro">' + c[l][k[0]] + '</td>'; }).join('') + '</tr>'; }).join('') +
        '<tr class="tot"><th scope="row">' + esc(t('ui.total')) + '</th>' + LV3.map(function (l) { return '<td class="ro">' + tot(l) + '</td>'; }).join('') + '</tr></tbody></table>' + limitLine(dd.sum.limit) + '</section>';
      var pay = '<section aria-labelledby="h-pay" data-sum="payroll"><h3 id="h-pay">' + esc(t('an.payroll')) + ' (' + esc(sl(dd.season)) + ')</h3><table class="ae-mini"><tbody>' +
        // sous-lignes du cap mort : rachats et salaire retenu (décision 6b de Gabriel du 2026-12-01)
        [['hist.skaters', p.S, '', 'S'], ['hist.goalies', p.G, '', 'G'], ['an.dead', p.dead, '', 'dead'], ['an.dead_buyout', p.dead_buyout, 'sub2', 'dead_buyout'], ['an.dead_retained', p.dead_retained, 'sub2', 'dead_retained']].filter(function (k) { return k[2] !== 'sub2' || k[1]; }).map(function (k) { return '<tr' + (k[2] ? ' class="' + k[2] + '"' : '') + ' data-row="' + k[3] + '"><th scope="row">' + esc(t(k[0])) + '</th><td class="ro">' + esc(m1(k[1])) + '</td></tr>'; }).join('') +
        '<tr class="tot"><th scope="row">' + esc(t('ui.total')) + '</th><td class="ro" data-total="' + p.total + '">' + esc(m1(p.total)) + '</td></tr></tbody></table></section>';
      var g = '';
      if (cap && cap.cap) {
        var max = Math.max(cap.cap, p.total), w = 100 * p.total / max, fl = 100 * (cap.floor || 0) / max, space = cap.cap - p.total;
        g = '<section class="ae-gauge" aria-labelledby="h-gauge"><h3 id="h-gauge">' + esc(t('ui.salary_cap')) + '</h3>' +
          '<p class="big">' + esc(m1(p.total)) + ' <small>' + esc(t('an.dp.of_cap', [m1(cap.cap)])) + '</small></p>' +
          '<div class="ae-track" role="img" aria-label="' + esc(m1(p.total) + ' ' + t('an.dp.of_cap', [m1(cap.cap)])) + '"><i class="' + (space < 0 ? 'over' : '') + '" style="width:' + w.toFixed(1) + '%"></i><span class="fl" style="left:' + fl.toFixed(1) + '%"></span><span class="cp"></span></div>' +
          '<div class="ae-scale" aria-hidden="true"><span style="left:' + fl.toFixed(1) + '%">' + esc(t('ui.salary_floor', true)) + ' ' + esc(m1(cap.floor || 0)) + '</span></div>' +
          '<p class="note"><b class="' + (space < 0 ? 'ae-bad' : '') + '">' + esc(space < 0 ? t('an.dp.over', [m1(-space)]) : t('an.dp.space', [m1(space)])) + '</b> ; <span class="' + (p.total < cap.floor ? 'ae-warn' : '') + '">' + esc(p.total < cap.floor ? t('an.dp.floor_ko', [m1(cap.floor - p.total)]) : t('an.dp.floor_ok', [m1(cap.floor)])) + '</span>' +
          (cap.season < dd.season ? '<br>' + esc(t('an.dp.cap_rec', [sl(dd.season), sl(cap.season)])) : '') + '</p></section>';
      }
      return '<div class="ae-sum">' + cnt + pay + g + '</div>';
    }
    function depthTools() {
      var isDef = state.date === D0 && !state.dateErr;
      return '<div class="fc-tools"><div class="fc-row">' +
        '<div class="fc-fld"><label for="ae-date">' + esc(t('col.date')) + '</label><div class="ae-datebox"><input type="text" id="ae-date" class="ae-date" data-ctl="date" value="' + esc(state.dateErr ? state.dateTxt : state.date) + '" inputmode="numeric" maxlength="10" placeholder="' + esc(t('ui.date_ph')) + '" aria-describedby="ae-date-l' + (state.dateErr ? ' ae-date-e' : '') + '"' + (state.dateErr ? ' aria-invalid="true"' : '') + ' size="11" autocomplete="off">' +
        '<span class="ae-dlong" id="ae-date-l">' + esc(dfmt(state.date)) + '</span>' +
        '<button type="button" class="btn small quiet" data-ctl="reset" data-v="1"' + (isDef ? ' aria-disabled="true"' : '') + ' title="' + esc(t('an.dp.reset_tip', [dfmt(D0)])) + '">' + IC.reset + esc(t('an.dp.reset')) + '</button></div>' +
        (state.dateErr ? '<span class="ae-derr" id="ae-date-e" role="alert">' + IC.warnS + esc(t('an.dp.date_bad')) + '</span>' : '') + '</div>' +
        '<span class="ae-sep" aria-hidden="true"></span>' +
        seg('mode', t('an.dp.mode'), [['date', t('an.dp.mode_date')], ['proj', t('an.dp.mode_proj', [sl(projSeason())])]], effMode()) + backLink() + '</div></div>';
    }

    // =================== 3. Contrats ===================
    var S0 = function () { return FR.seasonOf(state.date); };
    function ctStarts() {
      var lo = null; S.v_contract_year_level.forEach(function (v) { if (lo == null || v.season < lo) lo = v.season; });
      var s0 = S0(), first = Math.max(lo == null ? s0 : lo, F.first || -Infinity), out = []; if (first > s0) first = s0;
      for (var y = s0 + 1; y >= first; y--) out.push(y); return out;
    }
    function csNow() { var l = ctStarts(); return l.indexOf(state.cs) >= 0 ? state.cs : S0(); }
    function ctData() { var cs = csNow(), d = state.date; return cached('ct|' + cs + '|' + d, function () { return FR.contractGrid(S, cs, d, OPT); }); }
    function val(y) { return y ? (state.el === 'cap' ? y.cap_hit : y.aav) : null; }
    function firstY(g) { for (var i = 0; i < g.years.length; i++) if (g.years[i]) return g.years[i]; return null; }
    function rowLevel(g) { if (g.rights) return 'RIGHTS'; var y = firstY(g); return y ? y.level : 'RIGHTS'; }
    function passF(g) { return (!state.fp || g.pos === state.fp) && (!state.fa || rowLevel(g) === state.fa); }
    function filterName() { return [state.fp ? pc(state.fp) : null, state.fa ? lvName(state.fa) : null].filter(Boolean).join(', '); }
    // impact d'une saison de contrat sur la masse LNH : règle unique FTROSTER.payImpact (Bilan et saison suivante)
    function impact(y, ex) { return FR.payImpact(y, state.el, ex); }
    function bilan(C) {
      var filt = !!(state.fp || state.fa);
      return C.seasons.map(function (s, i) {
        var cap = C.caps[i], ex = cap && cap.ahl_exemption != null ? +cap.ahl_exemption : 0, pay = 0, n = { NHL: 0, AHL: 0, CHL: 0 }, np = {}; POS.forEach(function (p) { np[p] = 0; });
        C.grid.forEach(function (g) { var y = g.years[i]; if (!y) return; n[y.level] = (n[y.level] || 0) + 1; np[g.pos] = (np[g.pos] || 0) + 1; pay += impact(y, ex); });
        var part = null; if (filt) { part = 0; C.grid.forEach(function (g) { if (passF(g)) part += impact(g.years[i], ex); }); }
        var dead = C.dead[i], dd = C.deadDetail[i]; pay += dead;
        return { season: s, pay: pay, dead: dead, dead_buyout: dd.buyout, dead_retained: dd.retained, cap: cap ? cap.cap : null, floor: cap ? cap.floor : null, rec: cap && cap.from != null && cap.from < s ? cap.from : null, n: n, np: np, part: part, proj: s > C.s0 };
      });
    }
    var LASTB = null, LASTTAB = null;
    function chart(B, W) {
      W = W || 1000; var H = 190, l = 46, r = 12, top = 30, bot = 24, iw = W - l - r, ih = H - top - bot, max = 0;
      B.forEach(function (b) { max = Math.max(max, b.pay, b.cap || 0); }); max = Math.ceil(max / 20e6) * 20e6 || 20e6;
      var y = function (v) { return top + ih - ih * v / max; }, bw = iw / B.length, g = '';
      for (var v = 0; v <= max; v += 20e6) g += '<line class="gl" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(nf(v / 1e6)) + '</text>';
      B.forEach(function (b, i) {
        var x0 = l + i * bw, bh = ih * b.pay / max;
        g += '<rect class="pay' + (b.proj ? ' p' : '') + '" x="' + (x0 + bw * 0.25) + '" y="' + y(b.pay) + '" width="' + (bw * 0.5) + '" height="' + Math.max(0, bh) + '"/>' +
          (b.part != null && b.part > 0 ? '<rect class="part' + (b.proj ? ' p' : '') + '" x="' + (x0 + bw * 0.25) + '" y="' + y(b.part) + '" width="' + (bw * 0.5) + '" height="' + Math.max(0, ih * b.part / max) + '"/>' : '') +
          (b.part ? '<text class="pv" x="' + (x0 + bw * 0.75 + 4) + '" y="' + Math.min(top + ih - 3, y(b.part / 2) + 4) + '">' + esc(nf(b.part / 1e6, 1)) + '</text>' : '') +
          '<text class="v" x="' + (x0 + bw / 2) + '" y="' + (y(b.pay) - 5) + '" text-anchor="middle">' + esc(nf(b.pay / 1e6, 1)) + '</text>' +
          '<text x="' + (x0 + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + sl(b.season) + '</text>';
        if (b.cap != null) g += '<line class="cap' + (b.rec ? ' rec' : '') + '" x1="' + (x0 + 4) + '" x2="' + (x0 + bw - 4) + '" y1="' + y(b.cap) + '" y2="' + y(b.cap) + '"/><line class="flr" x1="' + (x0 + 4) + '" x2="' + (x0 + bw - 4) + '" y1="' + y(b.floor) + '" y2="' + y(b.floor) + '"/>';
      });
      g += '<line class="ax" x1="' + l + '" x2="' + (W - r) + '" y1="' + (top + ih) + '" y2="' + (top + ih) + '"/>';
      g += '<line class="cap" x1="' + l + '" x2="' + (l + 22) + '" y1="10" y2="10"/><text class="lg" x="' + (l + 28) + '" y="14">' + esc(t('col.cap')) + '</text>' +
        '<line class="flr" x1="' + (l + 110) + '" x2="' + (l + 132) + '" y1="10" y2="10"/><text class="lg" x="' + (l + 138) + '" y="14">' + esc(t('col.floor')) + '</text>' +
        '<rect class="pay p" x="' + (l + 230) + '" y="4" width="14" height="12"/><text class="lg" x="' + (l + 250) + '" y="14">' + esc(t('an.ct.chart_legend_proj')) + '</text>' +
        (B[0].part != null ? '<rect class="part" x="' + (l + 450) + '" y="4" width="14" height="12"/><text class="lg" x="' + (l + 470) + '" y="14">' + esc(t('an.ct.chart_legend_part', [filterName()])) + '</text>' : '');
      return '<svg class="ae-chart" data-chart="1" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('an.ct.chart_alt', [sl(B[0].season), sl(B[B.length - 1].season)]) + (B[0].part != null ? ' ; ' + t('an.ct.chart_legend_part', [filterName()]) : '')) + '">' + g + '</svg>';
    }
    function chartTitle(B) {
      var over = B.filter(function (b) { return b.cap != null && b.pay > b.cap; }), under = B.filter(function (b) { return b.floor != null && b.pay < b.floor; });
      if (over.length) return t('an.ct.chart_over', [over.map(function (b) { return sl(b.season); }).join(', ')]);
      if (under.length) return t('an.ct.chart_under_floor', [sl(under[0].season), m1(under[0].floor - under[0].pay)]);
      return t('an.ct.chart_ok');
    }
    function clauseTxt(c, long) {
      var m = /^M-NTC-(\d+)$/.exec(c);
      if (m) return fill(t('ct.clause_mntc', long ? undefined : true), [m[1]]);
      return t(c === 'NMC' ? 'ct.clause_nmc' : 'ct.clause_ntc', long ? undefined : true);
    }
    function contractsView() {
      var C = ctData(), B = bilan(C), h = ''; LASTB = B;
      var rows = C.grid.filter(passF), sv = function (g) { var y = firstY(g); return y ? val(y) || 0 : -1; };
      rows.sort(function (a, b) {
        var la = LV.indexOf(rowLevel(a)), lb = LV.indexOf(rowLevel(b)), ra = la === 3 ? 1 : 0, rb = lb === 3 ? 1 : 0;
        if (ra !== rb) return ra - rb;                              // Droits toujours en dernier
        if (state.so === 'lvl' && la !== lb) return la - lb;
        if (state.so === 'pos' && a.pos !== b.pos) return POS.indexOf(a.pos) - POS.indexOf(b.pos);
        return sv(b) - sv(a) || (b.oa || 0) - (a.oa || 0) || a.pid - b.pid;
      });
      var col = '<colgroup><col class="c-pl">' + C.seasons.map(function () { return '<col class="c-s">'; }).join('') + '</colgroup>';
      var head = '<thead><tr><th scope="col">' + esc(t('ui.player')) + '</th>' + C.seasons.map(function (s) { return '<th scope="col">' + sl(s) + (s > C.s0 ? '<span class="p">' + esc(t('an.ct.proj')) + '</span>' : '') + '</th>'; }).join('') + '</tr></thead>';
      var lastG = null, body = '';
      rows.forEach(function (g) {
        var lv = rowLevel(g), gk = state.so === 'lvl' || lv === 'RIGHTS' ? lv : 'signed';
        if (gk !== lastG) {
          var n = rows.filter(function (x) { var l2 = rowLevel(x); return gk === 'signed' ? l2 !== 'RIGHTS' : l2 === gk; }).length;
          body += '<tr class="gh' + (gk === 'signed' ? '' : ' lv-' + gk) + '"><th colspan="9" scope="rowgroup">' + (gk === 'signed' ? '' : '<span class="lv-bar" aria-hidden="true"></span>') +
            '<b>' + esc(gk === 'signed' ? t('an.ct.grp_signed') : gk === 'RIGHTS' ? t('level.RIGHTS_long') : lvName(gk)) + '</b>' + esc(gk === 'RIGHTS' ? pl('an.dp.band', n, [n]) : pl('an.ct.grp', n, [n])) + '</th></tr>';
          lastG = gk;
        }
        var pos = g.pos || '', pl0 = '<td class="pl"><span class="ae-pl"><span class="nm" title="' + esc(g.name) + '">' + esc(g.name) + '</span><span class="ps" title="' + esc(pcl(pos)) + '">' + esc(pc(pos)) + '</span></span></td>';
        if (lv === 'RIGHTS') { body += '<tr data-pid="' + g.pid + '">' + pl0 + '<td class="rtc" colspan="8"><span class="ae-rt" data-y="' + esc(g.rights) + '">' + esc(pl('an.rights', g.rights, [g.rights])) + '</span> ' + esc(t('an.ct.rights_until', [C.start + (g.rights || 0)])) + '</td></tr>'; return; }
        body += '<tr data-pid="' + g.pid + '">' + pl0 + g.years.map(function (y, i) {
          if (!y) return '<td class="none"></td>';
          var s = C.seasons[i], cl = y.clause ? '<span class="cl' + (y.clause === 'NMC' ? ' nmc' : '') + '" title="' + esc(t('an.ct.clause_tip', [clauseTxt(y.clause, true), sl(s)])) + '">' + esc(clauseTxt(y.clause)) + '</span>' : '';
          var tip = t('an.ct.cell_tip', [sl(s), money(val(y)), lvName(y.level)]) + (y.ctype ? ', ' + t('ctype.' + y.ctype) : '');
          return '<td class="y lv-' + y.level + (s > C.s0 ? ' p' : '') + '" title="' + esc(tip) + '"><span class="lv-bar" aria-hidden="true"></span><span class="in">' + cl + '<span class="amt">' + esc(m3(val(y))) + '</span><span class="vh">, ' + esc(lvName(y.level)) + '</span></span></td>';
        }).join('') + '</tr>';
      });
      if (!rows.length) body = '<tr><td colspan="9" class="pl ae-none" data-state="nomatch">' + esc(t('an.ct.none')) + '</td></tr>';
      h += '<div class="ft-scroll ae-ct-wrap ae-hsync" tabindex="0" role="region" aria-label="' + esc(t('nav.t.analysis.contracts')) + '"><table class="ft-stats ae-ct">' + col + head + '<tbody>' + body + '</tbody></table></div>';
      h += '<p class="ae-legend">' + LV3.map(function (l) { return '<span class="lv-' + l + '"><i class="sw lv-bar"></i>' + esc(lvName(l)) + '</span>'; }).join('') + '<span>' + esc(t('an.ct.unit')) + '</span></p>';
      var recFrom = null; B.forEach(function (b) { if (b.rec != null) recFrom = b.rec; });
      var cell = function (v, cls) { return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</td>'; };
      var rowsB = [['k', t('an.payroll'), function (b) { return cell(esc(nf(b.pay / 1e6, 3))); }, 'pay'], ['sub', t('an.ct.dead'), function (b) { return cell(esc(nf(b.dead / 1e6, 3))); }, 'dead']]
        // sous-lignes du cap mort (2026-12-01) : masquées quand elles valent 0 sur toutes les saisons de la grille (Gabriel, 2026-12-01)
        .concat(B.some(function (b) { return b.dead_buyout; }) ? [['sub sub2', t('an.dead_buyout'), function (b) { return cell(esc(nf(b.dead_buyout / 1e6, 3))); }, 'dead_buyout']] : [])
        .concat(B.some(function (b) { return b.dead_retained; }) ? [['sub sub2', t('an.dead_retained'), function (b) { return cell(esc(nf(b.dead_retained / 1e6, 3))); }, 'dead_retained']] : [])
        .concat(B[0].part != null ? [['sub part', t('an.ct.part_row', [filterName()]), function (b) { return cell(esc(nf(b.part / 1e6, 3))); }, 'part']] : [])
        .concat([
          ['sp', t('col.cap'), function (b) { return cell(b.cap == null ? '—' : esc(nf(b.cap / 1e6, 3)) + (b.rec ? '<sup>1</sup>' : ''), b.rec ? 'carried' : ''); }, 'cap'],
          ['', t('col.floor'), function (b) { return cell(b.floor == null ? '—' : esc(nf(b.floor / 1e6, 3)) + (b.rec ? '<sup>1</sup>' : ''), b.rec ? 'carried' : ''); }, 'floor'],
          ['sp', t('an.ct.space'), function (b) { if (b.cap == null) return cell('—'); var d = b.cap - b.pay; return cell('<span class="' + (d < 0 ? 'ae-bad' : '') + '">' + esc(sgnM(d)) + (d < 0 ? ' ' + IC.warnS : '') + '</span>'); }, 'space'],
          ['', t('an.ct.vs_floor'), function (b) { if (b.floor == null) return cell('—'); var d = b.pay - b.floor; return cell('<span class="' + (d < 0 ? 'ae-warn' : '') + '">' + esc(sgnM(d, true)) + '</span>'); }, 'vs_floor']])
        .concat(LV3.map(function (l, i) { return [i === 0 ? 'sp' : '', t('an.ct.n_of', [lvName(l)]), function (b) { return cell(b.n[l] || 0); }, 'n_' + l]; }))
        .concat([['k', t('an.ct.n_total'), function (b) { return cell(b.n.NHL + b.n.AHL + b.n.CHL); }, 'n_total']])
        .concat([['', t('an.ct.n_first_game'), function (b, i) { return cell('<span title="' + esc(t('an.ct.n_first_game_tip')) + '">' + C.nFirst[i] + '</span>'); }, 'n_first_game']])   // joueurs sous contrat au 1er match (Gabriel, 2026-12-01)
        .concat([['', t('an.ct.n_limit'), function (b) { var n = b.n.NHL + b.n.AHL, o = n > FR.CONTRACT_MAX; return cell('<span class="' + (o ? 'ae-bad' : '') + '" title="' + esc(t('an.ct.limit_hint')) + '">' + n + ' / ' + FR.CONTRACT_MAX + (o ? ' ' + IC.warnS : '') + '</span>'); }, 'n_limit']])
        .concat(POS.map(function (p, i) { return [i === 0 ? 'sp' : '', t('an.ct.n_of', [pc(p)]), function (b) { return cell(b.np[p] || 0); }, 'n_' + p]; }));
      h += '<section class="ae-sec" aria-labelledby="h-bilan"><h3 class="ae-h" id="h-bilan">' + esc(t('an.ct.sum')) + '<span class="sub">' + esc(chartTitle(B)) + '</span></h3>' + chart(B) +
        '<div class="ft-scroll ae-hsync" style="max-height:none" tabindex="0" role="region" aria-labelledby="h-bilan"><table class="ft-stats ae-ct sum">' + col + '<thead><tr><th scope="col"><span class="vh">' + esc(t('an.ct.sum')) + '</span> ' + esc(t('an.musd', [''])).trim() + '</th>' + C.seasons.map(function (s) { return '<th scope="col">' + sl(s) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rowsB.map(function (r) { return '<tr class="' + r[0] + '" data-row="' + r[3] + '"><th scope="row">' + esc(r[1]) + '</th>' + B.map(r[2]).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
        (recFrom != null ? note('¹ ' + t('an.ct.cap_rec', [sl(recFrom)])) : '') + note(t('an.ct.payroll_rule')) + '</section>';
      return h + nextView(recFrom != null);
    }

    // ---------- Saison suivante (dette 22, variante 2 approuvée par Gabriel le 2026-12-09) ----------
    // Grille commencée à la saison de la date (S0), quelle que soit la saison de départ choisie ; calcul : FTROSTER.nextSeason ; montants prévus : state.plans.
    var LASTN = null;
    function nextData() {
      var s0 = S0(), C = cached('ct|' + s0 + '|' + state.date, function () { return FR.contractGrid(S, s0, state.date, OPT); });
      return FR.nextSeason(S, C, { el: state.el, plan: state.plans[String(s0 + 1)] || {} });
    }
    function stepLabel(N, st) {
      return st.k === 'start' ? t('an.pj.start', [sl(N.season)]) : st.k === 'end' ? t('an.pj.end', [sl(N.next)]) : st.k === 'dead' ? t('an.pj.dead') : t('an.pj.' + st.k, [st.n]);
    }
    function stepValue(st) { return st.k === 'start' || st.k === 'end' ? nf(st.v / 1e6, 1) : sgnM(st.v, true); }
    // pont (cascade) de la masse LNH : totaux en couleur d'équipe, baisses en pointillé, hausses en teinte d'équipe, montants prévus en couleur 2 ;
    // plafond (trait plein) et plancher (pointillé) en gris, nommés dans la marge de droite
    function bridge(N, W) {
      W = W || 1000; var steps = N.steps, H = 250, l = 46, r = 70, top = 22, nl = 1, iw = W - l - r, bw = iw / steps.length, cpl = Math.max(8, Math.floor(bw * 0.94 / 6.1));
      var lines = steps.map(function (st) {
        var out = [''], k = 0, ws = stepLabel(N, st).split(' ');
        if (ws.length > 1 && /^\(/.test(ws[ws.length - 1])) ws.splice(-2, 2, ws[ws.length - 2] + '\u00a0' + ws[ws.length - 1]);   // « (20) » jamais seul sur sa ligne
        ws.forEach(function (wd) { if (out[k] && (out[k] + ' ' + wd).length > cpl) { k++; out[k] = ''; } out[k] = (out[k] ? out[k] + ' ' : '') + wd; });
        if (out.length > nl) nl = out.length; return out;
      });
      var bot = 12 + nl * 13, ih = H - top - bot, run = 0, max = Math.max(N.cap || 0, N.floor || 0);
      steps.forEach(function (st) { run = st.k === 'start' || st.k === 'end' ? st.v : run + st.v; max = Math.max(max, run, st.k === 'start' ? st.v : 0); });
      max = Math.ceil(max / 20e6) * 20e6 || 20e6;
      var y = function (v) { return top + ih - ih * Math.max(0, v) / max; }, g = '', step = max > 120e6 ? 40e6 : 20e6;
      for (var v = 0; v <= max; v += step) g += '<line class="gl" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(nf(v / 1e6)) + '</text>';
      if (N.cap != null) g += '<line class="cap" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(N.cap) + '" y2="' + y(N.cap) + '"/><text class="lg" x="' + (W - r + 6) + '" y="' + (y(N.cap) + 4) + '">' + esc(t('col.cap')) + '</text>';
      if (N.floor != null) g += '<line class="flr" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(N.floor) + '" y2="' + y(N.floor) + '"/><text class="lg" x="' + (W - r + 6) + '" y="' + (y(N.floor) + 4) + '">' + esc(t('col.floor')) + '</text>';
      run = 0;
      steps.forEach(function (st, i) {
        var x0 = l + i * bw + bw * 0.2, w = bw * 0.6, a = st.k === 'start' || st.k === 'end' ? 0 : run, b = st.k === 'start' || st.k === 'end' ? st.v : run + st.v, lo = Math.min(a, b), hi = Math.max(a, b);
        run = b;
        var cls = st.k === 'start' || st.k === 'end' ? 'tot' : st.k === 'plan' ? 'pl' : st.v < 0 ? 'dn' : 'up';
        g += '<rect class="' + cls + '" data-step="' + st.k + '" x="' + x0 + '" y="' + y(hi) + '" width="' + w + '" height="' + Math.max(st.v ? 1 : 1.5, y(lo) - y(hi)) + '"/>';
        if (i < steps.length - 1) g += '<line class="lnk" x1="' + (x0 + w) + '" x2="' + (x0 + bw) + '" y1="' + y(run) + '" y2="' + y(run) + '"/>';
        g += '<text class="v" x="' + (x0 + w / 2) + '" y="' + (y(hi) - 5) + '" text-anchor="middle">' + esc(stepValue(st)) + '</text>';
        lines[i].forEach(function (ln, j) { g += '<text' + (cls === 'tot' ? ' class="lt"' : ' class="lg"') + ' x="' + (x0 + w / 2) + '" y="' + (H - bot + 15 + j * 13) + '" text-anchor="middle">' + esc(ln) + '</text>'; });
      });
      g += '<line class="ax" x1="' + l + '" x2="' + (W - r) + '" y1="' + (top + ih) + '" y2="' + (top + ih) + '"/>';
      return '<svg class="ae-bridge" data-bridge="1" viewBox="0 0 ' + W + ' ' + H + '" style="height:' + H + 'px" role="img" aria-label="' + esc(t('an.pj.alt', [sl(N.season), sl(N.next)])) + '">' + g + '</svg>';
    }
    function nextTitle(N) {
      if (N.space != null && N.space < 0) return t('an.ct.chart_over', [sl(N.next)]);
      if (N.vsFloor != null && N.vsFloor < 0) return t('an.ct.chart_under_floor', [sl(N.next), m1(-N.vsFloor)]);
      return t('an.pj.ok', [sl(N.next)]);
    }
    function nextView(recShown) {
      var N = nextData(); LASTN = N; if (!N) return '';
      var y1 = N.next, sp = N.space, fl = N.vsFloor, h = '';
      h += '<section class="ae-sec ae-pj" aria-labelledby="h-pj"><h3 class="ae-h" id="h-pj">' + esc(t('an.pj.title', [sl(y1)])) + '<span class="sub">' + esc(nextTitle(N)) + '</span></h3>' + bridge(N) +
        '<ul class="vh">' + N.steps.map(function (st) { return '<li>' + esc(stepLabel(N, st)) + ' : ' + esc(money(st.v, st.k === 'start' || st.k === 'end' ? undefined : { sign: true })) + '</li>'; }).join('') + '</ul>' +
        '<p class="ae-pj-sum" aria-live="polite">' +
        '<span data-sum="end">' + esc(t('an.pj.end', [sl(y1)])) + ' <b>' + esc(money(N.end)) + '</b></span>' +
        '<span data-sum="space">' + esc(t('an.ct.space')) + ' <b class="' + (sp != null && sp < 0 ? 'ae-bad' : '') + '">' + (sp == null ? '—' : esc(money(sp, { sign: true })) + (sp < 0 ? ' ' + IC.warnS : '')) + '</b></span>' +
        '<span data-sum="floor">' + esc(t('an.ct.vs_floor')) + ' <b class="' + (fl != null && fl < 0 ? 'ae-warn' : '') + '">' + (fl == null ? '—' : esc(money(fl, { sign: true })) + (fl < 0 ? ' ' + IC.warnS : '')) + '</b></span></p>';
      var amtCol = state.el === 'cap' ? t('ui.cap_hit') : t('col.aav'), tip = t('an.pj.status_tip');
      var body = N.expiring.map(function (e) {
        var k = String(e.pid), bad = state.planErr[k] != null, vtxt = bad ? state.planErr[k] : e.plan ? money(e.plan) : '', id = 'pjm-' + k;
        return '<tr data-exp="' + e.pid + '"' + (e.plan ? ' class="planned"' : '') + '><th scope="row" class="pl"><span class="nm" title="' + esc(e.name) + '">' + esc(e.name) + '</span></th>' +
          '<td class="tx">' + posAbbr(e.pos) + '</td><td>' + (e.age == null ? '—' : e.age) + '</td><td class="tx">' + esc(lvName(e.level)) + '</td>' +
          '<td>' + esc(money(e.amount)) + '</td><td>' + (e.impact ? esc(money(e.impact)) : '<span class="mu">' + esc(money(0)) + '</span>') + '</td>' +
          '<td class="tx">' + (e.status ? '<span class="ae-stt" title="' + esc(tip) + '">' + esc(t('an.pj.' + e.status)) + '</span>' : '—') + '</td>' +
          '<td class="ci' + (bad ? ' err' : '') + '"><input type="text" class="ae-pjp" data-ctl="plan" data-pid="' + e.pid + '" value="' + esc(vtxt) + '" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="' + esc(t('an.pj.col_plan') + ', ' + e.name) + '"' +
          (bad ? ' aria-invalid="true" aria-describedby="' + id + '"' : '') + '></td></tr>' +
          (bad ? '<tr class="ae-pj-err"><td colspan="8"><span class="ae-derr" id="' + id + '" role="alert">' + IC.warnS + esc(t('an.pj.plan_bad')) + '</span></td></tr>' : '');   // message sous la case, sur toute la largeur
      }).join('');
      if (!N.expiring.length) body = '<tr><td colspan="8" class="pl ae-none" data-state="none">' + esc(t('an.pj.none', [y1])) + '</td></tr>';
      h += '<h4 class="ae-h4" id="h-pj-list">' + esc(t('an.pj.list', [y1])) + '</h4>' +
        '<div class="ft-scroll ae-pj-wrap" role="region" aria-labelledby="h-pj-list"><table class="ft-stats ae-pj-t"><thead><tr>' +
        '<th scope="col" class="tx">' + esc(t('ui.player')) + '</th><th scope="col" class="tx">' + esc(t('col.position', true)) + '</th><th scope="col">' + esc(t('an.pj.col_age')) + '</th>' +
        '<th scope="col" class="tx">' + esc(t('ui.level')) + ' ' + sl(N.season) + '</th><th scope="col">' + esc(amtCol) + '</th><th scope="col">' + esc(t('an.pj.col_impact')) + '</th>' +
        '<th scope="col" class="tx" title="' + esc(tip) + '">' + esc(t('an.pj.col_status')) + '</th><th scope="col">' + esc(t('an.pj.col_plan')) + '</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
        note(t('an.pj.plan_note')) + (!recShown && N.capFrom != null && N.capFrom < y1 ? note(t('an.ct.cap_rec', [sl(N.capFrom)])) : '') + '</section>';
      return h;
    }
    // montant prévu d'un joueur dont le contrat se termine : vide ou 0 = retiré ; illisible, négatif ou sous 10 000 $ (« 4,5 » pour 4,5 M $) = message
    // sous la case, rien n'est gardé ; sinon gardé dans ce navigateur (PJKEY), jamais envoyé à la base
    var PLAN_MIN = 10000;
    function setPlan(pid, raw) {
      var k = String(pid); if (!/^\d+$/.test(k)) return null;
      var N = nextData(); if (!N || !N.expiring.some(function (e) { return String(e.pid) === k; })) return null;
      var y = String(N.next), cur = (state.plans[y] || {})[k] || null, v = FU.parseMoney(raw, state.lang), sel = 'input[data-ctl="plan"][data-pid="' + k + '"]';
      if (v === '' || v === 0) v = null;
      if (v !== null && (isNaN(v) || v < PLAN_MIN)) { raw = String(raw == null ? '' : raw); if (state.planErr[k] === raw) return null; state.planErr[k] = raw; return sel; }
      var had = k in state.planErr; delete state.planErr[k];
      if (v === cur && !had) return null;
      if (v === cur) return sel;
      var m = state.plans[y] = state.plans[y] || {}; if (v) m[k] = v; else delete m[k]; if (!Object.keys(m).length) delete state.plans[y];
      SH.saveChoices(store, PJKEY, state.plans, Object.keys(state.plans));
      return sel;
    }
    function contractsTools() {
      return '<div class="fc-tools"><div class="fc-row">' + sel('cs', t('an.ct.start'), ctStarts().map(function (y) { return [y, sl(y)]; }), csNow(), 'short') +
        seg('el', t('an.ct.el'), [['aav', t('col.aav', true), t('col.aav')], ['cap', t('ui.cap_hit'), t('an.ct.el_cap_tip')]], state.el) +
        sel('so', t('an.ct.sort'), [['sal', t('an.ct.sort_sal')], ['lvl', t('ui.level')], ['pos', t('col.position')]], state.so, 'short') + '</div><div class="fc-row" style="margin-top:var(--sp-2)">' +
        seg('fp', t('col.position'), [['', t('pl.all')]].concat(POS.map(function (p) { return [p, pc(p), pcl(p)]; })), state.fp) +
        seg('fa', t('an.ct.aff'), [['', t('pl.all')]].concat(LV.map(function (l) { return [l, lvName(l)]; })), state.fa) + '</div></div>';
    }

    // =================== page ===================
    function isEmpty(tab) { return tab === 'opening' ? !OP_SEASONS.length : !S.contract.length; }
    function emptyView(tab) {
      var k = tab === 'opening' ? ['an.op.empty_lead', 'an.op.empty_body', 'an.op.empty_go', 'preseason.html#lineup'] : tab === 'depth' ? ['an.dp.empty_lead', 'an.dp.empty_body', 'an.go_contract', 'roster.html#contracts'] : ['an.ct.empty_lead', 'an.ct.empty_body', 'an.go_contract', 'roster.html#contracts'];
      return '<div class="ft-empty" role="status" data-state="empty">' + IC.empty + '<p class="lead">' + esc(t(k[0])) + '</p><p>' + esc(t(k[1])) + '</p><a class="btn primary" href="' + k[3] + '" data-go="empty">' + esc(t(k[2])) + '</a></div>';
    }
    function errorView() { return msg('err', t(AH_TABS.indexOf(state.tab) >= 0 ? 'ah.err_lead' : 'an.err_lead'), t('an.err_body'), '<button type="button" class="btn" data-sb="pull">' + esc(t('card.retry')) + '</button>', 'error'); }
    function header() { return SH.pageHeader(teamName(), t('nav.g.analysis'), state.lang, t('ui.language')); }
    function view() {
      LASTB = null; LASTN = null;
      if (TABS.indexOf(state.tab) < 0) state.tab = 'opening';
      if (OP_SEASONS.indexOf(state.season) < 0) state.season = OP_DEF;
      var body, tab = state.tab;
      if (tab !== LASTTAB) { if (LASTTAB != null) { AS.fold = null; AS.trOpen = false; } LASTTAB = tab; }   // bandeau et détail plein écran : remis à zéro au changement d'onglet
      if (DATA.__lite) body = '';
      else if (DATA.missing) body = errorView();
      else if (AH_TABS.indexOf(tab) >= 0) { var H = hist(); body = H.isEmpty(tab) ? H.emptyView(tab) : H.view(tab) + (tab !== 'trades' && root.document && typeof root.echarts === 'undefined' ? note(t('ui.chart_fallback')) : ''); }
      else if (isEmpty(tab)) body = emptyView(tab);
      else body = tab === 'opening' ? openingTools() + openingView() : tab === 'depth' ? depthTools() + depthView() : contractsTools() + contractsView();
      return header() + '<main class="ae" data-tab="' + esc(tab) + '">' + FTP.panel(t, esc, sync, { noPush: true }) + body + '</main>';
    }
    // actions (délégation de la page) : retourne le sélecteur à qui rendre le focus après le dessin, ou null si rien n'a changé
    function act(ds) {
      if (AH_TABS.indexOf(state.tab) >= 0) return hist().act(ds);
      var c = ds.ctl, v = ds.v;
      if (ds.secPid != null) { var p = String(ds.secPid); if (!/^\d+$/.test(p)) return null; if (state.sec[p]) delete state.sec[p]; else state.sec[p] = 1; SH.saveChoices(store, SECKEY, state.sec, Object.keys(state.sec)); return 'button[data-sec-pid="' + p + '"]'; }
      if (c === 'reset') { if (state.date === D0 && !state.dateErr) return null; state.date = D0; state.dateTxt = D0; state.dateErr = false; state.mode = null; return 'input[data-ctl="date"]'; }
      if (c === 'mode') { if (v !== 'date' && v !== 'proj') return null; state.mode = v; return '[data-ctl="mode"][data-v="' + v + '"]'; }
      if (c === 'el') { if (v !== 'aav' && v !== 'cap') return null; state.el = v; saveChoices(); return '[data-ctl="el"][data-v="' + v + '"]'; }
      if (c === 'fp') { if (v && POS.indexOf(v) < 0) return null; state.fp = v || ''; saveChoices(); return '[data-ctl="fp"][data-v="' + (v || '') + '"]'; }
      if (c === 'fa') { if (v && LV.indexOf(v) < 0) return null; state.fa = v || ''; saveChoices(); return '[data-ctl="fa"][data-v="' + (v || '') + '"]'; }
      return null;
    }
    function choose(ctl, value) {
      if (AH_TABS.indexOf(state.tab) >= 0) return hist().choose(ctl, value);
      if (ctl === 'season') { var s = +value; if (OP_SEASONS.indexOf(s) < 0) return null; state.season = s; return 'select[data-ctl="season"]'; }
      if (ctl === 'cs') { var y = +value; if (ctStarts().indexOf(y) < 0) return null; state.cs = y; return 'select[data-ctl="cs"]'; }
      if (ctl === 'so') { if (['sal', 'lvl', 'pos'].indexOf(value) < 0) return null; state.so = value; saveChoices(); return 'select[data-ctl="so"]'; }
      return null;
    }
    // champ date : une date valide change l'effectif (le mode redevient automatique) ; sinon message à côté du champ
    function setDate(txt) {
      txt = String(txt == null ? '' : txt).trim();
      if (!okDate(txt)) { state.dateErr = true; state.dateTxt = txt; return 'input[data-ctl="date"]'; }
      if (txt === state.date && !state.dateErr) return null;
      state.date = txt; state.dateTxt = txt; state.dateErr = false; state.mode = null; return 'input[data-ctl="date"]';
    }
    // champs texte des Transactions (joueur, dates, n°) : Entrée ou champ quitté
    function input(ctl, value) { return AH_TABS.indexOf(state.tab) >= 0 ? hist().input(ctl, value) : null; }
    // filtre Joueur des Transactions : validation (id : joueur pris dans la liste), contexte de la liste #ft-pl, nombre affiché (annonce)
    function trPick(raw, id) { return state.tab === 'trades' ? hist().pick(raw, id) : null; }
    return { sync: sync, state: state, view: view, effMode: effMode, offseason: offseason, ctPending: ctPending, act: act, choose: choose, setDate: setDate, input: input, plan: setPlan, t: t, ah: AS,
      trPick: trPick, trCtx: function () { return state.tab === 'trades' ? hist().pickCtx() : null; }, trShown: function () { return hist().shown(); },
      bridge: function (W) { return LASTN ? bridge(LASTN, W) : null; },
      ahCharts: function () { return AH_TABS.indexOf(state.tab) >= 0 && HI ? HI.charts() : []; },
      chart: function (W) { return LASTB ? chart(LASTB, W) : null; } };
  }

  var api = { makeApp: makeApp, expand: FR.expand };   // expand : lu par analysis/test_roster_core.js
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTANUI = api;

  // ---------- montage dans la page (connect/live_mount.js) ----------
  if (typeof document !== 'undefined' && document.getElementById('data') && root.FTLM && root.FT_PAGE && root.FT_PAGE.group === 'analysis') {
    var DATA = JSON.parse(document.getElementById('data').textContent), rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); } };
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeApp(d, st || ls); }, assemble: FTLIVE.assembleAnalysis });
    var app = function () { return host.app(); };
    // graphique du Bilan dessiné à la largeur réelle (après chaque dessin et au redimensionnement)
    function drawChart() {
      var a = app(); if (!a) return;
      var el = rootEl.querySelector('svg[data-chart]'); if (el) { var w = Math.round(el.getBoundingClientRect().width); if (w > 0) { var s = a.chart(w); if (s) el.outerHTML = s; } }
      var bz = rootEl.querySelector('svg[data-bridge]'); if (bz) { var wb = Math.round(bz.getBoundingClientRect().width); if (wb > 0) { var sb = a.bridge(wb); if (sb) bz.outerHTML = sb; } }
      // Évolution, Composition (ECharts ou repli SVG) ; arbre centré sur l'élément choisi ; transaction affichée visible dans la liste
      AH.drawCharts(rootEl, a.ahCharts(), a.t('ui.total'));
      var gw = rootEl.querySelector('.gt-wrap'), gr = rootEl.querySelector('.gt-card.root'); if (gw && gr && !gw.dataset.c) { gw.dataset.c = '1'; gw.scrollLeft = gr.offsetLeft + gr.offsetWidth / 2 - gw.clientWidth / 2; }
      var cb = rootEl.querySelector('.ah-tl button[aria-current=true]'), sc = rootEl.querySelector('.ah-tl-scroll');
      // transaction choisie amenée juste sous l'en-tête collant de SA saison (un décalage fixe laissait voir l'en-tête de la saison précédente)
      if (cb && sc && !sc.dataset.c) { sc.dataset.c = '1'; var r1 = cb.getBoundingClientRect(), r0 = sc.getBoundingClientRect();
        var li = cb.parentNode, sep = li; while (sep && !(sep.classList && sep.classList.contains('sep'))) sep = sep.previousElementSibling;
        var sh = sep ? sep.getBoundingClientRect().height : 0; if (r1.top < r0.top + sh || r1.bottom > r0.bottom) sc.scrollTop += r1.top - r0.top - sh; }
    }
    var pending = false, CB = null;
    if (root.MutationObserver) new MutationObserver(function () { if (CB) CB.gone(); syncPid(); if (pending) return; pending = true; setTimeout(function () { pending = false; drawChart(); }, 0); }).observe(rootEl, { childList: true });
    function draw(sel) { host.draw(sel); }
    // ---------- Transactions, filtre Joueur (maquette docs/maquettes/echanges_filtre_joueur.html, approuvée par Gabriel le 2026-12-12) ----------
    // Case de recherche de noms des Fiches : liste #ft-pl et touches de connect/grid_input.js (FTGI.combos) ; la page valide (plCommit) :
    // Entrée et clic filtrent et gardent le focus dans la case ; Tab filtre et avance ; Échap ferme la liste, puis remet le texte d'avant.
    // Joueur choisi : ?pid=<id> par history.replaceState (comme les Fiches) ; filtre partiel : pas de ?pid= ; ?tr= inchangé.
    function say(txt) {   // zone commune #ft-live (comme connect/live_mount.js)
      try {
        var el = document.getElementById('ft-live');
        if (!el) { el = document.createElement('div'); el.id = 'ft-live'; el.className = 'vh'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
        el.textContent = ''; setTimeout(function () { el.textContent = txt; }, 60);
      } catch (e) { /* DOM simulé : pas d'annonce */ }
    }
    function syncPid() {
      var a = app(); if (!a || a.state.tab !== 'trades' || !root.history || typeof root.history.replaceState !== 'function' || typeof root.URL !== 'function') return;
      try {
        var u = new URL(location.href), q = u.searchParams, id = a.ah.fpid, cur = q.get('pid');
        if (id != null ? cur === String(id) : cur == null) return;
        if (id != null) q.set('pid', String(id)); else q.delete('pid');
        root.history.replaceState(root.history.state, '', u.pathname + u.search + u.hash);
      } catch (e) { /* page ouverte depuis un fichier sans adresse modifiable : rien */ }
    }
    var FP = 'input[data-ctl="fp"]';
    function isFp(el) { return !!el && !!el.matches && el.matches('input.fc-pick[data-ctl=fp]'); }
    function commitFp(el, how) {
      var a = app(); if (!a || !el.dataset) return null;
      var id = el.dataset.pickId != null && /^\d+$/.test(el.dataset.pickId) ? +el.dataset.pickId : null; delete el.dataset.pickId;
      var sel = a.trPick(el.value, id);
      if (!sel) { el.value = el.defaultValue; return { ok: true, changed: false }; }   // même filtre : le texte affiché revient
      var cleared = !a.ah.fp && a.ah.fpid == null, msg = (cleared ? a.t('ah.tr.f_player_cleared') + ' ' : '') + a.trShown();
      if (how === 'tab') setTimeout(function () { var s = sigOf(document.activeElement); draw(cleared && s === '[data-act="fp-clear"]' ? 'select[data-ctl="fk"]' : s); say(msg); }, 0);   // le navigateur avance d'abord (× retiré : case suivante)
      else { draw(how === 'blur' ? sigOf(document.activeElement) : FP); say(msg); }
      return { ok: true, changed: true };
    }
    if (root.FTGI && root.FTPC) CB = root.FTGI.combos(rootEl, {
      t: function (k, sh) { var a = app(); return a ? a.t(k, sh) : k; },
      plCtx: function (el) { var a = app(); return a && isFp(el) ? a.trCtx() : null; },
      plCommit: commitFp,
      plCancel: function () { return false; }
    });
    rootEl.addEventListener('input', function (e) { if (isFp(e.target)) delete e.target.dataset.pickId; });
    // case vidée puis quittée (clic ailleurs) : filtre Joueur retiré ; Entrée ou Tab sur la case vide passent par commitFp
    rootEl.addEventListener('focusout', function (e) {
      var el = e.target; if (!isFp(el)) return;
      setTimeout(function () {
        var a = app(); if (!a || document.activeElement === el || !el.isConnected || el.value.trim() || (!a.ah.fp && a.ah.fpid == null)) return;
        if (a.trPick('', null)) { draw(sigOf(document.activeElement)); say(a.t('ah.tr.f_player_cleared') + ' ' + a.trShown()); }
      }, 0);
    });
    // sélecteur de l'élément qui a le focus (pour le lui rendre après un dessin qui n'en choisit pas)
    function sigOf(a) {
      if (!a || !a.getAttribute || !rootEl.contains(a)) return null;
      if (a.getAttribute('data-ctl') === 'plan') return 'input[data-ctl="plan"][data-pid="' + a.getAttribute('data-pid') + '"]';
      if (a.getAttribute('data-ctl')) return (a.tagName === 'BUTTON' ? 'button' : a.tagName.toLowerCase()) + '[data-ctl="' + a.getAttribute('data-ctl') + '"]' + (a.tagName === 'BUTTON' && a.getAttribute('data-v') != null ? '[data-v="' + a.getAttribute('data-v') + '"]' : '');
      if (a.getAttribute('data-sec-pid')) return 'button[data-sec-pid="' + a.getAttribute('data-sec-pid') + '"]';
      if (a.getAttribute('data-act')) return '[data-act="' + a.getAttribute('data-act') + '"]';
      if (a.getAttribute('data-navtab')) return '[data-navtab="' + a.getAttribute('data-navtab') + '"]';
      return null;
    }
    rootEl.addEventListener('click', function (e) {
      var a = app(); if (!a) return;
      var b = e.target.closest('button'); if (b && b.dataset.lang) { a.state.lang = b.dataset.lang; draw('[data-lang="' + b.dataset.lang + '"]'); return; }
      // « Effacer le joueur » (×) : le filtre Joueur seul est retiré, le focus revient dans la case
      if (b && b.dataset.act === 'fp-clear') { if (a.trPick('', null)) { draw(FP); say(a.t('ah.tr.f_player_cleared') + ' ' + a.trShown()); } return; }
      var x = e.target.closest('button[data-ctl], button[data-sec-pid], button[data-tr], button[data-path], button[data-tree], button[data-root]'); if (!x || !x.dataset || (x.getAttribute && x.getAttribute('aria-disabled') === 'true')) return;
      var sel = a.act(Object.assign({}, x.dataset)); if (sel) draw(sel);
    });
    rootEl.addEventListener('change', function (e) {
      var a = app(), x = e.target; if (!a || !x.dataset || !x.dataset.ctl) return;
      if (x.tagName === 'SELECT') { var sel = a.choose(x.dataset.ctl, x.value); if (sel) draw(sel); return; }
      if (x.tagName === 'INPUT' && x.dataset.ctl === 'plan') { if (!a.plan(x.dataset.pid, x.value)) return; setTimeout(function () { draw(sigOf(document.activeElement)); }, 0); return; }   // champ quitté (Tab, clic)
      if (isFp(x)) return;   // filtre Joueur : validé par FTGI.combos (commitFp)
      if (x.tagName === 'INPUT' && x.dataset.ctl !== 'date') { if (!a.input(x.dataset.ctl, x.value)) return; setTimeout(function () { draw(sigOf(document.activeElement)); }, 0); return; }
      if (x.tagName === 'INPUT' && x.dataset.ctl === 'date') {   // champ quitté (Tab ou clic ailleurs) : le focus va où l'utilisateur l'a mis
        if (!a.setDate(x.value)) return; setTimeout(function () { draw(sigOf(document.activeElement)); }, 0);
      }
    });
    rootEl.addEventListener('keydown', function (e) {
      var a = app(), el = e.target; if (!a || isFp(el)) return;   // filtre Joueur : touches de FTGI.combos
      // montant prévu (Contrats › Saison suivante) : Entrée et ↓ valident et descendent d'un joueur, ↑ remonte ; valeur refusée : le focus reste, message à côté
      if (el.matches && el.matches('input[data-ctl=plan]') && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        var L = Array.prototype.slice.call(rootEl.querySelectorAll('input[data-ctl=plan]')), i = L.indexOf(el), d = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1;
        var nx = L[Math.max(0, Math.min(L.length - 1, i + d))], pid = el.dataset.pid, nsel = 'input[data-ctl="plan"][data-pid="' + nx.dataset.pid + '"]', sp = a.plan(pid, el.value);
        if (a.state.planErr[pid] != null) { if (sp) draw(sp); return; }
        if (sp) draw(nsel); else if (nx !== el) { nx.focus(); nx.select(); }
        return;
      }
      if (e.key === 'Enter' && el.matches && el.matches('input[data-ctl=date]')) { e.preventDefault(); var s = a.setDate(el.value); if (s) draw(s); return; }
      if (e.key === 'Enter' && el.matches && el.matches('input[data-ctl]')) { e.preventDefault(); var s2 = a.input(el.dataset.ctl, el.value); if (s2) draw(s2); return; }
      SH.segKey(e);   // flèches, Début et Fin dans les pilules
    });
    // grille et bilan des Contrats : même défilement horizontal (colonnes des saisons alignées)
    if (document.addEventListener) document.addEventListener('scroll', function (e) { var el = e.target; if (!el.classList || !el.classList.contains('ae-hsync')) return; rootEl.querySelectorAll('.ae-hsync').forEach(function (o) { if (o !== el && o.scrollLeft !== el.scrollLeft) o.scrollLeft = el.scrollLeft; }); }, true);
    var rT = null; if (window.addEventListener) window.addEventListener('resize', function () { clearTimeout(rT); rT = setTimeout(function () { if (!AH.resizeCharts()) drawChart(); else { var el = rootEl.querySelector('svg[data-chart]'); if (el) drawChart(); } }, 120); });
    // ---------- Historique des transactions : refonte (maquette docs/maquettes/historique_transactions.*, approuvée par Gabriel le 2026-12-17) ----------
    // 1. hauteur RÉELLE du bandeau publiée dans --ah-tools-h (la liste collée passait sous les filtres avec le repli fixe de 120 px) ; 0 s'il n'est pas collant.
    // 2. vue étroite (< 760 px) : détail plein écran = une entrée d'historique (?tr=<id>) ; Précédent du navigateur = « Retour à la liste » ;
    //    au retour, position de défilement d'avant rétablie et focus rendu à la ligne touchée.
    // 3. liste : ↑ ↓ Début Fin passent d'une transaction à l'autre (vue large : le détail suit ; vue étroite : le focus seul, Entrée ouvre).
    // 4. passage vue étroite ↔ large (rotation, fenêtre redimensionnée) : redessin (réduction par défaut, détail plein écran fermé en vue large).
    var MQ = root.matchMedia ? root.matchMedia('(max-width: 759.98px)') : null, de = document.documentElement, AHRO = root.ResizeObserver ? new ResizeObserver(ahPublish) : null, ahWatched = null, ahSaved = null, ahBacking = false;
    function narrowNow() { return !!(MQ && MQ.matches); }
    function ahPublish() {
      var el = rootEl.querySelector('.ah-tools'), h = el && getComputedStyle(el).position === 'sticky' ? el.getBoundingClientRect().height : 0;
      de.style.setProperty('--ah-tools-h', Math.round(h) + 'px');
      // espace sous la liste et le détail (pied de page) : la colonne collée de la liste en est raccourcie, sinon, au bout de la page, elle remonte sous le bandeau
      var tr = rootEl.querySelector('.ah-tr'); if (tr) de.style.setProperty('--ah-below', Math.max(0, Math.round(de.scrollHeight - (tr.getBoundingClientRect().bottom + root.scrollY))) + 'px');
    }
    function ahAfterDraw() {
      var el = rootEl.querySelector('.ah-tools');
      if (AHRO && el !== ahWatched) { if (ahWatched) AHRO.unobserve(ahWatched); if (el) AHRO.observe(el); ahWatched = el; }
      ahPublish();
      var tr = rootEl.querySelector('.ah-tr');   // détail ouvert en vue étroite : il commence en haut de la page
      if (tr && tr.dataset.open === '1' && narrowNow() && !tr.dataset.seen) { tr.dataset.seen = '1'; root.scrollTo(0, 0); }
    }
    if (root.MutationObserver) new MutationObserver(function () { setTimeout(ahAfterDraw, 0); }).observe(rootEl, { childList: true });
    function ahUrl(id) { var u = new URL(location.href); if (id == null) u.searchParams.delete('tr'); else u.searchParams.set('tr', String(id)); return u.pathname + u.search + u.hash; }
    function stackTop() { var cs = getComputedStyle(de); return (parseFloat(cs.getPropertyValue('--ft-top-h')) || 0) + (parseFloat(cs.getPropertyValue('--ft-tabs-h')) || 0) + 8; }
    function ahRestore() {   // après le dessin de la liste : position d'avant, focus sur la ligne (sans défilement automatique)
      setTimeout(function () {
        var a = app(); if (ahSaved != null) root.scrollTo(0, ahSaved); ahSaved = null;
        var b = a && rootEl.querySelector('.ah-tl [data-tr="' + a.ah.tr + '"]'); if (!b) return;
        b.focus({ preventScroll: true }); var r = b.getBoundingClientRect(); if (r.top < stackTop() + 40 || r.bottom > innerHeight) b.scrollIntoView({ block: 'center' });
      }, 30);
    }
    root.FTAH_NAV = {
      open: function (id) { ahSaved = root.scrollY; try { history.pushState({ ahTr: id }, '', ahUrl(id)); } catch (e) { /* adresse non modifiable */ } },
      swap: function (id) { try { history.replaceState(history.state && history.state.ahTr ? { ahTr: id } : history.state, '', ahUrl(id)); } catch (e) { /* idem */ } },
      back: function () { if (history.state && history.state.ahTr) { ahBacking = true; history.back(); } else { try { history.replaceState(history.state, '', ahUrl(null)); } catch (e) { /* idem */ } } ahRestore(); }
    };
    if (root.addEventListener) root.addEventListener('popstate', function (e) {
      if (ahBacking) { ahBacking = false; return; }   // retour déjà fait par « Retour à la liste »
      var a = app(); if (!a || a.state.tab !== 'trades') return;
      var id = e.state && e.state.ahTr;
      if (!id && a.ah.trOpen) { a.ah.trOpen = false; draw(null); ahRestore(); }   // Précédent du navigateur depuis le détail
      else if (id && !a.ah.trOpen && narrowNow()) { a.ah.tr = id; a.ah.trOpen = true; ahSaved = root.scrollY; draw('#h-td'); }   // Suivant
    });
    rootEl.addEventListener('keydown', function (e) {
      var b = e.target; if (!b.matches || !b.matches('.ah-tl button[data-tr]') || e.altKey || e.ctrlKey || e.metaKey) return;
      var all = Array.prototype.slice.call(rootEl.querySelectorAll('.ah-tl button[data-tr]')), i = all.indexOf(b), j = null;
      if (e.key === 'ArrowDown') j = i + 1; else if (e.key === 'ArrowUp') j = i - 1; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = all.length - 1; else return;
      e.preventDefault(); var n = all[Math.max(0, Math.min(all.length - 1, j))]; if (!n || n === b) return;
      if (narrowNow()) { b.tabIndex = -1; n.tabIndex = 0; n.focus(); }   // vue étroite : le focus seul ; Entrée ou Espace ouvre le détail
      else n.click();                                                     // vue large : la transaction s'affiche à droite, le focus reste dans la liste
    });
    if (root.addEventListener) root.addEventListener('resize', ahPublish);
    if (MQ) (MQ.addEventListener ? MQ.addEventListener.bind(MQ, 'change') : MQ.addListener.bind(MQ))(function () {
      var a = app(); if (!a || a.state.tab !== 'trades') return; if (!narrowNow()) a.ah.trOpen = false; draw(sigOf(document.activeElement));
    });
    host.start();
    // arrivée depuis le panneau Saison morte (#depth/proj) : focus sur le titre de la page une fois la hiérarchie dessinée (données arrivées)
    (function arrive(n) {
      var a = app(); if (a && !a.state.fproj) return;
      var h1 = document.getElementById('ft-h1'); if (a && h1 && rootEl.querySelector('table.ae-dc')) { h1.focus(); return; }
      if (n < 40) setTimeout(function () { arrive(n + 1); }, 250);
    })(0);
  }
})(typeof window !== 'undefined' ? window : this);
