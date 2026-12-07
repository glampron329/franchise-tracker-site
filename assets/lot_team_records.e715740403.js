/* Pays : nom anglais (tel qu'enregistré dans la base), nom français, code ISO pour le drapeau.
   Pays d'époque (HIST, migration 95) : lieux de naissance de Hockey-Reference pour les joueurs d'avant la franchise ; [nom anglais,
   nom français, code de Hockey-Reference] ; sans drapeau ; absents des listes de saisie (options). Seule liste : db/make_supabase_scripts.py
   la relit pour écrire public.hr_country (db/95_player_country.sql) : code de Hockey-Reference = code ISO en majuscules, ou celui de HIST ;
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
    var f = o.f || {}; if (!p) return false;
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

  var api = { statusHTML: statusHTML, table: table, index: index, scopeOf: scopeOf, inScope: inScope, thr: thr, SKS: SKS, GKS: GKS, SK_FIX: SK_FIX, SK_CHOICE: SK_CHOICE, GK_FIX: GK_FIX, GK_CHOICE: GK_CHOICE,
    FR_FILTERS: FR_FILTERS, frFilters: frFilters, frOnly: frOnly, passPlayer: passPlayer, rowsFor: rowsFor, minFor: minFor, rank: rank, competition: competition, trackNote: trackNote, toiSince: toiSince, mainGrp: mainGrp,
    HL_SK: HL_SK, HL_GK: HL_GK, leaders: leaders, MS: MS, crossings: crossings, MK_SK: MK_SK, MK_GK: MK_GK, marks: marks, streak30: streak30, TS: TS, topN: topN, teamRows: teamRows, team: team };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTREC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Records de l'équipe (team_records.html, phase 4f ; maquette docs/maquettes/archives/4f_records.*, approuvée le 2026-11-28 ; gabarit 4f_records_gabarit.md).
   makeApp(DATA) → { state, view(), act(), choose(), t, sync, strip() } : les fonctions de rendu retournent du HTML (testables sans navigateur, records/test_records_ui.js).
   Calculs : records/records_core.js (filtre, somme Σ num ÷ Σ den, tri, rang) ; ici, mise en forme seulement.
   Onglets skaters / goalies / team = state.tab, synchronisé avec la coquille (connect/ft_shell.js, attribut « tab »).
   Sélecteurs stables (le rendu remplace innerHTML ; le focus revient par sélecteur) :
     [data-ctl][data-v] (boutons), select[data-ctl], button.rc-chip[data-f], #rc-fpanel, section.rc-board[data-stat], a.rc-pl[data-pid], a.rc-ss[data-season], th[data-sort] > button */
