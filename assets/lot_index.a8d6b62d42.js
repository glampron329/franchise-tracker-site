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

;/* Index de navigation (phase 4b ; accueil en bento, décision du 2026-11-27) : deux boîtes, Saisir puis Consulter, construites depuis connect/ft_nav.js ; Outils en pied de page.
   En tête : « où j'en suis » (revue 4g) ou, tant qu'il n'existe pas, « Pour commencer » (revue de design, suite, 4-A, 2026-12-06).
   Libellés : table label (fichier partagé FT_LABELS) ; couleurs, logo, langue et thème mémorisés par les pages (ft_colors, ft_team, ft_lang, ft_theme).
   Aucune connexion : le compteur de saisies en attente lit le stockage du navigateur pour la franchise active (ft_franchise). */
(function (root) {
  var NAV = root.FTNAV, SH = root.FTSHELL, TX = root.FTTEXT, FS = root.FTSEASON, LM = root.FTLM, esc = TX.esc, fill = TX.fill, D = root.document, LS = TX.localStore();
  function g(k) { return LS.get(k); }
  var LINKS = root.FT_INDEX || {}, lang = g('ft_lang') === 'en' ? 'en' : 'fr';
  function L(k, short) { return TX.label(root.FT_LABELS, k, lang, short); }
  // écusson sur la couleur de l'équipe : _light sur pastille blanche dans les deux thèmes (FTLOGO.url) ; image absente → disque aux couleurs (FTLOGO.err)
  function crest() {
    var u = root.FTLOGO.url(g('ft_team')); if (!u) return '<span class="crest"></span>';
    return '<span class="crest logo"><img src="' + esc(u) + '" alt="" onerror="FTLOGO.err(this)"></span>';
  }
  function colors() {   // couleurs de l'équipe ; texte de l'en-tête = même règle que live_mount.js (onColor)
    try {
      var c = JSON.parse(g('ft_colors') || 'null'), st = D.documentElement.style; if (!c) return;
      st.setProperty('--base1', c[0]); st.setProperty('--base2', c[1]);
      if (LM.HEX.test(c[0] || '')) {
        var on1 = LM.onColor(c[0], c[2]), hv = root.FTFX && root.FTFX.hoverOn(c[0], on1);   // --base1-hv : survol du bouton principal (connect/ft_fx.js, 2026-12-13)
        st.setProperty('--on-base1', on1); st.setProperty('--on-c1-dark', LM.onColor(LM.mixHex(c[0], '#FFFFFF', 0.72), c[2])); if (hv) st.setProperty('--base1-hv', hv.color);
      }
    } catch (e) { /* ignore */ }
  }
  // Accueil en bento (décision du 2026-11-27, maquette docs/maquettes/archives/4e_revision.js) : une boîte Saisir, une boîte Consulter ; une sous-boîte par groupe,
  // chaque onglet avec son icône (FTSHELL.TAB_IC) et son nom long ; onglets « À venir » grisés, sans lien. Aucune phrase d'explication.
  function cell(gr, pend) {
    var ready = NAV.ready(gr), gn = esc(L('nav.g.' + gr.id)), n = pend[gr.id] ? pend[gr.id].total : 0;
    var cnt = n ? '<span class="ft-cnt" title="' + esc(fill(L(n === 1 ? 'nav.pending_group_one' : 'nav.pending_group_other'), [n])) + '">' + n + '</span>' : '';
    return '<section class="ft-cell' + (ready ? '' : ' soon') + '" data-g="' + gr.id + '"><h3>' + (ready ? '<a href="' + NAV.href(gr.id) + '">' + gn + '</a>' : gn) + cnt + '</h3><ul>' +
      gr.tabs.map(function (x) {
        var nm = esc(L('nav.t.' + gr.id + '.' + x.id)), inner = '<span class="tile">' + SH.icon(SH.TAB_IC[gr.id + '.' + x.id]) + '</span><span class="nm">' + nm + '</span>' + (SH.isRo(gr, x) ? SH.roMark(L) : '');
        return '<li>' + (x.soon ? '<span class="ft-hl" data-g="' + gr.id + '" data-t="' + x.id + '" aria-disabled="true" title="' + esc(L('nav.soon_hint')) + '">' + inner + '<span class="ft-soon">' + esc(L('nav.soon')) + '</span></span>'
          : '<a class="ft-hl" data-g="' + gr.id + '" data-t="' + x.id + '" href="' + NAV.href(gr.id, x.id) + '">' + inner + '<span class="vh">, ' + esc(L(x.kind === 'view' ? 'nav.kind_view' : 'nav.kind_enter')) + '</span></a>') + '</li>';
      }).join('') + '</ul></section>';
  }
  // ---- « Où j'en suis » (revue 4g, 2026-12-05) : saison en cours, Reprendre, état de chaque étape (ft_sum_v1_f<id>, écrit par chaque page connectée) ----
  var DURING_G = 'roster', END_G = ['stats', 'results', 'honors', 'draft', 'preseason'];
  function stateHTML(s, n) {
    var ic = SH.icon;
    if (s === 'wait') return '<span class="ft-state wait">' + ic('clock') + esc(fill(L(n === 1 ? 'nav.st_wait_one' : 'nav.st_wait_other'), [n])) + '</span>';
    if (s === 'sent') return '<span class="ft-state sent">' + ic('check') + esc(n ? fill(L('nav.st_sent_n'), [n]) : L('nav.st_sent')) + '</span>';
    return '<span class="ft-state">' + ic('dash') + esc(L('nav.st_none')) + '</span>';
  }
  function enterTabs(gr) { return gr.tabs.filter(function (x) { return !x.soon && x.kind === 'enter'; }); }
  function stepOf(gr, pend, sum, next) {   // état d'un groupe : somme de ses onglets de saisie
    var p = pend[gr.id] ? pend[gr.id].total : 0, n = 0, src = sum ? (next ? sum.next : sum.sent) || {} : {};
    enterTabs(gr).forEach(function (x) { n += src[gr.id + '.' + x.id] || 0; });
    return [FS.stepState(p, n), p || n];
  }
  // dates de naissance manquantes (décision de Gabriel du 2026-12-09) : une ligne sous « Pendant la saison », lien vers Liste des joueurs ; rien si 0 ou inconnu
  // sélecteur stable : p.ft-bline > a[data-g="roster"][data-t="players"]
  function birthLine(sum) {
    var n = sum && sum.nobirth; if (!(n > 0)) return '';
    return '<p class="ft-bline"><a href="' + NAV.href('roster', 'players') + '" data-g="roster" data-t="players">' + SH.icon('cal') + '<span>' + esc(fill(L(n === 1 ? 'nav.badge_birth' : 'nav.badge_birth_many'), [n])) + '</span></a></p>';
  }
  function now(pend, fid) {
    var sum = FS.read(g, 'sum', fid); if (!sum || sum.season == null) return '';
    var S = sum.season, sl = FS.label, last = FS.read(g, 'last_entry', fid), rg = NAV.group(DURING_G);
    var rows = enterTabs(rg).filter(function (x) { return x.id !== 'players'; }).map(function (x) {
      var p = pend[rg.id] && pend[rg.id].tabs[x.id] || 0, n = (sum.sent || {})[rg.id + '.' + x.id] || 0, st = FS.stepState(p, n);
      return { g: rg.id, t: x.id, s: st, html: '<li data-g="' + rg.id + '" data-t="' + x.id + '" data-s="' + st + '"><a class="st" href="' + NAV.href(rg.id, x.id) + '">' + SH.icon(SH.TAB_IC[rg.id + '.' + x.id]) + '<span class="nm">' + esc(L('nav.t.' + rg.id + '.' + x.id)) + '</span>' + stateHTML(st, p || n) + '</a></li>' };
    });
    var steps = END_G.map(function (id, i) {
      var gr = NAV.group(id), nx = id === 'preseason', st = stepOf(gr, pend, sum, nx), first = NAV.firstDefault(gr);
      var nm = nx ? fill(L('nav.next_season'), [sl(S + 1)]) : L('nav.g.' + id), sub = enterTabs(gr).map(function (x) { return L('nav.t.' + id + '.' + x.id, true); }).join(', ');
      return { g: id, t: first.id, s: st[0], html: '<li data-g="' + id + '" data-s="' + st[0] + '"><a class="st" href="' + NAV.href(id, first.id) + '"><span class="no" aria-hidden="true">' + (i + 1) + '</span><span class="nm">' + esc(nm) + '<span class="sub">' + esc(sub) + '</span></span>' + stateHTML(st[0], st[1]) + '</a></li>' };
    });
    // Reprendre : dernier onglet de saisie ouvert (ft_last_entry_v1_f<id>) ; sinon la première étape où rien n'est saisi
    var go = last && NAV.tab(last.g, last.t) ? { g: last.g, t: last.t } : null;
    if (!go) { var f = rows.concat(steps).filter(function (r) { return r.s === 'none'; })[0]; if (f) go = { g: f.g, t: f.t }; }
    var resume = '';
    if (go) {
      var wp = pend[go.g] && pend[go.g].tabs[go.t] || 0;
      resume = '<a class="ft-resume" href="' + NAV.href(go.g, go.t) + '" data-g="' + go.g + '" data-t="' + go.t + '">' + SH.icon('play') + '<span>' + esc(fill(L('nav.resume'), [L('nav.g.' + go.g) + ' › ' + L('nav.t.' + go.g + '.' + go.t)])) +
        (wp ? ' <span class="n">(' + esc(fill(L(wp === 1 ? 'nav.st_wait_one' : 'nav.st_wait_other'), [wp])) + ')</span>' : '') + '</span></a>' + (last ? '<p class="hint">' + esc(L('nav.resume_hint')) + '</p>' : '');
    }
    var when = sum.at ? '<p class="hint ft-when">' + esc(fill(L('nav.sum_old'), [new Date(sum.at).toLocaleString(lang === 'en' ? 'en-CA' : 'fr-CA', { dateStyle: 'medium', timeStyle: 'short' })])) + '</p>' : '';
    return '<section class="ft-now" aria-labelledby="ft-now-h"><div class="ft-now-head"><h2 id="ft-now-h">' + esc(fill(L('nav.season_cur'), [sl(S)])) + '</h2>' + resume + '</div><div class="ft-cols">' +
      '<section class="ft-col" aria-labelledby="ft-h-during"><h3 id="ft-h-during">' + esc(L('nav.during')) + ' <small>' + esc(L('nav.g.' + DURING_G)) + '</small></h3><ul class="ft-steps">' + rows.map(function (r) { return r.html; }).join('') + '</ul>' + birthLine(sum) + '</section>' +
      '<section class="ft-col" aria-labelledby="ft-h-end"><h3 id="ft-h-end">' + esc(L('nav.end')) + ' <small>' + esc(L('nav.end_order')) + '</small></h3><ol class="ft-steps">' + steps.map(function (r) { return r.html; }).join('') + '</ol></section></div>' + when + '</section>';
  }
  // ---- « Pour commencer » (revue de design, suite, 4-A, 2026-12-06) : à la place de « où j'en suis » tant que celui-ci n'existe pas (aucun ft_sum_v1_f<id>).
  // Trois étapes (une vraie suite, donc numérotées), état lu dans le stockage existant (ft_session, ft_franchise), aucune clé nouvelle ; le plan du site reste dessous.
  // Sélecteurs stables : section.ft-start ; ol.ft-steps > li[data-step=login|franchise|start][data-s=done|cur|next] > a.st ; a.ft-resume[data-step].
  function session() { try { return JSON.parse(g('ft_session') || 'null'); } catch (e) { return null; } }
  function signedIn() { var s = session(); return !!(s && s.access_token); }
  function start() {
    var fr = !!(+g('ft_franchise')), L3 = [
      { id: 'login', nm: 'nav.start_login', sub: 'nav.start_login_sub', href: LINKS.connect || 'connect.html', go: 'nav.start_login', ic: 'user', done: signedIn() },
      { id: 'franchise', nm: 'nav.start_franchise', sub: 'nav.start_franchise_sub', href: NAV.href('franchise', 'franchise'), go: 'nav.start_go_franchise', ic: 'play', done: fr },
      { id: 'start', nm: 'nav.start_initial', sub: 'nav.start_initial_sub', href: NAV.href('start', 'roster0'), go: 'nav.start_go_initial', ic: 'play', done: false }
    ], cur = L3.filter(function (s) { return !s.done; })[0];
    L3.forEach(function (s) { s.s = s.done ? 'done' : s === cur ? 'cur' : 'next'; });
    var st = function (s) {
      if (s.s === 'done') return '<span class="ft-state sent">' + SH.icon('check') + esc(L('nav.start_done')) + '</span>';
      return '<span class="ft-state' + (s.s === 'cur' ? ' wait' : '') + '">' + SH.icon(s.s === 'cur' ? 'play' : 'dash') + esc(L('nav.start_todo')) + '</span>';
    };
    var every = NAV.GROUPS.filter(function (x) { return x.sec === 'enter' && !x.once; }).map(function (x) { return L('nav.g.' + x.id); }).join(', ');
    return '<section class="ft-now ft-start" aria-labelledby="ft-start-h"><div class="ft-now-head"><h2 id="ft-start-h">' + esc(L('nav.start_h')) + '</h2>' +
      (cur ? '<a class="ft-resume" data-step="' + cur.id + '" href="' + esc(cur.href) + '">' + SH.icon(cur.ic) + '<span>' + esc(L(cur.go)) + '</span></a>' : '') + '</div>' +
      '<p class="hint">' + esc(L('nav.start_lead')) + '</p>' +
      '<ol class="ft-steps">' + L3.map(function (s, i) {
        return '<li data-step="' + s.id + '" data-s="' + s.s + '"' + (s.s === 'cur' ? ' aria-current="step"' : '') + '><a class="st" href="' + esc(s.href) + '"><span class="no" aria-hidden="true">' + (i + 1) + '</span><span class="nm">' + esc(L(s.nm)) + '<span class="sub">' + esc(L(s.sub)) + '</span></span>' + st(s) + '</a></li>';
      }).join('') + '</ol>' +
      '<p class="hint ft-start-then">' + esc(fill(L('nav.start_then'), [every])) + '</p></section>';
  }
  // ---- Compte dans l'en-tête (revue de design, fin, point 1, variante A, approuvée le 2026-12-06) : même composant et même place que connHeader()
  // de connect/live_mount.js (dans .ctl, après le compteur de saisies en attente). L'accueil ne charge pas connect/sb.js : déconnecté, un LIEN vers
  // la page de connexion (même cible que l'étape 1 de « Pour commencer ») ; connecté, le même bouton « Connecté », dont le panneau dit avec quel
  // compte et mène à la page où l'on se déconnecte. État : ft_session (comme signedIn()) ; aucune clé de stockage nouvelle.
  // Sélecteurs stables : header.top a.ft-conn[data-conn=off] ; button.ft-conn[data-conn=on][data-pop=conn] + #ft-pop-conn ; a[data-conn-go] dans le panneau.
  function connHTML(open) {
    var s = session(), href = LINKS.connect || 'connect.html';
    if (!(s && s.access_token)) {
      return '<a class="ft-hb ft-conn" data-conn="off" href="' + esc(href) + '">' + SH.icon('userOff') + '<span class="st">' + esc(L('nav.conn_off')) + '</span>' +
        '<span class="sep" aria-hidden="true">·</span><span>' + esc(L('sb.login')) + '</span></a>';
    }
    var who = s.user && (s.user.email || s.user.id) || '';
    var body = '<p class="ft-panel-h">' + esc(L('nav.conn_pop')) + '</p>' + (who ? '<p>' + esc(L('sb.connected')) + ' : <b>' + esc(who) + '</b></p>' : '') +
      '<p class="muted">' + esc(L('nav.conn_logout_hint')) + '</p><p><a data-conn-go href="' + esc(href) + '">' + esc(L('nav.t.tools.connect')) + '</a></p>';
    return '<div class="ft-pop ft-pop-conn"><button type="button" class="ft-hb ft-conn" data-conn="on"' + SH.popAttrs('conn', open) + '>' + SH.icon('user') + '<span class="st">' + esc(L('nav.conn_on')) + '</span></button>' +
      SH.panel('conn', L('nav.conn_pop'), body, open) + '</div>';
  }
  function view() {
    var fid = +g('ft_franchise') || null, pend = NAV.pending(g, fid), cur = TX.effectiveTheme(g), to = cur === 'dark' ? 'light' : 'dark', tl = L('nav.theme_to_' + to);
    var box = function (id) {
      return '<section class="ft-box" data-sec="' + id + '" aria-labelledby="ft-box-' + id + '"><h2 id="ft-box-' + id + '">' + SH.IC[id === 'enter' ? 'pen' : 'view'] + esc(L('nav.sec.' + id)) + '</h2><div class="ft-cells">' +
        SH.secGroups(id).map(function (x) { return (x.sub ? '<h3 class="sub-h" data-sub="' + x.sub + '">' + esc(L('nav.sub.' + x.sub)) + '</h3>' : '') + cell(x.g, pend); }).join('') + '</div></section>';
    };
    var st = SH.state(), season = SH.seasonNow();
    return SH.skipLink(L) + '<header class="top">' + SH.menuButton(L) + '<div class="brand">' + crest() + '<div><div class="fr">Franchise Tracker</div><div class="sub">' + esc(L('nav.index')) + '</div></div></div>' +
      SH.seasonPop(L, season, st.pop === 'season', null) + SH.findBox(L) +
      '<div class="ctl">' + SH.pendBadge(L, pend, '', st.pop === 'pending') + connHTML(st.pop === 'conn') +
      '<div class="seg" role="group" aria-label="' + esc(L('ui.language')) + '"><button data-lang="fr" lang="fr" aria-label="' + esc(L('nav.lang_fr')) + '" aria-pressed="' + (lang === 'fr') + '">FR</button><button data-lang="en" lang="en" aria-label="' + esc(L('nav.lang_en')) + '" aria-pressed="' + (lang === 'en') + '">EN</button></div>' +
      '<button type="button" class="ft-hb ft-theme" data-theme-set="' + to + '" aria-label="' + esc(tl) + '" title="' + esc(tl) + '">' + SH.icon(cur === 'dark' ? 'sun' : 'moon') + '</button></div></header>' +
      '<div class="ft-layout">' + SH.side(L, 'index', null, null, 'tab', pend, '', 'index.html', SH.foldState(g)) + '<div class="ft-content">' +   // barre verticale, comme les autres pages (2026-11-26)
      '<div class="ft-homewrap"><main class="ft-home" id="ft-main" tabindex="-1" aria-label="' + esc(L('nav.home_label')) + '"><h1 class="vh">' + esc(L('nav.index')) + '</h1>' + (now(pend, fid) || start()) + '<div class="ft-plan">' + box('enter') + box('view') + '</div></main></div>' + SH.footer(L, LINKS.connect) + '</div></div>';
  }
  function draw() {
    // compte (2026-12-06) : [data-conn] avant [data-pop], pour que le focus suive le lien qui devient bouton (connexion dans un autre onglet : événement storage)
    var a = D.activeElement, sel = a && a !== D.body ? (a.id ? '#' + a.id : a.hasAttribute('data-conn') ? '[data-conn]' : a.hasAttribute('data-conn-go') ? '[data-conn-go]' : a.getAttribute('data-lang') ? '[data-lang="' + a.getAttribute('data-lang') + '"]' : a.getAttribute('data-pop') ? '[data-pop="' + a.getAttribute('data-pop') + '"]' : a.hasAttribute('data-theme-set') ? '.ft-theme' : null) : null;
    D.documentElement.lang = lang; SH.sideMark(); D.getElementById('app').innerHTML = view();   // sideMark : position de la barre relevée avant le remplacement
    if (sel) { var el = D.querySelector(sel) || (sel === '[data-conn-go]' ? D.querySelector('[data-conn]') : null); if (el) el.focus(); }   // revue 4g : le focus ne retombe pas sur <body>
    SH.afterDraw(L('nav.index') + ' · Franchise Tracker', L);   // L : libellés de l'accueil pour les effets visuels (FTFX, nom du bouton « Retour en haut »)
  }
  D.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (b.getAttribute('data-lang')) { lang = b.getAttribute('data-lang'); LS.set('ft_lang', lang); draw(); }
    else if (b.getAttribute('data-theme-set')) { var t = b.getAttribute('data-theme-set'); LS.set('ft_theme', t); D.documentElement.setAttribute('data-theme', t); draw(); }
  });
  root.addEventListener('storage', function () { draw(); });
  SH.wireMenu(L); colors(); draw();
})(typeof window !== 'undefined' ? window : this);
