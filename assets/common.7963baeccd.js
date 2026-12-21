/* Texte et stockage communs à toutes les pages (FTTEXT), sans dépendance ; testable sous Node (connect/test_ft_text.js).
   esc(s) : échappe & < > " ' ; fill(s, args) : remplace TOUTES les occurrences de {0}, {1}… (décision de Gabriel, 2026-12-07) ;
   label(labels, key, lang, short) : libellé d'une table { clé: { fr: [texte, abrégé], en: […] } }, repli sur le français, l'anglais, puis la clé ;
   makeT(getLabels, getLang) → { t(key, short), fmt(key, params) } ; localStore() : localStorage protégé (navigation privée, stockage plein) ;
   chosenTheme(get), effectiveTheme(get), applyTheme(get) : affichage clair ou sombre (ft_theme), sinon réglage de l'ordinateur. */
(function (root) {
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function fill(s, args) { s = String(s); (args || []).forEach(function (x, i) { s = s.split('{' + i + '}').join(x); }); return s; }
  function label(labels, key, lang, short) {
    var e = (labels || {})[key]; if (!e) return key;
    var v = e[lang] || e.fr || e.en; return v ? (short && v[1] ? v[1] : v[0]) : key;
  }
  function makeT(getLabels, getLang) {
    function t(key, short) { return label(getLabels(), key, getLang(), short); }
    return { t: t, fmt: function (key, params) { return fill(t(key), params); } };
  }
  // localStorage lu à chaque appel (Node : globalThis.localStorage posé par un test) ; une erreur rend null (lecture) ou false (écriture)
  function storage() { return root.localStorage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null) || null; }
  function localStore() {
    return {
      get: function (k) { try { var s = storage(); return s ? s.getItem(k) : null; } catch (e) { return null; } },
      set: function (k, v) { try { var s = storage(); if (!s) return false; s.setItem(k, v); return true; } catch (e) { return false; } },
      remove: function (k) { try { var s = storage(); if (s) s.removeItem(k); } catch (e) { /* stockage indisponible */ } }
    };
  }
  // get(clé) : lecture du stockage de la page ; « clair » ou « sombre » choisi par l'utilisateur, sinon null (la page suit l'ordinateur)
  function chosenTheme(get) { var s = null; try { s = get('ft_theme'); } catch (e) { s = null; } return s === 'dark' || s === 'light' ? s : null; }
  function systemDark() { try { return typeof root.matchMedia === 'function' && root.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } }
  function effectiveTheme(get) { return chosenTheme(get) || (systemDark() ? 'dark' : 'light'); }
  function applyTheme(get) { var c = chosenTheme(get), el = root.document && root.document.documentElement; if (c && el && el.setAttribute) el.setAttribute('data-theme', c); }
  var api = { esc: esc, fill: fill, label: label, makeT: makeT, localStore: localStore, chosenTheme: chosenTheme, effectiveTheme: effectiveTheme, applyTheme: applyTheme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTTEXT = api;
})(typeof window !== 'undefined' ? window : this);

;/* Postes, types de joueur et main, valeurs stockées (FTPOS), sans dépendance ; testable sous Node (connect/test_ft_text.js).
   Postes stockés C, LW, RW, LD, RD, G ; groupe F, D, G (docs/CONVENTIONS.md, « Valeurs stockées, valeurs affichées »).
   PTYPES : types de joueur permis par groupe (valeurs stockées en anglais) ; PTSLUG : type → suffixe de la clé de libellé ptype.<slug>.
   Main : L / R dans les grilles, Left / Right dans la base (player.handedness). */
(function (root) {
  var POSITIONS = ['C', 'LW', 'RW', 'LD', 'RD', 'G'];
  var GROUP = { C: 'F', LW: 'F', RW: 'F', LD: 'D', RD: 'D', G: 'G' };
  var PTYPES = { F: ['Power Forward', '2 Way Forward', 'Grinder', 'Sniper', 'Playmaker', 'Enforcer'], D: ['Enforcer', '2 Way Defenseman', 'Offensive Defenseman', 'Defensive Defenseman'], G: ['Butterfly', 'Hybrid', 'Stand-up'] };
  var PTSLUG = { 'Power Forward': 'power_forward', '2 Way Forward': 'two_way_forward', 'Grinder': 'grinder', 'Sniper': 'sniper', 'Playmaker': 'playmaker', 'Enforcer': 'enforcer',
    '2 Way Defenseman': 'two_way_defenseman', 'Offensive Defenseman': 'offensive_defenseman', 'Defensive Defenseman': 'defensive_defenseman', 'Butterfly': 'butterfly', 'Hybrid': 'hybrid', 'Stand-up': 'stand_up' };
  var HAND_DB = { L: 'Left', R: 'Right' }, HAND_UI = { Left: 'L', Right: 'R' };
  // L / R → Left / Right ; toute autre valeur (vide compris) → ''
  function handToDb(h) { return HAND_DB[h] || ''; }
  // Left / Right → L / R ; toute autre valeur (null compris) → ''
  function handFromDb(h) { return HAND_UI[h] || ''; }
  var api = { POSITIONS: POSITIONS, GROUP: GROUP, PTYPES: PTYPES, PTSLUG: PTSLUG, HAND_DB: HAND_DB, handToDb: handToDb, handFromDb: handFromDb };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTPOS = api;
})(typeof window !== 'undefined' ? window : this);

;/* Nom simplifié pour comparer deux noms de joueurs : copie EXACTE de public.hr_norm (db/supabase/30_hr_pipeline.sql).
   Toute modification se fait des deux côtés ; connect/test_ft_names.js compare les deux tables au fichier SQL.
   « Jean-Luc Béliveau » = « jean luc beliveau » → « jeanlucbeliveau ». */
(function (root) {
  var HR_FROM = 'àáâãäåāăąçćĉċčďèéêëēĕėęěĝğġģĥìíîïĩīĭįĵķĺļľñńņňòóôõöōŏőŕŗřśŝşšţťùúûüũūŭůűųŵýÿŷźżžÀÁÂÃÄÅĀĂĄÇĆĈĊČĎÈÉÊËĒĔĖĘĚĜĞĠĢĤÌÍÎÏĨĪĬĮĴĶĹĻĽÑŃŅŇÒÓÔÕÖŌŎŐŔŖŘŚŜŞŠŢŤÙÚÛÜŨŪŬŮŰŲŴÝŸŶŹŻŽøØđĐħĦłŁıŧŦ';
  var HR_TO = 'aaaaaaaaacccccdeeeeeeeeegggghiiiiiiiijklllnnnnoooooooorrrssssttuuuuuuuuuuwyyyzzzaaaaaaaaacccccdeeeeeeeeegggghiiiiiiiijklllnnnnoooooooorrrssssttuuuuuuuuuuwyyyzzzooddhhllitt';
  var MAP = null;
  function hrNorm(x) {
    if (!MAP) { MAP = {}; for (var i = 0; i < HR_FROM.length; i++) MAP[HR_FROM[i]] = HR_TO[i]; }
    var s = String(x == null ? '' : x).replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe'), o = '';
    for (var j = 0; j < s.length; j++) { var c = s[j]; o += Object.prototype.hasOwnProperty.call(MAP, c) ? MAP[c] : c; }
    return o.toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  // nom propre : espaces superflus retirés, forme NFC (comme ft_private.clean_name, migration 71)
  function cleanName(x) { var s = String(x == null ? '' : x); if (s.normalize) s = s.normalize('NFC'); return s.replace(/\s+/g, ' ').trim(); }
  // texte replié pour une recherche ou un choix dans une liste (joueur, équipe, Trouver un joueur) : sans accents ni majuscules, espaces réduits.
  // Différent de hrNorm (qui retire aussi les espaces et la ponctuation, comme la base).
  function fold(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  var api = { hrNorm: hrNorm, cleanName: cleanName, fold: fold, HR_FROM: HR_FROM, HR_TO: HR_TO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTNAMES = api;
})(typeof window !== 'undefined' ? window : this);

;/* Mesure légère des temps de chargement (performance.mark / measure).
   Chaque étape (connexion, chaque table, assemblage, rendu) est mesurée ; le résumé est écrit dans la console
   et, si l'adresse contient ?perf=1, dans un petit panneau en bas à droite de la page. Outil de diagnostic :
   les noms affichés sont des identifiants techniques, pas des textes de l'interface. */
(function (root) {
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var hasPerf = typeof performance !== 'undefined' && typeof performance.now === 'function';
  var now = hasPerf ? function () { return performance.now(); } : function () { return Date.now(); };
  var rows = [], seq = 0, panelOn = false;
  try { panelOn = /[?&]perf=1(&|$)/.test(root.location.search); } catch (e) { panelOn = false; }
  // span('table:player') démarre une mesure ; la fonction retournée la termine (extra : nombre de lignes, octets…)
  function span(name) {
    var id = 'ft:' + name + ':' + (++seq), t = now();
    try { performance.mark(id + ':s'); } catch (e) { /* ignore */ }
    return function (extra) {
      var d = now() - t; try { performance.mark(id + ':e'); performance.measure('ft:' + name, id + ':s', id + ':e'); } catch (e) { /* ignore */ }
      rows.push({ step: name, start: Math.round(t), ms: Math.round(d), extra: extra == null ? '' : extra }); return d;
    };
  }
  function navInfo() {
    try { var n = performance.getEntriesByType('navigation')[0]; if (n) return { html_ms: Math.round(n.responseEnd), html_ko: Math.round((n.transferSize || n.encodedBodySize || 0) / 1024), dcl_ms: Math.round(n.domContentLoadedEventEnd) }; } catch (e) { /* ignore */ }
    return null;
  }
  // résumé : appelé après le premier rendu avec les données (ou après une erreur)
  // since : début du chargement (clic sur « Connexion » ou ouverture avec session) ; load_ms = durée depuis ce moment, sans le temps de saisie du mot de passe
  function report(label, since) {
    var nav = navInfo(), total = Math.round(now()), load = since == null ? null : Math.round(now() - since), out = { label: label || 'load', total_ms: total, load_ms: load, nav: nav, steps: rows.slice() };
    root.__ftperf = out;
    try {
      if (root.console && console.groupCollapsed) {
        console.groupCollapsed('[ft-perf] ' + out.label + ' : ' + (load != null ? load + ' ms depuis le début du chargement, ' : '') + total + ' ms depuis l\'ouverture de la page' + (nav ? ' (page ' + nav.html_ko + ' Ko, HTML reçu à ' + nav.html_ms + ' ms)' : ''));
        if (console.table) console.table(rows.map(function (r) { return { step: r.step, start_ms: r.start, ms: r.ms, extra: r.extra }; })); console.groupEnd();
      }
    } catch (e) { /* ignore */ }
    if (panelOn) drawPanel(out);
    return out;
  }
  var esc = TX.esc;
  function drawPanel(out) {
    var d = root.document; if (!d || !d.body) return;
    var el = d.getElementById('ft-perf'); if (!el) { el = d.createElement('div'); el.id = 'ft-perf'; d.body.appendChild(el); }
    el.setAttribute('style', 'position:fixed;right:8px;bottom:8px;z-index:9999;max-height:45vh;overflow:auto;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;background:rgba(20,22,30,.92);color:#e8e8e8;padding:6px 8px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.3)');
    var max = out.steps.reduce(function (m, r) { return Math.max(m, r.start + r.ms); }, 1);
    el.innerHTML = '<details' + (el.dataset.open === '0' ? '' : ' open') + '><summary style="cursor:pointer">perf · ' + esc(out.label) + ' · ' + (out.load_ms != null ? 'chargement ' + out.load_ms + ' ms · ouverture ' : '') + out.total_ms + ' ms' + (out.nav ? ' · html ' + out.nav.html_ko + ' Ko' : '') + '</summary><table style="border-collapse:collapse;margin-top:4px">' +
      out.steps.map(function (r) { var l = Math.round(r.start / max * 120), w = Math.max(1, Math.round(r.ms / max * 120)); return '<tr><td style="padding-right:8px">' + esc(r.step) + '</td><td style="text-align:right;padding-right:6px">' + r.ms + '</td><td><span style="display:inline-block;width:120px;height:6px;position:relative;background:rgba(255,255,255,.08)"><span style="position:absolute;left:' + l + 'px;width:' + w + 'px;height:6px;background:#5dade2"></span></span></td><td style="padding-left:6px;color:#aaa">' + esc(r.extra) + '</td></tr>'; }).join('') + '</table></details>';
    var det = el.querySelector('details'); det.addEventListener('toggle', function () { el.dataset.open = det.open ? '1' : '0'; });
  }
  function reset() { rows = []; }
  var api = { now: now, span: span, report: report, reset: reset, rows: function () { return rows; }, enabled: panelOn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTPERF = api;
})(typeof window !== 'undefined' ? window : this);

;/* Calculs et formats statistiques communs à toutes les pages (testable avec Node).
 * Règle unique du SV% : .claude/skills/ft-formules/formules.md (« SV% de saison » et « SV% de carrière »).
 * Même règle en Python : import/ft_stats.py. */
(function (root) {
  // nombre ou null (vide, blancs, illisible). ≠ num de events_core.js et season_core.js : « '  ' » y donne 0.
  function num(v) { return v == null || String(v).trim() === '' || isNaN(v) ? null : +v; }
  // date AAAA-MM-JJ que Date.parse accepte (utilisée par events_core.js et season_core.js : 2049-02-30 est accepté)
  function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)); }
  // date AAAA-MM-JJ qui existe au calendrier (2049-02-30 refusée) ; copie identique de analysis/analysis_ui.js et history_ui.js
  function okDate(v) { if (!/^\d{4}-\d\d-\d\d$/.test(v || '')) return false; var d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; }

  // SV% d'une saison = arrêts ÷ tirs contre. null si l'un manque ou si les tirs sont 0 (tirs inconnus avant 1955).
  function svPct(saves, shotsAgainst) {
    var sv = num(saves), sa = num(shotsAgainst);
    return sv === null || sa === null || sa <= 0 ? null : sv / sa;
  }

  // SV% de carrière (option hybride, décision du 2026-11-11).
  // seasons : [{ gp, saves, shots_against }] (saisons régulières en base) ; careerGp : PJ de carrière saisis dans retirement (ou null) ;
  // entered : retirement.sv_pct saisi (ou null).
  // Calculé (Σ arrêts ÷ Σ tirs sur les saisons où les deux sont connus et tirs > 0) quand les saisons en base couvrent
  // toute la carrière (Σ PJ en base ≥ careerGp, careerGp connu) ; sinon la valeur saisie est gardée.
  // Renvoie { value, source } avec source = 'calc', 'saisi' ou null.
  function careerSvPct(seasons, careerGp, entered) {
    var gp = 0, sv = 0, sa = 0;
    (seasons || []).forEach(function (s) {
      gp += num(s.gp) || 0;
      var a = num(s.saves), b = num(s.shots_against);
      if (a !== null && b !== null && b > 0) { sv += a; sa += b; }
    });
    var cg = num(careerGp), e = num(entered);
    // PJ de carrière vides : on ne sait pas si la base couvre la carrière → pas de calcul, la valeur saisie (ou rien)
    if (cg !== null && gp >= cg && sa > 0) return { value: sv / sa, source: 'calc' };
    return e === null ? { value: null, source: null } : { value: e, source: 'saisi' };
  }

  // Affichage : FR « 90,6 % » (une décimale, virgule, espace insécable avant %), EN « 90.6% » ; « — » si vide.
  function fmtSvPct(v, lang) {
    var x = num(v); if (x === null) return '—';
    var s = (Math.round(x * 1000) / 10).toFixed(1);
    return lang === 'en' ? s + '%' : s.replace('.', ',') + ' %';
  }

  // Saisie : « .915 », « 0,915 », « 91,5 », « 91,5 % » → 0.915 (trois décimales, comme retirement.sv_pct) ; '' si vide ; NaN si illisible.
  function parseSvPct(text) {
    var t = String(text == null ? '' : text).replace(/[\s  %]/g, '').replace(',', '.');
    if (t === '') return '';
    if (isNaN(t)) return NaN;
    var x = +t; if (x > 1) x = x / 100;
    return Math.round(x * 1000) / 1000;
  }

  // Âge au 31 décembre de l'année « year » (saison qui commence en « year ») : year − année de naissance, exact (le 31 décembre est le
  // dernier jour de l'année : l'anniversaire est toujours passé). null si la date de naissance n'est pas une date AAAA-MM-JJ.
  // Même règle que ft_private.chl_eligible (migration 103, « moins de 20 ans au 31 décembre ») ; jamais l'âge approché ÷ 365,25 (E21).
  function ageAtDec31(birth, year) {
    var b = String(birth == null ? '' : birth), y = num(year);
    return /^\d{4}-\d{2}-\d{2}$/.test(b) && y !== null ? y - +b.slice(0, 4) : null;
  }

  // Âge en années révolues à la date « date » (AAAA-MM-JJ) : comme DATEDIF(naissance; date; "y") de l'Excel ; l'anniversaire compte le jour même
  // (né le 2015-03-10 : 25 ans le 2041-03-09, 26 ans le 2041-03-10 ; né un 29 février : un an de plus le 1er mars d'une année non bissextile).
  // null si l'une des deux n'est pas une date AAAA-MM-JJ, ou si la naissance est après la date. Cap mort d'un rachat (analysis/roster_core.js:buyoutOf, décision du 2026-12-01).
  function ageOn(birth, date) {
    var b = String(birth == null ? '' : birth), d = String(date == null ? '' : date), re = /^\d{4}-\d{2}-\d{2}$/;
    if (!re.test(b) || !re.test(d)) return null;
    var a = +d.slice(0, 4) - +b.slice(0, 4) - (d.slice(5) < b.slice(5) ? 1 : 0);
    return a < 0 ? null : a;   // naissance après la date : null (DATEDIF donne #NUM!)
  }

  // Date de référence « sous contrat » d'une saison (année de début y) : le 15 octobre, ou la date du premier match si elle est plus tôt
  // (décision du 2026-11-16, unifiée le 2026-12-01). first : date du premier match du calendrier (AAAA-MM-JJ) ou null.
  // Seule définition : Début de saison (season/screens_cfg.js:refDate) et Contrats (analysis/roster_core.js:contractGrid().nFirst).
  function contractRefDate(y, first) { var d = y + '-10-15'; return first && first < d ? first : d; }
  // Saison d'une date (année de début) : l'année à partir du 16 septembre, sinon l'année précédente (décision du 2026-12-13 :
  // la saison 2024-25 va du 2024-09-16 au 2025-09-15 — saison, séries, repêchage, saison morte). first : 1re saison de la
  // franchise ; une date d'avant le 16 septembre de cette saison y est classée. Seule règle en JS (jumelle SQL : ft_private.season_of).
  function seasonOf(d, first) {
    if (!d) return null; var s = String(d), y = +s.slice(0, 4), r = s.slice(5, 10) >= '09-16' ? y : y - 1, f = num(first);
    return f !== null && r < f ? f : r;
  }
  // Bornes de la saison y : { from, to } (AAAA-MM-JJ). first : 1re saison de la franchise (from = null, sans borne de début).
  function seasonWindow(y, first) { var f = num(first); return { from: f !== null && +y <= f ? null : y + '-09-16', to: (+y + 1) + '-09-15' }; }
  // Année de contrat d'une date : l'année à partir du 1er juillet, sinon l'année précédente (contrats : début, échéance, droits ;
  // inchangée le 2026-12-13). Jumelle SQL : ft_private.contract_year_of.
  function contractYearOf(d) { if (!d) return null; var s = String(d), y = +s.slice(0, 4); return +s.slice(5, 7) >= 7 ? y : y - 1; }
  // Dernière saison d'un contrat = échéance, glissement d'un contrat d'entrée compris : saison de planned_end_on si connue,
  // sinon 1re saison + années − 1 (saisie, glissement décidé plus tard). Non bornée au départ du joueur (≠ ft_private.contract_end_on).
  // c : { first_season, years, planned_end_on }. Seule règle en JS ; jumelle SQL : ft_private.contract_last_season (migration 106).
  function contractEnd(c) {
    if (!c) return null;
    if (c.planned_end_on) return contractYearOf(c.planned_end_on);
    var f = num(c.first_season), y = num(c.years);
    return f === null || y === null ? null : f + y - 1;
  }
  // Saisons d'un contrat = de la 1re saison à contractEnd (glissement compris) ; [] si 1re saison ou fin inconnues. Seule règle en JS.
  function contractSeasons(c) {
    var f = c ? num(c.first_season) : null, l = contractEnd(c), out = [];
    if (f === null || l === null) return out;
    for (var s = f; s <= l; s++) out.push(s);
    return out;
  }
  // Saisons d'un contrat AVEC L'ÉQUIPE (comme v_contract_year_level) : saisons de contractSeasons gardées si la fin effective
  // (least(fin prévue, premier départ depuis la signature)) est au plus tôt le 1er octobre de la saison et l'arrivée avant le
  // 20 avril suivant. stints : séjours du joueur [{ acquired_on, departed_on }]. Jumelles JS (seules en JS) de
  // ft_private.contract_departure, contract_end_on (55), contract_arrival et season_counted à 3 arguments (55, 60) : E21.
  function contractEndOn(stints, signed, planned) {
    var dep = null;
    (stints || []).forEach(function (x) { if (x.departed_on && signed && x.departed_on >= signed && (!x.acquired_on || !planned || x.acquired_on <= planned) && (dep === null || x.departed_on < dep)) dep = x.departed_on; });
    return dep !== null && (!planned || dep < planned) ? dep : (planned || null);
  }
  function contractArrival(stints, signed, endOn) {
    var best = null;
    (stints || []).forEach(function (x) { if ((!x.departed_on || !signed || x.departed_on >= signed) && (!x.acquired_on || !endOn || x.acquired_on <= endOn) && (best === null || (x.acquired_on || '') < (best.acquired_on || ''))) best = x; });
    return best ? best.acquired_on || null : null;
  }
  function seasonCounted(endOn, arrival, season) { return (!endOn || endOn >= season + '-10-01') && (!arrival || arrival < (season + 1) + '-04-20'); }
  function contractTeamSeasons(c, stints) {
    var end = contractEndOn(stints, c.signed_on, c.planned_end_on), arr = contractArrival(stints, c.signed_on, end);
    return contractSeasons(c).filter(function (s) { return seasonCounted(end, arr, s); });
  }
  var api = { num: num, isDate: isDate, okDate: okDate, seasonOf: seasonOf, seasonWindow: seasonWindow, contractYearOf: contractYearOf, contractEnd: contractEnd, contractSeasons: contractSeasons, seasonCounted: seasonCounted, contractTeamSeasons: contractTeamSeasons, ageAtDec31: ageAtDec31, ageOn: ageOn, contractRefDate: contractRefDate, svPct: svPct, careerSvPct: careerSvPct, fmtSvPct: fmtSvPct, parseSvPct: parseSvPct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTSTATS = api;
})(typeof window !== 'undefined' ? window : this);

;/* Taille, poids et montants : conversion, mise en forme et lecture d'une saisie, communes à toutes les pages (testable avec Node).
 * Montants : money() et parseMoney() (dollars entiers stockés ; « 8 500 000 $ » / « $8,500,000 »), seule définition depuis le 2026-12-06.
 * Stockage : pouces (height_in) et livres (weight_lb) ; affichage : cm et kg en français, pieds-pouces et livres en anglais
 * (CONVENTIONS, décision du 2026-11-26). Seule définition (décision du 2026-12-02) : fiche (cards_ui), Effectif (events_ui),
 * Repêchage et Effectif de départ (screens_cfg), Analyse (history_ui). Plage plausible d'une taille : 60 à 84 pouces (2026-11-16). */
(function (root) {
  var IN_CM = 2.54, LB_KG = 0.45359237, H_MIN = 60, H_MAX = 84;
  function isNum(v) { return v !== '' && v != null && !isNaN(v); }
  // pouces → cm ('h'), livres → kg ('w') ; null reste null
  function toMetric(kind, v) { return !isNum(v) ? null : kind === 'h' ? +v * IN_CM : +v * LB_KG; }
  function fromMetric(kind, v) { return !isNum(v) ? null : kind === 'h' ? +v / IN_CM : +v / LB_KG; }
  function round(v, dec) { var f = Math.pow(10, dec || 0); return Math.round(v * f) / f; }
  // pieds et pouces, l'arrondi au dixième (dec 1) ou au pouce (dec 0) fait avant de séparer
  function heightParts(inches, dec) { var r = round(+inches, dec), ft = Math.floor(r / 12); return { ft: ft, in: round(r - ft * 12, dec) }; }
  // « 6'2 » (grilles de saisie, données des pages)
  function ftinText(inches) { if (!isNum(inches)) return ''; var p = heightParts(inches, 0); return p.ft + "'" + p.in; }
  // taille affichée : français, cm arrondis à dec ; anglais, « 6'2 » (style 'input') ou « 6′ 1,6″ » (style 'text', nf : mise en forme des nombres)
  function fmtHeight(inches, lang, o) {
    o = o || {}; if (!isNum(inches)) return '';
    var dec = o.dec || 0, nf = o.nf || function (x, d) { return String(round(x, d)); };
    if (lang === 'fr') return nf(round(toMetric('h', inches), dec), dec);
    if (o.style === 'text') { var p = heightParts(inches, dec); return p.ft + '′ ' + nf(p.in, dec) + '″'; }
    return ftinText(inches);
  }
  // poids affiché : français, kg ; anglais, livres ; arrondis à dec
  function fmtWeight(lb, lang, o) {
    o = o || {}; if (!isNum(lb)) return '';
    var dec = o.dec || 0, nf = o.nf || function (x, d) { return String(round(x, d)); };
    return nf(round(lang === 'fr' ? toMetric('w', lb) : +lb, dec), dec);
  }
  // saisie d'une taille → pouces ; '' (vide) ; false (illisible). Pieds-pouces dans les deux langues (' ’ ′ - ou espace, " ” ″ '' facultatif) ;
  // sinon un nombre (virgule acceptée) : en français, cm (ou mètres sous 3 : 1,88 = 188 cm), en anglais, pouces.
  function parseHeight(str, lang) {
    var s = String(str == null ? '' : str).trim(); if (s === '') return '';
    var m = /^(\d)\s*(?:'|’|′|-|\s)\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:"|''|”|″)?$/.exec(s);
    if (m) return +m[1] * 12 + parseFloat(m[2].replace(',', '.'));
    if (!/^\d+(?:[.,]\d+)?$/.test(s)) return false;
    var n = parseFloat(s.replace(',', '.'));
    if (lang === 'fr' && n < 3) n = n * 100;   // français : moins de 3 = mètres (1,88 → 188 cm ; décision du 2026-12-02)
    return lang === 'fr' ? fromMetric('h', n) : n;
  }
  // saisie d'un poids → livres ; '' ; false. Un nombre seul (espaces et virgule acceptées), kg en français.
  function parseWeight(str, lang) {
    var s = String(str == null ? '' : str).replace(/[\s  ]/g, ''); if (s === '') return '';
    if (!/^\d+(?:[.,]\d+)?$/.test(s)) return false;
    var n = parseFloat(s.replace(',', '.'));
    return lang === 'fr' ? fromMetric('w', n) : n;
  }
  function heightInRange(inches) { return !isNum(inches) || (+inches >= H_MIN && +inches <= H_MAX); }

  // ---- Montants (dollars entiers) : seule mise en forme et seule lecture d'une saisie, consultation et saisie (Gabriel, 2026-12-06) ----
  // Français : « 8 500 000 $ » (espaces insécables), abrégé « 14,3 M $ » ; anglais : « $8,500,000 », abrégé « $14.3M ». Négatif : « −8 500 000 $ » / « −$8,500,000 ».
  var NB = ' ';
  // chiffres groupés par 3, d décimales fixes (arrondies), selon la langue ; x ≥ 0
  function digits(x, d, lang) {
    var s = (+x).toFixed(d || 0), p = s.split('.'), g = lang === 'en' ? ',' : NB;
    return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, g) + (p[1] ? (lang === 'en' ? '.' : ',') + p[1] : '');
  }
  // v : dollars ; null, '' ou illisible → o.empty (« — » par défaut : non suivi, jamais 0).
  // o.abbr : true = abrégé (k sous un million, M au-delà, une décimale au plus, comme les graphiques) ; 'M' = toujours en millions.
  // o.dec : décimales fixes de l'abrégé (sinon au plus une, « 14 M $ » plutôt que « 14,0 M $ ») ; o.sign : « + » devant un positif ;
  // o.sym === false : nombre seul, groupé selon la langue (libellé qui porte déjà le $).
  function money(v, lang, o) {
    o = o || {}; if (!isNum(v)) return o.empty != null ? o.empty : '—';
    var en = lang === 'en', n = +v, a = Math.abs(n), body, suf = '';
    if (o.abbr) {
      var div = o.abbr === 'M' || a >= 1e6 ? 1e6 : a >= 1e3 ? 1e3 : 1, d = o.dec != null ? o.dec : 1, q = round(a / div, d);
      if (div === 1e3 && q >= 1000 && o.dec == null) { div = 1e6; q = round(a / div, d); }   // 999 950 → « 1 M », pas « 1000 k »
      body = digits(q, d, lang); if (o.dec == null) body = body.replace(/[.,]0+$/, '');
      suf = div === 1e6 ? (en ? 'M' : NB + 'M') : div === 1e3 ? (en ? 'K' : NB + 'k') : '';
    } else body = digits(Math.round(a), 0, lang);
    var zero = !/[1-9]/.test(body), sg = zero ? '' : n < 0 ? '−' : o.sign ? '+' : '';
    if (o.sym === false) return sg + body + suf;
    return en ? sg + '$' + body + suf : sg + body + suf + NB + '$';
  }
  // saisie d'un montant → dollars (arrondis à l'unité) ; '' (vide) ; NaN (illisible). Acceptés dans les deux langues : 8500000, 8 500 000,
  // 8,500,000, 8 500 000 $, $8,500,000 (espaces normales, insécables ou fines ; $ devant ou derrière ; − ou - devant).
  // Une virgule hors groupes de 3 chiffres est décimale en français (2,5) et refusée en anglais ; le point est décimal.
  function parseMoney(str, lang) {
    var s = String(str == null ? '' : str).replace(/[\s   $]/g, '').replace(/^[−–]/, '-');
    if (s === '') return '';
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');   // virgule des milliers (format anglais), acceptée aussi en français
    else if (s.indexOf(',') >= 0) { if (lang === 'en' || (s.match(/,/g) || []).length > 1 || s.indexOf('.') >= 0) return NaN; s = s.replace(',', '.'); }
    return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Math.round(+s) : NaN;
  }
  // nombre affiché selon la langue (fr-CA, en-CA), d décimales fixes ; null ou illisible → « — » (non suivi).
  // Forme commune des copies locales nf(x, d) de cards_ui, records_ui, league_ui, analysis_ui et draft_views.
  function nf(x, d, lang) { if (x == null || isNaN(x)) return '—'; d = d || 0; return new Intl.NumberFormat(lang === 'en' ? 'en-CA' : 'fr-CA', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x); }
  // TOI par match (minutes décimales) → « m:ss » : formule de l'Excel (SeasonStats_S!Q, PlayoffsStats_S!Q, _Helper_PlayerHighlights_S!T),
  // ROUNDDOWN(x,0) & ":" & TEXT(ROUND((x - ROUNDDOWN(x,0)) * 60, 0), "00"), avec l'arithmétique de l'Excel (15 chiffres significatifs, d'où
  // toPrecision(15)) : 1211 lignes sur 1211 concordent (stats-validator, 2026-12-13). Les demi-secondes exactes suivent le bruit de l'Excel
  // (1137/72 → 15:48, 1982/80 → 24:46). 60 secondes passent à la minute suivante (« 17:00 », jamais « 16:60 »). Seule définition depuis le 2026-12-13.
  function mmss(m) { if (m == null || m === '' || isNaN(m)) return '—'; var x = +m, mm = Math.floor(x), s = Math.round(Number(((x - mm) * 60).toPrecision(15))); if (s === 60) { mm++; s = 0; } return mm + ':' + String(s).padStart(2, '0'); }
  var api = { mmss: mmss, toMetric: toMetric, heightParts: heightParts, ftinText: ftinText,
              fmtHeight: fmtHeight, fmtWeight: fmtWeight, parseHeight: parseHeight, parseWeight: parseWeight, heightInRange: heightInRange,
              money: money, parseMoney: parseMoney, nf: nf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTUNITS = api;
})(typeof window !== 'undefined' ? window : this);

;/* Petit client Supabase sans dépendance : connexion par courriel, lecture, écriture, comptage. Utilise seulement fetch. */
(function (root) {
  // Tables propres à une franchise : chaque lecture et chaque modification est filtrée sur la franchise active (franchise_id).
  var SCOPED = ['v_retirement_honors_before', 'v_league_player_honors', 'player', 'player_stint', 'skater_season_stats', 'goalie_season_stats', 'team_season_stats', 'standing', 'playoff_series', 'award_win', 'all_star_selection',
    'stanley_cup_result', 'stanley_cup_member', 'salary_cap_season', 'contract', 'offer_sheet', 'offer_sheet_pick', 'data_issue', 'trade', 'roster_move',
    'player_rating', 'schedule_game', 'position_change', 'role_assignment', 'draft_pick_initial', 'opening_dead_cap', 'draft_pick_value', 'draft_pick', 'draft_lottery', 'draft_top3', 'retirement', 'franchise_league_team',
    'historical_award_counts', 'v_contract_year_level', 'hr_job', 'v_player_career',
    'nhl_career_record', 'record_threshold', 'team_rating_param', 'team_rating_weight', 'v_skater_season', 'v_goalie_season', 'v_team_season', 'v_skater_career',
    'v_goalie_career', 'v_team_career', 'v_radar_goalie', 'v_radar_thresholds_goalie', 'hall_of_fame',   // migration 84 (86 : hall_of_fame) ; nhl_career_record_ref est globale (sans franchise_id)
    // vues des fiches (migrations 85 à 87) : sans ce filtre, chaque vue calculait toutes les franchises du compte et mélangeait leurs lignes
    'v_skater_season_rates', 'v_skater_career_rates', 'v_radar_skater_score', 'v_radar_thresholds_skater', 'v_radar_goalie_score', 'v_skater_record_compare',
    'v_goalie_record_compare', 'v_skater_gp_streak', 'v_player_durability_season', 'v_player_durability', 'v_player_contract_season', 'v_player_contract_summary',
    'v_player_role_season', 'v_player_role_summary', 'v_player_draft_result', 'v_player_awards', 'v_player_season_profile', 'v_team_league_compare',
    'v_team_season_hist', 'v_player_season_peak', 'v_team_season_peak', 'v_team_injury_season', 'v_card_cache_status', 'v_player_status', 'v_player_draft_team',
    'league_season_hist', 'cup_final_hist',   // 91 : statut (Records de l'équipe) ; 94 : équipe de repêchage ; 109 : classement réel de la ligue ; v_season_scope et v_ref_player_main_team (138) sont globales
    'v_start_roster_candidate', 'v_start_roster_copied',   // 114 : copie depuis l'historique (Effectif de départ)
    'draft_success_rate', 'historical_award_player'];   // 2026-12-14 : ont un franchise_id (db/85) mais étaient lues sans filtre (barèmes de deux franchises mêlés)
  // Tables enfants sans franchise_id : filtrées par leur parent (embarqué vide de PostgREST, « parent!inner() »)
  var CHILD = { contract_year: 'contract', trade_asset: 'trade' };
  var SCOPED_SET = {}; SCOPED.forEach(function (t) { SCOPED_SET[t] = 1; });
  // Ajoute le filtre de la franchise active à une requête PostgREST (select=… ; filtres…). fid absent : erreur, jamais de lecture sans filtre.
  function scopeQuery(table, query, fid, forRead) {
    var q = query || '';
    if (!SCOPED_SET[table] && !CHILD[table] && table !== 'team') return q;
    if (fid == null && table === 'team') return q ? q + '&owner_franchise_id=is.null' : 'owner_franchise_id=is.null';
    if (fid == null) { var e = new Error('no active franchise'); e.code = 'FT_NO_FRANCHISE'; throw e; }
    var add;
    if (SCOPED_SET[table]) add = 'franchise_id=eq.' + fid;
    else if (CHILD[table]) {
      if (!forRead) return q;          // modification d'une table enfant : elle vise des ids de parent déjà filtrés par franchise (et la RLS)
      add = CHILD[table] + '.franchise_id=eq.' + fid;
      q = /(^|&)select=/.test(q) ? q.replace(/(^|&)select=([^&]*)/, function (m, a, cols) { return a + 'select=' + cols + ',' + CHILD[table] + '!inner()'; }) : 'select=*,' + CHILD[table] + '!inner()' + (q ? '&' + q : '');
    } else add = 'or=(owner_franchise_id.is.null,owner_franchise_id.eq.' + fid + ')';      // équipes de la LNH + équipes personnalisées de cette franchise
    return q ? q + '&' + add : add;
  }
  var READ_TIMEOUT_MS = 45000;
  function makeClient(cfg, storage, fetchFn) {
    var f = fetchFn || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    var base = String(cfg.url).replace(/\/+$/, ''), session = null, fid = null;
    try { session = JSON.parse((storage && storage.get('ft_session')) || 'null'); } catch (e) { session = null; }
    function save() { try { storage && storage.set('ft_session', JSON.stringify(session)); } catch (e) { /* ignore */ } }
    function now() { return Math.floor(Date.now() / 1000); }
    function headers(extra, asAnon) {
      var tok = !asAnon && session && session.access_token ? session.access_token : cfg.key;
      return Object.assign({ apikey: cfg.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, extra || {});
    }
    function msg(j, status) { return (j && (j.message || j.error_description || j.msg || j.hint)) || ('HTTP ' + status); }
    function pspan(n) { var P = typeof FTPERF !== 'undefined' ? FTPERF : root.FTPERF; return P ? P.span(n) : function () {}; }
    async function auth(path, body) {
      var done = pspan(path.indexOf('refresh') >= 0 ? 'connexion (jeton)' : 'connexion');
      try { return await auth0(path, body); } finally { done(); }
    }
    async function auth0(path, body) {
      // connexion ou jeton sans réponse (réseau coupé) : abandon après le délai des lectures, comme une lecture ; sinon toutes les lectures
      // qui attendent le nouveau jeton (ensure) restaient en « Chargement » sans fin (2026-12-09)
      var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ac ? setTimeout(function () { ac.abort(); }, cfg.readTimeoutMs || READ_TIMEOUT_MS) : null, r, j;
      try {
        r = await f(base + '/auth/v1/' + path, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac ? ac.signal : undefined });
        j = await r.json().catch(function () { return {}; });
      } catch (e) {
        if (ac && ac.signal.aborted) { var te = new Error('timeout'); te.code = 'FT_TIMEOUT'; throw te; }
        throw e;
      } finally { if (timer) clearTimeout(timer); }
      if (!r.ok) { var e = new Error(msg(j, r.status)); e.status = r.status; throw e; }
      return j;
    }
    function setSession(j) { session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: now() + (j.expires_in || 3600), user: j.user }; save(); return session; }
    async function signIn(email, password) { expired = false; return setSession(await auth('token?grant_type=password', { email: email, password: password })); }
    async function refresh() { return setSession(await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token })); }
    // jeton expiré et rafraîchissement refusé : session vidée, la requête échoue avec FT_SESSION_EXPIRED au lieu de partir sans jeton (dette n° 16)
    // un seul rafraîchissement à la fois (2026-12-09) : les lectures parallèles d'un jeton expiré (22 vues d'une fiche, tables d'une page)
    // attendent le même appel ; avant, chacune présentait le même jeton de rafraîchissement, que Supabase n'accepte qu'une fois (rotation)
    var expired = false, refreshing = null;
    async function ensure() {
      if (session && session.expires_at - 60 < now()) {
        // refus du serveur (jeton révoqué) : session vidée, FT_SESSION_EXPIRED ; réseau coupé ou délai : session gardée, l'erreur remonte
        // (la page affiche « Réessayer » ; avant 2026-12-09, une coupure pendant le rafraîchissement déconnectait)
        if (!refreshing) refreshing = refresh().then(function () { refreshing = null; }, function (e) { refreshing = null; if (e && e.status) { session = null; save(); expired = true; } throw e; });
        try { await refreshing; } catch (e) { if (!(e && e.status)) throw e; var x = new Error('session expired'); x.code = 'FT_SESSION_EXPIRED'; throw x; }
      }
    }
    // Déconnexion : la session est vidée tout de suite (la page n'attend pas), puis le serveur révoque le jeton de rafraîchissement de CET
    // appareil (scope=local : les autres appareils restent connectés). Réseau coupé ou jeton déjà expiré : sans effet, la session locale est
    // vidée quand même (2026-12-16, durcissement avant les testeurs : avant, le jeton restait valide sur un ordinateur partagé).
    function signOut() {
      var tok = session && session.access_token; session = null; save();
      if (!tok || !f) return Promise.resolve(false);
      try {
        return Promise.resolve(f(base + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + tok } }))
          .then(function (r) { return !!(r && r.ok); }, function () { return false; });
      } catch (e) { return Promise.resolve(false); }
    }
    // Requêtes simultanées limitées (cfg.concurrency, 16 par défaut) : les suivantes attendent dans une file, dans l'ordre d'arrivée.
    // 16 et non 6 (dette n° 30, 2026-12-08) : Supabase répond en HTTP/2 (une connexion, requêtes en parallèle) ; 6 imitait la limite
    // de HTTP/1.1 et allongeait le premier chargement d'un tiers (banc connect/perf_server.js avec H2 : Records 3,1 → 1,9 s)
    var LIMIT = cfg.concurrency || 16, active = 0, queue = [];
    function acquire() { if (active < LIMIT) { active++; return Promise.resolve(); } return new Promise(function (res) { queue.push(res); }); }
    function release() { var next = queue.shift(); if (next) next(); else active--; }
    async function rest(method, path, opts) {
      await acquire();
      try { return await rest0(method, path, opts); } finally { release(); }
    }
    async function rest0(method, path, opts) {
      opts = opts || {}; await ensure();
      // lecture sans réponse après READ_TIMEOUT_MS (réseau mobile coupé, onglet mis en veille) : abandonnée, pour que la page affiche
      // « Réessayer » au lieu d'un chargement sans fin (2026-12-08). Jamais une écriture : abandonnée côté navigateur, elle pourrait être faite quand même.
      // opts.read : fonction RPC en lecture seule (ft_card_parts), abandonnée comme une lecture ; opts.timeoutMs : délai propre à cet appel
      var isRead = method === 'GET' || !!opts.read;
      var ac = isRead && typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ac ? setTimeout(function () { ac.abort(); }, opts.timeoutMs || cfg.readTimeoutMs || READ_TIMEOUT_MS) : null, r, text;
      try {
        r = await f(base + '/rest/v1/' + path, { method: method, headers: headers(opts.headers, opts.anon), body: opts.body === undefined ? undefined : JSON.stringify(opts.body), signal: ac ? ac.signal : undefined });
        text = await r.text();
      } catch (e) {
        if (ac && ac.signal.aborted) { var te = new Error('timeout'); te.code = 'FT_TIMEOUT'; throw te; }
        throw e;
      } finally { if (timer) clearTimeout(timer); }
      var j = null; try { j = text ? JSON.parse(text) : null; } catch (e) { j = null; }
      if (!r.ok) {
        var err = new Error(msg(j, r.status)); err.status = r.status; err.code = j && j.code; err.hint = j && j.hint || null;
        // détail de la base (migration 71 : JSON des homonymes, raison du refus) : objet si c'est du JSON, sinon le texte
        var dt = j && j.details; if (typeof dt === 'string') { try { dt = JSON.parse(dt); } catch (x) { /* texte libre */ } } err.details = dt == null ? null : dt;
        throw err;
      }
      return { data: j, range: r.headers && r.headers.get ? r.headers.get('content-range') : null };
    }
    // nombre de lignes visibles pour l'utilisateur courant (ou pour un visiteur anonyme)
    async function count(table, opts) {
      // compte de la franchise active (plusieurs franchises par compte, migration 75) ; anonyme (contrôle de fuite) : sans filtre
      var q = 'select=*'; if (!(opts && opts.anon) && fid != null) q = scopeQuery(table, q, fid, true);
      var res = await rest('GET', encodeURIComponent(table) + '?' + q + '&limit=1', { headers: { Prefer: 'count=exact' }, anon: opts && opts.anon });
      var m = /\/(\d+)$/.exec(res.range || ''); return m ? +m[1] : (res.data ? res.data.length : 0);
    }
    // table de franchise lue ou écrite sans franchise active : on la choisit d'abord (jamais de requête sans filtre)
    function needsScope(table) { return !!(SCOPED_SET[table] || CHILD[table] || table === 'team'); }
    // page Franchise sans franchise active (pick, plusieurs franchises et aucune choisie) : aucune lecture de table de franchise (rien à lire),
    // et toute écriture vers une table de franchise est refusée (FT_PICK_FRANCHISE) au lieu de partir sans filtre (défaut du 2026-12-16)
    async function ready(table, write) {
      if (fid == null && pick && needsScope(table)) { if (write) throw pickError(null, null); return table === 'team'; }
      if (fid == null && needsScope(table)) await resolveFranchise();
      return fid != null || table === 'team' || !needsScope(table);
    }
    // Lit toutes les lignes (Supabase limite chaque réponse, 1000 lignes par défaut).
    // opts.count : grosse table ; le total (count=exact) est demandé sur la première page, puis les pages suivantes partent en parallèle.
    // Sans opts.count : aucun comptage ; une page pleine fait lire la suite, page après page.
    async function selectAll(table, query, opts) {
      if (!(await ready(table))) return [];                 // le compte n'a aucune franchise : rien à lire
      return selectAllAs(table, query, opts, fid);
    }
    // Lecture seule d'une franchise du compte SANS la rendre active (export, page Franchise) : même filtre, autre franchise ; aucune écriture possible
    function readerFor(id) { if (id == null) { var e = new Error('no franchise'); e.code = 'FT_NO_FRANCHISE'; throw e; } return { franchiseId: function () { return id; }, selectAll: function (table, query, opts) { return selectAllAs(table, query, opts, id); } }; }
    async function selectAllAs(table, query, opts, sfid) {
      // opts.allTeams : base sans team.owner_franchise_id (migration 38 absente), donc sans équipe personnalisée : aucun filtre sur team
      query = opts && opts.allTeams && table === 'team' ? query : scopeQuery(table, query, sfid, true);
      var pageSize = 1000, url = function (off) { return encodeURIComponent(table) + '?' + (query ? query + '&' : '') + 'limit=' + pageSize + '&offset=' + off; };
      var tmo = opts && opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : {};   // délai propre à cette lecture (fiches : live_data.js:loadParts)
      var countIt = !!(opts && opts.count), first = await rest('GET', url(0), countIt ? { headers: { Prefer: 'count=exact' }, timeoutMs: tmo.timeoutMs } : tmo);
      var out = first.data || [], m = /\/(\d+)$/.exec(first.range || ''), total = countIt && m ? +m[1] : null, step = out.length;
      if (total !== null && step && out.length < total) {
        var offs = []; for (var o = step; o < total; o += step) offs.push(o);
        var pages = await Promise.all(offs.map(function (off) { return rest('GET', url(off), tmo).then(function (r) { return r.data || []; }); }));
        pages.forEach(function (rows) { out = out.concat(rows); });
      }
      // suite page après page : page pleine sans total connu, ou lecture parallèle incomplète
      for (var guard = 0; guard < 200 && out.length && (total !== null ? out.length < total : out.length % step === 0 && out.length >= pageSize); guard++) {
        var more = (await rest('GET', url(out.length), tmo)).data || []; if (!more.length) break; out = out.concat(more);
        if (total === null && more.length < step) break;
      }
      return out;
    }
    async function select(table, query) { if (!(await ready(table))) return []; query = scopeQuery(table, query, fid, true); return (await rest('GET', encodeURIComponent(table) + (query ? '?' + query : ''))).data; }
    // écriture : chaque ligne d'une table de franchise doit porter la franchise active (jamais une autre)
    function checkRows(table, rows) {
      if (!SCOPED_SET[table]) return rows;
      if (fid == null) { var e = new Error('no active franchise'); e.code = 'FT_NO_FRANCHISE'; throw e; }
      (Array.isArray(rows) ? rows : [rows]).forEach(function (r) {
        if (r.franchise_id == null) r.franchise_id = fid;
        else if (String(r.franchise_id) !== String(fid)) { var e2 = new Error('franchise_id ' + r.franchise_id + ' ≠ franchise active ' + fid); e2.code = 'FT_WRONG_FRANCHISE'; throw e2; }
      });
      return rows;
    }
    // PATCH ou DELETE sur une table de franchise : le filtre de la franchise active est ajouté
    function scopeFilter(table, filter) { return SCOPED_SET[table] ? scopeQuery(table, filter, fid, false) : filter; }
    async function upsert(table, rows, onConflict) { await ready(table, true); checkRows(table, rows); return rest('POST', encodeURIComponent(table) + (onConflict ? '?on_conflict=' + onConflict : ''), { headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: rows }); }
    async function insert(table, rows, opts) {
      await ready(table, true); checkRows(table, rows);
      var ret = opts && opts.returning;
      var res = await rest('POST', encodeURIComponent(table), { headers: { Prefer: ret ? 'return=representation' : 'return=minimal' }, body: rows });
      return ret ? res.data : res;
    }
    async function remove(table, filter) { await ready(table, true); if (SCOPED_SET[table] && fid == null) throw new Error('no active franchise'); return rest('DELETE', encodeURIComponent(table) + '?' + scopeFilter(table, filter), { headers: { Prefer: 'return=minimal' } }); }
    async function patch(table, filter, body) { await ready(table, true); if (SCOPED_SET[table] && fid == null) throw new Error('no active franchise'); if (SCOPED_SET[table] && body && body.franchise_id != null && String(body.franchise_id) !== String(fid)) throw new Error('franchise_id ≠ franchise active'); return rest('PATCH', encodeURIComponent(table) + '?' + scopeFilter(table, filter), { headers: { Prefer: 'return=minimal' }, body: body }); }
    // Fonction RPC (POST /rest/v1/rpc/<fn>) : un appel = une transaction côté serveur (migration 52 : ft_save_*, ft_apply_batch).
    // p_franchise_id absent ou vide : la franchise active ; une autre valeur est refusée. opts.unscoped : fonction sans franchise (create_franchise…).
    // opts.read : fonction en lecture seule (ft_card_parts, migration 124), abandonnée après le délai comme une lecture ; opts.timeoutMs : ce délai.
    async function rpc(fn, args, opts) {
      var body = Object.assign({}, args || {});
      if (!(opts && opts.unscoped)) {
        if (fid == null) await resolveFranchise();
        if (fid == null) { var e = new Error('no active franchise'); e.code = 'FT_NO_FRANCHISE'; throw e; }
        if (body.p_franchise_id == null) body.p_franchise_id = fid;
        else if (String(body.p_franchise_id) !== String(fid)) { var e2 = new Error('franchise_id ' + body.p_franchise_id + ' ≠ franchise active ' + fid); e2.code = 'FT_WRONG_FRANCHISE'; throw e2; }
      }
      return (await rest('POST', 'rpc/' + encodeURIComponent(fn), { body: body, read: !!(opts && opts.read), timeoutMs: opts && opts.timeoutMs })).data;
    }
    // franchise active : fixée avant toute lecture (live_mount.js) ; mémorisée dans ft_franchise
    // pick : plusieurs franchises, aucune choisie, page qui permet de choisir (page Franchise) ; levé dès qu'une franchise est fixée
    var pick = false;
    function setFranchise(id) { fid = id == null ? null : +id; if (fid != null) pick = false; }
    function stored() { try { return +((storage && storage.get('ft_franchise')) || 0) || null; } catch (e) { return null; } }
    function remember(id) { try { storage && storage.set('ft_franchise', String(id)); } catch (e) { /* ignore */ } }
    // Choisit la franchise active : celle demandée (?franchise=), sinon celle mémorisée, sinon la seule du compte.
    // Plusieurs franchises sans choix : erreur FT_PICK_FRANCHISE ; franchise mémorisée disparue : FT_FRANCHISE_GONE. Aucune franchise : null.
    // opts.allowPick (page Franchise, où l'on choisit) : pas d'erreur, { id: null, list, pick: true } ; la page lit seulement les tables communes.
    function pickError(st, list) { var e = new Error(st != null ? 'franchise ' + st + ' introuvable' : 'aucune franchise active'); e.code = st != null ? 'FT_FRANCHISE_GONE' : 'FT_PICK_FRANCHISE'; e.list = list; return e; }
    async function resolveFranchise(asked, opts) {
      var list = await select('franchise', 'select=id,name,abbreviation&order=id'), ids = list.map(function (f) { return f.id; }), st = stored(), id = null;
      if (asked != null && ids.indexOf(+asked) >= 0) { id = +asked; remember(id); }
      else if (st != null && ids.indexOf(st) >= 0) id = st;
      else if (list.length === 1) { id = list[0].id; remember(id); }
      else if (list.length) { if (opts && opts.allowPick) { fid = null; pick = true; return { id: null, list: list, pick: true }; } throw pickError(st, list); }
      fid = id; pick = false; return { id: id, list: list };
    }
    async function ensureFranchise() { if (fid == null && !pick) await resolveFranchise(); return fid; }
    function chooseFranchise(id) { fid = +id; pick = false; remember(fid); }
    return { signIn: signIn, signOut: signOut, user: function () { return session && session.user; }, signedIn: function () { return !!(session && session.access_token); }, expired: function () { return expired; },
             count: count, select: select, selectAll: selectAll, readerFor: readerFor, upsert: upsert, insert: insert, remove: remove, patch: patch, rest: rest, rpc: rpc,
             setFranchise: setFranchise, chooseFranchise: chooseFranchise, resolveFranchise: resolveFranchise, ensureFranchise: ensureFranchise, storedFranchise: stored, franchiseId: function () { return fid; }, scope: function (table, query) { return scopeQuery(table, query, fid, true); } };
  }
  var api = { makeClient: makeClient, SCOPED: SCOPED, CHILD: CHILD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTSB = api;
})(typeof window !== 'undefined' ? window : this);

;/* Refus des fonctions SQL → message dans la langue de l'écran (dette n° 25, 2026-12-08).
   Chaque refus a un code FTnnn (migrations 120 et 123) et ses paramètres dans e.details (sb.js les relit en objet) ;
   le texte français du serveur ne sert plus qu'au journal. Libellés err.* (db/seed_labels.sql) ; tableau des codes : docs/SCHEMA.md.
   FTERR.text(e, t, opts) : message traduit, ou null si le code n'est pas connu ici (la page garde alors son propre message).
   t(clé) rend le texte d'un libellé ; opts.sl(saison) : libellé d'une saison (2048 → 2048-49), facultatif. */
(function (root) {
  'use strict';
  function fill(s, a) { return String(s).replace(/\{(\d+)\}/g, function (m, i) { var v = a[+i]; return v == null ? '' : String(v); }); }
  // contexte « what » : texte français construit par le SQL à partir d'une liste finie (ux-writer, 2026-12-08) ; inconnu → err.what.generic
  var WHAT = [
    [/^Contrat (\d+)$/, 'err.what.contract'], [/^Mouvement (\d+)$/, 'err.what.move'], [/^Échange (\d+)$/, 'err.what.trade'], [/^Offre (\d+)$/, 'err.what.offer'],
    [/^Choix de départ (\d+)$/, 'err.what.start_pick'], [/^Choix de départ$/, 'err.what.start_picks'], [/^Choix (\d+)$/, 'err.what.pick'],
    [/^Barème, ligne (\d+)$/, 'err.what.scale_row'], [/^Barème$/, 'err.what.scale'],
    [/^Effectif de départ (\d+) \(« (.*) »\)$/, 'err.what.start_roster_named'], [/^Effectif de départ (\d+)$/, 'err.what.start_roster'],
    [/^Joueur « (.*) »$/, 'err.what.player_named'], [/^Joueur$/, 'err.what.player'],
    [/^Annulation de la copie \(« (.*) »\)$/, 'err.what.undo_copy_named'], [/^Annulation de la copie$/, 'err.what.undo_copy'],
    [/^Réinitialisation de la sélection$/, 'err.what.draft_reset'],   // migration 140
    [/^Cap mort de départ (\d+)$/, 'err.what.start_deadcap'], [/^Cap mort de départ$/, 'err.what.start_deadcaps'],   // migration 145
    [/^Opération (\d+) \(.*\)$/, 'err.what.op']];
  var SFX = { 'nouveau joueur': 'new_player', 'élément': 'item', 'choix': 'pick', 'année': 'year', 'clause': 'clause', 'profil': 'profile', 'set': 'set', 'match': 'match', 'séjour': 'stint', 'contrat': 'contract' };
  var FIELD = { 'année de repêchage': 'draft_year', 'année du repêchage': 'draft_year', 'taille (pouces)': 'height', 'poids (livres)': 'weight', 'ronde de repêchage': 'draft_round',
    'rang de repêchage': 'draft_pick', 'numéro': 'jersey', "matchs de la saison de l'arrivée": 'rookie_gp_cur', 'matchs de la saison précédente': 'rookie_gp_prev',
    'année': 'year', 'ronde': 'round', 'rang global': 'overall_pick', 'durée': 'years', 'salaire annuel': 'aav' };
  var BLOCK = { stint: 1, contract: 1, stats: 1, rating: 1, roster_move: 1, position_change: 1, role: 1, trade: 1, offer_sheet: 1, draft_pick: 1, honors: 1, cup: 1, retirement: 1 };   // codes de ft_private.start_copy_blockers (114)
  var GROUP = { F: ['C', 'LW', 'RW'], D: ['LD', 'RD'], G: ['G'] };
  // saisies datées qui closent le repêchage (ft_private.draft_reset_blockers, migration 140 : details.blockers[].table) → écran où on les
  // saisit (groupe › onglet, libellés nav.*) ; seule correspondance, reprise par Repêchage › Sélections (season/screens_cfg.js)
  var DRAFT_TAB = { trade: 'roster.trades', contract: 'roster.contracts', offer_sheet: 'roster.offers', roster_move: 'roster.moves', position_change: 'roster.positions',
    player_stint: 'roster.players', schedule_game: 'preseason.schedule', skater_season_stats: 'stats.skaters', goalie_season_stats: 'stats.goalies', team_season_stats: 'stats.team',
    standing: 'results.standings' };
  function where(table, t) { var x = DRAFT_TAB[table]; if (!x) return table == null ? '' : String(table); var g = x.split('.')[0]; return t('nav.g.' + g) + ' › ' + t('nav.t.' + x); }
  // liste « Effectif › Contrats (2049-07-01), … » des saisies qui bloquent (FT092, état du bouton de Sélections)
  function draftBlockers(list, t) { return (Array.isArray(list) ? list : []).map(function (b) { return where(b && b.table, t) + (b && b.first_on ? ' (' + String(b.first_on).slice(0, 10) + ')' : ''); }).join(', '); }
  function blockers(list, t) { return (Array.isArray(list) ? list : String(list || '').split(',')).filter(Boolean).map(function (b) { b = String(b).trim(); return BLOCK[b] ? t('err.blocker.' + b) : b; }).join(', '); }
  function what(w, t) {
    var s = w == null ? '' : String(w).trim(), sfx = [], m;
    // suffixes « (…) » à la fin, du plus externe au plus profond ; « (« Nom ») » et « (op table) » restent dans le préfixe
    while ((m = /^(.*\S) \(([^()«»]+)\)$/.exec(s)) && SFX[m[2]]) { sfx.unshift(SFX[m[2]]); s = m[1]; }
    var out = null;
    for (var i = 0; i < WHAT.length && out === null; i++) { var x = WHAT[i][0].exec(s); if (x) out = fill(t(WHAT[i][1]), x.slice(1)); }
    if (out === null) return t('err.what.generic');   // absent, nom de table brut ou forme inconnue
    sfx.forEach(function (k) { out = fill(t('err.what_sfx.' + k), [out]); });
    return out;
  }
  function pos(p, t) { return /^(C|LW|RW|LD|RD|G|F|D)$/.test(p || '') ? t('pc.' + p) : p == null ? '' : String(p); }   // valeur inconnue : telle quelle
  function group(g, t) { return (GROUP[g] || []).map(function (p) { return pos(p, t); }).join(', '); }
  function text(e, t, opts) {
    if (!e || !e.code || !/^FT\d{3}$/.test(String(e.code))) return null;
    var c = String(e.code), d = e.details && typeof e.details === 'object' ? e.details : {}, o = opts || {}, sl = o.sl || function (s) { return s; };
    var W = function () { return what(d.what, t); }, L = function (k, a) { return fill(t(k), a || []); };
    switch (c) {
      case 'FT005': return L('err.FT005');
      case 'FT011': return d.color === 3 || d.color === '3' ? L('err.FT011.c3', [d.value]) : null;   // couleurs 1 et 2 : libellé de la page Franchise
      case 'FT023': return L('err.FT023', [W()]);
      case 'FT024': return L('err.FT024', [d.count]);
      case 'FT026': return L('err.FT026', [W(), t('err.kind.' + ({ player: 1, stint: 1, contract: 1, offer_sheet: 1, roster_move: 1, trade: 1, draft_pick: 1 }[d.kind] ? d.kind : 'other'))]);
      case 'FT027': return d.team != null ? L('err.FT027.code', [W(), d.team]) : L('err.FT027', [W()]);
      case 'FT029': return L('err.FT029', [d.team]);
      case 'FT030': return L('err.FT030', [d.divisions, d.min]);
      case 'FT031': return L('err.FT031', [d.full_name, d.birth_date]);
      case 'FT032': return L('err.FT032', [d.what != null ? W() : d.full_name || t('err.what.generic'), d.legacy_key]);
      case 'FT033': return L('err.FT033', [W(), d.full_name, t('err.tab.' + (d.table === 'retirement' ? 'retirement' : 'all_star_selection')), sl(d.season)]);
      case 'FT034': return { duplicate: 1, stint_exists: 1, twin: 1 }[d.reason] ? L('err.FT034.' + d.reason) : null;
      case 'FT037': return L('err.FT037', [W(), pos(d.value, t)]);
      case 'FT038': return L('err.FT038', [W(), group(d.group, t)]);
      case 'FT039': return L('err.FT039', [W(), pos(d.position, t), group(d.group, t)]);
      case 'FT040': case 'FT062': return L('err.' + c, [W(), d.value]);
      // « cote OA » : ft_save_events_rated (migration 130, « OA début » d'un joueur acquis en cours d'année) → nom de la colonne (stat.oa_start)
      case 'FT043': return L('err.FT043', [W(), FIELD[d.field] ? t('err.field.' + FIELD[d.field]) : d.field === 'cote OA' ? t('stat.oa_start') : (d.field || ''), d.value, d.min, d.max]);
      // offre hostile (migration 125, 2026-12-09) : clé à part, le gabarit « un nouveau {1} » ne s'accorde pas
      case 'FT086': return d.kind === 'offer_sheet' ? L('err.FT086.offer_sheet', [W()]) : L('err.FT086', [W()]);
      case 'FT050': return d.kind === 'offer_sheet' ? L('err.FT050.offer_sheet', [W()]) : L('err.FT050', [W(), t('err.kind.' + (d.kind === 'roster_move' ? 'roster_move' : 'contract'))]);
      case 'FT051': return L('err.FT051.' + ({ roster_move: 1, offer_sheet: 1 }[d.kind] ? d.kind : 'contract'), [W()]);
      case 'FT058': case 'FT063': return L('err.' + c, [W(), d.date, d.from, d.to]);
      case 'FT064': case 'FT065': return L('err.' + c, [W(), d.date, d.from]);
      case 'FT068': return L('err.FT068', [blockers(d.blockers, t)]);
      case 'FT071': case 'FT072': return L('err.' + c, [W(), sl(d.season)]);
      case 'FT078':   // cas précis (migration 123 : details.case), sinon message général ; valeur absente → « vide », comme le serveur
        var V = function (v) { return v == null || v === '' ? t('err.empty') : v; };
        if (d.case === 'franchise') return L('err.FT078.franchise', [W()]);
        if (d.case === 'round' || d.case === 'year' || d.case === 'team') return L('err.FT078.' + d.case, [W(), V(d[d.case])]);
        if (d.case === 'not_own') return L('err.FT078.not_own', [W(), V(d.team), V(d.year), V(d.round)]);
        return L('err.FT078', [W(), d.year, d.round, d.team]);
      case 'FT079': return L('err.FT079', [W(), d.year, d.round, d.team]);
      case 'FT089': return L('err.FT089', [W(), String(d.player_key || '').replace(/^[FDG] - /, ''), d.hof_year, d.max_year]);   // migration 132 : année d'intronisation après la fin de la saison en cours
      case 'FT090': return L('err.FT090', [W(), d.hof_year, d.count, d.max]);   // migration 132 : plus de 4 intronisations la même année
      // migration 140 : Repêchage › Sélections, « Réinitialiser la sélection »
      case 'FT091': return L('err.FT091', [W(), d.year, d.draft_year == null ? '?' : d.draft_year]);
      case 'FT092': return L('err.FT092', [W(), d.year, String(d.cutoff || '').slice(0, 10), draftBlockers(d.blockers, t)]);
      case 'FT093': return L('err.FT093', [W(), d.full_name, blockers(d.blockers, t)]);
      case 'FT094': return L('err.FT094', [W(), d.team]);   // migration 141 : équipe d'une offre hostile = ton équipe
      case 'FT095': case 'FT097': case 'FT099': return L('err.' + c, [W()]);   // migration 145 : cap mort de départ (montant, nom, doublon)
      case 'FT096': return L('err.FT096', [W(), d.value, d.max]);              // saisons restantes hors de 1 à max (16 rachat, 8 retenue)
      // migration 150 : contrat lié à son événement ; 154 : fiche d'un joueur historique qui arrive (profile_required) (Transactions, Mouvements, Offres hostiles)
      case 'FT100': return d.reason === 'contract_required' ? L('err.FT100.contract_required', [W()]) : d.reason === 'profile_required' ? L('err.FT100.profile_required', [W(), d.full_name || '']) : d.reason === 'event_only' ? L('err.FT100.event_only', [W(), t('ev.' + d.event), where(d.event === 'offer_sheet' ? 'offer_sheet' : 'roster_move', t)])
        : L('err.FT100.linked_edit', [W(), t('err.kind.' + (d.kind || 'other')), where(d.kind, t)]);
      case 'FT098': return L('err.FT098', [W(), d.value == null ? '' : d.value]);   // type inconnu
      // migration 156 : suppression d'une franchise (page Franchise) — abréviation tapée différente ; importation Hockey-Reference en cours
      case 'FT140': return L('err.FT140', [d.abbreviation == null ? '' : d.abbreviation]);
      case 'FT141': return L('err.FT141', [d.pages_left == null ? '?' : d.pages_left]);
      case 'FT081': return L('err.FT081', [W(), d.value, d.min, d.max]);
      case 'FT082': return L('err.FT082', [W(), d.pick]);
      case 'FT083': return L('err.FT083', [d.band, d.from, d.to == null ? t('err.range_end') : d.to, d.other_band, d.other_from, d.other_to == null ? t('err.range_end') : d.other_to]);
      case 'FT022': case 'FT025': case 'FT028': case 'FT054': case 'FT075': case 'FT087': return L('err.' + c);
    }
    var n = +c.slice(2);
    if (n >= 35 && n <= 88) return L('err.' + c, [W()]);   // codes dont le seul paramètre est le contexte (FT035, FT041, FT044…)
    return null;                                            // FT001 à FT021 : messages propres à la page qui les lève
  }
  var api = { text: text, what: what, where: where, draftBlockers: draftBlockers, blockers: blockers };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTERR = api;
})(typeof window !== 'undefined' ? window : this);

;/* Cache local des tables lues dans Supabase, une entrée par utilisateur et par franchise (IndexedDB dans le navigateur, mémoire dans les tests).
   Entrée : { versions: { table: n }, tables: { table: [lignes] }, at: horodatage }. Les versions viennent de la table data_version :
   au chargement, la page s'affiche depuis le cache, puis seules les tables dont la version a changé sont relues. */
(function (root) {
  var DB = 'ft_cache', STORE = 'franchise', FORMAT = 1;     // FORMAT : à incrémenter si la forme des lignes change (colonnes lues, assembleurs)
  function idbBackend() {
    var idb = null; try { idb = root.indexedDB; } catch (e) { idb = null; }
    if (!idb) return null;
    var dbp = null;
    function open() {
      if (!dbp) dbp = new Promise(function (ok, ko) { var q = idb.open(DB, 1); q.onupgradeneeded = function () { q.result.createObjectStore(STORE); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ko(q.error); }; q.onblocked = function () { ko(new Error('blocked')); }; });
      return dbp;
    }
    function tx(mode, fn) { return open().then(function (db) { return new Promise(function (ok, ko) { var t = db.transaction(STORE, mode), st = t.objectStore(STORE), out; var r = fn(st); if (r) r.onsuccess = function () { out = r.result; }; t.oncomplete = function () { ok(out); }; t.onerror = t.onabort = function () { ko(t.error); }; }); }); }
    return {
      get: function (k) { return tx('readonly', function (st) { return st.get(k); }); },
      put: function (k, v) { return tx('readwrite', function (st) { st.put(v, k); }); }
    };
  }
  function memBackend() { var m = {}; return { get: function (k) { return Promise.resolve(m[k] ? JSON.parse(m[k]) : undefined); }, put: function (k, v) { m[k] = JSON.stringify(v); return Promise.resolve(); }, raw: m }; }
  function make(backend) {
    var be = backend !== undefined ? backend : (root.__ftCacheBackend || idbBackend());     // __ftCacheBackend : cache en mémoire des tests
    function key(user, fid) { return FORMAT + '|' + (user || 'anon') + '|' + fid; }
    return {
      enabled: !!be,
      // { versions, tables } ou null (absent, illisible, ou autre format)
      read: function (user, fid) { if (!be || fid == null) return Promise.resolve(null); return be.get(key(user, fid)).then(function (v) { return v && v.tables ? v : null; }, function () { return null; }); },
      write: function (user, fid, tables, versions) { if (!be || fid == null) return Promise.resolve(); return be.put(key(user, fid), { tables: tables, versions: versions || null, at: Date.now() }).catch(function () { /* quota, navigation privée : sans cache */ }); }
    };
  }
  // tables à relire : version différente ou inconnue (versions null = table data_version absente : tout relire)
  function changed(cached, fresh, names) {
    if (!fresh || !cached) return names.slice();
    return names.filter(function (n) { return !(n in fresh) || !(n in cached) || cached[n] !== fresh[n]; });
  }
  var api = { make: make, memBackend: memBackend, changed: changed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCACHE = api;
})(typeof window !== 'undefined' ? window : this);

;/* Lecture des données depuis Supabase : une lecture paginée de chaque table, puis un assembleur par page qui reconstruit la structure de données de cette page. */
(function (root) {
  // Colonnes lues : seulement celles que les assembleurs utilisent (relevé automatique, voir test_live.js). « big » : plus de 1000 lignes possibles,
  // le total (count=exact) est demandé sur la première page pour lire les suivantes en parallèle ; ailleurs, aucun comptage.
  var TABLES = [
    ['franchise', 'select=id,name,abbreviation,color_primary,color_secondary,color_tertiary,first_season_start_year,current_season_start_year,ui_locale,games_per_season,current_game_date,is_expansion&order=id'],
    ['team', 'select=id,code,name_en,name_fr,is_active,conference,division,color_1,color_2,color_3,franchise_code,logo&order=id'],
    ['player', 'select=id,legacy_key,full_name,position_group,first_name,last_name,origin,birth_date,height_in,weight_lb,handedness,country,draft_year,draft_round,draft_pick,draft_team,position_original,position_secondary_original,position_current,player_type,nhl_id,hr_id&order=id', 1],
    ['skater_season_stats', 'select=id,player_id,season,game_type,origin,manual,position,age,gp,g,a,pts,plus_minus,pim,shots,gwg,ppg,shg,ppp,shp,toi_minutes,fow,fot,hits,blocks,giveaways,takeaways,oa_start,oa_end&order=id', 1],
    ['goalie_season_stats', 'select=id,player_id,season,game_type,origin,manual,gp,w,l,otl,so,saves,shots_against,goals_against,minutes,pim,g,a,oa_start,oa_end&order=id', 1],
    ['team_season_stats', 'select=season,game_type,origin,gp,w,l,t,otl,points,gf,ga,result,rw,row_,ppg,pp_opportunities,shga,ppga,times_shorthanded,shgf,home_w,home_l,home_otl,away_w,away_l,away_otl&order=id'],
    ['label', 'select=key,locale,text,short_text&order=key,locale', 1],
    ['award', 'select=id,code&order=id'],
    ['award_win', 'select=season,award_id,place,player_id,player_key,team_code,stat_value&order=id'],
    ['all_star_selection', 'select=season,team_level,position,player_id,player_key,team_code&order=id'],
    ['roster_move', 'select=id,season,moved_on,player_id,move,injury_return_on,games_missed,waiver_claimed&order=id', 1],
    ['player_stint', 'select=player_id,acquired_on,acquired_via,status_at_acquisition,rookie_gp_current,rookie_gp_previous,jersey_number,departed_on,departed_via&order=player_id,acquired_on', 1],
    ['contract', 'select=id,signed_on,player_id,event_type,contract_type,years,aav,first_season,start_on,end_on,planned_end_on,chl_contract,trade_id,roster_move_id,offer_sheet_id&order=id', 1],   // chl_contract : migration 103 ; planned_end_on (migration 53) : cap mort d'un rachat (roster_core.js:buyoutOf) ; trade_id, roster_move_id, offer_sheet_id : contrat lié à son événement (migration 150)
    ['contract_year', 'select=contract_id,season,clause&order=contract_id,season', 1],
    ['position_change', 'select=id,changed_on,player_id,from_primary,from_secondary,to_primary,to_secondary&order=id'],
    ['trade', 'select=id,traded_on,partner_team_code&order=id'],
    ['trade_asset', 'select=id,trade_id,direction,asset_type,player_id,pick_year,pick_round,pick_original_team_id,retained_salary,retained_years&order=id', 1],
    ['salary_cap_season', 'select=season,cap,floor,player_min,player_max_one_way,player_max_two_way,ahl_exemption,effective_on&order=season'],
    ['standing', 'select=season,overall_rank,team_code,w,l,otl,points,clinch,conference,division,division_rank,draft_rank,gf,ga,home_w,home_l,home_otl,away_w,away_l,away_otl,div_w,div_l,div_otl,conf_w,conf_l,conf_otl,oconf_w,oconf_l,oconf_otl,rw,qp_w,qp_l,qp_otl,clinch_game_no,qp_rw&order=id', 1],   // rw : migration 161 ; qp_w, qp_l, qp_otl, clinch_game_no : migration 163 ; qp_rw : migration 164
    ['draft_top3', 'select=draft_year,pick,team_id,player_name,position,potential&order=draft_year,pick'],
    ['draft_lottery', 'select=draft_year,pick,pre_lottery_rank,team_code&order=draft_year,pick'],
    ['draft_pick', 'select=draft_year,round,original_team_code,overall_pick,selected_player_id,selected_player_key,status&order=id'],
    ['draft_pick_initial', 'select=draft_year,round,original_team_code,owned&order=draft_year,round,original_team_code'],   // choix de départ (Point de départ, Repêchage)
    ['v_contract_year_level', 'select=contract_id,player_id,season,cap_hit,contract_type,chl_eligible&order=contract_id,season', 1],   // chl_eligible : migration 103 ; niveau : analysis/roster_core.js:seasonLevels (migration 104)
    ['role_assignment', 'select=season,slot,player_id&order=id'],
    ['player_rating', 'select=player_id,season,oa&order=player_id,season', 1],
    ['schedule_game', 'select=season,game_no,game_date,opponent_code,is_home,goals_for,goals_against,result_type,clinch_status&order=season,game_no', 1],   // is_home : migration 158 ; résultat : migration 160 ; qualification : migration 163
    ['stanley_cup_result', 'select=season,champion_team_id&order=season'],
    ['retirement', 'select=id,retired_season,player_id,team_code,position,player_key,hof_nominee,hof_year,gp,g,a,plus_minus,w,so,sv_pct,gaa,ms_g05,ms_a075,ms_p1,ms_20g,ms_30g,ms_50g,ms_50p,ms_75p,ms_100p,ms_20w,ms_30w,ms_c30w,ms_40w,ms_wins&order=id'],
    ['playoff_series', 'select=season,round,conference,slot,wins_a,wins_b,team_a_code,team_b_code&order=season,round,conference,slot']];

  // records réels de la LNH, minimums des records et poids de la note d'équipe (migrations 82 à 84 ; lus par les vues de la phase 4e)
  var OPTIONAL_4E = [['nhl_career_record', 'select=position_group,category,rank,player_name,value,status,player_id,manual&order=position_group,category,rank'],
    ['record_threshold', 'select=code,season,playoffs,career_season,career_playoffs,career_season_short,career_playoffs_short&order=code'],
    ['team_rating_param', 'select=grp,substractor,multiplier,addition,global_weight&order=grp'], ['team_rating_weight', 'select=grp,slot,internal_weight&order=grp,slot']];
  var OPTIONAL = OPTIONAL_4E.concat([['franchise_league_team', 'select=team_code,conference,division,active_from,active_to,history_franchise_code,replaces_team_code&order=id'], ['stanley_cup_member', 'select=season,position_group,player_key,player_id&order=season,position_group,sort_order,id', 1], ['historical_award_counts', 'select=award_code,counts'],
    ['v_retirement_honors_before', 'select=retirement_id,award_code,times&order=retirement_id,award_code'],   // migration 131 : honneurs d'avant la franchise des retraités (règle des fiches)
    ['offer_sheet', 'select=id,signed_on,player_id,event_type,compensation,partner_team_code&order=signed_on,id'], ['offer_sheet_pick', 'select=offer_sheet_id,slot,team_code,pick_year,pick_round&order=offer_sheet_id,slot'],
    ['v_player_career', 'select=player_id,first_season,last_season&order=player_id'],   // migration 71 : années de carrière (étiquettes d'homonymes)
    ['draft_pick_value', 'select=overall_pick,value&order=overall_pick'],   // migration 78 : barème de valeur des choix (Repêchage › Analyse)
    ['hall_of_fame', 'select=inducted_year,category,player_name,player_id,origin&order=inducted_year,id']]);   // migration 86 : Temple de la renommée réel d'avant la franchise
  // Fiches (phase 4e, migrations 85 à 87 ; décision du 2026-11-24 : aucune formule en JS) : vues lues seulement par la page Fiches
  // (cards). [vue, clé de tri unique (JS et cards/build_cards_data.py), grande, filtre PostgREST facultatif « col=eq.valeur » (la fiche ne
  // lit que ces lignes)]. Seule liste : build_cards_data.py la relit ici.
  // v_player_season_peak : portée « all » seulement (fiches Patineur et Gardien sans filtre de portée depuis le 2026-11-27 ; deux fois moins de lignes)
  var CARD_VIEWS = [
    ['v_skater_season', 'player_id,game_type,season,position_group', 1], ['v_skater_season_rates', 'player_id,game_type,season,position_group', 1], ['v_skater_career', 'player_id,game_type,scope,position_group', 1],
    ['v_skater_career_rates', 'player_id,game_type,scope,position_group', 1, 'position_group=eq.all'], ['v_goalie_season', 'player_id,game_type,season', 0],
    ['v_goalie_career', 'player_id,game_type,scope', 0], ['v_radar_skater_score', 'player_id,game_type,scope,position_group', 1],
    ['v_radar_thresholds_skater', 'scope,position_group,axis', 0], ['v_radar_goalie', 'player_id,game_type,scope', 0],
    ['v_radar_goalie_score', 'player_id,game_type,scope', 0], ['v_radar_thresholds_goalie', 'game_type,scope,axis', 0],
    ['v_skater_record_compare', 'player_id,game_type,scope', 1], ['v_goalie_record_compare', 'player_id,game_type,scope', 0],
    ['v_skater_gp_streak', 'player_id,season', 1], ['v_player_durability_season', 'player_id,kind,season', 1], ['v_player_durability', 'player_id,kind', 1],
    ['v_player_contract_season', 'player_id,season', 1], ['v_player_contract_summary', 'player_id', 0], ['v_player_role_season', 'player_id,season', 0],
    ['v_player_role_summary', 'player_id,role_code', 0], ['v_player_draft_result', 'player_id', 1], ['v_player_awards', 'player_id,scope,award_code', 0],
    ['v_player_season_profile', 'player_id,kind,season,game_type', 1], ['v_team_season', 'game_type,season', 0], ['v_team_career', 'game_type,scope', 0],
    ['v_team_league_compare', 'season', 0], ['v_team_season_hist', 'game_type,scope,season,measure', 1],
    ['v_player_season_peak', 'player_id,kind,game_type,scope,mode,stat,season', 1, 'scope=eq.all'], ['v_team_season_peak', 'game_type,scope,stat,season', 0],   // 87 : records d'équipe du tableau détaillé
    ['v_team_injury_season', 'position_group,season', 0]];   // 147 : blessures de l'équipe par saison (fiche Équipe › Blessures)
  // Records de l'équipe (team_records.html, phase 4f, migration 91) : vues des fiches relues par cette page aussi, plus le statut et les portées
  var RECORD_VIEWS = ['v_skater_season', 'v_skater_season_rates', 'v_goalie_season', 'v_team_season', 'v_skater_gp_streak'];
  // Analyse de l'effectif › Évolution et Composition (2026-12-01) : âge et cote pondérée par le temps de glace lus dans ces vues
  var ANALYSIS_VIEWS = ['v_player_season_profile', 'v_team_season'];
  // Records de la ligue (league_records.html, phase 4e.4) : saisons régulières des joueurs actifs de la franchise (fusion avec les records réels)
  var LEAGUE_VIEWS = ['v_skater_season', 'v_skater_season_rates', 'v_goalie_season'];
  // Repêchage › Analyse (phase 4h, 2026-12-06) : niveaux de la fiche (seule définition) et honneurs
  var DRAFT_VIEWS = ['v_player_draft_result', 'v_player_awards'];
  // Fiches chargées fiche par fiche (décision de Gabriel du 2026-12-09, dette n° 30) : la page lit d'abord les seuils des radars (toute la ligue,
  // CARD_GLOBAL) et les listes de joueurs (CARD_LISTS) ; les vues d'un joueur (player_id) ne sont lues que pour le joueur affiché et celui
  // qu'on lui compare, les vues de l'équipe (CARD_TEAM) à la première ouverture de la fiche Équipe (loadParts). Toute autre vue de CARD_VIEWS
  // a une colonne player_id (cards_core.js:PLAYER_VIEWS, test_cards_core.js le vérifie).
  // fiche d'un joueur historique dans DATA.hist de la page Événements (migration 154) : même ordre que connect/ft_build.py HIST_PROFILE
  var HIST_PROFILE = ['first_name', 'last_name', 'position_original', 'position_secondary_original', 'birth_date', 'height_in', 'weight_lb', 'handedness', 'player_type', 'country', 'draft_year', 'draft_round', 'draft_pick', 'draft_team'];
  var CARD_GLOBAL = ['v_radar_thresholds_skater', 'v_radar_thresholds_goalie'];
  var CARD_TEAM = ['v_team_season', 'v_team_career', 'v_team_league_compare', 'v_team_season_hist', 'v_team_season_peak', 'v_team_injury_season'];
  var TEAM_LATE = ['v_team_injury_season'];   // vues de l'équipe dont l'absence masque une section au lieu de faire échouer la fiche (147)
  function cardKind(name) { return CARD_GLOBAL.indexOf(name) >= 0 ? 'g' : CARD_TEAM.indexOf(name) >= 0 ? 't' : 'p'; }
  // listes de la page Fiches, lues sous un autre nom (5e élément : vue lue) : joueurs qui ont au moins une saison (même ensemble que les joueurs
  // de v_skater_season / v_goalie_season : une ligne de carrière « all » par type de match joué) et leurs PJ (joueur affiché au départ) ;
  // minimum de SV% des sommets des gardiens (record_threshold porté par v_player_season_peak : cards_core.js:peakMin)
  // Fiches en deux temps (maquette fiches_deux_temps, approuvée le 2026-12-10) : la liste porte aussi la ligne de carrière de l'identité (saisons,
  // première et dernière, PJ, B, A, PTS, +/-, PUN ; gardien : V, D, DP, BL, % arrêts, MBC) et le nombre de lignes du tableau détaillé (seasons),
  // lus tels quels dans la vue (aucune formule) : l'identité s'affiche sans attendre la fiche du joueur (≈ +21 Ko compressés au chargement)
  var CARD_LISTS = [['cards_skater_list', 'select=player_id,game_type,gp,g,a,pts,plus_minus,pim,seasons,seasons_played,first_season,last_season,career_span&scope=eq.all&position_group=eq.all&order=player_id,game_type', 1, ['cards'], 'v_skater_career'],
    ['cards_goalie_list', 'select=player_id,game_type,gp,w,l,otl,so,sv_pct,gaa,seasons,seasons_played,first_season,last_season,career_span&scope=eq.all&order=player_id,game_type', 0, ['cards'], 'v_goalie_career'],
    ['cards_peak_min', 'select=player_id,game_type,min_value&kind=eq.G&stat=eq.sv_pct&scope=eq.all&min_value=not.is.null&order=player_id,game_type', 0, ['cards'], 'v_player_season_peak']];
  CARD_LISTS.forEach(function (d) { OPTIONAL.push(d); });
  CARD_VIEWS.forEach(function (v) { OPTIONAL.push([v[0], 'select=*' + (v[3] ? '&' + v[3] : '') + '&order=' + v[1], v[2], (cardKind(v[0]) === 'g' ? ['cards'] : []).concat(RECORD_VIEWS.indexOf(v[0]) >= 0 ? ['team_records'] : [], ANALYSIS_VIEWS.indexOf(v[0]) >= 0 ? ['analysis'] : [], LEAGUE_VIEWS.indexOf(v[0]) >= 0 ? ['league_records'] : [], DRAFT_VIEWS.indexOf(v[0]) >= 0 ? ['draft'] : [])]); });
  OPTIONAL.push(['draft_success_rate', 'select=band,pick_from,pick_to,regular,impact,star&order=band', 0, ['draft']]);   // taux attendus par tranche (clé de la valeur réalisée)
  OPTIONAL.push(['v_player_status', 'select=player_id,status&order=player_id', 1, ['team_records', 'league_records']]);   // 91 : actif ou retraité (seule définition)
  OPTIONAL.push(['v_player_draft_team', 'select=player_id,draft_team_code,drafted_by_team&order=player_id', 1, ['team_records', 'draft']]);   // 94 : équipe de repêchage → code actuel ; 115 : repêché par l'équipe (seule définition)
  OPTIONAL.push(['v_season_scope', 'select=scope,ord,first_season,last_season,origin&order=ord', 0, ['team_records', 'league_records', 'results']]);   // 87 : portées (globale, sans franchise_id) ; results : ères du Classement historique (4e.5)
  // 109 : classement réel de la LNH d'avant la franchise (une ligne par équipe et par saison terminée) et finales de 1917-18 à 1925-26
  OPTIONAL.push(['league_season_hist', 'select=season,team_code,lineage_code,team_name,gp,w,l,t,otl,points,division,conference,div_rank,div_size,result,manual&order=season,team_code', 1, ['results', 'league_records']]);
  OPTIONAL.push(['cup_final_hist', 'select=season,nhl_champion,nhl_finalist,champion_name,finalist_name,cancelled&order=season', 0, ['results', 'league_records']]);
  // 134 : honneurs de toute la ligue par joueur (Records de la ligue › Joueurs, refonte du 2026-12-11) ; absente → repli de records/league_core.js:honorIdents
  // 138 : équipe principale des joueurs historiques (vue GLOBALE, sans franchise_id ; seule définition de la règle) ; absente → Records › Joueurs garde ses replis
  OPTIONAL.push(['v_ref_player_main_team', 'select=name_norm,position_group,team_code,logo_season&order=name_norm,position_group', 0, ['league_records']]);
  OPTIONAL.push(['v_league_player_honors', 'select=ident,player_id,position_group,award_code,times,times_before,times_franchise,player_name,team_code,last_season,source&order=ident,award_code', 1, ['league_records']]);
  // 114 : copie depuis l'historique (Point de départ › Effectif de départ) : candidats et copies annulables, lus par la page start seulement
  OPTIONAL.push(['v_start_roster_candidate', 'select=player_id,first_name,last_name,full_name,first_name_fill,last_name_fill,position_group,position_original,position_secondary_original,position_fill,hr_pos,'
    + 'birth_date,height_in,weight_lb,handedness,country,player_type,draft_year,draft_round,draft_pick,draft_team,draft_team_code,hr_id,season,age,gp_rs,gp_po,twin_player_id,franchise_seasons_played,gp_prior_1,gp_prior_2,age_sep15,status_fill&order=player_id', 0, ['start']]);   // 118 : matchs des deux saisons d'avant, âge au 15 septembre, statut prérempli
  OPTIONAL.push(['v_start_roster_copied', 'select=player_id,full_name,position_group,position_original,acquired_via,acquired_on,contract_id,trace_id,undo_blockers&order=player_id', 0, ['start']]);
  // 145 : cap mort de départ (Situation initiale › Cap mort de départ ; Analyse : roster_core.openingFor). Facultative tant que 145 n'est pas garantie.
  OPTIONAL.push(['opening_dead_cap', 'select=id,kind,player_name,player_id,amount,seasons&order=id']);
  // modules chargés avant live_data.js (connect/page_builder.py, COMMON)
  var SB = root.FTSB || require('./sb.js'), UNITS = root.FTUNITS || require('./ft_units.js'), POS = root.FTPOS || require('./ft_pos.js');
  // tables de franchise (sb.js ajoute franchise_id) ; team est lue même sans franchise
  var SCOPED = {}; SB.SCOPED.concat(Object.keys(SB.CHILD)).forEach(function (t) { SCOPED[t] = 1; }); SCOPED.team = 0;
  function pspan(n) { var P = typeof FTPERF !== 'undefined' ? FTPERF : root.FTPERF; return P ? P.span(n) : function () {}; }
  // tables lues en premier selon la page (les autres suivent, pour le cache commun à toutes les pages)
  var PAGE_TABLES = {
    cards: ['cards_skater_list', 'cards_goalie_list', 'cards_peak_min', 'v_radar_thresholds_skater', 'v_radar_thresholds_goalie', 'player', 'player_stint', 'skater_season_stats', 'contract_year', 'award', 'standing', 'draft_top3', 'draft_lottery', 'draft_pick', 'award_win', 'all_star_selection', 'roster_move', 'salary_cap_season', 'team_season_stats'],
    stats: ['player', 'skater_season_stats', 'goalie_season_stats', 'team_season_stats', 'v_contract_year_level', 'player_rating', 'player_stint', 'role_assignment', 'roster_move', 'contract', 'schedule_game'],   // préremplissage : FTROSTER.seasonLevels (clé t, LV_TABLES)
    roster: ['player', 'v_player_career', 'contract_year', 'trade_asset', 'salary_cap_season', 'player_stint', 'position_change', 'schedule_game', 'roster_move', 'contract', 'offer_sheet', 'offer_sheet_pick', 'trade', 'role_assignment', 'v_contract_year_level', 'player_rating', 'skater_season_stats', 'goalie_season_stats', 'draft_pick_initial', 'draft_pick'],   // niveau LCH : FTROSTER.levelMap (clé t, LV_TABLES) ; choix de départ et sélections : avertissements sur un choix (Transactions)
    franchise: ['player', 'v_player_career', 'skater_season_stats', 'goalie_season_stats']
  };
  PAGE_TABLES.preseason = ['award', 'player', 'v_player_career', 'standing', 'role_assignment', 'player_rating', 'stanley_cup_result', 'skater_season_stats', 'team_season_stats', 'playoff_series', 'historical_award_counts', 'v_retirement_honors_before', 'salary_cap_season', 'goalie_season_stats', 'schedule_game', 'draft_lottery', 'draft_top3', 'draft_pick', 'award_win', 'all_star_selection', 'retirement', 'stanley_cup_member', 'contract', 'hall_of_fame'];
  PAGE_TABLES.results = PAGE_TABLES.honors = PAGE_TABLES.preseason;
  // Repêchage (phase 4d) : choix de départ, échanges de choix, compensations, barème
  PAGE_TABLES.draft = PAGE_TABLES.preseason.concat(['draft_pick_initial', 'draft_pick_value', 'trade', 'trade_asset', 'offer_sheet', 'offer_sheet_pick']); PAGE_TABLES.start = PAGE_TABLES.draft;
  PAGE_TABLES.team_records = ['player', 'player_stint', 'record_threshold', 'v_player_status', 'v_player_draft_team', 'v_season_scope', 'v_skater_season', 'v_skater_season_rates', 'v_goalie_season', 'v_team_season', 'v_skater_gp_streak'];
  // Records de la ligue (phase 4e.4) : classement et séries (assembleSeason), records réels, retraites, honneurs, Temple, joueurs actifs
  PAGE_TABLES.league_records = ['standing', 'playoff_series', 'draft_lottery', 'nhl_career_record', 'retirement', 'record_threshold', 'v_player_status', 'v_season_scope', 'v_skater_season', 'v_skater_season_rates', 'v_goalie_season',
    'stanley_cup_member', 'award', 'award_win', 'historical_award_counts', 'v_retirement_honors_before', 'all_star_selection', 'hall_of_fame', 'player', 'goalie_season_stats', 'v_league_player_honors', 'v_ref_player_main_team'];
  // Analyse de l'effectif (analysis.html, 2026-11-30) : tables brutes de analysis/roster_core.js (FTROSTER.scope), colonnes ci-dessous (AN_TABLES)
  PAGE_TABLES.analysis = ['player', 'player_stint', 'player_rating', 'role_assignment', 'roster_move', 'position_change', 'contract', 'contract_year', 'v_contract_year_level', 'salary_cap_season',
    'trade', 'trade_asset', 'draft_pick', 'draft_lottery', 'skater_season_stats', 'goalie_season_stats', 'schedule_game', 'team_rating_param', 'team_rating_weight',
    'v_player_season_profile', 'v_team_season', 'opening_dead_cap', 'draft_pick_initial', 'draft_pick_value', 'standing', 'playoff_series'];   // Évolution, Composition, Transactions (2026-12-01)
  var COMMON = ['franchise', 'team', 'label', 'franchise_league_team'];
  function tableDefs() { return TABLES.map(function (t) { return { name: t[0], query: t[1], big: !!t[2], optional: false }; }).concat(OPTIONAL.map(function (t) { return { name: t[0], query: t[1], big: !!t[2], optional: true, pages: t[3] || null, from: t[4] || null }; })); }
  // ordre de lecture : tables communes, tables de la page, puis le reste
  function ordered(page, defs) {
    var first = COMMON.concat(PAGE_TABLES[page] || []), rank = function (n) { var i = first.indexOf(n); return i < 0 ? 1000 : i; };
    return defs.map(function (d, i) { return [d, i]; }).sort(function (x, y) { return rank(x[0].name) - rank(y[0].name) || x[1] - y[1]; }).map(function (x) { return x[0]; });
  }
  // lecture d'une table filtrée sur la franchise active (sb.js ajoute franchise_id) ; la table franchise : seulement la franchise active
  async function readTable(client, def, fid) {
    var src = def.from || def.name;                         // def.from : vue lue sous un autre nom (listes des Fiches)
    if (def.name === 'franchise' && fid == null) return [];
    if (fid == null && SCOPED[src]) return [];        // aucune franchise : rien à lire dans les tables de franchise
    // colonne absente de la base (migration facultative non exécutée, ex. player.nhl_id de la migration 25) : relire toutes les colonnes, comme avant ;
    // team.owner_franchise_id absente (migration 38) : aucune équipe personnalisée, lecture sans ce filtre
    var query = def.name === 'franchise' ? def.query + '&id=eq.' + fid : def.query, allTeams = false;
    for (var attempt = 0; ; attempt++) {
      try { return await client.selectAll(src, query, { count: def.big, allTeams: allTeams, timeoutMs: def.timeoutMs }); }
      catch (e) {
        if (!missingColumn(e) || attempt >= 2) throw e;
        if (/owner_franchise_id/.test(e.message || '')) allTeams = true; else query = query.replace(/(^|&)select=[^&]*/, '$1select=*');
      }
    }
  }
  function missingColumn(e) { return !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist/i.test(e.message || '')); }
  // Versions des données (table data_version, incrémentée par les triggers à chaque écriture) : une valeur par table lue.
  // Les triggers (migration 51) font monter une vue avec ses tables sources et une table enfant avec son parent : une ligne par table lue suffit
  // (team : ligne globale + ligne de la franchise). null : table data_version absente (migration non exécutée) → tout relire.
  var VERSION_DEPS = { v_player_career: ['skater_season_stats', 'goalie_season_stats'],
    v_retirement_honors_before: ['retirement', 'award_win', 'all_star_selection', 'stanley_cup_member', 'historical_award_counts', 'hall_of_fame', 'player', 'franchise', 'award', 'ref_player_alias'] };   // vue sans data_version propre ; historical_award_player (écrite par triggers) suit historical_award_counts ; award (version globale) : lue par la vue ; 136 : synonymes (ref_player_alias, version globale)
  // vues des fiches : une seule liste de dépendances, prudente (toute table source change → toutes relues) ; une table sans version → pas de cache
  var CARD_DEPS = ['player', 'skater_season_stats', 'goalie_season_stats', 'team_season_stats', 'standing', 'roster_move', 'player_stint', 'schedule_game', 'contract', 'contract_year',
    'salary_cap_season', 'role_assignment', 'player_rating', 'award_win', 'all_star_selection', 'stanley_cup_member', 'retirement', 'historical_award_counts', 'historical_award_player',
    'hall_of_fame', 'draft_pick', 'draft_success_rate', 'record_threshold', 'franchise', 'card_cache'];   // card_cache (87) : montée à chaque recalcul du cache des fiches
  CARD_VIEWS.forEach(function (v) { VERSION_DEPS[v[0]] = CARD_DEPS; }); CARD_LISTS.forEach(function (d) { VERSION_DEPS[d[0]] = CARD_DEPS; });
  VERSION_DEPS.v_team_season = VERSION_DEPS.v_team_career = CARD_DEPS.concat(['playoff_series']);   // db/167 : ronde des séries déduite du tableau des séries
  VERSION_DEPS.v_player_status = ['player', 'retirement', 'skater_season_stats', 'goalie_season_stats', 'team_season_stats'];   // v_season_scope : sans version (7 lignes, relue à chaque chargement)
  VERSION_DEPS.v_league_player_honors = ['award_win', 'all_star_selection', 'stanley_cup_member', 'historical_award_counts', 'player', 'franchise', 'award', 'ref_player_position', 'ref_player_alias'];   // 134 : vue sans data_version propre ; 136 : ref_player_position et ref_player_alias (versions globales ; absentes avant 136 → relue sans cache)
  VERSION_DEPS.v_ref_player_main_team = ['ref_player_team_season'];   // 138 : vue globale sans data_version propre ; version globale de sa table
  VERSION_DEPS.v_player_draft_team = ['player', 'team', 'franchise', 'draft_pick'];   // 94 ; 115 : lignée de la franchise et choix de draft_pick
  VERSION_DEPS.v_player_draft_result = CARD_DEPS.concat(['team']);   // 115 : lit v_player_draft_team (équipes)
  // 114 : tables lues par les deux vues de la copie depuis l'historique (data_issue n'a pas de version : une copie ou une annulation
  // écrit toujours aussi player et player_stint)
  VERSION_DEPS.v_start_roster_candidate = ['player', 'player_stint', 'skater_season_stats', 'goalie_season_stats', 'team_season_stats', 'retirement', 'team', 'player_rating'];
  VERSION_DEPS.v_start_roster_copied = ['player', 'player_stint', 'contract', 'skater_season_stats', 'goalie_season_stats', 'player_rating', 'roster_move', 'position_change', 'role_assignment',
    'trade', 'trade_asset', 'offer_sheet', 'draft_pick', 'award_win', 'all_star_selection', 'stanley_cup_member', 'stanley_cup_result', 'retirement'];
  function qhash(q) { var h = 5381; for (var i = 0; i < q.length; i++) h = ((h * 33) ^ q.charCodeAt(i)) >>> 0; return h.toString(36); }
  async function loadVersions(client, fid) {
    var rows;
    try { rows = await client.select('data_version', 'select=franchise_id,table_name,version&or=(franchise_id.is.null,franchise_id.eq.' + fid + ')'); } catch (e) { return null; }
    if (!rows || !rows.length) return null;
    var m = {}; rows.forEach(function (r) { m[r.table_name] = (m[r.table_name] ? m[r.table_name] + '+' : '') + r.version; });
    // table sans ligne : version inconnue, donc absente du résultat → relue à chaque chargement (ex. nouvelle franchise avant sa première écriture)
    // la liste des colonnes lues fait partie de la version : une colonne ajoutée à la lecture (ex. skater_season_stats.position, migration 66) relit la table au lieu de servir le cache, qui n'a pas cette colonne
    var out = {}; tableDefs().forEach(function (d) { var deps = VERSION_DEPS[d.name] || [d.name]; if (deps.every(function (t) { return m[t] != null; })) out[d.name] = deps.map(function (t) { return String(m[t]); }).join('.') + '#' + qhash(d.query); });
    // parties chargées à la demande (« __part:<page> », loadParts) : une version pour toutes les fiches d'une page (vues de mêmes dépendances)
    Object.keys(PARTS).forEach(function (pg) { var deps = PARTS[pg].deps; if (deps.every(function (t) { return m[t] != null; })) out['__part:' + pg] = deps.map(function (t) { return String(m[t]); }).join('.') + '#' + qhash(JSON.stringify(CARD_VIEWS)); });
    return out;
  }
  // Lit les tables en parallèle (sb.js limite le nombre de requêtes simultanées). opts.page : page courante (ses tables d'abord) ; opts.only : liste de tables à lire.
  async function loadAll(client, progress, opts) {
    opts = opts || {};
    if (client.ensureFranchise) await client.ensureFranchise();        // franchise active d'abord : aucune lecture sans filtre
    var R = {}, all = pspan('chargement'), fid = client.franchiseId ? client.franchiseId() : null, done = 0;
    R.__franchise_id = fid;
    var defs = ordered(opts.page, tableDefs()).filter(function (d) { return (!opts.only || opts.only.indexOf(d.name) >= 0) && (!d.pages || d.pages.indexOf(opts.page) >= 0); });   // vues d'une seule page (Fiches)
    // opts.first : tables lues en premier, seules ; les autres partent quand elles sont toutes lues (Fiches, 1re visite sans cache : la fiche
    // ne partage plus le débit avec les 40 tables du cache commun, décision « Fiches plus rapides » du 2026-12-10). Sans opts.first : tout en parallèle.
    var first = opts.first ? defs.filter(function (d) { return opts.first.indexOf(d.name) >= 0; }) : [];
    if (first.length) { var rest = defs.filter(function (d) { return first.indexOf(d) < 0; }), p1 = Promise.all(first.map(one)); await Promise.all([p1, p1.then(function () { return Promise.all(rest.map(one)); })]); }
    else await Promise.all(defs.map(one));
    async function one(d) {
      var sp = pspan('table:' + d.name);
      // tables facultatives : absentes tant que les migrations correspondantes ne sont pas exécutées (la page fonctionne sans)
      // une erreur n'est plus muette (révision 4e, 2026-11-27) : vue trop lente (57014, délai dépassé), droit manquant ou colonne absente
      // vidaient la vue sans trace (radars et historique du club absents) ; la cause va dans la console et dans R.__optional_errors
      if (d.optional) {
        try { R[d.name] = await readTable(client, d, fid); } catch (e) {
          R[d.name] = []; var er = { name: d.name, code: e && (e.code || e.status) || null, message: e && e.message ? String(e.message) : String(e) };
          if (!R.__optional_errors) Object.defineProperty(R, '__optional_errors', { value: [], enumerable: false });   // non énumérable : hors du cache et des exports
          R.__optional_errors.push(er);
          if (typeof console !== 'undefined' && console.warn) console.warn('[ft] lecture facultative en échec : ' + d.name + (er.code ? ' (' + er.code + ')' : '') + ' — ' + er.message);
        }
      }
      else R[d.name] = await readTable(client, d, fid);
      sp(R[d.name].length + ' lignes'); done++; if (progress) progress(done, defs.length, d.name, R);   // R : tables déjà lues (lecture anticipée des Fiches)
    }
    // Saisons réelles de l'équipe (origin = 'historical', migration 81) : mises à part, pour que les pages existantes ne lisent
    // que les saisons du mode franchise ; les vues de records les liront dans team_season_stats_hist. Avant 81 : pas d'origin, tout reste.
    if (R.team_season_stats) {
      R.team_season_stats_hist = R.team_season_stats.filter(function (t) { return t.origin === 'historical'; });
      R.team_season_stats = R.team_season_stats.filter(function (t) { return t.origin !== 'historical'; });
    }
    all(defs.length + ' tables');
    return R;
  }
  // ---------- parties d'une page lues à la demande (Fiches : une fiche à la fois, décision du 2026-12-09) ----------
  // clés : « p:<id du joueur> » (vues de joueur filtrées par player_id, et par franchise_id comme toute lecture : sb.js) ; « team » (vues de l'équipe).
  // Retour : { clé: { vue: [lignes] } }. Erreur (réseau, délai, vue absente) : rejetée avec un message qui nomme la vue, la page affiche
  // l'erreur de la fiche et « Réessayer ».
  // deps : tables dont dépend la version des fiches (team : v_player_draft_result lit v_player_draft_team, 115) ; early : tables qui suffisent
  // à choisir la fiche affichée (live_mount.js la lit alors en parallèle des autres tables)
  // own : tables qui suffisent à DESSINER la fiche (early, libellés, seuils des radars, minimum de SV% des sommets ; assembleCards ne lit rien
  // d'autre) ; à la 1re visite sans cache, elles sont lues d'abord et la fiche est dessinée dès leur arrivée, le reste du cache commun ensuite
  // (lot « dessiner la fiche dès ses tables », décision « Fiches plus rapides » du 2026-12-10)
  var PARTS = { cards: { deps: CARD_DEPS.concat(['team']), early: ['franchise', 'team', 'player', 'player_stint', 'cards_skater_list', 'cards_goalie_list'] } };
  PARTS.cards.own = PARTS.cards.early.concat(['label', 'cards_peak_min'], CARD_GLOBAL);
  // Fiches de joueur (2026-12-09, Gabriel sur téléphone : « long, plante ») : UN appel à public.ft_card_parts (migration 124, 22 vues en un JSON,
  // une lecture par joueur dans la base) au lieu de 22 requêtes ; tant que la fonction est absente (404 / PGRST202), les 22 lectures de vues.
  // Délai d'un essai : PART_CFG.timeoutMs, 20 s (Supabase coupe une requête à 8 s : au-delà, la connexion est en cause) ; un second essai automatique
  // après un délai dépassé ou une coupure réseau (connexion HTTP/2 morte après une mise en veille du téléphone : le second essai en ouvre une autre).
  var PART_CFG = { timeoutMs: 20000 }, RPC_MAX = 20;   // PART_CFG : modifiable par les tests (connect/test_cards_parts.js)
  function noRpc(e) { return !!e && (e.status === 404 || e.code === 'PGRST202' || e.code === '42883'); }
  function transient(e) { return !!e && (e.code === 'FT_TIMEOUT' || e.name === 'TypeError' || /network|fetch|load failed/i.test(e.message || '')); }
  function errText(e) { return (e && e.code ? e.code + ' ' : '') + (e && e.status ? 'HTTP ' + e.status + ' ' : '') + (e && e.message ? e.message : String(e)); }
  function warn(m) { if (typeof console !== 'undefined' && console.warn) console.warn('[ft] ' + m); }
  async function twice(label, fn) {
    var t0 = Date.now();
    try { return await fn(); } catch (e) {
      if (!transient(e)) throw e;
      warn(label + ' : ' + errText(e) + ' après ' + (Date.now() - t0) + ' ms ; nouvel essai'); return await fn();
    }
  }
  // vues de joueur de CARD_VIEWS lues par REST (sans la fonction, ou vues absentes de sa réponse) : player_id=eq (un joueur) ou in.(…) (plusieurs)
  function readPlayerViews(client, fid, pids, views, out) {
    return Promise.all(views.map(function (v) {
      var q = 'select=*' + (v[3] ? '&' + v[3] : '') + '&player_id=' + (pids.length === 1 ? 'eq.' + pids[0] : 'in.(' + pids.join(',') + ')') + '&order=' + v[1];
      return twice('fiche ' + v[0], function () { return readTable(client, { name: v[0], query: q, big: false, timeoutMs: PART_CFG.timeoutMs }, fid); })
        .catch(function (e) { e.message = v[0] + ' : ' + errText(e); throw e; })
        .then(function (rows) { pids.forEach(function (id) { out['p:' + id][v[0]] = []; }); rows.forEach(function (r) { var o = out['p:' + r.player_id]; if (o) o[v[0]].push(r); }); });
    }));
  }
  async function loadParts(client, page, keys) {
    if (page !== 'cards') throw new Error('loadParts: page sans parties : ' + page);
    if (client.ensureFranchise) await client.ensureFranchise();
    var fid = client.franchiseId ? client.franchiseId() : null, out = {}, pids = [], team = false;
    keys.forEach(function (k) { out[k] = {}; var m = /^p:(\d+)$/.exec(k); if (m) pids.push(+m[1]); else if (k === 'team') team = true; else throw new Error('loadParts: clé inconnue : ' + k); });
    var all = pspan('fiche:' + keys.join(',')), jobs = [], how = '';
    var PV = CARD_VIEWS.filter(function (v) { return cardKind(v[0]) === 'p'; });
    if (pids.length && client.rpc && !client.noCardRpc) {
      jobs.push((async function () {
        var chunks = []; for (var i = 0; i < pids.length; i += RPC_MAX) chunks.push(pids.slice(i, i + RPC_MAX));
        try {
          var got = await Promise.all(chunks.map(function (ids) { return twice('fiche (ft_card_parts)', function () { return client.rpc('ft_card_parts', { p_player_ids: ids }, { read: true, timeoutMs: PART_CFG.timeoutMs }); }); }));
        } catch (e) {
          // délai ou réseau deux fois : erreur de la fiche ; fonction absente : vues lues une à une, désormais ; autre refus (droit, délai
          // de la base 57014…) : vues lues une à une pour cette fiche, la cause dans la console
          if (transient(e) || e.code === 'FT_SESSION_EXPIRED') { e.message = 'ft_card_parts : ' + errText(e); throw e; }
          if (noRpc(e)) { client.noCardRpc = true; warn('fonction ft_card_parts absente (migration 124) : fiches lues vue par vue'); }
          else warn('ft_card_parts en échec (' + errText(e) + ') : fiche lue vue par vue');
          how = 'vues'; return readPlayerViews(client, fid, pids, PV, out);
        }
        var missing = PV.filter(function (v) { return !got.every(function (g) { return g && Array.isArray(g[v[0]]); }); });
        pids.forEach(function (id) { PV.forEach(function (v) { out['p:' + id][v[0]] = []; }); });
        got.forEach(function (g) { PV.forEach(function (v) { (g && g[v[0]] || []).forEach(function (r) { var o = out['p:' + r.player_id]; if (o) o[v[0]].push(r); }); }); });
        how = 'ft_card_parts' + (missing.length ? ' + ' + missing.length + ' vues' : '');
        if (missing.length) return readPlayerViews(client, fid, pids, missing, out);    // vue ajoutée à CARD_VIEWS sans la migration correspondante
      })());
    } else if (pids.length) { how = 'vues'; jobs.push(readPlayerViews(client, fid, pids, PV, out)); }
    if (team) CARD_VIEWS.forEach(function (v) {
      if (cardKind(v[0]) !== 't') return;
      var q = 'select=*' + (v[3] ? '&' + v[3] : '') + '&order=' + v[1];
      jobs.push(twice('fiche ' + v[0], function () { return readTable(client, { name: v[0], query: q, big: !!v[2], timeoutMs: PART_CFG.timeoutMs }, fid); })
        .catch(function (e) {
          // vue facultative absente (migration pas encore exécutée) : section masquée, le reste de la fiche s'affiche
          if (TEAM_LATE.indexOf(v[0]) >= 0 && !transient(e) && e.code !== 'FT_SESSION_EXPIRED' && (e.status === 404 || e.code === 'PGRST205' || e.code === '42P01')) { warn(v[0] + ' absente (migration 147) : section Blessures masquée'); return []; }
          e.message = v[0] + ' : ' + errText(e); throw e; })
        .then(function (rows) { out.team[v[0]] = rows; }));
    });
    await Promise.all(jobs);
    all((how || 'vues') + (team ? ' + équipe' : ''));
    return out;
  }
  function r2(v) { return v == null ? null : (typeof v === 'number' && v % 1 !== 0 ? Math.round(v * 100) / 100 : v); }
  function b01(v) { return v === true || v === 1 ? 1 : (v === false || v === 0 ? 0 : null); }
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function sortBy(rows, fn) { return rows.map(function (r, i) { return [r, i]; }).sort(function (x, y) { var a = fn(x[0]), b = fn(y[0]); for (var k = 0; k < a.length; k++) { var c = cmp(a[k], b[k]); if (c) return c; } return x[1] - y[1]; }).map(function (x) { return x[0]; }); }
  function gt(v) { return v === 'RS' ? 0 : 1; }
  function labels(R) { var o = {}; R.label.forEach(function (l) { (o[l.key] = o[l.key] || {})[l.locale] = [l.text, l.short_text]; }); return o; }
  // une ligne de « Nos choix » : [ronde, équipe d'origine, choix, clé, statut, prénom, nom, poste, taille, poids, naissance, main, pays, type]
  // ligne d'une sélection (draft_pick + fiche du joueur repêché) : [ronde, équipe d'origine, choix, clé, statut, prénom, nom, poste, taille, poids,
  // naissance, main, pays, type, id du joueur] ; seule définition (2026-12-13, écart E21) : draftPicks ici, relecture de Repêchage › Sélections (season/screens_cfg.js)
  function pickRow(d, p) { p = p || {}; return [d.round, d.original_team_code, d.overall_pick, d.selected_player_key, d.status, p.first_name || '', p.last_name || '', POS.GROUP[p.position_current] ? p.position_current : '', UNITS.ftinText(p.height_in), p.weight_lb == null ? '' : p.weight_lb, p.birth_date || '', POS.handFromDb(p.handedness), p.country || '', p.player_type || '', d.selected_player_id == null ? null : d.selected_player_id]; }   // dernier élément : id du joueur repêché
  // ligue de la franchise (équipes personnalisées, remplacements) : si la table est remplie, elle décide quelles équipes sont « actives » ; sinon l'indicateur de la table team
  function isActive(t) { return t.is_active === true || t.is_active === 1; }
  function leagueMembers(R) { var rows = (R.franchise_league_team || []).filter(function (x) { return x.active_to == null; }); if (!rows.length) return null; var m = {}; rows.forEach(function (x) { m[x.team_code] = 1; }); return m; }
  // taille de la ligue de la franchise : équipes actives (table de la ligue si elle existe, sinon indicateur de la table team) et répartition par conférence
  function leagueInfo(R) {
    var rows = (R.franchise_league_team || []).filter(function (x) { return x.active_to == null; }), size = 0, east = 0, west = 0;
    if (rows.length) rows.forEach(function (x) { size++; if (x.conference === 'EAST') east++; else if (x.conference === 'WEST') west++; });
    else R.team.forEach(function (t) { if (t.code !== 'NHL' && isActive(t)) { size++; if (t.conference === 'EAST') east++; else if (t.conference === 'WEST') west++; } });
    return { size: size, east: east, west: west };
  }
  // équipes de la ligue de la franchise, pour l'onglet Classement : [code, association, division, première saison, dernière saison] par code ;
  // franchise_league_team si elle est remplie (équipes remplacées comprises), sinon les équipes actives de team (saisons inconnues : null)
  // (même liste que season/build_season_data.py, qui n'a que la table team)
  function leagueTeams(R) {
    var rows = R.franchise_league_team || [];
    if (rows.length) return sortBy(rows, function (x) { return [x.team_code]; }).map(function (x) { return [x.team_code, nz(x.conference), nz(x.division), nz(x.active_from), nz(x.active_to)]; });
    return sortBy(R.team.filter(function (t) { return t.code !== 'NHL' && isActive(t); }), function (t) { return [t.code]; })
      .map(function (t) { return [t.code, nz(t.conference), nz(t.division), null, null]; });
  }
  function teams(R, exclude, activeOnly) {
    var mem = activeOnly ? leagueMembers(R) : null;
    return (exclude ? sortBy(R.team.filter(function (t) { return t.code !== 'NHL' && (!activeOnly || (mem ? !!mem[t.code] : isActive(t))); }), function (t) { return [t.name_en]; }) : R.team).map(function (t) { var o = { code: t.code, en: t.name_en, fr: t.name_fr }; if (t.logo) o.logo = t.logo; return o; });
  }
  function teamCode(R) { var m = {}; R.team.forEach(function (t) { m[t.id] = t.code; }); return m; }
  // franchise active : celle que la page a choisie (R.__franchise_id) ; sans choix (données de test intégrées), la seule franchise présente
  function activeFranchise(R) { var rows = R.franchise || []; if (R.__franchise_id != null) return rows.filter(function (f) { return f.id === R.__franchise_id; })[0] || null; return rows.length === 1 ? rows[0] : null; }
  function franchise(R) { return activeFranchise(R) || {}; }
  // franchise telle que les pages la lisent : nom, code, couleurs, première et saison courante, puis les champs propres à la page (extra)
  function franchiseInfo(f, extra) { return Object.assign({ name: f.name, code: f.abbreviation, colors: [f.color_primary, f.color_secondary, f.color_tertiary], first: f.first_season_start_year, current: f.current_season_start_year }, extra); }
  function pkey(p) { return p.legacy_key; }

  // Honneurs d'avant la franchise (migration 86 : award_win / all_star_selection origin = 'historical') : hors des écrans par saison et des compteurs
  // de l'écran des retraites, qui les lisent déjà dans historical_award_counts ; la fiche les lit dans v_player_awards.
  function sinceFirst(f, rows) { var y = f.first_season_start_year; return y == null ? rows : rows.filter(function (x) { return x.season >= y; }); }

  // ---------- Analyse de l'effectif (analysis.html, 2026-11-30) : tables brutes lues par analysis/roster_core.js (FTROSTER), format compact ----------
  // Même structure que analysis/build_analysis_data.py (analysis/analysis_data.json ; connect/test_live.js compare les deux). Aucune formule :
  // chaque table filtrée par franchise_id (franchise active), réduite aux colonnes ci-dessous (seule liste : build_analysis_data.py la relit ici),
  // lignes triées par toutes leurs colonnes. Cotes de fin de saison : saison régulière, cote saisie seulement. [table, colonnes, facultative]
  var AN_TABLES = [['player', 'id,first_name,last_name,full_name,position_group,position_original,position_secondary_original,origin,draft_year,birth_date,height_in,weight_lb,country'],
    ['player_stint', 'player_id,acquired_on,acquired_via,departed_on,departed_via,jersey_number'], ['player_rating', 'player_id,season,oa'], ['role_assignment', 'season,slot,player_id'],
    ['roster_move', 'id,player_id,moved_on,move,injury_return_on'], ['position_change', 'id,player_id,changed_on,to_primary,to_secondary'],
    ['contract', 'id,player_id,signed_on,event_type,contract_type,aav,chl_contract,first_season,years,planned_end_on'],   // birth_date, first_season, years, planned_end_on : cap mort d'un rachat (buyoutOf, 2026-12-01)
    ['contract_year', 'contract_id,season,clause'], ['v_contract_year_level', 'contract_id,season,player_id,cap_hit,chl_eligible'],
    ['salary_cap_season', 'season,cap,floor,ahl_exemption'], ['trade', 'id,traded_on,partner_team_code'],
    ['trade_asset', 'id,trade_id,direction,asset_type,player_id,pick_year,pick_round,pick_original_team_id,retained_salary,retained_years'],
    ['draft_pick', 'draft_year,round,original_team_code,overall_pick,selected_player_id,status'], ['draft_lottery', 'draft_year,pick'],
    ['skater_season_stats', 'player_id,season,origin,position,gp,oa_end,oa_start>evo_oa_start'], ['goalie_season_stats', 'player_id,season,origin,gp,oa_end,oa_start>evo_oa_start'],
    ['schedule_game', 'season,game_date'], ['team_rating_param', 'grp,substractor,multiplier,addition,global_weight', 1], ['team_rating_weight', 'grp,slot,internal_weight', 1],
    ['opening_dead_cap', 'kind,player_name,player_id,amount,seasons', 1],   // cap mort de départ (migration 145, facultative tant qu'elle n'est pas garantie) : roster_core.openingFor
    // Évolution et Composition (2026-12-01) : vues existantes lues telles quelles (décision de Gabriel du 2026-12-01 : l'âge et la cote pondérée
    // par le temps de glace ont leur seule définition en SQL) ; saison régulière ; profil : lignes du mode franchise à PJ > 0 (STATS_KEEP)
    ['v_player_season_profile', 'player_id,season,kind,position_group,gp,age,rating_avg', 1], ['v_team_season', 'season,avg_rating_excel,avg_rating_toi,avg_rating_toi_f,avg_rating_toi_d,avg_rating_toi_g', 1]];
  // « colonne>nom » : colonne lue sous un autre nom. evo_oa_start (cote de départ de l'Évolution, Gabriel 2026-12-01) : sous son nom, oa_start
  // serait aussi lu par roster_core.ratingsIndex, ce qui changerait le Match d'ouverture et la Hiérarchie (cote non saisie : ignorée).
  // tables de la règle de niveau (analysis/roster_core.js:seasonLevels, levelsAt), mêmes colonnes : aussi dans les pages Saisie (préremplissage, clé t)
  // et Effectif (avertissement LCH, limite de 50 ; clé t). build_analysis_data.py:raw_tables relit cette liste.
  var LV_TABLES = ['player', 'player_stint', 'player_rating', 'role_assignment', 'roster_move', 'contract', 'v_contract_year_level', 'skater_season_stats', 'goalie_season_stats', 'schedule_game'];
  function anKey(v) { return v == null ? [0, 0] : [1, v]; }
  // tables brutes de la franchise active (names : sous-ensemble de AN_TABLES, toutes par défaut), format compact { c, r } ; missing : table obligatoire absente
  function rawTables(R, names) {
    var f = activeFranchise(R) || {}, fid = f.id == null ? null : f.id, out = {}, missing = false;
    var mine = function (r) { return r.franchise_id == null || r.franchise_id === fid; };
    var cids = {}, tids = {};
    (R.contract || []).filter(mine).forEach(function (c) { cids[c.id] = 1; }); (R.trade || []).filter(mine).forEach(function (t) { tids[t.id] = 1; });
    AN_TABLES.forEach(function (d) {
      var name = d[0], spec = d[1].split(','), cols = spec.map(function (c) { return c.split('>').pop(); }), src = spec.map(function (c) { return c.split('>')[0]; }), rows = R[name];
      if (names && names.indexOf(name) < 0) return;
      if (!Array.isArray(rows)) { if (!d[2]) missing = true; rows = []; }
      rows = rows.filter(name === 'contract_year' ? function (y) { return cids[y.contract_id]; } : name === 'trade_asset' ? function (a) { return tids[a.trade_id]; } : mine);
      // statistiques : saison régulière ; cote de fin saisie (règle de niveau) ou ligne du mode franchise à PJ > 0 (Évolution, Composition)
      if (name === 'skater_season_stats' || name === 'goalie_season_stats') rows = rows.filter(function (r) { return r.game_type === 'RS' && (r.oa_end != null || (r.origin === 'franchise' && r.gp > 0)); });
      if (name === 'v_player_season_profile') rows = rows.filter(function (r) { return r.game_type === 'RS' && r.origin === 'franchise' && r.gp > 0; });
      if (name === 'v_team_season') rows = rows.filter(function (r) { return r.game_type === 'RS'; });
      var rs = rows.map(function (r) { return src.map(function (c) { return nz(r[c]); }); });
      out[name] = { c: cols, r: sortBy(rs, function (x) { var k = []; x.forEach(function (v) { k.push.apply(k, anKey(v)); }); return k; }) };
    });
    return { t: out, missing: missing, fid: fid, f: f };
  }
  function assembleAnalysis(R) {
    var T = rawTables(R), f = T.f, fid = T.fid, out = T.t, missing = T.missing;
    return {
      franchise: Object.assign({ id: fid }, franchiseInfo(f, { expansion: b01(f.is_expansion) })),
      teams: teams(R), team_ids: sortBy(R.team, function (t) { return [t.id]; }).map(function (t) { return [t.id, t.code, nz(t.color_1), nz(t.color_2)]; }),   // [id, code, couleur 1, couleur 2] : codes des choix échangés, pastilles
      labels: labels(R), missing: missing, t: out,
      draft: anDraft(assembleSeason(R))
    };
  }
  // Transactions (2026-12-01) : données du repêchage nécessaires à la valeur des choix (season/draft_core.js : ledger, draftOrder, projectFn, valueOf),
  // tirées de la structure de la page Repêchage (assembleSeason = season/build_season_data.py ; build_analysis_data.py relit season_data.json)
  function anDraft(A) {
    return { franchise: { code: A.franchise.code, first: A.franchise.first, date: A.franchise.date }, league: { size: A.league.size }, standings: A.standings, ranks: A.ranks,
      base: { lottery: A.base.lottery }, draft: { initial: A.draft.initial, trades: A.draft.trades, offers: A.draft.offers, values: A.draft.values, po: A.draft.po } };
  }

  // ---------- Fiches (cards.html, phase 4e) : lignes des vues SQL telles quelles (aucune formule), triées par leur clé ----------
  // Même structure que cards/build_cards_data.py (cards/cards_data.json) ; l'interface (cards/cards_core.js) regroupe par joueur.
  function cardRow(r) { var o = {}; Object.keys(r).sort().forEach(function (k) { if (k !== 'franchise_id') o[k] = r[k] === undefined ? null : r[k]; }); return o; }
  function assembleCards(R) {
    var f = franchise(R), num = {};
    sortBy((R.player_stint || []).filter(function (s) { return s.jersey_number != null; }), function (s) { return [s.player_id, s.acquired_on || '']; }).forEach(function (s) { num[s.player_id] = s.jersey_number; });   // dernier séjour
    // fiche par fiche (page en ligne, 2026-12-09) : R.__parts.cards.k = { « p:<id> » | « team » : { vue: lignes } } (loadParts) ; les vues de
    // joueur et d'équipe viennent des fiches déjà lues, les seuils des radars de R. Sans R.__parts (version intégrée, tests) : tout est dans R.
    var PT = R.__parts && R.__parts.cards ? R.__parts.cards.k || {} : null, pk = PT ? Object.keys(PT).sort() : [];
    function src(name) { if (!PT || cardKind(name) === 'g') return R[name] || []; var out = []; pk.forEach(function (k) { if (PT[k][name]) out = out.concat(PT[k][name]); }); return out; }
    // format compact : { c: colonnes triées, r: lignes en tableaux } (cards_core.js:table les relit en objets)
    function compact(rows, key) { var rs = sortBy(rows.map(cardRow), function (r) { return key.map(function (k) { return r[k]; }); }), c = rs.length ? Object.keys(rs[0]) : []; return { c: c, r: rs.map(function (r) { return c.map(function (k) { return r[k]; }); }) }; }
    var v = {}; CARD_VIEWS.forEach(function (d) { v[d[0]] = compact(src(d[0]), d[1].split(',')); });
    var extra = {};
    if (PT) {
      var errs = (R.__optional_errors || []).map(function (e) { return e.name; });
      extra.parts = { keys: pk, failed: Object.keys(R.__parts_failed || {}).sort(), list_err: errs.indexOf('cards_skater_list') >= 0 || errs.indexOf('cards_goalie_list') >= 0 };
      extra.lists = { sk: compact(R.cards_skater_list || [], ['player_id', 'game_type']), g: compact(R.cards_goalie_list || [], ['player_id', 'game_type']), pmin: compact(R.cards_peak_min || [], ['player_id', 'game_type']) };
    }
    return Object.assign({
      franchise: franchiseInfo(f, { games: f.games_per_season == null ? 82 : f.games_per_season }),
      teams: teams(R).map(function (x) { var t = R.team.filter(function (r) { return r.code === x.code; })[0] || {}; x.c1 = t.color_1 || null; x.c2 = t.color_2 || null; return x; }), labels: labels(R),   // c1, c2 : disque de repli du logo (FTLOGO), comme cards/build_cards_data.py
      players: sortBy(R.player, function (p) { return [p.id]; }).map(function (p) {
        return { id: p.id, name: p.full_name, first: p.first_name, last: p.last_name, grp: p.position_group, pos: p.position_current || null, origin: p.origin, birth: p.birth_date, h: p.height_in, w: p.weight_lb,
                 hand: p.handedness, country: p.country, draft: { year: p.draft_year, round: p.draft_round, pick: p.draft_pick, team: p.draft_team }, num: num[p.id] == null ? null : num[p.id] }; }),
      v: v, res: resBlock(R)
    }, extra);
  }
  // ---------- Records de l'équipe (team_records.html, phase 4f) : lignes de saison des vues (migration 91), format compact ----------
  // Même structure que records/build_records_data.py (records/records_data.json ; connect/test_live.js compare les deux). Aucune formule :
  // colonnes choisies et renommées ; records/records_core.js filtre, somme, trie et classe.
  var REC_VIA = { 'Start': 'start', 'Draft': 'draft', 'Free Agent': 'free_agent', 'Trade': 'trade', 'Waivers': 'waivers' };
  var REC_SK = [['pid', 'player_id'], ['season', 'season'], ['gt', 'game_type'], ['fr'], ['grp', 'position_group'], ['exp'], ['gp', 'gp'], ['g', 'g'], ['a', 'a'], ['pts', 'pts'], ['pm', 'plus_minus'], ['pim', 'pim'], ['shots', 'shots'],
    ['gwg', 'gwg'], ['ppg', 'ppg'], ['ppa', 'ppa'], ['ppp', 'ppp'], ['shg', 'shg'], ['sha', 'sha'], ['shp', 'shp'], ['toi', 'toi_minutes'], ['fow', 'fow'], ['fot', 'fot'], ['hits', 'hits'], ['blocks', 'blocks'], ['gv', 'giveaways'], ['tk', 'takeaways'],
    ['t_s', 'shots_tracked'], ['t_toi', 'toi_tracked'], ['t_pm', 'pm_tracked'], ['t_fo', 'fo_tracked'], ['t_adv', 'adv_tracked'], ['t_gwg', 'gwg_tracked'], ['t_ppg', 'ppg_tracked'], ['t_ppa', 'ppa_tracked'], ['t_ppp', 'ppp_tracked'],
    ['t_shg', 'shg_tracked'], ['t_sha', 'sha_tracked'], ['t_shp', 'shp_tracked'], ['spn', 'shot_pct_num'], ['spd', 'shot_pct_den'], ['fon', 'fo_pct_num'], ['fod', 'fo_pct_den'], ['tpn', 'toi_per_gp_num'], ['tpd', 'toi_per_gp_den'],
    ['tden', 'toi_den', 1], ['ms_20g', 'ms_20g'], ['ms_30g', 'ms_30g'], ['ms_50g', 'ms_50g'], ['ms_50p', 'ms_50p'], ['ms_75p', 'ms_75p'], ['ms_100p', 'ms_100p'], ['ms_g05', 'ms_g05', 1], ['ms_a075', 'ms_a075', 1], ['ms_p1', 'ms_p1', 1], ['cgp']];
  var REC_GK = [['pid', 'player_id'], ['season', 'season'], ['gt', 'game_type'], ['fr'], ['exp'], ['gp', 'gp'], ['w', 'w'], ['l', 'l'], ['otl', 'otl'], ['so', 'so'], ['saves', 'saves'], ['sa', 'shots_against'], ['ga', 'goals_against'],
    ['min', 'minutes'], ['pim', 'pim'], ['g', 'g'], ['a', 'a'], ['pts', 'pts'], ['ptsn', 'pts_pct_num'], ['ptsd', 'pts_pct_den'], ['svn', 'sv_num'], ['svd', 'sv_den'], ['svgp', 'sv_gp'], ['gan', 'gaa60_num'], ['gad', 'gaa_den'], ['gagp', 'gaa_gp'],
    ['san', 'sa60_num'], ['sad', 'sa60_den'], ['sagp', 'sa60_gp'], ['ms_20w', 'ms_20w'], ['ms_30w', 'ms_30w'], ['ms_40w', 'ms_40w'], ['ms_wins', 'ms_wins']];   // ms_wins : migration 92
  var REC_TM = ['season', 'gt', 'fr', 'gp', 'points', 'pts_per_gp', 'pts_pct', 'w', 'w_per_gp', 'l', 'l_per_gp', 'gf', 'gf_per_gp', 'ga', 'ga_per_gp', 'pp_pct', 'pk_pct', 'home_pts_pct', 'away_pts_pct', 'ppg_share', 'shg_share', 'gf_5v5_share'];
  var REC_THR = ['season', 'playoffs', 'career_season', 'career_playoffs', 'career_season_short', 'career_playoffs_short'];
  function nz(v) { return v == null ? null : v; }
  function nnum(v) { return v == null ? null : +v; }
  // seuils des records par code (colonnes REC_THR) et périodes [portée, première saison, dernière saison, origine] dans l'ordre de v_season_scope
  function thresholds(R) { var thr = {}; (R.record_threshold || []).forEach(function (r) { thr[r.code] = REC_THR.map(function (c) { return nz(r[c]); }); }); return thr; }
  function seasonScopes(R) { return sortBy(R.v_season_scope || [], function (s) { return [s.ord]; }).map(function (s) { return [s.scope, nz(s.first_season), nz(s.last_season), nz(s.origin)]; }); }
  function SEASONMOD() { return typeof FTSEASON !== 'undefined' ? FTSEASON : require('./ft_season.js'); }
  function assembleRecords(R) {
    var f = franchise(R), dcode = {}, st = {}, stints = {}, rate = {}, streak = {};
    (R.v_player_draft_team || []).forEach(function (d) {   // db/94 : seule correspondance nom → code (sans 94 : nom tel quel)
      // db/115 : repêché par l'équipe = drafted_by_team (seule définition) → code de la franchise ; même code sans être de la lignée → nom tel quel (autre équipe)
      var c = d.draft_team_code;
      if (d.drafted_by_team != null) c = +d.drafted_by_team === 1 ? f.abbreviation : c === f.abbreviation ? null : c;
      dcode[d.player_id] = c;
    });
    (R.v_player_status || []).forEach(function (s) { st[s.player_id] = s.status; });
    sortBy(R.player_stint || [], function (s) { return [s.player_id, s.acquired_on || '']; }).forEach(function (s) { (stints[s.player_id] = stints[s.player_id] || []).push(s); });
    (R.v_skater_season_rates || []).forEach(function (x) { rate[x.player_id + '|' + x.season + '|' + x.game_type] = x; });
    (R.v_skater_gp_streak || []).forEach(function (x) { streak[x.player_id + '|' + x.season] = x.cumul_streak; });
    var exp = function (v) { return v ? String(v).charAt(0) : null; };
    var pl = sortBy(R.player || [], function (p) { return [p.id]; }).map(function (p) {
      var fr = p.origin === 'franchise', ss = stints[p.id] || [], dt = p.draft_team;
      return [p.id, p.full_name, p.position_current || p.position_original || null, p.position_group || null, fr ? 1 : 0, nz(st[p.id]), SEASONMOD().isCurrent(p, ss) ? 1 : 0,   // effectif actuel : seule définition, connect/ft_season.js (aussi Trouver un joueur)
       
        nz(p.country), dcode[p.id] === f.abbreviation && f.abbreviation ? f.abbreviation : dt === 'Undrafted' || (dt == null && fr) ? 'UND' : dt == null ? null : dcode[p.id] || dt, fr && ss.length ? nz(REC_VIA[ss[0].acquired_via]) : null];
    });
    var sk = sortBy(R.v_skater_season || [], function (r) { return [r.player_id, r.game_type, r.season]; }).map(function (r) {
      var k = r.player_id + '|' + r.season + '|' + r.game_type, x = rate[k] || {};
      return REC_SK.map(function (c) {
        if (c[0] === 'fr') return r.origin === 'franchise' ? 1 : 0; if (c[0] === 'exp') return exp(r.experience);
        if (c[0] === 'cgp') return r.game_type === 'RS' ? nz(streak[r.player_id + '|' + r.season]) : null;
        return nz((c[2] ? x : r)[c[1]]);
      });
    });
    var gk = sortBy(R.v_goalie_season || [], function (r) { return [r.player_id, r.game_type, r.season]; }).map(function (r) {
      return REC_GK.map(function (c) { return c[0] === 'fr' ? (r.origin === 'franchise' ? 1 : 0) : c[0] === 'exp' ? exp(r.experience) : nz(r[c[1]]); });
    });
    var tm = sortBy(R.v_team_season || [], function (r) { return [r.game_type, r.season]; }).map(function (r) {
      return REC_TM.map(function (c) { return c === 'gt' ? r.game_type : c === 'fr' ? (r.origin === 'franchise' ? 1 : 0) : nz(r[c]); });
    });
    var thr = thresholds(R), scopes = seasonScopes(R);
    return {
      franchise: franchiseInfo(f),
      teams: teams(R), labels: labels(R),
      missing: !!((R.player || []).length && (!(R.v_player_status || []).length || !scopes.length)),   // migration 91 (ou 87) non exécutée, ou lecture en échec
      pl: { c: ['id', 'name', 'pos', 'grp', 'fr', 'status', 'with_team', 'country', 'draft', 'via'], r: pl },
      sk: { c: REC_SK.map(function (c) { return c[0]; }), r: sk }, gk: { c: REC_GK.map(function (c) { return c[0]; }), r: gk }, tm: { c: REC_TM, r: tm },
      thr: thr, scopes: scopes
    };
  }
  // Records de la ligue (league_records.html, phase 4e.4 ; maquette docs/maquettes/archives/4e4_ligue.*) : même structure que records/build_league_data.py.
  // Classement et séries : parties de assembleSeason (Résultats › Classement, Historique, lit les mêmes) ; calculs dans records/league_core.js.
  var LG_RET = ['season', 'pid', 'name', 'team', 'pos', 'hof', 'gp', 'g', 'a', 'pm', 'w', 'so', 'sv', 'gaa', 'ms_g05', 'ms_a075', 'ms_p1', 'ms_20g', 'ms_30g', 'ms_50g', 'ms_50p', 'ms_75p', 'ms_100p',
    'ms_20w', 'ms_30w', 'ms_c30w', 'ms_40w', 'ms_wins', 'key', 'rid'];
  var LG_RET_SRC = { season: 'retired_season', pid: 'player_id', team: 'team_code', pos: 'position', hof: 'hof_year', pm: 'plus_minus', sv: 'sv_pct', key: 'player_key', rid: 'id' };
  var LG_SK = [['pid', 'player_id'], ['season', 'season'], ['gp', 'gp'], ['g', 'g'], ['a', 'a'], ['pm', 'plus_minus'], ['ms_20g', 'ms_20g'], ['ms_30g', 'ms_30g'], ['ms_50g', 'ms_50g'], ['ms_50p', 'ms_50p'],
    ['ms_75p', 'ms_75p'], ['ms_100p', 'ms_100p'], ['ms_g05', 'ms_g05', 1], ['ms_a075', 'ms_a075', 1], ['ms_p1', 'ms_p1', 1]];   // 1 : colonne de v_skater_season_rates ; pm : null si non suivi (pm_tracked)
  var LG_GK = [['pid', 'player_id'], ['season', 'season'], ['gp', 'gp'], ['w', 'w'], ['so', 'so'], ['svn', 'sv_num'], ['svd', 'sv_den'], ['svgp', 'sv_gp'], ['gan', 'gaa60_num'], ['gad', 'gaa_den'], ['gagp', 'gaa_gp'],
    ['ms_20w', 'ms_20w'], ['ms_30w', 'ms_30w'], ['ms_40w', 'ms_40w'], ['ms_wins', 'ms_wins']];
  var LG_HON = [['ident', 'ident'], ['pid', 'player_id'], ['grp', 'position_group'], ['code', 'award_code'], ['times', 'times'], ['before', 'times_before'], ['fr', 'times_franchise'], ['name', 'player_name'], ['team', 'team_code'], ['last', 'last_season'], ['source', 'source'], ['st', 'st']];   // st : statut (v_player_status)
  var LG_MAIN = [['nm', 'name_norm'], ['grp', 'position_group'], ['team', 'team_code'], ['ts', 'logo_season']];   // 138 : équipe principale (v_ref_player_main_team)
  function keyName(k) { return k && k.indexOf(' - ') >= 0 ? k.slice(k.indexOf(' - ') + 3) : k; }   // « F - Nom » → « Nom »
  function assembleLeagueRecords(R) {
    var S = assembleSeason(R), st = {}, rate = {};
    (R.v_player_status || []).forEach(function (x) { st[x.player_id] = x.status; });
    (R.v_skater_season_rates || []).forEach(function (x) { if (x.game_type === 'RS') rate[x.player_id + '|' + x.season] = x; });
    var snap = sortBy(R.nhl_career_record || [], function (r) { return [r.position_group, r.category, r.rank, r.player_name]; }).map(function (r) { return [r.position_group, r.category, r.rank, r.player_name, nz(r.value), nz(r.status), nz(r.player_id)]; });
    var retRows = sortBy(R.retirement || [], function (r) { return [r.retired_season, r.id]; });
    var ret = retRows.map(function (r) { return LG_RET.map(function (c) { return c === 'name' ? keyName(r.player_key) : nz(r[LG_RET_SRC[c] || c]); }); });
    var act = function (r) { return r.game_type === 'RS' && r.gp > 0 && st[r.player_id] === 'active'; };
    var sk = sortBy((R.v_skater_season || []).filter(act), function (r) { return [r.player_id, r.season]; }).map(function (r) {
      var x = rate[r.player_id + '|' + r.season] || {};
      return LG_SK.map(function (c) { return c[0] === 'pm' ? (r.pm_tracked ? nz(r.plus_minus) : null) : nz((c[2] ? x : r)[c[1]]); });
    });
    var gk = sortBy((R.v_goalie_season || []).filter(act), function (r) { return [r.player_id, r.season]; }).map(function (r) { return LG_GK.map(function (c) { return nz(r[c[1]]); }); });
    var used = {}; sk.concat(gk).forEach(function (r) { used[r[0]] = 1; });
    var pl = sortBy((R.player || []).filter(function (p) { return used[p.id]; }), function (p) { return [p.id]; }).map(function (p) { return [p.id, p.full_name, nz(p.position_group)]; });
    var cupm = {}; (R.stanley_cup_member || []).forEach(function (m) { var o = cupm[String(m.season)] = cupm[String(m.season)] || { G: [], D: [], F: [] }; if (o[m.position_group]) o[m.position_group].push([keyName(m.player_key), nz(m.player_id)]); });
    var hofPre = sortBy((R.hall_of_fame || []).filter(function (h) { return h.category === 'player'; }), function (h) { return [h.inducted_year, h.player_name]; }).map(function (h) { return [h.inducted_year, h.player_name, nz(h.player_id)]; });
    var thr = thresholds(R), scopes = seasonScopes(R);
    var out = {
      franchise: S.franchise, teams: S.teams, league: S.league, labels: S.labels,
      standings: S.standings, ranks: S.ranks, base: { standing: S.base.standing, lottery: S.base.lottery, awards: S.base.awards, allstar: S.base.allstar, cup_members: S.base.cup_members, gk_career: S.base.gk_career }, hist_awards: S.hist_awards, draft: { po: S.draft.po }, lg_hist: S.lg_hist, cup_hist: S.cup_hist,
      missing: !!((R.player || []).length && !(R.v_player_status || []).length),   // migration 91 non exécutée ou lecture en échec : onglet Joueurs en erreur
      snap: { c: ['grp', 'cat', 'rank', 'name', 'value', 'status', 'pid'], r: snap }, ret: { c: LG_RET, r: ret },
      pl: { c: ['id', 'name', 'grp'], r: pl }, sk: { c: LG_SK.map(function (c) { return c[0]; }), r: sk }, gk: { c: LG_GK.map(function (c) { return c[0]; }), r: gk },
      cupm: cupm, hof_pre: hofPre, thr: thr, scopes: scopes
    };
    if (S.ret_hon !== undefined) out.ret_hon = S.ret_hon;   // vue de la migration 131 lue : honneurs d'avant la franchise par retraite
    // vue de la migration 134 lue (honneurs de toute la ligue par joueur) : colonnes choisies, statut de v_player_status pour une identité reliée ;
    // absente ou vide (SQLite, migration non exécutée) → clé absente, repli de records/league_core.js:honorIdents (hist_awards + saisons de l'outil)
    // vue de la migration 138 lue (équipe principale des joueurs historiques, globale) : absente ou vide → clé absente, repli de league_core.js
    if (R.v_ref_player_main_team && R.v_ref_player_main_team.length) out.lg_main = { c: LG_MAIN.map(function (c) { return c[0]; }), r: sortBy(R.v_ref_player_main_team, function (x) { return [x.name_norm, x.position_group]; }).map(function (x) { return LG_MAIN.map(function (c) { return nz(x[c[1]]); }); }) };
    if (R.v_league_player_honors && R.v_league_player_honors.length) out.lg_hon = { c: LG_HON.map(function (c) { return c[0]; }), r: R.v_league_player_honors.map(function (x) { return LG_HON.map(function (c) { return c[1] === 'st' ? (x.player_id == null ? null : nz(st[x.player_id])) : nz(x[c[1]]); }); }) };
    return out;
  }

  // ---------- saisie des statistiques (entry.html) ----------
  function assembleEntry(R) {
    var f = franchise(R), mine = R.player.filter(function (p) { return p.origin === 'franchise'; }), byName = sortBy(mine, function (p) { return [p.full_name]; });
    var skaters = byName.filter(function (p) { return p.position_group === 'F' || p.position_group === 'D'; }).map(function (p) { return { id: p.id, name: p.full_name, last: p.last_name || '', pos: p.position_group }; });
    var goalies = byName.filter(function (p) { return p.position_group === 'G'; }).map(function (p) { return { id: p.id, name: p.full_name, last: p.last_name || '' }; });
    var sk = {}, gk = {}, tm = {};
    sortBy(R.skater_season_stats.filter(function (s) { return s.origin === 'franchise'; }), function (s) { return [s.season, s.player_id]; }).forEach(function (s) {
      (sk[s.season + '|' + gt(s.game_type)] = sk[s.season + '|' + gt(s.game_type)] || []).push([s.player_id, s.gp, s.g, s.a, s.plus_minus, s.pim, s.shots, s.gwg, s.ppg, s.ppp, s.shg, s.shp, r2(s.toi_minutes), s.fow, s.fot, s.hits, s.blocks, s.giveaways, s.takeaways, s.oa_end]); });
    sortBy(R.goalie_season_stats.filter(function (s) { return s.origin === 'franchise'; }), function (s) { return [s.season, s.player_id]; }).forEach(function (s) {
      (gk[s.season + '|' + gt(s.game_type)] = gk[s.season + '|' + gt(s.game_type)] || []).push([s.player_id, s.gp, s.w, s.l, s.otl, s.so, s.saves, s.shots_against, r2(s.minutes), s.pim, s.g, s.a, s.oa_end]); });
    sortBy(R.team_season_stats, function (t) { return [t.season]; }).forEach(function (t) { tm[t.season + '|' + gt(t.game_type)] = [t.gp, t.w, t.l, t.otl, t.rw, t.row_, t.gf, t.ga, t.ppg, t.pp_opportunities, t.shga, t.ppga, t.times_shorthanded, t.shgf, t.home_w, t.home_l, t.home_otl, t.away_w, t.away_l, t.away_otl]; });
    var contracted = {}; R.v_contract_year_level.forEach(function (v) { var a = contracted[String(v.season)] = contracted[String(v.season)] || []; if (a.indexOf(v.player_id) < 0) a.push(v.player_id); });
    var lastOa = {}; sortBy(R.skater_season_stats.concat(R.goalie_season_stats).filter(function (s) { return s.origin === 'franchise' && s.game_type === 'RS' && s.oa_end != null; }), function (s) { return [s.season]; }).forEach(function (s) { lastOa[s.player_id] = s.oa_end; });
    return { homo: homoPlayers(R), franchise: franchiseInfo(f, { locale: f.ui_locale, games: f.games_per_season || 82 }), skaters: skaters, goalies: goalies, sk: sk, gk: gk, tm: tm, t: rawTables(R, LV_TABLES).t, contracted: contracted, last_oa: lastOa, ratings: (function () { var o = {}; (R.player_rating || []).forEach(function (r) { (o[String(r.season)] = o[String(r.season)] || {})[String(r.player_id)] = r.oa; }); return o; })(), teams: teams(R), labels: labels(R), games: f.games_per_season || 82,
      schedule: schedOf(R), tcol: teamColors(R),
      tmHist: (R.team_season_stats_hist || []).concat(R.team_season_stats || []).filter(function (t) { return t.origin === 'historical' && t.game_type === 'RS'; }).map(function (t) { return t.season; }) };   // saisons réelles d'avant la franchise : l'envoi des Résultats des matchs n'y écrit jamais les stats d'équipe   // Résultats des matchs (2026-12-20) : calendrier de la franchise, couleurs des logos
  }

  // ---------- événements (events.html) ----------
  // joueurs pour la question « Même joueur ? » et les étiquettes d'homonymes (connect/homonym_ui.js) : tous les joueurs, historiques compris,
  // années de carrière de la vue v_player_career (migration 71), sinon des statistiques chargées par la page
  // withProfile (page start seulement, 2026-12-07) : profil de la fiche (table player, aucun calcul) pour préremplir une ligne de l'Effectif de
  // départ liée par « Oui, même joueur » ; stint : 1 si le joueur a déjà un séjour dans l'équipe (table player_stint), sinon 0
  var HOMO_PROFILE = ['first_name', 'last_name', 'position_original', 'position_secondary_original', 'height_in', 'weight_lb', 'handedness', 'country', 'player_type', 'draft_year', 'draft_round', 'draft_pick', 'draft_team'];
  function homoPlayers(R, withProfile) {
    var span = {}, st = {};
    if (R.v_player_career && R.v_player_career.length) R.v_player_career.forEach(function (x) { span[x.player_id] = [x.first_season, x.last_season]; });
    else (R.skater_season_stats || []).concat(R.goalie_season_stats || []).forEach(function (x) { var a = span[x.player_id]; if (!a) span[x.player_id] = [x.season, x.season]; else { a[0] = Math.min(a[0], x.season); a[1] = Math.max(a[1], x.season); } });
    if (withProfile) (R.player_stint || []).forEach(function (s) { st[s.player_id] = 1; });
    return (R.player || []).map(function (p) { var a = span[p.id], o = { id: p.id, full_name: p.full_name, position_group: p.position_group, origin: p.origin, birth_date: p.birth_date || null, first_season: a ? a[0] : null, last_season: a ? a[1] : null };
      if (withProfile) { HOMO_PROFILE.forEach(function (k) { o[k] = p[k] == null ? null : p[k]; }); o.stint = st[p.id] ? 1 : 0; }
      return o; });
  }
  function assembleEvents(R) {
    var f = franchise(R), tc = teamCode(R);
    var players = sortBy(R.player.filter(function (p) { return p.origin === 'franchise'; }), function (p) { return [p.full_name]; }).map(function (p) { return { id: p.id, name: p.full_name, pos: p.position_group, pos1: p.position_original || null }; });
    var firstClause = {}; R.contract_year.forEach(function (y) { if (y.clause != null && firstClause[y.contract_id] === undefined) firstClause[y.contract_id] = y.clause; });
    var clauseBy = {}; R.contract_year.forEach(function (y) { (clauseBy[y.contract_id] = clauseBy[y.contract_id] || {})[y.season] = y.clause || ''; });
    var assetsBy = {}; R.trade_asset.forEach(function (a) { (assetsBy[a.trade_id] = assetsBy[a.trade_id] || []).push(a); });
    return { homo: homoPlayers(R),
      franchise: franchiseInfo(f, { date: f.current_game_date, games: f.games_per_season || 82 }), players: players,
      league: { teams: leagueTeams(R) },   // listes d'équipes par saison (team_combo.js:leagueList)
      cap: R.salary_cap_season.map(function (c) { return [c.season, c.cap, c.floor, c.player_min, c.player_max_one_way]; }), teams: teams(R, true, true).map(function (x) { var t = R.team.filter(function (r) { return r.code === x.code; })[0] || {}; x.c1 = t.color_1 || null; x.c2 = t.color_2 || null; return x; }),   // c1, c2 : disque de repli du logo (FTLOGO), comme events/build_events_data.py
      roster: (function () {
        var sb = {}, pb = {}; R.player_stint.slice().sort(function (a, b) { return String(a.acquired_on).localeCompare(String(b.acquired_on)); }).forEach(function (s) { (sb[s.player_id] = sb[s.player_id] || []).push(s); });
        R.position_change.slice().sort(function (a, b) { return String(a.changed_on).localeCompare(String(b.changed_on)) || a.id - b.id; }).forEach(function (c) { (pb[c.player_id] = pb[c.player_id] || []).push(c); });
        return sortBy(R.player.filter(function (p) { return p.origin === 'franchise'; }), function (p) { return [p.full_name]; }).map(function (p) { var ss = sb[p.id] || [], pc = pb[p.id] || [], f = ss[0] || {}, la = ss[ss.length - 1] || {};
          return [p.id, p.legacy_key, la.jersey_number == null ? null : la.jersey_number, p.position_original, p.position_current, p.position_secondary_original || (pc.length ? pc[0].from_secondary : null), pc.length ? pc[pc.length - 1].to_secondary : null, p.birth_date, p.height_in, p.weight_lb, p.handedness, p.player_type, p.draft_year, p.draft_round, p.draft_pick, p.draft_team, p.country, f.status_at_acquisition || null, f.acquired_on || null, f.acquired_via || null, la.departed_on || null, la.departed_via || null, p.first_name, p.last_name, f.rookie_gp_current == null ? null : f.rookie_gp_current, f.rookie_gp_previous == null ? null : f.rookie_gp_previous]; }); })(),
      hist: sortBy(R.player.filter(function (p) { return p.origin === 'historical'; }), function (p) { return [p.full_name, p.id]; }).map(function (p) { return [p.id, p.full_name, p.position_group].concat(HIST_PROFILE.map(function (k) { return p[k] == null ? null : p[k]; })); }),   // proposés côté « reçus » d'un échange ; fiche pré-remplie de la fenêtre d'arrivée (migration 154, même ordre que ft_build.HIST_PROFILE)
      stints: R.player_stint.filter(function (s) { return s.acquired_on != null; }).map(function (s) { return [s.player_id, s.acquired_on, s.departed_on, s.jersey_number == null ? null : s.jersey_number]; }),   // [3] numéro du séjour (case « Joueur », 2026-12-08)
      schedule: (function () { var o = {}; R.schedule_game.slice().sort(function (a, b) { return a.season - b.season || a.game_no - b.game_no; }).forEach(function (g) { (o[String(g.season)] = o[String(g.season)] || []).push(g.game_date); }); return o; })(),
      base: {
        mv: sortBy(R.roster_move.filter(function (m) { return m.player_id != null; }), function (m) { return [m.moved_on]; }).map(function (m) { return [m.season, m.moved_on, m.player_id, m.move, m.injury_return_on, m.games_missed, b01(m.waiver_claimed), m.id]; }),
        ct: sortBy(R.contract, function (c) { return [c.signed_on]; }).map(function (c) { return [c.id, c.signed_on, c.player_id, c.event_type, c.contract_type, c.years, c.aav, c.first_season, c.start_on, c.end_on, firstClause[c.id] === undefined ? null : firstClause[c.id], c.years && c.first_season != null ? Array.apply(null, Array(+c.years)).map(function (_, k) { return (clauseBy[c.id] || {})[c.first_season + k] || ''; }) : [], b01(c.chl_contract), c.planned_end_on == null ? null : c.planned_end_on, c.trade_id != null ? 'tr' : c.roster_move_id != null ? 'mv' : c.offer_sheet_id != null ? 'os' : null]; }),   // [12] case « Contrat LCH » 0/1 (migration 103) ; [13] fin prévue, glissement compris (FTSTATS.contractEnd, 2026-12-02) ; [14] événement lié (migration 150)
        os: (R.offer_sheet || []).map(function (o) { return { id: o.id, date: o.signed_on, pid: o.player_id, event: o.event_type, comp: b01(o.compensation), partner: o.partner_team_code == null ? null : o.partner_team_code, picks: (R.offer_sheet_pick || []).filter(function (x) { return x.offer_sheet_id === o.id; }).map(function (x) { return [x.team_code, x.pick_year, x.pick_round]; }) }; }),
        tr: sortBy(R.trade, function (t) { return [t.traded_on]; }).filter(function (t) { return assetsBy[t.id]; }).map(function (t) { return { id: t.id, date: t.traded_on, partner: t.partner_team_code, assets: assetsBy[t.id].map(function (a) { return [a.direction, a.asset_type, a.player_id, a.pick_year, a.pick_round, tc[a.pick_original_team_id] || null, a.retained_salary, a.retained_years]; }) }; }),
        pc: sortBy(R.position_change, function (p) { return [p.changed_on]; }).map(function (p) { return [p.changed_on, p.player_id, p.from_primary, p.from_secondary, p.to_primary, p.to_secondary]; }),
        picks: draftPicks(R)   // sélections par année (choix exercés : avertissements sur un choix, FTV.pickWarning)
      },
      // registre des choix (FTDRAFT.ledger) : choix de départ et échanges ; pas d'offers (2026-12-13) : la page les reconstruit de base.os (FTV.draftOffers)
      draft: (function () { var L = draftLedger(R); return { initial: L.initial }; })(),   // échanges et offres : reconstruits par la page depuis base.tr et base.os (FTV.draftTrades, draftOffers)
      // tables de la règle de niveau (LV_TABLES) : avertissement LCH et limite de 50 (FTROSTER.levelMap, events_ui.js:rosterScope)
      t: rawTables(R, LV_TABLES).t,
      labels: labels(R) };
  }

  // ---------- repêchage (phase 4d) : données brutes des onglets Choix de départ, Choix détenus, Ordre et Analyse ----------
  // Même structure que season/build_season_data.py (clé « draft ») ; les calculs sont dans season/draft_core.js (FTDRAFT.assemble).
  //   initial : [[année, ronde, équipe d'origine, détenu 1/0]] (draft_pick_initial) ;
  //   trades  : [[date, partenaire, 'in' | 'out', année, ronde, équipe d'origine]] (choix des échanges, dans l'ordre de saisie) ;
  //   offers  : [[date, 'signed' | 'unmatched', année, ronde, équipe d'origine, id de l'offre, équipe de l'offre (141 : signed = équipe
  //             que le joueur quitte, qui reçoit le choix ; unmatched = équipe qui a signé notre joueur, qui nous le cède ; null = non saisie)]]
  //             (choix de compensation des offres hostiles) ;
  //   values  : [[rang global, valeur]] (draft_pick_value, migration 78 ; vide avant) ;
  //   po      : { saison : [[ronde, conférence, rang, équipe A, équipe B, victoires A, victoires B]] } (playoff_series) ;
  //   board   : [[id, année, ronde, rang, poste, prénom, nom, PJ, B, A, +/-, V, BL, arrêts, tirs, minutes]] : joueurs repêchés
  //             par l'équipe (v_player_draft_team.drafted_by_team, db/115), carrière en saison régulière avec l'équipe (toutes origines).
  // Point de départ › Effectif de départ (phase 4d) : même structure que season/build_season_data.py (draft.start)
  function startRoster(R) {
    var f = franchise(R), f1 = f.first_season_start_year + '-07-01', f2 = (f.first_season_start_year + 1) + '-06-30', P = {}, cl = {}, ct = {};
    R.player.forEach(function (p) { P[p.id] = p; });
    sortBy(R.contract_year || [], function (y) { return [y.contract_id, y.season]; }).forEach(function (y) { (cl[y.contract_id] = cl[y.contract_id] || []).push(y.clause || ''); });
    sortBy(R.contract.filter(function (c) { return (c.event_type === 'acquired' || c.event_type === 'entry_level') && c.signed_on <= f2; }), function (c) { return [c.signed_on, c.id]; }).forEach(function (c) { if (!ct[c.player_id]) ct[c.player_id] = c; });
    var st = R.player_stint.filter(function (s) { return P[s.player_id] && (s.acquired_via === 'Start' || (s.acquired_via === 'Draft' && s.acquired_on < f1 && (s.departed_on == null || s.departed_on >= f1))); });
    return sortBy(st, function (s) { return [P[s.player_id].full_name, s.player_id]; }).map(function (s) { var p = P[s.player_id], c = ct[p.id];
      return [p.id, nz(p.first_name), nz(p.last_name), nz(p.position_original), nz(p.position_secondary_original), nz(s.jersey_number), nz(p.height_in), nz(p.weight_lb), nz(p.birth_date), nz(p.handedness),
        nz(p.player_type), nz(p.draft_year), nz(p.draft_round), nz(p.draft_pick), nz(p.draft_team), nz(p.country), nz(s.status_at_acquisition), nz(s.rookie_gp_current), nz(s.rookie_gp_previous), s.acquired_via, s.acquired_on,
        c ? [c.id, c.signed_on, c.event_type, nz(c.contract_type), nz(c.first_season), nz(c.years), c.aav == null ? null : +c.aav, cl[c.id] || [], nz(c.planned_end_on), c.chl_contract ? 1 : 0] : null]; });   // [8] fin prévue, glissement compris (2026-12-02) ; [9] case « Contrat LCH » (103)
  }
  // 114 : copie depuis l'historique. Clés ajoutées à draft seulement si les vues ont été lues (page start) ; null = lecture en échec
  // (vue absente avant la migration 114, droit manquant) : la page affiche alors l'option désactivée.
  //   copyHistory    : 1 si la franchise a des statistiques de joueurs d'avant la franchise (origin = 'historical'), sinon 0 (option masquée)
  //   copyCandidates : [{ id, first, last, full, grp, pos, pos0, pos2, hr_pos, birth, height, weight, hand, country, ptype, dyear, dround, dpick,
  //                      dteam, dteam_code, hr_id, season, age, gp_rs, gp_po, twin, played, gp1, gp2, age15, status_fill }] (v_start_roster_candidate ; first / last = noms
  //                      préremplis, pos = poste prérempli, pos0 = poste de la fiche, twin = id du joueur du mode franchise qui est déjà ce
  //                      joueur ou null, played = saisons de la franchise déjà jouées)
  //   copied         : [{ id, full, grp, pos, via, on, contract_id, trace_id, blockers: [codes], undo: 1 | 0 }] (v_start_roster_copied)
  function copyFailed(R, name) { return R[name] === undefined || (R.__optional_errors || []).some(function (e) { return e.name === name; }); }
  function startCopy(R) {
    if (R.v_start_roster_candidate === undefined && R.v_start_roster_copied === undefined) return {};
    var hist = R.skater_season_stats.concat(R.goalie_season_stats).some(function (s) { return s.origin === 'historical'; }) ? 1 : 0;
    return {
      copyHistory: hist,
      copyCandidates: copyFailed(R, 'v_start_roster_candidate') ? null : sortBy(R.v_start_roster_candidate, function (c) { return [c.player_id]; }).map(function (c) {
        return { id: c.player_id, first: nz(c.first_name_fill), last: nz(c.last_name_fill), full: c.full_name, grp: c.position_group, pos: nz(c.position_fill), pos0: nz(c.position_original),
          pos2: nz(c.position_secondary_original), hr_pos: nz(c.hr_pos), birth: c.birth_date == null ? null : String(c.birth_date).slice(0, 10), height: nnum(c.height_in), weight: nnum(c.weight_lb),
          hand: nz(c.handedness), country: nz(c.country), ptype: nz(c.player_type), dyear: nnum(c.draft_year), dround: nnum(c.draft_round), dpick: nnum(c.draft_pick), dteam: nz(c.draft_team),
          dteam_code: nz(c.draft_team_code), hr_id: nz(c.hr_id), season: nnum(c.season), age: nnum(c.age), gp_rs: nnum(c.gp_rs), gp_po: nnum(c.gp_po), twin: nnum(c.twin_player_id), played: +c.franchise_seasons_played || 0,
          gp1: nnum(c.gp_prior_1), gp2: nnum(c.gp_prior_2), age15: nnum(c.age_sep15), status_fill: nz(c.status_fill) }; }),   // 118 (absentes avant la migration : null)
      copied: copyFailed(R, 'v_start_roster_copied') ? null : sortBy(R.v_start_roster_copied, function (c) { return [c.player_id]; }).map(function (c) {
        var bl = c.undo_blockers ? String(c.undo_blockers).split(',') : [];
        return { id: c.player_id, full: c.full_name, grp: c.position_group, pos: nz(c.position_original), via: nz(c.acquired_via), on: c.acquired_on == null ? null : String(c.acquired_on).slice(0, 10),
          contract_id: nnum(c.contract_id), trace_id: nnum(c.trace_id), blockers: bl, undo: bl.length ? 0 : 1 }; })
    };
  }
  // honneurs de carrière par joueur (v_player_awards, portée « all » : avant la franchise compris) : [id, coupes, trophées, étoiles, Temple]
  function draftHonors(rows) {
    var by = {}, col = function (c) { return c === 'stanley_cup' ? 1 : c === 'all_star_1' || c === 'all_star_2' ? 3 : c === 'hall_of_fame' ? 4 : 2; };
    rows.forEach(function (a) { if (a.scope !== 'all' || !a.times || a.player_id == null) return; var o = by[a.player_id] = by[a.player_id] || [a.player_id, 0, 0, 0, 0]; o[col(a.award_code)] += +a.times; });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a[0] - b[0]; });
  }
  // Registre des choix (FTDRAFT.ledger) : choix de départ, choix des échanges, compensations des offres hostiles. Seule source de ces trois clés,
  // pour Repêchage et Transactions d'Analyse (draftData, anDraft) et Effectif › Transactions (assembleEvents : initial et trades seulement, 2026-12-13).
  function draftLedger(R) {
    var tc = teamCode(R), trById = {}; R.trade.forEach(function (t) { trById[t.id] = t; });
    var osById = {}; (R.offer_sheet || []).forEach(function (o) { osById[o.id] = o; });
    return {
      initial: sortBy(R.draft_pick_initial || [], function (d) { return [d.draft_year, d.round, d.original_team_code]; }).map(function (d) { return [d.draft_year, d.round, d.original_team_code, b01(d.owned)]; }),
      trades: sortBy(R.trade_asset.filter(function (a) { return a.asset_type === 'pick' && trById[a.trade_id]; }), function (a) { return [trById[a.trade_id].traded_on, a.trade_id]; })
        .map(function (a) { var t = trById[a.trade_id]; return [t.traded_on, t.partner_team_code || null, a.direction, a.pick_year, a.pick_round, tc[a.pick_original_team_id] || null, t.id]; }),   // id : lien direct depuis Choix détenus
      offers: sortBy((R.offer_sheet_pick || []).filter(function (x) { var o = osById[x.offer_sheet_id]; return o && (o.compensation === true || o.compensation === 1); }), function (x) { return [osById[x.offer_sheet_id].signed_on, x.offer_sheet_id, x.slot]; })
        .map(function (x) { var o = osById[x.offer_sheet_id]; return [o.signed_on, o.event_type, x.pick_year, x.pick_round, x.team_code, o.id, o.partner_team_code == null ? null : o.partner_team_code]; })
    };
  }
  // regroupement par clé (chaîne) : { clé : [valeurs] }, dans l'ordre des lignes
  function group(rows, keyFn, valFn) { var o = {}; rows.forEach(function (r) { (o[String(keyFn(r))] = o[String(keyFn(r))] || []).push(valFn(r)); }); return o; }
  // sélections de la franchise (draft_pick) par année : base.picks de Repêchage (assembleSeason) et d'Effectif › Transactions (assembleEvents ;
  // choix exercés, FTDRAFT.exercisedMap) ; même structure que season/build_season_data.py et ft_build.draft_picks
  function draftPicks(R) {
    var pById = {}; R.player.forEach(function (p) { pById[p.id] = p; });
    return group(sortBy(R.draft_pick, function (d) { return [d.draft_year, d.round, d.overall_pick == null ? 1e9 : d.overall_pick]; }), function (d) { return d.draft_year; }, function (d) { return pickRow(d, pById[d.selected_player_id]); });
  }
  // Situation initiale › Cap mort de départ (migration 145) : [[id, type, nom, joueur, montant par saison, saisons]], par id ; table absente → []
  // (même structure que season/build_season_data.py, clé draft.dead0)
  function deadCap0(R) { return sortBy(R.opening_dead_cap || [], function (x) { return [x.id]; }).map(function (x) { return [x.id, x.kind, x.player_name, x.player_id == null ? null : x.player_id, x.amount == null ? null : Math.round(+x.amount), x.seasons == null ? null : +x.seasons]; }); }
  function draftData(R) {
    // repêché par l'équipe : v_player_draft_team.drafted_by_team (db/115, seule définition ; aucune comparaison de noms ici). Vue absente
    // ou sans la colonne (115 non exécutée) : tableau vide.
    var mine = {}; (R.v_player_draft_team || []).forEach(function (d) { if (+d.drafted_by_team === 1) mine[d.player_id] = 1; });
    var sk = {}, gk = {}, add = function (o, id, vals) { var a = o[id] = o[id] || vals.map(function () { return 0; }); vals.forEach(function (v, i) { a[i] += v || 0; }); };
    R.skater_season_stats.forEach(function (s) { if (s.game_type === 'RS') add(sk, s.player_id, [s.gp, s.g, s.a, s.plus_minus]); });
    R.goalie_season_stats.forEach(function (s) { if (s.game_type === 'RS') add(gk, s.player_id, [s.gp, s.w, s.so, s.saves, s.shots_against, s.minutes]); });
    // MJ avec l'équipe avant le début de la franchise (origin = historical) : option « exclure » de la carte Réussite (Gabriel, 2026-11-23)
    var hgp = {}; R.skater_season_stats.concat(R.goalie_season_stats).forEach(function (s) { if (s.game_type === 'RS' && s.origin === 'historical') hgp[s.player_id] = (hgp[s.player_id] || 0) + (s.gp || 0); });
    var po = poOf(R);
    return Object.assign(draftLedger(R), {
      dead0: deadCap0(R),
      values: sortBy(R.draft_pick_value || [], function (v) { return [v.overall_pick]; }).map(function (v) { return [v.overall_pick, v.value == null ? null : +v.value]; }),
      po: po,
      // phase 4h : taux attendus [rang de, rang à, rég., impact, vedette] ; niveaux de v_player_draft_result [id, rég., impact, vedette (carrière),
      // les mêmes avec l'équipe, PJ de carrière] (null si la vue n'est pas lue : état d'erreur) ; honneurs [id, coupes, trophées, étoiles, Temple]
      rates: sortBy(R.draft_success_rate || [], function (b) { return [b.band]; }).map(function (b) { return [b.pick_from, b.pick_to == null ? null : b.pick_to, +b.regular, +b.impact, +b.star]; }),
      res: R.v_player_draft_result ? sortBy(R.v_player_draft_result, function (d) { return [d.player_id]; })
        .map(function (d) { return [d.player_id, nnum(d.final_regular), nnum(d.final_impact), nnum(d.final_star), nnum(d.final_regular_team), nnum(d.final_impact_team), nnum(d.final_star_team), nnum(d.gp_career)]; }) : null,
      honors: draftHonors(R.v_player_awards || []),
      board: sortBy(R.player.filter(function (p) { return mine[p.id] && p.draft_year != null; }), function (p) { return [p.draft_year, p.draft_round == null ? 99 : p.draft_round, p.draft_pick == null ? 9999 : p.draft_pick, p.id]; })
        .map(function (p) { var g = p.position_group === 'G', a = g ? gk[p.id] || [0, 0, 0, 0, 0, 0] : sk[p.id] || [0, 0, 0, 0];
          return [p.id, p.draft_year, p.draft_round, p.draft_pick, p.position_original || p.position_group, p.first_name || '', p.last_name || ''].concat(g ? [a[0], null, null, null, a[1], a[2], a[3], a[4], r2(a[5])] : [a[0], a[1], a[2], a[3], null, null, null, null, null], [p.position_secondary_original || null, hgp[p.id] || 0]); })
    });
  }

  // Classement réel de la LNH d'avant la franchise (migration 109, phase 4e.5) : lu seulement par les pages results et league_records (OPTIONAL) ;
  // ailleurs, vide. Aucune formule : colonnes renommées (records/league_core.js:history fait les calculs) ; même structure que season/build_season_data.py.
  var LH_COLS = ['season', 'team', 'lin', 'name', 'gp', 'w', 'l', 't', 'otl', 'pts', 'div', 'conf', 'div_rank', 'div_size', 'result'];
  function lgHist(R) {
    return { c: LH_COLS, r: sortBy(R.league_season_hist || [], function (x) { return [x.season, x.team_code]; }).map(function (x) {
      return [x.season, x.team_code, x.lineage_code, nz(x.team_name), nz(x.gp), nz(x.w), nz(x.l), nz(x.t), nz(x.otl), nz(x.points), nz(x.division), nz(x.conference), nz(x.div_rank), nz(x.div_size), nz(x.result)]; }) };
  }
  // finales de 1917-18 à 1925-26 : [saison, champion de la LNH (0/1), finaliste de la LNH (0/1), champion hors LNH, finaliste hors LNH, finale annulée (0/1)]
  function cupHist(R) { return sortBy(R.cup_final_hist || [], function (x) { return [x.season]; }).map(function (x) { return [x.season, b01(x.nhl_champion), b01(x.nhl_finalist), nz(x.champion_name), nz(x.finalist_name), b01(x.cancelled)]; }); }
  // ---------- début de saison et saison morte ----------
  // détails facultatifs du classement (db/159), à la fin du tuple de base.standing seulement s'il y en a (season/build_season_data.py:STD_DET)
  var STD_DET = ['gf', 'ga'].concat([].concat.apply([], ['home', 'away', 'div', 'conf', 'oconf'].map(function (k) { return [k + '_w', k + '_l', k + '_otl']; }))).concat(['rw', 'qp_w', 'qp_l', 'qp_otl', 'clinch_game_no', 'qp_rw']);   // VR (db/161), puis matchs pour assurer une place (V = VR + VPR, D, DP) et n° du match de qualification (db/163), puis VR de cette fiche (db/164, indice 26 du tuple), à la fin
  // structures communes à la page Résultats (assembleSeason) et à l'onglet Fiches › Résultats (resBlock) : une seule définition chacune
  // base.standing[saison] = [[équipe, V, D, DP, (détails STD_DET)], …] dans l'ordre du rang (rang = index + 1)
  function baseStanding(R) { var o = {}; sortBy(R.standing, function (t) { return [t.season, t.overall_rank == null ? 1 : 0, t.overall_rank == null ? 0 : t.overall_rank, t.team_code]; }).forEach(function (t) { var det = STD_DET.map(function (k) { return t[k] == null ? null : t[k]; }); (o[String(t.season)] = o[String(t.season)] || []).push([t.team_code, t.w, t.l, t.otl].concat(det.some(function (v) { return v != null; }) ? det : [])); }); return o; }
  // standings[saison] = [[équipe, rang, PTS, association, division, rang de division]]
  function stdRanks(R) { var o = {}; R.standing.forEach(function (t) { (o[String(t.season)] = o[String(t.season)] || []).push([t.team_code, t.overall_rank, t.points, t.conference, t.division, t.division_rank]); }); return o; }
  // base.schedule[saison] = [[n°, date, adversaire, domicile, (BP, BC, type : migration 160, seulement s'il y a un résultat), (qualification POSSIBLE ou
  // CLINCHED : migration 163, index 7, seulement si elle est remplie ; jamais sans résultat)]]
  // couleurs des équipes pour le disque de repli du logo (connect/ft_logo.js) : { code: [c1, c2] } (même forme que ft_build.py:team_colors)
  function teamColors(R) { var o = {}; sortBy(R.team.filter(function (t) { return t.code !== 'NHL'; }), function (t) { return [t.code]; }).forEach(function (t) { o[t.code] = [t.color_1 || null, t.color_2 || null]; }); return o; }
  function schedOf(R) { return group(R.schedule_game, function (g) { return g.season; }, function (g) { var x = [g.game_no, g.game_date, g.opponent_code, g.is_home == null ? null : g.is_home]; if (g.result_type) { x.push(g.goals_for, g.goals_against, g.result_type); if (g.clinch_status) x.push(g.clinch_status); } return x; }); }
  // draft.po[saison] = [[ronde, association, rang, équipe A, équipe B, victoires A, victoires B]]
  function poOf(R) { var po = {}; sortBy(R.playoff_series, function (x) { return [x.season, x.round, x.conference, x.slot]; }).forEach(function (x) { (po[String(x.season)] = po[String(x.season)] || []).push([x.round, x.conference, x.slot, x.team_a_code, x.team_b_code, x.wins_a, x.wins_b]); }); return po; }
  // équipes de la page Résultats : code, noms, couleurs, lignée (fc = team.franchise_code) et active (membre de la ligue)
  function seasonTeams(R) { var mem = leagueMembers(R); return teams(R, true).map(function (x) { var t0 = R.team.filter(function (t) { return t.code === x.code; })[0]; x.c1 = t0 ? t0.color_1 || null : null; x.c2 = t0 ? t0.color_2 || null : null; x.c3 = t0 ? t0.color_3 || null : null; x.fc = t0 ? t0.franchise_code || x.code : x.code; x.active = mem ? (mem[x.code] ? 1 : 0) : (t0 && (t0.is_active === true || t0.is_active === 1) ? 1 : 0); return x; }); }
  // Fiches › Résultats (2026-12-19) : calendrier, classement, séries et équipes aux formats de la page Résultats (records/league_core.js:history
  // et cards/results_core.js les relisent) ; clinch : code de qualification saisi (repli quand la grille des séries manque) ; links : équipes de
  // la ligue liées à une autre (history_franchise_code, replaces_team_code : regroupées sous sa lignée). null tant que ces tables ne sont pas lues
  // (fiche dessinée dès ses tables, live_mount.js:ownShow). Même structure que cards/build_cards_data.py.
  function resBlock(R) {
    if (!Array.isArray(R.schedule_game) || !Array.isArray(R.standing) || !Array.isArray(R.playoff_series)) return null;
    var clinch = {}; R.standing.forEach(function (t) { if (t.clinch) (clinch[String(t.season)] = clinch[String(t.season)] || {})[t.team_code] = t.clinch; });
    var links = sortBy((R.franchise_league_team || []).filter(function (x) { return x.history_franchise_code || x.replaces_team_code; }), function (x) { return [x.team_code]; })
      .map(function (x) { return [x.team_code, nz(x.history_franchise_code), nz(x.replaces_team_code)]; });
    return { schedule: schedOf(R), standings: stdRanks(R), standing: baseStanding(R), clinch: clinch, po: poOf(R), teams: seasonTeams(R), league: Object.assign(leagueInfo(R), { teams: leagueTeams(R) }), links: links };
  }
  function assembleSeason(R) {
    var f = franchise(R), tc = teamCode(R), awardCode = {}; R.award.forEach(function (a) { awardCode[a.id] = a.code; });
    var players = sortBy(R.player.filter(function (p) { return p.origin === 'franchise'; }), function (p) { return [p.full_name]; }).map(function (p) { return { id: p.id, name: p.full_name, pos: p.position_group, key: pkey(p) }; });   // key : pour retrouver un nom tapé
    var pById = {}; R.player.forEach(function (p) { pById[p.id] = p; });
    var ranks = {}; R.standing.forEach(function (s) { (ranks[String(s.season)] = ranks[String(s.season)] || {})[s.team_code] = s.draft_rank; });
    var roles = {}; R.role_assignment.forEach(function (r) { (roles[String(r.season)] = roles[String(r.season)] || {})[r.slot] = r.player_id; });
    var ratings = {}; R.player_rating.forEach(function (r) { (ratings[String(r.season)] = ratings[String(r.season)] || {})[String(r.player_id)] = r.oa; });
    var cup = {}; R.stanley_cup_result.forEach(function (c) { cup[String(c.season)] = tc[c.champion_team_id] || null; });
    var stats = {}; R.skater_season_stats.filter(function (s) { return s.origin === 'franchise' && s.game_type === 'RS'; }).forEach(function (s) { stats[s.player_id + '|' + s.season] = [s.pts, s.g]; });
    var po = {}, poStats = {}; R.team_season_stats.filter(function (t) { return t.game_type === 'PO'; }).forEach(function (t) { po[String(t.season)] = t.result; poStats[String(t.season)] = [t.gp, t.w]; });
    // onglet Classement : base.standing[saison] = [[équipe, V, D, DP, (détails STD_DET)], …] dans l'ordre du rang (rang = index + 1) ; team_rs[saison] = [MJ, V, D, DP, BP, BC, domicile ×3, étranger ×3, VR]
    var standing = baseStanding(R);
    var teamRs = {}; R.team_season_stats.filter(function (t) { return t.game_type === 'RS'; }).forEach(function (t) { teamRs[String(t.season)] = [t.gp, t.w, t.l, t.otl, t.gf, t.ga, t.home_w, t.home_l, t.home_otl, t.away_w, t.away_l, t.away_otl, t.rw].map(function (v) { return v == null ? null : v; }); });
    var standings = stdRanks(R);
    var ORDER = [[1, 'WEST', 1], [1, 'WEST', 2], [1, 'WEST', 3], [1, 'WEST', 4], [1, 'EAST', 1], [1, 'EAST', 2], [1, 'EAST', 3], [1, 'EAST', 4], [2, 'WEST', 1], [2, 'WEST', 2], [2, 'EAST', 1], [2, 'EAST', 2], [3, 'WEST', 1], [3, 'EAST', 1], [4, 'FINAL', 1]], seriesBy = {};
    R.playoff_series.forEach(function (x) { (seriesBy[String(x.season)] = seriesBy[String(x.season)] || {})[x.round + '|' + x.conference + '|' + x.slot] = [x.wins_a, x.wins_b]; });
    var series = {}; Object.keys(seriesBy).forEach(function (k) { series[k] = ORDER.map(function (o) { return seriesBy[k][o.join('|')] || null; }); });
    // page start (vues de la copie lues) : profil des fiches pour « Même joueur ? » de l'Effectif de départ
    var out = { homo: homoPlayers(R, R.v_start_roster_candidate !== undefined || R.v_start_roster_copied !== undefined),
      // honneurs d'avant la franchise de chaque retraité (migration 131) : { id de retraite : { code : n } } ; absent (vue non installée, SQLite) → undefined, repli sur hist_awards
      real_hof: (R.hall_of_fame || []).filter(function (h) { return h.category === 'player'; }).map(function (h) { return [h.player_name, h.inducted_year]; }),   // val.hof_real_before (Retraites, 2026-12-12)
      hist_awards: (function () { var o = {}; (R.historical_award_counts || []).forEach(function (x) { o[x.award_code] = typeof x.counts === 'string' ? JSON.parse(x.counts) : x.counts; }); return o; })(), league: Object.assign(leagueInfo(R), { teams: leagueTeams(R) }), franchise: franchiseInfo(f, { date: f.current_game_date, games: f.games_per_season || 82 }), players: players, teams: seasonTeams(R),
      cap: R.salary_cap_season.map(function (c) { return [c.season, c.cap, c.floor, c.player_min, c.player_max_one_way, c.player_max_two_way, c.ahl_exemption, c.effective_on]; }), ranks: ranks,
      base: {
        series: series, roles: roles, ratings: ratings, oa_end: (function () { var o = {}; R.skater_season_stats.concat(R.goalie_season_stats).filter(function (s) { return s.origin === 'franchise' && s.game_type === 'RS' && s.oa_end != null; }).forEach(function (s) { (o[String(s.season)] = o[String(s.season)] || {})[String(s.player_id)] = s.oa_end; }); return o; })(), schedule: schedOf(R),   // résultat (160) : index 4 à 6, seulement s'il existe
        lottery: group(R.draft_lottery, function (d) { return d.draft_year; }, function (d) { return [d.pick, d.pre_lottery_rank, d.team_code]; }),
        top3: group(R.draft_top3, function (d) { return d.draft_year; }, function (d) { return [d.pick, tc[d.team_id] || null, d.player_name, d.position, d.potential]; }),
        picks: draftPicks(R),
        awards: group(sinceFirst(f, R.award_win), function (w) { return w.season; }, function (w) { return [awardCode[w.award_id], w.place, w.player_key, w.team_code, w.stat_value]; }),
        allstar: group(sinceFirst(f, R.all_star_selection), function (a) { return a.season; }, function (a) { return [a.team_level, a.position, a.player_key, a.team_code]; }), cup: cup,
        retire: group(R.retirement, function (r) { return r.retired_season; }, function (r) { return [r.team_code, r.position, r.player_key, b01(r.hof_nominee), r.hof_year, r.id, r.gp, r.g, r.a, r.plus_minus, r.w, r.so, r.sv_pct, r.gaa, r.ms_g05, r.ms_a075, r.ms_p1, r.ms_20g, r.ms_30g, r.ms_50g, r.ms_50p, r.ms_75p, r.ms_100p, r.ms_20w, r.ms_30w, r.ms_c30w, r.ms_40w, r.ms_wins]; }),
        cup_members: group(R.stanley_cup_member || [], function (m) { return m.season; }, function (m) { return [m.position_group, m.player_key]; }),
        // SV% de carrière (option hybride) : même agrégat que season/build_season_data.py
        gk_career: (function () { var o = {}; R.goalie_season_stats.forEach(function (s) { if (s.game_type !== 'RS' || !pById[s.player_id]) return;
          var k = pkey(pById[s.player_id]), a = o[k] = o[k] || [0, 0, 0], ok = s.saves != null && s.shots_against > 0;
          a[0] += s.gp || 0; if (ok) { a[1] += s.saves; a[2] += s.shots_against; } }); return o; })(),
        standing: standing
      },
      hist: sortBy(R.player.filter(function (p) { return p.origin === 'historical'; }), function (p) { return [p.full_name, p.id]; }).map(function (p) { return [p.id, p.full_name, p.position_group]; }),   // joueurs historiques proposés dans les écrans de choix d'un joueur
      contracts: R.contract.map(function (c) { return [c.player_id, c.start_on, c.end_on]; }), stats: stats, po: po, standings: standings, po_stats: poStats, team_rs: teamRs, draft: Object.assign({ start: startRoster(R) }, draftData(R), startCopy(R)), labels: labels(R),
      lg_hist: lgHist(R), cup_hist: cupHist(R), scopes: seasonScopes(R) };
    // honneurs d'avant la franchise de chaque retraité (vue de la migration 131) : { id de retraite : { code : n } } ; vue absente (SQLite,
    // migration non exécutée) ou vide (rien d'avant la franchise, l'Excel compris) → clé absente, repli sur hist_awards (connect/honors_core.js)
    if (R.v_retirement_honors_before && R.v_retirement_honors_before.length) { var rh = out.ret_hon = {}; R.v_retirement_honors_before.forEach(function (x) { (rh[x.retirement_id] = rh[x.retirement_id] || {})[x.award_code] = x.times; }); }
    return out;
  }

  // ---------- franchise et historique (setup.html) ----------
  function assembleSetup(R) {
    var f = activeFranchise(R);
    var tm = sortBy(R.team.filter(function (t) { return t.code !== 'NHL'; }), function (t) { return [t.name_en]; }).map(function (t) { var o = { code: t.code, en: t.name_en, fr: t.name_fr || t.name_en, active: isActive(t) ? 1 : 0, fc: t.franchise_code || t.code, c1: t.color_1 || null, c2: t.color_2 || null, c3: t.color_3 || null }; if (t.logo) o.logo = t.logo; return o; });
    return { franchise: f ? Object.assign({ id: f.id }, franchiseInfo(f, { locale: f.ui_locale, games: f.games_per_season || 82 })) : null, hasFranchise: !!f, teams: tm, labels: labels(R) };
  }

  // ---------- corrections de l'historique (history_edit.html) : lignes d'origine « historical », avec leur identifiant et l'indicateur « modifié à la main » ----------
  var HSK = ['gp', 'g', 'a', 'plus_minus', 'pim', 'shots', 'gwg', 'ppg', 'shg', 'ppp', 'shp', 'toi_minutes', 'fow', 'fot', 'hits', 'blocks', 'giveaways', 'takeaways'], HGK = ['gp', 'w', 'l', 'otl', 'so', 'saves', 'shots_against', 'goals_against', 'minutes', 'pim', 'g', 'a'];
  function assembleHistory(R) {
    var f = franchise(R), pl = {}; R.player.forEach(function (p) { pl[p.id] = { name: p.full_name, pos: p.position_group }; });
    function rows(list, cols, grp) { return list.filter(function (s) { return s.origin === 'historical'; }).map(function (s) { var r = [s.id, s.player_id, s.season, s.game_type, s.manual === true || s.manual === 1 ? 1 : 0].concat(cols.map(function (c) { return r2(s[c]); })); if (grp) r.push(s.position || null); return r; }); }   // grp : groupe de poste de la ligne (patineurs)
    return { franchise: f.id ? franchiseInfo(f) : null,
             homo: homoPlayers(R), players: pl, sk: rows(R.skater_season_stats, HSK, true), gk: rows(R.goalie_season_stats, HGK), pl: (function () {
        var span = {}; R.skater_season_stats.concat(R.goalie_season_stats).forEach(function (x) { var a = span[x.player_id] = span[x.player_id] || { lo: 99999, hi: 0, n: {} }; a.lo = Math.min(a.lo, x.season); a.hi = Math.max(a.hi, x.season); a.n[x.season] = 1; });
        return R.player.map(function (p) { var a = span[p.id]; return [p.id, p.full_name, p.position_group, p.hr_id || '', p.origin, a ? a.lo : 0, a ? a.hi : 0, a ? Object.keys(a.n).length : 0]; });
      })(), labels: labels(R) };
  }

  var api = { loadParts: loadParts, PARTS: PARTS, PART_CFG: PART_CFG, CARD_GLOBAL: CARD_GLOBAL, CARD_TEAM: CARD_TEAM, CARD_LISTS: CARD_LISTS, cardKind: cardKind, startRoster: startRoster, deadCap0: deadCap0, startCopy: startCopy, homoPlayers: homoPlayers, loadVersions: loadVersions, VERSION_DEPS: VERSION_DEPS, activeFranchise: activeFranchise, tableDefs: tableDefs, OPTIONAL: OPTIONAL, leagueInfo: leagueInfo, leagueTeams: leagueTeams, assembleSetup: assembleSetup, assembleHistory: assembleHistory, HSK: HSK, HGK: HGK, TABLES: TABLES, loadAll: loadAll, assembleCards: assembleCards, CARD_VIEWS: CARD_VIEWS, assembleRecords: assembleRecords, assembleLeagueRecords: assembleLeagueRecords, assembleAnalysis: assembleAnalysis, AN_TABLES: AN_TABLES, LV_TABLES: LV_TABLES, rawTables: rawTables, assembleEntry: assembleEntry, assembleEvents: assembleEvents, assembleSeason: assembleSeason, draftPicks: draftPicks, pickRow: pickRow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTLIVE = api;
})(typeof window !== 'undefined' ? window : this);

;/* Panneau Supabase partagé par les pages : connexion, envoi, rechargement. */
(function (root) {
  function panel(t, esc, sync, opts) {
    opts = opts || {};
    if (sync.user && !sync.busy && sync.msg === t('sb.connected')) sync.msg = '';   // « Connecté » déjà dit par la ligne d'état : message vidé (revue clavier 7)
    var h = '<section class="card sb"><h3>' + esc(t('sb.title')) + '</h3>';
    if (sync.user) h += '<p class="ok">' + esc(t('sb.connected')) + ' : ' + esc(sync.user) + '</p><div class="acts left">' + (opts.noPush ? '' : '<button class="btn" data-sb="push"' + (sync.busy ? ' disabled' : '') + '>' + esc(t('sb.push')) + '</button>') + '<button class="btn" data-sb="pull"' + (sync.busy ? ' disabled' : '') + '>' + esc(t('sb.pull')) + '</button><button class="btn ghost" data-sb="logout">' + esc(t('sb.logout')) + '</button></div>';
    else h += '<p class="muted">' + esc(t('sb.not_connected')) + '</p><div class="acts left"><input id="sb-email" name="email" type="email" placeholder="' + esc(t('sb.email')) + '" aria-label="' + esc(t('sb.email')) + '" autocomplete="username" spellcheck="false"><input id="sb-pw" name="password" type="password" placeholder="' + esc(t('sb.password')) + '" aria-label="' + esc(t('sb.password')) + '" autocomplete="current-password"><button class="btn" data-sb="login"' + (sync.busy ? ' disabled' : '') + '>' + esc(t('sb.login')) + '</button></div>';
    return h + (sync.busy ? '<p class="muted">' + esc(t('sb.busy')) + '</p>' : sync.msg ? '<p class="' + sync.level + '">' + esc(sync.msg) + '</p>' : '') + '</section>';
  }
  // Branche les boutons du panneau sur les fonctions de l'application (doLogin, doLogout, doPull, doPush) ; draw redessine la page
  function wire(rootEl, app, client, draw) {
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b || !b.dataset.sb) return;
      var act = b.dataset.sb, s = app.sync;
      if (act === 'login') { var em = document.getElementById('sb-email').value.trim(), pw = document.getElementById('sb-pw').value; s.busy = true; draw(); app.doLogin(client, em, pw).then(function (ok) { return ok ? app.doPull(client, true) : null; }).then(function () { draw(); }); }
      else if (act === 'logout') { app.doLogout(client); draw(); }
      else if (act === 'pull') { s.busy = true; draw(); app.doPull(client).then(function () { draw(); }); }
      else if (act === 'push') { s.busy = true; draw(); app.doPush(client).then(function () { draw(); }); }
    }, true);
  }
  // Téléchargement d'un fichier produit par la page (CSV, JSON, ZIP de l'export) : seule définition ; l'adresse temporaire est libérée après le clic
  function download(name, data, type) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([data], { type: type }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }
  // CSV des pages de saisie (produits à la virgule, en-têtes = colonnes de la base) → format Excel de l'export de la franchise
  // (décision du 2026-11-18, étendue le 2026-12-14) : BOM UTF-8, séparateur « ; », décimale à la virgule en français, lignes vides retirées.
  // L'importation de l'outil (season/import_tools.js) relit ce format (BOM retiré, séparateur détecté).
  function excelCsv(text, lang) {
    var s = String(text || '').replace(/^﻿/, ''), rows = [], row = [], f = '', q = false, i, c;
    for (i = 0; i < s.length; i++) {
      c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\r') { /* fin de ligne CRLF */ } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    function cell(v) { if (lang === 'fr' && /^-?\d+\.\d+$/.test(v)) v = v.replace('.', ','); return /[;"\r\n]|^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    return '﻿' + rows.filter(function (r) { return r.join('') !== '' || r.length > 1; }).map(function (r) { return r.map(cell).join(';'); }).join('\r\n') + '\r\n';
  }
  // Nom d'un fichier exporté (2026-12-14, Gabriel : « noms clairs bilingues ») : morceaux lus dans les libellés de la langue de l'écran
  // (équipe, page, onglet, saison, type de match), sans accents ni caractères spéciaux, séparés par « _ » ; morceau vide ignoré.
  // Ex. MTL_Debut-de-saison_Calendrier_2049-50.csv / MTL_Start-of-season_Schedule_2049-50.csv
  function fileName(parts, ext) {
    return parts.filter(function (p) { return p != null && String(p).trim() !== ''; }).map(function (p) {
      return String(p).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }).filter(function (p) { return p; }).join('_') + '.' + ext;
  }
  var api = { panel: panel, wire: wire, download: download, excelCsv: excelCsv, fileName: fileName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTP = api;
})(typeof window !== 'undefined' ? window : this);

;/* Choix d'un joueur (FTPC) : liste déroulante (datalist) + saisie libre, sur le modèle du menu d'équipe (FTTC, team_combo.js).
   Maquette approuvée : docs/maquettes/saisie_joueurs_echanges.html.
   Un joueur : { id, name, g: 'F' | 'D' | 'G', o: 'franchise' | 'historical' }.
   Le texte saisi se résout en un état (sans accents ni majuscules) :
     linked / hist : nom exact d'un joueur du bon groupe (franchise / historique) ;
     group         : nom exact, mais le joueur est inscrit dans un autre groupe (pas de lien tant que le poste n'est pas corrigé) ;
     near          : nom à 1 faute d'un joueur connu du même groupe (2 fautes à partir de 10 caractères ; Damerau-Levenshtein) ;
     free / new    : inconnu (unknownState : 'free' = gardé en texte, 'new' = joueur à créer) ;
     ''            : champ vide.
   Règle visuelle : trait plein = lié à une fiche ; trait pointillé = pas de fiche. L'icône dit l'état ; son texte est lu par aria-describedby.
   Aucune donnée ni texte en dur : t(key) renvoie le libellé, esc(s) échappe le HTML (fonctions de la page). */
(function (root) {
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var NM = root.FTNAMES || (typeof require !== 'undefined' ? require('./ft_names.js') : null);
  var norm = NM.fold, fill = TX.fill;   // fill : remplace toutes les occurrences (val.pl_near contient {0} deux fois)

  // distance de Damerau-Levenshtein (transposition de deux lettres voisines = 1 faute)
  function dist(a, b) {
    a = String(a); b = String(b);
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }

  function isHist(p) { return p.o === 'historical' || p.o === 'h'; }
  function inGroup(p, g) { return !g || p.g === g; }
  function nearLimit(n) { return n.length >= 10 ? 2 : 1; }

  // À la validation (Entrée, Tab, sortie du champ) : un début de prénom ou de nom (3 lettres au moins) qui ne désigne
  // qu'un seul joueur du groupe est complété (« taip » → « Toni Taipalus »). Sinon le texte est rendu tel quel.
  function complete(text, group, list) {
    var n = norm(text); if (n.length < 3) return text;
    if ((list || []).some(function (p) { return norm(p.name) === n; })) return text;
    var hit = (list || []).filter(function (p) {
      if (!inGroup(p, group)) return false;
      var full = norm(p.name);
      return full.indexOf(n) === 0 || full.split(' ').some(function (w) { return w.indexOf(n) === 0; });
    });
    return hit.length === 1 ? hit[0].name : text;
  }

  // → { st, p, near } ; p = le joueur reconnu (linked, hist, group), near = le joueur proche (near), sinon null.
  // opts.near === false : pas de recherche de nom proche (nom venu de la base, non saisi ni modifié pendant la séance).
  function resolve(text, group, list, unknownState, opts) {
    var n = norm(text); list = list || [];
    if (!n) return { st: '', p: null, near: null };
    // étiquette d'homonyme « Nom (D · …) » (p.label, connect/homonym_ui.js) : désigne un seul joueur ; sinon le nom
    var lb = list.filter(function (p) { return p.label && norm(p.label) === n; }); if (lb.length) return { st: isHist(lb[0]) ? 'hist' : 'linked', p: lb[0], near: null };
    var ex = list.filter(function (p) { return norm(p.name) === n; });
    var same = ex.filter(function (p) { return inGroup(p, group); });
    if (same.length) return { st: isHist(same[0]) ? 'hist' : 'linked', p: same[0], near: null };
    if (ex.length) return { st: 'group', p: ex[0], near: null };
    if (!opts || opts.near !== false) {
      var lim = nearLimit(n), best = null, bd = lim + 1;
      list.forEach(function (p) { if (!inGroup(p, group)) return; var d = dist(n, norm(p.name)); if (d <= lim && d < bd) { bd = d; best = p; } });
      if (best) return { st: 'near', p: null, near: best };
    }
    return { st: unknownState === 'new' ? 'new' : 'free', p: null, near: null };
  }

  var KEY = { linked: 'ui.pl_state_linked', hist: 'ui.pl_state_hist', free: 'ui.pl_state_free', new: 'ui.pl_state_new', group: 'val.pl_group', homo: 'val.player_exists' };   // homo : nom exact d'un joueur connu, réponse à « Même joueur ? » attendue
  // nearKey (facultatif) : libellé du nom proche propre à l'écran (Analyse › Transactions : ah.tr.f_near, passé par ctx.near), sinon val.pl_near / val.pl_near_new
  function stateKey(res, unknownState, nearKey) {
    if (!res || !res.st) return '';
    if (res.st === 'near') return nearKey || (unknownState === 'new' ? 'val.pl_near_new' : 'val.pl_near');
    return KEY[res.st] || '';
  }
  // texte complet de l'état (infobulle, aria-describedby, message sous la grille)
  function stateText(res, unknownState, t, nearKey) {
    var k = stateKey(res, unknownState, nearKey); if (!k) return '';
    if (res.st === 'near') return fill(t(k), [res.near.name]);
    if (res.st === 'group') return fill(t(k), [res.p.name, t('pc.' + res.p.g)]);
    return t(k);
  }
  // un avertissement (near, group) se signale aussi sur la cellule : <td class="ci warn">
  function isWarn(res) { return !!res && (res.st === 'near' || res.st === 'group'); }

  var IC = {
    ok: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8.4l2.1 2.1 4-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1.9 14.7 13.8H1.3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.2v3.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.8" r="1" fill="currentColor"/></svg>',
    free: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.1"/></svg>',
    nw: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.1"/><path d="M8 4.8v6.4M4.8 8h6.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    err: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  var ST_IC = { linked: 'ok', hist: 'ok', free: 'free', new: 'nw', near: 'warn', group: 'warn', homo: 'warn' };
  function idOf(r, c) { return 'pcb-' + String(r).replace(/[^A-Za-z0-9_-]/g, '-') + '-' + String(c).replace(/[^A-Za-z0-9_-]/g, '-'); }

  // bouton « Lier à … » : button.pcb-sug[data-act="pcb-accept"][data-r][data-c][data-name][data-pid]
  function suggestionHTML(r, c, near, unknownState, esc, t) {
    if (!near) return '';
    var txt = fill(t(stateKey({ st: 'near' }, unknownState)), [near.name]);
    return '<button type="button" class="pcb-sug" data-act="pcb-accept" data-r="' + esc(r) + '" data-c="' + esc(c) + '" data-name="' + esc(near.name) + '"' + (near.id != null ? ' data-pid="' + esc(near.id) + '"' : '') +
      ' title="' + esc(txt) + '">' + esc(fill(t('ui.pl_link_to'), [near.name])) + '</button>';
  }

  // o = { r, c, value, list, group, unknown: 'free'|'new', listId, label, touched (défaut true), noSug, res (facultatif, déjà calculé),
  //       combo (case « Joueur » unique, 2026-12-08 : liste flottante #ft-pl au lieu d'une datalist ; écrans exclus : agent libre, réclamation, reçu) }
  // → <span class="pcb" data-st="…"><span class="pcb-f"><input class="cell pcombo" list data-r data-c …><span class="pcb-mk" id>…</span></span>[button.pcb-sug]</span>
  var COMBO_ATTR = ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ft-pl"';
  function cellHTML(o, esc, t) {
    var res = o.res || resolve(o.value, o.group, o.list, o.unknown, { near: o.touched !== false });
    var id = idOf(o.r, o.c), txt = stateText(res, o.unknown, t);
    return '<span class="pcb' + (o.combo ? ' pl' : '') + '" data-st="' + res.st + '"><span class="pcb-f"><input class="cell pcombo"' + (o.combo ? COMBO_ATTR : o.listId ? ' list="' + esc(o.listId) + '"' : '') +
      ' data-r="' + esc(o.r) + '" data-c="' + esc(o.c) + '" value="' + esc(o.value == null ? '' : o.value) + '" autocomplete="off" spellcheck="false" aria-label="' + esc(o.label || '') + '"' + (txt ? ' aria-describedby="' + id + '"' : '') + '>' +
      (res.st ? '<span class="pcb-mk" id="' + id + '" title="' + esc(txt) + '">' + IC[ST_IC[res.st]] + '<span class="vh">' + esc(txt) + '</span></span>' : '') + '</span>' +
      (res.st === 'near' && !o.noSug ? suggestionHTML(o.r, o.c, res.near, o.unknown, esc, t) : '') + '</span>';
  }

  // une option par joueur ; label = poste et origine, affichés à côté du nom (Chrome, Edge, Firefox)
  function datalistHTML(id, list, esc, t) {
    return '<datalist id="' + esc(id) + '">' + (list || []).map(function (p) {
      return '<option value="' + esc(p.label || p.name) + '" label="' + esc(t('pc.' + p.g) + ' · ' + t(isHist(p) ? 'ui.pl_opt_hist' : 'ui.pl_opt_franchise')) + '"></option>';
    }).join('') + '</datalist>';
  }

  // légende au-dessus de la grille ; withNew = échange (côté reçu), sinon « hors base »
  function legendHTML(withNew, esc, t) {
    return '<div class="pcb-legend" role="note"><span>' + esc(t('ui.pl_legend')) + '</span>' +
      '<span class="lg ok">' + IC.ok + '<span>' + esc(t('ui.pl_lg_linked')) + '</span></span>' +
      '<span class="lg wn">' + IC.warn + '<span>' + esc(t('ui.pl_lg_near')) + '</span></span>' +
      (withNew ? '<span class="lg">' + IC.nw + '<span>' + esc(t('ui.pl_lg_new')) + '</span></span>'
        : '<span class="lg fr">' + IC.free + '<span>' + esc(t('ui.pl_lg_free')) + '</span></span>') + '</div>';
  }

  // ======================= Case « Joueur » unique (maquette docs/maquettes/saisie_nom_joueur.html, validée par Gabriel le 2026-12-08) =======================
  // Une seule façon de choisir un joueur : saisie libre, liste flottante #ft-pl (connect/grid_input.js) et résolution par nom.
  // Joueur proposé : { id, name, first, last, g ('F'|'D'|'G'), pos (C, LW…), by (année de naissance), no (numéro), st [[arrivée, départ|null, numéro]],
  //                    label (étiquette d'homonyme ou null), o ('franchise'|'historical') }.
  // Contexte ctx : { players, date (AAAA-MM-JJ ou null), season (année de début), kind 'closed' (joueur existant) | 'open' (écrans exclus :
  //   agent libre, réclamation, joueur reçu ; anciens et historiques, nouveau nom accepté), only ({ id: 1 } : joueurs admissibles imposés,
  //   Alignement et Statistiques « sous contrat » ; aucun joueur grisé), offKey (refus d'un joueur hors de only), t (libellés) }.
  //   kind 'card' (page Fiches, maquette fiches_choix_joueur approuvée le 2026-12-10) : { players, exclude (joueur affiché, case « Comparer avec »),
  //   meta(p) (période de la carrière), t } ; voir cardMatch et cardResolve.
  //   Options du contexte 'card' (Analyse › Transactions, filtre Joueur, maquette echanges_filtre_joueur approuvée le 2026-12-12) :
  //   enterKey (libellé de la touche Entrée au pied de la liste, sinon card.pick_keys_enter) ; near (clé du libellé du nom proche, {0} = nom) :
  //   aucun nom ne correspond → les noms proches (nearOf), choisissables, sous l'en-tête court de cette clé.
  // Règle 1 (Gabriel) : actifs avec l'équipe à la date de la ligne (même règle qu'events_core.activeAt), sinon pendant la saison de l'onglet.
  function seasonLabel(y) { return y == null ? '' : y + '-' + String((+y + 1) % 100).padStart(2, '0'); }
  function activeAt(p, d) { return (p.st || []).some(function (s) { return s[0] <= d && (s[1] == null || s[1] >= d); }); }
  // pendant la saison y : FTSTATS.seasonWindow (16 septembre au 15 septembre, 2026-12-13) ; first : 1re saison de la franchise (sans début)
  function win(y, first) { var ST = root.FTSTATS || (typeof require === 'function' ? require('./ft_stats.js') : null), w = ST.seasonWindow(y, first); return { a: w.from || '', b: w.to }; }
  function activeIn(p, y, first) { var w = win(y, first); return (p.st || []).some(function (s) { return s[0] <= w.b && (s[1] == null || s[1] >= w.a); }); }
  function eligible(p, ctx) { if (ctx.only) return !!ctx.only[p.id]; if (ctx.date) return activeAt(p, ctx.date); return ctx.season != null ? activeIn(p, ctx.season, ctx.first) : true; }
  // mots du nom replié (espaces et traits d'union : « Harvey-Pinard » → harvey, pinard), avec leur position dans le nom replié
  function words(fn) { var out = [], re = /[^\s-]+/g, m; while ((m = re.exec(fn))) out.push({ w: m[0], i: m.index }); return out; }
  // Correspondance d'un texte replié n avec un joueur : début du nom complet, ou chaque mot tapé = début d'un mot différent du nom, dans
  // n'importe quel ordre. → null, ou { rank, marks } : rang 0 nom exact (ou étiquette), 1 nom de famille (le 1er mot tapé commence le nom
  // de famille), 2 autre ; marks = plages [début, fin] trouvées dans le nom (pour <mark>).
  function hit(p, n) {
    if (!n) return null;
    var fn = norm(p.name);
    if (fn === n || (p.label && norm(p.label) === n)) return { rank: 0, marks: [[0, fn === n ? p.name.length : 0]] };
    var ln = p.last ? norm(p.last) : '', ls = ln && fn.length >= ln.length && fn.slice(fn.length - ln.length) === ln ? fn.length - ln.length : -1;
    var ws = words(fn); if (ls < 0) ls = ws.length ? ws[ws.length - 1].i : 0;
    if (fn.indexOf(n) === 0) return { rank: ls === 0 ? 1 : 2, marks: [[0, n.length]] };
    var toks = n.split(' '), used = {}, marks = [], fam = false;
    for (var i = 0; i < toks.length; i++) {
      var j = -1; for (var k = 0; k < ws.length; k++) if (!used[k] && ws[k].w.indexOf(toks[i]) === 0) { j = k; break; }
      if (j < 0) return null; used[j] = 1; marks.push([ws[j].i, ws[j].i + toks[i].length]); if (i === 0 && ws[j].i >= ls) fam = true;
    }
    return { rank: fam ? 1 : 2, marks: marks };
  }
  function lastOf(p) { return p.last || String(p.name || '').split(' ').slice(-1)[0] || ''; }
  function firstOf(p) { return p.first || String(p.name || '').split(' ')[0] || ''; }
  function byName(a, b) { return norm(lastOf(a.p)).localeCompare(norm(lastOf(b.p))) || norm(firstOf(a.p)).localeCompare(norm(firstOf(b.p))) || a.p.id - b.p.id; }
  // raison d'un joueur de la saison absent à la date : { k: 'ui.pl_left' | 'ui.pl_arrived', p: [date] }, ou null si elle n'est pas connue
  function whyOff(p, ctx) {
    if (!ctx.date) return null;
    var st = (p.st || []).slice().sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }), before = null, after = null;
    st.forEach(function (s) { if (s[1] && s[1] < ctx.date) before = s; if (!after && s[0] > ctx.date) after = s; });
    return before ? { k: 'ui.pl_left', p: [before[1]] } : after ? { k: 'ui.pl_arrived', p: [after[0]] } : null;
  }
  // numéro du joueur : celui du séjour à la date (ou du dernier séjour de la saison), sinon p.no
  function numberOf(p, ctx) {
    var st = (p.st || []).filter(function (s) { return s[2] != null && (ctx.date ? s[0] <= ctx.date && (s[1] == null || s[1] >= ctx.date) : ctx.season == null || (function (w) { return s[0] <= w.b && (s[1] == null || s[1] >= w.a); })(win(ctx.season, ctx.first))); });
    return st.length ? st[st.length - 1][2] : p.no != null ? p.no : null;
  }
  // → { n, on: [{ p, h }], off: [{ p, h, why }] } : on = choisissables, triés (nom exact, nom de famille, alphabétique) ; off = joueurs de la
  // saison absents à la date (grisés). Sans texte (liste complète, Alt+↓) : tous les admissibles, par nom.
  // ctx.show ({ id: 1 }, facultatif) : joueurs montrés dans la liste (forList), parmi les admissibles (Alignement : le groupe du rôle)
  // Fiches (maquette docs/maquettes/fiches_choix_joueur.html, approuvée par Gabriel le 2026-12-10, toutes les recommandations) : ctx.kind 'card',
  // joueur affiché ou comparé. Tous les joueurs de la liste (aucune date ni saison) ; ceux du mode franchise d'abord (fr), ceux d'avant la franchise
  // ensuite (hi) ; ctx.exclude : le joueur affiché, retiré de la liste « Comparer avec ». → { n, on: fr puis hi, fr, hi, off: [] }
  function cardMatch(q, ctx) {
    var n = norm(q), fr = [], hi = [];
    (ctx.players || []).forEach(function (p) { if (ctx.exclude != null && p.id === ctx.exclude) return; var h = n ? hit(p, n) : { rank: 3, marks: [] }; if (h) (isHist(p) ? hi : fr).push({ p: p, h: h }); });
    var by = function (a, b) { return a.h.rank - b.h.rank || byName(a, b); }; fr.sort(by); hi.sort(by);
    return { n: n, on: fr.concat(hi), fr: fr, hi: hi, off: [] };
  }
  function match(q, ctx, forList) {
    if (ctx.kind === 'card') return cardMatch(q, ctx);
    var n = norm(q), on = [], off = [], L = ctx.players || [];
    if (forList && ctx.show) L = L.filter(function (p) { return ctx.show[p.id]; });
    if (ctx.kind === 'open') {
      L.forEach(function (p) { if (p.o !== 'historical' && eligible(p, Object.assign({}, ctx, { only: null }))) return; var h = n ? hit(p, n) : null; if (h) on.push({ p: p, h: h }); });
      on.sort(function (a, b) { return (isHist(a.p) - isHist(b.p)) || a.h.rank - b.h.rank || byName(a, b); });
      return { n: n, on: on, off: [] };
    }
    L.forEach(function (p) {
      if (isHist(p)) return;
      var h = n ? hit(p, n) : { rank: 3, marks: [] }; if (!h) return;
      if (eligible(p, ctx)) on.push({ p: p, h: h });
      else if (n && !ctx.only && ctx.date && ctx.season != null && activeIn(p, ctx.season, ctx.first)) off.push({ p: p, h: h, why: whyOff(p, ctx) });
    });
    on.sort(function (a, b) { return a.h.rank - b.h.rank || byName(a, b); }); off.sort(function (a, b) { return a.h.rank - b.h.rank || byName(a, b); });
    return { n: n, on: on, off: off };
  }
  // Résolution d'un texte validé (Entrée, Tab, sortie du champ, collage) dans une case fermée :
  // → { ok: true, pid } (null si vide) | { ok: false, k, p, stay } (stay : plusieurs joueurs, Entrée garde le focus et rouvre la liste).
  // Fiches (ctx.kind 'card', 2026-12-10) : étiquette d'homonyme, nom exact unique, sinon début unique ; plusieurs joueurs : refus (stay) ;
  // le joueur affiché choisi dans « Comparer avec » : refusé avec sa raison (card.pick_same). Les joueurs d'avant la franchise sont choisissables.
  function cardResolve(raw, ctx) {
    var n = norm(raw), all = cardMatch(raw, Object.assign({}, ctx, { exclude: null })), L = ctx.players || [];
    var lb = L.filter(function (p) { return p.label && norm(p.label) === n; }), exact = all.on.filter(function (x) { return x.h.rank === 0; }), one = null;
    if (lb.length === 1) one = lb[0];
    else if (exact.length === 1) one = exact[0].p;
    else if (exact.length > 1) return { ok: false, k: 'val.pl_ambiguous', p: [raw, exact.length], stay: true };
    else if (all.on.length === 1) one = all.on[0].p;
    else if (all.on.length > 1) return { ok: false, k: 'val.pl_ambiguous', p: [raw, all.on.length], stay: true };
    if (!one) return { ok: false, k: 'val.bad_player_list', p: [raw] };
    if (ctx.exclude != null && one.id === ctx.exclude) return { ok: false, k: 'card.pick_same', p: [one.name] };
    return { ok: true, pid: one.id };
  }
  // noms proches d'un texte sans correspondance (contexte 'card' avec ctx.near) : 1 faute, 2 dès 10 lettres (même limite que resolve), comparé au nom
  // complet et à chacun de ses mots ; 3 au plus, du plus proche au plus loin. → [{ p, h: { rank, marks: [] }, d }]
  function nearOf(q, ctx) {
    var n = norm(q); if (n.length < 3) return [];
    var lim = nearLimit(n), out = [];
    (ctx.players || []).forEach(function (p) {
      if (ctx.exclude != null && p.id === ctx.exclude) return;
      var fn = norm(p.name), d = [fn].concat(fn.split(/[\s-]+/)).reduce(function (m, w) { return Math.min(m, dist(n, w)); }, Infinity);
      if (d <= lim) out.push({ p: p, h: { rank: 3, marks: [] }, d: d });
    });
    return out.sort(function (a, b) { return a.d - b.d || byName(a, b); }).slice(0, 3);
  }
  function resolvePick(q, ctx) {
    var raw = String(q == null ? '' : q).trim(), t = ctx.t || function (k) { return k; }, n = norm(raw); if (!raw) return { ok: true, pid: null };
    if (ctx.kind === 'card') return cardResolve(raw, ctx);
    var L = (ctx.players || []).filter(function (p) { return !isHist(p); });
    var lb = L.filter(function (p) { return p.label && norm(p.label) === n; })[0];
    if (lb && eligible(lb, ctx)) return { ok: true, pid: lb.id };
    var m = match(raw, ctx), exact = m.on.filter(function (x) { return x.h.rank === 0; });
    if (exact.length === 1) return { ok: true, pid: exact[0].p.id };
    if (exact.length > 1) return { ok: false, k: 'val.pl_ambiguous', p: [raw, exact.length], stay: true };
    if (m.on.length === 1 && !lb) return { ok: true, pid: m.on[0].p.id };   // début unique : complété (comme FTPC.complete)
    if (m.on.length > 1 && !lb) return { ok: false, k: 'val.pl_ambiguous', p: [raw, m.on.length], stay: true };
    var o = lb ? { p: lb, why: whyOff(lb, ctx) } : m.off[0];
    if (!o && ctx.only) { var ex = L.filter(function (p) { return norm(p.name) === n; })[0]; if (ex) o = { p: ex, why: null }; }
    if (o) {
      if (o.why) return { ok: false, k: 'val.pl_inactive_on', p: [o.p.name, ctx.date, fill(t(o.why.k), o.why.p)] };
      return { ok: false, k: ctx.offKey || 'val.pl_inactive_season', p: [o.p.name, seasonLabel(ctx.season)] };
    }
    return { ok: false, k: 'val.bad_player_list', p: [raw] };
  }
  // texte à écrire dans la case pour un joueur choisi : son étiquette d'homonyme, sinon son nom
  function pickText(p) { return p.label || p.name; }
  function escH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function marked(name, marks) {
    var s = '', pos = 0; marks.filter(function (m) { return m[1] > m[0]; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (m) { if (m[0] < pos) return; s += escH(name.slice(pos, m[0])) + '<mark>' + escH(name.slice(m[0], m[1])) + '</mark>'; pos = m[1]; });
    return s + escH(name.slice(pos));
  }
  // homonymes (même nom replié parmi les joueurs proposés) : « né en AAAA » s'ajoute dans la liste
  function homoSet(L) { var by = {}, out = {}; (L || []).forEach(function (p) { var k = norm(p.name); (by[k] = by[k] || []).push(p.id); }); Object.keys(by).forEach(function (k) { if (by[k].length > 1) by[k].forEach(function (id) { out[id] = 1; }); }); return out; }
  var MAX = 8, PRE = 'ft-pl';
  // Rendu de la liste (balisage attendu par common/style.css, bloc « Liste des joueurs d'une case Joueur ») ; act = index de l'option active (−1 : aucune) ;
  // full = liste complète par groupe de poste (Alt+↓). → { html, ids (pid ou 'new', dans l'ordre des options choisissables), count }
  function listHTML(q, ctx, act, full) {
    var t = ctx.t || function (k) { return k; }, f = function (k, p) { return fill(t(k), p); };
    var m = match(full ? '' : q, ctx, true), h = '', ids = [], homo = homoSet(ctx.players), qt = String(q == null ? '' : q).trim();
    var colh = '<span class="c">' + escH(t('col.position', true)) + '</span><span class="n">' + escH(t('col.number')) + '</span>';
    function opt(x, dis, extra) {
      var p = x.p, i = dis ? -1 : ids.length, meta = extra || (ctx.kind === 'card' ? (ctx.meta ? ctx.meta(p) : '') : homo[p.id] && p.by ? f('ui.homonym_born', [p.by]) : ''), no = numberOf(p, ctx), pp = p.pos || p.g;
      if (!dis) ids.push(p.id);
      return '<div class="pl-opt" role="option" id="' + PRE + '-o' + (dis ? 'x' : '') + p.id + '"' + (dis ? ' aria-disabled="true"' : ' data-pid="' + p.id + '" data-i="' + i + '"') + ' aria-selected="' + (!dis && i === act) + '">' +
        '<span class="nm">' + marked(p.name, x.h.marks) + (meta ? '<span class="meta">' + escH(meta) + '</span>' : '') + '</span>' +
        '<span class="pp">' + (pp ? escH(t('pc.' + pp)) : '') + '</span><span class="no">' + (no != null ? escH(no) : '') + '</span></div>';
    }
    // Fiches (2026-12-10) : méta de chaque nom = période de la carrière (ctx.meta) ; Alt+↓ : joueurs du mode franchise seulement, par groupe de poste ;
    // frappe : deux groupes, mode franchise (8 au plus) puis d'avant la franchise (le reste de la place, 3 au moins)
    function grp(id, title, xs, max, head) {
      return xs.length ? '<div role="group" aria-labelledby="' + PRE + '-g' + id + '"><span class="gh" id="' + PRE + '-g' + id + '"><span>' + escH(title) + '</span>' + (head === false ? '' : colh) + '</span>' + xs.slice(0, max).map(function (x) { return opt(x); }).join('') +
        (xs.length > max ? '<span class="more">' + escH(f('nav.find_more', [xs.length - max])) + '</span>' : '') + '</div>' : '';
    }
    if (ctx.kind === 'card') {
      if (full) ['F', 'D', 'G'].forEach(function (g) { h += grp(g, t('pre.grp_' + g), m.fr.filter(function (x) { return x.p.g === g; }).sort(byName), Infinity); });
      else {
        var nAll = m.fr.length + m.hi.length;
        if (nAll > 1 && act < 0) h += '<span class="stat" role="status">' + escH(f('ui.pl_count', [nAll])) + '</span>';
        h += grp('f', t('card.pick_grp_fr'), m.fr, MAX) + grp('h', t('card.pick_grp_hist'), m.hi, Math.max(3, MAX - Math.min(m.fr.length, MAX)));
        var nr = !nAll && ctx.near ? nearOf(qt, ctx) : [];
        if (nr.length) h += '<p class="none" role="status">' + escH(stateText({ st: 'near', near: nr[0].p }, 'free', t, ctx.near)) + '</p>' + grp('n', t(ctx.near, true), nr, 3);
        else if (!nAll) h += '<p class="none" role="status">' + escH(f('val.bad_player_list', [qt])) + '</p>';
      }
    } else if (ctx.kind === 'open') {
      var old = m.on.filter(function (x) { return !isHist(x.p); }).slice(0, 5), hs = m.on.filter(function (x) { return isHist(x.p); }).slice(0, 4);
      if (old.length) h += '<div role="group" aria-labelledby="' + PRE + '-g1"><span class="gh" id="' + PRE + '-g1"><span>' + escH(t('nav.find_old')) + '</span>' + colh + '</span>' + old.map(function (x) {
        var l = (x.p.st || []).map(function (s) { return s[1]; }).filter(Boolean).sort().pop(); return opt(x, false, l ? f('nav.find_left', [String(l).slice(0, 4)]) : ''); }).join('') + '</div>';
      if (hs.length) h += '<div role="group" aria-labelledby="' + PRE + '-g2"><span class="gh" id="' + PRE + '-g2"><span>' + escH(t('nav.find_other')) + '</span></span>' + hs.map(function (x) { return opt(x, false, t('nav.find_hist')); }).join('') + '</div>';
      if (m.n) { var ni = ids.length; ids.push('new'); h += '<div role="group"><div class="pl-opt nw" role="option" id="' + PRE + '-onew" data-pid="new" data-i="' + ni + '" aria-selected="' + (act === ni) + '">' + IC.nw + '<span>' + escH(f('ui.pl_new_opt', [qt])) + '</span></div></div>'; }
    } else if (full) {
      ['F', 'D', 'G'].forEach(function (g) {
        var xs = m.on.filter(function (x) { return x.p.g === g; }).sort(byName); if (!xs.length) return;
        h += '<div role="group" aria-labelledby="' + PRE + '-g' + g + '"><span class="gh" id="' + PRE + '-g' + g + '"><span>' + escH(t('pre.grp_' + g)) + '</span>' + colh + '</span>' + xs.map(function (x) { return opt(x); }).join('') + '</div>';
      });
    } else {
      var scope = ctx.date && !ctx.only ? f('ui.pl_grp_date', [ctx.date]) : f('ui.pl_grp_season', [seasonLabel(ctx.season)]), on = m.on.slice(0, MAX);
      if (on.length > 1 && act < 0) h += '<span class="stat" role="status">' + escH(f('ui.pl_many', [m.on.length])) + '</span>';
      if (on.length) h += '<div role="group" aria-labelledby="' + PRE + '-g0"><span class="gh" id="' + PRE + '-g0"><span>' + escH(scope) + '</span>' + colh + '</span>' + on.map(function (x) { return opt(x); }).join('') +
        (m.on.length > MAX ? '<span class="more">' + escH(f('nav.find_more', [m.on.length - MAX])) + '</span>' : '') + '</div>';
      else h += '<p class="none" role="status">' + escH(ctx.date && !ctx.only ? f('ui.pl_none_date', [ctx.date, qt]) : f('ui.pl_none_season', [seasonLabel(ctx.season), qt])) + '</p>';
      if (m.off.length) h += '<div role="group" aria-labelledby="' + PRE + '-gx"><span class="gh" id="' + PRE + '-gx"><span>' + escH(ctx.date ? t('ui.pl_grp_off') : f('ui.pl_grp_off_season', [seasonLabel(ctx.season)])) + '</span></span>' +
        m.off.slice(0, 3).map(function (x) { return opt(x, true, x.why ? f(x.why.k, x.why.p) : f('ui.pl_grp_off_season', [seasonLabel(ctx.season)])); }).join('') + '</div>';
    }
    h += '<p class="foot" aria-hidden="true"><span>' + escH(t('nav.find_keys')) + '</span><span>' + escH(t(ctx.enterKey || (ctx.kind === 'card' ? 'card.pick_keys_enter' : 'ui.pl_keys_enter'))) + '</span><span>' + escH(t('ui.pl_keys_tab')) + '</span><span>' + escH(t('nav.find_esc')) + '</span>' + (ctx.kind === 'open' ? '' : '<span>' + escH(t('ui.pl_keys_all')) + '</span>') + '</p>';
    return { html: h, ids: ids, count: m.on.length };
  }
  // annonce du nombre de joueurs proposés (lecteurs d'écran) ; 0 : le message « aucun joueur » de la liste
  function countText(n, q, ctx) {
    var t = ctx.t || function (k) { return k; };
    if (n === 1) return t('ui.pl_count_one');
    if (n > 1) return fill(t('ui.pl_count'), [n]);
    if (ctx.kind === 'card') { var nr = ctx.near ? nearOf(q, ctx) : []; return nr.length ? stateText({ st: 'near', near: nr[0].p }, 'free', t, ctx.near) : fill(t('val.bad_player_list'), [String(q || '').trim()]); }
    return ctx.kind === 'open' ? '' : fill(t(ctx.date && !ctx.only ? 'ui.pl_none_date' : 'ui.pl_none_season'), [ctx.date && !ctx.only ? ctx.date : seasonLabel(ctx.season), String(q || '').trim()]);
  }
  // Joueur proposé à partir des données d'une page : séjours [[arrivée, départ, numéro]] (stints : [pid, arrivée, départ, numéro]),
  // naissance tirée de homo (birth_date), étiquette d'homonyme (labels : { id: étiquette }).
  function people(list, o) {
    o = o || {}; var st = {}, by = {};
    (o.stints || []).forEach(function (s) { (st[s[0]] = st[s[0]] || []).push([s[1], s[2] == null ? null : s[2], s[3] == null ? null : s[3]]); });
    (o.homo || []).forEach(function (h) { if (h.birth_date) by[h.id] = +String(h.birth_date).slice(0, 4); });
    return (list || []).map(function (p) {
      return { id: p.id, name: p.name, first: p.first || null, last: p.last || null, g: p.g || p.pos || null, pos: p.pos1 || null, by: by[p.id] || null, no: p.no == null ? null : p.no,
        st: st[p.id] || [], label: (o.labels || {})[p.id] || null, o: p.o || 'franchise' };
    });
  }
  // case « Joueur » (balisage de la maquette, section 3) ; o = { r, c, value, label, st: 'linked'|'new'|'' }
  function comboHTML(o, esc, t) {
    var id = idOf(o.r, o.c), desc = o.st === 'linked' ? t('ui.pl_state_linked') : o.st === 'new' ? t('ui.pl_state_new') : '';
    return '<span class="pcb pl" data-st="' + (o.st || '') + '"><span class="pcb-f"><input class="cell pcombo" data-r="' + esc(o.r) + '" data-c="' + esc(o.c) + '" value="' + esc(o.value == null ? '' : o.value) + '"' + COMBO_ATTR + ' autocomplete="off" spellcheck="false" aria-label="' + esc(o.label || '') + '"' + (desc ? ' aria-describedby="' + id + '"' : '') + '>' +
      (o.st ? '<span class="pcb-mk" id="' + id + '" title="' + esc(desc) + '">' + (o.st === 'new' ? IC.nw : IC.ok) + '<span class="vh">' + esc(desc) + '</span></span>' : '') + '</span></span>';
  }

  var api = { norm: norm, dist: dist, complete: complete, resolve: resolve, stateKey: stateKey, stateText: stateText, isWarn: isWarn,
    cellHTML: cellHTML, datalistHTML: datalistHTML, legendHTML: legendHTML, suggestionHTML: suggestionHTML, fill: fill, IC: IC,
    hit: hit, marked: marked, match: match, nearOf: nearOf, resolvePick: resolvePick, listHTML: listHTML, countText: countText, pickText: pickText, people: people, comboHTML: comboHTML,
    activeAt: activeAt, activeIn: activeIn, whyOff: whyOff, seasonLabel: seasonLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTPC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Case à liste (FTVC) : choix d'une valeur dans une longue liste (nationalité, équipe, clause de contrat) par saisie libre.
   Maquette docs/maquettes/listes_longues.html, approuvée par Gabriel le 2026-12-09 en variante B (docs/DECISIONS.md, « Listes longues et Nouveau joueur ») :
   une seule liste flottante #ft-vl par page (pilotée par connect/grid_input.js, à côté de #ft-pl), mêmes touches que la case « Joueur »
   (validée le 2026-12-08), drapeau dans la case ; les listes de 12 choix ou moins restent des <select> natifs ; collage : noms complets
   (français ou anglais), sans codes de pays.
   Logique pure (testable sous Node, connect/test_value_combo.js) + balisage de la case et de la liste. Aucun texte en dur : t(key).

   Une « sorte » (kind) = { id, lb (nom de la liste), bad (clé du refus), lead: 'flag' | 'code' | '', items, hidden, other(v) } :
     items  : choix proposés [{ v, name, keys, alt?, iso?, code?, old? }]
              v    : valeur stockée (nom anglais, code d'équipe, code de clause), jamais traduite
              name : texte affiché dans la langue de l'écran ; keys : textes reconnus (nom FR, nom EN, code d'équipe)
              alt  : précision toujours affichée à droite (texte long d'une clause) ; old : équipe retirée (départage d'un nom porté par deux codes)
     hidden : choix acceptés sur texte exact seulement, jamais proposés (équipe retirée de la ligue, déjà enregistrée ailleurs)
     other  : texte affiché pour une valeur hors des listes (pays d'époque : « URSS ») ; sinon la valeur elle-même.
   Correspondance : début du texte ou d'un mot, sans accents ni majuscules (FTNAMES.fold), en français ou en anglais. */
(function (root) {
  var NM = root.FTNAMES || (typeof require !== 'undefined' ? require('./ft_names.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var fold = NM.fold, fill = TX.fill, escH = TX.esc;

  // texte replié, mots séparés par une espace et précédé d'une espace (début de mot = ' ' + début)
  function nk(s) { return ' ' + fold(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
  // rang d'un choix pour un texte replié nq : 0 texte exact, 1 début du texte, 2 début d'un mot, 9 rien → { r, k } (k : indice de la clé trouvée)
  function score(it, nq) {
    var best = { r: 9, k: -1 }; if (nq === ' ') return best;
    for (var ki = 0; ki < it.keys.length; ki++) {
      var s = it._k ? it._k[ki] : nk(it.keys[ki]), i = s.indexOf(nq), r = s === nq ? 0 : i === 0 ? 1 : i > 0 ? 2 : 9;
      if (r < best.r) best = { r: r, k: ki };
    }
    return best;
  }
  function prep(kind) { if (kind._prep) return kind; (kind.items || []).concat(kind.hidden || []).forEach(function (it) { it._k = it.keys.map(nk); }); kind._prep = true; return kind; }
  function byName(lang) { return function (a, b) { return a.it.name.localeCompare(b.it.name, lang || 'fr'); }; }
  // choix proposés pour un texte, triés (exact, début du texte, début d'un mot ; puis alphabétique)
  function match(q, kind) {
    prep(kind); var nq = nk(q), out = [];
    (kind.items || []).forEach(function (it) { var s = score(it, nq); if (s.r < 9) out.push({ it: it, r: s.r, k: s.k }); });
    return out.sort(function (a, b) { return (a.r - b.r) || byName(kind.lang)(a, b); });
  }
  function find(kind, v) { var L = (kind.items || []).concat(kind.hidden || []); for (var i = 0; i < L.length; i++) if (L[i].v === v) return L[i]; return null; }
  // texte affiché pour une valeur stockée
  function display(kind, v) { if (v === '' || v == null) return ''; var it = find(kind, v); return it ? it.name : kind.other ? kind.other(v) : String(v); }
  // texte validé (Entrée, Tab, sortie du champ, collage) → { ok: true, v } ('' : case vidée) | { ok: false, k, p, stay }
  // stay : plusieurs choix possibles (Entrée garde le focus et rouvre la liste) ; cur : valeur déjà enregistrée, acceptée telle quelle
  // même hors des listes (pays d'époque, équipe retirée).
  function resolve(text, kind, cur) {
    var raw = String(text == null ? '' : text).trim(); if (!raw) return { ok: true, v: '' };
    prep(kind); var nq = nk(raw);
    if (cur != null && cur !== '' && (nk(display(kind, cur)) === nq || nk(cur) === nq)) return { ok: true, v: cur };
    var m = match(raw, kind), ex = m.filter(function (x) { return x.r === 0; });
    if (ex.length > 1) { var act = ex.filter(function (x) { return !x.it.old; }); if (act.length === 1) ex = act; }   // nom porté par deux codes (ANA / MDA) : l'équipe active
    if (ex.length === 1) return { ok: true, v: ex[0].it.v };
    if (!ex.length && m.length === 1) return { ok: true, v: m[0].it.v };   // début unique : complété
    if (!ex.length && !m.length) {   // texte exact d'un choix accepté mais non proposé (équipe retirée de la ligue)
      var hx = (kind.hidden || []).filter(function (it) { return score(it, nq).r === 0; });
      if (hx.length > 1) { var ha = hx.filter(function (it) { return !it.old; }); if (ha.length === 1) hx = ha; }
      if (hx.length === 1) return { ok: true, v: hx[0].v };
    }
    if (ex.length > 1 || m.length > 1) return { ok: false, k: 'val.vl_ambiguous', p: [raw], stay: true };
    return { ok: false, k: kind.bad || 'val.bad_value', p: [raw] };
  }
  // texte à écrire dans la case pour un choix : son nom, ou sa valeur si le nom désigne aussi un autre choix (deux codes, même nom)
  function pickText(kind, it) { var r = resolve(it.name, kind, null); return r.ok && r.v === it.v ? it.name : it.v; }

  // ---- balisage ----
  var CHEV = '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M1.5 3.5 5 7l3.5-3.5"/></svg>';
  var OK = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" d="m3 8.5 3.2 3L13 4.5"/></svg>';
  function flagURL(iso) { return iso ? 'https://flagcdn.com/w40/' + iso + '.png' : ''; }
  function flagHTML(iso) { return iso ? '<img class="flag" src="' + flagURL(iso) + '" width="20" height="14" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="noflag" aria-hidden="true"></span>'; }
  // souligne le début de mot trouvé (même règle que score) ; texte sans correspondance simple : tel quel
  function hl(text, q) {
    var s = String(text), nq = nk(q).slice(1); if (!nq) return escH(s);
    var f = ' ' + fold(s).replace(/[^a-z0-9]/g, ' '); if (f.length - 1 !== s.length) return escH(s);
    var i = f.indexOf(' ' + nq); if (i < 0) return escH(s);
    return escH(s.slice(0, i)) + '<mark>' + escH(s.slice(i, i + nq.length)) + '</mark>' + escH(s.slice(i + nq.length));
  }
  var PRE = 'ft-vl';
  function optHTML(kind, m, i, act, q, cur, t) {
    var it = m.it, key = m.k >= 0 ? it.keys[m.k] : null, nameHit = !key || nk(key) === nk(it.name) || (it.code && nk(key) === nk(it.code));
    var alt = it.alt || (!nameHit && q ? key : '');
    var lead = kind.lead === 'flag' ? '<span class="ld">' + (it.iso ? '<img src="' + flagURL(it.iso) + '" width="20" height="14" alt="" onerror="this.style.visibility=\'hidden\'">' : '') + '</span>'
      : kind.lead === 'code' ? '<span class="ld"><span class="cd">' + escH(it.code || it.v) + '</span></span>' : '';
    return '<div class="pl-opt vl-opt" role="option" id="' + PRE + '-o' + i + '" data-i="' + i + '" aria-selected="' + (i === act) + '">' + lead +
      '<span class="nm">' + (nameHit ? hl(it.name, q) : escH(it.name)) + (cur != null && cur !== '' && it.v === cur ? '<span class="cur">' + OK + escH(t('ui.vl_current')) + '</span>' : '') + '</span>' +
      (alt ? '<span class="alt">' + (it.alt ? escH(alt) : hl(alt, q)) + '</span>' : '<span></span>') + '</div>';
  }
  // o = { q, full (Alt+↓ : toute la liste), cur (valeur enregistrée), msg (message en tête, ex. ui.vl_many), t }
  // → { html, vals (valeurs dans l'ordre des options), items, act (option choisie d'avance, −1 : aucune), count, cls }
  function listHTML(kind, o) {
    var t = o.t || function (k) { return k; }, q = o.full ? '' : String(o.q == null ? '' : o.q), cur = o.cur;
    var m = o.full ? (prep(kind).items || []).map(function (it) { return { it: it, r: 9, k: -1 }; }).sort(byName(kind.lang)) : match(q, kind), act = -1;
    if (o.full) act = m.map(function (x) { return x.it.v; }).indexOf(cur);
    else if (m.length === 1 || (m[0] && m[0].r === 0 && !(m[1] && m[1].r === 0))) act = 0;   // un seul choix possible, ou texte exact : choisi d'avance
    var h = o.msg ? '<span class="stat" role="status">' + escH(o.msg) + '</span>' : '';
    h += m.length ? m.map(function (x, i) { return optHTML(kind, x, i, act, q, cur, t); }).join('') : '<p class="none" role="status">' + escH(fill(t('ui.vl_none'), [q.trim()])) + '</p>';
    h += '<p class="foot" aria-hidden="true"><span>' + escH(t('nav.find_keys')) + '</span><span>' + escH(t('ui.pl_keys_enter')) + '</span><span>' + escH(t('ui.pl_keys_tab')) + '</span><span>' + escH(t('nav.find_esc')) + '</span><span>' + escH(t('ui.pl_keys_all')) + '</span></p>';
    return { html: h, vals: m.map(function (x) { return x.it.v; }), items: m.map(function (x) { return x.it; }), act: act, count: m.length,
      cls: 'pl-list vl' + (kind.lead === 'code' ? ' code' : kind.lead ? '' : ' nolead') };
  }
  // annonce du nombre de choix (lecteurs d'écran)
  function countText(n, q, t) { t = t || function (k) { return k; }; return n === 1 ? t('ui.vl_count_one') : n > 1 ? fill(t('ui.vl_count'), [n]) : fill(t('ui.vl_none'), [String(q || '').trim()]); }

  // Sortes enregistrées par la page au dessin de ses cases (cellHTML) : la liste flottante retrouve la sorte d'une case par son data-vd.
  var REG = {};
  function use(kind) { if (kind && kind.id) REG[kind.id] = prep(kind); return kind; }
  function get(id) { return REG[id] || null; }

  // Case à liste : <span class="vcb[ fl]">[drapeau]<input class="cell vcombo …" role="combobox" aria-controls="ft-vl" data-vd data-v …><button.vc-btn></span>
  // o = { kind, r, c (grille : data-r, data-c), v (valeur enregistrée), raw (texte à afficher à la place, ex. valeur refusée), label (aria-label),
  //       cls (classes ajoutées au champ, ex. 'tcombo'), attrs (attributs ajoutés : id, data-pid, data-f…), ph (texte indicatif), disabled }
  // Sélecteur stable : input.vcombo[data-r][data-c] dans une grille, sinon l'id ou les data-* fournis par la page.
  function cellHTML(o, esc, t) {
    esc = esc || escH; t = t || function (k) { return k; };
    var kind = use(o.kind), v = o.v == null ? '' : String(o.v), txt = o.raw != null ? o.raw : display(kind, v), it = v ? find(kind, v) : null;
    var lead = kind.lead === 'flag' ? flagHTML(o.raw == null && it ? it.iso : '') : '';
    return '<span class="vcb' + (kind.lead === 'flag' ? ' fl' : '') + '">' + lead + '<input class="cell vcombo' + (o.cls ? ' ' + o.cls : '') + '"' +
      (o.r != null ? ' data-r="' + esc(o.r) + '" data-c="' + esc(o.c) + '"' : '') + ' data-vd="' + esc(kind.id) + '" data-v="' + esc(v) + '" value="' + esc(txt) + '"' +
      ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + PRE + '" autocomplete="off" spellcheck="false"' +
      (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.disabled ? ' disabled' : '') + (o.attrs || '') + '>' +
      (o.disabled ? '' : '<button type="button" class="vc-btn" tabindex="-1" aria-hidden="true" data-vc-open title="' + esc(t('ui.vl_open')) + '">' + CHEV + '</button>') + '</span>';
  }

  // ---- sortes ----
  // Nationalités (season/countries.js, FTC) : valeur = nom anglais ; pays d'époque affichés (other), acceptés s'ils sont déjà enregistrés, jamais proposés
  var CK = {};
  function countries(lang, C) {
    C = C || root.FTC || (typeof require !== 'undefined' ? require('../season/countries.js') : null); lang = lang === 'en' ? 'en' : 'fr';
    if (CK[lang] && CK[lang].C === C) return CK[lang];
    var k = { id: 'country', lang: lang, lb: 'ui.vl_lb_country', bad: 'val.bad_country_text', lead: 'flag', C: C,
      items: C.LIST.map(function (c) { return { v: c.en, name: lang === 'fr' ? c.fr : c.en, keys: lang === 'fr' ? [c.fr, c.en] : [c.en, c.fr], iso: c.iso }; }),
      other: function (v) { return C.name(v, lang); } };
    return (CK[lang] = prep(k));
  }
  // Équipes : list = équipes proposées [{ code, fr, en, active }] ; all = équipes acceptées sur texte exact (code ou nom) sans être proposées.
  // id : nom de la sorte dans la page (une sorte par liste : « team », « opp »…) ; valeur = code (o.value = 'en' : nom anglais).
  function teamItem(x, lang, byEn) { var fr = x.fr || x.en || x.code, en = x.en || x.fr || x.code; return { v: byEn ? en : x.code, name: lang === 'fr' ? fr : en, keys: lang === 'fr' ? [fr, en, x.code] : [en, fr, x.code], code: x.code, old: x.active === 0 }; }
  function teams(id, list, lang, o) {
    o = o || {}; lang = lang === 'en' ? 'en' : 'fr';
    var seen = {}, items = (list || []).map(function (x) { seen[x.code] = 1; return teamItem(x, lang, o.value === 'en'); });
    var hidden = (o.all || []).filter(function (x) { return !seen[x.code]; }).map(function (x) { return teamItem(x, lang, o.value === 'en'); });
    return prep({ id: id, lang: lang, lb: 'ui.vl_lb_team', bad: o.bad || 'val.bad_team', lead: 'code', items: items, hidden: hidden });
  }
  // Clauses de contrat (events/events_core.js:CLAUSES) : valeur = code anglais (NMC, M-NTC-8, NMC | M-NTC-8) ; affichage CNM, CNÉ, CNÉ-M en français ;
  // le texte long (t : ct.clause_*) est toujours affiché à droite ; le code anglais est accepté en français (frappe et collage).
  function clauseText(c, lang) { c = String(c || ''); return lang === 'fr' ? c.replace(/M-NTC/g, 'CNÉ-M').replace(/NMC/g, 'CNM').replace(/\bNTC\b/g, 'CNÉ') : c; }
  function clauseLong(c, t) { return String(c).split(' | ').map(function (p) { var m = /^M-NTC-(\d+)$/.exec(p); return m ? fill(t('ct.clause_mntc'), [m[1]]) : t(p === 'NMC' ? 'ct.clause_nmc' : 'ct.clause_ntc'); }).join(' + '); }
  function clauses(list, lang, t) {
    lang = lang === 'en' ? 'en' : 'fr'; t = t || function (k) { return k; };
    return prep({ id: 'clause', lang: lang, lb: 'ui.vl_lb_clause', bad: 'val.bad_clause', lead: '',
      items: (list || []).map(function (c) { return { v: c, name: clauseText(c, lang), alt: clauseLong(c, t), keys: [clauseText(c, 'fr'), c] }; }) });
  }
  // Choix simples [[valeur, texte]] (Configuration : équipe remplacée, histoire ; Contrats : première saison) ; texte = nom déjà traduit ;
  // o.other(v) : texte d'une valeur hors de la liste (déjà enregistrée)
  function simple(id, pairs, lang, o) {
    o = o || {};
    return prep({ id: id, lang: lang === 'en' ? 'en' : 'fr', lb: o.lb || 'ui.vl_lb_team', bad: o.bad || 'val.bad_value', lead: o.lead || '', other: o.other,
      items: (pairs || []).map(function (p) { return { v: String(p[0]), name: String(p[1]), keys: [String(p[1]), String(p[0])], code: o.lead === 'code' ? String(p[0]) : undefined }; }) });
  }

  var api = { nk: nk, match: match, resolve: resolve, display: display, find: find, pickText: pickText, listHTML: listHTML, countText: countText, cellHTML: cellHTML,
    use: use, get: get, countries: countries, teams: teams, clauses: clauses, simple: simple, clauseText: clauseText, clauseLong: clauseLong, flagURL: flagURL, CHEV: CHEV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTVC = api;
})(typeof window !== 'undefined' ? window : this);

;/* Saison en cours commune, résumé de la saison pour l'accueil et index de recherche des joueurs (revue 4g, 2026-12-05).
 * Conception : db-architect (docs/CONVENTIONS.md, « Saison en cours »). Testable avec Node (connect/test_season.js).
 * Saison en cours S = franchise.current_season_start_year (du 16 septembre S au 15 septembre S+1 depuis le 2026-12-13 : saison, séries,
 * repêchage, saison morte) ; elle change par le bouton « Commencer la saison S+1 » ou à l'envoi d'une saisie datée du 16 septembre S+1 ou après
 * (live_mount.js : advanceSeason ; started ci-dessous). Le repêchage de fin de saison S est celui de S+1. */
(function (root) {
  var ST = root.FTSTATS || (typeof require === 'function' ? require('./ft_stats.js') : null);
  var NM = root.FTNAMES || (typeof require === 'function' ? require('./ft_names.js') : null);
  var PC = root.FTPC || (typeof require === 'function' ? require('./player_combo.js') : null);   // correspondance d'un nom (FTPC.hit), chargé avant (page_builder.py)
  // saison d'une date (connect/ft_stats.js:seasonOf, seule règle) ; R : tables lues, pour la 1re saison de la franchise active
  function firstOf(R) { var A = root.FTLIVE || (typeof require === 'function' ? require('./live_data.js') : null), f = R && A ? A.activeFranchise(R) : null; return f ? f.first_season_start_year : null; }

  function current(F) { return !F ? null : F.current != null ? +F.current : F.first != null ? +F.first : null; }
  // libellé d'une saison (année de début) : 2048 → « 2048-49 » ; sans saison (null, undefined) : empty, « — » par défaut
  function label(y, empty) { return y == null ? (empty === undefined ? '—' : empty) : y + '-' + String((y + 1) % 100).padStart(2, '0'); }

  // Saison par défaut d'un onglet : 'S' (saison en cours), 'D' (année du repêchage = S+1) ou null (vue de toutes les saisons : aucun bandeau).
  // Honneurs › Retraites se saisit saison par saison depuis le 2026-12-09 (défaut S) ; Intronisation n'a pas de saison.
  var DEF = { 'roster.players': null, 'preseason.cap': null, 'honors.hof_induct': null, 'draft.top3': null, 'draft.picks': null,
    'draft.lottery': 'D', 'draft.owned': 'D', 'draft.ranks': 'D', 'draft.board': 'D' };
  var SEASON_GROUPS = ['preseason', 'roster', 'stats', 'results', 'honors', 'draft'];
  function defaultKind(gid, tid) { var k = gid + '.' + tid; return k in DEF ? DEF[k] : SEASON_GROUPS.indexOf(gid) >= 0 ? 'S' : null; }
  function defaultSeason(gid, tid, S) { var k = defaultKind(gid, tid); return S == null || !k ? null : k === 'D' ? S + 1 : S; }

  // ---- « Envoyé (n) » : ce que chaque onglet de saisie affiche pour la saison S (tables déjà lues par toutes les pages) ----
  function cnt(rows, f) { var n = 0; (rows || []).forEach(function (r) { if (f(r)) n++; }); return n; }
  function distinct(rows, f) { var o = {}; (rows || []).forEach(function (r) { if (f(r)) o[r.player_id] = 1; }); return Object.keys(o).length; }
  var SENT = {
    'preseason.cap': function (R, S) { return cnt(R.salary_cap_season, function (r) { return +r.season === S; }); },
    'preseason.lineup': function (R, S) { return cnt(R.role_assignment, function (r) { return +r.season === S; }); },
    'preseason.ratings': function (R, S) { return cnt(R.player_rating, function (r) { return +r.season === S; }); },
    'preseason.schedule': function (R, S) { return cnt(R.schedule_game, function (r) { return +r.season === S; }); },
    'roster.injuries': function (R, S) { return cnt(R.roster_move, function (r) { return +r.season === S && r.move === 'injury'; }); },
    'roster.moves': function (R, S) { return cnt(R.roster_move, function (r) { return +r.season === S && r.move !== 'injury'; }); },
    'roster.trades': function (R, S) { var F = firstOf(R); return cnt(R.trade, function (r) { return ST.seasonOf(r.traded_on, F) === S; }); },
    'roster.contracts': function (R, S) { var F = firstOf(R); return cnt(R.contract, function (r) { return ST.seasonOf(r.signed_on, F) === S; }); },
    'roster.offers': function (R, S) { var F = firstOf(R); return cnt(R.offer_sheet, function (r) { return ST.seasonOf(r.signed_on, F) === S; }); },
    'roster.positions': function (R, S) { var F = firstOf(R); return cnt(R.position_change, function (r) { return ST.seasonOf(r.changed_on, F) === S; }); },
    'stats.skaters': function (R, S) { return distinct(R.skater_season_stats, function (r) { return +r.season === S && r.origin === 'franchise'; }); },
    'stats.goalies': function (R, S) { return distinct(R.goalie_season_stats, function (r) { return +r.season === S && r.origin === 'franchise'; }); },
    'stats.team': function (R, S) { return cnt(R.team_season_stats, function (r) { return +r.season === S; }); },
    'results.standings': function (R, S) { return cnt(R.standing, function (r) { return +r.season === S; }); },
    'results.series': function (R, S) { return cnt(R.playoff_series, function (r) { return +r.season === S; }); },
    'results.cup': function (R, S) { if (!cnt(R.stanley_cup_result, function (r) { return +r.season === S; })) return 0; return cnt(R.stanley_cup_member, function (r) { return +r.season === S; }) || 1; },
    'honors.awards': function (R, S) { return cnt(R.award_win, function (r) { return +r.season === S; }); },
    'honors.allstar': function (R, S) { return cnt(R.all_star_selection, function (r) { return +r.season === S; }); },
    'honors.retire': function (R, S) { return cnt(R.retirement, function (r) { return +r.retired_season === S; }); },
    'draft.lottery': function (R, S) { return cnt(R.draft_lottery, function (r) { return +r.draft_year === S + 1; }); },
    'draft.top3': function (R, S) { return cnt(R.draft_top3, function (r) { return +r.draft_year === S + 1; }); },
    'draft.picks': function (R, S) { return cnt(R.draft_pick, function (r) { return +r.draft_year === S + 1 && r.status === 'selected'; }); }
  };
  // Repêchage de fin de saison S (celui de S+1) fait : au moins une sélection enregistrée pour S+1 (draft_pick « selected ») OU le Top 3 de S+1 saisi
  // (draft_top3). Seule règle (série du 2026-12-12, point 3) : panneau « Saison morte » d'Effectif › Contrats et « Commencer la saison » de la barre
  // d'état (connect/ft_shell.js). Les deux tables ne se remplissent qu'APRÈS le repêchage réel (la loterie, elle, le précède) ; la date du jeu
  // (franchise.current_game_date) n'est pas tenue à jour pendant la saison, elle ne sert pas.
  function afterDraft(R, S) { return S != null && !!R && (SENT['draft.picks'](R, S) > 0 || SENT['draft.top3'](R, S) > 0); }
  // Saison S+1 commencée dans les saisies : au moins une saisie d'Effectif datée du 16 septembre S+1 ou après (transaction, contrat,
  // offre hostile, changement de poste, mouvement ou blessure de la saison S+1). Le bouton « Commencer la saison S+1 » disparaît et
  // live_mount.js fait passer la franchise à S+1 après l'envoi (décision de Gabriel du 2026-12-13).
  function started(R, S) { return S != null && !!R && ['roster.trades', 'roster.contracts', 'roster.offers', 'roster.positions', 'roster.moves', 'roster.injuries'].some(function (k) { return SENT[k](R, S + 1) > 0; }); }
  function sentCounts(R, S) { var o = {}; Object.keys(SENT).forEach(function (k) { var n = SENT[k](R, S); if (n) o[k] = n; }); return o; }

  // ---- Index des joueurs : k = 0 effectif actuel, 1 anciens (y = année du départ), 2 autres (avant la franchise) ----
  // Effectif actuel : même règle que l'indicateur « actuel » des records de l'équipe (live_data.js, assembleRecords).
  function isCurrent(p, stints) { return p.origin === 'franchise' && (stints || []).some(function (s) { return s.departed_on == null; }); }
  function rosterClass(p, stints) {
    if (isCurrent(p, stints)) return [0, null];
    if ((stints || []).length) { var y = null; stints.forEach(function (s) { if (s.departed_on && (y == null || s.departed_on > y)) y = s.departed_on; }); return [1, y ? +String(y).slice(0, 4) : null]; }
    return [2, null];
  }
  function lastName(p) { return String(p.last_name || String(p.full_name || '').split(' ').slice(-1)[0] || ''); }
  function playersIndex(R) {
    var by = {}; (R.player_stint || []).forEach(function (s) { (by[s.player_id] = by[s.player_id] || []).push(s); });
    var rows = (R.player || []).map(function (p) { var c = rosterClass(p, by[p.id]); return { r: [p.id, p.full_name, p.position_group || null, c[0], c[1]], ln: lastName(p).toLowerCase() }; });
    rows.sort(function (a, b) { return a.r[3] - b.r[3] || (a.r[3] === 1 ? (b.r[4] || 0) - (a.r[4] || 0) : 0) || (a.ln < b.ln ? -1 : a.ln > b.ln ? 1 : 0) || (a.r[1] < b.r[1] ? -1 : 1); });
    return { c: ['id', 'name', 'grp', 'k', 'y'], r: rows.map(function (x) { return x.r; }) };
  }

  // Recherche : même correspondance que la case « Joueur » (FTPC.hit, décision de Gabriel du 2026-12-08) : début du nom complet, du prénom
  // ou du nom, sans accents, plusieurs mots dans n'importe quel ordre, noms composés (« pinard » → Harvey-Pinard). Dans chaque groupe :
  // nom exact, puis nom de famille, puis l'ordre de l'index (alphabétique). Renvoie [{ k, items, more }] (4 par groupe au plus).
  var norm = NM.fold;
  function find(index, q, per) {
    per = per || 4; var n = norm(q); if (!n || !index || !index.r) return [];
    var groups = [[], [], []];
    index.r.forEach(function (r, i) { var h = PC.hit({ name: String(r[1] || '') }, n); if (h) groups[r[3]].push({ r: r, rank: h.rank, i: i }); });
    return groups.map(function (g, k) { g.sort(function (a, b) { return a.rank - b.rank || a.i - b.i; }); return { k: k, items: g.slice(0, per).map(function (x) { return x.r; }), more: Math.max(0, g.length - per) }; }).filter(function (g) { return g.items.length; });
  }

  // ---- Résumé écrit au chargement de chaque page connectée (live_mount.js, apply) ; lu par l'accueil et l'en-tête ----
  function summary(R, now) {
    var A = root.FTLIVE || (typeof require === 'function' ? require('./live_data.js') : null);
    var f = A.activeFranchise(R);
    if (!f) return null;
    var S = current({ current: f.current_season_start_year, first: f.first_season_start_year }), nx = {};
    ['preseason.cap', 'preseason.lineup', 'preseason.ratings', 'preseason.schedule'].forEach(function (k) { var n = SENT[k](R, S + 1); if (n) nx[k] = n; });
    // dates de naissance manquantes des joueurs du mode franchise (pastille de Liste des joueurs et ligne de l'accueil ; décision de Gabriel du 2026-12-09) :
    // seulement si la colonne a été lue (sinon null : pas de pastille plutôt qu'un faux compte)
    var mine = (R.player || []).filter(function (p) { return p.origin === 'franchise'; }), nb = mine.length && mine.every(function (p) { return 'birth_date' in p; }) ? mine.filter(function (p) { return p.birth_date == null || p.birth_date === ''; }).length : null;
    return { season: S, first: f.first_season_start_year == null ? null : +f.first_season_start_year, sent: sentCounts(R, S), next: nx, nobirth: nb, after_draft: afterDraft(R, S), started: started(R, S), at: now == null ? Date.now() : now };
  }
  function key(name, fid) { return 'ft_' + name + '_v1_f' + fid; }
  function save(store, fid, R, now) {
    if (fid == null || !store || !R || !(R.franchise || []).length) return null;
    var s = summary(R, now); if (!s) return null;
    var ix = R.player ? Object.assign({ at: s.at }, playersIndex(R)) : null;
    try { store.set(key('sum', fid), JSON.stringify(s)); if (ix) store.set(key('players', fid), JSON.stringify(ix)); } catch (e) { /* stockage plein : l'accueil n'aura pas d'états */ }
    return { sum: s, players: ix };
  }
  function read(get, name, fid) { if (fid == null) return null; try { var v = get(key(name, fid)); return v ? JSON.parse(v) : null; } catch (e) { return null; } }

  // État d'une étape : 'wait' (n en attente), 'sent' (Envoyé (n)) ou 'none' (Rien saisi).
  function stepState(pending, sent) { return pending > 0 ? 'wait' : sent > 0 ? 'sent' : 'none'; }

  var api = { current: current, label: label, defaultSeason: defaultSeason, SEASON_GROUPS: SEASON_GROUPS,
    isCurrent: isCurrent, playersIndex: playersIndex, find: find, norm: norm,
    summary: summary, save: save, read: read, key: key, stepState: stepState, afterDraft: afterDraft, started: started };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTSEASON = api;
})(typeof window !== 'undefined' ? window : this);

;/* Navigation par groupes (phase 4b) : la liste unique des groupes et des onglets, décrite dans docs/NAVIGATION.md.
   Un groupe = une page (<groupe>.html) ; un onglet est servi par une application (« volet ») de la page, avec son onglet interne (app).
   soon : onglet pas encore construit (visible, grisé, « À venir », décision du 2026-11-19).
   Ce fichier ne dépend de rien : il sert aux pages, à l'index et aux tests Node (connect/test_nav.js vérifie qu'il concorde avec NAVIGATION.md). */
(function (root) {
  // once : mise en place, faite une fois (intertitre « Mise en place (une fois) » de la barre et de l'accueil, revue 4g du 2026-12-05) ;
  // kind : saisie (enter) ou consultation (view) ; store : clé des saisies en attente de la page (suffixe _f<franchise>, connect/live_mount.js)
  var GROUPS = [
    { id: 'franchise', sec: 'enter', once: true, store: null, tabs: [{ id: 'franchise', pane: 'setup' }, { id: 'history_fix', pane: 'hist' }] },
    { id: 'start', sec: 'enter', once: true, store: 'ft_start_v1', tabs: [{ id: 'roster0', app: 'roster0' }, { id: 'picks0', app: 'picks0' }, { id: 'deadcap', app: 'deadcap' }] },   // deadcap : 2026-12-14 (migration 145)
    { id: 'preseason', sec: 'enter', store: 'ft_pre_v1', tabs: [{ id: 'cap', app: 'cap' }, { id: 'lineup', app: 'roles' }, { id: 'ratings', app: 'ratings' }, { id: 'schedule', app: 'schedule' }] },
    { id: 'roster', sec: 'enter', store: 'ft_events_v1', tabs: [{ id: 'injuries', app: 'inj' }, { id: 'moves', app: 'mv' }, { id: 'trades', app: 'tr' }, { id: 'contracts', app: 'ct' }, { id: 'offers', app: 'os' }, { id: 'positions', app: 'pc' }, { id: 'players', app: 'pl' }] },
    { id: 'stats', sec: 'enter', store: 'ft_entries_v1', tabs: [{ id: 'skaters', app: 'sk' }, { id: 'goalies', app: 'gk' }, { id: 'games', app: 'gm' }, { id: 'team', app: 'tm' }] },
    { id: 'results', sec: 'enter', store: 'ft_results_v1', tabs: [{ id: 'standings', app: 'standings' }, { id: 'series', app: 'series' }, { id: 'cup', app: 'cup' }] },
    { id: 'honors', sec: 'enter', store: 'ft_honors_v1', tabs: [{ id: 'awards', app: 'awards' }, { id: 'allstar', app: 'allstar' }, { id: 'retire', app: 'retire' }, { id: 'hof_induct', app: 'hof_induct' }] },   // Intronisation : 2026-12-09
    { id: 'draft', sec: 'enter', store: 'ft_draft_v1', tabs: [{ id: 'owned', app: 'owned', kind: 'view' }, { id: 'lottery', app: 'lottery' }, { id: 'ranks', app: 'ranks', kind: 'view' }, { id: 'top3', app: 'top3' }, { id: 'picks', app: 'picks' }, { id: 'board', app: 'board', kind: 'view' }] },
    { id: 'cards', sec: 'view', tabs: [{ id: 'player', app: 'player' }, { id: 'goalie', app: 'goalie' }, { id: 'team', app: 'team' }, { id: 'results', app: 'results' }] },
    { id: 'team_records', sec: 'view', tabs: [{ id: 'skaters', app: 'skaters' }, { id: 'goalies', app: 'goalies' }, { id: 'team', app: 'team' }] },   // records/records_ui.js
    { id: 'league_records', sec: 'view', tabs: [{ id: 'players', app: 'players' }, { id: 'teams', app: 'teams' }, { id: 'hof', app: 'hof' }] },   // records/league_ui.js
    { id: 'analysis', sec: 'view', tabs: [{ id: 'opening', app: 'opening' }, { id: 'depth', app: 'depth' }, { id: 'contracts', app: 'contracts' }, { id: 'evolution', app: 'evolution' }, { id: 'makeup', app: 'makeup' }, { id: 'trades', app: 'trades', rowFull: true }] }   // analysis/analysis_ui.js, analysis/history_ui.js ; rowFull : nom long dans la rangée d'onglets (forme courte seulement dans la barre verticale, Gabriel 2026-12-17)
  ];
  GROUPS.forEach(function (g) { g.tabs.forEach(function (x) { if (!x.kind) x.kind = g.sec; if (!x.pane) x.pane = 'main'; }); });
  // anciennes pages → groupe et onglet (les fichiers restent publiés, réduits à une redirection)
  var REDIRECTS = { 'setup.html': ['franchise', 'franchise'], 'history_edit.html': ['franchise', 'history_fix'], 'entry.html': ['stats', 'skaters'], 'events.html': ['roster', 'moves'],
                    'offseason.html': ['results', 'standings'], 'player_card.html': ['cards', 'player'] };
  // saisies en attente de l'ancienne Saison morte (ft_off_v1) : réparties par onglet dans les clés des nouveaux groupes
  var LEGACY_SPLIT = { ft_off_v1: { standings: 'ft_results_v1', series: 'ft_results_v1', cup: 'ft_results_v1', awards: 'ft_honors_v1', allstar: 'ft_honors_v1', retire: 'ft_honors_v1', cap: 'ft_pre_v1', lottery: 'ft_draft_v1', top3: 'ft_draft_v1', picks: 'ft_draft_v1' } };

  function group(id) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i]; return null; }
  function tab(gid, tid) { var g = group(gid); if (!g) return null; for (var i = 0; i < g.tabs.length; i++) if (g.tabs[i].id === tid) return g.tabs[i]; return null; }
  function ready(g) { return g.tabs.some(function (x) { return !x.soon; }); }
  function firstReady(g) { for (var i = 0; i < g.tabs.length; i++) if (!g.tabs[i].soon) return g.tabs[i]; return null; }
  // onglet ouvert par défaut : dans un groupe de saisie, le premier onglet de saisie prêt (Repêchage s'ouvre sur Loterie, pas sur Choix détenus ; revue 4g, 2026-12-05)
  function firstDefault(g) { if (g.sec === 'enter') for (var i = 0; i < g.tabs.length; i++) if (!g.tabs[i].soon && g.tabs[i].kind === 'enter') return g.tabs[i]; return firstReady(g); }
  function href(gid, tid) { return gid + '.html' + (tid ? '#' + tid : ''); }
  // onglet de navigation servi par (volet, onglet interne)
  function tabOfApp(gid, pane, app) { var g = group(gid); if (!g) return null; for (var i = 0; i < g.tabs.length; i++) { var x = g.tabs[i]; if (!x.soon && x.pane === (pane || 'main') && (x.app == null || x.app === app)) return x; } return null; }

  // ---- saisies en attente, comptées depuis le stockage (sans l'application) : { onglet: n } ----
  function size(x) { return Array.isArray(x) ? x.length : x && typeof x === 'object' ? Object.keys(x).length : 0; }
  function countGrid(o, g) { var out = {}; g.tabs.forEach(function (x) { if (x.soon || !x.app) return; var n = 0, e = o[x.app] || {}; Object.keys(e).forEach(function (s) { n += size(e[s]); }); if (n) out[x.id] = n; }); return out; }
  function countEntry(o) {
    var out = {}, by = { sk: 'skaters', gk: 'goalies' };
    ['sk', 'gk'].forEach(function (k) { var n = 0; Object.keys(o[k] || {}).forEach(function (s) { Object.keys(o[k][s]).forEach(function (p) { if (size(o[k][s][p])) n++; }); }); Object.keys((o.removed || {})[k] || {}).forEach(function (s) { n += size(o.removed[k][s]); }); if (n) out[by[k]] = n; });
    var t = 0; Object.keys(o.tm || {}).forEach(function (s) { if (size(o.tm[s])) t++; }); if (t) out.team = t;
    var g = 0; Object.keys(o.gm || {}).forEach(function (s) { g += size(o.gm[s]); }); if (g) out.games = g;   // Résultats des matchs : un par match
    return out;
  }
  function countEvents(o) {
    var out = {}, add = function (k, n) { if (n) out[k] = (out[k] || 0) + n; };
    (o.mv || []).forEach(function (r) { add(r.move === 'injury' ? 'injuries' : 'moves', 1); });
    (o.mvx || []).forEach(function (r) { add(r.move === 'injury' || r.kind === 'inj' ? 'injuries' : 'moves', 1); });
    add('trades', (o.trf || []).length); add('contracts', size(o.ct) + size(o.ctx)); add('offers', size(o.os) + size(o.osx)); add('positions', size(o.pc));
    add('contracts', (o.np || []).length);   // anciennes lignes de Nouveau joueur : converties à l'ouverture d'Effectif (onglet Contrats par défaut)
    return out;
  }
  function countStore(key, json) {
    var o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return {}; } if (!o || typeof o !== 'object') return {};
    var g = GROUPS.filter(function (x) { return x.store === key; })[0]; if (!g) return {};
    if (key === 'ft_entries_v1') return countEntry(o);
    if (key === 'ft_events_v1') return countEvents(o);
    return countGrid(o, g);
  }
  // { groupe: { total, tabs: { onglet: n } }, total } pour une franchise ; get(clé) lit le stockage
  function pending(get, fid) {
    var res = { total: 0 };
    GROUPS.forEach(function (g) {
      if (!g.store) return; var raw = null; try { raw = get(fid != null ? g.store + '_f' + fid : g.store); } catch (e) { raw = null; }
      var c = raw ? countStore(g.store, raw) : {}, n = 0; Object.keys(c).forEach(function (k) { n += c[k]; });
      res[g.id] = { total: n, tabs: c }; res.total += n;
    });
    return res;
  }
  // répartit une ancienne clé (objet { onglet: … }) dans les nouvelles : { clé: objet fusionné } ; les saisies déjà présentes dans la nouvelle clé gardent la priorité
  function splitLegacy(oldKey, oldJson, readNew) {
    var map = LEGACY_SPLIT[oldKey], o; if (!map) return {}; try { o = JSON.parse(oldJson); } catch (e) { return {}; } if (!o || typeof o !== 'object') return {};
    var out = {};
    Object.keys(map).forEach(function (tb) {
      var e = o[tb]; if (!e || !size(e)) return; var k = map[tb];
      if (!out[k]) { var cur = null; try { cur = JSON.parse(readNew(k) || 'null'); } catch (x) { cur = null; } out[k] = cur && typeof cur === 'object' ? cur : {}; }
      var dst = out[k][tb] = out[k][tb] || {}; Object.keys(e).forEach(function (s) { if (!(s in dst) || !size(dst[s])) dst[s] = e[s]; });
    });
    return out;
  }

  // Résultats des matchs (2026-12-20) : les résultats en attente de l'ancien Calendrier (ft_pre_v1, schedule[saison][ligne] : gf, ga, gt, qual) passent
  // une fois dans Statistiques › Résultats des matchs (ft_entries_v1, gm[saison][ligne + 1]) ; un match qui y a déjà une saisie la garde.
  // d / o : date et adversaire en attente au Calendrier pour cette ligne, s'il y en a (sinon ceux du calendrier enregistré). Retour : null si rien
  // à déplacer, sinon { pre, ent } (JSON) ; l'appelant écrit ent avant pre.
  var RES_KEYS = ['gf', 'ga', 'gt', 'qual'];
  function moveResults(preJson, entJson) {
    var pre, ent; try { pre = JSON.parse(preJson || 'null'); } catch (e) { return null; } if (!pre || typeof pre !== 'object' || !pre.schedule || typeof pre.schedule !== 'object') return null;
    try { ent = JSON.parse(entJson || 'null'); } catch (e) { ent = null; } if (!ent || typeof ent !== 'object') ent = {};
    var moved = false; ent.gm = ent.gm && typeof ent.gm === 'object' ? ent.gm : {};
    Object.keys(pre.schedule).forEach(function (y) {
      var rows = pre.schedule[y]; if (!rows || typeof rows !== 'object') return;
      Object.keys(rows).forEach(function (i) {
        var r = rows[i]; if (!r || typeof r !== 'object' || !/^\d+$/.test(i)) return;
        var has = RES_KEYS.filter(function (k) { return k in r; }); if (!has.length) return;
        var g = String(+i + 1), dst = ent.gm[y] = ent.gm[y] || {};
        if (!dst[g]) { var o = {}; has.forEach(function (k) { o[k] = r[k] == null ? '' : String(r[k]); }); if (r.date) o.d = r.date; if (r.opp) o.o = r.opp; dst[g] = o; }
        has.forEach(function (k) { delete r[k]; }); if (!size(r)) delete rows[i]; moved = true;
      });
      if (!size(ent.gm[y] || {})) delete ent.gm[y];
    });
    return moved ? { pre: JSON.stringify(pre), ent: JSON.stringify(ent) } : null;
  }

  var api = { GROUPS: GROUPS, moveResults: moveResults, REDIRECTS: REDIRECTS, LEGACY_SPLIT: LEGACY_SPLIT, group: group, tab: tab, ready: ready, firstReady: firstReady, firstDefault: firstDefault, href: href, tabOfApp: tabOfApp, pending: pending, splitLegacy: splitLegacy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTNAV = api;
})(typeof window !== 'undefined' ? window : this);

;/* Coquille de navigation (phase 4b, docs/NAVIGATION.md ; barre verticale décidée le 2026-11-26, maquette docs/maquettes/archives/4e_nav.js) : barre verticale
   (Accueil, Saisir, Consulter, groupes repliables et leurs onglets, 2026-11-27), titre de la page, compteur de saisies en attente,
   onglets « À venir », onglet dans l'URL (#onglet), volets d'une page (Franchise : deux applications), pied de page.
   La page déclare window.FT_PAGE = { group, panes: ['main'] | ['setup', 'hist'], attr: 'tab' | 'view', index, connect }.
   live_mount.js appelle decorate() à chaque dessin d'un volet ; les applications gardent leur état (state.tab ou state.view). */
(function (root) {
  var NAV = root.FTNAV || (typeof require !== 'undefined' ? require('./ft_nav.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('./ft_season.js') : null);
  var esc = TX.esc, fill = TX.fill, sl = FS.label, LS = TX.localStore();
  // icônes de l'écran « À venir » et du pied de page (les autres : icon(), ci-dessous)
  var IC = {
    pen: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.4l3 3L5.4 13.6 2 14l.4-3.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    view: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13.5h12M3.5 11V7.5M7 11V3.5M10.5 11V6M14 11V8.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 2"/><path d="M8 4.5V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    tool: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.2a3.3 3.3 0 0 0-3.9 4.4L2.3 10.9a1.2 1.2 0 0 0 1.7 1.7l4.3-4.3a3.3 3.3 0 0 0 4.4-3.9l-2 2-1.9-.3-.3-1.9z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>'
  };

  // ---- rendu (fonctions pures, testées sous Node) ; L(clé, court) = libellé ----
  function lbl(L, k, short) { var v = L(k, short); return v == null ? k : v; }
  function noMoved(loc) { return String(loc || '').replace(/([?&])moved=[^&]*&?/, '$1').replace(/[?&]$/, ''); }
  // liens de la coquille (barre, rangée d'onglets, accueil, compteur) : seuls les paramètres de la coquille suivent (franchise, perf) ;
  // ceux d'une vue (?pid=, ?season=, ?tr=…) restent sur leur page (revue 4g, 2026-12-05 : ils se propageaient à toute la barre)
  function search(loc) { var keep = String(loc || '').replace(/^\?/, '').split('&').filter(function (p) { return /^(franchise|perf)=/.test(p); }); return keep.length ? '?' + keep.join('&') : ''; }
  // Icônes de la barre verticale (maquette docs/maquettes/archives/4e_nav.js, approuvée le 2026-11-26) : 16 × 16, trait 1,5, couleur du texte ; une par onglet
  var ICONS = {
    home: '<path d="M2.5 7.5 8 2.8l5.5 4.7v6H9.8V10H6.2v3.5H2.5z"/>',
    shield: '<path d="M8 1.8 13.2 3.6v4.1c0 3-2.2 5.3-5.2 6.5-3-1.2-5.2-3.5-5.2-6.5V3.6z"/>',
    clockBack: '<path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4"/><path d="M4.6 1.8v2.8h2.8"/><path d="M8 5.6V8l1.8 1.2"/>',
    people: '<circle cx="5.6" cy="5.2" r="2.1"/><path d="M1.8 13.4c.3-2.4 1.8-3.8 3.8-3.8s3.5 1.4 3.8 3.8"/><circle cx="11.2" cy="5.8" r="1.7"/><path d="M10.4 9.7c1.9 0 3.3 1.2 3.7 3.4"/>',
    deadCap: '<rect x="1.8" y="4" width="12.4" height="8" rx="1.2"/><circle cx="8" cy="8" r="1.8"/><path d="M2.6 13.6 13.4 2.4"/>',   // billet barré : Situation initiale › Cap mort de départ (maquette cap_mort_depart)
    ticket: '<path d="M2 4.5h12v2.2a1.4 1.4 0 0 0 0 2.6v2.2H2V9.3a1.4 1.4 0 0 0 0-2.6z"/><path d="M10 4.8v6.4" stroke-dasharray="1.2 1.4"/>',
    cap: '<path d="M2 3.5h12"/><path d="M4 13.5V7M8 13.5V5.5M12 13.5V8.5"/><path d="M2 13.5h12"/>',
    lines: '<path d="M2.5 4h5M9.5 4h4M2.5 8h3M7.5 8h6M2.5 12h7M11.5 12h2"/>',
    star: '<path d="m8 2 1.8 3.8 4 .5-3 2.8.8 4L8 11.1 4.4 13l.8-4-3-2.8 4-.5z"/>',
    calendar: '<rect x="2.3" y="3.3" width="11.4" height="10.4" rx="1.4"/><path d="M2.3 6.5h11.4M5.3 2v2.6M10.7 2v2.6"/><path d="M5 9h1.2M7.4 9h1.2M9.8 9H11M5 11.3h1.2M7.4 11.3h1.2"/>',
    stick: '<path d="M11.8 1.8 6.4 11.6"/><path d="M6.4 11.6c-.6 1.1-1.5 1.6-2.7 1.6H2"/><circle cx="12.6" cy="12.6" r="1.4"/>',
    mask: '<path d="M4 3.2c1.2-1 6.8-1 8 0 .6 3 .4 6.6-1.4 8.6-.8.9-1.6 1.6-2.6 2-1-.4-1.8-1.1-2.6-2C3.6 9.8 3.4 6.2 4 3.2z"/><path d="M6 6.3h4M6 8.6h4M8 5v5.4"/>',
    bars: '<path d="M2 13.5h12"/><path d="M3.8 11V8M7 11V4M10.2 11V6.5M13 11V9"/>',
    games: '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"/><path d="M8 5.2v1.2M8 9.6v1.2"/><path d="M4.2 6.2h1.8v3.6H4.2zM10 6.2h1.8v3.6H10z"/>',   // tableau de pointage (Résultats des matchs, maquette resultats_matchs)
    cross: '<rect x="2.3" y="2.3" width="11.4" height="11.4" rx="2.2"/><path d="M8 5v6M5 8h6"/>',
    updown: '<path d="M5 13V3M2.6 5.4 5 3l2.4 2.4M11 3v10M8.6 10.6 11 13l2.4-2.4"/>',
    swap: '<path d="M2.5 5h10M10.2 2.6 12.6 5l-2.4 2.4M13.5 11h-10M5.8 8.6 3.4 11l2.4 2.4"/>',
    doc: '<path d="M4 1.8h5.4L12 4.4v9.8H4z"/><path d="M9.2 1.8v2.8H12"/><path d="M5.8 8h4.4M5.8 10.4h3"/>',
    docAlert: '<path d="M4 1.8h5.4L12 4.4v9.8H4z"/><path d="M8 6.2v3.4"/><circle cx="8" cy="11.6" r=".4" fill="currentColor"/>',
    posSwap: '<circle cx="4.4" cy="4.4" r="2"/><circle cx="11.6" cy="11.6" r="2"/><path d="M6.8 4.4h3.4c.8 0 1.4.6 1.4 1.4v2.6M9.2 11.6H5.8c-.8 0-1.4-.6-1.4-1.4V7.6"/>',
    list: '<path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.8" cy="4" r=".5" fill="currentColor"/><circle cx="2.8" cy="8" r=".5" fill="currentColor"/><circle cx="2.8" cy="12" r=".5" fill="currentColor"/>',
    podium: '<path d="M1.8 13.5h12.4M2.2 13.5V9h3.6v4.5M5.8 13.5V5.8h4.4v7.7M10.2 13.5v-3h3.6v3"/><path d="M8 2.3v1.6"/>',
    bracket: '<path d="M2 3h3.5v4H9M2 11h3.5V7M9 7h1.5M10.5 4.5V9.5H14"/><path d="M10.5 4.5H14"/>',
    cup: '<path d="M4.5 2.2h7v3.6a3.5 3.5 0 0 1-7 0z"/><path d="M8 9.3v2.4M5.2 13.8h5.6M6.2 11.7h3.6"/><path d="M4.5 3.4H2.6c0 1.8.8 2.8 2.1 3M11.5 3.4h1.9c0 1.8-.8 2.8-2.1 3"/>',
    jersey: '<path d="M5.6 2.2 2 4.2l1.2 3 1.4-.6v7.2h6.8V6.6l1.4.6 1.2-3-3.6-2c-.4 1-1.3 1.6-2.4 1.6S6 3.2 5.6 2.2z"/>',
    lottery: '<circle cx="5.4" cy="10" r="3.2"/><circle cx="11" cy="5.6" r="3"/><path d="M4.6 9.2h1.6v1.6M10.4 5h1.2v1.2"/>',
    rank: '<path d="M6.5 4h7M6.5 8h7M6.5 12h7"/><path d="M2.4 2.8 3.4 2.2v3.4M2.2 7.2c.6-.8 2-.6 1.8.4l-1.8 2h2M2.2 11.2c.8-.6 2-.2 1.8.6-.1.4-.6.6-1 .6.6 0 1.2.3 1.1.9-.2.8-1.4.9-2 .3"/>',
    medal: '<path d="M5.2 1.8 8 6.4l2.8-4.6"/><circle cx="8" cy="10.2" r="3.6"/><path d="M8 8.6v3.2"/>',
    pick: '<path d="M3.2 8.4 6.4 11.6 12.8 4.4"/><rect x="1.8" y="1.8" width="12.4" height="12.4" rx="2"/>',
    lens: '<path d="M2 13.5h4M2.8 11V8.5M5.2 11V6.5"/><circle cx="10.4" cy="7.2" r="3"/><path d="m12.6 9.4 1.8 1.8"/>',
    person: '<circle cx="8" cy="4.6" r="2.6"/><path d="M3 14c.4-3.2 2.3-5 5-5s4.6 1.8 5 5"/>',
    recSk: '<path d="M10 1.8 5.6 9.8c-.5.9-1.2 1.4-2.2 1.4H2.4"/><path d="m11.8 8.6.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/>',
    recG: '<path d="M2.6 3c1-.8 5.6-.8 6.6 0 .5 2.5.3 5.4-1.1 7.1-.7.8-1.3 1.3-2.2 1.6-.9-.3-1.5-.8-2.2-1.6C2.3 8.4 2.1 5.5 2.6 3z"/><path d="m12 8.6.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/>',
    recTm: '<path d="M6 1.8 10.2 3.3v3.2c0 2.4-1.8 4.3-4.2 5.3-2.4-1-4.2-2.9-4.2-5.3V3.3z"/><path d="m12 8.6.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/>',
    globe: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c1.8 1.8 2.6 3.8 2.6 6S9.8 12.2 8 14C6.2 12.2 5.4 10.2 5.4 8S6.2 3.8 8 2z"/>',
    columns: '<path d="M2 5.2 8 2l6 3.2zM2 14h12M3.8 6.4v6M6.6 6.4v6M9.4 6.4v6M12.2 6.4v6"/>',
    puck: '<ellipse cx="8" cy="6" rx="5.6" ry="2.2"/><path d="M2.4 6v3.4c0 1.2 2.5 2.2 5.6 2.2s5.6-1 5.6-2.2V6"/>',
    layers: '<path d="M8 2 14 5 8 8 2 5z"/><path d="m2 8 6 3 6-3M2 11l6 3 6-3"/>',
    money: '<rect x="1.8" y="4" width="12.4" height="8" rx="1.2"/><circle cx="8" cy="8" r="1.8"/><path d="M4 6v4M12 6v4"/>',
    trend: '<path d="M2 13.5h12"/><path d="m2.6 10.4 3.4-3.6 2.6 2 4.8-5"/><path d="M10.6 3.8h2.8v2.8"/>',
    pie: '<path d="M8 2a6 6 0 1 0 6 6H8z"/><path d="M10 1.9A6 6 0 0 1 14.1 6H10z"/>',
    swapLens: '<path d="M2 4.5h8M8 2.5l2 2-2 2M10.5 9.5h-8M4.5 7.5l-2 2 2 2"/><circle cx="12" cy="11.4" r="2"/><path d="m13.4 12.8 1.2 1.2"/>',
    // revue 4g (2026-12-05) : lecture seule, recherche, saison, connexion, affichage, états de l'accueil, liens
    eye: '<path d="M1.6 8s2.4-4.4 6.4-4.4S14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8z"/><circle cx="8" cy="8" r="1.9"/>',
    search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.3 10.3 3.4 3.4"/>',
    cal: '<rect x="2.3" y="3.3" width="11.4" height="10.4" rx="1.4"/><path d="M2.3 6.5h11.4M5.3 2v2.6M10.7 2v2.6"/>',
    user: '<circle cx="8" cy="5.2" r="2.6"/><path d="M3 14c.4-3.2 2.3-5 5-5s4.6 1.8 5 5"/>',
    userOff: '<circle cx="8" cy="5.2" r="2.6"/><path d="M3 14c.4-3.2 2.3-5 5-5s4.6 1.8 5 5"/><path d="m2 2 12 12"/>',
    moon: '<path d="M12.8 10.2A5.6 5.6 0 0 1 5.8 3.2a5.6 5.6 0 1 0 7 7z"/>',
    sun: '<circle cx="8" cy="8" r="2.8"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M3.5 12.5l1.1-1.1M11.4 4.6l1.1-1.1"/>',
    clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.3 1.5"/>',
    check: '<path d="m3 8.4 3.2 3.2L13 4.8"/>',
    dash: '<circle cx="8" cy="8" r="6" stroke-dasharray="2.2 2"/>',
    plus: '<path d="M8 3v10M3 8h10"/>',   // « Ajouter un agent libre » (panneau Saison morte d'Effectif › Contrats, série du 2026-12-12)
    warn: '<path d="M8 2 14.4 13.4H1.6z"/><path d="M8 6.4v3.2"/><circle cx="8" cy="11.6" r=".4" fill="currentColor"/>',
    go: '<path d="m6 3.5 4.5 4.5L6 12.5"/>',
    play: '<path d="M5 3.2v9.6L12.6 8z"/>',
    card: '<rect x="1.8" y="3" width="12.4" height="10" rx="1.4"/><circle cx="5.6" cy="7.2" r="1.5"/><path d="M3.4 11c.3-1.1 1.1-1.7 2.2-1.7s1.9.6 2.2 1.7M9.4 6.4h3M9.4 8.6h3"/>',
    undo: '<path d="M5.2 3.6 2.6 6.2l2.6 2.6"/><path d="M2.9 6.2h6.6a3.6 3.6 0 0 1 0 7.2H7"/>',   // annuler la copie d'un joueur de l'historique (maquette 4h_copie_historique, 2026-12-06)
    menu: '<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>', close:'<path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/>',
    pen: '<path d="M10.6 2.4l3 3L5.4 13.6 2 14l.4-3.4z"/>', view: '<path d="M2 13.5h12M3.5 11V7.5M7 11V3.5M10.5 11V6M14 11V8.5"/>'
  };
  var TAB_IC = {
    'franchise.franchise': 'shield', 'franchise.history_fix': 'clockBack', 'start.roster0': 'people', 'start.picks0': 'ticket', 'start.deadcap': 'deadCap',
    'preseason.cap': 'cap', 'preseason.lineup': 'lines', 'preseason.ratings': 'star', 'preseason.schedule': 'calendar',
    'stats.skaters': 'stick', 'stats.goalies': 'mask', 'stats.games': 'games', 'stats.team': 'bars',
    'roster.injuries': 'cross', 'roster.moves': 'updown', 'roster.trades': 'swap', 'roster.contracts': 'doc', 'roster.offers': 'docAlert', 'roster.positions': 'posSwap', 'roster.players': 'list',
    'results.standings': 'podium', 'results.series': 'bracket', 'results.cup': 'cup',
    'honors.awards': 'medal', 'honors.allstar': 'star', 'honors.retire': 'jersey', 'honors.hof_induct': 'columns',
    'draft.owned': 'ticket', 'draft.lottery': 'lottery', 'draft.ranks': 'rank', 'draft.top3': 'podium', 'draft.picks': 'pick', 'draft.board': 'lens',
    'cards.player': 'person', 'cards.goalie': 'mask', 'cards.team': 'shield', 'cards.results': 'bars',
    'team_records.skaters': 'recSk', 'team_records.goalies': 'recG', 'team_records.team': 'recTm',
    'league_records.players': 'people', 'league_records.teams': 'globe', 'league_records.hof': 'columns',
    'analysis.opening': 'puck', 'analysis.depth': 'layers', 'analysis.contracts': 'money', 'analysis.evolution': 'trend', 'analysis.makeup': 'pie', 'analysis.trades': 'swapLens'
  };
  function icon(name, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.list) + '</g></svg>'; }
  // Barre verticale (décision du 2026-11-26 ; groupes repliables, décision du 2026-11-27, maquette docs/maquettes/archives/4e_revision.js) : Accueil, puis Saisir et Consulter,
  // chaque groupe avec ses onglets dessous. Le titre d'un groupe est un bouton qui replie ou déplie sa liste ; le groupe de la page ouverte garde un titre simple, toujours déplié.
  // gid : groupe de la page ('index' pour l'accueil) ; cur : onglet affiché ; pane / attr : volet affiché et attribut lu par son application
  // (les onglets du groupe courant portent data-navtab, et data-<attr> quand l'application du volet les sert elle-même) ; q : paramètres gardés ;
  // fold : groupes repliés { groupe: true } (localStorage ft_nav_fold_v1, lu par foldState) ; absent : tout déplié.
  var FOLD_KEY = 'ft_nav_fold_v1';
  var CHEV = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.2 6 7.8l3.5-3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function foldState(get) { try { var o = JSON.parse((get && get(FOLD_KEY)) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function foldTitle(L, closed, gn) { return fill(lbl(L, closed ? 'nav.fold_open' : 'nav.fold_close'), [gn]); }
  // texte masqué d'un onglet : « Blessures, onglet de saisie » (ponctuation dans le libellé, revue 4g) ; pastille : « 2 saisies en attente dans cet onglet »
  function tabSr(L, x, full) { return esc(fill(lbl(L, x.kind === 'view' ? 'nav.tab_view' : 'nav.tab_enter'), [full])); }
  // nombre de saisies en attente d'un onglet : pastille, et texte lu « {0} en attente » (clé existante nav.pending_tab ; les clés _one/_other n'existent pas)
  // pastille « dates de naissance à compléter » sur l'onglet Liste des joueurs (décision de Gabriel du 2026-12-09) : nombre écrit, texte pour les lecteurs
  // d'écran, neutre (ni couleur d'équipe ni erreur). Lue dans le résumé de la franchise active (ft_sum_v1_f<id>, connect/ft_season.js).
  function birthBdg(L, gid, tid, n) {
    if (gid !== 'roster' || tid !== 'players') return '';
    if (n === undefined) { try { var s = sumNow(); n = s && s.nobirth; } catch (e) { n = 0; } }
    if (!(n > 0)) return '';
    var tx = esc(fill(lbl(L, n === 1 ? 'nav.badge_birth' : 'nav.badge_birth_many'), [n]));
    return '<span class="ft-bdg" title="' + tx + '">' + icon('cal') + '<span aria-hidden="true">' + n + '</span><span class="vh">' + tx + '</span></span>';
  }
  function cntHTML(L, c, k) { return c ? '<span class="ft-cnt" aria-hidden="true">' + c + '</span><span class="vh">' + esc(fill(lbl(L, k), [c])) + '</span>' : ''; }
  // onglet de consultation dans un groupe de saisie (Repêchage › Choix détenus, Ordre, Analyse) : œil « Lecture seule » (revue 4g)
  function isRo(g, x) { return g.sec === 'enter' && x.kind === 'view'; }
  function roMark(L) { return '<span class="ft-ro" title="' + esc(lbl(L, 'nav.ro')) + '">' + icon('eye', 'ro') + '</span>'; }
  // groupes d'une section (barre verticale, accueil) : [{ g, sub }], sub = intertitre placé devant le groupe, « once » (Mise en place) ou
  // « season » (Chaque saison) au premier groupe de chaque sous-section de Saisir, sinon null (revue 4g, 2026-12-05)
  function secGroups(id) {
    var prev = null;
    return NAV.GROUPS.filter(function (g) { return g.sec === id; }).map(function (g) {
      var sub = id === 'enter' ? (g.once ? 'once' : 'season') : null, head = sub && sub !== prev ? sub : null; prev = sub; return { g: g, sub: head };
    });
  }
  function side(L, gid, cur, pane, attr, pend, q, index, fold) {
    var F = fold || {};
    function grp(g) {
      var here = g.id === gid, n = pend && pend[g.id] ? pend[g.id].total : 0, counts = pend && pend[g.id] && pend[g.id].tabs ? pend[g.id].tabs : {};
      var closed = !here && !!F[g.id], gn = lbl(L, 'nav.g.' + g.id), ulid = 'ft-side-ul-' + g.id;
      var cnt = n ? '<span class="ft-cnt" title="' + esc(fill(lbl(L, n === 1 ? 'nav.pending_group_one' : 'nav.pending_group_other'), [n])) + '" aria-hidden="true">' + n + '</span><span class="vh">' + esc(fill(lbl(L, n === 1 ? 'nav.pending_group_one' : 'nav.pending_group_other'), [n])) + '</span>' : '';
      var head = here ? '<p class="ft-side-gn">' + esc(gn) + cnt + '</p>'
        : '<button type="button" class="ft-side-gb" data-g="' + g.id + '" aria-expanded="' + !closed + '" aria-controls="' + ulid + '" title="' + esc(foldTitle(L, closed, gn)) + '"><span class="gnm">' + esc(gn) + '</span>' + cnt + CHEV + '</button>';
      return '<div class="ft-side-g' + (NAV.ready(g) ? '' : ' soon') + (here ? ' on' : '') + '" data-g="' + g.id + '">' + head + '<ul id="' + ulid + '"' + (closed ? ' hidden' : '') + '>' +
        g.tabs.map(function (x) {
          var name = esc(lbl(L, 'nav.t.' + g.id + '.' + x.id, true)), full = lbl(L, 'nav.t.' + g.id + '.' + x.id), c = counts[x.id] || 0, ro = isRo(g, x);
          var nav = here ? ' data-navtab="' + x.id + '" data-kind="' + x.kind + '"' + (!x.soon && x.app && x.pane === pane ? ' data-' + attr + '="' + x.app + '"' : '') : '';
          var inner = icon(TAB_IC[g.id + '.' + x.id]) + '<span class="nm" aria-hidden="true">' + name + '</span>' + (ro ? roMark(L) : '') + cntHTML(L, c, 'nav.pending_tab') + birthBdg(L, g.id, x.id) + (x.soon ? '<span class="ft-soon">' + esc(lbl(L, 'nav.soon')) + '</span>' : '');
          if (x.soon) return '<li><span class="ft-side-t" data-g="' + g.id + '" data-t="' + x.id + '"' + nav + ' aria-disabled="true" role="link" tabindex="0"' + (here && x.id === cur ? ' aria-current="page"' : '') + ' title="' + esc(full + ' : ' + lbl(L, 'nav.soon_hint')) + '"><span class="vh">' + esc(full) + ', ' + esc(lbl(L, 'nav.soon_hint')) + '</span>' + inner + '</span></li>';
          return '<li><a class="ft-side-t" data-g="' + g.id + '" data-t="' + x.id + '"' + nav + ' href="' + NAV.href(g.id) + (q || '') + '#' + x.id + '"' + (here && x.id === cur ? ' aria-current="page"' : '') + ((full !== name || ro) ? ' title="' + esc(full + (ro ? ' : ' + lbl(L, 'nav.ro') : '')) + '"' : '') + '>' +
            '<span class="vh">' + tabSr(L, x, full) + '</span>' + inner + '</a></li>';
        }).join('') + '</ul></div>';
    }
    function sec(id) {
      return '<div class="ft-side-sec" role="group" aria-labelledby="ft-side-' + id + '"><p class="ft-side-h" id="ft-side-' + id + '">' + icon(id === 'enter' ? 'pen' : 'view') + esc(lbl(L, 'nav.sec.' + id)) + '</p>' +
        secGroups(id).map(function (x) { return (x.sub ? '<p class="ft-side-sub" data-sub="' + x.sub + '">' + esc(lbl(L, 'nav.sub.' + x.sub)) + '</p>' : '') + grp(x.g); }).join('') + '</div>';
    }
    return '<nav class="ft-side" id="ft-side" aria-label="' + esc(lbl(L, 'nav.side_label')) + '"><button type="button" class="ft-side-close" data-menu-close="1">' + icon('close') + '<span>' + esc(lbl(L, 'nav.menu_close')) + '</span></button>' +
      '<a class="ft-side-home" href="' + esc(index || 'index.html') + (q || '') + '"' + (gid === 'index' ? ' aria-current="page"' : '') + '>' + icon('home') + esc(lbl(L, 'nav.side_home')) + '</a>' + sec('enter') + sec('view') + '</nav><div class="ft-side-scrim" hidden></div>';
  }
  // rangée des onglets du groupe, sous le titre (revue 4g, 2026-12-05 ; affichée quand la barre est repliée, 1500 px et moins) :
  // un seul arrêt de tabulation (l'onglet affiché), ← → Début Fin vont d'onglet en onglet, Entrée ouvre
  function tabRow(L, gid, cur, pane, attr, pend, q) {
    var g = NAV.group(gid); if (!g || g.tabs.length < 2) return '';
    var counts = pend && pend[gid] && pend[gid].tabs ? pend[gid].tabs : {};
    return '<nav class="ft-tabs" aria-label="' + esc(fill(lbl(L, 'nav.tabs'), [lbl(L, 'nav.g.' + gid)])) + '"><ul>' + g.tabs.map(function (x) {
      var name = esc(lbl(L, 'nav.t.' + gid + '.' + x.id, !x.rowFull)), full = lbl(L, 'nav.t.' + gid + '.' + x.id), on = x.id === cur, ro = isRo(g, x);   // rowFull (ft_nav.js) : nom long dans la rangée
      var a = ' data-g="' + gid + '" data-t="' + x.id + '" data-navtab="' + x.id + '" data-kind="' + x.kind + '"' + (!x.soon && x.app && x.pane === pane ? ' data-' + attr + '="' + x.app + '"' : '') + ' tabindex="' + (on ? 0 : -1) + '"' + (on ? ' aria-current="page"' : '');
      var inner = icon(TAB_IC[gid + '.' + x.id]) + '<span aria-hidden="true">' + name + '</span>' + (ro ? roMark(L) : '') + cntHTML(L, counts[x.id] || 0, 'nav.pending_tab') + birthBdg(L, gid, x.id);
      if (x.soon) return '<li><span class="ft-tab" role="link" aria-disabled="true"' + a + ' title="' + esc(full + ' : ' + lbl(L, 'nav.soon_hint')) + '"><span class="vh">' + esc(full) + ', ' + esc(lbl(L, 'nav.soon_hint')) + '</span>' + inner + '</span></li>';
      return '<li><a class="ft-tab" href="' + NAV.href(gid) + (q || '') + '#' + x.id + '"' + a + ((full !== name || ro) ? ' title="' + esc(full + (ro ? ' : ' + lbl(L, 'nav.ro') : '')) + '"' : '') + '><span class="vh">' + tabSr(L, x, full) + '</span>' + inner + '</a></li>';
    }).join('') + '</ul></nav>';
  }
  function menuButton(L) { return '<button type="button" class="ft-menu" aria-controls="ft-side" aria-expanded="false">' + icon('menu') + '<span>' + esc(lbl(L, 'nav.menu')) + '</span></button>'; }
  // titre de la page (revue de design du 2026-12-05, décision de Gabriel) : titre = GROUPE, fil « Saisir › » affiché devant (CSS order), onglet = sujet.
  // h2.ft-ptab (icône et nom de l'onglet) n'est visible qu'au-delà de 1500 px, quand la rangée d'onglets cède la place à la barre verticale ;
  // en dessous, caché seulement à l'écran : titre de niveau 2 de l'onglet pour les lecteurs d'écran (h1 groupe, h2 onglet, h3 sections ; 2026-12-13).
  function pageTitle(L, gid, cur) {
    var g = NAV.group(gid), x = NAV.tab(gid, cur) || NAV.firstReady(g); if (!g) return '';
    return '<div class="ft-ptitle"><h1 id="ft-h1" tabindex="-1">' + esc(lbl(L, 'nav.g.' + gid)) + '</h1><span class="grp">' + esc(lbl(L, 'nav.sec.' + g.sec)) + ' ›</span>' +
      (x && g.tabs.length > 1 ? '<h2 class="ft-ptab">' + icon(TAB_IC[gid + '.' + x.id]) + esc(lbl(L, 'nav.t.' + gid + '.' + x.id)) + '</h2>' : '') + '</div>';
  }
  function soonMain(L, gid, tid) {
    var first = NAV.firstReady(NAV.group(gid));
    return '<main class="entry ft-soonmain" id="ft-main" tabindex="-1"><div class="ft-empty">' + IC.clock + '<h1 id="ft-h1" tabindex="-1">' + esc(lbl(L, 'nav.t.' + gid + '.' + tid)) + '</h1><p class="lead">' + esc(lbl(L, 'nav.soon_hint')) + '</p><p>' + esc(lbl(L, 'nav.soon_body')) + '</p>' +
      (first ? '<button type="button" class="btn" data-go-tab="' + first.id + '">' + esc(fill(lbl(L, 'nav.soon_go'), [lbl(L, 'nav.t.' + gid + '.' + first.id)])) + '</button>' : '') + '</div></main>';
  }
  // saisies en attente (revue 4g, 2026-12-05) : le compteur de l'en-tête ouvre la liste groupe › onglet, avec un lien direct vers chacun
  function pendItems(pend) {
    var out = []; if (!pend || !pend.total) return out;
    NAV.GROUPS.forEach(function (g) { var p = pend[g.id]; if (!p || !p.total) return; g.tabs.forEach(function (x) { var c = p.tabs[x.id]; if (c) out.push({ g: g.id, t: x.id, n: c }); }); });
    return out;
  }
  function popAttrs(id, open) { return ' data-pop="' + id + '" aria-expanded="' + !!open + '" aria-controls="ft-pop-' + id + '"'; }
  function panel(id, label, body, open, left) { return '<div class="ft-panel' + (left ? ' left' : '') + '" id="ft-pop-' + id + '" role="region" aria-label="' + esc(label) + '"' + (open ? '' : ' hidden') + '>' + body + '</div>'; }
  function pendBadge(L, pend, q, open) {
    var n = pend ? pend.total : 0, items = pendItems(pend);
    var txt = esc(fill(lbl(L, n === 1 ? 'nav.pending_badge_one' : 'nav.pending_badge_other', true), ['\u0000']));
    txt = txt.indexOf('\u0000') >= 0 ? txt.replace('\u0000', '<b>' + n + '</b>') : txt.replace(/^(\d+)/, '<b>$1</b>');
    var body = '<p class="ft-panel-h">' + esc(lbl(L, 'nav.pending_list')) + '</p><ul class="ft-plist">' + items.map(function (p) {
      return '<li><a href="' + NAV.href(p.g) + (q || '') + '#' + p.t + '" data-g="' + p.g + '" data-t="' + p.t + '">' + icon(TAB_IC[p.g + '.' + p.t]) + '<span class="nm"><span class="grp">' + esc(lbl(L, 'nav.g.' + p.g)) + ' › </span>' + esc(lbl(L, 'nav.t.' + p.g + '.' + p.t)) + '</span><b>' + p.n + '</b></a></li>';
    }).join('') + '</ul><p class="muted">' + esc(lbl(L, 'nav.pending_how')) + '</p>';
    return '<div class="ft-pop ft-pop-pend"' + (n ? '' : ' hidden') + '><button type="button" class="ft-hb ft-pend" data-n="' + n + '"' + popAttrs('pending', open) + ' title="' + esc(fill(lbl(L, 'nav.pending_title'), [n])) + '">' + txt + CHEV + '</button>' +
      panel('pending', lbl(L, 'nav.pending_list'), body, open && n) + '</div>';
  }
  function skipLink(L) { return '<a class="ft-skip" href="#ft-main" data-skip="1">' + esc(lbl(L, 'nav.skip')) + '</a>'; }
  // second lien d'évitement des onglets de saisie (revue de design du 2026-12-05) : le focus va directement dans la 1re case de la grille
  function skipGrid(L) { return '<a class="ft-skip" href="#ft-main" data-skip="grid">' + esc(lbl(L, 'nav.skip_grid')) + '</a>'; }
  function footer(L, connectHref) { return '<footer class="ft-foot">' + IC.tool + '<span>' + esc(lbl(L, 'nav.sec.tools')) + '</span><a href="' + esc(connectHref || 'connect.html') + '">' + esc(lbl(L, 'nav.t.tools.connect')) + '</a></footer>'; }
  function movedMsg(L, gid, tid) { return '<p class="ft-redirect" role="status">' + esc(fill(lbl(L, 'nav.redirect'), [lbl(L, 'nav.g.' + gid) + ' › ' + lbl(L, 'nav.t.' + gid + '.' + tid)])) + '</p>'; }

  // ---- pages de consultation (Records de l'équipe et de la ligue, Historique du classement) : en-tête, contrôles, choix gardés ----
  // en-tête : nom de la franchise, nom de la page, boutons FR / EN (langLabel : libellé du groupe, ui.language)
  function pageHeader(name, sub, lang, langLabel) {
    return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(name) + '</div><div class="sub">' + esc(sub) + '</div></div></div>' +
      '<div class="ctl"><div class="seg" role="group" aria-label="' + esc(langLabel) + '"><button data-lang="fr" aria-pressed="' + (lang === 'fr') + '">FR</button><button data-lang="en" aria-pressed="' + (lang === 'en') + '">EN</button></div></div></header>';
  }
  // contrôles de la barre d'outils (.fc-tools) ; attr : attribut qui porte le nom du contrôle ('ctl' → data-ctl, 'vact' → data-vact, 'vf' → data-vf)
  // pilules : opts [[valeur, texte, infobulle facultative]], cur = valeur choisie
  function seg(attr, name, label, opts, cur) {
    return '<div class="fc-fld"><span id="lb-' + name + '">' + esc(label) + '</span><div class="seg page" role="group" aria-labelledby="lb-' + name + '">' + opts.map(function (x) {
      return '<button type="button" data-' + attr + '="' + name + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (String(x[0]) === String(cur)) + '"' + (x[2] ? ' title="' + esc(x[2]) + '"' : '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>';
  }
  // liste : opts [[valeur, texte, désactivée facultative]] ; cls : classes de la liste ; x { title, mark } : infobulle du champ, texte entre parenthèses après le libellé
  function sel(attr, name, label, opts, cur, cls, x) {
    x = x || {};
    return '<label class="fc-fld"' + (x.title ? ' title="' + esc(x.title) + '"' : '') + '><span>' + esc(label) + (x.mark ? '<span class="fr-mark">(' + esc(x.mark) + ')</span>' : '') + '</span><select class="fc-sel' + (cls ? ' ' + cls : '') + '" data-' + attr + '="' + name + '">' +
      opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + (o[2] ? ' disabled' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
  }
  // touche dans les pilules (keydown) : ← → choisissent (comme des boutons radio), Début / Fin ; vrai si la touche a été traitée
  function segKey(e) {
    var k = e.key; if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(k) < 0) return false;
    var el = e.target, grp = el.matches && el.matches('.seg.page button[data-ctl]') ? el.parentNode : null; if (!grp) return false;
    var list = [].slice.call(grp.querySelectorAll('button')), i = list.indexOf(el), j = k === 'ArrowRight' ? (i + 1) % list.length : k === 'ArrowLeft' ? (i - 1 + list.length) % list.length : k === 'Home' ? 0 : list.length - 1;
    e.preventDefault(); list[j].click(); return true;
  }
  // joueur ouvert depuis sa fiche (?pid=…) : son id, sinon null
  function pidParam(search) { var m = /[?&]pid=(\d+)(&|$)/.exec(search || ''); return m ? +m[1] : null; }
  // choix gardés d'une visite à l'autre (JSON sous une clé par franchise) ; store { get, set } peut lever (stockage bloqué) : rien n'est lu ni gardé
  function readChoices(store, key) {
    var o = null; try { o = JSON.parse(store && store.get ? store.get(key) || 'null' : 'null'); } catch (e) { o = null; }
    return o && typeof o === 'object' ? o : null;
  }
  function saveChoices(store, key, state, keys) {
    var x = {}; keys.forEach(function (k) { x[k] = state[k]; });
    try { if (store && store.set) store.set(key, JSON.stringify(x)); } catch (e) { /* stockage bloqué : les choix valent pour la visite */ }
  }
  // action qui garde les choix quand elle change quelque chose (fn rend un sélecteur de focus, ou null)
  function keepChoices(fn, save) { return function (a, b) { var r = fn(a, b); if (r) save(); return r; }; }

  // ---- saison en cours, Trouver un joueur, bandeau d'autre saison (revue 4g, 2026-12-05 ; connect/ft_season.js) ----
  function sumNow() { return FS.read(lsGet, 'sum', fidNow()); }
  function seasonNow() { if (S.season != null) return S.season; var s = sumNow(); return s ? s.season : null; }
  function seasonPop(L, cur, open, signed) {
    if (cur == null) return '';
    var nx = sl(cur + 1), m = S.seasonMsg;
    var body = '<p class="ft-panel-h">' + esc(lbl(L, 'nav.season_pop')) + ' : ' + sl(cur) + '</p><p>' + esc(fill(lbl(L, 'nav.season_body'), [sl(cur)])) + '</p><p class="muted">' + esc(fill(lbl(L, 'nav.season_next'), [sl(cur), nx])) + '</p>' +
      (signed == null || started() ? '' : '<p class="acts">') + (signed == null || started() ? '' : signed ? '<button type="button" class="btn" data-season-advance="' + (cur + 1) + '">' + icon('play') + esc(fill(lbl(L, 'nav.season_start'), [nx])) + '</button>' : '<span class="muted">' + esc(lbl(L, 'nav.season_login')) + '</span>') + (signed == null || started() ? '' : '</p>') +
      (m ? '<p role="status" class="' + (m.ok ? 'ok' : 'bad') + '">' + esc(m.text) + '</p>' : '') +
      (S.page ? '<p><a class="ft-xlink" href="' + esc(S.page.index || 'index.html') + '">' + esc(lbl(L, 'nav.season_see')) + icon('go') + '</a></p>' : '');
    var t = esc(fill(lbl(L, 'nav.season_cur'), ['\u0000'])).split('\u0000');
    return '<div class="ft-pop ft-pop-season"><button type="button" class="ft-hb ft-season"' + popAttrs('season', open) + ' title="' + esc(fill(lbl(L, 'nav.season_body'), [sl(cur)])) + '">' + icon('cal') +
      '<span>' + (t[0] ? '<span class="lbl">' + t[0] + '</span>' : '') + '<b>' + sl(cur) + '</b>' + (t[1] ? '<span class="lbl">' + t[1] + '</span>' : '') + '</span>' + CHEV + '</button>' + panel('season', lbl(L, 'nav.season_pop'), body, open, true) + '</div>';
  }
  function findBox(L) {
    return '<div class="ft-find" role="search">' + icon('search') + '<label class="vh" for="ft-find">' + esc(lbl(L, 'nav.find')) + '</label>' +
      '<input id="ft-find" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ft-find-list" autocomplete="off" spellcheck="false" aria-keyshortcuts="/" placeholder="' + esc(lbl(L, 'nav.find_ph')) + '" value="' + esc(S.findQ || '') + '">' +
      '<kbd aria-hidden="true">/</kbd><div class="ft-sugg" id="ft-find-list" role="listbox" aria-label="' + esc(lbl(L, 'nav.find')) + '" hidden></div></div>';
  }
  function setPlayers(ix) { S.players = ix || null; }
  function playersNow() { return S.players || FS.read(lsGet, 'players', fidNow()); }
  // adresse de la fiche d'un joueur (Fiches : ?pid=N#player, #goalie pour un gardien)
  function cardHref(pid, grp) { var qs = q(); return NAV.href('cards') + (qs ? qs + '&' : '?') + 'pid=' + pid + '#' + (grp === 'G' ? 'goalie' : 'player'); }
  var SUG = [], ACT = -1;
  function findDraw(input) {
    var doc = root.document, box = doc.getElementById('ft-find-list'), L = S.L; if (!box || !L) return;
    S.findQ = input.value; SUG = []; ACT = -1;
    var v = input.value.trim(), ix = playersNow();
    if (!v) { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); return; }
    var n = FS.norm(v), html = '';
    var mark = function (name) { return String(name).split(' ').map(function (w) { return FS.norm(w).indexOf(n) === 0 ? '<mark>' + esc(w.slice(0, n.length)) + '</mark>' + esc(w.slice(n.length)) : esc(w); }).join(' '); };
    if (!ix) html = '<p class="more" role="status">' + esc(lbl(L, 'nav.find_empty')) + '</p>';
    else {
      var groups = FS.find(ix, v, 4), GK = ['nav.find_cur', 'nav.find_old', 'nav.find_other'];
      groups.forEach(function (g) {
        html += '<div role="group" aria-labelledby="ft-fg-' + g.k + '"><span class="gh" id="ft-fg-' + g.k + '">' + esc(lbl(L, GK[g.k])) + '</span>' + g.items.map(function (r) {
          SUG.push(r); var meta = g.k === 1 && r[4] ? fill(lbl(L, 'nav.find_left'), [r[4]]) : g.k === 2 ? lbl(L, 'nav.find_hist') : '';
          return '<div class="ft-opt" role="option" id="ft-fo-' + r[0] + '" data-pid="' + r[0] + '" data-grp="' + esc(r[2] || '') + '" aria-selected="false">' + icon(r[2] === 'G' ? 'mask' : 'person') + '<span>' + mark(r[1]) + '</span><span class="meta">' + esc(meta) + '</span></div>';
        }).join('') + (g.more ? '<span class="more">' + esc(fill(lbl(L, 'nav.find_more'), [g.more])) + '</span>' : '') + '</div>';
      });
      if (!groups.length) html = '<p class="more" role="status">' + esc(fill(lbl(L, 'nav.find_none'), [v])) + '</p>';
    }
    html += '<p class="foot" aria-hidden="true"><span>' + esc(lbl(L, 'nav.find_keys')) + '</span><span>' + esc(lbl(L, 'nav.find_enter')) + '</span><span>' + esc(lbl(L, 'nav.find_esc')) + '</span></p>';
    box.innerHTML = html; box.hidden = false; input.setAttribute('aria-expanded', 'true');
    if (SUG.length) findAct(input, 0);
  }
  function findAct(input, i) {
    var doc = root.document, box = doc.getElementById('ft-find-list'); ACT = i;
    [].forEach.call(box.querySelectorAll('[role=option]'), function (o, k) { o.setAttribute('aria-selected', String(k === i)); });
    var o = SUG[i] ? doc.getElementById('ft-fo-' + SUG[i][0]) : null; if (o) { input.setAttribute('aria-activedescendant', o.id); if (o.scrollIntoView) o.scrollIntoView({ block: 'nearest' }); }
  }
  function findClose(input) { var box = root.document.getElementById('ft-find-list'); if (box) box.hidden = true; if (input) { input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); } }
  function findOpen(r) { S.findQ = ''; S.leaving = true; root.location.href = cardHref(r[0], r[2]); }
  // bandeau : la saison affichée par la page n'est pas sa saison par défaut (saison en cours, ou année du repêchage)
  function warnSeason(L, gid, tid, app, cur) {
    if (cur == null || !app || typeof app.season !== 'function') return '';
    var shown = app.season(), def = FS.defaultSeason(gid, tid, cur); if (shown == null || def == null || +shown === def) return '';
    var a = sl(+shown);
    return '<p class="ft-warn" role="note" data-season="' + shown + '">' + icon('warn') + '<span>' + esc(fill(lbl(L, 'nav.season_other'), [a, sl(cur)])).split(a).join('<b>' + a + '</b>') + '</span>' +
      '<button type="button" class="btn small" data-season-back="' + def + '">' + esc(fill(lbl(L, 'nav.season_back'), [sl(def)])) + '</button></p>';
  }

  // ---- barre d'état des grilles (connect/grid_input.js, revue 4g) : saisies en attente ailleurs (liens) et, au dernier onglet de saisie d'une étape de fin de saison, l'étape suivante ----
  // étapes de fin de saison (série du 2026-12-12, point 3) : Statistiques → Résultats → Honneurs → Repêchage → Effectif › Contrats → « Commencer la saison ».
  // Un groupe seul : l'étape est son dernier onglet de saisie ; « groupe.onglet » : cet onglet (Contrats n'est pas le dernier onglet d'Effectif).
  var END_STEPS = ['stats', 'results', 'honors', 'draft', 'roster.contracts'];
  function stepOf(s) { var p = s.split('.'); return { g: p[0], t: p[1] || null }; }
  // repêchage de fin de saison fait (FTSEASON.afterDraft, seule règle) : résumé écrit au chargement de chaque page connectée (FTSEASON.save)
  function afterDraft() { var s = sumNow(); return !!(s && s.after_draft); }
  // saisie datée du 16 septembre S+1 ou après (FTSEASON.started) : « Commencer la saison S+1 » disparaît (décision du 2026-12-13)
  function started() { var s = sumNow(); return !!(s && s.started); }
  // bouton « Étape suivante » en deux temps (maquette docs/maquettes/etape_suivante.html, variante B approuvée le 2026-12-10) :
  // texte court de nav.next_step en petit, destination en grand ; nom accessible = texte long (« Étape suivante : Résultats »)
  function nextBtn(L, tag, attrs, dest, ic) {
    return '<span class="ft-next"><' + tag + ' class="btn primary nx" ' + attrs + ' aria-label="' + esc(fill(lbl(L, 'nav.next_step'), [dest])) + '">' +
      '<span class="nx-k">' + esc(lbl(L, 'nav.next_step', true)) + '</span><span class="nx-d">' + esc(dest) + '</span>' + icon(ic) + '</' + tag + '></span>';
  }
  // barre d'état de la saisie : « n ailleurs », « Étape suivante », puis le bouton « Retour en haut » (FTFX.barButton, maquette effets_visuels, 2026-12-13)
  function barExtra() { return barExtra0() + (S.page && root.FTFX ? root.FTFX.barButton() : ''); }
  function barExtra0() {
    if (!S.page || !S.L) return ''; var L = S.L, gid = S.page.group, qs = q(), out = '';
    var els = pendItems(pendNow()).filter(function (p) { return p.g !== gid; });
    if (els.length) {
      var n = 0; els.forEach(function (p) { n += p.n; });
      out += '<span class="ft-else">' + esc(fill(lbl(L, n === 1 ? 'nav.here_else_one' : 'nav.here_else_other'), [n])) + ' : ' + els.map(function (p) {
        return '<a href="' + NAV.href(p.g) + qs + '#' + p.t + '" data-g="' + p.g + '" data-t="' + p.t + '">' + esc(lbl(L, 'nav.g.' + p.g) + ' › ' + lbl(L, 'nav.t.' + p.g + '.' + p.t, true)) + '</a>';
      }).join(', ') + '</span>';
    }
    var i = -1;
    END_STEPS.forEach(function (x, k) {
      var st = stepOf(x), g = st.g === gid ? NAV.group(gid) : null, ent = g ? g.tabs.filter(function (y) { return !y.soon && y.kind === 'enter'; }) : [];
      if (g && ent.length && (st.t ? st.t === S.tab : ent[ent.length - 1].id === S.tab)) i = k;
    });
    if (i < 0) return out;
    if (i < END_STEPS.length - 1) {
      var nx = stepOf(END_STEPS[i + 1]), ft = nx.t ? NAV.tab(nx.g, nx.t) : NAV.firstDefault(NAV.group(nx.g));
      out += nextBtn(L, 'a', 'href="' + NAV.href(nx.g) + qs + '#' + ft.id + '" data-g="' + nx.g + '"' + (nx.t ? ' data-t="' + nx.t + '"' : ''), lbl(L, 'nav.g.' + nx.g) + (nx.t ? ' › ' + lbl(L, 'nav.t.' + nx.g + '.' + nx.t) : ''), 'go');
    }
    else { var cur = seasonNow(); if (cur != null && S.signed && afterDraft() && !started()) out += nextBtn(L, 'button', 'type="button" data-season-advance="' + (cur + 1) + '"', fill(lbl(L, 'nav.season_start'), [sl(cur + 1)]), 'play'); }   // seulement après le repêchage
    return out;
  }
  // ---- état de la page ----
  var S = { L: null, menu: false, page: null, tab: null, soon: null, pane: null, hosts: {}, mounts: {}, mounted: {}, moved: null, fid: null, leaving: false, store: null };
  function P() { return S.page; }
  function lsGet(k) { return LS.get(k); }
  function lsSet(k, v) { LS.set(k, v); }
  // dernier onglet ouvert d'un groupe (ft_tab_<groupe>) ; pour un onglet de saisie d'un groupe de « Chaque saison », aussi « Reprendre » de l'accueil (ft_last_entry_v1_f<id>)
  function rememberTab(gid, tid) {
    lsSet('ft_tab_' + gid, tid); var x = NAV.tab(gid, tid), fid = fidNow();
    if (x && !x.soon && x.kind === 'enter' && FS.SEASON_GROUPS.indexOf(gid) >= 0 && fid != null) lsSet('ft_last_entry_v1_f' + fid, JSON.stringify({ g: gid, t: tid, at: Date.now() }));
  }
  function fidNow() { return S.fid != null ? S.fid : (+lsGet('ft_franchise') || null); }
  function pendNow() { return NAV.pending(lsGet, fidNow()); }
  // fragment « #onglet » ou « #onglet/sous-vue » (phase 4e.4 : results.html#standings/history) : l'onglet est la partie avant « / » ;
  // la sous-vue reste dans l'adresse, lue par la page (records/standings_hist.js:hashSub)
  function hashFull() { try { return decodeURIComponent(String((root.location && root.location.hash) || '').slice(1)); } catch (e) { return ''; } }
  function hashTab() { return hashFull().split('/')[0]; }
  function q() { try { return search(root.location.search || ''); } catch (e) { return ''; } }
  function paneOf(x) { var g = NAV.group(S.page.group); return x && !x.soon ? x.pane : (S.pane || (NAV.firstReady(g) || {}).pane || 'main'); }
  function qsa(sel) { var d = root.document; return d && typeof d.querySelectorAll === 'function' ? [].slice.call(d.querySelectorAll(sel)) : []; }   // (tests Node : document minimal)
  function paneEl(p) { var d = root.document; return d && typeof d.querySelector === 'function' ? d.querySelector('[data-pane="' + p + '"]') : null; }
  function on(t, ev, f, cap) { if (t && typeof t.addEventListener === 'function') t.addEventListener(ev, f, cap); }
  function attr() { return S.page.attr || 'tab'; }

  // hauteur de l'en-tête collant de la page, publiée dans --ft-top-h : l'en-tête d'un long tableau colle juste dessous (phase 4d)
  function topH() { try { var h = root.document.querySelector('header.top'); if (h) root.document.documentElement.style.setProperty('--ft-top-h', h.getBoundingClientRect().height + 'px'); } catch (e) { /* hors navigateur */ } }
  function watchTop() { if (typeof root.document === 'undefined' || !root.document.body) return; topH(); if (root.ResizeObserver) new root.ResizeObserver(topH).observe(root.document.body); }
  function init(page) {
    watchTop();
    S.page = page; var g = NAV.group(page.group); if (!g) return;
    var h = hashTab(), x = NAV.tab(g.id, h), saved = NAV.tab(g.id, lsGet('ft_tab_' + g.id) || '');
    if (!x) x = saved && !saved.soon ? saved : NAV.firstDefault(g);
    S.tab = x.id; S.soon = x.soon ? x.id : null; S.pane = paneOf(x); if (!x.soon) rememberTab(g.id, x.id);
    try {   // ancienne adresse redirigée : message une fois, paramètre retiré de l'URL
      var m = /[?&]moved=([^&#]*)/.exec(root.location.search); if (m) { S.moved = { g: g.id, t: x.id }; root.history.replaceState(null, '', root.location.pathname + noMoved(root.location.search || '') + '#' + x.id); }
      else if (h !== x.id) root.history.replaceState(null, '', root.location.pathname + root.location.search + '#' + x.id);
    } catch (e) { /* file:// ou historique indisponible */ }
    qsa('[data-pane]').forEach(function (el) { el.hidden = el.getAttribute('data-pane') !== S.pane; });
    wire();
  }
  // applique l'onglet courant à l'application d'un volet (au premier dessin, ou après un changement d'URL)
  function applyTo(app, pane) {
    if (!S.page || !app || !app.state) return; var x = NAV.tab(S.page.group, S.tab);
    if (x && !x.soon && x.pane === pane && x.app) app.state[attr()] = x.app;
  }
  function mount(pane, fn) {
    S.mounts[pane] = fn;
    if (!S.page || pane === S.pane || (S.page.panes || ['main']).length < 2) { S.mounted[pane] = true; fn(paneEl(pane) || root.document.getElementById('app'), pane); }
  }
  // module de volet (setup_ui.js, hist_ui.js) : dans la coquille, monté par mount (à la première ouverture du volet) ; sans coquille, monté tout de suite sur #app
  function mountPane(pane, fn) {
    if (S.page) mount(pane, fn); else fn(root.document.getElementById('app'));
  }
  function addHost(pane, host) { S.hosts[pane] = host; }
  function redraw() { var h = S.hosts[S.pane]; if (h) h.draw(); }
  function showPane(p) {
    S.pane = p; qsa('[data-pane]').forEach(function (el) { el.hidden = el.getAttribute('data-pane') !== p; });
    if (!S.mounted[p] && S.mounts[p]) { S.mounted[p] = true; S.mounts[p](paneEl(p), p); return; }
    var h = S.hosts[p]; if (h) { var a = h.app(); if (a && a.state) { applyTo(a, p); var lg = lsGet('ft_lang'); if (lg === 'fr' || lg === 'en') a.state.lang = lg; } h.draw(); }
  }
  // va à un onglet ; push : nouvelle entrée d'historique ; byApp : l'application du volet fait elle-même le changement (bouton data-tab)
  function go(id, push, byApp) {
    var g = NAV.group(S.page.group), x = NAV.tab(g.id, id); if (!x) return;
    S.tab = x.id; S.soon = x.soon ? x.id : null; S.moved = null; if (!x.soon) rememberTab(g.id, x.id);
    try { if (hashTab() !== x.id) root.history[push ? 'pushState' : 'replaceState'](null, '', root.location.pathname + root.location.search + '#' + x.id); } catch (e) { /* ignore */ }
    S.announce = x.id; var p = paneOf(x);
    if (p !== S.pane) { showPane(p); return; }
    if (byApp) return;
    var h = S.hosts[p], a = h && h.app(); if (a) applyTo(a, p); redraw();
  }

  // ---- décoration du HTML d'un volet (appelée par live_mount.js) ; c : { L, pane, app, fid } ----
  function decorate(html, c) {
    if (!S.page) return html;
    sideMark();   // le HTML va remplacer la barre : sa position est relevée avant
    if (c.fid != null) S.fid = c.fid;
    var gid = S.page.group, L = c.L, pend = pendNow(), qs = q(); S.L = L;
    var xt = NAV.tab(gid, S.soon || S.tab); S.docTitle = xt ? fill(lbl(L, 'nav.doc_title'), [lbl(L, 'nav.t.' + gid + '.' + xt.id), lbl(L, 'nav.g.' + gid)]) : null;   // titre du document (onglet · groupe), traduit
    if (c.pane === S.pane && !S.soon && c.app && c.app.state) {   // l'application a changé d'onglet d'elle-même : l'URL suit
      var x = NAV.tabOfApp(gid, c.pane, c.app.state[attr()]);
      if (x && x.id !== S.tab) { S.tab = x.id; rememberTab(gid, x.id); try { root.history.replaceState(null, '', root.location.pathname + root.location.search + '#' + x.id); } catch (e) { /* ignore */ } }
    }
    html = html.replace(/(<header class="top">[\s\S]*?<div class="sub">)[^<]*(<\/div>)/, function (m, x, y) { return x + esc(lbl(L, 'nav.g.' + gid)) + y; });   // sous-titre : le groupe
    // bande du haut : bouton Menu (barre repliée à 1500 px et moins) et compteur des saisies en attente ; l'accueil est en tête de la barre verticale
    // revue 4g (2026-12-05) : lien d'évitement en premier, bouton Menu à gauche de l'en-tête, compteur de saisies en attente (liste)
    var xk = S.soon ? null : NAV.tab(gid, S.tab);
    html = html.replace('<header class="top">', skipLink(L) + (xk && xk.kind === 'enter' && c.pane === S.pane ? skipGrid(L) : '') + '<header class="top">' + menuButton(L));
    if (c.season != null) S.season = c.season; if (c.signed != null) S.signed = !!c.signed;
    var cur = seasonNow();
    html = html.replace('<div class="ctl">', seasonPop(L, cur, S.pop === 'season', S.signed) + findBox(L) + '<div class="ctl">' + pendBadge(L, pend, qs, S.pop === 'pending'));
    var top = (S.soon ? '' : pageTitle(L, gid, S.tab) + tabRow(L, gid, S.tab, c.pane, attr(), pend, qs) + (c.pane === S.pane ? warnSeason(L, gid, S.tab, c.app, cur) : '')) + (S.moved ? movedMsg(L, S.moved.g, S.moved.t) : '');
    if (S.soon) html = html.replace(/<main[\s\S]*<\/main>/, soonMain(L, gid, S.soon));
    var hi = html.indexOf('</header>'), head = hi >= 0 ? html.slice(0, hi + 9) : '', body = hi >= 0 ? html.slice(hi + 9) : html;
    if (top) body = /<main[^>]*>/.test(body) ? body.replace(/<main[^>]*>/, function (m) { return m + top; }) : top + body;
    body = body.replace(/<main(?![^>]*\bid=)/, '<main id="ft-main" tabindex="-1"');   // cible du lien d'évitement
    var out = head + '<div class="ft-layout">' + side(L, gid, S.tab, c.pane, attr(), pend, qs, S.page.index, foldState(lsGet)) + '<div class="ft-content"' + (S.menu ? ' inert' : '') + '>' + body + footer(L, S.page.connect) + '</div></div>';
    return S.menu ? out.replace('class="ft-menu" aria-controls="ft-side" aria-expanded="false"', 'class="ft-menu" aria-controls="ft-side" aria-expanded="true"').replace('<nav class="ft-side" id="ft-side"', '<nav class="ft-side open" id="ft-side"').replace('<div class="ft-side-scrim" hidden>', '<div class="ft-side-scrim">') : out;
  }

  // ---- après chaque dessin (live_mount.js, index_ui.js) : titre du document, focus attendu, annonce, position de la barre gardée (sideKeep) ----
  function liveEl() {
    var doc = root.document; if (!doc || !doc.body || typeof doc.getElementById !== 'function') return null;
    var el = doc.getElementById('ft-live'); if (!el) { el = doc.createElement('div'); el.id = 'ft-live'; el.className = 'vh'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); doc.body.appendChild(el); }   // hors de #app : jamais recréée
    return el;
  }
  // effets visuels communs (connect/ft_fx.js, maquette effets_visuels approuvée le 2026-12-13) : halo et bouton « Retour en haut » installés une fois
  // (hors de #app) ; rangée d'onglets collée réarmée à chaque dessin (titre et rangée recréés) ; apparition au défilement au PREMIER dessin d'un onglet
  // de consultation seulement (accueil compris), jamais après un redessin du même onglet (filtre, tri, deux temps des Fiches). Lf : libellés de l'accueil.
  // Verre en thème sombre (html.ft-glass, FTFX.glass) : réévalué à chaque dessin.
  function fx(Lf) {
    var F = root.FTFX, doc = root.document; if (!F || !doc || !doc.body || !root.matchMedia) return;
    if (Lf) S.fxL = Lf;
    F.spotlight(doc, root);
    F.toTop(doc, root, function (k) { var f = S.fxL || S.L; return f ? lbl(f, k) : k; });
    F.stickyTabs(doc, root);
    var x = S.page && !S.soon ? NAV.tab(S.page.group, S.tab) : null, key = S.page ? (x ? S.page.group + '.' + x.id : null) : 'index';
    if (F.glass) F.glass(doc, key, root);   // verre (maquette verre_sombre, 2026-12-15) : à chaque dessin, avant le retour anticipé (onglet et vue Liste / Calendrier)
    if (!key || S.fxKey === key) return;
    if (S.page && x.kind !== 'view') { S.fxKey = key; return; }
    var scope = S.page ? (paneEl(S.pane) || doc.getElementById('app')) : doc.getElementById('app');
    if (F.reveal(scope, root) !== 0) S.fxKey = key;   // 0 bloc : l'onglet n'est pas encore dessiné (chargement), on réessaiera au prochain dessin
  }
  function afterDraw(title, Lf) {
    var doc = root.document; if (!doc || typeof doc.querySelector !== 'function') return;
    fx(Lf);
    var t = title || S.docTitle; if (t) doc.title = t;
    if (S.focusAfter) { var el = doc.querySelector(S.focusAfter); S.focusAfter = null; if (el) { try { el.focus({ preventScroll: el.id === 'ft-h1' ? false : true }); } catch (x) { el.focus(); } } }
    if (S.announce && S.L && S.page) { var lv = liveEl(), id = S.announce; S.announce = null; if (lv) { lv.textContent = ''; setTimeout(function () { lv.textContent = fill(lbl(S.L, 'nav.tab_shown'), [lbl(S.L, 'nav.t.' + S.page.group + '.' + id)]); }, 60); } }
    if (!S.meDone) { var me = doc.querySelector('[data-stat=pts] tr.is-me, [data-stat=w] tr.is-me') || doc.querySelector('tr.is-me'); if (me) { S.meDone = true; if (me.scrollIntoView) me.scrollIntoView({ block: 'center' }); } }   // records ouverts depuis une fiche (?pid=)
    sideKeep(doc);
  }
  // ---- barre ouverte (plus de 1500 px) : position de défilement gardée (Gabriel, 2026-12-13, DECISIONS.md) ----
  // La barre garde la position où on l'a laissée : d'un dessin à l'autre (le rendu remplace innerHTML : la nouvelle barre repart à 0) et d'une page
  // à l'autre pendant la visite (sessionStorage ft_side_scroll_v1, en px). Seule règle de déplacement : l'onglet affiché caché → défiler juste
  // assez pour le montrer (marge SIDE_M), sans recentrer ni animer. Menu replié (1500 px et moins) : rien ici (menuApply).
  var SIDE_KEY = 'ft_side_scroll_v1', SIDE_M = 8;
  // scrollTop qui montre l'élément [top, top + h] (coordonnées du contenu de la barre) dans la zone [st, st + ch] : inchangé s'il est déjà
  // entièrement visible ; sinon le minimum, avec la marge m
  function sideFit(st, ch, top, h, m) {
    m = m == null ? SIDE_M : m;
    if (top >= st && top + h <= st + ch) return st;
    if (top < st || h + 2 * m > ch) return Math.max(0, top - m);   // au-dessus (ou plus haut que la zone) : son haut juste sous le bord
    return top + h + m - ch;                                       // en dessous : son bas juste au-dessus du bord
  }
  function sideRead(raw) { if (raw == null || raw === '') return null; var n = Number(raw); return isFinite(n) && n >= 0 ? Math.round(n) : null; }   // valeur gardée illisible : ignorée
  function ss() { try { return root.sessionStorage || null; } catch (e) { return null; } }   // stockage bloqué : aucune mémoire, aucune erreur
  function sideLoad() { var s = ss(); try { return s ? sideRead(s.getItem(SIDE_KEY)) : null; } catch (e) { return null; } }
  function sideStore() { var s = ss(); if (s && S.sideTop != null) try { s.setItem(SIDE_KEY, String(S.sideTop)); } catch (e) { /* ignore */ } }
  function sideEl() { var d = root.document; return d && typeof d.getElementById === 'function' ? d.getElementById('ft-side') : null; }
  function sideOpen(sd) { try { return !!(sd && root.getComputedStyle && root.getComputedStyle(sd).position === 'sticky'); } catch (e) { return false; } }
  function sideBox(sd, el) { return el.getBoundingClientRect().top - sd.getBoundingClientRect().top - (sd.clientTop || 0) + sd.scrollTop; }
  function sideShow(sd, el) { if (el) sd.scrollTop = sideFit(sd.scrollTop, sd.clientHeight, sideBox(sd, el), el.getBoundingClientRect().height); }
  // espace ajouté sous les groupes (style en ligne) : après un repli tout en bas, la barre ne peut plus descendre aussi bas ; il disparaît en remontant
  function sidePad(sd, pad) { S.sidePad = Math.max(0, Math.round(pad)); sd.style.paddingBottom = S.sidePad ? 'calc(var(--sp-5) + ' + S.sidePad + 'px)' : ''; }
  function sideNeed(sd, top) { return Math.max(0, top + sd.clientHeight - (sd.scrollHeight - (S.sidePad || 0))); }
  var sideWired = false, sideRaf = 0;
  function sideWire() {
    if (sideWired || !root.document) return; sideWired = true;
    on(root.document, 'scroll', function (e) {   // scroll ne remonte pas : écouté en capture
      var sd = e.target; if (!sd || sd.id !== 'ft-side' || !sideOpen(sd)) return;
      S.sideTop = sd.scrollTop; if (S.sidePad && sideNeed(sd, sd.scrollTop) < S.sidePad) sidePad(sd, sideNeed(sd, sd.scrollTop));
      if (!sideRaf) sideRaf = (root.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(function () { sideRaf = 0; sideStore(); });   // une écriture par image
    }, true);
    on(root, 'pagehide', sideStore);   // dernière position relevée (scroll, sideMark) : la barre d'une page qui se ferme peut déjà lire 0
  }
  // avant de remplacer le HTML (decorate, accueil) : relève la position de la barre encore affichée
  function sideMark() { var sd = sideEl(); if (sd && sideOpen(sd)) S.sideTop = sd.scrollTop; }
  // après chaque dessin, dans la même tâche (pas de clignotement) : position rétablie, puis l'onglet affiché montré s'il est caché (une fois par onglet)
  function sideKeep(doc) {
    var sd = doc.getElementById('ft-side'); if (!sd || !sideOpen(sd)) return; sideWire();
    var top = S.sideTop != null ? S.sideTop : (sideLoad() || 0);
    if (S.sidePad) sidePad(sd, sideNeed(sd, top));
    if (sd.scrollTop !== top) sd.scrollTop = top;
    var cur = sd.querySelector('.ft-side-t[aria-current=page]') || sd.querySelector('.ft-side-g.on'), key = S.page ? S.page.group + '.' + (S.soon || S.tab) : 'index';
    if (cur && S.sideKey !== key) { S.sideKey = key; sideShow(sd, cur); }
    var a = doc.activeElement; if (a && a !== sd && sd.contains(a) && a.matches && a.matches(':focus-visible')) sideShow(sd, a);   // focus clavier dans la barre : toujours visible
    S.sideTop = sd.scrollTop; sideStore();
  }
  // groupe replié ou déplié : le bouton cliqué reste à la même place à l'écran (au besoin, espace ajouté en bas : sidePad)
  function sideAnchor(sd, el, y0) {
    var want = sd.scrollTop + el.getBoundingClientRect().top - y0;
    sidePad(sd, sideNeed(sd, want)); sd.scrollTop = Math.max(0, want); S.sideTop = sd.scrollTop;
  }
  // ---- évènements : onglets (clic, clavier), « Aller à », retour arrière, sortie de l'application ----
  // menu replié (1500 px et moins) : l'état survit aux dessins (le rendu remplace innerHTML) ; le focus va à l'onglet affiché, puis revient au bouton
  function menuApply(focus) {
    var doc = root.document; if (!doc || typeof doc.querySelector !== 'function') return;
    var b = doc.querySelector('.ft-menu'), sd = doc.getElementById('ft-side'), sc = doc.querySelector('.ft-side-scrim'), v = !!S.menu; if (!b || !sd) return;
    b.setAttribute('aria-expanded', String(v)); sd.classList.toggle('open', v); if (sc) sc.hidden = !v; doc.documentElement.classList.toggle('ft-side-lock', v);
    var ct = doc.querySelector('.ft-content'); if (ct) { if (v) ct.setAttribute('inert', ''); else ct.removeAttribute('inert'); }   // menu ouvert : le contenu derrière le voile n'est plus joignable (revue 4g)
    if (focus) { if (v) { var cur = sd.querySelector('[aria-current=page]') || sd.querySelector('a'); if (cur) { cur.focus(); if (cur.scrollIntoView) cur.scrollIntoView({ block: 'center' }); } } else if (focus !== 'keep') b.focus(); }
  }
  function menu(v) { S.menu = !!v; menuApply(true); }
  // groupe replié ou déplié (bouton du titre) : attributs changés sur place, sans redessiner (le focus reste sur le bouton) ; état enregistré dans ft_nav_fold_v1
  function toggleFold(b) {
    var doc = root.document, g = b.getAttribute('data-g'), closed = b.getAttribute('aria-expanded') === 'true', ul = doc.getElementById(b.getAttribute('aria-controls')), F = foldState(lsGet);
    var sd = sideEl(), y0 = sideOpen(sd) ? b.getBoundingClientRect().top : null;
    b.setAttribute('aria-expanded', String(!closed)); if (ul) ul.hidden = closed;
    if (y0 != null) sideAnchor(sd, b, y0);
    var gn = b.querySelector('.gnm'); if (S.L) b.setAttribute('title', foldTitle(S.L, closed, gn ? gn.textContent : g));
    if (closed) F[g] = true; else delete F[g]; lsSet(FOLD_KEY, JSON.stringify(F));
  }
  // panneaux de l'en-tête (saison, saisies en attente, connexion ; revue 4g) : non modaux, un seul ouvert ; l'état survit aux dessins (S.pop)
  function pop(id, keep) {
    S.pop = id || null; var doc = root.document; if (!doc || typeof doc.querySelectorAll !== 'function') return;
    [].forEach.call(doc.querySelectorAll('[data-pop]'), function (b) { var on = b.getAttribute('data-pop') === S.pop; b.setAttribute('aria-expanded', String(on)); var p = doc.getElementById(b.getAttribute('aria-controls')); if (p) p.hidden = !on; });
    if (S.pop && !keep) { var p = doc.getElementById('ft-pop-' + S.pop), f = p && p.querySelector('input,a[href],button'); if (f && S.pop === 'conn') f.focus(); }
  }
  // « Commencer la saison S+1 » : confirmation, puis live_mount.js (advanceSeason) écrit la nouvelle saison et relit la base
  function advance(y) {
    var L = S.L, h = S.hosts[S.pane] || S.hosts.main, ok = root.confirm ? root.confirm(fill(lbl(L, 'nav.season_confirm'), [sl(y)])) : true; if (!ok) return;
    var run = h && h.advanceSeason ? h.advanceSeason() : Promise.resolve(false);
    Promise.resolve(run).then(function (done) { S.seasonMsg = { ok: !!done, text: done ? fill(lbl(L, 'nav.season_done'), [sl(y)]) : lbl(L, 'nav.season_fail') }; S.pop = 'season'; if (h && h.draw) h.draw(); else pop('season', true); });
  }
  // bouton Menu, voile, Échap, titres de groupes repliables, panneaux de l'en-tête et Trouver un joueur : sur toutes les pages, accueil compris
  // (index_ui.js l'appelle aussi, avec ses libellés)
  var menuWired = false;
  function wireMenu(L) {
    if (L) S.L = L;
    if (menuWired || !root.document) return; menuWired = true; var doc = root.document;
    on(doc, 'click', function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t) return;
      var fb = t.closest('button.ft-side-gb'); if (fb) { e.preventDefault(); toggleFold(fb); return; }
      if (t.closest('.ft-menu')) { e.preventDefault(); menu(doc.querySelector('.ft-menu').getAttribute('aria-expanded') !== 'true'); return; }
      if (t.closest('[data-menu-close]')) { e.preventDefault(); menu(false); return; }
      if (t.closest('.ft-side-scrim')) menu(false);
      var sk = t.closest('a[data-skip]'); if (sk) {   // le fragment de l'URL reste l'onglet
        e.preventDefault(); var m = doc.getElementById('ft-main');
        var cell = sk.getAttribute('data-skip') === 'grid' && m ? [].filter.call(m.querySelectorAll('.cell[data-r]'), function (x) { return !x.disabled && x.offsetParent !== null; })[0] : null;
        if (cell) { cell.focus(); if (cell.select) cell.select(); return; }
        if (m) { m.focus(); if (m.scrollIntoView) m.scrollIntoView({ block: 'start' }); } return;
      }
      var pb = t.closest('[data-pop]'); if (pb) { e.preventDefault(); pop(S.pop === pb.getAttribute('data-pop') ? null : pb.getAttribute('data-pop')); return; }
      var fo = t.closest('.ft-opt[data-pid]'); if (fo) { e.preventDefault(); findOpen([+fo.getAttribute('data-pid'), '', fo.getAttribute('data-grp')]); return; }
      if (!t.closest('.ft-find')) findClose(doc.getElementById('ft-find'));
      var sa = t.closest('[data-season-advance]'); if (sa) { e.preventDefault(); advance(+sa.getAttribute('data-season-advance')); return; }
      var sbk = t.closest('[data-season-back]'); if (sbk) { e.preventDefault(); var h = S.hosts[S.pane], ap = h && h.app(); if (ap && ap.setSeason) { ap.setSeason(+sbk.getAttribute('data-season-back')); h.draw('#ft-h1'); } return; }
      if (S.pop && !t.closest('.ft-panel') && !t.closest('.ft-find')) pop(null, true);   // clic ailleurs : le panneau se ferme
    });
    on(doc, 'input', function (e) { if (e.target && e.target.id === 'ft-find') findDraw(e.target); });
    on(doc, 'focusin', function (e) { if (e.target && e.target.id === 'ft-find' && e.target.value) findDraw(e.target); });
    on(doc, 'keydown', function (e) {
      var tg = e.target || {}, typing = tg.matches && tg.matches('input,select,textarea,[contenteditable=true],[contenteditable=""]');
      // « / » : va au champ Trouver un joueur, sauf pendant une saisie
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { var f = doc.getElementById('ft-find'); if (f) { e.preventDefault(); f.focus(); f.select(); } return; }
      if (tg.id !== 'ft-find') return;
      var bx = doc.getElementById('ft-find-list');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (bx.hidden) findDraw(tg); if (SUG.length) findAct(tg, (ACT + (e.key === 'ArrowDown' ? 1 : SUG.length - 1)) % SUG.length); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (ACT >= 0 && SUG[ACT]) findOpen(SUG[ACT]); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!bx.hidden) findClose(tg); else if (tg.value) { tg.value = ''; S.findQ = ''; } else tg.blur(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
    }, true);
    on(doc, 'keydown', function (e) {
      if (e.key === 'Escape' && S.pop) { e.preventDefault(); var id = S.pop; pop(null, true); var b = doc.querySelector('[data-pop="' + id + '"]'); if (b) b.focus(); return; }
      if (e.key === 'Escape' && doc.querySelector('.ft-menu[aria-expanded=true]')) { e.preventDefault(); menu(false); return; }
      // menu ouvert (1500 px et moins) : Tab reste dans la barre (le contenu est inerte)
      if (e.key === 'Tab' && S.menu) {
        var sd = doc.getElementById('ft-side'); if (!sd) return;
        var f = [].slice.call(sd.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"]')).filter(function (x) { return !x.closest('[hidden]') && x.offsetParent !== null; });
        if (!f.length) return; var i = f.indexOf(doc.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      }
    });
  }
  var wired = false;
  function wire() {
    if (wired || !root.document) return; wired = true; var doc = root.document; wireMenu();
    on(doc, 'click', function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t) return;
      var b = t.closest('[data-navtab]');
      if (b) {
        var x = NAV.tab(S.page.group, b.getAttribute('data-navtab')), own = x && !x.soon && b.tagName === 'BUTTON' && b.hasAttribute('data-' + attr());   // un lien de la barre verticale : la coquille change l'onglet elle-même
        if (!x) return; if (!own) { e.preventDefault(); e.stopPropagation(); }
        var inRow = !!b.closest('.ft-tabs'), wasMenu = S.menu; S.menu = false; go(x.id, true, own);
        // après le dessin (revue 4g) : depuis la rangée d'onglets, le focus reste sur l'onglet ; sinon il va au titre de la page (Tab mène au contenu)
        S.focusAfter = inRow ? '.ft-tabs [data-navtab="' + x.id + '"]' : '#ft-h1'; if (wasMenu) menuApply('keep');
        setTimeout(afterDraw, 0);
        return;
      }
      var gt = t.closest('[data-go-tab]'); if (gt) { e.preventDefault(); e.stopPropagation(); go(gt.getAttribute('data-go-tab'), true, false); return; }
      var a = t.closest('a[href]'); if (a && a.target !== '_blank') { try { var u = new URL(a.getAttribute('href'), root.location.href); if (u.origin === root.location.origin || (u.protocol === 'file:' && root.location.protocol === 'file:')) { S.leaving = true; setTimeout(function () { S.leaving = false; }, 2000); } } catch (x2) { /* ignore */ } }
    }, true);
    // barre verticale : Entrée ou Espace sur un onglet « À venir » du groupe courant
    on(doc, 'keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var sp = e.target && e.target.closest ? e.target.closest('span.ft-side-t[data-navtab]') : null; if (!sp) return;
      e.preventDefault(); sp.click();
    });
    // autre onglet : on y va ; même onglet, autre sous-vue (#standings ↔ #standings/history) : on redessine
    on(root, 'hashchange', function () { var h = hashTab(); if (h && h !== S.tab && NAV.tab(S.page.group, h)) { S.focusAfter = '#ft-h1'; go(h, false, false); setTimeout(afterDraw, 0); } else if (h && h === S.tab) redraw(); });
    // rangée d'onglets : ← → Début Fin déplacent le focus (un seul arrêt de tabulation) ; Entrée ou Espace sur un onglet « À venir »
    on(doc, 'keydown', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('.ft-tabs .ft-tab') : null; if (!a) return;
      var l = [].slice.call(doc.querySelectorAll('.ft-tabs .ft-tab')), i = l.indexOf(a), j = -1;
      if (e.key === 'ArrowRight') j = (i + 1) % l.length; else if (e.key === 'ArrowLeft') j = (i - 1 + l.length) % l.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = l.length - 1;
      else if ((e.key === 'Enter' || e.key === ' ') && a.tagName === 'SPAN') { e.preventDefault(); a.click(); return; }
      if (j < 0) return; e.preventDefault(); l.forEach(function (x, k) { x.setAttribute('tabindex', k === j ? '0' : '-1'); }); l[j].focus();
    });
    // saisies non envoyées : avertissement en quittant l'application (pas en passant d'un groupe à l'autre : elles restent dans ce navigateur)
    on(root, 'beforeunload', function (e) { if (S.leaving || !(pendNow().total > 0)) return; e.preventDefault(); e.returnValue = ''; return ''; });
    // le compteur suit les saisies faites dans une autre fenêtre
    on(root, 'storage', function (e) { if (e.key && /^ft_(entries|events|pre|results|honors|draft)_v1/.test(e.key)) redraw(); });
  }

  var api = { barExtra: barExtra, afterDraft: afterDraft, started: started, hashFull: hashFull, END_STEPS: END_STEPS, birthBdg: birthBdg, setPlayers: setPlayers, cardHref: cardHref, seasonPop: seasonPop, findBox: findBox, warnSeason: warnSeason, seasonNow: seasonNow, afterDraw: afterDraw, sideFit: sideFit, sideRead: sideRead, sideMark: sideMark, SIDE_KEY: SIDE_KEY, pop: pop, tabRow: tabRow, skipLink: skipLink, skipGrid: skipGrid, panel: panel, popAttrs: popAttrs, search: search, init: init, mount: mount, mountPane: mountPane, addHost: addHost, applyTo: applyTo, decorate: decorate, go: go, state: function () { return S; }, page: P,
              side: side, secGroups: secGroups, isRo: isRo, roMark: roMark, foldState: foldState, pageTitle: pageTitle, wireMenu: wireMenu, menuButton: menuButton, menuApply: menuApply, TAB_IC: TAB_IC, icon: icon, CHEV: CHEV, soonMain: soonMain, pendBadge: pendBadge, footer: footer, IC: IC,
              pageHeader: pageHeader, seg: seg, sel: sel, segKey: segKey, pidParam: pidParam, readChoices: readChoices, saveChoices: saveChoices, keepChoices: keepChoices };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTSHELL = api;
  if (typeof window !== 'undefined' && root.FT_PAGE && root.document) init(root.FT_PAGE);
})(typeof window !== 'undefined' ? window : this);

;/* Effets visuels communs (maquette docs/maquettes/effets_visuels.html, approuvée par Gabriel le 2026-12-13) : global FTFX.
   1. halo qui suit la souris (thème sombre, souris seulement, fond de la page seulement : div.ft-spot sous les panneaux) ;
   2. apparition des blocs de consultation au défilement, une fois par bloc, au premier dessin d'un onglet (appelée par FTSHELL.afterDraw) ;
   3. rangée d'onglets collée : ombre quand le titre est passé sous l'en-tête (html.ft-stuck), hauteur publiée dans --ft-tabs-h ;
   4. (CSS seulement : survol et état pressé des boutons ; --base1-hv posé par theme() de connect/live_mount.js avec hoverOn) ;
   5. bouton « Retour en haut » : flottant en bas à droite hors saisie ; dans la barre d'état (.gbar, FTSHELL.barExtra → barButton) en saisie ;
   6. verre en thème sombre (maquette docs/maquettes/verre_sombre.html, approuvée par Gabriel le 2026-12-15) : sur les onglets FTFX.GLASS, classe
      html.ft-glass (posée par FTFX.glass, appelée par fx() de connect/ft_shell.js) ; halo × SPOT.glass (--spot5, --spot5-mid) ; FTFX.glassLit.
   CSS : common/style.css, bloc « Effets visuels ». Partie pure (couleurs) testable sous Node (connect/test_ft_fx.js) ; partie DOM sans effet hors navigateur.
   Aucun texte en dur : le nom du bouton est t('nav.to_top'). */
(function (root) {
  'use strict';

  /* ---------- Couleurs (pur) ---------- */
  var HEX = /^#[0-9a-f]{6}$/i;
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); }
  function hex(c) { return '#' + c.map(function (x) { var v = Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16); return v.length < 2 ? '0' + v : v; }).join('').toUpperCase(); }
  function lin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function delin(c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }
  // luminance relative et contraste WCAG 2.x (même calcul que onColor de connect/live_mount.js)
  function lum(c) { var l = c.map(lin); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; }
  function contrast(a, b) { var x = lum(typeof a === 'string' ? rgb(a) : a), y = lum(typeof b === 'string' ? rgb(b) : b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function cbrt(x) { return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3); }
  function toOklch(c) {
    var r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    var l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return [L, Math.sqrt(A * A + B * B), Math.atan2(B, A)];
  }
  function fromOklch(L, C, H) {
    var A = C * Math.cos(H), B = C * Math.sin(H);
    var l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]
      .map(function (x) { return delin(Math.max(0, Math.min(1, x))); });
  }
  function mix(a, b, p) { return a.map(function (x, i) { return p * x + (1 - p) * b[i]; }); }   // p de a, dans l'espace sRGB (comme color-mix in srgb)

  /* 1. Couleur du halo (règle R1, Gabriel, 2026-12-13) : entre --base1 et --base2, la plus contrastée avec --bg (thème sombre), parmi les couleurs
     chromatiques (chroma oklch ≥ 0,04) quand il y en a une (sinon le blanc ou le gris de TOR, TBL, DET, DAL l'emporterait) ; 'R0' = sans ce filtre.
     Puis encre d'équipe du thème sombre (même formule que --ink1 : clarté oklch ≥ 0,75, chroma ≤ 0,12) ; opacité calculée pour un contraste de 1,07:1
     au centre contre --bg (un panneau fait 1,10:1 : le halo reste plus discret qu'une surface), bornée entre minA et maxA. */
  var SPOT = { target: 1.07, minA: 0.03, maxA: 0.09, inkL: 0.75, inkC: 0.12, chroma: 0.04, glass: 5, glassA: 0.6 };
  // glass : multiplicateur de l'opacité du halo sur les onglets en verre (FTFX.GLASS) : 5 = plafond AA (au centre du halo, le fond de page
  // garde 4,5:1 sous --muted pour les 32 équipes : 4,65:1 au pire, NYI ; ×6 tomberait à 4,09:1) ;
  // glassA : opacité du panneau en verre (= --glass-a de common/style.css, 60 %)
  function spotPick(c1, c2, bg, rule) {
    var cs = [c1, c2].filter(function (c) { return HEX.test(c || ''); }), B = rgb(HEX.test(bg || '') ? bg : '#0e1116');
    if (!cs.length) return null;
    var info = cs.map(function (c, i) { var o = toOklch(rgb(c)); return { i: i, src: c.toUpperCase(), cr: contrast(c, B), C: o[1], L: o[0], H: o[2] }; });
    var pool = info;
    if (rule !== 'R0') { var chrom = info.filter(function (x) { return x.C >= SPOT.chroma; }); if (chrom.length) pool = chrom; }
    var best = pool.reduce(function (a, b) { return b.cr > a.cr ? b : a; });
    var ink = fromOklch(Math.max(best.L, SPOT.inkL), Math.min(best.C, SPOT.inkC), best.H);
    var lo = 0, hi = 1, k;
    for (k = 0; k < 30; k++) { var m = (lo + hi) / 2; if (contrast(mix(ink, B, m), B) < SPOT.target) lo = m; else hi = m; }
    var a = Math.max(SPOT.minA, Math.min(SPOT.maxA, hi));
    return { which: best.i === 0 ? 'base1' : 'base2', src: best.src, cr: best.cr, color: hex(ink), crInk: contrast(ink, B), a: a, crCenter: contrast(mix(ink, B, a), B) };
  }

  /* 4. Survol du bouton principal (--base1-hv) : 18 % vers la couleur du texte tant que le texte garde 4,5:1, sinon 18 % à l'opposé
     (vers le noir si le texte est plus clair que le fond, vers le blanc sinon). Remplace le mélange à 86 % vers le texte (sous 4,5:1 pour MIN, OTT, ANA). */
  function hoverOn(base, text) {
    if (!HEX.test(base || '') || !HEX.test(text || '')) return null;
    var b = rgb(base), t = rgb(text), toward = mix(t, b, 0.18);
    if (contrast(toward, t) >= 4.5) return { color: hex(toward), dir: 'toward', cr: contrast(toward, t) };
    var away = mix(lum(t) > lum(b) ? [0, 0, 0] : [1, 1, 1], b, 0.18);
    return { color: hex(away), dir: 'away', cr: contrast(away, t) };
  }

  /* ---------- DOM ---------- */
  function mq(win, q) { return win.matchMedia ? win.matchMedia(q) : { matches: false }; }
  function listen(m, fn) { if (m.addEventListener) m.addEventListener('change', fn); else if (m.addListener) m.addListener(fn); }
  function reduced(win) { return mq(win, '(prefers-reduced-motion: reduce)').matches; }
  function isDark(doc, win) { var t = doc.documentElement.getAttribute('data-theme'); return t === 'dark' || (t !== 'light' && mq(win, '(prefers-color-scheme: dark)').matches); }
  function cssVar(doc, win, k) { return (win.getComputedStyle(doc.documentElement).getPropertyValue(k) || '').trim(); }

  /* 1. Halo. Élément vide dédié (div.ft-spot, premier enfant de body, hors de #app : jamais recréé par les dessins), fixe, z-index -1.
     Les variables --mx/--my sont posées sur lui seul (sur :root, chaque case des grands tableaux recalculerait son style à chaque image) ;
     transform composité, une fois par image (requestAnimationFrame). Couleur relue par refresh() (theme() de live_mount.js) et au changement de thème. */
  var SP = null;
  function spotlight(doc, win, opt) {
    if (SP || !doc || !doc.body || !win.requestAnimationFrame) return SP;
    opt = opt || {};
    var el = doc.createElement('div'), x = 0, y = 0, raf = 0, on = false, shown = false;
    el.className = 'ft-spot'; el.setAttribute('aria-hidden', 'true'); doc.body.insertBefore(el, doc.body.firstChild);
    var mDark = mq(win, '(prefers-color-scheme: dark)'), mCoarse = mq(win, '(pointer: coarse)'), mRed = mq(win, '(prefers-reduced-motion: reduce)');
    function paint() { raf = 0; el.style.setProperty('--mx', x + 'px'); el.style.setProperty('--my', y + 'px'); if (!shown) { shown = true; el.classList.add('on'); } }
    function move(e) { if (e.pointerType && e.pointerType !== 'mouse') return; x = e.clientX; y = e.clientY; if (!raf) raf = win.requestAnimationFrame(paint); }
    function hide() { shown = false; el.classList.remove('on'); }
    function out(e) { if (!e.relatedTarget) hide(); }
    function color() {
      var p = spotPick(cssVar(doc, win, '--base1'), cssVar(doc, win, '--base2'), cssVar(doc, win, '--bg'), opt.rule || 'R1');
      if (!p) { ['--spot', '--spot-mid', '--spot5', '--spot5-mid'].forEach(function (k) { el.style.removeProperty(k); }); return; }
      var r = rgb(p.color).map(function (v) { return Math.round(v * 255); }).join(',');
      el.style.setProperty('--spot', 'rgba(' + r + ',' + p.a.toFixed(3) + ')');
      el.style.setProperty('--spot-mid', 'rgba(' + r + ',' + (p.a * 0.45).toFixed(3) + ')');
      // 6. halo des onglets en verre (html.ft-glass) : même couleur, opacité × SPOT.glass (≈ 22 à 26 % au centre, 32 équipes)
      var a5 = Math.min(1, p.a * SPOT.glass);
      el.style.setProperty('--spot5', 'rgba(' + r + ',' + a5.toFixed(3) + ')');
      el.style.setProperty('--spot5-mid', 'rgba(' + r + ',' + (a5 * 0.45).toFixed(3) + ')');
      el.setAttribute('data-src', p.which);
    }
    function sync() {
      var want = isDark(doc, win) && !mCoarse.matches && !mRed.matches;
      if (GL.doc === doc) glassSync();   // 6. verre : suit le thème
      if (want) color();
      if (want === on) return; on = want;
      doc.documentElement.classList.toggle('ft-spot-ok', on);
      if (on) { doc.addEventListener('pointermove', move, { passive: true }); doc.addEventListener('pointerout', out); win.addEventListener('blur', hide); }
      else { doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerout', out); win.removeEventListener('blur', hide); hide(); }
    }
    [mDark, mCoarse, mRed].forEach(function (m) { listen(m, sync); });
    if (win.MutationObserver) new win.MutationObserver(sync).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    sync();
    SP = { el: el, refresh: function () { if (on) color(); }, at: function (px, py) { x = px; y = py; paint(); } };
    return SP;
  }
  function refresh() { if (SP) SP.refresh(); }

  /* 2. Apparition au défilement. Ce qui est à l'écran (ou au-dessus) n'est pas touché : aucun clignotement. Sans IntersectionObserver ou avec
     la réduction des animations : rien (le contenu est visible par défaut, seule cette fonction pose la classe cachée). Bloc qui contient une case
     de saisie : exclu. Classes retirées à la fin de la transition (aucun transform laissé). Rend le nombre de blocs reconnus (-1 : rien fait). */
  var REVEAL = '.card, .rc-board, .rc-tcard, .ae-sec, .ae-grp, .ah-card, .ft-now, .ft-col, .ft-plan';
  function reveal(scope, win, sel) {
    if (!scope || !win.IntersectionObserver || reduced(win)) return -1;
    var vh = win.innerHeight, all = scope.querySelectorAll(sel || REVEAL);
    function done(el) { el.classList.remove('ft-rv', 'ft-rv-in'); }
    var io = new win.IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; var el = e.target; io.unobserve(el);
        el.classList.add('ft-rv-in');
        var tm = win.setTimeout(function () { done(el); }, 260);
        el.addEventListener('transitionend', function f(ev) { if (ev.target !== el) return; el.removeEventListener('transitionend', f); win.clearTimeout(tm); done(el); });
      });
    }, { rootMargin: '0px 0px -24px 0px' });
    [].forEach.call(all, function (el) {
      if (el.parentElement && el.parentElement.closest(sel || REVEAL)) return;            // un seul niveau : pas de bloc dans un bloc
      if (el.querySelector('input, select, textarea')) return;                            // jamais un bloc qui contient des cases
      var r = el.getBoundingClientRect(); if (!r.height || r.top < vh) return;           // à l'écran, au-dessus ou masqué : intouché
      el.classList.add('ft-rv'); io.observe(el);
    });
    return all.length;
  }

  /* 3. Rangée d'onglets collée. Sentinelle = le titre (.ft-ptitle, juste avant la rangée) : passé sous l'en-tête → html.ft-stuck (ombre).
     Aucun écouteur de défilement. À rappeler après chaque dessin (la coquille remplace le titre et la rangée par innerHTML). */
  var ST = { io: null, ro: null, top: -1, title: null };
  function stickyTabs(doc, win) {
    if (!doc || !win.IntersectionObserver) return;
    var de = doc.documentElement, tabs = doc.querySelector('.ft-tabs'), title = doc.querySelector('.ft-ptitle');
    var t = Math.round(parseFloat(cssVar(doc, win, '--ft-top-h')) || 0), h = tabs ? tabs.offsetHeight : 0;
    de.style.setProperty('--ft-tabs-h', h + 'px');
    if (!tabs || !title) { if (ST.io) ST.io.disconnect(); ST.io = null; ST.title = null; de.classList.remove('ft-stuck'); return; }
    if (ST.io && ST.title === title && ST.top === t) return;
    if (ST.io) ST.io.disconnect(); ST.top = t; ST.title = title;
    ST.io = new win.IntersectionObserver(function (es) {
      var e = es[es.length - 1], tb = doc.querySelector('.ft-tabs');
      de.classList.toggle('ft-stuck', !e.isIntersecting && e.boundingClientRect.top < ST.top + 1 && !!tb && tb.offsetHeight > 0);
    }, { rootMargin: '-' + (t + 1) + 'px 0px 0px 0px', threshold: 0 });
    ST.io.observe(title);
    if (win.ResizeObserver) { if (ST.ro) ST.ro.disconnect(); ST.ro = new win.ResizeObserver(function () { var tb = doc.querySelector('.ft-tabs'); de.style.setProperty('--ft-tabs-h', (tb ? tb.offsetHeight : 0) + 'px'); }); ST.ro.observe(tabs); }
  }

  /* 5. Retour en haut. Zone : #scrollmain s'il défile de plus de 2 hauteurs (grilles de Statistiques), sinon la page si elle défile de plus de 2 hauteurs.
     Le bouton paraît après 1 hauteur défilée de la zone. Un seul écouteur de défilement, en capture, passif, une lecture par image (il survit au
     remplacement de #scrollmain). Clic (délégué : le bouton de la barre d'état est recréé à chaque mise à jour de la barre) : focus sur #ft-h1,
     défilement doux (instantané avec la réduction des animations). Bouton flottant (consultation) créé une fois, hors de #app ; en saisie, celui de la
     barre (barButton, par FTSHELL.barExtra) le remplace (CSS : html:has(.gbar) .ft-totop:not(.in-bar) masqué). */
  var TT = { t: null, on: false, raf: 0, el: null, doc: null, win: null };
  var ICON = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 13V3.5M3.5 8 8 3.5 12.5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function ttLabel() { var s = TT.t ? TT.t('nav.to_top') : 'nav.to_top'; return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function barButton() { return TT.doc ? '<button type="button" class="btn ft-totop in-bar" data-totop aria-label="' + ttLabel() + '" title="' + ttLabel() + '">' + ICON + '</button>' : ''; }
  function zone() {
    var doc = TT.doc, win = TT.win, de = doc.documentElement, sm = doc.getElementById('scrollmain');
    if (sm && sm.scrollHeight - sm.clientHeight > 2 * sm.clientHeight) return { el: sm, y: sm.scrollTop, h: sm.clientHeight };
    var h = win.innerHeight; if (de.scrollHeight - h > 2 * h) return { el: null, y: win.scrollY || de.scrollTop, h: h };
    return null;
  }
  function ttCheck(force) {
    TT.raf = 0; if (!TT.doc) return; var z = zone(), on = !!(z && z.y > z.h);
    if (on === TT.on && force !== true) return; TT.on = on;
    TT.doc.documentElement.classList.toggle('ft-top-on', on);   // état sur <html> : la barre d'état peut recréer son bouton (refreshBar compare son HTML) sans le perdre ni détruire le bouton qui a le focus
  }
  function toTop(doc, win, t) {
    if (t) TT.t = t;
    if (!doc || !doc.body || !win.requestAnimationFrame) return;
    if (!TT.el) {
      TT.doc = doc; TT.win = win;
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'btn ft-totop'; b.setAttribute('data-totop', ''); b.innerHTML = ICON; doc.body.appendChild(b); TT.el = b;
      doc.addEventListener('scroll', function () { if (!TT.raf) TT.raf = win.requestAnimationFrame(ttCheck); }, { capture: true, passive: true });
      win.addEventListener('resize', function () { if (!TT.raf) TT.raf = win.requestAnimationFrame(ttCheck); });
      doc.addEventListener('click', function (e) {
        var bt = e.target && e.target.closest ? e.target.closest('[data-totop]') : null; if (!bt) return;
        var how = reduced(win) ? 'auto' : 'smooth', z = zone(), h1 = doc.getElementById('ft-h1');
        if (h1) { try { h1.focus({ preventScroll: true }); } catch (x) { h1.focus(); } }
        if (z && z.el) z.el.scrollTo({ top: 0, behavior: how });
        win.scrollTo({ top: 0, behavior: how });
      });
    }
    TT.el.setAttribute('aria-label', ttLabel().replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); TT.el.title = TT.el.getAttribute('aria-label');
    ttCheck(true);      // remet l'état sur les boutons recréés (barre d'état)
  }

  /* 6. Verre (maquette docs/maquettes/verre_sombre.html, approuvée par Gabriel le 2026-12-15) : onglets dont les cadres deviennent translucides en thème
     sombre (CSS : common/style.css, bloc « Effets visuels », 6) et dont le halo est × SPOT.glass. Clé = groupe.onglet (connect/ft_nav.js). Calendrier :
     vue Calendrier seulement (.cal présent) ; Temple de la renommée (league_records.hof) exclu. Appelée par fx() de connect/ft_shell.js à chaque dessin
     (le changement de vue Liste / Calendrier redessine), réévaluée par FTFX.spotlight au changement de thème. html.ft-glass : onglet du périmètre ET
     thème sombre (win donné) ; au doigt, avec la réduction des animations et à l'impression, les règles CSS (sous html.ft-spot-ok et @media screen)
     ne s'appliquent pas. */
  var GLASS = ['cards.player', 'cards.goalie', 'cards.team', 'analysis.evolution', 'analysis.makeup', 'draft.board', 'preseason.schedule',
    'team_records.skaters', 'team_records.goalies', 'team_records.team', 'league_records.players', 'league_records.teams'];
  var GL = { doc: null, win: null, key: null };
  function glassSync() {
    var doc = GL.doc, key = GL.key; if (!doc || !doc.documentElement) return false;
    var on = GLASS.indexOf(key) >= 0 && (key !== 'preseason.schedule' || !!(doc.querySelector && doc.querySelector('.cal'))) && (!GL.win || isDark(doc, GL.win));
    doc.documentElement.classList.toggle('ft-glass', on);
    return on;
  }
  function glass(doc, key, win) { if (!doc || !doc.documentElement) return false; GL.doc = doc; GL.win = win || null; GL.key = key; return glassSync(); }
  // couleur (pur) du verre éclairé au centre du halo ×5 : --panel à SPOT.glassA sur (encre du halo à a × SPOT.glass sur --bg) ; null sans couleur valide.
  // Sert aux couleurs posées sur le verre qui doivent garder leur contraste même sous le halo (chartInks de cards/cards_ui.js : 3:1).
  function glassLit(c1, c2, bg, panel) {
    var p = spotPick(c1, c2, bg); if (!p || !HEX.test(panel || '')) return null;
    var B = rgb(HEX.test(bg || '') ? bg : '#0e1116'), a5 = Math.min(1, p.a * SPOT.glass);
    return hex(mix(rgb(panel), mix(rgb(p.color), B, a5), SPOT.glassA));
  }

  var api = { SPOT: SPOT, GLASS: GLASS, glass: glass, glassLit: glassLit, REVEAL: REVEAL, contrast: contrast, toOklch: function (h) { return toOklch(rgb(h)); }, spotPick: spotPick, hoverOn: hoverOn,
    spotlight: spotlight, refresh: refresh, reveal: reveal, stickyTabs: stickyTabs, toTop: toTop, barButton: barButton };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FTFX = api;
})(typeof window !== 'undefined' ? window : globalThis);

;/* Généré par assets/make_era_logos.py (liste officielle de la LNH, records.nhl.com/site/api/logo) : ne pas modifier à la main.
   Index des logos d'époque lu par connect/ft_logo.js (seule définition du logo d'équipe) ; images servies par assets.nhle.com.
   eras[CODE] = [[1re saison, dernière saison (années de début), fichier sans CODE_ ni _light.svg ('' = logo actuel), variante _dark]] ;
   names[nom anglais replié] = codes ; gone = codes d'une franchise disparue. */
(function (root) {
  var D = {"src":"records.nhl.com/site/api/logo","eras":{"AFM":[[1972,1979,"19721973-19791980",1]],"ANA":[[1993,1995,"19931994-19951996",1],[1996,2005,"19961997-20052006",1],[2006,2012,"20062007-20122013",1],[2013,2023,"20132014-20232024",1],[2024,2026,"",1]],"ARI":[[2014,2020,"20142015-20202021",1],[2020,2023,"20202021-20232024",1],[2021,2023,"20212022-20232024",1],[2021,2023,"",1]],"ATL":[[1999,2010,"19992000-20102011",1]],"BOS":[[1924,1925,"19241925-19251926",1],[1926,1931,"19261927-19311932",1],[1932,1933,"19321933-19331934",1],[1934,1939,"19341935-19391940",0],[1940,1947,"19401941-19471948",0],[1948,1948,"19481949",0],[1949,1994,"19491950-19941995",0],[1995,2006,"19951996-20062007",1],[2007,2007,"20072008",1],[2008,2022,"20082009-20222023",1],[2009,2022,"20092010-20222023",1],[2023,2023,"20232024",1],[2024,2024,"20242025-20242025",1],[2025,2026,"",1]],"BRK":[[1941,1941,"19411942",1]],"BUF":[[1970,1995,"19701971-19951996",1],[1996,1998,"19961997-19981999",1],[1999,2005,"19992000-20052006",1],[2006,2009,"20062007-20092010",1],[2010,2019,"20102011-20192020",1],[2020,2026,"",1]],"CAR":[[1997,1998,"19971998-19981999",1],[1999,2012,"19992000-20122013",1],[2013,2026,"",1]],"CBJ":[[2000,2006,"20002001-20062007",1],[2007,2026,"",1]],"CGS":[[1970,1973,"19701971-19731974",1],[1974,1975,"19741975-19751976",1],[1974,1976,"19741975-19761977",1]],"CGY":[[1980,1993,"19801981-19931994",1],[1994,2019,"19941995-20192020",1],[2020,2026,"",1]],"CHI":[[1926,1956,"19261927-19561957",1],[1957,1961,"19571958-19611962",1],[1962,1964,"19621963-19641965",1],[1965,1988,"19651966-19881989",1],[1989,1995,"19891990-19951996",1],[1996,1998,"19961997-19981999",1],[1998,2024,"19981999-20242025",1],[2025,2026,"",1]],"CLE":[[1976,1977,"19761977-19771978",1]],"CLR":[[1976,1981,"19761977-19811982",1]],"COL":[[1995,1998,"19951996-19981999",1],[1999,2026,"",1]],"DAL":[[1993,1993,"19931994",1],[1994,2012,"19941995-20122013",1],[2012,2020,"20122013-20202021",1],[2021,2026,"",1]],"DCG":[[1926,1929,"19261927-19291930",1]],"DET":[[1932,1947,"19321933-19471948",1],[1948,2026,"",1]],"DFL":[[1930,1931,"19301931-19311932",1]],"EDM":[[1979,1985,"19791980-19851986",1],[1986,1995,"19861987-19951996",1],[1996,1996,"19961997",1],[1997,2010,"19971998-20102011",1],[2011,2016,"20112012-20162017",1],[2017,2021,"20172018-20212022",1],[2022,2026,"",1]],"FLA":[[1993,1998,"19931994-19981999",1],[1999,2015,"19992000-20152016",1],[2016,2026,"",1]],"HAM":[[1920,1920,"19201921",1],[1921,1922,"19211922-19221923",1],[1923,1924,"19231924-19241925",1]],"HFD":[[1979,1991,"19791980-19911992",1],[1992,1996,"19921993-19961997",1]],"KCS":[[1974,1975,"19741975-19751976",1],[1974,1976,"19741975-19761977",1]],"LAK":[[1967,1974,"19671968-19741975",1],[1975,1986,"19751976-19861987",1],[1987,1987,"19871988",1],[1988,1997,"19881989-19971998",1],[1998,2001,"19981999-20012002",1],[2002,2009,"20022003-20092010",1],[2010,2010,"20102011",1],[2011,2018,"20112012-20182019",1],[2019,2023,"20192020-20232024",1],[2024,2026,"",1]],"MIN":[[2000,2012,"20002001-20122013",1],[2013,2026,"",1]],"MMR":[[1924,1924,"19241925",1],[1925,1934,"19251926-19341935",1],[1935,1937,"19351936-19371938",1]],"MNS":[[1967,1984,"19671968-19841985",1],[1985,1990,"19851986-19901991",1],[1991,1992,"19911992-19921993",1]],"MTL":[[1917,1918,"19171918-19181919",1],[1919,1920,"19191920-19201921",1],[1921,1921,"19211922",1],[1922,1924,"19221923-19241925",1],[1925,1931,"19251926-19311932",1],[1932,1946,"19321933-19461947",1],[1947,1955,"19471948-19551956",1],[1956,1998,"19561957-19981999",1],[1999,2026,"",1]],"MWN":[[1917,1917,"19171918",1]],"NJD":[[1982,1991,"19821983-19911992",1],[1992,1998,"19921993-19981999",1],[1999,2026,"",1]],"NSH":[[1998,2010,"19981999-20102011",1],[2011,2026,"",1]],"NYA":[[1925,1929,"19251926-19291930",1],[1930,1934,"19301931-19341935",1],[1935,1938,"19351936-19381939",1],[1939,1939,"19391940",1],[1940,1940,"19401941",1]],"NYI":[[1972,1994,"19721973-19941995",1],[1995,1996,"19951996-19961997",1],[1997,2009,"19971998-20092010",1],[2010,2016,"20102011-20162017",0],[2017,2026,"",1]],"NYR":[[1926,1934,"19261927-19341935",1],[1935,1946,"19351936-19461947",1],[1947,1951,"19471948-19511952",1],[1952,1966,"19521953-19661967",1],[1967,1970,"19671968-19701971",1],[1971,1977,"19711972-19771978",1],[1978,1998,"19781979-19981999",1],[1999,2026,"",1]],"OAK":[[1967,1969,"19671968-19691970",1]],"OTT":[[1992,1996,"19921993-19961997",1],[1997,2006,"19971998-20062007",1],[2007,2019,"20072008-20192020",1],[2020,2026,"",1]],"PHI":[[1967,1998,"19671968-19981999",1],[1999,2022,"19992000-20222023",1],[2023,2026,"",1]],"PHX":[[1996,1998,"19961997-19981999",1],[1999,1999,"19992000",1],[2000,2002,"20002001-20022003",1],[2003,2013,"20032004-20132014",1]],"PIR":[[1925,1927,"19251926-19271928",1],[1928,1928,"19281929",1],[1929,1929,"19291930",1]],"PIT":[[1967,1967,"19671968",1],[1968,1971,"19681969-19711972",1],[1972,1991,"19721973-19911992",1],[1992,1998,"19921993-19981999",1],[1999,2001,"19992000-20012002",1],[2002,2005,"20022003-20052006",1],[2006,2015,"20062007-20152016",1],[2016,2026,"",1]],"QBD":[[1919,1919,"19191920",1]],"QUA":[[1930,1930,"19301931",1]],"QUE":[[1979,1994,"19791980-19941995",1]],"SEA":[[2019,2026,"",1]],"SEN":[[1917,1933,"19171918-19331934",1]],"SJS":[[1991,1997,"19911992-19971998",1],[1998,2006,"19981999-20062007",1],[2007,2007,"20072008",1],[2008,2023,"20082009-20232024",1],[2024,2026,"",1]],"SLE":[[1934,1934,"19341935",1]],"STL":[[1967,1977,"19671968-19771978",1],[1978,1983,"19781979-19831984",1],[1984,1986,"19841985-19861987",1],[1987,1988,"19871988-19881989",1],[1989,1997,"19891990-19971998",1],[1998,1998,"19981999",1],[1999,1999,"19992000",1],[2000,2007,"20002001-20072008",1],[2008,2024,"20082009-20242025",1],[2025,2026,"",1]],"TAN":[[1917,1918,"19171918-19181919",1]],"TBL":[[1992,2000,"19921993-20002001",1],[2001,2006,"20012002-20062007",1],[2007,2010,"20072008-20102011",1],[2011,2026,"",1]],"TOR":[[1926,1926,"19261927",1],[1927,1937,"19271928-19371938",1],[1938,1962,"19381939-19621963",1],[1963,1966,"19631964-19661967",1],[1967,1969,"19671968-19691970",1],[1970,1981,"19701971-19811982",1],[1982,1986,"19821983-19861987",1],[1987,2015,"19871988-20152016",1],[2016,2026,"",1]],"TSP":[[1919,1921,"19191920-19211922",1],[1922,1924,"19221923-19241925",1],[1925,1925,"19251926",1],[1926,1926,"19261927",1]],"UTA":[[2024,2024,"20242025-20242025",1],[2024,2026,"",1]],"VAN":[[1970,1977,"19701971-19771978",1],[1978,1991,"19781979-19911992",1],[1992,1996,"19921993-19961997",1],[1997,2006,"19971998-20062007",1],[2007,2018,"20072008-20182019",1],[2019,2026,"",1]],"VGK":[[2017,2026,"",1]],"WIN":[[1979,1989,"19791980-19891990",1],[1990,1995,"19901991-19951996",1]],"WPG":[[2011,2026,"",1]],"WSH":[[1974,1994,"19741975-19941995",1],[1995,2006,"19951996-20062007",0],[2007,2026,"",1]]},"names":{"anaheim ducks":["ANA"],"arizona coyotes":["ARI"],"atlanta flames":["AFM"],"atlanta thrashers":["ATL"],"boston bruins":["BOS"],"brooklyn americans":["BRK"],"buffalo sabres":["BUF"],"calgary flames":["CGY"],"california golden seals":["CGS"],"carolina hurricanes":["CAR"],"chicago blackhawks":["CHI"],"cleveland barons":["CLE"],"colorado avalanche":["COL"],"colorado rockies":["CLR"],"columbus blue jackets":["CBJ"],"dallas stars":["DAL"],"detroit cougars":["DCG"],"detroit falcons":["DFL"],"detroit red wings":["DET"],"edmonton oilers":["EDM"],"florida panthers":["FLA"],"hamilton tigers":["HAM"],"hartford whalers":["HFD"],"kansas city scouts":["KCS"],"los angeles kings":["LAK"],"minnesota north stars":["MNS"],"minnesota wild":["MIN"],"montreal canadiens":["MTL"],"montreal maroons":["MMR"],"montreal wanderers":["MWN"],"nashville predators":["NSH"],"new jersey devils":["NJD"],"new york americans":["NYA"],"new york islanders":["NYI"],"new york rangers":["NYR"],"oakland seals":["OAK"],"ottawa senators":["OTT","SEN"],"philadelphia flyers":["PHI"],"philadelphia quakers":["QUA"],"phoenix coyotes":["PHX"],"pittsburgh penguins":["PIT"],"pittsburgh pirates":["PIR"],"quebec bulldogs":["QBD"],"quebec nordiques":["QUE"],"san jose sharks":["SJS"],"seattle kraken":["SEA"],"st. louis blues":["STL"],"st. louis eagles":["SLE"],"tampa bay lightning":["TBL"],"toronto arenas":["TAN"],"toronto maple leafs":["TOR"],"toronto st. patricks":["TSP"],"utah hockey club":["UTA"],"utah mammoth":["UTA"],"vancouver canucks":["VAN"],"vegas golden knights":["VGK"],"washington capitals":["WSH"],"winnipeg jets":["WIN","WPG"]},"gone":["ARI","BRK","CGS","CLE","HAM","MMR","MWN","NYA","OAK","PHX","PIR","QBD","QUA","SEN","SLE"]};
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.FTLOGO_ERAS = D;
})(typeof window !== 'undefined' ? window : this);

;/* Logo d'une équipe : SEULE définition (2026-12-02, maquette v3 approuvée par Gabriel ; docs/CONVENTIONS.md, Interface > Logos).
   Équipe personnalisée → team.logo (image base 64) ; sinon logo LNH assets.nhle.com/logos/nhl/svg/{CODE}_light.svg (VEG → VGK) ;
   si l'image ne charge pas → disque aux deux couleurs de l'équipe (--o1, --o2).
   Exception (2026-12-06, option C de la maquette docs/maquettes/pastille_sombre.html, choix de Gabriel) : en thème SOMBRE, un logo LNH
   posé sur le panneau prend {CODE}_dark.svg SANS pastille (classe « dk » sur .tl) ; repli : _dark → _light → disque.
   Précisé le 2026-12-12 (maquette docs/maquettes/logos_sombres.html, variante B choisie par Gabriel) : en sombre, un logo du panneau
   resté en _light (pas de _dark dans l'index : 4 époques de Boston, NYI 2010-2017, WSH 1995-2007 ; ou _dark en erreur) n'a pas de
   pastille non plus : classe « nd » sur .tl, contour clair de 1 px qui suit le dessin (--logo-edge, common/style.css).
   Posés sur les couleurs de l'équipe, l'en-tête (.crest.logo, FTLOGO.url) et le bandeau du champion (option onTeam) gardent _light sur
   pastille blanche dans les deux thèmes. Logo personnalisé : toujours sur pastille blanche.
   Thème affiché : data-theme="dark|light" sur <html>, sinon prefers-color-scheme. Au changement (bouton, ou réglage de l'ordinateur sans
   choix), les images déjà affichées changent de variante sans recharger la page (observateur sur data-theme + matchMedia, une fois ici) ;
   un rendu suivant (innerHTML) choisit directement la bonne variante. Une variante _dark absente (404) est retenue pour la page : le même
   code ne la redemande plus.
   Lu par season/grid_engine.js (logoURL, logoHTML), season/screens_cfg.js, season/draft_views.js (teamLogoChip),
   connect/live_mount.js (crestHTML), analysis/history_ui.js (teamChip), events/events_ui.js (teamLogo, onglet Transactions), cards/cards_ui.js (draftLine,
   ligne repêchage de la fiche) et records/ (league_ui.js, standings_hist.js). Chargé sur toutes les pages (connect/page_builder.py:COMMON).
   API : FTLOGO.code(c), FTLOGO.url(c, custom) (toujours _light : en-tête), FTLOGO.img(c, custom, onTeam),
   FTLOGO.chip(c, { c1, c2, title, custom, esc, noCode, noImg, cls, onTeam }), FTLOGO.src(code, variant), FTLOGO.dark(), FTLOGO.err(img), FTLOGO.retheme().
   cls : classe ajoutée à la pastille (.ft-team) pour la taille propre à un écran (grilles : « tlogo », season/grid_engine.js logoHTML).
   onTeam : logo posé sur les couleurs de l'équipe (bandeau du champion) : _light sur pastille blanche dans les deux thèmes.
   noImg (phase 4e.5) : disque aux couleurs sans demander d'image (code d'époque du classement réel : QUE, MNS… n'ont pas de logo du réseau de la LNH).
   as (2026-12-07) : code dont on montre le logo à la place de c (code d'époque de la même équipe : VEG, MDA, CBH, PHX → logo de la lignée ; sameTeam).
   Logos d'époque (2026-12-12, maquette docs/maquettes/logos_epoque.html approuvée par Gabriel) : index connect/ft_logo_eras.js, généré par
   assets/make_era_logos.py depuis la liste officielle de la LNH ; images toujours servies par assets.nhle.com. Code de l'outil (Hockey-Reference,
   table team) → code de la liste de la LNH : ERA_ALIAS (HAR → HFD : le HAR de la LNH est le Wolf Pack de la LAH). Option season (saison
   d'AVANT la franchise : l'appelant passe null pour une saison du mode franchise) → logo de l'époque qui la contient ; sans saison → dernier
   logo du code (logo actuel d'une équipe actuelle : rien ne change pour elles). Option gone (franchise disparue) → classe « old » sur
   .ft-team : logo en noir et blanc (variante A). Code absent de l'index (équipe personnalisée, code inconnu) : règle d'avant ({CODE}_light.svg).
   lineChip(cd, l, o) : pastille d'une équipe-saison ou d'une lignée des records (records/league_ui.js, records/standings_hist.js).
   byName(nom anglais, année) : code d'époque d'un nom (ligne de repêchage des fiches : « Hartford Whalers » 1981 → HFD) ; isGone(code).
   Aucun texte visible : le code d'équipe (3 lettres) est une valeur stockée ; le nom complet est en infobulle (title) fourni par l'appelant. */
(function (root) {
  'use strict';
  var CUSTOM_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,/;
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var NODARK = {};   // codes dont la variante _dark n'a pas chargé dans cette page : _light directement
  var esc0 = TX.esc;   // échappement par défaut (o.esc absent)
  function code(c) { c = String(c || '').toUpperCase().replace(/[^A-Z]/g, ''); return c === 'VEG' ? 'VGK' : c; }
  // ---- logos d'époque (index connect/ft_logo_eras.js ; absent → règle d'avant) ----
  var ERA_ALIAS = { VEG: 'VGK', HAR: 'HFD', ATF: 'AFM', CBH: 'CHI', MDA: 'ANA', MTW: 'MWN', MTM: 'MMR', OTS: 'SEN', STE: 'SLE', PTP: 'PIR', PHQ: 'QUA', BRO: 'BRK', DTC: 'DCG', DTF: 'DFL' };
  var IX0 = null;
  function ix() {
    if (root.FTLOGO_ERAS) return root.FTLOGO_ERAS;
    if (IX0 === null) { IX0 = false; try { if (typeof require !== 'undefined') IX0 = require('./ft_logo_eras.js'); } catch (e) { IX0 = false; } }
    return IX0 || null;
  }
  function nhl(c) { var k = code(c); return ERA_ALIAS[k] || k; }
  function eras(c) { var I = ix(); return (I && I.eras[nhl(c)]) || null; }
  function has(c) { return !!eras(c); }
  function isGone(c) { var I = ix(); return !!(I && I.gone && I.gone.indexOf(nhl(c)) >= 0); }
  // époque : saison dans une époque (début le plus récent si deux se chevauchent) ; sans saison ou après la dernière → dernier logo ;
  // avant la première → premier ; dans un trou → époque précédente
  function era(c, s) {
    var L = eras(c); if (!L) return null;
    if (s == null || s > L[L.length - 1][1]) return L[L.length - 1];
    var hit = null, prev = L[0];
    L.forEach(function (e) { if (e[0] <= s && s <= e[1] && (!hit || e[0] >= hit[0])) hit = e; if (e[0] <= s) prev = e; });
    return hit || prev;
  }
  // nom de fichier sans variante : « CHI_19571958-19611962 », ou le code seul (logo actuel, ou code absent de l'index)
  function base(c, s) {
    var e = era(c, s); if (!e) return code(c);
    var b = nhl(c) + (e[2] ? '_' + e[2] : ''); if (!e[3]) NODARK[b] = 1; return b;
  }
  function fold(n) { return String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(\d{4}\)/g, '').replace(/\s+/g, ' ').trim(); }
  // code d'époque d'un nom anglais à une année (plusieurs codes : celui dont une époque contient l'année, sinon le plus proche avant)
  function byName(n, y) {
    var I = ix(), L = I && I.names[fold(n)]; if (!L || !L.length) return null; if (L.length === 1 || y == null) return L[L.length - 1];
    var best = null, d0 = Infinity;
    L.forEach(function (k) { (I.eras[k] || []).forEach(function (e) { var d = y < e[0] ? e[0] - y + 1000 : y > e[1] ? y - e[1] : 0; if (d < d0) { d0 = d; best = k; } }); });
    return best;
  }
  function src(k, v) { return 'https://assets.nhle.com/logos/nhl/svg/' + k + (v === 'dark' ? '_dark' : '_light') + '.svg'; }
  // thème affiché : data-theme l'emporte ; sans choix, réglage de l'ordinateur ; hors navigateur (tests Node) : clair
  function dark() {
    try {
      var d = root.document, a = d && d.documentElement && d.documentElement.getAttribute('data-theme');
      if (a === 'dark') return true; if (a === 'light') return false;
      return typeof root.matchMedia === 'function' && root.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) { return false; }
  }
  function variant(k) { return dark() && !NODARK[k] ? 'dark' : 'light'; }
  // source pour l'en-tête et les appelants qui veulent une adresse : toujours _light (pastille blanche)
  function url(c, custom) { if (custom && CUSTOM_RE.test(custom)) return custom; var k = code(c); return k ? src(k) : ''; }
  // image : logo LNH sur le panneau → data-ft-logo (code) et data-v (variante), lus par err et retheme ; personnalisé ou onTeam : adresse fixe
  // s : saison d'avant la franchise (logo d'époque) ; undefined ou null → dernier logo du code (logo actuel d'une équipe actuelle)
  function img(c, custom, onTeam, s) {
    var u = url(c, custom); if (!u) return '';
    var live = !(custom && CUSTOM_RE.test(custom)) && !onTeam, k = live ? base(c, s) : code(c), v = live ? variant(k) : '';
    return '<img src="' + esc0(live ? src(k, v) : u) + '" alt="" loading="lazy" decoding="async"' + (live ? ' data-ft-logo="' + k + '" data-v="' + v + '"' : '') + ' onerror="FTLOGO.err(this)">';
  }
  // repli : _dark → _light (sans pastille, classe nd : contour clair) ; sinon (ou image fixe) → disque aux couleurs
  function err(im) {
    var p = im.parentNode, k = im.getAttribute('data-ft-logo');
    if (k && im.getAttribute('data-v') === 'dark') { NODARK[k] = 1; im.setAttribute('data-v', 'light'); if (p) { p.classList.remove('dk'); p.classList.toggle('nd', dark()); } im.src = src(k, 'light'); return; }
    if (p) { p.classList.remove('logo'); p.classList.remove('dk'); p.classList.remove('nd'); }
    im.remove();
  }
  // changement de thème : chaque logo LNH affiché sur le panneau prend la variante du thème
  function retheme() {
    var d = root.document; if (!d || !d.querySelectorAll) return;
    Array.prototype.forEach.call(d.querySelectorAll('img[data-ft-logo]'), function (im) {
      var k = im.getAttribute('data-ft-logo'), v = variant(k), p = im.parentNode;
      // classes à chaque bascule (un logo sans _dark garde _light dans les deux thèmes, mais perd ou prend « nd ») ; image seulement si la variante change
      if (p) { p.classList.toggle('dk', v === 'dark'); p.classList.toggle('nd', v === 'light' && dark()); }
      if (im.getAttribute('data-v') === v) return;
      im.setAttribute('data-v', v); im.src = src(k, v);
    });
  }
  function chip(c, o) {
    o = o || {}; var e = o.esc || esc0, im = o.noImg ? '' : img(o.as || c, o.custom, o.onTeam, o.as ? null : o.season);   // as : code du logo, si ce n'est pas c
    // couleur absente : la variable n'est pas écrite (« --o1: » vide rendrait un disque transparent cerclé de noir) ; le CSS prend alors son repli neutre (--muted, --line)
    var st = (o.c1 ? '--o1:' + e(o.c1) + ';' : '') + (o.c2 ? '--o2:' + e(o.c2) : '');
    return '<span class="ft-team' + (o.gone ? ' old' : '') + (o.cls ? ' ' + e(o.cls) : '') + '"' + (o.title ? ' title="' + e(o.title) + '"' : '') + '><span class="tl' + (im ? ' logo' : '') + (/ data-v="dark"/.test(im) ? ' dk' : / data-v="light"/.test(im) && dark() ? ' nd' : '') + '"' + (st ? ' style="' + st + '"' : '') + '>' + im + '</span>' + (o.noCode ? '' : e(c || '?')) + '</span>';
  }
  // code d'époque de la MÊME équipe que la lignée l (Gabriel, 2026-12-07 : logo de Vegas et des Ducks dans les champions) : même code, alias
  // (VEG → VGK) ou équipe de la table team rattachée à la lignée (MDA, CBH, PHX, ATF : team.franchise_code) ; une équipe déménagée (QUE,
  // MNS, HFD…) n'est pas dans la table team : disque aux couleurs, comme avant. teams : { code: { fc } }.
  function sameTeam(c, l, teams) { var x = teams && teams[c]; return c === l || code(c) === l || !!(x && x.fc === l); }
  // pastille d'une équipe-saison ou d'une lignée (records) : cd = code de la ligne, l = lignée, o = { teams, season, gone, title, esc, noCode }.
  // Disparue → logo d'époque en noir et blanc dans .lg-gone (repli : pastille neutre barrée) ; saison d'avant la franchise et code connu de
  // l'index → logo de l'époque, couleurs de la lignée en repli ; même équipe (sameTeam) → logo de la lignée (logo personnalisé compris) ;
  // autre code connu de l'index (QUE, MNS, HFD…) → son dernier logo ; sinon disque aux couleurs de la lignée.
  function lineChip(cd, l, o) {
    o = o || {}; var T = o.teams || {}, lt = T[l] || {}, s = o.season == null ? null : o.season, k = has(cd);
    var b = { title: o.title, esc: o.esc, noCode: !!o.noCode };
    function w(x) { for (var p in b) x[p] = b[p]; return x; }
    if (o.gone) return '<span class="lg-gone">' + chip(cd, w({ c1: '', c2: '', gone: true, season: s, noImg: !k })) + '</span>';
    if (s != null && k) return chip(cd, w({ c1: lt.c1, c2: lt.c2, season: s }));
    if (sameTeam(cd, l, T)) return chip(cd, w({ c1: lt.c1, c2: lt.c2, custom: lt.logo, as: l }));
    return chip(cd, w({ c1: lt.c1, c2: lt.c2, noImg: !k }));
  }
  var api = { sameTeam: sameTeam, code: code, url: url, img: img, chip: chip, src: src, dark: dark, err: err, retheme: retheme,
    nhl: nhl, has: has, era: era, base: base, byName: byName, isGone: isGone, lineChip: lineChip, fold: fold };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.FTLOGO = api;
  // bascule sans rechargement : bouton Clair/Sombre (data-theme) et réglage de l'ordinateur quand rien n'est choisi
  try {
    var de = root.document && root.document.documentElement;
    if (de && typeof root.MutationObserver === 'function') new root.MutationObserver(retheme).observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    var mq = typeof root.matchMedia === 'function' && root.matchMedia('(prefers-color-scheme: dark)');
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', retheme); else if (mq.addListener) mq.addListener(retheme); }
  } catch (e) { /* navigateur ancien : la variante change au prochain rendu */ }
})(typeof window !== 'undefined' ? window : this);

;/* Démarrage d'une page connectée à Supabase : écran de connexion, chargement des données, reconstruction de l'application. */
(function (root) {
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var esc = TX.esc;
  function perfApi() { return typeof FTPERF !== 'undefined' ? FTPERF : root.FTPERF; }
  function pspan(n) { var P = perfApi(); return P ? P.span(n) : function () {}; }
  // ---- Texte lisible sur une couleur d'équipe (2026-11-12) : la 3e couleur de l'équipe si elle atteint 4,5:1 contre le fond,
  //      sinon le noir ou le blanc, celui qui contraste le plus (l'un des deux atteint toujours au moins 4,58:1). Aussi lu par l'accueil (index_ui.js).
  var HEX = /^#[0-9A-Fa-f]{6}$/;
  function lum(hex) {   // luminance relative WCAG 2.x
    var n = parseInt(hex.slice(1), 16), k = [0.2126, 0.7152, 0.0722];
    return [n >> 16 & 255, n >> 8 & 255, n & 255].reduce(function (s, v, i) { v /= 255; return s + k[i] * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }, 0);
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mixHex(a, b, p) {   // = CSS color-mix(in srgb, a p*100 %, b)
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    return '#' + [16, 8, 0].map(function (s) { var v = Math.round(p * (x >> s & 255) + (1 - p) * (y >> s & 255)); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase();
  }
  function onColor(bg, third) {
    if (!HEX.test(bg || '')) return '#FFFFFF';
    if (HEX.test(third || '') && contrast(bg, third) >= 4.5) return third.toUpperCase();
    return contrast(bg, '#FFFFFF') >= contrast(bg, '#000000') ? '#FFFFFF' : '#000000';
  }
  // o : { DATA0, store, cfg, rootEl, makeApp(data, store), assemble(raw), cacheBackend }
  function run(o) {
    var rootEl = o.rootEl, store = o.store, DATA0 = o.DATA0, saved = {};
    // coquille de navigation (connect/ft_shell.js) : volet de la page (« main », ou « setup » / « hist » dans Franchise)
    var SH = root.FTSHELL && root.FTSHELL.page() ? root.FTSHELL : null, PANE = (rootEl && rootEl.getAttribute && rootEl.getAttribute('data-pane')) || 'main';
    try { saved = JSON.parse(store.get('ft_cfg') || '{}'); } catch (e) { saved = {}; }
    var LANGS = ['fr', 'en'], storedLang = sget('ft_lang'), storedTeam = sget('ft_team');
    var hasStoredLang = LANGS.indexOf(storedLang) >= 0, f0 = DATA0.franchise || {};
    var client = FTSB.makeClient({ url: saved.url || o.cfg.url, key: saved.key || o.cfg.key }, store), app = null,
        ui = { lang: hasStoredLang ? storedLang : (!DATA0.__lite && LANGS.indexOf(f0.locale) >= 0 ? f0.locale : 'fr'), last: null, busy: false, progress: '', error: '', team: storedTeam || (!DATA0.__lite && f0.code) || null };
    function lang() { return app ? app.state.lang : ui.lang; }
    // libellé intégré à la page (avant la connexion), paramètres {0}, {1}…
    function T(key, p) { return TX.fill(TX.label(DATA0.labels, key, lang()), p); }
    // Langue : la dernière langue choisie est conservée dans le navigateur ; sinon la langue favorite de la franchise ; sinon le français
    function persistLang() {
      var cur = lang();
      if (LANGS.indexOf(cur) < 0) return;
      if (ui.last !== null && cur !== ui.last) { hasStoredLang = true; sset('ft_lang', cur); }   // changement fait par l'utilisateur
      ui.last = cur; ui.lang = cur;
    }
    // Thème : « clair » ou « sombre » choisi par l'utilisateur (ft_theme) ; tant que rien n'est choisi, la page suit l'ordinateur
    // affichage : un seul bouton (lune : passer au sombre ; soleil : passer au clair), revue 4g du 2026-12-05
    function themeSegHTML() {
      var to = TX.effectiveTheme(sget) === 'dark' ? 'light' : 'dark', lb = LBL('nav.theme_to_' + to);
      return '<button type="button" class="ft-hb ft-theme" data-theme-set="' + to + '" aria-label="' + esc(lb) + '" title="' + esc(lb) + '">' + root.FTSHELL.icon(to === 'dark' ? 'moon' : 'sun') + '</button>';
    }
    // écusson sur la couleur de l'équipe : logo personnalisé (ui.logo) tel quel ; sinon _light sur pastille blanche (FTLOGO.url), image absente → disque (FTLOGO.err)
    function crestHTML(code) {
      var u = root.FTLOGO.url(code, ui.logo);
      if (!u) return '<span class="crest"></span>';
      return '<span class="crest logo"><img src="' + esc(u) + '" alt=""' + (/^data:/.test(u) ? '' : ' onerror="FTLOGO.err(this)"') + '></span>';
    }

    // libellé long ou court (table label) pour la coquille (connect/ft_shell.js) : libellés de la base dès qu'ils sont lus
    function LBL(key, short) { return TX.label((ui.dataNow && ui.dataNow.labels) || DATA0.labels, key, lang(), short); }
    // formulaire de connexion (revue 4g) : étiquettes visibles, vrai <form> (Entrée envoie), message d'erreur annoncé
    function loginForm(html) {
      return html.replace(/<div class="acts left">(<input id="sb-email"[\s\S]*?)<\/div>/, function (m, inner) {
        inner = inner.replace(/<input id="(sb-email|sb-pw)"([^>]*?) placeholder="([^"]*)"([^>]*)>/g, function (x, id, a, ph, b) { return '<label class="fld">' + ph + '<input id="' + id + '"' + a + b + (id === 'sb-email' ? ' spellcheck="false"' : '') + '></label>'; });
        return '<form class="acts left sb-form" data-sb-form="1">' + inner.replace(/<button class="btn" data-sb="login"/, '<button type="submit" class="btn primary" data-sb="login"') + '</form>';
      }).replace(/<p class="bad">/g, '<p class="bad" role="alert">');
    }
    // connexion compacte dans l'en-tête (revue 4g, constat 11) : le panneau Supabase quitte le haut de la page quand il n'a rien d'urgent à montrer
    // (non connecté, ou page de consultation) ; il reste dans la page s'il porte une erreur ou le bouton Envoyer d'une page de saisie.
    // data-conn="on|off" (revue de design, fin, 2026-12-06) : même sélecteur qu'à l'accueil ; sous 1100 px, « Connecté » reste le nom accessible du bouton (style.css)
    function connHeader(html) {
      var m = /<section class="card sb">([\s\S]*?)<\/section>/.exec(html); if (!m || !SH) return html;
      var card = m[1], signed = /data-sb="logout"/.test(card), push = /data-sb="push"/.test(card), bad = /<p class="bad"/.test(card);
      if (bad || (signed && push)) return html;
      var open = SH.state().pop === 'conn', lab = LBL(signed ? 'nav.conn_on' : 'nav.conn_off'), body = '<p class="ft-panel-h">' + esc(LBL('nav.conn_pop')) + '</p>' + card.replace(/<h3>[\s\S]*?<\/h3>/, '');
      var btn = '<div class="ft-pop ft-pop-conn"><button type="button" class="ft-hb ft-conn" data-conn="' + (signed ? 'on' : 'off') + '"' + SH.popAttrs('conn', open) + '>' + SH.icon(signed ? 'user' : 'userOff') + '<span class="st">' + esc(lab) + '</span>' +
        (signed ? '' : '<span class="sep" aria-hidden="true">·</span><span>' + esc(LBL('sb.login')) + '</span>') + '</button>' + SH.panel('conn', LBL('nav.conn_pop'), body, open) + '</div>';
      html = html.replace(m[0], '');
      return html.replace(/(<div class="ctl">(?:<div class="ft-pop ft-pop-pend"[\s\S]*?<\/div><\/div>)?)/, function (x) { return x + btn; });
    }
    // boutons de langue : nom complet et langue du nom pour les lecteurs d'écran ; groupe nommé
    function langButtons(html) {
      return html.replace(/<button data-(u?)lang="(fr|en)"/g, function (m, u, lg) { return '<button data-' + u + 'lang="' + lg + '" lang="' + lg + '" aria-label="' + esc(LBL('nav.lang_' + lg)) + '"'; })
        .replace(/<div class="seg" role="group">(<button data-u?lang=)/g, '<div class="seg" role="group" aria-label="' + esc(LBL('ui.language')) + '">$1');
    }
    function decorate(html) {
      var seg = themeSegHTML();
      html = html.replace(/<button data-u?lang="en"[^>]*>EN<\/button><\/div>/, function (m) { return m + seg; });
      html = langButtons(loginForm(html));
      html = html.replace(/<section class="card sb">[\s\S]*?<\/section>/, function (sec) { return sec.replace(/<p class="([^"]*)">([^<]*)<\/p>/g, '<p class="$1" title="$2">$2</p>'); });   // texte du panneau complet en infobulle quand il est tronqué
      var hi = html.indexOf('</header>');     // sélecteurs placés dans la page (onglets) : version « pilule » lisible sur le fond de la page
      if (hi >= 0) html = html.slice(0, hi) + html.slice(hi).replace(/class="seg((?: [^"]*)?)"/g, function (m, rest) { return /(^| )page( |$)/.test(rest) ? m : 'class="seg' + rest + ' page"'; });
      html = html.replace(/<a class="navlink" href="[^"]*">[^<]*<\/a>/g, '');                       // anciens liens soulignés : remplacés par la navigation commune
      if (SH) html = connHeader(SH.decorate(html, { L: LBL, pane: PANE, app: app, fid: client.franchiseId(), season: ui.season, signed: client.signedIn() }));
      return ui.team ? html.replace(/<span class="crest"><\/span>/g, function () { return crestHTML(ui.team); }) : html;
    }
    // Couleurs de l'équipe : --base1, --base2 et la couleur du texte posé dessus (--on-base1 ; --on-c1-dark pour --c1 éclairci du thème sombre).
    // colors[2] = 3e couleur de l'équipe (null ou 'n/a' possibles) ; ft_colors garde les 3 couleurs (l'index les relit).
    function theme(d, noPersist) {
      // sans couleurs (page hébergée avant la connexion) : celles mémorisées par la dernière page (ft_colors), sinon le repli gris neutre du CSS (phase 4b)
      var c = (d && d.franchise && d.franchise.colors) || null, st = document.documentElement.style;
      if (!c) { try { c = JSON.parse(store.get('ft_colors') || 'null'); } catch (e) { c = null; } }
      var FX = root.FTFX;
      if (!c || !HEX.test(c[0] || '')) { ['--base1', '--base2', '--on-base1', '--on-c1-dark', '--base1-hv'].forEach(function (k) { st.removeProperty(k); }); if (FX) FX.refresh(); return; }
      var b1 = c[0], on1 = onColor(b1, c[2]); st.setProperty('--base1', b1); st.setProperty('--base2', HEX.test(c[1] || '') ? c[1] : b1);
      st.setProperty('--on-base1', on1); st.setProperty('--on-c1-dark', onColor(mixHex(b1, '#FFFFFF', 0.72), c[2]));   // --c1 sombre = color-mix(base1 72 %, #fff)
      // survol du bouton principal (texte à 4,5:1 et plus) et couleur du halo (thème sombre) : connect/ft_fx.js, maquette effets_visuels (2026-12-13)
      var hv = FX && FX.hoverOn(b1, on1); if (hv) st.setProperty('--base1-hv', hv.color); else st.removeProperty('--base1-hv');
      if (FX) FX.refresh();
      if (!noPersist && d && d.franchise && d.franchise.colors) sset('ft_colors', JSON.stringify([c[0], c[1], c[2] == null ? null : c[2]]));
    }
    // ---- libellés d'une page hébergée : ceux de la base (cache local, table label) ; repli : fichier partagé labels.js (cfg.labels) ----
    // Le fichier est chargé en arrière-plan ; tant qu'il manque et qu'aucune donnée n'est affichée, l'écran reste vide (pas de clés brutes).
    var labelsState = 0;      // 0 : pas demandé, 1 : en cours, 2 : chargé (ou impossible)
    function needLabels() { return !!(DATA0.__lite && !Object.keys(DATA0.labels || {}).length); }
    function loadLabels() {
      if (labelsState) return; labelsState = 1;
      var done = function () {
        labelsState = 2; var L = root.FT_LABELS; if (L) DATA0.labels = Object.assign({}, L, DATA0.labels || {});
        if (ui.errKey) { ui.error = T(ui.errKey); if (app) app.sync.msg = ui.error; }       // message calculé avant l'arrivée des libellés
        if (app && ui.dataNow) build(ui.dataNow);        // les libellés de la base gardent la priorité (build les fusionne par-dessus)
        draw();
      };
      if (root.FT_LABELS || !o.cfg || !o.cfg.labels) { done(); return; }
      try {
        var d = pspan('libellés (fichier)'), sc = root.document.createElement('script'); sc.src = o.cfg.labels; sc.async = true;
        sc.onload = function () { d(); done(); }; sc.onerror = function () { d('erreur'); done(); };
        (root.document.head || root.document.body).appendChild(sc);
      } catch (e) { done(); }
    }
    function loginHTML() {
      if (needLabels() && labelsState < 2) return '';
      // déjà connecté, lecture en échec (délai dépassé, réseau coupé) : « Réessayer » relit la base au lieu du formulaire de connexion (2026-12-08)
      var retry = !!ui.error && !ui.busy && client.signedIn() && !(client.expired && client.expired());
      return '<header class="top"><div class="brand"><span class="crest"></span><div><div class="fr">' + esc(T('sb.live_title')) + '</div><div class="sub">' + esc(T('sb.title')) + '</div></div></div>' +
        '<div class="ctl"><div class="seg" role="group"><button data-ulang="fr" aria-pressed="' + (ui.lang === 'fr') + '">FR</button><button data-ulang="en" aria-pressed="' + (ui.lang === 'en') + '">EN</button></div></div></header>' +
        '<main class="entry"><section class="card sb"><h3>' + esc(T('sb.title')) + '</h3>' + (retry ? '' : '<p class="muted">' + esc(T(client.expired && client.expired() ? 'sb.session_expired' : 'sb.login_needed')) + '</p>') +
        (ui.busy ? '<p class="muted">' + esc(T('sb.loading', [ui.progress])) + '</p>' : retry ? '<div class="acts left"><button class="btn" data-sb="pull">' + esc(T('card.retry')) + '</button></div>' : '<div class="acts left"><input id="sb-email" name="email" type="email" placeholder="' + esc(T('sb.email')) + '" aria-label="' + esc(T('sb.email')) + '" autocomplete="username" spellcheck="false"><input id="sb-pw" name="password" type="password" placeholder="' + esc(T('sb.password')) + '" aria-label="' + esc(T('sb.password')) + '" autocomplete="current-password"><button class="btn" data-sb="login">' + esc(T('sb.login')) + '</button></div>') +
        (ui.error ? '<p class="bad">' + esc(ui.error) + '</p>' : '') + '</section></main>';
    }
    // sélecteur stable de l'élément qui a le focus dans la page (id, ou attribut data-* d'un bouton de la coquille) ; rien si le focus est ailleurs
    function focusSel() {
      var a = document.activeElement; if (!a || a === document.body || !rootEl.contains(a)) return null;
      if (a.id) return '#' + a.id;
      var k = ['data-lang', 'data-ulang', 'data-theme-set', 'data-pop', 'data-sb', 'data-navtab'];
      for (var i = 0; i < k.length; i++) if (a.hasAttribute(k[i])) return (a.closest('.ft-tabs') ? '.ft-tabs ' : a.closest('#ft-side') ? '#ft-side ' : '') + '[' + k[i] + '="' + a.getAttribute(k[i]) + '"]';
      if (a.classList && a.classList.contains('ft-theme')) return '.ft-theme';
      return null;
    }
    var LAST = null;      // dernier HTML dessiné dans rootEl (dessin discret, quiet)
    function draw(sel, quiet) {
      if (quiet && app && LAST != null) { var q = false; try { q = quietDraw(); } catch (e) { q = false; } if (q) return; }   // DOM sans <template> (tests node) : dessin ordinaire
      // aperçu d'une page qui n'a pas encore de franchise (écran « Franchise ») : couleurs et logo de l'équipe choisie, sans rien mémoriser
      if (app && typeof app.preview === 'function') {
        var pv = app.preview();
        if (pv) { if (!ui.pv) ui.base = { team: ui.team, logo: ui.logo, data: ui.dataNow }; theme({ franchise: { colors: pv.colors } }, true); ui.team = pv.team; ui.logo = pv.logo || ''; ui.pv = true; }
        else if (ui.pv && ui.base) { theme(ui.base.data, true); ui.team = ui.base.team; ui.logo = ui.base.logo; ui.pv = false; }
      }
      var auto = !sel; if (auto) sel = focusSel();      // revue 4g : le focus ne tombe plus sur <body> après un dessin (langue, connexion, retour arrière)
      persistLang(); document.documentElement.lang = lang(); rootEl.innerHTML = LAST = decorate(app ? app.view() : loginHTML());
      if (sel) { var el = rootEl.querySelector(sel); if (el && document.activeElement !== el) { if (el.closest && el.closest('#ft-side')) el.focus({ preventScroll: true }); else el.focus(); if (!auto && el.select) el.select(); } }   // barre : la coquille rétablit sa position (SH.afterDraw)
      if (SH) SH.afterDraw();
      wantParts();
    }
    // Dessin discret (fin du chargement d'une fiche déjà dessinée dès ses tables, décision « Fiches plus rapides » du 2026-12-10) : le contenu
    // (<main>) est le même qu'au dernier dessin → rien n'est remplacé dedans (graphiques ni redessinés ni réanimés, aucun saut) ; seuls les
    // nœuds qui changent autour (en-tête : état du panneau Supabase) sont remplacés. <main> changé, ou aperçu d'équipe : faux → dessin ordinaire.
    function quietDraw() {
      if (typeof app.preview === 'function' && app.preview()) return false;
      var doc = root.document; if (!doc || typeof doc.createElement !== 'function') return false;
      persistLang(); var html = decorate(app.view());
      if (html !== LAST) {
        var a = doc.createElement('template'), b = doc.createElement('template'); a.innerHTML = LAST; b.innerHTML = html;
        var ma = a.content.querySelector('main'), mb = b.content.querySelector('main');
        if (!ma || !mb || ma.outerHTML !== mb.outerHTML || a.content.childNodes.length !== rootEl.childNodes.length || b.content.childNodes.length !== rootEl.childNodes.length) return false;
        var sel = focusSel(), lost = false;
        // a : HTML du dernier dessin (miroir de rootEl) ; b : nouveau. Nœud d'un niveau sous rootEl : contenu et attributes remplacés (rootEl ne voit
        // aucun enfant changer : pas de MutationObserver déclenché) ; plus bas : nœud remplacé. Un nœud qui contient <main> n'est jamais remplacé.
        var sync = function (live, x, y, top) {
          if (x.isEqualNode(y)) return true;
          var hasMain = x.nodeType === 1 && (x.tagName === 'MAIN' || !!x.querySelector('main'));
          if (hasMain && x.nodeName === y.nodeName && x.childNodes.length === y.childNodes.length && live.childNodes.length === x.childNodes.length) {
            [].slice.call(y.attributes).forEach(function (t) { live.setAttribute(t.name, t.value); });
            for (var i = 0; i < x.childNodes.length; i++) if (!sync(live.childNodes[i], x.childNodes[i], y.childNodes[i], false)) return false;
            return true;
          }
          if (hasMain || !live) return false;
          if (live.contains && live.contains(doc.activeElement)) lost = true;
          if (top && x.nodeType === 1 && x.nodeName === y.nodeName) { [].slice.call(live.attributes).forEach(function (t) { live.removeAttribute(t.name); }); [].slice.call(y.attributes).forEach(function (t) { live.setAttribute(t.name, t.value); }); live.innerHTML = y.innerHTML; }
          else live.parentNode.replaceChild(doc.importNode(y, true), live);
          return true;
        };
        for (var i = 0; i < a.content.childNodes.length; i++) if (!sync(rootEl.childNodes[i], a.content.childNodes[i], b.content.childNodes[i], true)) return false;
        LAST = html;
        if (lost && sel) { var el = rootEl.querySelector(sel); if (el) el.focus(); }
      }
      if (SH) SH.afterDraw();
      wantParts(); return true;
    }
    // ---- franchise active (ft_franchise) : choisie dans la page Franchise, mémorisée ; aucune lecture sans elle ----
    // saisies en attente : une clé par franchise (ft_entries_v1_f12…). Les anciennes clés sans franchise vont à Montréal (sauf TO_ACTIVE).
    // phase 4b : Saison morte (ft_off_v1) est répartie entre Début de saison (Plafond), Résultats, Honneurs et Repêchage (connect/ft_nav.js, LEGACY_SPLIT)
    // ft_start_v1 (Situation initiale) : rattachée à une franchise depuis le 2026-12-15 ; avant, une seule clé servait à toutes les franchises
    var PENDING = ['ft_entries_v1', 'ft_events_v1', 'ft_pre_v1', 'ft_off_v1', 'ft_results_v1', 'ft_honors_v1', 'ft_draft_v1', 'ft_start_v1'], FKEY = 'ft_franchise';
    // ancienne clé sans franchise remise à la franchise active (pas à Montréal) : ses saisies peuvent venir de n'importe quelle franchise
    var TO_ACTIVE = ['ft_start_v1'];
    function sget(k) { try { return store.get(k); } catch (e) { return null; } }
    function sset(k, v) { try { store.set(k, v); } catch (e) { /* ignore */ } }
    function sdel(k) { try { if (store.remove) store.remove(k); else store.set(k, ''); } catch (e) { /* ignore */ } }
    function pendingKey(k, fid) { return PENDING.indexOf(k) >= 0 && fid != null ? k + '_f' + fid : k; }
    // saisies en attente : une écriture refusée (stockage plein) remonte à la page, qui l'affiche dans la barre d'état (connect/grid_input.js)
    function scopedStore(fid) { return { get: function (k) { return sget(pendingKey(k, fid)); }, set: function (k, v) { store.set(pendingKey(k, fid), v); }, remove: function (k) { sdel(pendingKey(k, fid)); }, franchiseId: fid }; }
    function migratePending(list, fid) {
      var mtl = list.filter(function (f) { return f.abbreviation === 'MTL'; })[0];
      PENDING.forEach(function (k) {
        var to = TO_ACTIVE.indexOf(k) >= 0 ? fid : mtl ? mtl.id : null; if (to == null) return;   // franchise active pas encore choisie : clé gardée telle quelle
        var v = sget(k); if (v && !sget(pendingKey(k, to))) sset(pendingKey(k, to), v); if (v) sdel(k);
      });
    }
    // anciennes saisies de Saison morte d'une franchise : réparties par onglet dans les clés des nouveaux groupes, puis l'ancienne clé est effacée
    function splitLegacy(list) {
      var N = root.FTNAV; if (!N) return;
      (list || []).forEach(function (f) {
        Object.keys(N.LEGACY_SPLIT).forEach(function (old) {
          var ok = pendingKey(old, f.id), v = sget(ok); if (!v) return;
          var parts = N.splitLegacy(old, v, function (k) { return sget(pendingKey(k, f.id)); }), done = true;
          Object.keys(parts).forEach(function (k) { try { store.set(pendingKey(k, f.id), JSON.stringify(parts[k])); } catch (e) { done = false; } });
          if (done) sdel(ok);
        });
        // résultats en attente de l'ancien Calendrier → Statistiques › Résultats des matchs (ft_nav.js:moveResults, une fois) ; ft_entries d'abord
        if (N.moveResults) { var pk = pendingKey('ft_pre_v1', f.id), ek = pendingKey('ft_entries_v1', f.id), mv = N.moveResults(sget(pk), sget(ek)); if (mv) { try { store.set(ek, mv.ent); store.set(pk, mv.pre); } catch (e) { /* stockage plein : on réessaiera à la prochaine ouverture */ } } }
      });
    }
    function urlFranchise() { try { var m = /[?&]franchise=(\d+)(&|$)/.exec(root.location.search); return m ? +m[1] : null; } catch (e) { return null; } }
    // franchise active (sb.js) ; anciennes saisies en attente rattachées à Montréal ; message clair s'il faut la choisir
    async function resolveFranchise() {
      // o.pickFranchise (page Franchise) : plusieurs franchises sans choix → page affichée sans franchise active, pour la choisir (2026-12-16)
      try { var r = await client.resolveFranchise(urlFranchise(), { allowPick: !!o.pickFranchise }); ui.franchises = r.list; migratePending(r.list, r.id); splitLegacy(r.list); return r.id; }
      catch (e) { if (e.list) { migratePending(e.list, null); splitLegacy(e.list); } if (e.code === 'FT_PICK_FRANCHISE' || e.code === 'FT_FRANCHISE_GONE') { var k = e.code === 'FT_PICK_FRANCHISE' ? 'sb.pick_franchise' : 'sb.franchise_gone', m = new Error(T(k)); m.ftKey = k; throw m; } throw e; }
    }
    function build(data) {
      data.labels = Object.assign({}, DATA0.labels || {}, data.labels || {});   // les libellés absents de la base gardent leur version intégrée
      var prev = app, a = o.makeApp(data, scopedStore(client.franchiseId())); if (SH && !prev) SH.applyTo(a, PANE); if (prev) { Object.assign(a.state, prev.state); if (a.sync && prev.sync) { a.sync.msg = prev.sync.msg; a.sync.level = prev.sync.level; a.sync.busy = prev.sync.busy; } } else a.state.lang = ui.lang;
      if (data && !data.league && DATA0.league) data.league = DATA0.league;     // format de la ligue intégré à la page
      var u = client.user(); a.sync.user = u ? (u.email || u.id) : null; app = a; ui.lang = a.state.lang; theme(data);
      ui.dataNow = data; ui.pv = false;
      ui.logo = ''; if (data.teams && data.franchise && data.franchise.code) { var mine = data.teams.filter(function (x) { return x.code === data.franchise.code; })[0]; if (mine && mine.logo) ui.logo = mine.logo; }
      if (data.franchise && data.franchise.code) { ui.team = data.franchise.code; sset('ft_team', ui.team); }
    }
    // ---- chargement : cache local d'abord (affichage immédiat), puis seules les tables dont la version a changé ----
    var CACHE = typeof FTCACHE !== 'undefined' ? FTCACHE : root.FTCACHE, cache = CACHE ? CACHE.make(o.cacheBackend) : null;
    var RAW = null, VERS = null;          // tables brutes affichées et leurs versions (data_version)
    function pageName() { try { return document.body.dataset.page || ''; } catch (e) { return ''; } }
    function userId() { var u = client.user(); return u ? (saved.url || o.cfg.url) + '|' + (u.id || u.email) : null; }     // clé du cache : projet + utilisateur (+ franchise)
    function apply(R, msgKey, params, level, quiet) {      // quiet : fiche déjà dessinée dès ses tables (ownShow), dessin discret
      var dA = pspan('assemblage'); var data = o.assemble(withFailed(R)); dA(); var dB = pspan('construction'); build(data); dB();
      app.sync.msg = fmt(msgKey, params); app.sync.level = level || 'ok'; app.sync.busy = false;
      var fav = (FTLIVE.activeFranchise(R) || {}).ui_locale;
      if (!hasStoredLang && LANGS.indexOf(fav) >= 0) { ui.lang = fav; app.state.lang = fav; ui.last = fav; }
      var FS = root.FTSEASON, sv = FS ? FS.save(store, client.franchiseId(), R) : null;   // résumé de la saison et index des joueurs (accueil, en-tête ; revue 4g)
      if (sv) { ui.season = sv.sum.season; if (SH && SH.setPlayers && sv.players) SH.setPlayers(sv.players); }
      ui.busy = false; var dR = pspan('rendu'); draw(null, quiet); dR();
    }
    function fmt(key, params) { return TX.fill(app.t(key), params); }
    function report(label) { var P = perfApi(); if (P) P.report(label, ui.t0); }
    function perfNow() { var P = perfApi(); return P && P.now ? P.now() : Date.now(); }
    function merge(base, fresh) {
      var R = Object.assign({}, base || {}); Object.keys(fresh).forEach(function (k) { R[k] = fresh[k]; });
      if (fresh.__optional_errors) Object.defineProperty(R, '__optional_errors', { value: fresh.__optional_errors, enumerable: false });   // erreurs de la dernière lecture (Fiches : listes illisibles)
      return R;
    }
    // vues qu'aucune page ne lit plus en entier (vues des fiches, lues fiche par fiche depuis le 2026-12-09) : retirées du cache des tables
    var UNREAD = {}; (root.FTLIVE ? root.FTLIVE.tableDefs() : []).forEach(function (d) { if (d.pages && !d.pages.length) UNREAD[d.name] = 1; });
    function save(fid) { if (cache && RAW) { var d = pspan('cache:écriture'); var t = {}; Object.keys(RAW).forEach(function (k) { if (k !== '__franchise_id' && k !== '__parts' && !UNREAD[k]) t[k] = RAW[k]; }); cache.write(userId(), fid, t, VERS).then(function () { d(); }); } }
    // fiches lues à la demande : entrée de cache à part (« <franchise>/parts »), écrite seule ; l'entrée des tables n'est jamais réécrite par une
    // fiche (une autre page a pu l'écrire entre-temps avec des versions plus récentes). Chaque fiche porte sa version : une fiche périmée est ignorée.
    var saveT = null;
    function partsKey(fid) { return fid + '/parts'; }
    function saveSoon(fid) { clearTimeout(saveT); saveT = setTimeout(function () { if (cache && RAW && RAW.__parts && client.franchiseId() === fid) cache.write(userId(), partsKey(fid), RAW.__parts, null); }, 800); }   // une écriture pour plusieurs fiches rapprochées

    // ---- parties lues à la demande (Fiches : une fiche à la fois, décision de Gabriel du 2026-12-09, dette n° 30) ----
    // app.needs() : clés des parties que l'onglet affiché demande ; RAW.__parts[page] = { v: version (data_version, « __part:<page> »), k: { clé: { vue: lignes } } },
    // gardé dans le cache local avec les tables (une fiche déjà vue s'affiche sans lecture) ; version changée : toutes les fiches sont relues à la demande.
    var PEND = {}, PFAIL = {}, PGEN = 0, SESSION = '';
    function partStore(page) {
      RAW.__parts = RAW.__parts || {};
      var want = VERS && VERS['__part:' + page] != null ? VERS['__part:' + page] : null, P = RAW.__parts[page];
      // version inconnue (data_version absente) : fiches gardées le temps du chargement de la page (SESSION), relues au suivant
      var ok = P && (want != null ? P.v === want : P.v == null && P.s === SESSION);
      if (!ok) { if (P && Object.keys(P.k || {}).length) PGEN++; P = RAW.__parts[page] = { v: want, s: SESSION, k: {} }; }
      if (PSTASH && PSTASH.gen === PGEN && PSTASH.page === page) { Object.keys(PSTASH.k).forEach(function (k) { P.k[k] = PSTASH.k[k]; }); PSTASH = null; saveSoon(client.franchiseId()); }   // fiches lues pendant le chargement des tables
      return P;
    }
    // fiches en échec : non énumérables (ni dans le cache ni dans les exports), lues par l'assembleur
    // avant l'assemblage : parties de la page présentes (même vides : l'assembleur sait alors que les fiches se lisent une à une)
    function withFailed(R) {
      var pg = pageName(), LV = root.FTLIVE; if (R === RAW && LV && LV.PARTS && LV.PARTS[pg]) partStore(pg);
      Object.defineProperty(R, '__parts_failed', { value: Object.assign({}, PFAIL), enumerable: false, configurable: true }); return R;
    }
    // « Réessayer » d'une fiche illisible (2026-12-09) : cette fiche seulement est relue (message de chargement, puis la fiche), sans relire
    // toutes les tables ; avant, tout était relu (rechargement complet, long sur un téléphone) et la fiche ne repartait qu'à la fin.
    // Faux (pas de données, chargement en cours, session expirée) : rechargement complet.
    function retryParts() {
      if (!app || !RAW || ui.busy || !client.signedIn() || (client.expired && client.expired()) || !Object.keys(PFAIL).length) return false;
      PFAIL = {}; applyParts(); return true;      // applyParts → draw → wantParts : la fiche affichée est relue
    }
    function applyParts() { var dA = pspan('assemblage (fiche)'); var data = o.assemble(withFailed(RAW)); dA(); build(data); draw(); }
    function wantParts() {
      if (!app || typeof app.needs !== 'function' || !RAW || ui.busy || !client.signedIn()) return;
      var page = pageName(), P = partStore(page), need = (app.needs() || []).filter(function (k) { return !P.k[k] && !PEND[k] && !PFAIL[k]; });
      if (need.length) fetchParts(page, need);
    }
    // lecture de fiches ; arrivées avant la fin du chargement des tables (lecture anticipée) : gardées dans PSTASH, reprises par partStore
    var PSTASH = null, EARLY = null;
    function fetchParts(page, need) {
      var fid = client.franchiseId(), gen = PGEN, t0 = ui.t0 != null ? ui.t0 : perfNow(), w0 = Date.now(); need.forEach(function (k) { PEND[k] = 1; });
      var later = function () { return !RAW || ui.busy; };
      FTLIVE.loadParts(client, page, need).then(function (got) {
        need.forEach(function (k) { delete PEND[k]; });
        if (client.franchiseId() !== fid) return;
        if (gen !== PGEN) { wantParts(); return; }     // versions changées ou rechargement pendant la lecture : fiche relue
        if (later()) { if (!PSTASH || PSTASH.gen !== gen) PSTASH = { gen: gen, page: page, k: {} }; Object.keys(got).forEach(function (k) { PSTASH.k[k] = got[k]; }); ownNow(gen); return; }
        var Q = partStore(page); Object.keys(got).forEach(function (k) { Q.k[k] = got[k]; });
        // fiche lue mais impossible à afficher (exception de l'assemblage ou du rendu) : erreur de la fiche avec « Réessayer », jamais
        // un message de chargement sans fin ; la cause dans la console
        var keep = anchor();
        try { applyParts(); keep(); } catch (x) {
          need.forEach(function (k) { delete Q.k[k]; PFAIL[k] = 1; });
          if (typeof console !== 'undefined' && console.error) console.error('[ft] fiche lue mais non affichée : ' + need.join(',') + ' — ' + (x && x.stack || x));
          try { applyParts(); } catch (x2) { /* l'erreur est déjà dans la console */ }
          return;
        }
        var Pf = perfApi(); if (Pf && Pf.report) Pf.report(page + ' (fiche)', t0); saveSoon(fid);
        if (Date.now() - w0 > 1000 && app && typeof app.partsDone === 'function') announce(app.partsDone(need));   // lecture longue : fin annoncée (maquette fiches_deux_temps)
      }, function (e) {
        need.forEach(function (k) { delete PEND[k]; }); if (gen !== PGEN) { wantParts(); return; }
        need.forEach(function (k) { PFAIL[k] = 1; });
        if (typeof console !== 'undefined' && console.warn) console.warn('[ft] fiche illisible : ' + need.join(',') + ' après ' + (Date.now() - w0) + ' ms — ' + (e && e.code ? e.code + ' ' : '') + (e && e.message ? e.message : e));
        if (!later() && client.franchiseId() === fid) applyParts(); else ownNow(gen);
      });
    }
    // fiche lue qui remplace le temps 1 (maquette fiches_deux_temps, 2026-12-10) : le rendu par innerHTML neutralise l'ancrage de défilement du
    // navigateur ; le premier titre de section visible (h2[id]) garde sa place à l'écran. En haut de la page (moins de 50 px défilés) : rien.
    function anchor() {
      var doc = root.document, none = function () {};
      if (!doc || !rootEl.querySelectorAll || !root.getComputedStyle || !(root.scrollY >= 50)) return none;
      var cs = root.getComputedStyle(doc.documentElement), top = (parseFloat(cs.getPropertyValue('--ft-top-h')) || 0) + (parseFloat(cs.getPropertyValue('--ft-tabs-h')) || 0);   // sous l'en-tête et la rangée d'onglets collée
      var h = [].slice.call(rootEl.querySelectorAll('h2[id]')).filter(function (x) { return x.getBoundingClientRect().top >= top; })[0]; if (!h) return none;
      var id = h.id, y = h.getBoundingClientRect().top;
      return function () { var n = doc.getElementById(id); if (!n) return; var d = n.getBoundingClientRect().top - y; if (Math.abs(d) >= 1) root.scrollBy(0, d); };
    }
    // annonce polie dans la zone commune #ft-live (hors de #app, créée comme connect/ft_shell.js si absente)
    function announce(txt) {
      var doc = root.document; if (!txt || !doc || !doc.body || typeof doc.getElementById !== 'function') return;
      var el = doc.getElementById('ft-live'); if (!el) { el = doc.createElement('div'); el.id = 'ft-live'; el.className = 'vh'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); doc.body.appendChild(el); }
      el.textContent = ''; setTimeout(function () { el.textContent = txt; }, 60);
    }
    // lecture anticipée (chargement sans cache) : dès que les tables de FTLIVE.PARTS[page].early sont lues, une application provisoire (mêmes règles
    // de choix du joueur : choix gardés, lien ?pid=, joueur par défaut, onglet de la coquille) donne les fiches à lire, en parallèle des autres tables
    function early(Rp, page) {
      var LV = root.FTLIVE, E = LV && LV.PARTS && LV.PARTS[page]; if (!E || !E.early || EARLY === PGEN || !E.early.every(function (n) { return Array.isArray(Rp[n]); })) return;
      EARLY = PGEN;
      try {
        var fid = client.franchiseId(), R0 = Object.assign({}, Rp, { label: Rp.label || [], __franchise_id: fid, __parts: {} }); R0.__parts[page] = { v: null, k: {} };
        var a = o.makeApp(o.assemble(R0), scopedStore(fid)); if (app) Object.assign(a.state, app.state); else if (SH) SH.applyTo(a, PANE);   // comme build()
        if (typeof a.needs !== 'function') return;
        var need = (a.needs() || []).filter(function (k) { return !PEND[k] && !PFAIL[k] && !(PSTASH && PSTASH.gen === PGEN && PSTASH.k[k]); }); if (need.length) fetchParts(page, need);   // fiche déjà lue ou en échec (guess) : pas relue
      } catch (e) { /* lecture ordinaire après le chargement (wantParts) */ }
    }
    // ---- fiche dessinée dès SES tables (1re visite sans cache ; lot de la décision « Fiches plus rapides », maquette fiches_deux_temps, 2026-12-10) ----
    // FTLIVE.PARTS[page].own lues (loadAll les lit en premier, opts.first) et versions connues : la page est construite et dessinée sur ces tables
    // (temps 1 ; fiche complète si sa partie est déjà là), le reste du cache commun continue en arrière-plan (panneau « occupé » comme pendant la
    // vérification du cache) ; à la fin, apply() redessine sans toucher à la fiche (quietDraw). Partie arrivée moins de OWN_WAIT ms après les
    // tables : fiche complète directement, sans temps 1 (pas de clignotement des cadres, recommandation de la maquette).
    var OWN_WAIT = 150, OWN = null;      // OWN : { gen, page, R, v (versions : { v }), timer, shown }
    function ownStart(page) { var E = root.FTLIVE && FTLIVE.PARTS && FTLIVE.PARTS[page]; OWN = !app && E && E.own ? { gen: PGEN, page: page, R: null, v: null, timer: null, shown: false } : null; return OWN ? E.own : null; }
    function ownTables(Rp) {
      if (!OWN || OWN.gen !== PGEN || OWN.shown || OWN.timer || !OWN.v) return;
      if (Rp) OWN.R = Rp; var R = OWN.R; if (!R || !FTLIVE.PARTS[OWN.page].own.every(function (n) { return Array.isArray(R[n]); })) return;
      if (!Object.keys(PEND).length) { ownShow(); return; }      // aucune fiche en lecture (lecture anticipée impossible) : tout de suite
      OWN.timer = setTimeout(ownShow, OWN_WAIT);
    }
    // partie arrivée (ou en échec) pendant le chargement : fiche dessinée sans attendre la fin du délai
    function ownNow(gen) { if (OWN && OWN.gen === gen && OWN.timer && !OWN.shown && !Object.keys(PEND).length) ownShow(); }
    function ownShow() {
      if (!OWN || OWN.shown || OWN.gen !== PGEN || app) return; clearTimeout(OWN.timer); OWN.shown = true;
      var d = pspan('fiche : dessin dès ses tables'), R = OWN.R, fid = client.franchiseId();
      try {
        RAW = R; RAW.__franchise_id = fid; VERS = OWN.v.v;
        build(o.assemble(withFailed(RAW))); app.sync.busy = true; app.sync.msg = '';
        var f = FTLIVE.activeFranchise(R) || {}, FS = root.FTSEASON;
        if (!hasStoredLang && LANGS.indexOf(f.ui_locale) >= 0) { ui.lang = f.ui_locale; app.state.lang = f.ui_locale; ui.last = f.ui_locale; }   // comme apply()
        if (FS) { ui.season = FS.current({ current: f.current_season_start_year, first: f.first_season_start_year }); if (SH && SH.setPlayers) SH.setPlayers(FS.playersIndex(R)); }   // mêmes valeurs que FS.save à la fin : en-tête inchangé
        ui.busy = false; draw(); d();
      } catch (e) { d('erreur'); RAW = null; VERS = null; app = null; ui.busy = true; if (typeof console !== 'undefined' && console.error) console.error(e); }   // dessin ordinaire à la fin du chargement
    }
    // fiche supposée d'après l'adresse et les choix gardés (o.guessParts : Fiches), lue en tête de file, avant les tables ; onglet de la coquille
    function guess(page, fid) {
      try { var st = {}; if (SH) SH.applyTo({ state: st }, PANE); var need = (o.guessParts(st, fid) || []).filter(function (k) { return !PEND[k]; }); if (need.length) fetchParts(page, need); }
      catch (e) { /* lecture anticipée ordinaire (early) */ }
    }
    async function versions(fid) { var d = pspan('versions'); try { var v = await FTLIVE.loadVersions(client, fid); d(v ? Object.keys(v).length + ' tables' : 'absent'); return v; } catch (e) { d('erreur'); return null; } }
    // lecture facultative en échec (délai dépassé, droit manquant) : sa version n'est pas gardée, donc le cache ne garde pas la liste vide
    // et la table est relue au prochain chargement (révision 4e, 2026-11-27 : sommets personnels restés vides après un échec)
    function forgetFailed(R) { if (VERS && R && R.__optional_errors) R.__optional_errors.forEach(function (e) { delete VERS[e.name]; }); }
    // relit les tables dont la version a changé (toutes si data_version est absente) ; retourne le nombre de tables relues
    async function refresh(fid, fresh, label) {
      // tables de CETTE page seulement (les vues des fiches ne sont lues que par la page Fiches) ; les versions des autres tables restent
      // celles du cache, pour que la page qui les lit les relise si elles ont changé entre-temps
      var pg = pageName(), names = FTLIVE.tableDefs().filter(function (x) { return !x.pages || x.pages.indexOf(pg) >= 0; }).map(function (x) { return x.name; }), need = CACHE ? CACHE.changed(VERS, fresh, names) : names;
      if (fresh) { var next = Object.assign({}, VERS || {}); names.concat(['__part:' + pg]).forEach(function (n) { if (n in fresh) next[n] = fresh[n]; else delete next[n]; }); VERS = next; } else VERS = fresh;
      if (need.length) { var R2 = await FTLIVE.loadAll(client, null, { page: pageName(), only: need }); RAW = merge(RAW, R2); RAW.__franchise_id = fid; forgetFailed(R2); apply(RAW, 'sb.cache_updated', [need.length]); report(label); }
      else { if (app) { app.sync.msg = fmt('sb.cache_fresh'); app.sync.level = 'ok'; app.sync.busy = false; } draw(); }
      save(fid); return need.length;
    }
    async function loadLive(force) {
      if (ui.t0 == null) ui.t0 = perfNow();          // début du chargement (déjà fixé au clic sur « Connexion »)
      try { return await loadLive0(force); } finally { ui.t0 = null; }
    }
    async function loadLive0(force) {
      PFAIL = {}; PGEN++; SESSION = Date.now().toString(36) + Math.random().toString(36).slice(2);      // « Réessayer » / « Recharger » : les fiches en échec sont relues ; une lecture de fiche en cours est ignorée
      ui.busy = true; ui.error = ''; if (app) { app.sync.busy = true; app.sync.msg = ''; } draw();
      var page = pageName();
      try {
        var stored = client.storedFranchise(), shown = false, cached = null;
        // 1. cache de la franchise mémorisée : affichage immédiat, vérifié ensuite
        if (!force && cache && cache.enabled && stored != null) {
          var dc = pspan('cache:lecture'), cp = await Promise.all([cache.read(userId(), stored), cache.read(userId(), partsKey(stored))]); cached = cp[0]; dc(cached ? 'trouvé' : 'absent');
          if (cached && cp[1]) cached.tables.__parts = cp[1].tables;     // fiches déjà vues (validées par leur version : partStore)
          // cache sans toutes les tables de CETTE page (ex. vues des fiches, jamais lues par une autre page) : pas d'affichage d'une page incomplète,
          // qui conclurait « vues absentes » (Fiches : « Impossible de lire les fiches ») ; écran de chargement, puis refresh lit les tables manquantes
          if (cached) {
            var own = FTLIVE.tableDefs().filter(function (x) { return !x.pages || x.pages.indexOf(page) >= 0; }), whole = own.every(function (x) { return x.name in cached.tables; });
            client.setFranchise(stored); RAW = cached.tables; RAW.__franchise_id = stored; VERS = cached.versions; shown = true;
            if (whole) { apply(RAW, 'sb.cache_stale', null, 'warn'); app.sync.busy = true; report(page + ' (cache)'); }
          }
        }
        // 2. franchise active et versions, en parallèle (la franchise mémorisée est presque toujours la bonne)
        var vp = shown ? versions(stored) : null, fid = await resolveFranchise();
        if (shown && fid !== stored) { shown = false; RAW = null; VERS = null; }
        // 3. tables à lire : celles qui ont changé depuis le cache, sinon toutes. Sans cache, les versions sont demandées
        // juste avant les tables (en tête de file) : une écriture entre les deux ne fait que provoquer une relecture de plus.
        if (shown) await refresh(fid, await vp, page);
        else {
          vp = fid == null ? Promise.resolve(null) : versions(fid);
          var own = ownStart(page); if (own) vp.then(function (v) { if (OWN) { OWN.v = { v: v }; ownTables(null); } });
          if (own && fid != null && typeof o.guessParts === 'function') guess(page, fid);       // fiche lue avant les tables (adresse, choix gardés)
          var R = await FTLIVE.loadAll(client, function (i, n, name, Rp) { ui.progress = i + '/' + n; if (!app) draw(); if (Rp) { early(Rp, page); ownTables(Rp); } }, { page: page, first: own });
          var quiet = !!(OWN && OWN.shown && app); if (OWN) clearTimeout(OWN.timer); OWN = null;
          RAW = R; VERS = await vp; if (VERS) { var vk = {}; Object.keys(VERS).forEach(function (n) { if (n in R || n === '__part:' + page) vk[n] = VERS[n]; }); VERS = vk; } forgetFailed(R);   apply(R, 'sb.connected', null, null, quiet); report(page); save(fid);   // versions gardées : celles des tables lues seulement (une autre page lira les siennes)
        }
      } catch (e) {
        if (OWN) { clearTimeout(OWN.timer); OWN = null; }
        if (e.code === 'FT_SESSION_EXPIRED') { e.ftKey = 'sb.session_expired'; e.message = T('sb.session_expired'); }   // dette n° 16 : message clair, saisies gardées
        if (e.code === 'FT_TIMEOUT') { e.ftKey = 'sb.timeout'; e.message = T('sb.timeout'); }   // lecture abandonnée après le délai (sb.js) : « Réessayer » (2026-12-08)
        ui.errKey = e.ftKey || null; ui.error = e.ftKey ? e.message : T('sb.failed', [e.message]); if (app) { app.sync.msg = ui.error; app.sync.level = 'bad'; app.sync.busy = false; }
        ui.busy = false; draw(); report(page);
      }
    }
    // après un envoi : les triggers ont changé la version des tables touchées ; seules celles-ci sont relues, le cache suit
    // « Commencer la saison S+1 » (revue 4g) : une ligne de franchise, filtrée sur l'ancienne saison (deux onglets ouverts : un seul passage)
    var ADV = false;   // passage automatique à S+1 en cours (afterPush)
    async function advanceSeason() {
      var fid = client.franchiseId(), S = ui.season; if (fid == null || S == null || !client.signedIn()) return false;
      var d0 = ((FTLIVE.activeFranchise(RAW || {}) || {}).current_game_date) || '', d1 = (S + 1) + '-09-16';   // début de la saison S+1 (frontière du 16 septembre, 2026-12-13)
      try { await client.patch('franchise', 'id=eq.' + fid + '&current_season_start_year=eq.' + S, { current_season_start_year: S + 1, current_game_date: d0 > d1 ? d0 : d1 }); await afterPush(); }
      catch (e) { return false; }
      return ui.season === S + 1;
    }
    async function afterPush() {
      var fid = client.franchiseId(); if (fid == null || !RAW) return;
      // le message de l'envoi (« N ligne(s) envoyée(s) », avertissement) reste affiché : la relecture qui suit ne le remplace pas
      // par « cache mis à jour » (campagne de tests 2026-12-13, parcours de bout en bout)
      var keep = app && app.sync.msg ? { msg: app.sync.msg, level: app.sync.level } : null;
      try { await refresh(fid, await versions(fid), pageName() + ' (après envoi)'); } catch (e) { /* l'envoi a réussi : le prochain chargement relira la base */ }
      // saisie envoyée datée du 16 septembre S+1 ou après : la franchise passe à S+1 sans clic (FTSEASON.started ; décision du 2026-12-13).
      // Seulement après un envoi : une simple navigation n'écrit jamais dans la base.
      // un seul passage par envoi (ADV) : advanceSeason relit la base par afterPush ; une relecture en échec ne relance pas de passage
      var FSN = root.FTSEASON; if (!ADV && FSN && FSN.started && ui.season != null && client.signedIn() && FSN.started(RAW, ui.season)) { ADV = true; try { await advanceSeason(); } finally { ADV = false; } }
      if (keep && app && app.sync.level !== 'bad') { app.sync.msg = keep.msg; app.sync.level = keep.level; app.sync.busy = false; draw(); }
    }
    function fail(e) { ui.error = e && e.code === 'FT_SESSION_EXPIRED' ? T('sb.session_expired') : T('sb.failed', [e.message]); if (app) { app.sync.msg = ui.error; app.sync.level = 'bad'; app.sync.busy = false; } draw(); }
    rootEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.dataset.ulang) { ui.lang = b.dataset.ulang; draw(); return; }
      if (b.dataset.themeSet) { sset('ft_theme', b.dataset.themeSet); TX.applyTheme(sget); draw('.ft-theme'); return; }
      var act = b.dataset.sb; if (!act) return;
      if (act === 'login') {
        ui.t0 = perfNow(); var em = document.getElementById('sb-email').value.trim(), pw = document.getElementById('sb-pw').value; ui.busy = true; ui.error = ''; if (app) app.sync.busy = true; draw();
        client.signIn(em, pw).then(function () { return loadLive(); }).catch(function (err) { ui.busy = false; fail(err); });
      } else if (act === 'logout') {
        client.signOut(); if (DATA0.__lite) app = null; else { app.sync.user = null; app.sync.msg = ''; } draw();
      } else if (act === 'pull') { if (b.dataset.parts && retryParts()) return; loadLive(true); }
      else if (act === 'push' && app) { app.sync.busy = true; draw(); app.doPush(client).then(function (okPush) { if (client.expired && client.expired()) { app.sync.msg = T('sb.session_expired'); app.sync.level = 'bad'; } draw(); if (okPush !== false) return afterPush(); }); }
    }, true);
    // Entrée dans le formulaire de connexion : même action que le bouton (revue 4g)
    rootEl.addEventListener('submit', function (e) { var f = e.target; if (!f || !f.hasAttribute || !f.hasAttribute('data-sb-form')) return; e.preventDefault(); var b = f.querySelector('[data-sb="login"]'); if (b) b.click(); }, true);
    var api = {
      app: function () { return app; }, draw: draw, client: client, reload: loadLive, afterPush: afterPush, advanceSeason: advanceSeason, franchises: function () { return ui.franchises || []; },
      start: function () {
        var sf = client.storedFranchise(); if (sf != null) splitLegacy([{ id: sf }]);     // avant la construction de l'application (qui lit ses saisies)
        TX.applyTheme(sget); theme(DATA0); if (!DATA0.__lite) { var dB = pspan('construction (intégrée)'); build(DATA0); dB(); }
        if (needLabels()) loadLabels();          // page hébergée : libellés de repli (fichier partagé), sans bloquer l'affichage depuis le cache
        var dR = pspan(DATA0.__lite ? 'rendu (connexion)' : 'rendu (intégré)'); draw(); dR();
        if (!client.signedIn()) { var P = perfApi(); if (P) P.report('sans session'); }
        if (client.signedIn()) loadLive();
      }
    };
    if (SH) SH.addHost(PANE, api);
    return api;
  }
  var api = { run: run, onColor: onColor, HEX: HEX, lum: lum, contrast: contrast, mixHex: mixHex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTLM = api;
})(typeof window !== 'undefined' ? window : this);

;/* Aide en contexte des écrans de saisie (entry, events, preseason, offseason, setup, history_edit) : composant commun ;
   bind sert aussi aux blocs « Comment lire » des pages de consultation (Fiches, Records).
   FTHELP.html(o) rend l'aide d'un écran (chaîne HTML insérée par le rendu de la page) ;
   FTHELP.bind(rootEl) branche une fois les boutons (délégation : survit au remplacement d'innerHTML) ; ouvrir ou fermer ne redessine pas la page.
   Mémorisation : localStorage « ft_help_<écran> » = JSON {"open": bool, "<bloc>": bool, …}, par exemple ft_help_entry = {"open":false,"common":false}.
   Lecture tolérante (valeur absente ou illisible = valeurs par défaut), écriture dans try/catch ; stockage refusé = état gardé en mémoire pour la séance.
   Jamais de fenêtre modale : le panneau s'ouvre dans la page, au-dessus de la grille. Maquette validée : docs/maquettes/aide_saisie.html. */
(function (root) {
  var LS = (root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null)).localStore();
  var MEM = {};
  var MARK = /\[(?:À COMPLÉTER|TO COMPLETE)[^\]]*\]/g;
  var PEN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M10.5 2.5l3 3-8 8H2.5v-3z M9 4l3 3"/></svg>';
  var ICON = '<svg class="help-ic" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M7.6 7.7a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6"/><circle cx="10" cy="14.6" r="1.1" fill="currentColor"/></svg>';
  var CHEV = '<svg class="help-chev" viewBox="0 0 10 10" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M1.5 3.5 5 7l3.5-3.5"/></svg>';
  function sk(screen) { return 'ft_help_' + screen; }
  function load(screen) { var o = null; try { o = JSON.parse(LS.get(sk(screen)) || 'null'); } catch (e) { o = null; } return o && typeof o === 'object' ? o : {}; }
  function state(screen, defaults) {
    var o = load(screen), m = MEM[screen] || {}, out = {};
    Object.keys(defaults).forEach(function (k) { out[k] = typeof m[k] === 'boolean' ? m[k] : typeof o[k] === 'boolean' ? o[k] : defaults[k]; });
    return out;
  }
  function save(screen, part, val) {
    (MEM[screen] = MEM[screen] || {})[part] = val;
    var o = load(screen); o[part] = val; return LS.set(sk(screen), JSON.stringify(o));
  }
  // texte d'un libellé : échappé ; marqueurs « [À COMPLÉTER …] » repérables ; option lead = début en gras jusqu'au premier « : » hors crochets
  function text(s, esc, lead) {
    var h = esc(s);
    if (lead) {
      var re = /\s?:\s/g, m, depth;
      while ((m = re.exec(h))) { depth = (h.slice(0, m.index).match(/\[/g) || []).length - (h.slice(0, m.index).match(/\]/g) || []).length; if (depth <= 0) break; }
      if (m && m.index > 0 && m.index < 140) h = '<span class="help-lead">' + h.slice(0, m.index) + '</span>' + h.slice(m.index);
    }
    return h.replace(MARK, function (x) { return '<mark class="help-todo">' + PEN + x + '</mark>'; });
  }
  function list(items, o, cls, lead) {
    return '<' + (cls ? 'ol class="' + cls + '"' : 'ul') + '>' + items.map(function (k) { return '<li>' + text(o.t(k), o.esc, lead) + '</li>'; }).join('') + '</' + (cls ? 'ol' : 'ul') + '>';
  }
  /* o.top = {h, items, lead, link: {href, text} (lien externe, nouvel onglet)} : bande courte au-dessus des colonnes (facultative)
     o = { screen, prefix ('entry.'), t, esc, defaults {open, common}, summary (HTML, facultatif), chip (texte, facultatif), note (clé, facultatif),
           cols: [[{h: clé, items: [clés], ordered: bool, lead: bool}, …], …], common: [clés] } */
  function html(o) {
    var s = state(o.screen, o.defaults), id = 'help-' + o.screen, P = o.prefix, e = o.esc;
    var tg = '<button type="button" class="help-tg" data-help-tg="open" aria-expanded="' + s.open + '" aria-controls="' + id + '" data-show="' + e(o.t(P + 'help_show')) + '" data-hide="' + e(o.t(P + 'help_hide')) + '">' +
      ICON + '<span class="help-tl">' + e(o.t(P + (s.open ? 'help_hide' : 'help_show'))) + '</span>' + CHEV + '</button>';
    var cols = o.cols.map(function (col) {
      return '<div class="help-col">' + col.map(function (sec) { return '<h4 class="help-sh">' + e(o.t(sec.h)) + '</h4>' + list(sec.items, o, sec.ordered ? 'help-steps' : '', sec.lead); }).join('') + '</div>';
    }).join('');
    var more = o.common && o.common.length ? '<div class="help-more"><button type="button" class="help-tg sub" data-help-tg="common" aria-expanded="' + s.common + '" aria-controls="' + id + '-common">' + CHEV +
      '<span>' + e(o.t(P + 'help_h_common')) + '</span><span class="help-n">' + o.common.length + '</span></button>' +
      '<ul class="help-common" id="' + id + '-common"' + (s.common ? '' : ' hidden') + '>' + o.common.map(function (k) { return '<li>' + text(o.t(k), e, false) + '</li>'; }).join('') + '</ul></div>' : '';
    return '<div class="help" data-help="' + e(o.screen) + '"><div class="help-bar">' + (o.summary ? '<p class="note muted help-sum">' + o.summary + '</p>' : '') + tg + '</div>' +
      '<section class="help-body" id="' + id + '" aria-labelledby="' + id + '-h"' + (s.open ? '' : ' hidden') + '>' +
      '<h3 class="help-h" id="' + id + '-h">' + e(o.t(P + 'help_title')) + (o.chip ? '<span class="help-chip">' + e(o.chip) + '</span>' : '') + '</h3>' +
      (o.top ? '<div class="help-top"><h4 class="help-sh">' + e(o.t(o.top.h)) + '</h4><ul class="help-inline">' + o.top.items.map(function (k) { return '<li>' + text(o.t(k), e, o.top.lead) + '</li>'; }).join('') + (o.top.link ? '<li><a class="ft-ext" href="' + e(o.top.link.href) + '" target="_blank" rel="noopener">' + e(o.top.link.text) + '</a></li>' : '') + '</ul></div>' : '') +
      (o.note ? '<p class="help-note">' + text(o.t(o.note), e, true) + '</p>' : '') +
      '<div class="help-cols">' + cols + '</div>' + more + '</section></div>';
  }
  // Ouverture/fermeture sans redessiner la page : le focus reste sur le bouton (Entrée et Espace natifs du <button>).
  function bind(rootEl, onChange) {
    rootEl.addEventListener('click', function (ev) {
      // bouton hors de l'aide qui l'ouvre (état vide du Cap mort de départ) : ouvre le panneau et y met le focus
      var op = ev.target.closest && ev.target.closest('button[data-help-open]');
      if (op && rootEl.querySelector) { var tg = rootEl.querySelector('.help .help-tg[data-help-tg="open"]'); if (tg) { if (tg.getAttribute('aria-expanded') !== 'true') tg.click(); var hh = rootEl.querySelector('.help .help-h'); if (hh) { hh.setAttribute('tabindex', '-1'); hh.focus(); } } return; }
      var b = ev.target.closest && ev.target.closest('button[data-help-tg]'); if (!b || typeof b.getAttribute !== 'function' || !b.closest) return;   // cible sans élément réel (simulateur de page) : ignorée
      var box = b.closest('.help'), part = b.getAttribute('data-help-tg'), open = b.getAttribute('aria-expanded') !== 'true', panel = document.getElementById(b.getAttribute('aria-controls'));
      b.setAttribute('aria-expanded', String(open));
      if (b.dataset.show) b.querySelector('.help-tl').textContent = open ? b.dataset.hide : b.dataset.show;
      if (panel) { panel.hidden = !open; panel.classList.toggle('help-anim', open); }
      save(box.getAttribute('data-help'), part, open);
      if (onChange) onChange();
    });
  }
  var api = { html: html, bind: bind, state: state, save: save, text: text };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTHELP = api;
})(typeof window !== 'undefined' ? window : this);

;/* Question « Même joueur ? » (joueurs homonymes) : composant commun aux pages (maquette docs/maquettes/homonymes.html, validée le 2026-11-17).
   Aucun texte en dur : t(key) et esc(s) viennent de la page. Règle (migration 71) : même groupe et même nom simplifié (hrNorm),
   joueurs historiques compris. Sélecteurs stables : encadré #homo-<ref> ; boutons button[data-homo=yes|no|undo][data-ref][data-id] ;
   date (Historique) input.cell.date[data-homo=birth][data-ref]. */
(function (root) {
  var N = root.FTNAMES || (typeof require !== 'undefined' ? require('./ft_names.js') : null);
  var TX = root.FTTEXT || (typeof require !== 'undefined' ? require('./ft_text.js') : null);
  var PC = root.FTPC || (typeof require !== 'undefined' ? require('./player_combo.js') : null);
  var FS = root.FTSEASON || (typeof require !== 'undefined' ? require('./ft_season.js') : null);
  var FTHOMO = (function () {
    var IC = PC.IC, fill = TX.fill, sl = FS.label;   // icônes des états d'un joueur (connect/player_combo.js)
    // années de carrière avec la franchise, historique compris : forme longue de l'Historique (décision de Gabriel)
    function career(c) { return c.first_season == null ? '' : c.first_season === c.last_season ? sl(c.first_season) : sl(c.first_season) + ' – ' + sl(c.last_season); }
    function born(c, t) { return c.birth_date ? fill(t('ui.homonym_born'), [String(c.birth_date).slice(0, 4)]) : ''; }
    // étiquette de liste (select, datalist) : seulement si un autre joueur porte le même nom, quel que soit le groupe
    function listLabel(p, t) { var g = t('pc.' + p.position_group), x = career(p) || born(p, t); return x ? fill(t('ui.homonym_list'), [p.full_name, g, x]) : fill(t('ui.homonym_list_plain'), [p.full_name, g]); }
    function candText(c, t) {
      return fill(t('ui.homonym_cand'), [c.full_name, t('pc.' + c.position_group), born(c, t) || t('ui.homonym_born_unknown'), career(c) || t('ui.homonym_career_none'), t(c.origin === 'historical' ? 'hist.src_hist' : 'hist.src_game')]);
    }
    function candHTML(c, o, esc, t) {
      var parts = candText(c, t).split(' · '), id = 'homo-' + o.ref + '-c' + c.id;
      return '<li class="homo-cand"><span class="homo-who" id="' + id + '"><b>' + esc(parts[0]) + '</b><span class="homo-meta"> · ' + esc(parts.slice(1).join(' · ')) + '</span></span>' +
        '<button type="button" class="homo-btn yes" data-homo="yes" data-ref="' + o.ref + '" data-id="' + c.id + '" aria-describedby="' + id + '">' + IC.ok + esc(t(o.yesKey || 'ui.homonym_yes')) + '</button></li>';
    }
    /* o = { ref, name, group, cands:[…], answer: null | { yes: id } | 'no', birthErr: clé val.* | null, birthErrP:[…], refused: bool, dateField: { value } | null, jumpHint: bool,
         yesKey: libellé du bouton Oui (défaut ui.homonym_yes), yesErr / yesErrP: « Oui » impossible (clé val.*, ex. joueur déjà dans l'effectif) } */
    function boxHTML(o, esc, t) {
      var id = 'homo-' + o.ref, undo = '<button type="button" class="homo-btn undo" data-homo="undo" data-ref="' + o.ref + '">' + esc(t('ui.homonym_change')) + '</button>';
      if (o.answer && o.answer.yes != null) {
        var c = o.cands.filter(function (x) { return x.id === o.answer.yes; })[0];
        if (o.yesErr) return '<div class="homo done other er" id="' + id + '" tabindex="-1" role="group" aria-label="' + esc(t('ui.homonym_q')) + '"><p class="homo-msg er" id="' + id + '-m" role="alert">' + IC.err + '<span>' + esc(fill(t(o.yesErr), o.yesErrP || [])) + '</span></p>' + undo + '</div>';
        return '<div class="homo done ok" id="' + id + '" tabindex="-1" role="group" aria-label="' + esc(t('ui.homonym_q')) + '"><p class="homo-msg ok">' + IC.ok + '<span>' + esc(fill(t('ui.homonym_yes_done'), [listLabel(c, t)])) + '</span></p>' + undo + '</div>';
      }
      if (o.answer === 'no') {
        var er = o.birthErr, dateF = o.dateField ? '<label class="homo-date' + (er ? ' err' : '') + '">' + esc(t('picks.col_birth')) + '<input class="cell date" data-homo="birth" data-ref="' + o.ref + '" value="' + esc(o.dateField.value || '') + '" placeholder="' + esc(t('ui.date_ph')) + '" autocomplete="off" inputmode="numeric"' + (er ? ' aria-invalid="true"' : '') + ' aria-describedby="' + id + '-m"></label>' : '';
        return '<div class="homo done other' + (er ? ' er' : '') + '" id="' + id + '" tabindex="-1" role="group" aria-label="' + esc(t('ui.homonym_q')) + '"><span class="homo-tag">' + esc(t('ui.homonym_other_tag')) + '</span>' + dateF +
          '<p class="homo-msg' + (er ? ' er' : '') + '" id="' + id + '-m">' + (er ? IC.err : '') + '<span>' + esc(er ? fill(t(er), o.birthErrP || []) : t('ui.homonym_birth_req')) + '</span></p>' + undo + '</div>';
      }
      var many = o.cands.length > 1, intro = many ? fill(t('ui.homonym_intro_n'), [o.name, t('ui.homonym_grp_' + o.group), o.cands.length]) : fill(t('ui.homonym_intro'), [o.name, t('ui.homonym_grp_' + o.group)]);
      return '<div class="homo appear' + (o.refused ? ' er' : '') + '" id="' + id + '" tabindex="-1" role="group" aria-labelledby="' + id + '-q">' +
        '<p class="homo-q" id="' + id + '-q">' + IC.warn + '<span><b>' + esc(t('ui.homonym_q')) + '</b>' + esc(intro) + '</span></p>' +
        '<ul class="homo-list">' + o.cands.map(function (c) { return candHTML(c, o, esc, t); }).join('') + '</ul>' +
        (o.refused ? '<p class="homo-msg er" role="alert">' + IC.err + '<span>' + esc(fill(t('val.homonym_rename'), [o.name])) + '</span></p>' : '') +
        '<div class="homo-foot"><button type="button" class="homo-btn no" data-homo="no" data-ref="' + o.ref + '">' + IC.nw + esc(t('ui.homonym_no')) + '</button>' +
        (o.jumpHint ? '<span class="homo-key">' + esc(t('ui.homonym_jump')) + '</span>' : '') + '</div></div>';
    }
    // ---- recherche locale (même règle que la base, migration 71 : même groupe, même nom simplifié, joueurs historiques compris) ----
    // players : [{ id, full_name, position_group, origin, birth_date, first_season, last_season }]
    function norm(x) { return N.hrNorm(N.cleanName(x)); }
    function find(players, name, group, excludeId) {
      var k = norm(name); if (!k || !group) return [];
      return (players || []).filter(function (p) { return p.id !== excludeId && p.position_group === group && norm(p.full_name) === k; })
        .sort(function (a, b) { return (b.last_season || 0) - (a.last_season || 0) || a.id - b.id; });
    }
    // étiquettes de liste : seulement pour un nom porté par plusieurs joueurs, quel que soit le groupe → { id: « Nom (D · 2026-27 – 2030-31) » }
    function labels(players, t) {
      var by = {}, out = {}; (players || []).forEach(function (p) { var k = norm(p.full_name); if (k) (by[k] = by[k] || []).push(p); });
      Object.keys(by).forEach(function (k) { if (by[k].length > 1) by[k].forEach(function (p) { out[p.id] = listLabel(p, t); }); });
      return out;
    }
    // réponse attendue pour une ligne : candidats sans réponse → 'ask' ; Oui → 'yes' ; Non → 'no' ; aucun candidat → ''
    // ans : { yes: id } | { no: [ids] } | null ; une réponse « Non » vaut pour les candidats connus au moment de la réponse
    function status(cands, ans) {
      if (!cands.length) return '';
      if (ans && ans.yes != null && cands.some(function (c) { return c.id === ans.yes; })) return 'yes';
      if (ans && ans.no && cands.every(function (c) { return ans.no.indexOf(c.id) >= 0; })) return 'no';
      return 'ask';
    }
    // même date de naissance qu'un candidat : refus (décision du 2026-11-17)
    function sameBirth(cands, birth) { return birth ? cands.filter(function (c) { return c.birth_date && String(c.birth_date).slice(0, 10) === birth; })[0] || null : null; }
    // clavier : Alt+↓ depuis une case de la ligne → première réponse de l'encadré qui suit ; Échap dans l'encadré → première case de la ligne
    function bindKeys(rootEl) {
      if (!rootEl || typeof rootEl.addEventListener !== 'function') return;
      rootEl.addEventListener('keydown', function (e) {
        var el = e.target; if (!el || !el.closest) return;
        if (e.altKey && e.key === 'ArrowDown') {
          var tr = el.closest('tr'), nx = tr && tr.nextElementSibling; if (!nx || !/\b(homo-row|npx-row)\b/.test(nx.className)) return;
          var b = nx.querySelector('.homo button') || nx.querySelector('.homo'); if (b) { e.preventDefault(); e.stopPropagation(); b.focus(); }
        } else if (e.key === 'Escape' && el.closest('.homo')) {
          var row = el.closest('tr'), pv = row && row.previousElementSibling, c = pv && (pv.querySelector('.cell[data-c="first"], .cell[data-c$="pname"], .cell.nm-in') || pv.querySelector('.cell')); if (c) { e.preventDefault(); e.stopPropagation(); c.focus(); }
        }
      }, true);
    }
    // erreur de la base (migration 71) → message de la page (les messages de la base sont en français en dur) ; null si ce n'est pas un refus d'homonyme
    function errText(e, t, rename) {
      var d = e && e.details || {}, nm = d.full_name || '';
      if (!e) return null;
      if (e.code === 'FT002') return fill(t(rename ? 'val.homonym_rename' : 'val.homonym_unanswered'), [nm]);
      if (e.code === 'FT003') return fill(t('val.homonym_birth_missing'), [nm]);
      if (e.code === 'FT031' || e.code === '23505' && d.reason === 'same_birth') return fill(t('val.homonym_same_birth'), [nm, d.birth_date || '']);
      if (e.code === 'FT032' || e.code === '23505' && d.reason === 'key_taken') return fill(t('val.homonym_birth_missing'), [nm]);
      return null;
    }
    return { errText: errText, bindKeys: bindKeys, boxHTML: boxHTML, career: career, listLabel: listLabel, find: find, labels: labels, status: status, sameBirth: sameBirth, norm: norm };
  })();
  if (typeof module !== 'undefined' && module.exports) module.exports = FTHOMO; else root.FTHOMO = FTHOMO;
})(typeof window !== 'undefined' ? window : this);