(function (root) {
  'use strict';
  var RC = root.FTREC || (typeof require !== 'undefined' ? require('./records_core.js') : null);
  var FTP = root.FTP || (typeof require !== 'undefined' ? require('../connect/sync_panel.js') : null);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var IC = {
    filter: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5h12l-4.6 5.2v4.1l-2.8 1.2V8.7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 10 10" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M1.5 3.5 5 7l3.5-3.5"/></svg>',
    x: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.9v.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    msg: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7.2v4M8 4.9v.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    err: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 14.6 13.6H1.4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 6.2v3.6M8 11.6v.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    empty: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13.5h12M3.5 11V9M7 11V6.5M10.5 11V8M14 11V4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 2"/></svg>',
    sort: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 6l3-3.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
    help: '<svg class="help-ic" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M7.6 7.7a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6"/><circle cx="10" cy="14.4" r="1.1" fill="currentColor"/></svg>',
    hchev: '<svg class="help-chev" viewBox="0 0 10 10" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M1.5 3.5 5 7l3.5-3.5"/></svg>'
  };
  var SCOPE_LBL = { all: 'rec.scope_all', founding: 'card.era.founding', original6: 'card.era.original6', expansion: 'card.era.expansion', deadpuck: 'card.era.deadpuck', modern: 'card.era.modern', franchise: 'rec.scope_franchise' };
  var TABS = ['skaters', 'goalies', 'team'], FILTERS = ['fs', 'fd', 'fp', 'fe', 'fa', 'fc'];

  function makeApp(DATA, store) {
    var M = RC.index(DATA), FTC = root.FTC || null;
    var sync = { user: null, busy: false, msg: '', level: '' };
    var state = { lang: 'fr', tab: 'skaters', view: 'records', scope: 'all', gt: 'RS', rt: 'career', st: 'total', rg: 1, s6: null, fo: false,
      f: { fs: '', fd: '', fp: '', fe: '', fa: '', fc: '' }, hs: null, mk: 'all', so: null };
    var STRIP = null;
    var HL = null; try { var mh = /[?&]pid=(\d+)(&|$)/.exec(root.location && root.location.search || ''); if (mh) HL = +mh[1]; } catch (e) { HL = null; }   // lien d'une fiche (revue 4g)
    var LAST_HIST = null; M.TM.forEach(function (r) { if (!r.fr && r.gt === 'RS' && (LAST_HIST == null || r.season > LAST_HIST)) LAST_HIST = r.season; });
    // choix gardés d'une visite à l'autre (Gabriel, 2026-11-29, comme les fiches ft_cards_v1_f<id>) : sous-vue, portée, type de match,
    // type et mesure de record, les 6 filtres et les menus de classement (s6, hs, mk, so). Une clé par franchise ; une valeur inconnue est ignorée.
    // Non gardés : l'onglet (la coquille le garde déjà : ft_tab_team_records), la page de rangs (rg) et le panneau de filtres ouvert (fo).
    var CHO_KEY = 'ft_records_v1_f' + ((store && store.franchiseId) || (DATA.franchise || {}).id || 0),   // franchiseId : magasin de live_mount.js (assembleRecords ne donne pas d'id)
       CHO = ['view', 'scope', 'gt', 'rt', 'st', 's6', 'hs', 'mk', 'so', 'f'];
    var CHO_OK = { view: ['records', 'highlights'], gt: ['RS', 'PO'], rt: ['career', 'season'], st: ['total', 'gp', '60'] };
    function restoreChoices() {   // appelée en fin de makeApp : filterDefs() a besoin de TEAMS et des libellés
      var o = null; try { o = JSON.parse(store && store.get ? store.get(CHO_KEY) || 'null' : 'null'); } catch (e) { o = null; }
      if (!o || typeof o !== 'object') return;
      Object.keys(CHO_OK).forEach(function (k) { if (CHO_OK[k].indexOf(o[k]) >= 0) state[k] = o[k]; });
      if (M.scopes.some(function (s) { return s[0] === o.scope; })) state.scope = o.scope;
      ['s6', 'hs', 'mk', 'so'].forEach(function (k) { if (typeof o[k] === 'string') state[k] = o[k]; });   // validés au rendu (repli sur le choix par défaut)
      if (o.f && typeof o.f === 'object') filterDefs().forEach(function (d) { var v = o.f[d[0]]; if (typeof v === 'string' && d[2].some(function (x) { return x[0] === v; })) state.f[d[0]] = v; });
    }
    function saveChoices() { var x = {}; CHO.forEach(function (k) { x[k] = state[k]; }); try { if (store && store.set) store.set(CHO_KEY, JSON.stringify(x)); } catch (e) { /* stockage bloqué : les choix valent pour la visite */ } }

    // ---------- libellés et mise en forme ----------
    function raw(k) { var e = (DATA.labels || {})[k]; if (!e) return null; return e[state.lang] || e.fr || e.en || null; }
    function fill(s, a) { (a || []).forEach(function (x, i) { s = String(s).split('{' + i + '}').join(x); }); return s; }
    function t(k, a) { var v = raw(k), s = v ? (a === true && v[1] ? v[1] : v[0]) : k; return Array.isArray(a) ? fill(s, a) : s; }
    function loc() { return state.lang === 'en' ? 'en-CA' : 'fr-CA'; }
    function nf(x, d) { if (x == null || isNaN(x)) return '—'; d = d || 0; return new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(x); }
    function pf(x, d) { return x == null || isNaN(x) ? '—' : new Intl.NumberFormat(loc(), { style: 'percent', minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }).format(x); }
    function sg(x) { return x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + nf(Math.abs(x)); }
    function mmss(m) { if (m == null || isNaN(m)) return '—'; var s = Math.round(m * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }   // minutes → m:ss (affichage)
    function sl(y) { return y == null ? '—' : y + '-' + String((y + 1) % 100).padStart(2, '0'); }
    function ab(k) { return '<abbr title="' + esc(t(k)) + '">' + esc(t(k, true)) + '</abbr>'; }
    var TEAMS = {}; (DATA.teams || []).forEach(function (x) { TEAMS[x.code] = x; });
    function tname(c) { var x = TEAMS[c]; return x ? (state.lang === 'en' ? x.en : x.fr || x.en) : c; }
    function o() { return { scope: state.scope, gt: state.gt, rt: state.rt, st: state.st, f: state.f }; }
    function note(n) { return n ? t(n.key, [sl(n.season)]) : ''; }
    function noteP(x) { return x ? '<p class="rc-note">' + IC.info + '<span>' + esc(x) + '</span></p>' : ''; }

    // ---------- contrôles (barre collante de la fiche Équipe : .fc-tools, .fc-fld, .fc-sel, .seg.page) ----------
    function seg(ctl, label, opts, cur) {
      return '<div class="fc-fld"><span id="lb-' + ctl + '">' + esc(label) + '</span><div class="seg page" role="group" aria-labelledby="lb-' + ctl + '">' + opts.map(function (x) {
        return '<button type="button" data-ctl="' + ctl + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (String(x[0]) === String(cur)) + '"' + (x[2] ? ' title="' + esc(x[2]) + '"' : '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>';
    }
    function sel(ctl, label, opts, cur, cls, mark, title) {
      return '<label class="fc-fld"' + (title ? ' title="' + esc(title) + '"' : '') + '><span>' + esc(label) + (mark ? '<span class="fr-mark">(' + esc(t('rec.f.fr_mark')) + ')</span>' : '') + '</span><select class="fc-sel' + (cls ? ' ' + cls : '') + '" data-ctl="' + ctl + '">' +
        opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(cur) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>';
    }
    function scopeSel() { return sel('scope', t('card.scope'), M.scopes.map(function (s) { return [s[0], t(SCOPE_LBL[s[0]] || s[0])]; }), state.scope, 'era'); }
    function gtSeg() { return seg('gt', t('card.game_type'), [['RS', t('ui.regular_season')], ['PO', t('ui.playoffs', true)]], state.gt); }
    function viewSeg() { return seg('view', t('rec.view'), [['records', t('rec.view_records')], ['highlights', t('rec.view_hl')]], state.view); }
    // filtres des joueurs [clé, libellé, options, limité au mode franchise (RC.frFilters : Acquis par ; Nationalité tant qu'aucun
    // joueur d'avant la franchise n'a de pays), infobulle]
    function filterDefs() {
      var frk = RC.frFilters(M), fr = function (k) { return frk.indexOf(k) >= 0; };
      var draftTeams = {}, countries = {};
      Object.keys(M.PL).forEach(function (id) { var p = M.PL[id]; if (p.draft && p.draft !== 'UND' && p.draft !== M.home) draftTeams[p.draft] = 1; if (p.country) countries[p.country] = 1; });
      var defs = [
        ['fs', 'rec.f.status', [['', t('pl.all')], ['active', t('rec.nhl.status.active')], ['retired', t('rec.nhl.status.retired')]], false, t('rec.f.status_hint', [sl(LAST_HIST)])],
        ['fd', 'rec.f.draft', [['', t('pl.all')], [M.home || '', tname(M.home)], ['other', t('rec.f.draft_other')], ['UND', t('pl.undrafted')]].concat(Object.keys(draftTeams).sort(function (a, b) { return tname(a).localeCompare(tname(b), loc()); }).map(function (c) { return [c, tname(c)]; })), fr('fd')],
        ['fp', 'col.position', [['', t('pl.all_pos')], ['F', t('cup.grp_F')], ['D', t('cup.grp_D')]], false],
        ['fe', 'rec.f.exp', [['', t('rec.f.exp_all')], ['R', t('pl.st_rookie')], ['V', t('pl.st_veteran')]], false],
        ['fa', 'rec.f.via', [['', t('pl.all')], ['start', t('via.start')], ['draft', t('via.draft')], ['free_agent', t('via.free_agent')], ['trade', t('via.trade')], ['waivers', t('via.waivers')]], fr('fa')],
        ['fc', 'ui.country', [['', t('pl.all')]].concat(Object.keys(countries).map(function (c) { return [c, FTC ? FTC.name(c, state.lang) : c]; }).sort(function (a, b) { return a[1].localeCompare(b[1], loc()); })), fr('fc')]
      ];
      return state.tab === 'goalies' ? defs.filter(function (d) { return d[0] !== 'fp'; }) : defs;
    }
    // revue de design du 2026-12-05 : tous les choix sur UNE rangée (retour à la ligne à 900 px) ; recordTools() rend la suite de la rangée et le panneau
    function recordTools() {
      var isG = state.tab === 'goalies', defs = filterDefs(), active = defs.filter(function (d) { return state.f[d[0]]; });
      var chips = active.map(function (d) {
        var x = d[2].filter(function (y) { return y[0] === state.f[d[0]]; })[0], lbl = t(d[1]) + ' : ' + (x ? x[1] : state.f[d[0]]);
        return '<li><button type="button" class="rc-chip' + (d[3] ? ' fr' : '') + '" data-f="' + d[0] + '" aria-label="' + esc(t('rec.chip_remove', [lbl])) + '"><span><b>' + esc(t(d[1])) + '</b> ' + esc(x ? x[1] : '') + '</span>' + IC.x + '</button></li>';
      }).join('');
      var row2 = seg('rt', t('rec.rtype'), [['career', t('ui.career')], ['season', t('ui.season')]], state.rt) +
        (isG ? '' : seg('st', t('rec.stype'), [['total', t('rec.stype_total')], ['gp', t('rec.stype_gp')], ['60', t('rec.stype_60')]], state.st)) +
        '<span class="rc-sep" aria-hidden="true"></span>' +
        '<div class="fc-fld"><span aria-hidden="true">&nbsp;</span><button type="button" class="rc-ftg" data-ctl="fo" data-v="toggle" aria-expanded="' + state.fo + '" aria-controls="rc-fpanel">' + IC.filter + '<span>' + esc(t('rec.filters')) + '</span>' +
        (active.length ? '<span class="n">' + active.length + '</span>' : '') + IC.chev + '</button></div>' +
        (active.length ? '<div class="fc-fld" style="flex:1 1 260px"><span aria-hidden="true">&nbsp;</span><ul class="rc-chips">' + chips + '<li><button type="button" class="btn quiet rc-clear" data-ctl="fclear" data-v="all">' + esc(t('rec.filters_clear')) + '</button></li></ul></div>' : '');
      var panel = '<div class="rc-fpanel" id="rc-fpanel" role="group" aria-label="' + esc(t('rec.filters')) + '"' + (state.fo ? '' : ' hidden') + '>' + defs.map(function (d) {
        return sel(d[0], t(d[1]), d[2], state.f[d[0]], '', d[3], d[4] || (d[3] ? t('rec.f.fr_title', [sl(M.firstFr)]) : ''));
      }).join('') + '</div>';
      return { row: row2, panel: panel };
    }
    function tools() {
      var rec = state.tab !== 'team' && state.view === 'records' ? recordTools() : { row: '', panel: '' };
      var r1 = '<div class="fc-row">' + (state.tab === 'team' ? '' : viewSeg() + '<span class="rc-sep" aria-hidden="true"></span>') + scopeSel() + gtSeg() + rec.row + '</div>';
      return '<div class="fc-tools">' + r1 + rec.panel + '</div>' +
        (state.scope !== 'all' && state.scope !== 'franchise' ? '<p class="fc-erahint">' + esc(t('card.era_hint')) + '</p>' : '');
    }
    function frMsg() {
      if (!RC.frOnly(M, o())) return '';
      return '<div class="ft-msg rc-msg" role="status" data-state="fr-only">' + IC.msg + '<div><b>' + esc(t('rec.fr_only_lead')) + '</b> ' + esc(t('rec.fr_only_body', [sl(M.firstFr)])) + '</div></div>';
    }
    // « Comment lire » à droite de la rangée Rangs + légende (bar = contenu de cette rangée) ; le panneau s'ouvre dessous, au-dessus des classements
    function howTo(bar) {
      var H = root.FTHELP, open = H ? H.state('records', { open: false }).open : false, keys = ['rank', 'career', 'min', 'untracked', 'cgp'];
      var txt = function (k) { return H ? H.text(t('rec.how_' + k), esc, true) : esc(t('rec.how_' + k)); };
      return '<div class="help rc-help" data-help="records"><div class="help-bar rc-bar">' + (bar || '') + '<button type="button" class="help-tg" data-help-tg="open" aria-expanded="' + open + '" aria-controls="help-records">' + IC.help + '<span class="help-tl">' + esc(t('card.dr_how')) + '</span>' + IC.hchev + '</button></div>' +
        '<section class="help-body" id="help-records" aria-label="' + esc(t('card.dr_how')) + '"' + (open ? '' : ' hidden') + '><ul>' + keys.map(function (k) { return '<li>' + txt(k) + '</li>'; }).join('') + '</ul></section></div>';
    }

    // ---------- liens vers les fiches ----------
    function plLink(pid, isG) {
      var p = M.PL[pid] || { name: '' };
      return '<a class="rc-pl" data-pid="' + pid + '" href="cards.html?pid=' + pid + '#' + (isG ? 'goalie' : 'player') + '" title="' + esc(t('rec.open_player', [p.name])) + '">' + esc(p.name) + '</a>' +
        (p.with_team ? '<span class="rc-dag" title="' + esc(t('rec.key_dag')) + '">†</span>' : '');
    }
    function ssLink(season) { return '<a class="rc-ss" data-season="' + season + '" href="cards.html?season=' + season + '&amp;gt=' + state.gt + '#team" title="' + esc(t('rec.tm.open_season', [sl(season)])) + '">' + esc(sl(season)) + '</a>'; }

    // ---------- Records (Patineurs, Gardiens) ----------
    function fmtV(def, per, v) {
      if (per === 'gp' || per === '60') return nf(v, 2);
      if (def.fmt === 'pct') return pf(v, 1); if (def.fmt === 'd3') return nf(v, 3); if (def.fmt === 'd2') return nf(v, 2); if (def.fmt === 'mmss') return mmss(v);
      return def.signed ? sg(v) : nf(v);
    }
    function posOf(u) { var p = M.PL[u.pid] || {}; if (p.pos && p.pos !== 'G') return t('pc.' + p.pos, true); var g = RC.mainGrp(u); return g ? t('pc.' + g, true) : '—'; }
    // statut : forme longue (.l) ; forme courte (.s, « Ret. ») affichée par le CSS seulement quand deux classements sont côte à côte (décision de Gabriel,
    // 2026-12-05) : la forme longue reste alors lue par les lecteurs d'écran (.l masquée visuellement) et sert d'infobulle à la forme courte
    function statusCell(p) { return p && p.status ? RC.statusHTML(t, esc, 'rec.nhl.status.' + p.status) : '—'; }
    function board(rows, id, isG, choice) {
      var R = RC.rank(M, o(), isG, id, rows), def = R.def, per = R.per, from = (state.rg - 1) * 20, part = R.list.slice(from, from + 20), top = R.list[0];
      var name = t(def.k) + (per === 'gp' ? ' ' + t('rec.stype_gp_sfx') : per === '60' ? ' ' + t('rec.stype_60_sfx') : '');
      var defs = isG ? RC.GKS : RC.SKS;
      var h3 = choice ? '<label class="vh" for="rc-s6">' + esc(t('rec.stat6')) + '</label><select class="fc-sel" id="rc-s6" data-ctl="s6" title="' + esc(t('rec.stat6')) + '">' + choice.map(function (c) { return '<option value="' + c + '"' + (c === id ? ' selected' : '') + '>' + esc(t(defs[c].k)) + ' (' + esc(t(defs[c].k, true)) + ')</option>'; }).join('') + '</select>'
        : '<h3>' + esc(name) + '<abbr title="' + esc(t(def.k)) + '">' + esc(t(def.k, true)) + '</abbr></h3>';
      var plaque = top ? '<p class="rc-plaque"><span class="v">' + esc(fmtV(def, per, top.v)) + '</span><span class="who">' + plLink(top.pid, isG) + '<span class="yr">' + esc(sl(top.last)) + '</span></span></p>' : '';
      var mn = R.min && R.min.n != null ? t(R.min.key, [nf(R.min.n)]) : '', tn = note(RC.trackNote(M, def, rows)), t60 = per === '60' ? t('rec.toi_since', [sl(RC.toiSince(rows))]) : '';
      var head = '<header class="rc-bh">' + (choice ? '<div>' + h3 + '</div>' : h3) + '<span></span>' + plaque + (mn ? '<p class="rc-note">' + esc(mn) + '</p>' : '') + '</header>';
      var cols = '<colgroup><col class="c-r"><col>' + (isG ? '' : '<col class="c-pos">') + '<col class="c-st"><col class="c-y"><col class="c-v"></colgroup>';
      var th = '<thead><tr><th scope="col">' + ab('ui.rank') + '</th><th scope="col" class="nm">' + esc(t('ui.player')) + '</th>' + (isG ? '' : '<th scope="col" class="tl">' + ab('col.position') + '</th>') +
        '<th scope="col" class="tl">' + ab('rec.f.status') + '</th><th scope="col">' + (state.rt === 'career' ? ab('rec.col_last') : ab('ui.season')) + '</th><th scope="col" class="ro">' + ab(def.k) + '</th></tr></thead>';
      var me = HL != null && part.every(function (u) { return u.pid !== HL; }) ? R.list.filter(function (u) { return u.pid === HL; })[0] : null;   // joueur ouvert depuis sa fiche (?pid=) : sa ligne s'ajoute sous la page de rangs
      if (me) part = part.concat([me]);
      var body = part.map(function (u) {
        var p = M.PL[u.pid], v = esc(fmtV(def, per, u.v)), isRec = top && u.v === top.v, mine = HL != null && u.pid === HL;
        return '<tr' + (mine ? ' class="is-me' + (u === me ? ' lg-out' : '') + '" aria-current="true"' : '') + '><td class="rk">' + u.rk + '</td><td class="nm">' + plLink(u.pid, isG) + '</td>' + (isG ? '' : '<td class="tl st">' + esc(posOf(u)) + '</td>') + '<td class="tl st">' + statusCell(p) + '</td><td class="y">' + esc(sl(u.last)) + '</td>' +
          '<td class="v ro">' + (isRec ? '<span class="best">' + v + '</span>' : v) + '</td></tr>';
      }).join('');
      var tbl = part.length ? '<div class="ft-scroll" tabindex="0" role="region" aria-label="' + esc(name) + '"><table class="ft-stats rc-t' + (isG ? ' g' : '') + '">' + cols + th + '<tbody>' + body + '</tbody></table></div>'
        : '<p class="rc-none">' + esc(t('rec.none')) + '</p>';
      return { html: '<section class="rc-board" data-stat="' + id + '" aria-label="' + esc(name) + '">' + head + tbl + noteP(tn) + noteP(t60) + '</section>', n: R.list.length };
    }
    function recordsView() {
      var isG = state.tab === 'goalies', rows = RC.rowsFor(M, o(), isG), choice = isG ? RC.GK_CHOICE : RC.SK_CHOICE;
      var s6 = state.s6 && choice.indexOf(state.s6) >= 0 ? state.s6 : (isG ? 'saa' : 'shot_pct');
      var ids = (isG ? RC.GK_FIX : RC.SK_FIX).concat([s6]), boards = ids.map(function (id, i) { return board(rows, id, isG, i === ids.length - 1 ? choice : null); });
      var maxR = isG ? 3 : 5, total = Math.max.apply(null, boards.map(function (b) { return b.n; }));
      if (!total) return frMsg() + '<div class="ft-empty" role="status" data-state="nomatch">' + IC.empty + '<p class="lead">' + esc(t('rec.none_all_lead')) + '</p><p>' + esc(t('rec.none_all_body')) + '</p><button type="button" class="btn" data-ctl="fclear" data-v="all">' + esc(t('rec.filters_clear')) + '</button></div>';
      var ranges = []; for (var i = 1; i <= maxR; i++) ranges.push([i, t('ui.season_range', [(i - 1) * 20 + 1, i * 20])]);
      var bar = seg('rg', t('rec.range'), ranges, Math.min(state.rg, maxR)) +
        '<p class="rc-key"><span><span class="best">123</span>' + esc(t('rec.key_record')) + '</span><span>' + esc(t('rec.key_dag')) + '</span><span>' + esc(t('ui.dash_hint')) + '</span></p>';
      return frMsg() + howTo(bar) + '<div class="rc-boards">' + boards.map(function (b) { return b.html; }).join('') + '</div>';
    }

    // ---------- Faits saillants ----------
    function fmtHL(id, v) { return id === 'sv' ? nf(v, 3) : id === 'gaa' ? nf(v, 2) : nf(v); }
    function leadersCard(isG) {
      var opts = isG ? RC.HL_GK : RC.HL_SK, id = state.hs && opts.some(function (x) { return x[0] === state.hs; }) ? state.hs : (isG ? 'w' : 'pts'), H = RC.leaders(M, o(), isG, id);
      var label = opts.filter(function (x) { return x[0] === id; })[0][1], unit = t(label, true);
      var segH = seg('hs', t('rec.hl.stat'), opts.map(function (x) { return [x[0], t(x[1], true), t(x[1])]; }), id);
      if (!H.list.length) return '<section class="card" data-card="leaders"><div class="ft-cardhead"><div><h3>' + esc(t('rec.hl.leaders')) + '</h3></div><div class="acts">' + segH + '</div></div><p class="rc-none">' + esc(t('rec.hl.na')) + '</p></section>';
      var recS = H.list.filter(function (s) { return s.v === H.rec; }), rs = recS[recS.length - 1];
      var title = t('rec.hl.title', [fmtHL(id, H.rec), unit, rs.pids.map(function (p) { return (M.PL[p] || {}).name; }).join(', '), recS.map(function (s) { return sl(s.season); }).join(', ')]);
      STRIP = { H: H, id: id, unit: unit };
      var gpBy = {}; M.TM.forEach(function (r) { if (r.gt === state.gt) gpBy[r.season] = r.gp; });
      var short = H.list.filter(function (s) { return gpBy[s.season] && gpBy[s.season] < 70; }), nt = '';
      if (state.gt === 'RS' && short.length && !H.low && id !== 'sv') { var g = short.map(function (s) { return gpBy[s.season]; }); nt = t('rec.hl.short', [short.length, Math.min.apply(null, g), Math.max.apply(null, g)]); }
      var mn = H.min != null ? t('rec.min_gp', [nf(H.min)]) : '';
      var body = H.list.slice().reverse().map(function (s) {
        var isR = s.v === H.rec, share = H.low ? H.rec / s.v : (H.rec ? s.v / H.rec : 0), gap = H.low ? s.v - H.rec : H.rec - s.v, w = Math.max(0, Math.min(100, share * 100));
        return '<tr' + (isR ? ' class="is-rec"' : '') + '><td>' + esc(sl(s.season)) + '</td><td class="nm">' + s.pids.map(function (p) { return plLink(p, isG); }).join(', ') + '</td>' +
          '<td class="ro">' + (isR ? '<span class="best">' + esc(fmtHL(id, s.v)) + '</span>' : esc(fmtHL(id, s.v))) + '</td>' +
          '<td class="bt" aria-label="' + esc(pf(share, 0)) + '"><div class="rc-track"><i class="' + (isR ? 'r1' : '') + '" style="width:' + w.toFixed(1) + '%"></i></div></td>' +
          '<td class="gp' + (isR ? ' r1' : '') + '">' + (isR ? esc(t('rec.hl.is_rec')) : esc((H.low ? '+' : '−') + fmtHL(id, gap))) + '</td></tr>';
      }).join('');
      var sc = RC.scopeOf(M, state.scope), tn = H.def ? note(RC.trackNote(M, H.def, M.GK.filter(function (r) { return r.gt === state.gt && r.gp > 0 && RC.inScope(sc, r.season, r.fr); }))) : '';
      return '<section class="card" data-card="leaders"><div class="ft-cardhead"><div><h3>' + esc(title) + '</h3><p class="sub">' + esc(t('rec.hl.sub')) + (mn ? ' ' + esc(mn) + '.' : '') + '</p></div><div class="acts">' + segH + '</div></div>' +
        '<svg class="rc-strip" data-strip="' + id + '" role="img" aria-label="' + esc(t('rec.hl.strip', [sl(H.list[0].season), sl(H.list[H.list.length - 1].season)])) + '"></svg>' +
        (nt ? '<p class="rc-note" style="margin:0 0 8px">' + IC.info + '<span>' + esc(nt) + '</span></p>' : '') + (tn ? '<p class="rc-note" style="margin:0 0 8px">' + IC.info + '<span>' + esc(tn) + '</span></p>' : '') +
        '<div class="ft-scroll rc-lt-wrap" tabindex="0" role="region" aria-label="' + esc(t('rec.hl.leaders')) + '"><table class="ft-stats rc-lt"><colgroup><col class="c-s"><col class="c-n"><col class="c-v"><col><col class="c-g"></colgroup>' +
        '<thead><tr><th scope="col">' + esc(t('ui.season')) + '</th><th scope="col" class="nm">' + esc(t('rec.hl.leader')) + '</th><th scope="col" class="ro">' + ab(label) + '</th><th scope="col" class="bt">' + esc(t('rec.hl.share')) + '</th><th scope="col">' + esc(t('rec.hl.gap')) + '</th></tr></thead><tbody>' + body + '</tbody></table></div></section>';
    }
    var MSK = { gp: 'stat.gp', g: 'stat.g', a: 'stat.a', pts: 'stat.pts', w: 'stat.w', so: 'stat.so' };
    function crossCard(isG) {
      var C = RC.crossings(M, o(), isG, state.mk), kinds = C.kinds;
      if (state.mk !== 'all' && kinds.indexOf(state.mk) < 0) { state.mk = 'all'; C = RC.crossings(M, o(), isG, 'all'); }
      var segK = seg('mk', t('rec.ms.kind'), [['all', t('rec.ms.all')]].concat(kinds.map(function (k) { return [k, t(MSK[k], true), t(MSK[k])]; })), state.mk);
      var lv = kinds.filter(function (k) { return state.mk === 'all' || state.mk === k; }).map(function (k) { return t(MSK[k], true) + ' ' + C.levels[k].map(function (x) { return nf(x); }).join(', '); }).join(' ; ');
      var prevS = null, body = C.list.map(function (e) {
        var first = e.season !== prevS; prevS = e.season;
        return '<tr class="' + (first ? 's0' : '') + '"><td class="' + (first ? '' : 'sx') + '">' + (first ? esc(sl(e.season)) : '') + '</td><td class="nm">' + plLink(e.pid, isG) + '</td><td class="nm"><span class="rc-ms-chip">' + esc(t('rec.ms.n_' + e.k, [nf(e.T)])) + '</span></td><td class="ro">' + esc(nf(e.c)) + '</td></tr>';
      }).join('');
      return '<section class="card" data-card="cross"><div class="ft-cardhead"><div><h3>' + esc(t('rec.ms.cross')) + '</h3><p class="sub">' + esc(t('rec.ms.cross_sub')) + '</p></div><div class="acts">' + segK + '</div></div>' +
        '<p class="rc-note" style="margin:0 0 8px">' + IC.info + '<span>' + esc(t('rec.ms.levels', [lv])) + '</span></p>' +
        (C.list.length ? '<div class="ft-scroll rc-ms-wrap" tabindex="0" role="region" aria-label="' + esc(t('rec.ms.cross')) + '"><table class="ft-stats rc-mt"><colgroup><col class="c-s"><col><col class="c-j"><col class="c-t"></colgroup><thead><tr><th scope="col">' + esc(t('ui.season')) + '</th><th scope="col" class="nm">' + esc(t('ui.player')) + '</th><th scope="col" class="nm">' + esc(t('rec.ms.kind')) + '</th><th scope="col" class="ro">' + esc(t('rec.ms.total')) + '</th></tr></thead><tbody>' + body + '</tbody></table></div>'
          : '<p class="rc-none">' + esc(t('rec.ms.none')) + '</p>') + '</section>';
    }
    function marksCard(isG) {
      var K = RC.marks(M, o(), isG, state.so), cols = K.cols, grpL = { g: 'stat.g', p: 'stat.pts', m: 'rec.ms.g_pg', w: 'stat.w' };
      var h1 = '<tr class="grp"><th scope="col" rowspan="2" class="nm">' + esc(t('ui.player')) + '</th>' + (isG ? '<th scope="colgroup" colspan="3" class="g gs">' + esc(t(grpL.w)) + '</th>'
        : ['g', 'p', 'm'].map(function (g) { return '<th scope="colgroup" colspan="3" class="g gs">' + esc(t(grpL[g])) + '</th>'; }).join('')) + '</tr>';
      var h2 = '<tr>' + cols.map(function (c, i) { var on = c[0] === K.sort; return '<th scope="col" data-sort="' + c[0] + '"' + (on ? ' aria-sort="descending"' : '') + ' class="' + (i % 3 === 0 ? 'gs' : '') + '"><button type="button" data-ctl="so" data-v="' + c[0] + '" title="' + esc(t('rec.ms.sort', [t(c[1])])) + '">' + esc(t(c[1], true)) + (on ? IC.sort : '') + '</button></th>'; }).join('') + '</tr>';
      var body = K.list.map(function (x) { return '<tr><td class="nm">' + plLink(x.pid, isG) + '</td>' + cols.map(function (c, i) { var v = x[c[0]] || 0; return '<td class="' + (v ? '' : 'z') + (i % 3 === 0 ? ' gs' : '') + '">' + nf(v) + '</td>'; }).join('') + '</tr>'; }).join('');
      var sub = esc(t('rec.ms.marks_sub')) + (isG || K.minGp == null ? '' : ' ' + esc(t('rec.ms.marks_min', [nf(K.minGp)])));
      return '<section class="card" data-card="marks"><div class="ft-cardhead"><div><h3>' + esc(t('rec.ms.marks')) + '</h3><p class="sub">' + sub + '</p></div></div>' +
        (K.list.length ? '<div class="ft-scroll rc-ms-wrap" tabindex="0" role="region" aria-label="' + esc(t('rec.ms.marks')) + '"><table class="ft-stats pk2 rc-rt"><thead>' + h1 + h2 + '</thead><tbody>' + body + '</tbody></table></div>' : '<p class="rc-none">' + esc(t('rec.ms.none')) + '</p>') + '</section>';
    }
    function highlightsView() {
      var isG = state.tab === 'goalies';
      return '<div class="rc-hl">' + leadersCard(isG) + '<h2 class="rc-grp-h">' + esc(t('rec.ms.title')) + '</h2><div class="rc-ms">' + crossCard(isG) + marksCard(isG) + '</div></div>';
    }

    // ---------- Équipe : 5 meilleures et 5 pires saisons ----------
    function tfmt(m, v) { return m.fmt === 'p' ? pf(v, 1) : m.fmt === 'd' ? nf(v, 2) : nf(v); }
    function tlist(items, m, best, recV) {
      return '<table class="ft-stats rc-tt"><colgroup><col class="c-r"><col><col>' + (m.tot ? '<col class="c-t">' : '') + '</colgroup><tbody>' + items.map(function (x) {
        var v = esc(tfmt(m, x.r[m.f])), isR = best && x.r[m.f] === recV;
        return '<tr><td class="rk">' + x.rk + '</td><td class="s">' + ssLink(x.r.season) + '</td><td>' + (isR ? '<span class="best">' + v + '</span>' : v) + '</td>' + (m.tot ? '<td class="tot" title="' + esc(t(m.tk)) + '">' + esc(nf(x.r[m.tot])) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table>';
    }
    function teamView() {
      var T = RC.team(M, o());
      if (!T.rows.length) return '<div class="ft-empty" role="status" data-state="noera">' + IC.empty + '<p class="lead">' + esc(t('card.t_noera_lead')) + '</p><p>' + esc(t('card.t_noera_body')) + '</p><button type="button" class="btn" data-ctl="scope" data-v="all">' + esc(t('card.noscope_go')) + '</button></div>';
      var h = '<p class="rc-note" style="margin:0 0 4px">' + esc(t('rec.tm.sub')) + ' ' + esc(t('rec.tm.tot_hint')) + '</p>';
      if (state.gt === 'PO') h += '<p class="rc-note" style="margin:0 0 4px">' + IC.info + '<span>' + esc(t('rec.tm.po_note', [nf(T.minPO == null ? 1 : T.minPO)])) + '</span></p>';
      h += '<p class="rc-key" style="margin:6px 0 0"><span><span class="best">123</span>' + esc(t('rec.key_record')) + '</span><span>' + esc(t('ui.dash_hint')) + '</span></p>';
      T.groups.forEach(function (g) {
        var cards = g.cards.map(function (c) {
          var m = c.m, name = '<h3>' + esc(t(m.k)) + (t(m.k, true) !== t(m.k) ? '<abbr title="' + esc(t(m.k)) + '">' + esc(t(m.k, true)) + '</abbr>' : '') + '</h3>';
          if (!c.n) return '<section class="rc-tcard na" data-stat="' + m.id + '">' + name + noteP(t('rec.tm.na')) + '</section>';
          return '<section class="rc-tcard" data-stat="' + m.id + '">' + name + '<div class="rc-tpair"><div><h4>' + esc(t(m.share ? 'rec.tm.high' : 'rec.tm.best')) + '</h4>' + tlist(c.best, m, true, c.rec) + '</div><div><h4>' + esc(t(m.share ? 'rec.tm.low' : 'rec.tm.worst')) + '</h4>' + tlist(c.worst, m, false) + '</div></div>' +
            noteP(note(c.note)) + '</section>';
        }).join('');
        h += '<section class="rc-grp" data-grp="' + g.key + '"><h2 class="rc-grp-h">' + esc(t(g.key)) + '</h2><div class="rc-tcards">' + cards + '</div></section>';
      });
      return h;
    }

    // ---------- page ----------
    function emptyView() { return '<div class="ft-empty" role="status" data-state="empty">' + IC.empty + '<p class="lead">' + esc(t('rec.empty_lead')) + '</p><p>' + esc(t('rec.empty_body')) + '</p><a class="btn primary" href="stats.html#skaters">' + esc(t('rec.empty_go')) + '</a></div>'; }
    function errorView() { return '<div class="ft-msg" data-kind="err" data-state="error" role="alert">' + IC.err + '<div><b>' + esc(t('rec.err_lead')) + '</b><br>' + esc(t('rec.err_body')) + '</div><div class="acts"><button type="button" class="btn" data-sb="pull">' + esc(t('card.retry')) + '</button></div></div>'; }
    function header() {
      var f = DATA.franchise || {}, tm = TEAMS[f.code], name = tm ? (state.lang === 'en' ? tm.en : tm.fr || tm.en) : (f.name || '');
      return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(name) + '</div><div class="sub">' + esc(t('nav.g.team_records')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group" aria-label="' + esc(t('ui.language')) + '"><button data-lang="fr" aria-pressed="' + (state.lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (state.lang === 'en') + '">EN</button></div></div></header>';
    }
    function view() {
      STRIP = null;
      if (TABS.indexOf(state.tab) < 0) state.tab = 'skaters';
      var body;
      if (DATA.__lite) body = '';
      else if (M.missing) body = errorView();
      else if (M.empty) body = emptyView();
      else body = tools() + (state.tab === 'team' ? teamView() : state.view === 'records' ? recordsView() : highlightsView());
      return header() + '<main class="rc" data-tab="' + esc(state.tab) + '" data-view="' + esc(state.view) + '">' + (FTP ? FTP.panel(t, esc, sync, { noPush: true }) : '') + body + '</main>';
    }
    // actions (délégation de la page) : retourne le sélecteur à qui rendre le focus après le dessin, ou null si rien n'a changé
    function act(ds) {
      var c = ds.ctl, v = ds.v;
      if (ds.f) { if (FILTERS.indexOf(ds.f) < 0) return null; state.f[ds.f] = ''; state.rg = 1; return '.rc-chip, .rc-ftg'; }
      if (c === 'fo') { state.fo = !state.fo; return '[data-ctl="fo"]'; }
      if (c === 'fclear') { FILTERS.forEach(function (k) { state.f[k] = ''; }); state.rg = 1; return '.rc-ftg'; }
      if (c === 'rg') { state.rg = Math.max(1, Math.min(5, +v || 1)); return '[data-ctl="rg"][data-v="' + state.rg + '"]'; }
      if (c === 'scope') { state.scope = v; return 'select[data-ctl="scope"], [data-ctl="scope"]'; }
      if (['view', 'gt', 'rt', 'st'].indexOf(c) >= 0) { state[c] = v; state.rg = 1; return '[data-ctl="' + c + '"][data-v="' + v + '"]'; }
      if (['hs', 'mk', 'so'].indexOf(c) >= 0) { state[c] = v; return '[data-ctl="' + c + '"][data-v="' + v + '"]'; }
      return null;
    }
    function choose(ctl, value) {
      if (ctl === 'scope') { if (!M.scopes.some(function (s) { return s[0] === value; })) return null; state.scope = value; return 'select[data-ctl="scope"]'; }
      if (ctl === 's6') { state.s6 = value; return 'select[data-ctl="s6"]'; }
      if (FILTERS.indexOf(ctl) >= 0) { state.f[ctl] = value || ''; state.rg = 1; return 'select[data-ctl="' + ctl + '"]'; }
      return null;
    }
    restoreChoices();
    function keep(fn) { return function (a, b) { var r = fn(a, b); if (r) saveChoices(); return r; }; }   // un choix qui change quelque chose est gardé
    return { sync: sync, state: state, view: view, act: keep(act), choose: keep(choose), t: t, M: M, strip: function () { return STRIP; }, sl: sl, nf: nf, fmtHL: fmtHL };
  }

  // =====================================================================================================
  // Navigateur : bande des saisons (SVG dessiné à la largeur réelle), montage (connect/live_mount.js)
  // =====================================================================================================
  function drawStrip(doc, a) {
    var el = doc.querySelector('svg.rc-strip'), S = a && a.strip && a.strip(); if (!el || !S) return;
    var H = S.H, M = a.M, W = Math.max(300, el.getBoundingClientRect().width), Ht = 150, padL = 36, padR = 70, padT = 14, padB = 22, y0 = H.list[0].season, y1 = H.list[H.list.length - 1].season, n = y1 - y0 + 1;
    var bw = (W - padL - padR) / n, low = H.low, vals = H.list.map(function (s) { return s.v; }), vmax = Math.max.apply(null, vals) * (low ? 1.15 : 1.08) || 1;
    var y = function (v) { return padT + (Ht - padT - padB) * (1 - v / vmax); }, x = function (s) { return padL + (s - y0) * bw; }, have = {}, h = '';
    h += '<line class="ax" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + (Ht - padB) + '" y2="' + (Ht - padB) + '"/>';
    M.scopes.forEach(function (sc) { var b = sc[1]; if (b != null && sc[0] !== 'all' && b > y0 && b <= y1) h += '<line class="era" x1="' + x(b).toFixed(1) + '" x2="' + x(b).toFixed(1) + '" y1="' + padT + '" y2="' + (Ht - padB) + '"/>'; });   // débuts des ères (v_season_scope)
    var F = M.firstFr; if (F != null && F > y0 && F <= y1) h += '<line class="era" x1="' + x(F).toFixed(1) + '" x2="' + x(F).toFixed(1) + '" y1="0" y2="' + (Ht - padB) + '"/><text x="' + (x(F) + 4).toFixed(1) + '" y="10">' + esc(a.t('rec.hl.fr_start')) + '</text>';
    H.list.forEach(function (s) { have[s.season] = 1; var isR = s.v === H.rec; h += '<rect class="sb' + (isR ? ' r1' : '') + '" x="' + (x(s.season) + bw * 0.15).toFixed(1) + '" width="' + Math.max(1, bw * 0.7).toFixed(1) + '" y="' + y(s.v).toFixed(1) + '" height="' + Math.max(0, Ht - padB - y(s.v)).toFixed(1) + '"><title>' + esc(a.sl(s.season) + ' : ' + a.fmtHL(S.id, s.v) + ', ' + s.pids.map(function (p) { return (M.PL[p] || {}).name; }).join(', ')) + '</title></rect>'; });
    for (var s = y0; s <= y1; s++) if (!have[s]) h += '<rect class="gap" x="' + x(s).toFixed(1) + '" width="' + bw.toFixed(1) + '" y="' + padT + '" height="' + (Ht - padT - padB) + '"/>';
    var yr = y(H.rec).toFixed(1); h += '<line class="rl" x1="' + padL + '" x2="' + (W - padR + 6) + '" y1="' + yr + '" y2="' + yr + '"/><text class="rt" x="' + (W - padR + 10) + '" y="' + (+yr + 4) + '">' + esc(a.fmtHL(S.id, H.rec)) + '</text>';
    h += '<text x="' + (padL - 6) + '" y="' + (Ht - padB) + '" text-anchor="end">0</text><text x="' + (padL - 6) + '" y="' + (padT + 8) + '" text-anchor="end">' + esc(S.unit) + '</text>';
    for (var d = Math.ceil(y0 / 10) * 10; d <= y1; d += 10) h += '<text x="' + (x(d) + bw / 2).toFixed(1) + '" y="' + (Ht - 6) + '" text-anchor="middle">' + d + '</text>';
    el.setAttribute('viewBox', '0 0 ' + W.toFixed(0) + ' ' + Ht); el.setAttribute('height', Ht); el.innerHTML = h;
  }

  var api = { makeApp: makeApp, esc: esc, drawStrip: drawStrip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTRECUI = api;

  // ---------- montage dans la page ----------
  if (typeof document !== 'undefined' && document.getElementById('data') && root.FTLM && root.FT_PAGE && root.FT_PAGE.group === 'team_records') {
    var DATA = JSON.parse(document.getElementById('data').textContent), rootEl = document.getElementById('app'), CFG0 = JSON.parse(document.getElementById('cfg').textContent);
    var ls = { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { window.localStorage.setItem(k, v); } };
    var host = FTLM.run({ DATA0: DATA, store: ls, cfg: CFG0, rootEl: rootEl, makeApp: function (d, st) { return makeApp(d, st || ls); }, assemble: FTLIVE.assembleRecords });
    var app = function () { return host.app(); };
    var pending = false;
    if (root.MutationObserver) new MutationObserver(function () { if (pending) return; pending = true; setTimeout(function () { pending = false; drawStrip(document, app()); }, 0); }).observe(rootEl, { childList: true });
    function draw(sel) { host.draw(sel); }
    rootEl.addEventListener('click', function (e) {
      var a = app(); if (!a) return;
      var b = e.target.closest('button'); if (b && b.dataset.lang) { a.state.lang = b.dataset.lang; draw('[data-lang="' + b.dataset.lang + '"]'); return; }
      var x = e.target.closest('button[data-ctl], button[data-f]'); if (!x || !x.dataset) return;
      var sel = a.act(Object.assign({}, x.dataset)); if (sel) draw(sel);
    });
    rootEl.addEventListener('change', function (e) { var a = app(), x = e.target; if (!a || x.tagName !== 'SELECT' || !x.dataset.ctl) return; var sel = a.choose(x.dataset.ctl, x.value); if (sel) draw(sel); });
    // flèches dans les pilules : la flèche choisit (comme des boutons radio) ; Début / Fin
    rootEl.addEventListener('keydown', function (e) {
      var k = e.key; if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(k) < 0) return;
      var el = e.target, grp = el.matches && el.matches('.seg.page button[data-ctl]') ? el.parentNode : null; if (!grp) return;
      var list = [].slice.call(grp.querySelectorAll('button')), i = list.indexOf(el), j = k === 'ArrowRight' ? (i + 1) % list.length : k === 'ArrowLeft' ? (i - 1 + list.length) % list.length : k === 'Home' ? 0 : list.length - 1;
      e.preventDefault(); list[j].click();
    });
    var rT = null; if (window.addEventListener) window.addEventListener('resize', function () { clearTimeout(rT); rT = setTimeout(function () { drawStrip(document, app()); }, 120); });
    if (root.FTHELP) root.FTHELP.bind(rootEl);   // « Comment lire » : ouvre et ferme sans redessiner (connect/ft_help.js)
    host.start();
  }
})(typeof window !== 'undefined' ? window : this);
