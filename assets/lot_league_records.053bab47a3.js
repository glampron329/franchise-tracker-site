/* Début de saison et saison morte : modèles de lignes et règles de validation (sans interface, testable avec Node). */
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

;/* Compteurs d'honneurs d'un joueur retraité, sans DOM : règle unique des Retraites (Saison morte, season/screens_cfg.js) et du Temple
   de la renommée (Records de la ligue, records/league_core.js:hof). Même règle que l'Excel (fiche de retraite) :
   - nombre = compteur d'avant la franchise (DATA.ret_hon[id de retraite][code], vue v_retirement_honors_before ; à défaut historical_award_counts,
     DATA.hist_awards[code][clé]) + saisons de l'outil ;
   - trophées de l'outil : toutes les lignes de award_win (DATA.base.awards), quelle que soit la place (trophées partagés : Jennings du
     2e gardien, Richard 1 à 3) ; équipes d'étoiles : chaque sélection (DATA.base.allstar) ; Coupe : une par saison (DATA.base.cup_members) ;
   - restrictions de poste (HON) : Norris défenseurs ; Vézina et Jennings gardiens ; Selke attaquants ; Art-Ross, Lady Byng et Richard sans
     gardiens ; poste inconnu → aucun honneur ('') ;
   - clé du joueur = season_core.js:retireKey(poste, nom) (« F - Nom »).
   Entrée : la structure de la page Résultats et de la Saison morte (connect/live_data.js:assembleSeason = season/build_season_data.py). */
