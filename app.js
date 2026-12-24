/* Haute Courtière : l'appli de progression de Maëva (version 1, 24/12/2026).
   Les règles des banques arrivent chiffrées (donnees.enc) : elles s'ouvrent avec le code de Maëva, gardé sur son téléphone seulement.
   Tout le reste (quiz, défis, rituel, victoires) reste dans le stockage de l'appli sur son iPhone. */
'use strict';
const VERSION_APPLI = '1.0';
const VAPID_PUBLIC = 'BCsGquTn41VB_mpJUL38GwDD8HXjvUPpiZPmvJzJda9N0DkYzipvjfly0Cwxgh-RJXBCfpWQwiIr8aFz95q4Dfw';
const CLE = 'hc-v1';
const P = new URLSearchParams(location.search);
const PHOTO = P.has('photo');
if (PHOTO) document.body.classList.add('photo');

/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* Espaces insécables : 1 370 €, 90 %, « … » */
const fx = s => typo(esc(s));
/* Texte d'un défi : le nom du bureau vient des données chiffrées, jamais du programme public */
const dd = d => d.d.replace('{bureau}', (D && D.bureau) || 'Le bureau').replace('{prenom}', S.prenom || '');
const typo = s => String(s).replace(/(\d) (?=\d{3}\b)/g, '$1 ').replace(/ (%|€|»|:|;|\?|!)/g, ' $1').replace(/« /g, '« ');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function aujourdHui() { const j = P.get('jour'); if (j) return j; const d = new Date(); return iso(d); }
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dateDe(s) { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j); }
function plusJours(s, n) { const d = dateDe(s); d.setDate(d.getDate() + n); return iso(d); }
function dCourt(s) { const d = dateDe(s); return d.getDate() + ' ' + MOIS_C[d.getMonth()]; }
function dLong(s) { const d = dateDe(s); return d.getDate() + ' ' + MOIS[d.getMonth()] + ' ' + d.getFullYear(); }
function sansAccent(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); }
function graine(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function melanger(t, r) { t = t.slice(); for (let i = t.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [t[i], t[k]] = [t[k], t[i]]; } return t; }
function message(t) { const m = $('#message'); m.textContent = t; m.classList.add('vu'); clearTimeout(message.h); message.h = setTimeout(() => m.classList.remove('vu'), 2600); }

/* ---------- Mémoire du téléphone ---------- */
let S = { prenom: 'Maëva', code: '', q: {}, jourQuiz: null, serie: { jour: '', n: 0 }, defis: {}, rituel: {}, victoires: [], vuFlash: '', alertes: null };
try { if (!P.has('demo')) Object.assign(S, JSON.parse(localStorage.getItem(CLE) || '{}')); } catch (e) {}
function garder() { if (P.has('demo')) return; try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) {} }

/* ---------- Données chiffrées ---------- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function dechiffrer(enc, code) {
  const sub = crypto.subtle;
  const base = await sub.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await sub.deriveBits({ name: 'PBKDF2', salt: b64(enc.sel), iterations: enc.iter, hash: 'SHA-256' }, base, 512));
  const iv = b64(enc.iv), data = b64(enc.data);
  const kMac = await sub.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const tout = new Uint8Array(iv.length + data.length); tout.set(iv); tout.set(data, iv.length);
  if (!(await sub.verify('HMAC', kMac, b64(enc.mac), tout))) throw new Error('code');
  const kAes = await sub.importKey('raw', bits.slice(0, 32), { name: 'AES-CBC' }, false, ['decrypt']);
  const clair = await sub.decrypt({ name: 'AES-CBC', iv }, kAes, data);
  return JSON.parse(new TextDecoder().decode(clair));
}
async function lireEnc() {
  if (window.ENC_ESSAI) return window.ENC_ESSAI;
  const r = await fetch('donnees.enc?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('reseau');
  return r.json();
}

/* ---------- Contenus de la partie confiance (publics) ---------- */
const PHRASES = ['Pas de beauté sans intelligence.', 'Focus. Suis le plan, pas l’humeur.', 'Calme, précise, élégante.', 'Une marche à la fois.',
  'Les clients t’apprécient plus que tu ne le crois.', 'Elle a préparé ses dossiers. Elle a sa place.', 'La douceur aussi, ça vend.', 'Chaque règle apprise est une question de client réglée.'];
const AVANT = [
  { id: 'souffle', t: 'Respirer', d: '2 inspirations par le nez, la 2e plus courte pour bien remplir, puis une longue expiration par la bouche. 1 minute suffit avant d’entrer.',
    sc: 'Le soupir cyclique : 111 personnes l’ont pratiqué 5 minutes par jour pendant 1 mois. Il a plus amélioré l’humeur que la méditation de pleine conscience.', s: 'Balban et al., Cell Reports Medicine, 2023' },
  { id: 'excitee', t: 'Changer le mot', d: 'Ton cœur bat vite ? C’est de l’énergie, pas un danger. Dis tout bas : <i>« Je suis excitée. »</i>',
    sc: 'Dire « je suis excitée » plutôt que « je suis calme » a amélioré des discours, du chant et des exercices de maths.', s: 'Brooks, Journal of Experimental Psychology: General, 2014' },
  { id: 'prenom', t: 'Te parler avec ton prénom', d: 'Comme à une amie : <i>« Maëva, tu connais ce dossier. Tu as préparé tes questions. Tu es là pour l’aider. »</i>',
    sc: 'Se parler avec son prénom plutôt qu’avec « je » aide à garder son calme avant un discours ou une première rencontre.', s: 'Kross et al., Journal of Personality and Social Psychology, 2014' }
];
const RECEVOIR = [
  { t: 'Avant', d: 'Relis son dossier 5 minutes. Note les 3 questions qu’il va sûrement poser, et tes 3 questions à toi.' },
  { t: 'L’accueil', d: 'Lève-toi, souris, dis son nom : <i>« Bonjour Madame Martin, je suis Maëva. Je travaille avec Aldo sur votre dossier. »</i> Propose de l’eau ou un café.' },
  { t: 'Le cadre', d: '<i>« Nous avons 30 minutes. Je vais d’abord bien comprendre votre projet, puis je vous montre ce qui est possible. Ça vous va ? »</i>' },
  { t: 'Les questions', d: 'Une question, puis une 2e sur sa réponse : <i>« Pourquoi ce quartier ? »</i>, <i>« Qu’est-ce qui compte le plus pour vous ? »</i> Note tout.' },
  { t: 'Le résumé', d: '<i>« Si je résume, vous voulez… C’est bien ça ? »</i> Le client se sent compris.' },
  { t: 'La proposition', d: '3 points, pas plus : le montant, la mensualité, ce qui manque. Montre la simulation.' },
  { t: 'La suite', d: 'Finis toujours sur une date : <i>« Je vous envoie la simulation demain. On se revoit jeudi à 10 h ou vendredi à 14 h ? »</i>' }
];
const DEFIS = [
  { id: 'tel', t: 'Décrocher le téléphone du bureau', d: '« {bureau}, bonjour, {prenom} à l’appareil. »' },
  { id: 'banque', t: 'Appeler une banque pour une question simple', d: 'Ta question écrite devant toi, en une phrase.' },
  { id: 'porte', t: 'Accueillir un client à la porte', d: 'Te lever, sourire, dire son nom, proposer un café.' },
  { id: 'simu', t: 'Expliquer une simulation, Aldo à côté', d: '3 points : le montant, la mensualité, la prochaine étape.' },
  { id: 'decouverte', t: 'Mener les questions d’un rendez-vous', d: '10 minutes de questions, puis Aldo reprend.' },
  { id: 'montage', t: 'Présenter seule un montage', d: 'Aldo dans la pièce, sans intervenir.' },
  { id: 'rdv', t: 'Mener un rendez-vous complet', d: 'De l’accueil jusqu’à la date du prochain rendez-vous.' },
  { id: 'pat', t: 'Proposer un prêt à tempérament', d: 'À un client qui a des travaux ou une voiture à financer.' }
];
const RITUEL = {
  matin: [{ id: 'm1', t: 'Mes 3 priorités du jour, écrites' }, { id: 'm2', t: 'Mes 5 questions du quiz' }, { id: 'm3', t: 'Le dossier de mon prochain rendez-vous, relu' }, { id: 'm4', t: '1 minute de respiration avant d’ouvrir mes mails' }],
  soir: [{ id: 's1', t: 'Ma victoire du jour, notée' }, { id: 's2', t: 'Ma 1re tâche de demain, choisie' }, { id: 's3', t: 'Ma tenue de demain, posée' }]
};
const SI_ALORS = ['Si j’ai le trac avant un client, alors je dis tout bas : « Je suis excitée. »', 'Si je ne connais pas une réponse, alors je dis : « Je vérifie et je vous reviens demain. »',
  'Si un rendez-vous se termine, alors je propose 2 dates pour la suite.', 'Si une règle me surprend, alors je la cherche dans Mes banques.'];
