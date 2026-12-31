// GONES45 — 📊 LOI DES SÉRIES (20261105r, Antoine : « Minnesota était à 2 défaites d'affilée… un tableau qui m'aurait permis de voir qu'il allait
// bientôt gagner d'après les séries » → « sans mes paris, par rapport au résultat ; toute sorte de pari et tout sport ; mise à jour chaque matin ;
// équipes qui jouent dans les 24 h ; critères des 5 dernières saisons ; nouvel onglet "Loi des séries" dans le Cockpit » → maquette → « oui »).
// Chaque matin (loi-series.yml) : matchs des 24 h à venir (miroir/<sp>/<lg>/jours/AAAAMMJJ.json, copie ESPN déjà dans ce dépôt ; ESPN en secours),
// puis pour chaque équipe les 5 dernières saisons d'archives (cotes/<sport>/<ligue>/<saison>/equipes/<id>.json, m[4] = [score dom, score ext]).
// Pour chaque pari : suite réussi / raté, PIRE série (ratés de suite, toutes saisons à la suite) et série EN COURS (ratés au dernier match).
// Gardé = « 🔥 » : au moins 20 matchs, pire ≤ 7 (place pour 2 paliers de sécurité sous 9), en cours ≥ 1 et pire − en cours ≤ 1.
// Lieu : celui du match à venir (🏠 / ✈️) ET tous lieux. Sortie : loi/loi_series.json { at, n, L: [...] }, lue par l'appli (onglet 📊 du Cockpit).
import fs from 'node:fs';
import path from 'node:path';

const LIGUES = [
  ['soccer', 'fra.1'], ['soccer', 'eng.1'], ['soccer', 'esp.1'], ['soccer', 'ita.1'], ['soccer', 'ger.1'],
  ['soccer', 'uefa.champions'], ['soccer', 'uefa.europa'], ['soccer', 'uefa.europa.conf'],
  ['hockey', 'nhl'], ['basketball', 'nba'], ['football', 'nfl'], ['baseball', 'mlb'],
  ['soccer', 'ned.1'], ['soccer', 'por.1'], ['soccer', 'fra.2'], ['soccer', 'bra.1'], ['soccer', 'arg.1'],
  ['rugby', '270559'], ['rugby', '271937'], ['rugby', '272073'], ['rugby-league', '3']
];
const SPN = { soccer: 'foot', hockey: 'hockey', basketball: 'basket', football: 'football-us', baseball: 'baseball', rugby: 'rugby', 'rugby-league': 'rugby-xiii' };
const US = new Set(['hockey', 'basketball', 'football', 'baseball']);
const NSAI = 5, MIN_N = 20, PIRE_MIN = 3, PIRE_MAX = 7, COURS_MIN = 3, H24 = 24 * 3600e3;   // 20261107p : « 2/3, j'avais dit à partir de 3 » → 3 ratés de suite EN COURS au moins   // 20261105t : « série 3 matchs mini, 1 et 2 c'est tellement courant »

/* Paris regardés (maquette validée) : f(pour, contre, prolongation) → réussi ? */
const PARIS = {
  soccer: [['v', 'Victoire', (p, c) => p > c], ['vn', 'Victoire ou nul', (p, c) => p >= c], ['o15', 'Plus de 1,5 buts', (p, c) => p + c >= 2],
    ['o25', 'Plus de 2,5 buts', (p, c) => p + c >= 3], ['u35', 'Moins de 3,5 buts', (p, c) => p + c <= 3], ['btts', 'Les deux marquent', (p, c) => p > 0 && c > 0],
    ['marque', "L'équipe marque", (p) => p > 0]],
  hockey: [['vq', 'Vainqueur (prolongation comprise)', (p, c) => p > c], ['v60', 'Victoire en 60 min', (p, c, ot) => p > c && !ot],
    ['o55', 'Plus de 5,5 buts', (p, c) => p + c >= 6], ['u65', 'Moins de 6,5 buts', (p, c) => p + c <= 6]],
  basketball: [['vq', 'Vainqueur', (p, c) => p > c]],
  football: [['vq', 'Vainqueur', (p, c) => p > c]],
  baseball: [['vq', 'Vainqueur', (p, c) => p > c]],
  rugby: [['v', 'Victoire', (p, c) => p > c]],
  'rugby-league': [['v', 'Victoire', (p, c) => p > c]]
};

const lireJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const jour = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

async function scoreboard(sp, lg, j) {
  const loc = lireJ(`miroir/${sp}/${lg}/jours/${j}.json`);
  if (loc) return loc;
  for (const h of ['https://site.web.api.espn.com', 'https://site.api.espn.com']) {
    try { const r = await fetch(`${h}/apis/site/v2/sports/${sp}/${lg}/scoreboard?dates=${j}`, { headers: { 'User-Agent': 'gones45-loi', Accept: 'application/json' } }); if (r.ok) return await r.json(); } catch (e) {}
  }
  return null;
}

/* matchs d'une équipe, 5 dernières saisons, du plus ancien au plus récent : { t, sa, d, p, c, ot } */
function matchsEquipe(sp, lg, id) {
  const base = `cotes/${SPN[sp]}/${lg}`;
  let sa = []; try { sa = fs.readdirSync(base).filter((x) => /^\d{4}(-\d{2})?$/.test(x)).sort(); } catch (e) { return null; }
  sa = sa.slice(-NSAI);
  const L = []; let nom = '';
  for (const s of sa) {
    const q = lireJ(`${base}/${s}/equipes/${id}.json`); if (!q || !q.m) continue;
    nom = q.nom || nom;
    for (const m of q.m) {
      if (!m || !m[4] || m[4][0] == null || m[4][1] == null) continue;
      if (US.has(sp) && m[5] !== 2) continue;   // saison régulière seulement (comme les critères « championnat »)
      const d = m[3] === 'h';
      L.push({ t: m[0], sa: s, d, p: d ? +m[4][0] : +m[4][1], c: d ? +m[4][1] : +m[4][0], ot: m[6] ? 1 : 0, q: m[13] ? 1 : 0 });   /* 20261106l : q = qualification */
    }
  }
  L.sort((a, b) => a.t - b.t);
  return { nom, L, sa };
}

/* ═══ 20261113h — 🌍 SÉLECTIONS NATIONALES (Antoine : « pour les sélections on a quoi ? » → « OUI on part là-dessus ») : une sélection joue
   ≈ 10 matchs par an sur PLUSIEURS compétitions → ses matchs des 5 dernières années civiles, TOUTES compétitions archivées mélangées par date
   (amicaux compris). La pépite garde lg = compétition du match à venir (résultat relu ensuite dans ce dossier) et sel: 1. ═══ */
const SEL = ['fifa.friendly', 'uefa.nations', 'fifa.worldq.uefa', 'fifa.world', 'uefa.euro', 'uefa.euroq', 'conmebol.america', 'caf.nations', 'caf.nations_qual', 'fifa.worldq.conmebol', 'fifa.worldq.caf', 'fifa.worldq.afc', 'fifa.worldq.concacaf', 'fifa.worldq.ofc', 'concacaf.gold', 'concacaf.nations.league', 'afc.asian.cup'];   /* 20261113j : + qualifs Euro, Copa, CAN, qualifs CDM des autres continents… */
function matchsSel(id) {
  const y0 = new Date().getFullYear(), L = []; let nom = '';
  const sa = []; for (let y = y0 - NSAI + 1; y <= y0; y++) sa.push(String(y));
  for (const lg of SEL) for (const s of sa) {
    const q = lireJ(`cotes/foot/${lg}/${s}/equipes/${id}.json`); if (!q || !q.m) continue;
    nom = q.nom || nom;
    for (const m of q.m) {
      if (!m || !m[4] || m[4][0] == null || m[4][1] == null) continue;
      const d = m[3] === 'h';
      L.push({ t: m[0], sa: s, d, p: d ? +m[4][0] : +m[4][1], c: d ? +m[4][1] : +m[4][0], ot: m[6] ? 1 : 0, q: 0, lg });
    }
  }
  L.sort((a, b) => a.t - b.t);
  return { nom, L, sa };
}

/* 20261106l (Plzeň : « la stat ne prenait peut-être pas en compte les qualifs, donc reste vrai » → « A + ») : séries sur la PHASE PRINCIPALE
   seulement (qualifications sautées) ; qv = date de la dernière réussite EN QUALIFICATION pendant la série en cours (mention ⚠️ sur la carte). */
