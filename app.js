/* Haute Courtière : l'appli de progression de Maëva (version 1, 24/12/2026).
   Les règles des banques arrivent chiffrées (donnees.enc) : elles s'ouvrent avec le code de Maëva, gardé sur son téléphone seulement.
   Tout le reste (quiz, défis, rituel, victoires) reste dans le stockage de l'appli sur son iPhone. */
'use strict';
const VERSION_APPLI = '3.0';
const VAPID_PUBLIC = 'BCsGquTn41VB_mpJUL38GwDD8HXjvUPpiZPmvJzJda9N0DkYzipvjfly0Cwxgh-RJXBCfpWQwiIr8aFz95q4Dfw';
const CLE = 'hc-v1';
const P = new URLSearchParams(location.search);
const PHOTO = P.has('photo');
if (PHOTO) document.body.classList.add('photo');

/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* Espaces insécables : 1 234 €, 90 %, « … » */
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
let S = { prenom: 'Maëva', code: '', q: {}, jourQuiz: null, serie: { jour: '', n: 0 }, defis: {}, defisJour: {}, mesDefis: [], rituel: {}, victoires: [], vuFlash: '', alertes: null,
  bonus: 0, gains: {}, serieMax: 0, niveauVu: null, badgesVus: null, sim: null, not: null };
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
const V = { onglet: P.get('ecran') && ['accueil', 'banques', 'simuler', 'quiz', 'confiance', 'flash'].includes(P.get('ecran')) ? P.get('ecran') : 'accueil',
  page: null, banque: P.get('banque'), ouverts: {}, critere: 0, rech: '', quiz: null, resp: null, erreur: '',
  sim: P.get('sim') || 'credit', simOuvert: { projet: true, credit: true, menage: true, banque: false }, bq: {}, expl: null, tableau: false };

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
  e.vu++; if (juste) { e.bons++; e.box = Math.min(e.box + 1, DELAIS.length); e.next = plusJours(j, DELAIS[e.box - 1] || 1); }
  else { e.box = 0; e.next = plusJours(j, 1); }
  S.q[id] = e;
}
function serieAJour() { const j = aujourdHui(); if (!S.serie.jour) return 0; if (S.serie.jour === j || S.serie.jour === plusJours(j, -1)) return S.serie.n; return 0; }
function finirJour() {
  const j = aujourdHui();
  if (S.serie.jour === j) return;
  S.serie = { jour: j, n: S.serie.jour === plusJours(j, -1) ? S.serie.n + 1 : 1 };
  S.serieMax = Math.max(S.serieMax || 0, S.serie.n);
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

/* ---------- Repères pédagogiques (version 1.1) : icônes fines, définitions, chiffres surlignés, maîtrise ---------- */
const IC = {
  maison: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  portefeuille: '<path d="M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6.5A1.5 1.5 0 0 1 5 5h11v2.5"/><path d="M16 13.5h2"/>',
  sablier: '<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5c0 4 8 5 8 8.5s-8 4.5-8 8.5M16 3.5c0 4-8 5-8 8.5s8 4.5 8 8.5"/>',
  euro: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.6a4 4 0 1 0 0 6.8M7.5 11h5.5M7.5 13.2h5.5"/>',
  personne: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/>',
  bouclier: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  feuille: '<path d="M5 19C5 10.5 10.5 5 19.5 4.5 19.5 13.5 14 19 5.5 19z"/><path d="M5 19 13 11"/>',
  pont: '<path d="M2.5 16.5h19M4.5 16.5V12M19.5 16.5V12M2.5 12.5c4.5-5 14.5-5 19 0M9 16.5v-3M15 16.5v-3"/>',
  alerte: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  liste: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="5" cy="7" r=".8"/><circle cx="5" cy="12" r=".8"/><circle cx="5" cy="17" r=".8"/>',
  tel: '<path d="M6.5 4h3l1.6 4.2-2 1.3a10 10 0 0 0 5.4 5.4l1.3-2 4.2 1.6v3a1.5 1.5 0 0 1-1.6 1.5C11 18.5 5.5 13 5 5.6A1.5 1.5 0 0 1 6.5 4z"/>',
  etiquette: '<path d="M3.5 12.5V4h8.5l8.5 8.5-8 8z"/><circle cx="8" cy="8.5" r="1.3"/>',
  etoile: '<path d="m12 4 2.4 5 5.5.6-4.1 3.8 1.1 5.4L12 16.1l-4.9 2.7 1.1-5.4-4.1-3.8 5.5-.6z"/>',
  grille: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
  doc: '<path d="M6.5 3h8l4 4v14h-12z"/><path d="M14 3v4.5h4.5M9 12h6M9 15.5h6"/>',
  mail: '<path d="M3.5 6h17v12h-17z"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  bureau: '<path d="M4.5 20.5V5l7-1.5v17M11.5 8.5h8v12M3 20.5h18M7.5 8h1.5M7.5 11.5h1.5M7.5 15h1.5M14.5 12h2M14.5 15.5h2"/>',
  balance: '<path d="M12 4v16M7 20h10M5 7.5h14"/><path d="M5 7.5 2.5 13a2.6 2.6 0 0 0 5 0zM19 7.5 16.5 13a2.6 2.6 0 0 0 5 0z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  ampoule: '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-.6c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z"/>',
  escalier: '<path d="M3.5 20h5v-4.5h4.5V11h4.5V6.5h3"/>',
  trophee: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/>',
  coeur: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  livre: '<path d="M4 5.5C6.5 4 9.5 4 12 5.5v14c-2.5-1.5-5.5-1.5-8 0zM20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0z"/>',
  vague: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/>'
};
function ic(n, c) { return `<svg class="ic${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || IC.doc}</svg>`; }
function iconeTheme(t) {
  const s = sansAccent(t);
  if (/piege/.test(s)) return 'alerte';
  if (/quotit/.test(s)) return 'maison';
  if (/capacit/.test(s)) return 'portefeuille';
  if (/duree|age\b/.test(s)) return 'sablier';
  if (/revenu/.test(s)) return 'euro';
  if (/garant|expertise/.test(s)) return 'bouclier';
  if (/profil/.test(s)) return 'personne';
  if (/energie|peb/.test(s)) return 'feuille';
  if (/pont|terme/.test(s)) return 'pont';
  if (/complet|encoder/.test(s)) return 'liste';
  if (/contact/.test(s)) return 'tel';
  if (/essentiel/.test(s)) return 'etoile';
  if (/matrice/.test(s)) return 'grille';
  if (/ecrire/.test(s)) return 'mail';
  if (/bureau/.test(s)) return 'bureau';
  return 'etiquette';
}
/* « C'est quoi ? » : la notion expliquée en une phrase, en tête de chaque thème */
const NOTIONS = [
  [/quotit/, 'La part du bien financée par le crédit : montant du crédit divisé par la valeur du bien.'],
  [/capacit/, 'Ce que le client peut rembourser chaque mois : la part de ses revenus prise par les crédits (DSTI) et ce qui lui reste pour vivre.'],
  [/duree|age\b/, 'Le nombre d’années pour rembourser, et l’âge du client à la dernière mensualité.'],
  [/revenu/, 'Les revenus que la banque accepte de compter, et pour quelle part.'],
  [/energie|peb/, 'Le PEB du bien : un bon score peut baisser le taux, un mauvais peut demander des travaux.'],
  [/piege/, 'Les erreurs qui font refuser ou retarder un dossier : à vérifier avant d’encoder.']
];
function notion(t) { const s = sansAccent(t); const n = NOTIONS.find(x => x[0].test(s)); return n ? n[1] : ''; }
const DEFS_CMP = {
  'Quotité maximum': 'La part du bien que la banque accepte de financer : montant du crédit divisé par la valeur du bien.',
  'DSTI maximum': 'La part des revenus nets qui part dans les mensualités de tous les crédits du client.',
  'Reste à vivre': 'Ce qui doit rester au ménage chaque mois, une fois les mensualités payées.',
  'Durée maximum': 'La plus longue durée de remboursement acceptée.',
  'Âge au terme': 'L’âge maximum du client à la dernière mensualité.',
  'CDI depuis': 'L’ancienneté minimum chez l’employeur actuel.',
  'Salaire compté': 'Comment la banque passe du salaire net mensuel au revenu qu’elle compte (13e mois, pécule).',
  'Fichage': 'Ce que la banque accepte quand le client est fiché à la Centrale des crédits de la Banque nationale.',
  'Frais d’achat': 'Si les droits d’enregistrement et les frais de notaire peuvent entrer dans le crédit.'
};
/* Les chiffres qui comptent (1 234 €, 90 %, 25 ans, 360 mois) en gras bordeaux, sur un texte déjà échappé */
function chiffres(h) { return String(h).replace(/([−+]?\d+(?:[  ]\d{3})*(?:,\d+)?)([   ])(%|€|ans|mois)(?![\wÀ-ÿ])/g, '<b class="ch">$1$2$3</b>'); }
const SIGLES = { record: 'R', bnp: 'BNP', elantis: 'E', creafin: 'C', vdk: 'VDK', europabank: 'EB', bankb: 'B' };
/* Le logo officiel de chaque banque (dans les données verrouillées, D.logos) ; à défaut, ses initiales */
function logoDe(id) { const L = D && D.logos; if (!L || !id) return ''; return L[id] || L[String(id).split(/[-_ ]/)[0]] || ''; }
function badge(b, cl) {
  const l = logoDe(b.id), c = cl ? ' ' + cl : '';
  if (l) return `<span class="badge logo${c}"><img src="${l}" alt=""></span>`;
  if (b.id === 'bureau') return `<span class="badge${c}">${ic('bureau')}</span>`;
  const s = SIGLES[b.id] || esc(b.nom.charAt(0)); return `<span class="badge${s.length > 2 ? ' long' : ''}${c}">${s}</span>`;
}
function maitriseBanque(id) { const t = questions().filter(q => q.b === id); const m = t.filter(q => S.q[q.id] && S.q[q.id].box >= 3).length; return { n: t.length, m, p: t.length ? Math.round(100 * m / t.length) : 0 }; }
function progression() {
  const p = { m: 0, c: 0, r: 0, n: 0 };
  questions().forEach(q => { const e = S.q[q.id]; if (!e) p.n++; else if (e.box >= 3) p.m++; else if (e.box === 0) p.r++; else p.c++; });
  return p;
}

/* ---------- Défis du jour : un petit pas concret chaque jour, choisi selon la date ---------- */
const DEFIS_JOUR = [
  { t: 'Dire bonjour en premier à chaque personne qui entre au bureau.', d: 'Avec le sourire et le prénom quand tu le connais.' },
  { t: 'Décrocher le premier appel de la matinée.', d: 'Ta phrase d’accueil, sans la lire.' },
  { t: 'Poser une question de suivi à un client.', d: '« Et pourquoi c’est important pour vous ? »' },
  { t: 'Appeler une banque au lieu d’écrire un mail.', d: 'Une question simple, écrite devant toi en une phrase.' },
  { t: 'Donner ton avis en premier sur un dossier.', d: 'Une phrase suffit : « Moi, je partirais sur… »' },
  { t: 'Raccompagner un client jusqu’à la porte.', d: 'Et lui dire au revoir par son nom.' },
  { t: 'Faire un compliment sincère à un collègue.', d: 'Précis : ce qu’il a fait, pas seulement « bravo ».' },
  { t: 'Résumer un dossier à voix haute en 3 phrases.', d: 'Le projet, le montant, la banque visée.' },
  { t: 'Annoncer une mensualité en regardant le client.', d: 'Le chiffre, puis une pause, puis ta question.' },
  { t: 'Proposer toi-même la date du prochain rendez-vous.', d: '2 créneaux au choix, c’est plus facile pour lui.' },
  { t: 'Dire « je vérifie et je vous rappelle » au lieu de t’excuser.', d: 'Avec une heure précise, et tiens-la.' },
  { t: 'Prendre la parole une fois en réunion.', d: 'Une question ou une idée, même courte.' },
  { t: 'Demander un retour sur un dossier que tu as monté.', d: '« Qu’est-ce que tu aurais fait autrement ? »' },
  { t: 'Appeler un client pour une bonne nouvelle.', d: 'Un accord, une offre, une étape franchie.' },
  { t: 'Faire ta minute de respiration avant ton premier rendez-vous.', d: 'Dans l’onglet Confiance, « Avant un rendez-vous ».' },
  { t: 'Expliquer le taux fixe et le taux variable sans notes.', d: 'À un client, ou à toi-même devant le miroir.' },
  { t: 'Te présenter au téléphone à un nouveau contact.', d: 'Un notaire, un agent immobilier, un gestionnaire de banque.' },
  { t: 'Envoyer un mot de remerciement à un client après son rendez-vous.', d: 'Deux phrases, le jour même.' },
  { t: 'Poser 3 questions avant de proposer une solution.', d: 'Écoute d’abord, propose ensuite.' },
  { t: 'Relancer toi-même un dossier qui attend chez une banque.', d: 'Par téléphone de préférence.' },
  { t: 'Laisser 2 secondes de silence avant de répondre.', d: 'Le calme rassure le client.' },
  { t: 'Faire tes 5 questions du quiz avant d’ouvrir tes mails.', d: 'Moins de 3 minutes.' },
  { t: 'Dire le prénom ou le nom du client 2 fois pendant l’entretien.', d: 'Au début et à la fin.' },
  { t: 'Proposer un café avant qu’on te le demande.', d: 'Le premier geste d’accueil.' },
  { t: 'Faire seule le résumé de fin de rendez-vous.', d: '« Si je résume, vous voulez… C’est bien ça ? »' },
  { t: 'Demander à un client content s’il connaît quelqu’un qui a un projet.', d: 'Une phrase simple, après un accord.' },
  { t: 'Noter une victoire dans ton carnet avant de partir.', d: 'Même petite : elle compte.' },
  { t: 'Choisir ta tenue de demain ce soir.', d: 'Un geste de moins demain matin.' },
  { t: 'Écrire tes 3 priorités du jour avant 9 h 30.', d: 'Puis commencer par la plus difficile.' },
  { t: 'Dire non poliment à une demande qui peut attendre.', d: '« Je peux m’en occuper demain matin. »' }
];
function defiDuJour() {
  const j = aujourdHui(), e = S.defisJour[j] || {};
  const i = (Math.floor(graine('dj' + j)() * DEFIS_JOUR.length) + (e.saut || 0)) % DEFIS_JOUR.length;
  return { i, j, fait: !!e.fait, d: DEFIS_JOUR[i] };
}
function nbDefisJour() { return Object.values(S.defisJour || {}).filter(x => x.fait).length; }

/* ---------- Accueil ---------- */
function ecranAccueil() {
  const jq = questionsDuJour(), fait = jq.faits.length >= jq.ids.length && jq.ids.length > 0;
  const serie = serieAJour();
  const f = D.flashes.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const toutesRegles = [];
  D.banques.forEach(b => (b.themes || []).filter(t => !/compléter|contacts/i.test(t.titre)).forEach(t => t.regles.forEach(r => toutesRegles.push({ b, t, r }))));
  const rr = toutesRegles[Math.floor(graine('rg' + aujourdHui())() * toutesRegles.length)];
  const defi = DEFIS.find(d => !S.defis[d.id]);
  const nv = niveau(eclats()), bo = badgesObtenus(), mi = missions(), nm = mi.filter(m => m.ok).length, nf2 = nouveauxFlashs();
  return `<section class="page accueil v2">
    <div class="marque-ligne"><button class="cloche" data-a="onglet" data-v="flash" aria-label="Flash">${ic('cloche')}${nf2 ? `<span class="nb">${nf2}</span>` : ''}</button><div class="marque">HAUTE COURTIÈRE</div><button class="points" data-a="reglages" aria-label="Réglages"><i></i><i></i><i></i></button></div>
    <div class="script hello">Bonjour ${esc(S.prenom)}</div>
    <div class="devise">${fx(phraseDuJour())}</div>
    <button class="hero" data-a="page" data-v="badges">
      <div class="hero-h"><div class="anneau">${anneau(nv.p)}<span class="nn">${nv.num}</span></div>
        <div class="hg"><div class="sur">NIVEAU ${nv.num}</div><div class="nom">${fx(nv.n)}</div><div class="xp"><b>${nf(nv.x)}</b> éclats${nv.suivant ? ` · encore ${nf(nv.reste)} pour ${fx(nv.suivant.n)}` : ''}</div></div></div>
      <div class="barre-or"><i style="width:${Math.round(100 * nv.p)}%"></i></div>
      <div class="hero-stats"><span>${ic('flamme')}<em><b>${serie}</b> jour${serie > 1 ? 's' : ''}</em></span><span>${ic('trophee')}<em><b>${bo.length}/${BADGES.length}</b> badges</em></span><span>${ic('cible')}<em><b>${nm}/3</b> missions</em></span></div>
    </button>
    <div class="bloc"><div class="k"><span class="label">MES MISSIONS DU JOUR</span><span class="bonus">${nm === 3 ? 'RÉUSSI · +20' : '+20 SI 3 SUR 3'}</span></div>
      <div class="missions">${mi.map(m => `<button class="mission${m.ok ? ' ok' : ''}" ${m.ok ? '' : `data-a="${m.a}" data-v="${m.v}"`}><span class="mc">${ic(m.ok ? 'check' : m.ic)}</span><span class="mt">${fx(m.t)}</span></button>`).join('')}</div>
      ${!fait ? `<div class="boutons" style="margin-top:14px"><button class="btn plein" data-a="quiz-jour">${jq.faits.length ? 'CONTINUER MES QUESTIONS' : 'MES 5 QUESTIONS'} · ${jq.ids.length - jq.faits.length} RESTANTE${jq.ids.length - jq.faits.length > 1 ? 'S' : ''}</button></div>` : ''}</div>
    <div class="tuiles">
      <button class="tuile t1" data-a="sim-go" data-v="credit"><span class="ti">${ic('calcul')}</span><span class="tt">Simuler un crédit</span><span class="td">Mensualité et banques</span></button>
      <button class="tuile t2" data-a="sim-go" data-v="notaire"><span class="ti">${ic('sceau')}</span><span class="tt">Frais de notaire</span><span class="td">Comme notaire.be</span></button>
      <button class="tuile t3" data-a="page" data-v="comparer"><span class="ti">${ic('balance')}</span><span class="tt">Comparer</span><span class="td">Les banques côte à côte</span></button>
      <button class="tuile t4" data-a="avant"><span class="ti">${ic('vague')}</span><span class="tt">Mes 3 minutes</span><span class="td">Avant un rendez-vous</span></button>
    </div>
    ${(() => { const dj = defiDuJour(); return `<div class="bloc"><div class="k"><span class="label">MON DÉFI DU JOUR</span><button class="voir" data-a="page" data-v="defis">MES DÉFIS ›</button></div>
      <div class="carte-j${dj.fait ? ' fait' : ''}"><div class="titre">${fx(dj.d.t)}</div><div class="petit">${fx(dj.d.d)}</div>
      <div class="boutons g">${dj.fait ? `<span class="ok-j">${ic('check')}RÉUSSI AUJOURD’HUI</span>` : `<button class="btn plein" data-a="defi-jour-fait">C’EST FAIT</button><button class="btn gris" data-a="defi-jour-autre">UN AUTRE</button>`}</div></div></div>`; })()}
    <div class="bloc"><div class="k"><span class="label">MES BADGES</span><button class="voir" data-a="page" data-v="badges">TOUS ›</button></div>
      <div class="rang-med">${BADGES.slice().sort((a, b) => (bo.indexOf(b) >= 0) - (bo.indexOf(a) >= 0)).slice(0, 5).map(b => `<div class="pm${bo.indexOf(b) >= 0 ? ' ok' : ''}" data-a="page" data-v="badges"><span class="medaille">${ic(b.ic)}</span><span class="mn">${fx(b.n)}</span></div>`).join('')}</div></div>
    ${rr ? `<div class="bloc"><div class="k"><span class="label">LE SAVAIS-TU ?</span><button class="voir" data-a="banque" data-v="${rr.b.id}">${fx(rr.b.nom.toUpperCase())} ›</button></div>
      <div class="fiche"><div class="fh">${ic(iconeTheme(rr.t.titre))}<span>${fx(rr.t.titre.toUpperCase())}</span></div><div class="texte">${chiffres(fx(rr.r.t))}</div><div class="s">${ic('doc')}<span>${fx(rr.r.s)}</span></div></div></div>` : ''}
    ${f ? `<div class="bloc" data-a="onglet" data-v="flash"><div class="k"><span class="label">LE DERNIER FLASH</span><span class="voir">VOIR ›</span></div>
      <div class="titre">${f.date > (S.vuFlash || '') ? '<span class="tagn">NOUVEAU</span>' : ''}${fx(nomBanque(f.b))} : ${fx(f.titre)}</div><div class="petit src">${dLong(f.date)}</div></div>` : ''}
    ${defi ? (() => { const nd = DEFIS.filter(d => S.defis[d.id]).length; return `<div class="bloc" data-a="page" data-v="defis"><div class="k"><span class="label">MON ESCALIER</span><span class="voir">MARCHE ${nd + 1} SUR ${DEFIS.length} ›</span></div>
      <div class="titre">${fx(defi.t)}</div><div class="jauge"><i style="width:${Math.round(100 * nd / DEFIS.length)}%"></i></div></div>`; })() : ''}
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
  return `<button class="cmp-carte" data-a="page" data-v="comparer"><span class="rond">${ic('balance')}</span><span class="g"><span class="n">Comparer les banques</span><span class="petit">Une règle, toutes les banques côte à côte</span></span><span class="fl">›</span></button>
    <div class="liste">${D.banques.map(b => {
      const n = (b.themes || []).reduce((s, t) => s + t.regles.length, 0), mq = maitriseBanque(b.id);
      const neuf = D.flashes.some(f => f.b === b.id && f.date > (S.vuFlash || ''));
      return `<button class="ligne-l banque-l" data-a="banque" data-v="${b.id}">${badge(b)}<div class="g"><div class="n">${fx(b.nom)}${neuf ? '<span class="tagn">NOUVEAU</span>' : ''}</div>
        <div class="petit">${(b.themes || []).length} thème${(b.themes || []).length > 1 ? 's' : ''} · ${n} règle${n > 1 ? 's' : ''} · ${fx(b.sources[0] ? b.sources[0].d : '')}</div>
        ${mq.n ? `<div class="jauge-l"><div class="jauge"><i style="width:${mq.p}%"></i></div><span>${mq.p} %</span></div>` : ''}</div><span class="fl">›</span></button>`;
    }).join('')}</div>
    <div class="note">Les documents des prêteurs restent la seule référence. Chaque règle dit d’où elle vient.</div>`;
}
function resultats(q) {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean); const res = [];
  D.banques.forEach(b => (b.themes || []).forEach(t => t.regles.forEach(r => { const txt = sansAccent(b.nom + ' ' + t.titre + ' ' + r.t); if (mots.every(m => txt.includes(m))) res.push({ b, t, r }); })));
  if (!res.length) return `<div class="note">Rien trouvé pour « ${esc(q)} ». Essaie un autre mot : quotité, âge, loyers, pont…</div>`;
  return `<div class="liste" style="margin-top:20px">${res.slice(0, 40).map(x => `<div class="regle trouve"><div class="b">${ic(iconeTheme(x.t.titre))}<span>${fx(x.b.nom.toUpperCase())} · ${fx(x.t.titre.toUpperCase())}</span></div><div class="t">${chiffres(fx(x.r.t))}</div><div class="s">${ic('doc')}<span>${fx(x.r.s)}</span></div></div>`).join('')}</div>
    <div class="note">${res.length} règle${res.length > 1 ? 's' : ''} trouvée${res.length > 1 ? 's' : ''}.</div>`;
}
function ecranBanque(id) {
  const b = D.banques.find(x => x.id === id); if (!b) return ecranBanques();
  const ouverts = V.ouverts[id] || { 0: true };
  const nr = (b.themes || []).reduce((s, t) => s + t.regles.length, 0), mq = maitriseBanque(b.id);
  const aide = b.taux ? (b.taux.colonnes.length === 1 ? 'Un taux par formule.' : b.taux.colonnes.some(c => /%/.test(c)) ? 'Choisis la ligne de la formule, puis la colonne de la quotité.' : 'Choisis la ligne de la formule, puis la colonne du profil du client.') : '';
  return `<section class="page">
    ${tete(b.nom, true, b.nom.length > 14)}
    <div class="logo-fiche">${badge(b, 'grand')}</div>
    <div class="intro">${fx(b.resume)}</div>
    <div class="fiche-chiffres"><span>${(b.themes || []).length} thème${(b.themes || []).length > 1 ? 's' : ''}</span><span>${nr} règle${nr > 1 ? 's' : ''}</span>${mq.n ? `<span>${mq.n} questions</span>` : ''}</div>
    ${b.cles && b.cles.length ? `<div class="section"><div class="script">L’essentiel</div></div><div class="cles">${b.cles.map(c => `<div class="cle"><div class="v">${fx(c.v)}</div><div class="l">${fx(c.l.toUpperCase())}</div>${c.d ? `<div class="d">${fx(c.d)}</div>` : ''}</div>`).join('')}</div>` : ''}
    ${b.pourQui && b.pourQui.length ? `<div class="ideal"><div class="label">IDÉAL POUR</div><ul>${b.pourQui.map(x => `<li>${ic('check')}<span>${fx(x)}</span></li>`).join('')}</ul></div>` : ''}
    <div class="section"><div class="script">Les règles</div></div>
    <div class="themes">${(b.themes || []).map((t, i) => { const piege = /piege/.test(sansAccent(t.titre)), no = notion(t.titre); return `<div class="theme${ouverts[i] ? ' ouvert' : ''}${piege ? ' piege' : ''}">
      <button class="th" data-a="theme" data-v="${i}"><span class="rond">${ic(iconeTheme(t.titre))}</span><span class="nt">${fx(t.titre)}</span><span class="cpt">${t.regles.length}<span class="ch">›</span></span></button>
      ${ouverts[i] ? `<div class="corps">${no ? `<div class="notion">${ic('ampoule')}<span><b>C’est quoi ?</b> ${fx(no)}</span></div>` : ''}${t.regles.map(r => `<div class="regle${piege ? ' attention' : ''}">${piege ? `<div class="tag">${ic('alerte')}<span>ATTENTION</span></div>` : ''}<div class="t">${chiffres(fx(r.t))}</div><div class="s">${ic('doc')}<span>${fx(r.s)}</span></div></div>`).join('')}</div>` : ''}
    </div>`; }).join('')}</div>
    ${b.taux ? `<div class="carte taux"><div class="in"><div class="script">Les taux</div><div class="label" style="margin-top:8px">${fx(b.taux.titre.toUpperCase())}</div>
      <div class="aide">${ic('ampoule')}<span>${fx(aide)}</span></div>
      <table><thead><tr><th>EN %</th>${b.taux.colonnes.map(c => `<th>${fx(c.replace(/\s*%$/, ''))}</th>`).join('')}</tr></thead>
      <tbody>${b.taux.lignes.map(l => `<tr>${l.map((c, k) => `<td>${k === 0 ? fx(c) : (c ? fx(c) : '')}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="petit">${fx(b.taux.note)}</div></div></div>
      ${b.taux.reductions && b.taux.reductions.length ? `<div class="mini"><div class="label">RÉDUCTIONS <span class="moins">(le taux baisse)</span></div>${lignesTaux(b.taux.reductions, 'moins')}</div>` : ''}
      ${b.taux.majorations && b.taux.majorations.length ? `<div class="mini"><div class="label">MAJORATIONS <span class="plus">(le taux monte)</span></div>${lignesTaux(b.taux.majorations, 'plus')}</div>` : ''}` : ''}
    <div class="sources"><div class="label">SOURCES</div>${b.sources.map(s => `<p>${ic('doc')}<span>${fx(s.n)} · ${fx(s.d)}</span></p>`).join('')}</div>
    ${mq.n ? `<div class="maitrise-b"><div class="k"><span class="label">MA MAÎTRISE</span><span class="pc">${mq.m} sur ${mq.n} questions</span></div><div class="jauge"><i style="width:${mq.p}%"></i></div>
      <div class="boutons"><button class="btn plein" data-a="quiz-banque" data-v="${b.id}">M’ENTRAÎNER SUR ${fx(court(b))}</button></div></div>` : ''}
  </section>`;
}
/* Une réduction ou une majoration : le cas à gauche, l'effet sur le taux à droite (bleu = baisse, bordeaux = hausse) */
function lignesTaux(l, cl) {
  return l.map(x => { const m = String(x).match(/^(.*?)\s:\s(.*)$/);
    if (m && /^[−+-]?\d/.test(m[2].trim()) && m[2].length <= 40) return `<div class="lt"><span class="a">${fx(m[1])}</span><span class="b ${cl}">${fx(m[2])}</span></div>`;
    /* Une condition longue (Potential, Joker) : le nom en gras, le détail dessous, sur toute la largeur */
    return m ? `<div class="lt col"><span class="a"><b>${fx(m[1])}</b></span><span class="d">${chiffres(fx(m[2]))}</span></div>` : `<div class="lt"><span class="a">${fx(x)}</span></div>`; }).join('');
}
function ecranComparer() {
  const c = D.comparer, l = c.lignes[V.critere] || c.lignes[0];
  return `<section class="page">
    ${tete('Comparer', true)}
    <div class="intro">Une règle, toutes les banques côte à côte.</div>
    <div class="pills">${c.lignes.map((x, i) => `<button class="pill${i === V.critere ? ' actif' : ''}" data-a="critere" data-v="${i}">${fx(x.critere.toUpperCase())}</button>`).join('')}</div>
    ${DEFS_CMP[l.critere] ? `<div class="notion grande">${ic('ampoule')}<span><b>C’est quoi ?</b> ${fx(DEFS_CMP[l.critere])}</span></div>` : ''}
    <div class="cmp">${c.colonnes.map((n, i) => `<div class="r"><div class="n">${fx(n.toUpperCase())}</div><div class="v">${chiffres(fx(l.valeurs[i]))}</div></div>`).join('')}</div>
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
      <div class="points5" aria-hidden="true">${jq.ids.map((x, k) => `<i class="${k < jq.faits.length ? 'ok' : ''}"></i>`).join('')}</div>
      <div class="petit">${fait ? `${jq.bons} bonne${jq.bons > 1 ? 's' : ''} réponse${jq.bons > 1 ? 's' : ''}. À demain.` : 'Moins de 3 minutes.'}</div>
      <div class="boutons">${fait ? `<button class="btn" data-a="quiz-libre" data-v="">10 QUESTIONS EN PLUS</button>` : `<button class="btn plein" data-a="quiz-jour">${jq.faits.length ? 'CONTINUER' : 'COMMENCER'}</button>`}</div>
    </div></div>
    ${(() => { const p = progression(), tot = p.m + p.c + p.r + p.n || 1; return `<div class="section"><div class="script">Ma progression</div></div>
    <div class="petit centre">${st.total} questions · série de ${serieAJour()} jour${serieAJour() > 1 ? 's' : ''}</div>
    <div class="pile" aria-hidden="true">${[['m', p.m], ['c', p.c], ['r', p.r], ['n', p.n]].filter(x => x[1]).map(x => `<i class="${x[0]}" style="flex:${x[1] / tot}"></i>`).join('')}</div>
    <div class="legende"><span><i class="m"></i>Maîtrisées<b>${p.m}</b></span><span><i class="c"></i>En cours<b>${p.c}</b></span><span><i class="r"></i>À revoir<b>${p.r}</b></span><span><i class="n"></i>Nouvelles<b>${p.n}</b></span></div>`; })()}
    <div class="section"><div class="script">Par banque</div></div>
    <div class="petit centre">Touche une banque pour 10 questions sur elle.</div>
    <div class="liste">${banques.map(b => { const mq = maitriseBanque(b.id); return `<button class="ligne-l banque-l" data-a="quiz-libre" data-v="${b.id}">${badge(b)}<div class="g"><div class="n2">${fx(b.nom)}</div><div class="jauge-l"><div class="jauge"><i style="width:${mq.p}%"></i></div><span>${mq.m}/${mq.n}</span></div></div><span class="fl">›</span></button>`; }).join('')}</div>
    <div class="science"><div class="label">POURQUOI ÇA MARCHE</div><p>Se tester fait mieux retenir que relire : une semaine plus tard, les étudiants qui s’étaient testés se souvenaient de plus de choses que ceux qui avaient relu le même texte.</p><div class="s">Roediger et Karpicke, Psychological Science, 2006</div></div>
    <div class="note">${st.vues} questions vues sur ${st.total}.</div>
  </section>`;
}
function lancerQuiz(ids, jour) { V.quiz = { ids, i: 0, rep: null, bons: 0, jour }; V.page = null; V.onglet = 'quiz'; rendre(); scrollTo(0, 0); }
function ecranQuestion() {
  const Q = V.quiz, toutes = questions();
  if (Q.i >= Q.ids.length) {
    const pc = Q.bons / Q.ids.length, et = pc === 1 ? 3 : pc >= .6 ? 2 : 1;
    if (!Q.fete) { Q.fete = true; if (pc >= .8) setTimeout(() => confettis(pc === 1 ? 90 : 50), 120); }
    return `<section class="page">${tete(pc === 1 ? 'Sans faute' : pc >= .6 ? 'Bravo' : 'Bien joué')}
      <div class="carte resultat"><div class="in"><div class="etoiles">${[0, 1, 2].map(k => `<span class="${k < et ? 'ok' : ''}">${ic('etoile')}</span>`).join('')}</div>
      <div class="montant" style="margin-top:6px">${Q.bons}<span class="sur">/ ${Q.ids.length}</span></div>
      <div class="gain">${ic('diamant')}<b>+${Q.gain || 0}</b> éclats</div>
      <div class="petit">${pc === 1 ? 'Parfait. Ces questions reviendront plus tard, pour que ça reste.' : 'Les questions ratées reviennent demain. C’est comme ça qu’on retient.'}</div>
      <div class="boutons"><button class="btn plein" data-a="quiz-fin">TERMINER</button></div></div></div></section>`;
  }
  const q = toutes.find(x => x.id === Q.ids[Q.i]); if (!q) { Q.i++; return ecranQuestion(); }
  const rep = Q.rep;
  return `<section class="page">
    <div class="q-prog"><div class="label">QUESTION ${Q.i + 1} SUR ${Q.ids.length}</div><div class="barre"><i style="width:${Math.round(100 * Q.i / Q.ids.length)}%"></i></div></div>
    <div class="q-banque">${fx(nomBanque(q.b).toUpperCase())}</div>
    <div class="q-texte">${fx(q.q)}</div>
    <div class="choix">${q.c.map((c, k) => { let cl = ''; if (rep != null) { if (k === q.r) cl = 'juste'; else if (k === rep) cl = 'faux'; else cl = 'eteint'; }
      return `<button class="${cl}" data-a="repondre" data-v="${k}" ${rep != null ? 'disabled' : ''}><span class="lc">${cl === 'juste' ? ic('check') : 'ABCD'.charAt(k)}</span><span class="tx">${fx(c)}</span></button>`; }).join('')}</div>
    ${rep != null ? `<div class="verdict"><div class="script ${rep === q.r ? 'bleu' : 'rouge'}">${rep === q.r ? 'Juste' : 'Pas tout à fait'}</div>${rep === q.r ? `<div class="gain-q">+10 éclats${Q.combo >= 2 ? ` · ${Q.combo} d’affilée` : ''}</div>` : ''}<div class="explic"><div class="label">${ic('ampoule')}<span>À RETENIR</span></div><div class="e">${chiffres(fx(q.e))}</div><div class="s">${ic('doc')}<span>${fx(q.s)}</span></div></div></div>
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
      <button class="ligne-l" data-a="page" data-v="recevoir"><span class="rond">${ic('personne')}</span><div class="g"><div class="n">Recevoir un client</div><div class="petit">7 étapes, de la porte à la date suivante</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="defis"><span class="rond">${ic('escalier')}</span><div class="g"><div class="n">Mes défis</div><div class="petit">Défi du jour ${defiDuJour().fait ? 'réussi' : 'à relever'} · ${nd} marche${nd > 1 ? 's' : ''} sur ${DEFIS.length}${S.mesDefis.length ? ' · ' + S.mesDefis.length + ' à moi' : ''}</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="rituel"><span class="rond">${ic('etoile')}</span><div class="g"><div class="n">Mon rituel That Girl</div><div class="petit">${nr} sur ${nt} aujourd’hui</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="apres"><span class="rond">${ic('trophee')}</span><div class="g"><div class="n">Après le rendez-vous</div><div class="petit">${S.victoires.length} victoire${S.victoires.length > 1 ? 's' : ''} dans mon carnet</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="angoisse"><span class="rond">${ic('coeur')}</span><div class="g"><div class="n">Quand l’angoisse prend trop de place</div><div class="petit">Ce qui aide vraiment, et où trouver de l’aide</div></div><span class="fl">›</span></button>
      <button class="ligne-l" data-a="page" data-v="sources"><span class="rond">${ic('livre')}</span><div class="g"><div class="n">Mes sources</div><div class="petit">Les études derrière chaque conseil</div></div><span class="fl">›</span></button>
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
  const dj = defiDuJour(), nj = nbDefisJour(), nd = DEFIS.filter(d => S.defis[d.id]).length, cur = DEFIS.findIndex(d => !S.defis[d.id]);
  return `<section class="page">${tete('Mes défis', true)}
    <div class="intro">Petit à petit, ce qui fait peur devient facile.</div>
    <div class="carte"><div class="in"><div class="script">Le défi du jour</div><div class="label">${dLong(aujourdHui()).toUpperCase()}</div>
      <div class="dj-t">${fx(dj.d.t)}</div><div class="petit">${fx(dj.d.d)}</div>
      <div class="boutons">${dj.fait ? `<span class="ok-j">${ic('check')}RÉUSSI AUJOURD’HUI</span>` : `<button class="btn plein" data-a="defi-jour-fait">C’EST FAIT</button><button class="btn gris" data-a="defi-jour-autre">UN AUTRE</button>`}</div>
      <div class="petit">${nj ? `${nj} défi${nj > 1 ? 's' : ''} du jour réussi${nj > 1 ? 's' : ''} depuis le début.` : 'Un nouveau défi chaque matin.'}</div></div></div>
    <div class="section"><div class="script">Mon escalier</div></div>
    <div class="petit centre" style="margin:4px 34px 0">${nd} marche${nd > 1 ? 's' : ''} sur ${DEFIS.length}. Refais chaque marche jusqu’à ce qu’elle devienne facile, puis monte.</div>
    <div class="jauge large"><i style="width:${Math.round(100 * nd / DEFIS.length)}%"></i></div>
    <div class="escalier">${DEFIS.map((d, k) => { const ok = S.defis[d.id]; return `<button class="marche${ok ? ' fait' : ''}${k === cur ? ' actuelle' : ''}" data-a="defi" data-v="${d.id}"><span class="num">${ok ? ic('check') : k + 1}</span><span class="g"><span class="t">${fx(d.t)}${k === cur ? '<span class="tagn">EN COURS</span>' : ''}</span><span class="petit">${ok ? 'Réussi le ' + dLong(ok) : fx(dd(d))}</span></span></button>`; }).join('')}</div>
    <div class="section"><div class="script">Mes défis à moi</div></div>
    <div class="liste mes-defis">${S.mesDefis.length ? S.mesDefis.map(m => `<div class="coche-l${m.fait ? ' fait' : ''}"><button class="coche${m.fait ? ' ok' : ''}" data-a="mon-defi-coche" data-v="${m.id}" aria-label="Réussi"></button><span class="g"><span class="t">${fx(m.t)}</span><span class="petit">${m.fait ? 'Réussi le ' + dLong(m.fait) : 'Ajouté le ' + dLong(m.cree)}</span></span><button class="retirer" data-a="mon-defi-retirer" data-v="${m.id}" aria-label="Retirer">×</button></div>`).join('') : `<div class="note" style="margin:4px 0 0">Écris les défis qui comptent pour toi : tu les coches quand c’est fait.</div>`}</div>
    <div class="boutons" style="margin-top:16px"><button class="btn" data-a="mon-defi">+ AJOUTER UN DÉFI</button></div>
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

/* ==========================================================================================
   Version 2.0 (24/12/2026) : plus visible et plus ludique, simulateur de crédit, frais de notaire.
   ========================================================================================== */
Object.assign(IC, {
  calcul: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 11.5h1M11.5 11.5h1M14.5 11.5h1M8.5 14.5h1M11.5 14.5h1M14.5 14.5h1M8.5 17.5h1M11.5 17.5h1M14.5 17.5h1"/>',
  eclair: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  flamme: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5.2 3.6-8.4.4 1.8 1.4 3 2.4 3.6.2-2.6 1.4-5 3.4-6.6-.2 3 1.2 4.8 2.2 6.6.8 1.4.4 2.4.4 4.8C18 18.6 15.6 21 12 21z"/>',
  couronne: '<path d="M4 18.5h16M4.5 15.5 3.5 7l5 4L12 5l3.5 6 5-4-1 8.5z"/>',
  sceau: '<path d="M9 3.5h6v4.2a3 3 0 0 1-1 2.2l-.6.6h-2.8l-.6-.6a3 3 0 0 1-1-2.2z"/><path d="M5 14.5h14v3H5zM4 20.5h16M10.6 10.5v4M13.4 10.5v4"/>',
  cloche: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  cadenas: '<rect x="5.5" y="10.5" width="13" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  accueil: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  cible: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  diamant: '<path d="M6.5 4h11l3 5-8.5 11L3.5 9z"/><path d="M3.5 9h17M9.5 4 8 9l4 11 4-11-1.5-5"/>',
  courbe: '<path d="M3.5 19.5h17M4 16l4.5-5 3.5 3 7.5-8"/>'
});

/* ---------- Nombres à la belge : 1 234 €, 3,5 % ---------- */
function nf(v, d) { d = d || 0; const s = Math.abs(v).toFixed(d).split('.'); return (v < 0 ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + s[1] : ''); }
const eur = (v, d) => nf(v, d) + ' €';
const pcf = (v, d) => nf(v, d == null ? 1 : d).replace(/,0+$/, '') + ' %';
const num = x => { const v = parseFloat(String(x == null ? '' : x).replace(/[\s  ]/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
const arr = x => Math.round(x * 100) / 100;

/* ---------- Le jeu : éclats, niveaux, badges, missions du jour ---------- */
const NIVEAUX = [
  { min: 0, n: 'Stagiaire', d: 'Tu poses les bases, une règle après l’autre.' },
  { min: 150, n: 'Assistante', d: 'Les règles des banques commencent à rentrer.' },
  { min: 400, n: 'Analyste', d: 'Tu lis un dossier d’un coup d’œil.' },
  { min: 800, n: 'Conseillère', d: 'Tu expliques simplement et tu rassures.' },
  { min: 1400, n: 'Courtière', d: 'Tu sais quelle banque choisir, et pourquoi.' },
  { min: 2200, n: 'Courtière confirmée', d: 'Tes clients te font confiance.' },
  { min: 3200, n: 'Haute Courtière', d: 'Calme, précise, élégante.' },
  { min: 4500, n: 'That girl du crédit', d: 'Tu es devenue celle que tu voulais être.' }
];
function gagner(cle, pts) { if (!S.gains) S.gains = {}; if (S.gains[cle]) return false; S.gains[cle] = aujourdHui(); S.bonus = (S.bonus || 0) + pts; garder(); return true; }
function aGagne(debut) { return Object.keys(S.gains || {}).some(k => k.indexOf(debut) === 0); }
/* Les éclats se recalculent à partir de ce que tu as déjà fait : rien n'est perdu, rien n'est compté deux fois */
function eclats() {
  let x = S.bonus || 0;
  Object.values(S.q || {}).forEach(e => { x += 10 * (e.bons || 0); });
  x += 25 * nbDefisJour() + 50 * Object.keys(S.defis || {}).length + 20 * (S.mesDefis || []).filter(m => m.fait).length + 15 * (S.victoires || []).length;
  Object.values(S.rituel || {}).forEach(r => { x += 5 * Object.values(r).filter(Boolean).length; });
  return x;
}
function niveau(x) {
  let i = 0; NIVEAUX.forEach((n, k) => { if (x >= n.min) i = k; });
  const s = NIVEAUX[i + 1];
  return { i, num: i + 1, n: NIVEAUX[i].n, d: NIVEAUX[i].d, x, suivant: s, p: s ? (x - NIVEAUX[i].min) / (s.min - NIVEAUX[i].min) : 1, reste: s ? s.min - x : 0 };
}
const BADGES = [
  { id: 'premier', n: 'Premier pas', d: 'Une première bonne réponse', ic: 'etoile', ok: () => Object.values(S.q).some(e => e.bons > 0) },
  { id: 'parfait', n: 'Sans faute', d: '5 sur 5 aux questions du jour', ic: 'trophee', ok: () => aGagne('parfait-') },
  { id: 'serie3', n: 'En rythme', d: '3 jours de quiz d’affilée', ic: 'flamme', ok: () => (S.serieMax || 0) >= 3 },
  { id: 'serie7', n: 'Une semaine', d: '7 jours de quiz d’affilée', ic: 'flamme', ok: () => (S.serieMax || 0) >= 7 },
  { id: 'audace', n: 'Audace', d: '5 défis du jour relevés', ic: 'coeur', ok: () => nbDefisJour() >= 5 },
  { id: 'escalier', n: 'Mi-chemin', d: '4 marches de ton escalier', ic: 'escalier', ok: () => Object.keys(S.defis).length >= 4 },
  { id: 'simu', n: 'Simulatrice', d: 'Ta première simulation de crédit', ic: 'calcul', ok: () => aGagne('sim-') },
  { id: 'notaire', n: 'Notaire en poche', d: 'Tes premiers frais de notaire', ic: 'sceau', ok: () => aGagne('not-') },
  { id: 'carnet', n: 'Carnet d’or', d: '3 victoires notées', ic: 'livre', ok: () => S.victoires.length >= 3 },
  { id: 'experte', n: 'Experte', d: 'Une banque maîtrisée à 80 %', ic: 'bouclier', ok: () => D.banques.some(b => { const m = maitriseBanque(b.id); return m.n >= 5 && m.p >= 80; }) },
  { id: 'missions', n: 'Journée parfaite', d: 'Tes 3 missions du jour', ic: 'cible', ok: () => aGagne('missions-') },
  { id: 'thatgirl', n: 'That girl', d: 'Le niveau Haute Courtière', ic: 'couronne', ok: () => eclats() >= 3200 }
];
function badgesObtenus() { return BADGES.filter(b => { try { return b.ok(); } catch (e) { return false; } }); }
function missions() {
  const j = aujourdHui(), jq = questionsDuJour(), dj = defiDuJour(), g = S.gains || {};
  return [
    { t: 'Mes 5 questions', ic: 'etoile', ok: jq.ids.length > 0 && jq.faits.length >= jq.ids.length, a: 'quiz-jour', v: '' },
    { t: 'Mon défi du jour', ic: 'coeur', ok: dj.fait, a: 'page', v: 'defis' },
    { t: 'Une simulation ou une fiche', ic: 'calcul', ok: !!(g['sim-' + j] || g['not-' + j] || g['fiche-' + j]), a: 'sim-go', v: 'credit' }
  ];
}
function confettis(n) {
  if (PHOTO || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const c = document.createElement('div'); c.className = 'confettis';
  const col = ['#5A1A28', '#C9A979', '#E8C9CF', '#F1E4D0', '#B07C87', '#EAD9C4'];
  for (let i = 0; i < (n || 40); i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100) + '%'; s.style.background = col[i % col.length];
    s.style.animationDelay = (Math.random() * .3) + 's'; s.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
    s.style.setProperty('--x', ((Math.random() - .5) * 160) + 'px'); s.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
    if (i % 3 === 0) s.className = 'r';
    c.appendChild(s);
  }
  document.body.appendChild(c); setTimeout(() => c.remove(), 3000);
}
function feter(sur, titre, texte, icone) {
  confettis(80);
  feuille(`<div class="fete"><div class="medaille grande ok">${ic(icone)}</div><div class="label">${fx(sur.toUpperCase())}</div><div class="script">${fx(titre)}</div><div class="petit">${fx(texte)}</div><div class="boutons"><button class="btn plein" data-a="fermer">MERCI</button></div></div>`);
}
function recompenses() {
  if (P.has('demo') && !P.has('fete')) return;
  if (missions().every(m => m.ok) && gagner('missions-' + aujourdHui(), 20)) message('Journée parfaite : +20 éclats');
  const nv = niveau(eclats()), bo = badgesObtenus().map(b => b.id);
  if (S.niveauVu == null || !S.badgesVus) { S.niveauVu = nv.i; S.badgesVus = bo; garder(); return; }
  const neufs = bo.filter(id => S.badgesVus.indexOf(id) < 0);
  if (nv.i > S.niveauVu) { S.niveauVu = nv.i; S.badgesVus = bo; garder(); feter('Niveau ' + nv.num, nv.n, nv.d, 'couronne'); return; }
  if (neufs.length) { S.badgesVus = bo; garder(); const b = BADGES.find(x => x.id === neufs[0]); feter('Nouveau badge', b.n, b.d, b.ic); }
}
function anneau(p, r) {
  r = r || 27; const C = 2 * Math.PI * r, l = Math.max(0.02, Math.min(1, p)) * C, t = r * 2 + 10;
  return `<svg viewBox="0 0 ${t} ${t}" class="anneau-svg"><circle cx="${t / 2}" cy="${t / 2}" r="${r}" fill="none" stroke="#EEE8E6" stroke-width="1.5"/><circle cx="${t / 2}" cy="${t / 2}" r="${r}" fill="none" stroke="#B8996A" stroke-width="2" stroke-linecap="round" stroke-dasharray="${l.toFixed(1)} ${(C - l).toFixed(1)}" transform="rotate(-90 ${t / 2} ${t / 2})"/></svg>`;
}
function medaille(b, ok) { return `<div class="med${ok ? ' ok' : ''}"><div class="medaille">${ic(b.ic)}</div><div class="mn">${fx(b.n)}</div><div class="md">${fx(b.d)}</div></div>`; }
function ecranBadges() {
  const nv = niveau(eclats()), bo = badgesObtenus().map(b => b.id);
  return `<section class="page">
    ${tete('Mes trophées', true)}
    <div class="intro">Chaque bonne réponse, chaque défi et chaque simulation te rapportent des éclats.</div>
    <div class="hero mini-hero"><div class="hero-h"><div class="anneau">${anneau(nv.p)}<span class="nn">${nv.num}</span></div>
      <div class="hg"><div class="sur">NIVEAU ${nv.num}</div><div class="nom">${fx(nv.n)}</div><div class="xp"><b>${nf(nv.x)}</b> éclats${nv.suivant ? ` · encore ${nf(nv.reste)} pour ${fx(nv.suivant.n)}` : ''}</div></div></div></div>
    <div class="section"><div class="script">Mes badges</div></div>
    <div class="petit centre">${bo.length} sur ${BADGES.length}</div>
    <div class="medailles">${BADGES.map(b => medaille(b, bo.indexOf(b.id) >= 0)).join('')}</div>
    <div class="section"><div class="script">Mon chemin</div></div>
    <div class="chemin">${NIVEAUX.map((n, k) => `<div class="niv${k < nv.i ? ' fait' : k === nv.i ? ' actuel' : ''}"><span class="nb">${k < nv.i ? ic('check') : k + 1}</span><div class="g"><div class="t">${fx(n.n)}</div><div class="petit">${k === nv.i ? fx(n.d) : nf(n.min) + ' éclats'}</div></div></div>`).join('')}</div>
    <div class="science"><div class="label">COMMENT GAGNER DES ÉCLATS</div><p>Bonne réponse : 10. Questions du jour finies : 20 de plus, 30 si c’est un sans-faute. Défi du jour : 25. Marche de l’escalier : 50. Ton défi à toi : 20. Victoire notée : 15. Geste du rituel : 5. Première simulation ou fiche du jour : 5 à 10. Tes 3 missions du jour : 20 de plus.</p></div>
  </section>`;
}

/* ---------- Frais de notaire : même calcul que les calculateurs de notaire.be ----------
   Vérifié le 24/12/2026 sur 19 exemples (achat et crédit, 3 régions, terrains, petits prix) : identique au centime.
   Barème officiel des honoraires (A.R. du 16/12/1950, indexé au 01/01/2026) : [jusqu'à, taux par tranche] */
const NOT = {
  J: { fixe: 285, t: [[7500, .025], [17500, .025], [30000, .0175], [45495, .0171], [64090, .0114], [250095, .0057], [Infinity, .002]] },
  Jbis: { fixe: 257, t: [[7500, .025], [17500, .025], [30000, .02], [45495, .015], [64090, .005], [250095, .00485], [Infinity, .003]] },
  G: { fixe: 285, t: [[7500, .0075], [17500, .0065], [30000, .005], [45495, .004], [64095, .004], [250095, .00228], [Infinity, .00046]] },
  Gbis: { fixe: 0, t: [[7500, .01368], [17500, .01094], [30000, .0073], [45495, .00547], [64090, .00365], [250095, .00182], [Infinity, .00036]] }
};
function bareme(nom, m) {
  const b = NOT[nom]; let h = b.fixe, de = 0;
  if (b.fixe) { if (nom === 'G' && m <= 10000) h -= 200; else if (m <= 20000) h -= 86; }
  b.t.forEach(([a, t]) => { if (m > de) h += (Math.min(m, a) - de) * t; de = a; });
  return Math.max(8.55, arr(h));
}
function anFlandre(o) { return o.an || (aujourdHui() >= '2027-01-01' ? '2027' : '2026'); }
function droitsAchat(o) {
  const p = o.prix, unique = o.unique === 'oui';
  if (o.regime === 'tva') return arr(p * .21);
  if (o.region === 'WL') return arr(p * (unique ? .03 : .125));
  if (o.region === 'BXL') { let base = p; if (unique && o.abatt === 'oui' && p <= 600000) base = Math.max(0, p - (o.bien === 'terrain' ? 100000 : 200000)); return arr(base * .125); }
  if (unique && o.bien !== 'terrain') {
    if (anFlandre(o) === '2027') return arr(p * .03);
    let v = p * .02; if (p <= (o.kern === 'oui' ? 240000 : 220000)) v = Math.max(0, v - 1867); return arr(v);
  }
  return arr(p * .12);
}
function somme(l) { return arr(l.reduce((s, x) => s + x.v, 0)); }
function fraisAchat(o) {
  const dr = droitsAchat(o), h = bareme(o.unique === 'oui' ? 'Jbis' : 'J', o.prix);
  const L = [{ k: o.regime === 'tva' ? 'tvaachat' : 'droits', v: dr, etat: 1 }, { k: 'annexes', v: 100, etat: 1 }, { k: 'honoraires', v: h }, { k: 'admin', v: 855 }, { k: 'debours', v: 309 },
    { k: 'transcription', v: 285, etat: 1 }, { k: 'ecriture', v: 100, etat: 1 }, { k: 'tva', v: arr((h + 855 + 309 + 100) * .21), etat: 1 }];
  return { lignes: L, total: somme(L), impot: dr };
}
function fraisCredit(c, unique, premier) {
  const I = c * 1.1, h = bareme(unique ? 'Gbis' : 'G', c), ad = premier ? 855 : 627, de = premier ? 309 : 55;
  const L = [{ k: 'droitcredit', v: arr(I * .01), etat: 1 }, { k: 'annexes', v: 100, etat: 1 }, { k: 'hypotheque', v: arr(I * .003), etat: 1 }, { k: 'retribution', v: I <= 300000 ? 270 : 1160, etat: 1 },
    { k: 'honoraires', v: h }, { k: 'admin', v: ad }, { k: 'debours', v: de }, { k: 'ecriture', v: 100, etat: 1 }, { k: 'tva', v: arr((h + ad + de + 100) * .21), etat: 1 }];
  return { lignes: L, total: somme(L) };
}
const LIGNES = {
  droits: ['Droits d’enregistrement', 'L’impôt régional sur l’achat. Wallonie : 3 % pour l’habitation propre et unique, 12,5 % sinon. Bruxelles : 12,5 %, avec un abattement de 200 000 € (100 000 € pour un terrain) si le prix ne dépasse pas 600 000 €. Flandre : 2 % pour l’habitation unique, moins 1 867 € jusqu’à 220 000 € (240 000 € dans une commune principale) ; 3 % pour un compromis signé dès le 1er janvier 2027 ; 12 % sinon et pour un terrain seul.'],
  tvaachat: ['TVA sur l’achat', 'Un bien neuf vendu avec TVA : 21 % du prix, à la place des droits d’enregistrement.'],
  annexes: ['Droit pour les annexes', 'Un montant fixe de 100 € que notaire.be compte pour les annexes de l’acte.'],
  honoraires: ['Honoraires du notaire', 'Sa rémunération, fixée par la loi : la même chez tous les notaires. Elle baisse par tranches, avec un barème réduit pour l’habitation propre et unique.'],
  admin: ['Frais administratifs', 'Le forfait légal pour les recherches et les formalités : 855 € hors TVA, ou 627 € pour un 2e acte lié, comme le crédit signé avec l’achat.'],
  debours: ['Débours', 'Ce que le notaire paie à des tiers pour le dossier : 309 €, ou 55 € pour un 2e acte.'],
  transcription: ['Transcription hypothécaire', 'Ce que l’administration perçoit pour inscrire l’achat dans ses registres : 285 €.'],
  ecriture: ['Droit d’écriture', 'Une taxe fixe de 100 € par acte notarié.'],
  tva: ['TVA', '21 % sur les honoraires et les frais du notaire.'],
  droitcredit: ['Droit d’enregistrement', '1 % du montant inscrit : le crédit plus 10 % d’accessoires (les intérêts et frais que l’hypothèque garantit aussi).'],
  hypotheque: ['Droit d’hypothèque', '0,3 % du même montant inscrit.'],
  retribution: ['Rétribution', 'Pour inscrire l’hypothèque : 270 € jusqu’à 300 000 € inscrits, 1 160 € au-delà.']
};

/* ---------- Crédit : mensualité, tableau d'amortissement, TAEG estimé ---------- */
function tauxMensuel(t) { return Math.pow(1 + t / 100, 1 / 12) - 1; }   /* taux mensuel équivalent (actuariel), comme chez Record */
function mensualite(C, t, n) { const r = tauxMensuel(t); return r ? C * r / (1 - Math.pow(1 + r, -n)) : C / n; }
function capitalPour(M, t, n) { const r = tauxMensuel(t); return M <= 0 ? 0 : r ? M * (1 - Math.pow(1 + r, -n)) / r : M * n; }
function amortir(C, t, n, mode) {
  const r = tauxMensuel(t), M = mensualite(C, t, n), ans = [], flux = []; let s = C, tot = 0;
  for (let k = 1; k <= n; k++) {
    const i = s * r, cap = mode === 'capital' ? C / n : M - i, m = cap + i; s -= cap; tot += i; flux.push(m);
    const a = Math.ceil(k / 12) - 1; ans[a] = ans[a] || { an: a + 1, cap: 0, int: 0, mens: 0, solde: 0 }; ans[a].cap += cap; ans[a].int += i; ans[a].mens += m; ans[a].solde = Math.max(0, s);
  }
  return { premiere: flux[0] || 0, derniere: flux[flux.length - 1] || 0, interets: tot, ans, flux };
}
function taeg(net, flux) {
  if (net <= 0 || !flux.length) return null;
  const va = x => flux.reduce((s, m, k) => s + m / Math.pow(1 + x, k + 1), 0);
  let a = 0, b = .05; if (va(a) < net) return null;
  for (let k = 0; k < 80; k++) { const m = (a + b) / 2; if (va(m) > net) a = m; else b = m; }
  return (Math.pow(1 + (a + b) / 2, 12) - 1) * 100;
}
const SIM0 = { prix: '300000', region: 'WL', bien: 'maison', unique: 'oui', regime: 'droits', abatt: 'oui', kern: 'non', an: '', travaux: '0', apport: '30000', auto: 'oui', credit: '250000',
  taux: '3,5', tauxmode: 'auto', formule: 'bas', primo: 'oui', duree: '25', mode: 'annuite', revenus: '', charges: '0', emprunteurs: '2', enfants: '0', age: '', valeur: '', dossier: '', expertise: '', dsti: '50' };
const NOT0 = { acte: 'les2', prix: '300000', region: 'WL', bien: 'maison', unique: 'oui', regime: 'droits', abatt: 'oui', kern: 'non', an: '', credit: '250000', premier: 'oui' };
function projet(s) { return { prix: num(s.prix), region: s.region, bien: s.bien, unique: s.unique, regime: s.regime, abatt: s.abatt, kern: s.kern, an: s.an }; }
function calculSim() {
  const s = S.sim, o = projet(s), prix = o.prix, trav = num(s.travaux), apport = num(s.apport);
  const ans = Math.max(1, Math.min(40, Math.round(num(s.duree)) || 25)), n = ans * 12, unique = s.unique === 'oui', premier = !(prix > 0);
  const achat = prix > 0 ? fraisAchat(o) : { lignes: [], total: 0, impot: 0 };
  let C;
  if (s.auto === 'oui') {
    const base = prix + achat.total + trav - apport; C = Math.max(0, base);
    for (let k = 0; k < 8 && C > 0; k++) C = Math.max(0, base + fraisCredit(C, unique, premier).total);
    C = Math.ceil(C / 100) * 100;            /* arrondi à la centaine supérieure */
  } else C = num(s.credit);
  const credit = C > 0 ? fraisCredit(C, unique, premier) : { lignes: [], total: 0 };
  const budget = prix + achat.total + trav + credit.total;
  const revenus = num(s.revenus), charges = num(s.charges), couple = s.emprunteurs === '2', enfants = Math.max(0, Math.round(num(s.enfants))), age = num(s.age);
  const valeur = num(s.valeur) || (prix + trav);
  const base = { s, C, n, ans, revenus, charges, couple, enfants, age, valeur, primo: s.primo !== 'non',
    quotite: valeur > 0 ? 100 * C / valeur : null, ageTerme: age > 0 ? age + ans : null };
  /* Le taux : d'office le plus bas des grilles, parmi les banques où le dossier passe (chacune jugée à son propre taux) */
  const auto = s.tauxmode !== 'moi';
  let vb = [], best = null;
  if (D.simulateur && C > 0) {
    vb = banquesTaux(base, s.formule || 'bas', auto ? null : num(s.taux));
    const avec = vb.filter(v => v.tb), ok = avec.filter(v => v.st === 'ok'), cond = avec.filter(v => v.st === 'cond');
    (ok.length ? ok : cond.length ? cond : avec).forEach(v => { if (!best || v.tb.t < best.tb.t - 1e-9) best = v; });
  }
  const t = auto && best ? best.tb.t : num(s.taux);
  if (auto) vb = vb.map(v => v.tb ? v : (x => ({ ...v, x, ...critBanque(v.b, x) }))(etatAuTaux(base, t)));   /* sans taux dans sa grille : jugée au taux retenu */
  const am = C > 0 ? amortir(C, t, n, s.mode) : null;
  const M = am ? am.premiere : 0;
  const frais = num(s.dossier) + num(s.expertise) + credit.total;
  return { ...base, o, prix, trav, apport, t, achat, credit, budget, apportReel: budget - C, am, M, vb, best, auto,
    dsti: revenus > 0 ? 100 * (M + charges) / revenus : null, rav: revenus > 0 ? revenus - M - charges : null,
    taeg: am ? taeg(C - frais, am.flux) : null, frais };
}
/* Conditions d'une grille (données chiffrées). Une exigence qu'on ne peut pas encore vérifier (revenus vides) compte comme remplie ;
   une majoration ne s'applique que si on la constate. */
function condOk(si, x) {
  if (!si) return true;
  const seuil = (a, b) => x.couple ? b : a;
  if (si.primo != null && x.primo !== si.primo) return false;
  if (si.rev_seul != null && x.revenus > 0 && x.revenus < seuil(si.rev_seul, si.rev_couple)) return false;
  if (si.dsti_max != null && x.dsti != null && x.dsti > si.dsti_max + 1e-9) return false;
  if (si.q_max != null && x.quotite != null && x.quotite > si.q_max + 1e-9) return false;
  if (si.duree_max != null && x.ans > si.duree_max) return false;
  if (si.rav_min_seul != null && x.rav != null && x.rav < seuil(si.rav_min_seul, si.rav_min_couple)) return false;
  if (si.dsti_sup != null && !(x.dsti != null && x.dsti > si.dsti_sup + 1e-9)) return false;
  if (si.duree_sup != null && !(x.ans > si.duree_sup)) return false;
  if (si.age_min != null && !(x.ageTerme != null && x.ageTerme >= si.age_min)) return false;
  if (si.rav_sous_seul != null && !(x.rav != null && x.rav < seuil(si.rav_sous_seul, si.rav_sous_couple))) return false;
  return true;
}
function premiere(C, t, n, mode) { return mode === 'capital' ? C / n + C * tauxMensuel(t) : mensualite(C, t, n); }
function etatAuTaux(base, t) {
  const M = base.C > 0 ? premiere(base.C, t, base.n, base.s.mode) : 0;
  return { ...base, t, M, dsti: base.revenus > 0 ? 100 * (M + base.charges) / base.revenus : null, rav: base.revenus > 0 ? base.revenus - M - base.charges : null };
}
/* Le meilleur taux d'une banque pour ce dossier : grille selon la quotité (ou le profil), la durée et la formule, plus les majorations */
function tauxBanque(b, base, pref) {
  const T = b.tarif; if (!T || !base.C) return null;
  let best = null;
  T.f.forEach(f => {
    if (pref !== 'bas' && f.type !== pref) return;
    if ((f.dmax && base.ans > f.dmax) || (f.dmin && base.ans < f.dmin)) return;
    const calc = x => {
      if (f.si && !condOk(f.si, x)) return null;
      const notes = []; let idx, plus = 0;
      if (T.profils) { const p = T.profils.find(p => condOk(p.si, x)); if (!p) return null; idx = p.col; notes.push('Profil ' + p.n); }
      else idx = T.q.findIndex(q => x.quotite == null || x.quotite <= q + 1e-9);
      const qg = T.profils ? T.qmax_grille : T.q[T.q.length - 1];
      if (x.quotite != null && x.quotite > qg + 1e-9) {
        const a = T.au_dela; if (!a || x.quotite > a.qmax + 1e-9 || !condOk(a.si, x)) return null;
        plus += a.v; notes.push(a.n); if (!T.profils) idx = T.q.length - 1;
      }
      const v = f.t[idx]; if (v == null || v === '') return null;
      (T.maj || []).forEach(m => { if (condOk(m.si, x)) { plus += m.v; notes.push(m.n); } });
      return { t: Math.round((Number(v) + plus) * 1000) / 1000, grille: Number(v), notes };
    };
    const t0 = Number(f.t.find(v => v != null && v !== '')); if (!t0) return;
    let res = calc(etatAuTaux(base, t0));
    for (let k = 0; k < 4 && res; k++) { const r2 = calc(etatAuTaux(base, res.t)); if (!r2 || Math.abs(r2.t - res.t) < 1e-9) { res = r2; break; } res = r2; }
    if (res && (!best || res.t < best.t - 1e-9)) best = { ...res, f: f.n, type: f.type, cond: f.cond || '' };
  });
  return best ? { ...best, src: T.src, note: T.note || '' } : null;
}
function banquesTaux(base, pref, tauxFixe) {
  const L = (D.simulateur && D.simulateur.banques) || [];
  return L.map(b => {
    const tb = tauxBanque(b, base, pref);
    const x = etatAuTaux(base, tauxFixe != null ? tauxFixe : (tb ? tb.t : num(base.s.taux)));
    return { b, tb, x, ...critBanque(b, x) };
  });
}
/* Chez qui ça passe : les repères chiffrés des banques (données chiffrées), jamais une décision */
function critBanque(b, r) {
  {
    const c = [];
    const st3 = (v, max, etendu) => v <= max + 1e-9 ? 'ok' : (etendu && v <= etendu + 1e-9 ? 'cond' : 'non');
    if (b.primo && b.primo.requis) c.push({ n: 'Premier achat', v: r.primo ? 'oui' : 'non', st: r.primo ? 'ok' : 'non', txt: b.primo.txt });
    if (r.quotite != null) c.push({ n: 'Quotité', v: pcf(r.quotite), st: b.quotite.min && r.quotite < b.quotite.min - 1e-9 ? 'non' : st3(r.quotite, b.quotite.max, b.quotite.etendu), txt: b.quotite.txt });
    if (r.dsti != null) {
      let max = b.dsti.max;
      if (b.dsti.seuil_revenus && r.revenus > b.dsti.seuil_revenus) max = b.dsti.haut;
      if (b.dsti.quotite_haute && r.quotite > b.dsti.quotite_haute) max = b.dsti.bas;
      c.push({ n: 'DSTI', v: pcf(r.dsti), st: st3(r.dsti, max, b.dsti.etendu), txt: b.dsti.txt });
    }
    if (r.rav != null) {
      const v = b.rav; let min;
      if (v.quotite_haute && r.quotite > v.quotite_haute) min = r.couple ? v.couple_haut : v.seul_haut;
      else if (v.avec_enfant && !r.couple && r.enfants > 0) min = v.avec_enfant + v.enfant * Math.max(0, r.enfants - (v.enfant_compris_seul || 0));
      else min = (r.couple ? v.couple : v.seul) + (v.enfant || 0) * r.enfants;
      c.push({ n: 'Reste à vivre', v: eur(r.rav), st: r.rav >= min ? 'ok' : 'non', txt: v.txt + ' Ici : ' + nf(min) + ' € minimum.' });
    }
    c.push({ n: 'Durée', v: r.ans + ' ans', st: st3(r.ans, b.duree.max, b.duree.etendu), txt: b.duree.txt });
    if (r.ageTerme != null) c.push({ n: 'Âge au terme', v: r.ageTerme + ' ans', st: st3(r.ageTerme, b.age.max, b.age.etendu), txt: b.age.txt });
    const st = c.some(x => x.st === 'non') ? 'non' : c.some(x => x.st === 'cond') ? 'cond' : 'ok';
    return { c, st };
  }
}

/* ---------- Écrans du simulateur ---------- */
function champ(o, k, label, suf, aide, ph) {
  return `<label class="chp"><span class="cl">${fx(label)}</span><span class="cv"><input data-o="${o}" data-k="${k}" inputmode="decimal" enterkeyhint="done" value="${esc(S[o][k])}" placeholder="${esc(ph || '')}" autocomplete="off"><em>${suf}</em></span>${aide ? `<span class="ca">${fx(aide)}</span>` : ''}</label>`;
}
function choix(o, k, label, opts, actuel) {
  const a = actuel != null ? actuel : S[o][k];
  return `<div class="chp"><span class="cl">${fx(label)}</span><div class="opts">${opts.map(([v, l]) => `<button class="opt${String(a) === String(v) ? ' actif' : ''}" data-a="sim-set" data-o="${o}" data-k="${k}" data-v="${v}">${fx(l)}</button>`).join('')}</div></div>`;
}
function champsProjet(o) {
  const s = S[o], p = num(s.prix);
  return choix(o, 'region', 'Région', [['WL', 'Wallonie'], ['BXL', 'Bruxelles'], ['VL', 'Flandre']]) +
    champ(o, 'prix', 'Prix du bien', '€') +
    choix(o, 'bien', 'Le bien', [['maison', 'Maison ou appartement'], ['terrain', 'Terrain à bâtir']]) +
    choix(o, 'unique', 'Habitation propre et unique ?', [['oui', 'Oui'], ['non', 'Non']]) +
    (s.bien === 'terrain' ? '' : choix(o, 'regime', 'À l’achat', [['droits', 'Droits d’enregistrement'], ['tva', 'TVA (neuf)']])) +
    (s.region === 'BXL' && s.unique === 'oui' && s.regime !== 'tva' && p <= 600000 ? choix(o, 'abatt', `Abattement de ${s.bien === 'terrain' ? '100 000' : '200 000'} € ?`, [['oui', 'Oui'], ['non', 'Non']]) : '') +
    (s.region === 'VL' && s.unique === 'oui' && s.bien !== 'terrain' && s.regime !== 'tva' ? choix(o, 'an', 'Compromis signé', [['2026', 'En 2026 : 2 %'], ['2027', 'Dès 2027 : 3 %']], anFlandre(s)) +
      (anFlandre(s) === '2026' ? choix(o, 'kern', 'Commune principale ?', [['oui', 'Oui'], ['non', 'Non']]) : '') : '');
}
function blocSim(cle, no, titre, sous, corps) {
  const ouv = V.simOuvert[cle];
  return `<div class="etape-sim${ouv ? ' ouvert' : ''}"><button class="es-h" data-a="sim-bloc" data-v="${cle}"><span class="no">${no}</span><span class="g"><span class="tt">${fx(titre)}</span><span class="petit">${fx(sous)}</span></span><span class="ch">›</span></button>${ouv ? `<div class="es-c">${corps}</div>` : ''}</div>`;
}
function ecranSimuler() {
  const m = V.sim === 'notaire' ? 'notaire' : 'credit';
  return `<section class="page sim">
    ${tete('Simuler')}
    <div class="intro">${m === 'credit' ? 'Un crédit complet, et chez qui il passe.' : 'Les frais d’acte, calculés comme sur notaire.be.'}</div>
    <div class="seg"><button class="${m === 'credit' ? 'actif' : ''}" data-a="sim-onglet" data-v="credit">${ic('calcul')}<span>LE CRÉDIT</span></button><button class="${m === 'notaire' ? 'actif' : ''}" data-a="sim-onglet" data-v="notaire">${ic('sceau')}<span>FRAIS DE NOTAIRE</span></button></div>
    ${m === 'notaire' ? ecranNotaire() : ecranCredit()}
    <div class="sim-barre" id="sim-barre">${barreSim()}</div>
  </section>`;
}
function ecranCredit() {
  const s = S.sim;
  return blocSim('projet', 1, 'Le projet', 'Le bien, la région, les travaux, l’apport', champsProjet('sim') + champ('sim', 'travaux', 'Travaux', '€') + champ('sim', 'apport', 'Apport du client', '€')) +
    blocSim('credit', 2, 'Le crédit', 'Montant, taux, durée', choix('sim', 'auto', 'Montant du crédit', [['oui', 'Calculé pour moi'], ['non', 'Je le fixe']]) +
      (s.auto === 'non' ? champ('sim', 'credit', 'Montant', '€') : '') +
      blocTaux() +
      choix('sim', 'formule', 'Formule', [['bas', 'La moins chère'], ['fixe', 'Fixe'], ['variable', 'Variable']]) +
      `<div class="chp"><span class="cl">Durée</span><div class="opts">${[10, 15, 20, 25, 30].map(a => `<button class="opt${num(s.duree) === a ? ' actif' : ''}" data-a="sim-set" data-o="sim" data-k="duree" data-v="${a}">${a} ans</button>`).join('')}</div></div>` +
      champ('sim', 'duree', 'Ou une autre durée', 'ans') +
      choix('sim', 'mode', 'Remboursement', [['annuite', 'Mensualités fixes'], ['capital', 'Capital fixe']])) +
    blocSim('menage', 3, 'Le ménage', 'Pour la quotité, le DSTI et le reste à vivre', champ('sim', 'revenus', 'Revenus nets comptés', '€/mois', 'Les revenus que la banque retient.') + champ('sim', 'charges', 'Autres crédits', '€/mois') +
      choix('sim', 'emprunteurs', 'Emprunteurs', [['1', 'Seul'], ['2', 'À deux']]) + choix('sim', 'primo', 'Premier achat ?', [['oui', 'Oui'], ['non', 'Non']]) +
      champ('sim', 'enfants', 'Enfants à charge', '') + champ('sim', 'age', 'Âge du plus âgé', 'ans') +
      champ('sim', 'valeur', 'Valeur retenue du bien', '€', 'Vide : prix + travaux. Mets la valeur d’expertise si tu l’as.')) +
    blocSim('banque', 4, 'Les frais de la banque', 'Pour un TAEG plus juste', champ('sim', 'dossier', 'Frais de dossier', '€') + champ('sim', 'expertise', 'Expertise', '€')) +
    `<div id="sim-res">${resultatsSim()}</div>`;
}
/* Le taux : une case toujours visible. D'office le plus bas des grilles chez une banque où le dossier passe, avec cette banque dessous ;
   Maëva tape un autre taux quand elle veut (la case passe alors en « ton taux ») et revient au plus bas d'un geste. */
function fmtTaux(t) { return (Math.round(t * 100) / 100).toFixed(2).replace('.', ','); }
function infoTaux(r) {
  const bt = r.best;
  if (r.auto) {
    if (!bt) return `<span class="ti-t">${r.C ? 'Pas de grille pour ce dossier : tape ton taux.' : 'Le taux le plus bas s’affiche dès qu’il y a un prix.'}</span>`;
    return `${badge(bt.b)}<span class="ti-t"><b>${fx(bt.b.nom)}</b> · <span class="nw">${fx(bt.tb.f)}</span><span class="ti-s">${bt.st === 'non' ? 'Le plus bas des grilles, mais aucune banque dans les repères' : 'Le plus bas où ça passe. Touche le taux pour mettre le tien.'}</span></span>`;
  }
  return `<span class="ti-t">Ton taux.${bt ? ` Le plus bas où ça passe : <b>${fx(bt.b.nom)}</b> à <span class="nw">${pcf(bt.tb.t, 2)}</span>.` : ''}</span><button class="lien" data-a="taux-auto">REPRENDRE LE PLUS BAS</button>`;
}
function blocTaux() {
  const r = calculSim(), val = r.auto && r.best ? fmtTaux(r.best.tb.t) : S.sim.taux;
  return `<div class="chp taux-chp"><span class="cl">Taux annuel</span><span class="cv"><input id="taux-in" data-o="sim" data-k="taux" inputmode="decimal" enterkeyhint="done" value="${esc(val)}" autocomplete="off"><em>%</em></span>
    <div class="taux-info${r.auto ? ' auto' : ''}" id="taux-info">${infoTaux(r)}</div></div>`;
}
function majTaux() {
  const r = calculSim(), z = $('#taux-info'), inp = $('#taux-in');
  if (z) { z.innerHTML = infoTaux(r); z.classList.toggle('auto', r.auto); }
  if (inp && document.activeElement !== inp && r.auto && r.best) inp.value = fmtTaux(r.best.tb.t);
}
function barreSim() {
  if (V.sim === 'notaire') { const r = calculNotaire(); return r.total ? `<span class="bl">FRAIS D’ACTE</span><b>${eur(r.total)}</b>` : ''; }
  const r = calculSim(); if (!r.C) return '';
  return `<span class="bl">MENSUALITÉ</span><b>${eur(r.M)}</b><span class="pt tx">${r.auto && r.best ? fx(court(r.best.b)) + ' ' : ''}${pcf(r.t, 2)}</span>${r.quotite != null ? `<span class="pt">Q ${pcf(r.quotite, 0)}</span>` : ''}${r.dsti != null ? `<span class="pt">DSTI ${pcf(r.dsti, 0)}</span>` : ''}`;
}
function tuile(l, v, d, cl) { return `<div class="tl-r${cl ? ' ' + cl : ''}"><div class="v">${v}</div><div class="l">${fx(l)}</div>${d ? `<div class="d">${fx(d)}</div>` : ''}</div>`; }
function donut(parts) {
  const tot = parts.reduce((s, p) => s + p.v, 0) || 1, r = 38, C = 2 * Math.PI * r; let off = 0;
  return `<svg class="donut" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#F3EEEC" stroke-width="10"/>${parts.map(p => { const l = C * p.v / tot; const s = `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${p.c}" stroke-width="10" stroke-dasharray="${l.toFixed(2)} ${(C - l).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 50 50)"/>`; off += l; return s; }).join('')}</svg>`;
}
function courbe(ans, C) {
  const W = 330, H = 136, n = ans.length, x = a => 8 + (W - 16) * a / n, y = v => 10 + (H - 34) * (1 - v / C);
  const pts = [[0, C]].concat(ans.map(a => [a.an, a.solde])), d = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(' ');
  const mi = Math.round(n / 2), sm = ans[mi - 1] ? ans[mi - 1].solde : 0;
  return `<svg class="courbe" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A1A28" stop-opacity=".10"/><stop offset="1" stop-color="#4E0710" stop-opacity="0"/></linearGradient></defs>
    <line x1="8" x2="${W - 8}" y1="${y(0)}" y2="${y(0)}" stroke="#E6DDDA"/><path d="${d} L ${x(n)} ${y(0)} L ${x(0)} ${y(0)} Z" fill="url(#gc)"/><path d="${d}" fill="none" stroke="#5A1A28" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="${x(mi)}" cy="${y(sm)}" r="3.5" fill="#B8996A"/><text x="${x(mi) + 7}" y="${y(sm) - 7}" class="tv">${nf(sm / 1000)} k€</text>
    <text x="8" y="${H - 8}">Aujourd’hui · ${nf(C / 1000)} k€</text><text x="${x(mi)}" y="${H - 8}" text-anchor="middle">${mi} ans</text><text x="${W - 8}" y="${H - 8}" text-anchor="end">${n} ans</text></svg>`;
}
function resultatsSim() {
  const r = calculSim();
  if (!r.C) return `<div class="vide">${ic('calcul')}<div>Entre un prix ou un montant de crédit : le résultat s’affiche ici.</div></div>`;
  const am = r.am, couleurs = { prix: '#5A1A28', impot: '#B07C87', notaire: '#CDB58F', credit: '#E8D6D0', trav: '#BBAA9E' };
  const notAchat = r.achat.total - r.achat.impot;
  const parts = [{ k: 'prix', l: 'Prix du bien', v: r.prix }, { k: 'impot', l: r.o.regime === 'tva' ? 'TVA sur l’achat' : 'Droits d’enregistrement', v: r.achat.impot }, { k: 'notaire', l: 'Notaire de l’achat', v: notAchat }, { k: 'credit', l: 'Acte de crédit', v: r.credit.total }, { k: 'trav', l: 'Travaux', v: r.trav }].filter(p => p.v > 0);
  const vb = r.vb || [], nok = vb.filter(x => x.st === 'ok').length, bt = r.best;
  const ligneTaux = r.auto ? (bt ? `<div class="hr-b">${badge(bt.b)}<span>${bt.st === 'non' ? 'Aucune banque dans les repères : le plus bas des grilles, ' : 'Le plus bas où ça passe : '}<b>${fx(bt.b.nom)}</b> · <span class="nw">${fx(bt.tb.f)}</span></span></div>` : `<div class="hr-b"><span>Pas de grille pour ce dossier : ton taux de ${pcf(num(r.s.taux), 2)}</span></div>`)
    : `<div class="hr-b"><span>Ton taux${bt ? `. Le plus bas où ça passe : <b>${fx(bt.b.nom)}</b> à <span class="nw">${pcf(bt.tb.t, 2)}</span>` : ''}</span></div>`;
  const cap = r.revenus > 0 ? capitalPour(r.revenus * num(r.s.dsti) / 100 - r.charges, r.t, r.n) : 0;
  const durees = [15, 20, 25, 30]; if (durees.indexOf(r.ans) < 0) { durees.push(r.ans); durees.sort((a, b) => a - b); }
  return `<div class="hero-res">
      <div class="label">LA MENSUALITÉ${r.s.mode === 'capital' ? ' DE DÉPART' : ''}</div><div class="gros">${eur(r.M)}</div>
      <div class="sous">pendant ${r.ans} ans · ${r.n} mensualités${r.s.mode === 'capital' ? ` · la dernière : ${eur(am.derniere)}` : ''}</div>
      <div class="hr-l"><span>Crédit de <b>${eur(r.C)}</b></span><span>au taux de <b>${pcf(r.t, 2)}</b></span></div>${ligneTaux}
    </div>
    <div class="tuiles-r">
      ${tuile('Intérêts sur toute la durée', eur(am.interets))}
      ${tuile('Total remboursé', eur(r.C + am.interets))}
      ${r.quotite != null ? tuile('Quotité', pcf(r.quotite), 'Crédit ÷ ' + eur(r.valeur), 'acc') : ''}
      ${r.dsti != null ? tuile('DSTI', pcf(r.dsti), 'Crédits ÷ revenus', 'acc') : tuile('DSTI', '—', 'Ajoute les revenus au point 3')}
      ${r.rav != null ? tuile('Reste pour vivre', eur(r.rav), 'Par mois, après les crédits') : ''}
      ${r.ageTerme != null ? tuile('Âge au terme', r.ageTerme + ' ans') : ''}
      ${r.taeg != null ? tuile('TAEG estimé', pcf(r.taeg, 2), 'Avec l’acte de crédit' + (num(r.s.dossier) || num(r.s.expertise) ? ', le dossier et l’expertise' : '') + ', sans assurances') : ''}
    </div>
    <div class="section"><div class="script">Le budget</div></div>
    <div class="petit centre">${r.s.auto === 'oui' ? 'Le crédit couvre tout, moins l’apport' + (r.apport ? ' de ' + eur(r.apport) : '') + '.' : `Apport nécessaire : <b>${eur(Math.max(0, r.apportReel))}</b>`}</div>
    <div class="barre-budget">${parts.map(p => `<i style="flex:${p.v};background:${couleurs[p.k]}"></i>`).join('')}</div>
    <div class="lignes-b">${parts.map(p => `<div class="lb"><i style="background:${couleurs[p.k]}"></i><span>${fx(p.l)}</span><b>${eur(p.v)}</b></div>`).join('')}
      <div class="lb total"><span>Budget total</span><b>${eur(r.budget)}</b></div>${r.apport && r.s.auto === 'oui' ? `<div class="lb"><span>Apport</span><b>− ${eur(r.apport)}</b></div>` : ''}</div>
    <div class="notion grande">${ic('ampoule')}<span><b>Le coût du crédit</b> : sur ${eur(r.C + am.interets)} remboursés, <b class="ch">${eur(am.interets)}</b> sont des intérêts, soit ${pcf(100 * am.interets / (r.C + am.interets), 0)}.</span></div>
    ${vb.length ? `<div class="section"><div class="script">Chez qui ça passe ?</div></div>
      <div class="petit centre">${nok ? `${nok} banque${nok > 1 ? 's' : ''} sur ${vb.length} dans les repères` : 'Aucune banque dans les repères pour l’instant'}${bt && bt.st !== 'non' ? ` · le plus bas : ${fx(bt.b.nom)} à ${pcf(bt.tb.t, 2)}` : ''}${r.revenus ? '' : ' · ajoute les revenus pour le DSTI'}</div>
      <div class="bqs">${vb.map((x, i) => { const tb = x.tb, top = bt === x && bt.st !== 'non';
        return `<div class="bq ${x.st}${top ? ' top' : ''}"><button class="bq-h" data-a="bq" data-v="${i}">${badge(x.b)}<span class="n">${fx(x.b.nom)}${top ? '<span class="mieux">LE PLUS BAS</span>' : ''}</span><span class="vd ${x.st}">${x.st === 'ok' ? 'ÇA PASSE' : x.st === 'cond' ? 'SOUS CONDITIONS' : 'ÇA COINCE'}</span></button>
        <div class="taux-b">${tb ? `<b>${pcf(tb.t, 2)}</b><span>${fx(tb.f)}</span>` : `<span>${r.s.formule && r.s.formule !== 'bas' && x.b.tarif && !x.b.tarif.f.some(f => f.type === r.s.formule) ? 'Pas de taux ' + r.s.formule + ' dans sa grille' : 'Pas de taux dans sa grille pour ce dossier'}</span>`}</div>
        <div class="pts">${x.c.map(c => `<span class="pt ${c.st}">${fx(c.n)} ${fx(c.v)}</span>`).join('')}</div>
        ${V.bq[i] ? `<div class="bq-d">${tb ? `<div class="lt col"><span class="a"><b>Taux : ${pcf(tb.t, 2)}, ${fx(tb.f)}</b></span><span class="d">Grille : ${pcf(tb.grille, 2)}${tb.notes.length ? ' ; ' + tb.notes.map(fx).join(' ; ') : ''}.${tb.cond ? ' ' + fx(tb.cond) : ''}${tb.note ? ' ' + fx(tb.note) : ''} Source : ${fx(tb.src)}.</span></div>` : ''}${x.c.map(c => `<div class="lt col"><span class="a"><b>${fx(c.n)} : ${fx(c.v)}</b></span><span class="d">Repère : ${chiffres(fx(c.txt))}</span></div>`).join('')}</div>` : ''}</div>`; }).join('')}</div>
      <div class="note">Des repères tirés du comparatif du bureau, pas une décision : la fiche de chaque banque fait foi. Les taux viennent des grilles du bureau, avec les réductions habituelles (compte, assurances) : à confirmer à l’introduction. ${fx(D.simulateur.source)}.</div>` : ''}
    ${r.revenus > 0 ? `<div class="section"><div class="script">Jusqu’où il peut aller</div></div>
      <div class="pills centre">${['40', '45', '50', '60'].map(v => `<button class="pill${r.s.dsti === v ? ' actif' : ''}" data-a="sim-set" data-o="sim" data-k="dsti" data-v="${v}">DSTI ${v} %</button>`).join('')}</div>
      <div class="cap"><div class="v">${eur(Math.max(0, Math.floor(cap / 1000) * 1000))}</div><div class="petit">au maximum, sur ${r.ans} ans à ${pcf(r.t, 2)}, pour une mensualité de ${eur(Math.max(0, r.revenus * num(r.s.dsti) / 100 - r.charges))}</div></div>` : ''}
    <div class="section"><div class="script">Et si…</div></div>
    <div class="petit centre">La même somme sur d’autres durées</div>
    <div class="etsi">${durees.map(a => { const x = amortir(r.C, r.t, a * 12, r.s.mode); return `<button class="es${a === r.ans ? ' actif' : ''}" data-a="sim-set" data-o="sim" data-k="duree" data-v="${a}"><span class="a">${a} ans</span><span class="m">${eur(x.premiere)}</span><span class="i">${eur(x.interets)} d’intérêts</span></button>`; }).join('')}</div>
    <div class="etsi t">${[-.5, 0, .5].map(d => { const t = Math.max(0, r.t + d), x = amortir(r.C, t, r.n, r.s.mode); return `<div class="es${d === 0 ? ' actif' : ''}"><span class="a">${pcf(t, 2)}</span><span class="m">${eur(x.premiere)}</span><span class="i">${d === 0 ? (r.auto && r.best ? 'le plus bas' : 'ton taux') : (d > 0 ? '+' : '−') + nf(Math.abs(x.premiere - r.M)) + ' €/mois'}</span></div>`; }).join('')}</div>
    <div class="section"><div class="script">Le capital restant dû</div></div>
    <div class="graphe">${courbe(am.ans, r.C)}</div>
    <div class="cap-int">${donut([{ v: r.C, c: '#5A1A28' }, { v: am.interets, c: '#CDB58F' }])}<div class="g"><div class="lb"><i style="background:#5A1A28"></i><span>Capital</span><b>${eur(r.C)}</b></div><div class="lb"><i style="background:#CDB58F"></i><span>Intérêts</span><b>${eur(am.interets)}</b></div></div></div>
    <div class="boutons" style="margin-top:22px"><button class="btn" data-a="sim-tableau">${V.tableau ? 'MASQUER' : 'VOIR'} LE TABLEAU D’AMORTISSEMENT</button></div>
    ${V.tableau ? `<div class="tab-am"><table><thead><tr><th>AN</th><th>CAPITAL</th><th>INTÉRÊTS</th><th>RESTE DÛ</th></tr></thead><tbody>${am.ans.map(a => `<tr><td>${a.an}</td><td>${nf(a.cap)}</td><td>${nf(a.int)}</td><td>${nf(a.solde)}</td></tr>`).join('')}</tbody></table><div class="petit">En euros, année par année. Taux mensuel équivalent : ${pcf(tauxMensuel(r.t) * 100, 4)}.</div></div>` : ''}
    <div class="note">Frais de notaire calculés comme sur notaire.be. Simulation indicative : l’offre de la banque fait foi.</div>`;
}
/* ---------- Écran des frais de notaire ---------- */
function calculNotaire() {
  const s = S.not, o = projet(s), c = num(s.credit), L = [];
  let achat = null, credit = null;
  if (s.acte !== 'credit' && o.prix > 0) achat = fraisAchat(o);
  if (s.acte !== 'achat' && c > 0) credit = fraisCredit(c, s.unique === 'oui', s.acte === 'credit' ? s.premier === 'oui' : false);
  [achat, credit].forEach(x => { if (x) L.push.apply(L, x.lignes); });
  const total = somme(L), etat = arr(L.filter(x => x.etat).reduce((t, x) => t + x.v, 0));
  return { achat, credit, total, etat, notaire: arr(total - etat) };
}
function lignesNot(titre, x, tot) {
  return `<div class="not-bloc"><div class="k"><span class="label">${titre}</span><b>${eur(x.total, 2)}</b></div>${x.lignes.map((l, i) => {
    const id = titre.charAt(0) + i, ouv = V.expl === id;
    return `<button class="nl${ouv ? ' ouvert' : ''}" data-a="expl" data-v="${id}"><span class="h"><span class="n">${fx(LIGNES[l.k][0])}</span><b>${eur(l.v, 2)}</b></span><span class="bar"><i class="${l.etat ? 'e' : 'n'}" style="width:${Math.max(1, 100 * l.v / tot).toFixed(1)}%"></i></span>${ouv ? `<span class="ex">${chiffres(fx(LIGNES[l.k][1]))}</span>` : ''}</button>`;
  }).join('')}</div>`;
}
function ecranNotaire() {
  const s = S.not;
  return `<div class="carte-sim">${choix('not', 'acte', 'Quel acte ?', [['achat', 'L’achat'], ['credit', 'Le crédit'], ['les2', 'Les deux']])}
      ${s.acte !== 'credit' ? champsProjet('not') : ''}
      ${s.acte !== 'achat' ? champ('not', 'credit', 'Montant du crédit', '€') : ''}
      ${s.acte === 'credit' ? choix('not', 'unique', 'Il finance l’achat de l’habitation unique ?', [['oui', 'Oui'], ['non', 'Non']]) + choix('not', 'premier', 'L’acte de crédit est le premier acte ?', [['oui', 'Oui'], ['non', 'Non, l’achat d’abord']]) : ''}
    </div><div id="not-res">${resultatsNotaire()}</div>`;
}
function resultatsNotaire() {
  const r = calculNotaire();
  if (!r.total) return `<div class="vide">${ic('sceau')}<div>Entre un prix ou un montant : les frais s’affichent ici.</div></div>`;
  const s = S.not;
  return `<div class="hero-res or">
      <div class="label">FRAIS D’ACTE ESTIMÉS</div><div class="gros">${eur(r.total, 2)}</div>
      <div class="sous">${s.acte === 'les2' ? 'achat et crédit' : s.acte === 'achat' ? 'pour l’achat' : 'pour le crédit'}${r.achat && num(s.prix) ? ' · ' + pcf(100 * r.achat.total / num(s.prix)) + ' du prix' : ''}</div>
    </div>
    <div class="cap-int">${donut([{ v: r.etat, c: '#B07C87' }, { v: r.notaire, c: '#CDB58F' }])}<div class="g">
      <div class="lb"><i style="background:#B07C87"></i><span>Impôts et taxes</span><b>${eur(r.etat)}</b></div>
      <div class="lb"><i style="background:#CDB58F"></i><span>Notaire : honoraires et frais</span><b>${eur(r.notaire)}</b></div>
      <div class="petit">Le notaire garde ${pcf(100 * r.notaire / r.total, 0)} ; le reste va surtout à l’État.</div></div></div>
    <div class="petit centre" style="margin-top:18px">Touche une ligne pour savoir ce que c’est.</div>
    ${r.achat ? lignesNot('ACHAT', r.achat, r.total) : ''}
    ${r.credit ? lignesNot('CRÉDIT', r.credit, r.total) : ''}
    ${s.region === 'BXL' && s.acte !== 'credit' ? `<div class="notion grande">${ic('ampoule')}<span><b>Bruxelles</b> : l’abattement augmente de 25 000 € par classe énergétique gagnée, si l’acheteur s’engage à améliorer le PEB d’au moins 2 classes. À voir avec le notaire.</span></div>` : ''}
    <div class="science"><div class="label">D’OÙ VIENNENT CES CHIFFRES</div><p>Même calcul que les calculateurs de notaire.be, vérifié sur 19 exemples le 24/12/2026, avec le barème officiel des honoraires indexé au 1er janvier 2026. Comme notaire.be, sans réduction régionale sur l’acte de crédit. Une estimation : seul le notaire donne le montant exact.</p><div class="s">notaire.be · Tarif des honoraires des notaires · vlaanderen.be pour le taux flamand de 2027</div></div>`;
}

/* ---------- Rendu ---------- */
function onglets() {
  const n = nouveauxFlashs();
  const t = [['accueil', 'ACCUEIL', 'accueil'], ['banques', 'BANQUES', 'bureau'], ['simuler', 'SIMULER', 'calcul'], ['quiz', 'QUIZ', 'etoile'], ['confiance', 'CONFIANCE', 'coeur'], ['flash', 'FLASH', 'eclair']];
  $('#onglets').innerHTML = t.map(([k, l]) => `<button class="tab${V.onglet === k ? ' actif' : ''}" data-a="onglet" data-v="${k}"><span class="tl">${l}${k === 'flash' && n ? '<i class="neuf"></i>' : ''}</span></button>`).join('');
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
  else if (V.page === 'badges') h = ecranBadges();
  else if (V.onglet === 'simuler') h = ecranSimuler();
  else if (V.onglet === 'banques') h = ecranBanques();
  else if (V.onglet === 'quiz') h = ecranQuiz();
  else if (V.onglet === 'confiance') h = ecranConfiance();
  else if (V.onglet === 'flash') h = ecranFlash();
  else h = ecranAccueil();
  $('#app').innerHTML = h;
  insecables($('#app'));
  onglets();
  const pa = document.querySelector('.pills .pill.actif'); if (pa && pa.scrollIntoView) pa.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (V.onglet === 'flash' && !V.page && D.flashes.length) { const m = D.flashes.map(f => f.date).sort().pop(); if (m > (S.vuFlash || '')) { S.vuFlash = m; garder(); } }
  document.body.classList.toggle('avec-barre', V.onglet === 'simuler' && !V.page);
  V.sig = { sim: signature('sim'), not: signature('not') };
  majPastille();
  recompenses();
}
/* Typographie française sur tout l'écran : jamais un « : », « % » ou « € » seul en début de ligne */
function insecables(racine) {
  if (!racine) return;
  const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const t = n.nodeValue; if (/ [:;?!%€»]/.test(t)) n.nodeValue = t.replace(/ ([:;?!%€»])/g, ' $1'); }
}
function majSim(o) {
  const z = o === 'sim' ? $('#sim-res') : $('#not-res');
  if (z) { z.innerHTML = o === 'sim' ? resultatsSim() : resultatsNotaire(); insecables(z); }
  const b = $('#sim-barre'); if (b) b.innerHTML = barreSim();
  if (o === 'sim') majTaux();
  if (gagner((o === 'sim' ? 'sim-' : 'not-') + aujourdHui(), 10)) message('+10 éclats');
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
    case 'page': V.page = v; V.onglet = v === 'comparer' ? 'banques' : v === 'badges' ? 'accueil' : 'confiance'; rendre(); scrollTo(0, 0); break;
    case 'retour': if (V.page === 'avant' || V.page === 'banque' || V.page === 'comparer') { V.resp = null; } V.page = null; rendre(); scrollTo(0, 0); break;
    case 'banque': V.page = 'banque'; V.banque = v; V.onglet = 'banques'; if (gagner('fiche-' + aujourdHui(), 5)) message('+5 éclats'); rendre(); scrollTo(0, 0); break;
    case 'sim-go': V.onglet = 'simuler'; V.page = null; V.quiz = null; V.sim = v || 'credit'; rendre(); scrollTo(0, 0); break;
    case 'sim-onglet': V.sim = v; rendre(); break;
    case 'sim-set': { const o = el.dataset.o, k = el.dataset.k; S[o][k] = v; garder(); const y = scrollY; rendre(); scrollTo(0, y); if (gagner((o === 'sim' ? 'sim-' : 'not-') + aujourdHui(), 10)) message('+10 éclats'); break; }
    case 'sim-bloc': V.simOuvert[v] = !V.simOuvert[v]; { const y = scrollY; rendre(); scrollTo(0, y); } break;
    case 'taux-auto': S.sim.tauxmode = 'auto'; garder(); { const y = scrollY; rendre(); scrollTo(0, y); } break;
    case 'bq': V.bq[v] = !V.bq[v]; majSim('sim'); break;
    case 'expl': V.expl = V.expl === v ? null : v; majSim('not'); break;
    case 'sim-tableau': V.tableau = !V.tableau; majSim('sim'); break;
    case 'theme': { const o = V.ouverts[V.banque] || { 0: true }; o[v] = !o[v]; V.ouverts[V.banque] = o; rendre(); break; }
    case 'critere': V.critere = Number(v); rendre(); break;
    case 'rech-eff': V.rech = ''; rendre(); break;
    case 'quiz-jour': { const jq = questionsDuJour(); lancerQuiz(jq.ids.filter(id => !jq.faits.includes(id)), true); break; }
    case 'quiz-libre': case 'quiz-banque': { const r = graine('libre' + Date.now()); const t = questions().filter(q => !v || q.b === v);
      const tri = melanger(t, r).sort((x, y) => ((S.q[x.id] || { box: -1 }).box) - ((S.q[y.id] || { box: -1 }).box)); lancerQuiz(tri.slice(0, 10).map(q => q.id), false); break; }
    case 'repondre': { const Q = V.quiz; const q = questions().find(x => x.id === Q.ids[Q.i]); Q.rep = Number(v); const juste = Q.rep === q.r; if (juste) Q.bons++; noter(q.id, juste);
      Q.combo = juste ? (Q.combo || 0) + 1 : 0; Q.gain = (Q.gain || 0) + (juste ? 10 : 0);
      if (Q.jour) { const jq = questionsDuJour(); if (!jq.faits.includes(q.id)) { jq.faits.push(q.id); if (juste) jq.bons++; }
        if (jq.faits.length >= jq.ids.length) { finirJour(); const j = aujourdHui(); if (gagner('quiz-' + j, 20)) Q.gain += 20; if (jq.bons === jq.ids.length && gagner('parfait-' + j, 30)) Q.gain += 30; } }
      garder(); rendre(); if (juste) { confettis(Q.combo >= 3 ? 50 : 22); message(Q.combo >= 3 ? Q.combo + ' d’affilée · +10 éclats' : '+10 éclats'); } break; }
    case 'suivante': V.quiz.i++; V.quiz.rep = null; rendre(); scrollTo(0, 0); break;
    case 'quiz-fin': case 'quiz-quitter': V.quiz = null; rendre(); scrollTo(0, 0); break;
    case 'avant': V.page = 'avant'; V.onglet = 'confiance'; V.resp = { etape: 0 }; rendre(); scrollTo(0, 0); break;
    case 'souffle-go': demarrerSouffle(); break;
    case 'avant-suite': clearInterval(minuteur); { const n = (V.resp ? V.resp.etape : 0) + 1; if (n > 2) { V.page = null; V.resp = null; message('Tu es prête. Vas-y.'); } else V.resp = { etape: n }; } rendre(); scrollTo(0, 0); break;
    case 'defi': if (S.defis[v]) delete S.defis[v]; else { S.defis[v] = aujourdHui(); message('Une marche de plus.'); } garder(); rendre(); break;
    case 'defi-jour-fait': { const j = aujourdHui(), e = S.defisJour[j] || (S.defisJour[j] = {}); e.i = defiDuJour().i; e.fait = true; garder(); message('Bravo. Un pas de plus.'); rendre(); break; }
    case 'defi-jour-autre': { const j = aujourdHui(), e = S.defisJour[j] || (S.defisJour[j] = {}); e.saut = (e.saut || 0) + 1; garder(); rendre(); break; }
    case 'mon-defi': feuille(`<div class="script">Mon défi</div><div class="champ"><div class="label">MON PROCHAIN DÉFI</div><textarea id="mdef" maxlength="160" placeholder="Par exemple : appeler moi-même un notaire"></textarea></div>
      <div class="boutons"><button class="btn plein" data-a="mon-defi-ok">AJOUTER</button><button class="btn gris" data-a="fermer">ANNULER</button></div>`); setTimeout(() => { const t = $('#mdef'); if (t) t.focus(); }, 50); break;
    case 'mon-defi-ok': { const t = ($('#mdef').value || '').trim(); if (t) { S.mesDefis.push({ id: 'm' + Date.now().toString(36), t, cree: aujourdHui(), fait: '' }); garder(); message('Défi ajouté.'); } fermerFeuille(); rendre(); break; }
    case 'mon-defi-coche': { const m = S.mesDefis.find(x => x.id === v); if (m) { m.fait = m.fait ? '' : aujourdHui(); if (m.fait) message('Défi relevé. Bravo.'); garder(); rendre(); } break; }
    case 'mon-defi-retirer': { const m = S.mesDefis.find(x => x.id === v); if (m && confirm('Retirer ce défi ?')) { S.mesDefis = S.mesDefis.filter(x => x.id !== v); garder(); rendre(); } break; }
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
  const k = e.target.dataset && e.target.dataset.k;
  if (k && e.target.dataset.o) { if (k === 'taux' && e.target.dataset.o === 'sim') S.sim.tauxmode = 'moi'; S[e.target.dataset.o][k] = e.target.value; garder(); majSim(e.target.dataset.o); return; }
  if (e.target.id === 'rech') { V.rech = e.target.value; const r = $('#resultats'); if (r) r.innerHTML = V.rech ? resultats(V.rech) : listeBanques(); const x = $('.rech .eff'); if (x) x.hidden = !V.rech; }
});
/* En quittant un champ du simulateur, l'écran se redessine (les questions qui dépendent du prix apparaissent) */
function signature(o) { const s = S[o]; return [s.region, s.unique, s.bien, s.regime, num(s.prix) <= 600000].join('|'); }
document.addEventListener('change', e => {
  const o = e.target.dataset && e.target.dataset.o;
  if (e.target.id === 'taux-in' && !String(e.target.value).trim()) { S.sim.tauxmode = 'auto'; garder(); const y = scrollY; rendre(); scrollTo(0, y); return; }   /* case vidée : retour au plus bas */
  if (o && e.target.dataset.k && signature(o) !== (V.sig || {})[o]) { const y = scrollY; rendre(); scrollTo(0, y); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'code') { const c = e.target.value.trim(); if (c) ouvrir(c); }
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k) e.target.blur();
});

/* ---------- Démarrage ---------- */
(async function demarrer() {
  S.sim = Object.assign({}, SIM0, S.sim || {}); S.not = Object.assign({}, NOT0, S.not || {}); S.gains = S.gains || {};
  if (!S.serieMax) S.serieMax = serieAJour();
  if (P.has('simparams')) P.get('simparams').split(';').forEach(x => { const [k, v] = x.split('='); if (k) { if (k.indexOf('not.') === 0) S.not[k.slice(4)] = v; else S.sim[k] = v; } });
  if (P.has('tableau')) V.tableau = true;
  if (P.has('bq')) V.bq[P.get('bq')] = true;
  if (P.has('expl')) V.expl = P.get('expl');
  if (P.has('eclats')) S.bonus = Number(P.get('eclats'));
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (location.hash === '#flash') V.onglet = 'flash';
  if (P.has('demo') && window.DONNEES_ESSAI) {
    D = window.DONNEES_ESSAI;
    if (P.has('vu')) S.vuFlash = P.get('vu');
    if (P.has('serie')) S.serie = { jour: aujourdHui(), n: Number(P.get('serie')) };
    if (P.has('defis')) DEFIS.slice(0, Number(P.get('defis'))).forEach((d, i) => S.defis[d.id] = plusJours(aujourdHui(), -10 + i));
    if (P.has('alerte')) S.alertes = { jour: aujourdHui(), code: 'x', envoye: P.get('alerte') === 'ok' };
    const pg = P.get('page'); if (pg) { V.page = pg; V.onglet = (pg === 'banque' || pg === 'comparer') ? 'banques' : pg === 'badges' ? 'accueil' : 'confiance'; if (pg === 'banque') V.banque = P.get('banque') || 'record'; }
    if (P.has('theme')) V.ouverts[V.banque] = Object.fromEntries(P.get('theme').split(',').map(n => [n, true]));
    if (P.has('critere')) V.critere = Number(P.get('critere'));
    if (P.has('rech')) V.rech = P.get('rech');
    if (P.has('progres')) { const r = graine('progres'); questions().forEach(q => { const x = r(); if (x < .62) S.q[q.id] = { box: x < .22 ? 5 : x < .36 ? 3 : x < .5 ? 1 : 0, vu: 1, bons: 1, next: plusJours(aujourdHui(), 3) }; }); }
    if (P.has('mesdefis')) S.mesDefis = [{ id: 'm1', t: 'Appeler moi-même le notaire pour fixer une date d’acte', cree: plusJours(aujourdHui(), -3), fait: plusJours(aujourdHui(), -1) }, { id: 'm2', t: 'Présenter un dossier à l’équipe lundi', cree: plusJours(aujourdHui(), -1), fait: '' }];
    if (P.has('defijour')) S.defisJour[aujourdHui()] = { fait: P.get('defijour') === 'fait' };
    if (P.has('question')) { const jq = questionsDuJour(); lancerQuiz(jq.ids, true); if (P.get('question') !== '') { V.quiz.rep = Number(P.get('question')); } }
    if (P.has('etape')) V.resp = { etape: Number(P.get('etape')) };
    if (P.has('victoires')) S.victoires = [{ d: plusJours(aujourdHui(), -2), t: 'J’ai accueilli Mme Martin à la porte et je lui ai proposé un café.' }, { d: plusJours(aujourdHui(), -1), t: 'J’ai appelé Record sans préparer de texte.' }];
    rendre(); return;
  }
  if (P.has('code')) { await ouvrir(P.get('code')); return; }
  if (S.code) { await ouvrir(S.code); if (!D && V.erreur === 'Ce code ne fonctionne pas.') { S.code = ''; garder(); } return; }
  rendre();
})();