const SOURCES = [
  ['Balban et al., « Brief structured respiration practices enhance mood and reduce physiological arousal », Cell Reports Medicine, 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9873947/'],
  ['Brooks, « Get excited: reappraising pre-performance anxiety as excitement », Journal of Experimental Psychology: General, 2014', 'https://pubmed.ncbi.nlm.nih.gov/24364682/'],
  ['Kross et al., « Self-talk as a regulatory mechanism: how you do it matters », Journal of Personality and Social Psychology, 2014', 'https://pubmed.ncbi.nlm.nih.gov/24467424/'],
  ['Huang et al., « It doesn’t hurt to ask: question-asking increases liking », Journal of Personality and Social Psychology, 2017', 'https://www.hks.harvard.edu/centers/cpl/publications/it-doesnt-hurt-ask-question-asking-increases-liking'],
  ['Grant, « Rethinking the extraverted sales ideal: the ambivert advantage », Psychological Science, 2013', 'https://faculty.wharton.upenn.edu/wp-content/uploads/2013/06/Grant_PsychScience2013.pdf'],
  ['Boothby et al., « The liking gap in conversations », Psychological Science, 2018', 'https://pubmed.ncbi.nlm.nih.gov/30183512/'],
  ['Roediger et Karpicke, « Test-enhanced learning », Psychological Science, 2006', 'https://pubmed.ncbi.nlm.nih.gov/16507066/'],
  ['Gollwitzer et Sheeran, « Implementation intentions and goal achievement: a meta-analysis », Advances in Experimental Social Psychology, 2006', ''],
  ['NICE, guide CG159 sur l’anxiété sociale', 'https://www.nice.org.uk/guidance/cg159'],
  ['INAMI, soins psychologiques de première ligne (lu le 24/12/2026)', 'https://www.inami.fgov.be/fr/themes/soins-de-sante-cout-et-remboursement/les-prestations-de-sante-que-vous-rembourse-votre-mutualite/soins-de-sante-mentale/vos-soins-psychologiques-de-1re-ligne-rembourses-via-les-reseaux-de-sante-mentale']
];

/* ---------- État de l'écran ---------- */
let D = null;
const V = { onglet: P.get('ecran') && ['accueil', 'banques', 'quiz', 'confiance', 'flash'].includes(P.get('ecran')) ? P.get('ecran') : 'accueil',
  page: null, banque: P.get('banque'), ouverts: {}, critere: 0, rech: '', quiz: null, resp: null, erreur: '' };

/* ---------- Quiz : questions, boîtes et révisions espacées ---------- */
const DELAIS = [1, 3, 7, 14, 30];
function questions() { return (D.quiz || []).map(q => Object.assign({ id: q.b + '-' + hash(q.q) }, q)); }
function questionsDuJour() {
  const j = aujourdHui();
  if (S.jourQuiz && S.jourQuiz.jour === j) return S.jourQuiz;
  const r = graine('hc' + j), toutes = questions();
  const dues = toutes.filter(q => S.q[q.id] && S.q[q.id].next <= j).sort((a, b) => S.q[a.id].box - S.q[b.id].box);
  const neuves = melanger(toutes.filter(q => !S.q[q.id]), r);
  const ids = dues.concat(neuves).slice(0, 5).map(q => q.id);
  S.jourQuiz = { jour: j, ids, faits: [], bons: 0 }; garder();
  return S.jourQuiz;
}
function noter(id, juste) {
  const j = aujourdHui(), e = S.q[id] || { box: 0, vu: 0, bons: 0 };
  e.vu++; if (juste) { e.bons++; e.box = Math.min(e.box + 1, DELAIS.length - 1); e.next = plusJours(j, DELAIS[e.box - 1] || 1); }
  else { e.box = 0; e.next = plusJours(j, 1); }
  S.q[id] = e;
}
function serieAJour() { const j = aujourdHui(); if (!S.serie.jour) return 0; if (S.serie.jour === j || S.serie.jour === plusJours(j, -1)) return S.serie.n; return 0; }
function finirJour() {
  const j = aujourdHui();
  if (S.serie.jour === j) return;
  S.serie = { jour: j, n: S.serie.jour === plusJours(j, -1) ? S.serie.n + 1 : 1 };
}
function statsQuiz() {
  const t = questions(); let maitrise = 0, revoir = 0;
  t.forEach(q => { const e = S.q[q.id]; if (!e) return; if (e.box >= 3) maitrise++; else if (e.box === 0) revoir++; });
  return { total: t.length, maitrise, revoir, vues: t.filter(q => S.q[q.id]).length };
}

