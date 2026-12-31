// GONES45 — 📦 ARCHIVE DES COTES D'AVANT-MATCH (20261030y, Antoine : « c'est possible qu'on garde ces cotes après match ? quitte à créer un
// dossier spécial » → choix B). DraftKings (via l'API ESPN) efface les cotes joueurs après le match : ce robot les enregistre AVANT.
// Toutes les 2 h (cotes-archive.yml) : matchs des ligues ci-dessous qui commencent dans les 4 h → cotes principales (1N2, handicap,
// total : core …/odds fournisseur 100) + propBets utiles (joueurs, buts d'équipe, les deux marquent) + noms des joueurs (effectifs ESPN).
// Rangement (Antoine : « un dossier qui classe par championnat / équipes, et les matchs cotés ») : cotes/<sport>/<ligue>/<saison>/matchs/AAAA-MM.json
// (mois UTC du coup d'envoi) = { eid: fiche } (fiche : h / a = équipes {id, nom, ab, c}) ; une fiche est REMPLACÉE à chaque passage avant le
// match (dernière = la plus proche du coup d'envoi), jamais après. Lu par l'appli (fenêtre de match terminé, app.js 20261030y).
import fs from 'node:fs';

const LIGUES = [
  ['soccer', 'fra.1'], ['soccer', 'eng.1'], ['soccer', 'esp.1'], ['soccer', 'ita.1'], ['soccer', 'ger.1'],
  ['soccer', 'uefa.champions'], ['soccer', 'uefa.europa'], ['soccer', 'uefa.europa.conf'],
  ['hockey', 'nhl'], ['basketball', 'nba'], ['football', 'nfl'],
  // 20261031d (« il manque rien ? » → ligues ESPN du mur d'Antoine : Dodgers, PSV, Palmeiras, Boca, France… « ok ») :
  ['baseball', 'mlb'], ['soccer', 'ned.1'], ['soccer', 'por.1'], ['soccer', 'fra.2'], ['soccer', 'bra.1'], ['soccer', 'arg.1'],
  ['soccer', 'fifa.friendly'], ['soccer', 'uefa.nations'], ['soccer', 'fifa.worldq.uefa'], ['soccer', 'fifa.world'], ['soccer', 'uefa.euro'],
  // 20261113j (Antoine : sélections, « il manque qualifs Euro, Copa, CAN… » → « oui ») : SONDÉ le 13/11 (scoreboard ?dates=AAAAMM, robot sonde) :
  // uefa.euroq 2023 = 230 matchs (France 8), conmebol.america 2024 = 32, caf.nations 2024 = 52, caf.nations_qual, qualifs CDM des 5 autres
  // confédérations, concacaf.gold, concacaf.nations.league, afc.asian.cup 2024 = 51 (afc.asian = 400, mauvais code)
  ['soccer', 'uefa.euroq'], ['soccer', 'conmebol.america'], ['soccer', 'caf.nations'], ['soccer', 'caf.nations_qual'], ['soccer', 'fifa.worldq.conmebol'], ['soccer', 'fifa.worldq.caf'], ['soccer', 'fifa.worldq.afc'], ['soccer', 'fifa.worldq.concacaf'], ['soccer', 'fifa.worldq.ofc'], ['soccer', 'concacaf.gold'], ['soccer', 'concacaf.nations.league'], ['soccer', 'afc.asian.cup'],
  // 30/10 (« en rugby rien n'est monté ? » → Top 14 « oui ») : ESPN 270559 = calendrier, scores, compos (23 numéros) ; ni cotes, ni essais (sondé)
  ['rugby', '270559'],
  // 20261103k (sondes du 03/11 → « oui ») : stats joueurs rugby DISPONIBLES (essais…) ; + Champions Cup, Six Nations, NRL (rugby à XIII)
  ['rugby', '271937'], ['rugby', '180659'], ['rugby-league', '3'],
  // 20261103m (console d'Antoine : Challenge Cup ESPN = 500 par équipe dans l'appli) : + Challenge Cup, lue par l'appli comme la Champions Cup
  ['rugby', '272073'],
  // 20261113k (Antoine : « rugby, l'équipe de France, Nations Championship ? » → sonde → « oui ») : SONDÉ le 13/11 (robot sonde) : 17567 Nations Championship
  // (2026 = 36 matchs, France 6 ; France – Afrique du Sud 603999, compos 23 joueurs), 289234 tests internationaux (France 4 à 6 par an), 164205 Coupe du monde (2023 : 45)
  ['rugby', '17567'], ['rugby', '289234'], ['rugby', '164205'],
  // 20261113l (Antoine « oui ») : Rugby Championship (hémisphère Sud, sondé le 13/11 : 244293)
  ['rugby', '244293'],
  // 20261231b (Antoine : « on a pas le basket australien » → tuile NBL dans l'appli, puis « oui go archive ») : SONDÉ le 31/12 : ESPN basketball/nbl
  // scoreboard par mois (≈ 35 matchs / mois, 2022-23 → 2026-27), summary avec feuille joueurs (MIN PTS REB AST 3PT…) + quart-temps ; AUCUNE cote
  // (pickcenter / odds vides) → fiches sans cote, score + feuille. Saison septembre → avril = rangement juillet → juin, comme la NBA.
  ['basketball', 'nbl']
];
// saisons sur l'ANNÉE CIVILE (MLB, Brésil, Argentine, sélections nationales) : dossier « 2026 » au lieu de « 2026-27 »
const CIVIL = new Set(['244293', '17567', '289234', '164205', '180659', '3', 'mlb', 'bra.1', 'arg.1', 'fifa.friendly', 'uefa.nations', 'fifa.worldq.uefa', 'fifa.world', 'uefa.euro', 'uefa.euroq', 'conmebol.america', 'caf.nations', 'caf.nations_qual', 'fifa.worldq.conmebol', 'fifa.worldq.caf', 'fifa.worldq.afc', 'fifa.worldq.concacaf', 'fifa.worldq.ofc', 'concacaf.gold', 'concacaf.nations.league', 'afc.asian.cup']);   /* 20261113j */
// types propBets gardés (sondés par Antoine, 30/10) : joueurs + buts d'équipe + les deux marquent
/* 20261103f (Antoine : « total pts équipe il propose un cut ? » → « oui ») — NBA en plus, SONDÉ le 03/11 (Jazz @ Spurs 401909917) : 98 Team Total
   Points (ligne du total d'une ÉQUIPE, rangée comme les buts d'équipe → fiche.teq), et les VRAIES lignes over / under des joueurs : 1 Total Points,
   2 Total Assists, 3 Total Rebounds, 4 Total 3-Point FG, 87 pts + passes, 88 pts + reb, 89 passes + reb, 90 pts + reb + passes (→ fiche.j[id].o).
   Basket seulement (les mêmes numéros peuvent vouloir dire autre chose ailleurs). Anciennes saisons : propBets = 404. */
const TYPES_NBA = new Set(['98', '1', '2', '3', '4', '87', '88', '89', '90']);
const typeOk = (sp, t) => TYPES.has(t) || (sp === 'basketball' && TYPES_NBA.has(t));
const TYPES = new Set(['230', '39', '40', '219', '218', '232', '264', '31', '32', '33', '220', '221', '225', '226', '227', '327', '151', '253', '152', '153']);   /* 20261031x : 153 = « prolongation ? » (cote du OUI, NHL) → fiche.pro (1N2 60 min estimé) */
// 20261031f : 8 h au lieu de 4 h (Antoine : « on a pas les cotes des joueurs, faudra les garder ») → un passage de 2 h sauté par
// GitHub (fréquent sur un dépôt neuf) ne fait plus perdre un match ; chaque passage réécrit la fiche, la dernière avant le coup d'envoi reste.
const FENETRE = 8 * 3600e3;