function serie(ms0, f) {
  const ms = ms0.filter((m) => !m.q);
  let pire = 0, cur = 0, ok = 0, qv = 0, pa = 0; const parS = {};   /* 20261118e : pa = pire série TERMINÉE (sans la série en cours) */
  const dern = ms.length ? ms[ms.length - 1].t : 0; let debut = 0;
  for (const m of ms) {
    const r = f(m.p, m.c, m.ot);
    if (r) { ok++; if (cur > pa) pa = cur; cur = 0; } else { cur++; if (cur > pire) pire = cur; }
    const P = parS[m.sa] || (parS[m.sa] = { cur: 0, pire: 0 });
    if (r) P.cur = 0; else { P.cur++; if (P.cur > P.pire) P.pire = P.cur; }
  }
  if (cur) { debut = ms[ms.length - cur].t; for (const m of ms0) if (m.q && m.t > debut && f(m.p, m.c, m.ot)) qv = m.t; }
  /* 20261118e (Antoine : « une équipe qui a une série actuellement de 7 mais qui sur les 5 dernières saisons avait 5, on la garde… c'est un peu le
     but ») : le filtre « pire série 5 / 6 max » de l'appli lit pa (record des séries terminées) et non pire (qui inclut la série en cours). */
  return { n: ms.length, ok, pire, pa, cours: cur, parS, qv };
}

const now = Date.now(), fin = now + H24, out = [];
/* 20261116f (captures Bucks : 11/11 ❌, 12/11 ❌, puis rejoué le 14 et encore perdu — plus de pépite : la série (8) a dépassé PIRE_MAX)
   → une MONTANTE OUVERTE (dernier résultat gardé de la même équipe + même pari = ❌, depuis moins de 45 jours) est SUIVIE jusqu'à la
   victoire, même si la série sort des bornes (record battu, écart avec la pire série) ; x.sv = 1 (suivi de montante). */
const OUV = new Set();
{ const H0 = (() => { try { return JSON.parse(fs.readFileSync('loi/historique.json', 'utf8')); } catch (e) { return { L: [] }; } })(), der = {};
  /* 20261124t (capture Levante « Victoire 🌍 3 ratés · montante en cours, à finir » : « mais on avait dit série de 4 mini ») : la montante
     ouverte venait de « Levante Victoire ✈️ » (7 ratés, perdue le 08/11) ; la clé n'avait PAS le lieu → la série 🌍 (3) et 🏠 (1) d'un match
     à domicile passaient pour la même montante. Clé = équipe | pari | LIEU : une montante ✈️ ne suit que les matchs à l'extérieur, 🌍 tous. */
  for (const x of H0.L || []) { if (x.r !== 0 && x.r !== 1) continue; const c = (x.sp || '') + '|' + x.id + '|' + x.k + '|' + (x.lieu || 'tout'); if (!der[c] || x.t > der[c].t) der[c] = x; }
  for (const c in der) if (der[c].r === 0 && now - der[c].t < 45 * 864e5) OUV.add(c);
  console.log('montantes ouvertes suivies : ' + OUV.size); }
/* 20261124t : + SPORT dans la clé (l'id « 21 » = Toronto NHL, Philadelphia NFL ET Phoenix NBA : une victoire des Eagles fermait la montante des Leafs) */
const ouv = (sp, id, k, lieu) => OUV.has((sp || '') + '|' + String(id) + '|' + k + '|' + (lieu || 'tout'));
const garde = (R, id, k, lieu, sp) => R.n >= MIN_N && R.cours >= 1 && (ouv(sp, id, k, lieu) || !(R.pire < PIRE_MIN || (R.pa || R.pire) > PIRE_MAX /* 20261118f : record des séries TERMINÉES (une série en cours de 8 avec un record de 5 reste suivie) */ || R.cours < COURS_MIN || R.pire - R.cours > 1));
let nMatchs = 0;
for (const [sp, lg] of LIGUES) {
  const vus = new Set();
  for (const j of [...new Set([jour(now), jour(fin)])]) {
    const sb = await scoreboard(sp, lg, j); if (!sb) continue;
    const ligue = (sb.leagues && sb.leagues[0] && (sb.leagues[0].abbreviation || sb.leagues[0].name)) || lg;
    /* 20261105x (« dans mes entourés, y mettre le logo du championnat ») : logo ESPN de la ligue, version pour fond sombre si elle existe */
    const LG = ((sb.leagues && sb.leagues[0] && sb.leagues[0].logos) || []), lgD = LG.find((x) => (x.rel || []).includes('dark')) || LG[0];
    const llogo = (lgD && lgD.href) || '';
    for (const ev of sb.events || []) {
      const t = Date.parse(ev.date); if (!(t > now && t <= fin) || vus.has(ev.id)) continue;
      const st = ev.status && ev.status.type && ev.status.type.state; if (st && st !== 'pre') continue;
      vus.add(ev.id); nMatchs++;
      const cs = (ev.competitions && ev.competitions[0] && ev.competitions[0].competitors) || [];
      for (const co of cs) {
        const id = co.team && co.team.id; if (!id) continue;
        const adv = cs.find((x) => x !== co), dom = co.homeAway === 'home';
        const E = matchsEquipe(sp, lg, id); if (!E || !E.L.length) continue;
        for (const [k, lib, f] of PARIS[sp] || []) {
          const vu = {};
          for (const lieu of [dom ? 'dom' : 'ext', 'tout']) {
            const ms = lieu === 'tout' ? E.L : E.L.filter((m) => m.d === dom);
            const R = serie(ms, f);
            if (!garde(R, id, k, lieu, sp)) continue;   // 20261116f : bornes de la pépite OU montante ouverte
            const sig = R.pire + '|' + R.cours; if (vu[sig]) continue; vu[sig] = 1;   // même chiffre en 🏠 et partout : une seule ligne
            out.push({ sp, lg, ligue, eid: String(ev.id), t, id: String(id), eq: E.nom || (co.team.displayName || ''), adv: (adv && adv.team && (adv.team.displayName || adv.team.shortDisplayName)) || '',
              d: dom ? 1 : 0, lieu, k, lib,
              /* 20261105v (« on habille la carte ») : logo + couleur de l'équipe, logo de l'adversaire (fournis par le calendrier ESPN) */
              llogo, logo: (co.team && co.team.logo) || '', c: (co.team && co.team.color) || '', alogo: (adv && adv.team && adv.team.logo) || '', pire: R.pire, pa: R.pa, cours: R.cours, n: R.n, ok: R.ok, qv: R.qv || undefined, p: E.sa.slice().reverse().map((s) => (R.parS[s] ? R.parS[s].pire : null)).filter((x) => x != null) });
          }
        }
      }
    }
  }
}
/* ═══ 20261118h — 👤 PÉPITES JOUEURS NHL (Antoine : « et les joueurs 🤔 » → B tous les joueurs, filtrés par les règles : « buteur 5 ratés de suite
   alors qu'il marque 2 buts par saison ? → sa pire série serait supérieure à 5, donc éliminé directement » ; « et décisif NHL » = pointeur ; « oui go ») :
   pour chaque match NHL des 24 h, joueurs de chaque équipe (joueurs.json de la saison en cours, p[1] = équipe), feuilles des 5 saisons
   (cotes/hockey/nhl/<saison>/joueurs/<id>.json, m = [t, mois, n° match, équipe, {G, A…}, cote, h|a]), SAISON RÉGULIÈRE seule (n° de match présent
   en m[5] === 2 dans les fiches équipes) et matchs JOUÉS seulement. Paris : jp ⭐ Pointeur / décisif (but ou passe), jb 🥅 Buteur, ja 🎯 Passeur.
   Mêmes bornes que les équipes (garde). Pépite : id « j<idEspn> » (séries à part des équipes), jo: 1, jid, tid (équipe → cote titre / fr). ═══ */
/* 20261118k (« et tu peux faire les autres sports » → foot + NFL ; NBA en attente d'un choix de seuil) : config par sport.
   joue(s) = le joueur a joué (foot : titulaire TIT ou entré REM ; m[7] 'B' = banc, stats null) ; f(s) = pari réussi sur la ligne de stats.
   Foot : toutes les compétitions de club archivées du joueur (championnats + coupes d'Europe), pas de filtre saison régulière.
   NFL : touchdown à tout moment = TD à la course (rTD) + en réception (reTD), pas les passes de TD du quarterback. */