/* ---------- Petits morceaux d'écran ---------- */
function nomBanque(id) { const b = D && D.banques.find(x => x.id === id); return b ? b.nom : id; }
const COURTS = { record: 'RECORD', bnp: 'BNP', elantis: 'ELANTIS', creafin: 'CREAFIN', vdk: 'VDK', europabank: 'EUROPABANK', bankb: 'BANKB', bureau: 'BUREAU' };
function court(b) { return COURTS[b.id] || b.nom.split(' ')[0].toUpperCase(); }
function tete(titre, retour, long) { return `<div class="tete">${retour ? `<button class="retour" data-a="retour" aria-label="Retour">‹</button>` : ''}<div class="script${long ? ' long' : ''}">${fx(titre)}</div></div>`; }
function phraseDuJour() { const r = graine('ph' + aujourdHui()); return PHRASES[Math.floor(r() * PHRASES.length)]; }
function nouveauxFlashs() { return D ? D.flashes.filter(f => f.date > (S.vuFlash || '')).length : 0; }

/* ---------- Accueil ---------- */
function ecranAccueil() {
  const jq = questionsDuJour(), fait = jq.faits.length >= jq.ids.length && jq.ids.length > 0;
  const serie = serieAJour();
  const f = D.flashes.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const toutesRegles = [];
  D.banques.forEach(b => (b.themes || []).filter(t => !/compléter|contacts/i.test(t.titre)).forEach(t => t.regles.forEach(r => toutesRegles.push({ b, t, r }))));
  const rr = toutesRegles[Math.floor(graine('rg' + aujourdHui())() * toutesRegles.length)];
  const defi = DEFIS.find(d => !S.defis[d.id]);
  return `<section class="page accueil">
    <div class="marque-ligne"><div class="marque">HAUTE COURTIÈRE</div><button class="points" data-a="reglages" aria-label="Réglages"><i></i><i></i><i></i></button></div>
    <div class="script hello">Bonjour ${esc(S.prenom)}</div>
    <div class="devise">${fx(phraseDuJour())}</div>
    <div class="carte"><div class="in">
      <div class="script">Ma série</div>
      <div class="label">${serie > 1 ? 'JOURS D’AFFILÉE' : 'JOUR D’AFFILÉE'}</div>
      <div class="montant">${serie}</div>
      <div class="petit">${fait ? `Tes 5 questions sont faites : ${jq.bons} sur ${jq.ids.length}.` : `${jq.ids.length - jq.faits.length} questions t’attendent aujourd’hui.`}</div>
      <div class="boutons">${fait ? `<button class="btn" data-a="onglet" data-v="quiz">M’ENTRAÎNER ENCORE</button>` : `<button class="btn plein" data-a="quiz-jour">MES 5 QUESTIONS</button>`}</div>
    </div></div>
    ${f ? `<div class="bloc" data-a="onglet" data-v="flash"><div class="k"><span class="label">LE DERNIER FLASH${f.date > (S.vuFlash || '') ? '<span class="pastille"></span>' : ''}</span><span class="voir">VOIR ›</span></div>
      <div class="titre">${fx(nomBanque(f.b))} : ${fx(f.titre)}</div><div class="petit src">${dLong(f.date)}</div></div>` : ''}
    ${rr ? `<div class="bloc"><div class="k"><span class="label">LA RÈGLE DU JOUR</span><button class="voir" data-a="banque" data-v="${rr.b.id}">${fx(rr.b.nom.toUpperCase())} ›</button></div>
      <div class="texte">${fx(rr.r.t)}</div><div class="petit src">${fx(rr.t.titre)} · ${fx(rr.r.s)}</div></div>` : ''}
    ${defi ? `<div class="bloc" data-a="page" data-v="defis"><div class="k"><span class="label">MON DÉFI</span><span class="voir">MES DÉFIS ›</span></div>
      <div class="titre">${fx(defi.t)}</div><div class="petit src">${fx(dd(defi))}</div></div>` : ''}
    <div class="phrase"><div class="k">AVANT UN RENDEZ-VOUS</div><div class="boutons" style="margin-top:12px"><button class="btn" data-a="avant">MES 3 MINUTES</button></div></div>
  </section>`;
}