// 20261031b (« vu qu'on fait tous les sports, faut classer par sport, championnat, équipe / joueur ») : rangement
// cotes/<sport>/<ligue>/<saison>/matchs/AAAA-MM.json + index recalculés à chaque passage : equipes.json, equipes/<id>.json (matchs de l'équipe),
// joueurs.json, joueurs/<idEspn>.json (historique du joueur : stats de la feuille + cotes gardées). Ancien rangement cotes/<ligue>/ migré.
const SPN = { soccer: 'foot', hockey: 'hockey', basketball: 'basket', football: 'football-us', baseball: 'baseball', rugby: 'rugby', 'rugby-league': 'rugby-xiii' };
const BASE = (sp, lg) => `cotes/${SPN[sp]}/${lg}`;
// 20261031c (« ça sera classé par saison ? ») : saison = juillet → juin pour tous les sports (2026-27 = 07/2026 → 06/2027, NFL comprise)
const SAISON = (mo, lg) => { if (CIVIL.has(lg)) return mo.slice(0, 4); const y = +mo.slice(0, 4), m = +mo.slice(5, 7); return m >= 7 ? y + '-' + String(y + 1).slice(2) : (y - 1) + '-' + String(y).slice(2); };
const FMOIS = (sp, lg, mo) => `${BASE(sp, lg)}/${SAISON(mo, lg)}/matchs/${mo}.json`;
const touchees = new Set();
for (const [sp, lg] of LIGUES) {   /* migration de l'ancien rangement */
  let L = []; try { L = fs.readdirSync(`cotes/${lg}`).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)); } catch (e) {}
  for (const f of L) { const dst = FMOIS(sp, lg, f.slice(0, 7)); fs.mkdirSync(dst.replace(/\/[^/]+$/, ''), { recursive: true }); let a = {}, b = {}; try { a = JSON.parse(fs.readFileSync(dst, 'utf8')); } catch (e) {} try { b = JSON.parse(fs.readFileSync(`cotes/${lg}/${f}`, 'utf8')); } catch (e) {} fs.writeFileSync(dst, JSON.stringify(Object.assign(b, a))); fs.unlinkSync(`cotes/${lg}/${f}`); }
  if (L.length) touchees.add(sp + '|' + lg);
  let L2 = []; try { L2 = fs.readdirSync(`${BASE(sp, lg)}/matchs`).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)); } catch (e) {}   /* rangement 20261031b → saisons */
  for (const f of L2) { const src = `${BASE(sp, lg)}/matchs/${f}`, dst = FMOIS(sp, lg, f.slice(0, 7)); fs.mkdirSync(dst.replace(/\/[^/]+$/, ''), { recursive: true }); let a = {}, b = {}; try { a = JSON.parse(fs.readFileSync(dst, 'utf8')); } catch (e) {} try { b = JSON.parse(fs.readFileSync(src, 'utf8')); } catch (e) {} fs.writeFileSync(dst, JSON.stringify(Object.assign(b, a))); fs.unlinkSync(src); touchees.add(sp + '|' + lg); }
  if (L2.length) { for (const x of ['equipes', 'joueurs']) { try { fs.rmSync(`${BASE(sp, lg)}/${x}`, { recursive: true, force: true }); fs.rmSync(`${BASE(sp, lg)}/${x}.json`, { force: true }); } catch (e) {} } try { fs.rmdirSync(`${BASE(sp, lg)}/matchs`); } catch (e) {} }
  try { if (L.length && !fs.readdirSync(`cotes/${lg}`).length) fs.rmdirSync(`cotes/${lg}`); } catch (e) {}
}
function indexer(sp, lg) {   /* une passe par saison présente */
  let SA = []; try { SA = fs.readdirSync(BASE(sp, lg)).filter((d) => /^\d{4}(-\d{2})?$/.test(d)); } catch (e) { return; }
  for (const sa of SA) indexerSaison(sp, lg, sa);
}
function indexerSaison(sp, lg, sa) {
  const B = BASE(sp, lg) + '/' + sa; let F = []; try { F = fs.readdirSync(`${B}/matchs`).filter((f) => /\.json$/.test(f)).sort(); } catch (e) { return; }
  const EQ = {}, JO = {}, ETAT = { n: 0, v2: 0, iv: 12 };   /* 20261114x : iv 12 = m[15] / m[16] */   /* 20261106v : iv 11 = 1er but des tiers m[14] */   /* 20261106k : iv 10 = périodes m[12] */   /* 20261103i : iv 9 = cotes 1N2 m[11] */   /* 20261103f : iv 8 = total d'équipe m[10] */   /* 20261103d : iv 7 = total m[9] */   /* 20261103b : iv 6 = handicap m[8] dans les équipes */   /* 30/10 : iv 5 = étiquettes banc / absent m[7] */   /* iv 2 = index joueurs avec côté (20261031o) ; iv 3 = équipes avec adversaire (20261031q) */   /* 20261031k : etat.json = matchs finis / relus avec cf + REM (l'appli ne lit les joueurs qu'à v2 = n) */
  for (const f of F) {
    const mo = f.slice(0, 7); let D = {}; try { D = JSON.parse(fs.readFileSync(`${B}/matchs/${f}`, 'utf8')); } catch (e) { continue; }
    for (const [id, x] of Object.entries(D)) {
      if (x.f) { ETAT.n++; if (x.v2) ETAT.v2++; }
      for (const k of ['h', 'a']) { const t = x[k] || {}; if (!t.id) continue; const e = EQ[t.id] || (EQ[t.id] = { nom: t.nom, ab: t.ab, c: t.c, m: [] }); e.m.push([x.t, mo, id, k, x.f ? [x.f.h, x.f.a] : null, x.ty == null ? -1 : x.ty, x.ot || 0, (x[k === 'h' ? 'a' : 'h'] || {}).id || '', (x.hc && x.hc.L != null && !isNaN(+x.hc.L)) ? (k === 'h' ? +x.hc.L : -x.hc.L) : null, (x.tot && x.tot.L != null && !isNaN(+x.tot.L)) ? +x.tot.L : null, (x.teq && x.teq[k] && x.teq[k].length && x.teq[k][0][0] != null) ? +x.teq[k][0][0] : null, (x.ml && (x.ml.h > 1 || x.ml.a > 1)) ? [k === 'h' ? x.ml.h || 0 : x.ml.a || 0, x.ml.d || 0, k === 'h' ? x.ml.a || 0 : x.ml.h || 0] : null, x.pe || null, x.q ? 1 : 0, x.b1 || null, (x.tot && (x.tot.o > 1 || x.tot.u > 1)) ? [x.tot.o || 0, x.tot.u || 0] : null, (x.hc && (x.hc.h > 1 || x.hc.a > 1)) ? (k === 'h' ? [x.hc.h || 0, x.hc.a || 0] : [x.hc.a || 0, x.hc.h || 0]) : null]);   /* 20261114x (essai 📉 des critères) : m[15] = cotes total du match [plus, moins] (ligne m[9]) ; m[16] = cotes handicap [équipe, adversaire] (ligne m[8]) */   /* 20261106v : m[14] = 1er but de chaque tiers ['h'|'a'|''] */   /* 20261106l : m[13] = 1 si match de qualification (coupes d'Europe) */   /* 20261106k : m[12] = scores par période [[dom, ext], …] (même ordre que m[4]) */   /* 20261103i : m[11] = cotes de fermeture [victoire, nul, défaite] de l'ÉQUIPE */   /* 20261103f : m[10] = total de l'équipe (ligne du book) */   /* 20261103d : m[9] = total du match (ligne du book) */   /* 20261103b : m[8] = handicap de l'ÉQUIPE (ligne domicile, signe inversé à l'extérieur) */   /* 20261031q : + adversaire (m[7]) */   /* 20261031l : + type (-1 inconnu), prolongation */ }
      /* 30/10 : m[7] = étiquette du match où le joueur N'A PAS joué — 'B' banc, 'A:<statut> <motif>' absent annoncé, 'D:<raison>' n'a pas
         joué (US) ; m[4] reste null (l'appli ne compte comme joués que les matchs avec stats → les séries ne changent pas). */
      const tag = {}, nomT = {}, cotT = {};
      for (const b of x.banc || []) { tag[b[0]] = 'B'; nomT[b[0]] = b[1]; cotT[b[0]] = b[2]; }
      for (const b of x.dnp || []) { tag[b[0]] = 'D:' + (b[3] || ''); nomT[b[0]] = b[1]; cotT[b[0]] = b[2]; }
      for (const b of x.abs || []) { tag[b[0]] = 'A:' + [b[3], b[4]].filter(Boolean).join(' '); nomT[b[0]] = b[1]; cotT[b[0]] = b[2]; }
      const ids = new Set([...Object.keys(x.st || {}), ...Object.keys(x.j || {}), ...Object.keys(tag)]);
      for (const pid of ids) {
        const st = (x.st || {})[pid], jc = (x.j || {})[pid], k = (st && st.k) || (jc && jc.k) || cotT[pid] || ''; if (!k) continue;
        const j = JO[pid] || (JO[pid] = { n: (st && st.n) || (jc && jc.n) || nomT[pid] || '', eq: (x[k] || {}).id || '', m: [] });
        const ligne = [x.t, mo, id, (x[k] || {}).id || '', st ? st.s : null, jc ? jc.o : null, k];   /* 20261031o : + côté h|a (Séries individuelles 🏠 / ✈️) */
        if (!st && tag[pid]) ligne.push(tag[pid]);
        j.eq = (x[k] || {}).id || j.eq; j.m.push(ligne);
      }
    }
  }
  fs.mkdirSync(`${B}/equipes`, { recursive: true }); fs.mkdirSync(`${B}/joueurs`, { recursive: true });
  const le = {}; for (const [id, e] of Object.entries(EQ)) { e.m.sort((a, b) => a[0] - b[0]); fs.writeFileSync(`${B}/equipes/${id}.json`, JSON.stringify(e)); le[id] = [e.nom, e.ab, e.m.length]; }
  const lj = {}; for (const [id, j] of Object.entries(JO)) { j.m.sort((a, b) => a[0] - b[0]); j.eq = (j.m[j.m.length - 1] || [])[3] || j.eq; /* 20261031h : club du DERNIER match */ fs.writeFileSync(`${B}/joueurs/${id}.json`, JSON.stringify(j)); const tt = {}; for (const m of j.m) for (const c of ['G', 'A', 'PTS', 'REB', 'AST', 'rTD', 'reTD', 'pTD']) { const v = +((m[4] || {})[c]) || 0; if (v) tt[c] = (tt[c] || 0) + v; } lj[id] = [j.n, j.eq, j.m.length, tt]; }   /* 20261031r : + totaux (classement de secours NHL) */
  fs.writeFileSync(`${B}/equipes.json`, JSON.stringify(le)); fs.writeFileSync(`${B}/etat.json`, JSON.stringify(ETAT)); fs.writeFileSync(`${B}/joueurs.json`, JSON.stringify(lj));
  console.log(`🗂️ index ${SPN[sp]}/${lg}/${sa} : ${Object.keys(le).length} équipes, ${Object.keys(lj).length} joueurs`);
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function lire(u) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (GONES45 archive)' } }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) {}
    await pause(800 * (i + 1));
  }
  return null;
}
const dec = (v) => {
  if (v && typeof v === 'object') v = v.decimal ?? v.american ?? v.value ?? v.odds;
  if (v == null) return 0; const m = parseFloat(String(v).trim().replace(/^\+/, '').replace(',', '.'));
  if (isNaN(m)) return 0; if (Math.abs(m) >= 100 && Math.abs(m) % 1 === 0) return Math.round((m > 0 ? m / 100 + 1 : 100 / Math.abs(m) + 1) * 100) / 100;
  return m > 1 ? m : 0;
};
/* 20261130i : cotes touchdown NFL lues sur la page ESPN « Odds » du match (voir plus bas). Renvoie { idEspn: { n, ab, o: { '29'|'31'|'32'|'33': cote } } }. */
const TD_COL = { 'FIRST TD': '29', 'ANYTIME TD': '31', '2+ TDS': '32', '3+ TDS': '33' };
async function tdPage(id) {
  const R = {};
  try {
    let html = '';
    for (let i = 0; i < 2 && !html; i++) { try { const r = await fetch(`https://www.espn.com/nfl/odds/_/gameId/${id}`, { headers: { 'User-Agent': 'Mozilla/5.0 (GONES45 archive)' } }); if (r.ok) html = await r.text(); } catch (e) {} if (!html) await pause(1000); }
    const m = "window['__espnfitt__']=", a = html.indexOf(m); if (a < 0) return R;
    const b = html.indexOf(';</script>', a); if (b < 0) return R;
    const D = JSON.parse(html.slice(a + m.length, b));
    const pbs = ((((D.page || {}).content || {}).gamepackage || {}).propBets) || [];
    for (const g of pbs) {
      if (!/touchdown scorer/i.test(g.displayName || '')) continue;
      for (const mk of g.markets || []) {
        const col = (mk.headers || []).map((h) => TD_COL[String(h).trim().toUpperCase()] || '');
        for (const sel of mk.selections || []) {
          const aid = String(sel.id || ''); if (!aid) continue;
          const r = R[aid] || (R[aid] = { n: sel.displayName || '', ab: String(sel.subtext || '').split(' ')[0] || '', o: {} });
          (sel.values || []).forEach((v, i) => { const d = dec(v && v.odds); if (col[i] && d > 1 && !(v && v.suspended)) r.o[col[i]] = d; });
          if (!Object.keys(r.o).length) delete R[aid];
        }
      }
    }
  } catch (e) { console.log('🏈 TD page ESPN ' + id + ' illisible : ' + (e.message || e)); }
  return R;
}
const cotePb = (x) => { let d = dec((x.odds || {}).decimal); const ov = (x.current || {}).over || {}; if (!(d > 1)) d = dec(ov.decimal ?? ov.value); if (!(d > 1)) d = dec((x.odds || {}).american) || dec(ov.american); return d > 1 ? d : 0; };

