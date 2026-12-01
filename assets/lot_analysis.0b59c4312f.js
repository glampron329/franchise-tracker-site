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
    // population : par joueur ET groupe de poste de la ligne (migration 66 : un joueur fusionné F/D compte dans chaque groupe pour ses saisons de ce groupe), comme v_radar_thresholds_ppg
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

  // ---- un radar par poste (maquette approuvée le 2026-11-14 : docs/maquettes/radar_par_poste.html) ----
  // Petit échantillon : moins de 20 matchs à un poste en saison régulière, moins de 5 en séries (décision de Gabriel), seulement pour un joueur qui a joué aux deux postes
  var MIN_GP_PROFILE = { 0: 20, 1: 5 };
  function grpOf(r, pos) { return r[C.grp] === 'D' || r[C.grp] === 'F' ? r[C.grp] : (pos === 'D' ? 'D' : 'F'); }
  // groupes de poste d'un joueur, ordre stable quel que soit le mode : le plus joué en saison régulière d'abord ; égalité : groupe du joueur
  function groups(rows, pos) {
    var gp = {}, has = {}, own = pos === 'D' ? 'D' : 'F';
    rows.forEach(function (r) { var g = grpOf(r, pos); has[g] = 1; if (r[C.type] === 0) gp[g] = (gp[g] || 0) + (r[C.gp] || 0); });
    return Object.keys(has).sort(function (a, b) { return (gp[b] || 0) - (gp[a] || 0) || (a === own ? -1 : b === own ? 1 : 0); });
  }
  function rowsOfGroup(rows, g, pos) { return rows.filter(function (r) { return grpOf(r, pos) === g; }); }
  // groupes affichés dans un mode : ceux de groupes(toutes les lignes) qui ont au moins une ligne dans ce mode
  function groupsIn(allRows, rows, pos) { return groups(allRows, pos).filter(function (g) { return rowsOfGroup(rows, g, pos).length; }); }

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

  var api = { C: C, sum: sum, profile: profile, thresholds: thresholds, score: score, radar: radar, records: records, KEYS: KEYS, MIN_GP_PROFILE: MIN_GP_PROFILE, grpOf: grpOf, groups: groups, rowsOfGroup: rowsOfGroup, groupsIn: groupsIn, teamRating: teamRating, TEAM_RATING_DEFAULT: TEAM_RATING_DEFAULT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FT = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif : calculs communs des onglets Match d'ouverture, Hiérarchie et Contrats (sans DOM).
   Contrat de la vue : docs/maquettes/analyse_effectif_gabarit.md (règles de Gabriel du 2026-11-30).
   Entrée : R = tables brutes de FTLIVE.loadAll (déjà lues pour la franchise active) ; chaque table est filtrée ici par franchise_id.
   Niveaux : NHL, AHL, CHL (junior sous contrat, dans son équipe junior), RIGHTS (non signé, droits de repêchage).
   var + IIFE, globale FTROSTER + module.exports. */
(function (root) {
  var CORE = root.FT || (typeof require !== 'undefined' ? require('../prototype/core.js') : null);
  // âge en années révolues (connect/ft_stats.js:ageOn) : lu à l'appel (ordre de chargement des scripts de la page indifférent)
  function stats() { return root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null); }

  var CONTRACT_MAX = 50;                               // contrats par saison, LNH + LAH (LCH et Droits exclus) ; avertissement seulement (Gabriel, 2026-11-30)
  var ROSTER_MAX = 23;                                  // effectif actif (blessés exclus), décision du 2026-11-30
  var ROSTER_MIN = { F: 12, D: 6, G: 2 };               // minimums par groupe (Parameters « Roster per position », Minimum)
  var RIGHTS_YEARS = 3;                                 // droits de repêchage : 3 ans, jusqu'au 30 juin (année du repêchage + 3)
  var POS = ['LW', 'C', 'RW', 'LD', 'RD', 'G'];

  // ---------- outils de dates (chaînes ISO 'AAAA-MM-JJ', comparables telles quelles) ----------
  function seasonOf(d) { var y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? y : y - 1; }   // saison = année de début
  function iso(y, m, dd) { return y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0'); }
  function maxDate(a, b) { return !a ? b : !b ? a : (a > b ? a : b); }
  function grpOfPos(p) { return p === 'G' ? 'G' : (p === 'LD' || p === 'RD' || p === 'D') ? 'D' : 'F'; }
  function prevDay(d) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
  // tables compactes { c: colonnes, r: lignes } (analysis_data.json, clé t des pages Saisie et Effectif) → lignes objets
  function expand(T) {
    var R = {}; Object.keys(T || {}).forEach(function (n) { var c = T[n].c || []; R[n] = (T[n].r || []).map(function (row) { var o = {}; c.forEach(function (k, i) { o[k] = row[i]; }); return o; }); });
    return R;
  }

  // ---------- tables de la franchise ----------
  function scope(R, fid) {
    function f(t) { return (R[t] || []).filter(function (r) { return r.franchise_id == null || r.franchise_id === fid; }); }
    var S = {};
    ['player', 'player_stint', 'player_rating', 'role_assignment', 'roster_move', 'position_change', 'contract', 'v_contract_year_level',
      'salary_cap_season', 'trade', 'draft_pick', 'draft_lottery', 'skater_season_stats', 'goalie_season_stats', 'schedule_game',
      'team_rating_param', 'team_rating_weight'].forEach(function (t) { S[t] = f(t); });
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
    S.player_stint.forEach(function (x) { (ix.st[x.player_id] = ix.st[x.player_id] || []).push(x); });
    S.roster_move.forEach(function (m) { if (m.player_id != null) (ix.mv[m.player_id] = ix.mv[m.player_id] || []).push(m); });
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
    if (ly) d = maxDate(d, iso(ly, 6, 23));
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
  // cote de classement de la projection : fin de la saison s si connue, sinon début
  // saison sans cote (projection enchaînée) : dernière cote connue avant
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
  function lotteryOn(S, y) { return S.draft_lottery.some(function (l) { return l.draft_year === y; }) ? iso(y, 6, 23) : null; }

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
  function retainedFor(S, s, d) {
    var t = 0;
    S.trade_asset.forEach(function (a) {
      if (a.direction !== 'out' || !a.retained_salary) return;
      var tr = S.tradeById[a.trade_id]; if (!tr || (d && tr.traded_on > d)) return;
      var s0 = seasonOf(tr.traded_on), n = a.retained_years || 1;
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
    var p = S.P[pid] || {}, ST = stats(), age = ST ? ST.ageOn(p.birth_date, d) : null;
    if (age == null) { o.reason = 'no_birth'; return o; }
    var k = age >= 26 ? 2 : 1, b0 = +d.slice(0, 4);
    var end = c.planned_end_on ? seasonOf(c.planned_end_on) : (c.first_season != null && c.years != null ? +c.first_season + +c.years - 1 : null);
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
  // cap mort de la saison s : rachats + salaire retenu ; d : comme buyoutFor et retainedFor
  function deadFor(S, s, d) {
    var r = retainedFor(S, s, d), b = buyoutFor(S, s, d).total;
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
      if (r.level === 'NHL') pay[k] += r.aav || 0;
      else if (r.ctype === 'one_way') pay[k] += Math.max(0, (r.aav || 0) - ex);   // enfoui : AAV − exemption LAH ; deux volets : 0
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
          return { aav: e.c.aav, cap_hit: e.v.cap_hit, ctype: e.c.contract_type, clause: CI.clause[e.c.id + '|' + y] || null, level: L[pid + '|' + y], proj: y > S0 };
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
        if (c.event_type === 'traded_for' || (c.signed_on && c.signed_on <= f)) signed[v.player_id] = 1;
      });
      Object.keys(CI.bySeason).forEach(function (k) {
        var pid = +k.split('|')[0]; if (+k.split('|')[1] !== y) return;
        if (pr ? (pr[pid] && pr[pid].level !== 'RIGHTS') : (signed[pid] && activeAt(S, pid, f))) n++;
      });
      return n;
    });
    return { start: start, s0: S0, seasons: seasons, grid: grid, caps: caps, dead: dd.map(function (x) { return x.total; }), deadDetail: dd, nFirst: nFirst };
  }

  var api = { CONTRACT_MAX: CONTRACT_MAX, chlEligible: chlEligible, ROSTER_MAX: ROSTER_MAX, ROSTER_MIN: ROSTER_MIN, POS: POS, seasonOf: seasonOf, scope: scope, defaultDate: defaultDate, positionAt: positionAt,
              ratingsIndex: ratingsIndex, ratingFor: ratingFor, contractIndex: contractIndex, rightsYears: rightsYears, injuredAt: injuredAt,
              autoMode: autoMode, levelsAt: levelsAt, projection: projection, projectionChain: projectionChain, summary: summary, opening: opening, ratingParams: ratingParams,
              capRow: capRow, retainedFor: retainedFor, buyoutOf: buyoutOf, buyoutFor: buyoutFor, deadFor: deadFor, contractGrid: contractGrid, seasonLevels: seasonLevels, seasonBounds: seasonBounds, levelMap: levelMap, expand: expand, referenceDate: referenceDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTROSTER = api;
})(typeof window !== 'undefined' ? window : this);

;/* Analyse de l'effectif (analysis.html) : onglets Match d'ouverture (opening), Hiérarchie (depth) et Contrats (contracts).
   Maquette approuvée par Gabriel le 2026-11-30 (docs/maquettes/analyse_effectif.*) ; contrat : docs/maquettes/analyse_effectif_gabarit.md.
   makeApp(DATA, store) → { state, view(), act(), choose(), setDate(), t, sync, chart() } : le rendu retourne du HTML (testable sans navigateur,
   analysis/test_analysis_ui.js). Calculs : analysis/roster_core.js (FTROSTER) en direct, à partir des tables brutes de DATA.t
   (analysis/build_analysis_data.py ou FTLIVE.assembleAnalysis) ; note d'équipe : prototype/core.js:teamRating.
   Onglets = state.tab, synchronisé avec la coquille (connect/ft_shell.js, attribut « tab »).
   Sélecteurs stables (le rendu remplace innerHTML ; le focus revient par sélecteur) :
     [data-ctl][data-v] (boutons), select[data-ctl], input[data-ctl=date], button[data-sec-pid], div.ae-slot[data-slot], li.ae-dp[data-pid], tr[data-pid], svg[data-chart]
   Navigateur : clés localStorage ft_depth_sec_v1_f<franchise> (postes secondaires affichés) et ft_analysis_v1_f<franchise> (choix des Contrats). */
(function (root) {
  'use strict';
  var FR = root.FTROSTER || (typeof require !== 'undefined' ? require('./roster_core.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + d + '</g></svg>'; }
  var IC = {
    msg: svg('<circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v4M8 4.9v.2"/>'), warn: svg('<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6.2v3.6M8 11.6v.2"/>'),
    empty: svg('<path d="M2 13.5h12M3.5 11V9M7 11V6.5M10.5 11V8M14 11V4.5" stroke-dasharray="2 2"/>'),
    inj: svg('<rect x="2.3" y="2.3" width="11.4" height="11.4" rx="2.2"/><path d="M8 5v6M5 8h6"/>', 'ae-ic'),
    swap: svg('<path d="M2.5 5h10M10.2 2.6 12.6 5l-2.4 2.4M13.5 11h-10M5.8 8.6 3.4 11l2.4 2.4"/>', 'ae-ic'),
    reset: svg('<path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4"/><path d="M4.6 1.8v2.8h2.8"/>', 'ae-ic'),
    warnS: svg('<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6.2v3.6M8 11.6v.2"/>', 'ae-ic'), info: svg('<circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v4M8 4.9v.2"/>', 'ae-ic')
  };
  var TABS = ['opening', 'depth', 'contracts'], POS = ['LW', 'C', 'RW', 'LD', 'RD', 'G'], LV = ['NHL', 'AHL', 'CHL', 'RIGHTS'], LV3 = ['NHL', 'AHL', 'CHL'];
  var DATE_RE = /^\d{4}-\d\d-\d\d$/;
  function okDate(v) { if (!DATE_RE.test(v || '')) return false; var d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; }

  // tables compactes { c, r } → lignes objets (entrée de FTROSTER.scope)
  function expand(T) { return FR.expand(T); }   // analysis/roster_core.js (aussi utilisé par les pages Saisie et Effectif)

  function makeApp(DATA, store) {
    var F = DATA.franchise || {}, FID = (store && store.franchiseId != null ? store.franchiseId : F.id) || 0;
    var sync = { user: null, busy: false, msg: '', level: '' };
    var Rr = expand(DATA.t), S = FR.scope(Rr, F.id == null ? null : F.id);
    var CI = FR.contractIndex(S), RI = FR.ratingsIndex(S), OPT = { CI: CI, RI: RI };
    var D0 = FR.referenceDate(S, F.first, F.current);
    var OP_SEASONS = Array.from(new Set(S.role_assignment.map(function (r) { return r.season; }))).sort(function (a, b) { return b - a; });
    var OP_DEF = OP_SEASONS.indexOf(F.current) >= 0 ? F.current : OP_SEASONS[0];
    var SECKEY = 'ft_depth_sec_v1_f' + FID, CHOKEY = 'ft_analysis_v1_f' + FID;
    function sget(k) { try { return store && store.get ? store.get(k) : null; } catch (e) { return null; } }
    function sset(k, v) { try { if (store && store.set) store.set(k, v); } catch (e) { /* stockage bloqué : le choix vaut pour la visite */ } }
    var sec = {}; try { var o = JSON.parse(sget(SECKEY) || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) Object.keys(o).forEach(function (k) { if (/^\d+$/.test(k) && o[k]) sec[k] = 1; }); } catch (e) { sec = {}; }
    var state = { lang: 'fr', tab: 'opening', season: OP_DEF, date: D0, dateTxt: D0, dateErr: false, mode: null, cs: null, el: 'aav', fp: '', fa: '', so: 'sal', sec: sec };
    (function restore() {
      var c = null; try { c = JSON.parse(sget(CHOKEY) || 'null'); } catch (e) { c = null; } if (!c || typeof c !== 'object') return;
      if (c.el === 'aav' || c.el === 'cap') state.el = c.el; if (POS.indexOf(c.fp) >= 0) state.fp = c.fp; if (LV.indexOf(c.fa) >= 0) state.fa = c.fa; if (['sal', 'lvl', 'pos'].indexOf(c.so) >= 0) state.so = c.so;
    })();
    function saveChoices() { sset(CHOKEY, JSON.stringify({ el: state.el, fp: state.fp, fa: state.fa, so: state.so })); }
    var memo = {};
    function cached(k, fn) { if (!(k in memo)) memo[k] = fn(); return memo[k]; }

    // ---------- libellés et mise en forme ----------
    function raw(k) { var e = (DATA.labels || {})[k]; if (!e) return null; return e[state.lang] || e.fr || e.en || null; }
    function fill(s, a) { (a || []).forEach(function (x, i) { s = String(s).split('{' + i + '}').join(x); }); return s; }
    function t(k, a) { var v = raw(k), s = v ? (a === true && v[1] ? v[1] : v[0]) : k; return Array.isArray(a) ? fill(s, a) : s; }
    function pl(k, n, a) { return t(k + (n === 1 ? '_one' : '_other'), a); }
    function tb(k, v) { return esc(t(k, ['\u0000'])).replace('\u0000', '<b>' + esc(v) + '</b>'); }   // valeur en gras dans le libellé
    function loc() { return state.lang === 'en' ? 'en-CA' : 'fr-CA'; }
    function nf(x, d) { if (x == null || isNaN(x)) return '—'; d = d || 0; return new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(x); }
    function money(x) { return x == null ? '—' : new Intl.NumberFormat(loc(), { style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(x); }
    function m3(x) { return x == null ? '—' : nf(x / 1e6, 3); }
    function m1(x) { return t('an.musd', [nf(x / 1e6, 1)]); }
    function sgnM(x) { return (x < 0 ? '−' : '') + nf(Math.abs(x) / 1e6, 1); }
    function sl(y) { return y == null ? '—' : y + '-' + String((y + 1) % 100).padStart(2, '0'); }
    function pc(p) { return t('pc.' + p, true); }
    function pcl(p) { return t('pc.long_' + p); }
    function posAbbr(p) { return '<abbr title="' + esc(pcl(p)) + '">' + esc(pc(p)) + '</abbr>'; }
    function short(r) { return (r.first ? r.first.charAt(0) + '. ' : '') + (r.last || r.name || ''); }
    function lvName(l) { return t('level.' + l); }
    function dfmt(d) { return new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')); }
    var TEAMS = {}; (DATA.teams || []).forEach(function (x) { TEAMS[x.code] = x; });

    // ---------- contrôles ----------
    function seg(ctl, label, opts, cur) {
      return '<div class="fc-fld"><span id="lb-' + ctl + '">' + esc(label) + '</span><div class="seg page" role="group" aria-labelledby="lb-' + ctl + '">' + opts.map(function (o) {
        return '<button type="button" data-ctl="' + ctl + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(o[0]) === String(cur)) + '"' + (o[2] ? ' title="' + esc(o[2]) + '"' : '') + '>' + esc(o[1]) + '</button>'; }).join('') + '</div></div>';
    }
    function sel(ctl, label, opts, cur, cls) {
      return '<label class="fc-fld"><span>' + esc(label) + '</span><select class="fc-sel' + (cls ? ' ' + cls : '') + '" data-ctl="' + ctl + '">' +
        opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
    }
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
    function effMode() { return state.mode || (auto().mode === 'projection' ? 'proj' : 'date'); }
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
      var dd = depthData(), h = '';
      if (!state.mode && dd.proj) h += msg('', t('an.dp.auto_lead', [sl(dd.season)]), t('an.dp.auto_body', [dd.season, sl(dd.season)]), '<button type="button" class="btn" data-ctl="mode" data-v="date">' + esc(t('an.dp.mode_date')) + '</button>', 'auto');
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
        [['hist.skaters', p.S, '', 'S'], ['hist.goalies', p.G, '', 'G'], ['an.dead', p.dead, '', 'dead'], ['an.dead_buyout', p.dead_buyout || 0, 'sub2', 'dead_buyout'], ['an.dead_retained', p.dead_retained || 0, 'sub2', 'dead_retained']].filter(function (k) { return k[2] !== 'sub2' || k[1]; }).map(function (k) { return '<tr' + (k[2] ? ' class="' + k[2] + '"' : '') + ' data-row="' + k[3] + '"><th scope="row">' + esc(t(k[0])) + '</th><td class="ro">' + esc(m1(k[1])) + '</td></tr>'; }).join('') +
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
        seg('mode', t('an.dp.mode'), [['date', t('an.dp.mode_date')], ['proj', t('an.dp.mode_proj', [sl(projSeason())])]], effMode()) + '</div></div>';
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
    // impact d'une saison de contrat sur la masse LNH : LNH = montant ; un volet en LAH ou LCH = max(0, montant − exemption) ; deux volets hors LNH = 0
    function impact(y, ex) { if (!y) return 0; if (y.level === 'NHL') return val(y) || 0; return y.ctype === 'one_way' ? Math.max(0, (val(y) || 0) - ex) : 0; }
    function bilan(C) {
      var filt = !!(state.fp || state.fa);
      return C.seasons.map(function (s, i) {
        var cap = C.caps[i], ex = cap && cap.ahl_exemption != null ? +cap.ahl_exemption : 0, pay = 0, n = { NHL: 0, AHL: 0, CHL: 0 }, np = {}; POS.forEach(function (p) { np[p] = 0; });
        C.grid.forEach(function (g) { var y = g.years[i]; if (!y) return; n[y.level] = (n[y.level] || 0) + 1; np[g.pos] = (np[g.pos] || 0) + 1; pay += impact(y, ex); });
        var part = null; if (filt) { part = 0; C.grid.forEach(function (g) { if (passF(g)) part += impact(g.years[i], ex); }); }
        var dead = (C.dead || [])[i] || 0, dd = (C.deadDetail || [])[i] || { buyout: 0, retained: dead }; pay += dead;
        return { season: s, pay: pay, dead: dead, dead_buyout: dd.buyout, dead_retained: dd.retained, cap: cap ? cap.cap : null, floor: cap ? cap.floor : null, rec: cap && cap.from != null && cap.from < s ? cap.from : null, n: n, np: np, part: part, proj: s > C.s0 };
      });
    }
    var LASTB = null;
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
          ['', t('an.ct.vs_floor'), function (b) { if (b.floor == null) return cell('—'); var d = b.pay - b.floor; return cell('<span class="' + (d < 0 ? 'ae-warn' : '') + '">' + (d > 0 ? '+' : '') + esc(sgnM(d)) + '</span>'); }, 'vs_floor']])
        .concat(LV3.map(function (l, i) { return [i === 0 ? 'sp' : '', t('an.ct.n_of', [lvName(l)]), function (b) { return cell(b.n[l] || 0); }, 'n_' + l]; }))
        .concat([['k', t('an.ct.n_total'), function (b) { return cell(b.n.NHL + b.n.AHL + b.n.CHL); }, 'n_total']])
        .concat([['', t('an.ct.n_first_game'), function (b, i) { return cell('<span title="' + esc(t('an.ct.n_first_game_tip')) + '">' + (C.nFirst ? C.nFirst[i] : '—') + '</span>'); }, 'n_first_game']])   // joueurs sous contrat au 1er match (Gabriel, 2026-12-01)
        .concat([['', t('an.ct.n_limit'), function (b) { var n = b.n.NHL + b.n.AHL, o = n > FR.CONTRACT_MAX; return cell('<span class="' + (o ? 'ae-bad' : '') + '" title="' + esc(t('an.ct.limit_hint')) + '">' + n + ' / ' + FR.CONTRACT_MAX + (o ? ' ' + IC.warnS : '') + '</span>'); }, 'n_limit']])
        .concat(POS.map(function (p, i) { return [i === 0 ? 'sp' : '', t('an.ct.n_of', [pc(p)]), function (b) { return cell(b.np[p] || 0); }, 'n_' + p]; }));
      h += '<section class="ae-sec" aria-labelledby="h-bilan"><h3 class="ae-h" id="h-bilan">' + esc(t('an.ct.sum')) + '<span class="sub">' + esc(chartTitle(B)) + '</span></h3>' + chart(B) +
        '<div class="ft-scroll ae-hsync" style="max-height:none" tabindex="0" role="region" aria-labelledby="h-bilan"><table class="ft-stats ae-ct sum">' + col + '<thead><tr><th scope="col"><span class="vh">' + esc(t('an.ct.sum')) + '</span> ' + esc(t('an.musd', [''])).trim() + '</th>' + C.seasons.map(function (s) { return '<th scope="col">' + sl(s) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rowsB.map(function (r) { return '<tr class="' + r[0] + '" data-row="' + r[3] + '"><th scope="row">' + esc(r[1]) + '</th>' + B.map(r[2]).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
        (recFrom != null ? note('¹ ' + t('an.ct.cap_rec', [sl(recFrom)])) : '') + note(t('an.ct.payroll_rule')) + '</section>';
      return h;
    }
    function contractsTools() {
      return '<div class="fc-tools"><div class="fc-row">' + sel('cs', t('an.ct.start'), ctStarts().map(function (y) { return [y, sl(y)]; }), csNow(), 'short') +
        seg('el', t('an.ct.el'), [['aav', t('col.aav', true), t('col.aav')], ['cap', t('ui.cap_hit'), t('ui.cap_hit')]], state.el) +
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
    function errorView() { return msg('err', t('an.err_lead'), t('an.err_body'), '<button type="button" class="btn" data-sb="pull">' + esc(t('card.retry')) + '</button>', 'error'); }
    function header() {
      var tm = TEAMS[F.code], name = tm ? (state.lang === 'en' ? tm.en : tm.fr || tm.en) : (F.name || '');
      return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(name) + '</div><div class="sub">' + esc(t('nav.g.analysis')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group" aria-label="' + esc(t('ui.language')) + '"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>';
    }
    function view() {
      LASTB = null;
      if (TABS.indexOf(state.tab) < 0) state.tab = 'opening';
      if (OP_SEASONS.indexOf(state.season) < 0) state.season = OP_DEF;
      var body, tab = state.tab;
      if (DATA.__lite) body = '';
      else if (DATA.missing) body = errorView();
      else if (isEmpty(tab)) body = emptyView(tab);
      else body = tab === 'opening' ? openingTools() + openingView() : tab === 'depth' ? depthTools() + depthView() : contractsTools() + contractsView();
      return header() + '<main class="ae" data-tab="' + esc(tab) + '">' + (FTP ? FTP.panel(t, esc, sync, { noPush: true }) : '') + body + '</main>';
    }
    // actions (délégation de la page) : retourne le sélecteur à qui rendre le focus après le dessin, ou null si rien n'a changé
    function act(ds) {
      var c = ds.ctl, v = ds.v;
      if (ds.secPid != null) { var p = String(ds.secPid); if (!/^\d+$/.test(p)) return null; if (state.sec[p]) delete state.sec[p]; else state.sec[p] = 1; sset(SECKEY, JSON.stringify(state.sec)); return 'button[data-sec-pid="' + p + '"]'; }
      if (c === 'reset') { if (state.date === D0 && !state.dateErr) return null; state.date = D0; state.dateTxt = D0; state.dateErr = false; state.mode = null; return 'input[data-ctl="date"]'; }
      if (c === 'mode') { if (v !== 'date' && v !== 'proj') return null; state.mode = v; return '[data-ctl="mode"][data-v="' + v + '"]'; }
      if (c === 'el') { if (v !== 'aav' && v !== 'cap') return null; state.el = v; saveChoices(); return '[data-ctl="el"][data-v="' + v + '"]'; }
      if (c === 'fp') { if (v && POS.indexOf(v) < 0) return null; state.fp = v || ''; saveChoices(); return '[data-ctl="fp"][data-v="' + (v || '') + '"]'; }
      if (c === 'fa') { if (v && LV.indexOf(v) < 0) return null; state.fa = v || ''; saveChoices(); return '[data-ctl="fa"][data-v="' + (v || '') + '"]'; }
      return null;
    }
    function choose(ctl, value) {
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
    return { sync: sync, state: state, view: view, act: act, choose: choose, setDate: setDate, t: t, defaultDate: D0, S: S,
      chart: function (W) { return LASTB ? chart(LASTB, W) : null; }, bilan: function () { return bilan(ctData()); } };
  }

  var api = { makeApp: makeApp, esc: esc, expand: expand, okDate: okDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTANUI = api;

  // ---------- montage dans la page (connect/live_mount.js) ----------
  if (typeof document !== 'undefined' && document.getElementById('data') && root.FTLM && root.FT_PAGE && root.FT_PAGE.group === 'analysis') {
    var DATA = JSON.parse(document.getElementById('data').textContent), rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); } };
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeApp(d, st || ls); }, assemble: FTLIVE.assembleAnalysis });
    var app = function () { return host.app(); };
    // graphique du Bilan dessiné à la largeur réelle (après chaque dessin et au redimensionnement)
    function drawChart() { var a = app(), el = rootEl.querySelector('svg[data-chart]'); if (!a || !el) return; var w = Math.round(el.getBoundingClientRect().width); if (w > 0) { var s = a.chart(w); if (s) el.outerHTML = s; } }
    var pending = false;
    if (root.MutationObserver) new MutationObserver(function () { if (pending) return; pending = true; setTimeout(function () { pending = false; drawChart(); }, 0); }).observe(rootEl, { childList: true });
    function draw(sel) { host.draw(sel); }
    // sélecteur de l'élément qui a le focus (pour le lui rendre après un dessin qui n'en choisit pas)
    function sigOf(a) {
      if (!a || !a.getAttribute || !rootEl.contains(a)) return null;
      if (a.getAttribute('data-ctl')) return (a.tagName === 'BUTTON' ? 'button' : a.tagName.toLowerCase()) + '[data-ctl="' + a.getAttribute('data-ctl') + '"]' + (a.tagName === 'BUTTON' && a.getAttribute('data-v') != null ? '[data-v="' + a.getAttribute('data-v') + '"]' : '');
      if (a.getAttribute('data-sec-pid')) return 'button[data-sec-pid="' + a.getAttribute('data-sec-pid') + '"]';
      if (a.getAttribute('data-navtab')) return '[data-navtab="' + a.getAttribute('data-navtab') + '"]';
      return null;
    }
    rootEl.addEventListener('click', function (e) {
      var a = app(); if (!a) return;
      var b = e.target.closest('button'); if (b && b.dataset.lang) { a.state.lang = b.dataset.lang; draw('[data-lang="' + b.dataset.lang + '"]'); return; }
      var x = e.target.closest('button[data-ctl], button[data-sec-pid]'); if (!x || !x.dataset || (x.getAttribute && x.getAttribute('aria-disabled') === 'true')) return;
      var sel = a.act(Object.assign({}, x.dataset)); if (sel) draw(sel);
    });
    rootEl.addEventListener('change', function (e) {
      var a = app(), x = e.target; if (!a || !x.dataset || !x.dataset.ctl) return;
      if (x.tagName === 'SELECT') { var sel = a.choose(x.dataset.ctl, x.value); if (sel) draw(sel); return; }
      if (x.tagName === 'INPUT' && x.dataset.ctl === 'date') {   // champ quitté (Tab ou clic ailleurs) : le focus va où l'utilisateur l'a mis
        if (!a.setDate(x.value)) return; setTimeout(function () { draw(sigOf(document.activeElement)); }, 0);
      }
    });
    rootEl.addEventListener('keydown', function (e) {
      var a = app(), el = e.target; if (!a) return;
      if (e.key === 'Enter' && el.matches && el.matches('input[data-ctl=date]')) { e.preventDefault(); var s = a.setDate(el.value); if (s) draw(s); return; }
      // flèches dans les pilules : la flèche choisit (comme des boutons radio) ; Début / Fin
      var k = e.key; if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(k) < 0) return;
      var grp = el.matches && el.matches('.seg.page button[data-ctl]') ? el.parentNode : null; if (!grp) return;
      var list = [].slice.call(grp.querySelectorAll('button')), i = list.indexOf(el), j = k === 'ArrowRight' ? (i + 1) % list.length : k === 'ArrowLeft' ? (i - 1 + list.length) % list.length : k === 'Home' ? 0 : list.length - 1;
      e.preventDefault(); list[j].click();
    });
    // grille et bilan des Contrats : même défilement horizontal (colonnes des saisons alignées)
    if (document.addEventListener) document.addEventListener('scroll', function (e) { var el = e.target; if (!el.classList || !el.classList.contains('ae-hsync')) return; rootEl.querySelectorAll('.ae-hsync').forEach(function (o) { if (o !== el && o.scrollLeft !== el.scrollLeft) o.scrollLeft = el.scrollLeft; }); }, true);
    var rT = null; if (window.addEventListener) window.addEventListener('resize', function () { clearTimeout(rT); rT = setTimeout(drawChart, 120); });
    host.start();
  }
})(typeof window !== 'undefined' ? window : this);