/* ---------- Banques ---------- */
function ecranBanques() {
  return `<section class="page">
    ${tete('Mes banques')}
    <div class="intro">Les règles de chaque prêteur, avec leur source et leur date.</div>
    <div class="rech"><span class="loupe">⌕</span><input id="rech" type="search" placeholder="Chercher : reste à vivre, PEB, CDD…" value="${esc(V.rech)}" autocomplete="off"><button class="eff" data-a="rech-eff" aria-label="Effacer" ${V.rech ? '' : 'hidden'}>×</button></div>
    <div id="resultats">${V.rech ? resultats(V.rech) : listeBanques()}</div>
  </section>`;
}
function listeBanques() {
  return `<div class="boutons" style="margin-top:22px"><button class="btn" data-a="page" data-v="comparer">COMPARER LES BANQUES</button></div>
    <div class="liste">${D.banques.map(b => {
      const n = (b.themes || []).reduce((s, t) => s + t.regles.length, 0);
      const neuf = D.flashes.some(f => f.b === b.id && f.date > (S.vuFlash || ''));
      return `<button class="ligne-l" data-a="banque" data-v="${b.id}"><div class="g"><div class="n">${fx(b.nom)}${neuf ? '<span class="pastille"></span>' : ''}</div>
        <div class="petit">${n} règles · ${fx(b.sources[0] ? b.sources[0].d : '')}</div></div><span class="fl">›</span></button>`;
    }).join('')}</div>
    <div class="note">Les documents des prêteurs restent la seule référence. Chaque règle dit d’où elle vient.</div>`;
}
function resultats(q) {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean); const res = [];
  D.banques.forEach(b => (b.themes || []).forEach(t => t.regles.forEach(r => { const txt = sansAccent(b.nom + ' ' + t.titre + ' ' + r.t); if (mots.every(m => txt.includes(m))) res.push({ b, t, r }); })));
  if (!res.length) return `<div class="note">Rien trouvé pour « ${esc(q)} ». Essaie un autre mot : quotité, âge, loyers, pont…</div>`;
  return `<div class="liste" style="margin-top:20px">${res.slice(0, 40).map(x => `<div class="regle" style="padding:14px 0;border-bottom:1px solid var(--hair)"><div class="b">${fx(x.b.nom.toUpperCase())} · ${fx(x.t.titre.toUpperCase())}</div><div class="t">${fx(x.r.t)}</div><div class="s">${fx(x.r.s)}</div></div>`).join('')}</div>
    <div class="note">${res.length} règle${res.length > 1 ? 's' : ''} trouvée${res.length > 1 ? 's' : ''}.</div>`;
}
function ecranBanque(id) {
  const b = D.banques.find(x => x.id === id); if (!b) return ecranBanques();
  const ouverts = V.ouverts[id] || { 0: true };
  return `<section class="page">
    ${tete(b.nom, true, b.nom.length > 14)}
    <div class="intro">${fx(b.resume)}</div>
    ${b.pourQui && b.pourQui.length ? `<ul class="pour">${b.pourQui.map(x => `<li>${fx(x)}</li>`).join('')}</ul>` : ''}
    <div class="themes">${(b.themes || []).map((t, i) => `<div class="theme${ouverts[i] ? ' ouvert' : ''}">
      <button class="th" data-a="theme" data-v="${i}"><span class="label">${fx(t.titre.toUpperCase())}</span><span class="cpt">${t.regles.length}<span class="ch">›</span></span></button>
      ${ouverts[i] ? t.regles.map(r => `<div class="regle"><div class="t">${fx(r.t)}</div><div class="s">${fx(r.s)}</div></div>`).join('') : ''}
    </div>`).join('')}</div>
    ${b.taux ? `<div class="carte taux"><div class="in"><div class="script">Les taux</div><div class="label" style="margin-top:8px">${fx(b.taux.titre.toUpperCase())}</div>
      <table><thead><tr><th>EN %</th>${b.taux.colonnes.map(c => `<th>${fx(c.replace(/\s*%$/, ''))}</th>`).join('')}</tr></thead>
      <tbody>${b.taux.lignes.map(l => `<tr>${l.map((c, k) => `<td>${k === 0 ? fx(c) : (c ? fx(c) : '')}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="petit">${fx(b.taux.note)}</div></div></div>
      ${b.taux.reductions && b.taux.reductions.length ? `<div class="mini"><div class="label">RÉDUCTIONS</div><ul>${b.taux.reductions.map(x => `<li>${fx(x)}</li>`).join('')}</ul></div>` : ''}
      ${b.taux.majorations && b.taux.majorations.length ? `<div class="mini"><div class="label">MAJORATIONS</div><ul>${b.taux.majorations.map(x => `<li>${fx(x)}</li>`).join('')}</ul></div>` : ''}` : ''}
    <div class="sources"><div class="label">SOURCES</div>${b.sources.map(s => `<p>${fx(s.n)} · ${fx(s.d)}</p>`).join('')}</div>
    ${(D.quiz || []).some(q => q.b === b.id) ? `<div class="boutons bas"><button class="btn" data-a="quiz-banque" data-v="${b.id}">M’ENTRAÎNER SUR ${fx(court(b))}</button></div>` : ''}
  </section>`;
}
function ecranComparer() {
  const c = D.comparer, l = c.lignes[V.critere] || c.lignes[0];
  return `<section class="page">
    ${tete('Comparer', true)}
    <div class="intro">Une règle, toutes les banques côte à côte.</div>
    <div class="pills">${c.lignes.map((x, i) => `<button class="pill${i === V.critere ? ' actif' : ''}" data-a="critere" data-v="${i}">${fx(x.critere.toUpperCase())}</button>`).join('')}</div>
    <div class="cmp">${c.colonnes.map((n, i) => `<div class="r"><div class="n">${fx(n.toUpperCase())}</div><div class="v">${fx(l.valeurs[i])}</div></div>`).join('')}</div>
    <div class="note">${fx(c.source)}.</div>
  </section>`;
}

/* ---------- Quiz ---------- */
function ecranQuiz() {
  if (V.quiz) return ecranQuestion();
  const jq = questionsDuJour(), st = statsQuiz(), fait = jq.faits.length >= jq.ids.length && jq.ids.length > 0;
  const banques = D.banques.filter(b => (D.quiz || []).some(q => q.b === b.id));
  return `<section class="page">
    ${tete('M’entraîner')}
    <div class="intro">5 questions par jour. Celles que tu rates reviennent demain ; celles que tu sais reviennent de plus en plus tard.</div>
    <div class="carte"><div class="in">
      <div class="script">Aujourd’hui</div>
      <div class="montant" style="margin-top:12px">${jq.faits.length}<span class="sur">/ ${jq.ids.length}</span></div>
      <div class="petit">${fait ? `${jq.bons} bonne${jq.bons > 1 ? 's' : ''} réponse${jq.bons > 1 ? 's' : ''}. À demain.` : 'Moins de 3 minutes.'}</div>
      <div class="boutons">${fait ? `<button class="btn" data-a="quiz-libre" data-v="">10 QUESTIONS EN PLUS</button>` : `<button class="btn plein" data-a="quiz-jour">${jq.faits.length ? 'CONTINUER' : 'COMMENCER'}</button>`}</div>
    </div></div>
    <div class="stats"><div class="s"><div class="c">${serieAJour()}</div><div class="label">SÉRIE</div></div><div class="s"><div class="c">${st.maitrise}</div><div class="label">MAÎTRISÉES</div></div><div class="s"><div class="c">${st.revoir}</div><div class="label">À REVOIR</div></div></div>
    <div class="section"><div class="script">Par banque</div></div>
    <div class="pills centre" style="margin-top:12px">${banques.map(b => `<button class="pill" data-a="quiz-libre" data-v="${b.id}">${fx(court(b))}</button>`).join('')}</div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>Se tester fait mieux retenir que relire : une semaine plus tard, les étudiants qui s’étaient testés se souvenaient de plus de choses que ceux qui avaient relu le même texte.</p><div class="s">Roediger et Karpicke, Psychological Science, 2006</div></div>
    <div class="note">${st.vues} questions vues sur ${st.total}.</div>
  </section>`;
}
function lancerQuiz(ids, jour) { V.quiz = { ids, i: 0, rep: null, bons: 0, jour }; V.page = null; V.onglet = 'quiz'; rendre(); scrollTo(0, 0); }
function ecranQuestion() {
  const Q = V.quiz, toutes = questions();
  if (Q.i >= Q.ids.length) {
    return `<section class="page">${tete('Bravo')}
      <div class="carte"><div class="in"><div class="script">Résultat</div><div class="montant" style="margin-top:12px">${Q.bons}<span class="sur">/ ${Q.ids.length}</span></div>
      <div class="petit">${Q.bons === Q.ids.length ? 'Parfait. Ces questions reviendront plus tard, pour que ça reste.' : 'Les questions ratées reviennent demain. C’est comme ça qu’on retient.'}</div>
      <div class="boutons"><button class="btn plein" data-a="quiz-fin">TERMINER</button></div></div></div></section>`;
  }
  const q = toutes.find(x => x.id === Q.ids[Q.i]); if (!q) { Q.i++; return ecranQuestion(); }
  const rep = Q.rep;
  return `<section class="page">
    <div class="q-prog"><div class="label">QUESTION ${Q.i + 1} SUR ${Q.ids.length}</div><div class="barre"><i style="width:${Math.round(100 * Q.i / Q.ids.length)}%"></i></div></div>
    <div class="q-banque">${fx(nomBanque(q.b).toUpperCase())}</div>
    <div class="q-texte">${fx(q.q)}</div>
    <div class="choix">${q.c.map((c, k) => { let cl = ''; if (rep != null) { if (k === q.r) cl = 'juste'; else if (k === rep) cl = 'faux'; else cl = 'eteint'; }
      return `<button class="${cl}" data-a="repondre" data-v="${k}" ${rep != null ? 'disabled' : ''}>${fx(c)}</button>`; }).join('')}</div>
    ${rep != null ? `<div class="verdict"><div class="script ${rep === q.r ? 'bleu' : 'rouge'}">${rep === q.r ? 'Juste' : 'Pas tout à fait'}</div><div class="e">${fx(q.e)}</div><div class="s">${fx(q.s)}</div></div>
      <div class="boutons bas"><button class="btn plein" data-a="suivante">${Q.i + 1 < Q.ids.length ? 'SUIVANTE' : 'MON RÉSULTAT'}</button></div>` :
      `<div class="boutons bas"><button class="btn gris" data-a="quiz-quitter">ARRÊTER</button></div>`}
  </section>`;
}

/* ---------- Confiance ---------- */
function ecranConfiance() {
  const j = aujourdHui(), rit = S.rituel[j] || {};
  const nr = RITUEL.matin.concat(RITUEL.soir).filter(x => rit[x.id]).length, nt = RITUEL.matin.length + RITUEL.soir.length;
  const nd = DEFIS.filter(d => S.defis[d.id]).length;
  return `<section class="page">
    ${tete('Ma confiance')}
    <div class="intro">Focus. Suis le plan, pas l’humeur.</div>
    <div class="carte"><div class="in"><div class="script">Avant un rendez-vous</div><div class="label">3 MINUTES</div>
      <div class="petit">Respirer, changer le mot, te parler avec ton prénom.</div>
      <div class="boutons"><button class="btn plein" data-a="avant">COMMENCER</button></div></div></div>
    <div class="liste" style="margin-top:30px">
      <button class="ligne-l" data-a="page" data-v="recevoir"><div class="g"><div class="n">Recevoir un client</div><div class="petit">7 étapes, de la porte à la date suivante</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="defis"><div class="g"><div class="n">Mes défis</div><div class="petit">${nd} marche${nd > 1 ? 's' : ''} sur ${DEFIS.length}</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="rituel"><div class="g"><div class="n">Mon rituel That Girl</div><div class="petit">${nr} sur ${nt} aujourd’hui</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="apres"><div class="g"><div class="n">Après le rendez-vous</div><div class="petit">${S.victoires.length} victoire${S.victoires.length > 1 ? 's' : ''} dans mon carnet</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="angoisse"><div class="g"><div class="n">Quand l’angoisse prend trop de place</div><div class="petit">Ce qui aide vraiment, et où trouver de l’aide</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="sources"><div class="g"><div class="n">Mes sources</div><div class="petit">Les études derrière chaque conseil</div></div><span class="fl">›</span></button>
    </div>
  </section>`;
}
function ecranAvant() {
  const R = V.resp || { etape: 0 };
  if (R.etape === 0) {
    const reste = R.fin ? Math.max(0, Math.ceil((R.fin - Date.now()) / 1000)) : 60;
    return `<section class="page">${tete('Respirer', true)}
      <div class="intro">${AVANT[0].d}</div>
      <div class="souffle${R.fin ? ' anime' : ''}"><div class="rond"></div><div class="mot" id="mot">${R.fin ? 'Inspire' : 'Prête ?'}</div></div>
      <div class="compte" id="compte">${R.fin ? reste + ' s' : '1 min'}</div>
      <div class="boutons bas">${R.fin ? `<button class="btn" data-a="avant-suite">PASSER</button>` : `<button class="btn plein" data-a="souffle-go">COMMENCER</button><button class="btn gris" data-a="avant-suite">PASSER</button>`}</div>
      <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>${fx(AVANT[0].sc)}</p><div class="s">${fx(AVANT[0].s)}</div></div>
    </section>`;
  }
  const e = AVANT[R.etape];
  return `<section class="page">${tete(e.t, true, e.t.length > 16)}
    <div class="carte"><div class="in"><div class="label">ÉTAPE ${R.etape + 1} SUR 3</div><div class="etape-txt" style="margin-top:14px;font-size:17px;line-height:1.55">${e.d.replace('Maëva', esc(S.prenom))}</div></div></div>
    <div class="boutons bas"><button class="btn plein" data-a="avant-suite">${R.etape < 2 ? 'SUIVANT' : 'JE SUIS PRÊTE'}</button></div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>${fx(e.sc)}</p><div class="s">${fx(e.s)}</div></div>
  </section>`;
}
function ecranRecevoir() {
  return `<section class="page">${tete('Recevoir un client', true, true)}
    <div class="intro">Calme et préparée : c’est ta façon de vendre.</div>
    <div class="etapes">${RECEVOIR.map(e => `<div class="etape"><div class="t">${fx(e.t)}</div><div class="d">${typo(e.d)}</div></div>`).join('')}</div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>Les personnes qui posent plus de questions, surtout des questions qui rebondissent sur la réponse, sont plus appréciées par la personne en face.</p><div class="s">Huang et al., Journal of Personality and Social Psychology, 2017</div></div>
    <div class="science"><div class="label">TON CALME EST UN ATOUT</div><p>Dans une étude sur des vendeurs, ceux qui n’étaient ni très extravertis ni très introvertis ont fait le plus de chiffre : ils écoutent autant qu’ils parlent.</p><div class="s">Grant, Psychological Science, 2013</div></div>
  </section>`;
}
function ecranDefis() {
  return `<section class="page">${tete('Mes défis', true)}
    <div class="intro">Une marche à la fois. Refais-la jusqu’à ce qu’elle devienne facile, puis passe à la suivante.</div>
    <div class="coches">${DEFIS.map(d => `<button class="coche-l${S.defis[d.id] ? ' fait' : ''}" data-a="defi" data-v="${d.id}"><span class="coche${S.defis[d.id] ? ' ok' : ''}"></span><span><div class="t">${fx(d.t)}</div><div class="petit">${S.defis[d.id] ? 'Réussi le ' + dLong(S.defis[d.id]) : fx(dd(d))}</div></span></button>`).join('')}</div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>S’exposer peu à peu à ce qui fait peur, en commençant par le plus facile, est au cœur des thérapies cognitives et comportementales, le 1er traitement recommandé pour l’anxiété sociale.</p><div class="s">NICE, guide CG159</div></div>
  </section>`;
}
function ecranRituel() {
  const j = aujourdHui(), rit = S.rituel[j] || {};
  const l = t => t.map(x => `<button class="coche-l${rit[x.id] ? ' fait' : ''}" data-a="rituel" data-v="${x.id}"><span class="coche${rit[x.id] ? ' ok' : ''}"></span><span class="t">${fx(x.t)}</span></button>`).join('');
  return `<section class="page">${tete('Mon rituel', true)}
    <div class="intro">That girl, version crédit : organisée, préparée, sûre d’elle.</div>
    <div class="section" style="margin-top:28px"><div class="script">Le matin</div></div><div class="coches">${l(RITUEL.matin)}</div>
    <div class="section"><div class="script">Le soir</div></div><div class="coches">${l(RITUEL.soir)}</div>
    <div class="section"><div class="script">Mes règles d’or</div></div>
    <div class="etapes">${SI_ALORS.map(s => `<div class="etape"><div class="d">${fx(s)}</div></div>`).join('')}</div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>Décider à l’avance « si telle situation arrive, alors je fais ceci » aide nettement à tenir ses objectifs : c’est ce que montre une synthèse de 94 études.</p><div class="s">Gollwitzer et Sheeran, 2006</div></div>
  </section>`;
}
function ecranApres() {
  const v = S.victoires.slice().reverse().slice(0, 30);
  return `<section class="page">${tete('Après', true)}
    <div class="science" style="margin-top:20px"><div class="label">À SAVOIR</div><p>Après une conversation, on croit avoir moins plu qu’en réalité. Les chercheurs l’ont mesuré après 2 à 45 minutes d’échange, et l’écart est plus grand chez les personnes timides.</p><div class="s">Boothby et al., Psychological Science, 2018</div></div>
    <div class="section"><div class="script">Mon carnet de victoires</div></div>
    <div class="boutons" style="margin-top:12px"><button class="btn plein" data-a="victoire">+ MA VICTOIRE DU JOUR</button></div>
    ${v.length ? `<div class="liste">${v.map(x => `<div class="ligne-l"><div class="g"><div class="n" style="font-size:17px">${fx(x.t)}</div><div class="petit">${dLong(x.d)}</div></div></div>`).join('')}</div>` : `<div class="note">Une phrase par jour : ce que tu as osé, ce qui s’est bien passé.</div>`}
  </section>`;
}
function ecranAngoisse() {
  return `<section class="page">${tete('Prendre soin de toi', true, true)}
    <div class="intro">Les exercices de l’appli aident pour le trac de tous les jours.</div>
    <div class="etapes">
      <div class="etape"><div class="t">Ce qui a le plus fait ses preuves</div><div class="d">Si l’angoisse te gêne souvent, une thérapie cognitive et comportementale avec un psychologue est le 1er traitement recommandé pour l’anxiété sociale.</div></div>
      <div class="etape"><div class="t">En Belgique, c’est accessible</div><div class="d">Un psychologue de première ligne se consulte sans prescription. Jusqu’à 23 ans inclus, c’est gratuit. Ensuite, la 1re séance est gratuite, puis 11 € la séance (4 € avec l’intervention majorée).</div></div>
      <div class="etape"><div class="t">Par où commencer</div><div class="d">Ton médecin traitant, ou le moteur de recherche de l’INAMI, qui donne les psychologues conventionnés près de chez toi.</div></div>
    </div>
    <div class="boutons bas"><a class="btn" href="${SOURCES[9][1]}" target="_blank" rel="noopener">LA PAGE DE L’INAMI</a></div>
    <div class="note">Sources : NICE, guide CG159 ; INAMI, lu le 24/12/2026.</div>
  </section>`;
}
function ecranSources() {
  return `<section class="page">${tete('Mes sources', true)}
    <div class="intro">Chaque conseil vient d’une étude publiée. Les idées dont les résultats n’ont pas tenu (comme la « posture de pouvoir ») n’y sont pas.</div>
    <div class="liste">${SOURCES.map(s => `<div class="ligne-l"><div class="g"><div class="petit" style="color:var(--ink);font-size:13.5px">${fx(s[0])}</div>${s[1] ? `<a class="petit bx" href="${s[1]}" target="_blank" rel="noopener">Lire la source ›</a>` : ''}</div></div>`).join('')}</div>
  </section>`;
}

/* ---------- Flash ---------- */
function ecranFlash() {
  const f = D.flashes.slice().sort((a, b) => b.date.localeCompare(a.date));
  const vu = S.vuFlash || '';
  const al = S.alertes;
  return `<section class="page">
    ${tete('Flash')}
    <div class="intro">Les changements de taux et de conditions, dès qu’ils arrivent au bureau.</div>
    <div class="carte"><div class="in">${al && al.envoye ? `<div class="script">Alertes activées</div><div class="petit">Tu reçois une notification à chaque nouveau flash.</div>`
      : al ? `<div class="script">Presque fini</div><div class="petit">Envoie ton code d’alerte par mail : c’est lui qui permet de te prévenir.</div><div class="boutons"><button class="btn plein" data-a="alerte-envoyer">ENVOYER MON CODE</button><button class="btn gris" data-a="alerte-fait">C’EST ENVOYÉ</button></div>`
      : `<div class="script">Mes alertes</div><div class="petit">Une notification sur ton iPhone à chaque hausse, baisse ou nouvelle règle.</div><div class="boutons"><button class="btn plein" data-a="alertes">ACTIVER MES ALERTES</button></div>`}</div></div>
    <div class="liste" style="margin-top:26px">${f.map(x => `<div class="flash"><div class="h"><span class="b">${fx(nomBanque(x.b).toUpperCase())}${x.date > vu ? '<span class="pastille"></span>' : ''}</span><span class="d">${dCourt(x.date)}</span></div>
      <div class="n">${fx(x.titre)}</div><div class="t">${fx(x.texte)}</div><div class="s">Source : ${fx(x.s)}</div></div>`).join('')}</div>
    <div class="note">Règles à jour au ${dLong(D.maj)}.</div>
  </section>`;
}

/* ---------- Réglages et feuilles ---------- */
function feuille(html) { const f = $('#feuille'); f.innerHTML = `<div class="f">${html}</div>`; f.hidden = false; }
function fermerFeuille() { $('#feuille').hidden = true; $('#feuille').innerHTML = ''; }
function feuilleReglages() {
  feuille(`<div class="script">Réglages</div>
    <div class="champ"><div class="label">MON PRÉNOM</div><input id="prenom" value="${esc(S.prenom)}" autocomplete="off"></div>
    <div class="boutons"><button class="btn plein" data-a="prenom-ok">ENREGISTRER</button></div>
    <div class="boutons"><button class="btn gris" data-a="quiz-zero">REMETTRE MON QUIZ À ZÉRO</button></div>
    <div class="boutons"><button class="btn gris" data-a="oublier">OUBLIER MON CODE SUR CE TÉLÉPHONE</button></div>
    <div class="petit">Haute Courtière ${VERSION_APPLI} · règles à jour au ${D ? dLong(D.maj) : ''}</div>
    <div class="boutons"><button class="btn gris" data-a="fermer">FERMER</button></div>`);
}

/* ---------- Alertes (notifications) ---------- */
function b64url(s) { const p = '='.repeat((4 - s.length % 4) % 4); const t = (s + p).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t), c => c.charCodeAt(0)); }
async function activerAlertes() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    message('Ouvre l’appli depuis son icône sur ton écran d’accueil, puis recommence.'); return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { message('Les notifications sont refusées dans les réglages de l’iPhone.'); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(VAPID_PUBLIC) });
    S.alertes = { jour: aujourdHui(), code: btoa(JSON.stringify(sub.toJSON())), envoye: false }; garder(); rendre();
    envoyerCode();
  } catch (e) { message('Impossible d’activer les alertes : ' + e.message); }
}
function envoyerCode() {
  const corps = 'Code d’alerte pour Haute Courtière (à laisser tel quel) :\n\nHC-ALERTE ' + S.alertes.code + ' FIN';
  /* L'adresse est rangée dans les règles chiffrées (jamais en clair dans le programme public) */
  location.href = 'mailto:' + encodeURIComponent((D && D.mail_alerte) || '').replace('%40', '@') + '?subject=' + encodeURIComponent('Haute Courtière : mon code d’alerte') + '&body=' + encodeURIComponent(corps);
}