const maintenant = Date.now(), fichiers = {};
let nEv = 0, nJ = 0;
// 20261031a : RATTRAPAGE=<ligue> (bouton du robot, 4 saisons passées) → seulement la partie rattrapage, en fin de fichier
const RAT = process.env.RATTRAPAGE || (process.env.HC_LIGUE || process.env.PB_LIGUE || process.env.PE_LIGUE || process.env.KHL_ARCH || process.env.IDX_LIGUE || process.env.B1_LIGUE || process.env.TIT_LIGUE ? 'hc' : '');   /* 20261106k : + PE_LIGUE */   /* 20261103b : HC_LIGUE saute aussi le passage normal */
for (const [sp, lg] of (RAT ? [] : LIGUES)) {
  const jours = [0, 1].map((k) => new Date(maintenant + k * 864e5).toISOString().slice(0, 10).replace(/-/g, ''));
  const vus = new Set();
  for (const j of jours) {
    const sb = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/scoreboard?dates=${j}`);
    for (const e of (sb && sb.events) || []) {
      if (vus.has(e.id)) continue; vus.add(e.id);
      const t = Date.parse(e.date), st = ((e.status || {}).type || {});
      if (!(t > maintenant) || t - maintenant > FENETRE || st.completed || st.state === 'in') continue;
      const cp = (e.competitions || [])[0] || {}, eq = {};
      for (const c of cp.competitors || []) { const tm = c.team || {}; eq[c.homeAway === 'home' ? 'h' : 'a'] = { id: String(tm.id || ''), nom: tm.shortDisplayName || tm.displayName || '', ab: tm.abbreviation || '', c: tm.color ? '#' + tm.color : '' }; }
      const fiche = { lg, s: sp, t, n: e.name || '', h: eq.h || {}, a: eq.a || {}, at: maintenant, ty: (e.season || {}).type || 0 };
      // cotes principales
      const od = await lire(`https://sports.core.api.espn.com/v2/sports/${sp}/leagues/${lg}/events/${e.id}/competitions/${e.id}/odds`);
      const o = ((od && od.items) || []).find((x) => String((x.provider || {}).id) === '100') || ((od && od.items) || [])[0];
      if (o) {
        const H = o.homeTeamOdds || {}, A = o.awayTeamOdds || {}, cu = (T, k) => (T.current || {})[k] || (T.close || {})[k] || (T.open || {})[k];
        fiche.ml = { h: dec(H.moneyLine) || dec(cu(H, 'moneyLine')), a: dec(A.moneyLine) || dec(cu(A, 'moneyLine')), d: dec((o.drawOdds || {}).moneyLine) || dec(cu(o.drawOdds || {}, 'moneyLine')) };
        const s = parseFloat(o.spread); fiche.hc = { L: isNaN(s) ? null : s, h: dec(H.spreadOdds) || dec(cu(H, 'pointSpread')) || dec(cu(H, 'spread')), a: dec(A.spreadOdds) || dec(cu(A, 'pointSpread')) || dec(cu(A, 'spread')) };
        const ou = parseFloat(o.overUnder); fiche.tot = { L: isNaN(ou) ? null : ou, o: dec(o.overOdds) || dec((o.current || {}).over), u: dec(o.underOdds) || dec((o.current || {}).under) };
      }
      // propBets + noms
      const pb = await lire(`https://sports.core.api.espn.com/v2/sports/${sp}/leagues/${lg}/events/${e.id}/competitions/${e.id}/odds/100/propBets?limit=500`);
      const items = ((pb && pb.items) || []).filter((x) => typeOk(sp, String((x.type || {}).id)));
      /* 20261125 (relevé, Antoine « oui mets le relevé ») : pépite « touchdown » NFL jamais comptée faute de cote (sonde 24/11 : lignes 29-33 SANS prix
         chez ESPN, même 2 h avant le match) → par match NFL : lignes touchdown vues / avec un prix, pour trancher (garder les prix ou estimer). */
      if (sp === 'football') { const td = ((pb && pb.items) || []).filter((x) => /^(29|30|31|32|33)$/.test(String((x.type || {}).id)));
        console.log('🏈 relevé TD ' + e.id + ' (' + (e.name || '') + ') : ' + (pb ? (pb.count || 0) + ' lignes, ' : 'propBets illisibles, ') + td.length + ' lignes touchdown, ' + td.filter((x) => cotePb(x)).length + ' avec un prix'); }
      if (items.length) {
        const noms = {};
        for (const k of ['h', 'a']) {
          if (!fiche[k].id) continue;
          const ro = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/teams/${fiche[k].id}/roster`);
          let L = (ro && ro.athletes) || []; if (L.length && L[0] && L[0].items) L = L.flatMap((g) => g.items || []);
          for (const p of L) if (p && p.id) noms[String(p.id)] = [p.displayName || p.fullName || '', k];
        }
        const J = {}, T = { h: [], a: [] }, B = [];
        for (const x of items) {
          const ty = String(x.type.id), d = cotePb(x); if (!d) continue;
          const tg = parseFloat(((x.current || {}).target || {}).value), cible = isNaN(tg) ? null : tg;
          if (ty === '152') { B.push(d); continue; }
          if (ty === '153') { fiche.pro = d; continue; }
          if (ty === '151' || ty === '253' || (sp === 'basketball' && ty === '98')) {   /* 20261103f : 98 = total de points d'une équipe NBA */ const tm = String((x.team || {}).$ref || '').match(/teams\/(\d+)/); const k = tm && tm[1] === fiche.h.id ? 'h' : (tm && tm[1] === fiche.a.id ? 'a' : ''); if (k && cible != null) T[k].push([cible, d]); continue; }
          const a = String((x.athlete || {}).$ref || '').match(/athletes\/(\d+)/); if (!a) continue;
          const nm = noms[a[1]]; if (!nm || !nm[0]) continue;
          const jj = J[a[1]] || (J[a[1]] = { n: nm[0], k: nm[1], o: {} }); (jj.o[ty] = jj.o[ty] || []).push([cible, d]);
        }
        if (Object.keys(J).length) { fiche.j = J; nJ += Object.keys(J).length; }
        if (T.h.length || T.a.length) fiche.teq = T;
        if (B.length >= 2) fiche.bts = { o: B[0], n: B[1] };   // ordre reçu = oui puis non (comme la page ESPN)
      }
      /* 20261130i (Antoine « oui ») : cotes TOUCHDOWN NFL. L'API core (propBets 29-33) n'a AUCUN prix (relevé 25-29/11 : 0 sur ~130 lignes / match),
         mais la page ESPN « Odds » du match les écrit dans son bloc de données (window['__espnfitt__'] → page.content.gamepackage.propBets,
         « Touchdown Scorer Props », source d'Antoine du 30/11 : Panthers @ Buccaneers 401873094). Même donnée DraftKings que les propBets ESPN,
         lue sur espn.com (jamais sur DraftKings). ~8 joueurs par match seulement (ceux qu'ESPN affiche). Rangé comme les autres lignes joueurs :
         fiche.j[id].o['29'] 1er TD, '31' TD à tout moment, '32' 2 TD ou +, '33' 3 TD ou + → [[null, cote décimale]] (lu par l'appli tel quel).
         Page changée / illisible → rien de rangé, le robot continue (et l'ancien passage reste gardé, cf. fusion plus bas). */
      if (sp === 'football' && lg === 'nfl') {
        const tdp = await tdPage(e.id); let nTd = 0;
        for (const [aid, r] of Object.entries(tdp)) {
          const J0 = fiche.j || (fiche.j = {}); const k = r.ab && r.ab === fiche.h.ab ? 'h' : (r.ab && r.ab === fiche.a.ab ? 'a' : '');
          const jj = J0[aid] || (J0[aid] = { n: r.n, k, o: {} }); if (!jj.k && k) jj.k = k;
          for (const [ty, d] of Object.entries(r.o)) { jj.o[ty] = [[null, d]]; nTd++; }
        }
        console.log('🏈 TD page ESPN ' + e.id + ' : ' + Object.keys(tdp).length + ' joueurs, ' + nTd + ' cotes');
      }
      const cle = FMOIS(sp, lg, new Date(t).toISOString().slice(0, 7)).replace(/\.json$/, ''); touchees.add(sp + '|' + lg);
      (fichiers[cle] = fichiers[cle] || {})[String(e.id)] = fiche; nEv++;
      await pause(300);
    }
  }
}
for (const [cle, F] of Object.entries(fichiers)) {
  const p = `${cle}.json`;
  fs.mkdirSync(p.replace(/\/[^/]+$/, ''), { recursive: true });
  let old = {}; try { old = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) {}
  for (const [id, f] of Object.entries(F)) {
    if (old[id] && old[id].t <= maintenant) continue;   // jamais après le coup d'envoi
    // 20261031f : un passage sans cotes joueurs / équipe (ESPN muet, retirées) n'efface pas celles d'un passage précédent
    if (old[id]) for (const k of ['j', 'teq', 'bts', 'ml', 'hc', 'tot']) if (f[k] == null && old[id][k] != null) f[k] = old[id][k];
    old[id] = f;
  }
  fs.writeFileSync(p, JSON.stringify(old));
}
// 20261030z (« ajoute les buteurs et passeurs, pointeurs, TD… en fait un max d'info ») : FEUILLE DE MATCH gardée avec le score. SONDÉ
// (robot sonde-resume, 29/10 : Bologna @ Milan, Lyon @ PSG, Flyers @ Capitals, Heat @ Hawks, Cowboys @ Eagles) :
//  foot   keyEvents[] {type.type 'goal', scoringPlay, clock.displayValue « 72' », team.id, participants[0] = buteur, [1] = passeur}
//         + rosters[].roster[] {athlete.id, starter, stats[] {name, value}} → f.bu = [[minute, idButeur, idPasseur, h|a, texte court]]
//  NHL    boxscore.players[].statistics forwards / defenses / skaters [G, A, SOG, PIM, +/-, TOI…] + goalies [GA, SA, SV…]
//  NBA    boxscore.players[].statistics (une catégorie) [MIN, PTS, FG, 3PT, FT, REB, AST, TO, STL, BLK…]
//  NFL    boxscore.players[].statistics passing / rushing / receiving / interceptions… (labels YDS, TD, REC, INT) + scoringPlays
// → f.st = { idEspn: { n, k (h|a), s: { stat: valeur ≠ 0 } } } (stats choisies par sport, valeurs nulles non gardées).
const FOOT_ST = { expectedGoals: 'XG', expectedAssists: 'XA', totalGoals: 'G', goalAssists: 'A', totalShots: 'T', shotsOnTarget: 'TC', yellowCards: 'J', redCards: 'R', foulsCommitted: 'F', offsides: 'HJ', saves: 'AR', ownGoals: 'CSC' };
const US_ST = {
  hockey: { G: 'G', A: 'A', SOG: 'TC', PIM: 'PIM', '+/-': 'PM', SV: 'AR', GA: 'BE', TOI: 'TOI' },
  basketball: { MIN: 'MIN', PTS: 'PTS', REB: 'REB', AST: 'AST', '3PT': '3PT', STL: 'INT', BLK: 'CTR', TO: 'BP' },
  baseball: { 'batting:H': 'H', 'batting:R': 'R', 'batting:RBI': 'RBI', 'batting:HR': 'HR', 'batting:BB': 'BB', 'batting:K': 'K', 'batting:SB': 'SB', 'pitching:IP': 'IP', 'pitching:H': 'pH', 'pitching:ER': 'ER', 'pitching:BB': 'pBB', 'pitching:K': 'pK' },   /* 20261031d, NON sondé : libellé absent = rien */
  football: { 'passing:YDS': 'pY', 'passing:TD': 'pTD', 'passing:INT': 'pINT', 'rushing:CAR': 'CAR', 'rushing:YDS': 'rY', 'rushing:TD': 'rTD', 'receiving:REC': 'REC', 'receiving:YDS': 'reY', 'receiving:TD': 'reTD', 'interceptions:INT': 'INT', 'defensive:SACKS': 'SACK', 'kicking:PTS': 'KPTS' }
};
// 20261031l (critères NHL / NBA / NFL sur les archives) : SONDÉ (robot sonde, 29/10) scoreboard events[].season { year, type 1 présaison / 2 saison
// régulière / 3 séries } ; status.type.detail « Final », « Final/OT », « Final/SO », « Final/2OT » → fiche.ty, fiche.ot (même règle que l'appli : SO 2, OT 1).
const otDe = (d) => (/\bSO\b/.test(d || '') ? 2 : (/\bOT\b/.test(d || '') ? 1 : 0));
/* 20261103l (Antoine : « on peut rien trouver pour cette année ? ») — ESPN n'a plus les stats joueurs du Top 14 depuis 2024-25 (summary.rosters sans
   stats), MAIS SONDÉ le 03/11 (Toulon – La Rochelle 602697) : core …/events/<id>/competitions/<id>/plays = 52 actions { type.text « try »,
   « yellow card »…, participants[0].athlete.$ref …/athletes/<id> } → essais / cartons / transformations / pénalités comptés par joueur quand la
   feuille n'a aucun essai (E). Points refaits (XV : 5 / 2 / 3 / 3 ; XIII : 4 / 2 / 2 / 1). ESPN seulement (CGU LNR : usage privé). */
async function rugbyActions(f, sp, lg, id) {
  if (sp !== 'rugby' && sp !== 'rugby-league') return;
  const st = f.st || (f.st = {}); if (Object.values(st).some((o) => o.s && o.s.E)) return;
  const j = await lire(`https://sports.core.api.espn.com/v2/sports/${sp}/leagues/${lg}/events/${id}/competitions/${id}/plays?limit=400`); if (!j || !j.items) return;
  const T = { try: 'E', 'penalty try': 'E', conversion: 'TR', 'penalty goal': 'PEN', 'drop goal': 'DROP', 'yellow card': 'J', 'red card': 'R' };
  const XIII = sp === 'rugby-league', PT = { E: XIII ? 4 : 5, TR: 2, PEN: XIII ? 2 : 3, DROP: XIII ? 1 : 3 };
  let n = 0;
  for (const x of j.items) {
    const c = T[String((x.type || {}).text || '').toLowerCase()]; if (!c) continue;
    const m = String((((x.participants || [])[0] || {}).athlete || {}).$ref || '').match(/athletes\/(\d+)/); if (!m) continue;
    const o = st[m[1]] || (st[m[1]] = { n: '', k: '', s: {} }); o.s[c] = (o.s[c] || 0) + 1; if (PT[c]) o.s.PTS = (o.s.PTS || 0) + PT[c]; n++;
  }
  if (n) f.ac = 1;   /* stats venues des actions (plays) */
}
function periodes(cs) {   /* 20261106k : competitors ESPN → [[dom, ext], …] par période, ou null */
  const ho = (cs || []).find((x) => x.homeAway === 'home'), aw = (cs || []).find((x) => x.homeAway === 'away'); if (!ho || !aw) return null;
  const v = (l) => { const n = parseInt(l.displayValue != null ? l.displayValue : l.value, 10); return isNaN(n) ? null : n; };
  const H = ho.linescores || [], A = aw.linescores || [], out = [];
  for (let i = 0; i < Math.max(H.length, A.length); i++) { const h = H[i] ? v(H[i]) : null, a = A[i] ? v(A[i]) : null; if (h == null || a == null) return out.length >= 3 ? out : null; out.push([h, a]); }
  return out.length >= 3 ? out : null;
}
/* 20261106v — 🏒 1er BUT DE CHAQUE TIERS (Antoine : « 1er but du tiers dans l'onglet Tiers-temps »). SONDÉ le 06/11 (console d'Antoine, summary NHL) :
   plays[] filtrés scoringPlay, dans l'ordre du match, { period.number, clock, team.id } → f.b1 = ['h' | 'a' | ''] pour les tiers 1, 2, 3 ('' = aucun but). */
function premiersButs(f, sm) {
  const P = ((sm && sm.plays) || []).filter((x) => x && x.scoringPlay), b = ['', '', ''];
  if (!P.length && !(f.pe && f.pe.slice(0, 3).every((x) => x[0] + x[1] === 0))) return null;
  for (const x of P) { const n = +((x.period || {}).number); if (!(n >= 1 && n <= 3) || b[n - 1]) continue; const t = String((x.team || {}).id || ''); b[n - 1] = t === String((f.h || {}).id) ? 'h' : (t === String((f.a || {}).id) ? 'a' : '?'); }
  return b.includes('?') ? null : b;
}
/* déduit sans fiche quand c'est sûr (une seule équipe a marqué dans le tiers, ou 0-0) ; null si les deux ont marqué */
function b1DePe(pe) { if (!pe || pe.length < 3) return null; const b = []; for (let i = 0; i < 3; i++) { const [h, a] = pe[i]; if (h && a) return null; b.push(h ? 'h' : a ? 'a' : ''); } return b; }
function feuille(f, sm, sp, id) {
  const kDe = (tid) => (String(tid) === String(f.h.id) ? 'h' : (String(tid) === String(f.a.id) ? 'a' : ''));
  const st = {};
  /* 20261106k — 🏒 TIERS-TEMPS (Antoine : « buts par tiers-temps à faire aussi, KHL et NHL » + captures des paris par tiers du book).
     SONDÉ le 06/11 (console d'Antoine, scoreboard NHL) : competitors[].linescores = [{ value, period 1/2/3(/4 prolongation) }] → f.pe = [[dom, ext], …]
     un couple par période, même ordre que f.f (domicile, extérieur). */
  /* 20261123e (« 3 » = quart-temps avec le plus de points NBA / NFL ; SONDÉ console d'Antoine 23/11 : scoreboard NBA 20261120, NFL 20261116 et
     NBA 20240115 → competitors[].linescores [{ period 1-4, value }] partout) : f.pe aussi pour le basket et le foot US (quarts-temps). */
  if (sp === 'basketball' || sp === 'football') { try { const pe = periodes((((sm.header || {}).competitions || [])[0] || {}).competitors); if (pe && pe.length >= 4) f.pe = pe; } catch (e) {} }
  if (sp === 'hockey') { try { const pe = periodes((((sm.header || {}).competitions || [])[0] || {}).competitors); if (pe) f.pe = pe; } catch (e) {} try { const b1 = premiersButs(f, sm); if (b1) f.b1 = b1; } catch (e) {} }
  const met = (id, n, k, cle, v) => { if (v == null || v === '' || +v === 0 || isNaN(+v) && cle !== 'TOI' && cle !== 'MIN') return; const o = st[id] || (st[id] = { n, k, s: {} }); o.s[cle] = isNaN(+v) ? v : +v; };
  if (sp === 'soccer') {
    // 20261031k (« on n'aura plus besoin des archives ESPN ? » → « go, fais en sorte ») : feuille d'ÉQUIPE pour les critères 4 saisons de l'appli,
    // MÊME format que _g45CrFeuille (app.js) : f.cf = [tirs dom, tirs ext, cadrés dom, cadrés ext, MT dom, MT ext, 1er but 'h'|'a'|'', corners dom,
    // corners ext, cartons dom, cartons ext] (boxscore.teams[].statistics, header…competitors[].linescores[0], keyEvents scoringPlay).
    try {
      const cs = (((sm.header || {}).competitions || [])[0] || {}).competitors || [], ho = cs.find((x) => x.homeAway === 'home'), aw = cs.find((x) => x.homeAway === 'away');
      if (ho && aw) {
        const stt = (tid, nm) => { let v = 0; const T = ((sm.boxscore || {}).teams || []).find((t) => t.team && String(t.team.id) === String(tid)); for (const x of (T && T.statistics) || []) if (x.name === nm) v = parseFloat(x.displayValue != null ? x.displayValue : x.value) || 0; return v; };
        const mt = (x) => { const l = x.linescores || []; return l.length ? (parseInt(l[0].displayValue != null ? l[0].displayValue : l[0].value, 10) || 0) : null; };
        const bt = (sm.keyEvents || []).find((k) => k.scoringPlay) || {}; let pr = '';
        if (bt.team) pr = String(bt.team.id) === String(ho.id) ? 'h' : (String(bt.team.id) === String(aw.id) ? 'a' : '');
        const hS = stt(ho.id, 'totalShots'), aS = stt(aw.id, 'totalShots');
        if (hS || aS) f.cf = [hS, aS, stt(ho.id, 'shotsOnTarget'), stt(aw.id, 'shotsOnTarget'), mt(ho), mt(aw), pr, stt(ho.id, 'wonCorners'), stt(aw.id, 'wonCorners'),
          stt(ho.id, 'yellowCards') + stt(ho.id, 'redCards'), stt(aw.id, 'yellowCards') + stt(aw.id, 'redCards')];
      }
    } catch (e) {}
    f.bu = (sm.keyEvents || []).filter((x) => x.scoringPlay).map((x) => { const P = x.participants || []; return [String((x.clock || {}).displayValue || ''), String(((P[0] || {}).athlete || {}).id || ''), String(((P[1] || {}).athlete || {}).id || ''), kDe((x.team || {}).id), String(x.shortText || '').slice(0, 60)]; });
    for (const ro of sm.rosters || []) { const k = kDe((ro.team || {}).id); for (const p of ro.roster || []) { const a = p.athlete || {}; if (!a.id) continue; if (p.starter) met(a.id, a.displayName, k, 'TIT', 1); if (p.subbedIn) met(a.id, a.displayName, k, 'REM', 1);   /* 20261031k : entré en jeu (sondé : roster subbedIn true) → présent même sans stat */ for (const x of p.stats || []) if (FOOT_ST[x.name]) met(a.id, a.displayName, k, FOOT_ST[x.name], x.value); } }
  } else if (sp === 'rugby' || sp === 'rugby-league') {
    // 30/10 : SONDÉ (La Rochelle – Bordeaux-Bègles) : boxscore / keyEvents / scoringPlays VIDES ; rosters = 23 par équipe, jersey 1-15 = titulaires
    // (starter toujours false chez ESPN) → s.N = numéro, TIT (1-15) ou REMP (16-23, entrée non connue)
    // 20261103k : SONDÉ (Top 14, Six Nations, NRL) — roster[].stats a maintenant tries, tryAssists, points, conversionGoals, penaltyGoals… ; XIII :
    // titulaires 1-13. E essais, PE passes d'essai, PTS points, TR transformations, PEN pénalités, DROP, J / R cartons, M mètres, PL plaquages, FR franchissements.
    const RG = { tries: 'E', tryAssists: 'PE', points: 'PTS', conversionGoals: 'TR', penaltyGoals: 'PEN', dropGoalsConverted: 'DROP', yellowCards: 'J', redCards: 'R', metres: 'M', tackles: 'PL', cleanBreaks: 'FR' }, NT = sp === 'rugby-league' ? 13 : 15;
    for (const ro of sm.rosters || []) { const k = kDe((ro.team || {}).id); for (const p of ro.roster || []) { const a = p.athlete || {}, n = parseInt(p.jersey, 10); if (!a.id || !n) continue;
      const o = st[a.id] || (st[a.id] = { n: a.displayName || '', k, s: {} }); o.s.N = n; o.s[n <= NT ? 'TIT' : 'REMP'] = 1;
      for (const x of p.stats || []) { const c = RG[x.name], v = +x.value; if (c && v) o.s[c] = v; } } }
  } else {
    const M = US_ST[sp] || {};
    for (const eq of (sm.boxscore || {}).players || []) {
      const k = kDe((eq.team || {}).id);
      for (const cat of eq.statistics || []) {
        const lab = cat.labels || [];
        for (const a of cat.athletes || []) {
          const at = a.athlete || {}; if (!at.id || a.didNotPlay) continue;
          if (sp === 'basketball' && a.starter) met(String(at.id), at.displayName, k, 'TIT', 1);   /* 20261126a (Anfernee Simons, pépite 3+ passes, remplaçant ce soir : « oui ») : titulaire NBA (SONDÉ 25/11 : boxscore athletes[].starter, match commencé) → 🪑 sur la pépite */
          met(String(at.id), at.displayName, k, 'J', 1);   /* 20261031n : a joué (même sans stat) = présence, comme _g45JouPresents de l'appli */
          const cn = cat.name || cat.type;   /* 20261031l : SONDÉ MLB (29/10) — catégories sans name, type « batting » / « pitching » */
          lab.forEach((L, i) => { const c = M[(cn ? cn + ':' : '') + L] || (sp !== 'football' ? M[L] : null); if (!c) return; let v = (a.stats || [])[i]; if (c === '3PT') v = parseInt(String(v || '').split('-')[0], 10); met(String(at.id), at.displayName, k, c, v); });
        }
      }
    }
    if (sp === 'football') f.bu = (sm.scoringPlays || []).map((x) => [String(((x.period || {}).number || '')) + 'QT ' + String((x.clock || {}).displayValue || ''), '', '', kDe((x.team || {}).id), String(x.text || '').slice(0, 70)]);
  }
  if (Object.keys(st).length) f.st = st;
  /* 30/10 (Antoine : « on sait les joueurs de chaque équipe qui jouent, même absents de dernière minute ? » → « oui ») :
     f.banc = remplaçants restés sur le banc (foot : rosters ni titulaire ni entré) [[id, nom, côté]] ;
     f.abs  = absents annoncés par ESPN (injuries, résumé du match ou copie d'avant-match du miroir) [[id, nom, côté, statut O|DD|Q…, motif]]
              — ESPN n'en publie PAS pour le foot (vérifié le 30/10 sur 7 matchs), seulement NBA / NHL / NFL / MLB ;
     f.dnp  = sports US : n'a pas joué, avec la raison d'ESPN (didNotPlay / reason) [[id, nom, côté, raison]]. */
  try {
    if (sp === 'soccer') {
      const banc = [];
      for (const ro of sm.rosters || []) { const k = kDe((ro.team || {}).id); for (const p of ro.roster || []) { const a = p.athlete || {}; if (a.id && !p.starter && !p.subbedIn) banc.push([String(a.id), a.displayName || '', k]); } }
      if (banc.length) f.banc = banc;
    } else {
      const dnp = [];
      for (const eq of (sm.boxscore || {}).players || []) { const k = kDe((eq.team || {}).id); for (const cat of eq.statistics || []) for (const a of cat.athletes || []) { const at = a.athlete || {}; if (at.id && a.didNotPlay && !dnp.some((x) => x[0] === String(at.id))) dnp.push([String(at.id), at.displayName || '', k, String(a.reason || '').slice(0, 40)]); } }
      if (dnp.length) f.dnp = dnp;
    }
    let inj = sm.injuries;
    if (!(inj && inj.length) && id) { try { inj = (JSON.parse(fs.readFileSync(`miroir/${sp}/${f.lg}/resumes/${id}.json`, 'utf8')) || {}).injuries; } catch (e) {} }
    const abs = [];
    for (const T of inj || []) { const k = kDe((T.team || {}).id); for (const i of T.injuries || []) { const a = i.athlete || {}; if (!a.id) continue; const d = i.details || {};
      abs.push([String(a.id), a.displayName || '', k, ((i.type || {}).abbreviation || i.status || ''), [d.type, d.detail].filter((x) => x && x !== 'Not Specified').join(' ').slice(0, 30)]); } }
    if (abs.length) f.abs = abs;
  } catch (e) {}
}
// 20261030z : score final des matchs gardés (onglet « 📦 Cotes gardées » : carte verte / jaune / rouge) — mois en cours et précédent,
// matchs commencés depuis plus de 3 h sans score → summary ESPN (header.competitions[0].competitors[].score, match fini seulement).
let nSc = 0;
if (!RAT) {
const moisL = [0, -1].map((k) => { const d = new Date(maintenant); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 7); });
for (const [sp, lg] of LIGUES) {
  for (const mo of moisL) {
    const p = FMOIS(sp, lg, mo); let F; try { F = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
    let maj = false;
    for (const [id, f] of Object.entries(F)) {
      if (f.f || !(f.t < maintenant - 3 * 3600e3) || f.t < maintenant - 10 * 864e5) continue;
      const sm = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/summary?event=${id}`);
      const cp = ((((sm || {}).header || {}).competitions) || [])[0] || {}, st = ((cp.status || {}).type || {});
      if (!st.completed) continue;
      const sc = {}; for (const c of cp.competitors || []) sc[c.homeAway === 'home' ? 'h' : 'a'] = parseInt(c.score, 10);
      if (!isNaN(sc.h) && !isNaN(sc.a)) { f.f = sc; maj = true; nSc++; f.ot = otDe(st.detail || st.shortDetail); }
      try { feuille(f, sm, sp, id); } catch (e) { console.log('feuille ' + id + ' : ' + e.message); }
      try { await rugbyActions(f, sp, lg, id); } catch (e) {}   /* 20261103l */
      f.v2 = 1;   /* 20261031k / n : feuille complète */
      await pause(200);
    }
    if (maj) { fs.writeFileSync(p, JSON.stringify(F)); touchees.add(sp + '|' + lg); }
  }
}
}   /* fin !RAT */
if (!RAT) for (const x of touchees) { const [sp, lg] = x.split('|'); indexer(sp, lg); }
// 20261031k : saison sans etat.json (indexée avant ce fichier, ex. par un rattrapage plus ancien) → réindexée une fois
if (!RAT) for (const [sp, lg] of LIGUES) { if (touchees.has(sp + '|' + lg)) continue; let SA = []; try { SA = fs.readdirSync(BASE(sp, lg)).filter((d) => /^\d{4}(-\d{2})?$/.test(d)); } catch (e) {} for (const sa of SA) { let et = null; try { et = JSON.parse(fs.readFileSync(`${BASE(sp, lg)}/${sa}/etat.json`, 'utf8')); } catch (e) {} if (!et || !(et.iv >= 9)) indexerSaison(sp, lg, sa);   /* 20261103b : iv 6 (handicap m[8]) → toutes les saisons réindexées une fois */ } }   /* 20261031o : index plus ancien → refait */
if (!RAT) console.log(`📦 scores ajoutés : ${nSc}`);
// ═══ 20261031h — ↪️ CARRIÈRES (Antoine : « attention, lors d'un transfert… » puis « et les archives le savent ? »). Chaque match note déjà le club
// du joueur CE jour-là, mais un joueur qui change de championnat (Lyon → Chelsea) avait 2 fiches sans lien. Fiche CENTRALE par sport :
// cotes/<sport>/joueurs/<idEspn>.json = { n, eq (club du dernier match), lg, c: [[ligue, saison, idClub, nomClub, nbMatchs, 1er t, dernier t]] }
// (ordre chronologique ; un transfert en cours de saison = 2 lignes), + cotes/<sport>/joueurs.json = { id: [nom, club, ligue, nb lignes] }.
// Recalculé par le robot des 2 h seulement (le rattrapage tourne en parallèle : pas de fichier commun → pas de conflit Git).
function carrieres() {
  for (const spn of Object.values(SPN)) {
    const R = `cotes/${spn}`; let LG = []; try { LG = fs.readdirSync(R).filter((d) => d !== 'joueurs' && fs.statSync(`${R}/${d}`).isDirectory()); } catch (e) { continue; }
    const G = {};
    for (const lg of LG) {
      let SA = []; try { SA = fs.readdirSync(`${R}/${lg}`).filter((d) => /^\d{4}(-\d{2})?$/.test(d)); } catch (e) {}
      for (const sa of SA) {
        let EQ = {}, F = []; try { EQ = JSON.parse(fs.readFileSync(`${R}/${lg}/${sa}/equipes.json`, 'utf8')); } catch (e) {}
        try { F = fs.readdirSync(`${R}/${lg}/${sa}/joueurs`); } catch (e) {}
        for (const f of F) {
          let j; try { j = JSON.parse(fs.readFileSync(`${R}/${lg}/${sa}/joueurs/${f}`, 'utf8')); } catch (e) { continue; }
          const id = f.replace(/\.json$/, ''), g = G[id] || (G[id] = { n: j.n, c: [] }), parEq = {};
          for (const m of j.m || []) { const e = m[3] || '', x = parEq[e] || (parEq[e] = [lg, sa, e, (EQ[e] || [])[0] || '', 0, m[0], m[0]]); x[4]++; if (m[0] < x[5]) x[5] = m[0]; if (m[0] > x[6]) x[6] = m[0]; }
          g.c.push(...Object.values(parEq)); if (j.n) g.n = j.n;
        }
      }
    }
    if (!Object.keys(G).length) continue;
    fs.mkdirSync(`${R}/joueurs`, { recursive: true });
    const idx = {};
    for (const [id, g] of Object.entries(G)) {
      g.c.sort((a, b) => a[5] - b[5]); const nat = g.c.filter((x) => /^[a-z]{3}\.\d$|^(nhl|nba|nfl|mlb)$/.test(x[0])), d = (nat.length ? nat : g.c)[(nat.length ? nat : g.c).length - 1]; g.eq = d[3]; g.lg = d[0];   /* championnat national d'abord (pas la C1) */
      const p = `${R}/joueurs/${id}.json`, txt = JSON.stringify(g); let old = ''; try { old = fs.readFileSync(p, 'utf8'); } catch (e) {}
      if (old !== txt) fs.writeFileSync(p, txt);
      idx[id] = [g.n, g.eq, g.lg, g.c.length];
    }
    fs.writeFileSync(`${R}/joueurs.json`, JSON.stringify(idx));
    console.log(`↪️ carrières ${spn} : ${Object.keys(G).length} joueurs`);
  }
}
if (!RAT) carrieres();
if (!RAT) console.log(`📦 cotes gardées : ${nEv} match(s), ${nJ} joueur(s) avec cote, fichiers ${Object.keys(fichiers).join(', ') || 'aucun'}`);

// ═══ 20261031a — RATTRAPAGE DES 4 SAISONS PASSÉES (Antoine : « le gourmand : on n'a qu'à choper depuis 4 ans », dépôt à part gones45-archives
// pour ne pas alourdir gones45). Une ligue par passage (RATTRAPAGE=fra.1…). Scoreboard PAR MOIS (dates=AAAAMM, SONDÉ le 16/09 : 200) depuis
// 4 saisons, matchs finis → summary : score, feuille de match (mêmes champs que le direct) et cotes de CLÔTURE du pickcenter (1N2, handicap,
// total : les seules qu'ESPN garde ; PAS de cotes joueurs, effacées après le match). Fiche marquée r: 1 (rattrapée). Déjà présente → sautée
// (le passage peut être relancé sans tout refaire). Enregistrement tous les 150 matchs (un arrêt ne perd presque rien).
// ═══ 20261103b — 🏀 HANDICAPS MANQUANTS (Antoine : « savoir si une équipe passe le cut » → B « a couvert le handicap du bookmaker »). Le summary
// ESPN n'a AUCUN pickcenter pour la NBA 2023-24 / 2024-25 (archives : 0 handicap sur 1 232 / 1 234 matchs) ; SONDÉ le 03/11 : core
// …/events/<id>/competitions/<id>/odds = 200, items[] { provider.name, spread (= ligne de l'équipe à DOMICILE : « CLE −12.5 » → −12.5 ;
// « PHI −4.5 » PHI à l'extérieur → +4.5), overUnder }. HC_LIGUE=nba → chaque match fini sans hc.L : 1er fournisseur hors « Live » (ESPN BET,
// DraftKings, Caesars… dans cet ordre de préférence) → fiche.hc = { L, h, a, src: 'core' } (h / a = cotes si données), puis index refait.
// 20261103f — PB_LIGUE=nba : matchs de la saison EN COURS sans total d'équipe → propBets DraftKings (100) relus (ESPN les garde après le match,
// vérifié Jazz @ Spurs le lendemain) : 98 → fiche.teq ; lignes joueurs 1-4 / 87-90 ajoutées à fiche.j (nom pris dans la feuille st si besoin).
/* ═══ 20261106k — 🏒 ARCHIVE KHL (Antoine : « on n'a pas fait la KHL, faudra le faire » → « notre site russe de la KHL » → « go »).
   Source = khl.ru (webcaster) via le worker, comme l'appli (g45KhlApi). SONDÉ le 06/11 (console d'Antoine) : events_v2 (liste LÉGÈRE, 16 par page)
   = { event: { id, khl_id, start_at, game_state_key « finished », type_id, team_a (DOMICILE) / team_b { id, name, image }, score « 5:0 »,
   scores { first_period « 2:0 », second_period, third_period, overtime, bullitt } } } ; data.json = stages « Regular 2026/2027 » / « Play-off ».
   KHL_ARCH=1 : saison en cours (KHL_ANS=5 → + les 4 précédentes) → cotes/hockey/khl/<saison>/matchs/AAAA-MM.json, même fiche que l'ESPN
   (h / a, f score final, ty 2 saison régulière / 3 séries, ot 1 prolongation / 2 tirs au but, pe tiers [[dom, ext], …], r: 1), puis index.
   Tirs au but : score khl.ru SANS le tir au but décisif → +1 au vainqueur (comme ESPN pour la NHL). */
if (process.env.KHL_ARCH) {
  const W = 'https://fd-proxy.touraine-antoine.workers.dev/?host=khl&path=';
  const khl = async (fic, q) => {
    const u = W + encodeURIComponent('/' + fic + '.json?locale=en' + (q ? '&' + q : ''));
    for (let i = 0; i < 4; i++) {
      try { const c = new AbortController(), tm = setTimeout(() => c.abort(), 40000); const r = await fetch(u, { signal: c.signal }); clearTimeout(tm);
        if (r.ok) { const t = await r.text(); if (/^\s*[\[{]/.test(t)) return JSON.parse(t); } } catch (e) {}
      await pause(4000 * (i + 1));   /* 522 fréquent : le worker finit la lecture et la garde, le 2e essai tombe souvent dessus */
    }
    return null;
  };
  const data = await khl('data', ''); const ST = {};
  (function desc(o, d) { if (!o || typeof o !== 'object' || d > 12) return; if (Array.isArray(o)) { o.forEach((x) => desc(x, d + 1)); return; }
    const nm = o.name || o.title; if (o.id && typeof nm === 'string') { const m = nm.match(/(\d{4})\s*\/\s*(\d{4})/); if (m) { const po = /play\s*-?\s*off|cup/i.test(nm), rg = /regular/i.test(nm); if (po || rg) { (ST[m[2]] = ST[m[2]] || {})[po ? 'po' : 'reg'] = +o.id; } } }
    for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') desc(o[k], d + 1); })(data, 0);
  /* 20261106l : SONDÉ (console d'Antoine) — data.stages_v2 = [{ id 407, type « regular » | « playoff », season « 2026/2027 » }, …] (39 stages, 2008 → 2027) */
  for (const x of (data && data.stages_v2) || []) { const m = String(x.season || '').match(/(\d{4})\s*\/\s*(\d{4})/); if (!m || !x.id) continue; const po = /playoff/i.test(x.type || x.title || ''), rg = /regular/i.test(x.type || x.title || ''); if (po || rg) (ST[m[2]] = ST[m[2]] || {})[po ? 'po' : 'reg'] = +x.id; }
  const cur = data && +data.current_stage_id;
  const ans = Object.keys(ST).sort().slice(-(+process.env.KHL_ANS || 1));
  const stages = []; for (const an of ans) for (const k of ['reg', 'po']) if (ST[an][k]) stages.push([ST[an][k], k === 'po' ? 3 : 2]);
  if (cur && !stages.some((x) => x[0] === cur)) stages.push([cur, 2]);
  console.log('🏒 KHL stages : ' + JSON.stringify(stages) + ' (data ' + (data ? 'lu' : 'ILLISIBLE') + ')');
  const fic = {}, lireF = (mo) => { if (!fic[mo]) { try { fic[mo] = JSON.parse(fs.readFileSync(FMOIS('hockey', 'khl', mo), 'utf8')); } catch (e) { fic[mo] = {}; } } return fic[mo]; };
  const pr = (x) => { const q = String(x || '').split(':'); if (q.length !== 2) return null; const a = parseInt(q[0], 10), b = parseInt(q[1], 10); return isNaN(a) || isNaN(b) ? null : [a, b]; };
  let n = 0, nouv = 0;
  for (const [stage, ty] of stages) {
    const vus = new Set();
    for (let page = 1; page <= 90; page++) {
      const j = await khl('events_v2', `stage_id=${stage}&order_direction=asc&page=${page}`);
      if (!Array.isArray(j) || !j.length) { if (j === null) console.log(`⚠️ stage ${stage} page ${page} illisible`); break; }
      let neufs = 0;
      for (const it of j) {
        const e = (it && it.event) || it; if (!e || !e.id || vus.has(e.id)) continue; vus.add(e.id); neufs++;
        if (e.game_state_key !== 'finished' || !e.team_a || !e.team_b) continue;
        const sc = pr(e.score); if (!sc) continue;
        const t = +e.start_at < 1e12 ? +e.start_at * 1000 : +e.start_at; if (!t) continue;
        const mo = new Date(t).toISOString().slice(0, 7), F = lireF(mo), S = e.scores || {};
        if (F[e.id] && F[e.id].pe) continue; n++;
        const pe = [pr(S.first_period), pr(S.second_period), pr(S.third_period)]; const ot = pr(S.overtime), so = pr(S.bullitt);
        const f = { lg: 'khl', s: 'hockey', t, n: (e.team_b.name || '') + ' at ' + (e.team_a.name || ''), at: maintenant, r: 1, ty, src: 'khl', kid: e.khl_id || null,
          h: { id: String(e.team_a.id), nom: e.team_a.name || '', ab: '', c: '', logo: e.team_a.image || '' }, a: { id: String(e.team_b.id), nom: e.team_b.name || '', ab: '', c: '', logo: e.team_b.image || '' },
          f: { h: sc[0], a: sc[1] }, ot: so ? 2 : (ot ? 1 : 0) };
        if (so && sc[0] === sc[1]) { if (so[0] > so[1]) f.f.h++; else if (so[1] > so[0]) f.f.a++; }
        if (pe.every(Boolean)) { f.pe = pe; if (ot) f.pe.push(ot); const d1 = b1DePe(f.pe); if (d1) f.b1 = d1; }   /* 20261106v : 1er but du tiers déduit quand c'est sûr */
        F[e.id] = f; nouv++;
      }
      if (!neufs) break;
      await pause(400);
    }
    console.log(`🏒 KHL stage ${stage} : ${vus.size} matchs lus (cumul ${nouv} gardés)`);
  }
  for (const [mo, F] of Object.entries(fic)) if (Object.keys(F).length) { const p = FMOIS('hockey', 'khl', mo); fs.mkdirSync(p.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(p, JSON.stringify(F)); }
  if (nouv) indexer('hockey', 'khl');
  console.log(`📦 KHL : ${nouv} match(s) ajoutés`);
  process.exit(0);
}
/* 20261106k — 🏒 PE_LIGUE=nhl : scores par TIERS des saisons déjà archivées, sans relire chaque feuille : scoreboard PAR MOIS (dates=AAAAMM,
   limit=1000, comme le rattrapage) → linescores de chaque match fini → fiche.pe là où il manque, puis index refait (m[12]). */
/* 20261106l — IDX_LIGUE=uefa.europa,… : index refait seulement (nouvelle colonne m[13]) */
if (process.env.IDX_LIGUE) { for (const lgX of process.env.IDX_LIGUE.split(',')) { const L = LIGUES.find((x) => x[1] === lgX.trim()); if (L) indexer(L[0], L[1]); } process.exit(0); }
/* 20261106v — B1_LIGUE=nhl : 1er but de chaque tiers pour les saisons archivées : déduit des scores de tiers quand c'est sûr, sinon summary ESPN (plays). */
if (process.env.B1_LIGUE) {
  const L = process.env.B1_LIGUE === 'khl' ? ['hockey', 'khl'] : LIGUES.find((x) => x[1] === process.env.B1_LIGUE); if (!L) { console.log('ligue inconnue'); process.exit(0); }   /* khl : déduction seule (pas de summary ESPN) */
  const [sp, lg] = L, B = BASE(sp, lg); let sas = []; try { sas = fs.readdirSync(B).filter((d) => /^\d{4}(-\d{2})?$/.test(d)).sort(); } catch (e) {}
  let nD = 0, nF = 0, nX = 0;
  for (const sa of sas) {
    let F = []; try { F = fs.readdirSync(`${B}/${sa}/matchs`).filter((f) => /\.json$/.test(f)); } catch (e) { continue; }
    for (const f of F) {
      const p = `${B}/${sa}/matchs/${f}`; let D = {}; try { D = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
      let maj = false; const ids = Object.keys(D).filter((id) => D[id].f && D[id].pe && !D[id].b1);
      for (let i = 0; i < ids.length; i += 4) {
        await Promise.all(ids.slice(i, i + 4).map(async (id) => {
          const x = D[id], d = b1DePe(x.pe); if (d) { x.b1 = d; nD++; maj = true; return; }
          if (lg === 'khl') { nX++; return; }
          const sm = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/summary?event=${id}`); if (!sm) { nX++; return; }
          const b = premiersButs(x, sm); if (b) { x.b1 = b; nF++; maj = true; } else nX++;
        }));
        await pause(150);
      }
      if (maj) fs.writeFileSync(p, JSON.stringify(D));
    }
    console.log(`🏒 ${lg} ${sa} : 1er but des tiers — déduits ${nD}, fiches ${nF}, ratés ${nX} (cumul)`);
  }
  indexer(sp, lg); process.exit(0);
}
/* 20261126a — 🪑 RATTRAPAGE DES TITULAIRES (TIT_LIGUE=nba) : saison en cours, matchs finis avec feuille (x.st) sans aucun TIT → summary ESPN,
   boxscore.players[].statistics[].athletes[].starter → st[id].s.TIT = 1, puis index (joueurs/<id>.json m[4].TIT). */