const nb = (v) => +v || 0;
const PJ = {
  hockey: { lgs: ['nhl'], rs: true, ph: 'nhl', joue: (s) => s.J == null || +s.J >= 1,
    paris: [['jp', 'Pointeur / décisif', (s) => nb(s.G) + nb(s.A) >= 1], ['jb', 'Buteur', (s) => nb(s.G) >= 1], ['ja', 'Passeur', (s) => nb(s.A) >= 1]],
    sc: (s) => nb(s.G) + ' but' + (nb(s.G) > 1 ? 's' : '') + ' · ' + nb(s.A) + ' passe' + (nb(s.A) > 1 ? 's' : '') },
  soccer: { lgs: ['fra.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'ned.1', 'por.1', 'fra.2', 'bra.1', 'arg.1', 'uefa.champions', 'uefa.europa', 'uefa.europa.conf'], rs: false, ph: 'soccer',
    joue: (s) => !!(s.TIT || s.REM),
    paris: [['jb', 'Buteur', (s) => nb(s.G) >= 1], ['ja', 'Passeur', (s) => nb(s.A) >= 1], ['jd', 'Décisif (but ou passe)', (s) => nb(s.G) + nb(s.A) >= 1]],
    sc: (s) => nb(s.G) + ' but' + (nb(s.G) > 1 ? 's' : '') + ' · ' + nb(s.A) + ' passe' + (nb(s.A) > 1 ? 's' : '') },
  football: { lgs: ['nfl'], rs: true, ph: 'nfl', joue: (s) => s.J == null || +s.J >= 1,
    paris: [['jt', 'Touchdown', (s) => nb(s.rTD) + nb(s.reTD) >= 1]],
    sc: (s) => (nb(s.rTD) + nb(s.reTD)) + ' TD' },
  /* 20261118l (« moyenne de 22,5 → mettre 2 lignes 20+ et 25+ 🤔 ») : NBA = paliers du book (Milestones DraftKings 218 / 220 / 219), pour chaque
     joueur le palier JUSTE EN DESSOUS et JUSTE AU-DESSUS de sa moyenne (82 derniers matchs joués). Clé jn<STAT><seuil>, ex. jnPTS20. */
  basketball: { lgs: ['nba'], rs: true, ph: 'nba', joue: (s) => s.J == null || +s.J >= 1, paris: [],
    nba: { PTS: [[10, 15, 20, 25, 30, 35, 40], 'points'], REB: [[4, 6, 8, 10, 12, 14], 'rebonds'], AST: [[3, 5, 7, 9, 11], 'passes'] },
    sc: (s) => nb(s.PTS) + ' pts · ' + nb(s.REB) + ' reb · ' + nb(s.AST) + ' pas.' }
};
/* paris d'un joueur (NBA : selon sa moyenne) et pari d'une clé (règlement) */
function parisDe(sp, E) {
  const C = PJ[sp]; if (!C.nba) return C.paris;
  const R = E.L.slice(-82), o = [];
  for (const [st, [TH, lib]] of Object.entries(C.nba)) {
    const moy = R.reduce((a, m) => a + nb(m.s[st]), 0) / (R.length || 1);
    const bas = TH.filter((x) => x <= moy).pop(), haut = TH.find((x) => x > moy);
    for (const th of [bas, haut]) if (th != null) o.push(['jn' + st + th, th + '+ ' + lib, (s) => nb(s[st]) >= th]);
  }
  return o;
}
function pariCle(sp, k) {
  const C = PJ[sp]; if (!C) return null; const m = String(k).match(/^jn([A-Z]+)(\d+)$/);
  if (m) { const st = m[1], th = +m[2]; return (s) => nb(s[st]) >= th; }
  return ((C.paris.find((p) => p[0] === k)) || [])[2] || null;
}
const PARISJ = Object.fromEntries(Object.entries(PJ).map(([k, v]) => [k, v.paris]));
const RSJ = {};   /* saison → Set des n° de match de saison régulière (sports US) */
function rsSaison(dirSa) {
  if (RSJ[dirSa]) return RSJ[dirSa]; const S = new Set(); let fs0 = []; try { fs0 = fs.readdirSync(dirSa + '/equipes'); } catch (e) {}
  for (const f of fs0) { const q = lireJ(dirSa + '/equipes/' + f); for (const m of ((q && q.m) || [])) if (m && m[5] === 2) S.add(String(m[2])); }
  return (RSJ[dirSa] = S);
}
const SAJ = {}; function saisonsDe(base) { if (!SAJ[base]) { let sa = []; try { sa = fs.readdirSync(base).filter((x) => /^\d{4}(-\d{2})?$/.test(x)).sort(); } catch (e) {} SAJ[base] = sa; } return SAJ[base]; }
function matchsJoueur(sp, pid) {
  const C = PJ[sp], L = [], vus = new Set(); let nom = ''; const saU = new Set();
  for (const lg of C.lgs) { const base = `cotes/${SPN[sp]}/${lg}`;
    for (const s0 of saisonsDe(base).slice(-NSAI)) { const q = lireJ(`${base}/${s0}/joueurs/${pid}.json`); if (!q || !q.m) continue; nom = q.n || nom; const RS = C.rs ? rsSaison(`${base}/${s0}`) : null;
      for (const m of q.m) { if (!m || !m[4] || vus.has(String(m[2])) || (RS && !RS.has(String(m[2]))) || !C.joue(m[4])) continue; vus.add(String(m[2]));
        const sa = s0.length === 4 ? s0 + '-' : s0; saU.add(sa); L.push({ t: m[0], sa, d: m[6] === 'h', s: m[4], eid: String(m[2]) }); } } }
  L.sort((a, b) => a.t - b.t); return { nom, L, sa: [...saU].sort().slice(-NSAI) };
}
/* 20261118n (capture : pépite Marcus Smart 10+ points alors qu'il est « Suspendu » → « c'est comptabilisé les suspensions et blessures ? ») :
   absents annoncés par ESPN (résumé du match, injuries[].injuries[] {athlete.id, status « Out » / « Day-To-Day », type.abbreviation O / DD / Q…,
   details.type}) ; secours = copie du miroir (miroir/<sp>/<lg>/resumes/<eid>.json, ±2 h du match). Joueur « Out » (blessé, malade, suspendu)
   → pas de pépite. Les séries, elles, ne comptent déjà que les matchs joués. */
const ABSC = {}; let nAbs = 0;
async function absentsDe(sp, lg, eid) {
  if (ABSC[eid]) return ABSC[eid]; let inj = null;
  for (const h of ['https://site.web.api.espn.com', 'https://site.api.espn.com']) {
    try { const r = await fetch(`${h}/apis/site/v2/sports/${sp}/${lg}/summary?event=${eid}`, { headers: { 'User-Agent': 'gones45-loi', Accept: 'application/json' } }); if (r.ok) { inj = (await r.json()).injuries; break; } } catch (e) {}
  }
  if (!inj) inj = (lireJ(`miroir/${sp}/${lg}/resumes/${eid}.json`) || {}).injuries;
  const S = new Set();
  for (const T of inj || []) for (const i of T.injuries || []) { const a = i.athlete || {}; if (!a.id) continue;
    const st = String(i.status || ''), ab = String((i.type && i.type.abbreviation) || ''), dt = String((i.details && i.details.type) || '');
    if (/^out$/i.test(st) || ab === 'O' || /susp/i.test(st + ' ' + dt)) S.add(String(a.id)); }
  return (ABSC[eid] = S);
}
/* 20261118o (« on va rajouter un filtre : mini 2 saisons entières jouées + celle en cours ») : « saison entière » = au moins la moitié des matchs
   de saison régulière joués (NHL / NBA 41, NFL 9) ; foot (toutes compétitions) 15 matchs. Il faut 2 saisons passées comme ça ET au moins un
   match joué dans la saison en cours. */
const SAI_ENT = { hockey: 41, basketball: 41, football: 9, soccer: 15 };
function assezDeSaisons(sp, E, saCour) {
  const n = {}; for (const m of E.L) n[m.sa] = (n[m.sa] || 0) + 1;
  const cur = saCour.length === 4 ? saCour + '-' : saCour; if (!n[cur]) return false;
  return Object.keys(n).filter((k) => k !== cur && n[k] >= SAI_ENT[sp]).length >= 2;
}
let nSai = 0, nNba = 0, nTit = 0;
/* 20261119b (capture Carrington 10+ points, remplaçant : « faudrait accepter que les joueurs titulaires ») : rôle sur les 10 DERNIERS matchs joués
   — NBA : 25 min de moyenne au moins (ESPN ne garde pas « titulaire » en basket ; Harden ≈ 31, Carrington ≈ 17) ;
   foot : titulaire (TIT) dans 7 des 10 ; NHL / NFL : pas de filtre (pas de titulaire / remplaçant dans les feuilles). */
function titulaire(sp, E) { const R = E.L.slice(-10); if (!R.length) return false;
  if (sp === 'basketball') return R.reduce((a, m) => a + nb(m.s.MIN), 0) / R.length >= 25;
  if (sp === 'soccer') return R.filter((m) => m.s.TIT).length >= Math.min(7, R.length);
  /* 20261124h (bilan du 22/11 : Hedman, Zucker, Texier, Kyrou, McMann… pointeurs à 0 point → « il faut des bons joueurs » → « oui go ») :
     NHL = 16 min de glace au moins en moyenne (TOI des 10 derniers matchs joués). */
  if (sp === 'hockey') { const T = R.map((m) => { const x = String(m.s.TOI || '').split(':'); return x.length === 2 ? (+x[0] || 0) + (+x[1] || 0) / 60 : null; }).filter((v) => v != null);
    return T.length ? T.reduce((a, v) => a + v, 0) / T.length >= 16 : true; }
  return true; }
/* 20261124h : NHL, production sur les 82 derniers matchs joués selon le pari : pointeur ≥ 0,8 point / match, buteur ≥ 0,35 but, passeur ≥ 0,5 passe. */
/* 20261124i (bilan du 22/11 annoté : Fields / LaPorta / Sutton touchdown, Berardi décisif → « ? » → « oui go ») : NFL touchdown ≥ 0,5 TD / match
   sur les 17 derniers matchs joués (écarte les QB et les receveurs peu servis) ; foot décisif ≥ 0,5 but + passe / match sur les 30 derniers. */
const PROD = { hockey: { n: 82, jp: [(s) => nb(s.G) + nb(s.A), 0.8], jb: [(s) => nb(s.G), 0.35], ja: [(s) => nb(s.A), 0.5] },
  football: { n: 17, jt: [(s) => nb(s.rTD) + nb(s.reTD), 0.5] }, soccer: { n: 30, jd: [(s) => nb(s.G) + nb(s.A), 0.5] } };
function bonJ(sp, E, k) { const P = PROD[sp], r = P && P[k]; if (!r) return true; const L = E.L.slice(-P.n); if (!L.length) return false; return L.reduce((a, m) => a + r[0](m.s), 0) / L.length >= r[1]; }
let nProd = 0;
/* 20261126a (pépite Anfernee Simons 3+ passes, remplaçant ce soir : « oui ») : NBA — titulaire (TIT, robot cotes-archive + rattrapage) sur les
   5 derniers matchs joués de la SAISON EN COURS (les anciennes saisons n'ont pas l'info) → { b : sorti du banc, n : matchs, s : remplaçant de suite
   depuis le dernier match }, seulement s'il a été remplaçant au moins une fois. */
function tiDe(sp, E, cur) { if (sp !== 'basketball') return undefined; const R = E.L.filter((m) => m.sa === cur).slice(-5); if (R.length < 3) return undefined;
  if (!E.L.some((m) => m.sa === cur && m.s && m.s.TIT)) return undefined;   /* saison pas encore rattrapée : pas d'info */
  const b = R.filter((m) => !(m.s && m.s.TIT)).length; if (!b) return undefined; let st = 0; for (let i = R.length - 1; i >= 0 && !(R[i].s && R[i].s.TIT); i--) st++;
  return { b, n: R.length, s: st }; }
function serieJ(ms, f) { return serie(ms.map((m) => ({ t: m.t, sa: m.sa, d: m.d, p: m, c: 0 })), (m) => f(m.s)); }
{ const cpt = {};
  for (const sp of Object.keys(PJ)) for (const lg of PJ[sp].lgs) {
    const base = `cotes/${SPN[sp]}/${lg}`, sa = saisonsDe(base);
    const JJ = sa.length ? (lireJ(`${base}/${sa[sa.length - 1]}/joueurs.json`) || {}) : {};
    const vus = new Set(); const C = cpt[sp] || (cpt[sp] = { j: 0, p: 0 });
    for (const j of [...new Set([jour(now), jour(fin)])]) {
      const sb = await scoreboard(sp, lg, j); if (!sb) continue;
      const ligue = (sb.leagues && sb.leagues[0] && (sb.leagues[0].abbreviation || sb.leagues[0].name)) || lg;
      const LG = ((sb.leagues && sb.leagues[0] && sb.leagues[0].logos) || []), lgD = LG.find((x) => (x.rel || []).includes('dark')) || LG[0], llogo = (lgD && lgD.href) || '';
      for (const ev of sb.events || []) {
        const t = Date.parse(ev.date); if (!(t > now && t <= fin) || vus.has(ev.id)) continue;
        const st = ev.status && ev.status.type && ev.status.type.state; if (st && st !== 'pre') continue; vus.add(ev.id);
        const cs = (ev.competitions && ev.competitions[0] && ev.competitions[0].competitors) || [];
        for (const co of cs) {
          const tid = co.team && String(co.team.id); if (!tid) continue; const adv = cs.find((x) => x !== co), dom = co.homeAway === 'home';
          const ABS = await absentsDe(sp, lg, String(ev.id));   /* 20261118n */
          for (const pid of Object.keys(JJ)) { const P = JJ[pid]; if (!P || String(P[1]) !== tid) continue;
            if (ABS.has(String(pid))) { nAbs++; continue; }
            const E = matchsJoueur(sp, pid); if (!E || E.L.length < MIN_N) continue; C.j++;
            /* 20261119e (« une équipe qui joue une série pariée déjà en cours, on la garde ? » → « oui go ») : montante ouverte → aucun filtre de retrait */
            const moJ = [...OUV].some((c) => c.startsWith(sp + '|j' + pid + '|'));
            if (!moJ && !assezDeSaisons(sp, E, sa[sa.length - 1])) { nSai++; continue; }   /* 20261118o */
            if (!moJ && !titulaire(sp, E)) { nTit++; continue; }   /* 20261119b */
            for (const [k, lib, f] of parisDe(sp, E)) { const vu = {};
              for (const lieu of [dom ? 'dom' : 'ext', 'tout']) {
                const ms = lieu === 'tout' ? E.L : E.L.filter((m) => m.d === dom), R = serieJ(ms, f);
                if (ms.length < MIN_N || !garde(R, 'j' + pid, k, lieu, sp)) continue;
                /* 20261118h : anti-bruit joueurs (Dries buteur 31 ratés en cours, 13 % de réussite = un joueur qui ne marque pas, pas une série) :
                   réussite ≥ 30 % des matchs joués ET série en cours ≤ record passé + 3 */
                const moK = ouv(sp, 'j' + pid, k, lieu);   /* 20261119e ; 20261124t : du même lieu */
                if (!moK && !bonJ(sp, E, k)) { nProd++; continue; }   /* 20261124h / i */
                if (!moK && (R.ok / R.n < 0.30 || R.cours > (R.pa || 0) + 3)) continue;
                /* 20261118q (Antoine, joueurs NBA : « pire série sur 5 ans 6 maximum, mais 5 sur les deux dernières années complètes ; s'il y a du 7
                   parmi les saisons complètes on enlève ; on parle pas de la saison en cours ») : pire série de CHAQUE saison terminée ≤ 6, et ≤ 5
                   pour les 2 dernières saisons terminées ; saison en cours ignorée. */
                if (sp === 'basketball' && !moK) { const cur = sa[sa.length - 1], fin = E.sa.filter((k) => k !== cur && R.parS[k]);
                  if (fin.some((k) => R.parS[k].pire > 6) || fin.slice(-2).some((k) => R.parS[k].pire > 5)) { nNba++; continue; } }
                const sig = R.pire + '|' + R.cours; if (vu[sig]) continue; vu[sig] = 1; C.p++;
                out.push({ sp, lg, ligue, eid: String(ev.id), t, id: 'j' + pid, jo: 1, jid: String(pid), tid, eq: E.nom || P[0], equipe: (co.team && (co.team.displayName || '')) || '',
                  adv: (adv && adv.team && (adv.team.displayName || adv.team.shortDisplayName)) || '', d: dom ? 1 : 0, lieu, k, lib, llogo,
                  logo: `https://a.espncdn.com/i/headshots/${PJ[sp].ph}/players/full/${pid}.png`, tlogo: (co.team && co.team.logo) || '' /* 20261119k : logo du club sous la photo */, c: (co.team && co.team.color) || '', alogo: (adv && adv.team && adv.team.logo) || '',
                  ti: tiDe(sp, E, sa[sa.length - 1]), pire: R.pire, pa: R.pa, cours: R.cours, n: R.n, ok: R.ok, p: E.sa.slice().reverse().map((s0) => (R.parS[s0] ? R.parS[s0].pire : null)).filter((x) => x != null) });
              } } } } } }
  }
  for (const sp of Object.keys(cpt)) console.log(`👤 joueurs ${sp} : ${cpt[sp].j} joueurs lus, ${cpt[sp].p} pépites`);
  console.log(`👤 joueurs annoncés absents (Out / suspendus) écartés : ${nAbs} ; moins de 2 saisons entières + saison en cours : ${nSai} ; NBA saisons terminées > 6 (ou > 5 sur les 2 dernières) : ${nNba} ; pas titulaires : ${nTit} ; production trop faible (NHL / TD NFL / décisif foot) : ${nProd}`);
}
/* 20261113h : pépites des sélections (matchs des 24 h de chaque compétition, séries sur toutes les compétitions) */
{
  let nS = 0, pS = 0; const vus = new Set();
  for (const lg of SEL) {
    if (lg === 'fifa.friendly') continue;   /* 20261114h (Antoine : « tout ce qui est match amical on enlève ») : pas de pépite sur un amical (séries : toujours toutes compétitions) */
    for (const j of [...new Set([jour(now), jour(fin)])]) {
      const sb = await scoreboard('soccer', lg, j); if (!sb) continue;
      const ligue = (sb.leagues && sb.leagues[0] && (sb.leagues[0].abbreviation || sb.leagues[0].name)) || lg;
      const LG = ((sb.leagues && sb.leagues[0] && sb.leagues[0].logos) || []), lgD = LG.find((x) => (x.rel || []).includes('dark')) || LG[0];
      for (const ev of sb.events || []) {
        const t = Date.parse(ev.date); if (!(t > now && t <= fin) || vus.has(ev.id)) continue;
        const st = ev.status && ev.status.type && ev.status.type.state; if (st && st !== 'pre') continue;
        vus.add(ev.id); nMatchs++; nS++;
        const cs = (ev.competitions && ev.competitions[0] && ev.competitions[0].competitors) || [];
        for (const co of cs) {
          const id = co.team && co.team.id; if (!id) continue;
          const adv = cs.find((x) => x !== co), dom = co.homeAway === 'home';
          const E = matchsSel(id); if (!E.L.length) continue;
          for (const [k, lib, f] of PARIS.soccer) {
            const vu = {};
            for (const lieu of [dom ? 'dom' : 'ext', 'tout']) {
              const ms = lieu === 'tout' ? E.L : E.L.filter((m) => m.d === dom);
              const R = serie(ms, f);
              if (!garde(R, id, k, lieu, 'soccer')) continue;   // 20261116f : bornes de la pépite OU montante ouverte
              const sig = R.pire + '|' + R.cours; if (vu[sig]) continue; vu[sig] = 1;
              out.push({ sp: 'soccer', lg, ligue, sel: 1, stg: (ev.season && ev.season.slug) || '', eid: String(ev.id), t, id: String(id), eq: E.nom || (co.team.displayName || ''), adv: (adv && adv.team && (adv.team.displayName || adv.team.shortDisplayName)) || '',
                d: dom ? 1 : 0, lieu, k, lib, llogo: (lgD && lgD.href) || '', logo: (co.team && co.team.logo) || '', c: (co.team && co.team.color) || '', alogo: (adv && adv.team && adv.team.logo) || '',
                pire: R.pire, pa: R.pa, cours: R.cours, n: R.n, ok: R.ok, p: E.sa.slice().reverse().map((s) => (R.parS[s] ? R.parS[s].pire : null)).filter((x) => x != null) });
              pS++;
            }
          }
        }
      }
    }
  }
  console.log(`Sélections : ${nS} matchs dans les 24 h, ${pS} pépites`);
}
/* ═══ 20261106u — 🏒 KHL DANS LES PÉPITES (Antoine : « KHL dans les pépites du jour de la Loi des séries ; go »). Matchs des 24 h = khl.ru
   events_v2 par dates (q[start_at_gt/lt_time_from_unixtime], comme l'appli) via le worker ; team_a = domicile ; archives cotes/hockey/khl
   (robot khl.yml). Mêmes paris et mêmes règles que la NHL. ═══ */
{
  const W = 'https://fd-proxy.touraine-antoine.workers.dev/?host=khl&path=';
  const khl = async (fic, q) => {
    const u = W + encodeURIComponent('/' + fic + '.json?locale=en' + (q ? '&' + q : ''));
    for (let i = 0; i < 4; i++) {
      try { const c = new AbortController(), tm = setTimeout(() => c.abort(), 40000); const r = await fetch(u, { signal: c.signal }); clearTimeout(tm);
        if (r.ok) { const t = await r.text(); if (/^\s*[\[{]/.test(t)) return JSON.parse(t); } } catch (e) {}
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
    return null;
  };
  const data = await khl('data', ''), stage = data && +data.current_stage_id;
  let nK = 0, pK = 0;
  if (stage) {
    const vus = new Set();
    for (let page = 1; page <= 4; page++) {
      const j = await khl('events_v2', `stage_id=${stage}&order_direction=asc&page=${page}&q%5Bstart_at_gt_time_from_unixtime%5D=${Math.floor(now / 1000)}&q%5Bstart_at_lt_time_from_unixtime%5D=${Math.floor(fin / 1000)}`);
      if (!Array.isArray(j) || !j.length) break;
      let neufs = 0;
      for (const it of j) {
        const e = (it && it.event) || it; if (!e || !e.id || vus.has(e.id)) continue; vus.add(e.id); neufs++;
        const t = +e.start_at < 1e12 ? +e.start_at * 1000 : +e.start_at; if (!(t > now && t <= fin) || (e.game_state_key && e.game_state_key !== 'not_yet_started') || !e.team_a || !e.team_b) continue;
        nMatchs++; nK++;
        for (const [co, adv, dom] of [[e.team_a, e.team_b, true], [e.team_b, e.team_a, false]]) {
          const E = matchsEquipe('hockey', 'khl', String(co.id)); if (!E || !E.L.length) continue;
          for (const [k, lib, f] of PARIS.hockey) {
            const vu = {};
            for (const lieu of [dom ? 'dom' : 'ext', 'tout']) {
              const ms = lieu === 'tout' ? E.L : E.L.filter((m) => m.d === dom);
              const R = serie(ms, f);
              if (!garde(R, co.id, k, lieu, 'hockey')) continue;   // 20261116f : bornes de la pépite OU montante ouverte
              const sig = R.pire + '|' + R.cours; if (vu[sig]) continue; vu[sig] = 1;
              out.push({ sp: 'hockey', lg: 'khl', ligue: 'KHL', eid: 'khl' + e.id, t, id: String(co.id), eq: E.nom || co.name || '', adv: adv.name || '', d: dom ? 1 : 0, lieu, k, lib,
                llogo: '', logo: co.image || '', c: '', alogo: adv.image || '', pire: R.pire, pa: R.pa, cours: R.cours, n: R.n, ok: R.ok, qv: R.qv || undefined,
                p: E.sa.slice().reverse().map((s) => (R.parS[s] ? R.parS[s].pire : null)).filter((x) => x != null) });
              pK++;
            }
          }
        }
      }
      if (!neufs || j.length < 16) break;
    }
  }
  console.log(`KHL : ${nK} matchs dans les 24 h, ${pK} pépites (stage ${stage || '?'})`);
}
out.sort((a, b) => (a.pire - a.cours) - (b.pire - b.cours) || a.t - b.t);
fs.mkdirSync('loi', { recursive: true });
fs.writeFileSync('loi/loi_series.json', JSON.stringify({ at: now, n: nMatchs, s: NSAI, L: out }));
console.log(`Loi des séries : ${nMatchs} matchs dans les 24 h, ${out.length} pépites`);

/* ═══ 20261107q — 📒 HISTORIQUE DES PÉPITES (Antoine : « balancer dans Tendances et archiver, je veux contrôler un truc » → bilan + calendrier,
   maquette « oui ») : chaque pépite du matin est GARDÉE (loi/historique.json, une ligne par match / équipe / pari / lieu) ; les jours suivants,
   le résultat est relu dans les archives (equipes/<id>.json de la saison, m[2] = n° du match, m[4] = score, m[6] = prolongation) :
   r = 1 → le pari a gagné (la série s'est arrêtée), 0 → encore raté ; sc = « pour-contre ». Pas trouvé 10 jours après → r = -1 (annulé / reporté). ═══ */
{
  for (const x of out) if (ouv(x.sp, x.id, x.k, x.lieu)) x.mo = 1;   /* 20261124t : même lieu */   /* 20261119e : pépite d'une montante déjà ouverte (P2 et +) */
  const H = lireJ('loi/historique.json') || { L: [] }, cle = (x) => [x.eid, x.id, x.k, x.lieu].join('|'), vus = new Set(H.L.map(cle));
  const jourP = (t) => new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  let neufs = 0, regles = 0;
  /* 20261118r (bilan ➕ : « voir entre parenthèses les chiffres comme la carte du jour ») : pire série PAR SAISON (x.p) gardée aussi dans
     l'historique ; pépites déjà gardées (même eid / id / pari / lieu) complétées depuis la liste du jour. */
  { const P = new Map(out.filter((x) => x.p && x.p.length).map((x) => [cle(x), x.p])); for (const h of H.L) if (!h.p && P.has(cle(h))) h.p = P.get(cle(h));
    const T = new Map(out.filter((x) => x.tlogo).map((x) => [cle(x), x.tlogo])); for (const h of H.L) if (h.jo && !h.tlogo && T.has(cle(h))) h.tlogo = T.get(cle(h)); }   /* 20261119k */
  { const TI = new Map(out.filter((x) => x.ti).map((x) => [cle(x), x.ti])); for (const h of H.L) if (h.jo && h.r == null && TI.has(cle(h))) h.ti = TI.get(cle(h)); }   /* 20261126a : 🪑 remplaçant */
  /* 20261118s (bilan : Alef Manga / Viveros / Kris Murray gardés le matin, AVANT les filtres joueurs 2 saisons / NBA / absents) : pépite JOUEUR
     pas encore jouée qui n'est plus dans la liste du jour → retirée de l'historique (les équipes ne changent pas). */
  { const OK = new Set(out.map(cle)), n0 = H.L.length; H.L = H.L.filter((h) => { const ko = h.jo && h.r == null && h.t > now && !OK.has(cle(h)); if (ko) vus.delete(cle(h)); return !ko; }); if (H.L.length < n0) console.log(`👤 pépites joueurs retirées de l'historique (plus dans la liste) : ${n0 - H.L.length}`); }
  for (const x of out) { if (vus.has(cle(x))) continue; vus.add(cle(x)); neufs++;
    H.L.push({ j: jourP(x.t), t: x.t, sp: x.sp, lg: x.lg, ligue: x.ligue, eid: x.eid, id: x.id, eq: x.eq, adv: x.adv, d: x.d, lieu: x.lieu, k: x.k, lib: x.lib, ...(x.jo ? { jo: 1, jid: x.jid, tid: x.tid, equipe: x.equipe, ...(x.tlogo ? { tlogo: x.tlogo } : {}), ...(x.ti ? { ti: x.ti } : {}) } : {}), ...(x.p && x.p.length ? { p: x.p } : {}), ...(x.mo ? { mo: 1 } : {}), pire: x.pire, ...(x.pa != null ? { pa: x.pa } : {}), cours: x.cours, logo: x.logo || '', c: x.c || '', r: null, ...(x.stg ? { stg: x.stg } : {}), ...(x.n ? { n: x.n, ok: x.ok } : {}) }); }   /* 20261116i : n / ok = taux de réussite (pépites opposées) */
  /* 20261116b (Antoine : « Concacaf A on compte, Concacaf B ou + non ») : phase ESPN (season.slug : quarterfinals = ligue A, group-stage /
     gold-cup-play-in-prelims = ligues B / C, sondé par Antoine le 16/11) gardée dans stg ; pépites Concacaf déjà gardées sans stg → relue
     UNE fois dans le scoreboard du jour (et de la veille, fuseau). */
  /* 20261116g (Antoine : « comment éviter les pièges des équipes faibles dès P1 ? » + capture espn.com/nba/futures ; sonde 16/11 :
     core API …/seasons/2027/futures → items « NBA - Winner », futures[0].books[{ team.$ref …/teams/<id>, value « +310 » }]) :
     cote DraftKings pour le TITRE (américaine) gardée dans fut sur chaque pépite NBA / NHL / NFL / MLB (neuves + 120 derniers jours),
     pour filtrer ensuite les équipes que le bookmaker juge très faibles. */
  { const FL = { nba: ['basketball', 'NBA'], nhl: ['hockey', 'NHL'], nfl: ['football', 'NFL'], mlb: ['baseball', 'MLB'] }, FUT = {}, FUTY = {};
    for (const lg of Object.keys(FL)) {
      const y0 = new Date(now).getUTCFullYear();
      for (const y of [y0 + 1, y0]) {
        try {
          const r = await fetch(`https://sports.core.api.espn.com/v2/sports/${FL[lg][0]}/leagues/${lg}/seasons/${y}/futures?lang=en&region=us`, { headers: { 'User-Agent': 'gones45-loi', Accept: 'application/json' } });
          if (!r.ok) continue; const j = await r.json();
          const it = (j.items || []).find((f) => /winner|champion|super bowl|stanley cup|world series/i.test(f.name || '') && !/trophy|mvp|award|rookie|player|coach|leader|cy young|heisman/i.test(f.name || '') && !/conference|division|league -|east|west|american|national|afc|nfc/i.test(String(f.name || '').replace(/^\w+\s*- /, '')));   /* 20261116g : NHL avait pris « Hart Trophy Winner » */
          const bk = it && it.futures && it.futures[0] && it.futures[0].books; if (!bk || !bk.length) continue;
          const M = {}; for (const b of bk) { const id = (/teams\/(\d+)/.exec((b.team && b.team.$ref) || '') || [])[1]; const v = parseInt(String(b.value || '').replace('+', ''), 10); if (id && !isNaN(v)) M[id] = v; }
          FUT[lg] = M; FUTY[lg] = y; console.log('futures ' + lg + ' ' + y + ' (' + it.name + ') : ' + Object.keys(M).length + ' équipes'); break;
        } catch (e) {}
      }
    }
    /* 20261116h (Antoine : « les 6 dernières, que l'on ne joue pas, on est d'accord ») : rang depuis la PLUS MAUVAISE cote titre (fr = 1 → la
       moins cotée de la ligue), relu chaque matin → s'ajuste tout seul en cours de saison ; l'appli ne compte pas fr ≤ 6. */
    const RG = {}; for (const lg in FUT) { const ids = Object.keys(FUT[lg]).sort((a, b) => FUT[lg][b] - FUT[lg][a]); RG[lg] = {}; ids.forEach((id, i) => { RG[lg][id] = i + 1; }); }
    /* 20261217a (Antoine : « 50 contre 1 en début de saison », sinon une équipe moyenne finit vite écartée) : INSTANTANÉ de la cote titre
       la 1re fois qu'une saison ESPN est vue (loi/fut0.json { 'nba|2027': { t, v: { idÉquipe: cote } } }, jamais réécrit, équipes manquantes
       ajoutées) → x.fut0 sur les pépites neuves ; l'appli (_g45LoiFut0) prend la plus ancienne cote de la saison. Les futures de la saison
       suivante sont publiées dès l'été → instantané d'AVANT la reprise à partir de 2027-28. */
    const F0 = lireJ('loi/fut0.json') || {}; let f0m = 0;
    for (const lg in FUT) { const k = lg + '|' + FUTY[lg]; if (!F0[k]) { F0[k] = { t: now, v: {} }; f0m = 1; } for (const id in FUT[lg]) if (F0[k].v[id] == null) { F0[k].v[id] = FUT[lg][id]; f0m = 1; } }
    if (f0m) fs.writeFileSync('loi/fut0.json', JSON.stringify(F0));
    for (const x of [].concat(H.L, out)) { if (now - x.t > 2 * 864e5) continue; const xid = String(x.jo ? x.tid : x.id), q = FUTY[x.lg] && F0[x.lg + '|' + FUTY[x.lg]]; if (x.fut0 == null && q && q.v[xid] != null) x.fut0 = q.v[xid]; }
    for (const x of [].concat(H.L, out)) {
      const xid = String(x.jo ? x.tid : x.id);   /* 20261118h : joueur → cote titre de son équipe */
      if (!FUT[x.lg] || now - x.t > 120 * 864e5 || FUT[x.lg][xid] == null) continue;
      if (x.fut == null) x.fut = FUT[x.lg][xid];
      if (x.fr == null && (x.r == null || now - x.t < 2 * 864e5)) x.fr = RG[x.lg][xid];   /* rang du jour du match (pas réécrit ensuite) */
    }
  }
  /* 20261116f : montante ouverte → les matchs JOUÉS par l'équipe depuis sa dernière pépite (pas notés parce que la série était sortie des
     bornes, ex. Bucks 14/11) sont ajoutés (sv: 1), dans l'ordre, jusqu'au 1er pari gagné ; le règlement plus bas les juge comme les autres. */
  { let nSv = 0; const der = {};
    for (const x of H.L) { if (x.r !== 0 && x.r !== 1) continue; const c = (x.sp || '') + '|' + x.id + '|' + x.k + '|' + (x.lieu || 'tout'); if (!der[c] || x.t > der[c].t) der[c] = x; }   /* 20261124t : par lieu */
    /* 20261124t : pépites pas encore jouées marquées mo par l'ancienne clé (sans lieu) → mo retiré si leur lieu n'a pas de montante ouverte */
    for (const x of H.L) if (x.r == null && x.mo && !x.sv && !ouv(x.sp, x.id, x.k, x.lieu)) delete x.mo;
    for (const c in der) {
      const x0 = der[c]; if (x0.r !== 0 || now - x0.t > 45 * 864e5) continue;
      const f = ((PARIS[x0.sp] || []).find((p) => p[0] === x0.k) || [])[2]; if (!f) continue;
      const base = `cotes/${SPN[x0.sp]}/${x0.lg}`; let sa = []; try { sa = fs.readdirSync(base).filter((q) => /^\d{4}(-\d{2})?$/.test(q)).sort().slice(-2); } catch (e) {}
      const M = []; for (const s0 of sa) { const q = lireJ(`${base}/${s0}/equipes/${x0.id}.json`); for (const m of ((q && q.m) || [])) if (m && m[0] > x0.t + 3 * 3600e3 && m[0] < now - 3 * 3600e3 && m[4] && m[4][0] != null && m[4][1] != null && (!US.has(x0.sp) || m[5] === 2)) M.push(m); }
      M.sort((a, b) => a[0] - b[0]); let nIci = 0;
      for (const m of M) {
        const eid = (String(x0.eid).indexOf('khl') === 0 ? 'khl' : '') + m[2], dom = m[3] === 'h', lx = x0.lieu || 'tout';
        if ((lx === 'dom' && !dom) || (lx === 'ext' && dom)) continue;   /* 20261124t : montante 🏠 / ✈️ → seulement les matchs de CE lieu */
        if (vus.has([eid, x0.id, x0.k, lx].join('|'))) break;
        vus.add([eid, x0.id, x0.k, lx].join('|'));   /* 20261124t : le suivi garde le lieu de la montante (avant : toujours « tout ») */
        H.L.push({ j: jourP(m[0]), t: m[0], sp: x0.sp, lg: x0.lg, ligue: x0.ligue, eid, id: x0.id, eq: x0.eq, adv: '', d: dom ? 1 : 0, lieu: lx, k: x0.k, lib: x0.lib, pire: Math.max(x0.pire, x0.cours + nIci + 1), ...(x0.pa != null ? { pa: x0.pa } : {}), cours: x0.cours + nIci + 1, logo: x0.logo || '', c: x0.c || '', r: null, sv: 1 });
        nSv++; nIci++;
        const p = dom ? +m[4][0] : +m[4][1], cc = dom ? +m[4][1] : +m[4][0]; if (f(p, cc, m[6] ? 1 : 0)) break;
      }
    }
    console.log('montantes : ' + nSv + ' match(s) suivi(s) ajouté(s)'); }
  /* 20261116c (Antoine : « pareil en Europe, Ligue des nations D on enlève, ex. Gibraltar contre Andorre ») : ESPN ne donne pas la ligue
     dans le match (season.slug = league-phase pour tous) ; le CLASSEMENT la donne (sondé par Antoine le 16/11 : children « Group A1 … D2 »)
     → groupe de l'équipe gardé dans grp (« D1 ») pour les pépites uefa.nations (neuves et déjà gardées). */
  try {
    const r = await fetch('https://site.api.espn.com/apis/v2/sports/soccer/uefa.nations/standings', { headers: { 'User-Agent': 'gones45-loi', Accept: 'application/json' } });
    if (r.ok) { const sj = await r.json(), GR = {};
      for (const c of sj.children || []) { const g = String(c.name || '').replace(/^Group\s*/i, ''); for (const e of ((c.standings && c.standings.entries) || [])) if (e.team && e.team.id) GR[String(e.team.id)] = g; }
      for (const x of [].concat(H.L, out)) if (x.lg === 'uefa.nations' && x.grp == null && GR[String(x.id)]) x.grp = GR[String(x.id)];
      console.log('Ligue des nations : groupes ' + Object.keys(GR).length + ' équipes'); }
  } catch (e) { console.log('classement Ligue des nations illisible', e.message); }
  /* 20261124j (Antoine : « Getafe c'est considéré comme équipe moyenne ? » → filtre de niveau foot « oui ») : rang de l'équipe dans SON championnat
     (miroir/soccer/<ligue>/standings.json, déjà archivé) gardé dans rg / nt (rang / nombre d'équipes) pour les pépites des championnats
     (neuves et déjà gardées) ; l'appli ne compte pas les 6 dernières places (nf 10). */
  try { const CH = ['fra.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'ned.1', 'por.1', 'fra.2', 'bra.1', 'arg.1'], RG = {};
    for (const lg of CH) { const st = lireJ(`miroir/soccer/${lg}/standings.json`); if (!st) continue; const EN = [];
      for (const c of (st.children && st.children.length ? st.children : [st])) EN.push(...(((c.standings || {}).entries) || []));
      const T = {}; EN.forEach((e) => { const r = ((e.stats || []).find((q) => q.name === 'rank') || {}).value; if (e.team && e.team.id && r) T[String(e.team.id)] = +r; });
      RG[lg] = { T, n: Object.keys(T).length }; }
    let nR = 0; for (const x of [].concat(H.L, out)) { if (x.sp !== 'soccer' || !RG[x.lg] || x.rg != null) continue; const r = RG[x.lg].T[String(x.jo ? x.tid : x.id)]; if (r) { x.rg = r; x.nt = RG[x.lg].n; nR++; } }
    console.log('rang championnat foot ajouté : ' + nR + ' pépites');
  } catch (e) { console.log('classements foot illisibles', e.message); }
  { const SBc = {};
    for (const x of H.L) {
      if (x.lg !== 'concacaf.nations.league' || x.stg != null) continue;
      for (const j of [jour(x.t), jour(x.t - 864e5)]) {
        if (!(j in SBc)) SBc[j] = await scoreboard('soccer', x.lg, j);
        const ev = SBc[j] && (SBc[j].events || []).find((e) => String(e.id) === String(x.eid));
        if (ev) { x.stg = (ev.season && ev.season.slug) || ''; break; }
      }
    } }   /* 20261107r : + couleur (fond de la carte) */
  /* 20261118h / k : règlement des pépites JOUEURS : ligne du joueur pour ce n° de match ; match joué par l'équipe mais pas par lui → -1 (n'a pas joué) */
  for (const x of H.L) {
    if (!x.jo || x.r != null || x.t > now - 3 * 3600e3) continue;
    const C = PJ[x.sp], f = pariCle(x.sp, x.k); if (!f) continue;
    const base = `cotes/${SPN[x.sp]}/${x.lg}`, sa = saisonsDe(base).slice(-2);
    let lj = null, joueEq = false;
    for (const s0 of sa) { const q = lireJ(`${base}/${s0}/joueurs/${x.jid}.json`); const y = q && (q.m || []).find((z) => String(z[2]) === String(x.eid)); if (y) lj = y;
      const qe = lireJ(`${base}/${s0}/equipes/${x.tid}.json`); if (qe && (qe.m || []).some((z) => String(z[2]) === String(x.eid) && z[4] && z[4][0] != null)) joueEq = true; }
    if (lj && lj[4] && C.joue(lj[4])) { x.r = f(lj[4]) ? 1 : 0; x.sc = C.sc(lj[4]); regles++; }
    else if ((lj && joueEq) || joueEq || x.t < now - 10 * 864e5) { x.r = -1; x.sc = 'n\'a pas joué'; regles++; }
  }
  for (const x of H.L) {
    if (x.r != null || x.t > now - 3 * 3600e3) continue;
    const f = ((PARIS[x.sp] || []).find((p) => p[0] === x.k) || [])[2]; if (!f) continue;
    const base = `cotes/${SPN[x.sp]}/${x.lg}`, eid = String(x.eid).replace(/^khl/, '');
    let sa = []; try { sa = fs.readdirSync(base).filter((q) => /^\d{4}(-\d{2})?$/.test(q)).sort().slice(-2); } catch (e) {}
    let m = null; for (const s0 of sa) { const q = lireJ(`${base}/${s0}/equipes/${x.id}.json`); const y = q && (q.m || []).find((z) => String(z[2]) === eid); if (y) m = y; }
    if (m && m[4] && m[4][0] != null && m[4][1] != null) { const dom = m[3] === 'h', p = dom ? +m[4][0] : +m[4][1], c = dom ? +m[4][1] : +m[4][0];
      x.r = f(p, c, m[6] ? 1 : 0) ? 1 : 0; x.sc = p + '-' + c + (US.has(x.sp) && m[6] ? ' (prol.)' : ''); regles++;
      if (x.k === 'vq' && p === c) { x.r = -1; x.sc += ' · remboursé'; } }   /* 20261220s : « Vainqueur » à égalité après prolongation (nul NFL) = remboursé par le book */
    else if (x.t < now - 10 * 864e5) { x.r = -1; regles++; }
  }
  H.L.sort((a, b) => b.t - a.t); H.at = now;
  fs.writeFileSync('loi/historique.json', JSON.stringify(H));
  fs.writeFileSync('loi/loi_series.json', JSON.stringify({ at: now, n: nMatchs, s: NSAI, L: out }));   /* 20261116k : réécrit avec grp / fut / fr (règles « non compté » de la liste du jour) */
  console.log(`Historique : ${H.L.length} pépites gardées (${neufs} nouvelles, ${regles} résultats lus)`);
}

/* 20261106i — 🔎 CRITÈRES DANS LE COCKPIT (Antoine : « si je veux Edmonton pour regarder ce que ça donne je suis obligé d'aller dans
   Compétitions / sport / équipe… parce que pas dans mon mur ») : index de TOUTES les équipes des championnats archivés, pour la recherche
   de l'appli. Nom complet ESPN (miroir standings.json, ex. « Paris Saint-Germain » : le foot retrouve l'équipe PAR LE NOM) ; sinon le nom
   court des archives (equipes.json de la dernière saison). Sortie : loi/equipes.json { at, L: [[sp, lg, ligue, id, nom, logo], …] }. */
{
  const IX = [], vusE = new Set();
  for (const [sp, lg] of [...LIGUES, ['hockey', 'khl'], ['basketball', 'nbl']]) {   /* 20261106m : + KHL (archive khl.yml) ; 20261231e : + 🇦🇺 NBL (capture « Cairns taipans » → « Aucune équipe trouvée ») */
    if (/^uefa\./.test(lg)) continue;   // coupes d'Europe : les clubs sont déjà dans leur championnat
    const st = lireJ(`miroir/${sp}/${lg}/standings.json`), noms = {};
    let ligN = (st && (st.abbreviation || st.name)) || { '270559': 'Top 14', '271937': 'Champions Cup', '272073': 'Challenge Cup', '3': 'NRL', khl: 'KHL', nbl: 'NBL' }[lg]   /* 20261114g (capture « Toulon · URC », « Stade Toulousain · Premiership ») : vrais noms des 2 coupes */ || '';
    if (st) JSON.stringify(st, (k, v) => { if (v && v.team && v.team.id && v.team.displayName && !noms[v.team.id]) { const Lg = v.team.logos || []; noms[v.team.id] = [v.team.displayName, (Lg.find((x) => (x.rel || []).includes('dark')) || Lg[0] || {}).href || '']; } return v; });
    const base = `cotes/${SPN[sp]}/${lg}`;
    let sa = []; try { sa = fs.readdirSync(base).filter((x) => /^\d{4}(-\d{2})?$/.test(x)).sort(); } catch (e) {}
    const eqj = sa.length ? lireJ(`${base}/${sa[sa.length - 1]}/equipes.json`) : null;
    const ids = new Set([...Object.keys(eqj || {}), ...Object.keys(noms)]);
    for (const id of ids) {
      const cle = sp + '|' + lg + '|' + id; if (vusE.has(cle)) continue; vusE.add(cle);
      if (sp === 'rugby' && (lg === '271937' || lg === '272073') && vusE.has('rugby|270559|' + id)) continue;   /* 20261114g : club du Top 14 = une seule ligne */
      const nom = (noms[id] && noms[id][0]) || (eqj && eqj[id] && eqj[id][0]) || ''; if (!nom) continue;
      IX.push([sp, lg, ligN || lg, String(id), nom, (noms[id] && noms[id][1]) || (sp === 'rugby' ? `https://a.espncdn.com/i/teamlogos/rugby/teams/500/${id}.png` : lg === 'nbl' && eqj && eqj[id] && eqj[id][1] ? `https://a.espncdn.com/i/teamlogos/nbl/500-dark/${String(eqj[id][1]).toLowerCase()}.png` : '')   /* 20261231e : logo NBL = sigle (vérifié 200) */]);
    }
  }
  /* 20261113h : sélections nationales (toutes celles vues dans les compétitions archivées), lg 'sel' ; l'appli met le nom français */
  { const vS = {};
    for (const lg of SEL) { let sa = []; try { sa = fs.readdirSync(`cotes/foot/${lg}`).filter((x) => /^\d{4}$/.test(x)); } catch (e) {}
      for (const s of sa) { const q = lireJ(`cotes/foot/${lg}/${s}/equipes.json`) || {}; for (const id of Object.keys(q)) if (q[id] && q[id][0] && !vS[id]) vS[id] = q[id][0]; } }
    for (const id of Object.keys(vS)) IX.push(['soccer', 'sel', 'Sélections', String(id), vS[id], `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`]); }
  /* 20261113k : sélections de RUGBY (Six Nations, Nations Championship, Coupe du monde, tests), lg 'rsel' */
  { const vR = {};
    for (const lg of ['180659', '17567', '164205', '289234', '244293']) { let sa = []; try { sa = fs.readdirSync(`cotes/rugby/${lg}`).filter((x) => /^\d{4}$/.test(x)); } catch (e) {}
      for (const s of sa) { const q = lireJ(`cotes/rugby/${lg}/${s}/equipes.json`) || {}; for (const id of Object.keys(q)) if (q[id] && q[id][0] && !vR[id]) vR[id] = q[id][0]; } }
    for (const id of Object.keys(vR)) IX.push(['rugby', 'rsel', 'Sélections rugby', String(id), vR[id], `https://a.espncdn.com/i/teamlogos/rugby/teams/500/${id}.png`]); }
  IX.sort((a, b) => a[4].localeCompare(b[4], 'fr'));
  fs.writeFileSync('loi/equipes.json', JSON.stringify({ at: now, L: IX }));
  console.log(`Index équipes : ${IX.length}`);
}