/* ---------- Respiration ---------- */
let minuteur = null;
function demarrerSouffle() {
  V.resp = { etape: 0, fin: Date.now() + 60000 }; rendre();
  clearInterval(minuteur);
  const t0 = Date.now();
  minuteur = setInterval(() => {
    if (!V.resp || V.resp.etape !== 0 || !V.resp.fin) { clearInterval(minuteur); return; }
    const reste = Math.max(0, Math.ceil((V.resp.fin - Date.now()) / 1000));
    const c = $('#compte'), m = $('#mot'); if (c) c.textContent = reste + ' s';
    const ph = ((Date.now() - t0) / 1000) % 9; if (m) m.textContent = ph < 2 ? 'Inspire' : ph < 3 ? 'Encore un peu' : 'Souffle longuement';
    if (reste <= 0) { clearInterval(minuteur); V.resp = { etape: 1 }; rendre(); }
  }, 250);
}

/* ---------- Rendu ---------- */
function onglets() {
  const n = nouveauxFlashs();
  const t = [['accueil', 'ACCUEIL'], ['banques', 'BANQUES'], ['quiz', 'QUIZ'], ['confiance', 'CONFIANCE'], ['flash', 'FLASH']];
  $('#onglets').innerHTML = t.map(([k, l]) => `<button class="tab${V.onglet === k ? ' actif' : ''}" data-a="onglet" data-v="${k}"><span class="tl">${l}${k === 'flash' && n ? '<span class="neuf"></span>' : ''}</span></button>`).join('');
  $('#onglets').hidden = false;
}
function rendre() {
  document.body.classList.remove('sans-onglets');
  if (!D) { $('#onglets').hidden = true; document.body.classList.add('sans-onglets'); $('#app').innerHTML = ecranOuverture(); return; }
  let h;
  if (V.page === 'avant') h = ecranAvant();
  else if (V.page === 'recevoir') h = ecranRecevoir();
  else if (V.page === 'defis') h = ecranDefis();
  else if (V.page === 'rituel') h = ecranRituel();
  else if (V.page === 'apres') h = ecranApres();
  else if (V.page === 'angoisse') h = ecranAngoisse();
  else if (V.page === 'sources') h = ecranSources();
  else if (V.page === 'comparer') h = ecranComparer();
  else if (V.page === 'banque') h = ecranBanque(V.banque);
  else if (V.onglet === 'banques') h = ecranBanques();
  else if (V.onglet === 'quiz') h = ecranQuiz();
  else if (V.onglet === 'confiance') h = ecranConfiance();
  else if (V.onglet === 'flash') h = ecranFlash();
  else h = ecranAccueil();
  $('#app').innerHTML = h;
  onglets();
  const pa = document.querySelector('.pills .pill.actif'); if (pa && pa.scrollIntoView) pa.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (V.onglet === 'flash' && !V.page && D.flashes.length) { const m = D.flashes.map(f => f.date).sort().pop(); if (m > (S.vuFlash || '')) { S.vuFlash = m; garder(); } }
  majPastille();
}
function majPastille() { try { const n = nouveauxFlashs(); if (navigator.setAppBadge) { n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } } catch (e) {} }
function ecranOuverture() {
  return `<section class="ouverture-p"><div class="cadre"><div class="in">
    <div class="script">Haute Courtière</div>
    <div class="devise">Pas de beauté sans intelligence.</div>
    ${V.ouvrant ? `<div class="attente">J’ouvre tes règles…</div>` : `
    <div class="champ"><div class="label">MON CODE</div><input id="code" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></div>
    <div class="erreur">${esc(V.erreur)}</div>
    <div class="boutons"><button class="btn plein" data-a="ouvrir">OUVRIR</button></div>`}
  </div></div><div class="note">Les règles des banques sont réservées aux courtiers : elles s’ouvrent avec ton code, une seule fois sur ce téléphone.</div></section>`;
}
async function ouvrir(code) {
  V.ouvrant = true; rendre();
  try { D = await dechiffrer(await lireEnc(), code); S.code = code; garder(); V.erreur = ''; }
  catch (e) { D = null; V.erreur = e.message === 'code' ? 'Ce code ne fonctionne pas.' : 'Pas de connexion : réessaie dans un instant.'; }
  V.ouvrant = false; rendre();
}

