/* 20261220u — 🛡️ DÉFENSE PAR POSTE NFL + POSTE DE CHAQUE JOUEUR (Antoine, tweet Hockenson « TE contre Detroit » → maquette « Meilleur pari +
   défense par poste » → « oui go code comme ça »). SONDÉ 20/12 : ESPN site/v2 teams/<id>/roster → athletes[{position, items[{id, displayName,
   position.abbreviation TE / WR / RB / QB…}]}] (Hockenson 4036133 TE, Jefferson 4262921 WR) ; la feuille de match (summary boxscore) n'a PAS le poste.
   1) cotes/football-us/nfl/postes.json = { idEspn: 'TE' } (fusionné : un joueur parti garde son poste) ;
   2) cotes/football-us/nfl/<saison>/defense_postes.json = ce que chaque défense LAISSE par poste (somme des stats des joueurs adverses de ce
      poste, saison régulière, matchs joués) : { at, sa, E: { idÉquipe: { nom, ab, n (matchs), P: { TE: { reY, REC, reTD, rY, rTD, pY, pTD } } } } }.
   L'appli fait les moyennes / rangs. Test du 20/12 (4 900 matchs joueurs) : la défense adverse NE prédit PAS mieux TD / yards → affichée en info. */
import fs from 'fs';
const R = 'cotes/football-us/nfl', UA = { 'User-Agent': 'gones45-postes', Accept: 'application/json' };
const lire = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const sa = fs.readdirSync(R).filter((x) => /^\d{4}-\d{2}$/.test(x)).sort().pop();
if (!sa) { console.log('pas de saison'); process.exit(0); }
const B = `${R}/${sa}`, ids = fs.readdirSync(`${B}/equipes`).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const P = lire(`${R}/postes.json`) || {};
let nR = 0;
for (const t of ids) {
  try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${t}/roster`, { headers: UA }); if (!r.ok) continue;
    const j = await r.json(); for (const g of j.athletes || []) for (const a of g.items || []) { const p = a.position && a.position.abbreviation; if (a.id && p) { P[String(a.id)] = p; nR++; } } } catch (e) {}
}
if (nR > 500) fs.writeFileSync(`${R}/postes.json`, JSON.stringify(P));
console.log(`postes : ${nR} lus, ${Object.keys(P).length} gardés`);
const adv = {}, E = {};
for (const t of ids) { const q = lire(`${B}/equipes/${t}.json`); if (!q) continue; let n = 0;
  for (const m of q.m || []) { if (m[5] !== 2) continue; adv[`${t}|${m[2]}`] = String(m[7]); if (m[4] && m[4][0] != null) n++; }
  E[t] = { nom: q.nom, ab: q.ab, n, P: {} }; }
const K = ['reY', 'REC', 'reTD', 'rY', 'rTD', 'pY', 'pTD'];
for (const f of fs.readdirSync(`${B}/joueurs`)) {
  const pid = f.slice(0, -5), p = P[pid]; if (!['TE', 'WR', 'RB', 'QB'].includes(p)) continue;
  const q = lire(`${B}/joueurs/${f}`); if (!q) continue;
  for (const m of q.m || []) { const s = m[4]; if (!s || !s.J) continue; const o = adv[`${m[3]}|${m[2]}`]; if (!o || !E[o]) continue;
    const z = E[o].P[p] || (E[o].P[p] = {}); for (const k of K) if (s[k]) z[k] = (z[k] || 0) + s[k]; }
}
fs.writeFileSync(`${B}/defense_postes.json`, JSON.stringify({ at: Date.now(), sa, E }));
console.log(`défense par poste ${sa} : ${Object.keys(E).length} équipes`);
