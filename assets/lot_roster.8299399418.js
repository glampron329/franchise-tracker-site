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

;/* Événements de la saison : règles de validation et valeurs calculées (sans interface, testable avec Node). */
(function (root) {
  var HO = root.FTHOMO || (typeof require !== 'undefined' ? require('../connect/homonym_ui.js') : null);   // joueurs homonymes
  var ST = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);   // âge au 31 décembre (ageAtDec31)
  var FP = root.FTPOS || (typeof require !== 'undefined' ? require('../connect/ft_pos.js') : null);   // postes, groupes et types de joueur
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);   // libellé de saison
  var FSC = root.FTS || (typeof require !== 'undefined' ? require('../season/season_core.js') : null);   // règle de l'onglet Cotes (validateRatings), seule définition
  var POS = FP.POSITIONS, PTYPES = FP.PTYPES, GROUP_OF = FP.GROUP;
  // poste secondaire : un attaquant ne peut être que C, LW ou RW (autre que son poste), un défenseur que LD ou RD ; un gardien n'en a pas
  function secondaryOptions(pos) { var g = GROUP_OF[pos]; if (!g || g === 'G') return []; return POS.filter(function (x) { return GROUP_OF[x] === g && x !== pos; }); }
  var MOVES = ['injury', 'call_up', 'send_down', 'waiver_claim'];
  var EVENTS = ['entry_level', 'rfa_extension', 'ufa_extension', 'free_agent', 'acquired', 'traded_for', 'buy_out', 'release'];
  var NO_TERMS = ['buy_out', 'release'];                     // rachat et libération : pas de type, de nombre d'années, de première saison, de salaire ni de clause
  var ACTIVE_ONLY = ['rfa_extension', 'ufa_extension', 'buy_out', 'release'];   // événements qui visent un joueur déjà avec l'équipe
  // case « Contrat LCH » permise seulement pour ces types (même liste que ft_private.chl_contract_allowed, migration 103 ; acquired :
  // joueur de l'effectif de départ, décision du 2026-11-30) et seulement sur un contrat à deux volets : un volet ou type vide → val.chl_one_way
  var CHL_TYPES = ['entry_level', 'traded_for', 'acquired'], CHL_AGE = 20, MAX_CONTRACTS = 50;
  var NTC_N = [4, 8, 10, 12, 16, 20, 24, 29];
  // clauses possibles pour chaque année d'un contrat à un volet : NMC, NTC, M-NTC-n, et les combinaisons NMC | M-NTC-n
  var CLAUSES = ['NMC', 'NTC'].concat(NTC_N.map(function (n) { return 'M-NTC-' + n; })).concat(NTC_N.map(function (n) { return 'NMC | M-NTC-' + n; }));
  var isDate = ST.isDate;
  // saison d'une date (frontière du 16 septembre ; first : 1re saison de la franchise) : connect/ft_stats.js, seule règle
  function seasonOf(d, first) { return ST.seasonOf(d, first); }
  // ≠ FTSTATS.num : une chaîne de blancs donne 0 dans les saisies du mode franchise ; vide dans l'historique (hist_ui parse) — décision de Gabriel du 2026-12-08
  function num(v) { return v === null || v === undefined || v === '' || isNaN(v) ? null : +v; }
  function A(c, level, k, p) { return { c: c, level: level, k: k, p: p || [] }; }
  var sl = FS.label;
  // âge en années révolues à une date (FTSTATS.ageOn, comme DATEDIF de l'Excel ; décision de Gabriel du 2026-12-08) : l'âge s'il est hors de [lo, hi],
  // 0 si la naissance suit la date, sinon false (rien à signaler). Arrivée : 16 à 45 ans (validateNewPlayer, events_ui). Même règle au repêchage
  // (season_core.js, 17 à 22 ans au 27 juin, écrite sur place : season_core ne charge pas events_core).
  function ageWarn(birth, date, lo, hi) { var a = ST.ageOn(birth, date); return a === null ? 0 : a < lo || a > hi ? a : false; }
  // début d'un contrat (start_on) : le plus tard de la signature et du 1er juillet de la 1re saison, pour tous les types, comme l'Excel (Contracts!R ;
  // décision de Gabriel du 2026-12-08). Seule définition JS (Effectif › Contrats, Point de départ) ; jumeaux : import_xlsm.py (fix_contracts),
  // db/supabase/122_contract_start_rule.sql (ft_private.contract_fix_rows).
  function contractStart(signed, first) { var j = first + '-07-01'; return signed > j ? signed : j; }
  function addDays(d, n) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

  // ---- mouvements et blessures ----
  // joueurs actifs avec l'équipe à une date : l'arrivée est avant ou le jour même, le départ après ou le jour même (ou aucun départ)
  function activeAt(stints, pid, d) { return (stints || []).some(function (x) { return x[0] === pid && x[1] <= d && (x[2] == null || x[2] >= d); }); }
  // matchs manqués sur blessure : matchs du calendrier strictement après la date de blessure et strictement avant la date de retour
  // (réglé sur les 362 blessures déjà enregistrées : concordance complète)
  function missedGames(dates, inj, ret) { if (!dates || !isDate(inj) || !isDate(ret) || ret < inj) return null; return dates.filter(function (d) { return d > inj && d < ret; }).length; }
  function validateMove(r, ctx) {
    var out = [];
    if (!isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (!r.pid) out.push(A('pid', 'err', 'val.player_missing'));
    if (!r.move) out.push(A('move', 'err', 'val.required'));
    if (r.pid && isDate(r.date) && ctx.stints && !activeAt(ctx.stints, r.pid, r.date)) out.push(A('pid', 'err', 'val.player_not_active'));
    if (r.move !== 'injury' && r.ret) out.push(A('ret', 'err', 'val.ret_only_injury'));
    if (r.move !== 'send_down' && (r.claimed === 'yes' || r.claimed === 1 || r.claimed === '1')) out.push(A('claimed', 'err', 'val.claimed_only_send_down'));
    if (r.move === 'injury') {
      if (r.ret && !isDate(r.ret)) out.push(A('ret', 'err', 'val.date_format'));
      else if (r.ret && isDate(r.date) && r.ret < r.date) out.push(A('ret', 'err', 'val.return_before_date'));
      else if (r.ret && isDate(r.date) && r.ret === r.date) out.push(A('ret', 'warn', 'val.return_same_day'));
      if (!r.ret) out.push(A('ret', 'warn', 'val.return_missing'));
      if (ctx.injuriesOf && r.pid && isDate(r.date)) { var end = isDate(r.ret) && r.ret >= r.date ? r.ret : '9999-12-31'; if (ctx.injuriesOf(r.pid, r.id).some(function (o) { return o.date <= end && (o.ret || '9999-12-31') >= r.date; })) out.push(A('date', 'err', 'val.injury_overlap')); }
      // matchs manqués : calculés d'après le calendrier de la saison
      if (isDate(r.date) && ctx.scheduleOf) {
        var sc = ctx.scheduleOf(seasonOf(r.date, ctx.first)), n = ctx.gamesPerSeason || 82;
        if (!sc || !sc.length) out.push(A('games', 'warn', 'val.schedule_missing'));
        else if (sc.length < n) out.push(A('games', 'warn', 'val.schedule_incomplete', [sc.length, n]));
        else if (isDate(r.ret) && r.ret > sc[sc.length - 1]) out.push(A('games', 'warn', 'val.return_after_season'));
        if (isDate(r.ret) && isDate(r.date) && seasonOf(r.ret, ctx.first) !== seasonOf(r.date, ctx.first)) out.push(A('ret', 'warn', 'val.return_other_season'));
      }
    }
    if (isDate(r.date) && ctx.currentSeason !== undefined && Math.abs(seasonOf(r.date, ctx.first) - ctx.currentSeason) > 1) out.push(A('date', 'warn', 'val.date_far'));
    // rappel ou blessure d'un joueur actuellement en LCH (ctx.inChl : analysis/roster_core.js:levelMap) : avertissement seulement, le mouvement reste possible (décision du 2026-11-30)
    // (un admissible aligné en LNH dès l'ouverture n'est pas en LCH : pas d'avertissement)
    if ((r.move === 'call_up' || r.move === 'injury') && r.pid && isDate(r.date) && ctx.inChl && ctx.inChl(r.pid, r.date, r.id)) out.push(A('pid', 'warn', 'val.chl_recall'));
    return out;
  }
  // ---- LCH (migration 103) ----
  // admissible à la LCH la saison A : case cochée, naissance connue, moins de 20 ans au 31 décembre A (copie de ft_private.chl_eligible,
  // utilisée seulement pour les contrats saisis et pas encore envoyés ; les contrats enregistrés : v_contract_year_level.chl_eligible, clé t des données)
  function chlEligible(chl, birth, season) { var a = ST.ageAtDec31(birth, season); return !!chl && a !== null && a < CHL_AGE; }
  // limite de 50 contrats pour la saison S : définition de référence analysis/roster_core.js:summary().limit (contrats des joueurs au
  // niveau LNH ou LAH ; LCH et Droits exclus). Ici, à la saisie : contrats avec termes dont la 1re saison est S ou avant et qui sont
  // encore en vigueur à la date de référence ref (fin, bornée au départ, le ref ou après ; ref = 1er juillet de S par défaut) ; un joueur
  // en LCH à ref n'est pas compté : opts.inChl(joueur, ref, S) donne son niveau (seule règle : analysis/roster_core.js:levelMap, appelée par
  // events_ui.js) ; sans joueur lié (nouveau joueur) ou sans opts.inChl : règle de base de levelMap, en LCH s'il est admissible pour S
  // (o.chl : ses saisons admissibles). Un joueur compte une fois (key). list : [{ key, pid, first, years, end, chl }]. Renvoie { n, keys }.
  function contractsIn(list, S, ref, opts) {
    ref = ref || S + '-07-01'; opts = opts || {}; var keys = {}, n = 0;
    (list || []).forEach(function (o) { var f = num(o.first), y = num(o.years); if (f === null || y === null || y < 1 || f > S) return;
      var end = o.end || (f + y) + '-06-30'; if (end < ref || keys[o.key]) return;
      if (o.pid != null && opts.inChl ? opts.inChl(o.pid, ref, S) : (o.chl || []).indexOf(S) >= 0) return;
      keys[o.key] = 1; n++; });
    return { n: n, keys: keys };
  }

  // ---- contrats ----
  // Dernière saison et date de fin d'un contrat (règle : FTSTATS.contractEnd, décision du 2026-12-02).
  // saved : le contrat enregistré { first, years, planned_end_on } ; s'il a la même 1re saison et la même durée et une fin prévue,
  // l'échéance enregistrée (glissement d'un contrat d'entrée compris) est gardée. Sinon (saisie) : 1re saison + années − 1.
  function contractDerived(r, saved) {
    var first = num(r.first), years = num(r.years);
    if (first === null || years === null || years < 1) return { last: null, end: null };
    if (saved && saved.planned_end_on && num(saved.first) === first && num(saved.years) === years)
      return { last: ST.contractEnd({ first_season: first, years: years, planned_end_on: saved.planned_end_on }), end: saved.planned_end_on };
    var last = ST.contractEnd({ first_season: first, years: years });
    return { last: last, end: (last + 1) + '-06-30' };
  }
  function validateContract(r, ctx) {
    var out = [], first = num(r.first), years = num(r.years), aav = num(r.aav), terms = NO_TERMS.indexOf(r.event) < 0;
    if (!isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (!r.pid) out.push(A('pid', 'err', 'val.player_missing'));
    if (!r.event) out.push(A('event', 'err', 'val.required'));
    // joueur déjà avec l'équipe à la date : prolongations, rachat et libération
    if (r.pid && isDate(r.date) && ACTIVE_ONLY.indexOf(r.event) >= 0 && ctx.stints && !activeAt(ctx.stints, r.pid, r.date)) out.push(A('pid', 'err', 'val.player_not_active'));
    // case « Contrat LCH » : permise pour un contrat d'entrée, un joueur reçu par transaction ou de l'effectif de départ, jamais sur un
    // contrat à un volet ni sans type « un ou deux volets » (sinon refusée par ft_save_contracts, 23514)
    var chl = !!r.chl && r.chl !== '0';
    if (chl && r.event && CHL_TYPES.indexOf(r.event) < 0) out.push(A('chl', 'err', 'val.chl_type'));
    else if (chl && r.event && NO_TERMS.indexOf(r.event) < 0 && r.ctype !== 'two_way') out.push(A('chl', 'err', 'val.chl_one_way'));
    else if (chl && (r.np || (r.pid && ctx.birthOf))) {
      var birth = r.np ? r.np.birth : ctx.birthOf(r.pid);
      if (!birth || !isDate(birth)) out.push(A('chl', 'warn', 'val.chl_no_birth'));
      else if (first !== null && ST.ageAtDec31(birth, first) >= CHL_AGE) out.push(A('chl', 'warn', 'val.chl_too_old', [CHL_AGE, first]));
    }
    if (!terms) {
      ['ctype', 'years', 'first', 'aav'].forEach(function (c) { if (r[c] !== '' && r[c] != null) out.push(A(c, 'err', 'val.not_applicable')); });
      // rachat : cap mort non calculable (calcul : analysis/roster_core.js:buyoutOf, fourni par la page ; décisions de Gabriel du 2026-12-01) → avertissement
      if (r.event === 'buy_out' && r.pid && isDate(r.date) && ctx.buyoutOf) {
        var bo = ctx.buyoutOf(r), nm = ctx.nameOf ? ctx.nameOf(r.pid) || '' : '';
        if (bo && bo.reason === 'no_contract') out.push(A('date', 'warn', 'val.buyout_no_contract', [nm]));
        else if (bo && bo.reason === 'no_birth') out.push(A('pid', 'warn', 'val.buyout_no_birth', [nm]));
      }
      return out;
    }
    if (!r.ctype) out.push(A('ctype', 'err', 'val.required'));
    if (years === null || years < 1 || years > 8) out.push(A('years', 'err', 'val.years_range'));
    else if (r.event === 'entry_level' && years > 3) out.push(A('years', 'warn', 'val.elc_years'));
    if (first === null) out.push(A('first', 'err', 'val.required'));
    if (aav === null || aav <= 0) out.push(A('aav', 'err', 'val.aav_missing'));
    // clauses : seulement pour un contrat à un volet, une par année du contrat (jusqu'à 8)
    for (var k = 1; k <= 8; k++) { var cl = r['cl' + k]; if (cl === '' || cl == null) continue;
      if (r.ctype !== 'one_way') out.push(A('cl' + k, 'err', 'val.clause_one_way'));
      else if (years !== null && k > years) out.push(A('cl' + k, 'err', 'val.clause_beyond_years'));
      else if (CLAUSES.indexOf(cl) < 0) out.push(A('cl' + k, 'err', 'val.clause_unknown')); }
    if (first !== null && aav !== null) {
      var known = ctx.cap[first] ? first : Object.keys(ctx.cap).map(Number).filter(function (y) { return y < first; }).sort(function (a, b) { return b - a; })[0];
      var c = known !== undefined ? ctx.cap[known] : null, lvl = known === first ? 'err' : 'warn';   // saison à venir : plafond pas encore saisi, on compare au dernier connu
      if (c && c[2] && aav < c[2]) out.push(A('aav', lvl, 'val.aav_below_min', [c[2]]));
      if (c && c[3] && aav > c[3]) out.push(A('aav', lvl, 'val.aav_above_max', [c[3]]));
    }
    // écart entre la 1re saison et l'année de contrat de la signature (1er juillet, inchangé le 2026-12-13 : délai d'un contrat)
    if (first !== null && isDate(r.date)) {
      var diff = first - ST.contractYearOf(r.date), maxd = 1 + (r.event === 'entry_level' ? 1 : 0);
      if (diff < 0 || diff > maxd) out.push(A('first', 'warn', 'val.first_season_vs_date', [diff]));
    }
    if (r.pid && isDate(r.date) && first !== null && ctx.contractsOf) {
      var others = ctx.contractsOf(r.pid, r.id), start = first + '-07-01';
      var overlap = others.filter(function (o) { return o.end && o.end >= addDays(start, 1) && o.start && o.start < start; });
      if (r.event && r.event.indexOf('extension') < 0 && overlap.length && r.event !== 'traded_for' && r.event !== 'acquired' && r.event !== 'waiver_claim') out.push(A('pid', 'warn', 'val.contract_overlap'));
    }
    // limite de 50 contrats par saison (LNH + LAH, LCH exclus ; contractsIn, référence roster_core.js:summary) : avertissement à la saisie (r.entered), pour la 1re saison du contrat qui dépasse
    if (r.entered && ctx.countIn && first !== null && years !== null && years >= 1 && years <= 8) {
      var key = r.pid != null && r.pid !== '' ? 'p' + r.pid : String(r.id), ds = isDate(r.date) ? ST.contractYearOf(r.date) : null;   // année de contrat (ref = 1er juillet)
      for (var S = first; S < first + years; S++) {
        var ref = S === ds && r.date > S + '-07-01' ? r.date : S + '-07-01', cn = ctx.countIn(S, ref);
        if (cn.keys[key] && cn.n > MAX_CONTRACTS) { out.push(A('first', 'warn', 'val.contracts_over_50', [sl(S), cn.n])); break; }
      }
    }
    return out;
  }
  // offres hostiles : compensation et jusqu'à 4 choix (équipe, année, ronde)
  function validateOffer(r, ctx) {
    var out = [];
    if (!isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (!r.pid) out.push(A('pid', 'err', 'val.player_missing'));
    if (!r.event) out.push(A('event', 'err', 'val.required'));
    if (r.pid && isDate(r.date) && r.event === 'unmatched' && ctx.stints && !activeAt(ctx.stints, r.pid, r.date)) out.push(A('pid', 'err', 'val.player_not_active'));
    if (!r.comp) out.push(A('comp', 'err', 'val.required'));
    // équipe de l'offre (migration 141, Gabriel 2026-12-12) : signée = équipe que le joueur quitte ; non alignée = équipe qui a signé ton joueur.
    // Toujours obligatoire (erreur), offre nouvelle ou déjà enregistrée : la base refuse une offre sans équipe depuis la migration 142 (FT086).
    if (!r.partner) out.push(A('partner', 'err', 'val.os_team_required'));
    else if (ctx && ctx.own && r.partner === ctx.own) out.push(A('partner', 'err', 'val.os_team_self'));   // jamais ton équipe (refus FT094 de la base)
    var any = false, seen = {};
    for (var k = 1; k <= 4; k++) {
      var t = r['p' + k + 't'], y = r['p' + k + 'y'], rd = r['p' + k + 'r'], has = [t, y, rd].some(function (v) { return v !== '' && v != null; });
      if (!has) continue; any = true;
      if (r.comp !== 'yes') { out.push(A('p' + k + 't', 'err', 'val.picks_need_comp')); continue; }
      if (!t) out.push(A('p' + k + 't', 'err', 'val.required')); if (num(y) === null) out.push(A('p' + k + 'y', 'err', 'val.required')); else if (isDate(r.date) && num(y) < ST.contractYearOf(r.date)) out.push(A('p' + k + 'y', 'warn', 'val.pick_year_past'));   // repêchage de juin passé : année à partir du 1er juillet (inchangé le 2026-12-13)
      if (num(rd) === null || num(rd) < 1 || num(rd) > 7) out.push(A('p' + k + 'r', 'err', 'val.round_range', [7]));
      var key = t + '|' + y + '|' + rd; if (t && seen[key]) out.push(A('p' + k + 't', 'warn', 'val.comp_pick_dup')); seen[key] = 1;
    }
    if (r.comp === 'yes' && !any) out.push(A('p1t', 'warn', 'val.comp_no_pick'));
    return out;
  }

  // ---- transactions : lignes regroupées par (date, partenaire) ----
  function tradeGroups(rows) {
    var g = {}, order = [];
    rows.forEach(function (r, i) { var k = (r.date || '') + '|' + (r.partner || '') + '|' + (r.grp || ''); if (!g[k]) { g[k] = []; order.push(k); } g[k].push(i); });
    return { g: g, order: order };
  }
  function validateTradeRow(r, ctx) {
    var out = [];
    if (!isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (!r.partner) out.push(A('partner', 'err', 'val.required'));
    if (!r.dir) out.push(A('dir', 'err', 'val.required'));
    if (r.type === 'player' && !r.pid) out.push(A('pid', 'err', 'val.player_missing'));
    if (r.type === 'pick') {
      var y = num(r.year), rd = num(r.round);
      if (y === null) out.push(A('year', 'err', 'val.required')); if (rd === null || rd < 1 || rd > 7) out.push(A('round', 'err', 'val.round_range', [7]));
      if (!r.orig) out.push(A('orig', 'err', 'val.required'));
    }
    if (!r.type) out.push(A('type', 'err', 'val.required'));
    var ret = num(r.ret), ry = num(r.ryears);
    if (ret !== null && ret < 0) out.push(A('ret', 'err', 'val.negative'));
    if (ret > 0 && (ry === null || ry < 1)) out.push(A('ryears', 'err', 'val.retention_years'));
    if (ret > 0 && r.type !== 'player') out.push(A('ret', 'err', 'val.retention_player_only'));
    if (ret > 0 && ctx && ctx.aavAt && r.pid && isDate(r.date)) { var aav = ctx.aavAt(r.pid, r.date); var full = r.dir === 'in' ? aav + ret : aav; if (aav && ret > full * 0.505) out.push(A('ret', 'warn', 'val.retention_over_half', [Math.round(full * 0.5)])); }
    return out;
  }
  // ---- choix de repêchage d'un échange : avertissements en temps réel (spécification de Gabriel du 2026-12-12, maquette serie_contrats_repechage, B1) ----
  // Registre des choix : FTDRAFT.ledger (season/draft_core.js, chargé après ce fichier sur certaines pages : lu au moment de l'appel).
  function DRF() { return root.FTDRAFT || (typeof require !== 'undefined' ? require('../season/draft_core.js') : null); }
  // Échanges saisis dans les données (base.tr de la page) → trades de FTDRAFT.ledger : [[date, partenaire, in/out, année, ronde, équipe d'origine, id]],
  // ordre de saisie (date, puis id). Garde le registre à jour après un enregistrement (la page relit base.tr, pas draft.trades).
  function draftTrades(baseTr) {
    var out = [];
    (baseTr || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; }).forEach(function (x) {
      (x.assets || []).forEach(function (a) { if (a[1] === 'pick') out.push([x.date, x.partner || null, a[0], a[3], a[4], a[5] || null, x.id]); }); });
    return out;
  }
  // Offres hostiles saisies dans les données (base.os de la page : { id, date, event, comp, partner, picks: [[équipe d'origine, année, ronde]] })
  // → offers de FTDRAFT.ledger : [[date, 'signed' | 'unmatched', année, ronde, équipe d'origine, id de l'offre, équipe de l'offre]], choix de
  // compensation seulement (comp), ordre date, id, case (même ordre que connect/live_data.js:draftLedger). Garde le registre à jour après un
  // enregistrement ou une relecture des offres hostiles (la page relit base.os, pas draft.offers ; 2026-12-12, point 4).
  function draftOffers(baseOs) {
    var out = [];
    (baseOs || []).filter(function (o) { return o.comp === 1 || o.comp === true; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; })
      .forEach(function (o) { (o.picks || []).forEach(function (x) { out.push([o.date, o.event, x[1], x[2], x[0], o.id, o.partner == null ? null : o.partner]); }); });
    return out;
  }
  // Contexte : D = { franchise: { code, first }, draft: { initial, trades, offers }, base: { picks }, osName } ; cards = cartes d'échange en cours
  // osName(id de l'offre) → nom du joueur de l'offre hostile (facultatif : message « en compensation pour l'offre hostile signée avec … »)
  // [{ date, partner, editId (id de l'échange modifié, sinon null), picks: [[dir, année, ronde, équipe d'origine]] }] (index = ordre des cartes).
  function pickContext(D, cards) {
    var DR = DRF(); if (!DR || !D || !D.draft || !D.franchise) return null;   // page sans season/draft_core.js ou données sans registre : aucun avertissement
    var L = DR.ledger(D), listed = {};
    ((D.draft && D.draft.initial) || []).forEach(function (x) { listed[DR.pickKey(x[0], x[1], x[2])] = 1; });
    return { DR: DR, L: L, X: DR.exercisedMap(D), code: D.franchise.code, first: D.franchise.first, listed: listed, cards: cards || [], osName: typeof D.osName === 'function' ? D.osName : null };
  }
  // Ordre de saisie d'un échange : son id s'il est enregistré (ou modifié) ; une carte pas encore envoyée vient après tous les échanges enregistrés,
  // dans l'ordre des cartes. Compensation d'offre hostile le même jour : après les échanges (comme FTDRAFT.ledger).
  var NEW_SEQ = 1e12, OS_SEQ = 2e12;
  // Avertissement sur le choix (année, ronde, équipe d'origine) de la carte ti, côté dir ('out' cédé, 'in' reçu), ou null.
  // État à la date T de la carte : choix de départ (ou règle par défaut), puis événements du registre AVANT T (même date : ordre de saisie), sans
  // l'échange de cette carte (en cours de modification), avec les autres cartes pas encore envoyées (une carte qui modifie un échange le remplace).
  //   Cédé : exercé (sélection enregistrée avec ce choix, statut selected) ; repêchage terminé (T ≥ 24 juin de l'année, sans sélection) ;
  //          échangé (cédé avant T : date, équipe, id de l'échange) ; cédé en compensation d'une offre hostile signée (date, équipe de l'offre si
  //          connue, joueur de l'offre ; why 'offer') ; jamais détenu. Reçu : seulement « exercé » (repêchage déjà fait).
  // → { c: 'pick', level: 'warn', k, p, why, go, goOs } (go : id de l'échange qui a cédé le choix ; goOs : id de l'offre hostile)
  function pickWarning(C, ti, dir, year, round, orig) {
    var card = C && C.cards[ti], T = card && card.date, y = num(year), r = num(round);
    if (!card || !isDate(T) || y === null || r === null || !orig) return null;
    var DR = C.DR, k = DR.pickKey(y, r, orig), sel = C.X[k], used = !!sel && sel[4] === 'selected', over = DR.draftOver(y, T);
    var seqOf = function (c, i) { return c.editId != null ? +c.editId : NEW_SEQ + i; }, cur = seqOf(card, ti), excl = {};
    C.cards.forEach(function (c) { if (c.editId != null) excl[c.editId] = 1; });
    var ev = (C.L.hist[k] || []).filter(function (e) { return !(e.via === 'trade' && excl[e.id]); })
      .map(function (e) { return { on: e.on, seq: e.via === 'trade' ? +e.id : OS_SEQ, dir: e.dir, who: e.who, via: e.via, id: e.id }; });
    C.cards.forEach(function (c, i) { if (i === ti || !isDate(c.date)) return; (c.picks || []).forEach(function (a) {
      if (a[0] && num(a[1]) === y && num(a[2]) === r && a[3] === orig) ev.push({ on: c.date, seq: seqOf(c, i), dir: a[0], who: c.partner || null, via: 'trade', id: c.editId != null ? c.editId : null }); }); });
    ev.sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : a.seq - b.seq; });
    var before = function (e) { return e.on < T || (e.on === T && e.seq < cur); };
    var name = used ? ((sel[5] + ' ' + sel[6]).trim() || sel[3] || '') : '';
    var W = function (why, kk, p, go, goOs) { var a = A('pick', 'warn', kk, p); a.why = why; if (go != null) a.go = go; if (goOs != null) a.goOs = goOs; return a; };
    if (dir === 'in') return used && over ? W('used', 'val.pick_used', [name, y]) : null;
    if (dir !== 'out') return null;
    // exercé : après le repêchage, ou cédé avant mais jamais récupéré ensuite (sinon la sélection contredit cet échange)
    if (used && (over || !ev.some(function (e) { return !before(e) && e.dir === 'in'; }))) return W('used', 'val.pick_used', [name, y]);
    if (over) return W('over', 'val.pick_draft_over', [y]);
    var held = !!C.L.init[k] || (orig === C.code && y > C.first && !C.listed[k]), last = null;   // nos choix : règle par défaut, même au-delà du registre
    ev.forEach(function (e) { if (!before(e)) return; if (e.dir === 'in') { held = true; last = null; } else { held = false; last = e; } });
    if (held) return null;
    if (last && last.via === 'offer_sheet') {   // « Choix cédé à {équipe} le {date} en compensation pour l'offre hostile signée avec {joueur} » (Gabriel, 2026-12-12)
      var pl = (C.osName && last.id != null ? C.osName(last.id) : '') || '—';
      return last.who ? W('offer', 'val.pick_offer_sheet', [last.on, last.who, pl], null, last.id) : W('offer', 'val.pick_offer_sheet_nt', [last.on, pl], null, last.id);
    }
    if (last) return W('traded', 'val.pick_traded', [last.on, last.who], last.via === 'trade' ? last.id : null);
    return W('never', 'val.pick_never', [T]);
  }
  function validateTradeGroup(rows, idxs) {
    var out = [], o = idxs.filter(function (i) { return rows[i].dir === 'out'; }).length, n = idxs.filter(function (i) { return rows[i].dir === 'in'; }).length;
    if (!o) out.push(A('dir', 'warn', 'val.trade_no_out')); if (!n) out.push(A('dir', 'warn', 'val.trade_no_in'));
    if (o > 5 || n > 5) out.push(A('dir', 'err', 'val.trade_max_assets'));
    return out;
  }

  // ---- changements de position ----
  function validatePosChange(r, ctx) {
    var out = [];
    if (!isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (!r.pid) out.push(A('pid', 'err', 'val.player_missing'));
    else if (isDate(r.date) && ctx && ctx.stints && !activeAt(ctx.stints, r.pid, r.date)) out.push(A('pid', 'err', 'val.player_not_active'));
    // position de départ (fp) : case calculée, que l'on ne peut pas remplir → message propre (val.pc_from_missing)
    ['fp', 'tp'].forEach(function (c) { if (!r[c]) out.push(A(c, 'err', c === 'fp' ? 'val.pc_from_missing' : 'val.required')); else if (POS.indexOf(r[c]) < 0) out.push(A(c, 'err', 'val.position_unknown')); });
    if (r.fp && r.tp && r.fp === r.tp && (r.fs || '') === (r.ts || '')) out.push(A('tp', 'warn', 'val.position_same'));
    return out;
  }

  // ---- nouveau joueur ----
  // Ronde de repêchage maximale d'une FICHE de joueur : 7 à partir de 2005, 25 avant (repêchages à 8 rondes ou plus jusqu'en 2004).
  // Miroir de ft_private.draft_round_max (db/114, seule règle) ; les choix de la franchise restent de 1 à 7.
  function roundMax(year) { return year !== null && year !== undefined && year !== '' && Number(year) < 2005 ? 25 : 7; }

  function validateNewPlayer(r, ctx) {
    var out = [];
    ['first', 'last', 'pos', 'birth', 'date'].forEach(function (c) { if (!r[c]) out.push(A(c, 'err', 'val.required')); });
    if (r.pos2 && (r.pos2 === r.pos || secondaryOptions(r.pos).indexOf(r.pos2) < 0)) out.push(A('pos2', 'err', 'val.pos2_group'));
    if (r.ptype && r.pos && PTYPES[GROUP_OF[r.pos]] && PTYPES[GROUP_OF[r.pos]].indexOf(r.ptype) < 0) out.push(A('ptype', 'warn', 'val.ptype_group'));
    if (r.pos && POS.indexOf(r.pos) < 0) out.push(A('pos', 'err', 'val.position_unknown'));
    if (r.birth && !isDate(r.birth)) out.push(A('birth', 'err', 'val.date_format'));
    if (r.date && !isDate(r.date)) out.push(A('date', 'err', 'val.date_format'));
    if (r.birth && r.date && isDate(r.birth) && isDate(r.date)) { var age = ageWarn(r.birth, r.date, 16, 45); if (age !== false) out.push(A('birth', 'warn', 'val.age_range', [age])); }
    var hh = num(r.height); if (r.height !== '' && r.height != null && (hh === null || hh < 60 || hh > 84)) out.push(A('height', 'warn', 'val.height_range'));
    var w = num(r.weight); if (w !== null && (w < 120 || w > 300)) out.push(A('weight', 'warn', 'val.weight_range'));
    var dr = num(r.dround), dp = num(r.dpick); if (dr !== null && (dr < 1 || dr > roundMax(num(r.dyear)))) out.push(A('dround', 'err', 'val.round_range', [roundMax(num(r.dyear))])); if (dp !== null && (dp < 1 || dp > 300)) out.push(A('dpick', 'warn', 'val.pick_range'));
    // homonyme (même groupe, même nom simplifié, joueurs historiques compris) : réponse obligatoire à « Même joueur ? » (migration 71)
    if (r.first && r.last && ctx.homoCands) {
      var hc = ctx.homoCands(r), nm = (r.first + ' ' + r.last).trim(), hs = HO.status(hc, r.homo);
      if (hs === 'ask') out.push(A('last', 'err', 'val.homonym_unanswered', [nm]));
      else if (hs === 'no' && r.birth && isDate(r.birth) && HO.sameBirth(hc, r.birth)) out.push(A('birth', 'err', 'val.homonym_same_birth', [nm, r.birth]));
    }
    return out;
  }

  // ---- fiche d'arrivée d'un nouveau joueur (maquette docs/maquettes/nouveau_joueur.html, variante A approuvée par Gabriel le 2026-12-09) ----
  // Transactions (reçu), Contrats (agent libre), Mouvements (réclamation), Offres hostiles (offre signée). 19 cases dans l'ordre de l'Effectif de
  // départ (season/screens_cfg.js, roster0) : le collage d'une ligne est le même partout.
  var NP_ORDER = ['first', 'last', 'pos', 'pos2', 'num', 'height', 'weight', 'birth', 'hand', 'ptype', 'undr', 'dy', 'dr', 'dp', 'dteam', 'country', 'status', 'gp1', 'gp2'];
  var NP_REQ = ['first', 'last', 'pos', 'status'], NP_DRAFT = ['dy', 'dr', 'dp', 'dteam'];
  // np : valeurs stockées (taille en pouces, poids en livres, hand L|R, ptype anglais, country nom anglais, dteam code d'équipe, undr booléen ;
  // clés absentes = vides) ; o : { on (date d'arrivée), homo ('no' : homonyme déclaré « autre joueur »), sameBirth(b) → vrai si un homonyme
  // est né ce jour-là, nteams }. Seules les obligatoires vides et les valeurs refusées sont des erreurs ; une case facultative vide n'en est jamais une
  // (la naissance non plus, sauf pour un homonyme « autre joueur » : décision du 2026-11-17, confirmée par Gabriel le 2026-12-09).
  // → { al: [{ c: 'np', f, level, k, p }], req: obligatoires vides (dans l'ordre), opt: facultatives vides ('draft' pour tout le repêchage), birth: naissance vide }
  function validateArrival(np, o) {
    np = np || {}; o = o || {};
    var al = [], req = [], opt = [], has = function (k) { var v = np[k]; return v !== '' && v != null && String(v).trim() !== ''; };
    var E = function (f, level, k, p) { al.push({ c: 'np', f: f, level: level, k: k, p: p || [] }); };
    var name = ((np.first || '') + ' ' + (np.last || '')).trim();
    NP_REQ.forEach(function (f) { if (!has(f)) req.push(f); });
    if (np.status === 'Rookie') ['gp1', 'gp2'].forEach(function (f) { if (!has(f)) req.push(f); else if (!(/^\d{1,2}$/.test(String(np[f]).trim()) && +np[f] <= 84)) E(f, 'err', 'val.np_gp_prior'); });
    if (has('pos') && POS.indexOf(np.pos) < 0) E('pos', 'err', 'val.position_unknown');
    if (has('pos2') && np.pos !== 'G') { if (np.pos2 === np.pos) E('pos2', 'err', 'val.pos2_same'); else if (has('pos') && secondaryOptions(np.pos).indexOf(np.pos2) < 0) E('pos2', 'err', 'val.pos2_group'); }
    if (has('num') && !/^\d{1,2}$/.test(String(np.num).trim())) E('num', 'err', 'val.jersey_range');
    if (has('height') && (num(np.height) === null || np.height < 60 || np.height > 84)) E('height', 'warn', 'val.height_range');   // bornes en pouces et en livres (comme la Liste des joueurs)
    if (has('weight') && (num(np.weight) === null || np.weight < 120 || np.weight > 300)) E('weight', 'warn', 'val.weight_range');
    if (has('birth') && !isDate(String(np.birth).trim())) E('birth', 'err', 'val.date_format');
    else if (!has('birth') && o.homo === 'no') E('birth', 'err', 'val.np_birth_homonym', [name]);
    else if (has('birth') && o.homo === 'no' && o.sameBirth && o.sameBirth(np.birth)) E('birth', 'err', 'val.homonym_same_birth', [name, np.birth]);
    else if (has('birth') && isDate(o.on)) { var age = ageWarn(np.birth, o.on, 16, 45); if (age !== false) E('birth', 'warn', 'val.age_range', [age]); }
    if (has('ptype') && has('pos') && PTYPES[GROUP_OF[np.pos]] && PTYPES[GROUP_OF[np.pos]].indexOf(np.ptype) < 0) E('ptype', 'warn', 'val.ptype_group');
    if (!np.undr) {   // mêmes règles que la Liste des joueurs (events_ui.js:plValidate) ; repêchage incomplet : avertissement seulement (décision de Gabriel)
      var y = has('dy') ? String(np.dy).trim() : '', rd = num(np.dr), pk = num(np.dp), nt = o.nteams || 32;
      if (y && !/^\d{4}$/.test(y)) E('dy', 'err', 'val.year_format');
      var rmax = roundMax(/^\d{4}$/.test(y) ? +y : null);
      if (has('dr') && (rd === null || rd < 1 || rd > rmax || rd !== Math.round(rd))) E('dr', 'err', 'val.round_range', [rmax]);
      if (has('dp') && (pk === null || pk < 1 || pk > 300)) E('dp', 'warn', 'val.pick_range');
      else if (rd && pk && rd >= 1 && rd <= rmax && (pk < (rd - 1) * nt + 1 || pk > rd * nt)) E('dp', 'warn', 'val.pick_round', [rd, (rd - 1) * nt + 1, rd * nt, nt]);
      var filled = NP_DRAFT.filter(has).length;
      if (filled > 0 && filled < 4) NP_DRAFT.forEach(function (f) { if (!has(f)) E(f, 'warn', 'val.pl_draft_partial'); });
    }
    ['num', 'height', 'weight', 'hand', 'ptype', 'country'].forEach(function (f) { if (!has(f)) opt.push(f); });
    if (!np.undr && !NP_DRAFT.some(has)) opt.push('draft');
    return { al: al, req: req, opt: opt, birth: !has('birth') };
  }

  // ---- « OA début » d'un joueur acquis en cours d'année (maquette docs/maquettes/oa_arrivee.html, variante A approuvée par Gabriel le 2026-12-10) ----
  // Contrôle de 40 à 99 de l'onglet Cotes (season_core.js:validateRatings, val.rating_range), sans l'écart avec la saison précédente ;
  // vide = pas de cote (facultative). → [{ c: 'oa', level: 'err', k: 'val.rating_range' }] ou []
  function validateArrivalRating(oa) { return FSC.validateRatings([{ oa: oa }], { prevOa: function () { return null; } })[0]; }

  var api = { validateArrivalRating: validateArrivalRating, contractStart: contractStart, ageWarn: ageWarn, roundMax: roundMax, NP_ORDER: NP_ORDER, NP_REQ: NP_REQ, NP_DRAFT: NP_DRAFT, validateArrival: validateArrival, CHL_TYPES: CHL_TYPES, MAX_CONTRACTS: MAX_CONTRACTS, chlEligible: chlEligible, contractsIn: contractsIn, secondaryOptions: secondaryOptions, validateOffer: validateOffer, CLAUSES: CLAUSES, NO_TERMS: NO_TERMS, ACTIVE_ONLY: ACTIVE_ONLY, activeAt: activeAt, missedGames: missedGames, POS: POS, MOVES: MOVES, EVENTS: EVENTS, isDate: isDate, seasonOf: seasonOf, num: num, contractDerived: contractDerived,
              validateMove: validateMove, validateContract: validateContract, tradeGroups: tradeGroups, validateTradeRow: validateTradeRow, draftTrades: draftTrades, draftOffers: draftOffers, pickContext: pickContext, pickWarning: pickWarning, validateTradeGroup: validateTradeGroup,
              validatePosChange: validatePosChange, validateNewPlayer: validateNewPlayer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTV = api;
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

;/* Choix d'une équipe : liste déroulante (datalist) + saisie au clavier avec remplissage automatique.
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

;/* Écran des événements : grilles clavier d'abord, alertes, enregistrement local, export. */
(function (root) {
  var FTC = root.FTC || (typeof require !== 'undefined' ? require('../season/countries.js') : null);
  var TC = root.FTTC || (typeof require !== 'undefined' ? require('../connect/team_combo.js') : null);
  var PC = root.FTPC || (typeof require !== 'undefined' ? require('../connect/player_combo.js') : null);   // choix d'un joueur avec saisie libre
  var VC = root.FTVC || (typeof require !== 'undefined' ? require('../connect/value_combo.js') : null);   // case à liste #ft-vl : équipe, nationalité, clause (variante B, 2026-12-09)
  var GIC = root.FTGIC || (typeof require !== 'undefined' ? require('../connect/grid_input_core.js') : null);   // nombres selon la langue (num)
  var V = root.FTV || (typeof require !== 'undefined' ? require('./events_core.js') : null);
  var ST = root.FTSTATS || (typeof require !== 'undefined' ? require('../connect/ft_stats.js') : null);   // saisons d'un contrat (contractSeasons)
  var FU = root.FTUNITS || (typeof require !== 'undefined' ? require('../connect/ft_units.js') : null);   // taille et poids (seule définition, 2026-12-02)
  // niveau d'un joueur (LNH, LAH, LCH) : seule règle, analysis/roster_core.js (chargé avant ce fichier dans la page)
  var FR = root.FTROSTER || (typeof require !== 'undefined' ? require('../analysis/roster_core.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  var HO = root.FTHOMO || (typeof require !== 'undefined' ? require('../connect/homonym_ui.js') : null);   // question « Même joueur ? »
  var FTLOGO = root.FTLOGO || (typeof require !== 'undefined' ? require('../connect/ft_logo.js') : null);   // logo d'équipe avec repli (seule définition, 2026-12-02)
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('../connect/ft_text.js') : null);   // esc, fill
  var FE = root.FTERR || (typeof require !== 'undefined' ? require('../connect/ft_errors.js') : null);   // refus SQL par code FTnnn → libellé (dette n° 25)
  var FP = root.FTPOS || (typeof require !== 'undefined' ? require('../connect/ft_pos.js') : null);   // groupe de poste, main L/R ↔ Left/Right
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('../connect/ft_season.js') : null);   // libellé de saison
  var esc = TX.esc;
  // icône de la coquille (connect/ft_shell.js, seule définition) ; cl : classe ajoutée (tip-ic)
  function shIcon(n, cl) { var SH = root.FTSHELL || (typeof require !== 'undefined' ? require('../connect/ft_shell.js') : null), h = SH ? SH.icon(n) : ''; return cl ? h.replace(/^<svg class="([^"]*)"/, '<svg class="$1 ' + cl + '"') : h; }
  var STORE_KEY = 'ft_events_v1';
  function SHELL() { return typeof window !== 'undefined' && !!window.FT_PAGE; }   // coquille de navigation : les onglets sont dans la rangée commune (connect/ft_shell.js)
  var YN = ['yes', 'no'], DIRS = ['out', 'in'], ATYPES = ['player', 'pick'], CTYPES = ['one_way', 'two_way'];
  var TR_SLOTS = 5;   // éléments par côté d'une carte d'échange

  function makeEventsApp(DATA, store) {
    // mvx, ctx : modifications d'événements déjà enregistrés (par identifiant) ; osx : équipe d'une offre hostile déjà enregistrée ({ id, partner },
    // migration 141 : seule case modifiable d'une offre enregistrée) ; trf : échanges saisis (deux équipes × 5 éléments) ;
    // tr : lignes d'échange construites à l'envoi ; np : ancien onglet Nouveau joueur, vidé par convertNp
    var entries = { mv: [], ct: [], tr: [], pc: [], np: [], mvx: [], ctx: [], os: [], osx: [], trf: [] };
    try { var sv = store && store.get(STORE_KEY); if (sv) entries = Object.assign(entries, JSON.parse(sv)); } catch (e) { /* stockage indisponible */ }
    // saison d'une date : frontière du 16 septembre, 1re saison de la franchise pour les dates d'avant (connect/ft_stats.js:seasonOf, 2026-12-13)
    function seasonOfD(d) { return ST.seasonOf(d, DATA.franchise.first); }
    var state = { lang: 'fr', tab: 'mv', season: DATA.franchise.current, plq: '', plpos: '', plst: '', plmiss: false, plbirth: false, npBirth: [], bt: { v: {}, save: '', msg: '', bad: null, done: {} } };   // npBirth, bt : gardés quand la page relit les données (state est recopié)
    // lien direct depuis Repêchage › Choix détenus (phase 4d) : ?tr=<id de la transaction> ou ?os=<id de l'offre hostile> ouvre sa saison
    (function () { var m = /[?&](tr|os)=(\d+)/.exec(typeof location !== 'undefined' ? location.search : ''); if (!m) return; var id = +m[2], l = m[1] === 'tr' ? DATA.base.tr || [] : DATA.base.os || [], x = l.filter(function (o) { return o.id === id; })[0];
      if (x) { state.season = seasonOfD(x.date); state['focus_' + m[1]] = id; } })();
    // retour depuis Analyse › Hiérarchie (#contracts/os[/<joueur>]) : panneau Saison morte déplié pour cette visite, focus attendu (osArrival)
    (function () { var a = osHashArrival(); if (a) { state.osForce = true; state.osArrive = a; } })();
    var PLE = { open: null, d: null, o: null, save: 'idle', msg: '', just: null, live: '', liveCls: '' };   // panneau de modification (non gardé dans localStorage)
    var TEAMS = {}; DATA.teams.forEach(function (tm) { TEAMS[tm.code] = tm; }); DATA.teams.forEach(function (tm) { TEAMS[tm.en] = tm; });   // par code et par nom anglais
    var capBy = {}; DATA.cap.forEach(function (c) { capBy[c[0]] = c.slice(1); });
    var byId = {}; DATA.players.forEach(function (p) { byId[p.id] = p; });
    // fiche d'arrivée (variante A, 2026-12-09) : np reçoit les champs à plat ; une saisie en attente qui porte encore np.extra (ancienne conversion
    // convertNp) est relue une fois, sans nouvelle version de ft_events_v1 (clés absentes = vides)
    function npFlat(np) {
      if (!np || !np.extra) return np; var x = np.extra, has = function (k) { return x[k] !== '' && x[k] != null; }, tm = has('draft_team') ? TEAMS[x.draft_team] : null;
      if (has('jersey_number')) np.num = String(x.jersey_number); if (has('height_in')) np.height = Math.round(+x.height_in); if (has('weight_lb')) np.weight = Math.round(+x.weight_lb);
      if (has('handedness')) np.hand = FP.handFromDb(x.handedness) || ''; if (has('player_type')) np.ptype = x.player_type; if (has('country')) np.country = x.country;
      if (x.draft_team === 'Undrafted') np.undr = true; else { if (has('draft_year')) np.dy = String(x.draft_year); if (has('draft_round')) np.dr = String(x.draft_round); if (has('draft_pick')) np.dp = String(x.draft_pick); if (has('draft_team')) np.dteam = tm ? tm.code : x.draft_team; }
      delete np.extra; return np;
    }
    function npFlatAll() {
      ['ct', 'mv', 'os'].forEach(function (k) { (entries[k] || []).forEach(function (r) { if (r && r.np) npFlat(r.np); }); });
      (entries.trf || []).forEach(function (tr) { (tr.in || []).forEach(function (x) { if (x && x.np) npFlat(x.np); }); });
    }
    npFlatAll();

    function dtab(k) { k = k || state.tab; return k === 'inj' ? 'mv' : k; }   // onglet de données (Blessures → mv)
    function isMv() { return state.tab === 'mv' || state.tab === 'inj'; }
    function t(key, short) { var e = DATA.labels[key]; if (!e) return key; var v = e[state.lang] || e.en || [key, key]; return short && v[1] ? v[1] : v[0]; }
    var MONEY_MSG = { 'val.aav_below_min': 1, 'val.aav_above_max': 1, 'val.retention_over_half': 1 };   // paramètre = montant : format de la langue
    function fmt(k, p) { return TX.fill(t(k), (p || []).map(function (x) { return MONEY_MSG[k] && typeof x === 'number' ? money(x) : x; })); }
    // nom d'équipe dans la langue, d'après son code ou son nom anglais ; inconnue : la valeur reçue
    function teamName(k) { var tm = TEAMS[k]; return tm ? (state.lang === 'fr' && tm.fr ? tm.fr : tm.en) : (k || ''); }
    // Cases à liste (maquette listes_longues, variante B approuvée par Gabriel le 2026-12-09) : une sorte par liste, construite une fois par langue et saison.
    // opp : partenaire d'une transaction (ligue de la saison, sans la nôtre) ; lg : équipe d'origine d'un choix, équipe des choix compensatoires (la nôtre
    // comprise) ; teams : équipe de repêchage d'un joueur (liste complète) ; toute équipe reste acceptée sur son code ou son nom exact ; clause ; country.
    var EVK = {};
    function vk(id) {
      var key = id + '|' + state.lang + '|' + state.season; if (EVK[key]) return EVK[key];
      var lg = (DATA.league || {}).teams, k = id === 'clause' ? VC.clauses(V.CLAUSES, state.lang, t) : id === 'country' ? VC.countries(state.lang, FTC)
        : id === 'first' ? (function (l) { return VC.simple('first', l.map(function (y) { return [y, sl(y)]; }), state.lang, { lb: 'ui.vl_lb_season', bad: 'val.bad_first_season', other: function (v) { return sl(+v); } }); })(firstSeasons())
        : id === 'teams' ? VC.teams('teams', DATA.teams, state.lang)
        : id === 'self' ? VC.teams('self', DATA.teams.filter(function (x) { return x.code === DATA.franchise.code; }), state.lang)   // ta seule équipe (oppRes)
        : VC.teams(id, TC.leagueList(lg, DATA.teams, state.season, id === 'opp' ? DATA.franchise.code : undefined), state.lang, { all: DATA.teams });
      return (EVK[key] = k);
    }
    function teamRes(v, id, cur) { return VC.resolve(v, vk(id), cur); }
    // équipe d'une offre hostile (liste opp, sans la tienne) : ton équipe, même tapée en partie (« Montr ») ou par son nom, est refusée par
    // val.os_team_self (FT094) plutôt que par val.bad_team ; une saisie qui désigne une seule autre équipe ou plusieurs (ambiguë) garde sa réponse
    function oppRes(v, cur) {
      var res = teamRes(v, 'opp', cur), own = DATA.franchise.code;
      if (res.ok) return res.v && res.v === own ? { ok: false, k: 'val.os_team_self', p: [] } : res;
      if (res.stay) return res;
      var me = teamRes(v, 'self', null); return me.ok && me.v === own ? { ok: false, k: 'val.os_team_self', p: [] } : res;
    }
    function money(x) { return FU.money(x, state.lang, { empty: '' }); }   // 8 500 000 $ / $8,500,000 (connect/ft_units.js, seule définition, 2026-12-06)
    var sl = FS.label;

    // ---- schémas des grilles ----
    var POSOPT = V.POS.map(function (p) { return [p, 'pc.' + p]; });
    var SCHEMA = {
      // phase 4b : Blessures (inj) et Mouvements (mv) sont deux onglets d'une même liste (entries.mv, roster_move), envoyée d'un seul appel
      // « OA début » (type oa, 2026-12-10) : juste après la colonne qui dit que c'est une arrivée (Mouvement, Événement) ; voir oaTD
      inj: [['date', 'col.date', 'date'], ['pid', 'col.player', 'pidsel'], ['ret', 'col.return', 'date'], ['games', 'col.games_missed', 'int']],
      mv: [['date', 'col.date', 'date'], ['pid', 'col.player', 'pidsel'], ['move', 'col.move', 'sel', V.MOVES.filter(function (m) { return m !== 'injury'; }).map(function (m) { return [m, 'move.' + m]; })], ['oa', 'stat.oa_start', 'oa'], ['claimed', 'col.claimed', 'sel', YN.map(function (y) { return [y, 'claimed.' + y]; })]],
      ct: [['date', 'col.date', 'date'], ['pid', 'col.player', 'pidsel'], ['event', 'col.event', 'sel', V.EVENTS.map(function (x) { return [x, 'ev.' + x]; })], ['oa', 'stat.oa_start', 'oa'], ['ctype', 'col.contract_type', 'sel', CTYPES.map(function (c) { return [c, 'ctype.' + c]; })], ['chl', 'col.chl_contract', 'chk'], ['years', 'col.years', 'ysel']   /* case « Contrat LCH » entre Type et Durée (Gabriel, 2026-11-30 ; « Durée » depuis le 2026-12-16) */, ['first', 'col.first_season', 'fsel'], ['aav', 'col.aav', 'money']].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (k) { return ['cl' + k, 'ct.col_clause' + k, 'csel']; })),
      os: [['date', 'col.date', 'date'], ['pid', 'col.player', 'pidsel'], ['event', 'col.event', 'sel', [['signed', 'os.signed'], ['unmatched', 'os.unmatched']]], ['oa', 'stat.oa_start', 'oa'], ['partner', 'os.team', 'team', null, 'os.team_tip'] /* équipe de l'offre (migration 141, 2026-12-12) */, ['comp', 'os.comp', 'sel', YN.map(function (y) { return [y, 'claimed.' + y]; })]].concat([1, 2, 3, 4].reduce(function (a, k) { return a.concat([['p' + k + 't', 'os.pick_team' + k, 'team'], ['p' + k + 'y', 'os.pick_year' + k, 'int'], ['p' + k + 'r', 'os.pick_round' + k, 'rsel']]); }, [])),
      tr: [['date', 'col.date', 'date'], ['partner', 'col.partner', 'team'], ['grp', 'col.group', 'text'], ['dir', 'col.direction', 'sel', DIRS.map(function (d) { return [d, 'dir.' + d]; })], ['type', 'col.asset_type', 'sel', ATYPES.map(function (a) { return [a, 'asset.' + a]; })], ['pid', 'col.player', 'player'], ['year', 'col.pick_year', 'int'], ['round', 'col.round', 'int'], ['orig', 'col.orig_team', 'team'], ['ret', 'col.retained', 'int'], ['ryears', 'col.retained_years', 'int']],
      pc: [['date', 'col.date', 'date'], ['pid', 'col.player', 'player'], ['fp', 'col.from_primary', 'sel', POSOPT], ['fs', 'col.from_secondary', 'sel', POSOPT], ['tp', 'col.to_primary', 'sel', POSOPT], ['ts', 'col.to_secondary', 'sel', POSOPT]]
    };

    // ---- joueurs de la franchise : copie, que les appelants peuvent trier ----
    function allPlayers() { return DATA.players.slice(); }
    // étiquette d'homonyme « Nom (D · 2026-27 – 2030-31) » : seulement si un autre joueur porte le même nom (connect/homonym_ui.js) ; sinon le nom
    var LBLC = { lang: null, n: -1, m: {} };
    function plLabels() { var n = (DATA.homo || []).length; if (LBLC.lang !== state.lang || LBLC.n !== n) LBLC = { lang: state.lang, n: n, m: HO.labels(DATA.homo, t) }; return LBLC.m; }
    function plLabel(p) { return plLabels()[p.id] || p.name; }
    function pidFromName(name) { var n = String(name || '').trim().toLowerCase(); if (!n) return null; var L = allPlayers(), p = L.filter(function (x) { return plLabel(x).toLowerCase() === n; })[0] || L.filter(function (x) { return x.name.toLowerCase() === n; })[0]; return p ? p.id : null; }
    function nameOf(pid) { var p = allPlayers().filter(function (x) { return x.id === pid; })[0]; if (p) return plLabel(p); var h = (DATA.hist || []).filter(function (x) { return x[0] === pid; })[0]; return h ? h[1] : ''; }
    // côté « reçus » d'un échange : joueurs de la franchise absents de l'équipe à la date, puis joueurs historiques (FTPC : { id, name, g, o })
    // Transaction enregistrée rouverte : ses joueurs reçus ont un séjour qui commence à sa date ; ils restent proposés et reconnus
    // (sinon la case affichait « Nouveau joueur » pour Bryson Fai, transaction du 2048-03-05 avec Calgary, 2026-12-09)
    function ownIn(tr) { var b = tr && tr.editId != null ? (DATA.base.tr || []).filter(function (x) { return x.id === tr.editId; })[0] : null, o = {}; if (b) b.assets.forEach(function (a) { if (a[0] === 'in' && a[1] === 'player' && a[2] != null) o[a[2]] = 1; }); return o; }
    function inList(tr) {
      var mine = ownIn(tr);
      var l = allPlayers().filter(function (p) { return mine[p.id] || !V.isDate(tr.date) || !DATA.stints || !V.activeAt(DATA.stints, p.id, tr.date); }).map(function (p) { return { id: p.id, name: p.name, label: plLabels()[p.id] || null, g: p.pos, o: 'franchise' }; });
      return l.concat((DATA.hist || []).map(function (h) { return { id: h[0], name: h[1], label: plLabels()[h[0]] || null, g: h[2], o: 'historical' }; }));
    }
    // ---- case « Joueur » unique (FTPC, maquette docs/maquettes/saisie_nom_joueur.html validée le 2026-12-08) ----
    // joueurs proposés : franchise (prénom, nom, poste actuel, séjours et numéro du séjour) et historiques (écrans exclus seulement)
    var PPL = { key: null, list: [] };
    function plPeople() {
      var k = [state.lang, DATA.players.length, (DATA.homo || []).length, (DATA.hist || []).length, (DATA.stints || []).length].join('|');
      if (PPL.key === k && PPL.players === DATA.players && PPL.stints === DATA.stints) return PPL.list;
      var ro = {}; (DATA.roster || []).forEach(function (x) { ro[x[0]] = x; });
      var L = DATA.players.map(function (p) { var x = ro[p.id] || []; return { id: p.id, name: p.name, first: x[22] || null, last: x[23] || null, g: p.pos, pos1: x[4] || p.pos1 || x[3] || null }; })
        .concat((DATA.hist || []).map(function (h) { return { id: h[0], name: h[1], g: h[2], o: 'historical' }; }));
      PPL = { key: k, players: DATA.players, stints: DATA.stints, list: PC.people(L, { stints: DATA.stints, homo: DATA.homo, labels: plLabels() }) };
      return PPL.list;
    }
    // contexte d'une case « Joueur » : actifs à la date de la ligne, sinon pendant la saison de l'onglet (règle 1 de Gabriel) ; ligne pas encore
    // créée (row null : sa date affichée n'est qu'une proposition) : la saison de l'onglet ;
    // open = écrans exclus (agent libre, réclamation au ballottage, joueur reçu) : anciens joueurs et historiques, nouveau nom accepté
    function plCtxRow(row, open) {
      var d = row && V.isDate(row.date) ? row.date : null;
      return { players: plPeople(), date: d, season: d ? seasonOfD(d) : state.season, first: DATA.franchise.first, kind: open ? 'open' : 'closed', t: t };
    }
    function plCtx(r, c) {
      var tab = state.tab, it, p = String(c).split(':');
      if (tab === 'tr') { var tr = entries.trf[r] || null; if (p.length !== 3) return null; return p[0] === 'out' && p[2] === 'pid' ? plCtxRow(tr, false) : p[0] === 'in' && p[2] === 'pname' ? plCtxRow(tr, true) : null; }
      if (c !== 'pid' && c !== 'pname') return null;
      if (isMv()) { it = mvItems()[r]; return plCtxRow(it ? it.r : null, newCap('mv', it)); }
      if (tab === 'ct') { it = ctItems()[r]; return plCtxRow(it ? it.r : null, newCap('ct', it)); }
      if (tab === 'os') { it = osItems()[r]; return plCtxRow(it ? it.r : null, newCap('os', it)); }
      if (tab === 'pc') return plCtxRow(entries.pc[r] || null, false);
      return null;
    }
    // nom tapé dans une case fermée → { ok: true, pid } ou refus du moteur (bulle .gi-tip) ; un identifiant (collage d'une exportation) passe tel quel
    function plPick(v, row) { v = String(v == null ? '' : v).trim(); if (v === '') return { ok: true, pid: null }; if (/^-?\d+$/.test(v)) return { ok: true, pid: +v }; return PC.resolvePick(v, plCtxRow(row, false)); }
    // case fermée (balisage de la maquette, section 3) : lien coché quand un joueur est choisi
    function plComboTD(ri, c, r, a, ac) { return tipTD('<td class="ci' + cellClass(a, ac || 'pid') + '">' + PC.comboHTML({ r: ri, c: c, value: r.pid ? nameOf(r.pid) : '', label: t('col.player'), st: r.pid ? 'linked' : '' }, esc, t) + '</td>', a, ac || 'pid'); }

    var storeErr = false, lastAlerts = 0;   // stockage refusé (barre d'état en erreur) ; alertes du dernier dessin (barre d'état)
    function persist() { try { store && store.set(STORE_KEY, JSON.stringify(entries)); storeErr = false; } catch (e) { storeErr = true; } }
    // Ctrl+Z : copie des saisies (moteur commun connect/grid_input.js)
    function snapshot() { return JSON.stringify(entries); }
    function restore(sv) { var o; try { o = JSON.parse(sv); } catch (e) { return false; } entries = Object.assign({ mv: [], ct: [], tr: [], pc: [], np: [], mvx: [], ctx: [], os: [], osx: [], trf: [] }, o); npFlatAll(); persist(); return true; }
    // valeur refusée par setCell : message qui dit comment corriger (null : case calculée, non modifiable)
    var RO_COLS = { games: 1, via: 1, fp: 1, fs: 1 };
    function refusal(c, raw) {
      var f = String(c).split(':').pop(), def = (SCHEMA[state.tab] || []).filter(function (d) { return d[0] === f; })[0], ty = def ? def[2] : '';
      if (RO_COLS[f]) return null;
      if (f === 'chl' && state.tab === 'ct') return { ok: false, k: chlOn(raw) === null ? 'val.bad_value' : chlRefK, p: [String(raw == null ? '' : raw).trim()] };   // case cochée sur un type qui ne la permet pas ou un contrat à un volet
      var k = f === 'aav' || (f === 'ret' && state.tab === 'tr') ? 'val.bad_money' : f === 'height' || f === 'np_height' ? 'val.bad_height' : f === 'weight' || f === 'np_weight' ? 'val.bad_weight' : f === 'country' ? 'val.bad_country'
        : ty === 'team' || f === 'partner' || f === 'xpartner' || f === 'orig' ? 'val.bad_team' : ty === 'player' || ty === 'pidsel' || f === 'pid' || f === 'pname' ? 'val.bad_player_list' : ty === 'int' || f === 'oa' || f === 'year' || f === 'round' || f === 'years' || f === 'first' ? 'val.bad_int' : ty === 'date' ? 'val.bad_date' : 'val.bad_value';
      return { ok: false, k: k, p: [String(raw == null ? '' : raw).trim()] };
    }
    function pasteCols() { return (SCHEMA[state.tab] || []).map(function (d) { return d[0]; }); }
    function blank(tab) {
      var last = entries[tab][entries[tab].length - 1];
      return { date: (last && last.date) || DATA.franchise.date };
    }
    // fenêtre de la fiche d'arrivée : une arrivée qui reçoit son joueur (ou en change) ouvre la fenêtre (npmAuto)
    function setCell(r, c, raw) {
      var tab = state.tab, before = NEWP[tab] || tab === 'tr' ? npmSnapKeys(tab) : null, res = setCell0(r, c, raw);
      if (res === true && before) npmAuto(tab, before);
      return res;
    }
    function setCell0(r, c, raw) {
      if (state.tab === 'pc' && (c === 'fp' || c === 'fs')) return false;   // positions de départ calculées d'après les données déjà saisies
      if (state.tab === 'tr') return trSetCell(r, c, raw);
      if (isMv()) return mvSetCell(r, c, raw); if (state.tab === 'ct') return ctSetCell(r, c, raw); if (state.tab === 'os') return osSetCell(r, c, raw);
      var tab = state.tab, rows = entries[tab], def = SCHEMA[tab].filter(function (d) { return d[0] === c; })[0]; if (!def) return false;
      var v = String(raw == null ? '' : raw).trim();
      if (def[2] === 'int' && v !== '') { v = GIC.num(v, state.lang); if (isNaN(v)) return false; v = Math.round(v); }
      if (def[2] === 'team') { var tres = teamRes(v, c === 'partner' ? 'opp' : 'lg', (rows[r] || {})[c]); if (!tres.ok) return tres; v = tres.v; }
      if (def[2] === 'player') { var pk = plPick(v, rows[r] || null); if (!pk.ok) return pk; v = pk.pid; }
      if (r >= rows.length) { rows.push(blank(tab)); r = rows.length - 1; }
      if (def[2] === 'player') { rows[r].pid = v; rows[r].pname = v == null ? '' : nameOf(v); } else rows[r][c] = v;
      persist(); return true;
    }
    function removeRow(r) {
      if (isMv()) { var it = mvItems()[r]; if (it && it.kind === 'new') entries.mv.splice(it.i, 1); else if (it) entries.mvx = entries.mvx.filter(function (x) { return x.id !== it.id; }); persist(); return; }
      if (state.tab === 'tr') { entries.trf.splice(r, 1); persist(); return; }
      if (state.tab === 'ct') { var ic = ctItems()[r]; if (ic && ic.kind === 'new') entries.ct.splice(ic.i, 1); else if (ic) entries.ctx = entries.ctx.filter(function (x) { return x.id !== ic.id; }); persist(); return; }
      entries[state.tab].splice(r, 1); persist();
    }
    function reset() { entries = { mv: [], ct: [], tr: [], pc: [], np: [], mvx: [], ctx: [], os: [], osx: [], trf: [] }; persist(); }
    function countEntries() { var n = 0; Object.keys(entries).forEach(function (k) { n += entries[k].length; }); return n; }
    function applyPaste(r, c, text) {
      var tab = state.tab, cols = SCHEMA[tab].map(function (d) { return d[0]; }), c0 = cols.indexOf(c), n = 0;
      String(text).replace(/\r/g, '').split('\n').filter(function (x) { return x.trim() !== ''; }).forEach(function (line, i) {
        line.split('\t').forEach(function (cell, j) { if (c0 + j < cols.length && setCell(r + i, cols[c0 + j], cell)) n++; });
      }); return n;
    }

    // ---- joueurs homonymes (migration 71) : candidats d'une ligne « nouveau joueur », réponse à « Même joueur ? » ----
    function npCands(r) { var g = FP.GROUP[r.pos]; return r.first && r.last && g ? HO.find(DATA.homo, r.first + ' ' + r.last, g) : []; }
    function homoBox(ref, r, cands, nm, grp, extra) {
      var st = HO.status(cands, r.homo), o = { ref: ref, name: nm, group: grp, cands: cands, answer: st === 'yes' ? r.homo : st === 'no' ? 'no' : null, jumpHint: st === 'ask' };
      if (st === 'no') { var sb = HO.sameBirth(cands, r.birth); if (!r.birth) { o.birthErr = 'val.homonym_birth_missing'; o.birthErrP = [nm]; } else if (sb) { o.birthErr = 'val.homonym_same_birth'; o.birthErrP = [nm, r.birth]; } }
      return HO.boxHTML(Object.assign(o, extra || {}), esc, t);
    }
    // réponse : ref « tr-<carte>-in-<élément> », « ct-r<ligne> » ou « mv-r<ligne> » ; kind yes | no | undo
    function homoAnswer(ref, kind, id) {
      var r = null, cands = [];
      var mt = /^tr-(\d+)-in-(\d+)$/.exec(ref), me = /^(ct|mv|os)-r(\d+)$/.exec(ref);
      if (mt && entries.trf[+mt[1]]) { r = entries.trf[+mt[1]].in[+mt[2]]; if (r) cands = trCands(r); }
      if (me) { var ie = (me[1] === 'ct' ? ctItems() : me[1] === 'os' ? osItems() : mvItems())[+me[2]]; r = ie && ie.kind === 'new' ? ie.r : null; if (r) cands = trCands(r); }
      if (!r) return false;
      if (kind === 'yes') r.homo = { yes: id }; else if (kind === 'no') r.homo = { no: cands.map(function (c) { return c.id; }) }; else delete r.homo;
      if (mt || me) trHomoApply(r, cands);
      persist(); return true;
    }
    // échanges : candidats d'un élément reçu (joueurs de la liste au même nom, notés à la saisie du nom)
    function trCands(sl) { var ids = sl.hc || []; return (DATA.homo || []).filter(function (p) { return ids.indexOf(p.id) >= 0; }); }
    function trHomoApply(sl, cands) {
      var st = HO.status(cands, sl.homo);
      if (st === 'yes') { sl.pid = sl.homo.yes; sl.np = null; }
      else { sl.pid = null; if (st === 'no') { if (!sl.np) { var w = String(sl.pname).split(/\s+/); sl.np = Object.assign(npBlank(), { first: w[0] || '', last: w.slice(1).join(' ') }); } } else sl.np = null; }
    }
    // ---- nouveau joueur dans Contrats (agent libre), Mouvements (réclamation au ballottage), phase 4b, et Offres hostiles (offre signée : le joueur
    // arrive chez toi, motif Free Agent ; migration 125, décision de Gabriel du 2026-12-09) : même fiche que les échanges ----
    var NEWP = { ct: ['event', 'free_agent'], mv: ['move', 'waiver_claim'], os: ['event', 'signed'] };
    function newCap(tab, it) { var k = NEWP[tab]; return !!(k && it && it.kind === 'new' && it.r[k[0]] === k[1]); }
    // nouvelle ligne de Contrats, de Mouvements ou d'Offres hostiles : la case Joueur accepte un nom tapé, quel que soit l'événement (la colonne Joueur
    // vient avant Événement / Mouvement) ; un nom inconnu est gardé, et le joueur se crée dès que l'événement est Agent libre, Réclamation ou Offre signée
    function freeCell(tab, it) { return !!NEWP[tab] && (!it || it.kind === 'new'); }
    function newList(r) { return inList({ date: r.date }); }
    function pickList(tab, r) {   // joueurs proposés hors création : mêmes listes que les menus (joueurs actifs à la date selon l'événement)
      var l = tab === 'ct' ? (r.event ? ctPlayers(r.date, r.pid, r.event) : allPlayers()) : tab === 'os' ? (r.event === 'unmatched' ? mvPlayers(r.date, r.pid) : allPlayers()) : mvPlayers(r.date, r.pid);
      return l.map(function (p) { return { id: p.id, name: p.name, label: plLabels()[p.id] || null, g: p.pos, o: 'franchise' }; });
    }
    function cellList(tab, r) { var k = NEWP[tab]; return r[k[0]] === k[1] ? newList(r) : pickList(tab, r); }
    function npBlank() { return { first: '', last: '', pos: '', birth: '' }; }
    function evNewCell(tab, it, c, raw) {
      var v = String(raw == null ? '' : raw); if (tab === 'mv' && state.tab === 'inj') return false;   // Blessures : liste fermée (pas de création)
      var res0 = null;   // ligne pas encore créée : nom résolu d'abord (portée de la saison, comme sa liste) ; un refus ne crée pas de ligne vide
      if (!it && c === 'pname' && freeCell(tab, it)) { res0 = plPick(v, null); if (!res0.ok && res0.stay) return res0; var nb = blank(tab); if (tab === 'mv') nb.move = ''; entries[tab].push(nb); it = { kind: 'new', i: entries[tab].length - 1, r: nb }; }
      if (c === 'pname' && freeCell(tab, it) && !newCap(tab, it)) {   // pas (encore) de création : le nom se lie à un joueur de la liste, sinon il reste tapé
        // case « Joueur » unique : joueur actif à la date (règle 1) ; plusieurs possibles : refus (Entrée garde le focus) ; un nom inconnu reste
        // tapé tant que l'événement n'est pas choisi (décision du 2026-11-22 : Agent libre / Réclamation le crée), refusé sinon
        // (événement pas encore choisi : le nom exact d'un joueur de la franchise, même absent à la date, s'y lie comme avant ; l'événement dira s'il convient)
        var r0 = it.r, res = res0 || plPick(v, r0);
        if (!res.ok && (res.stay || r0[NEWP[tab][0]])) return res;
        if (!res.ok) { var nx = PC.norm(v), ex = plPeople().filter(function (p) { return p.o !== 'historical' && (PC.norm(p.name) === nx || (p.label && PC.norm(p.label) === nx)); }); if (ex.length === 1) res = { ok: true, pid: ex[0].id }; }
        dropNew(r0);
        if (res.ok) { r0.pid = res.pid; r0.pname = res.pid == null ? '' : nameOf(res.pid); } else { r0.pid = null; r0.pname = v.trim(); }
        r0.touched = true; persist(); return true;
      }
      if (!newCap(tab, it)) return false; var r = it.r;
      if (c === 'pname') { setInName({ date: r.date }, r, v); delete r.type; }
      else { var rs = hpSet(r, c.slice(3), raw); if (rs !== true) return rs; }
      persist(); return true;
    }
    // nom inconnu sur une nouvelle ligne sans événement : on indique quel événement crée le joueur
    var PICK_HINT = { ct: 'val.np_pick_event_ct', mv: 'val.np_pick_event_mv', os: 'val.np_pick_event_os' };
    function pickHint(tab, it, a) {
      var k = NEWP[tab]; if (!freeCell(tab, it) || !it || it.r.pid != null || !it.r.pname || it.r[k[0]]) return a;
      return a.filter(function (x) { return x.k !== 'val.player_missing' && x.c !== 'pid'; }).concat([{ c: 'pid', level: 'err', k: PICK_HINT[tab], p: [it.r.pname] }]);
    }
    // l'événement devient Agent libre / Réclamation / Offre signée alors qu'un nom inconnu est tapé : la fiche d'arrivée s'ouvre
    function newFromName(tab, r) { if (r && r.pid == null && r.pname && !r.np && !(r.hc && r.hc.length)) { setInName({ date: r.date }, r, r.pname); delete r.type; } }
    function dropNew(r) { if (r && (r.np || r.hc || r.homo)) { r.np = null; delete r.hc; delete r.homo; delete r.touched; } }

    // ---- fiche d'arrivée (maquette docs/maquettes/nouveau_joueur.html, variante A approuvée par Gabriel le 2026-12-09) : valeurs stockées ----
    // np garde des valeurs qui ne changent pas avec la langue : taille en pouces, poids en livres, latéralité L|R, type en anglais (FP.PTYPES),
    // nationalité en nom anglais (FTC), équipe de repêchage en code, « Non repêché » en booléen ; numéro, repêchage et matchs restent le texte tapé
    // (validés par V.validateArrival). Une liste accepte la valeur, son libellé français ou anglais (collage depuis l'Effectif de départ ou l'Excel).
    var NP_LBL = { first: 'col.first_name', last: 'col.last_name', pos: 'col.position', pos2: 'col.position2', num: 'col.number', height: 'picks.col_height', weight: 'picks.col_weight',
      birth: 'picks.col_birth', hand: 'picks.col_hand', ptype: 'picks.col_ptype', undr: 'col.undrafted', dy: 'picks.col_year', dr: 'picks.col_round', dp: 'col.draft_pick', dteam: 'col.draft_team',
      country: 'col.country', status: 'pl.col_status', gp1: 'col.gp_prior1', gp2: 'col.gp_prior2', draft: 'pl.grp_draft' };
    function npLabel(f, short) { return t(NP_LBL[f] || f, short); }
    function npPick(v, vals, keyOf) {   // texte → valeur d'une liste ; '' : vide ; null : inconnu
      var n = HO.norm(v); if (!n) return '';
      for (var i = 0; i < vals.length; i++) { var x = vals[i], e = DATA.labels[keyOf(x)] || {}, all = [x].concat(e.fr || [], e.en || []); if (all.some(function (s) { return s && HO.norm(s) === n; })) return x; }
      return null;
    }
    function npTypes(g) { var l = []; (g ? [g] : ['F', 'D', 'G']).forEach(function (k) { (FP.PTYPES[k] || []).forEach(function (x) { if (l.indexOf(x) < 0) l.push(x); }); }); return l; }
    // écrit une case de la fiche ; → true, ou un refus { ok: false, k, p } (le texte tapé reste dans la case, bulle qui dit comment corriger)
    function npSet(np, f, raw) {
      var v = String(raw == null ? '' : raw).trim(), bad = function (k) { return { ok: false, k: k, p: [v] }; }, x;
      if (f === 'pos' || f === 'pos2') {
        x = npPick(v, V.POS, function (p) { return 'pc.' + p; }); if (x === null) return bad('val.position_unknown'); np[f] = x;
        if (f === 'pos' && np.pos2 && (np.pos === 'G' || (np.pos && V.secondaryOptions(np.pos).indexOf(np.pos2) < 0))) np.pos2 = '';   // poste secondaire d'un autre groupe : vidé
      }
      else if (f === 'hand') { x = FP.handFromDb(v) || npPick(v, ['L', 'R'], function (h) { return 'hand.' + h; }); if (x === null) return bad('val.bad_value'); np.hand = x || ''; }
      else if (f === 'status') { x = npPick(v, ['Rookie', 'Veteran'], function (k) { return k === 'Rookie' ? 'pl.st_rookie' : 'pl.st_veteran'; }); if (x === null) return bad('val.bad_value'); np.status = x; if (x !== 'Rookie') { np.gp1 = ''; np.gp2 = ''; } }
      else if (f === 'ptype') { x = npPick(v, npTypes(null), function (p) { return 'ptype.' + FP.PTSLUG[p]; }); if (x === null) return bad('val.bad_value'); np.ptype = x; }
      else if (f === 'height') { x = FU.parseHeight(v, state.lang); if (x === false) return bad('val.bad_height'); np.height = x === '' ? '' : Math.round(x); }
      else if (f === 'weight') { x = FU.parseWeight(v, state.lang); if (x === false) return bad('val.bad_weight'); np.weight = x === '' ? '' : Math.round(x); }
      else if (f === 'country') { x = VC.resolve(v, vk('country'), np.country || null); if (!x.ok) return x; np.country = x.v; }
      else if (f === 'dteam') { x = VC.resolve(v, vk('teams'), np.dteam || null); if (!x.ok) return x; np.dteam = x.v; }
      else if (f === 'undr') { x = chlOn(v); if (x === null) return bad('val.bad_value'); np.undr = !!x; if (np.undr) { np.dy = ''; np.dr = ''; np.dp = ''; np.dteam = ''; } }
      else if (/^(first|last|birth|num|dy|dr|dp|gp1|gp2)$/.test(f)) np[f] = v;
      else return false;
      return true;
    }
    // alertes d'un nouveau joueur (Contrats, Mouvements, Offres hostiles, côté reçu d'un échange) : question « Même joueur ? », puis la fiche
    // (V.validateArrival, seule règle) ; on : date d'arrivée (âge à l'arrivée). Champ en cause : f (case de la fiche) ; sans f : message du pied.
    function npAlerts(r, a, list, on) {
      var hcs = r.hc && r.hc.length ? trCands(r) : [], hst = HO.status(hcs, r.homo);
      if (hst === 'ask') { a = a.filter(function (x) { return x.c !== 'pid'; }); a.push({ c: 'pid', level: 'err', k: 'val.homonym_unanswered', p: [r.pname] }); }
      if (r.np) {
        a = a.filter(function (x) { return x.c !== 'pid' && x.k !== 'val.player_missing'; });
        var v = V.validateArrival(r.np, { on: on, homo: hst, sameBirth: function (b) { return HO.sameBirth(hcs, b); }, nteams: DATA.teams.length || 32 });
        if (v.req.length) a.push({ c: 'np', level: 'err', k: 'val.np_missing', p: [v.req.map(function (f) { return npLabel(f); }).join(', ')] });
        a = a.concat(v.al);
        var rs = r.touched ? PC.resolve(r.pname, null, list, 'new') : null; if (rs && rs.st === 'near') a.push({ c: 'np', level: 'warn', k: 'val.pl_near_new', p: [rs.near.name] });
      }
      var hr = r.sl || r; if (hpOf(hr)) a = hpAlerts(hr, a, on || r.date);   // joueur historique : sa fiche modifiable (migration 154)
      return a;
    }
    function newPidCell(tab, i, r, a) {
      var hp = !r.pid && r.hc && r.hc.length && HO.status(trCands(r), r.homo) === 'ask', al = a.filter(function (x) { return x.c === 'pid' || x.c === 'np'; }), cr = r[NEWP[tab][0]] === NEWP[tab][1], list = cellList(tab, r);
      return '<td class="ci' + (hp ? ' warn' : cellClass(al.filter(function (x) { return x.c === 'pid'; }), 'pid')) + '">' + PC.cellHTML({ r: i, c: 'pname', value: r.pid ? nameOf(r.pid) : r.pname || '', list: list, unknown: cr ? 'new' : 'free', combo: true, label: t('col.player'), touched: r.touched, noSug: true, res: hp ? { st: 'homo', p: null, near: null } : null }, esc, t) + '</td>';
    }
    // migration 79 (Gabriel, 2026-11-23) : poste secondaire (facultatif), statut à l'arrivée (obligatoire), matchs des critères 1 et 2 d'une recrue (0 à 84)
    function npArrival(np) {
      var o = {}; if (np.pos2 && np.pos !== 'G') o.position_secondary_original = np.pos2; if (np.status) o.status_at_acquisition = np.status;
      if (np.status === 'Rookie') { o.rookie_gp_current = +np.gp1; o.rookie_gp_previous = +np.gp2; }
      return o;
    }
    // forme de ft_private.event_new_player (migrations 77, 79, 114 ; 125 pour les offres hostiles) : tous les champs de la fiche, unités de la base
    // (pouces, livres, Left/Right, nom anglais du pays et de l'équipe de repêchage) ; une case vide n'est pas envoyée
    function npPayload(np) {
      npFlat(np);
      var o = Object.assign({ first_name: np.first, last_name: np.last, position_original: np.pos, birth_date: np.birth || null }, npArrival(np)), has = function (k) { return np[k] !== '' && np[k] != null; };
      if (has('num')) o.jersey_number = +np.num; if (has('height')) o.height_in = Math.round(+np.height); if (has('weight')) o.weight_lb = Math.round(+np.weight);
      if (has('hand')) o.handedness = FP.handToDb(np.hand); if (has('ptype')) o.player_type = np.ptype; if (has('country')) o.country = np.country;
      if (np.undr) o.draft_team = 'Undrafted';   // comme la Liste des joueurs (plPayload)
      else { if (has('dy')) o.draft_year = +np.dy; if (has('dr')) o.draft_round = +np.dr; if (has('dp')) o.draft_pick = +np.dp; if (has('dteam')) { var tm = TEAMS[np.dteam]; o.draft_team = tm ? tm.en : np.dteam; } }
      return o;
    }
    // séquence « date de naissance inconnue » (décision de Gabriel du 2026-12-09) : noms des nouveaux joueurs envoyés sans date de naissance,
    // annoncés après l'envoi (.bt-sent, bouton « Compléter maintenant » → Liste des joueurs, encadré des dates à compléter)
    function npNoBirth(tab, ti) {
      var nm = function (np) { return ((np.first || '') + ' ' + (np.last || '')).trim(); }, nob = function (np) { return !!np && !String(np.birth == null ? '' : np.birth).trim(); }, out = [];
      if (tab === 'tr') (ti == null ? entries.trf : [entries.trf[ti]]).forEach(function (tr) { if (tr) tr.in.forEach(function (sl) { if (sl.type === 'player' && sl.pid == null && nob(sl.np)) out.push(nm(sl.np)); else if (sl.type === 'player' && !sl.base && nob(hpOf(sl))) out.push(nm(hpOf(sl))); }); });
      else (tab === 'ct' ? ctItems() : tab === 'mv' ? mvItems() : tab === 'os' ? osItems() : []).forEach(function (it) { if (newCap(tab, it) && it.r.pid == null && nob(it.r.np)) out.push(nm(it.r.np)); else if (newCap(tab, it) && nob(hpOf(it.r))) out.push(nm(hpOf(it.r))); });
      return out;
    }
    function npSentHTML() {
      var l = state.npBirth || []; if (!l.length || sync.level !== 'ok') return '';
      return '<div class="bt-sent" id="bt-sent" role="status"><span class="todo">' + NP_IC.info + '<span>' + esc(l.length === 1 ? fmt('sb.sent_np_birth', [l[0]]) : fmt('sb.sent_np_birth_many', [l.length])) + '</span></span>' +
        '<button type="button" class="btn small" data-act="np-complete">' + NP_IC.cal + esc(t('ui.np_complete_now')) + '</button></div>';
    }
    function npComplete() { state.tab = 'pl'; state.plbirth = true; state.npBirth = []; }
    function newPlayerPayload(r) {
      var np = r.np, o = npPayload(np);
      if (HO.status(r.hc && r.hc.length ? trCands(r) : [], r.homo) === 'no') o.distinct_from = HO.find(DATA.homo, np.first + ' ' + np.last, FP.GROUP[np.pos]).map(function (p) { return p.id; });
      return o;
    }
    // ---- joueur historique choisi dans une arrivée (migration 154, Gabriel 2026-12-17) : fiche modifiable, pré-remplie depuis DATA.hist ----
    // r.hp : fiche en cours (forme de np, hp.pid = joueur), écrite à la première modification ; absente : la fiche de la base. L'envoi porte la clé
    // player : champs changés seulement (null = case vidée) ; statut, matchs d'une recrue et numéro toujours ; distinct_from = homonymes de la
    // franchise (le joueur a été choisi à leur place). Le poste reste dans le groupe du joueur. À l'enregistrement, il passe dans la franchise.
    var HIST = {}; (DATA.hist || []).forEach(function (h) { HIST[h[0]] = h; });
    var HIST_KEYS = ['first_name', 'last_name', 'position_original', 'position_secondary_original', 'birth_date', 'height_in', 'weight_lb', 'handedness', 'player_type', 'country', 'draft_year', 'draft_round', 'draft_pick', 'draft_team'];
    function histOf(pid) { return pid != null && pid !== '' && !byId[pid] ? HIST[pid] || null : null; }
    function hpBase(h) {
      var s = function (v) { return v == null ? '' : String(v); }, w = String(h[1] || '').split(/\s+/), un = h[16] === 'Undrafted', tm = h[16] && !un ? TEAMS[h[16]] : null;
      return { first: h[3] != null ? s(h[3]) : w[0] || '', last: h[4] != null ? s(h[4]) : w.slice(1).join(' '), pos: s(h[5]), pos2: s(h[6]), birth: s(h[7]),
        height: h[8] == null ? '' : Math.round(+h[8]), weight: h[9] == null ? '' : Math.round(+h[9]), hand: (h[10] && FP.handFromDb(h[10])) || '', ptype: s(h[11]), country: s(h[12]),
        undr: un, dy: un ? '' : s(h[13]), dr: un ? '' : s(h[14]), dp: un ? '' : s(h[15]), dteam: un ? '' : tm ? tm.code : s(h[16]), num: '', status: '', gp1: '', gp2: '' };
    }
    function hpOf(r) { var h = r && histOf(r.pid); if (!h) return null; return r.hp && r.hp.pid === h[0] ? r.hp : Object.assign(hpBase(h), { pid: h[0] }); }
    function hpEdit(r) { var hp = hpOf(r); if (hp) r.hp = hp; return hp; }
    function hpGroup(r) { var h = r && histOf(r.pid); return h ? h[2] : null; }
    // homonymes du joueur dans la franchise (même nom, même groupe) : naissance obligatoire et différente, comme un « autre joueur »
    function hpTwins(r) { var h = histOf(r.pid), hp = hpOf(r); return h ? HO.find(DATA.homo || [], hp.first + ' ' + hp.last, FP.GROUP[hp.pos] || h[2], h[0]).filter(function (p) { return p.origin !== 'historical'; }) : []; }
    function hpPayload(r) {
      var h = histOf(r.pid), hp = hpOf(r); if (!hp) return null;
      var nz = function (v) { return v == null || v === '' ? null : v; }, cur = npPayload(Object.assign({}, hp)), base = npPayload(hpBase(h)), o = {};
      HIST_KEYS.forEach(function (k) { var a = nz(cur[k]), b = nz(base[k]); if (a !== b) o[k] = a; });
      ['status_at_acquisition', 'rookie_gp_current', 'rookie_gp_previous', 'jersey_number'].forEach(function (k) { if (nz(cur[k]) !== null) o[k] = cur[k]; });
      var df = hpTwins(r).map(function (p) { return p.id; }); if (df.length) o.distinct_from = df;
      return o;
    }
    // alertes de la fiche d'un joueur historique : celles d'un nouveau joueur (V.validateArrival) et le poste hors de son groupe
    function hpAlerts(r, a, on) {
      var hp = hpOf(r); if (!hp) return a; var g = hpGroup(r);
      var tw = hpTwins(r), v = V.validateArrival(hp, { on: on, nteams: DATA.teams.length || 32, homo: tw.length ? 'no' : null, sameBirth: function (b) { return HO.sameBirth(tw, b); } });
      if (v.req.length) a = a.concat([{ c: 'np', level: 'err', k: 'val.np_missing', p: [v.req.map(function (f) { return npLabel(f); }).join(', ')] }]);
      a = a.concat(v.al);
      if (hp.pos && FP.GROUP[hp.pos] && FP.GROUP[hp.pos] !== g) a.push({ c: 'np', f: 'pos', level: 'err', k: 'val.hist_pos_group', p: [V.POS.filter(function (p) { return FP.GROUP[p] === g; }).map(function (p) { return t('pc.' + p); }).join(', ')] });
      return a;
    }
    // case de la fiche d'une arrivée : joueur historique → r.hp (poste limité à son groupe) ; sinon nouveau joueur → r.np
    function hpSet(r, f, raw) {
      var hp = hpOf(r); if (!hp) { r.np = r.np || npBlank(); return npSet(r.np, f, raw); }
      var x = Object.assign({}, hp), res = npSet(x, f, raw), g = hpGroup(r); if (res !== true) return res;
      if (f === 'pos' && x.pos && FP.GROUP[x.pos] !== g) return { ok: false, k: 'val.hist_pos_group', p: [V.POS.filter(function (p) { return FP.GROUP[p] === g; }).map(function (p) { return t('pc.' + p); }).join(', ')] };
      r.hp = x; return true;
    }
    function contractList() {
      var l = DATA.base.ct.map(function (c) { var ed = ctEdit(c[0]); if (!ed) return { id: 'b' + c[0], pid: c[2], start: c[8], end: c[9], aav: c[6] }; var r = ctRowOf(c), d = V.contractDerived(r, ctSaved(r)); return { id: 'b' + c[0], pid: r.pid, start: V.num(r.first) !== null ? r.first + '-07-01' : r.date, end: d.end || null, aav: V.num(r.aav) }; });
      entries.ct.forEach(function (r, i) { var d = V.contractDerived(r); if (r.pid && d.end) l.push({ id: 'n' + i, pid: r.pid, start: V.num(r.first) !== null ? r.first + '-07-01' : r.date, end: d.end, aav: V.num(r.aav) }); });
      return l;
    }
    // ---- LCH (migration 103) : date de naissance, saisons admissibles, limite de 50 contrats ----
    var BIRTH = { roster: null, homo: null, m: {} };
    function birthOf(pid) {
      if (BIRTH.roster !== DATA.roster || BIRTH.homo !== DATA.homo) { var m = {}; (DATA.homo || []).forEach(function (p) { if (p.birth_date) m[p.id] = p.birth_date; }); (DATA.roster || []).forEach(function (r) { if (r[7]) m[r[0]] = r[7]; }); BIRTH = { roster: DATA.roster, homo: DATA.homo, m: m }; }
      return BIRTH.m[pid] || null;
    }
    // valeur de la case : 1 (cochée), 0 (vide), null (texte non reconnu)
    function chlOn(raw) { var v = String(raw == null ? '' : raw).trim().toLowerCase(); if (/^(1|x|✓|✔|true|vrai|yes|oui|on)$/.test(v) || v === t('claimed.yes').toLowerCase()) return 1; if (/^(|0|false|faux|no|non|off)$/.test(v) || v === t('claimed.no').toLowerCase()) return 0; return null; }
    // case « Contrat LCH » permise : type de V.CHL_TYPES (ou pas encore choisi) et contrat à deux volets ; hachurée tant que « deux volets »
    // n'est pas choisi (val.chl_type, val.chl_one_way ; même règle que ft_private.chl_contract_allowed, migration 103)
    function chlAllowed(r) { return (!r.event || V.CHL_TYPES.indexOf(r.event) >= 0) && r.ctype === 'two_way'; }
    function chlRefusalKey(r) { return r.event && V.CHL_TYPES.indexOf(r.event) < 0 ? 'val.chl_type' : 'val.chl_one_way'; }
    var chlRefK = 'val.chl_type';   // motif du dernier refus de la case (message de refusal)
    // saisons admissibles d'un contrat saisi ou modifié, pas encore envoyé (case, naissance, âge au 31 décembre : V.chlEligible)
    function pendingChl(r) { var out = [], f = V.num(r.first), y = V.num(r.years), b = r.np && r.pid == null ? r.np.birth : hpOf(r) ? hpOf(r).birth : birthOf(r.pid); if (!+r.chl || !chlAllowed(r) || f === null || y === null) return out; for (var S = f; S < f + y; S++) if (V.chlEligible(1, b, S)) out.push(S); return out; }
    // ---- niveau d'un joueur (avertissement LCH, limite de 50) : FTROSTER.levelMap sur les tables enregistrées (clé t) complétées par les saisies
    // en attente : mouvements et blessures (enregistrés avec leurs modifications, puis nouveaux) ; contrats modifiés ou nouveaux (saisons du contrat,
    // admissibilité LCH de V.chlEligible : pendingChl, seulement pour ces contrats non envoyés). Une portée par contrôle (rosterLevels).
    function rosterScope() {
      var R = FR.expand(DATA.t || {});
      R.roster_move = DATA.base.mv.map(function (b) { var ed = mvEdit(b[7]), g = function (k, d) { return ed && ed[k] != null ? ed[k] : d; };
        return { id: b[7], player_id: g('pid', b[2]), moved_on: g('date', b[1]), move: g('move', b[3]), injury_return_on: g('ret', b[4]) || null }; });
      entries.mv.forEach(function (r, i) { if (r.pid != null && r.pid !== '' && V.isDate(r.date) && r.move) R.roster_move.push({ id: 'n' + i, player_id: +r.pid, moved_on: r.date, move: r.move, injury_return_on: V.isDate(r.ret) ? r.ret : null }); });
      R.contract = R.contract || []; R.v_contract_year_level = R.v_contract_year_level || [];
      function put(id, r) {   // contrat modifié ou nouveau : ses saisons remplacent celles qui sont enregistrées
        var old = R.contract.filter(function (c) { return c.id === id; })[0];
        R.v_contract_year_level = R.v_contract_year_level.filter(function (v) { return v.contract_id !== id; }); R.contract = R.contract.filter(function (c) { return c.id !== id; });
        var f = V.num(r.first), y = V.num(r.years); if (r.pid == null || r.pid === '' || V.NO_TERMS.indexOf(r.event) >= 0 || f === null || y === null || y < 1) return;
        var el = pendingChl(r);
        // fin prévue (cap mort d'un rachat, FTROSTER.buyoutOf) : celle de la base si la saison et la durée n'ont pas changé (glissement compris), sinon (1re saison + années)-06-30
        var planned = V.contractDerived(r, old ? { first: old.first_season, years: old.years, planned_end_on: old.planned_end_on } : null).end;
        R.contract.push({ id: id, player_id: +r.pid, signed_on: V.isDate(r.date) ? r.date : '', event_type: r.event, contract_type: r.ctype || null, aav: V.num(r.aav), first_season: f, years: y, planned_end_on: planned });
        // saisons avec l'équipe (bornées au départ, comme v_contract_year_level : FTSTATS.contractTeamSeasons)
        var sts = (R.player_stint || []).filter(function (x) { return x.player_id === +r.pid; });
        ST.contractTeamSeasons({ first_season: f, years: y, planned_end_on: planned, signed_on: V.isDate(r.date) ? r.date : null }, sts).forEach(function (S) { R.v_contract_year_level.push({ contract_id: id, player_id: +r.pid, season: S, cap_hit: V.num(r.aav), chl_eligible: el.indexOf(S) >= 0 }); });
      }
      entries.ctx.forEach(function (ed) { var b = DATA.base.ct.filter(function (c) { return c[0] === ed.id; })[0]; if (b) put(b[0], ctRowOf(b)); });
      entries.ct.forEach(function (r, i) { put('n' + i, r); });
      return FR.scope(R, null);
    }
    // en LCH juste avant les événements du jour d (événements datés strictement avant d : le mouvement contrôlé et ceux du même jour ne comptent pas)
    function rosterLevels() { var S = null, m = {}; return { inChl: function (pid, d) { if (!V.isDate(d)) return false; S = S || rosterScope(); m[d] = m[d] || FR.levelMap(S, d, { before: true }); return m[d][pid] === 'CHL'; } }; }
    // contrats pour la limite de 50 (définition de référence : analysis/roster_core.js:summary) : enregistrés (fin bornée au départ, saisons
    // et saisis ; un joueur n'est exclu que s'il est en LCH à la date de référence (V.contractsIn, rosterLevels) ; un joueur = une clé
    function countList() {
      var l = [];
      DATA.base.ct.forEach(function (c) {
        var ed = ctEdit(c[0]); if (!ed) { if (c[5]) l.push({ key: c[2] != null ? 'p' + c[2] : 'b' + c[0], pid: c[2], first: c[7], years: c[5], end: c[9] }); return; }
        var r = ctRowOf(c); if (V.NO_TERMS.indexOf(r.event) >= 0) return; var same = +r.first === c[7] && +r.years === c[5];
        l.push({ key: r.pid != null ? 'p' + r.pid : 'b' + c[0], pid: r.pid, first: r.first, years: r.years, end: same ? c[9] : V.contractDerived(r).end, chl: pendingChl(r) });
      });
      entries.ct.forEach(function (r, i) { if (V.NO_TERMS.indexOf(r.event) < 0) l.push({ key: r.pid != null ? 'p' + r.pid : 'n' + i, pid: r.pid, first: r.first, years: r.years, end: V.contractDerived(r).end, chl: pendingChl(r) }); });
      return l;
    }
    // cap mort d'un rachat saisi ou enregistré (ligne r de la grille) : FTROSTER.buyoutOf sur les tables enregistrées complétées par les saisies
    // (rosterScope) ; seule définition : analysis/roster_core.js (décisions de Gabriel du 2026-12-01). null si ce n'est pas un rachat complet.
    function buyoutLazy() { var S = null; return function (r) { if (r.event !== 'buy_out' || r.pid == null || r.pid === '' || !V.isDate(r.date)) return null; S = S || rosterScope(); return FR.buyoutOf(S, { id: r.id, player_id: +r.pid, signed_on: r.date }); }; }
    // contexte de validation (contrats existants + nouveaux)
    function ctx() {
      var list = contractList(), cl = null, cc = {}, co = null, lv = rosterLevels();
      return { cap: capBy, currentSeason: DATA.franchise.current, first: DATA.franchise.first, birthOf: birthOf, buyoutOf: buyoutLazy(), nameOf: nameOf,
               countIn: function (S, ref) { cl = cl || countList(); var k = S + '|' + ref; co = co || { inChl: lv.inChl }; return cc[k] || (cc[k] = V.contractsIn(cl, S, ref, co)); },
               contractsOf: function (pid, id) { return list.filter(function (o) { return o.pid === pid && o.id !== id; }); },
               aavAt: function (pid, d) { var c = list.filter(function (o) { return o.pid === pid && o.start <= d && o.end >= d; })[0]; return c ? c.aav : null; } };
    }

    // ---- « OA début » d'un joueur acquis en cours d'année (maquette docs/maquettes/oa_arrivee.html, variante A approuvée par Gabriel le 2026-12-10) ----
    // Cote du DÉBUT de la saison d'arrivée (player_rating de la saison de la date, comme l'onglet Cotes), saisie avec l'événement et envoyée par
    // ft_save_events_rated (migration 130) : le joueur entre ainsi dans les cotes moyennes. Case seulement sur une arrivée (NEWP : contrat d'agent
    // libre, réclamation au ballottage, offre hostile signée ; joueur reçu dans un échange), ailleurs hachurée, hors tabulation, et vidée quand
    // l'événement change. Préremplie par la cote de l'onglet Cotes pour la saison de la date (td.ci.oa.auto : point neutre, infobulle ev.oa_auto) ;
    // changée à la main : td.ci.oa.mine (anneau, bulle neutre ev.oa_mine au focus, ↺ au survol), Échap ou ↺ remet la cote (oaRestore), Ctrl+Z annule.
    // Hors de 40 à 99 : erreur val.rating_range (V.validateArrivalRating), la ligne ne s'envoie pas. Vide : permis.
    // Stockage : r.oa = nombre tapé, absent = la cote préremplie (ou rien) ; une valeur égale à la cote préremplie n'est pas gardée.
    // « oa » n'est envoyé que s'il est tapé et différent de la cote préremplie (oaOut). Événement déjà enregistré : même case, modifiable.
    function oaArrival(tab, r) { var k = NEWP[tab]; return !!(k && r && r[k[0]] === k[1]); }
    var OA_IDX = { src: undefined, m: {} };
    // cote de l'onglet Cotes du joueur pour la saison de la date (FTROSTER.ratingsIndex sur player_rating seulement), sinon null
    function oaRef(pid, date) {
      if (pid == null || pid === '' || !V.isDate(date)) return null;
      var src = (DATA.t || {}).player_rating;
      if (OA_IDX.src !== src) OA_IDX = { src: src, m: FR.ratingsIndex({ player_rating: src ? FR.expand({ player_rating: src }).player_rating : [], skater_season_stats: [], goalie_season_stats: [] }).start };
      var v = OA_IDX.m[pid + '|' + seasonOfD(date)]; return v == null ? null : +v;
    }
    function oaTyped(r) { return r ? V.num(r.oa) : null; }
    function oaOut(r, pid, date) { var v = oaTyped(r); if (v === null) return undefined; var ref = oaRef(pid, date); return ref !== null && v === ref ? undefined : v; }
    function oaAlerts(r, a) { var v = oaTyped(r); return v === null ? a : a.concat(V.validateArrivalRating(v)); }
    // écrit la case : entier ; vide ou égal à la cote préremplie → saisie effacée. get(créer) → objet où écrire (null : rien à effacer) ; → true | false
    function oaSet(raw, pid, date, get) {
      var v = String(raw == null ? '' : raw).trim();
      if (v !== '') { v = GIC.num(v, state.lang); if (isNaN(v)) return false; v = Math.round(v); }
      if (v !== '' && v === oaRef(pid, date)) v = '';
      var w = get(v !== ''); if (!w) return true;
      if (v === '') delete w.oa; else w.oa = v;
      return true;
    }
    // modification d'un événement enregistré qui ne garde que son identifiant : retirée (la ligne n'est plus « modifiée »)
    function dropBareEdit(k, w) { if (w && w.id != null && Object.keys(w).length === 1) entries[k] = entries[k].filter(function (x) { return x !== w; }); }
    // case de la ligne ri (grilles : c = 'oa' ; échange : c = 'in:<élément>:oa') → { r (valeurs affichées), w (saisie, peut être absente), pid, date, ek (liste des modifications) }
    function oaCell(ri, c) {
      var p = String(c).split(':'), it;
      if (state.tab === 'tr') { var tr = entries.trf[ri], s0 = tr && p.length === 3 && p[0] === 'in' ? tr.in[+p[1]] : null; return s0 && s0.type === 'player' ? { r: s0, w: s0, pid: s0.pid, date: tr.date } : null; }
      if (c !== 'oa') return null;
      if (state.tab === 'ct') { it = ctItems()[ri]; if (!it || !oaArrival('ct', it.r)) return null; return { r: it.r, w: it.kind === 'new' ? entries.ct[it.i] : ctEdit(it.id), pid: it.r.pid, date: it.r.date, ek: it.kind === 'new' ? null : 'ctx' }; }
      if (state.tab === 'mv') { it = mvItems()[ri]; if (!it || !oaArrival('mv', it.r)) return null; return { r: it.r, w: it.kind === 'new' ? entries.mv[it.i] : mvEdit(it.id), pid: it.r.pid, date: it.r.date, ek: it.kind === 'new' ? null : 'mvx' }; }
      if (state.tab === 'os') { var r = entries.os[ri]; return r && oaArrival('os', r) ? { r: r, w: r, pid: r.pid, date: r.date } : null; }
      return null;
    }
    // Échap ou ↺ sur une case changée à la main : remet la cote de l'onglet Cotes (la saisie est effacée) ; true si fait
    function oaRestore(ri, c) {
      var x = oaCell(ri, c); if (!x || !x.w) return false;
      var ref = oaRef(x.pid, x.date), v = oaTyped(x.w); if (ref === null || v === null || v === ref) return false;
      delete x.w.oa; if (x.ek) dropBareEdit(x.ek, x.w);
      persist(); return true;
    }
    // la case : hachurée si ce n'est pas une arrivée (arrival faux) ; sinon champ, marque auto | mine, bulle d'erreur ou bulle neutre, bouton ↺
    function oaTD(ri, c, r, arrival, pid, date, a) {
      if (!arrival) return '<td class="d ro na oa"><span class="vh">' + esc(t('ui.na_cell')) + '</span></td>';
      var ref = oaRef(pid, date), v = oaTyped(r), mine = ref !== null && v !== null && v !== ref, auto = ref !== null && !mine;
      var al = a.filter(function (x) { return x.c === 'oa'; }), id = GIC.tipId(ri, c), S = V.isDate(date) ? sl(seasonOfD(date)) : '', tp = GIC.cellTip(al, id, function (x) { return fmt(x.k, x.p); }, esc);
      var at = tp.attrs, tip = tp.tip, rv = '', ttl = auto ? ' title="' + esc(fmt('ev.oa_auto', [S])) + '"' : '';
      if (mine) {
        if (!tip) { at = ' aria-describedby="' + id + '"'; tip = '<span class="al-tip src" id="' + id + '" role="tooltip">' + shIcon('clockBack', 'tip-ic') + TX.fill(esc(t('ev.oa_mine')), ['<b>' + ref + '</b>', esc(S), '<kbd>' + esc(t('ui.key_esc')) + '</kbd>']) + '</span>'; }
        rv = '<button type="button" class="rv" tabindex="-1" data-rv="' + ri + '|' + esc(c) + '" title="' + esc(fmt('ev.oa_restore', [ref])) + '" aria-label="' + esc(fmt('ev.oa_restore', [ref])) + '">' + shIcon('undo') + '</button>';
      }
      var val = v !== null ? String(v) : ref !== null ? String(ref) : '';
      return '<td class="ci oa' + (mine ? ' mine' : auto ? ' auto' : '') + cellClass(al, 'oa') + '"' + ttl + '><span class="cw"><input class="cell int" data-r="' + ri + '" data-c="' + esc(c) + '" value="' + esc(val) + '" inputmode="numeric" autocomplete="off" aria-label="' + esc(t('stat.oa_start')) + '"' + at + '></span>' + rv + tip + '</td>';
    }
    // colonne « Fiche » (ancienne « OA début », maquette fiche_arrivee_modale) : nouvelle arrivée avec son joueur → bouton de la fenêtre ;
    // arrivée déjà enregistrée → la case « OA début » d'avant (cote modifiable) ; sinon hachurée
    function sheetTD(tab, i, it, r, a) {
      if (it && it.kind === 'new' && npmArr(tab, r) && npmHas(r)) return npmTD(tab, tab + ':' + it.i, r, a, r.pid != null && r.pid !== '' ? nameOf(r.pid) : r.pname);
      if (it && it.kind === 'new') return '<td class="d ro na oa"><span class="vh">' + esc(t('ui.na_cell')) + '</span></td>';
      return oaTD(i, 'oa', r, !!it && oaArrival(tab, r), r.pid, r.date, a);
    }
    function oaTH(rowspan) { return '<th class="oa npm"' + (rowspan ? ' rowspan="' + rowspan + '"' : '') + ' title="' + esc(t('col.npm_sheet') + ' · ' + t('stat.oa_start')) + '">' + esc(t('col.npm_sheet')) + '</th>'; }
    function headTH(d) { return d[2] === 'oa' ? oaTH() : '<th' + (d[4] ? ' title="' + esc(t(d[4])) + '"' : '') + '>' + esc(t(d[1])) + '</th>'; }   // d[4] : infobulle de l'en-tête (os.team_tip)

    // ---- mouvements et blessures : tous les événements de la saison, modifiables après l'envoi ----
    function scheduleOf(season) { return (DATA.schedule || {})[String(season)] || []; }
    function mvEdit(id) { return entries.mvx.filter(function (x) { return x.id === id; })[0]; }
    function claimedOf(v) { return v === 1 || v === true ? 'yes' : v === 0 || v === false ? 'no' : ''; }
    function gamesOfRow(r) { return r.move === 'injury' && V.isDate(r.date) && V.isDate(r.ret) ? V.missedGames(scheduleOf(seasonOfD(r.date)), r.date, r.ret) : null; }
    // lignes de la table : événements enregistrés de la saison (avec les modifications en attente), puis les nouvelles lignes
    function mvItems() { var inj = state.tab === 'inj'; return mvAll().filter(function (it) { return (it.r.move === 'injury') === inj; }); }   // lignes de l'onglet affiché
    function mvAll() {
      var items = [];
      DATA.base.mv.filter(function (b) { return b[0] === state.season; }).forEach(function (b) {
        var ed = mvEdit(b[7]), g = function (k, d) { return ed && ed[k] != null ? ed[k] : d; };
        items.push({ kind: 'base', id: b[7], edited: !!ed, r: { id: b[7], date: g('date', b[1]), pid: g('pid', b[2]), move: g('move', b[3]), ret: g('ret', b[4] || ''), claimed: g('claimed', claimedOf(b[6])), oa: g('oa', '') } });
      });
      entries.mv.forEach(function (r, i) { items.push({ kind: 'new', i: i, r: r }); });
      return items;
    }
    function mvSetCell(ri, c, raw) {
      if (c === 'pid' && state.tab !== 'inj' && freeCell('mv', mvItems()[ri]) && !/^-?\d+$/.test(String(raw == null ? '' : raw).trim())) c = 'pname';   // nom collé ou tapé sur une nouvelle ligne
      if (/^np_ct_/.test(c)) { var mit = mvItems()[ri]; return mit && mit.kind === 'new' ? npmCtSet('mv', ri, mit.r, c.slice(6), raw) : false; }   // contrat de la fenêtre
      if (c === 'pname' || /^np_/.test(c)) return evNewCell('mv', mvItems()[ri], c, raw);
      var def = SCHEMA[state.tab === 'inj' ? 'inj' : 'mv'].filter(function (d) { return d[0] === c; })[0]; if (!def || c === 'games') return false;
      var v = String(raw == null ? '' : raw).trim(), items = mvItems(), it = items[ri];
      if (c === 'oa') {   // « OA début » : réclamation au ballottage seulement (oaSet)
        if (!it || !oaArrival('mv', it.r)) return false;
        var oaRes = oaSet(raw, it.r.pid, it.r.date, function (mk) { var w = it.kind === 'new' ? entries.mv[it.i] : mvEdit(it.id); if (!w && mk) { entries.mvx.push({ id: it.id }); w = mvEdit(it.id); } return w; });
        if (oaRes === true) { if (it.kind !== 'new') dropBareEdit('mvx', mvEdit(it.id)); persist(); } return oaRes;
      }
      if (c === 'pid') { var pk = plPick(v, it ? it.r : null); if (!pk.ok) return pk; v = pk.pid; }
      if (!it) { var nb = blank('mv'); nb.move = state.tab === 'inj' ? 'injury' : ''; entries.mv.push(nb); it = { kind: 'new', i: entries.mv.length - 1, r: nb }; }
      var tgt = it.kind === 'new' ? entries.mv[it.i] : (mvEdit(it.id) || (entries.mvx.push({ id: it.id }), mvEdit(it.id)));
      tgt[c] = v; if (c === 'pid') { tgt.pname = v == null ? '' : nameOf(v); dropNew(tgt); }
      if (c === 'move' && v !== 'waiver_claim') { dropNew(tgt); delete tgt.oa; }   // nouveau joueur et « OA début » : réclamation au ballottage seulement
      if (c === 'move' && v === 'waiver_claim' && it.kind === 'new') newFromName('mv', tgt);
      // formulaire conditionnel : « retour » seulement pour une blessure, « réclamé » seulement pour une cession à la LAH
      if (c === 'move') { if (v !== 'injury') tgt.ret = ''; if (v !== 'send_down') tgt.claimed = ''; }
      persist(); return true;
    }
    function mvCtx() {
      var cx = ctx(), inj = []; cx.currentSeason = state.season; mvAll().forEach(function (it) { if (it.r.move === 'injury' && it.r.pid && V.isDate(it.r.date)) inj.push({ id: it.kind === 'base' ? it.id : 'n' + it.i, pid: it.r.pid, date: it.r.date, ret: it.r.ret || null }); });
      cx.stints = DATA.stints || null; cx.scheduleOf = scheduleOf; cx.gamesPerSeason = DATA.franchise.games || 82;
      cx.injuriesOf = function (pid, id) { return inj.filter(function (o) { return o.pid === pid && o.id !== id; }); };
      // rappel ou blessure d'un joueur en LCH (FTROSTER.levelMap juste avant la date du mouvement, saisies en attente comprises)
      cx.inChl = rosterLevels().inChl;
      return cx;
    }
    function mvAlerts(all) {   // all : les deux onglets (envoi commun) ; sinon les lignes de l'onglet affiché
      var cx = mvCtx(); return (all ? mvAll() : mvItems()).map(function (it) { var a = V.validateMove(Object.assign({}, it.r, { id: it.kind === 'base' ? it.id : 'n' + it.i }), cx); if (it.r.pid == null && it.r.pname && !a.some(function (x) { return x.c === 'pid'; })) a.push({ c: 'pid', level: 'err', k: 'val.player_missing', p: [] }); if (V.isDate(it.r.date) && seasonOfD(it.r.date) !== state.season) a.push({ c: 'date', level: 'warn', k: 'val.date_other_season', p: [] }); if (it.kind === 'base' && it.r.move === 'waiver_claim') { var b0 = DATA.base.mv.filter(function (x) { return x[7] === it.id; })[0]; if (b0 && b0[3] === 'waiver_claim' && +it.r.pid === b0[2]) pushW(a, ctShiftOverlap('mv', b0[2], b0[1], it.r.date)); } if (oaArrival('mv', it.r)) a = oaAlerts(it.r, a); a = newCap('mv', it) ? npAlerts(it.r, a, newList(it.r)) : pickHint('mv', it, a); return npmRowAlerts('mv', it.r, it.r.date, a, it.kind === 'new'); });
    }
    // joueurs actifs avec l'équipe à la date de l'événement (le joueur déjà choisi reste affiché pour pouvoir le corriger)
    function mvPlayers(date, current) {
      var list = allPlayers().filter(function (p) { return p.id === current || !DATA.stints || !V.isDate(date) || V.activeAt(DATA.stints, p.id, date); });
      return list.sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); });
    }
    function mvGridHTML() {
      var isInj = state.tab === 'inj', items = mvItems(), al = mvAlerts(), body = '', total = 0, sc = SCHEMA[isInj ? 'inj' : 'mv'], def = function (c) { return sc.filter(function (d) { return d[0] === c; })[0]; }, na = '<td class="d ro na"></td>';
      for (var i = 0; i <= items.length; i++) {
        var it = items[i], r = it ? it.r : Object.assign(blank('mv'), { move: isInj ? 'injury' : '' }), a = al[i] || [], inj = r.move === 'injury', sd = r.move === 'send_down', g = inj && it ? gamesOfRow(r) : null;
        total += a.length;
        body += '<tr data-row="' + i + '"' + (it && it.kind === 'base' ? ' class="saved' + (it.edited ? ' edited' : '') + '"' : '') + '>' + cellHTML(def('date'), r, i, a) +
          (freeCell('mv', it) && !isInj ? newPidCell('mv', i, r, a) : plComboTD(i, 'pid', r, a)) +
          (isInj ? cellHTML(def('ret'), r, i, a) + '<td class="num d' + cellClass(a, 'games') + '"' + cellTitle(a, 'games') + '>' + (g == null ? '—' : g) + '</td>'
                 : cellHTML(def('move'), r, i, a) + sheetTD('mv', i, it, r, a) + (sd ? cellHTML(def('claimed'), r, i, a) : na)) +
          '<td class="al" title="' + esc(alertsText(a)) + '">' + (a.length ? '<span class="badge' + (a.some(function (x) { return x.level === 'err'; }) ? ' bad' : '') + '">' + a.length + '</span>' : '') + '</td><td>' + (it && (it.kind === 'new' || it.edited) ? '<button class="x" data-rm="' + i + '" title="' + esc(t(it.kind === 'new' ? 'ev.remove' : 'ev.undo_edit')) + '" aria-label="' + esc(t(it.kind === 'new' ? 'ev.remove' : 'ev.undo_edit')) + '">×</button>' : '') + '</td></tr>';
      }
      var head = '<tr>' + sc.map(headTH).join('') + '<th></th><th></th></tr>';
      return { html: '<div class="scroll' + (items.length > 16 ? ' vs' : '') + '"><table class="grid ev mv' + (isInj ? ' inj' : '') + '" id="grid" aria-labelledby="ev-grid-h"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: total };
    }
    // Aide en contexte (connect/ft_help.js), comme l'écran Saisie : bloc de l'onglet (« Où trouver », ordre, erreurs, alertes), bloc commun replié dessous
    // (absent de la Liste des joueurs, sans grille). Fermée par défaut ; état mémorisé dans ft_help_events. Maquette validée : docs/maquettes/aide_evenements.html.
    var HELP_COLS = {
      inj: { where: ['inj_where'], order: 3, errors: 3, alerts: ['inj_al_return', 'inj_al_games', 'inj_al_season'] },   // phase 4b : aide séparée (Blessures, Mouvements)
      mv: { p: 'mo', where: ['mo_where'], order: 3, errors: 3, alerts: ['mo_al_new', 'mo_al_claimed', 'mo_al_season'] },
      ct: { where: ['ct_where', 'ct_where_end'], order: 5, errors: 3, alerts: ['ct_al_new', 'ct_al_calc', 'ct_al_aav', 'ct_al_first', 'ct_al_other', 'ct_chl', 'ct_retained'] },
      tr: { where: ['tr_where'], order: 4, errors: 3, alerts: ['tr_al_side', 'tr_al_new', 'tr_al_same', 'tr_al_near', 'tr_al_ours'] },
      os: { where: ['os_where'], order: 4, errors: 3, alerts: ['os_al_nopick', 'os_al_dup'] },
      pc: { where: ['pc_where'], order: 3, errors: 2, alerts: ['pc_al_same'] },
      pl: { where: ['pl_where'], order: 3, errors: 3, alerts: ['pl_al_blocked', 'pl_al_pick', 'pl_al_odd', 'pl_al_label'] }
    };
    var HELP_COMMON = ['ev.help_c_season', 'ev.help_c_active', 'ev.help_c_hatched', 'ev.help_c_numbers', 'ev.help_c_paste', 'ev.help_c_badge', 'entry.help_c_refused', 'ev.help_c_bar', 'ev.help_c_homonym'];
    var HELP_HINT = { tr: 'ev.tr_hint', pl: 'ev.pl_hint' };   // rappel court sur la ligne du bouton ; les autres onglets : ev.hint
    function helpHTML() {
      var H = 'ev.help_', tab = state.tab, c = HELP_COLS[tab];
      var k = function (a) { return a.map(function (x) { return H + x; }); };
      var n = function (part, cnt) { var a = []; for (var i = 1; i <= cnt; i++) a.push(H + (c.p || tab) + '_' + part + '_' + i); return a; };
      var FH = root.FTHELP || (typeof require !== 'undefined' ? require('../connect/ft_help.js') : null);
      return FH.html({
        screen: 'events', prefix: 'ev.', t: t, esc: esc, defaults: { open: false, common: false },
        top: { h: H + 'h_where', items: k(c.where), lead: true },
        summary: esc(t(HELP_HINT[tab] || 'ev.hint')), chip: t(tab === 'inj' ? 'nav.t.roster.injuries' : tab === 'mv' ? 'nav.t.roster.moves' : 'ev.tab_' + tab),
        note: tab === 'pl' ? H + 'pl_note' : null,
        cols: [[{ h: 'entry.help_h_order', items: n('order', c.order), ordered: true }], [{ h: 'entry.help_h_errors', items: n('err', c.errors), lead: true }], [{ h: 'entry.help_h_alerts', items: k(c.alerts), lead: true }]],
        common: tab === 'pl' ? [] : HELP_COMMON
      });
    }


    // ---- contrats : tous les événements de la saison, modifiables ; clauses par année ; offres hostiles ----
    // Première saison d'un contrat (décisions de Gabriel du 2026-12-13) : la saison affichée et les deux suivantes (S+2 : prolongation signée en
    // juillet, pendant la saison morte de S, pour la saison qui suit la prochaine) ; pendant la 1re saison du mode franchise, de 8 saisons avant
    // jusqu'à S+2. Case à liste avec saisie libre (vk('first')) ; une valeur enregistrée hors de la liste est gardée.
    function firstSeasons() { var f = DATA.franchise.first, S = state.season, l = [], a = S === f ? f - 8 : S; for (var y = a; y <= S + 2; y++) l.push(y); return l; }
    function ctEdit(id) { return entries.ctx.filter(function (x) { return x.id === id; })[0]; }
    function ctRowOf(c) {
      var ed = ctEdit(c[0]), g = function (k, d) { return ed && ed[k] != null ? ed[k] : d; }, r = { id: c[0], date: g('date', c[1]), pid: g('pid', c[2]), event: g('event', c[3]), ctype: g('ctype', c[4] || ''), years: g('years', c[5] == null ? '' : c[5]), first: g('first', c[7] == null ? '' : c[7]), aav: g('aav', c[6] == null ? '' : c[6]), chl: g('chl', c[12] ? 1 : 0), oa: g('oa', '') };
      for (var k = 1; k <= 8; k++) r['cl' + k] = ed && ed['cl' + k] != null ? ed['cl' + k] : ((c[11] || [])[k - 1] || '');
      return r;
    }
    // contrat lié à son événement (migration 150 ; DATA.base.ct[14] : 'tr' | 'mv' | 'os') : date, joueur, type et 1re saison suivent l'événement
    function ctLink(id) { var c = DATA.base.ct.filter(function (x) { return x[0] === id; })[0]; return c ? c[14] || null : null; }
    function ctItems() {
      var items = [];
      DATA.base.ct.filter(function (c) { return inSeason(c[1]); }).forEach(function (c) { items.push({ kind: 'base', id: c[0], edited: !!ctEdit(c[0]), r: ctRowOf(c) }); });
      entries.ct.forEach(function (r, i) { items.push({ kind: 'new', i: i, r: r }); });
      return items;
    }
    function ctSetCell(ri, c, raw) {
      if (c === 'pid' && freeCell('ct', ctItems()[ri]) && !/^-?\d+$/.test(String(raw == null ? '' : raw).trim())) c = 'pname';   // nom collé ou tapé sur une nouvelle ligne
      if (/^np_ct_/.test(c)) { var cit = ctItems()[ri]; return cit && cit.kind === 'new' ? npmCtSet('ct', ri, cit.r, c.slice(6), raw) : false; }   // contrat de la fenêtre : cases de la ligne
      if (c === 'pname' || /^np_/.test(c)) return evNewCell('ct', ctItems()[ri], c, raw);
      var def = SCHEMA.ct.filter(function (d) { return d[0] === c; })[0]; if (!def) return false;
      var v = String(raw == null ? '' : raw).trim(), items = ctItems(), it = items[ri];
      if (it && it.kind === 'base' && ctLink(it.id) && ['date', 'pid', 'event', 'first'].indexOf(c) >= 0) return false;   // contrat lié : ces cases suivent l'événement
      if (c === 'oa') {   // « OA début » : contrat d'agent libre seulement (oaSet)
        if (!it || !oaArrival('ct', it.r)) return false;
        var oaRes = oaSet(raw, it.r.pid, it.r.date, function (mk) { var w = it.kind === 'new' ? entries.ct[it.i] : ctEdit(it.id); if (!w && mk) { entries.ctx.push({ id: it.id }); w = ctEdit(it.id); } return w; });
        if (oaRes === true) { if (it.kind !== 'new') dropBareEdit('ctx', ctEdit(it.id)); persist(); } return oaRes;
      }
      if (c === 'pid') { var pk = plPick(v, it ? it.r : null); if (!pk.ok) return pk; v = pk.pid; }
      else if (c === 'aav') { v = FU.parseMoney(v, state.lang); if (v !== '' && isNaN(v)) return false; }   // 8500000, 8 500 000 $, $8,500,000, 8,500,000 (FU.parseMoney)
      else if (c === 'years') { if (v !== '' && isNaN(v)) return false; v = v === '' ? '' : +v; }
      else if (c === 'first') { var fl = firstSeasons(), fres = VC.resolve(v, vk('first'), it && it.r.first !== '' && it.r.first != null ? String(it.r.first) : '');   // « 2025-26 », « 2025 »
        if (!fres.ok) return fres.k === 'val.bad_first_season' ? { ok: false, k: fres.k, p: [v, sl(fl[0]), sl(fl[fl.length - 1])] } : fres; v = fres.v === '' ? '' : +fres.v; }
      else if (/^cl\d$/.test(c)) { var cres = VC.resolve(v, vk('clause'), it ? it.r[c] : ''); if (!cres.ok) return cres; v = cres.v; }   // CNM, CNÉ-M-8, M-NTC-8, NMC | M-NTC-8…
      else if (c === 'chl') { v = chlOn(v); if (v && it && !chlAllowed(it.r)) chlRefK = chlRefusalKey(it.r); if (v === null || (v && it && !chlAllowed(it.r))) return false; }   // case refusée si le type ne la permet pas (val.chl_type) ou tant que le contrat n'est pas à deux volets (val.chl_one_way)
      if (!it) { entries.ct.push(blank('ct')); it = { kind: 'new', i: entries.ct.length - 1, r: entries.ct[entries.ct.length - 1] }; }
      var tgt = it.kind === 'new' ? entries.ct[it.i] : (ctEdit(it.id) || (entries.ctx.push({ id: it.id }), ctEdit(it.id))), k;
      tgt[c] = v; if (c === 'pid') { tgt.pname = v == null ? '' : nameOf(v); dropNew(tgt); }
      if (c === 'event' && v !== 'free_agent') { dropNew(tgt); delete tgt.oa; }   // nouveau joueur et « OA début » : agent libre seulement
      if (c === 'event' && v === 'free_agent' && it.kind === 'new') newFromName('ct', tgt);
      // formulaire conditionnel : rachat et libération n'ont ni type, ni années, ni saison, ni salaire, ni clause ; les clauses n'existent que pour un contrat à un volet, une par année du contrat
      if (c === 'event' && V.NO_TERMS.indexOf(v) >= 0) { ['ctype', 'years', 'first', 'aav'].forEach(function (x) { tgt[x] = ''; }); for (k = 1; k <= 8; k++) tgt['cl' + k] = ''; }
      if (c === 'ctype' && v !== 'one_way') for (k = 1; k <= 8; k++) tgt['cl' + k] = '';
      if ((c === 'event' || c === 'ctype') && (function (m) { return +m.chl && !chlAllowed(m); })(Object.assign({}, it.r, tgt))) tgt.chl = 0;   // type qui ne permet pas la case « Contrat LCH » ou contrat qui n'est pas à deux volets : elle est vidée (comme le type sur un rachat)
      if (c === 'years') for (k = 1; k <= 8; k++) if (v === '' || k > +v) tgt['cl' + k] = '';
      // agent libre saisi dans la fenêtre : 1re saison = année de contrat de la date (1er juillet ; décision de Gabriel du 2026-12-16), jamais saisie
      if (it.kind === 'new' && tgt.event === 'free_agent' && (c === 'date' || c === 'event') && V.isDate(tgt.date)) tgt.first = ST.contractYearOf(tgt.date);
      persist(); return true;
    }
    function ctAlerts() {
      var cx = ctx(); cx.stints = DATA.stints || null;
      return ctItems().map(function (it) { var a = ctAlert0(it, cx); if (it.kind === 'base' && it.r.event === 'free_agent') { var b0 = DATA.base.ct.filter(function (x) { return x[0] === it.id; })[0]; if (b0 && b0[3] === 'free_agent' && +it.r.pid === b0[2]) pushW(a, arrivalAfterDeparture(b0[2], b0[1], it.r.date)); } if (oaArrival('ct', it.r)) a = oaAlerts(it.r, a); a = newCap('ct', it) ? npAlerts(it.r, a, newList(it.r)) : pickHint('ct', it, a); a = ctLinkedDup(it, a); return npmRowAlerts('ct', it.r, it.r.date, a, it.kind === 'new'); });
    }
    // contrat « Acquis par transaction » saisi à la main alors que le contrat lié à un échange existe déjà pour ce joueur à cette date (point D de
    // Gabriel, 2026-12-16 : permis, avec un avertissement)
    function ctLinkedDup(it, a) {
      var r = it.r; if (it.kind !== 'new' || r.event !== 'traded_for' || r.pid == null || r.pid === '' || !V.isDate(r.date)) return a;
      return DATA.base.ct.some(function (c) { return c[14] === 'tr' && c[2] === +r.pid && c[1] === r.date; }) ? a.concat([{ c: 'event', level: 'warn', k: 'val.ct_linked_dup', p: [nameOf(r.pid), r.date] }]) : a;
    }
    // Date d'un événement enregistré modifiée (Gabriel, 2026-12-17) : deux avertissements, jamais bloquants.
    // 1. Le contrat lié se décale (1re saison + écart d'année de contrat, comme ft_private.contract_first_redated de 150) et couvre alors une
    //    saison qu'un autre contrat du même joueur couvre déjà (saisons nouvelles seulement : un chevauchement d'avant n'est pas dû au décalage).
    //    Saisons d'un contrat : FTSTATS.contractSeasons (glissement d'un contrat d'entrée compris) ; une saison n'est couverte que si le contrat
    //    finit au plus tôt le 1er octobre (même seuil que FTSTATS.seasonCounted). Contrats lus avec leurs modifications en attente (ctRowOf),
    //    plus les nouvelles lignes de Contrats.
    function ctShiftOverlap(link, pid, d0, d1) {
      if (!V.isDate(d0) || !V.isDate(d1) || d0 === d1 || pid == null || pid === '') return null;
      var c = DATA.base.ct.filter(function (x) { return x[14] === link && x[2] === +pid && x[1] === d0; })[0];
      var cr = c ? ctRowOf(c) : null; if (!cr || c[7] == null || !(+cr.years > 0)) return null;
      var f0 = +c[7], n = +cr.years, f1 = f0 + ST.contractYearOf(d1) - ST.contractYearOf(d0); if (f1 === f0) return null;
      var others = DATA.base.ct.filter(function (o) { return o[0] !== c[0]; }).map(function (o) { var r = ctRowOf(o), ed = ctEdit(o[0]), same = !ed || ((ed.first == null || ed.first === o[7]) && (ed.years == null || ed.years === o[5]));
          return { pid: r.pid, ev: r.event, seasons: ST.contractSeasons({ first_season: r.first, years: r.years, planned_end_on: same ? o[13] : null }), end: o[9] || null }; })
        .concat(entries.ct.map(function (r) { return { pid: r.pid, ev: r.event, seasons: ST.contractSeasons({ first_season: r.first, years: r.years }), end: null }; }));
      var hit = [], ev = null;
      others.forEach(function (o) {
        if (+o.pid !== +pid || V.NO_TERMS.indexOf(o.ev) >= 0) return;
        o.seasons.forEach(function (y) { if (y >= f1 && y <= f1 + n - 1 && (y < f0 || y > f0 + n - 1) && !(o.end && o.end < y + '-10-01') && hit.indexOf(y) < 0) { hit.push(y); ev = ev || o.ev; } });
      });
      return hit.length ? { c: 'date', level: 'warn', k: 'val.ct_shift_overlap', p: [nameOf(+pid), hit.sort().map(function (y) { return sl(y); }).join(', '), t('ev.' + ev)] } : null;
    }
    // 2. L'arrivée passe après le départ qui fermait le séjour qu'elle avait ouvert : la base ne déplace pas ce séjour (stint_move, 53) et en ouvre
    //    un nouveau à la nouvelle date (ft_private.stint_open, 152 : fermé au départ connu suivant, s'il y en a un) ; l'ancien reste. Rien n'est
    //    ouvert, donc pas d'avertissement, si un autre séjour du joueur est sans fin, finit après la nouvelle date ou commence à cette date ou après.
    function arrivalAfterDeparture(pid, d0, d1) {
      if (!V.isDate(d0) || !V.isDate(d1) || d1 <= d0 || pid == null || pid === '') return null;
      var all = (DATA.stints || []).filter(function (x) { return x[0] === +pid; }), st = all.filter(function (x) { return x[1] === d0; })[0];
      if (!st || !st[2] || d1 <= st[2] || all.some(function (x) { return x !== st && (x[2] == null || x[2] > d1 || x[1] >= d1); })) return null;
      return { c: 'date', level: 'warn', k: 'val.arrival_after_departure', p: [nameOf(+pid), st[2]] };
    }
    function pushW(a, w) { if (w) a.push(w); return a; }
    function ctAlert0(it, cx) { var a = V.validateContract(Object.assign({}, it.r, { id: it.kind === 'base' ? 'b' + it.id : 'n' + it.i, entered: it.kind === 'new' || !!it.edited }), cx); if (it.r.pid == null && it.r.pname && !a.some(function (x) { return x.c === 'pid'; })) a.push({ c: 'pid', level: 'err', k: 'val.player_missing', p: [] }); if (V.isDate(it.r.date) && seasonOfD(it.r.date) !== state.season) a.push({ c: 'date', level: 'warn', k: 'val.date_other_season', p: [] }); return a; }   // osn : ligne créée par le panneau Saison morte (Gabriel, 2026-12-12)
    function ctPlayers(date, current, event) { return V.ACTIVE_ONLY.indexOf(event) >= 0 ? mvPlayers(date, current) : allPlayers().sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); }); }
    // nom accessible « Colonne, Joueur » des cases de Contrats (ROWN : joueur de la ligne en cours de rendu, posé par ctGridHTML)
    var ROWN = '';
    function colLab(c) { return t((SCHEMA[state.tab].filter(function (d) { return d[0] === c; })[0] || [0, c])[1]) + (ROWN ? ', ' + ROWN : ''); }
    function selTD(c, ri, a, opts, val) { return tipTD('<td class="ci' + cellClass(a, c) + '"><select class="cell" data-r="' + ri + '" data-c="' + c + '" aria-label="' + esc(colLab(c)) + '"><option value=""></option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></td>', a, c); }
    // case à liste d'une grille (clauses, équipes) : <td class="ci"> + .vcb ; sélecteur stable input.vcombo[data-r][data-c]
    function vcTD(c, ri, a, kind, val, cls) { return tipTD('<td class="ci' + cellClass(a, c) + '">' + VC.cellHTML({ kind: kind, r: ri, c: c, v: val, cls: cls, label: colLab(c) }, esc, t) + '</td>', a, c); }
    function alertTD(a, removable, label) { return '<td class="al" title="' + esc(alertsText(a)) + '">' + (a.length ? '<span class="badge' + (a.some(function (x) { return x.level === 'err'; }) ? ' bad' : '') + '">' + a.length + '</span>' : '') + '</td><td>' + (removable ? '<button class="x" data-rm="@" title="' + esc(label) + '" aria-label="' + esc(label) + '">×</button>' : '') + '</td>'; }
    // ligne de rachat : cap mort par saison en lecture seule (cellRO) sur les cinq cellules sans objet (type, LCH, années, 1re saison, AAV) ;
    // calcul : FTROSTER.buyoutOf (décision 6a de Gabriel du 2026-12-01). « — » sans montant (naissance ou contrat manquant : avertissement de la ligne).
    function buyoutTD(b) {
      var v = b && b.amount ? fmt('ev.buyout_dead_value', [money(b.amount), sl(b.first), sl(b.last)]) : '—';
      return '<td class="d ro cellRO buyout" colspan="5" data-buyout="' + (b && b.amount ? b.amount : 0) + '" title="' + esc(t('ev.buyout_dead_tip')) + '"><span class="vh">' + esc(t('col.buyout_dead')) + ' : </span>' + esc(v) + '</td>';   // titre visible retiré (Gabriel, 2026-12-01) ; gardé pour les lecteurs d'écran
    }
    function ctGridHTML() {
      var items = ctItems(), al = ctAlerts(), bo = buyoutLazy(), body = '', total = 0, sc = SCHEMA.ct, def = function (c) { return sc.filter(function (d) { return d[0] === c; })[0]; }, na = '<td class="d ro na"></td>', yrsOpts = [1, 2, 3, 4, 5, 6, 7, 8].map(function (y) { return [y, y]; });
      for (var i = 0; i <= items.length; i++) {
        var it = items[i], r = it ? it.r : blank('ct'), a = al[i] || [], terms = V.NO_TERMS.indexOf(r.event) < 0, one = terms && r.ctype === 'one_way', yrs = +r.years || 0, k;
        total += a.length; ROWN = (r.pname != null ? r.pname : r.pid ? nameOf(r.pid) : '') || fmt('ui.row_blank', [i + 1]);
        // case à cocher dans un label qui remplit la cellule : toute la cellule est cliquable (revue web-design-guidelines, 2026-12-13)
        var chlTD = chlAllowed(r) ? tipTD('<td class="ci chk' + cellClass(a, 'chl') + '"><label class="chkc"><input type="checkbox" class="cell" data-r="' + i + '" data-c="chl"' + (+r.chl ? ' checked' : '') + ' aria-label="' + esc(t('col.chl_contract') + (ROWN ? ', ' + ROWN : '')) + '"></label></td>', a, 'chl') : na;
        var lnk = it && it.kind === 'base' ? ctLink(it.id) : null, roTD = function (v) { return '<td class="d ro cellRO" title="' + esc(t('ev.ct_linked_ro')) + '">' + esc(v) + '</td>'; };
        var d = it && terms ? derived('ct', r) : ['—', '—'], row = '<tr data-row="' + i + '"' + ((function (cl) { return cl ? ' class="' + cl + '"' : ''; })((it && it.kind === 'base' ? 'saved' + (it.edited ? ' edited' : '') : '') + (osFound(it) ? (it.kind === 'base' ? ' ' : '') + 'found' : ''))) + '>' + (lnk ? roTD(r.date) + roTD(nameOf(r.pid)) + roTD(t('ev.' + r.event)) : cellHTML(def('date'), r, i, a) + (freeCell('ct', it) ? newPidCell('ct', i, r, a) : plComboTD(i, 'pid', r, a)) + cellHTML(def('event'), r, i, a)) + sheetTD('ct', i, it, r, a);
        var fa = it && it.kind === 'new' && r.event === 'free_agent';   // agent libre : contrat saisi dans la fenêtre, cases en lecture seule (un clic l'ouvre)
        if (fa) { var ref0 = 'ct:' + it.i, rc = function (c, v, txt) { return '<td class="d ro npm-rc' + (txt ? ' txt' : '') + (v === '' || v == null ? ' none' : '') + cellClass(a, c) + '" data-act="npm-open" data-ref="' + ref0 + '"' + cellTitle(a, c) + '>' + esc(v === '' || v == null ? '—' : v) + '</td>'; };
          row += rc('ctype', r.ctype ? t('ctype.' + r.ctype) : '', 1) + (+r.chl ? rc('chl', '✓', 1) : na) + rc('years', r.years) + rc('first', r.first !== '' && r.first != null ? sl(+r.first) : '') + rc('aav', r.aav !== '' && r.aav != null ? money(r.aav) : '');
          for (k = 1; k <= 8; k++) row += one && k <= yrs ? rc('cl' + k, r['cl' + k], 1) : na; }
        else {
          row += (r.event === 'buy_out' && it ? buyoutTD(bo(r)) : (terms ? cellHTML(def('ctype'), r, i, a) : na) + chlTD + (terms ? selTD('years', i, a, yrsOpts, r.years) : na) + (terms ? (lnk ? roTD(r.first !== '' && r.first != null ? sl(+r.first) : '—') : vcTD('first', i, a, vk('first'), r.first == null ? '' : String(r.first))) : na) + (terms ? cellHTML(def('aav'), r, i, a) : na));
          for (k = 1; k <= 8; k++) row += one && k <= yrs ? vcTD('cl' + k, i, a, vk('clause'), r['cl' + k]) : na; }
        body += row + d.map(function (x, n) { return '<td class="num d" data-d="' + n + '">' + esc(x) + '</td>'; }).join('') + alertTD(a, it && (it.kind === 'new' || it.edited), t(it && it.kind === 'new' ? 'ev.remove' : 'ev.undo_edit')).replace('data-rm="@"', 'data-rm="' + i + '"') + '</tr>';
      }
      var head = '<tr>' + sc.map(headTH).join('') + '<th class="d">' + esc(t('col.last_season')) + '</th><th class="d">' + esc(t('col.end_date')) + '</th><th></th><th></th></tr>';
      return { html: '<div class="scroll' + (items.length > 14 ? ' vs' : '') + '"><table class="grid ev ct" id="grid" aria-labelledby="ev-grid-h"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: total };
    }
    // ---- panneau « Saison morte » d'Effectif › Contrats (série du 2026-12-12, point 3 ; maquette docs/maquettes/serie_contrats_repechage.html, section A,
    // variante A2 approuvée par Gabriel le 2026-12-12 : liste en colonnes, repliable, état sur une ligne à part sous chaque joueur) ----
    // Contrats qui se terminent à la saison en cours S (FTROSTER.offseason = FTROSTER.expiringContracts, seule définition, aussi lue par Analyse ›
    // Contrats › Saison suivante : avec l'équipe le 30 juin S+1, glissement compris, déjà prolongés compris) ; statut RFA ou UFA deviné (FTROSTER.faStatusOf). « Prolonger » : ligne de grille pré-remplie (joueur, rfa_extension ou
    // ufa_extension selon le statut, 30 juin S+1, 1re saison S+1) ; « Ajouter un agent libre » : ligne vide, free_agent, 1er juillet S+1. Tout reste
    // modifiable dans la grille ; les lignes créées sont des saisies en attente ordinaires (Ctrl+Z, Effacer mes saisies, Enregistrer les modifications),
    // marquées osn (numéro) ; leurs dates tombent dans la saison S (frontière du 16 septembre, 2026-12-13). Affiché seulement après le repêchage de fin de saison
    // (FTSEASON.afterDraft, lu par la coquille : FTSHELL.afterDraft ; DATA.franchise.after_draft le remplace dans les tests) et pour la saison S.
    var OS_FOLD_KEY = 'ft_ct_offseason_v1';   // '0' : panneau replié ; sinon déplié (docs/CONVENTIONS.md, clés localStorage)
    function osAfterDraft() { var f = DATA.franchise || {}; if (f.after_draft != null) return !!f.after_draft; var SH = root.FTSHELL; return !!(SH && SH.afterDraft && SH.afterDraft()); }
    function osShown() { return state.tab === 'ct' && state.season === DATA.franchise.current && !!DATA.t && !!FR && osAfterDraft(); }
    // Repli automatique (Gabriel, 2026-12-13) : quand tous les contrats qui se terminent sont prolongés, le panneau se replie, sauf si on l'a rouvert
    // depuis (valeur 'a') ; '0' : replié par l'utilisateur ; '1' ou absent : déplié tant qu'il reste un contrat à traiter
    function osFull(M) { M = M || (osShown() ? osModel() : null); return !!M && M.list.length > 0 && M.nOn === M.list.length; }
    function osOpen(M) { if (state.osForce) return true; var v = null; try { v = store ? store.get(OS_FOLD_KEY) : null; } catch (e) { v = null; } return osFull(M) ? v === 'a' : v !== '0'; }
    function osFold() { var full = osFull(), o = !osOpen(); state.osForce = false; try { if (store) store.set(OS_FOLD_KEY, o ? (full ? 'a' : '1') : '0'); } catch (e) { /* stockage bloqué : l'état vaut pour la visite */ } return o; }
    // ---- va-et-vient avec Analyse › Hiérarchie (Gabriel, 2026-12-13 ; maquette docs/maquettes/saison_morte_hierarchie.html, approuvée le 2026-12-14) ----
    // Aller : analysis.html#depth/proj (projection S+1 pour cette visite seulement). Retour : roster.html#contracts/os[/<joueur>] : le panneau est
    // déplié pour cette visite (state.osForce, sans écrire ft_ct_offseason_v1), le focus va sur son titre ou sur la ligne du joueur (osArrival).
    // Sous-vue lue une fois à l'ouverture (même schéma que results.html#standings/history) ; les saisies en attente restent dans ft_events_v1_f<id>.
    function osHashArrival() {
      var h = ''; try { h = decodeURIComponent(String((typeof location !== 'undefined' && location.hash) || '').slice(1)); } catch (e) { h = ''; }
      var m = /^contracts\/os(?:\/(\d+))?$/.exec(h); return m ? { pid: m[1] ? +m[1] : null } : null;
    }
    var OS_DEPTH = 'analysis.html#depth/proj', OS_DEPTH_PLAIN = 'analysis.html#depth';
    // adresse de l'aller ; dernier joueur du panneau touché (Prolonger, Voir la ligne) : le retour reviendra sur sa ligne
    function osDepthHref() { return OS_DEPTH + (state.osLast != null ? '/' + state.osLast : ''); }
    // « Enregistrer puis voir » : l'envoi ordinaire de l'onglet (doPush : même validation, même refus), puis la relecture de la page (after :
    // live_mount afterPush, qui fait passer à S+1 si une saisie est datée du 16 septembre S+1 ou après). Retour : adresse à ouvrir, ou null si
    // l'envoi est refusé ou échoue (on reste sur Contrats, avec le message de l'envoi). Saison passée à S+1 (season() après la relecture) :
    // la saison morte est finie, la Hiérarchie s'ouvre dans son mode habituel (sans projection forcée ni Retour).
    async function osSendThenView(client, after, season) {
      var s0 = DATA.franchise.current, ok = await doPush(client); if (ok === false) return null;
      if (after) { try { await after(); } catch (e) { /* l'envoi a réussi : la page suivante relira la base */ } }
      var s1 = season ? season() : s0; return s1 != null && s1 > s0 ? OS_DEPTH_PLAIN : osDepthHref();
    }
    // contrats en attente : même compte que le compteur de l'onglet Contrats (connect/ft_nav.js : ct + ctx)
    function osPend() { return entries.ct.length + entries.ctx.length; }
    // prolongation d'un joueur : contrat avec termes qui commence après s0 ; une saisie en attente l'emporte (point « non enregistré »)
    function osExtensions(s0) {
      var o = {};
      DATA.base.ct.forEach(function (c) { var r = ctRowOf(c); if (r.pid != null && V.NO_TERMS.indexOf(r.event) < 0 && V.num(r.first) !== null && +r.first > s0) o[r.pid] = { kind: 'base', id: c[0], date: r.date, pending: !!ctEdit(c[0]) }; });
      entries.ct.forEach(function (r, i) { if (r.pid != null && r.pid !== '' && V.NO_TERMS.indexOf(r.event) < 0 && V.num(r.first) !== null && +r.first > s0) o[+r.pid] = { kind: 'new', i: i, pending: true }; });
      return o;
    }
    function osModel() {
      var s0 = DATA.franchise.current, ext = osExtensions(s0), list = FR.offseason(rosterScope(), s0);
      list.forEach(function (e) { e.ext = ext[e.pid] || null; });
      return { s0: s0, list: list, nOn: list.filter(function (e) { return e.ext; }).length };
    }
    function osFound(it) { var f = state.found_ct; return !!(f && it && it.kind === f.kind && (f.kind === 'base' ? it.id === f.id : it.i === f.i)); }
    function osRow(f) { var items = ctItems(); for (var i = 0; i < items.length; i++) if (osFound(items[i])) return i; return -1; }
    function osMark() { var n = 0; entries.ct.forEach(function (r) { if (+r.osn > n) n = +r.osn; }); return n + 1; }
    // « Prolonger » : nouvelle ligne repérée (tr.found) ; retour = rang de la ligne dans la grille (focus sur sa case Type, page)
    // Date proposée (décision de Gabriel du 2026-12-13), fixée au clic : prolongation = le plus tard du 25 juin S+1 et de la date de la plus récente
    // prolongation créée par ce panneau et pas encore envoyée (osn, RFA ou UFA), jamais après le 30 juin S+1 ; agent libre = le plus tard du
    // 1er juillet S+1 et de la date du plus récent contrat signé (pas un rachat ni une libération), de la plus récente transaction ou offre hostile (enregistrés ou en attente),
    // jamais après le 15 septembre S+1 (fin de la saison S).
    function osExtDate(s0) {
      var lo = (s0 + 1) + '-06-25', hi = (s0 + 1) + '-06-30', d = lo;
      entries.ct.forEach(function (r) { if (r.osn && /_extension$/.test(r.event || '') && V.isDate(r.date) && r.date > d) d = r.date; });
      return d > hi ? hi : d;
    }
    function osFaDate(s0) {
      var lo = (s0 + 1) + '-07-01', hi = (s0 + 1) + '-09-15', d = lo, see = function (x) { if (V.isDate(x) && x > d) d = x; };
      DATA.base.ct.forEach(function (c) { var ed = ctEdit(c[0]), ev = ed && ed.event != null ? ed.event : c[3]; if (V.NO_TERMS.indexOf(ev) < 0) see(ed && ed.date != null ? ed.date : c[1]); });   // signatures : pas les rachats ni les libérations
      (DATA.base.tr || []).forEach(function (x) { see(x.date); }); (DATA.base.os || []).forEach(function (x) { see(x.date); });
      entries.ct.forEach(function (r) { if (V.NO_TERMS.indexOf(r.event) < 0) see(r.date); }); entries.trf.forEach(function (r) { see(r.date); }); entries.os.forEach(function (r) { see(r.date); });
      return d > hi ? hi : d;
    }
    function osExtend(pid) {
      state.osLast = +pid; var s0 = DATA.franchise.current, st = FR.faStatusOf(rosterScope(), +pid, s0);
      entries.ct.push({ date: osExtDate(s0), pid: +pid, pname: nameOf(+pid), event: st.status === 'ufa' ? 'ufa_extension' : 'rfa_extension', first: s0 + 1, osn: osMark() });
      persist(); state.found_ct = { kind: 'new', i: entries.ct.length - 1 }; return osRow();
    }
    function osAddFa() {
      entries.ct.push({ date: osFaDate(DATA.franchise.current), event: 'free_agent', osn: osMark() });
      persist(); state.found_ct = { kind: 'new', i: entries.ct.length - 1 }; return osRow();
    }
    // « Voir la ligne » : ligne de la prolongation (saison de sa date si elle est enregistrée dans une autre saison)
    function osGoto(pid) {
      state.osLast = +pid; var x = osExtensions(DATA.franchise.current)[+pid]; if (!x) return -1;
      if (x.kind === 'base' && V.isDate(x.date) && !inSeason(x.date)) state.season = seasonOfD(x.date);
      state.found_ct = x.kind === 'base' ? { kind: 'base', id: x.id } : { kind: 'new', i: x.i }; return osRow();
    }
    // lien « Voir la hiérarchie 2049-50 » : en tête des actions de l'en-tête (visible panneau déplié ou replié) ; avec des contrats en attente,
    // il cite l'avis (aria-describedby)
    function osDepthLink(s1, np) {
      return '<a class="btn quiet" href="' + osDepthHref() + '" data-os-depth="go"' + (np ? ' aria-describedby="osn-pend"' : '') + '>' + shIcon('layers') + esc(fmt('ct.os_depth', [FS.label(s1)])) + '</a>';
    }
    // avis des contrats en attente (dernière rangée de l'en-tête) : « Enregistrer puis voir » (connecté seulement) et « Voir quand même »
    function osPendHTML(s1, np) {
      if (!np) return ''; var sy = FS.label(s1);
      return '<p class="ft-warn" id="osn-pend" role="status" data-pend="' + np + '">' + shIcon('warn') + '<span>' + esc(fmt(np === 1 ? 'ct.os_depth_pend_one' : 'ct.os_depth_pend_other', [np])) + '</span>' +
        (sync.user ? '<button type="button" class="btn small" data-os-depth="send" aria-label="' + esc(fmt('ct.os_depth_send_aria', [sy])) + '"' + (sync.busy ? ' disabled' : '') + '>' + esc(t('ct.os_depth_send')) + '</button>' : '') +
        '<a class="btn small quiet" href="' + osDepthHref() + '" data-os-depth="anyway" aria-label="' + esc(fmt('ct.os_depth_anyway_aria', [sy])) + '">' + esc(t('ct.os_depth_anyway')) + '</a></p>';
    }
    function osPanelHTML(M) {
      var open = osOpen(M), s1 = M.s0 + 1, n = M.list.length, np = osPend(), b = function (x) { return '<b>' + esc(x) + '</b>'; };
      var stH = function (e) {
        if (!e.status) return '<span class="osn-st" title="' + esc(t('ct.os_status_tip')) + '"><b>—</b></span>';
        var why = e.group === 3 ? t('ct.os_why_g3') : e.group === 6 ? t('ct.os_why_g6') : '';
        return '<span class="osn-st" title="' + esc(t('ct.os_status_tip')) + '"><b>' + esc(t('ct.os_' + e.status)) + '</b>' + (why ? '<span class="why">' + esc(why) + '</span>' : '') + '</span>';
      };
      var mkH = function (e) {
        return e.ext ? '<span class="osn-mk on">' + shIcon('check') + esc(t('ct.os_on')) + (e.ext.pending ? '<span class="pd" title="' + esc(t('ct.os_pending')) + '"></span><span class="vh">, ' + esc(t('ct.os_pending')) + '</span>' : '') + '</span>'
          : '<span class="osn-mk off">' + shIcon('dash') + esc(t('ct.os_off')) + '</span>';
      };
      var actH = function (e) {
        return e.ext ? '<button type="button" class="btn small quiet" data-os-goto="' + e.pid + '" aria-label="' + esc(fmt('ct.os_goto_aria', [e.name])) + '">' + esc(t('ct.os_goto')) + '</button>'
          : '<button type="button" class="btn small" data-os-extend="' + e.pid + '" aria-label="' + esc(fmt('ct.os_extend_aria', [e.name])) + '">' + esc(t('ct.os_extend')) + '</button>';
      };
      var body = '', lv = null;
      M.list.forEach(function (e) {
        if (e.level !== lv) { if (lv !== null) body += '</ul>'; lv = e.level; body += '<h4 class="osn-lv">' + esc(fmt('ct.os_lv', [t('level.' + lv), M.list.filter(function (x) { return x.level === lv; }).length])) + '</h4><ul class="osn-l">'; }
        var meta = [e.pos ? t('pc.' + e.pos) : '', e.age == null ? '' : fmt('ah.tr.age', [e.age]), e.aav == null ? '' : money(e.aav)].filter(Boolean).join(', ');
        body += '<li data-pid="' + e.pid + '"><span class="who">' + esc(e.name) + '</span>' + actH(e) + '<span class="meta"><span>' + esc(meta) + '</span>' + stH(e) + '</span>' + mkH(e) + '</li>';
      });
      if (lv !== null) body += '</ul>';
      var sub = n ? TX.fill(esc(t('ct.os_sub')), [b(n), s1, b(M.nOn), b(n - M.nOn)]) : esc(fmt('ct.os_none', [s1]));
      // nom de la section : le titre seul (#osn-t), sans le sous-titre et ses comptes (revue clavier 7)
      return '<section class="card wide osn" aria-labelledby="osn-t"><div class="osn-h"><h3 id="osn-h"><button type="button" class="osn-tg" data-os-fold="1" aria-expanded="' + open + '" aria-controls="osn-b">' +
        shIcon('go', 'osn-chev') + '<span id="osn-t">' + esc(fmt('ct.os_title', [s1])) + '</span></button><span class="sub">' + sub + '</span></h3>' +
        '<div class="acts">' + osDepthLink(s1, np) + '<button type="button" class="btn" data-os-fa="1">' + shIcon('plus') + esc(t('ct.os_add_fa')) + '</button></div>' + osPendHTML(s1, np) + '</div>' +
        '<div class="osn-b" id="osn-b"' + (open ? '' : ' hidden') + '>' + (n ? '<p class="osn-note">' + esc(t('ct.os_help')) + '</p>' + body +
        '<p class="osn-key"><span>' + shIcon('check') + esc(t('ct.os_on')) + '</span><span><span class="pd"></span>' + esc(t('ct.os_pending')) + '</span></p>' : '') + '</div></section>';
    }
    // ---- offres hostiles ----
    // toutes les lignes sont nouvelles (les offres enregistrées sont listées dans « Déjà saisi ») ; offre signée : le joueur arrive chez toi et peut
    // se créer sur la ligne (fiche d'arrivée, migration 125, décision de Gabriel du 2026-12-09)
    function osItems() { return entries.os.map(function (r, i) { return { kind: 'new', i: i, r: r }; }); }
    // Offres déjà enregistrées de la saison (« Déjà saisi ») : seule l'équipe (migration 141) se modifie ; elle ne se vide pas (obligatoire depuis la
    // migration 142, refus FT086). Modification gardée dans entries.osx ({ id, partner }), envoyée avec les offres.
    function offerEdit(id) { return entries.osx.filter(function (x) { return x.id === id; })[0]; }
    function offerBase() {
      return (DATA.base.os || []).filter(function (o) { return inSeason(o.date); }).map(function (o, i) {
        var ed = offerEdit(o.id), partner = ed ? ed.partner : (o.partner || '');
        var a = V.validateOffer({ saved: true, partner: partner }, { own: DATA.franchise.code }).filter(function (x) { return x.c === 'partner'; }).map(function (x) { return Object.assign({}, x, { c: 'xpartner' }); });
        return { i: i, o: o, partner: partner, edited: !!ed, a: a };
      });
    }
    function offerTeamSet(i, raw) {
      var b = offerBase()[i]; if (!b) return false;
      var txt = String(raw == null ? '' : raw).trim();
      // jamais vidée (migration 142, FT086) : seul le message, et la case reprend l'équipe enregistrée, comme Échap (revert : connect/grid_input.js)
      if (!txt && b.o.partner) return { ok: false, k: 'val.os_team_required', p: [], revert: true };
      var res = oppRes(txt, b.partner); if (!res.ok) return res;   // jamais ton équipe (FT094)
      var v = res.v || '';
      entries.osx = entries.osx.filter(function (x) { return x.id !== b.o.id; });
      if (v !== (b.o.partner || '')) entries.osx.push({ id: b.o.id, partner: v });   // revenue à l'équipe enregistrée : plus rien à envoyer
      persist(); return true;
    }
    // lien « Ouvrir l'offre hostile du … » (bulle d'un choix cédé en compensation) : onglet Offres hostiles, saison de l'offre, « Déjà saisi » déplié,
    // ligne repérée (.found) ; le focus va sur sa case Équipe (page)
    function openOffer(id) {
      var x = (DATA.base.os || []).filter(function (o) { return o.id === id; })[0]; if (!x) return false;
      state.tab = 'os'; state.season = seasonOfD(x.date); state.found_os = id; return true;
    }
    function osAlerts() {
      var cx = { stints: DATA.stints || null, own: DATA.franchise.code };
      return osItems().map(function (it) { var r = it.r, a = V.validateOffer(r, cx); if (r.pname && r.pid == null && !a.some(function (x) { return x.c === 'pid'; })) a.push({ c: 'pid', level: 'err', k: 'val.player_missing', p: [] }); if (oaArrival('os', r)) a = oaAlerts(r, a); a = newCap('os', it) ? npAlerts(r, a, newList(r), r.date) : pickHint('os', it, a); return npmRowAlerts('os', r, r.date, a, true); });
    }
    function osSetCell(ri, c, raw) {
      if (c === 'pid' && !/^-?\d+$/.test(String(raw == null ? '' : raw).trim())) c = 'pname';   // nom collé ou tapé
      if (/^np_ct_/.test(c)) return entries.os[ri] ? npmCtSet('os', ri, entries.os[ri], c.slice(6), raw) : false;   // contrat de la fenêtre
      if (c === 'pname' || /^np_/.test(c)) return evNewCell('os', osItems()[ri], c, raw);
      if (c === 'xpartner') return offerTeamSet(ri, raw);   // « Déjà saisi » : équipe d'une offre enregistrée
      var def = SCHEMA.os.filter(function (d) { return d[0] === c; })[0]; if (!def) return false;
      var v = String(raw == null ? '' : raw).trim();
      if (c === 'oa') { var r1 = entries.os[ri]; if (!r1 || !oaArrival('os', r1)) return false; var oaRes = oaSet(raw, r1.pid, r1.date, function () { return r1; }); if (oaRes === true) persist(); return oaRes; }   // « OA début » : offre signée seulement
      if (c === 'pid') { var n = v === '' ? null : +v; v = n; }
      else if (def[2] === 'int' || def[2] === 'rsel') { if (v !== '' && isNaN(v)) return false; v = v === '' ? '' : Math.round(+v); }
      else if (def[2] === 'team') { var tres = c === 'partner' ? oppRes(v, (entries.os[ri] || {})[c]) : teamRes(v, 'lg', (entries.os[ri] || {})[c]); if (!tres.ok) return tres; v = tres.v; }   // équipe de l'offre : jamais ton équipe (FT094, oppRes)
      if (ri >= entries.os.length) { entries.os.push(blank('os')); ri = entries.os.length - 1; }
      var r = entries.os[ri]; r[c] = v; if (c === 'pid') { r.pname = v == null ? '' : nameOf(v); dropNew(r); }
      if (c === 'event' && v !== 'signed') { dropNew(r); delete r.oa; }   // nouveau joueur et « OA début » : offre signée seulement
      if (c === 'event' && v === 'signed') newFromName('os', r);
      if (c === 'comp' && v !== 'yes') for (var k = 1; k <= 4; k++) { r['p' + k + 't'] = ''; r['p' + k + 'y'] = ''; r['p' + k + 'r'] = ''; }   // les choix de compensation n'existent qu'avec une compensation
      persist(); return true;
    }
    function osGridHTML() {
      var rows = entries.os, al = osAlerts(), body = '', total = 0, sc = SCHEMA.os, def = function (c) { return sc.filter(function (d) { return d[0] === c; })[0]; }, na = '<td class="d ro na"></td>', rOpts = [1, 2, 3, 4, 5, 6, 7].map(function (x) { return [x, x]; });
      for (var i = 0; i <= rows.length; i++) {
        var r = rows[i] || blank('os'), a = al[i] || [], comp = r.comp === 'yes', it = rows[i] ? { kind: 'new', i: i, r: r } : null;
        total += a.length;
        var row = '<tr data-row="' + i + '">' + cellHTML(def('date'), r, i, a) + newPidCell('os', i, r, a) + cellHTML(def('event'), r, i, a) + sheetTD('os', i, it, r, a) + cellHTML(def('partner'), r, i, a) + cellHTML(def('comp'), r, i, a);
        for (var k = 1; k <= 4; k++) row += comp ? cellHTML(def('p' + k + 't'), r, i, a) + cellHTML(def('p' + k + 'y'), r, i, a) + selTD('p' + k + 'r', i, a, rOpts, r['p' + k + 'r']) : na + na + na;
        body += row + alertTD(a, !!rows[i], t('ev.remove')).replace('data-rm="@"', 'data-rm="' + i + '"') + '</tr>';
      }
      offerBase().forEach(function (b) { total += b.a.length; });   // offres enregistrées sans équipe (« Déjà saisi ») : comptées dans la barre d'état
      var head = '<tr>' + sc.map(headTH).join('') + '<th></th><th></th></tr>';
      return { html: '<div class="scroll"><table class="grid ev os" id="grid" aria-labelledby="ev-grid-h"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: total };
    }


    // ---- transactions : un échange = deux équipes × 5 éléments (joueur ou choix), champs conditionnels selon le type ----
    var TR_SIDES = ['out', 'in'];
    // logo d'une équipe : pastille FTLOGO (logo perso, sinon LNH, sinon disque aux couleurs de l'équipe) ; le nom suit déjà, d'où noCode.
    // Ton équipe : couleurs de la franchise (--base1, --base2) ; autre équipe : team.color_1, color_2 ; inconnue : disque neutre (--muted).
    function teamLogo(code) {
      if (!code) return ''; var tm = TEAMS[code] || {}, own = code === DATA.franchise.code && DATA.franchise.colors && DATA.franchise.colors[0];
      return FTLOGO.chip(code, { c1: own ? DATA.franchise.colors[0] : tm.c1, c2: own ? DATA.franchise.colors[1] : tm.c2, custom: tm.logo, esc: esc, noCode: true });
    }
    function newSlot() { return { type: '', pid: null, pname: '', np: null, touched: false, ret: '', ryears: '', orig: '', year: '', round: '' }; }
    function newTrade() { var last = entries.trf[entries.trf.length - 1], o = { date: (last && last.date) || DATA.franchise.date, partner: '', editId: null, out: [], in: [] }; for (var i = 0; i < TR_SLOTS; i++) { o.out.push(newSlot()); o.in.push(newSlot()); } return o; }
    function trFromBase(x) {
      var o = { date: x.date, partner: x.partner, editId: x.id, out: [], in: [] }; for (var i = 0; i < TR_SLOTS; i++) { o.out.push(newSlot()); o.in.push(newSlot()); }
      var n = { out: 0, in: 0 }; x.assets.forEach(function (a) { var s = o[a[0]][n[a[0]]++]; if (!s) return; s.type = a[1]; if (a[1] === 'player') { s.pid = a[2]; s.pname = nameOf(a[2]); s.base = 1; s.ret = a[6] == null ? '' : a[6]; s.ryears = a[7] == null ? '' : a[7]; } else { s.year = a[3] == null ? '' : a[3]; s.round = a[4] == null ? '' : a[4]; s.orig = a[5] || ''; } });
      return o;
    }
    function trSetCell(ti, c, raw) {
      var v = String(raw == null ? '' : raw).trim(), parts = c.split(':'), field = parts.length === 3 ? parts[2] : c;
      if (parts.length === 1) { if (c === 'partner') { var pres = teamRes(v, 'opp', (entries.trf[ti] || {}).partner); if (!pres.ok) return pres; v = pres.v; } else if (c !== 'date') return false; }
      else if (['out', 'in'].indexOf(parts[0]) < 0 || +parts[1] >= TR_SLOTS) return false;
      else if (field === 'pid') { var pk = plPick(v, entries.trf[ti] || null); if (!pk.ok) return pk; v = pk.pid; }
      else if (field === 'orig') { var ores = teamRes(v, 'lg', ((((entries.trf[ti] || {})[parts[0]] || [])[+parts[1]]) || {}).orig); if (!ores.ok) return ores; v = ores.v; }
      else if (field === 'ret') { v = FU.parseMoney(v, state.lang); if (v !== '' && isNaN(v)) return false; }   // salaire retenu : montant (FU.parseMoney)
      else if (['ryears', 'year', 'round'].indexOf(field) >= 0) { v = GIC.num(v, state.lang); if (v !== '' && isNaN(v)) return false; v = v === '' ? '' : Math.round(+v); }
      else if (field === 'type' && v !== '' && v !== 'player' && v !== 'pick') return false;
      else if (field === 'oa') {   // « OA début » : joueur reçu seulement (oaSet)
        var tr1 = entries.trf[ti], s1 = tr1 && parts[0] === 'in' ? tr1.in[+parts[1]] : null; if (!s1 || s1.type !== 'player') return false;
        var oaRes = oaSet(raw, s1.pid, tr1.date, function () { return s1; }); if (oaRes === true) persist(); return oaRes;
      }
      var tr = entries.trf[ti]; if (!tr) { tr = newTrade(); entries.trf.push(tr); }
      if (parts.length === 3 && parts[0] === 'in' && /^np_ct_/.test(field)) return npmCtSet('tr', ti, tr.in[+parts[1]], field.slice(6), raw);   // contrat de la fenêtre
      if (parts.length === 3 && parts[0] === 'in' && (field === 'pname' || /^np_/.test(field))) { delete tr.in[+parts[1]].base; var sl0 = tr.in[+parts[1]]; if (field === 'pname') setInName(tr, sl0, String(raw == null ? '' : raw)); else { var nres = hpSet(sl0, field.slice(3), raw); if (nres !== true) return nres; } persist(); return true; }
      if (parts.length === 1) tr[c] = v;
      else {
        var sl = tr[parts[0]][+parts[1]]; sl[field] = v; if (field === 'pid') sl.pname = v == null ? '' : nameOf(v);
        if (field === 'pid' || field === 'type') delete sl.base;   // élément reçu d'un échange enregistré remplacé : nouvelle arrivée (fenêtre)
        // champs conditionnels : un joueur n'a ni équipe d'origine, ni année, ni ronde ; un choix n'a ni joueur ni rétention
        if (field === 'type') { if (v !== 'player') { sl.pid = null; sl.pname = ''; sl.ret = ''; sl.ryears = ''; delete sl.oa; } if (v !== 'pick') { sl.orig = ''; sl.year = ''; sl.round = ''; } }
      }
      persist(); return true;
    }
    // nom tapé côté reçu : joueur reconnu → lié ; inconnu ou proche → nouveau joueur à créer (prénom, nom, poste, date facultative)
    function setInName(tr, sl, text) {
      var list = inList(tr), v = PC.complete(text.trim(), null, list), res = PC.resolve(v, null, list, 'new');
      sl.touched = true; sl.type = 'player';
      // nom exact d'un joueur connu : plus de lien d'office, question « Même joueur ? » (décision du 2026-11-17)
      if ((res.st === 'linked' || res.st === 'hist') && res.p.label && HO.norm(v) === HO.norm(res.p.label)) { sl.pid = res.p.id; sl.pname = res.p.name; sl.np = null; delete sl.hc; delete sl.homo; return; }   // étiquette d'homonyme choisie : ce joueur-là
      if (res.st === 'linked' || res.st === 'hist') { var k = HO.norm(res.p.name); sl.pid = null; sl.pname = res.p.name; sl.np = null; delete sl.homo; sl.hc = list.filter(function (p) { return HO.norm(p.name) === k; }).map(function (p) { return p.id; }); return; }
      delete sl.hc; delete sl.homo;
      sl.pid = null; sl.pname = v; if (!v) { sl.np = null; return; }
      var w = v.split(/\s+/), np = sl.np || npBlank();
      if (!sl.np || (np.first + ' ' + np.last).trim() === '') { np.first = w[0] || ''; np.last = w.slice(1).join(' '); }
      sl.np = np;
    }
    // Registre des choix pour les avertissements d'un choix (FTV.pickContext) : choix de départ de la page (draft.initial) ; échanges et offres
    // hostiles enregistrés reconstruits de base.tr et base.os (FTV.draftTrades, FTV.draftOffers : à jour après un enregistrement ou « Recharger les
    // données ») ; sélections (base.picks, relues par doPull et après un enregistrement dans Transactions) ; cartes en cours (entries.trf, ordre des cartes)
    function pickCtx() {
      if (!DATA.draft) return null;
      var cards = entries.trf.map(function (tr) { var p = []; TR_SIDES.forEach(function (side) { tr[side].forEach(function (sl) { if (sl.type === 'pick') p.push([side, sl.year, sl.round, sl.orig]); }); });
        return { date: tr.date, partner: tr.partner, editId: tr.editId == null ? null : tr.editId, picks: p }; });
      var osName = function (id) { var o = (DATA.base.os || []).filter(function (x) { return x.id === id; })[0]; return o ? nameOf(o.pid) : ''; };   // joueur de l'offre hostile (bulle d'un choix cédé en compensation)
      return V.pickContext({ franchise: DATA.franchise, draft: { initial: DATA.draft.initial, trades: V.draftTrades(DATA.base.tr), offers: V.draftOffers(DATA.base.os) }, base: { picks: DATA.base.picks || {} }, osName: osName }, cards);
    }
    function trModel() {
      var rows = [], meta = [], cx = ctx(); cx.stints = DATA.stints || null;
      entries.trf.forEach(function (tr, ti) { TR_SIDES.forEach(function (side) { tr[side].forEach(function (sl, s) {
        if (!(sl.type || sl.pid || sl.ret !== '' || sl.ryears !== '' || sl.orig || sl.year !== '' || sl.round !== '')) return;
        rows.push({ date: tr.date, partner: tr.partner, grp: 'g' + ti, dir: side, type: sl.type, pid: sl.pid, pname: sl.pname, np: side === 'in' ? sl.np : null, hc: side === 'in' ? sl.hc || null : null, homo: side === 'in' ? sl.homo || null : null, touched: sl.touched, inl: side === 'in' ? inList(tr) : null, year: sl.year, round: sl.round, orig: sl.orig, ret: sl.ret, ryears: sl.ryears, oa: side === 'in' && sl.oa != null ? sl.oa : '', sl: side === 'in' ? sl : null }); meta.push({ t: ti, side: side, s: s }); }); }); });
      var groups = V.tradeGroups(rows), gA = {}; groups.order.forEach(function (k) { gA[k] = V.validateTradeGroup(rows, groups.g[k]); });
      var PK = pickCtx();
      var alerts = rows.map(function (r, i) {
        var a = V.validateTradeRow(r, cx).filter(function (x) { return x.c !== 'date' && x.c !== 'partner' && x.c !== 'dir'; });
        // choix de repêchage complet et sans erreur : avertissement d'après le registre des choix à la date de la carte (un seul, sur le groupe des trois champs)
        if (PK && r.type === 'pick' && !a.some(function (x) { return x.c === 'year' || x.c === 'round' || x.c === 'orig'; })) { var pw = V.pickWarning(PK, meta[i].t, r.dir, r.year, r.round, r.orig); if (pw) a.push(pw); }
        if (r.type === 'player' && r.pid && V.isDate(r.date) && cx.stints) { var act = V.activeAt(cx.stints, r.pid, r.date); if (r.dir === 'out' && !act) a.push({ c: 'pid', level: 'err', k: 'val.player_not_active', p: [] }); if (r.dir === 'in' && act && !ownIn(entries.trf[meta[i].t])[r.pid]) a.push({ c: 'pid', level: 'warn', k: 'val.trade_player_already_ours', p: [] }); }
        // nouveau joueur reçu : fiche d'arrivée (prénom, nom, poste, statut obligatoires ; naissance facultative, obligatoire pour un homonyme « autre joueur »)
        var hst = HO.status(r.hc && r.hc.length ? trCands(r) : [], r.homo);
        if (r.np || hst === 'ask' || (r.dir === 'in' && r.type === 'player' && hpOf(r.sl))) a = npAlerts(r, a, r.inl, r.date);
        else if (r.pid == null && r.pname) a.push({ c: 'pid', level: 'err', k: 'val.player_missing', p: [] });
        if (r.dir === 'in' && r.type === 'player') a = oaAlerts(r, a);   // « OA début » d'un joueur reçu
        if (r.dir === 'in') a = npmRowAlerts('tr', r.sl, r.date, a, true);   // fenêtre de la fiche d'arrivée : contrat, « À compléter »
        return a; });
      var head = entries.trf.map(function (tr, ti) {
        var a = [], k = (tr.date || '') + '|' + (tr.partner || '') + '|g' + ti;
        if (!V.isDate(tr.date)) a.push({ c: 'date', level: 'err', k: 'val.date_format', p: [] });
        var tb = tr.editId != null ? (DATA.base.tr || []).filter(function (x) { return x.id === tr.editId; })[0] : null;
        if (tb && V.isDate(tr.date) && tr.date !== tb.date) tr.in.forEach(function (sl) { if (sl.base && sl.type === 'player' && sl.pid != null) { pushW(a, ctShiftOverlap('tr', sl.pid, tb.date, tr.date)); pushW(a, arrivalAfterDeparture(sl.pid, tb.date, tr.date)); } });
        if (!tr.partner) a.push({ c: 'partner', level: 'err', k: 'val.required', p: [] }); else if (tr.partner === DATA.franchise.code) a.push({ c: 'partner', level: 'err', k: 'val.trade_self', p: [] });
        if (!groups.g[k]) a.push({ c: 'items', level: 'warn', k: 'val.trade_empty', p: [] }); else (gA[k] || []).forEach(function (x) { a.push({ c: 'items', level: x.level, k: x.k, p: x.p || [] }); });
        return a; });
      return { rows: rows, meta: meta, alerts: alerts, head: head };
    }
    function trSlotAlerts(m, ti, side, s) { for (var i = 0; i < m.meta.length; i++) if (m.meta[i].t === ti && m.meta[i].side === side && m.meta[i].s === s) return m.alerts[i]; return []; }
    // case d'une carte → span.lcell (même coin, même bulle que td.ci, comme les mises en page libres de season/grid_engine.js) : les trois champs
    // d'un choix partagent la colonne « Joueur ou choix de repêchage », chacun avec sa propre case d'erreur
    function trLcell(td) { var x = /^<td[^>]*?class="([^"]*)"([^>]*)>([\s\S]*)<\/td>$/.exec(td); return x ? '<span class="lcell ' + x[1] + '"' + x[2] + '>' + x[3] + '</span>' : td; }
    // Carte d'échange en deux volets, « Cédé » puis « Reçu », une ligne par élément (dette n° 26, maquette docs/maquettes/dettes_26_22.html,
    // variante A approuvée par Gabriel le 2026-12-09). Volets l'un sous l'autre sous 1 340 px de carte, côte à côte au-delà (requête de conteneur).
    // Tab : tout le volet cédé, puis tout le volet reçu (ordre du DOM). Sélecteurs stables inchangés : section.tcard[data-ti], .cell[data-r][data-c]
    // (data-c="out|in:<élément>:<champ>"), button.tsave[data-act="save-trade"] ; le bloc « nouveau joueur » (tr.npx-row) est sous l'élément, dans son volet.
    function trCardHTML(ti, m) {
      var tr = entries.trf[ti] || newTrade(), ha = m.head[ti] || [], ours = DATA.franchise.code, na = '<td class="d ro na"></td>', rOpts = [1, 2, 3, 4, 5, 6, 7];
      var all = ha.slice(), ae = function (a, c) { return a.filter(function (x) { return x.c === c; }); };
      var lbl = function (s, k2, k3) { return ' aria-label="' + esc(fmt('tr.element', [s + 1]) + ', ' + t(k2) + (k3 ? ', ' + t(k3) : '')) + '"'; };   // nom accessible : « Élément 1, Rétention, Montant »
      var inp = function (side, s, f, a, val, cls, al0) { var c = side + ':' + s + ':' + f, al = ae(a, f), mo = cls === 'money'; return tipTD('<td class="ci' + cellClass(al, f) + '"><input class="cell ' + (mo ? 'int money' : cls || 'int') + '" data-r="' + ti + '" data-c="' + c + '" value="' + esc(mo ? money(val) : val == null ? '' : val) + '"' + (mo || cls === 'int' ? ' inputmode="numeric"' : '') + ' autocomplete="off"' + (al0 || '') + '></td>', al, f); };   // montant : affiché selon la langue, relu par FU.parseMoney
      var sel = function (side, s, f, a, opts, val, al0) { var c = side + ':' + s + ':' + f, al = ae(a, f); return tipTD('<td class="ci' + cellClass(al, f) + '"><select class="cell" data-r="' + ti + '" data-c="' + c + '"' + (al0 || '') + '><option value=""></option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></td>', al, f); };
      // choix de repêchage : équipe (étiquette pour lecteurs d'écran seulement, son nom suffit à l'écran), année et ronde (étiquettes visibles)
      // Avertissement sur le choix (maquette serie_contrats_repechage, variante B1 approuvée par Gabriel le 2026-12-12) : les trois champs teintés (.pk.pkw),
      // un seul coin (sur Équipe), une seule bulle sous le groupe (.al-tip.al-start, 340 px), décrite par les trois champs (aria-describedby).
      // Cas « échangé » : lien « Ouvrir la transaction du … » dans la bulle (role="note"), atteint par Tab depuis Ronde.
      var pick = function (side, s, sl, a) {
        var pw = ae(a, 'pick')[0], id = 'al-' + ti + '-' + side + '_' + s + '_pick', d = pw ? ' aria-describedby="' + id + '"' : '';
        var orig = tipTD('<td class="ci' + (cellClass(ae(a, 'orig'), 'orig') || (pw ? ' warn' : '')) + '">' + VC.cellHTML({ kind: vk('lg'), r: ti, c: side + ':' + s + ':orig', v: sl.orig || '', cls: 'tcombo', label: t('tr.pick_team') }, esc, t) + '</td>', a, 'orig');
        if (pw && !/aria-describedby=/.test(orig)) orig = orig.replace(/<(input|select)\b/, '<$1' + d);
        return '<td class="ci pkc"><div class="pk' + (pw ? ' pkw' : '') + '"><label class="t"><span class="vh">' + esc(t('tr.pick_team')) + '</span>' + trLcell(orig) + '</label>' +
          '<label class="y"><span>' + esc(t('tr.pick_year')) + '</span>' + trLcell(inp(side, s, 'year', a, sl.year, 'int', d)) + '</label>' +
          '<label class="r"><span>' + esc(t('tr.pick_round')) + '</span>' + trLcell(sel(side, s, 'round', a, rOpts.map(function (x) { return [x, x]; }), sl.round, d)) + '</label>' + (pw ? pickTipHTML(pw, id, ti + '-' + side + '-' + s) : '') + '</div></td>';
      };
      var volet = function (side) {
        var own = side === 'out', code = own ? ours : tr.partner, hid = 'tside-' + ti + '-' + side, rows = '';
        for (var s = 0; s < TR_SLOTS; s++) {
          var sl = tr[side][s], a = trSlotAlerts(m, ti, side, s), isP = sl.type === 'player', isK = sl.type === 'pick'; all.push.apply(all, a);
          rows += '<tr><th class="el" scope="row"><span aria-hidden="true">' + (s + 1) + '</span><span class="vh">' + esc(fmt('tr.element', [s + 1])) + '</span></th>' +
            sel(side, s, 'type', a, [['player', t('tr.type_player')], ['pick', t('tr.type_pick')]], sl.type, lbl(s, 'tr.type')) +
            // volet Reçu : « OA début » entre le joueur et la rétention (maquette oa_arrivee, variante A), hachurée sauf pour un joueur reçu
            (isP ? (own ? plComboTD(ti, side + ':' + s + ':pid', sl, ae(a, 'pid')) : pcbCell(ti, s, sl, a, tr)) + (own ? '' : npmArr('tr', sl) && (sl.pid != null || sl.pname) ? npmTD('tr', 'tr:' + ti + ':' + s, sl, a, sl.pid != null ? nameOf(sl.pid) : sl.pname) : oaTD(ti, 'in:' + s + ':oa', sl, sl.type === 'player' && !!sl.base, sl.pid, tr.date, a)) + inp(side, s, 'ryears', a, sl.ryears, 'int', lbl(s, 'tr.ret_group', 'tr.ret_years')) + inp(side, s, 'ret', a, sl.ret, 'money', lbl(s, 'tr.ret_group', 'tr.ret_amount'))
              : (isK ? pick(side, s, sl, a) : na) + (own ? '' : oaTD(ti, 'in:' + s + ':oa', sl, false)) + na + na) + '</tr>';
        }
        return '<section class="tside" data-side="' + side + '" aria-labelledby="' + hid + '"><h4 class="side" id="' + hid + '">' + teamLogo(code) + '<span><span class="k">' + esc(t(own ? 'tr.sent' : 'tr.received')) + '</span><span class="nm">' + esc(code ? teamName(code) : t('tr.partner_pending')) + '</span></span></h4>' +
          '<table class="grid ev trs2" aria-labelledby="' + hid + '"><colgroup><col class="c-n"><col class="c-t"><col>' + (own ? '' : '<col class="c-oa">') + '<col class="c-ry"><col class="c-ra"></colgroup>' +
          '<thead><tr><th rowspan="2"><span class="vh">' + esc(t('col.number')) + '</span></th><th rowspan="2">' + esc(t('tr.type')) + '</th><th rowspan="2">' + esc(t('tr.detail')) + '</th>' + (own ? '' : oaTH(2)) + '<th colspan="2" class="grp">' + esc(t('tr.ret_group')) + '</th></tr>' +
          '<tr><th class="num">' + esc(t('tr.ret_years')) + '</th><th class="num">' + esc(t('tr.ret_amount')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></section>';
      };
      // pastille de l'en-tête : toutes les alertes de la carte, en-tête ET éléments (avertissements d'un choix compris ; maquette
      // serie_contrats_repechage, section B, pastille 5) ; volets dessinés d'abord pour les compter. Même total que la barre d'état (alerts).
      var hdA = ae(ha, 'date'), hpA = ae(ha, 'partner'), vOut = volet('out'), vIn = volet('in'), total = all.length;
      var html = '<section class="tcard' + (tr.editId ? ' editing' : '') + '" data-ti="' + ti + '"><header class="tch"><label>' + esc(t('col.date')) + '<input class="cell date' + cellClass(hdA, 'date') + '" data-r="' + ti + '" data-c="date" value="' + esc(tr.date) + '"></label>' +
        '<label>' + esc(t('col.partner')) + VC.cellHTML({ kind: vk('opp'), r: ti, c: 'partner', v: tr.partner || '', cls: 'tcombo' + cellClass(hpA, 'partner') }, esc, t) + '</label>' + teamLogo(tr.partner) +
        (tr.editId ? '<span class="tedit">' + esc(fmt('tr.editing', [tr.date])) + '</span>' : '') + (total ? '<span class="badge' + (all.some(function (x) { return x.level === 'err'; }) ? ' bad' : '') + '" title="' + esc(alertsText(all)) + '">' + total + '</span>' : '') +
        (entries.trf[ti] ? saveBtnHTML(tr, ti, trCardErrors(m, ti)) + '<button class="x" data-rm="' + ti + '" title="' + esc(t(tr.editId ? 'tr.undo' : 'ev.remove')) + '" aria-label="' + esc(t(tr.editId ? 'tr.undo' : 'ev.remove')) + '">×</button>' : '') + '</header>' +
        (entries.trf[ti] ? saveMsgHTML(tr, ti, trCardErrors(m, ti)) : '') +
        '<div class="tsides">' + vOut + vIn + '</div></section>';
      return { html: html, alerts: total };
    }
    // bulle d'un choix : texte du cas ; cas « échangé » par un échange enregistré : lien vers sa carte dans « Déjà saisi » (icône des transactions)
    // cas « offre hostile » (why 'offer') : lien vers la ligne de l'offre dans Offres hostiles › « Déjà saisi »
    function pickTipHTML(w, id, key) {
      var p = w.why === 'traded' ? [w.p[0], w.p[1] ? teamName(w.p[1]) : '—'] : w.why === 'offer' && w.p.length === 3 ? [w.p[0], teamName(w.p[1]), w.p[2]] : w.p;
      var go = w.go != null ? '<br><a class="tip-go" id="tgo-' + key + '" href="#tr-' + w.go + '" data-act="trade-go" data-id="' + w.go + '">' + shIcon('swap') + esc(fmt('tr.open_trade', [w.p[0]])) + '</a>'
        : w.goOs != null ? '<br><a class="tip-go" id="tgo-' + key + '" href="#os-' + w.goOs + '" data-act="offer-go" data-id="' + w.goOs + '">' + shIcon('swap') + esc(fmt('tr.open_offer', [w.p[0]])) + '</a>' : '';
      return '<span class="al-tip wn al-start" id="' + id + '" role="' + (go ? 'note' : 'tooltip') + '">' + GIC.tipIc.warn + esc(fmt(w.k, p)) + go + '</span>';
    }
    // lien « Ouvrir la transaction du … » : saison de l'échange, « Déjà saisi » déplié, carte repérée (.found) ; le focus va sur son bouton « Modifier » (page)
    function openTrade(id) {
      var x = (DATA.base.tr || []).filter(function (o) { return o.id === id; })[0]; if (!x) return false;
      state.season = seasonOfD(x.date); state.found_tr = id; return true;
    }
    // ---- bouton « Enregistrer » d'une carte d'échange (maquette approuvée) : un seul échange par appel ----
    function trCardErrors(m, ti) { var n = (m.head[ti] || []).filter(function (x) { return x.level === 'err'; }).length; m.meta.forEach(function (x, i) { if (x.t === ti) n += m.alerts[i].filter(function (a) { return a.level === 'err'; }).length; }); return n; }
    function IC(k) { return PC.IC[k]; }
    function saveBtnHTML(tr, ti, errs) {
      var blocked = errs > 0 || !sync.user, busy = tr.save === 'busy';
      var inner = busy ? '<span class="spin" aria-hidden="true"></span>' + esc(t('tr.saving')) : esc(t('tr.save'));
      return '<button type="button" class="btn tsave" data-act="save-trade" data-ti="' + ti + '" title="' + esc(t('tr.save_title')) + '" aria-describedby="tsave-msg-' + ti + '"' + (blocked || busy ? ' aria-disabled="true"' : '') + (busy ? ' aria-busy="true"' : '') + '>' + inner + '</button>';
    }
    function saveMsgHTML(tr, ti, errs) {
      var m = '', cls = 'mu', role = 'status';
      if (tr.save === 'fail') { cls = 'er'; role = 'alert'; m = IC('err') + '<span>' + esc(fmt('tr.save_failed', [tr.msg || ''])) + '</span>'; }
      else if (!sync.user) m = '<span>' + esc(t('tr.save_login')) + '</span>';
      else if (errs) m = '<span>' + esc(t('tr.save_blocked')) + '</span>';
      return '<p class="tsave-msg ' + cls + '" id="tsave-msg-' + ti + '" role="' + role + '">' + m + '</p>';
    }
    // message technique du serveur (droits, JSON…) → texte générique ; les messages en français des fonctions RPC sont gardés
    function codedError(e) { return FE.text(e, t, { sl: sl }); }   // refus SQL codé FTnnn (dette n° 25)
    function plainError(msg) { return /permission denied|JWT|PGRST|json|syntax error|violates|row-level/i.test(msg || '') ? t('sb.failed_generic') : msg; }
    async function saveTrade(client, ti) {
      var tr = entries.trf[ti]; if (!tr || tr.save === 'busy') return false;
      var m = trModel(); if (!sync.user || trCardErrors(m, ti)) return false;
      tr.save = 'busy'; tr.msg = '';
      try {
        var fid = await client.ensureFranchise(); if (fid == null) throw new Error(t('sb.no_franchise'));
        var rows = m.rows.filter(function (r, i) { return m.meta[i].t === ti; });
        if (rows.some(function (r) { return r.pid != null && r.pid < 0; })) throw new Error(t('sb.new_player_first'));
        var date = tr.date, partner = tr.partner, nb = npNoBirth('tr', ti); state.npBirth = [];
        entries.tr = rows; await pushTab(client, fid, 'tr'); entries.tr = [];
        entries.trf.splice(ti, 1); persist();
        if (V.isDate(date)) await pullTab(client, 'tr', seasonOfD(date)); if (V.isDate(date) && seasonOfD(date) !== state.season) await pullTab(client, 'tr', state.season);
        if (DATA.draft) await pullPicks(client);   // sélections relues, comme après « Enregistrer » de l'onglet (doPush)
        if (V.isDate(date)) await pullTab(client, 'ct', seasonOfD(date));   // contrats créés avec les joueurs reçus (migration 150)
        say('ok', 'tr.saved_msg', [date, teamName(partner)]); state.npBirth = nb; return true;
      } catch (e) { entries.tr = []; tr.save = 'fail'; tr.msg = HO.errText(e, t) || codedError(e) || plainError(e.message); persist(); return false; }
      finally { if (tr.save === 'busy') tr.save = ''; }
    }
    // ---- côté reçu : choix d'un joueur avec saisie libre (FTPC) et sous-ligne « nouveau joueur » (maquette approuvée) ----
    function pcbCell(ti, s, sl, a, tr) {
      var al = a.filter(function (x) { return x.c === 'pid' || x.c === 'np'; });
      var hp = !sl.pid && sl.hc && sl.hc.length && HO.status(trCands(sl), sl.homo) === 'ask';   // réponse attendue : état « homo » (trait pointillé orange)
      return '<td class="ci' + (hp ? ' warn' : cellClass(al.filter(function (x) { return x.c === 'pid'; }), 'pid')) + '">' + PC.cellHTML({ r: ti, c: 'in:' + s + ':pname', value: sl.pid ? nameOf(sl.pid) : sl.pname, list: inList(tr), unknown: 'new', combo: true, label: t('tr.player'), touched: sl.touched, noSug: true, res: hp ? { st: 'homo', p: null, near: null } : null }, esc, t) + '</td>';
    }
    // ---- fiche d'arrivée d'un nouveau joueur (maquette docs/maquettes/nouveau_joueur.html, variante A approuvée par Gabriel le 2026-12-09) ----
    // La même sous la ligne de Contrats (agent libre), Mouvements (réclamation), Offres hostiles (offre signée) et sous l'élément reçu d'un échange.
    // Quatre volets nommés comme les groupes de l'Effectif de départ (Identité, Profil, Repêchage, Nationalité et arrivée), 19 cases dans son ordre
    // (V.NP_ORDER : le collage d'une ligne est le même partout). Obligatoire : nom en gras suivi d'un point (forme et texte, pas seulement la couleur).
    // Case sans objet hachurée : poste secondaire d'un gardien, repêchage d'un « Non repêché », matchs précédents d'un vétéran. Seules les obligatoires
    // vides et les valeurs refusées sont rouges ; ce qui manquera est dit une fois, en neutre, au pied (naissance : où la lire dans le jeu).
    // Ligne grise : valeurs calculées en lecture seule (âge à l'arrivée, clé, arrivée). Jauge : une coche par renseignement (17), nombre écrit à côté.
    // Sélecteurs stables : .npf[data-np="npx-<onglet>-<ligne>"] (échange : npx-<carte>-<élément>) ; champs .cell[data-r][data-c="<pré>np_<champ>"],
    // pré = '' (grilles) ou 'in:<élément>:' (échange), champ = V.NP_ORDER ; messages #<id>-<champ>-m, pied #<id>-foot.
    // o : { r, pre, pc (data-c de la case Joueur), id, sl: { np, pname, touched, hc, homo }, al, list, tag, note, on (date d'arrivée), via (clé du motif) }
    var NP_IC = {
      info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7v4.4" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="4.8" r="1" fill="currentColor"/></svg>',
      cal: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3" stroke="currentColor" stroke-width="1.5"/></svg>'
    };
    var NP_FS = [['id', 'pl.grp_identity', ['first', 'last']], ['pr', 'start.grp_profile', ['pos', 'pos2', 'num', 'height', 'weight', 'birth', 'hand', 'ptype']],
      ['dr', 'pl.grp_draft', ['undr', 'dy', 'dr', 'dp', 'dteam']], ['ar', 'start.grp_arrival', ['country', 'status', 'gp1', 'gp2']]];
    var NP_SHORT = { pos2: 1, gp1: 1, gp2: 1 };   // libellé court affiché (libellé complet en infobulle)
    var NP_GAUGE = ['first', 'last', 'pos', 'status', 'pos2', 'num', 'height', 'weight', 'birth', 'hand', 'ptype', 'country', 'dy', 'dr', 'dp', 'dteam'];
    // nom du menu du jeu où se lit la date de naissance (« Modifier joueur » / “Edit Player”, confirmé par Gabriel le 2026-12-09) : mis en évidence
    function npGame(html) { return html.replace(/(« Modifier joueur »|“Edit Player”|"Edit Player")/, '<span class="game">$1</span>'); }
    function npfHTML(o) {
      var np = o.sl.np, id = o.id, ri = o.r, g = FP.GROUP[np.pos] || null, hst = HO.status(o.sl.hc && o.sl.hc.length ? trCands(o.sl) : [], o.sl.homo);
      var has = function (k) { var x = np[k]; return x !== '' && x != null && String(x).trim() !== ''; };
      var al = o.al.filter(function (x) { return x.c === 'np'; }), byF = {}, v = V.validateArrival(np, { on: o.on, homo: hst }), req = {};
      al.forEach(function (x) { if (x.f && (!byF[x.f] || (byF[x.f].level !== 'err' && x.level === 'err'))) byF[x.f] = x; });
      v.req.forEach(function (f) { req[f] = 1; });
      var isReq = function (f) { return V.NP_REQ.indexOf(f) >= 0 || ((f === 'gp1' || f === 'gp2') && np.status === 'Rookie'); };
      var isNa = function (f) { return (f === 'pos2' && np.pos === 'G') || (V.NP_DRAFT.indexOf(f) >= 0 && !!np.undr) || ((f === 'gp1' || f === 'gp2') && np.status !== 'Rookie'); };
      var fid = function (f) { return id + '-' + f; }, dc = function (f) { return ' data-r="' + ri + '" data-c="' + o.pre + 'np_' + f + '"'; };
      // messages d'un volet : un même message pour plusieurs cases (repêchage incomplet) est écrit une fois, avec les noms des cases
      var mid = {}, grp = {}, gord = {};
      NP_FS.forEach(function (x) { x[2].forEach(function (f) { var a = byF[f]; if (!a || !a.k || isNa(f)) return; var key = a.level + '|' + PC.fill(t(a.k), a.p || []);
        if (!grp[x[0] + key]) { grp[x[0] + key] = { er: a.level === 'err', tx: key.slice(key.indexOf('|') + 1), fs: [] }; (gord[x[0]] = gord[x[0]] || []).push(grp[x[0] + key]); }
        grp[x[0] + key].fs.push(f); mid[f] = fid(grp[x[0] + key].fs[0]) + '-m'; }); });
      var aria = function (f) { var a = byF[f], rq = isReq(f); return ' id="' + fid(f) + '" aria-describedby="' + (mid[f] ? mid[f] + ' ' : '') + id + '-foot"' + (rq ? ' aria-required="true"' : '') + ((a && a.level === 'err') || req[f] ? ' aria-invalid="true"' : ''); };
      var inp = function (f, val, more) { return '<input class="cell"' + dc(f) + ' value="' + esc(val == null ? '' : val) + '" autocomplete="off"' + aria(f) + (more || '') + '>'; };
      var sel = function (f, opts) { var val = np[f] || ''; if (val && !opts.some(function (x) { return x[0] === val; })) opts = opts.concat([[val, val]]); return '<select class="cell"' + dc(f) + aria(f) + '><option value=""></option>' + opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === val ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'; };
      var num = ' inputmode="numeric"';
      var ctl = function (f) {
        switch (f) {
          case 'first': case 'last': return inp(f, np[f]);
          case 'pos': return sel(f, V.POS.filter(function (p) { return !o.grp || FP.GROUP[p] === o.grp; }).map(function (p) { return [p, t('pc.' + p)]; }));
          case 'pos2': return sel(f, (np.pos ? V.secondaryOptions(np.pos) : V.POS.filter(function (p) { return p !== 'G'; })).map(function (p) { return [p, t('pc.' + p)]; }));
          case 'num': case 'dy': case 'dr': case 'dp': case 'gp1': case 'gp2': return inp(f, np[f], num);
          case 'height': return inp(f, has('height') ? FU.fmtHeight(np.height, state.lang) : '');
          case 'weight': return inp(f, has('weight') ? FU.fmtWeight(np.weight, state.lang) : '', num);
          case 'birth': return inp(f, np.birth, num + ' placeholder="' + esc(t('ui.date_ph')) + '"');
          case 'hand': return sel(f, [['L', t('hand.L')], ['R', t('hand.R')]]);
          case 'ptype': return sel(f, npTypes(g).map(function (x) { return [x, FP.PTSLUG[x] ? t('ptype.' + FP.PTSLUG[x]) : x]; }));
          case 'status': return sel(f, [['Rookie', t('pl.st_rookie')], ['Veteran', t('pl.st_veteran')]]);
          case 'country': return VC.cellHTML({ kind: vk('country'), r: ri, c: o.pre + 'np_country', v: np.country || '', attrs: aria(f) }, esc, t);
          case 'dteam': return VC.cellHTML({ kind: vk('teams'), r: ri, c: o.pre + 'np_dteam', v: np.dteam || '', cls: 'tcombo', attrs: aria(f) }, esc, t);
        }
        return '';
      };
      var field = function (f) {
        var lb = npLabel(f, !!NP_SHORT[f]), full = npLabel(f);
        if (f === 'undr') return '<label class="nf chk"><input type="checkbox" class="cell"' + dc(f) + ' id="' + fid(f) + '"' + (np.undr ? ' checked' : '') + '>' + esc(t('col.undrafted')) + '</label>';
        if (isNa(f)) return '<div class="nf na" data-na="' + o.pre + 'np_' + f + '"><span>' + esc(lb) + '</span><span class="na-box" title="' + esc(t('ui.na_cell')) + '"></span><span class="vh">' + esc(t('ui.na_cell')) + '</span></div>';
        var a = byF[f], cls = 'nf' + (isReq(f) ? ' rq' : '') + (a ? (a.level === 'err' ? ' err' : ' wn') : req[f] ? ' err' : '');
        return '<div class="' + cls + '"><label for="' + fid(f) + '"' + (lb !== full ? ' title="' + esc(full) + '"' : '') + '>' + esc(lb) + '</label><span class="nf-in lcell">' + ctl(f) + '</span></div>';
      };
      // messages d'un volet : une ligne par case, sous ses cases, le nom de la case en gras (la case est reliée par aria-describedby)
      var fsMsgs = function (fsk) {
        var li = (gord[fsk] || []).map(function (g) {
          return '<li class="' + (g.er ? 'er' : 'wn') + '" id="' + fid(g.fs[0]) + '-m">' + IC(g.er ? 'err' : 'warn') + '<span><b>' + esc(g.fs.map(function (f) { return npLabel(f, !!NP_SHORT[f]); }).join(', ')) + '</b> : ' + esc(g.tx) + '</span></li>'; });
        return li.length ? '<ul class="fs-m">' + li.join('') + '</ul>' : '';
      };
      // jauge : une coche par renseignement, remplie = renseigné ; une case sans objet compte comme remplie ; les obligatoires sont plus hautes
      var gauge = NP_GAUGE.map(function (k) { return { on: (V.NP_DRAFT.indexOf(k) >= 0 && np.undr) || (k === 'pos2' && np.pos === 'G') || has(k), rq: V.NP_REQ.indexOf(k) >= 0 }; });
      gauge.push({ on: np.status === 'Veteran' || (np.status === 'Rookie' && has('gp1') && has('gp2')), rq: np.status === 'Rookie' });
      var nOn = gauge.filter(function (x) { return x.on; }).length;
      var gaugeH = '<span class="npf-gauge"><span class="tk" aria-hidden="true">' + gauge.map(function (x) { return '<i class="' + (x.on ? 'on' : '') + (x.rq ? ' rq' : '') + '"></i>'; }).join('') + '</span><span>' + esc(fmt('ui.np_gauge', [nOn, gauge.length])) + '</span></span>';
      var rs = o.sl.touched ? PC.resolve(o.sl.pname, null, o.list, 'new') : null;
      var sug = rs && rs.st === 'near' ? '<button type="button" class="pcb-sug" data-act="pcb-accept" data-r="' + ri + '" data-c="' + o.pc + '" data-name="' + esc(rs.near.name) + '" title="' + esc(PC.fill(t('val.pl_near_new'), [rs.near.name])) + '">' + esc(PC.fill(t('ui.pl_link_to'), [rs.near.name])) + '</button><span class="npf-near">' + PC.IC.warn + esc(PC.fill(t('val.pl_near_new'), [rs.near.name])) + '</span>' : '';
      var age = V.isDate(String(np.birth || '').trim()) && V.isDate(o.on) ? ST.ageOn(String(np.birth).trim(), o.on) : null, key = g && has('first') && has('last') ? g + ' - ' + String(np.first).trim() + ' ' + String(np.last).trim() : '—';
      var ro = '<p class="npf-ro"><span>' + esc(t('ui.np_age_arrival')) + ' <b>' + (age == null ? '—' : age) + '</b></span><span>' + esc(t('ui.np_key')) + ' <b>' + esc(key) + '</b></span><span>' + esc(t('pl.col_acq_date')) + ' <b>' + esc(o.on || '—') + '</b></span><span>' + esc(t('pl.col_acq_via')) + ' <b>' + esc(t(o.via)) + '</b></span></p>';
      // pied : ce qui bloque (rouge), puis ce qui manquera à la création (neutre, jamais bloquant), puis les touches
      var foot = al.filter(function (x) { return !x.f && x.k !== 'val.pl_near_new'; }).map(function (x) { var er = x.level === 'err'; return '<li class="' + (er ? 'er' : 'wn') + '">' + IC(er ? 'err' : 'warn') + '<span>' + esc(PC.fill(t(x.k), x.p || [])) + '</span></li>'; });
      if (v.birth && hst !== 'no') foot.push('<li class="in">' + NP_IC.info + '<span>' + npGame(esc(fmt('val.np_birth_unknown', [t('nav.t.roster.players')]))) + '</span></li>');
      // « OA début » vide (maquette oa_arrivee) : il ne comptera pas dans les cotes moyennes de la saison d'arrivée ; la case est sur la ligne de l'événement
      var oaNone = oaTyped(o.sl) === null ? '<li class="in">' + NP_IC.info + '<span>' + esc(fmt('ev.oa_none', [sl(V.isDate(o.on) ? seasonOfD(o.on) : state.season)])) + '</span></li>' : '';
      if (v.opt.length) foot.push('<li class="in">' + NP_IC.info + '<span>' + esc(fmt('ui.np_without', [v.opt.map(function (f) { return npLabel(f, f === 'height' || f === 'weight').toLocaleLowerCase(state.lang); }).join(', '), t('nav.t.roster.players')])) + '</span></li>');
      if (oaNone) foot.push(oaNone);
      var keys = '<p class="npf-keys"><span>' + esc(t('ui.np_req_legend')) + '</span><span>' + esc(t('ui.np_keys_enter')).replace(/^([^:]+?)(\s*:)/, '<kbd>$1</kbd>$2') + '</span><span>' + esc(t('ui.np_keys_list')) + '</span><span>' + esc(t('ui.np_keys_paste')) + '</span></p>';
      var fsHTML = function (x) { return '<fieldset class="npf-fs ' + x[0] + '"><legend>' + esc(t(x[1])) + '</legend>' + x[2].map(field).join('') + fsMsgs(x[0]) + '</fieldset>'; };
      if (o.parts) return { grid: '<div class="npf-grid"><div class="npf-r">' + fsHTML(NP_FS[0]) + fsHTML(NP_FS[1]) + '</div><div class="npf-r">' + fsHTML(NP_FS[2]) + fsHTML(NP_FS[3]) + '</div></div>', gauge: gaugeH, sug: sug, ro: ro, foot: foot };   // fenêtre de la fiche d'arrivée (npmHTML)
      return '<div class="npf" role="group" aria-labelledby="' + id + '-h" data-np="' + esc(id) + '"><div class="npf-head"><h4 id="' + id + '-h">' + PC.IC.nw + esc(o.tag) + '</h4><span class="arr">' + esc(o.note) + '</span>' + sug + gaugeH + '</div>' +
        '<div class="npf-grid"><div class="npf-r">' + fsHTML(NP_FS[0]) + fsHTML(NP_FS[1]) + '</div><div class="npf-r">' + fsHTML(NP_FS[2]) + fsHTML(NP_FS[3]) + '</div></div>' + ro +
        '<div class="npf-foot"><ul class="npf-msgs" id="' + id + '-foot" aria-live="polite">' + foot.join('') + '</ul>' + keys + '</div></div>';
    }
    // ---- fenêtre de la fiche d'arrivée (maquette docs/maquettes/fiche_arrivee_modale.html, approuvée par Gabriel le 2026-12-16) ----
    // Quatre arrivées : agent libre (Contrats), réclamation au ballottage (Mouvements), offre hostile signée (Offres hostiles), joueur reçu (carte
    // d'échange), joueur nouveau OU déjà connu. La fenêtre s'ouvre d'elle-même quand la ligne devient une arrivée avec un joueur (setCell, npmAuto),
    // ou par le bouton « Fiche » de la ligne. Volets : « Même joueur ? » (homonymes), Joueur (17 renseignements ; joueur connu : lecture seule),
    // Arrivée (« OA début »), Contrat (Information de base, Clauses ; « Aucun contrat (droits seulement) » pour une réclamation ou un échange).
    // Signature, événement et 1re saison du contrat ne se saisissent pas : date de l'événement, CT_EV, année de contrat de la date (1er juillet).
    // Soumettre : rien n'est écrit dans la base (r.npmOk) ; l'envoi se fait avec l'onglet ou la carte. Finir plus tard / Échap : saisie gardée, ligne
    // « À compléter » (val.npm_incomplete, erreur qui bloque l'envoi). Contrat d'une réclamation, d'une offre ou d'un échange : r.ct (clé
    // contract de ft_save_events_rated, migration 150) ; agent libre : les cases du contrat de la ligne elle-même.
    // État : state.npm = { q: [réf.], i, tried, snap, anim } ; réf. « ct:<i> », « mv:<i> », « os:<i> » (entries) ou « tr:<carte>:<élément> ».
    var CT_EV = { ct: 'free_agent', mv: 'waiver_claim', os: 'offer_sheet', tr: 'traded_for' };
    var NPM_NOTE = { ct: 'ev.np_note_ct', mv: 'ev.np_note_mv', os: 'ev.np_note_os', tr: 'tr.np_note' };
    var NPM_VIA = { ct: 'via.free_agent', mv: 'via.waivers', os: 'via.free_agent', tr: 'via.trade' };
    var NPM_NONE = { tr: 1 };   // case « Aucun contrat (droits seulement) » : joueur reçu par échange seulement (Gabriel, 2026-12-17 : un joueur réclamé au ballottage a toujours un contrat)
    var CT_F = ['ctype', 'chl', 'years', 'aav', 'cl1', 'cl2', 'cl3', 'cl4', 'cl5', 'cl6', 'cl7', 'cl8'];
    var NPM_LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    var NPM_OK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    function npmArr(tab, r) { if (!r) return false; if (tab === 'tr') return r.type === 'player' && !r.base; var k = NEWP[tab]; return !!k && r[k[0]] === k[1]; }
    function npmHas(r) { return (r.pid != null && r.pid !== '') || !!String(r.pname || '').trim(); }
    function npmKey(tab, r) { return npmArr(tab, r) && npmHas(r) ? (r.pid != null && r.pid !== '' ? 'p' + r.pid : 'n' + HO.norm(r.pname)) : ''; }
    function npmAll(tab) {
      var out = [];
      if (tab === 'tr') entries.trf.forEach(function (tr, ti) { tr.in.forEach(function (sl, s) { out.push({ ref: 'tr:' + ti + ':' + s, r: sl }); }); });
      else if (NEWP[tab]) (entries[tab] || []).forEach(function (r, i) { out.push({ ref: tab + ':' + i, r: r }); });
      return out;
    }
    function npmSnapKeys(tab) { var m = {}; npmAll(tab).forEach(function (x) { m[x.ref] = npmKey(tab, x.r); }); return m; }
    // arrivée qui vient d'avoir son joueur (ou d'en changer) : fiche à refaire, fenêtre ouverte (ou ajoutée à l'enchaînement en cours)
    function npmAuto(tab, before) {
      var add = [];
      npmAll(tab).forEach(function (x) { var k = npmKey(tab, x.r); if (k && k !== before[x.ref]) { x.r.npmOk = false; add.push(x.ref); } });
      if (!add.length) return;
      if (state.npm && npmCur()) add.forEach(function (ref) { if (state.npm.q.indexOf(ref) < 0) state.npm.q.push(ref); });
      else { state.npm = { q: add, i: 0, anim: true }; npmMark(); }
      persist();
    }
    function npmOpen(ref) { state.npm = { q: [ref], i: 0, anim: true }; if (!npmCur()) { state.npm = null; return false; } npmMark(); return true; }
    function npmMark() { var x = npmCur(); if (x) state.npm.snap = JSON.stringify(x.r); }
    // fiche affichée : { ref, tab, r, ri (data-r), pre (data-c), date, ti, s } ; null si la réf. n'existe plus (Ctrl+Z, ligne retirée, autre onglet)
    function npmCur() {
      var N = state.npm; if (!N) return null; var ref = N.q[N.i]; if (!ref) return null;
      var p = ref.split(':'), tab = p[0]; if (tab !== state.tab) return null;
      if (tab === 'tr') { var tr = entries.trf[+p[1]], sl = tr && tr.in[+p[2]]; return sl && npmArr('tr', sl) && npmHas(sl) ? { ref: ref, tab: tab, r: sl, ri: +p[1], pre: 'in:' + p[2] + ':', date: tr.date, ti: +p[1], s: +p[2], tr: tr } : null; }
      var i = +p[1], r = (entries[tab] || [])[i]; if (!r || !npmArr(tab, r) || !npmHas(r)) return null;
      var items = tab === 'ct' ? ctItems() : tab === 'os' ? osItems() : mvItems(), ri = -1;
      items.forEach(function (it, k) { if (it.kind === 'new' && it.i === i) ri = k; });
      return ri < 0 ? null : { ref: ref, tab: tab, r: r, ri: ri, pre: '', date: r.date };
    }
    // contrat de la fenêtre : valeurs (agent libre : la ligne ; sinon r.ct) et alertes (agent libre : celles de la ligne, c = champ ;
    // sinon V.validateContract sur un contrat de type CT_EV, c = 'ct_' + champ)
    function npmCt(tab, r) { return tab === 'ct' ? r : r.ct || {}; }
    function npmCtNone(tab, r) { return !!NPM_NONE[tab] && !!(r.ct && r.ct.none); }
    function npmFirst(date) { return V.isDate(date) ? ST.contractYearOf(date) : null; }
    function npmChlOk(tab, c) { return V.CHL_TYPES.indexOf(CT_EV[tab]) >= 0 && c.ctype === 'two_way'; }
    function npmCtAlerts(tab, r, date, a) {
      if (tab === 'ct' || npmCtNone(tab, r)) return a;
      var c = r.ct || {}, o = { id: 'w' + tab, date: date, pid: r.pid != null && r.pid !== '' ? r.pid : null, np: r.pid == null ? r.np : null, event: CT_EV[tab], ctype: c.ctype || '', chl: c.chl ? 1 : 0, years: c.years == null ? '' : c.years, first: npmFirst(date), aav: c.aav == null ? '' : c.aav, entered: false };
      for (var k = 1; k <= 8; k++) o['cl' + k] = c['cl' + k] || '';
      var cx = ctx(); cx.stints = DATA.stints || null;
      return a.concat(V.validateContract(o, cx).filter(function (x) { return CT_F.indexOf(x.c) >= 0; }).map(function (x) { return Object.assign({}, x, { c: 'ct_' + x.c }); }));
    }
    // alertes qui concernent la fenêtre (une erreur l'empêche d'être soumise) : fiche, « Même joueur ? », OA, contrat
    function npmMine(tab, x) { return x.c === 'np' || x.c === 'oa' || (x.c === 'pid' && x.k === 'val.homonym_unanswered') || /^ct_/.test(x.c) || (tab === 'ct' && CT_F.indexOf(x.c) >= 0); }
    function npmDone(tab, r, a) { return !!r.npmOk && !a.some(function (x) { return x.level === 'err' && npmMine(tab, x); }); }
    // alertes d'une ligne d'arrivée : contrat de la fenêtre, puis « À compléter » tant que la fiche n'est pas soumise (ou qu'une erreur y est revenue)
    function npmRowAlerts(tab, r, date, a, isNew) {
      if (!isNew || !npmArr(tab, r) || !npmHas(r)) return a;
      a = npmCtAlerts(tab, r, date, a);
      if (!npmDone(tab, r, a)) a = a.concat([{ c: 'npm', level: 'err', k: 'val.npm_incomplete', p: [] }]);
      return a;
    }
    function npmAlertsOf(x) {
      if (x.tab === 'tr') return trSlotAlerts(trModel(), x.ti, 'in', x.s);
      return (x.tab === 'ct' ? ctAlerts() : x.tab === 'os' ? osAlerts() : mvAlerts())[x.ri] || [];
    }
    // écrit une case du contrat (data-c « np_ct_<champ> ») ; agent libre : la case de la ligne (ctSetCell)
    function npmCtSet(tab, ri, r, f, raw) {
      if (tab === 'ct') return f === 'none' ? false : ctSetCell(ri, f, raw);
      var v = String(raw == null ? '' : raw).trim(), c = r.ct = r.ct || {}, k;
      if (f === 'none') { if (!NPM_NONE[tab]) return false; var on = chlOn(v); if (on === null) return false; c.none = !!on; }
      else if (f === 'ctype') { if (v !== '' && CTYPES.indexOf(v) < 0) return false; c.ctype = v; if (v !== 'one_way') for (k = 1; k <= 8; k++) c['cl' + k] = ''; if (!npmChlOk(tab, c)) c.chl = 0; }
      else if (f === 'chl') { var ch = chlOn(v); if (ch === null || (ch && !npmChlOk(tab, c))) return false; c.chl = ch; }
      else if (f === 'years') { if (v !== '' && (isNaN(v) || +v < 1 || +v > 8)) return false; c.years = v === '' ? '' : Math.round(+v); for (k = 1; k <= 8; k++) if (c.years === '' || k > c.years) c['cl' + k] = ''; }
      else if (f === 'aav') { v = FU.parseMoney(v, state.lang); if (v !== '' && isNaN(v)) return false; c.aav = v; }
      else if (/^cl[1-8]$/.test(f)) { var cres = VC.resolve(v, vk('clause'), c[f] || ''); if (!cres.ok) return cres; c[f] = cres.v; }
      else return false;
      persist(); return true;
    }
    // clé contract de l'envoi (migration 150) : null = « Aucun contrat » ; une clause par année d'un contrat à un volet
    function npmCtPayload(tab, r) {
      if (npmCtNone(tab, r)) return null;
      var c = r.ct || {}, yrs = +c.years || 0, o = { contract_type: c.ctype || null, chl_contract: !!+c.chl && npmChlOk(tab, c), years: yrs, aav: +c.aav };
      if (c.ctype === 'one_way') { var cl = []; for (var k = 1; k <= yrs; k++) cl.push(nn(c['cl' + k])); while (cl.length && cl[cl.length - 1] == null) cl.pop(); if (cl.length) o.clauses = cl; }
      return o;
    }
    // Soumettre : fiche sans erreur → npmOk, joueur suivant de l'enchaînement (ou fermeture) ; sinon la fenêtre reste ouverte (résumé des erreurs)
    // → { err: sélecteur de la 1re case en cause } | { next: true } | { done: réf. }
    function npmErrSel(x, al) {
      var e = al.filter(function (y) { return y.level === 'err' && npmMine(x.tab, y); });
      return e.map(function (y) {
        if (y.c === 'pid') return { sel: '#homo-' + npmHomoRef(x), lb: t('ui.homonym_q') };
        if (y.c === 'oa') return { sel: '.cell[data-r="' + x.ri + '"][data-c="' + x.pre + 'oa"]', lb: t('stat.oa_start') };
        if (y.c === 'np') { var f = y.f || (V.validateArrival(hpOf(x.r) || x.r.np || {}, { on: x.date }).req || [])[0]; return f ? { sel: '.cell[data-r="' + x.ri + '"][data-c="' + x.pre + 'np_' + f + '"]', lb: npLabel(f) } : null; }
        var cf = /^ct_/.test(y.c) ? y.c.slice(3) : y.c;
        return { sel: '.cell[data-r="' + x.ri + '"][data-c="' + x.pre + 'np_ct_' + cf + '"]', lb: npmCtLabel(cf) };
      }).filter(function (y, i, l) { return y && l.map(function (z) { return z && z.sel; }).indexOf(y.sel) === i; });
    }
    function npmSubmit() {
      var x = npmCur(); if (!x) { state.npm = null; return { done: null }; }
      if (x.tab === 'ct' && npmFirst(x.r.date) !== null && String(x.r.first) !== String(npmFirst(x.r.date))) ctSetCell(x.ri, 'first', String(npmFirst(x.r.date)));
      var errs = npmErrSel(x, npmAlertsOf(x));
      if (errs.length) { state.npm.tried = true; state.npm.anim = false; return { err: errs[0].sel }; }
      x.r.npmOk = true; persist();
      state.npm.i++; state.npm.tried = false; state.npm.anim = false;
      if (state.npm.i >= state.npm.q.length || !npmCur()) { state.npm = null; return { done: x.ref }; }
      npmMark(); return { next: true };
    }
    // Finir plus tard (Échap, ×) : la saisie reste ; une fiche changée depuis son ouverture redevient « À compléter » ; l'enchaînement s'arrête
    function npmLater() {
      var x = npmCur(); if (x && state.npm.snap != null && JSON.stringify(x.r) !== state.npm.snap) { x.r.npmOk = false; persist(); }
      state.npm = null; return x ? x.ref : null;
    }
    function npmHomoRef(x) { return x.tab === 'tr' ? 'tr-' + x.ti + '-in-' + x.s : x.tab + '-r' + x.ri; }
    function npmCtLabel(f) { return f === 'ctype' ? t('col.contract_type') : f === 'chl' ? t('col.chl_contract') : f === 'years' ? t('col.years') : f === 'aav' ? t('col.aav') : /^cl\d$/.test(f) ? fmt('ev.npm_cl_year', [f.slice(2)]) : f === 'none' ? t('ev.npm_no_contract') : f; }
    // bouton « Fiche » de la ligne (colonne qui remplace « OA début » sur une nouvelle arrivée) : neutre et coché si la fiche est soumise, sinon « À compléter »
    function npmBtn(tab, ref, r, a, nm) {
      var ok = npmDone(tab, r, a);
      return '<button type="button" class="npm-open' + (ok ? '' : ' todo') + '" data-act="npm-open" data-ref="' + esc(ref) + '" title="' + esc(fmt('ev.npm_row_tip', [nm || ''])) + '">' + (ok ? NPM_OK : IC('err')) + '<span>' + esc(t(ok ? 'col.npm_sheet' : 'ev.npm_row_todo')) + '</span></button>';
    }
    function npmTD(tab, ref, r, a, nm) { return '<td class="ci npm' + (npmDone(tab, r, a) ? '' : ' err') + '">' + npmBtn(tab, ref, r, a, nm) + '</td>'; }
    // joueur déjà connu : les renseignements de sa fiche (Liste des joueurs), en lecture seule
    var NPM_RO = { first: 'first', last: 'last', num: 'num', pos: 'po', pos2: 'so', height: 'h', weight: 'w', birth: 'b', hand: 'hand', ptype: 'pt', dy: 'dy', dr: 'dr', dp: 'dp', dteam: 'dt', country: 'co', status: 'st' };
    function npmKnownHTML(pid) {
      var row = plById(pid), nm = nameOf(pid);
      var cell = function (f) { var v = row ? plCell(row, NPM_RO[f]) : f === 'first' || f === 'last' ? (f === 'first' ? nm.split(' ')[0] : nm.split(' ').slice(1).join(' ')) : ''; if (f === 'undr') v = row && row[15] === 'Undrafted' ? '✓' : ''; var has = v !== '' && v != null;
        return '<div class="nf ro"><span>' + esc(npLabel(f, !!NP_SHORT[f])) + '</span><span class="rov' + (has ? '' : ' none') + '">' + esc(has ? v : '—') + '</span></div>'; };
      var fs = function (x) { return '<fieldset class="npf-fs ' + x[0] + ' is-ro"><legend>' + esc(t(x[1])) + '</legend>' + x[2].filter(function (f) { return f !== 'gp1' && f !== 'gp2'; }).map(cell).join('') + '</fieldset>'; };
      return '<p class="npm-known"><span>' + NPM_LOCK + '<span>' + esc(fmt('ev.npm_known', [nm])) + '</span></span><span>' + esc(fmt('ev.npm_known_fix', [t('nav.t.roster.players')])) + '</span></p>' +
        '<div class="npf-grid"><div class="npf-r">' + fs(NP_FS[0]) + fs(NP_FS[1]) + '</div><div class="npf-r">' + fs(NP_FS[2]) + fs(NP_FS[3]) + '</div></div>';
    }
    function npmMsgs(al) {
      var li = al.map(function (y) { var er = y.level === 'err'; return '<li class="' + (er ? 'er' : 'wn') + '">' + IC(er ? 'err' : 'warn') + '<span><b>' + esc(npmCtLabel(y.f)) + '</b> : ' + esc(fmt(y.k, y.p)) + '</span></li>'; });
      return li.length ? '<ul class="fs-m">' + li.join('') + '</ul>' : '';
    }
    function npmCtHTML(x, al, id) {
      var tab = x.tab, r = x.r, c = npmCt(tab, r), dc = function (f) { return ' data-r="' + x.ri + '" data-c="' + x.pre + 'np_ct_' + f + '" id="' + id + '-ct-' + f + '"'; };
      var byF = {}; al.forEach(function (y) { var f = tab === 'ct' && CT_F.indexOf(y.c) >= 0 ? y.c : /^ct_/.test(y.c) ? y.c.slice(3) : null; if (f && (!byF[f] || (byF[f].level !== 'err' && y.level === 'err'))) byF[f] = Object.assign({ f: f }, y); });
      var aria = function (f) { var a = byF[f]; return (f === 'ctype' || f === 'years' || f === 'aav' ? ' aria-required="true"' : '') + (a && a.level === 'err' ? ' aria-invalid="true"' : ''); };
      var none = NPM_NONE[tab] ? '<label class="npm-none"><input type="checkbox" class="cell"' + dc('none') + (c.none ? ' checked' : '') + '>' + esc(t('ev.npm_no_contract')) + '</label>' : '';
      var head = '<div class="npm-sh"><h3 id="' + id + '-ct-h">' + esc(t('col.contract')) + '</h3>' + none + '</div>';
      if (npmCtNone(tab, r)) return '<section class="npm-s npm-ct" aria-labelledby="' + id + '-ct-h">' + head + '<p class="npm-nonote">' + NP_IC.info + '<span>' + esc(t('ev.npm_no_contract_note')) + '</span></p></section>';
      var fy = npmFirst(x.date), yrs = V.num(c.years) || 0;
      var ro = '<p class="npm-ro"><span>' + esc(t('ev.npm_signed_on')) + ' <b>' + esc(x.date || '—') + '</b></span><span>' + esc(t('ev.npm_ct_event')) + ' <b>' + esc(t('ev.' + CT_EV[tab])) + '</b></span><span>' + esc(t('col.first_season')) + ' <b>' + (fy === null ? '—' : esc(sl(fy))) + '</b></span><span>' + esc(t('col.last_season')) + ' <b>' + (fy !== null && yrs ? esc(sl(fy + yrs - 1)) : '—') + '</b></span></p>';
      var fld = function (f, ctl, hint) { var a = byF[f]; return '<div class="nf' + (f !== 'chl' ? ' rq' : '') + (a ? (a.level === 'err' ? ' err' : ' wn') : '') + '"><label for="' + id + '-ct-' + f + '">' + esc(npmCtLabel(f)) + '</label><span class="nf-in lcell">' + ctl + '</span>' + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</div>'; };
      var sel = function (f, opts, val) { return '<select class="cell"' + dc(f) + aria(f) + '><option value=""></option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
      var chl = npmChlOk(tab, c) ? '<label class="nf chk"><input type="checkbox" class="cell"' + dc('chl') + (+c.chl ? ' checked' : '') + '>' + esc(t('col.chl_contract')) + '</label>'
        : '<div class="nf na" data-na="np_ct_chl"><span title="' + esc(t('ev.npm_chl_na')) + '">' + esc(t('col.chl_contract')) + '</span><span class="na-box" title="' + esc(t('ev.npm_chl_na')) + '"></span><span class="vh">' + esc(t('ui.na_cell') + ' : ' + t('ev.npm_chl_na')) + '</span></div>';
      var base = '<fieldset class="npf-fs ctb"><legend>' + esc(t('ev.npm_grp_base')) + '</legend>' +
        fld('ctype', sel('ctype', CTYPES.map(function (k) { return [k, t('ctype.' + k)]; }), c.ctype || '')) + chl +
        fld('years', sel('years', [1, 2, 3, 4, 5, 6, 7, 8].map(function (y) { return [y, y]; }), c.years == null ? '' : c.years), tab === 'ct' ? '' : t('ev.npm_years_hint')) +
        fld('aav', '<input class="cell int money"' + dc('aav') + aria('aav') + ' value="' + esc(money(c.aav)) + '" inputmode="numeric" autocomplete="off">', tab === 'tr' ? t('ev.npm_aav_hint_tr') : '') +
        npmMsgs(['ctype', 'chl', 'years', 'aav'].map(function (f) { return byF[f]; }).filter(Boolean)) + '</fieldset>';
      var one = c.ctype === 'one_way', cls = '';
      for (var k = 1; k <= 8; k++) {
        var on = one && k <= yrs, f = 'cl' + k, lb = '<b>' + esc(fmt('ev.npm_cl_year', [k])) + '</b><span>' + (fy === null ? '' : esc(sl(fy + k - 1))) + '</span>';
        cls += on ? '<li class="npm-cl' + (byF[f] ? (byF[f].level === 'err' ? ' err' : ' wn') : '') + '"><label class="lb" for="' + id + '-ct-' + f + '">' + lb + '</label><span class="lcell">' + VC.cellHTML({ kind: vk('clause'), r: x.ri, c: x.pre + 'np_ct_' + f, v: c[f] || '', label: fmt('ev.npm_cl_year', [k]), attrs: ' id="' + id + '-ct-' + f + '"' }, esc, t) + '</span></li>'
          : '<li class="npm-cl na" data-na="np_ct_' + f + '"><span class="lb">' + lb + '</span><span class="na-box" title="' + esc(t('ui.na_cell')) + '"></span><span class="vh">' + esc(t('ui.na_cell')) + '</span></li>';
      }
      var note = c.ctype === 'two_way' ? 'ev.npm_cl_two_way' : yrs < 8 ? 'ev.npm_cl_beyond' : '';
      var clauses = '<fieldset class="npf-fs cls"><legend>' + esc(t('ev.npm_grp_clauses')) + '</legend><ul class="npm-cls">' + cls + '</ul>' + (note ? '<p class="npm-cl-note">' + NP_IC.info + '<span>' + esc(t(note)) + '</span></p>' : '') +
        npmMsgs(CT_F.slice(4).map(function (f) { return byF[f]; }).filter(Boolean)) + '</fieldset>';
      return '<section class="npm-s npm-ct" aria-labelledby="' + id + '-ct-h">' + head + ro + '<div class="npm-ctg">' + base + clauses + '</div>' + (tab === 'ct' ? '' : '<p class="npm-cl-note">' + NP_IC.info + '<span>' + esc(t('ev.npm_pushed')) + '</span></p>') + '</section>';
    }
    function npmHTML() {
      var x = npmCur(); if (!x) { if (state.npm) state.npm = null; return ''; }
      var N = state.npm, tab = x.tab, r = x.r, al = npmAlertsOf(x), id = 'npx-' + (tab === 'tr' ? x.ti + '-' + x.s : tab + '-' + x.ri);
      var hc = r.hc && r.hc.length ? trCands(r) : [], hst = HO.status(hc, r.homo), hp = hpOf(r), known = r.pid != null && r.pid !== '' && !hp, nm = known || hp ? nameOf(r.pid) : String(r.pname || '').trim();
      var list = tab === 'tr' ? inList(x.tr) : newList(r), note = fmt(NPM_NOTE[tab], [x.date || '—']), parts = null, player = '', gauge = '';
      if (hc.length) player += homoBox(npmHomoRef(x), { homo: r.homo, birth: r.np && r.np.birth }, hc, r.pname, hc[0].position_group);
      if (hst === 'ask') player += '<p class="npm-wait">' + NP_IC.info + '<span>' + esc(t('ev.npm_homo_first')) + '</span></p>';
      else if (known) player += npmKnownHTML(r.pid);
      else if (hp) {   // joueur historique (migration 154) : fiche modifiable, pré-remplie ; poste limité à son groupe
        player += '<p class="npm-known npm-hist"><span>' + NP_IC.info + '<span>' + esc(fmt('ev.npm_hist', [nm])) + '</span></span></p>';
        parts = npfHTML({ r: x.ri, pre: x.pre, pc: x.pre + 'pname', id: id, sl: Object.assign({}, r, { np: hp, hc: null, homo: null, touched: false }), grp: hpGroup(r), al: al, list: list, tag: '', note: note, on: x.date, via: NPM_VIA[tab], parts: true }); player += parts.grid; gauge = parts.gauge;
      }
      else if (r.np) { parts = npfHTML({ r: x.ri, pre: x.pre, pc: x.pre + 'pname', id: id, sl: r, al: al, list: list, tag: '', note: note, on: x.date, via: NPM_VIA[tab], parts: true }); player += parts.sug + parts.grid; gauge = parts.gauge; }
      // Arrivée : « OA début » (cote de l'onglet Cotes préremplie), puis les valeurs calculées
      var ref = oaRef(r.pid, x.date), v = oaTyped(r), oaA = al.filter(function (y) { return y.c === 'oa'; }), oaV = v !== null ? String(v) : ref !== null ? String(ref) : '';
      var age = known ? (birthOf(r.pid) && V.isDate(x.date) ? ST.ageOn(birthOf(r.pid), x.date) : null) : null;
      var roA = parts ? parts.ro.replace('<p class="npf-ro">', '<p class="npm-ro">') : '<p class="npm-ro"><span>' + esc(t('pl.col_acq_date')) + ' <b>' + esc(x.date || '—') + '</b></span><span>' + esc(t('pl.col_acq_via')) + ' <b>' + esc(t(NPM_VIA[tab])) + '</b></span>' + (known ? '<span>' + esc(t('ui.np_age_arrival')) + ' <b>' + (age == null ? '—' : age) + '</b></span>' : '') + '</p>';
      var arr = '<section class="npm-s" aria-labelledby="' + id + '-ar-h"><div class="npm-sh"><h3 id="' + id + '-ar-h">' + esc(t('ev.npm_sec_arrival')) + '</h3></div><div class="npm-arr"><div class="nf' + cellClass(oaA, 'oa').replace(' warn', ' wn') + '"><label for="' + id + '-oa">' + esc(t('stat.oa_start')) + '</label><span class="nf-in lcell"><input class="cell int" id="' + id + '-oa" data-r="' + x.ri + '" data-c="' + x.pre + 'oa" value="' + esc(oaV) + '" inputmode="numeric" autocomplete="off"' + (ref !== null ? ' title="' + esc(fmt('ev.oa_auto', [V.isDate(x.date) ? sl(seasonOfD(x.date)) : ''])) + '"' : '') + '></span></div>' + roA + '</div>' +
        (oaA.length ? '<ul class="fs-m">' + oaA.map(function (y) { var er = y.level === 'err'; return '<li class="' + (er ? 'er' : 'wn') + '">' + IC(er ? 'err' : 'warn') + '<span><b>' + esc(t('stat.oa_start')) + '</b> : ' + esc(fmt(y.k, y.p)) + '</span></li>'; }).join('') + '</ul>' : '') + '</section>';
      var foot = parts ? parts.foot.join('') : '';
      var title = known || hp || hst === 'ask' ? fmt('ev.npm_title_known', [nm]) : fmt('ev.np_tag', [nm]);
      var chain = '';
      if (N.q.length > 1) chain = '<ol class="npm-chain"><li class="lb">' + esc(fmt('ev.npm_step', [N.i + 1, N.q.length])) + '</li>' + N.q.map(function (rf, k) { var p = rf.split(':'), rr = p[0] === 'tr' ? ((entries.trf[+p[1]] || {}).in || [])[+p[2]] : (entries[p[0]] || [])[+p[1]], n0 = rr ? (rr.pid != null && rr.pid !== '' ? nameOf(rr.pid) : rr.pname) : ''; return '<li class="' + (k < N.i ? 'done' : k === N.i ? 'cur' : '') + '"' + (k === N.i ? ' aria-current="step"' : '') + '>' + (k < N.i ? NPM_OK : '') + '<span>' + esc(n0 || '—') + '</span></li>'; }).join('') + '</ol>';
      var errs = N.tried ? npmErrSel(x, al) : [];
      var sum = errs.length ? '<p class="npm-sum" role="alert">' + IC('err') + '<b>' + esc(t('ev.npm_err_sum')) + '</b>' + errs.map(function (y) { return '<button type="button" class="npm-jump" data-act="npm-jump" data-sel="' + esc(y.sel) + '">' + esc(y.lb) + '</button>'; }).join('') + '</p>' : '';
      var nextN = N.i + 1 < N.q.length ? N.i + 2 : 0, still = !N.anim; N.anim = false;   // animation d'ouverture : premier dessin seulement
      return '<dialog class="npm' + (still ? ' still' : '') + '" id="npm" data-ref="' + esc(x.ref) + '" aria-labelledby="' + id + '-h" aria-describedby="' + id + '-arr">' +
        '<header class="npm-h"><h2 id="' + id + '-h">' + PC.IC.nw + '<span>' + esc(title) + '</span></h2><p class="arr" id="' + id + '-arr">' + esc(note) + '</p>' +
        '<button type="button" class="btn icon npm-x" data-act="npm-later" title="' + esc(t('ev.npm_close')) + '" aria-label="' + esc(t('ev.npm_close')) + '">×</button>' +
        (chain || gauge ? '<div class="npm-meta">' + chain + gauge + '</div>' : '') + '</header>' +
        '<div class="npm-b npf" data-np="' + esc(id) + '">' +
        '<section class="npm-s" aria-labelledby="' + id + '-pl-h"><div class="npm-sh"><h3 id="' + id + '-pl-h">' + esc(t('ev.npm_sec_player')) + '</h3></div>' + player + (foot ? '<ul class="npf-msgs npm-in" id="' + id + '-foot" aria-live="polite">' + foot + '</ul>' : '') + '</section>' +
        arr + npmCtHTML(x, al, id) + '</div>' +
        '<footer class="npm-f">' + sum + '<p class="npf-keys"><span>' + esc(t('ui.np_req_legend')) + '</span><span>' + esc(t('ui.np_keys_enter')).replace(/^([^:]+?)(\s*:)/, '<kbd>$1</kbd>$2') + '</span><span>' + esc(t('ev.npm_key_submit')).replace(/^([^:]+?)(\s*:)/, '<kbd>$1</kbd>$2') + '</span><span>' + esc(t('ev.npm_key_later')).replace(/^([^:]+?)(\s*:)/, '<kbd>$1</kbd>$2') + '</span></p>' +
        '<div class="npm-act"><button type="button" class="btn" data-act="npm-later">' + esc(t('ev.npm_later')) + '</button><button type="button" class="btn primary" data-act="npm-submit">' + esc(nextN ? fmt('ev.npm_submit_next', [nextN]) : t('ev.npm_submit')) + '</button></div></footer></dialog>';
    }
    function trGridHTML() { var m = trModel(), html = '', total = 0; for (var i = 0; i <= entries.trf.length; i++) { var c = trCardHTML(i, m); html += c.html; total += c.alerts; } return { html: html, alerts: total }; }
    function trBaseHTML() {
      var list = DATA.base.tr.filter(function (x) { return inSeason(x.date); }), editing = {}; entries.trf.forEach(function (x) { if (x.editId) editing[x.editId] = 1; });
      var item = function (a) { return '<li>' + (a[1] === 'player' ? '<b>' + esc(t('asset.player')) + '</b> ' + esc(nameOf(a[2])) + (a[6] ? ' <small>(' + esc(fmt('tr.retention_text', [fmtMoney(a[6]), a[7] || '?'])) + ')</small>' : '') : '<b>' + esc(t('asset.pick')) + '</b> ' + esc(a[3] + ' · ' + t('tr.pick_round') + ' ' + a[4]) + ' ' + '<span class="plg" title="' + esc(teamName(a[5])) + '">' + teamLogo(a[5]) + '</span>') + '</li>'; };
      var SH = typeof window !== 'undefined' && window.FT_PAGE ? window.FTSHELL : null, q = SH ? SH.search(location.search || '') : '';   // revue 4g : toutes les saisons dans Analyse › Historique des transactions
      var all = SH ? '<p class="ft-xlinks"><a class="ft-xlink" data-to="analysis.trades" href="analysis.html' + q + '#trades">' + esc(t('nav.trades_all')) + SH.icon('go') + '</a></p>' : '';
      return all + '<details class="base trbase" open><summary>' + esc(t('ev.already')) + ' · ' + list.length + '</summary><div class="trlist">' + list.map(function (x) {
        var out = x.assets.filter(function (a) { return a[0] === 'out'; }), inn = x.assets.filter(function (a) { return a[0] === 'in'; });
        var who = function (code, label, items) { return '<div class="trcol"><h5 class="who" aria-level="3">' + teamLogo(code) + '<b>' + esc(teamName(code)) + '</b></h5><div class="sub">' + esc(label) + '</div><ul>' + items.map(item).join('') + '</ul></div>'; };
        return '<article class="trc' + (editing[x.id] ? ' editing' : '') + (state.focus_tr === x.id ? ' focus' : '') + (state.found_tr === x.id ? ' found' : '') + '" id="tr-' + x.id + '" tabindex="-1"><header><span class="d">' + esc(x.date) + '</span><button class="btn small" data-act="edit-trade" data-id="' + x.id + '" type="button"' + (editing[x.id] ? ' disabled' : '') + '>' + esc(t(editing[x.id] ? 'tr.in_edit' : 'tr.edit')) + '</button></header><div class="cols">' + who(DATA.franchise.code, t('tr.sent'), out) + who(x.partner, t('tr.received'), inn) + '</div></article>'; }).join('') + '</div></details>';
    }
    function fmtMoney(v) { return FU.money(v, state.lang, { sym: false }); }   // nombre seul, groupé selon la langue : le libellé porte le $
    function editTrade(id) { if (entries.trf.some(function (x) { return x.editId === id; })) return false; var b = DATA.base.tr.filter(function (x) { return x.id === id; })[0]; if (!b) return false; entries.trf.push(trFromBase(b)); persist(); return true; }


    // ---- liste des joueurs (comme la feuille PlayersList de l'Excel) : lecture seule, avec recherche et filtres ----
    var PL_ST = { Veteran: 'pl.st_veteran', Rookie: 'pl.st_rookie', Prospect: 'pl.st_prospect' }, PL_VIA = { 'Draft': 'draft', 'Free Agent': 'free_agent', 'Start': 'start', 'Trade': 'trade', 'Waivers': 'waivers' }, PL_DEP = { 'Release': 'ev.release', 'Buy Out': 'ev.buy_out', 'Waivers': 'via.waivers', 'Offer Sheet': 'os.unmatched', 'Retirement': 'pl.dep_retirement', 'Trade': 'via.trade' };
    var PL_COLS = [['pl.col_no', 'n'], ['col.first_name', 'first'], ['col.last_name', 'last'], ['col.number', 'num'], ['pl.col_pos_orig', 'po'], ['pl.col_pos_cur', 'pc'], ['pl.col_pos2_orig', 'so'], ['pl.col_pos2_cur', 'sc'], ['picks.col_height', 'h'], ['picks.col_weight', 'w'], ['picks.col_birth', 'b'], ['picks.col_hand', 'hand'], ['picks.col_ptype', 'pt'], ['col.draft_year', 'dy'], ['col.draft_round', 'dr'], ['col.draft_pick', 'dp'], ['col.draft_team', 'dt'], ['picks.col_country', 'co'], ['pl.col_status', 'st'], ['pl.col_acq_date', 'ad'], ['pl.col_acq_via', 'av'], ['pl.col_dep_date', 'dd'], ['pl.col_dep_via', 'dv'], ['pl.col_key', 'key']];
    function plNorm(s) { return HO.norm(s); }   // même simplification que la base (public.hr_norm)
    function plRows() {
      var q = plNorm(state.plq), pos = state.plpos, st = state.plst;
      return (DATA.roster || []).filter(function (r) {
        if (state.plmiss && !plMissing(r).length && r[0] !== PLE.open && r[0] !== PLE.just) return false;
        if (state.plbirth && !btMissing(r) && !state.bt.done[r[0]]) return false;   // dates de naissance à compléter (et celles tout juste enregistrées)   // la ligne ouverte ou tout juste enregistrée reste visible
        if (pos && r[4] !== pos && r[3] !== pos) return false;
        var gone = !!r[20]; if (st === 'active' && gone) return false; if (st === 'gone' && !gone) return false;
        return !q || plNorm([r[1], r[22], r[23], r[15], r[16], r[11], r[18], r[19]].join(' ')).indexOf(q) >= 0;
      });
    }
    function plCell(r, k, n) {
      var s = function (v) { return v == null || v === '' ? '' : v; };
      switch (k) {
        case 'n': return n; case 'first': return s(r[22]); case 'last': return s(r[23]); case 'num': return s(r[2]);
        case 'po': return r[3] ? posLabel(r[3]) : ''; case 'pc': return r[4] ? posLabel(r[4]) : ''; case 'so': return r[5] ? posLabel(r[5]) : ''; case 'sc': return r[6] ? posLabel(r[6]) : '';
        case 'h': return fmtHeight(r[8]); case 'w': return fmtWeight(r[9]); case 'b': return s(r[7]); case 'hand': return r[10] ? t('hand.' + (FP.handFromDb(r[10]) || r[10])) : '';
        case 'pt': return r[11] ? (FP.PTSLUG[r[11]] ? t('ptype.' + FP.PTSLUG[r[11]]) : r[11]) : ''; case 'dy': return s(r[12]); case 'dr': return s(r[13]); case 'dp': return s(r[14]); case 'dt': return r[15] === 'Undrafted' ? t('pl.undrafted') : r[15] ? teamName(r[15]) : '';
        case 'co': return r[16] ? FTC.name(r[16], state.lang) : ''; case 'st': return r[17] ? (PL_ST[r[17]] ? t(PL_ST[r[17]]) : r[17]) : ''; case 'ad': return s(r[18]); case 'av': return r[19] ? t('via.' + (PL_VIA[r[19]] || r[19])) : '';
        case 'dd': return s(r[20]); case 'dv': return r[21] ? t(PL_DEP[r[21]] || r[21]) : ''; case 'key': return s(r[1]);
      }
      return '';
    }
    // ---- liste des joueurs modifiable (maquette approuvée : docs/maquettes/liste_joueurs_modifiable.html) ----
    // Renseignements manquants : une case vide (null) ; « Undrafted » = non repêché (pas un manque) ; le repêchage compte pour 1.
    var PL_MISS = { b: 7, h: 8, w: 9, hand: 10, pt: 11, co: 16, num: 2 }, PL_MISS_OF = { num: 'num', h: 'h', w: 'w', b: 'b', hand: 'hand', pt: 'pt', co: 'co', dy: 'draft', dr: 'draft', dp: 'draft', dt: 'draft' };
    var PL_PEN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8-7.7 7.7-3.4.6.6-3.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    function plMissing(r) { var m = Object.keys(PL_MISS).filter(function (k) { return r[PL_MISS[k]] == null || r[PL_MISS[k]] === ''; }); if (r[15] == null || r[15] === '') m.push('draft'); return m; }
    function plById(id) { return (DATA.roster || []).filter(function (r) { return r[0] === id; })[0]; }
    function plName(r) { return ((r[22] || '') + ' ' + (r[23] || '')).trim(); }
    function plGroup(r) { var p = DATA.players.filter(function (x) { return x.id === r[0]; })[0]; return p ? p.pos : String(r[1] || '').charAt(0); }
    function plPartner(r) { var x = (DATA.base.tr || []).filter(function (tr) { return tr.date === r[18] && tr.assets.some(function (a) { return a[0] === 'in' && a[1] === 'player' && a[2] === r[0]; }); })[0]; return x ? x.partner : ''; }
    function plDraft(r) {   // valeurs AFFICHÉES, dans la langue (cm/kg en français, 6'2/lb en anglais)
      var drafted = r[15] && r[15] !== 'Undrafted';
      return { first: r[22] || '', last: r[23] || '', num: r[2] == null ? '' : String(r[2]), birth: r[7] || '', height: fmtHeight(r[8]), weight: fmtWeight(r[9]), hand: FP.handFromDb(r[10]),
        ptype: r[11] || '', country: r[16] || '', undrafted: r[15] === 'Undrafted', dy: r[12] == null ? '' : String(r[12]), dr: r[13] == null ? '' : String(r[13]), dp: r[14] == null ? '' : String(r[14]),
        dteam: drafted ? teamName(r[15]) : '' };
    }
    // validation : { champ: { lvl: 'err' | 'wn', k, p } } ; les erreurs bloquent, les avertissements non (repêchage incomplet = avertissement, décision de Gabriel)
    function plValidate(d, r) {
      var out = {}, A = function (f, lvl, k, p) { if (!out[f]) out[f] = { lvl: lvl, k: k, p: p || [] }; }, num = V.num, g = plGroup(r), nteams = DATA.teams.length || 32;
      if (!d.first.trim()) A('first', 'err', 'val.required'); if (!d.last.trim()) A('last', 'err', 'val.required');
      if (d.first.trim() && d.last.trim()) { var nn = plNorm(d.first + ' ' + d.last), dup = (DATA.roster || []).filter(function (x) { return x[0] !== r[0] && plGroup(x) === g && plNorm(plName(x)) === nn; })[0]; if (dup) A('last', 'err', 'val.pl_name_taken', [plName(dup), posLabel(dup[3])]); }
      if (d.num !== '' && !/^\d{1,2}$/.test(d.num.trim())) A('num', 'err', 'val.jersey_range');
      if (d.birth && !V.isDate(d.birth)) A('birth', 'err', 'val.date_format');
      else if (d.birth && r[18] && V.isDate(r[18])) { var age = V.ageWarn(d.birth, r[18], 16, 45); if (age !== false) A('birth', 'wn', 'val.age_range', [age]); }
      var hh = parseHeight(d.height); if (hh === false) A('height', 'err', 'val.pl_height_format'); else if (hh !== '' && (hh < 60 || hh > 84)) A('height', 'wn', 'val.height_range');
      var ww = parseWeight(d.weight); if (ww === false) A('weight', 'err', 'val.pl_weight_format'); else if (ww !== '' && (ww < 120 || ww > 300)) A('weight', 'wn', 'val.weight_range');   // bornes comparées en lb, après conversion
      if (d.ptype && FP.PTYPES[g] && FP.PTYPES[g].indexOf(d.ptype) < 0) A('ptype', 'wn', 'val.ptype_group');
      if (d.country && d.country !== (PLE.o || {}).country && !VC.find(vk('country'), d.country)) A('country', 'err', 'val.bad_country_text', [d.country]);   // pays inconnu tapé (un pays d'époque déjà enregistré reste accepté)
      if (!d.undrafted) {
        var y = d.dy.trim(), rd = num(d.dr), pk = num(d.dp);
        if (y && !/^\d{4}$/.test(y)) A('dy', 'err', 'val.year_format');
        var rmax = V.roundMax(y && /^\d{4}$/.test(y) ? +y : null);   // 7 à partir de 2005, 25 avant (fiche de joueur, migration 114)
        if (d.dr !== '' && (rd === null || rd < 1 || rd > rmax || rd !== Math.round(rd))) A('dr', 'err', 'val.round_range', [rmax]);
        if (d.dp !== '' && (pk === null || pk < 1 || pk > 300)) A('dp', 'wn', 'val.pick_range');
        else if (rd && pk && (pk < (rd - 1) * nteams + 1 || pk > rd * nteams)) A('dp', 'wn', 'val.pick_round', [rd, (rd - 1) * nteams + 1, rd * nteams, nteams]);
        if (d.dteam && !VC.resolve(d.dteam, vk('teams'), null).ok) A('dteam', 'err', 'val.team_unknown');
        var filled = [y, d.dr, d.dp, d.dteam].filter(function (x) { return x !== ''; }).length;
        if (filled > 0 && filled < 4) ['dteam', 'dp', 'dr', 'dy'].forEach(function (f) { if ((f === 'dy' ? y : d[f]) === '') A(f, 'wn', 'val.pl_draft_partial'); });
      }
      return out;
    }
    // envoi (ft_update_player, migration 64) : SEULEMENT les champs dont la valeur affichée a changé (sinon cm → po ou kg → lb arrondis feraient dériver la valeur stockée)
    function plPayload(d, o, r) {
      var p = { id: r[0] }, ch = function (f) { return d[f] !== o[f]; };
      if (ch('first') || ch('last')) { p.first_name = d.first.trim(); p.last_name = d.last.trim(); }
      if (ch('birth')) p.birth_date = d.birth || null;
      if (ch('height')) { var hh = parseHeight(d.height); p.height_in = hh === '' ? null : Math.round(hh); }
      if (ch('weight')) { var ww = parseWeight(d.weight); p.weight_lb = ww === '' ? null : Math.round(ww); }
      if (ch('hand')) p.handedness = FP.handToDb(d.hand) || null;
      if (ch('ptype')) p.player_type = d.ptype || null;
      if (ch('country')) p.country = d.country || null;
      if (ch('undrafted') || ch('dy') || ch('dr') || ch('dp') || ch('dteam')) {
        if (d.undrafted) { p.draft_team = 'Undrafted'; p.draft_year = null; p.draft_round = null; p.draft_pick = null; }
        else { var dres = VC.resolve(d.dteam, vk('teams'), null), code = dres.ok ? dres.v : null, tm = code ? DATA.teams.filter(function (x) { return x.code === code; })[0] : null; p.draft_team = tm ? tm.en : null; p.draft_year = d.dy ? +d.dy : null; p.draft_round = d.dr ? +d.dr : null; p.draft_pick = d.dp ? +d.dp : null; }   // draft_team est stocké en nom anglais
      }
      if (ch('num')) p.jersey_number = d.num === '' ? null : +d.num;
      return p;
    }
    function plChanges(d, o) { return Object.keys(o).filter(function (f) { return d[f] !== o[f]; }).length; }
    function plOpen(pid) {
      if (PLE.open === pid) { plClose(); return 'close'; }
      if (PLE.open != null && plChanges(PLE.d, PLE.o)) { PLE.live = fmt('pl.other_open', [plName(plById(PLE.open))]); PLE.liveCls = 'wn'; return 'blocked'; }
      var r = plById(pid); if (!r) return false; PLE.open = pid; PLE.d = plDraft(r); PLE.o = plDraft(r); PLE.save = 'idle'; PLE.msg = ''; PLE.live = ''; PLE.just = null; return 'open';
    }
    function plClose() { PLE.open = null; PLE.d = PLE.o = null; PLE.save = 'idle'; PLE.msg = ''; }
    function plSet(pid, f, value) {
      if (!PLE.d || pid !== PLE.open) return false;
      if (f === 'undrafted') { PLE.d.undrafted = !!value; if (value) { PLE.d.dy = PLE.d.dr = PLE.d.dp = PLE.d.dteam = ''; } }   // les cases qui ne s'appliquent plus sont vidées
      else if (f === 'dteam') { var c = VC.resolve(value, vk('teams'), null); PLE.d.dteam = c.ok && c.v ? teamName(c.v) : String(value == null ? '' : value).trim(); }
      else if (f === 'country') { var cn = VC.resolve(value, vk('country'), PLE.o.country); PLE.d.country = cn.ok ? cn.v : String(value == null ? '' : value).trim(); }   // texte inconnu gardé : refusé à la validation
      else PLE.d[f] = String(value == null ? '' : value);
      if (PLE.save === 'fail') PLE.save = 'idle'; return true;
    }
    function plFirstMissing() { var d = PLE.d, f = ['birth', 'height', 'weight', 'hand', 'ptype', 'country', 'dy', 'num'].filter(function (x) { return d[x] === ''; })[0] || 'first'; if (f === 'dy' && d.undrafted) f = 'first'; return f; }
    async function plSave(client) {
      var r = plById(PLE.open); if (!r || PLE.save === 'busy') return false;
      var v = plValidate(PLE.d, r); if (Object.keys(v).some(function (f) { return v[f].lvl === 'err'; }) || !plChanges(PLE.d, PLE.o) || !sync.user) return false;
      PLE.save = 'busy';
      try {
        var fid = await client.ensureFranchise(); if (fid == null) throw new Error(t('sb.no_franchise'));
        var p = plPayload(PLE.d, PLE.o, r), res = await client.rpc('ft_update_player', { p_franchise_id: fid, p_player: p }) || {};
        // la ligne affichée suit tout de suite ; la page relit ensuite les tables touchées (afterPush)
        if ('first_name' in p) { r[22] = p.first_name; r[23] = p.last_name; r[1] = res.legacy_key || (String(r[1]).charAt(0) + ' - ' + p.first_name + ' ' + p.last_name); var pp = DATA.players.filter(function (x) { return x.id === r[0]; })[0]; if (pp) pp.name = p.first_name + ' ' + p.last_name; }
        if ('birth_date' in p) r[7] = p.birth_date; if ('height_in' in p) r[8] = p.height_in; if ('weight_lb' in p) r[9] = p.weight_lb; if ('handedness' in p) r[10] = p.handedness;
        if ('player_type' in p) r[11] = p.player_type; if ('country' in p) r[16] = p.country; if ('draft_team' in p) { r[12] = p.draft_year; r[13] = p.draft_round; r[14] = p.draft_pick; r[15] = p.draft_team; }
        if ('jersey_number' in p) r[2] = p.jersey_number;
        var pid = r[0]; plClose(); PLE.just = pid; PLE.live = fmt('pl.saved_msg', [plName(r)]); PLE.liveCls = 'ok'; return true;
      } catch (e) { PLE.save = 'fail'; PLE.msg = HO.errText(e, t, true) || codedError(e) || plainError(e.message); return false; }
    }
    // ---- encadré « Dates de naissance à compléter » (maquette nouveau_joueur, variante A, approuvée par Gabriel le 2026-12-09) ----
    // Joueurs du mode franchise sans date de naissance ; une case par joueur, enregistrement en lot (ft_update_players, migration 125) : seulement les
    // cases remplies, tout ou rien ; refus : err.details.row (rang à partir de 1) donne la ligne à marquer. Sélecteurs stables : .bt-todo, input[data-bt="<id>"],
    // button[data-act="bt-save"], #bt-<id>-m (message de la ligne), #bt-live (état de l'envoi).
    function btMissing(r) { return !String(r[7] == null ? '' : r[7]).trim(); }
    function btRows() { return (DATA.roster || []).filter(function (r) { return btMissing(r) || state.bt.done[r[0]]; }); }
    function btCount() { return (DATA.roster || []).filter(btMissing).length; }
    function btSet(pid, v) { state.bt.v[pid] = String(v == null ? '' : v).trim(); if (state.bt.bad === pid) state.bt.bad = null; if (state.bt.save === 'fail') { state.bt.save = ''; state.bt.msg = ''; } }
    function btCheck(r) {   // { lvl, k, p } ou null
      var v = state.bt.v[r[0]] || ''; if (!v || !btMissing(r)) return null;
      if (!V.isDate(v)) return { lvl: 'err', k: 'val.date_format', p: [v] };
      var age = V.isDate(r[18]) ? V.ageWarn(v, r[18], 16, 45) : false; return age !== false ? { lvl: 'wn', k: 'val.age_range', p: [age] } : null;
    }
    function btReady() { return btRows().filter(function (r) { return btMissing(r) && state.bt.v[r[0]]; }); }
    function btBlocked() { var l = btReady(); return !l.length || !sync.user || state.bt.save === 'busy' || l.some(function (r) { var c = btCheck(r); return c && c.lvl === 'err'; }); }
    async function btSave(client) {
      if (btBlocked()) return false;
      var l = btReady(); state.bt.save = 'busy'; state.bt.msg = ''; state.bt.bad = null;
      try {
        var fid = await client.ensureFranchise(); if (fid == null) throw new Error(t('sb.no_franchise'));
        await client.rpc('ft_update_players', { p_franchise_id: fid, p_players: l.map(function (r) { return { id: r[0], birth_date: state.bt.v[r[0]] }; }) });
        l.forEach(function (r) { r[7] = state.bt.v[r[0]]; state.bt.done[r[0]] = 1; delete state.bt.v[r[0]]; });
        state.bt.save = 'ok'; state.bt.msg = fmt(l.length === 1 ? 'pl.saved_msg' : 'pl.birth_saved_many', l.length === 1 ? [plName(l[0])] : [l.length]); return true;
      } catch (e) {
        var row = e && e.details && +e.details.row; if (row > 0 && l[row - 1]) state.bt.bad = l[row - 1][0];
        state.bt.save = 'fail'; state.bt.msg = HO.errText(e, t, true) || codedError(e) || plainError(e && e.message); return false;
      }
      finally { if (state.bt.save === 'busy') state.bt.save = ''; }
    }
    function btHTML() {
      var rows = btRows(), n = btCount(); if (!rows.length) return '';
      var ready = btReady().length, blocked = btBlocked();
      var body = rows.map(function (r) {
        var pid = r[0], name = plName(r), done = !btMissing(r), c = done ? null : btCheck(r), bad = state.bt.bad === pid, mid = 'bt-' + pid + '-m';
        var age = done ? (V.isDate(r[7]) && V.isDate(r[18]) ? ST.ageOn(r[7], r[18]) : null) : (V.isDate(state.bt.v[pid]) && V.isDate(r[18]) ? ST.ageOn(state.bt.v[pid], r[18]) : null);
        var msg = bad ? IC('err') + '<span>' + esc(state.bt.msg) + '</span>' : c ? IC(c.lvl === 'err' ? 'err' : 'warn') + '<span>' + esc(PC.fill(t(c.k), c.p)) + '</span>' : '';
        var ctl = done ? '<span class="okm">' + IC('ok') + esc(r[7]) + ' · ' + esc(t('pl.birth_saved')) + '</span>'
          : '<input class="cell bt-in" id="bt-' + pid + '" data-bt="' + pid + '" value="' + esc(state.bt.v[pid] || '') + '" placeholder="' + esc(t('ui.date_ph')) + '" inputmode="numeric" autocomplete="off" aria-label="' + esc(t('picks.col_birth') + ' : ' + name) + '" aria-describedby="' + mid + '"' + ((c && c.lvl === 'err') || bad ? ' aria-invalid="true"' : '') + '>';
        return '<tr data-bt-row="' + pid + '" class="' + (done ? 'done' : (c && c.lvl === 'err') || bad ? 'err' : c ? 'wn' : '') + '"><th scope="row">' + esc(name) + '</th><td>' + esc(posLabel(r[4] || r[3] || '')) + '</td><td class="num ro">' + esc(plCell(r, 'ad')) + '</td><td class="ro">' + esc(plCell(r, 'av')) + '</td>' +
          '<td class="bt-c">' + ctl + '<span class="bt-m" id="' + mid + '">' + msg + '</span></td><td class="num ro">' + (age == null ? '—' : age) + '</td></tr>';
      }).join('');
      var live = state.bt.save === 'ok' ? '<span class="ok">' + IC('ok') + esc(state.bt.msg) + '</span>' : state.bt.save === 'fail' ? '<span class="bad">' + IC('err') + esc(fmt('tr.save_failed', [state.bt.msg])) + '</span>' : state.bt.save === 'busy' ? esc(t('tr.saving')) : !sync.user && ready ? esc(t('tr.save_login')) : '';
      return '<section class="bt-todo" aria-labelledby="bt-todo-h"><h4 id="bt-todo-h">' + NP_IC.cal + esc(fmt('pl.birth_todo_title', [n])) + '</h4><p class="lead">' + npGame(esc(t('pl.birth_todo_lead'))) + '</p>' +
        '<div class="scroll"><table aria-labelledby="bt-todo-h"><thead><tr><th scope="col">' + esc(t('col.player')) + '</th><th scope="col">' + esc(t('col.position', true)) + '</th><th scope="col">' + esc(t('pl.col_acq_date')) + '</th><th scope="col">' + esc(t('pl.col_acq_via')) + '</th><th scope="col">' + esc(t('picks.col_birth')) + '</th><th scope="col">' + esc(t('ui.np_age_arrival')) + '</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
        '<p class="why">' + esc(t('pl.birth_todo_why')) + '</p><div class="acts"><button type="button" class="btn primary" data-act="bt-save"' + (blocked ? ' aria-disabled="true"' : '') + ' title="' + esc(t('pl.birth_todo_save_title')) + '"' + (state.bt.save === 'busy' ? ' aria-busy="true"' : '') + '>' + esc(fmt('pl.birth_todo_save', [ready])) + '</button>' +
        '<p class="bt-live" id="bt-live" role="status">' + live + '</p></div></section>';
    }
    function plFieldHTML(r, f, label, ctl, v, miss) {
      var a = v[f], id = 'pf-' + r[0] + '-' + f, mid = 'pfm-' + r[0] + '-' + f, cls = 'pf' + (a ? (a.lvl === 'err' ? ' err' : ' wn') : '') + (miss ? ' miss' : '');
      var msg = a ? IC(a.lvl === 'err' ? 'err' : 'warn') + '<span>' + esc(PC.fill(t(a.k), a.p)) + '</span>' : '';
      return '<div class="' + cls + '"><label for="' + id + '">' + esc(label) + '</label><span class="pf-in">' + ctl.replace('%ID%', id).replace('%DESC%', ' aria-describedby="' + mid + '"' + (a && a.lvl === 'err' ? ' aria-invalid="true"' : '')) + '<span class="pf-m" id="' + mid + '">' + msg + '</span></span></div>';
    }
    function plInp(r, f, val, extra) { return '<input class="cell" id="%ID%" data-pid="' + r[0] + '" data-f="' + f + '" value="' + esc(val) + '" autocomplete="off"%DESC%' + (extra || '') + '>'; }
    function plSel(r, f, val, opts) { return '<select class="cell" id="%ID%" data-pid="' + r[0] + '" data-f="' + f + '"%DESC%><option value="">—</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; }
    // case à liste du panneau (Nationalité, équipe de repêchage ; variante B, 2026-12-09) : valeur résolue si possible, sinon le texte tel quel (refusé à la validation)
    function plVc(r, f, kind, text, cls) {
      var res = text ? VC.resolve(text, kind, f === 'country' ? text : null) : { ok: true, v: '' };
      return VC.cellHTML({ kind: kind, v: res.ok ? res.v : '', raw: res.ok ? null : text, cls: cls, attrs: ' id="%ID%" data-pid="' + r[0] + '" data-f="' + f + '"%DESC%' }, esc, t);
    }
    function plNa(label) { return '<div class="pf na"><span>' + esc(label) + '</span><span class="na-box" aria-hidden="true"></span></div>'; }
    function plPanelHTML(r) {
      var d = PLE.d, o = PLE.o, v = plValidate(d, r), g = plGroup(r), m = plMissing(r), isMiss = function (f) { return d[f] === '' && o[f] === ''; };
      var cnt = function (fs) { var n = fs.filter(isMiss).length; return n ? '<span class="cnt">' + esc(fmt('pl.grp_missing', [n])) + '</span>' : ''; };
      var errs = Object.keys(v).filter(function (f) { return v[f].lvl === 'err'; }).length, nch = plChanges(d, o), part = plPartner(r);
      var origin = r[19] === 'Trade' && m.length ? fmt('pl.origin_trade', [r[18], part ? teamName(part) : '—']) + ' ' + fmt('pl.origin_missing', [m.length]) : m.length ? fmt('pl.origin_missing', [m.length]) : '';
      var draftMiss = !d.undrafted && ['dy', 'dr', 'dp', 'dteam'].every(function (f) { return d[f] === '' && o[f] === ''; });
      var h = '<div class="ple" id="ple-' + r[0] + '" role="group" aria-labelledby="ple-h-' + r[0] + '"><div class="ple-head"><h4 id="ple-h-' + r[0] + '">' + esc(fmt('pl.edit_head', [plName(r)])) + '</h4>' + (origin ? '<span class="ple-origin">' + IC('warn') + esc(origin) + '</span>' : '') + '</div><div class="ple-grid">';
      h += '<fieldset class="ple-fs"><legend>' + esc(t('pl.grp_identity')) + cnt(['first', 'last', 'num']) + '</legend>' + plFieldHTML(r, 'first', t('col.first_name'), plInp(r, 'first', d.first), v, isMiss('first')) +
        plFieldHTML(r, 'last', t('col.last_name'), plInp(r, 'last', d.last), v, isMiss('last')) + plFieldHTML(r, 'num', t('col.number'), plInp(r, 'num', d.num, ' inputmode="numeric" title="' + esc(t('pl.num_note')) + '"'), v, isMiss('num')) + '</fieldset>';
      h += '<fieldset class="ple-fs"><legend>' + esc(t('pl.grp_body')) + cnt(['birth', 'height', 'weight', 'hand']) + '</legend>' + plFieldHTML(r, 'birth', t('picks.col_birth'), plInp(r, 'birth', d.birth, ' inputmode="numeric" placeholder="' + esc(t('ui.date_ph')) + '"'), v, isMiss('birth')) +
        plFieldHTML(r, 'height', t('picks.col_height'), plInp(r, 'height', d.height), v, isMiss('height')) + plFieldHTML(r, 'weight', t('picks.col_weight'), plInp(r, 'weight', d.weight, ' inputmode="numeric"'), v, isMiss('weight')) +
        plFieldHTML(r, 'hand', t('picks.col_hand'), plSel(r, 'hand', d.hand, [['L', t('hand.L')], ['R', t('hand.R')]]), v, isMiss('hand')) + '</fieldset>';
      var pts = (FP.PTYPES[g] || []).map(function (x) { return [x, t('ptype.' + FP.PTSLUG[x])]; }); if (d.ptype && !pts.some(function (x) { return x[0] === d.ptype; })) pts.push([d.ptype, FP.PTSLUG[d.ptype] ? t('ptype.' + FP.PTSLUG[d.ptype]) : d.ptype]);
      h += '<fieldset class="ple-fs"><legend>' + esc(t('pl.grp_profile')) + cnt(['ptype', 'country']) + '</legend>' + plFieldHTML(r, 'ptype', t('picks.col_ptype'), plSel(r, 'ptype', d.ptype, pts), v, isMiss('ptype')) +
        plFieldHTML(r, 'country', t('picks.col_country'), plVc(r, 'country', vk('country'), d.country), v, isMiss('country')) + '</fieldset>';
      h += '<fieldset class="ple-fs"><legend>' + esc(t('pl.grp_draft')) + (draftMiss ? '<span class="cnt">' + esc(fmt('pl.grp_missing', [1])) + '</span>' : '') + '</legend><label class="pf chk"><input type="checkbox" data-pid="' + r[0] + '" data-f="undrafted"' + (d.undrafted ? ' checked' : '') + '>' + esc(t('pl.undrafted')) + '</label>';
      if (d.undrafted) h += plNa(t('picks.col_year')) + plNa(t('picks.col_round')) + plNa(t('col.draft_pick')) + plNa(t('col.team'));
      else h += plFieldHTML(r, 'dy', t('picks.col_year'), plInp(r, 'dy', d.dy, ' inputmode="numeric"'), v, draftMiss) + plFieldHTML(r, 'dr', t('picks.col_round'), plInp(r, 'dr', d.dr, ' inputmode="numeric"'), v, draftMiss) +
        plFieldHTML(r, 'dp', t('col.draft_pick'), plInp(r, 'dp', d.dp, ' inputmode="numeric"'), v, draftMiss) + plFieldHTML(r, 'dteam', t('col.team'), plVc(r, 'dteam', vk('teams'), d.dteam, 'tcombo'), v, draftMiss);
      h += '</fieldset></div>';
      var newKey = g + ' - ' + d.first.trim() + ' ' + d.last.trim(), keyTxt = newKey !== r[1] && d.first.trim() && d.last.trim() ? PC.fill(t('pl.ro_key_new'), [r[1], newKey]) : PC.fill(t('pl.ro_key'), [r[1]]);
      h += '<p class="ple-ro"><span class="ro-t">' + esc(t('pl.ro_title')) + '</span><span>' + esc(fmt('pl.ro_pos', [posLabel(r[4] || r[3]), t('ev.tab_pc')])) + '</span><span>' + esc(fmt('pl.ro_stint', [r[18] || '—', r[19] ? t('via.' + (PL_VIA[r[19]] || r[19])) : '—'])) + '</span><span>' + esc(keyTxt) + '</span></p>';
      return h + '<div class="tch ple-acts">' + plSaveMsgHTML(r[0], errs, nch) + plSaveBtnHTML(r[0], errs, nch) + '<button type="button" class="btn ghost" data-act="pl-cancel" data-pid="' + r[0] + '">' + esc(t('tr.undo')) + '</button></div></div>';
    }
    function plSaveBtnHTML(pid, errs, nch) {
      var blocked = errs > 0 || !nch || !sync.user, busy = PLE.save === 'busy', inner = busy ? '<span class="spin" aria-hidden="true"></span>' + esc(t('tr.saving')) : esc(t('pl.save'));
      return '<button type="button" class="btn tsave" data-act="pl-save" data-pid="' + pid + '" title="' + esc(t('pl.save_title')) + '" aria-describedby="tsave-msg-pl' + pid + '"' + (blocked || busy ? ' aria-disabled="true"' : '') + (busy ? ' aria-busy="true"' : '') + '>' + inner + '</button>';
    }
    function plSaveMsgHTML(pid, errs, nch) {
      var m = '', cls = 'mu', role = 'status';
      if (PLE.save === 'fail') { cls = 'er'; role = 'alert'; m = IC('err') + '<span>' + esc(fmt('tr.save_failed', [PLE.msg])) + '</span>'; }
      else if (!sync.user) m = '<span>' + esc(t('tr.save_login')) + '</span>';
      else if (errs) { cls = 'er'; m = IC('err') + '<span>' + esc(t('pl.save_blocked')) + '</span>'; }
      else if (!nch) m = '<span>' + esc(t('pl.save_none')) + '</span>';
      else m = '<span>' + esc(fmt('pl.save_ready', [nch])) + '</span>';
      return '<p class="tsave-msg ' + cls + '" id="tsave-msg-pl' + pid + '" role="' + role + '">' + m + '</p>';
    }
    function plBodyHTML() {
      return plRows().map(function (r, i) {
        var m = plMissing(r), open = PLE.open === r[0], name = plName(r);
        var btn = '<button type="button" class="pled' + (m.length ? ' need' : '') + '" data-act="pl-edit" data-pid="' + r[0] + '" aria-expanded="' + open + '"' + (open ? ' aria-controls="ple-' + r[0] + '"' : '') + ' aria-label="' + esc(m.length ? fmt('pl.complete_aria', [name, m.length]) : fmt('pl.edit_aria', [name])) + '">' + (m.length ? IC('warn') + esc(t('pl.complete')) : PL_PEN + esc(t('tr.edit'))) + '</button>';
        var h = '<tr data-pid="' + r[0] + '" class="' + (open ? 'open' : '') + (PLE.just === r[0] ? ' just' : '') + '">';
        PL_COLS.forEach(function (c, ci) {
          var k = c[1], v = plCell(r, k, i + 1), cls = []; if (ci < 3) cls.push('plc' + ci); if (/^(num|h|w|dy|dr|dp)$/.test(k)) cls.push('num');
          if (k === 'n') { h += '<td class="' + cls.join(' ') + '">' + (PLE.just === r[0] ? '<span class="pln pl-ok" title="' + esc(t('tr.saved')) + '">' + IC('ok') + '<span class="vh">' + esc(t('tr.saved')) + '</span></span>' : '<span class="pln">' + (i + 1) + '</span>') + btn + '</td>'; return; }
          if (PL_MISS_OF[k] && m.indexOf(PL_MISS_OF[k]) >= 0 && !(k !== 'dt' && r[15] === 'Undrafted')) { cls.push('miss'); h += '<td class="' + cls.join(' ') + '"><span class="mk" aria-hidden="true">—</span><span class="vh">' + esc(t('pl.miss_cell')) + '</span></td>'; return; }
          var fl = k === 'co' && r[16] && FTC.flagURL(r[16]) ? '<img class="flag" src="' + FTC.flagURL(r[16]) + '" width="20" height="14" alt="" onerror="this.style.display=\'none\'"> ' : '';
          h += '<td' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + '>' + fl + esc(v) + '</td>';
        });
        return h + '</tr>' + (open ? '<tr class="ple-row"><td colspan="' + PL_COLS.length + '">' + plPanelHTML(r) + '</td></tr>' : '');
      }).join('');
    }
    function plGridHTML() {
      var total = (DATA.roster || []).length, n = plRows().length, nBirth = btCount(), nMiss = (DATA.roster || []).filter(function (r) { return plMissing(r).length; }).length, pOpts = V.POS.map(function (x) { return '<option value="' + x + '"' + (state.plpos === x ? ' selected' : '') + '>' + esc(posLabel(x)) + '</option>'; }).join('');
      var filt = '<div class="plf"><input type="search" data-pl="q" value="' + esc(state.plq) + '" placeholder="' + esc(t('pl.search')) + '" aria-label="' + esc(t('pl.search_lbl')) + '"><select data-pl="pos" aria-label="' + esc(t('col.position')) + '"><option value="">' + esc(t('pl.all_pos')) + '</option>' + pOpts + '</select><select data-pl="st" aria-label="' + esc(t('pl.col_status2')) + '">' + [['', 'pl.all'], ['active', 'pl.active'], ['gone', 'pl.gone']].map(function (o) { return '<option value="' + o[0] + '"' + (state.plst === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select>' +
        (nMiss || state.plmiss ? '<button type="button" class="btn small" data-pl="miss" aria-pressed="' + !!state.plmiss + '">' + IC('warn') + esc(fmt('pl.filter_missing', [nMiss])) + '</button>' : '') + (nBirth || state.plbirth ? '<button type="button" class="btn small" data-pl="birth" aria-pressed="' + !!state.plbirth + '">' + NP_IC.cal + esc(fmt('pl.filter_birth', [nBirth])) + '</button>' : '') + '<span class="plcount" id="pl-count">' + n + ' / ' + total + '</span></div>' +
        '<p class="pl-live ' + PLE.liveCls + '" id="pl-live" role="status">' + (PLE.live ? IC(PLE.liveCls === 'ok' ? 'ok' : 'warn') + '<span>' + esc(PLE.live) + '</span>' : '') + '</p>';
      return { html: btHTML() + filt + '<div class="scroll vs"><table class="grid ev pl" aria-labelledby="ev-grid-h"><thead><tr>' + PL_COLS.map(function (c, ci) { return '<th' + (ci < 3 ? ' class="plc' + ci + '"' : '') + '>' + esc(t(c[0])) + '</th>'; }).join('') + '</tr></thead><tbody id="pl-body">' + plBodyHTML() + '</tbody></table></div>', alerts: 0 };
    }
    function rowAlerts(tab) {
      if (tab === 'pl') return [];
      if (tab === 'tr') { var mt = trModel(); return mt.alerts.concat(mt.head); }
      if (tab === 'mv') return mvAlerts(true); if (tab === 'inj') return mvAlerts(); if (tab === 'ct') return ctAlerts(); if (tab === 'os') return osAlerts();
      // changements de position (pc)
      var cx = ctx(); cx.stints = DATA.stints || null;
      return entries.pc.map(function (r, i) {
        var fr_ = r.pid ? fromOf(r.pid, r.date, i) : ['', ''], a = V.validatePosChange(Object.assign({}, r, { fp: fr_[0], fs: fr_[1] }), cx);
        if (r.pname && !r.pid && !a.some(function (x) { return x.c === 'pid'; })) a.push({ c: 'pid', level: 'err', k: 'val.player_missing', p: [] });
        return a;
      });
    }
    // positions de départ (non saisies) : dernier changement du joueur avant cette ligne, sinon sa position initiale
    function fromOf(pid, date, idx) {
      var best = null, bi = -1, byId_ = byId[pid] || {};
      DATA.base.pc.forEach(function (r, k) { if (r[1] === pid && r[0] <= date && (!best || r[0] >= best.d)) best = { d: r[0], p: r[4], s: r[5] }; });
      entries.pc.forEach(function (r, k) { if (k !== idx && r.pid === pid && V.isDate(r.date) && r.date <= date && (k < idx || idx == null || r.date < date) && (!best || r.date >= best.d)) best = { d: r.date, p: r.tp, s: r.ts }; });
      if (best) return [best.p || '', best.s || ''];
      return [byId_.pos1 || '', ''];
    }
    // taille et poids : connect/ft_units.js (seule définition, 2026-12-02) ; saisie stricte (« 86 kg » refusé)
    function fmtHeight(v) { return FU.fmtHeight(v, state.lang); }
    function fmtWeight(v) { return FU.fmtWeight(v, state.lang); }
    function parseHeight(v) { return FU.parseHeight(v, state.lang); }
    function parseWeight(v) { return FU.parseWeight(v, state.lang); }
    function posLabel(code) { var o = POSOPT.filter(function (x) { return x[0] === code; })[0]; return o ? t(o[1]) : code; }
    // une liste de suggestions par ligne : joueurs actifs avec l'équipe à la date de la ligne
    // contrat enregistré d'une ligne (fin prévue en [13]) : V.contractDerived garde son échéance, glissement compris (2026-12-02)
    function ctSaved(r) { var c = r && r.id != null ? DATA.base.ct.filter(function (x) { return x[0] === r.id; })[0] : null; return c ? { first: c[7], years: c[5], planned_end_on: c[13] || null } : null; }
    // valeurs calculées d'une ligne de Contrats : dernière saison et date de fin
    function derived(tab, r) {
      if (tab === 'ct') { var d = V.contractDerived(r, ctSaved(r)); return [d.last === null ? '—' : sl(d.last), d.end || '—']; }
      return [];
    }

    function alertsText(al) { return al.map(function (a) { return fmt(a.k, a.p); }).join('\n'); }
    function cellClass(al, c) { var m = al.filter(function (a) { return a.c === c; }); return m.some(function (a) { return a.level === 'err'; }) ? ' err' : m.length ? ' warn' : ''; }
    function cellTitle(al, c) { var m = al.filter(function (a) { return a.c === c; }); return m.length ? ' title="' + esc(alertsText(m)) + '"' : ''; }   // case sans champ (td.d) : le title reste
    // case avec champ : bulle du message (maquette 4j, acceptée le 2026-12-07), FTGIC.cellTip (connect/grid_input_core.js), seule définition ;
    // ouverte au focus et au survol, placée par FTTIP (connect/grid_input.js) ; champ avec aria-describedby (#al-<ligne>-<colonne>) et aria-invalid
    function tipTD(h, al, c) { return GIC.withTip(h, al.filter(function (a) { return a.c === c; }), function (a) { return fmt(a.k, a.p); }, esc); }

    function cellHTML(def, r, ri, al) {
      var c = def[0], type = def[2], val = type === 'player' ? (r.pname != null ? r.pname : nameOf(r.pid)) : r[c];
      // nom accessible « Colonne, Joueur » : la ligne n'a pas d'en-tête th (revue web-design-guidelines, 2026-12-13)
      var rn = type === 'player' ? '' : (r.pname != null ? r.pname : r.pid ? nameOf(r.pid) : '') || fmt('ui.row_blank', [ri + 1]), lab = t(def[1]) + (rn ? ', ' + rn : '');
      var cls = 'ci' + cellClass(al, c), lbl = ' aria-label="' + esc(lab) + '"';
      if (state.tab === 'pc' && (c === 'fp' || c === 'fs')) { var fo = r.pid ? fromOf(r.pid, r.date, ri) : ['', '']; return '<td class="d ro pos0' + cellClass(al, c) + '"' + cellTitle(al, c) + '>' + esc(fo[c === 'fp' ? 0 : 1] ? posLabel(fo[c === 'fp' ? 0 : 1]) : '—') + '</td>'; }
      if (type === 'sel') return tipTD('<td class="' + cls + '"><select class="cell" data-r="' + ri + '" data-c="' + c + '"' + lbl + '><option value=""></option>' + def[3].map(function (o) { return '<option value="' + esc(o[0]) + '"' + (val === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></td>', al, c);
      if (type === 'team') return tipTD('<td class="' + cls + '">' + VC.cellHTML({ kind: vk(c === 'partner' ? 'opp' : 'lg'), r: ri, c: c, v: val || '', cls: 'tcombo', label: lab }, esc, t) + '</td>', al, c);
      if (type === 'money') return tipTD('<td class="' + cls + '"><input class="cell int money" data-r="' + ri + '" data-c="' + c + '" value="' + esc(money(val)) + '" inputmode="numeric" autocomplete="off"' + lbl + '></td>', al, c);   // 8 500 000 $ / $8,500,000 ; largeur des cases int
      if (type === 'player' && state.tab === 'pc') return plComboTD(ri, c, r, al, c);   // case « Joueur » unique (2026-12-08)
      return tipTD('<td class="' + cls + '"><input class="cell ' + type + '"' + (type === 'int' ? ' inputmode="numeric"' : type === 'num' || type === 'dec3' ? ' inputmode="decimal"' : '') + ' data-r="' + ri + '" data-c="' + c + '" value="' + esc(val == null ? '' : val) + '"' + (type === 'player' ? ' list="plist"' : '') + (type === 'date' ? ' placeholder="' + esc(t('ui.date_ph')) + '"' : '') + ' autocomplete="off"' + lbl + '></td>', al, c);
    }
    function gridHTML() {
      if (state.tab === 'pl') return plGridHTML();
      if (state.tab === 'tr') return trGridHTML();
      if (isMv()) return mvGridHTML(); if (state.tab === 'ct') return ctGridHTML(); if (state.tab === 'os') return osGridHTML();
      // changements de position (pc)
      var tab = state.tab, sc = SCHEMA[tab], rows = entries[tab], al = rowAlerts(tab), body = '', total = 0;
      for (var i = 0; i <= rows.length; i++) {
        var r = rows[i] || {}, a = al[i] || [];
        total += a.length;
        body += '<tr data-row="' + i + '">' + sc.map(function (def) { return cellHTML(def, r, i, a); }).join('') +
          '<td class="al" title="' + esc(alertsText(a)) + '">' + (a.length ? '<span class="badge' + (a.some(function (x) { return x.level === 'err'; }) ? ' bad' : '') + '">' + a.length + '</span>' : '') + '</td><td>' + (rows[i] ? '<button class="x" data-rm="' + i + '" title="' + esc(t('ev.remove')) + '" aria-label="' + esc(t('ev.remove')) + '">×</button>' : '') + '</td></tr>';
      }
      var head = '<tr>' + sc.map(headTH).join('') + '<th></th><th></th></tr>';
      return { html: '<div class="scroll"><table class="grid ev ' + state.tab + '" id="grid" aria-labelledby="ev-grid-h"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>', alerts: total };
    }

    // ---- événements déjà saisis pour la saison (lecture seule) ----
    function inSeason(d) { return d && seasonOfD(d) === state.season; }
    function baseHTML() {
      var tab = state.tab, rows = [], head = [];
      if (tab === 'mv' || tab === 'inj' || tab === 'ct' || tab === 'pl') return '';
      if (tab === 'tr') return trBaseHTML();
      if (tab === 'os') return offerBaseHTML();
      if (tab === 'pc') { head = ['col.date', 'col.player', 'col.from_primary', 'col.from_secondary', 'col.to_primary', 'col.to_secondary']; rows = DATA.base.pc.filter(function (r) { return inSeason(r[0]); }).map(function (r) { return [r[0], nameOf(r[1]), r[2] ? posLabel(r[2]) : '—', r[3] ? posLabel(r[3]) : '—', r[4] ? posLabel(r[4]) : '—', r[5] ? posLabel(r[5]) : '—']; }); }
      return '<details class="base"><summary id="ev-base-h">' + esc(t('ev.already')) + ' · ' + rows.length + '</summary><div class="scroll"><table aria-labelledby="ev-base-h"><thead><tr>' + head.map(function (h) { return '<th>' + esc(t(h)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></details>';
    }

    // offres enregistrées : lecture seule, sauf la case Équipe (data-c « xpartner », data-r = rang dans la liste) ; dépliée s'il y a une offre à
    // compléter, une modification en attente ou une offre ouverte par un lien (bulle d'un choix, Choix détenus ?os=)
    function offerBaseHTML() {
      var L = offerBase(), sc = SCHEMA.os.filter(function (d) { return d[0] === 'partner'; })[0];
      var open = L.some(function (b) { return b.a.length || b.edited || b.o.id === state.found_os || b.o.id === state.focus_os; });
      var head = ['col.date', 'col.player', 'col.event', 'os.team', 'os.comp', 'os.picks_list'].map(function (h) { return '<th' + (h === 'os.team' ? ' title="' + esc(t(sc[4])) + '"' : '') + '>' + esc(t(h)) + '</th>'; }).join('');
      var body = L.map(function (b) { var o = b.o, td = function (x) { return '<td>' + esc(x) + '</td>'; };
        var team = tipTD('<td class="ci' + cellClass(b.a, 'xpartner') + '">' + VC.cellHTML({ kind: vk('opp'), r: b.i, c: 'xpartner', v: b.partner || '', cls: 'tcombo', label: t('os.team') }, esc, t) + '</td>', b.a, 'xpartner');
        return '<tr id="os-' + o.id + '" class="' + [b.edited ? 'edited' : '', o.id === state.found_os ? 'found' : '', o.id === state.focus_os ? 'focus' : ''].join(' ').trim() + '">' + td(o.date) + td(nameOf(o.pid)) + td(t('os.' + o.event)) + team + td(o.comp ? t('claimed.yes') : t('claimed.no')) +
          td(o.picks.map(function (p) { return teamName(p[0]) + ' ' + p[1] + ' ' + TX.fill(t('dft.round_n', true), [p[2]]); }).join(' · ')) + '</tr>'; }).join('');
      return '<details class="base"' + (open ? ' open' : '') + '><summary id="ev-base-h">' + esc(t('ev.already')) + ' · ' + L.length + '</summary><div class="scroll"><table class="osb" aria-labelledby="ev-base-h"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div></details>';
    }

    function view() {
      var g = gridHTML(), seasons = []; lastAlerts = g.alerts || 0; var titled = ['inj', 'mv', 'ct', 'os', 'tr', 'pl'].indexOf(state.tab) >= 0;
      for (var y = DATA.franchise.first; y <= DATA.franchise.current + 1; y++) seasons.push(y);
      var opts = seasons.map(function (y) { return '<option value="' + y + '"' + (y === state.season ? ' selected' : '') + '>' + esc(sl(y)) + '</option>'; }).join('');
      var plist = allPlayers().map(function (p) { return '<option value="' + esc(plLabel(p)) + '"></option>'; }).join('');
      var tabs = ['inj', 'mv', 'ct', 'tr', 'os', 'pc', 'pl'].map(function (k) { return '<button data-tab="' + k + '" aria-pressed="' + (state.tab === k) + '">' + esc(t(k === 'inj' ? 'nav.t.roster.injuries' : k === 'mv' ? 'nav.t.roster.moves' : 'ev.tab_' + k, true)) + '</button>'; }).join('');
      return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(teamName(DATA.franchise.name)) + '</div><div class="sub">' + esc(t('ev.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>' +
        '<main class="entry">' + FTP.panel(t, esc, sync) + npSentHTML() + '<section class="pick">' + (SHELL() ? '' : '<div class="seg tabs" role="group">' + tabs + '</div>') + '<label>' + esc(t('ui.season')) + '<select id="sn">' + opts + '</select></label>' +
        (root.FTGI || require('../connect/grid_input.js')).actions(t, esc, { csvSub: 'entry.export_csv_sub_events' }) + '<datalist id="plist">' + plist + '</datalist>' +
        // équipes : cases à liste #ft-vl (vk : partenaire sans notre équipe, choix avec elle, Gabriel 2026-12-07) ; plus de datalist (variante B, 2026-12-09)
        '</section>' +
        (npConv ? '<p class="note warn ev-npconv" role="status">' + esc(fmt('ev.np_converted', [npConv])) + '</p>' : '') +
        (osShown() ? osPanelHTML(osModel()) : '') +   // panneau « Saison morte » au-dessus de la grille des Contrats (après le repêchage)
        '<section class="card wide">' + (state.tab === 'tr' ? helpHTML() : '') + baseHTML() + '<h3 id="ev-grid-h">' + esc(t(titled ? 'ev.' + state.tab + '_title' : 'ev.new_rows')) + '</h3>' + (state.tab === 'tr' ? '' : helpHTML()) + g.html +   // Transactions : aide en tête de la carte, au-dessus de « Déjà saisi » (choix de Gabriel)
        '<p class="note muted">' + esc(t('entry.local_note')) + '</p></section></main>' + npmHTML();   // fenêtre de la fiche d'arrivée (ouverte par showModal après le dessin)
    }


    // ---- synchronisation avec Supabase ----
    var sync = { user: null, busy: false, msg: '', level: '' }, lk = null;
    function say(level, k, p) { sync.level = level; sync.msg = fmt(k, p); state.npBirth = []; }
    // dates d'une saison pour la lecture (FTSTATS.seasonWindow : 16 septembre au 15 septembre ; 1re saison de la franchise : sans début)
    function window_(season) { var w = ST.seasonWindow(season, DATA.franchise.first); return { from: w.from || '1000-01-01', to: w.to }; }
    async function lookups(client) {
      var teams = await client.select('team', 'select=id,code'); lk = { idByCode: {}, codeById: {} };
      teams.forEach(function (t_) { lk.idByCode[t_.code] = t_.id; lk.codeById[t_.id] = t_.code; }); return lk;
    }
    function setPlayers(list) { DATA.players.splice(0, DATA.players.length); list.forEach(function (p) { DATA.players.push({ id: p.id, name: p.full_name, pos: p.position_group, pos1: p.position_original || null }); }); Object.keys(byId).forEach(function (k) { delete byId[k]; }); DATA.players.forEach(function (p) { byId[p.id] = p; }); }
    function blockedBy(tab) {
      var al = rowAlerts(tab), n = 0; al.forEach(function (a) { n += a.filter(function (x) { return x.level === 'err'; }).length; });
      if (n) return 'sb.errors_block';
      if (entries[tab] && entries[tab].some(function (r) { return r.pid != null && r.pid < 0; })) return 'sb.new_player_first';
      return null;
    }
    function nn(v) { return v === '' || v == null ? null : v; }
    // relecture de player_rating après un envoi qui porte une cote (« OA début ») : préremplissage à jour (clé t, oaRef)
    async function pullRatings(client) {
      var q = 'select=player_id,season,oa&order=player_id,season', pr = client.selectAll ? await client.selectAll('player_rating', q) : await client.select('player_rating', q);
      DATA.t = DATA.t || {}; DATA.t.player_rating = { c: ['player_id', 'season', 'oa'], r: (pr || []).map(function (x) { return [x.player_id, x.season, x.oa]; }) };
    }
    // Les 4 envois de la page passent par ft_save_events_rated (migration 130) : même liste que l'ancienne fonction (ft_save_<genre>), avec en plus
    // « oa » sur une arrivée quand la cote est tapée et différente de la cote préremplie (oaOut) ; player_rating est écrit dans la même transaction.
    // équipe d'une offre enregistrée (entries.osx) : { id, partner_team_code } seul ; le reste de l'offre est gardé (ft_save_offer_sheets, 141)
    function osxItems() { return entries.osx.filter(function (ed) { return (DATA.base.os || []).some(function (o) { return o.id === ed.id; }); }).map(function (ed) { return { id: ed.id, partner_team_code: ed.partner || null }; }); }
    async function pushTab(client, fid, tab) {
      var rows = entries[tab], nOa = 0, sent = null;   // sent : lignes envoyées, modifications comprises (mv, ct)
      var withOa = function (o, r, k) { var x = oaArrival(k, r) ? oaOut(r, r.pid, r.date) : undefined; if (x !== undefined) { o.oa = x; nOa++; } return o; };
      var saveRated = async function (kind, items) { await client.rpc('ft_save_events_rated', { p_franchise_id: fid, p_kind: kind, p_items: items }); if (nOa) await pullRatings(client); };
      if (tab === 'mv') {
        var wc = function (r) { return r.move !== 'send_down' ? null : r.claimed === 'yes' ? true : r.claimed === 'no' ? false : null; };
        var mvBody = function (r, g0) { var g = gamesOfRow(r); return { season: seasonOfD(r.date), moved_on: r.date, player_id: r.pid, move: r.move, injury_return_on: r.move === 'injury' ? nn(r.ret) : null, games_missed: r.move === 'injury' ? (g != null ? g : nn(g0)) : null, waiver_claimed: wc(r) }; };
        // un seul appel transactionnel (ft_save_roster_moves, migration 77) : ajouts, modifications et joueurs réclamés créés réussissent ou échouent ensemble
        var moves = rows.map(function (r) { var o = mvBody(r, r.games); if (r.np && r.pid == null && r.move === 'waiver_claim') { delete o.player_id; o.new_player = newPlayerPayload(r); } if (r.move === 'waiver_claim' && hpOf(r)) o.player = hpPayload(r); if (npmArr('mv', r) && npmHas(r)) o.contract = npmCtPayload('mv', r); return withOa(o, r, 'mv'); });   // contrat de la fenêtre (migration 150)
        for (var ei = 0; ei < entries.mvx.length; ei++) { var ed = entries.mvx[ei], it0 = mvAll().filter(function (x) { return x.kind === 'base' && x.id === ed.id; })[0], b0 = DATA.base.mv.filter(function (x) { return x[7] === ed.id; })[0]; if (it0 && b0) moves.push(withOa(Object.assign({ id: ed.id }, mvBody(it0.r, b0[5])), it0.r, 'mv')); }
        if (moves.length) await saveRated('roster_moves', moves);
        sent = moves.length;
      } else if (tab === 'pc') {
        await client.insert('position_change', rows.map(function (r) { return { franchise_id: fid, player_id: r.pid, changed_on: r.date, from_primary: fromOf(r.pid, r.date, entries.pc.indexOf(r))[0] || null, from_secondary: nn(fromOf(r.pid, r.date, entries.pc.indexOf(r))[1]), to_primary: r.tp, to_secondary: nn(r.ts) }; }));
      } else if (tab === 'ct') {
        var ctBody = function (r) { var terms = V.NO_TERMS.indexOf(r.event) < 0, first = +r.first, yrs = +r.years, start = !terms ? r.date : V.contractStart(r.date, first); return { signed_on: r.date, player_id: r.pid, event_type: r.event, contract_type: terms ? r.ctype : null, first_season: terms ? first : null, years: terms ? yrs : null, aav: terms ? +r.aav : null, start_on: start, end_on: terms ? V.contractDerived(r, ctSaved(r)).end : null }; };
        // case « Contrat LCH » (migration 103) : envoyée cochée à la création, et à la modification seulement si elle change
        var chlOf = function (r) { return !!+r.chl && V.CHL_TYPES.indexOf(r.event) >= 0 && r.ctype === 'two_way'; };
        var ctYears = function (cid, r) { var ys = [], terms = V.NO_TERMS.indexOf(r.event) < 0; if (terms) ST.contractSeasons({ first_season: +r.first, years: +r.years, planned_end_on: V.contractDerived(r, ctSaved(r)).end }).forEach(function (S, k) { ys.push({ contract_id: cid, season: S, cap_hit: +r.aav, clause: r.ctype === 'one_way' ? nn(r['cl' + (k + 1)]) : null }); }); return ys; };   // saisons glissées comprises (FTSTATS.contractSeasons)
        // création et modification en un seul appel transactionnel (ft_save_contracts) : les années sont toujours envoyées en entier
        var strip = function (ys) { return ys.map(function (y) { return { season: y.season, cap_hit: y.cap_hit, clause: y.clause }; }); };
        var ctItems = rows.map(function (r) { var o = Object.assign(ctBody(r), { contract_years: strip(ctYears(null, r)) }); if (chlOf(r)) o.chl_contract = true; if (r.np && r.pid == null && r.event === 'free_agent') { delete o.player_id; o.new_player = newPlayerPayload(r); } if (r.event === 'free_agent' && hpOf(r)) o.player = hpPayload(r); return withOa(o, r, 'ct'); });   // agent libre inconnu : créé avec le contrat (migration 77)
        // modification d'un contrat enregistré : si la durée, la 1re saison, le salaire ou la nature (avec ou sans termes) changent, le contrat et ses années sont refaits ;
        // sinon seules les clauses des saisons existantes changent (« clauses ») : les saisons glissées d'un contrat d'entrée, end_on et la fin prévue restent intacts
        entries.ctx.forEach(function (ed) { var b0 = DATA.base.ct.filter(function (x) { return x[0] === ed.id; })[0]; if (!b0) return; var r = ctRowOf(b0), terms2 = V.NO_TERMS.indexOf(r.event) < 0, wasTerms = b0[5] != null;
          var structural = !terms2 || !wasTerms || +r.years !== b0[5] || +r.first !== b0[7] || +r.aav !== b0[6];
          var chlCh = chlOf(r) !== !!b0[12] ? { chl_contract: chlOf(r) } : {};
          if (structural) { ctItems.push(withOa(Object.assign({ id: ed.id }, ctBody(r), chlCh, { contract_years: strip(ctYears(ed.id, r)) }), r, 'ct')); return; }
          var body = ctBody(r), it = { id: ed.id, signed_on: body.signed_on, player_id: body.player_id, event_type: body.event_type, contract_type: body.contract_type, clauses: [] };
          if (body.start_on !== b0[8]) it.start_on = body.start_on;
          Object.assign(it, chlCh);
          for (var k = 1; k <= +r.years; k++) it.clauses.push({ season: +r.first + k - 1, clause: r.ctype === 'one_way' ? nn(r['cl' + k]) : null });
          ctItems.push(withOa(it, r, 'ct')); });
        if (ctItems.length) await saveRated('contracts', ctItems);
        sent = ctItems.length;
      } else if (tab === 'os') {
        if (rows.length) await saveRated('offer_sheets', rows.map(function (r) { var pk = []; for (var k = 1; k <= 4; k++) if (r['p' + k + 't']) pk.push({ slot: k, team_code: r['p' + k + 't'], pick_year: +r['p' + k + 'y'], pick_round: +r['p' + k + 'r'] }); var o = { signed_on: r.date, player_id: r.pid, event_type: r.event, compensation: r.comp === 'yes', picks: pk };
          if ('partner' in r) o.partner_team_code = r.partner || null;   // équipe de l'offre (migration 141) : seulement si la case a été remplie ou vidée
          if (r.np && r.pid == null && r.event === 'signed') { delete o.player_id; o.new_player = newPlayerPayload(r); }
          if (r.event === 'signed' && hpOf(r)) o.player = hpPayload(r);   // joueur historique : sa fiche (migration 154)   // offre signée, joueur inconnu : créé avec l'offre (migration 125, motif Free Agent)
          if (npmArr('os', r) && npmHas(r)) o.contract = npmCtPayload('os', r);   // contrat de l'offre signée, saisi dans la fenêtre (migration 150, type offer_sheet)
          return withOa(o, r, 'os'); }).concat(osxItems()));
        else if (entries.osx.length) await saveRated('offer_sheets', osxItems());
        return rows.length + osxItems().length;   // offres enregistrées dont l'équipe a changé : comptées dans « n ligne(s) enregistrée(s) »
      } else if (tab === 'tr') {
        if (!lk) await lookups(client);
        var g = V.tradeGroups(rows), assetOf = function (r) { var a = assetOf0(r), x = r.dir === 'in' && r.type === 'player' ? oaOut(r, r.pid, r.date) : undefined; if (x !== undefined) { a.oa = x; nOa++; } return a; };   // « OA début » d'un joueur reçu
        var assetOf0 = function (r) { return r.type === 'player' && r.np ? { direction: 'in', asset_type: 'player', new_player: newPlayerPayload(r), retained_salary: nn(r.ret), retained_years: nn(r.ryears) } : r.type === 'player' ? { direction: r.dir, asset_type: 'player', player_id: r.pid, retained_salary: nn(r.ret), retained_years: nn(r.ryears) } : { direction: r.dir, asset_type: 'pick', pick_year: nn(r.year), pick_round: nn(r.round), pick_original_team_id: lk.idByCode[r.orig] || null }; };
        var tiOf = function (k) { return +k.split('|')[2].slice(1); };
        var assetOf1 = assetOf; assetOf = function (r) { var a = assetOf1(r); if (r.dir === 'in' && r.sl && npmArr('tr', r.sl) && npmHas(r.sl)) a.contract = npmCtPayload('tr', r.sl); if (r.dir === 'in' && r.type === 'player' && r.sl && hpOf(r.sl)) a.player = hpPayload(r.sl); return a; };   // joueur historique reçu : sa fiche (migration 154)   // contrat du joueur reçu (migration 150)
        g.order.forEach(function (k) { var f = rows[g.g[k][0]]; if (!lk.idByCode[f.partner]) throw new Error(fmt('sb.unknown_team') + ' ' + f.partner); });
        // création (editId vide) et modification en un seul appel transactionnel (ft_save_trades) ; les éléments sont remplacés en entier
        var trItems = g.order.map(function (k) { var f = rows[g.g[k][0]]; return { id: entries.trf[tiOf(k)].editId || null, traded_on: f.date, partner_team_id: lk.idByCode[f.partner], partner_team_code: f.partner, assets: g.g[k].map(function (i) { return assetOf(rows[i]); }) }; });
        if (trItems.length) await saveRated('trades', trItems);
      }
      // « n ligne(s) enregistrée(s) » compte aussi les modifications (0 affiché après une modification seule : campagne de tests 2026-12-13)
      return sent != null ? sent : rows.length;
    }
    async function pullTab(client, tab, seasonArg) {
      var pl = await client.select('player', 'select=id,full_name,position_group,position_original&origin=eq.franchise&order=full_name'); setPlayers(pl);
      DATA.stints = (await client.select('player_stint', 'select=player_id,acquired_on,departed_on,jersey_number&order=player_id,acquired_on')).filter(function (x) { return x.acquired_on != null; }).map(function (x) { return [x.player_id, x.acquired_on, x.departed_on, x.jersey_number == null ? null : x.jersey_number]; });
      var S = seasonArg == null ? state.season : seasonArg, w = window_(S), n = 0;
      if (tab === 'mv') { var m = await client.select('roster_move', 'select=id,season,moved_on,player_id,move,injury_return_on,games_missed,waiver_claimed&season=eq.' + S + '&order=moved_on');
        DATA.base.mv = DATA.base.mv.filter(function (r) { return r[0] !== S; }).concat(m.map(function (r) { return [r.season, r.moved_on, r.player_id, r.move, r.injury_return_on, r.games_missed, r.waiver_claimed, r.id]; })); n = m.length; }
      if (tab === 'pc') { var p = await client.select('position_change', 'select=changed_on,player_id,from_primary,from_secondary,to_primary,to_secondary&changed_on=gte.' + w.from + '&changed_on=lte.' + w.to + '&order=changed_on');
        DATA.base.pc = DATA.base.pc.filter(function (r) { return seasonOfD(r[0]) !== S; }).concat(p.map(function (r) { return [r.changed_on, r.player_id, r.from_primary, r.from_secondary, r.to_primary, r.to_secondary]; })); n = p.length; }
      if (tab === 'ct') {
        var c = await client.select('contract', 'select=id,signed_on,player_id,event_type,contract_type,years,aav,first_season,start_on,end_on,chl_contract,planned_end_on,trade_id,roster_move_id,offer_sheet_id&signed_on=gte.' + w.from + '&signed_on=lte.' + w.to + '&order=signed_on'), cy = {};
        if (c.length) (await client.select('contract_year', 'select=contract_id,season,clause&contract_id=in.(' + c.map(function (x) { return x.id; }).join(',') + ')')).forEach(function (y) { (cy[y.contract_id] = cy[y.contract_id] || {})[y.season] = y.clause || ''; });
        DATA.base.ct = DATA.base.ct.filter(function (r) { return seasonOfD(r[1]) !== S; }).concat(c.map(function (r) { var arr = r.years && r.first_season != null ? Array.apply(null, Array(+r.years)).map(function (_, k) { return (cy[r.id] || {})[r.first_season + k] || ''; }) : []; return [r.id, r.signed_on, r.player_id, r.event_type, r.contract_type, r.years, r.aav, r.first_season, r.start_on, r.end_on, arr[0] || null, arr, r.chl_contract ? 1 : 0, r.planned_end_on || null, r.trade_id != null ? 'tr' : r.roster_move_id != null ? 'mv' : r.offer_sheet_id != null ? 'os' : null]; })); n = c.length;   // [14] : contrat lié à son événement (migration 150)
      }
      if (tab === 'os') {
        var os_ = await client.select('offer_sheet', 'select=id,signed_on,player_id,event_type,compensation,partner_team_code&signed_on=gte.' + w.from + '&signed_on=lte.' + w.to + '&order=signed_on,id'), pks = [];
        if (os_.length) pks = await client.select('offer_sheet_pick', 'select=offer_sheet_id,slot,team_code,pick_year,pick_round&offer_sheet_id=in.(' + os_.map(function (x) { return x.id; }).join(',') + ')&order=offer_sheet_id,slot');
        DATA.base.os = (DATA.base.os || []).filter(function (o) { return seasonOfD(o.date) !== S; }).concat(os_.map(function (o) { return { id: o.id, date: o.signed_on, pid: o.player_id, event: o.event_type, comp: o.compensation ? 1 : 0, partner: o.partner_team_code == null ? null : o.partner_team_code, picks: pks.filter(function (x) { return x.offer_sheet_id === o.id; }).map(function (x) { return [x.team_code, x.pick_year, x.pick_round]; }) }; })); n = os_.length;
      }
      if (tab === 'tr') { if (!lk) await lookups(client);
        var t_ = await client.select('trade', 'select=id,traded_on,partner_team_code&traded_on=gte.' + w.from + '&traded_on=lte.' + w.to + '&order=traded_on'), as = [];
        if (t_.length) as = await client.select('trade_asset', 'select=trade_id,direction,asset_type,player_id,pick_year,pick_round,pick_original_team_id,retained_salary,retained_years&trade_id=in.(' + t_.map(function (x) { return x.id; }).join(',') + ')&order=trade_id');
        DATA.base.tr = DATA.base.tr.filter(function (x) { return seasonOfD(x.date) !== S; }).concat(t_.map(function (x) { return { id: x.id, date: x.traded_on, partner: x.partner_team_code, assets: as.filter(function (a) { return a.trade_id === x.id; }).map(function (a) { return [a.direction, a.asset_type, a.player_id, a.pick_year, a.pick_round, lk.codeById[a.pick_original_team_id] || null, a.retained_salary, a.retained_years]; }) }; })); n = t_.length; }
      // un événement modifié qui change de saison ne doit pas rester en double dans l'ancienne : on garde la dernière copie de chaque identifiant
      var dd = function (list, idf) { var seen = {}, out = []; for (var q = list.length - 1; q >= 0; q--) { var k = idf(list[q]); if (k != null) { if (seen[k]) continue; seen[k] = 1; } out.unshift(list[q]); } return out; };
      DATA.base.tr = dd(DATA.base.tr, function (x) { return x.id; }); DATA.base.ct = dd(DATA.base.ct, function (x) { return x[0]; }); DATA.base.mv = dd(DATA.base.mv, function (x) { return x[7]; });
      return n;
    }
    async function doLogin(client, email, pw) {
      sync.busy = true; try { await client.signIn(email, pw); var u = client.user(); sync.user = u ? (u.email || u.id) : null; say('ok', 'sb.connected'); } catch (e) { say('bad', 'sb.failed', [e.message]); } sync.busy = false; return !!sync.user;
    }
    function doLogout(client) { client.signOut(); sync.user = null; sync.msg = ''; }
    async function doPull(client, quiet) {
      sync.busy = true; try { var tab = dtab(), n = await pullTab(client, tab); if (tab === 'tr' && DATA.draft) await pullPicks(client); if (!quiet) say('ok', 'sb.pulled', [n]); } catch (e) { say('bad', 'sb.failed', [e.message]); } sync.busy = false;
    }
    // sélections (draft_pick, tous statuts) relues avec « Recharger les données » et après chaque enregistrement réussi dans Transactions (doPush, saveTrade) : choix exercés des avertissements d'un choix
    // (FTV.pickWarning) ; même structure que le chargement de la page (connect/live_data.js:draftPicks) ; fiche des joueurs repêchés seulement
    async function pullPicks(client) {
      var LV = root.FTLIVE || (typeof require !== 'undefined' ? require('../connect/live_data.js') : null); if (!LV || !LV.draftPicks) return;
      var q = (LV.TABLES.filter(function (x) { return x[0] === 'draft_pick'; })[0] || [])[1];   // colonnes du chargement de la page (une seule liste)
      var dp = await client.select('draft_pick', q), ids = {};
      dp.forEach(function (d) { if (d.selected_player_id != null) ids[d.selected_player_id] = 1; });
      var pl = Object.keys(ids).length ? await client.select('player', 'select=id,first_name,last_name,position_current,height_in,weight_lb,birth_date,handedness,country,player_type&id=in.(' + Object.keys(ids).join(',') + ')') : [];
      DATA.base.picks = LV.draftPicks({ draft_pick: dp, player: pl });
    }
    // ---- envoi interrompu par le réseau (campagne de tests du 2026-12-13) ----
    // ft_save_events_rated est atomique : une coupure pendant l'envoi laisse soit rien, soit tout l'envoi dans la base. Si la base a tout fait et que
    // seule la réponse s'est perdue, renvoyer les nouvelles lignes (sans identifiant) les créerait une seconde fois (aucune contrainte unique sur
    // roster_move, contract, position_change, trade, offer_sheet). À l'échec réseau, on note combien de lignes de la base ont déjà la signature
    // de chaque nouvelle ligne (unsure) ; au nouvel envoi, la base est relue : si chaque signature a gagné au moins ses lignes, l'envoi
    // précédent est fait et les nouvelles lignes ne repartent pas (les modifications par identifiant, elles, se renvoient sans risque).
    function nk(pid, pname) { return pid != null && pid !== '' ? 'id:' + pid : 'nm:' + String(pname || '').trim().toLowerCase(); }
    function newSigs(tab) {
      var out = [];
      if (tab === 'mv') entries.mv.forEach(function (r) { out.push(['mv', r.date, r.move, nk(r.pid, r.pname)].join('|')); });
      if (tab === 'ct') entries.ct.forEach(function (r) { out.push(['ct', r.date, r.event, nk(r.pid, r.pname)].join('|')); });
      if (tab === 'pc') entries.pc.forEach(function (r) { out.push(['pc', r.date, r.tp, nk(r.pid, r.pname)].join('|')); });
      if (tab === 'os') entries.os.forEach(function (r) { out.push(['os', r.date, r.event, nk(r.pid, r.pname)].join('|')); });
      if (tab === 'tr') entries.trf.forEach(function (f) { if (!f.editId) out.push(['tr', f.date, f.partner].join('|')); });
      return out;
    }
    function baseCount(sig) {
      var x = sig.split('|'), k = x[0], who = x[3] || '', hit = function (pid) { return who.indexOf('id:') === 0 ? String(pid) === who.slice(3) : String(nameOf(pid) || '').trim().toLowerCase() === who.slice(3); };
      var B = DATA.base || {};
      if (k === 'mv') return (B.mv || []).filter(function (r) { return r[1] === x[1] && r[3] === x[2] && hit(r[2]); }).length;
      if (k === 'ct') return (B.ct || []).filter(function (r) { return r[1] === x[1] && r[3] === x[2] && hit(r[2]); }).length;
      if (k === 'pc') return (B.pc || []).filter(function (r) { return r[0] === x[1] && r[4] === x[2] && hit(r[1]); }).length;
      if (k === 'os') return (B.os || []).filter(function (o) { return o.date === x[1] && o.event === x[2] && hit(o.pid); }).length;
      if (k === 'tr') return (B.tr || []).filter(function (o) { return o.date === x[1] && o.partner === x[2]; }).length;
      return 0;
    }
    // gardé à part des saisies (clé <saisies>_unsure) : ni compté, ni exporté, ni annulé par Ctrl+Z
    var UNSURE_KEY = STORE_KEY + '_unsure', unsure = null; try { unsure = JSON.parse((store && store.get(UNSURE_KEY)) || 'null'); } catch (e) { unsure = null; }
    function setUnsure(v) { unsure = v; try { store && store.set(UNSURE_KEY, v ? JSON.stringify(v) : ''); } catch (e) { /* stockage plein : sans effet sur l'envoi */ } }
    function markUnsure(tab) { var sig = {}; newSigs(tab).forEach(function (g) { if (!(g in sig)) sig[g] = baseCount(g); }); setUnsure({ tab: tab, sig: sig }); }
    // vrai : la base a déjà les nouvelles lignes de l'envoi interrompu (relue avant l'appel)
    function alreadySaved(tab) {
      var u = unsure, need = {}; if (!u || u.tab !== tab) return false;
      var sigs = newSigs(tab); if (!sigs.length) return false; sigs.forEach(function (g) { need[g] = (need[g] || 0) + 1; });
      return Object.keys(need).every(function (g) { return g in u.sig && baseCount(g) >= u.sig[g] + need[g]; });
    }
    function isNetErr(e) { return !!e && !e.status && !e.code && !HO.errText(e, t); }

    async function doPush(client) {
      sync.busy = true; state.npBirth = [];
      try {
        var tab = dtab(), fid = await client.ensureFranchise();
        if (fid == null) { say('bad', 'sb.no_franchise'); sync.busy = false; return false; }
        if (tab === 'tr') entries.tr = trModel().rows;
        if (!entries[tab].length && !(tab === 'mv' && entries.mvx.length) && !(tab === 'ct' && entries.ctx.length) && !(tab === 'os' && entries.osx.length)) { say('warn', 'sb.nothing'); sync.busy = false; return false; }
        var bl = blockedBy(tab); if (bl) { say('bad', bl); sync.busy = false; return false; }
        var touched = {}; entries[tab].forEach(function (r) { if (V.isDate(r.date)) touched[seasonOfD(r.date)] = 1; }); touched[state.season] = 1;
        if (tab === 'os') entries.osx.forEach(function (ed) { var o = (DATA.base.os || []).filter(function (x) { return x.id === ed.id; })[0]; if (o) touched[seasonOfD(o.date)] = 1; });
        var nb = npNoBirth(tab), n;
        if (unsure && unsure.tab === tab) {   // envoi précédent coupé par le réseau : base relue avant de renvoyer
          var ss = Object.keys(touched).map(Number); for (var ui = 0; ui < ss.length; ui++) await pullTab(client, tab, ss[ui]);
          if (alreadySaved(tab)) { n = newSigs(tab).length; entries[tab] = []; if (tab === 'tr') entries.trf = entries.trf.filter(function (f) { return f.editId; }); }
        }
        var rest = tab === 'tr' ? entries.trf.length : entries[tab].length + (tab === 'mv' ? entries.mvx.length : tab === 'ct' ? entries.ctx.length : tab === 'os' ? entries.osx.length : 0);
        if (tab === 'tr') entries.tr = trModel().rows;
        n = (n || 0) + (rest ? await pushTab(client, fid, tab) : 0); if (unsure) setUnsure(null); entries[tab] = []; if (tab === 'mv') entries.mvx = []; if (tab === 'ct') entries.ctx = []; if (tab === 'os') entries.osx = []; if (tab === 'tr') entries.trf = []; persist();
        var seasonsList = Object.keys(touched).map(Number); for (var si = 0; si < seasonsList.length; si++) await pullTab(client, tab, seasonsList[si]);
        if (tab === 'tr' && DATA.draft) await pullPicks(client);   // un échange peut céder ou recevoir un choix : sélections relues (avertissements d'un choix à jour)
        if (tab === 'mv' || tab === 'os' || tab === 'tr') for (var sj = 0; sj < seasonsList.length; sj++) await pullTab(client, 'ct', seasonsList[sj]);   // contrats créés avec l'arrivée (migration 150)
        say('ok', 'sb.pushed', [n]); state.npBirth = nb; sync.busy = false; return true;
      } catch (e) { if (isNetErr(e)) markUnsure(dtab()); var hm = HO.errText(e, t) || codedError(e); if (hm) { sync.level = 'bad'; sync.msg = hm; } else say('bad', 'sb.failed', [e.message]); sync.busy = false; return false; }
    }

    // ---- exports ----
    // nom du fichier dans la langue de l'écran (2026-12-14) : équipe, page, onglet
    function csvName() { return FTP.fileName([DATA.franchise.code, t('nav.g.roster'), t('nav.t.roster.' + ({ inj: 'injuries', mv: 'moves', tr: 'trades', ct: 'contracts', os: 'offers', pc: 'positions', pl: 'players' })[state.tab], true)], 'csv'); }
    function q(v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    function csvRows(fid) {   // fid : franchise active (franchise_id des lignes) ; inconnue : vide, jamais 1 en dur (2026-12-08)
      if (fid == null) fid = '';
      if (state.tab === 'tr') entries.tr = trModel().rows;
      var tab = dtab(), rows = entries[tab], out = [], head;
      if (tab === 'pl') { head = ['franchise_id'].concat(PL_COLS.map(function (c) { return c[1]; })).join(','); plRows().forEach(function (r, i) { out.push([fid].concat(PL_COLS.map(function (c) { return plCell(r, c[1], i + 1); })).map(q).join(',')); }); }   // franchise_id : 2026-12-14
      if (tab === 'mv') { head = 'franchise_id,id,season,moved_on,player_id,move,injury_return_on,games_missed,waiver_claimed'; mvAll().forEach(function (it) { if (it.kind === 'new' || it.edited) { var r = it.r, g = gamesOfRow(r); out.push([fid, it.kind === 'base' ? it.id : '', V.isDate(r.date) ? seasonOfD(r.date) : '', r.date, r.pid, r.move, r.move === 'injury' ? r.ret : '', g == null ? '' : g, r.move === 'send_down' ? (r.claimed === 'yes' ? 1 : r.claimed === 'no' ? 0 : '') : ''].map(q).join(',')); } }); }
      if (tab === 'ct') { head = 'franchise_id,id,player_id,signed_on,event_type,contract_type,first_season,years,aav,end_on,clause_y1,clause_y2,clause_y3,clause_y4,clause_y5,clause_y6,clause_y7,clause_y8,chl_contract'; ctItems().forEach(function (it) { if (it.kind === 'new' || it.edited) { var r = it.r, terms = V.NO_TERMS.indexOf(r.event) < 0; out.push([fid, it.kind === 'base' ? it.id : '', r.pid, r.date, r.event, terms ? r.ctype : '', terms ? r.first : '', terms ? r.years : '', terms ? r.aav : '', terms ? V.contractDerived(r, ctSaved(r)).end : ''].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (k) { return terms ? r['cl' + k] : ''; })).concat([+r.chl && V.CHL_TYPES.indexOf(r.event) >= 0 && r.ctype === 'two_way' ? 'true' : 'false']).map(q).join(',')); } }); }
      if (tab === 'os') { head = 'franchise_id,signed_on,player_id,event_type,partner_team_code,compensation,p1_team,p1_year,p1_round,p2_team,p2_year,p2_round,p3_team,p3_year,p3_round,p4_team,p4_year,p4_round'; rows.forEach(function (r) { out.push([fid, r.date, r.pid, r.event, r.partner || '', r.comp === 'yes' ? 1 : 0].concat([1, 2, 3, 4].reduce(function (a, k) { return a.concat([r['p' + k + 't'], r['p' + k + 'y'], r['p' + k + 'r']]); }, [])).map(q).join(',')); }); }
      if (tab === 'tr') { head = 'franchise_id,traded_on,partner_team_code,group,direction,asset_type,player_id,pick_year,pick_round,pick_original_team_code,retained_salary,retained_years'; rows.forEach(function (r) { out.push([fid, r.date, r.partner, r.grp, r.dir, r.type, r.type === 'player' ? r.pid : '', r.type === 'pick' ? r.year : '', r.type === 'pick' ? r.round : '', r.type === 'pick' ? r.orig : '', r.ret, r.ryears].map(q).join(',')); }); }
      if (tab === 'pc') { head = 'franchise_id,player_id,changed_on,from_primary,from_secondary,to_primary,to_secondary'; rows.forEach(function (r, ix) { var f_ = fromOf(r.pid, r.date, ix); out.push([fid, r.pid, r.date, f_[0], f_[1], r.tp, r.ts].map(q).join(',')); }); }
      return [head].concat(out).join('\r\n') + '\r\n';
    }

    // ---- phase 4b : l'onglet Nouveau joueur est retiré (décision du 2026-11-18). Ses saisies en attente deviennent des nouveaux joueurs
    // de Contrats (agent libre), de Mouvements (réclamation au ballottage) ou d'une carte d'échange ; sinon une ligne d'agent libre à compléter.
    // Les données de la fiche (numéro, taille, poids, tir, type, pays, repêchage) suivent avec new_player (migration 77).
    var npConv = 0;
    function convertNp() {
      var list = entries.np || []; if (!list.length) return 0;
      list.forEach(function (r, i) {
        var pid = -(i + 1), name = ((r.first || '') + ' ' + (r.last || '')).trim(), cands = npCands(r), st = HO.status(cands, r.homo);
        var refs = function (fn) { ['ct', 'mv', 'pc', 'os'].forEach(function (k) { (entries[k] || []).forEach(function (x) { if (x.pid === pid) fn(x); }); }); (entries.trf || []).forEach(function (tr) { ['out', 'in'].forEach(function (sd) { tr[sd].forEach(function (x) { if (x.pid === pid) fn(x); }); }); }); };
        if (st === 'yes') { refs(function (x) { x.pid = r.homo.yes; x.pname = nameOf(r.homo.yes) || name; }); return; }   // « Oui, c'est lui » : le joueur existant
        // fiche d'arrivée (2026-12-09) : clés à plat (taille en pouces, poids en livres, latéralité L|R, équipe de repêchage en code)
        var sv = function (x) { return x === '' || x == null ? '' : String(x); }, np = { first: r.first || '', last: r.last || '', pos: r.pos || '', birth: r.birth || '', num: sv(r.num), height: r.height === '' || r.height == null ? '' : Math.round(r.height), weight: r.weight === '' || r.weight == null ? '' : Math.round(r.weight),
          hand: FP.handFromDb(r.hand) || r.hand || '', ptype: r.ptype || '', country: r.country || '', dy: sv(r.dyear), dr: sv(r.dround), dp: sv(r.dpick), dteam: r.dteam ? (TEAMS[r.dteam] || {}).code || r.dteam : '' };
        var tgt = (entries.ct || []).filter(function (x) { return x.pid === pid && x.event === 'free_agent'; })[0] || (entries.mv || []).filter(function (x) { return x.pid === pid && x.move === 'waiver_claim'; })[0], slot = null;
        if (!tgt) (entries.trf || []).forEach(function (tr) { tr.in.forEach(function (x) { if (!slot && x.pid === pid) slot = x; }); });
        var link = function (x) { x.pid = null; x.pname = name; x.np = Object.assign({}, np); x.touched = true; if (cands.length) { x.hc = cands.map(function (c) { return c.id; }); if (r.homo) x.homo = r.homo; } };
        if (slot) link(slot);
        else { if (!tgt) { tgt = { date: r.date || DATA.franchise.date, event: 'free_agent' }; entries.ct.push(tgt); } link(tgt); }
        refs(function (x) { if (x !== tgt && x !== slot) { x.pid = null; x.pname = name; } });   // autres lignes : le nom reste, le joueur se choisit après l'envoi
      });
      entries.np = []; persist(); return list.length;
    }
    npConv = convertNp();

    return { hpPayload: hpPayload, hpOf: hpOf, npmOpen: npmOpen, npmLater: npmLater, npmSubmit: npmSubmit, npmCur: npmCur, npmCtPayload: npmCtPayload, oaRestore: oaRestore, oaRef: oaRef, plCtx: plCtx, vcKind: vk, season: function () { return state.season; }, setSeason: function (y) { state.season = y; }, homoAnswer: homoAnswer, npCands: npCands, plTotal: function () { return (DATA.roster || []).length; }, plRows: plRows, plBodyHTML: plBodyHTML, trModel: trModel, pickCtx: pickCtx, openTrade: openTrade, editTrade: editTrade, saveTrade: saveTrade, plOpen: plOpen, plClose: plClose, plSet: plSet, plSave: plSave, plMissing: plMissing, plValidate: plValidate, plPayload: plPayload, plDraft: plDraft, plFirstMissing: plFirstMissing, PLE: PLE, ctItems: ctItems, ctAlerts: ctAlerts, osShown: osShown, osModel: osModel, osPend: osPend, osDepthHref: osDepthHref, osSendThenView: osSendThenView, osSeason: function () { return DATA.franchise.current; }, osExtend: osExtend, osAddFa: osAddFa, osGoto: osGoto, osFold: osFold, osOpen: osOpen, osAlerts: osAlerts, mvItems: mvItems, mvAll: mvAll, newPlayerPayload: newPlayerPayload, npNoBirth: npNoBirth, npComplete: npComplete, btRows: btRows, btCount: btCount, btSet: btSet, btCheck: btCheck, btSave: btSave, BT: function () { return state.bt; }, mvAlerts: mvAlerts, sync: sync, doLogin: doLogin, doLogout: doLogout, doPull: doPull, doPush: doPush, state: state, entries: function () { return entries; }, view: view, t: t, setCell: setCell, removeRow: removeRow, reset: reset, applyPaste: applyPaste, rowAlerts: rowAlerts, derived: derived,
             snapshot: snapshot, restore: restore, refusal: refusal, pasteCols: pasteCols, storageOk: function () { return !storeErr; }, alertCount: function () { return lastAlerts; }, nameOf: nameOf,
             csvRows: csvRows, csvName: csvName, openOffer: openOffer, offerBase: offerBase, countEntries: countEntries, alertsText: alertsText, pidFromName: pidFromName, SCHEMA: SCHEMA };
  }

  var api = { makeEventsApp: makeEventsApp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTEV = api;

  if (typeof document !== 'undefined') {
    var DATA = JSON.parse(document.getElementById('data').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); }, remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    var rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeEventsApp(d, st || ls); }, assemble: FTLIVE.assembleEvents });
    function activeFid() { var c = host && host.client; return c && c.franchiseId ? c.franchiseId() : null; }
    var app = new Proxy({}, { get: function (_, k) { var a = host.app(); return a ? a[k] : undefined; } });
    if (window.FTHELP) FTHELP.bind(rootEl);   // aide en contexte : ouvrir/fermer sans redessiner la page
    (function scrollToLinked(n) { var a = host.app(), el = a && a.state.focus_tr ? document.getElementById('tr-' + a.state.focus_tr) : a && a.state.focus_os ? document.getElementById('os-' + a.state.focus_os) : null; if (el) { el.scrollIntoView({ block: 'center' }); return; } if (n < 40 && /[?&](tr|os)=\d/.test(location.search)) setTimeout(function () { scrollToLinked(n + 1); }, 250); })(0);   // lien ?tr= (les données peuvent arriver après la connexion)
    function draw(focus) { host.draw(focus ? '.cell[data-r="' + focus[0] + '"][data-c="' + focus[1] + '"]' : null); }
    rootEl.addEventListener('input', function (e) {
      var el = e.target; if (el.dataset && el.dataset.pl) { app.state['pl' + el.dataset.pl] = el.value; var bd = document.getElementById('pl-body'), ct = document.getElementById('pl-count'); if (bd) bd.innerHTML = app.plBodyHTML(); if (ct) ct.textContent = app.plRows().length + ' / ' + app.plTotal(); }
    });
    rootEl.addEventListener('change', function (e) {
      if (e.target.closest && e.target.closest('.ple')) { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') { plCommit(e.target); host.draw(plSel(e.target)); } return; }   // panneau de la liste des joueurs
      if (e.target.dataset && e.target.dataset.pl) { app.state['pl' + e.target.dataset.pl] = e.target.value; draw(); return; }
      if (e.target.id === 'sn') { app.state.season = +e.target.value; draw(); }   // cases de la grille : moteur commun (connect/grid_input.js)
    });
    // ---- Liste des joueurs modifiable : panneau sous la ligne ----
    function plSel(el) { if (!el || !el.dataset) return null; if (el.dataset.f) return '.ple [data-pid="' + el.dataset.pid + '"][data-f="' + el.dataset.f + '"]'; if (el.dataset.act && el.dataset.pid) return 'button[data-act="' + el.dataset.act + '"][data-pid="' + el.dataset.pid + '"]'; if (el.dataset.pl) return '[data-pl="' + el.dataset.pl + '"]'; return null; }
    function plCommit(el) { if (!el || !el.dataset || !el.dataset.f) return false; return app.plSet(+el.dataset.pid, el.dataset.f, el.type === 'checkbox' ? el.checked : el.value); }
    function plSaveNow() { var pid = app.PLE.open; if (pid == null) return; var p = app.plSave(host.client); host.draw('button[data-act="pl-save"][data-pid="' + pid + '"]'); p.then(function (ok) { if (ok) { host.draw('button[data-act="pl-edit"][data-pid="' + pid + '"]'); host.afterPush(); } else host.draw('button[data-act="pl-save"][data-pid="' + pid + '"]'); }); }
    rootEl.addEventListener('focusout', function (e) {
      var el = e.target; if (!el.closest || !el.closest('.ple') || !el.dataset.f || el.type === 'checkbox' || el.tagName === 'SELECT') return;
      var d0 = JSON.stringify(app.PLE.d); plCommit(el); if (JSON.stringify(app.PLE.d) === d0) return;
      setTimeout(function () { host.draw(plSel(document.activeElement)); }, 0);   // après Tab : redessiner APRÈS le déplacement du focus
    });
    function saveCard(ti) { var p = app.saveTrade(host.client, ti); draw(); p.then(function (ok) { draw(); if (ok) { host.afterPush(); var st = document.querySelector('.sb p.ok'); if (st) st.setAttribute('role', 'status'); } else { var b = rootEl.querySelector('button.tsave[data-ti="' + ti + '"]'); if (b) b.focus(); } }); }
    // clavier, collage, focus, Ctrl+Z et avertissement avant de quitter : moteur commun (connect/grid_input.js)
    function cardSlot(c) { var p = String(c || '').split(':'); return p.length === 3 ? p : null; }
    // ---- fiche d'arrivée (maquette nouveau_joueur, variante A, 2026-12-09) : Entrée valide le champ et passe au suivant de la fiche ; après le dernier,
    // à la ligne suivante de la grille (échange : élément reçu suivant). Tab suit l'ordre du document (moteur). ↑/↓ ne quittent pas la fiche.
    function npKey(e, el) {
      var npf = el.closest && el.closest('.npf'); if (!npf || !el.dataset || el.dataset.c === undefined || el.tagName === 'SELECT') return false;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') return !e.altKey;   // Alt+↓ : la case à liste s'ouvre (moteur)
      if (e.key !== 'Enter' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
      e.preventDefault(); var r = +el.dataset.r, c = el.dataset.c, id = npf.dataset.np, res = gi.commit(el);
      if (res && res.ok === false) { draw([r, c]); return true; }   // refus : on reste sur le champ (bulle du moteur)
      draw(null);
      var card = rootEl.querySelector('.npf[data-np="' + id + '"]'), cells = card ? [].slice.call(card.querySelectorAll('.cell[data-c]')) : [], i = cells.map(function (x) { return x.dataset.c; }).indexOf(c), nx = i >= 0 ? cells[i + 1] : null;
      if (!nx && rootEl.querySelector('dialog#npm')) nx = rootEl.querySelector('dialog#npm button[data-act="npm-submit"]');   // fenêtre : après la dernière case, Soumettre
      if (!nx) { var p = c.split(':'); nx = p.length === 3 ? rootEl.querySelector('.cell[data-r="' + r + '"][data-c="in:' + (+p[1] + 1) + ':type"]') : rootEl.querySelector('tr[data-row="' + (r + 1) + '"] .cell[data-c]'); }
      if (nx) { nx.focus(); if (nx.select) nx.select(); }
      return true;
    }
    // « OA début » (maquette oa_arrivee) : Échap sur une case changée à la main remet la cote de l'onglet Cotes (Ctrl+Z annule) ;
    // sinon, un texte tapé et pas encore validé revient à la valeur affichée
    function oaKey(e, el) {
      if (e.key !== 'Escape' || !el.dataset || !/(^|:)oa$/.test(el.dataset.c || '') || !el.closest || !el.closest('td.ci.oa')) return false;
      var r = +el.dataset.r, c = el.dataset.c, done = false;
      if (el.closest('td.ci.oa.mine')) gi.edit(function () { done = app.oaRestore(r, c); });
      if (done) { e.preventDefault(); e.stopPropagation(); draw([r, c]); return true; }
      if (el.value !== el.defaultValue) { e.preventDefault(); e.stopPropagation(); el.value = el.defaultValue; return true; }
      return false;
    }
    // collage d'un nom complet sur une seule ligne dans Prénom : prénom au premier espace, le reste en Nom
    rootEl.addEventListener('paste', function (e) {
      var el = e.target; if (!el.dataset || !/(^|:)np_first$/.test(el.dataset.c || '') || !el.closest('.npf')) return;
      var tx = String((e.clipboardData || window.clipboardData).getData('text') || '').trim(), i = tx.search(/\s/); if (/[\t\r\n]/.test(tx) || i < 0) return;
      e.preventDefault(); var r = +el.dataset.r, pre = el.dataset.c.replace(/np_first$/, '');
      gi.edit(function () { app.setCell(r, pre + 'np_first', tx.slice(0, i)); app.setCell(r, pre + 'np_last', tx.slice(i).trim()); });
      draw([r, pre + 'np_last']);
    });
    // ---- encadré « Dates de naissance à compléter » : Entrée passe au joueur suivant, Ctrl+Entrée enregistre ; sortie d'une case = valeur gardée ----
    function btSel(pid) { return 'input[data-bt="' + pid + '"]'; }
    function btSaveNow() {
      var a0 = document.activeElement; if (a0 && a0.dataset && a0.dataset.bt) app.btSet(+a0.dataset.bt, a0.value);
      var p = app.btSave(host.client); host.draw('button[data-act="bt-save"]');
      p.then(function (ok) { var B = app.BT(); host.draw(ok ? (rootEl.querySelector('input[data-bt]') ? 'input[data-bt]' : 'button[data-act="bt-save"]') : B.bad != null ? btSel(B.bad) : 'button[data-act="bt-save"]'); if (ok) host.afterPush(); });
    }
    function btKey(e, el) {
      if (e.key !== 'Enter' || e.altKey || e.shiftKey) return false;
      e.preventDefault(); app.btSet(+el.dataset.bt, el.value); el.defaultValue = el.value;
      if (e.ctrlKey || e.metaKey) { btSaveNow(); return true; }
      var all = [].map.call(rootEl.querySelectorAll('input[data-bt]'), function (x) { return x.dataset.bt; }), nx = all[all.indexOf(el.dataset.bt) + 1];
      host.draw(nx ? btSel(nx) : 'button[data-act="bt-save"]'); return true;
    }
    rootEl.addEventListener('focusout', function (e) {
      var el = e.target; if (!el.dataset || !el.dataset.bt || el.value === el.defaultValue) return;
      app.btSet(+el.dataset.bt, el.value); el.defaultValue = el.value;
      setTimeout(function () { var a = document.activeElement; host.draw(a && a.dataset && a.dataset.bt ? btSel(a.dataset.bt) : a && a.dataset && a.dataset.act ? 'button[data-act="' + a.dataset.act + '"]' : null); }, 0);
    });
    // ---- fenêtre de la fiche d'arrivée (maquette fiche_arrivee_modale) : <dialog> dessiné avec la page, ouvert par showModal() après chaque
    // dessin (le reste de la page devient inerte, le navigateur garde le focus dedans). Focus : la case visée, sinon celle qui l'avait, sinon
    // la première utile (« Même joueur ? », Prénom, OA début). Fermée : le focus revient au bouton « Fiche » de la ligne.
    function npmFocusIn(d) {
      return d.querySelector('.homo:not(.done)') || d.querySelector('.cell[data-c$="np_first"]') || d.querySelector('.cell[data-c$="oa"]') || d.querySelector('.cell, button');
    }
    function npmShow(sel, prior) {
      var d = rootEl.querySelector('dialog#npm'); if (!d) return;
      if (!d.open) { try { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } catch (e) { d.setAttribute('open', ''); } }
      var pick = function (s) { var el = s ? rootEl.querySelector(s) : null; return el && d.contains(el) ? el : null; };
      var el = pick(sel) || pick(prior) || npmFocusIn(d);
      if (el && document.activeElement !== el) { if (el.classList.contains('homo') && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus(); if (sel && el.select && el === pick(sel)) el.select(); }
    }
    function npmPrior() {
      var a = document.activeElement; if (!a || !a.closest || !a.closest('dialog#npm')) return null;
      if (a.dataset && a.dataset.c !== undefined && a.dataset.r !== undefined) return '.cell[data-r="' + a.dataset.r + '"][data-c="' + a.dataset.c + '"]';
      return a.id ? '#' + a.id : a.dataset && a.dataset.act ? 'dialog#npm button[data-act="' + a.dataset.act + '"]' : null;
    }
    var draw0 = host.draw;
    host.draw = function (sel, quiet) { var prior = npmPrior(); draw0.call(host, sel, quiet); npmShow(sel, prior); };
    if (window.MutationObserver) new MutationObserver(function () { var d = rootEl.querySelector('dialog#npm'); if (d && !d.open) npmShow(null, null); }).observe(rootEl, { childList: true });   // dessins de la coquille (données reçues…)
    function npmBack(ref) { return ref ? 'button.npm-open[data-ref="' + ref + '"]' : null; }
    function npmLaterNow() { var ref = gi.edit(function () { return app.npmLater(); }); host.draw(npmBack(ref)); }
    function npmSubmitNow() {
      var a0 = document.activeElement; if (a0 && a0.closest && a0.closest('dialog#npm') && a0.classList.contains('cell')) gi.commit(a0);
      var res = gi.edit(function () { return app.npmSubmit(); });
      if (res && res.err) host.draw(res.err);
      else if (res && res.next) host.draw(null);
      else host.draw(npmBack(res && res.done));
    }
    rootEl.addEventListener('cancel', function (e) { if (e.target && e.target.id === 'npm') { e.preventDefault(); npmLaterNow(); } }, true);   // Échap hors d'une case
    function npmKey(e, el) {
      if (!el.closest || !el.closest('dialog#npm')) return false;
      if (e.key === 'Escape') {
        if (el.getAttribute && el.getAttribute('aria-expanded') === 'true') return false;   // liste ouverte : Échap la ferme d'abord (moteur)
        e.preventDefault(); e.stopPropagation(); if (el.classList.contains('cell') && el.type !== 'checkbox' && el.value !== el.defaultValue) gi.commit(el); npmLaterNow(); return true;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); npmSubmitNow(); return true; }
      return false;
    }
    var gi = FTGI.attach({ rootEl: rootEl, host: host, adapter: {
      write: function (r, c, raw) { return app.setCell(r, c, raw) || app.refusal(c, raw); },
      plCtx: function (el) { return el.dataset && el.dataset.r !== undefined ? app.plCtx(+el.dataset.r, el.dataset.c) : null; },   // case « Joueur » : liste #ft-pl
      // case à liste du panneau Joueurs (Nationalité, équipe de repêchage ; variante B, 2026-12-09) : Entrée passe au champ suivant (comme les autres
      // champs du panneau), Tab avance, clic garde le focus ; plusieurs choix possibles : rien n'est écrit, le moteur rouvre la liste (stay)
      plCommit: function (el, how) {
        var ple = el.closest && el.closest('.ple'); if (!ple || !el.dataset.f) return null;
        var k = FTVC.get(el.dataset.vd), res = k && el.value.trim() ? FTVC.resolve(el.value, k, el.dataset.v) : { ok: true }; if (!res.ok && res.stay) return res;
        plCommit(el); el.defaultValue = el.value;
        if (how === 'enter') { var all = [].slice.call(ple.querySelectorAll('input[data-f],select[data-f],button.tsave')), nx = all[all.indexOf(el) + 1]; host.draw(plSel(nx) || 'button[data-act="pl-save"][data-pid="' + app.PLE.open + '"]'); }
        else if (how === 'click') host.draw(plSel(el));
        else if (how === 'tab') setTimeout(function () { host.draw(plSel(document.activeElement)); }, 0);   // après Tab : redessiner APRÈS le déplacement du focus
        return { ok: true };
      },
      redrawEach: true,
      grow: true,   // la dernière ligne de chaque grille est toujours vide : descendre depuis elle vise la ligne qui sera créée
      cols: function () { return app.pasteCols(); },
      na: function (r, c) { if (/(^|:)np_/.test(c)) return !rootEl.querySelector(FTGI.cellSel(r, c));   // fiche d'arrivée : champ absent = hachuré (sans objet)
        var tr = rootEl.querySelector('tr[data-row="' + r + '"]'); return !!tr && !tr.querySelector(FTGI.cellSel(r, c)) && !(c === 'pid' && tr.querySelector(FTGI.cellSel(r, 'pname'))); },   // case hachurée ou calculée de la ligne (nouvelle ligne : la case Joueur est pname)
      // carte d'échange : chaque ligne du bloc va à l'élément suivant du même côté, les colonnes suivent l'ordre de la ligne de l'élément
      targets: function (el, m) {
        // fiche d'arrivée : la première ligne collée remplit les champs dans l'ordre de l'Effectif de départ (V.NP_ORDER), à partir du champ visé
        var npm = el.closest && el.closest('.npf') ? /^(.*?)np_(\w+)$/.exec(el.dataset.c || '') : null;
        if (npm && V.NP_ORDER.indexOf(npm[2]) >= 0) { var j0n = V.NP_ORDER.indexOf(npm[2]); return (m[0] || []).map(function (v, j) { var f = V.NP_ORDER[j0n + j]; return f ? { r: +el.dataset.r, c: npm[1] + 'np_' + f, v: v } : null; }).filter(Boolean); }
        if (el.dataset && el.dataset.c === 'xpartner') return [{ r: +el.dataset.r, c: 'xpartner', v: m[0][0] }];   // équipe d'une offre enregistrée : une seule case
        if (!el.closest || !el.closest('.tcard')) return null;
        var r = +el.dataset.r, p = cardSlot(el.dataset.c); if (!p) return [{ r: r, c: el.dataset.c, v: m[0][0] }];
        var tr = el.closest('tr'), fields = tr ? [].map.call(tr.querySelectorAll('.cell[data-c^="' + p[0] + ':"]'), function (x) { return (cardSlot(x.dataset.c) || [])[2]; }) : [p[2]], j0 = fields.indexOf(p[2]), out = [];
        m.forEach(function (line, i) { var sl = +p[1] + i; if (sl >= TR_SLOTS) return; line.forEach(function (v, j) { var f = fields[j0 + j]; if (f) out.push({ r: r, c: p[0] + ':' + sl + ':' + f, v: v }); }); });
        return out;
      },
      snapshot: function () { return app.snapshot(); }, restore: function (sv) { app.restore(sv); },
      pending: function () { return app.countEntries(); },
      t: function (k, sh) { return app.t(k, sh); },
      alerts: function () { return app.alertCount(); },
      storageOk: function () { return app.storageOk(); },
      ctx: function () { return app.state.tab + '|' + app.state.season; },
      onKey: function (e, el) {
        if (el.dataset && el.dataset.bt) return btKey(e, el);   // encadré « Dates de naissance à compléter »
        if (npmKey(e, el)) return true;                           // fenêtre de la fiche d'arrivée : Échap, Ctrl+Entrée
        if (npKey(e, el)) return true;                            // fiche d'arrivée d'un nouveau joueur
        if (oaKey(e, el)) return true;                            // « OA début » : Échap remet la cote de l'onglet Cotes
        var ple = el.closest && el.closest('.ple');
        if (ple) {   // panneau : Ctrl+Entrée enregistre, Échap annule, Entrée passe au champ suivant
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); plCommit(el); plSaveNow(); return true; }
          if (e.key === 'Escape') { e.preventDefault(); var pid0 = app.PLE.open; app.plClose(); host.draw('button[data-act="pl-edit"][data-pid="' + pid0 + '"]'); return true; }
          if (e.key === 'Enter' && el.tagName === 'INPUT' && el.dataset.f) { e.preventDefault(); var all = [].slice.call(ple.querySelectorAll('input[data-f],select[data-f],button.tsave')), nx = all[all.indexOf(el) + 1]; plCommit(el); host.draw(plSel(nx) || 'button[data-act="pl-save"][data-pid="' + app.PLE.open + '"]'); }
          return true;
        }
        var card = app.state.tab === 'tr' && el.closest ? el.closest('.tcard') : null;
        if (!card || !el.dataset || el.dataset.c === undefined) return false;
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gi.commit(el); saveCard(+card.dataset.ti); return true; }   // Ctrl+Entrée : enregistre la carte
        if (!el.classList.contains('cell') || el.tagName === 'SELECT' || e.altKey || e.ctrlKey || e.metaKey) return false;
        if (el.classList.contains('pcombo') && el.getAttribute('role') !== 'combobox' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return false;
        var move = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!move) return false;
        // carte d'échange : Entrée descend d'un élément, même côté et même colonne (sinon sur le type de l'élément)
        e.preventDefault(); var r = +el.dataset.r, cp = String(el.dataset.c).split(':'); gi.commit(el);
        var nc = cp.length === 3 ? cp[0] + ':' + Math.max(0, Math.min(TR_SLOTS - 1, +cp[1] + move)) + ':' + cp[2] : (move > 0 ? 'out:0:type' : el.dataset.c);
        if (cp.length === 3 && /^np_/.test(cp[2])) nc = el.dataset.c;   // sous-ligne « nouveau joueur » : on reste sur le champ
        draw([r, nc]); var tgt = rootEl.querySelector('.cell[data-r="' + r + '"][data-c="' + nc + '"]');
        if (!tgt && cp.length === 3) { var tc = rootEl.querySelector('.cell[data-r="' + r + '"][data-c="' + nc.split(':').slice(0, 2).join(':') + ':type"]'); if (tc) tc.focus(); }
        return true;
      }
    } });
    // « Enregistrer puis voir » (avis des contrats en attente) : comme « Enregistrer les modifications » (connect/live_mount.js, data-sb=push),
    // puis la Hiérarchie dans le même onglet si l'envoi a réussi ; sinon le focus revient au bouton (message de l'envoi affiché)
    function osSendNow() {
      var a = host.app(); if (!a || a.sync.busy) return; a.sync.busy = true; host.draw('button[data-os-depth="send"]');
      a.osSendThenView(host.client, host.afterPush, function () { var x = host.app(); return x ? x.osSeason() : null; }).then(function (href) {
        var c = host.client; if (c && c.expired && c.expired()) { a.sync.msg = a.t('sb.session_expired'); a.sync.level = 'bad'; }
        if (href) { var SH = window.FTSHELL; if (SH && SH.state) SH.state().leaving = true; location.href = href; return; }
        host.draw('button[data-os-depth="send"]');
      });
    }
    // avis des contrats en attente : la page refait son HTML à chaque dessin ; l'avis n'est annoncé (zone commune #ft-live) que si son nombre change
    var osPendLast = null;
    if (window.MutationObserver) new MutationObserver(function () {
      var p = rootEl.querySelector('#osn-pend'), n = p ? +p.getAttribute('data-pend') : 0; if (n === osPendLast) return;
      var was = osPendLast; osPendLast = n; if (was === null || !p) return;
      var lv = document.getElementById('ft-live'); if (!lv) return; lv.textContent = ''; var tx = (p.querySelector('span') || p).textContent; setTimeout(function () { lv.textContent = tx; }, 60);
    }).observe(rootEl, { childList: true });
    // retour depuis la Hiérarchie (#contracts/os[/<joueur>]) : une fois le panneau dessiné (les données peuvent arriver après la connexion),
    // focus sur la ligne du joueur (son bouton) ou sur le titre du panneau
    (function osArrival(n) {
      var a = host.app(), ar = a && a.state.osArrive, again = function () { if (n < 40) setTimeout(function () { osArrival(n + 1); }, 250); };
      if (!ar) { if (!a) again(); return; }
      var el = (ar.pid != null ? rootEl.querySelector('.osn li[data-pid="' + ar.pid + '"] button') : null) || rootEl.querySelector('button[data-os-fold]');
      if (!el) { again(); return; }
      a.state.osArrive = null; if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); el.focus();
    })(0);
    function osFocus(r, cols) {
      host.draw(null); if (r == null || r < 0) return;
      var el = null; cols.some(function (c) { el = rootEl.querySelector('.cell[data-r="' + r + '"][data-c="' + c + '"]'); return !!el; });
      el = el || rootEl.querySelector('tr[data-row="' + r + '"] .cell'); if (!el) return;
      if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); el.focus(); if (el.select) el.select();
    }
    HO.bindKeys(rootEl);
    // Espace sur un lien de bulle (a.tip-go) : le lien s'ouvre comme avec Entrée, la page ne défile pas (même schéma que connect/ft_shell.js)
    rootEl.addEventListener('keydown', function (e) {
      if (e.key !== ' ' || e.altKey || e.ctrlKey || e.metaKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a.tip-go') : null; if (!a) return;
      e.preventDefault(); a.click();
    });
    rootEl.addEventListener('click', function (e) {
      // bulle d'un choix « échangé » : ouvre l'échange qui l'a cédé (saison, « Déjà saisi » déplié, carte repérée), focus sur son bouton « Modifier »
      var go = e.target.closest('a.tip-go[data-act="trade-go"]');
      if (go) { e.preventDefault(); var gid = +go.dataset.id; if (app.openTrade(gid)) { draw(); var card = rootEl.querySelector('#tr-' + gid), det = card && card.closest('details'); if (det) det.open = true;
        if (card) { var ed = card.querySelector('button[data-act="edit-trade"]:not([disabled])') || card; if (card.scrollIntoView) card.scrollIntoView({ block: 'center' }); ed.focus(); } } return; }
      // bulle d'un choix cédé en compensation d'une offre hostile : onglet Offres hostiles, saison de l'offre, ligne repérée, focus sur sa case Équipe
      var gos = e.target.closest('a.tip-go[data-act="offer-go"]');
      if (gos) { e.preventDefault(); var oid = +gos.dataset.id; if (app.openOffer(oid)) { draw(); var orow = rootEl.querySelector('#os-' + oid), odet = orow && orow.closest('details'); if (odet) odet.open = true;
        if (orow) { var oc = orow.querySelector('.cell') || orow; if (orow.scrollIntoView) orow.scrollIntoView({ block: 'center' }); oc.focus(); } } return; }
      var nb = e.target.closest('[data-act^="npm-"]');
      if (nb) {
        var na = nb.dataset.act;
        if (na === 'npm-open') { if (app.npmOpen(nb.dataset.ref)) host.draw(null); return; }
        if (na === 'npm-later') { npmLaterNow(); return; }
        if (na === 'npm-submit') { npmSubmitNow(); return; }
        if (na === 'npm-jump') { var jt = rootEl.querySelector(nb.dataset.sel); if (jt) { if (jt.classList.contains('homo')) jt.setAttribute('tabindex', '-1'); jt.focus(); if (jt.scrollIntoView) jt.scrollIntoView({ block: 'nearest' }); } return; }
      }
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lang) app.state.lang = b.dataset.lang; else if (b.dataset.tab) app.state.tab = b.dataset.tab; else if (b.dataset.rm) { gi.edit(function () { app.removeRow(+b.dataset.rm); }); }
      else if (b.dataset.act === 'edit-trade') { if (app.editTrade(+b.dataset.id)) { draw(); setTimeout(function () { var cs = rootEl.querySelectorAll('.tcard.editing'); if (cs.length && cs[cs.length - 1].scrollIntoView) cs[cs.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); } return; }
      else if (b.dataset.pl === 'birth') { app.state.plbirth = !app.state.plbirth; host.draw('[data-pl="birth"]'); return; }
      else if (b.dataset.act === 'np-complete') { app.npComplete(); host.draw('input[data-bt]'); return; }
      else if (b.dataset.act === 'bt-save') { if (b.getAttribute('aria-disabled') !== 'true') btSaveNow(); return; }
      else if (b.dataset.pl === 'miss') { app.state.plmiss = !app.state.plmiss; app.PLE.just = null; host.draw('[data-pl="miss"]'); return; }
      else if (b.dataset.act === 'pl-edit') { var pid = +b.dataset.pid, st0 = app.plOpen(pid); host.draw(st0 === 'open' ? '.ple [data-pid="' + pid + '"][data-f="' + app.plFirstMissing() + '"]' : st0 === 'blocked' ? '.ple [data-pid="' + app.PLE.open + '"][data-f="first"]' : 'button[data-act="pl-edit"][data-pid="' + pid + '"]'); return; }
      else if (b.dataset.act === 'pl-cancel') { var pc0 = +b.dataset.pid; app.plClose(); host.draw('button[data-act="pl-edit"][data-pid="' + pc0 + '"]'); return; }
      else if (b.dataset.act === 'pl-save') { if (b.getAttribute('aria-disabled') !== 'true') { var a0 = document.activeElement; if (a0 && a0.closest && a0.closest('.ple')) plCommit(a0); plSaveNow(); } return; }
      else if (b.dataset.homo) {     // « Même joueur ? » : Non → focus sur la date de naissance ; Oui ou Changer → sur l'encadré
        var hr = b.dataset.ref, hk = b.dataset.homo, mt = /^tr-(\d+)-in-(\d+)$/.exec(hr);
        gi.edit(function () { app.homoAnswer(hr, hk, +b.dataset.id); });
        var me = /^(ct|mv|os)-r(\d+)$/.exec(hr);
        host.draw(hk === 'no' ? (mt ? '.cell[data-r="' + mt[1] + '"][data-c="in:' + mt[2] + ':np_birth"]' : me ? '.cell[data-r="' + me[2] + '"][data-c="np_birth"]' : '#homo-' + hr) : '#homo-' + hr + ' button'); return;
      }
      // panneau « Saison morte » (Contrats) : la ligne créée ou retrouvée est repérée (tr.found) et reçoit le focus (case Type ; agent libre : case Joueur)
      else if (b.dataset.osExtend) { osFocus(gi.edit(function () { return app.osExtend(+b.dataset.osExtend); }), ['ctype', 'pid', 'pname']); return; }
      else if (b.dataset.osFa) { osFocus(gi.edit(function () { return app.osAddFa(); }), ['pname', 'pid', 'ctype']); return; }
      else if (b.dataset.osGoto) { osFocus(app.osGoto(+b.dataset.osGoto), ['ctype', 'pid', 'pname']); return; }
      else if (b.dataset.osFold) { app.osFold(); host.draw('button[data-os-fold]'); return; }
      else if (b.dataset.osDepth === 'send') { osSendNow(); return; }
      else if (b.dataset.rv) { var rvp = b.dataset.rv.split('|'); gi.edit(function () { app.oaRestore(+rvp[0], rvp[1]); }); draw([+rvp[0], rvp[1]]); return; }   // ↺ : remet la cote de l'onglet Cotes
      else if (b.dataset.act === 'pcb-accept') { gi.edit(function () { app.setCell(+b.dataset.r, b.dataset.c, b.dataset.name); }); draw([+b.dataset.r, b.dataset.c]); return; }
      else if (b.dataset.act === 'save-trade') { if (b.getAttribute('aria-disabled') === 'true') return; saveCard(+b.dataset.ti); return; }
      else if (b.dataset.act === 'csv') { FTP.download(app.csvName(), FTP.excelCsv(app.csvRows(activeFid()), app.state.lang), 'text/csv;charset=utf-8'); return; }
      else if (b.dataset.act === 'reset') { if (window.confirm(app.t('entry.confirm_reset'))) app.reset(); else return; }
      else return;
      draw();
    });
    host.start();
  }
})(typeof window !== 'undefined' ? window : this);