/* ---------- Gestes ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) { if (e.target.id === 'feuille') fermerFeuille(); return; }
  const a = el.dataset.a, v = el.dataset.v;
  switch (a) {
    case 'onglet': V.onglet = v; V.page = null; V.quiz = null; V.resp = null; rendre(); scrollTo(0, 0); break;
    case 'page': V.page = v; V.onglet = v === 'comparer' ? 'banques' : 'confiance'; rendre(); scrollTo(0, 0); break;
    case 'retour': if (V.page === 'avant' || V.page === 'banque' || V.page === 'comparer') { V.resp = null; } V.page = null; rendre(); scrollTo(0, 0); break;
    case 'banque': V.page = 'banque'; V.banque = v; V.onglet = 'banques'; rendre(); scrollTo(0, 0); break;
    case 'theme': { const o = V.ouverts[V.banque] || { 0: true }; o[v] = !o[v]; V.ouverts[V.banque] = o; rendre(); break; }
    case 'critere': V.critere = Number(v); rendre(); break;
    case 'rech-eff': V.rech = ''; rendre(); break;
    case 'quiz-jour': { const jq = questionsDuJour(); lancerQuiz(jq.ids.filter(id => !jq.faits.includes(id)), true); break; }
    case 'quiz-libre': case 'quiz-banque': { const r = graine('libre' + Date.now()); const t = questions().filter(q => !v || q.b === v);
      const tri = melanger(t, r).sort((x, y) => ((S.q[x.id] || { box: -1 }).box) - ((S.q[y.id] || { box: -1 }).box)); lancerQuiz(tri.slice(0, 10).map(q => q.id), false); break; }
    case 'repondre': { const Q = V.quiz; const q = questions().find(x => x.id === Q.ids[Q.i]); Q.rep = Number(v); const juste = Q.rep === q.r; if (juste) Q.bons++; noter(q.id, juste);
      if (Q.jour) { const jq = questionsDuJour(); if (!jq.faits.includes(q.id)) { jq.faits.push(q.id); if (juste) jq.bons++; } if (jq.faits.length >= jq.ids.length) finirJour(); }
      garder(); rendre(); break; }
    case 'suivante': V.quiz.i++; V.quiz.rep = null; rendre(); scrollTo(0, 0); break;
    case 'quiz-fin': case 'quiz-quitter': V.quiz = null; rendre(); scrollTo(0, 0); break;
    case 'avant': V.page = 'avant'; V.onglet = 'confiance'; V.resp = { etape: 0 }; rendre(); scrollTo(0, 0); break;
    case 'souffle-go': demarrerSouffle(); break;
    case 'avant-suite': clearInterval(minuteur); { const n = (V.resp ? V.resp.etape : 0) + 1; if (n > 2) { V.page = null; V.resp = null; message('Tu es prête. Vas-y.'); } else V.resp = { etape: n }; } rendre(); scrollTo(0, 0); break;
    case 'defi': if (S.defis[v]) delete S.defis[v]; else { S.defis[v] = aujourdHui(); message('Une marche de plus.'); } garder(); rendre(); break;
    case 'rituel': { const j = aujourdHui(); const r = S.rituel[j] || (S.rituel[j] = {}); r[v] = !r[v]; garder(); rendre(); break; }
    case 'victoire': feuille(`<div class="script">Ma victoire</div><div class="champ"><div class="label">AUJOURD’HUI, J’AI…</div><textarea id="vic" maxlength="200"></textarea></div>
      <div class="boutons"><button class="btn plein" data-a="victoire-ok">GARDER</button><button class="btn gris" data-a="fermer">ANNULER</button></div>`); setTimeout(() => { const t = $('#vic'); if (t) t.focus(); }, 50); break;
    case 'victoire-ok': { const t = ($('#vic').value || '').trim(); if (t) { S.victoires.push({ d: aujourdHui(), t }); garder(); } fermerFeuille(); rendre(); break; }
    case 'reglages': feuilleReglages(); break;
    case 'prenom-ok': S.prenom = ($('#prenom').value || '').trim() || 'Maëva'; garder(); fermerFeuille(); rendre(); break;
    case 'quiz-zero': if (confirm('Remettre ton quiz à zéro ?')) { S.q = {}; S.jourQuiz = null; S.serie = { jour: '', n: 0 }; garder(); fermerFeuille(); rendre(); } break;
    case 'oublier': if (confirm('Oublier ton code sur ce téléphone ?')) { S.code = ''; garder(); D = null; fermerFeuille(); rendre(); } break;
    case 'fermer': fermerFeuille(); break;
    case 'ouvrir': { const c = ($('#code').value || '').trim(); if (c) ouvrir(c); break; }
    case 'alertes': activerAlertes(); break;
    case 'alerte-envoyer': envoyerCode(); break;
    case 'alerte-fait': S.alertes.envoye = true; garder(); rendre(); message('Joris s’occupe du reste.'); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'rech') { V.rech = e.target.value; const r = $('#resultats'); if (r) r.innerHTML = V.rech ? resultats(V.rech) : listeBanques(); const x = $('.rech .eff'); if (x) x.hidden = !V.rech; }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') { const c = e.target.value.trim(); if (c) ouvrir(c); } });

/* ---------- Démarrage ---------- */
(async function demarrer() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (location.hash === '#flash') V.onglet = 'flash';
  if (P.has('demo') && window.DONNEES_ESSAI) {
    D = window.DONNEES_ESSAI;
    if (P.has('vu')) S.vuFlash = P.get('vu');
    if (P.has('serie')) S.serie = { jour: aujourdHui(), n: Number(P.get('serie')) };
    if (P.has('defis')) DEFIS.slice(0, Number(P.get('defis'))).forEach((d, i) => S.defis[d.id] = plusJours(aujourdHui(), -10 + i));
    if (P.has('alerte')) S.alertes = { jour: aujourdHui(), code: 'x', envoye: P.get('alerte') === 'ok' };
    const pg = P.get('page'); if (pg) { V.page = pg; V.onglet = (pg === 'banque' || pg === 'comparer') ? 'banques' : 'confiance'; if (pg === 'banque') V.banque = P.get('banque') || 'record'; }
    if (P.has('theme')) V.ouverts[V.banque] = Object.fromEntries(P.get('theme').split(',').map(n => [n, true]));
    if (P.has('critere')) V.critere = Number(P.get('critere'));
    if (P.has('rech')) V.rech = P.get('rech');
    if (P.has('question')) { const jq = questionsDuJour(); lancerQuiz(jq.ids, true); if (P.get('question') !== '') { V.quiz.rep = Number(P.get('question')); } }
    if (P.has('etape')) V.resp = { etape: Number(P.get('etape')) };
    if (P.has('victoires')) S.victoires = [{ d: plusJours(aujourdHui(), -2), t: 'J’ai accueilli Mme Martin à la porte et je lui ai proposé un café.' }, { d: plusJours(aujourdHui(), -1), t: 'J’ai appelé Record sans préparer de texte.' }];
    rendre(); return;
  }
  if (P.has('code')) { await ouvrir(P.get('code')); return; }
  if (S.code) { await ouvrir(S.code); if (!D && V.erreur === 'Ce code ne fonctionne pas.') { S.code = ''; garder(); } return; }
  rendre();
})();