(function (root) {
  'use strict';
  var S = root.FTS || (typeof require !== 'undefined' ? require('../season/season_core.js') : null);
  // [code, libellé de la colonne des Retraites, groupes de poste admis ('' = tous)]
  var HON = [['cup', 'ret.col_h_cup', ''], ['art_ross', 'ret.col_h_art_ross', 'FD'], ['hart', 'ret.col_h_hart', ''], ['norris', 'ret.col_h_norris', 'D'], ['lady_byng', 'ret.col_h_lady_byng', 'FD'], ['calder', 'ret.col_h_calder', ''], ['conn_smythe', 'ret.col_h_conn_smythe', ''], ['vezina', 'ret.col_h_vezina', 'G'], ['jennings', 'ret.col_h_jennings', 'G'], ['masterton', 'ret.col_h_masterton', ''], ['selke', 'ret.col_h_selke', 'F'], ['ted_lindsay', 'ret.col_h_ted_lindsay', ''], ['rocket_richard', 'ret.col_h_rocket_richard', 'FD'], ['allstar', 'ret.col_h_allstar', '']];
  // nombre de fois de chaque honneur dans les saisons de l'outil : { code : { clé : n } }
  function toolHonors(DATA) {
    var B = (DATA && DATA.base) || {}, by = { allstar: {}, cup: {} };
    Object.keys(B.awards || {}).forEach(function (y) { B.awards[y].forEach(function (x) { var o = by[x[0]] = by[x[0]] || {}; o[x[2]] = (o[x[2]] || 0) + 1; }); });
    Object.keys(B.allstar || {}).forEach(function (y) { B.allstar[y].forEach(function (x) { by.allstar[x[2]] = (by.allstar[x[2]] || 0) + 1; }); });
    Object.keys(B.cup_members || {}).forEach(function (y) { var seen = {}; B.cup_members[y].forEach(function (m) { if (!seen[m[1]]) { seen[m[1]] = 1; by.cup[m[1]] = (by.cup[m[1]] || 0) + 1; } }); });
    return by;
  }
  // compteur d'un honneur pour un joueur (poste, nom) ; '' si le poste est inconnu ou exclu de cet honneur
  // rid : identifiant de la retraite. Avec DATA.ret_hon (vue v_retirement_honors_before, migration 131 ; décision du 2026-12-10), le compte
  // d'avant la franchise vient de la vue : honneurs importés de Hockey-Reference d'abord, sinon compteur de l'Excel, sans double compte.
  // Sans la vue (SQLite, migration non exécutée) ou sans rid (nouvelle ligne) : compteur de l'Excel par clé (historical_award_counts).
  function honorOf(DATA, tool, pos, name, code, allowed, rid) {
    var key = S.retireKey(pos, name), g = S.PICK_GROUP[pos] || ''; if (!key || !g) return '';
    if (allowed && allowed.indexOf(g) < 0) return '';
    var before = DATA.ret_hon && rid != null && rid !== '' ? ((DATA.ret_hon[rid] || {})[code] || 0) : ((((DATA.hist_awards || {})[code]) || {})[key] || 0);
    return before + (((tool[code]) || {})[key] || 0);
  }
  // tous les honneurs d'un joueur : { code : n | '' }
  function honorsOf(DATA, tool, pos, name, rid) { var o = {}; HON.forEach(function (h) { o[h[0]] = honorOf(DATA, tool, pos, name, h[0], h[2], rid); }); return o; }
  var api = { HON: HON, toolHonors: toolHonors, honorOf: honorOf, honorsOf: honorsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTHON = api;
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

;/* Records de l'équipe (team_records.html, phase 4f ; maquette docs/maquettes/archives/4f_records.*, approuvée le 2026-11-28) : calculs sans DOM.
   Données : lignes de saison des vues SQL (migration 91 : v_skater_season, v_skater_season_rates, v_goalie_season, v_team_season,
   v_player_status, v_season_scope, record_threshold), au format compact de connect/live_data.js:assembleRecords (= records/build_records_data.py).
   Règle (DECISIONS.md, 2026-11-28) : les vues donnent les valeurs de saison et les numérateurs / dénominateurs ; ce module FILTRE, SOMME
   (Σ num ÷ Σ den), TRIE et CLASSE. Aucune constante de calcul (le × 60 est dans les vues : sa60_num, gaa60_num), sauf le par 60 min
   des patineurs : Σ statistique × 60 ÷ Σ tden (toi_den, TOI retenu en minutes, migration 92 ; même forme que *_per_60 : les égalités
   exactes restent égales, ce que Σ statistique ÷ Σ toi60_den cassait).
   Égalités : rang de compétition sur la valeur exacte (1, 2, 2, 4). null = non suivi : la saison sort du classement de cette statistique.
   o (réglages) : { scope, gt: 'RS'|'PO', rt: 'career'|'season', st: 'total'|'gp'|'60', f: { fs, fd, fp, fe, fa, fc } } */
(function (root) {
  'use strict';
  function table(v) { if (!v || !v.c) return []; return v.r.map(function (row) { var o = {}; v.c.forEach(function (c, i) { o[c] = row[i]; }); return o; }); }

  // ---------- index des données ----------
  function index(D) {
    D = D || {};
    var M = { D: D, PL: {}, SK: table(D.sk), GK: table(D.gk), TM: table(D.tm), scopes: D.scopes || [], thr: D.thr || {}, home: (D.franchise || {}).code || null,
      firstFr: (D.franchise || {}).first == null ? null : D.franchise.first };
    table(D.pl).forEach(function (p) { M.PL[p.id] = p; });
    var known = function (r) { return !!M.PL[r.pid]; }; M.SK = M.SK.filter(known); M.GK = M.GK.filter(known);   // ligne d'un joueur inconnu (autre franchise) : ignorée
    // première saison du mode franchise : celle de la franchise, sinon la plus petite saison « franchise » des données
    if (M.firstFr == null) M.TM.concat(M.SK).forEach(function (r) { if (r.fr && (M.firstFr == null || r.season < M.firstFr)) M.firstFr = r.season; });
    M.empty = !M.SK.length && !M.GK.length && !M.TM.length;
    M.missing = !!D.missing;
    // Nationalité des joueurs d'avant la franchise (importation « joueurs seulement », migration 95) : tant qu'aucun n'en a, le
    // filtre ne garde que le mode franchise (règle d'avant) ; dès qu'un en a, il porte sur tous les joueurs (pays vide : écarté)
    M.histCountry = Object.keys(M.PL).some(function (id) { var p = M.PL[id]; return !p.fr && !!p.country; });
    return M;
  }
  function scopeOf(M, id) { for (var i = 0; i < M.scopes.length; i++) if (M.scopes[i][0] === id) return M.scopes[i]; return M.scopes[0] || ['all', null, null, null]; }
  // v_season_scope : [portée, première saison, dernière saison, origine] ; une ère compte les saisons historiques ET celles du mode franchise de ses années
  function inScope(sc, season, fr) { return (sc[1] == null || season >= sc[1]) && (sc[2] == null || season <= sc[2]) && (sc[3] == null || (sc[3] === 'franchise') === !!fr); }
  // record_threshold : colonnes [season, playoffs, career_season, career_playoffs, career_season_short, career_playoffs_short]
  function thr(M, code, col) { var r = M.thr[code]; return r ? r[col] : null; }

  // ---------- statistiques ----------
  // kind : gp (MJ, jamais converti), cnt (compte : total, par MJ, par 60 min), ratio (Σ n ÷ Σ d), max (plus grande valeur : série de matchs), toi (total)
  // trk : colonne d'indicateur de suivi (1 = suivie cette saison) ; low : le plus bas est premier ; min : [code record_threshold, colonne de la base du minimum]
  // minKey : libellé de la mention du minimum (rec.min_gp par défaut ; shots, fot ; gardiens : rec.min_gk_low / rec.min_gk_high)
  var SKS = {
    gp: { k: 'stat.gp', kind: 'gp', f: 'gp' }, g: { k: 'stat.g', kind: 'cnt', f: 'g' }, a: { k: 'stat.a', kind: 'cnt', f: 'a' }, pts: { k: 'stat.pts', kind: 'cnt', f: 'pts' },
    pm: { k: 'stat.plus_minus', kind: 'cnt', f: 'pm', trk: 't_pm', signed: 1 },
    pim: { k: 'stat.pim', kind: 'cnt', f: 'pim' }, shots: { k: 'stat.shots', kind: 'cnt', f: 'shots', trk: 't_s' },
    shot_pct: { k: 'stat.shot_pct', kind: 'ratio', n: 'spn', d: 'spd', trk: 't_s', min: ['shot_pct', 'spd'], unit: 'shots', fmt: 'pct' },
    gwg: { k: 'stat.gwg', kind: 'cnt', f: 'gwg', trk: 't_gwg' }, ppg: { k: 'stat.ppg', kind: 'cnt', f: 'ppg', trk: 't_ppg' }, ppa: { k: 'stat.ppa', kind: 'cnt', f: 'ppa', trk: 't_ppa' },
    ppp: { k: 'stat.ppp', kind: 'cnt', f: 'ppp', trk: 't_ppp' }, shg: { k: 'stat.shg', kind: 'cnt', f: 'shg', trk: 't_shg' }, sha: { k: 'stat.sha', kind: 'cnt', f: 'sha', trk: 't_sha' },
    shp: { k: 'stat.shp', kind: 'cnt', f: 'shp', trk: 't_shp' },
    toi: { k: 'stat.toi', kind: 'toi', f: 'toi', trk: 't_toi' },
    toi_pg: { k: 'stat.toi_per_game', kind: 'ratio', n: 'tpn', d: 'tpd', trk: 't_toi', min: ['toi_per_gp', 'tpd'], unit: 'gp', fmt: 'mmss' },
    fow: { k: 'stat.fow', kind: 'cnt', f: 'fow', trk: 't_fo' }, fot: { k: 'stat.fot', kind: 'cnt', f: 'fot', trk: 't_fo' },
    fo_pct: { k: 'stat.fo_pct', kind: 'ratio', n: 'fon', d: 'fod', trk: 't_fo', min: ['fo_pct', 'fod'], unit: 'fot', fmt: 'pct' },
    hits: { k: 'stat.hits', kind: 'cnt', f: 'hits', trk: 't_adv' }, blocks: { k: 'stat.blocks', kind: 'cnt', f: 'blocks', trk: 't_adv' },
    gv: { k: 'stat.giveaways', kind: 'cnt', f: 'gv', trk: 't_adv' }, tk: { k: 'stat.takeaways', kind: 'cnt', f: 'tk', trk: 't_adv' },
    cgp: { k: 'rec.cgp', kind: 'max', f: 'cgp' }
  };
  var SK_FIX = ['gp', 'g', 'a', 'pts', 'pm'], SK_CHOICE = ['pim', 'shots', 'shot_pct', 'gwg', 'ppg', 'ppa', 'ppp', 'shg', 'sha', 'shp', 'toi', 'toi_pg', 'fow', 'fot', 'fo_pct', 'hits', 'blocks', 'gv', 'tk', 'cgp'];
  var GKS = {
    gp: { k: 'stat.gp', kind: 'gp', f: 'gp' }, w: { k: 'stat.w', kind: 'cnt', f: 'w' }, so: { k: 'stat.so', kind: 'cnt', f: 'so' },
    sv: { k: 'stat.sv_pct', kind: 'ratio', n: 'svn', d: 'svd', base: 'svgp', min: ['sv_pct', 'svgp'], unit: 'gp', fmt: 'd3' },
    gaa: { k: 'stat.gaa', kind: 'ratio', n: 'gan', d: 'gad', base: 'gagp', min: ['gaa', 'gagp'], unit: 'gp', fmt: 'd2', low: 1, minKey: 'rec.min_gk_low' },
    ptspct: { k: 'stat.pts_pct', kind: 'ratio', n: 'ptsn', d: 'ptsd', base: 'gp', min: ['pts_pct', 'gp'], unit: 'gp', fmt: 'd3' },
    l: { k: 'stat.l', kind: 'cnt', f: 'l', low: 1, min: ['sv_pct', 'gp'], unit: 'gp', minKey: 'rec.min_gk_low' }, otl: { k: 'stat.otl', kind: 'cnt', f: 'otl' },
    wpct: { k: 'stat.win_pct', kind: 'ratio', n: 'w', d: 'gp', base: 'gp', min: ['win_pct', 'gp'], unit: 'gp', fmt: 'd3' },
    saves: { k: 'stat.saves', kind: 'cnt', f: 'saves', trk: 'svgp' },
    saa: { k: 'stat.saa', kind: 'ratio', n: 'san', d: 'sad', base: 'sagp', min: ['saa', 'sagp'], unit: 'gp', fmt: 'd2', minKey: 'rec.min_gk_high' },
    sa: { k: 'stat.sa', kind: 'cnt', f: 'sa', trk: 'svgp' }, ga: { k: 'stat.ga', kind: 'cnt', f: 'ga', low: 1, min: ['sv_pct', 'gp'], unit: 'gp', minKey: 'rec.min_gk_low' },
    min: { k: 'stat.min', kind: 'cnt', f: 'min' }, pim: { k: 'stat.pim', kind: 'cnt', f: 'pim' }, g: { k: 'stat.g', kind: 'cnt', f: 'g' }, a: { k: 'stat.a', kind: 'cnt', f: 'a' }, pts: { k: 'stat.pts', kind: 'cnt', f: 'pts' }
  };
  var GK_FIX = ['gp', 'w', 'so', 'sv', 'gaa', 'ptspct'], GK_CHOICE = ['l', 'otl', 'wpct', 'saves', 'saa', 'sa', 'ga', 'min', 'pim', 'g', 'a', 'pts'];
  function tracked(def, r) { if (!def.trk) return true; var v = r[def.trk]; return v != null && v > 0; }

  // ---------- filtres ----------
  // Acquis par : connu pour les joueurs du mode franchise seulement (option B, 2026-11-28) ; Nationalité : aussi, tant qu'aucun joueur
  // d'avant la franchise n'a de pays (M.histCountry) ; Repêché par (migration 93 : repêchage de l'Excel ; 94 : code de l'équipe
  // actuelle) et Statut (v_player_status) : tous les joueurs, un renseignement vide écarte le joueur
  var FR_FILTERS = ['fa', 'fc'];
  function frFilters(M) { return FR_FILTERS.filter(function (k) { return k !== 'fc' || !(M && M.histCountry); }); }
  function frOnly(M, o) { var f = o.f || {}; return frFilters(M).some(function (k) { return !!f[k]; }); }
  function passPlayer(M, o, p) {
    var f = o.f || {};
    if (frOnly(M, o) && !p.fr) return false;
    if (f.fs && p.status !== f.fs) return false;
    if (f.fd) { if (f.fd === 'other') { if (!p.draft || p.draft === 'UND' || p.draft === M.home) return false; } else if (p.draft !== f.fd) return false; }
    if (f.fa && p.via !== f.fa) return false;
    if (f.fc && p.country !== f.fc) return false;
    return true;
  }
  function passRow(o, isG, sc, r) { var f = o.f || {}; return r.gt === o.gt && r.gp > 0 && inScope(sc, r.season, r.fr) && (!f.fe || r.exp === f.fe) && (isG || !f.fp || r.grp === f.fp); }
  function rowsFor(M, o, isG) { var sc = scopeOf(M, o.scope); return (isG ? M.GK : M.SK).filter(function (r) { return passRow(o, isG, sc, r) && passPlayer(M, o, M.PL[r.pid]); }); }

  // ---------- minimum d'un classement ----------
  function minCol(o) { var rook = (o.f || {}).fe === 'R'; return o.rt === 'season' ? (o.gt === 'RS' ? 0 : 1) : (rook ? (o.gt === 'RS' ? 4 : 5) : (o.gt === 'RS' ? 2 : 3)); }
  function minFor(M, o, def, isG) {
    if (def.kind === 'cnt' && !isG && o.st !== 'total') {   // Par MJ en carrière : per_gp_career ; Par 60 min et Par MJ d'une saison : toi_per_gp (décision du 2026-11-28)
      var code = o.st === 'gp' && o.rt === 'career' ? 'per_gp_career' : 'toi_per_gp';
      return { n: thr(M, code, minCol(o)), unit: 'gp', key: 'rec.min_gp' };
    }
    if (!def.min) return null;
    return { n: thr(M, def.min[0], minCol(o)), unit: def.unit, key: def.minKey || (def.unit === 'shots' ? 'rec.min_shots' : def.unit === 'fot' ? 'rec.min_fot' : 'rec.min_gp') };
  }

  // ---------- classement d'une statistique : une unité = un joueur (carrière : somme des saisons retenues) ou une saison d'un joueur ----------
  function rank(M, o, isG, id, rows) {
    var defs = isG ? GKS : SKS, def = defs[id], mn = minFor(M, o, def, isG), per = def.kind === 'cnt' && !isG ? o.st : 'total', units = {};
    rows = rows || rowsFor(M, o, isG);
    rows.forEach(function (r) {
      var key = o.rt === 'season' ? r.pid + ':' + r.season : String(r.pid), u = units[key];
      if (!u) u = units[key] = { pid: r.pid, last: r.season, grp: {}, n: 0, d: 0, b: 0, gpT: 0, n60: 0, d60: 0, gp60: 0, any: false, max: null };
      if (r.season > u.last) u.last = r.season; if (r.grp) u.grp[r.grp] = (u.grp[r.grp] || 0) + r.gp;
      if (!tracked(def, r)) return;
      if (def.kind === 'ratio') { if (r[def.n] != null && r[def.d] != null && r[def.d] > 0) { u.any = true; u.n += r[def.n]; u.d += r[def.d]; u.b += (def.base ? r[def.base] : r[def.d]) || 0; } return; }
      if (def.kind === 'max') { if (r[def.f] != null) { u.any = true; if (u.max == null || r[def.f] > u.max) u.max = r[def.f]; } return; }
      if (r[def.f] == null) return;
      u.any = true; u.n += r[def.f]; u.gpT += r.gp;
      if (r.tden != null && r.tden > 0) { u.n60 += r[def.f]; u.d60 += r.tden; u.gp60 += r.gp; }   // tden : TOI retenu en minutes (v_skater_season_rates.toi_den, migration 92)
    });
    var out = [];
    Object.keys(units).forEach(function (k) {
      var u = units[k], v = null, base = 0; if (!u.any) return;
      if (def.kind === 'ratio') { if (!u.d) return; v = u.n / u.d; base = u.b; }
      else if (def.kind === 'max') v = u.max;
      else if (per === 'gp') { if (!u.gpT) return; v = u.n / u.gpT; base = u.gpT; }
      else if (per === '60') { if (!u.d60) return; v = u.n60 * 60 / u.d60; base = u.gp60; }   // Σ stat × 60 ÷ Σ TOI (même forme que *_per_60 : égalités exactes gardées)
      else { v = u.n; base = u.gpT; }
      if (v == null) return; if (mn && mn.n != null && base < mn.n) return;
      out.push({ pid: u.pid, last: u.last, grp: u.grp, v: v, base: base });
    });
    var nm = function (x) { var p = M.PL[x.pid]; return p ? p.name : ''; };
    out.sort(function (a, b) { return (def.low ? a.v - b.v : b.v - a.v) || nm(a).localeCompare(nm(b)) || a.last - b.last; });
    competition(out, function (x) { return x.v; });
    return { list: out, def: def, min: mn, per: per };
  }
  // rang de compétition (1, 2, 2, 4) sur la valeur exacte
  function competition(list, val) { var rk = 0; list.forEach(function (x, i) { if (i === 0 || val(x) !== val(list[i - 1])) rk = i + 1; x.rk = rk; }); return list; }

  // mention de suivi d'un classement : première saison suivie de la période, s'il existe des saisons non suivies avant elle
  // → { key: 'rec.since' | 'rec.fr_seasons', season } ou null
  function trackNote(M, def, rows) {
    if (!def.trk && def.kind !== 'ratio') return null;
    var first = null, untracked = false, onlyFr = true;
    var ok = function (r) { return def.kind === 'ratio' ? tracked(def, r) && r[def.d] != null && r[def.d] > 0 : tracked(def, r); };
    rows.forEach(function (r) { if (ok(r)) { if (first == null || r.season < first) first = r.season; if (!r.fr) onlyFr = false; } });
    if (first == null) return null;
    rows.forEach(function (r) { if (!ok(r) && r.season < first) untracked = true; });
    if (!untracked) return null;
    return onlyFr ? { key: 'rec.fr_seasons', season: M.firstFr } : { key: 'rec.since', season: first };
  }
  // première saison au temps de jeu suivi (mention du mode Par 60 min)
  function toiSince(rows) { var s = null; rows.forEach(function (r) { if (r.tden != null && r.tden > 0 && (s == null || r.season < s)) s = r.season; }); return s; }
  // groupe de poste principal d'une unité (patineur) : celui du plus grand nombre de matchs
  function mainGrp(u) { var best = null; Object.keys(u.grp || {}).forEach(function (g) { if (best == null || u.grp[g] > u.grp[best]) best = g; }); return best; }

  // ---------- Faits saillants : meneurs de chaque saison ----------
  var HL_SK = [['g', 'stat.g'], ['a', 'stat.a'], ['pts', 'stat.pts'], ['pts_d', 'rec.hl.pts_d'], ['pts_r', 'rec.hl.pts_r']];
  var HL_GK = [['gp', 'stat.gp'], ['w', 'stat.w'], ['so', 'stat.so'], ['sv', 'stat.sv_pct'], ['gaa', 'stat.gaa'], ['w_r', 'rec.hl.w_r']];
  function leaders(M, o, isG, id) {
    var sc = scopeOf(M, o.scope), by = {}, low = id === 'gaa', f = { pts_d: 'pts', pts_r: 'pts', w_r: 'w' }[id] || id;
    var def = id === 'sv' ? GKS.sv : id === 'gaa' ? GKS.gaa : null, mnc = def ? thr(M, def.min[0], o.gt === 'RS' ? 0 : 1) : null;
    (isG ? M.GK : M.SK).forEach(function (r) {
      if (r.gt !== o.gt || !(r.gp > 0) || !inScope(sc, r.season, r.fr)) return;
      if (id === 'pts_d' && r.grp !== 'D') return; if ((id === 'pts_r' || id === 'w_r') && r.exp !== 'R') return;
      var v;
      if (def) { if (r[def.d] == null || !(r[def.d] > 0) || r[def.n] == null || (mnc != null && (r[def.base] || 0) < mnc)) return; v = r[def.n] / r[def.d]; }
      else v = r[f];
      if (v == null) return;
      var s = by[r.season] || (by[r.season] = { season: r.season, fr: r.fr, v: null, pids: [] });
      if (s.v == null || (low ? v < s.v : v > s.v)) { s.v = v; s.pids = [r.pid]; } else if (v === s.v) s.pids.push(r.pid);
    });
    var list = Object.keys(by).map(function (k) { return by[k]; }).filter(function (s) { return s.v != null && (low || def || s.v > 0); }).sort(function (a, b) { return a.season - b.season; });
    var rec = null; list.forEach(function (s) { if (rec == null || (low ? s.v < rec : s.v > rec)) rec = s.v; });
    return { list: list, rec: rec, low: low, min: mnc, def: def };
  }

  // ---------- Jalons : (i) seuils de carrière franchis, cumul LIMITÉ À LA PORTÉE (décision du 2026-11-28) ; (ii) saisons repères ----------
  var MS = {
    sk: { RS: { gp: [500, 750, 1000, 1250, 1500], g: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200], a: [200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500], pts: [250, 500, 750, 1000, 1250, 1500, 1750, 2000] },
          PO: { gp: [50, 100, 150, 200], g: [25, 50, 75, 100], a: [25, 50, 75, 100, 125, 150], pts: [50, 100, 150, 200, 250] } },
    gk: { RS: { gp: [250, 500, 750], w: [100, 200, 300, 400], so: [25, 50, 75] }, PO: { gp: [50, 100, 150], w: [25, 50, 75, 100], so: [5, 10, 15] } }
  };
  function crossings(M, o, isG, kind) {
    var sc = scopeOf(M, o.scope), levels = MS[isG ? 'gk' : 'sk'][o.gt], kinds = Object.keys(levels), byP = {}, out = [];
    (isG ? M.GK : M.SK).forEach(function (r) { if (r.gt === o.gt && inScope(sc, r.season, r.fr)) (byP[r.pid] = byP[r.pid] || []).push(r); });
    Object.keys(byP).forEach(function (pid) {
      var cum = {}; byP[pid].sort(function (a, b) { return a.season - b.season; }).forEach(function (r) {
        kinds.forEach(function (k) {
          var v = r[k] || 0, prev = cum[k] || 0, c = prev + v; cum[k] = c;
          if (!v || (kind && kind !== 'all' && kind !== k)) return;
          levels[k].forEach(function (T) { if (prev < T && c >= T) out.push({ season: r.season, pid: +pid, k: k, T: T, c: c }); });
        });
      });
    });
    var nm = function (x) { var p = M.PL[x.pid]; return p ? p.name : ''; };
    out.sort(function (a, b) { return b.season - a.season || kinds.indexOf(a.k) - kinds.indexOf(b.k) || b.T - a.T || nm(a).localeCompare(nm(b)); });
    return { list: out, levels: levels, kinds: kinds };
  }
  var MK_SK = [['ms_20g', 'rec.nhl.cat.seasons_g20', 'g'], ['ms_30g', 'rec.nhl.cat.seasons_g30', 'g'], ['ms_50g', 'rec.nhl.cat.seasons_g50', 'g'], ['ms_50p', 'rec.nhl.cat.seasons_p50', 'p'], ['ms_75p', 'rec.nhl.cat.seasons_p75', 'p'], ['ms_100p', 'rec.nhl.cat.seasons_p100', 'p'],
               ['ms_g05', 'rec.nhl.cat.seasons_gpg050', 'm'], ['ms_a075', 'rec.nhl.cat.seasons_apg075', 'm'], ['ms_p1', 'rec.nhl.cat.seasons_ppg100', 'm']];
  // gardiens : « C. 30W » (ms_c30w) = plus longue suite de saisons consécutives avec ms_30w, calculée ici sur les saisons de la portée ;
  // « Win. S. » (ms_wins) = drapeau de saison de v_goalie_season (migration 92). Définitions tranchées par Gabriel le 2026-11-29.
  var MK_GK = [['ms_20w', 'rec.nhl.cat.seasons_w20', 'w'], ['ms_30w', 'rec.nhl.cat.seasons_w30', 'w'], ['ms_40w', 'rec.nhl.cat.seasons_w40', 'w'],
               ['ms_c30w', 'rec.nhl.cat.streak_w30', 'w', 'streak'], ['ms_wins', 'rec.nhl.cat.seasons_winning', 'w']];
  // plus longue suite d'années consécutives (saison n, n + 1…) ; une saison sans 30 V coupe la suite, sauf 2004-05 (lock-out, aucun
  // match : 2003 puis 2005 se suivent ; Gabriel, 2026-11-29) ; une saison en double (deux lignes) ne compte qu'une fois
  var NO_SEASON = [2004];
  function streak30(seasons) {
    var L = seasons.slice().sort(function (a, b) { return a - b; }).filter(function (y, i, a) { return i === 0 || y !== a[i - 1]; }), best = 0, cur = 0;
    var next = function (y) { var n = y + 1; while (NO_SEASON.indexOf(n) >= 0) n++; return n; };
    for (var i = 0; i < L.length; i++) { cur = i > 0 && L[i] === next(L[i - 1]) ? cur + 1 : 1; if (cur > best) best = cur; }
    return best;
  }
  function marks(M, o, isG, sortKey) {
    var sc = scopeOf(M, o.scope), cols = isG ? MK_GK : MK_SK, by = {};
    var y30 = {};   // saisons à 30 V par joueur (pour la suite « C. 30W »)
    (isG ? M.GK : M.SK).forEach(function (r) { if (r.gt !== o.gt || !inScope(sc, r.season, r.fr)) return; cols.forEach(function (c) { if (!c[3] && r[c[0]]) { var x = by[r.pid] || (by[r.pid] = { pid: r.pid }); x[c[0]] = (x[c[0]] || 0) + 1; } }); if (isG && r.ms_30w) (y30[r.pid] = y30[r.pid] || []).push(r.season); });
    if (isG) Object.keys(y30).forEach(function (pid) { var x = by[pid] || (by[pid] = { pid: +pid }); x.ms_c30w = streak30(y30[pid]); });
    var sk = sortKey && cols.some(function (c) { return c[0] === sortKey; }) ? sortKey : (isG ? 'ms_30w' : 'ms_100p'), order = [sk].concat(cols.map(function (c) { return c[0]; }).reverse());
    var nm = function (x) { var p = M.PL[x.pid]; return p ? p.name : ''; };
    var list = Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return x[sk]; });
    list.sort(function (a, b) { for (var i = 0; i < order.length; i++) { var d = (b[order[i]] || 0) - (a[order[i]] || 0); if (d) return d; } return nm(a).localeCompare(nm(b)); });
    return { list: list, cols: cols, sort: sk, minGp: thr(M, 'milestone_gp', o.gt === 'RS' ? 0 : 1) };
  }

  // ---------- Équipe : 5 meilleures et 5 pires saisons de chaque statistique ----------
  // f : colonne de v_team_season ; tot : total affiché à côté ; rs : saison régulière seulement ; share : « plus haute / plus basse »
  var TS = [
    ['card.t_grp_results', [{ id: 'pts', k: 'rec.tm.pts_pg', f: 'pts_per_gp', tot: 'points', tk: 'stat.pts', fmt: 'd', rs: 1 }, { id: 'pts_pct', k: 'stat.pts_pct', f: 'pts_pct', fmt: 'p', rs: 1 },
      { id: 'w', k: 'rec.tm.w_pg', f: 'w_per_gp', tot: 'w', tk: 'stat.w', fmt: 'd' }, { id: 'l', k: 'rec.tm.l_pg', f: 'l_per_gp', tot: 'l', tk: 'stat.l', fmt: 'd', low: 1 },
      { id: 'home', k: 'rec.tm.home', f: 'home_pts_pct', fmt: 'p', rs: 1 }, { id: 'away', k: 'rec.tm.away', f: 'away_pts_pct', fmt: 'p', rs: 1 }]],
    ['card.t_grp_goals', [{ id: 'gf', k: 'stat.gf_pg', f: 'gf_per_gp', tot: 'gf', tk: 'stat.gf', fmt: 'd' }, { id: 'ga', k: 'stat.ga_pg', f: 'ga_per_gp', tot: 'ga', tk: 'stat.ga', fmt: 'd', low: 1 },
      { id: 'ev', k: 'rec.tm.ev_share', f: 'gf_5v5_share', fmt: 'p', share: 1 }]],
    ['card.t_grp_special', [{ id: 'pp', k: 'stat.pp_pct', f: 'pp_pct', fmt: 'p' }, { id: 'pk', k: 'stat.pk_pct', f: 'pk_pct', fmt: 'p' },
      { id: 'ppg', k: 'rec.tm.ppg_share', f: 'ppg_share', fmt: 'p', share: 1 }, { id: 'shg', k: 'rec.tm.shg_share', f: 'shg_share', fmt: 'p', share: 1 }]]
  ];
  function topN(rows, m, dir, n) {
    var L = rows.filter(function (r) { return r[m.f] != null; }).slice().sort(function (a, b) { return dir * (b[m.f] - a[m.f]) || a.season - b.season; }), out = [], rk = 0;
    for (var i = 0; i < L.length; i++) { if (i === 0 || L[i][m.f] !== L[i - 1][m.f]) rk = i + 1; if (rk > n) break; out.push({ r: L[i], rk: rk }); }   // égalités au dernier rang : toutes gardées
    return out;
  }
  function teamRows(M, o) {
    var sc = scopeOf(M, o.scope), minGp = thr(M, 'team_gp', o.gt === 'RS' ? 0 : 1);   // séries : 7 matchs (décision du 2026-11-28) ; saison : aucun minimum
    return M.TM.filter(function (r) { return r.gt === o.gt && r.gp > 0 && inScope(sc, r.season, r.fr) && (minGp == null || r.gp >= minGp); });
  }
  function team(M, o) {
    var rows = teamRows(M, o);
    var groups = TS.map(function (g) {
      return { key: g[0], cards: g[1].filter(function (m) { return !(o.gt === 'PO' && m.rs); }).map(function (m) {
        var dir = m.low ? -1 : 1, tr = rows.filter(function (r) { return r[m.f] != null; }), note = null;
        if (tr.length && tr.length < rows.length) { var first = Math.min.apply(null, tr.map(function (r) { return r.season; })); note = tr.every(function (r) { return r.fr; }) ? { key: 'rec.fr_seasons', season: M.firstFr } : { key: 'rec.since', season: first }; }
        var best = topN(rows, m, dir, 5);
        return { m: m, best: best, worst: topN(rows, m, -dir, 5), rec: best.length ? best[0].r[m.f] : null, note: note, n: tr.length };
      }) };
    });
    return { rows: rows, groups: groups, minPO: thr(M, 'team_gp', 1) };
  }

  // Cellule de statut des classements (team_records, league_records) : forme longue .l + forme courte .s (t(key, true), « Ret. ») avec la forme longue en
  // infobulle ; le CSS (common/style.css, Records 1.5) n'affiche la courte que si deux classements sont côte à côte (décision de Gabriel, 2026-12-05).
  // Sans forme courte distincte : la forme longue seule. Seul ajout de mise en forme de ce module : les deux pages le chargent déjà.
  function statusHTML(t, esc, key) {
    var l = t(key), s = t(key, true);
    return s && s !== l ? '<span class="l">' + esc(l) + '</span><span class="s" aria-hidden="true" title="' + esc(l) + '">' + esc(s) + '</span>' : esc(l);
  }

  // libellé de chaque portée (v_season_scope) : sélecteur « Portée » des Records de l'équipe et de la ligue
  var SCOPE_LBL = { all: 'rec.scope_all', founding: 'card.era.founding', original6: 'card.era.original6', expansion: 'card.era.expansion', deadpuck: 'card.era.deadpuck', modern: 'card.era.modern', franchise: 'rec.scope_franchise' };

  var api = { statusHTML: statusHTML, SCOPE_LBL: SCOPE_LBL, table: table, index: index, scopeOf: scopeOf, inScope: inScope, SKS: SKS, GKS: GKS, SK_FIX: SK_FIX, SK_CHOICE: SK_CHOICE, GK_FIX: GK_FIX, GK_CHOICE: GK_CHOICE,
    FR_FILTERS: FR_FILTERS, frFilters: frFilters, frOnly: frOnly, rowsFor: rowsFor, minFor: minFor, rank: rank, competition: competition, trackNote: trackNote, toiSince: toiSince, mainGrp: mainGrp,
    HL_SK: HL_SK, HL_GK: HL_GK, leaders: leaders, crossings: crossings, marks: marks, streak30: streak30, topN: topN, team: team };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTREC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Historique du classement (Résultats › Classement, Historique) et Records de la ligue (league_records.html), phase 4e.4 : calculs sans DOM.
   Maquette approuvée le 2026-12-03 : docs/maquettes/archives/4e4_ligue.* ; contrat : docs/maquettes/archives/4e4_ligue_gabarit.md (A, C, C bis).
   Entrée « classement » : la structure de la page Résultats (connect/live_data.js:assembleSeason = season/build_season_data.py) :
     league { size, teams }, teams [{ code, fr, en, c1, c2, logo }], standings { saison : [[équipe, rang, PTS, association, division, rang div.]] },
     base.standing { saison : [[équipe, V, D, DP]] }, ranks { saison : { équipe : rang de repêchage } }, base.lottery, draft.po
     { saison : [[ronde, association, rang, équipe A, équipe B, victoires A, victoires B]] }.
   Entrée « joueurs » (Records de la ligue seulement, assembleLeagueRecords = records/build_league_data.py) : snap (nhl_career_record),
   ret (retirement, toute la ligue), pl / sk / gk (joueurs actifs de la franchise et leurs saisons régulières), base.awards / allstar /
   cup_members / gk_career et hist_awards (mêmes structures que la Saison morte : honneurs par connect/honors_core.js, SV% de carrière), thr, scopes,
   lg_main (v_ref_player_main_team, migration 138 : équipe principale des joueurs historiques, { c: [nm, grp, team, ts] } ; facultative).
   Règles (ft-formules, « Historique du classement et Records de la ligue ») :
   - saison complète = autant d'équipes que la ligue de cette saison (league.teams actives cette saison, sinon league.size ; jamais 32
     en dur), chacune avec un rang et V + D + DP = franchise.games ; une saison incomplète est grisée et laissée hors des tris et des records ;
   - champion et finaliste = finale (ronde 4) de playoff_series, vainqueur à 4 victoires (season/draft_core.js:seriesWinner), jamais
     stanley_cup_result.finalist_team_id (vide) ; ronde atteinte 0 (non qualifiée) à 4, 5 = champion ;
   - ordre final des séries = season/draft_core.js:finalOrder (1re ronde du repêchage suivant, inversée : comme DraftRanks) ;
   - Joueurs : fusion par nom simplifié (connect/ft_names.js:hrNorm = public.hr_norm) de l'instantané réel (nhl_career_record), des fiches
     de retraite (prioritaires : elles remplacent la ligne de l'instantané ; une valeur vide sort le joueur du classement, jamais 0) et des
     joueurs actifs de la franchise (Σ de leurs saisons régulières en base) ; minimum de MJ en carrière pour SV% et MBC :
     record_threshold « league_career » (migration 107), 250 si la ligne manque ; rang de compétition 1, 2, 2, 4 (records_core.js:competition) ;
   - projection : rythme = Σ des 3 dernières saisons régulières jouées ÷ leur nombre ; saisons = ⌈écart ÷ rythme⌉ ; pas de projection
     (« — ») si le rythme est nul ou négatif ; cumuls seulement (ni SV%, ni MBC, ni suite C. 30W). */
(function (root) {
  'use strict';
  var RC = root.FTREC || (typeof require !== 'undefined' ? require('./records_core.js') : null);
  var DR = root.FTDRAFT || (typeof require !== 'undefined' ? require('../season/draft_core.js') : null);
  var NM = root.FTNAMES || (typeof require !== 'undefined' ? require('../connect/ft_names.js') : null);
  var SC = root.FTS || (typeof require !== 'undefined' ? require('../season/season_core.js') : null);   // retireKey, PICK_GROUP
  var HC = root.FTHON || (typeof require !== 'undefined' ? require('../connect/honors_core.js') : null);   // honneurs (règle des Retraites)
  var FSTAT = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);   // SV% de carrière (option hybride)
  var table = RC.table, competition = RC.competition;
  var PROJ_N = 3, MIN_GP_DEFAULT = 250;   // repli si record_threshold n'a pas la ligne league_career (migration 107 non exécutée)
  var DIVS = [['EAST', ['ATL', 'MET']], ['WEST', ['CEN', 'PAC']]];

  // =========================== Classement : saisons, complétude, séries ===========================
  // Phase 4e.5 (migration 109) : D.lg_hist = classement réel de la LNH d'avant la franchise (league_season_hist, une ligne par équipe et saison
  // terminée : connect/live_data.js:lgHist = season/build_season_data.py), D.cup_hist = finales de 1917-18 à 1925-26 (cup_final_hist).
  var RESN = { qualifier: 0.5, round1: 1, round2: 2, conf_final: 3, final: 4, champion: 5 }, LOCKOUT = 2004;
  function rowsOf(v) { if (!v) return []; if (Array.isArray(v)) return v; var c = v.c || []; return (v.r || []).map(function (x) { var o = {}; c.forEach(function (k, i) { o[k] = x[i]; }); return o; }); }
  function history(D) {
    D = D || {};
    var H = { D: D, size: (D.league && D.league.size) || ((D.league || {}).teams || []).length || 0, sizes: {}, seasons: [], by: {}, complete: {}, po: {}, teams: {}, fo: {},
      first: (D.franchise || {}).first || null, hist: {}, gpMax: {}, lins: {}, pending: [] };
    var LT = (D.league || {}).teams || [], games = (D.franchise || {}).games || null;
    var cd = {}; LT.forEach(function (x) { cd[x[0]] = { conf: x[1], div: x[2] }; });
    (D.teams || []).forEach(function (t) { H.teams[t.code] = Object.assign({}, t, cd[t.code] || {}); });
    // taille de la ligue : league.size (connect/live_data.js:assembleSeason), sinon ses équipes, sinon la plus grande saison saisie (jamais 32 en dur)
    if (!H.size) Object.keys(D.standings || {}).forEach(function (sk) { H.size = Math.max(H.size, (D.standings[sk] || []).filter(function (x) { return x && x[0]; }).length); });
    Object.keys(D.standings || {}).forEach(function (sk) {
      var s = +sk, wl = {}, dr = (D.ranks && D.ranks[sk]) || {}, by = {}, n = 0;
      (((D.base || {}).standing || {})[sk] || []).forEach(function (x) { if (x && x[0]) wl[x[0]] = x; });
      (D.standings[sk] || []).forEach(function (x) {
        if (!x || !x[0]) return;
        var w = wl[x[0]] || [], r = { team: x[0], lin: lineageOf(H, x[0]), hist: false, rank: x[1] == null ? null : x[1], pts: x[2] == null ? null : x[2], conf: x[3] || null, div: x[4] || null, divRank: x[5] == null ? null : x[5],
          w: w[1] == null ? null : w[1], l: w[2] == null ? null : w[2], t: null, otl: w[3] == null ? null : w[3], draftRank: dr[x[0]] == null ? null : dr[x[0]] };
        r.gp = r.w != null && r.l != null && r.otl != null ? r.w + r.l + r.otl : null;
        r.ptsPct = ptsPct(r.pts, r.gp);
        r.det = detOf(w);
        by[x[0]] = r; n++;
      });
      if (!n) return;
      H.by[s] = by; H.seasons.push(s);
      var rows = Object.keys(by).map(function (c) { return by[c]; });
      // taille de la ligue de cette saison : équipes de league.teams actives cette saison ([code, assoc., div., première, dernière saison],
      // bornes vides = toujours active) ; sinon la taille actuelle (gabarit C.5)
      var n0 = LT.filter(function (x) { return (x[3] == null || x[3] <= s) && (x[4] == null || x[4] >= s); }).length; H.sizes[s] = n0 || H.size;
      // saison complète : chaque équipe a un rang et V + D + DP = longueur de la saison (franchise.games ; sinon le même nombre pour toutes)
      H.complete[s] = rows.length === H.sizes[s] && rows.every(function (r) { return r.rank != null && r.gp > 0 && r.gp === (games || rows[0].gp); });
      H.gpMax[s] = games || Math.max.apply(null, rows.map(function (r) { return r.gp || 0; }));
      rows.forEach(function (r) { linSeen(H, r.lin, s, r.team, null); });
    });
    Object.keys((D.draft && D.draft.po) || {}).forEach(function (sk) {
      var P = { reach: {}, sw: {}, gw: {}, champ: null, fin: null, finE: null, finW: null, score: null };
      (D.draft.po[sk] || []).forEach(function (x) {
        var a = x[3], b = x[4], w = DR.seriesWinner(x);
        [[a, x[5]], [b, x[6]]].forEach(function (y) { if (!y[0]) return; P.reach[y[0]] = Math.max(P.reach[y[0]] || 0, x[0]); P.gw[y[0]] = (P.gw[y[0]] || 0) + (y[1] || 0); if (P.sw[y[0]] == null) P.sw[y[0]] = 0; });
        if (!w) return;
        P.sw[w]++;
        if (x[0] === 4) { P.champ = w; P.fin = w === a ? b : a; P.score = [Math.max(x[5], x[6]), Math.min(x[5], x[6])]; }
        if (x[0] === 3) { if (x[1] === 'EAST') P.finE = w; else P.finW = w; }
      });
      if (P.champ) P.reach[P.champ] = 5;
      H.po[+sk] = P;
    });
    realSeasons(H, D);
    H.seasons.sort(function (a, b) { return a - b; });
    return H;
  }
  // % PTS = PTS ÷ (2 × MJ), seule définition du fichier (= standing_pts_pct de v_team_league_compare, migration 85) ; vide sans PTS ou sans MJ
  // détails facultatifs du classement (db/159 ; base.standing : [équipe, V, D, DP, BP, BC, puis V, D, DP de domicile, étranger, division,
  // association, autre association, VR, puis V, D, DP en matchs pour assurer une place et n° du match de qualification (db/163), puis VR de cette fiche (db/164)]) :
  // { gf, ga, diff, rec: { home: [V, D, DP] | null, … }, rw, qp: [V, D, DP] | null, qps: [VR, VPR, D, DP] | null, qno } ou null si rien n'est saisi
  // (un tuple qui n'a que la qualification compte) ; qp : V = VR + VPR (inchangé depuis 163) ; qps : fiche séparée, null si VR n'est pas saisi (fiche d'avant 164)
  var DET_REC = ['home', 'away', 'div', 'conf', 'oconf'];
  function detOf(w) {
    if (!w || w.length <= 4) return null;
    var v = function (i) { return w[i] == null ? null : w[i]; }, rec = {};
    DET_REC.forEach(function (k, j) { var a = [v(6 + 3 * j), v(7 + 3 * j), v(8 + 3 * j)]; rec[k] = a[0] != null && a[1] != null && a[2] != null ? a : null; });
    var gf = v(4), ga = v(5);
    var qp = [v(22), v(23), v(24)], qrw = v(26);   // matchs pour assurer une place en séries (db/163) : indices 22 à 24 ; n° du match de qualification : 25 ; VR de la fiche (db/164) : 26
    var qok = qp[0] != null && qp[1] != null && qp[2] != null;
    return { gf: gf, ga: ga, diff: gf != null && ga != null ? gf - ga : null, rec: rec, rw: v(21), qp: qok ? qp : null, qps: qok && qrw != null ? [qrw, qp[0] - qrw, qp[1], qp[2]] : null, qno: v(25) };   // VR (db/161) : indice 21
  }
  function ptsPct(pts, gp) { return gp > 0 && pts != null ? pts / (2 * gp) : null; }
  // rang relatif d'une saison = rang ÷ taille de la ligue cette saison (moyenne de (rang ÷ taille) sur la période ; décision du 2026-12-03, 4e.5)
  function relRank(rank, size) { return rank / Math.max(1, size || 1); }
  // lignée d'un code du mode franchise : team.franchise_code (teams[].fc) ; une lignée « disparue » n'est pas une équipe active de la ligue
  function lineageOf(H, c) { var x = H.teams[c]; return (x && x.fc) || c; }
  function gone(H, l) { var x = H.teams[l]; return !(x && x.active); }
  function linSeen(H, l, s, c, name) {
    var L = H.lins[l] || (H.lins[l] = { l: l, first: s, last: s, eras: {} }); L.first = Math.min(L.first, s); L.last = Math.max(L.last, s);
    var e = L.eras[c] || (L.eras[c] = { code: c, name: name, a: s, b: s, n: 0 }); e.a = Math.min(e.a, s); e.b = Math.max(e.b, s); e.n++; if (name && !e.name) e.name = name;
  }
  // saisons réelles (league_season_hist, saisons < première saison de la franchise) : rang de compétition au % PTS (records_core.js:competition ;
  // placement : % PTS, puis V, puis nom), taille attendue = Σ des tailles de division de Hockey-Reference (Finish « 3rd of 8 ») ; une saison où il
  // manque une équipe (page de lignée introuvable) est incomplète : grisée, hors des tris et des records. Séries : result ; finales 1917-25 : cup_hist.
  function realSeasons(H, D) {
    var first = H.first, by = {};
    rowsOf(D.lg_hist).forEach(function (x) { if (first != null && x.season >= first) return; (by[x.season] || (by[x.season] = [])).push(x); });
    var cup = {}; (D.cup_hist || []).forEach(function (x) { cup[x[0]] = { nhlChamp: !!x[1], nhlFin: !!x[2], champ: x[3] || null, fin: x[4] || null, cancelled: !!x[5] }; });
    var last = null;
    Object.keys(by).forEach(function (sk) {
      var s = +sk, B = {}, divs = {};
      var rows = by[sk].map(function (x) {
        var r = { team: x.team, lin: x.lin || x.team, name: x.name || x.team, hist: true, gp: x.gp, w: x.w, l: x.l, t: x.t, otl: x.otl, conf: x.conf || null, div: x.div || null,
          divRank: x.div_rank == null ? null : x.div_rank, divSize: x.div_size == null ? null : x.div_size, res: x.result || null, draftRank: null };
        r.pts = x.pts != null ? x.pts : (r.w == null ? null : 2 * r.w + (r.t || 0) + (r.otl || 0));   // = colonne générée points (migration 109)
        r.ptsPct = ptsPct(r.pts, r.gp);
        if (r.divSize != null) divs[r.div || ''] = Math.max(divs[r.div || ''] || 0, r.divSize);
        return r;
      });
      rows.sort(function (a, b) { return (b.ptsPct == null ? -1 : b.ptsPct) - (a.ptsPct == null ? -1 : a.ptsPct) || (b.w || 0) - (a.w || 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
      competition(rows, function (r) { return r.ptsPct; });
      rows.forEach(function (r, i) { r.rank = r.ptsPct == null ? null : r.rk; r.pos = i; B[r.team] = r; linSeen(H, r.lin, s, r.team, r.name); });
      rows.forEach(function (r) { r.tie = r.rank != null && rows.some(function (y) { return y !== r && y.rank === r.rank; }); });
      var want = Object.keys(divs).reduce(function (t, k) { return t + divs[k]; }, 0);
      H.by[s] = B; H.hist[s] = 1; H.seasons.push(s); H.sizes[s] = Math.max(want, rows.length);
      // complète : taille attendue connue, chaque ligne a sa taille de division, autant de lignes que la taille attendue, chaque équipe a joué et a un rang
      H.complete[s] = want > 0 && rows.length === want && rows.every(function (r) { return r.divSize != null && r.gp > 0 && r.rank != null; });
      H.gpMax[s] = Math.max.apply(null, rows.map(function (r) { return r.gp || 0; }));
      var P = { reach: {}, sw: null, gw: null, champ: null, fin: null, score: null, hist: true, early: null };
      rows.forEach(function (r) { if (r.res && RESN[r.res]) P.reach[r.team] = RESN[r.res]; if (r.res === 'champion') P.champ = r.team; if (r.res === 'final') P.fin = r.team; });
      var E = cup[s]; if (E) P.early = { champ: E.nhlChamp ? null : E.champ, fin: E.nhlFin ? null : E.fin, cancelled: E.cancelled };
      H.po[s] = P;
      last = last == null ? s : Math.max(last, s);
    });
    // saisons réelles pas encore dans l'historique, de la dernière saison lue à la veille de la franchise, sans 2004-05 (lock-out) : pas terminées
    // (db/109, lg_hist_pending) ou importation à relancer ; la page ne distingue pas les deux (std.h.pending_note dit l'un ou l'autre)
    if (last != null && first != null) for (var y = last + 1; y < first; y++) if (y !== LOCKOUT) H.pending.push(y);
  }
  // ronde atteinte : 0 non qualifiée, 0,5 qualification (2019-20), 1 à 4, 5 = champion (libellés result.none, qualifier, round1, round2, conf_final, final, champion)
  function reach(H, s, c) { var P = H.po[s]; return P ? P.reach[c] || 0 : 0; }
  function resKey(x) { return x === 0.5 ? 'result.qualifier' : ['result.none', 'result.round1', 'result.round2', 'result.conf_final', 'result.final', 'result.champion'][x || 0]; }
  function finalOrder(H, s) { if (!(s in H.fo)) H.fo[s] = DR.finalOrder(H.D, s); return H.fo[s]; }
  // le type de rang s'applique-t-il à la saison ? Quatrième as et ordre final des séries : saisons du mode franchise seulement
  function applies(H, s, rt) { return !(H.hist[s] && (rt === 'wc' || rt === 'final')); }
  // position de chaque équipe selon le type de rang : { équipe : { row (0..taille − 1), n (rang affiché), kind, grp, wc, size (taille du bloc), tie } }
  //   league : rang général (saison réelle : placement par position, égalités au même rang) ; div : blocs ATL, MET, CEN, PAC (rang dans la division) ;
  //   saison réelle : divisions de l'époque (texte), rang de division officiel (Finish) ; sans division, un seul bloc ; wc : par association, 3 premiers de
  //   chaque division (divRank, puis rang général), puis les autres par rang général (wc = 1 ou 2 : quatrième as) ; final : ordre final des séries.
  //   null : le type ne s'applique pas à la saison (saison réelle et Quatrième as ou ordre final).
  function positions(H, s, rt) {
    if (!applies(H, s, rt)) return null;
    var by = H.by[s] || {}, rows = Object.keys(by).map(function (c) { return by[c]; }), out = {}, hist = !!H.hist[s];
    var byOverall = function (a, b) { return (a.rank == null ? 999 : a.rank) - (b.rank == null ? 999 : b.rank) || (a.pos || 0) - (b.pos || 0) || (a.team < b.team ? -1 : 1); };
    if (rt === 'div' && hist) {
      var order = []; rows.slice().sort(function (a, b) { return String(a.conf || '').localeCompare(String(b.conf || '')) || String(a.div || '').localeCompare(String(b.div || '')); }).forEach(function (r) { var d = r.div || ''; if (order.indexOf(d) < 0) order.push(d); });
      var h0 = 0; order.forEach(function (d) { var g = rows.filter(function (r) { return (r.div || '') === d; }).sort(function (a, b) { return (a.divRank || 99) - (b.divRank || 99) || byOverall(a, b); }); g.forEach(function (r, i) { out[r.team] = { row: h0 + i, n: r.divRank == null ? i + 1 : r.divRank, kind: 'hdiv', grp: d, size: g.length }; }); h0 += g.length; });
    } else if (rt === 'div') {
      var i0 = 0; DIVS.forEach(function (cf) { cf[1].forEach(function (dv) { var L = rows.filter(function (r) { return r.div === dv; }).sort(byOverall); L.forEach(function (r, i) { out[r.team] = { row: i0 + i, n: i + 1, kind: 'div', grp: dv, size: L.length }; }); i0 += L.length; }); });
    } else if (rt === 'wc') {
      var j0 = 0; DIVS.forEach(function (cf) {
        var conf = rows.filter(function (r) { return r.conf === cf[0]; }), k = j0, top = {}, nTop = 0;
        cf[1].forEach(function (dv) { conf.filter(function (r) { return r.div === dv; }).sort(function (a, b) { return (a.divRank || 99) - (b.divRank || 99) || byOverall(a, b); }).slice(0, 3).forEach(function (r, i) { top[r.team] = 1; nTop++; out[r.team] = { row: k++, n: i + 1, kind: 'div', grp: dv, size: conf.length }; }); });
        conf.filter(function (r) { return !top[r.team]; }).sort(byOverall).forEach(function (r, i) { out[r.team] = { row: k++, n: nTop + 1 + i, kind: i < 2 ? 'wc' : 'conf', wc: i < 2 ? i + 1 : 0, grp: cf[0], size: conf.length }; });
        j0 += conf.length;
      });
    } else if (rt === 'final') {
      var fo = finalOrder(H, s); if (fo) Object.keys(fo.pos).forEach(function (c) { if (by[c]) out[c] = { row: fo.pos[c] - 1, n: fo.pos[c], kind: 'n', size: rows.length }; });
    } else rows.forEach(function (r) { if (r.rank != null) out[r.team] = { row: hist ? r.pos : r.rank - 1, n: r.rank, kind: 'n', size: H.sizes[s] || rows.length, tie: !!r.tie }; });
    return out;
  }
  // rangées de la grille rang × saison : at[saison][rangée] = équipe ; pos[saison] = null si le type de rang ne s'applique pas
  function grid(H, seasons, rt) {
    var P = {}, at = {}; seasons.forEach(function (s) { P[s] = positions(H, s, rt); at[s] = []; if (P[s]) Object.keys(P[s]).forEach(function (c) { at[s][P[s][c].row] = c; }); });
    return { pos: P, at: at };
  }
  // en-tête d'une saison : 1er du classement, champion, finaliste (saison complète) ; early : finale de 1917-18 à 1925-26 (hors LNH, annulée)
  function head(H, s) {
    var P = H.po[s] || {}, E = P.early || null;
    if (!H.complete[s]) return { top: null, champ: null, fin: null, early: E };
    var by = H.by[s], top = null; Object.keys(by).forEach(function (c) { var r = by[c]; if (r.rank === 1 && (top == null || (r.pos || 0) < (by[top].pos || 0))) top = c; });
    return { top: top, champ: P.champ || null, fin: P.fin || null, early: E };
  }
  // disposition équipe × saison, une rangée par LIGNÉE (l'équipe et ses noms d'époque) : rang moyen et rang relatif (rang ÷ taille du bloc) sur les
  // saisons complètes de la période. Ordre : portée du mode franchise seulement → rang moyen (décision du 2026-12-03, phase 4e.4) ; avec des saisons
  // réelles → équipes actuelles puis lignées disparues, par année d'entrée (maquette 4e.5 approuvée). nameOf(lignée) : départage par nom.
  function teamRows(H, seasons, rt, pass, nameOf) {
    var P = {}, L = {}, anyHist = seasons.some(function (s) { return H.hist[s]; });
    seasons.forEach(function (s) { P[s] = positions(H, s, rt); Object.keys(H.by[s] || {}).forEach(function (c) { if (pass && !pass(s, c)) return; var l = H.by[s][c].lin; (L[l] || (L[l] = {}))[s] = c; }); });
    var nm = nameOf || function (l) { return l; };
    return Object.keys(L).map(function (l) {
      var n = 0, sum = 0, rel = 0, first = 9999; seasons.forEach(function (s) { var c = L[l][s]; if (!c) return; first = Math.min(first, s); var p = P[s] && P[s][c]; if (H.complete[s] && p) { n++; sum += p.n; rel += relRank(p.n, p.size); } });
      return { l: l, c: l, cells: L[l], mean: n ? sum / n : null, rel: n ? rel / n : null, first: first, gone: gone(H, l), pos: P };
    }).sort(anyHist ? function (a, b) { return (a.gone ? 1 : 0) - (b.gone ? 1 : 0) || a.first - b.first || String(nm(a.l)).localeCompare(String(nm(b.l))); }
      : function (a, b) { return (a.mean == null ? 999 : a.mean) - (b.mean == null ? 999 : b.mean) || (a.l < b.l ? -1 : 1); });
  }
  // nom d'une lignée disparue : son nom d'époque porté le plus longtemps (OTS → Ottawa Senators) ; une lignée de la table team : son nom traduit (côté page)
  function linEraName(H, l) { var L = H.lins[l]; if (!L) return l; var e = Object.keys(L.eras).map(function (k) { return L.eras[k]; }).filter(function (x) { return x.name; }).sort(function (a, b) { return b.n - a.n || b.b - a.b; })[0]; return e ? e.name : l; }

  // =========================== Records de la ligue › Équipes ===========================
  // saisons complètes de la portée (v_season_scope : [portée, première, dernière, origine]) ; portée d'origine « franchise » : saisons du mode franchise
  function scopeSeasons(H, sc) {
    return H.seasons.filter(function (s) { return H.complete[s] && (!sc || (sc[3] === 'franchise' ? !H.hist[s] : ((sc[1] == null || s >= sc[1]) && (sc[2] == null || s <= sc[2])))); });
  }
  // records de saison : une saison d'équipe compte si l'équipe a joué au moins la moitié des matchs de la saison de la ligue (le plus grand MJ de la
  // saison, car le nombre de matchs prévus n'est pas stocké ; seul 2019-20 diffère, sans effet ; décision de Gabriel du 2026-12-03 : MWN 1917-18, forfait après 6 matchs, n'est pas la pire saison de l'histoire)
  function minGp(H, s) { return (H.gpMax[s] || 0) / 2; }
  // champions réels de la Coupe Stanley par lignée, de 1915-16 à 2025-26 (Hockey-Reference, relu le 2026-12-07 ; saison = année de début ; 1915-16 : Canadiens dans la NHA, comptée par la LNH dans les
  // 24 coupes de Montréal ; 1918-19 annulée, 2004-05 lock-out, 1916-17 et 1924-25 gagnées hors LNH : absentes). Sert aux saisons que
  // l'historique chargé (D.lg_hist) n'a pas : avant 1917-18 et à partir de la 1re saison de la franchise (décision de Gabriel, 2026-12-07).
  var REAL_CUPS = (function (o) { var m = {}; Object.keys(o).forEach(function (l) { o[l].split(' ').forEach(function (y) { m[+y] = l; }); }); return m; })({
    MTL: '1915 1923 1929 1930 1943 1945 1952 1955 1956 1957 1958 1959 1964 1965 1967 1968 1970 1972 1975 1976 1977 1978 1985 1992',
    TOR: '1917 1921 1931 1941 1944 1946 1947 1948 1950 1961 1962 1963 1966', DET: '1935 1936 1942 1949 1951 1953 1954 1996 1997 2001 2007',
    BOS: '1928 1938 1940 1969 1971 2010', CHI: '1933 1937 1960 2009 2012 2014', NYR: '1927 1932 1939 1993', OTS: '1919 1920 1922 1926', MMR: '1925 1934',
    PHI: '1973 1974', NYI: '1979 1980 1981 1982', EDM: '1983 1984 1986 1987 1989', CGY: '1988', PIT: '1990 1991 2008 2015 2016', NJD: '1994 1999 2002',
    COL: '1995 2000 2021', DAL: '1998', TBL: '2003 2019 2020', CAR: '2005 2025', ANA: '2006', LAK: '2011 2013', WSH: '2017', STL: '2018', VGK: '2022', FLA: '2023 2024'
  });
  // coupes réelles par lignée, toutes saisons : le champion de l'historique chargé quand il l'a, sinon REAL_CUPS (jamais les deux pour une même saison)
  function realCups(H) {
    var n = {}, done = {};
    H.seasons.forEach(function (s) { var c = H.hist[s] && H.po[s] && H.po[s].champ, r = c && H.by[s][c]; if (r) { done[s] = 1; n[r.lin || c] = (n[r.lin || c] || 0) + 1; } });
    Object.keys(REAL_CUPS).forEach(function (s) { if (!done[s]) n[REAL_CUPS[s]] = (n[REAL_CUPS[s]] || 0) + 1; });
    return n;
  }
  // coupes d'avant la LNH (1915-16) : dans la période quand elle commence à la 1re saison réelle chargée
  function preNhlCups(H, seasons) {
    var h0 = Math.min.apply(null, H.seasons.filter(function (s) { return H.hist[s]; }));
    return seasons.indexOf(h0) < 0 ? [] : Object.keys(REAL_CUPS).filter(function (s) { return +s < h0; }).map(function (s) { return REAL_CUPS[s]; });
  }
  function teamStats(H, seasons) {
    var TS = [], TT = {}, anyFr = seasons.some(function (s) { return !H.hist[s]; });
    seasons.forEach(function (s) {
      var P = H.po[s];
      Object.keys(H.by[s]).forEach(function (c) {
        var r = H.by[s][c], l = r.lin || c, p = positionsCache(H, s)[c];
        if (r.gp != null && r.gp >= minGp(H, s)) TS.push({ s: s, c: c, l: l, pts: r.pts, pct: r.ptsPct, w: r.w, hist: !!r.hist });
        var o = TT[l] || (TT[l] = { c: l, l: l, n: 0, rk: 0, rel: 0, sw: anyFr ? 0 : null, app: 0, cups: 0, cupsH: 0, cupsF: 0, fin: 0, last: null });
        o.n++; o.rk += r.rank; o.rel += relRank(r.rank, (p && p.size) || H.sizes[s]);
        if (P && P.reach[c]) { o.app++; if (!r.hist && o.sw != null) o.sw += (P.sw && P.sw[c]) || 0; }
        if (P && P.champ === c) { o.cups++; if (r.hist) o.cupsH++; else o.cupsF++; o.fin++; o.last = s; } else if (P && P.fin === c) o.fin++;
      });
    });
    preNhlCups(H, seasons).forEach(function (l) { var o = TT[l]; if (o) { o.cups++; o.cupsH++; o.fin++; } });   // dernière coupe : jamais une saison absente du classement
    var RC = realCups(H);
    var TL = Object.keys(TT).map(function (l) { var o = TT[l]; o.mean = o.rk / o.n; o.relv = o.rel / o.n; o.gone = gone(H, l); o.real = RC[l] || 0; return o; });
    return { ts: TS, tl: TL, anyHist: seasons.some(function (s) { return H.hist[s]; }), anyFr: anyFr };
  }
  function positionsCache(H, s) { var C = H.pc || (H.pc = {}); return C[s] || (C[s] = positions(H, s, 'league') || {}); }
  // tailles de la ligue sur la période (note du rang relatif) : [plus petite, plus grande]
  function sizeRange(H, seasons) { var L = seasons.map(function (s) { return H.sizes[s]; }).filter(function (x) { return x; }); return L.length ? [Math.min.apply(null, L), Math.max.apply(null, L)] : [null, null]; }
  // 5 premiers rangs (égalités au 5e gardées, 7 lignes au plus, puis « + N à égalité ») ; dir 1 : plus grand d'abord
  function topK(items, f, dir) {
    var L = items.filter(function (x) { return f(x) != null; }).sort(function (a, b) { return dir * (f(b) - f(a)) || (a.s || 0) - (b.s || 0) || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0); }), out = [], rk = 0, extra = 0;
    for (var i = 0; i < L.length; i++) { if (i === 0 || f(L[i]) !== f(L[i - 1])) rk = i + 1; if (rk > 5) break; if (out.length >= 7) { extra++; continue; } out.push({ x: L[i], rk: rk }); }
    return { rows: out, extra: extra };
  }
  function cupTable(tl) {
    var withF = tl.filter(function (o) { return o.fin; }).sort(function (a, b) { return b.cups - a.cups || b.fin - a.fin || (b.last || 0) - (a.last || 0) || (a.c < b.c ? -1 : 1); });
    var noF = tl.filter(function (o) { return !o.fin; }).map(function (o) { return o.c; }).sort();
    return { withF: withF, noF: noF, maxF: Math.max.apply(null, withF.map(function (o) { return o.fin; }).concat([1])) };
  }
  // champions par saison, la plus récente d'abord ; saison réelle : champion ou finaliste hors LNH (early), finale annulée (1918-19) ;
  // lock-out (2004-05) inséré quand la période l'enjambe
  function champions(H, seasons) {
    var L = seasons.slice(); if (seasons.length && seasons[0] < LOCKOUT && seasons[seasons.length - 1] > LOCKOUT) L.push(LOCKOUT);
    return L.sort(function (a, b) { return b - a; }).map(function (s) {
      if (s === LOCKOUT && !H.by[s]) return { s: s, lockout: true };
      var P = H.po[s] || {}, E = P.early || null;
      if (!P.champ && !(E && (E.champ || E.cancelled))) return null;
      return { s: s, champ: P.champ || null, fin: P.fin || null, score: P.score || null, hist: !!H.hist[s], early: E };
    }).filter(Boolean);
  }

  // =========================== Records de la ligue › Joueurs ===========================
  // points d'un patineur : buts + passes, une valeur vide compte 0 (ft-formules « P » ; décision de Gabriel du 2026-12-08) ; vide seulement sans buts ni passes
  function skPts(g, a) { return g == null && a == null ? null : (g || 0) + (a || 0); }
  var CAT_SK = ['gp', 'g', 'a', 'pts', 'pm', 'seasons_gpg050', 'seasons_apg075', 'seasons_ppg100', 'seasons_g20', 'seasons_g30', 'seasons_g50', 'seasons_p50', 'seasons_p75', 'seasons_p100'];
  var CAT_GK = ['gp', 'w', 'so', 'sv_pct', 'gaa', 'seasons_w20', 'seasons_w30', 'streak_w30', 'seasons_w40', 'seasons_winning'];
  // colonnes de la fiche de retraite par catégorie ; colonnes des saisons des joueurs actifs (v_skater_season(_rates), v_goalie_season)
  var RET_F = { gp: 'gp', g: 'g', a: 'a', pm: 'pm', w: 'w', so: 'so', sv_pct: 'sv', gaa: 'gaa', seasons_gpg050: 'ms_g05', seasons_apg075: 'ms_a075', seasons_ppg100: 'ms_p1', seasons_g20: 'ms_20g', seasons_g30: 'ms_30g',
    seasons_g50: 'ms_50g', seasons_p50: 'ms_50p', seasons_p75: 'ms_75p', seasons_p100: 'ms_100p', seasons_w20: 'ms_20w', seasons_w30: 'ms_30w', streak_w30: 'ms_c30w', seasons_w40: 'ms_40w', seasons_winning: 'ms_wins' };
  var SK_F = { gp: 'gp', g: 'g', a: 'a', pm: 'pm', seasons_gpg050: 'ms_g05', seasons_apg075: 'ms_a075', seasons_ppg100: 'ms_p1', seasons_g20: 'ms_20g', seasons_g30: 'ms_30g', seasons_g50: 'ms_50g', seasons_p50: 'ms_50p', seasons_p75: 'ms_75p', seasons_p100: 'ms_100p' };
  var GK_F = { gp: 'gp', w: 'w', so: 'so', seasons_w20: 'ms_20w', seasons_w30: 'ms_30w', seasons_w40: 'ms_40w', seasons_winning: 'ms_wins' };
  var RATIO = { sv_pct: 1, gaa: 1 }, LOW = { gaa: 1 }, NOPROJ = { sv_pct: 1, gaa: 1, streak_w30: 1 };
  var SIGNED = { pm: 1 };   // 0 classé seulement pour le +/- (valeur signée) ; ailleurs, 0 = rien à classer (décision de Gabriel, 2026-12-11)
  function grpOfPos(p) { return p === 'G' || p === 'D' ? p : SC.PICK_GROUP[p] || 'F'; }   // groupe de poste : season_core.js:PICK_GROUP (C, LW, RW → F ; LD, RD → D)
  function norm(s) { return NM.hrNorm(NM.cleanName(s)); }
  // SV% de carrière d'un retraité : calculé si les saisons en base couvrent la carrière (Σ MJ ≥ retirement.gp), sinon la valeur saisie
  // (connect/ft_stats.js:careerSvPct, comme la fiche de retraite : season/screens_cfg.js:retireSv). MBC : toujours la valeur saisie.
  function retSv(P, r) { var c = P.gkc[SC.retireKey(r.pos, r.name)]; return FSTAT.careerSvPct(c ? [{ gp: c[0], saves: c[1], shots_against: c[2] }] : [], r.gp, r.sv).value; }
  function players(L) {
    L = L || {};
    var thr = (L.thr || {}).league_career, minGp = thr && thr[2] != null ? thr[2] : MIN_GP_DEFAULT;   // [season, playoffs, career_season, …] (REC_THR)
    var P = { snap: table(L.snap), ret: table(L.ret), act: {}, minGp: minGp, home: (L.franchise || {}).code || null, gkc: (L.base || {}).gk_career || {}, main: {} };
    // équipe principale des joueurs historiques (vue v_ref_player_main_team, migration 138 : seule définition de la règle) : groupe|nom simplifié
    // → { team : code d'équipe d'époque, ts : saison du logo } ; absente (migration non exécutée) → index vide, replis inchangés
    table(L.lg_main).forEach(function (r) { if (r.team) P.main[r.grp + '|' + r.nm] = { team: r.team, ts: r.ts == null ? null : r.ts }; });
    table(L.pl).forEach(function (p) { P.act[p.id] = { pid: p.id, name: p.name, grp: p.grp === 'G' ? 'G' : p.grp === 'D' ? 'D' : 'F', gk: false, rows: [] }; });
    table(L.sk).forEach(function (r) { var p = P.act[r.pid]; if (p) p.rows.push(r); });
    table(L.gk).forEach(function (r) { var p = P.act[r.pid]; if (p) { p.rows.push(r); p.gk = true; p.grp = 'G'; } });
    Object.keys(P.act).forEach(function (id) { var p = P.act[id]; if (!p.rows.length) delete P.act[id]; else p.rows.sort(function (a, b) { return a.season - b.season; }); });
    return P;
  }
  function seasonStat(r, cat, gk) {
    if (cat === 'pts') return gk ? null : skPts(r.g, r.a);
    var f = gk ? GK_F[cat] : SK_F[cat]; if (!f) return null; var v = r[f]; return typeof v === 'boolean' ? (v ? 1 : 0) : v == null ? null : +v;
  }
  // carrière d'un joueur actif : Σ des saisons régulières en base ; SV% = Σ arrêts ÷ Σ tirs, MBC = Σ (BC × 60) ÷ Σ minutes, avec le minimum de MJ
  function activeValue(P, p, cat) {
    var rows = p.rows;
    if (cat === 'sv_pct' || cat === 'gaa') {
      if (!p.gk) return null; var n = 0, d = 0, gp = 0, sv = cat === 'sv_pct';
      rows.forEach(function (r) { var dd = sv ? r.svd : r.gad; if (dd) { n += sv ? r.svn : r.gan; d += dd; gp += (sv ? r.svgp : r.gagp) || 0; } });
      return gp >= P.minGp && d ? n / d : null;
    }
    if (cat === 'streak_w30') return p.gk ? RC.streak30(rows.filter(function (r) { return r.ms_30w; }).map(function (r) { return r.season; })) : null;
    var tot = 0, any = false; rows.forEach(function (r) { var v = seasonStat(r, cat, p.gk); if (v != null) { tot += v; any = true; } }); return any ? tot : null;
  }
  function pace(p, cat) {
    var rows = p.rows.filter(function (r) { return r.gp > 0; }).slice().sort(function (a, b) { return b.season - a.season; }).slice(0, PROJ_N); if (!rows.length) return null;
    var s = 0, n = 0; rows.forEach(function (r) { var v = seasonStat(r, cat, p.gk); if (v != null) { s += v; n++; } }); return n ? s / n : null;   // saison sans la statistique (+/- non suivi) : hors du numérateur et du dénominateur
  }
  // équipe principale d'un joueur historique (v_ref_player_main_team, migration 138) : { team, ts } par groupe et nom simplifié, sinon null
  function mainTeam(P, grp, name) { return (P.main && P.main[grp + '|' + norm(name)]) || null; }
  // classement fusionné d'un groupe (F, D, G) et d'une catégorie ; priorité : fiche de retraite > joueur actif > instantané réel
  function merged(P, grp, cat) {
    var by = {};
    P.snap.forEach(function (r) {
      if (r.grp !== grp || r.cat !== cat || r.value == null || (+r.value === 0 && !SIGNED[cat])) return;
      var m = mainTeam(P, r.grp, r.name);   // équipe principale (138) et saison de son logo ; sans elle : « — » comme avant
      by[norm(r.name)] = { name: r.name, v: +r.value, st: r.status === 'Active' ? 'active' : 'retired', snap: r.status === 'Active', team: m ? m.team : null, ts: m ? m.ts : null, pid: r.pid || null, src: 'snap' };
    });
    P.ret.forEach(function (r) {
      if (grpOfPos(r.pos) !== grp) return;
      var k = norm(r.name), f = RET_F[cat], v = cat === 'pts' ? (grp === 'G' ? null : skPts(r.g, r.a)) : cat === 'sv_pct' ? retSv(P, r) : f ? r[f] : null;
      if (RATIO[cat] && !(r.gp >= P.minGp)) v = null;
      delete by[k]; if (v == null || (+v === 0 && !SIGNED[cat])) return;   // la fiche remplace la ligne de l'instantané ; une valeur non saisie sort du classement, jamais 0
      by[k] = { name: r.name, v: +v, st: 'retired', team: r.team || null, pid: r.pid || null, src: 'ret' };
    });
    Object.keys(P.act).forEach(function (id) {
      var p = P.act[id]; if (p.grp !== grp) return;
      var v = activeValue(P, p, cat), k = norm(p.name); if (by[k] && by[k].src === 'ret') return;
      if (v == null || (v === 0 && !SIGNED[cat])) return;   // aucune saison de 20 buts… : pas classé (jamais de 0 classé, sauf le +/-)
      by[k] = { name: p.name, v: v, st: 'active', team: P.home, pid: p.pid, src: 'act', act: p };
    });
    var list = Object.keys(by).map(function (k) { return by[k]; });
    list.sort(function (a, b) { return (LOW[cat] ? a.v - b.v : b.v - a.v) || a.name.localeCompare(b.name); });
    return competition(list, function (x) { return x.v; });
  }
  // =========================== Records de la ligue › Temple de la renommée ===========================
  // intronisés de la franchise : fiches de retraite avec une année d'intronisation (joueurs seulement, décision de Gabriel du 2026-12-03)
  var TROPHIES = ['stanley_cup', 'hart', 'art_ross', 'ted_lindsay', 'rocket_richard', 'norris', 'vezina', 'jennings', 'calder', 'conn_smythe', 'selke', 'lady_byng', 'masterton'];
  // total des trophées (Temple et classement « Trophées » des Joueurs) : Σ des 13 trophées, Coupe, Calder et Masterton compris, étoiles exclues ; f(code de TROPHIES) → nombre
  function trophyTotal(f) { return TROPHIES.reduce(function (s, c) { return s + (f(c) || 0); }, 0); }
  function hof(L) {
    var tool = HC.toolHonors(L || {});
    return table(L && L.ret).filter(function (r) { return r.hof != null; }).map(function (r) {
      var o = HC.honorsOf(L, tool, r.pos, r.name, r.rid), h = {}, g = grpOfPos(r.pos), tr = 0;   // règle des Retraites (connect/honors_core.js) ; '' (poste exclu) = 0
      Object.keys(o).forEach(function (c) { if (o[c]) h[c === 'cup' ? 'stanley_cup' : c] = o[c]; });
      tr = trophyTotal(function (c) { return h[c]; });
      return Object.assign({}, r, { grp: g, pts: g === 'G' ? null : skPts(r.g, r.a), hon: h, tr: tr, allstar: h.allstar || 0 });
    });
  }
  // 139 (Gabriel, 2026-12-12) : une personne intronisée dans le jeu (fiche de retraite avec année) n'a pas en plus son intronisation réelle,
  // même modifiée à la main (même player_id ; comme v_player_awards)
  function hofPre(L) {
    var inGame = {}; table(L && L.ret).forEach(function (r) { if (r.hof != null && r.pid != null) inGame[r.pid] = 1; });
    return ((L && L.hof_pre) || []).filter(function (x) { return x[2] == null || !inGame[x[2]]; }).map(function (x) { return { year: x[0], name: x[1], pid: x[2] == null ? null : x[2] }; });
  }

  // =========================== Records de la ligue › Joueurs : postes, familles, honneurs (refonte approuvée le 2026-12-11) ===========================
  // Maquette docs/maquettes/records_ligue_joueurs.html, variante A (générateur records_ligue_joueurs_gen.js). Poste S = patineurs (F + D fusionnés).
  // Familles de records par poste (menu « Records à afficher », deux groupes : statistiques, puis honneurs « h_<code> ») ; Calder et Masterton :
  // pas de classement (un seul gagné au plus), mais comptés dans le total des trophées (h_total, comme le Temple : TROPHIES).
  var POSTS = ['S', 'F', 'D', 'G'], TOP = 10, SHOW_OUT = 3;
  var FAM = {
    S: [['base', ['gp', 'g', 'a', 'pts', 'pm']], ['per_gp', ['seasons_gpg050', 'seasons_apg075', 'seasons_ppg100']], ['goals_ms', ['seasons_g20', 'seasons_g30', 'seasons_g50']], ['pts_ms', ['seasons_p50', 'seasons_p75', 'seasons_p100']],
      ['hon_major', ['h_total', 'h_cup', 'h_hart', 'h_conn_smythe', 'h_ted_lindsay', 'h_allstar']], ['hon_pos', ['h_art_ross', 'h_rocket_richard', 'h_norris', 'h_selke', 'h_lady_byng']]],
    F: [['base', ['gp', 'g', 'a', 'pts', 'pm']], ['per_gp', ['seasons_gpg050', 'seasons_apg075', 'seasons_ppg100']], ['goals_ms', ['seasons_g20', 'seasons_g30', 'seasons_g50']], ['pts_ms', ['seasons_p50', 'seasons_p75', 'seasons_p100']],
      ['hon_major', ['h_total', 'h_cup', 'h_hart', 'h_conn_smythe', 'h_ted_lindsay', 'h_allstar']], ['hon_pos', ['h_art_ross', 'h_rocket_richard', 'h_selke', 'h_lady_byng']]],
    D: [['base', ['gp', 'g', 'a', 'pts', 'pm']], ['per_gp', ['seasons_gpg050', 'seasons_apg075', 'seasons_ppg100']], ['goals_ms', ['seasons_g20', 'seasons_g30']], ['pts_ms', ['seasons_p50', 'seasons_p75', 'seasons_p100']],
      ['hon_major', ['h_total', 'h_cup', 'h_norris', 'h_allstar']], ['hon_pos', ['h_hart', 'h_art_ross', 'h_ted_lindsay', 'h_conn_smythe', 'h_lady_byng']]],
    G: [['base', ['gp', 'w', 'so', 'sv_pct', 'gaa']], ['gk_ms', ['seasons_w20', 'seasons_w30', 'streak_w30', 'seasons_w40', 'seasons_winning']],
      ['hon_major', ['h_total', 'h_cup', 'h_vezina', 'h_jennings', 'h_allstar']], ['hon_pos', ['h_hart', 'h_conn_smythe', 'h_ted_lindsay']]]
  };
  function isHon(cat) { return String(cat).indexOf('h_') === 0; }
  function grpsOf(pos) { return pos === 'S' ? ['F', 'D'] : [pos]; }
  function famCats(pos, fam) { var f = (FAM[pos] || []).filter(function (x) { return x[0] === fam; })[0]; return f ? f[1] : []; }
  // Patineurs (S) : un même joueur listé en F et en D est réuni (décision de Gabriel, 2026-12-11) : même player_id → toujours ; sinon même nom
  // simplifié (norm : sans accents, casse ni ponctuation) en F et en D, sauf deux player_id différents et sauf les homonymes connus F et D
  // (NO_UNITE ; Sebastian Aho, CAR et NYI : exception de Gabriel, 2026-12-11). Une seule implémentation, pour les honneurs et les statistiques.
  var NO_UNITE = { sebastianaho: 1 };   // noms simplifiés (norm) de deux joueurs différents, un F et un D : jamais réunis par le nom
  // items : [{ grp, name, pid }] → groupes d'indices (union par player_id, puis par nom entre F et D)
  function uniteFD(items) {
    var up = items.map(function (_, i) { return i; }), find = function (i) { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    var join = function (a, b) { a = find(a); b = find(b); if (a !== b) up[b] = a; };
    var byPid = {}, byName = {};
    items.forEach(function (x, i) { if (x.pid != null) { if (byPid[x.pid] != null) join(byPid[x.pid], i); else byPid[x.pid] = i; } });
    items.forEach(function (x, i) { var k = norm(x.name); (byName[k] = byName[k] || []).push(i); });
    Object.keys(byName).forEach(function (k) {
      if (NO_UNITE[k]) return;
      var L = byName[k]; L.forEach(function (i) { L.forEach(function (j) {
        if (j <= i || items[i].grp === items[j].grp) return;
        var a = items[find(i)], b = items[find(j)];
        if (a.pid != null && b.pid != null && a.pid !== b.pid) return;   // deux joueurs reliés différents : jamais réunis
        join(i, j);
      }); });
    });
    var g = {}; items.forEach(function (_, i) { var r = find(i); (g[r] = g[r] || []).push(i); });
    return Object.keys(g).map(function (r) { return g[r]; });
  }
  // représentant d'un groupe réuni : ton joueur actif d'abord, sinon la plus grande valeur (son poste est le poste affiché)
  function headOf(L, val) { return L.slice().sort(function (a, b) { return (b.src === 'act') - (a.src === 'act') || val(b) - val(a); })[0]; }
  // classement statistique d'un poste : un groupe (merged) ; S = F et D, un joueur des deux listes réuni (valeur de son représentant :
  // chaque liste donne déjà toute la carrière, jamais de somme), rang de compétition recalculé
  function statList(P, pos, cat) {
    if (pos !== 'S') return merged(P, pos, cat);
    var F = merged(P, 'F', cat).map(function (x) { return Object.assign({ grp: 'F' }, x); }), D = merged(P, 'D', cat).map(function (x) { return Object.assign({ grp: 'D' }, x); }), all = F.concat(D);
    var L = uniteFD(all).map(function (ix) { return Object.assign({}, headOf(ix.map(function (i) { return all[i]; }), function (x) { return LOW[cat] ? -x.v : x.v; })); });
    L.sort(function (a, b) { return (LOW[cat] ? a.v - b.v : b.v - a.v) || a.name.localeCompare(b.name); });
    return competition(L, function (x) { return x.v; });
  }
  // identités de joueurs et leurs honneurs, de toute la ligue : { name, grp, pid, team, st, fr, n: { code : fois } }
  //   avec L.lg_hon (vue v_league_player_honors, migration 134 : Hockey-Reference d'abord, compteur de l'Excel en repli, plus les saisons de la
  //   franchise) : une identité par « ident » ; position_group vide → non classée ;
  //   sans la vue (SQLite, base simulée, migration non exécutée) : une identité par clé « X - Nom », compteur de l'Excel (hist_awards) + saisons
  //   de l'outil (connect/honors_core.js:toolHonors). Même résultat sur la base de Montréal (docs/SCHEMA.md, v_league_player_honors).
  function honorIdents(L) {
    L = L || {}; var by = {}, out = [];
    if (L.lg_hon) {
      table(L.lg_hon).forEach(function (r) {
        var o = by[r.ident]; if (!o) { o = by[r.ident] = { name: r.name, grp: r.grp || '', pid: r.pid == null ? null : r.pid, team: null, last: null, st: r.st || null, fr: 0, n: {} }; out.push(o); }
        o.n[r.code] = (o.n[r.code] || 0) + (r.times || 0); o.fr += r.fr || 0;
        if (r.team && (o.last == null || (r.last != null && r.last > o.last))) { o.team = r.team; o.last = r.last; }
      });
      return out;
    }
    var TOOL = HC.toolHonors(L), HIST = L.hist_awards || {}, B = L.base || {}, lastTeam = {};
    [B.awards || {}, B.allstar || {}].forEach(function (src) { Object.keys(src).sort().forEach(function (y) { src[y].forEach(function (x) { if (x[3]) lastTeam[x[2]] = x[3]; }); }); });
    HC.HON.forEach(function (h) {
      var c = h[0];
      [[HIST[c] || {}, 0], [TOOL[c] || {}, 1]].forEach(function (S) {
        Object.keys(S[0]).forEach(function (key) {
          if (key.slice(1, 4) !== ' - ' || !S[0][key]) return;
          var o = by[key]; if (!o) { o = by[key] = { name: key.slice(4), grp: key.charAt(0), pid: null, team: lastTeam[key] || null, st: null, fr: 0, n: {} }; out.push(o); }
          o.n[c] = (o.n[c] || 0) + S[0][key]; if (S[1]) o.fr += S[0][key];
        });
      });
    });
    return out;
  }
  // nombre de fois d'un honneur pour une identité, restrictions de poste de connect/honors_core.js (HON, seule liste) ; 'total' = Σ des trophées
  // du Temple (TROPHIES : Coupe, Calder et Masterton compris, étoiles exclues)
  var HON_OK = {}; HC.HON.forEach(function (h) { HON_OK[h[0]] = h[2]; });
  function honTimes(o, code) {
    if (code === 'total') return trophyTotal(function (c) { return honTimes(o, c === 'stanley_cup' ? 'cup' : c); });
    var ok = HON_OK[code]; if (ok && ok.indexOf(o.grp) < 0) return 0;
    return o.n[code] || 0;
  }
  // index des honneurs (calculé une fois par jeu de données) : identités + statut et équipe de chacune
  //   joueur actif de ta franchise (P.act, par player_id, sinon par groupe et nom simplifié) → actif, ton équipe ;
  //   sinon statut de v_player_status (identité reliée, colonne st de lg_hon) ; sinon fiche de retraite → retraité ; sinon actif si l'instantané
  //   nhl_career_record le dit actif ou s'il a un honneur des saisons de la franchise ; sinon retraité. Équipe : joueur historique (ni joueur actif,
  //   ni fiche de retraite, aucun honneur des saisons de la franchise) : son équipe principale (v_ref_player_main_team, migration 138, recommandation 2
  //   du 2026-12-12 : Gretzky = EDM partout) ; sinon, ou sans elle, celle de la ligne d'honneur la plus récente, sinon celle de la fiche de retraite.
  function honorIndex(L, P) {
    var actBy = {}, retBy = {}, retPid = {}, snapAct = {};
    Object.keys(P.act).forEach(function (id) { var p = P.act[id]; actBy[p.grp + '|' + norm(p.name)] = p; });
    P.ret.forEach(function (r) { retBy[grpOfPos(r.pos) + '|' + norm(r.name)] = r; if (r.pid != null) retPid[r.pid] = r; });
    P.snap.forEach(function (r) { if (r.status === 'Active') snapAct[r.grp + '|' + norm(r.name)] = 1; });
    return honorIdents(L).filter(function (o) { return o.grp === 'F' || o.grp === 'D' || o.grp === 'G'; }).map(function (o) {
      var id = o.grp + '|' + norm(o.name), a = o.pid != null ? P.act[o.pid] || null : actBy[id] || null, r = (o.pid != null && retPid[o.pid]) || retBy[id] || null;
      var st = a ? 'active' : o.st ? (o.st === 'active' ? 'active' : 'retired') : r ? 'retired' : snapAct[id] || o.fr > 0 ? 'active' : 'retired';
      var m = !a && !r && !(o.fr > 0) ? mainTeam(P, o.grp, o.name) : null;   // joueur historique : équipe principale (138), repli sur l'équipe de l'honneur
      // ts : saison du logo d'époque (équipe principale : saison médiane de son passage ; sinon saison de la ligne d'honneur qui donne l'équipe, 2026-12-12) ;
      // équipe du mode franchise ou de la fiche de retraite : null
      return { o: o, name: o.name, grp: o.grp, st: st, team: a ? P.home : m ? m.team : (o.team || (r && r.team) || null), ts: m ? m.ts : !a && o.team && o.last != null ? o.last : null, pid: a ? a.pid : (o.pid != null ? o.pid : (r && r.pid) || null), src: a ? 'act' : r ? 'ret' : 'hist', act: a };
    });
  }
  // classement d'un honneur pour un poste : nombre de fois > 0, du plus grand au plus petit, rang de compétition (1, 2, 2, 4)
  // S : identités F et D d'un même joueur réunies (uniteFD) : nombres additionnés (chaque identité compte ses propres honneurs, restrictions de
  // poste comprises : Norris de la partie D seulement), représentant = ton joueur actif, sinon la partie au plus grand nombre
  function honorList(IX, pos, code) {
    var g = grpsOf(pos), L = [], It = IX.filter(function (x) { return g.indexOf(x.grp) >= 0; });
    var groups = pos === 'S' ? uniteFD(It) : It.map(function (_, i) { return [i]; });
    groups.forEach(function (ix) {
      var M = ix.map(function (i) { return It[i]; }), v = M.reduce(function (s, x) { return s + honTimes(x.o, code); }, 0); if (!(v > 0)) return;
      var x = headOf(M, function (y) { return honTimes(y.o, code); });
      L.push({ name: x.name, v: v, st: M.some(function (y) { return y.st === 'active'; }) ? 'active' : x.st, team: x.team, ts: x.ts, pid: x.pid, src: x.src, act: x.act, grp: x.grp });
    });
    L.sort(function (a, b) { return b.v - a.v || a.name.localeCompare(b.name); });
    return competition(L, function (x) { return x.v; });
  }
  // tableau compact d'une catégorie et d'un poste : top 10 ; égalités au 10e rang : une de plus montrée, au-delà « + n de plus à égalité »
  // (tes joueurs y restent toujours visibles) ; tes joueurs actifs hors du top 10 (vrai rang), 3 montrés, tous s'il en reste un seul ;
  // écart au record et au 10e rang ; projection (saisons au rythme des 3 dernières) pour les cumuls seulement, jamais pour les honneurs
  function playerBoard(P, IX, pos, cat) {
    var hon = isHon(cat), list = hon ? honorList(IX, pos, cat.slice(2)) : statList(P, pos, cat);
    var top = list.filter(function (x) { return x.rk <= TOP; }), rec = list[0] || null, ten = top[top.length - 1] || null;
    // égalité au 10e rang : TOP + 1 montrés au plus, sinon TOP + tes joueurs à égalité (toujours visibles) et « + n de plus à égalité »
    var shown = top.length <= TOP + 1 ? top : top.slice(0, TOP).concat(top.slice(TOP).filter(function (x) { return x.src === 'act'; })), tie = top.length - shown.length;
    var out = list.filter(function (x) { return x.src === 'act' && x.rk > TOP; });
    var mine = shown.filter(function (x) { return x.src === 'act'; }).concat(out);
    var proj = (NOPROJ[cat] || !rec) ? [] : mine.map(function (x) {
      var p = hon ? null : pace(x.act, cat), gR = rec.v - x.v, g10 = x.rk <= TOP ? null : ten.v - x.v;
      var ns = function (g) { return hon || g == null || g <= 0 ? null : p > 0 ? Math.ceil(g / p) : '—'; };
      return { x: x, pace: p, gR: gR, g10: g10, nR: ns(gR), n10: ns(g10) };
    });
    return { cat: cat, hon: hon, list: list, top: top, shown: shown, tie: tie, tieV: tie ? top[top.length - 1].v : null, rec: rec, ten: ten, out: out, proj: proj, noProj: !!NOPROJ[cat], ratio: !!RATIO[cat] };
  }

  var api = { history: history, detOf: detOf, reach: reach, resKey: resKey, applies: applies, positions: positions, finalOrder: finalOrder, grid: grid, head: head, teamRows: teamRows, DIVS: DIVS, LOCKOUT: LOCKOUT,
    lineageOf: lineageOf, ptsPct: ptsPct, gone: gone, linEraName: linEraName, minGp: minGp, sizeRange: sizeRange,
    scopeSeasons: scopeSeasons, teamStats: teamStats, topK: topK, cupTable: cupTable, champions: champions,
    CAT_SK: CAT_SK, CAT_GK: CAT_GK, PROJ_N: PROJ_N, MIN_GP_DEFAULT: MIN_GP_DEFAULT, players: players, merged: merged, mainTeam: mainTeam, pace: pace, norm: norm,
    TROPHIES: TROPHIES, hof: hof, hofPre: hofPre,
    POSTS: POSTS, FAM: FAM, TOP: TOP, SHOW_OUT: SHOW_OUT, isHon: isHon, famCats: famCats, statList: statList, honorIdents: honorIdents, honTimes: honTimes, honorIndex: honorIndex, honorList: honorList, playerBoard: playerBoard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTLG = api;
})(typeof window !== 'undefined' ? window : this);

;/* Images des trophées de la vitrine des fiches (généré par cards/make_trophies.py) */
(function (root) {
  var IMG = {
  stanley_cup: 'data:image/png;base64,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',
  art_ross: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFgAAACECAMAAAAjtxxSAAABgFBMVEXc3NnFqJTp4uHb292vcV1fcX1bbIB+gHt/kZ2HP0CpoXygjo7EeGrOgl7i5L////3x+PpvNjBPNTROKSkzKDDo6u6GOStPR05pLCesqKpraG44MzaztrSKiIzS1tRtR0bIycqUlZU2N0Z0dXfb5upVWGdMOkNyQjqNRS9zeYVVU1hsVVbIxbWTmaXHuLQsFhhSJBqoppRZY26LhnC3usV6hI26w8ibo6otHCeFd3fV3OONWU5pKhrm5dQ7Q05vZ1DLyMoYCQ9QHBVnW2NpPUHCraijmpRTQTyJOBuCfIPX2NkwK0OFSkSXk3UaExklDQ/i2tbT09FtMhp8dlGVYVSNami4t5nX1LqKg1rp5di9wLnc4Nnk4+P29dWlm6LEvcLt6N0aGSY0IR2UVDqBelXc8/NJT2KcoZjPzdBEHCKhSCunZk3a18VlWjdnbYKCLh2lVzWwdGbd4uPk2Nni2tAcJDehWkbe3eHb2ebn49I6SmBsYjyGLyCim3ivrsPJhG80wPhkAAAAgHRSTlOX/3fZ//////////////8A/////////////////v/+//3///////////////3//f///////f/+////////////zv///////////5T///////2r///////6/43+/27///V6/////////7f////P//////94ja///3qMov///////2UIyWgAABQNSURBVHjapZqHY9s4lsYzs3u9hARJQwAJVomSSMmyumTHLfbaseO0SS+bNiXTbnZ2Zrbv3v7r9z2Qkktkx3MLW7ZBkT88PDy8AvnK1fPai6dPn76+evXjp3/6xeMW2vJHy63W47u4+Po1vfGBduXshac/+S2vS81bbj3+9lsQH+31P9vc/B+0v2xSu//ZtH/Lw5t/enrl2z/99NPrD4P/4Ink/v37n/X7t/a6rcfrv0ZbX2991L3Vf/LZfU3d/AvAT/q3uo9oGo/wzq1u69vXHwB7SdKftVv07OP19cd4+m+3cOHJkyf0ooE/e/Kk++jxf+txW92on0z73r0LwIdbSkVdIbrC85aXW3cN3dbXf/34Uav76D5E7t/622dP7v/7LYza1RJjxOm0H+2pJDk8Hxz5vhcuey3P9+86huG0wrDVeuY98h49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',
  hart: 'data:image/png;base64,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',
  norris: 'data:image/png;base64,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',
  lady_byng: 'data:image/png;base64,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',
  calder: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEsAAACfCAMAAACGP9ThAAABgFBMVEX///9LKCf4+PJQNjLr6uZRSEk2JSoxGBmsqKdlOjBKIxtuV1JsRDe3trNvaGjX1tGNiYiXlpTr5dlrSEaMeHBYVVJQQznKycd3dXNGHBiMZlczHCPKxLpuY1qOg3jGurGrpJqnmJBNO0Pk29HLx8aoh3SHaWWHWU46NDU5OEQcFBjZ2djV09A6IR2IVDlZWGSjeGhhLCjm2dnQzc6ljIfm4eF7fIGESi9oXWKVcFmbnaHb3eG9wcQcGCOjc1y7vcLHvcLd3d3e4dnd4uOcoaTr3d1FHSKIfYGdoJrGqZbp3uHo5d2onKPr49q+wLr08NwlDhI+QkfIspzf4eXj088aDBRSMB5fYFlsNx5nPkF2VTx+gnl/gYqYkn3W0Mfj1L1cYGuib1qrkH+1sJ3GnYfAra/R0L7e49/a4ODnxL7hz8/l3+Ho6OoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACZ1NT3AAAAgHRSTlMA/////////////////v////////////7//////f///v/////Q////////j6r//////422/27////////8///69nn///98/////3V5/4P//////3Sr////////////zP//////////eIb/rv9TAAAAAAAAAAAAAAAAAAAAAAAAAHgrV/oAABIKSURBVHjarZr5Y9u4scfFAxQkCCB40zJPXZbXduxNbNc5Nskm2SZ7t9tt+/p6vfv+/39+3wElWc7ajnMgjkxK5IeDwWDmC8i93i/al2ez2cFhIZ/J50/k7MFhr3fQfXD24MFsJtF4EGguZ713tIMg0UHAZeZnnOOegHNzzyHnWuOTzLcfc47Pgly/EzbTucqDvPGlyvNcJQlLclWWiimlcqXwlFwrFXDFe+9uh1zn+R/zIJkkE8WcpbcEQIkkUCxJFGyT3M2CR8GDO7B6XAbcD/1GB0k+YRMvSatWKJbLRAWu69t2lmkp9Zd3Ycksc/0Xrp9J/TpPkiVzYvROaxUEvpS262auhDd7d7LLb3w8PcgCmWs/EHks0Lk8UDqAz/EkH7BQ3ol16AeZLPxM8xyjBX+zRMcaI8clz+0saHyeSX92N9aLXGpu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',
  conn_smythe: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGIAAACYCAMAAAAocsxDAAABgFBMVEX///9tOBRvRikzIhTOxbfZ1s2LRRdKJgzt6uWwpZVpPCS5tazp49nk2s90QhttZFiTVStRRDTGuqtYNRhSOiqOhXinmos5NS1qWkzQy8SalIowHRRZVUx6dWz18uxnKwuJSSOHe20uKiSwqqRvamNxUzeRi4RPSkSDPBGlVyWGaVLKtZqniW7m3NeaUhzt493GqZPkyrPSzMWRc1fY1M4ZFxKvlHru5Njj2tHn0rru5uDZ0si5spuoWR1EHgbX0r2YYTCZknykYzW7wbfq1sWFW0SjfWbb2tb14dGke1oTDQQ8NBw4REV6cltlTEBjXWCLbmSnYRy/xMDh3t368d338uY0P0M8Rj1ALiBAOUB6YD2XoZmhThqjTyCqgFqxjYHBmn3BnoLFrqDDv8DPy8zY3eDX4N3a4ODhzcLgzcf//vEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADKhVsAAAAgHRSTlMA/////v////////7//////////////////v////////////////////////+N/3j//NH/sP//jKb/bsf////9/////8///5Sn/////////////3v/Wv/////////////////pvY7//97/MwAAAAAAAAAAAAAAAAAAAAAAAAAAADolu4MAABQcSURBVHjatVoHY9u2trYg0BIEUhQggsukLA6RrqTWdrziJLdpkrb39u759t7v/f8f8L4DyitNG8mNjy0JXPhw9jmQ9vZ2pc/3npqq5skhsvj8iRHSNn9qNvKgzZ8WQWei9uUTArzIpfGzXPAntKp+1FdBlrXVUwFcXfUvfnnwy6h9MoiX0ivL/sFFEF1U1dOAmDg1pr04CMp+Uz+NWZko0jxv/ayMsrZ+GohcOzpui6y8uCizJ4HgmnPuZ7WCQkrfnpLHn2ry470rvD/zeGr8PPbzoH+hbEj8dBp5scc5bNbzQj8ufK3DUMKinski/WQQP6+VEvr/QuVHgcoKwz3vRZFmkfp0XFxlyuSp5qIRvAbCbFjxTEWq0J9O042KTWFCjwu38M3MdUPwFcXZzz+lMWnfF647Cyvf18PZzMuUSiX/hDH3pSeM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',
  vezina: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFYAAACiCAMAAADsi8rKAAABgFBMVEXx6eI9T2Xs4Nfg29vWnnAODRqiUxbDeDTq1LxobWlkLAZrWjmtiVzAfU3rr4I6P2U/QC5/hn56lKOZpMDBgTr////6+/xONi5MSFBTWGcvKDBoaHFzeIdVU1iOWCuIiJBsWE6paDA0OEireExJKyWNaEuTmKepqbFbY3KzucaWZDRuRyyxdDZOKBhydHmLd23GyNJ2Y1Y5IhixtLk2GxU1NDjS2OSVdFWbo7C1hFTm6e9WQznS1NoaFyitiGmUlJh7gpGJRRqpmI9vOBK6w9FFPEaUhXY7Q1EqLEJkOidWMxhkTEgpHSmjWSva4+3JmGxITGR4Qxh4VDePVhuzlHZBHBaLSyW0pZYaJDbJuK6lbETEilLHklmHaGZlXGXQw7bLqYzHydJmbYPSoXXz5dfS0tnly7N5h6KIPRiEXEyEi6P659cUDiNdbILr18aje2WhjofW19zl2c/m5uXOtJnQ2ebFzePX2+Xq2s0dK0GDfoeknaSmrcLBvsXNzdje5fBuRy6+AAAAgHRSTlNz/53s//////T///////////////8A//////////////////////////7////////+//////////////////////////3///////////////////////////////////3/z////6n8/////5H//87//5f/bv+n/46y//////+2dzi2k+IAABPQSURBVHjarZqJY9rGtsbdtPe1vdtbg0YaiZEFmpFMkERkhAwYKYTNS/FSN7aTNnb2NmmSm3Tf//X7zWDHjuO2MY8DGK0/HZ05cxaZuctvK98xM88fvOXBc2+NFTqzRMzZbLEiCgQ1GcvmZokVNHDIkHJ/pkaIrGVjedn4S92cKVYH0sB7eVmfIVYsH4uxTGeHNf+yfAKeHbb/5fK6ARk5jmHwWWEfrEtiv+84Dj7WrLDiS2BHI2N9fXl93XBmhpU2XV9e/vJLfGaH/dX4csJcXx8tG3RmQ0aUD6xDDGPZnxk2Bu3LZWO0vO4skxnOMib9Cz5rrBtfzTLU/EQMZ9lYXya/zjYwMgqfJfTOjMO4+YtOnEjMOjs8EDrVo5knnRdZRgLhzxobZMzIBJ0p9g5jQZ46pk+DFzPE0qwZ1YfEcpLm26Xet8Lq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',
  jennings: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAF4AAACDCAMAAAAzrFytAAABgFBMVEX///9PJyvp9/lQNDc4Ji5QRk1jKTJtZ2pOOUVydnRxhpFNHSTU5+43NkVoWFiMiIuUpq/P1tY2HSeOlZa0x85reYewtbNjNDlXZW9UVVg0Ghza9PpRWWfr6e2uqauJdnc4KkLPyMppR0vp2NdylazIt7Y5Mzirl5bL2uSNmqU6RFJZdoytu8ZmO0KGaWxGLUNqXGNFGh1ri6Xmysylioy21ulpY1uIg3u60tnS1diPtMzGp6qMfIObs7mvnKLJxbpDIR5NQj1PaoKqpZvNxsp7kpk6IB7GvMPc5up4gnqKq8PTzNPZ2Nrm49xbcXt2orp3qMzY4+bk5exbg5lahaPj2NrX49pbYluToZu2wbiozOT23eFJTWBckq3F09XX3OPR3eXo3d42TWdnboGEW1yCXWWcwdjk0tbo2OE8VG2Pj6GQxOro3eQ7QT8/UV1hSWNqn8d+s9t/uOWYkX+JuuKkd36hfoW+4ffClJfc1L/f3evW4t7P4eXrvsPnzdYAAADsMBhjAAAAgHRSTlMA//////////////////////////7////////////////8/////v////////7///////////////+r/////////////9L///p7//+4kv////+Kbv//jf//////////0JGle///////o43///95/////////////////3uVrv+2AGu4LyoAABOvSURBVHjarVoHY+JIsh7R3W5JgAIKSFgSFkJkMM4ex7E9YSfPbM677zbc3r2c8/vtr6olgY1hxrt7ZQOykL6urvh1y/fuvVc+fPv2v+/fv/9B9tcH9z784Pvv4c8P7v0OefvdC5D7o8gQ4rq2/e19Id+9rfQODUt1LNWyrL7hjkb293fG/eChHUXR6NtKCSWs9EzTtk3xVx/g3JHZg+HahqHCoPYhfrFesUeGEbnfvWdCb11Lt1wbbqn07NHRyN7rrcMQpYpp9no903KcV2rfOFVV9VFvfWTb+O36oWE8e2bD972RCyM+XAXu6lYUV0qmGwL83tHR0bOjLyvZFMw4Htl9VXWGbcM22iqKAaojvLjSGPVK6yPHrti2pVju21vg36oGzBsUNQyzVOr9/AbkX/b+PTNRL47tUd9R1VeqcSjgh45h25V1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',
  masterton: 'data:image/png;base64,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',
  selke: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGIAAAB8CAMAAAClp5XXAAABgFBMVEX///8tGBg0JSpLSE9oaG1xdXiHiIuRlpYvGyRSVVlYZW9SWmXq9/Z2hI2xtrZveoWnqarN1tZDJys2NDmZpavFycy4xck3OkTX5ulINTeRm6NJO0UbExcYCxHj6uxbdoqxu8M8Q0uEd3jQ2+JjWFo2IR1lXGXT09JCGxnIyMkjDRCjopzY2dmDgnyimZgbGSOFfINYYl2boZy4wbxCHCJWbIN8gXza8fRbcntdgpji4uPPzdBlYlzCt7ictsOinKLW4tsdJC1DQT1jSVJ7kZzd4uZDIh2GbW3k2Nd7k6LCxbzg4d6csbi41dW31+bZ3OPh3OHe3t7i4d5FTWNlbYCohITHvsTd3eAfIBs2DiY+Qz8/SmA/U2t6jKCqr8LT2uTe4Nvn3d7j09T13+Hz+PQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAu6OLeAAAAgHRSTlMA//////////////////7////////9/f////////////7///////+o/87//4/////////8////////brP//v////////95//+Q//92////if94//////V7/////////6CDe6B0KwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAF/NQS0AABW5SURBVHjatVoHe9u4lrWIJpACCIpVlCxTxXJPXGInk2TSJ/Oml9e29///G/ZcUHIsyZlJ5tulE9lWwcFt554Lemdn4zrY+f+7jk7x8FSK03te+7/BPRIKj79Ifs9yhbWnH/uctfnT7Wfl0X1vTRw9Sv5s07KdorAu/whCI2Rit5516tlObt3Gs7kSO78oqYRSqx08tU6orw5gg3P26H5nZXHOj6629gsrXPJs82khdpQQHBBqFQHFubRS2MQ6iVc2d/tVJp2yyogNP1p3gD1JKbfcx+SBFgKviJWbJDfCGFMAQimh+YaDVRSFXMaZUWoNQ8pEKSnV5pa+kwJeEniUit5/+vedgxPJRaZMVcGvmeJarSOwOJcxPqJsktyBOBUwTSm3ZcWB5FbxWyuEqOWZEidwFOdcXTmrtFjGb/lN0LuFk0o6lx1Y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',
  ted_lindsay: 'data:image/png;base64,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',
  rocket_richard: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGoAAAB1CAMAAACRf4TrAAABgFBMVEX+//9SWGqnqK8XGCoKChVoaHKIiY0nJzVJSFI1N0uUlZaUmahaY3X5/P1yeIp1dXe1uMa0tLbIxswnKkVVVFecoa0SEhtHS2U1Mzl6g5B4h6llWFI8QlQcITVQRDpkbINwZFmNg3qFeXBGOTOmmpMNDCLHyMs7RWrq6e/FubJZZ4etpJq8wtHT1+YvOmfZ1NLNw7uWpsZ8gXshHSxiXWbR09ZDPUnOzdKCjKrW2Nvl2tPZ2+UcJUnh4uhsfKOCfImIm8GcoJve4uehnqanrMPc4/IyJBru5dxNXIN9kbLc3uZBLylbYVldcpOjjYLCr6TEvsLS1eHh2trh3+QhGhQ/TodgTkRiVj6Fb2SekHa+x+TBtZ/I0uvh39Pg3unn4t/g4tft4dPz6u0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKJZ+iAAAAgHRSTlMA/////////////////////v78/////////////////////////9H///7///v////8/////6j/t/+S/4v/bv////92/////////33///////+jinT////////s/8ig/3SRoEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMShasoAAA+ySURBVHjatVoJe9pItqWqqFWiShICBIgdY2Ps2Ikd23Gnk3TSy0zPPvP2/b3//yPeuQLHSzw93cBUArHzgY7Oveeee0tSrfb8+vjjdVr7O66vFgmPul7GpmjX62317IcS3kqSk3/7j+0g/pRw141jxqoXyxmzol6v22c/POpYe2ixmtpaEwfFk8Xi9cefZJByp9JapkKiGJOEAyAsQ381oPTr574YlYeHL168OHzRbDaF0NqqSAUZlGna0si865Ril/K9ckGFnE7eVEstagsm3XdxbNYwn5fVQthnI3jCCOofKyittTBR5CXrKiveDpqWBe99ISzzPoSAs2YdVuJwgeOrnsVJtkGKPwM2rdDGPBuPw3tWhNWMeLcbK0+/Wuu9UqrQBpRCkJagKiz1hiKJ7Jy2zCZPm2X0AMGx189Bsc7hYecFMraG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',
  hall_of_fame: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJYAAACYCAMAAAAx1eCgAAABgFBMVEVoY26bcWkjYJf7YQwfFyBJdJ/2FQAZZqjVe1/sp7AkP384YngmaqFnepMA//9bXGIwQ1J/f//pS2BLDhx9foGiEgCdThWdnqEON1p8godBPkR+sNWPZHn2vsXs3+EAqqpvgpaaIDO5i3O/v8Hsb4AFZ68AAAD8/f0VFyDiHDYAXKooebhzptCPt9kMFR1WlMetyuPX5PEZcrXYHDUGCBBHi8LH2uvm6/I3gr1kncu60ufiIDpPGCYAVaoWaakrFyKxGzGPGi09h8DeDCicwN1vGSqiwd0oKTFHSE6CrdQzaJUAf39mZ2zY2NkAAP8Af//IyMkyNDs4Y4qnp6q1tbeUlZgAP78XZ6RVVapzdXnqZnb3yc8Af78mZppVqqo6PEKGhoovc6nlOVAZZaEkbKbjDCkaYp1RU1lNaYtEcpsAVf/vipdSdppChb7ud4b//wApbKM6caDzp7H41doATqLjK0QuWoUhbagzc6Yuc6vZIDnnRFvpWGvxmqQkZZtTWHDehtuYAAAAgHRSTlMTDl0E/0wD8gn/BB2LJgH//wL///8FBv//////////Ayf/C////gD////+/v7+//7+//7///7+//7+/v//A8/////+//7//v///ksC//8BAv//Mf///wS0A////wRtA///pv+Urf91/yhOA/87//8BeHH/////LsqUxf////+IFaYoE5MAABvESURBVHjaxVz5Y9RGsh4IgZBjN5tkz7f7bo1multqSaPb42tsjz3YBhsbCOEM4QoESDhyQI5//VX1pZZGYwwPdvWDj/FY+qbqq7Oru9N9rWvz/D3x/cgH71759ebCgmOuhYUvf73y7gdHxJ/vnd98vft3XgfTZfz6p7Onvrqg8BC81A8K3YWvTp19D993efOfAWtTPOX7oxqRQ5OCed44CMq0DALPYzyhWnIXjn6A735/8y3Dmj8DX85+i5CIEyUsSDO35QrTgHHqoOQWvj0L/3Jm/u3BOv0+fLl7VIiJci+1gWRZGIZZVgOZelzIbeE2Its8/VZg/Q4+8PGjFwQmVhq5BEJrNJJqi2iecOYFof57yQSyC0ePg6h/98ZhnQZQv90GQZGIpRoRSyKHGJbrS7yCClbYUkYJKvM3AHb6zcICUJ3b+MwkkM8KUAoNPA10jpMz/e4EX7ndETd6Y7AMqEIKKuDRwZAqaBEPlMheCVjnUPo7fmUBHsFCyZaIHAqTVqnSejZB9l85fihNdg4jqlNofExY2WruTFHJ+iVql1m+KoChxBZOHUZgnZeLqvMV3I2jpDKPkiZ/Is6QOIQxIt7moeVR2kQWiU8Vcvj5q87LBdZ5qajAT5G8FB82agiKe/D5PVf8nIbim8vxPVFa5u3AypwcRmAHwzovReWhCrxoilGJC4KiLmiO8CJEcVFXyImE3jT9SCTvIwV2/vVhzXfPgqgS1F9QU1/iSS1lAIW6CfxpQngGL4xcwS7qjlpJRtEsQ3j/wtmD5XUALIgWt5WoQk4sy0LtyXyhLAuPuYAtD3iB37nQKJHf2i7BURTY7e7pzdeBNd/901fw+VJxG2JA8dSDLxIm8TIakTIgBAIzZRkQP5Svh2SmJ0OjTEH2X/3xAIHNhHW1+9uFCD42UD2pnlF4D8Zu4AjjQ/PLiMBAA9SQ65EgQ1nR0lCLRIr7xjZB23BT+FwXfoOHvCKs84JWDFllqE6SCS8ikofhWOdaLjzUyzhHruUFp8xjzEs56pMIIF6QFPiDV3iRQYoMmwiCnX81WJe7Z+EG+O/MSCoPUJlodquaOjwF1507KjqCY0XfSqORQIcMSkv4bKuEg5kyy9UiX0HAztnu5VeBdb57Cu8J/2wp8EGIJBrjC25BZjt1HaZBSCOgG7qyFGI1ul7NUUGOFH44NQNXZyYqCjYTardAEgg6ucsZE5lDkD04RJiGe3j0AfBstVS38bRFE3l3xHX+sLAMqtQ8g+GPJHARJqiVFfRwgTriPH8qzVPEgLQwf0klrq9b5dUC632BKpPalxyNcmFa6DnJKI3qmZaI1ZTSPBdJaiMtzMEdq89AgtA4YrhKLa/3DwNrvvt9HZXDAzISgRjuS9mE1hBRyJHL0OTwGWbRUPoYbGCC1BAKPhVNDSEDietu9/OXw5rv3gUJhxYqiBgRS1AI6JpyizyUr4Zu6yWqC4ksNzJ3AXBEk+pTIS749tE0rias06c7kFxZqIjHn5bp2IUSK0l4ZZhE1RnbOzvb7dBKVoujNE3BxYvb6oIEcQFpF46c/t1LYN17dEFovdQ387yAOhAUvcDyYRD8RC68vbXux35v9+J2VSCugs/SQgx4xUKGyUUCeU0CIUu/mIrPf/PRvYNhbXY/jIhX2SDFxC8ikME8JXhLBUqmwZf+3gNMvZ4fx/5FXZ4VuSAWLQLBt5AZX0VFUcKBbGklRcDvkejD7gcHwZoHI8SIk0VGgyomu8YlqJw+++WTZQFKXvGGonwaTBJlDVKiYVEpEtx/UJxIWQWLwjsKEn3doFenLiugew5vNLxO5U+UhsxEWgR16Yu5W4PFnnXFexXVtXwIFYlflRbxALPrDG8aRcpPy8d9VEdS+2X+j0D3zHWr7EpmmZDIqHgtE7lLP/dXBnNLfg3WxarwD4oqLDO3kUSi9xJ0pyoLEeb40zvzs2DNd69E4MldlZUQ8T9ge3Dvirfw1If9lf7coG/DihUsWfvntmuTEqsivpOuEhGtVVyFwO8GJPqupkYL1hnIGhB7aiQertLSneR8VX0wii7h8TMA1e/XYPkb6/GflSV6kwKBVVEc4gK6C50fwSeF8Op5rk17oNdH3T+0wpp/Z0EwUH1UiHuQsOWTLPQsGmQ/I6jBoA/ALGHt34l37P4NoLPcphSy9nleTrjnWEVILh66YKuxgvV594rwI0q2CXwnTpkRHQBFTnjy2QqAAkzPl5aWLFjbd45J7z6ecFQhqXdMyAjtRBtgMvYgEEWOfefSATVenYa1efp78fdAvVVFmSyxU7f7/b5AtfxpHNveYcvd2LVkFaYlciy307FAlRbiVpGo2KiJ26kws7unz0zBmu/edKJKhSSQNuhp0eNtv1hBTvWXjsW7f93b2bNw7W/F2xqS6lUWSS35kQm4if4upK8s0C+AGqEI+LKqOTqG798Lm1CCzqUNAqzIoMpeCAUOhvHH+9t7WxvrEpbv9/z1bCOWSURarkpbpFEjdRUZqcbloX+DUk51BTCwgLP/xrDewAK+5zKgI7lTqAFdyL4Zr1DdWJkTovLPbV/sGSXGGxtxfN0FPdYvZD3wzMaVWLiAeYHwj7mxxtz54Z0zdVifY+oH5q+Y5IXAfA+8kI2q/xxQrfm9c+d6NV5tx/HWlvQPKC5gVVHR3ma+jYsWIaa6UM0ZUYLzelc7LwVrE/x7YvguCA4lpioJUMTZjcFzENUiqMwGBb9cux6DInVMtLrNSPyx3Q+XuJRjADyE5KnrccP6EYhr04aFIRr/ICWKrIggkVH/Icj6Ak1wrecLLtUuP7ZiYmWMgvqIio9oXV6KvpxEY3SysueLQoFCRIdsCWvz+ILDtbBIAC4LEppC9TfwVj/fmlsa9hqAGuC2ra68bD/r/q7Fr8LVTKFjN+MMg5MyfRTXT4/OVLDmFbMkbiFZZKP89whM7OGt/xLqm4kr3r0er7dmqZnAWOnR02kTWYWykzMaBZF2EoERV0d6hwsWs6gDQYebDwlwH68MfV84An8GMFAhUGy/to4hguPIjo7afOSDogkWDTyi1YNy8F1nNCxMs1CGeZUTe24g8z4k1pP+0EdBxfHOubgdFRJ+bzc+Z8MCYkkP1gCWKXqBqEhUZTxojOC7/lP4ro7Q4a/o4MtagywsTfb4YhnJs76zBeF4fYa41q9n7l/j+M6sJSCvKngTE0sCr9bKBJuLnA+7/6GVeGQBY3xR46Yya5Ds/VtDkbFv/DskCbv+LMqv7/p7+74/roqy0pvYCy82vQLlvKKGOTAog5QSr3a/RqRZWx8BBHupr7Jj5PR+fIAt+tf2IQjtVU6ilOt4U5Eo1AlwozmXYZT5GhOJDhL+SzQDr62BBzf4pP9cPha5tTUbFgKPt/Z6FsEsNZaAL7K8V9gmBA99hCA9KrGjXrBaLVXUfwyRUInj9+vxut/rHQysdy3et/0XWON01A6q5Mt+4EgIR0ACkR1FqRj41MorgcA3BlqJgvS9l13+Nf9YZmQkU/upNhh1Lc5Y3ZJQa7HTvQc6HFk6DF03qoT1CyQz/UWVLNz5M4a/lwnMLoJce90xqTlVLa6oqh7w5QS0eA+V+J74Na/6O6HFrBuY+A0VEkS0try0/BJgkH5VWgRrlF61ZpHUtZ9SWlk9iOc9UOLV7jdohxUFo6Jq/Li/3MLMT+HA6LNWry1mCGy/ER0jp9H3QnbpatR2EyFK7pvu1c7l7reI3WthYImJA8JYNqgAFlQ9iy/T41abLUL1UeUSI8t9k5otUue77uXOGcjhC7uQtgV9CUEZYX28vRf3wAIwFzwY1oZdbKDzUoqsu3Ta6icL52b3TAfcg+O1voVhTTFn1amgG39xUC9c22Fds1JVLlo4pFmisZqPsEQBec4RoLygVtri3cDxz/X7FpfizzJ/UbzyEi36683sZtpVRG7rQxW5Ot3v8B2SWpD5VAu+APzxLYFLt2biz7bjIdY+/TZb9A+AJbJVAMbqHUra6ugjIFen+yOGdBGm85TQUrsXrUMb1vV9Aat6pR0VJIWVEmW5OKVES4v2OiWGa+782O08EtnDSLwxIHmesCDXJvysL6+hStc3tuI1hNUiLn99I56mvCg01NxNNE0jmQ7KTiaJtIVCFvGoc0RUrcKxjMXCDDGB55LSYX/4sRQG1IbLUlpDf8onXLNg/d5tT7vGXpE7tUiDfROGtUzuacqtEudIp1MxvhwRbrgFDvek0CEa3jWVGZ+Ml/utpgjVY68qikwSkYXKQ3j/BpkqT+wGE0pDYywykxoKznc67+JPMitLqTOGTDcx1OrPKb8VC0lAcurP4Fa8tQ919rpKMHRTKZMJPWIhpOkkiJV5pilki7myBJDhu53vjI+noRMlyURWh2gSN6R76C8BqXzpvI8tKrXWxeX7WbZx5/pFqWt/t02DsjduOYlEPzdJw2p5V/r5zo+oLiaXs0gClFddgdJ4LcFvrKT99f1jQ4W0Iaw7rru9d0e3JaYyiEyVs4jrQVR5Lhl/7JwQZZg7P3a+xLrVRE2QZaF1fKmvYK2BmW0IQcS+hlXXYnwdkvxYc97WoXDyjqVD4kxxfhxVoRHDD+Q2nZ8wIubTK26a8UKJ165fRNr4d3r+QHC+ocR4Z6/VPaiouIrdrtFUrVGqzI6Knjlj2tQK56fODyg22lieFF7lFwPLtI12e/5SfzpYx+uu7R723BlXVk/plZ8nzIsYi6JSjVAApX7qnJD+3lqRThQfH2pYy/Hf9naEt/Q1rJo79Td2LrYJSxAqAFlhCsGKZgmkCwjCKCADL0F1sCa0Q+GvmS1dMcODKlahB4DFH2fnlJEpWINavrC9a+X4lS/NbAc/zS1UkyB1QQnlhMhsLNKwVlW6T6VnoOhMMDZpWOg9fbnmNBwqN2+Ty9+14g6uS7X6eBWFrI4qUWke4TlJ2AkqK40oAzePsAJlEFQaclaQWqC2VgbADhdbyGUXHf7uufV4I2uhVSq6EsWoBquQmpHvV3M7ECprsDxewCUWxRDWzxqWsTzItsC/C27NSh9AVKBSgytLlRZbHAQSRTjMxEswdeXaM2lYmTUD+ZTyprRQPIuykwSxZ3FRtlBrwqqv4N2xfUQme+IQFQteaysZWPVBw2lYcu2WN7glcS2vDREaJDaYOC/ZKU18Z9e3LHF9291Ct9/qIQLPpIKiFYKApF6JaktrJa7alkicJHcalihw4bU8XAZ9DhcXLUvEBjhES9tD+Pvuxar4yVTJP9V/M9xigWSYpnygHIRytkmUJwULFA2139LABhLaAExRUF+jEp04f2+v6j/74FAvVoFRJPIT0bmpNSOMg0g8RuCX0nYQJ4hX2YDI1aRgjZefhgZ8HypY/vq28O9+vL/jW7iuA672zs24UqLpxxCPezoACnd6wg4+XnICJwqY+uvJKVjaLJcGGpW/rdqWfvxn23sBrjumtpYtEtEKjxp9G/HgxCGlSW1E8PlBhmr5AZhD8kLBilydQbRC082S/SyuKFULk5+56/62XS6O1KRL5SJSxZ4gTEFHzNNZGIZqK7FhOJBFHU/ZaTY3C1R/bTgQPd5z7s7ujN5SfH073m1TYhWsdWLjMS8oVYMESc0hsanSQDLmTlFQ7ums48ZsafXRRYCm4JrV84o/27N7ETJsy6alUZdMA7nwtg6308AqaXb4mBKiZsWQjzKXbxfXMmRh4qHbukHoT3ci1g3t07HYbQDe+qnRItfPDcUif1RLmmWJodfyCeRkwUg5lfu35mZza+lT4TF31hXlF6cbAMC22go2uoqxCda6xMD2vKh+HLvE6FTdrSRJmMdKl6ss8R/tpihDty/WePaUkNDzt/Vx/NqKiygzdDvJLFCooUGVrKeyIDviOKvan6bgU5geWcjc7NksHUIWKMLeRW1+Iq8Y+i0dS53XBxOhxUqHst2NjFfCo3b5WhX7uBQMH8FanP55ludaRmmd29s9poUyFDMIU7j8a9vNPngxqhqSAbHmeMbaP4hiX7ZGVKuJptWQIvZz+7NhYb736ZxOnlXO2uSX8VwQGUvRRzWLnlVrJHdBUDSQ3kA40R+7ne6VqpEEiuU0qoqMJwcoEa+KUAPZMWniki6k6qLabt60A8Xauirsq0ZSraNLcYSTjfT/fdIqrqptqXH5i0utZe1UfZ2lq2q1leq2G3EimphAadpuHcF5+d5ITV1ZSxizLLFhgPFa/S+NnnOq6lgTeyodFmKyjFiBGpuUuMRpWrpib07KmC6NZtqizt8Vrnj/XHvny/LzupBV2V6oRMHHSTLR2hIpmGjp2g1w0LIndhQ90Lb4cJbrWlozNtgfYg93P16SuGruq96uBGCraoE40WxiwokHagBf6O3b7uX6cgF9ICZ9eBgpKj6ZnUUs1nBtuX/9VH2Cob3+YrKbUs7B6Q2DuFwg1woke7zGcoFeXBmZdddJ5qay8RTWM+dW2ktcIJXtniohB8vLlQPze9fr6+ksry2uUBX3WGNxpXuve7NaihLbqzxIpKt16pnXsMIFjmEb8qu1vsqsAbNvlxwSE2hQBURrmiddRRly3lyKuorTBmbhLkwfQJGrx6QOEJdooIoqDReCBseubfmyy9QX2JZ1sOztbClF4lY42liJoqKzOwm8qYW7+jInziYGxcQ1TfBstrj6S8tra4vYL0FckEksDgdLA13BDbXr2rkY/0+1gM3sZU4xjuWF4cReIJPLnF1c9aktCtMQrFSXuO792eKS2ID72JlYFCMJvaHBZRZkd/Rw1yo3gyuhag+5Ga98WW1R+KocsMlqPa6gJDouHJCk4iUDJOKCyLzhY0Sq91f9Y1uxXGFENdaW0CNcbwq53j+SoR3qJXSwxebAAXNDTzd+Dyo1+sZRAa4lgHVu1xCscvh+vO5v6G2NkTVwILdTeW6WWwMH73XNeMaH1soQxS1CzKqPDlCjkorBBUoUmdd0O1qmzymug+fVeAYlERhiEtTGM+YVrE73I2GyiZn8cWrdc/eTW3MHEX9tqDLBJektmmWbXCHdVpPXqELpHJLMnbBcVw/IOMgAP1KQuob0KrcIeG1bSjA7NFbIxKOXkGYDAwvzieYs9hg7MWbiDVcvmHmQGP25WY3+yMHvUjecqSQZodI2cVDqQHoNFI0ErrVKWE1cwt0nnmt1YqBWhnSaau8AZnZKTlPKsbIzj36oJqUIEzOU4CYSM6rzeOVA1g+VqgbGzVd9MatLjlo0Y2XG5gMTJRPnp0ebzSG8UrvUCLccYwfFM071JbQ39c/S4uLyoIar4r0ushtrwWrGU66pn6oN4YkpPDmdJ+SZUJxUNfNxYkB3dtHYXz72e51FD0VnztIv+A+/lny1zvIIDiXOwvHN5oBnZM0msCykvIDQqHxZIOR1gItYl9Jawx5mvR8mxi8tL7FqUHFe76MG1iaD1nFYcBIoI49ya4uJe3JlRvE/d+zi32JVcoDWZLmx2FtcHA6Ha8vLS4PholngKO2pSlobfWoZh5XD8mbyReyL1BO6Btfjfjuu5/G5nV2VSYD1DWVt1vPVtShEJ2JB/Bc1nBFBXYHbDKxpHlDu3e6Z1lHrzCz/oDsmjUlD99KzdlzD3tZGLPJ6uXq2ZA+8qGgkIudfqr0URQYpQZrbE0oto9ZyML2oRkxSrzEO4Jkh/ml2LeOineI64houV5mzgIWdfN+gAkDU8UqH62eUMwfTcYw/wr8r+22Ogkk/ISfmp6+1nhKWan4trw2RUEqJc3PP55Z8/2NrFaokpNTbAuWYfnSlbYx/atODtfFdfU0wO7n0YlpgIirr1aC++TZYWloGfGv9lVsrtwa9E9Z+H46bbPQmHXrQpofuH6AGsreIiCLOw82unr1p1T051wSGyY1OaJruYa5/68UXXzx8+Hdb8sxJUqe+RcT5ZsYWEdxQ41gbarDXynIo/8OgttfDzR42gGEq6g/6gynOPX8+WLnxuLGhBrsz1ElTas17ogo/n7n96LjcfqR3tmaUkCRMrf2vcvuR++R/EZi9yFGL0UZQ/cGNX+ztR0Qu65OAPS08x95+9MPxmduP4Jf6Zq2kKNKU13dnEi5Pd7h/o3+rov80JPjLSv/nkyL5M+68CJjZikEOvVlLxiBra1uU4ZZzr7HTtZDb/P7x8EZ/RSCY61uZw5z4fWWl/8n9Jzrz01kMJ3oTUameQIVyqm0FszYC/lrbCJjTKHUZrTl8uL863MO99PDFM0RQu/D3G1/88kQXYKJtCx8vD3Hll5Ha2RZyI+CvB28EnN42SVgKXg+bz8TCpjf5oTYvPX74841nWptzN158cf/xE7exbRIKFg4sdai3WltgOeS2SbXJNK22mNCxroRL2jh2orS7C08uwfXk32dsMk24B/fBc0ocx5otKw+7yXR6Sy7lqq2UNA8ZwaN/ZmzJDastuYILE+6ITaFI/soCDr8lV29gtrcKqw1DIpNmzeNPaMI866SkqQ3MKNckC3ALJTqDyKlmk19lA3PLdm8lNHhYwrBNTfPGdm9ywHZvPOQAT/+gXpCLPU2UvNZ2b3tzvGFnBOUc50XBRAQoUx4d+iCbCOhDggwbn1yvc73O5vi2owTy0ENlkELAyjwq9ku95DCiKMF/p56bEIqRg5Tc2lQhP/XXhz9KwD54QdMzCtDrOAgLTxIB9uLYSzL7UKKIJ5Cfg5BHHEou8IWAj9W2uZWvevBC2zEVhId4Bk0k9tQCcV10u5x5TJ3aQerSE6chsBQExXmCS0pZavkLT21WfMVjKtoO9cD91GNJFpYGKThKUXiCPtHI+SQnOSvAzHgoipsAJDVizE0S7mBqWRmg3EILLy3cfdVDPdBP/HbBqR+BQsQaG2CVgIBimMTC72M8MQbwUCDkBK2NgM3icTseZELBiKy6VmUgj0BJSHSh8+pHoCCuP04dGIPfHoATEufU4IkFHsiPcWBgXhDB6tyNCg8ExfB0FlIUTwtIPKtRMgf3s8kDYz780+scGCOO1zlqjtepebDI0UfpcCUSIHYus2234AnwmzleKne5JrXzw8zxOlde83gd6fDbDyMiLABqqRMBQJZpkPCRggX5BslKJiUasDd+GNFBRzeBST5ISxAEy3H1lLpQ8UlnAjTywE0xKO6YUx/HqI5u+vDI/+fopuqgq7TtoCvKi2Ds8FTO7RCxPxNVh0PI1OH1UR8STURaQd/AQVfVsWAiI20CE9EvEcslWIh6q8XEw6HppOUsKe9NHgs2dYial0z5dWIdlkZJS0yqH6L27ps4RK06ck4DQ2/9SkfOUXnWhsjpF66884aOnLMP6GP6gD562AP6qD6gT7iY20fe3AF9rccZlsiolx9nWL7N4wz14Y/fTh3+SGcd/kj/KYc/qqMy39FHZQa1jYfV3J86KrOcPirznbdyVKaQGEaLs7cXZDrVPFg0m32w6NG7b+9g0Vc5hjVLxzpFfPvHsMoA/n7z0NoRZ5PaobVmPnjh5pWz1UG3/5Ijfp1/7RG/Bx2IHDkn5IHIX3/w37J1cPk1D0T+PxvMCY7+Oz0+AAAAAElFTkSuQmCC'
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = IMG; else root.FT_TROPHY_IMG = IMG;
})(typeof window !== 'undefined' ? window : this);

;/* Records de la ligue (league_records.html, phase 4e.4 ; maquette docs/maquettes/archives/4e4_ligue.*, approuvée le 2026-12-03 ; gabarit 4e4_ligue_gabarit.md).
   makeApp(DATA, store) → { state, view(), act(), choose(), t } : les fonctions de rendu retournent du HTML (testables sans navigateur, records/test_league_ui.js).
   Calculs : records/league_core.js (fusion des trois sources, rangs, projection, saisons d'équipe, Coupes, intronisés) ; ici, mise en forme seulement.
   Onglets players / teams / hof = state.tab, synchronisé avec la coquille (connect/ft_shell.js, attribut « tab »).
   Logos partout (décision de Gabriel du 2026-12-03) : connect/ft_logo.js:chip, logo personnalisé de l'équipe (teams[].logo) s'il existe.
   Liens : joueur → cards.html?pid=…#player|goalie ; saison de ton équipe → cards.html?season=…&gt=RS#team.
   Joueurs : refonte approuvée le 2026-12-11 (docs/maquettes/records_ligue_joueurs.html, variante A) : pilule Poste, menu « Records à afficher », tableaux compacts.
   Sélecteurs stables : [data-ctl][data-v] (boutons), select[data-ctl], section.lgx-board[data-pos][data-stat], details.lgx-proj, section.rc-tcard[data-stat], a.rc-pl[data-pid],
   a.rc-ss[data-season], details[data-season], th[data-sort] > button. */
(function (root) {
  'use strict';
  var LG = root.FTLG || (typeof require !== 'undefined' ? require('./league_core.js') : null);
  var RCS = root.FTREC || (typeof require !== 'undefined' ? require('./records_core.js') : null);   // SCOPE_LBL : libellés des portées
  var LOGO = root.FTLOGO || (typeof require !== 'undefined' ? require('../connect/ft_logo.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);
  var UN = root.FTUNITS || (typeof require !== 'undefined' ? require('../connect/ft_units.js') : null);
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);
  var SH = root.FTSHELL || (typeof require !== 'undefined' ? require('../connect/ft_shell.js') : null);
  var TROPHY = root.FT_TROPHY_IMG || (typeof require !== 'undefined' ? require('../cards/trophies.js') : {});
  // navigateur : une adresse blob: par image (le tableau du Temple répète un trophée des centaines de fois ; une image base 64 recopiée alourdirait la page)
  if (typeof document !== 'undefined' && root.URL && root.URL.createObjectURL && root.atob && root.Blob) TROPHY = (function (T) {
    var out = {}; Object.keys(T).forEach(function (k) {
      try { var m = /^data:([^;]+);base64,(.*)$/.exec(T[k]); if (!m) { out[k] = T[k]; return; } var b = root.atob(m[2]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); out[k] = root.URL.createObjectURL(new root.Blob([u], { type: m[1] })); } catch (e) { out[k] = T[k]; }
    }); return out;
  })(TROPHY);
  var esc = TX.esc;
  var IC = {
    info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.9v.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    err: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 14.6 13.6H1.4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 6.2v3.6M8 11.6v.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    empty: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13.5h12M3.5 11V9M7 11V6.5M10.5 11V8M14 11V4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 2"/></svg>',
    sort: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 6l3-3.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
    cup: '<svg class="lg-cup" viewBox="0 0 10 12" aria-hidden="true"><path d="M2 1h6v3.2C8 6 6.7 7.2 5 7.2S2 6 2 4.2zM5 7.2V9.4M3 11h4M3.4 9.4h3.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 10 10" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M1.5 3.5 5 7l3.5-3.5"/></svg>'
  };
  var TABS = ['players', 'teams', 'hof'];
  var CAT_LBL = { gp: 'stat.gp', g: 'stat.g', a: 'stat.a', pts: 'stat.pts', pm: 'stat.plus_minus', w: 'stat.w', so: 'stat.so', sv_pct: 'stat.sv_pct', gaa: 'stat.gaa', h_cup: 'card.hon_cup', h_total: 'rec.lg.cat.h_total', h_allstar: 'ui.all_star_teams' };
  function catKey(c) { return CAT_LBL[c] || (c.indexOf('h_') === 0 ? 'award.' + c.slice(2) : 'rec.nhl.cat.' + c); }
  var MS_SK = [['ms_g05', 'm05'], ['ms_a075', 'm075'], ['ms_p1', 'mp1'], ['ms_20g', 'm20g'], ['ms_30g', 'm30g'], ['ms_50g', 'm50g'], ['ms_50p', 'm50p'], ['ms_75p', 'm75p'], ['ms_100p', 'm100p']];
  var MS_GK = [['ms_20w', 'm20w'], ['ms_30w', 'm30w'], ['ms_c30w', 'mc30w'], ['ms_40w', 'm40w'], ['ms_wins', 'mwins']];

  function makeApp(DATA, store) {
    DATA = DATA || {};
    var H = LG.history(DATA), P = LG.players(DATA), HOF = LG.hof(DATA), PRE = LG.hofPre(DATA);
    var sync = { user: null, busy: false, msg: '', level: '' };
    var HL = SH.pidParam(root.location && root.location.search);   // lien d'une fiche (revue 4g) : ligne du joueur mise en évidence
    var state = { lang: 'fr', tab: 'players', pos: 'S', fam: { S: 'base', F: 'base', D: 'base', G: 'base' }, proj: false, scope: 'all', hy: '', hp: '', ht: '', hm: false, hc: 'car', hs: 'year', hd: 'desc', champs: true, pre: false, open: '' };
    var MINE = (DATA.franchise || {}).code || null, SNAPY = (DATA.franchise || {}).first || null;
    var SCOPES = (DATA.scopes || []).length ? DATA.scopes : [['all', null, null, null]];
    // choix gardés d'une visite à l'autre (même règle que les Records de l'équipe) : une clé par franchise ; une valeur inconnue est ignorée.
    // v2 (refonte des Joueurs, 2026-12-11) : poste (pos) et famille par poste (fam) ; repli sur la clé v1 (csk / cgk : famille qui contient la catégorie)
    var FID = (store && store.franchiseId) || (DATA.franchise || {}).id || 0, CHO_KEY = 'ft_league_records_v2_f' + FID, CHO_V1 = 'ft_league_records_v1_f' + FID;
    var CHO = ['pos', 'fam', 'proj', 'scope', 'hy', 'hp', 'ht', 'hm', 'hc', 'hs', 'hd', 'champs', 'pre'];
    var CHO_OK = { pos: LG.POSTS, hp: ['', 'F', 'D', 'G'], hc: ['car', 'ms', 'tr'], hd: ['asc', 'desc'] };
    function famHas(pos, cat) { var f = LG.FAM[pos].filter(function (x) { return x[1].indexOf(cat) >= 0; })[0]; return f ? f[0] : null; }
    function restoreChoices() {
      var o = SH.readChoices(store, CHO_KEY);
      if (!o) { o = SH.readChoices(store, CHO_V1); if (o) { o.fam = {}; ['S', 'F', 'D'].forEach(function (p) { var f = famHas(p, o.csk); if (f) o.fam[p] = f; }); var g = famHas('G', o.cgk); if (g) o.fam.G = g; } }
      if (!o) return;
      Object.keys(CHO_OK).forEach(function (k) { if (CHO_OK[k].indexOf(o[k]) >= 0) state[k] = o[k]; });
      if (o.fam && typeof o.fam === 'object') LG.POSTS.forEach(function (p) { if (LG.FAM[p].some(function (f) { return f[0] === o.fam[p]; })) state.fam[p] = o.fam[p]; });
      if (SCOPES.some(function (s) { return s[0] === o.scope; })) state.scope = o.scope;
      ['hy', 'ht', 'hs'].forEach(function (k) { if (typeof o[k] === 'string') state[k] = o[k]; });
      ['hm', 'champs', 'pre', 'proj'].forEach(function (k) { if (typeof o[k] === 'boolean') state[k] = o[k]; });
    }
    function saveChoices() { SH.saveChoices(store, CHO_KEY, state, CHO); }

    // ---------- libellés et mise en forme ----------
    // t(clé) ; t(clé, true) : abrégé ; t(clé, [paramètres]) : {0}, {1}… remplacés
    function t(k, a) { var s = TX.label(DATA.labels, k, state.lang, a === true); return Array.isArray(a) ? TX.fill(s, a) : s; }
    function plural(k, n, a) { return t(k + (n === 1 || (n === 0 && state.lang === 'fr') ? '_one' : '_other'), a); }   // français : 0 et 1 au singulier
    function loc() { return state.lang === 'en' ? 'en-CA' : 'fr-CA'; }
    function nf(x, d) { return UN.nf(x, d, state.lang); }
    function d3(x) { return x == null || isNaN(x) ? '—' : nf(x, 3).replace(/^0(?=[.,])/, ''); }   // % AR : ,915 / .915
    function sg(x) { return x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + nf(Math.abs(x)); }
    function sl(y) { return FS.label(y); }
    function ab(k) { return '<abbr title="' + esc(t(k)) + '">' + esc(t(k, true)) + '</abbr>'; }
    function note(x) { return x ? '<p class="rc-note">' + IC.info + '<span>' + esc(x) + '</span></p>' : ''; }
    var TEAMS = {}; (DATA.teams || []).forEach(function (x) { TEAMS[x.code] = x; });
    function tname(c) { var x = TEAMS[c]; return x ? (state.lang === 'en' ? x.en : x.fr || x.en) : c; }
    function chip(c, noCode) { var x = TEAMS[c] || {}; return LOGO.chip(c, { c1: x.c1, c2: x.c2, title: tname(c), custom: x.logo, esc: esc, noCode: !!noCode }); }
    // lignées (phase 4e.5) : code actuel → logo ; code d'époque → disque aux couleurs de la lignée (sans image) ; lignée disparue → pastille neutre barrée
    var MINE_LIN = MINE ? LG.lineageOf(H, MINE) : null;
    function gone(l) { return LG.gone(H, l); }
    function linName(l) { return TEAMS[l] ? tname(l) : LG.linEraName(H, l); }
    function linSpan(l) { var L = H.lins[l]; return L ? t('ui.season_range', [sl(L.first), sl(L.last)]) : ''; }
    function tnameS(c, s) { var r = H.by[s] && H.by[s][c]; return r && r.hist && (c !== r.lin || gone(r.lin) || !TEAMS[c]) ? r.name : tname(c); }
    // pastille d'une équipe-saison ou d'une lignée : connect/ft_logo.js:lineChip (logos d'époque, 2026-12-12) ; saison d'avant la franchise seulement
    function preS(s) { return s != null && (H.hist[s] || (H.first != null && s < H.first)) ? s : null; }
    function chipCode(c, l, title, noCode, s) { return LOGO.lineChip(c, l, { teams: TEAMS, gone: gone(l), season: preS(s), title: title, esc: esc, noCode: !!noCode }); }
    function chipTS(c, s, noCode) { var r = H.by[s] && H.by[s][c], l = r ? r.lin : LG.lineageOf(H, c); return chipCode(c, l, tnameS(c, s) + (gone(l) ? ' · ' + t('std.h.gone') : ''), noCode, s); }
    // honneurs (Records › Joueurs) : équipe de la ligne d'honneur la plus récente, à sa saison ; lignée lue dans le classement réel (ligne de la
    // saison, sinon une époque de la lignée qui porte ce code) ; code absent de l'historique chargé : disparue seulement selon l'index de la LNH
    function chipHon(c, s) {
      var r = H.by[s] && H.by[s][c], l = r ? r.lin : null;
      if (!l) Object.keys(H.lins).some(function (k) { if (H.lins[k].eras[c]) { l = k; return true; } return false; });
      if (!l) l = LG.lineageOf(H, c);
      var known = !!(r || H.lins[l] || H.teams[l]), g = known ? gone(l) : LOGO.isGone(c);
      return LOGO.lineChip(c, l, { teams: TEAMS, gone: g, season: preS(s), title: tnameS(c, s) + (g ? ' · ' + t('std.h.gone') : ''), esc: esc, noCode: true });
    }
    function chipLin(l, noCode) { return chipCode(l, l, linName(l) + (gone(l) ? ' · ' + t('std.h.gone') + ' · ' + linSpan(l) : ''), noCode); }
    function fmtCat(cat, v) { return cat === 'sv_pct' ? d3(v) : cat === 'gaa' ? nf(v, 2) : cat === 'pm' ? sg(v) : nf(v); }

    // ---------- contrôles (barre de la fiche Équipe : .fc-tools, .fc-fld, .fc-sel, .seg.page) ----------
    function seg(ctl, label, opts, cur) { return SH.seg('ctl', ctl, label, opts, cur); }
    function sel(ctl, label, opts, cur, cls) { return SH.sel('ctl', ctl, label, opts, cur, cls); }
    function plLink(pid, name, isG, fit) {   // fit : nom réductible par fitNames (texte complet dans le title de la case)
      return pid ? '<a class="rc-pl' + (fit ? ' pn' : '') + '" data-pid="' + pid + '" href="cards.html?pid=' + pid + '#' + (isG ? 'goalie' : 'player') + '" title="' + esc(t('rec.open_player', [name])) + '">' + esc(name) + '</a>' : '<span class="lg-pn' + (fit ? ' pn' : '') + '">' + esc(name) + '</span>';
    }
    function ssLink(s, c) { return c === MINE && !H.hist[s] ? '<a class="rc-ss" data-season="' + s + '" href="cards.html?season=' + s + '&amp;gt=RS#team" title="' + esc(t('rec.tm.open_season', [sl(s)])) + '">' + esc(sl(s)) + '</a>' : esc(sl(s)); }

    // =========================== Joueurs (refonte approuvée le 2026-12-11 : maquette docs/maquettes/records_ligue_joueurs.html, variante A) ===========================
    // Pilule Poste (Patineurs = F + D, Attaquants, Défenseurs, Gardiens) ; menu « Records à afficher » : une famille de records du poste
    // (LG.FAM, deux groupes : statistiques, honneurs) ; un tableau compact par record (rang, joueur, logo, valeur), grille de 3 à 4 de front ;
    // un seul panneau « Écart et projection » sous les tableaux. Calculs : records/league_core.js:playerBoard (honneurs : honorIndex, une fois).
    var IX = null;
    function honIx() { if (!IX) IX = LG.honorIndex(DATA, P); return IX; }
    function famOf(pos) { var f = state.fam[pos]; return LG.FAM[pos].some(function (x) { return x[0] === f; }) ? f : LG.FAM[pos][0][0]; }
    function posName(p) { return p === 'S' ? t('nav.t.team_records.skaters') : t('pre.grp_' + p); }
    function catShort(c) { return c === 'h_cup' ? t('ret.col_h_cup') : t(catKey(c), true); }
    function fmtCatH(cat, v) { return LG.isHon(cat) ? nf(v) : fmtCat(cat, v); }
    function v24(x) { return x.snap && SNAPY ? ' <span class="lg-v24" title="' + esc(t('rec.lg.snap_hint', [SNAPY])) + '">' + esc(t('rec.lg.snap', true).split('{0}').join(SNAPY)) + '</span>' : ''; }
    function onMark(x) { return x.st === 'active' && x.src !== 'act' ? '<span class="lgx-on" title="' + esc(t('rec.lg.key_active')) + '"><span class="vh">' + esc(t('rec.lg.key_active')) + '</span></span>' : ''; }
    function lboard(pos, cat, B) {
      var rec = B.rec, isG = pos === 'G', hon = B.hon, id = 'bh-' + pos + '-' + cat;
      var shown = B.out.length <= LG.SHOW_OUT + 1 ? B.out : B.out.slice(0, LG.SHOW_OUT);
      if (HL != null && shown.indexOf(B.out.filter(function (x) { return x.pid === HL; })[0]) < 0) shown = shown.concat(B.out.filter(function (x) { return x.pid === HL; }));   // joueur ouvert depuis sa fiche (?pid=) : toujours montré
      var more = B.out.length - shown.length;
      var trK = cat === 'h_cup' ? 'stanley_cup' : cat.slice(2), img = hon && TROPHY[trK] ? '<img class="tro-img" src="' + TROPHY[trK] + '" alt="">' : '';
      var plaque = rec ? '<p class="rc-plaque"><span class="v">' + esc(fmtCatH(cat, rec.v)) + '</span><span class="who">' + plLink(rec.pid, rec.name, isG) + '</span></p>' : '';
      var head = '<header class="lgx-bh' + (img ? ' tro' : '') + '">' + img + '<h3 id="' + id + '">' + esc(t(catKey(cat))) + '</h3>' + plaque + (B.ratio ? '<p class="rc-note">' + esc(t('rec.min_gp', [nf(P.minGp)])) + '</p>' : '') + '</header>';
      var row = function (x, cls) {
        var v = esc(fmtCatH(cat, x.v)), me = x.pid === HL && HL != null;
        return '<tr class="' + (x.src === 'act' ? 'mine ' : '') + (me ? 'is-me ' : '') + (cls || '') + '" data-src="' + x.src + '"' + (me ? ' aria-current="true"' : '') + '><td class="rk">' + nf(x.rk) + '</td><td class="nm" title="' + esc(x.name) + '">' + plLink(x.pid, x.name, isG, true) + onMark(x) + v24(x) + '</td>' +
          '<td class="tm">' + (x.team ? (preS(x.ts) != null ? chipHon(x.team, x.ts) : chip(x.team, true)) : '<span class="lg-dash" title="' + esc(t('ui.dash_hint')) + '">—</span>') + '</td><td class="v ro">' + (rec && x.v === rec.v ? '<span class="best">' + v + '</span>' : v) + '</td></tr>';
      };
      var body = B.shown.map(function (x) { return row(x); }).join('') +
        (B.tie ? '<tr class="tie"><td colspan="4">' + esc(t('rec.lg.tie_more', [nf(B.tie), fmtCatH(cat, B.tieV)])) + '</td></tr>' : '') +
        (shown.length ? '<tr class="gap"><td colspan="4">' + esc(t('rec.lg.mine_title')) + (more >= 1 ? ' (' + esc(t('rec.lg.mine_more', [nf(more)])) + ')' : '') + '</td></tr>' + shown.map(function (x) { return row(x, 'out'); }).join('') : '');
      var vh = hon ? '<abbr title="' + esc(t('rec.lg.col_times')) + '">' + esc(t('rec.lg.col_times', true)) + '</abbr>' : '<abbr title="' + esc(t(catKey(cat))) + '">' + esc(catShort(cat)) + '</abbr>';
      var th = '<thead><tr><th scope="col">' + ab('ui.rank') + '</th><th scope="col" class="nm">' + esc(t('col.player')) + '</th><th scope="col"><span class="vh">' + esc(t('col.team')) + '</span></th><th scope="col" class="ro v">' + vh + '</th></tr></thead>';
      var tbl = B.top.length ? '<table class="ft-stats rc-t lgx-t"><colgroup><col class="c-r"><col><col class="c-tm"><col class="c-v"></colgroup>' + th + '<tbody>' + body + '</tbody></table>' : '<p class="rc-none">' + esc(t('rec.lg.none')) + '</p>';
      B.keep = {}; B.shown.concat(shown).forEach(function (x) { if (x.src === 'act') B.keep[x.pid] = 1; });
      return '<section class="rc-board lgx-board" data-pos="' + pos + '" data-stat="' + cat + '" aria-labelledby="' + id + '">' + head + tbl + '</section>';
    }
    // écart et projection : un panneau pour les tableaux affichés (tes joueurs actifs montrés) ; honneurs : écart seulement
    function projPanel(pos, Bs) {
      var rows = [], isG = pos === 'G';
      Bs.forEach(function (B) { B.proj.filter(function (y) { return B.keep[y.x.pid]; }).forEach(function (y, i) { rows.push([B, i, y]); }); });
      if (!rows.length) return '';
      var anyStat = rows.some(function (r) { return !r[0].hon; }), anyHon = rows.some(function (r) { return r[0].hon; }), anyRatio = Bs.some(function (B) { return B.noProj; });
      var ns = function (n) { return n == null ? '' : n === '—' ? '—' : nf(n); };
      var th = '<thead><tr><th scope="col" class="nm">' + esc(t('col.player')) + '</th><th scope="col" class="tl">' + esc(t('rec.lg.cat')) + '</th><th scope="col">' + esc(t('ui.career')) + '</th><th scope="col">' + ab('rec.lg.col_rank_now') + '</th>' +
        '<th scope="col" title="' + esc(t('rec.lg.tip_gap')) + '">' + esc(t('rec.lg.col_gap', true)) + '</th><th scope="col" title="' + esc(t('rec.lg.tip_seas')) + '">' + esc(t('rec.lg.col_seas_rec', true)) + '</th><th scope="col" title="' + esc(t('rec.lg.tip_gap10')) + '">' + esc(t('rec.lg.col_gap10', true)) +
        '</th><th scope="col" title="' + esc(t('rec.lg.tip_seas')) + '">' + esc(t('rec.lg.col_seas_10', true)) + '</th><th scope="col" title="' + esc(t('rec.lg.col_pace', [LG.PROJ_N])) + '">' + esc(t('rec.lg.col_pace', true).split('{0}').join(LG.PROJ_N)) + '</th></tr></thead>';
      var body = rows.map(function (r) {
        var B = r[0], c = B.cat, y = r[2], x = y.x, f = function (v) { return fmtCatH(c, v); };
        return '<tr' + (r[1] === 0 ? ' class="c0"' : '') + ' data-stat="' + c + '"><td class="nm">' + plLink(x.pid, x.name, isG) + '</td><td class="cat">' + esc(t(catKey(c))) + '</td><td class="ro">' + esc(f(x.v)) + '</td><td class="ro">' + nf(x.rk) + '</td>' +
          '<td class="ro">' + (y.gR <= 0 ? '<span class="best">' + esc(t('rec.lg.is_rec')) + '</span>' : esc(f(y.gR))) + '</td><td class="ro">' + esc(ns(y.nR)) + '</td>' +
          '<td class="ro">' + (y.g10 == null ? '<span class="lg-in">' + esc(t('rec.lg.in_top')) + '</span>' : esc(f(y.g10))) + '</td><td class="ro">' + esc(ns(y.n10)) + '</td><td class="ro pace">' + (B.hon ? '' : esc(y.pace == null ? '—' : nf(y.pace, c.indexOf('seasons') === 0 ? 2 : 1))) + '</td></tr>';
      }).join('');
      return '<details class="lgx-proj"' + (state.proj ? ' open' : '') + ' data-fold="proj"><summary>' + IC.chev + '<span>' + esc(t('rec.lg.proj_title')) + '</span></summary><div class="ft-scroll" tabindex="0" role="region" aria-label="' + esc(t('rec.lg.proj_title')) + '"><table class="ft-stats lg-pt">' + th + '<tbody>' + body + '</tbody></table></div>' +
        (anyStat ? note(t('rec.lg.proj', [LG.PROJ_N])) : '') + (anyHon ? note(t('rec.lg.proj_hon')) : '') + (anyRatio ? note(t('rec.lg.proj_na')) : '') + note(t('rec.lg.how_gap')) + '</details>';
    }
    function playersView() {
      var pos = state.pos, fam = famOf(pos), F = LG.FAM[pos];
      var famOpt = function (f) { return '<option value="' + f[0] + '"' + (f[0] === fam ? ' selected' : '') + '>' + esc(t('rec.lg.fam.' + f[0]) + ' (' + f[1].map(catShort).join(', ') + ')') + '</option>'; };
      var og = function (lab, L) { return L.length ? '<optgroup label="' + esc(lab) + '">' + L.map(famOpt).join('') + '</optgroup>' : ''; };
      var tools = '<div class="fc-tools lgx-tools"><div class="fc-row">' + seg('pos', t('col.position'), LG.POSTS.map(function (p) { return [p, posName(p)]; }), pos) +
        '<label class="fc-fld"><span>' + esc(t('rec.lg.view')) + '</span><select class="fc-sel" data-ctl="fam">' + og(t('rec.lg.og_stats'), F.filter(function (f) { return f[0].indexOf('hon') !== 0; })) + og(t('nav.g.honors'), F.filter(function (f) { return f[0].indexOf('hon') === 0; })) + '</select></label></div></div>';
      var cats = LG.famCats(pos, fam), ix = cats.some(LG.isHon) ? honIx() : null, Bs = cats.map(function (c) { return LG.playerBoard(P, ix, pos, c); });
      var boards = cats.map(function (c, i) { return lboard(pos, c, Bs[i]); });
      var anyOn = Bs.some(function (B) { return B.shown.concat(B.out).some(function (x) { return x.st === 'active' && x.src !== 'act'; }); }), anySnap = Bs.some(function (B) { return B.shown.some(function (x) { return x.snap; }); });
      var anyMine = Bs.some(function (B) { return B.shown.concat(B.out).some(function (x) { return x.src === 'act'; }); });
      var hon = cats.some(LG.isHon), stat = cats.some(function (c) { return !LG.isHon(c); });
      var keyl = '<p class="rc-key lgx-key"><span><span class="best">123</span>' + esc(t('rec.lg.key_record')) + '</span>' + (anyMine ? '<span><span class="sw-mine" aria-hidden="true"></span>' + esc(t('rec.lg.key_mine')) + '</span>' : '') +
        (anyOn ? '<span><span class="lgx-on" aria-hidden="true"></span>' + esc(t('rec.lg.key_active')) + '</span>' : '') + (anySnap && SNAPY ? '<span><span class="lg-v24">' + esc(SNAPY) + '</span>' + esc(t('rec.lg.snap', [SNAPY])) + '</span>' : '') + '</p>';
      var notes = '<div class="lgx-notes">' + note(t('rec.lg.sub')) + (hon ? note(t('rec.lg.how_hon')) + note(t('rec.lg.proj_hon')) : '') + (stat ? note(t('rec.lg.how_merge', [SNAPY || '—'])) + note(t('rec.lg.how_dup', [SNAPY || '—'])) : '') + note(t('rec.how_rank')) + '</div>';
      return tools + keyl + '<div class="lgx-boards">' + boards.join('') + '</div>' + projPanel(pos, Bs) + notes;
    }

    // =========================== Équipes ===========================
    function tlist(R, m, best, recV, bySeason) {
      return '<table class="ft-stats rc-tt lg-tt"><colgroup><col class="c-r">' + (bySeason ? '<col class="c-s">' : '') + '<col><col class="c-v"></colgroup><tbody>' + R.rows.map(function (o) {
        var v = m.f(o.x), txt = esc(m.fmt(v)), isR = best && v === recV;
        return '<tr' + ((o.x.l || o.x.c) === MINE_LIN ? ' class="mine"' : '') + '><td class="rk">' + o.rk + '</td>' + (bySeason ? '<td class="s">' + ssLink(o.x.s, o.x.c) + '</td>' : '') + '<td class="tl">' + (bySeason ? chipTS(o.x.c, o.x.s) : chipLin(o.x.l || o.x.c)) + '</td><td>' + (isR ? '<span class="best">' + txt + '</span>' : txt) + '</td></tr>';
      }).join('') + (R.extra ? '<tr class="lg-more"><td></td><td colspan="' + (bySeason ? 3 : 2) + '">' + esc(t('rec.lt.ties', [nf(R.extra)])) + '</td></tr>' : '') + '</tbody></table>';
    }
    function tcard(id, k, items, m, bySeason, foot) {
      var B = LG.topK(items, m.f, m.low ? -1 : 1), W = LG.topK(items, m.f, m.low ? 1 : -1), recV = B.rows.length ? m.f(B.rows[0].x) : null;
      var name = '<h3>' + esc(t(k)) + (t(k, true) !== t(k) ? '<abbr title="' + esc(t(k)) + '">' + esc(t(k, true)) + '</abbr>' : '') + '</h3>';
      return '<section class="rc-tcard" data-stat="' + id + '">' + name + '<div class="rc-tpair"><div><h4>' + esc(t(bySeason ? 'rec.lt.best' : 'rec.tm.best')) + '</h4>' + tlist(B, m, true, recV, bySeason) + '</div><div><h4>' + esc(t(bySeason ? 'rec.lt.worst' : 'rec.tm.worst')) + '</h4>' + tlist(W, m, false, null, bySeason) + '</div></div>' + (foot || '') + '</section>';
    }
    function teamsView() {
      var SHL = root.FTSHELL, hq = SHL && SHL.search && root.location ? SHL.search(root.location.search || '') : '';   // revue 4g : lien vers Résultats › Classement › Historique
      var hist = SHL ? '<a class="ft-xlink" data-to="results.standings" href="results.html' + hq + '#standings/history">' + esc(t('std.h.title')) + SHL.icon('go') + '</a>' : '';
      var tools = '<div class="fc-tools"><div class="fc-row">' + sel('scope', t('card.scope'), SCOPES.map(function (s) { return [s[0], t(RCS.SCOPE_LBL[s[0]] || s[0])]; }), state.scope, 'era') + hist + '</div></div>';
      var sc = SCOPES.filter(function (x) { return x[0] === state.scope; })[0] || SCOPES[0], seas = LG.scopeSeasons(H, sc);
      if (!seas.length) return tools + '<div class="ft-empty" role="status" data-state="noera">' + IC.empty + '<p class="lead">' + esc(t('card.t_noera_lead')) + '</p><p>' + esc(t('rec.lt.none')) + '</p>' + (state.scope !== 'all' ? '<button type="button" class="btn" data-ctl="scope" data-v="all">' + esc(t('card.noscope_go')) + '</button>' : '') + '</div>';
      var rng = t('ui.season_range', [sl(seas[0]), sl(seas[seas.length - 1])]), T = LG.teamStats(H, seas), I = function (v) { return nf(v); }, FIRST = H.first;
      var hasH = T.anyHist, hasF = T.anyFr, frScope = sc[3] === 'franchise';
      var h = (frScope ? note(t('rec.lt.scope_note', [sl(FIRST)])) : '') + note(t('rec.lt.sub')) + (hasH ? note(t('rec.lt.by_lineage')) : '') +
        '<p class="rc-key" style="margin:6px 0 0"><span><span class="best">123</span>' + esc(t('rec.lg.key_record')) + '</span><span><span class="lg-sw mine" aria-hidden="true"></span>' + esc(t('std.h.mine')) + '</span>' +
        (hasH && T.tl.some(function (o) { return o.gone; }) ? '<span><span class="lg-sw gone" aria-hidden="true"><span class="lg-gone"><span class="ft-team"><span class="tl"></span></span></span></span>' + esc(t('std.h.gone')) + '</span>' : '') + '</p>';
      h += '<section class="rc-grp" data-grp="season"><h2 class="rc-grp-h">' + esc(t('rec.lt.sec_season')) + '</h2><div class="rc-tcards">' +
        tcard('pts', 'stat.pts', T.ts, { f: function (x) { return x.pts; }, fmt: I }, true) + tcard('pct', 'stat.pts_pct', T.ts, { f: function (x) { return x.pct; }, fmt: d3 }, true) +
        tcard('w', 'stat.w', T.ts, { f: function (x) { return x.w; }, fmt: I }, true) + '</div>' + (hasH ? note(t('rec.lt.min_gp')) : '') + '</section>';
      // rang : rang relatif (rang ÷ taille de la ligue) dès qu'une saison réelle est dans la portée, sinon rang moyen
      var SR = LG.sizeRange(H, seas), relC = hasH ? tcard('rel', 'std.h.rel', T.tl, { f: function (x) { return x.relv; }, fmt: function (v) { return nf(v, 2); }, low: 1 }, false, note(t('rec.lt.rel_note', [nf(SR[0]), nf(SR[1])])))
        : tcard('mean', 'std.h.mean', T.tl, { f: function (x) { return x.mean; }, fmt: function (v) { return nf(v, 1); }, low: 1 }, false);
      h += '<section class="rc-grp" data-grp="team"><h2 class="rc-grp-h">' + esc(t('rec.lt.by_team_g', [rng])) + '</h2><div class="rc-tcards">' + relC +
        tcard('series', 'rec.lt.series_won', T.tl, { f: function (x) { return x.sw; }, fmt: I }, false, hasH ? note(hasF ? t('rec.lt.series_pre', [sl(FIRST)]) : t('rec.lt.series_none', [sl(FIRST)])) : '') +
        tcard('apps', 'rec.lt.apps', T.tl, { f: function (x) { return x.app; }, fmt: I }, false) + '</div></section>';
      // Coupes et finales par lignée : coupes réelles de toute l'histoire (toujours, quelle que soit la 1re saison : décision de Gabriel, 2026-12-07),
      // mode franchise ; total = coupes réelles d'avant la franchise + mode franchise (sans chevauchement : il n'est pas la somme des deux colonnes)
      var C = LG.cupTable(T.tl), split = hasH && hasF;
      var cols = split ? '<col class="c-t"><col class="c-n"><col class="c-n"><col class="c-n"><col class="c-n"><col class="c-n"><col class="c-y"><col class="c-b">' : '<col class="c-t"><col class="c-n"><col class="c-n"><col class="c-n"><col class="c-y"><col class="c-b">';
      var thc = split ? '<th scope="col" title="' + esc(t('rec.lt.cups_real_tip', [sl(FIRST)])) + '">' + esc(t('rec.lt.cups_real')) + '</th><th scope="col">' + esc(t('rec.lt.cups_fr')) + '</th><th scope="col" class="tot">' + esc(t('rec.lt.cups_tot')) + '</th>' : '<th scope="col">' + esc(t('rec.lt.cups')) + '</th>';
      var num = function (v, b) { return v ? (b ? '<b>' + nf(v) + '</b>' : nf(v)) : '<span class="z">0</span>'; };
      var cupT = '<div class="ft-scroll lg-cupwrap"><table class="ft-stats lg-cups' + (split ? ' split' : '') + '"><colgroup>' + cols + '</colgroup><thead>' + (split ? '<tr class="lg-cups-g"><th></th><th scope="colgroup" colspan="3">' + esc(t('rec.lt.cups')) + '</th><th colspan="4"></th></tr>' : '') +
        '<tr><th scope="col">' + esc(t('col.team')) + '</th>' + thc + '<th scope="col" title="' + esc(t('rec.lt.finals_tip')) + '">' + esc(t('rec.lt.finals')) + '</th><th scope="col">' + esc(t('rec.lt.lost')) + '</th><th scope="col">' + esc(t('rec.lt.last_cup')) + '</th><th scope="col" class="tl" aria-hidden="true"></th></tr></thead><tbody>' +
        C.withF.map(function (o) {
          var bar = ''; for (var i = 0; i < o.fin; i++) bar += '<i class="' + (i < (split ? o.cupsH : o.cups) ? 'c' : i < o.cups ? 'c f2' : 'f') + '"></i>';
          return '<tr' + (o.l === MINE_LIN ? ' class="mine"' : '') + ' data-t="' + esc(o.l) + '"><td><span class="lg-tcell">' + chipLin(o.l, true) + '<span class="lg-tnm">' + esc(linName(o.l)) + '</span>' + (o.gone ? '<span class="lg-span">' + esc(linSpan(o.l)) + '</span>' : '') + '</span></td>' +
            (split ? '<td class="v">' + num(o.real) + '</td><td class="v">' + num(o.cupsF) + '</td><td class="v tot">' + num(o.cups, true) + '</td>' : '<td class="v">' + num(o.cups, true) + '</td>') +
            '<td>' + nf(o.fin) + '</td><td>' + nf(o.fin - o.cups) + '</td><td>' + (o.last ? ssLink(o.last, o.l === MINE_LIN ? MINE : null) : '—') + '</td><td class="tl"><span class="lg-cbar' + (C.maxF > 30 ? ' sm' : '') + '" aria-hidden="true">' + bar + '</span></td></tr>';
        }).join('') + '</tbody></table></div>';
      var ckey = '<p class="rc-key lg-ckey"><span><span class="lg-cbar" aria-hidden="true"><i class="c"></i></span>' + esc(split ? t('rec.lt.cups_pre') : t('rec.lt.cups')) + '</span>' + (split ? '<span><span class="lg-cbar" aria-hidden="true"><i class="c f2"></i></span>' + esc(t('rec.lt.cups_fr')) + '</span>' : '') + '<span><span class="lg-cbar" aria-hidden="true"><i class="f"></i></span>' + esc(t('rec.lt.lost')) + '</span></p>';
      var nn = seas.filter(function (s) { return H.po[s] && H.po[s].early && H.po[s].early.champ; }).map(function (s) { return H.po[s].early.champ + ' (' + sl(s) + ')'; });
      cupT = ckey + cupT + (split ? note(t('rec.lt.cups_tot_note', [sl(FIRST)])) : '') + (nn.length ? note(t('rec.lt.non_nhl_cups', [nn.join(', ')])) : '') + (seas.indexOf(1918) >= 0 ? note(t('std.h.cancelled_note')) : '') +
        (C.noF.length ? note(plural('rec.lt.no_final', C.noF.length, [nf(C.noF.length), C.noF.join(', ')])) : '');
      h += '<section class="rc-grp" data-grp="cups"><h2 class="rc-grp-h">' + esc(t('rec.lt.by_team')) + '</h2>' + cupT + '</section>';
      // champions par saison (toute la portée) ; saison réelle : ligne simple (joueurs non suivis, résultat de la finale non importé) ;
      // finale annulée (1918-19), champion hors LNH, lock-out (2004-05)
      var list = LG.champions(H, seas).map(function (x) {
        var s = x.s; if (x.lockout) return '<li class="lg-void"><div class="lg-row"><span class="s">' + esc(sl(s)) + '</span><span class="ch">' + esc(t('std.h.lockout')) + '</span></div></li>';
        var E = x.early || {};
        var champ = E.cancelled ? '<span class="lg-txt cx">' + esc(t('std.h.cancelled')) + '</span>' : E.champ ? IC.cup + '<span class="lg-tnm">' + esc(E.champ) + '</span><span class="lg-nn">' + esc(t('std.h.non_nhl')) + '</span>' : IC.cup + chipTS(x.champ, s, true) + '<span class="lg-tnm">' + esc(tnameS(x.champ, s)) + '</span>';
        var fin = x.fin ? chipTS(x.fin, s, true) + '<span class="lg-tnm">' + esc(tnameS(x.fin, s)) + '</span>' : E.fin ? '<span class="lg-tnm">' + esc(E.fin) + '</span><span class="lg-nn">' + esc(t('std.h.non_nhl')) + '</span>' : '—';
        var lin = function (c) { return c && H.by[s][c] ? H.by[s][c].lin : null; }, mine = MINE_LIN && (lin(x.champ) === MINE_LIN || lin(x.fin) === MINE_LIN);
        if (x.hist) return '<li' + (mine ? ' class="mine"' : '') + '><div class="lg-row"><span class="s">' + esc(sl(s)) + '</span><span class="ch">' + champ + '</span><span class="fi">' + fin + '</span><span class="sc" title="' + esc(t('rec.lt.score_pre')) + '">—</span><span class="mb lg-dash">' + esc(t('rec.lt.roster_pre')) + '</span></div></li>';
        var M = (DATA.cupm || {})[s], n = M ? (M.G || []).length + (M.D || []).length + (M.F || []).length : 0, open = String(state.open) === String(s);
        var grp = function (g) { var L = (M && M[g]) || []; return L.length ? '<div class="lg-mg"><h4>' + esc(t('pre.grp_' + g)) + ' <span>' + nf(L.length) + '</span></h4><ul>' + L.map(function (y) { return '<li>' + plLink(y[1], y[0], g === 'G') + '</li>'; }).join('') + '</ul></div>' : ''; };
        return '<li' + (mine ? ' class="mine"' : '') + '><details data-season="' + s + '"' + (open ? ' open' : '') + '><summary><span class="s">' + esc(sl(s)) + '</span><span class="ch">' + champ + '</span>' +
          '<span class="fi">' + fin + '</span><span class="sc">' + esc(x.score ? x.score[0] + '-' + x.score[1] : '—') + '</span><span class="mb">' + (n ? IC.chev + esc(t('rec.lt.col_roster', true) + ' (' + nf(n) + ')') : esc(t('rec.lt.no_roster'))) + '</span></summary>' +
          (n ? '<div class="lg-members">' + grp('G') + grp('D') + grp('F') + '</div>' : '') + '</details></li>';
      }).join('');
      h += '<section class="rc-grp" data-grp="champs"><details class="lg-champs-d" data-fold="champs"' + (state.champs ? ' open' : '') + '><summary class="rc-grp-h">' + IC.chev + '<span>' + esc(t('rec.lt.champs')) + '</span></summary>' +
        '<div class="lg-champs-h" aria-hidden="true"><span>' + esc(t('ui.season')) + '</span><span>' + esc(t('col.champion')) + '</span><span>' + esc(t('col.finalist')) + '</span><span>' + esc(t('rec.lt.score')) + '</span><span></span></div><ol class="lg-champs">' + list + '</ol></details></section>';
      return tools + h;
    }

    // =========================== Temple de la renommée ===========================
    function trName(c) { return c === 'stanley_cup' ? t('card.hon_cup') : t('award.' + c); }
    function hofCols() {
      var sk = state.hp !== 'G', gk = !state.hp || state.hp === 'G', C = [];
      var m = function (x, isSk, i) { return { id: x[0], h: '<abbr title="' + esc(t('ret.tip_' + x[1])) + '">' + esc(t('ret.col_' + x[1])) + '</abbr>', v: function (r) { return r[x[0]] == null ? null : +r[x[0]]; }, f: nf, sk: isSk, gk: !isSk, gs: i === 0 }; };
      if (state.hc === 'car') {
        C.push({ id: 'gp', h: ab('stat.gp'), v: function (r) { return r.gp; }, f: nf });
        if (sk) C.push({ id: 'g', h: ab('stat.g'), v: function (r) { return r.g; }, f: nf, sk: 1, gs: 1 }, { id: 'a', h: ab('stat.a'), v: function (r) { return r.a; }, f: nf, sk: 1 }, { id: 'pts', h: ab('stat.pts'), v: function (r) { return r.pts; }, f: nf, sk: 1 }, { id: 'pm', h: ab('stat.plus_minus'), v: function (r) { return r.pm; }, f: sg, sk: 1 });
        if (gk) C.push({ id: 'w', h: ab('stat.w'), v: function (r) { return r.w; }, f: nf, gk: 1, gs: 1 }, { id: 'so', h: ab('stat.so'), v: function (r) { return r.so; }, f: nf, gk: 1 }, { id: 'sv', h: ab('stat.sv_pct'), v: function (r) { return r.sv; }, f: d3, gk: 1 }, { id: 'gaa', h: ab('stat.gaa'), v: function (r) { return r.gaa; }, f: function (v) { return nf(v, 2); }, gk: 1, low: 1 });
      } else if (state.hc === 'ms') {
        if (sk) MS_SK.forEach(function (x, i) { C.push(m(x, true, i)); });
        if (gk) MS_GK.forEach(function (x, i) { C.push(m(x, false, i)); });
      } else {
        C.push({ id: 'tr', h: esc(t('rec.hof.c_tr')), v: function (r) { return r.tr; }, f: null, tr: 1 });
        C.push({ id: 'allstar', h: '<abbr title="' + esc(t('ret.tip_h_allstar')) + '">' + esc(t('ret.col_h_allstar')) + '</abbr>', v: function (r) { return r.allstar; }, f: nf, gs: 1 });
      }
      return C;
    }
    function trophies(r) {
      var h = LG.TROPHIES.filter(function (c) { return r.hon[c]; }).map(function (c) {
        var n = r.hon[c], nm = trName(c);
        return '<span class="lg-tro" title="' + esc(t('rec.hof.trophy_n', [nm, nf(n)])) + '">' + (TROPHY[c] ? '<img src="' + TROPHY[c] + '" alt="">' : '') + '<span class="vh">' + esc(nm) + '</span>' + (n > 1 ? '<b>×' + n + '</b>' : '') + '</span>';
      }).join('');
      return h || '<span class="lg-dash">—</span>';
    }
    function hofView() {
      if (!HOF.length && !PRE.length) return '<div class="ft-empty" role="status" data-state="empty">' + IC.empty + '<p class="lead">' + esc(t('rec.hof.empty_lead')) + '</p><p>' + esc(t('rec.hof.empty_body')) + '</p><a class="btn primary" href="honors.html#hof_induct">' + esc(t('rec.hof.empty_go')) + '</a></div>';
      var years = {}, tms = {}; HOF.forEach(function (r) { years[r.hof] = 1; if (r.team) tms[r.team] = 1; });
      var ht = state.hm ? MINE : state.ht;
      var tools = '<div class="fc-tools"><div class="fc-row">' +
        sel('hy', t('rec.hof.f_year'), [['', t('rec.hof.all_years')]].concat(Object.keys(years).sort().reverse().map(function (y) { return [y, y]; })), state.hy, 'short') +
        seg('hp', t('col.position'), [['', t('pl.all')], ['F', t('cup.grp_F')], ['D', t('cup.grp_D')], ['G', t('cup.grp_G')]], state.hp) +
        sel('ht', t('col.team'), [['', t('rec.hof.all_teams')]].concat(Object.keys(tms).sort(function (a, b) { return tname(a).localeCompare(tname(b), loc()); }).map(function (c) { return [c, tname(c)]; })), ht || '', '') +
        (MINE ? '<div class="fc-fld"><span aria-hidden="true">&nbsp;</span><button type="button" class="lg-tog" data-ctl="hm" data-v="1" aria-pressed="' + state.hm + '"><span class="box" aria-hidden="true"></span>' + esc(t('rec.hof.mine')) + '</button></div>' : '') +
        '<span class="rc-sep" aria-hidden="true"></span>' + seg('hc', t('rec.hof.cols'), [['car', t('ui.career')], ['ms', t('rec.hof.c_ms')], ['tr', t('rec.hof.c_tr')]], state.hc) + '</div></div>';
      var rows = HOF.filter(function (r) { return (!state.hy || String(r.hof) === state.hy) && (!state.hp || r.grp === state.hp) && (!ht || r.team === ht); });
      var C = hofCols(), sc = C.filter(function (c) { return c.id === state.hs; })[0];
      var key = state.hs === 'name' ? function (r) { return r.name; } : state.hs === 'year' || !sc ? function (r) { return r.hof; } : sc.v, dir = state.hd === 'asc' ? 1 : -1;
      rows.sort(function (a, b) { var x = key(a), y = key(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y, loc()) : x - y) * dir || b.hof - a.hof || a.name.localeCompare(b.name); });
      var best = {}; C.forEach(function (c) { var v = null; rows.forEach(function (r) { var x = c.v(r); if (x != null && (c.sk ? r.grp !== 'G' : c.gk ? r.grp === 'G' : true) && (v == null || (c.low ? x < v : x > v))) v = x; }); best[c.id] = v; });
      var hsOn = state.hs === 'year' || state.hs === 'name' || !!sc;
      var sth = function (id, html, cls) { var on = (hsOn ? state.hs : 'year') === id; return '<th scope="col" class="' + (cls || '') + '" data-sort="' + id + '"' + (on ? ' aria-sort="' + (state.hd === 'asc' ? 'ascending' : 'descending') + '"' : '') + '><button type="button" data-ctl="hs" data-v="' + id + '">' + html + (on ? IC.sort : '') + '</button></th>'; };
      var th = '<tr>' + sth('year', '<abbr title="' + esc(t('rec.hof.f_year')) + '">' + esc(t('rec.hof.col_year', true)) + '</abbr>', 'tl') + sth('name', esc(t('col.player')), 'nm') + '<th scope="col" class="tl">' + ab('col.position') + '</th><th scope="col" class="tl" title="' + esc(t('rec.hof.team_tip')) + '">' + esc(t('col.team', true)) + '</th><th scope="col">' + ab('col.retired_season') + '</th>' +
        C.map(function (c) { return c.tr ? '<th scope="col" class="tl gs">' + c.h + '</th>' : sth(c.id, c.h, 'ro' + (c.gs ? ' gs' : '')); }).join('') + '</tr>';
      var body = rows.map(function (r) {
        return '<tr' + (r.team && r.team === MINE ? ' class="mine"' : '') + '><td class="tl yr">' + esc(r.hof) + '</td><td class="nm">' + plLink(r.pid, r.name, r.grp === 'G') + '</td><td class="tl st">' + esc(t('pc.' + r.pos, true)) + '</td><td class="tl">' + (r.team ? chip(r.team) : '<span class="lg-dash">—</span>') + '</td><td class="y">' + esc(sl(r.season)) + '</td>' +
          C.map(function (c) {
            if (c.tr) return '<td class="tl gs lg-trc">' + trophies(r) + '</td>';
            if ((c.sk && r.grp === 'G') || (c.gk && r.grp !== 'G')) return '<td class="lg-na' + (c.gs ? ' gs' : '') + '" title="' + esc(t('rec.hof.na')) + '"><span class="vh">' + esc(t('rec.hof.na')) + '</span></td>';
            var v = c.v(r), txt = v == null ? '—' : c.f(v);
            return '<td class="ro' + (c.gs ? ' gs' : '') + (v == null ? ' nil' : '') + (v === 0 && state.hc === 'ms' ? ' z' : '') + '">' + (v != null && v === best[c.id] && state.hc === 'car' ? '<span class="best">' + esc(txt) + '</span>' : esc(txt)) + '</td>';
          }).join('') + '</tr>';
      }).join('');
      var tbl = rows.length ? '<div class="ft-scroll lg-hofwrap" tabindex="0" role="region" aria-label="' + esc(t('rec.hof.since')) + '"><table class="ft-stats lg-hof c-' + state.hc + '"><thead>' + th + '</thead><tbody>' + body + '</tbody></table></div>' : '<p class="rc-none">' + esc(t(HOF.length ? 'rec.hof.none' : 'rec.hof.empty_body')) + '</p>';
      var since = '<section class="rc-grp" data-grp="since"><h2 class="rc-grp-h">' + esc(t('rec.hof.since')) + ' <span class="lg-cnt">' + esc(plural('rec.hof.count', rows.length, [nf(rows.length)])) + '</span></h2>' + note(t('rec.hof.since_sub')) + tbl + '</section>';
      // avant la franchise : joueurs seulement (hall_of_fame, category = 'player'), liste compacte repliée par défaut
      var preBody = PRE.length ? '<p class="rc-note">' + esc(t('rec.hof.before_sub')) + '</p><ol class="lg-pre">' + PRE.slice().reverse().map(function (x) { return '<li><span class="y">' + esc(x.year) + '</span><span class="n">' + esc(x.name) + '</span></li>'; }).join('') + '</ol>'
        : '<div class="ft-empty lg-pre-empty" role="status" data-state="pre-empty">' + IC.empty + '<p class="lead">' + esc(t('rec.hof.before_empty_lead')) + '</p><p>' + esc(t('rec.hof.before_empty_body')) + '</p></div>';
      var before = '<section class="rc-grp" data-grp="before"><details class="lg-champs-d" data-fold="pre"' + (state.pre ? ' open' : '') + '><summary class="rc-grp-h">' + IC.chev + '<span>' + esc(t('rec.hof.before')) + ' <span class="lg-cnt">' + esc(plural('rec.hof.count', PRE.length, [nf(PRE.length)])) + '</span></span></summary>' + preBody + '</details></section>';
      return tools + since + before;
    }

    // ---------- page ----------
    var EMPTY = { players: function () { return !P.snap.length && !P.ret.length && !Object.keys(P.act).length; }, teams: function () { return !H.seasons.length; } };   // Temple vide : message de hofView()
    function emptyView() { return '<div class="ft-empty" role="status" data-state="empty">' + IC.empty + '<p class="lead">' + esc(t('rec.lg.empty_lead')) + '</p><p>' + esc(t('rec.lg.empty_body')) + '</p><a class="btn primary" href="results.html#standings">' + esc(t('rec.lg.empty_go')) + '</a></div>'; }
    function errorView() { var k = state.tab === 'hof' ? 'rec.hof.' : 'rec.lg.'; return '<div class="ft-msg" data-kind="err" data-state="error" role="alert">' + IC.err + '<div><b>' + esc(t(k + 'err_lead')) + '</b><br>' + esc(t(k + 'err_body')) + '</div><div class="acts"><button type="button" class="btn" data-sb="pull">' + esc(t('card.retry')) + '</button></div></div>'; }
    function header() {
      var f = DATA.franchise || {};
      return SH.pageHeader(TEAMS[f.code] ? tname(f.code) : (f.name || ''), t('nav.g.league_records'), state.lang, t('ui.language'));
    }
    function view() {
      if (TABS.indexOf(state.tab) < 0) state.tab = 'players';
      var body;
      if (DATA.__lite) body = '';
      else if (DATA.missing) body = errorView();
      else if (EMPTY[state.tab] && EMPTY[state.tab]()) body = emptyView();
      else body = state.tab === 'teams' ? teamsView() : state.tab === 'hof' ? hofView() : playersView();
      return header() + '<main class="rc lg-page" data-tab="' + esc(state.tab) + '">' + (FTP ? FTP.panel(t, esc, sync, { noPush: true }) : '') + body + '</main>';
    }
    // actions (délégation de la page) : retourne le sélecteur à qui rendre le focus après le dessin, ou null si rien n'a changé
    function act(ds) {
      var c = ds.ctl, v = ds.v;
      if (c === 'pos') { if (LG.POSTS.indexOf(v) < 0) return null; state.pos = v; return '[data-ctl="pos"][data-v="' + v + '"]'; }
      if (c === 'hp' || c === 'hc') { state[c] = (CHO_OK[c].indexOf(v) >= 0 ? v : CHO_OK[c][0]); return '[data-ctl="' + c + '"][data-v="' + v + '"]'; }
      if (c === 'scope') { state.scope = v; return 'select[data-ctl="scope"]'; }
      if (c === 'hm') { state.hm = !state.hm; if (state.hm) state.ht = ''; return '[data-ctl="hm"]'; }
      if (c === 'hs') { if (state.hs === v) state.hd = state.hd === 'asc' ? 'desc' : 'asc'; else { state.hs = v; state.hd = v === 'name' ? 'asc' : 'desc'; } return '[data-ctl="hs"][data-v="' + v + '"]'; }
      return null;
    }
    function choose(ctl, value) {
      if (ctl === 'fam') { if (!LG.FAM[state.pos].some(function (f) { return f[0] === value; })) return null; state.fam[state.pos] = value; return 'select[data-ctl="fam"]'; }
      if (ctl === 'scope') { if (!SCOPES.some(function (s) { return s[0] === value; })) return null; state.scope = value; return 'select[data-ctl="scope"]'; }
      if (ctl === 'hy') { state.hy = value || ''; return 'select[data-ctl="hy"]'; }
      if (ctl === 'ht') { state.ht = value || ''; state.hm = false; return 'select[data-ctl="ht"]'; }
      return null;
    }
    // sections repliables : l'état suit le navigateur (pas de nouveau dessin)
    function fold(name, open, season) {
      if (name === 'champs' || name === 'pre' || name === 'proj') { state[name] = !!open; saveChoices(); return; }
      if (season != null) state.open = open ? String(season) : (String(state.open) === String(season) ? '' : state.open);
    }
    restoreChoices();
    return { sync: sync, state: state, view: view, act: SH.keepChoices(act, saveChoices), choose: SH.keepChoices(choose, saveChoices), fold: fold, t: t, P: P };
  }

  // nom réduit d'un joueur pour une case trop étroite (dernier recours avant « … ») : prénom → initiale ; prénom composé avec trait
  // d'union → initiales avec trait d'union (« Jean-Sébastien Giguère » → « J.-S. Giguère », « Jonathan Marchessault » → « J. Marchessault »)
  function shortName(name) {
    var s = String(name || '').trim(), i = s.indexOf(' '); if (i <= 0) return s;
    var first = s.slice(0, i), ini = first.split('-').filter(Boolean).map(function (p) { return p.charAt(0).toUpperCase() + '.'; }).join('-');
    return ini + ' ' + s.slice(i + 1).trim();
  }
  // noms longs des tableaux compacts (table.lgx-t td.nm), après chaque dessin et chaque changement de largeur. Lectures groupées puis écritures :
  // 1) nom complet, taille normale ; 2) case qui déborde → .fit (12 px, --fs-1) ; 3) déborde encore → prénom en initiale ; 4) sinon « … » (CSS).
  // Le nom complet reste dans le title de la case.
  function fitNames(rootEl) {
    var cs = [].slice.call(rootEl.querySelectorAll('table.lgx-t td.nm')); if (!cs.length) return;
    var over = function (c) { return c.scrollWidth > c.clientWidth + 0.5; };
    cs.forEach(function (c) { var n = c.querySelector('.pn'); c.classList.remove('fit', 'ini'); if (n && c.title && n.textContent !== c.title) n.textContent = c.title; });
    var o1 = cs.filter(over); o1.forEach(function (c) { c.classList.add('fit'); });
    var o2 = o1.filter(over); o2.forEach(function (c) { var n = c.querySelector('.pn'); if (n && c.title) { n.textContent = shortName(c.title); c.classList.add('ini'); } });
  }
  var api = { makeApp: makeApp, shortName: shortName, fitNames: fitNames };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTLGUI = api;

  // ---------- montage dans la page ----------
  if (typeof document !== 'undefined' && document.getElementById('data') && root.FTLM && root.FT_PAGE && root.FT_PAGE.group === 'league_records') {
    var DATA = JSON.parse(document.getElementById('data').textContent), rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); } };
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeApp(d, st || ls); }, assemble: FTLIVE.assembleLeagueRecords });
    var app = function () { return host.app(); };
    rootEl.addEventListener('click', function (e) {
      var a = app(); if (!a) return;
      var b = e.target.closest('button'); if (b && b.dataset.lang) { a.state.lang = b.dataset.lang; host.draw('[data-lang="' + b.dataset.lang + '"]'); return; }
      var x = e.target.closest('button[data-ctl]'); if (!x || !x.dataset) return;
      var sel = a.act(Object.assign({}, x.dataset)); if (sel) host.draw(sel);
    });
    rootEl.addEventListener('change', function (e) { var a = app(), x = e.target; if (!a || x.tagName !== 'SELECT' || !x.dataset.ctl) return; var sel = a.choose(x.dataset.ctl, x.value); if (sel) host.draw(sel); });
    rootEl.addEventListener('toggle', function (e) { var a = app(), d = e.target; if (!a || !d || d.tagName !== 'DETAILS') return; a.fold(d.getAttribute('data-fold'), d.open, d.getAttribute('data-season')); }, true);
    rootEl.addEventListener('keydown', SH.segKey);   // flèches dans les pilules
    // noms longs : après chaque dessin (contenu de #app remplacé) et chaque changement de largeur, une fois par image
    var fitQ = false, fitNow = function () { if (fitQ) return; fitQ = true; (root.requestAnimationFrame || setTimeout)(function () { fitQ = false; fitNames(rootEl); }); };
    if (root.MutationObserver) new MutationObserver(fitNow).observe(rootEl, { childList: true });
    if (root.ResizeObserver) { var lastW = 0; new ResizeObserver(function (en) { var w = en[0] && en[0].contentRect ? Math.round(en[0].contentRect.width) : 0; if (w !== lastW) { lastW = w; fitNow(); } }).observe(rootEl); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNow);
    host.start();
  }
})(typeof window !== 'undefined' ? window : this);