const TITL = process.env.TIT_LIGUE || '';
if (TITL) {
  const L = LIGUES.find((x) => x[1] === TITL); if (!L) { console.log('ligue inconnue ' + TITL); process.exit(0); }
  const [sp, lg] = L, B = BASE(sp, lg); let sas = []; try { sas = fs.readdirSync(B).filter((d) => /^\d{4}(-\d{2})?$/.test(d)).sort(); } catch (e) {}
  const sa = sas[sas.length - 1]; let F = []; try { F = fs.readdirSync(`${B}/${sa}/matchs`).filter((f) => /\.json$/.test(f)); } catch (e) {}
  let n = 0, ok = 0, nt = 0;
  for (const f of F) {
    const p = `${B}/${sa}/matchs/${f}`; let D = {}; try { D = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
    let maj = false;
    for (const [id, x] of Object.entries(D)) {
      if (!x.f || !x.st || Object.values(x.st).some((o) => o && o.s && o.s.TIT)) continue; n++;
      const sm = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/summary?event=${id}`); if (!sm) continue;
      let c = 0;
      for (const eq of (sm.boxscore || {}).players || []) for (const cat of eq.statistics || []) for (const a of cat.athletes || []) {
        const at = a.athlete || {}, o = x.st[String(at.id)]; if (a.starter && o) { o.s = o.s || {}; o.s.TIT = 1; c++; } }
      if (c) { ok++; nt += c; maj = true; }
      await pause(250);
    }
    if (maj) fs.writeFileSync(p, JSON.stringify(D));
  }
  console.log(`🪑 ${lg} ${sa} : ${ok} matchs sur ${n} avec titulaires (${nt} joueurs)`);
  indexer(sp, lg);
  process.exit(0);
}
const PEL = process.env.PE_LIGUE || '';
if (PEL) {
  const L = LIGUES.find((x) => x[1] === PEL); if (!L) { console.log('ligue inconnue ' + PEL); process.exit(0); }
  const [sp, lg] = L, B = BASE(sp, lg); let sas = []; try { sas = fs.readdirSync(B).filter((d) => /^\d{4}(-\d{2})?$/.test(d)).sort(); } catch (e) {}
  let n = 0, ok = 0;
  for (const sa of sas) {
    let F = []; try { F = fs.readdirSync(`${B}/${sa}/matchs`).filter((f) => /\.json$/.test(f)); } catch (e) { continue; }
    for (const f of F) {
      const p = `${B}/${sa}/matchs/${f}`; let D = {}; try { D = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
      if (!Object.values(D).some((x) => x.f && !x.pe)) continue;
      /* 20261123e : NFL = scoreboard JOUR par JOUR (le mois entier n'est pas sûr côté foot US) ; dates UTC du match + la veille (soirée US) */
      const J = new Set(); if (sp === 'football') Object.values(D).forEach((x) => { if (x.f && !x.pe && x.t) [0, -864e5].forEach((d) => J.add(new Date(x.t + d).toISOString().slice(0, 10).replace(/-/g, ''))); });
      const QS = sp === 'football' ? [...J] : [f.slice(0, 7).replace('-', '')];
      let maj = false;
      for (const q of QS) {
        const sb = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${lg}/scoreboard?dates=${q}&limit=1000`);
        for (const e of (sb && sb.events) || []) {
          const x = D[e.id]; if (!x || x.pe || !x.f) continue; n++;
          const pe = periodes(((e.competitions || [])[0] || {}).competitors); if (pe && (sp === 'hockey' || pe.length >= 4)) { x.pe = pe; ok++; maj = true; }
        }
        if (QS.length > 1) await pause(200);
      }
      if (maj) fs.writeFileSync(p, JSON.stringify(D));
      await pause(300);
    }
    console.log(`⏱️ ${lg} ${sa} : ${ok} matchs avec périodes (cumul, ${n} vus)`);
  }
  indexer(sp, lg);
  process.exit(0);
}
const PBL = process.env.PB_LIGUE || '';
if (PBL) {
  const L = LIGUES.find((x) => x[1] === PBL); if (!L) { console.log('ligue inconnue ' + PBL); process.exit(0); }
  const [sp, lg] = L, B = BASE(sp, lg); let sas = []; try { sas = fs.readdirSync(B).filter((d) => /^\d{4}(-\d{2})?$/.test(d)).sort(); } catch (e) {}
  const sa = sas[sas.length - 1]; let F = []; try { F = fs.readdirSync(`${B}/${sa}/matchs`).filter((f) => /\.json$/.test(f)); } catch (e) {}
  let n = 0, ok = 0, nj = 0;
  for (const f of F) {
    const p = `${B}/${sa}/matchs/${f}`; let D = {}; try { D = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
    const ids = Object.keys(D).filter((id) => !D[id].teq && D[id].t < maintenant); if (!ids.length) continue;
    for (const id of ids) {
      n++; const x0 = D[id], pb = await lire(`https://sports.core.api.espn.com/v2/sports/${sp}/leagues/${lg}/events/${id}/competitions/${id}/odds/100/propBets?limit=1000`);
      const T = { h: [], a: [] };
      for (const x of (pb && pb.items) || []) {
        const ty = String((x.type || {}).id); if (!TYPES_NBA.has(ty)) continue;
        const d = cotePb(x); if (!d) continue; const tg = parseFloat(((x.current || {}).target || {}).value), cible = isNaN(tg) ? null : tg;
        if (ty === '98') { const tm = String((x.team || {}).$ref || '').match(/teams\/(\d+)/); const k = tm && tm[1] === (x0.h || {}).id ? 'h' : (tm && tm[1] === (x0.a || {}).id ? 'a' : ''); if (k && cible != null) T[k].push([cible, d]); continue; }
        const a = String((x.athlete || {}).$ref || '').match(/athletes\/(\d+)/); if (!a) continue;
        const st = (x0.st || {})[a[1]], J = x0.j || (x0.j = {}), jj = J[a[1]] || (J[a[1]] = { n: (st && st.n) || '', k: (st && st.k) || '', o: {} });
        if (!jj.o[ty]) { jj.o[ty] = []; nj++; } jj.o[ty].push([cible, d]);
      }
      if (T.h.length || T.a.length) { x0.teq = T; ok++; }
      if (x0.j && !Object.keys(x0.j).length) delete x0.j;
    }
    fs.writeFileSync(p, JSON.stringify(D));
  }
  console.log(`📈 ${lg} ${sa} : ${ok} totaux d'équipe sur ${n} matchs relus, ${nj} lignes joueurs ajoutées`);
  indexer(sp, lg);
  process.exit(0);
}
const HCL = process.env.HC_LIGUE || '';
/* 20261103i (Antoine : « en foot on pourra faire quoi ? » → « oui ») : HC_LIGUE accepte une LISTE (« fra.1,eng.1 ») ou « foot » (championnats de clubs
   + coupes d'Europe) ; complète aussi le 1N2 (ml { h, a, d }, cote de fermeture) — SONDÉ le 03/11 : core odds a 1N2 + handicap + total pour la
   L1 2023-24 et la PL 2022-23 (summary : rien avant 2025-26). Chaque champ pris chez le 1er fournisseur hors « Live » qui l'a, dans l'ordre
   ESPN BET, DraftKings, Caesars, FanDuel, BetMGM, Bet365 (Bet365 / Betfair donnent parfois une autre ligne de total : en dernier). */
const FOOT_HC = ['fra.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'uefa.champions', 'uefa.europa', 'uefa.europa.conf', 'ned.1', 'por.1', 'fra.2', 'bra.1', 'arg.1'];
if (HCL) {
  const LST = HCL === 'foot' ? FOOT_HC : HCL.split(',').map((x) => x.trim()).filter(Boolean);
  const PREF = ['ESPN BET', 'DraftKings', 'Caesars Sportsbook', 'FanDuel', 'BetMGM', 'Bet365', 'Bet 365'];
  const rang = (x) => { const nm = (x.provider || {}).name || '', k = PREF.findIndex((q) => nm.indexOf(q) === 0); return k < 0 ? 99 : k; };
  for (const lgX of LST) {
    const L = LIGUES.find((x) => x[1] === lgX); if (!L) { console.log('ligue inconnue ' + lgX); continue; }
    const [sp, lg] = L, B = BASE(sp, lg);
    let sas = []; try { sas = fs.readdirSync(B).filter((d) => /^\d{4}(-\d{2})?$/.test(d)); } catch (e) {}
    let n = 0, ok = 0, okm = 0, nfx = 0;
    for (const sa of sas) {
      let F = []; try { F = fs.readdirSync(`${B}/${sa}/matchs`).filter((f) => /\.json$/.test(f)); } catch (e) { continue; }
      for (const f of F) {
        const p = `${B}/${sa}/matchs/${f}`; let D = {}; try { D = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
        const manque = (x) => !(x.hc && x.hc.L != null) || !(x.tot && x.tot.L != null) || !(x.ml && (x.ml.h > 1 || x.ml.a > 1));
        /* 20261223b (Antoine : « faut le faire ») : NHL 2022-23 / 2023-24, cotes vainqueur du pickcenter (Unibet) IMPOSSIBLES (ex. −115 / +250,
           marge −16 %) → ML_FAUX=1 efface toute cote vainqueur hors « core » dont la marge est négative (1/h + 1/a < 1), puis la relit chez core */
        if (process.env.ML_FAUX) for (const x of Object.values(D)) { const m = x.ml; if (m && m.src !== 'core' && m.h > 1 && m.a > 1 && !(m.d > 1) && 1 / m.h + 1 / m.a < 1) { delete x.ml; delete x.hcv; nfx++; } }
        if (process.env.HC_REFAIRE) for (const x of Object.values(D)) { if (x.tot && x.tot.src === 'core') delete x.tot; if (x.hc && x.hc.src === 'core') delete x.hc; delete x.hcv; }   /* 20261103j : refaire les lignes « core » avec la règle de la ligne principale */
        const ids = Object.keys(D).filter((id) => D[id].f && manque(D[id]) && !D[id].hcv); if (!ids.length) continue;   /* hcv : déjà demandé, rien chez ESPN */
        for (let i = 0; i < ids.length; i += 6) {
          await Promise.all(ids.slice(i, i + 6).map(async (id) => {
            n++; const j = await lire(`https://sports.core.api.espn.com/v2/sports/${sp}/leagues/${lg}/events/${id}/competitions/${id}/odds`);
            if (!j) return; const x0 = D[id];
            const it = (j.items || []).filter((x) => x && !/live/i.test((x.provider || {}).name || '')).sort((a, b) => rang(a) - rang(b));
            /* 20261103j : ligne PRINCIPALE seulement = cotes des deux côtés entre 1,50 et 2,70 (Bet365 / Betfair donnaient parfois 4,5 buts ou 1,5) */
            const eq2 = (a, b) => { const x = dec(a), y = dec(b); return x >= 1.5 && x <= 2.7 && y >= 1.5 && y <= 2.7; };
            /* hockey : le « puck line » ±1,5 a des cotes déséquilibrées par nature (ex. 2,40 / 1,57) → fourchette 1,15-4,00 pour le handicap NHL */
            const eqS = sp === 'hockey' ? (a, b) => { const x = dec(a), y = dec(b); return x >= 1.15 && x <= 4 && y >= 1.15 && y <= 4; } : eq2;
            const oS = it.find((x) => !isNaN(parseFloat(x.spread)) && eqS((x.homeTeamOdds || {}).spreadOdds, (x.awayTeamOdds || {}).spreadOdds)), oT = it.find((x) => !isNaN(parseFloat(x.overUnder)) && eq2(x.overOdds, x.underOdds)), oM = it.find((x) => { const h = dec((x.homeTeamOdds || {}).moneyLine), w = dec((x.awayTeamOdds || {}).moneyLine), d = dec((x.drawOdds || {}).moneyLine); return (h > 1 || w > 1) && !(h > 1 && w > 1 && !(d > 1) && 1 / h + 1 / w < 1); });   /* 20261223b : marge négative = cote fausse, fournisseur suivant */
            if (!(x0.hc && x0.hc.L != null) && oS) { x0.hc = { L: parseFloat(oS.spread), h: dec((oS.homeTeamOdds || {}).spreadOdds), a: dec((oS.awayTeamOdds || {}).spreadOdds), src: 'core' }; ok++; }
            if (!(x0.tot && x0.tot.L != null) && oT) x0.tot = { L: parseFloat(oT.overUnder), o: dec(oT.overOdds), u: dec(oT.underOdds), src: 'core' };   /* 20261103d */
            if (!(x0.ml && (x0.ml.h > 1 || x0.ml.a > 1)) && oM) { x0.ml = { h: dec((oM.homeTeamOdds || {}).moneyLine), a: dec((oM.awayTeamOdds || {}).moneyLine), d: dec((oM.drawOdds || {}).moneyLine), src: 'core' }; okm++; }   /* 20261103i */
            if (manque(x0)) x0.hcv = 1;
          }));
        }
        fs.writeFileSync(p, JSON.stringify(D));
      }
      console.log(`🎯 ${lg} ${sa} : handicaps ${ok}, 1N2 ${okm} trouvés sur ${n} demandés (cumul)` + (nfx ? `, ${nfx} cotes vainqueur fausses effacées` : ''));
    }
    indexer(sp, lg);
  }
  process.exit(0);
}
if (RAT) {
  const L = LIGUES.find((x) => x[1] === RAT); if (!L) { console.log('ligue inconnue ' + RAT); process.exit(0); }
  const [sp, lg] = L, debut = new Date(Date.UTC(new Date(maintenant).getUTCFullYear() - (+process.env.RAT_ANS || 4), 6, 1)), mois = [];   /* 20261102i : RAT_ANS=5 → 1 saison de plus (foot, Antoine : « rajoute une saison supplémentaire mais seulement au foot » ; sondé : 2021-22 = résultats + feuilles, PAS de cotes) */
  for (const d = new Date(debut); d.getTime() < maintenant; d.setUTCMonth(d.getUTCMonth() + 1)) mois.push(d.toISOString().slice(0, 7));
  const fic = {}, lireF = (mo) => { if (!fic[mo]) { try { fic[mo] = JSON.parse(fs.readFileSync(FMOIS(sp, lg, mo), 'utf8')); } catch (e) { fic[mo] = {}; } } return fic[mo]; };
  const ecrire = () => { for (const [mo, F] of Object.entries(fic)) if (Object.keys(F).length) { const p = FMOIS(sp, lg, mo); fs.mkdirSync(p.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(p, JSON.stringify(F)); } };
  let n = 0, nouv = 0;
  /* 20261106l (capture Plzeň « je comprends pas c'est sur quel match ? » → Sofascore : victoire 5-1 le 27/08 absente → « 5 ratés de suite » FAUX) :
     les QUALIFICATIONS des coupes d'Europe sont chez ESPN dans une autre ligue (SONDÉ le 06/11, console d'Antoine, 27/08/2026 : uefa.europa_qual
     12 matchs, uefa.europa.conf_qual 23, uefa.champions_qual 0 ce jour-là) → lues aussi et rangées DANS la compétition principale (fiche.q = 1). */
  const QUAL = { 'uefa.europa': ['uefa.europa_qual'], 'uefa.champions': ['uefa.champions_qual'], 'uefa.europa.conf': ['uefa.europa.conf_qual'] };
  for (const mo of mois) for (const src of [lg, ...(QUAL[lg] || [])]) {
    const sb = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${src}/scoreboard?dates=${mo.replace('-', '')}&limit=1000`);
    for (const e of (sb && sb.events) || []) {
      const st = ((e.status || {}).type || {}); if (!st.completed) continue;
      const t = Date.parse(e.date), moE = new Date(t).toISOString().slice(0, 7), F = lireF(moE);
      // 20261031k : foot déjà rattrapé SANS feuille d'équipe (cf) ou sans remplaçants (REM) → relu une fois (mise à niveau des 4 saisons)
      const vx = F[e.id], tyE = (e.season || {}).type || 0, otE = otDe(st.detail || st.shortDetail);
      if (vx && vx.ty == null && tyE) { vx.ty = tyE; vx.ot = otE; }   /* 20261031l : type de match + prolongation, sans relire la feuille */
      /* 20261103k : v3 = feuille avec stats rugby (essais…) / xG foot (RAT_XG=1) → les anciennes fiches de ces sports sont relues une fois */
      const V3 = sp === 'rugby' || sp === 'rugby-league' || (sp === 'soccer' && !!process.env.RAT_XG);
      const sansE = (sp === 'rugby' || sp === 'rugby-league') && vx && !vx.ac && !Object.values(vx.st || {}).some((o) => o.s && o.s.E);   /* 20261103l : rugby sans essai → relu (actions) */
      if (vx && vx.f && vx.v2 && (vx.v3 || !V3) && !sansE) continue;   /* 20261031n : v2 = feuille complète (foot cf + REM, US présence J, MLB batting / pitching) ; sinon relue une fois */
      const sm = await lire(`https://site.api.espn.com/apis/site/v2/sports/${sp}/${src}/summary?event=${e.id}`); if (!sm) continue;
      const cp = (((sm.header || {}).competitions) || [])[0] || {}, eq = {}, sc = {};
      for (const c of cp.competitors || []) { const tm = c.team || {}, k = c.homeAway === 'home' ? 'h' : 'a'; eq[k] = { id: String(tm.id || ''), nom: tm.shortDisplayName || tm.displayName || '', ab: tm.abbreviation || '', c: tm.color ? '#' + tm.color : '' }; sc[k] = parseInt(c.score, 10); }
      const f = { lg, s: sp, t, n: e.name || '', h: eq.h || {}, a: eq.a || {}, at: maintenant, r: 1, ty: tyE, ot: otE };
      if (src !== lg) f.q = 1;   /* 20261106l : match de qualification */
      if (!isNaN(sc.h) && !isNaN(sc.a)) f.f = sc;
      const o = (sm.pickcenter || [])[0];
      if (o) {
        const H = o.homeTeamOdds || {}, A = o.awayTeamOdds || {};
        f.ml = { h: dec(H.moneyLine), a: dec(A.moneyLine), d: dec((o.drawOdds || {}).moneyLine) };
        const s2 = parseFloat(o.spread); f.hc = { L: isNaN(s2) ? null : s2, h: dec(H.spreadOdds), a: dec(A.spreadOdds) };
        const ou = parseFloat(o.overUnder); f.tot = { L: isNaN(ou) ? null : ou, o: dec(o.overOdds), u: dec(o.underOdds) };
        if (!(f.ml.h > 1 || f.ml.a > 1) || (f.ml.h > 1 && f.ml.a > 1 && !(f.ml.d > 1) && 1 / f.ml.h + 1 / f.ml.a < 1)) delete f.ml;   /* 20261223b : marge négative = cote fausse (pickcenter Unibet NHL 2022-24) */
        if (!(f.hc.h > 1 || f.hc.a > 1)) delete f.hc; if (!(f.tot.o > 1 || f.tot.u > 1) || f.tot.L == null) delete f.tot;
      }
      try { feuille(f, sm, sp, String(e.id)); } catch (x) {}
      try { await rugbyActions(f, sp, lg, String(e.id)); } catch (x) {}   /* 20261103l */
      f.v2 = 1;   /* lu avec cf + REM / présence J (même si ESPN n'a pas de stats d'équipe pour ce match) */
      if (V3) f.v3 = 1;   /* 20261103k */
      if (vx && !vx.r) { Object.assign(vx, { f: f.f || vx.f, bu: f.bu, st: f.st, cf: f.cf, v2: f.v2, v3: f.v3, ac: f.ac, ty: tyE, ot: otE }); if (!vx.f) delete vx.f; if (!vx.v3) delete vx.v3; if (!vx.ac) delete vx.ac; }
      else { if (vx) for (const k of ['ml', 'hc', 'tot', 'teq', 'j', 'bts', 'pro', 'hcv']) if (f[k] == null && vx[k] != null) f[k] = vx[k]; F[e.id] = f; }   /* fiche du direct : ses cotes gardées ; 20261103k : fiche rattrapée relue → ses cotes « core » gardées aussi */
      nouv++;
      if (++n % 150 === 0) { ecrire(); console.log(`… ${lg} ${n} matchs`); }
      await pause(120);
    }
  }
  ecrire(); indexer(sp, lg);
  console.log(`📦 rattrapage ${lg} : ${nouv} match(s) ajoutés sur ${mois.length} mois`);
}
