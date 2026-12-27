import { firebaseConfig } from './config.js';

/* =========================================================
   Mon budget — appli de suivi (même principe que le tableau Excel)
   Montants stockés en centimes (entiers) pour éviter les erreurs d'arrondi.
   ========================================================= */

const FB_VERSION = '13.5.1';
if (document.querySelector('meta[name="budget-demo"]')) window.BUDGET_DEMO = true;   // version d'essai avec exemples
const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const MOIS_C = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const JOURS_C = ['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'];
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
// jour de la semaine calculé depuis la vraie date : juste pour toutes les années (bissextiles comprises)
const wday = (y, m, d) => new Date(y, m - 1, d).getDay();
const MODES = { cb: 'Carte bancaire', esp: 'Espèces', ret: 'Retrait (compte → espèces)', depot: 'Dépôt (espèces → compte)', vir: 'Virement entre comptes' };
const APP_VERSION = 'v1.45';   // numéro donné par Joyna à chaque zip (le même dans sw.js)
const FINE = () => window.matchMedia('(pointer: fine)').matches && !window.matchMedia('(pointer: coarse)').matches;   // souris (ordinateur)
const MOVE = p => p === 'ret' || p === 'depot' || p === 'vir';   // mouvements d'argent entre comptes (total inchangé)
const TAG = { cb: '💳', esp: '💶', ret: '🏧', depot: '🏦', vir: '↔️' };
const DEFAULT_COLS = 12;
// icônes dessinées (elles prennent la couleur du texte : claires ou sombres selon le thème)
const ICON = {
  redo: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
  undo: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  gear: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></g></svg>',
  bell: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5"/><path d="M10.2 20.5a2 2 0 0 0 3.6 0"/></g></svg>',
  search: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.6" cy="9.6" r="6.4" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M14.4 14.4L20.6 20.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>'
};
const DEL = Symbol('delete');

const nf = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const mkey = (y, m) => `${y}-${pad(m)}`;            // m = 1..12
const kParts = k => k.split('-').map(Number);       // [y, m]
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const nextK = k => { let [y, m] = kParts(k); m++; if (m > 12) { m = 1; y++; } return mkey(y, m); };
const prevK = k => { let [y, m] = kParts(k); m--; if (m < 1) { m = 12; y--; } return mkey(y, m); };
const kLabel = k => { const [y, m] = kParts(k); return `${MOIS[m - 1]} ${y}`; };
const kShort = k => { const [y, m] = kParts(k); return `${MOIS_C[m - 1]} ${y}`; };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const money = c => nf.format((c || 0) / 100);
const signed = c => (c > 0 ? '+' : '') + money(c);
const cls = c => c < 0 ? 'neg' : c > 0 ? 'pos' : '';
const now = () => new Date();
const todayK = () => { const d = now(); return mkey(d.getFullYear(), d.getMonth() + 1); };
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/* ---------- lecture des montants tapés ---------- */
// "4,50" "4.5" "-12" "+1 200,00 €" -> centimes (signe conservé), ou null
function parseAmount(str) {
  if (str == null) return null;
  let s = String(str).replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-');
  // points des milliers : « 1.250,50 » ou « 1.250 » = mille deux cent cinquante
  if (s.includes(',') || /^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\.(?=\d{3}(\D|$))/g, '');
  s = s.replace(',', '.');
  if (!/^[+-]?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;   // « ,50 » ou « .50 » = 50 centimes
  return Math.round(parseFloat(s) * 100);
}
// "Boulangerie 4,50" -> { motif:'Boulangerie', cents:450, sign:null }
function parseBar(text) {
  const t = String(text || '');
  const re = /(^|\s)([+\-−]?)\s?(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s*€?(?=\s|$)/g;
  let m, last = null;
  while ((m = re.exec(t))) last = m;
  if (!last) return { motif: t.trim(), cents: null, sign: null };
  const whole = last[3].replace(/[ \u00a0\u202f]/g, '');
  const dec = (last[4] || '').padEnd(2, '0');
  const cents = parseInt(whole, 10) * 100 + (dec ? parseInt(dec, 10) : 0);
  const sign = last[2] === '+' ? 1 : (last[2] === '-' || last[2] === '−') ? -1 : null;
  const motif = (t.slice(0, last.index) + ' ' + t.slice(last.index + last[0].length)).replace(/\s+/g, ' ').trim();
  return { motif, cents, sign };
}

/* =========================================================
   Données
   S.months[k] = { ops: {id: {j, m, v, p, t, c}}, cols, skip: {recId:true} }
     j = jour, m = motif, v = montant en centimes (négatif = dépense),
     p = 'cb' | 'esp', t = heure "HH:MM", c = date de création (ms)
   S.profile = { soldeEsp, soldeCpt, debut:'YYYY-MM', recurrents: {id: {m, v, p, j, debut, fin}} }
   ========================================================= */
const DEFAULT_PROFILE = () => ({ soldeEsp: 0, soldeCpt: 0, debut: '2027-01', recurrents: {} });
const S = { months: {}, profile: DEFAULT_PROFILE(), user: null, mode: 'local', ready: false, online: navigator.onLine, pending: false };
// S.pKnown : le profil vient du serveur (ou existe déjà sur l'appareil) — tant que ce n'est pas le cas, on ne crée rien.
// S.newUser : personne qui vient de s'inscrire (aucun profil sur le serveur) : son départ = le mois de l'inscription.
// Un profil existant sans « debut » enregistré garde le repli '2027-01' : ses chiffres ne changent pas.
let store = null;

function deepMerge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === DEL) delete target[k];
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!target[k] || typeof target[k] !== 'object') target[k] = {};
      deepMerge(target[k], v);
    } else target[k] = v;
  }
  return target;
}

/* --- mode essai : tout reste sur l'appareil --- */
const LOCAL_KEY = window.BUDGET_DEMO ? 'budget-essai-comptes-v2' : 'budget-essai-v1';
function localStore() {
  const KEY = LOCAL_KEY;
  let data = { months: {}, profile: {} };
  try { data = JSON.parse(localStorage.getItem(KEY)) || data; } catch (e) { /* stockage indisponible */ }
  if (window.BUDGET_DEMO && !data.profile.debut) data = demoData();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } };
  if (!Object.keys(data.profile || {}).length && !Object.keys(data.months || {}).length) S.newUser = true;
  const publish = () => {
    S.months = data.months;
    S.profile = Object.assign(DEFAULT_PROFILE(), data.profile);
    S.pKnown = true;
    if (S.newUser && !data.profile.debut) S.profile.debut = todayK();
    S.ready = true;
    onData();
  };
  return {
    start() { publish(); },
    mergeMonth(k, patch) { data.months[k] = deepMerge(data.months[k] || {}, patch); const ok = save(); publish(); return ok ? Promise.resolve() : Promise.reject(new Error('stockage')); },
    mergeProfile(patch) { deepMerge(data.profile, patch); const ok = save(); publish(); return ok ? Promise.resolve() : Promise.reject(new Error('stockage')); },
    signOut() {}
  };
}

// version d'essai : quelques exemples pour essayer « Mes comptes » (3 mois, jusqu'à aujourd'hui)

function demoData() {
  const tk = todayK(), k0 = prevK(prevK(tk)), today = now().getDate();
  const C = { cc: 'd-cc', la: 'd-la', ld: 'd-ld', pf: 'd-pf', cf: 'd-cf' };
  const profile = {
    debut: k0, soldeCpt: 505000, soldeEsp: 26000, comptesOn: true,
    comptes: {
      [C.cc]: { n: 'Compte courant', e: false, v: 125000, o: 0, d: true, c: 0 },
      [C.la]: { n: 'Livret A', e: false, v: 300000, o: 1, c: 1 },
      [C.ld]: { n: 'LDDS', e: false, v: 80000, o: 2, c: 2 },
      [C.pf]: { n: 'Porte-monnaie', e: true, v: 6000, o: 3, d: true, c: 3 },
      [C.cf]: { n: 'Coffre', e: true, v: 20000, o: 4, c: 4 }
    },
    recurrents: {
      'd-r1': { m: 'Loyer', v: -65000, p: 'cb', a: C.cc, j: 5, debut: k0, fin: null, f: 1 },
      'd-r2': { m: 'Salaire', v: 190000, p: 'cb', a: C.cc, j: 28, debut: k0, fin: null, f: 1 },
      'd-r3': { m: 'Abonnement téléphone', v: -1599, p: 'cb', a: C.cc, j: 12, debut: k0, fin: null, f: 1 }
    }
  };
  const base = [
    [3, 'Boulangerie', -420, 'esp', C.pf], [6, 'Courses', -6235, 'cb', C.cc], [9, 'Retrait', 5000, 'ret', C.cc, C.pf],
    [11, 'Pharmacie', -890, 'cb', C.cc], [14, 'Essence', -4800, 'cb', C.cc], [15, 'Épargne du mois', 20000, 'vir', C.cc, C.la],
    [17, 'Marché', -1850, 'esp', C.pf], [19, 'Mise au coffre', 3000, 'vir', C.pf, C.cf], [21, 'Restaurant', -3500, 'cb', C.cc],
    [24, 'Remboursement d\'un ami', 2000, 'esp', C.pf], [26, 'Intérêts', 410, 'cb', C.la]
  ];
  const months = {};
  for (let k = k0, n = 0; k <= tk; k = nextK(k), n++) {
    const ops = {};
    base.forEach(([j, m, v, p, a, b], i) => {
      if (k === tk && j > today) return;
      if (m === 'Intérêts' && n !== 1) return;
      const o = { j, m, v: v + (p === 'cb' && v < 0 ? n * 137 : 0), p, a, t: '12:00', c: i };
      if (b) o.b = b;
      ops[`d-${k}-${i}`] = o;
    });
    months[k] = { ops };
  }
  // quelques exemples à venir : épinglés (accueil) et un « prévu »
  profile.recurrents['d-r1'].s = true;
  const k1 = nextK(tk), k2 = nextK(k1);
  months[k1] = { ops: { 'd-pin1': { j: 15, m: 'Vacances : 2e paiement', v: -32000, p: 'cb', a: C.cc, t: '', c: 1, s: true } } };
  months[k2] = { ops: { 'd-pin2': { j: 3, m: 'Assurance auto', v: -42000, p: 'cb', a: C.cc, t: '', c: 2, s: true }, 'd-pin3': { j: 21, m: 'Cadeau anniversaire', v: -6000, p: 'esp', a: C.pf, t: '', c: 3, s: true } } };
  months[tk].ops['d-pv1'] = { j: Math.min(daysIn(...kParts(tk)), today + 3), m: 'Remboursement mutuelle', v: 4500, p: 'cb', a: C.cc, t: '', c: 9, pr: true };
  return { months, profile };
}

/* --- mode synchronisé : Firebase (un espace séparé par personne) --- */
async function firebaseStore() {
  const B = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [appM, authM, fsM] = await Promise.all([
    import(`${B}/firebase-app.js`), import(`${B}/firebase-auth.js`), import(`${B}/firebase-firestore.js`)
  ]);
  const app = appM.initializeApp(firebaseConfig);
  const auth = authM.getAuth(app);
  auth.languageCode = 'fr';
  let db;
  try {
    db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  } catch (e) { db = fsM.getFirestore(app); }

  // tests en local uniquement (http://localhost/?emu) : utilise les émulateurs Firebase au lieu des vrais serveurs
  if (location.hostname === 'localhost' && new URLSearchParams(location.search).has('emu')) {
    authM.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fsM.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const toFs = patch => {
    const o = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v === DEL) o[k] = fsM.deleteField();
      else if (v && typeof v === 'object' && !Array.isArray(v)) o[k] = toFs(v);
      else o[k] = v;
    }
    return o;
  };
  const fail = e => { console.error(e); toast("Erreur d'enregistrement : " + (e.code || e.message)); };
  let unsub = [];
  // Chaque écriture doit être confirmée SUR L'APPAREIL (le cache local renvoie la nouvelle version, même hors réseau).
  // Si rien ne revient en 3 s (stockage de l'iPhone coupé après un passage en arrière-plan, écoute arrêtée…),
  // le changement est gardé de côté, l'appli redémarre et l'enregistre au retour : rien n'est perdu.
  let tick = { p: 0, m: 0 };
  const confirmLocal = (which, write) => new Promise((res, rej) => {
    const t0 = tick[which]; let done = false;
    const end = (fn, x) => { if (done) return; done = true; clearInterval(iv); clearTimeout(to); fn(x); };
    write.then(() => end(res), e => end(rej, e));
    const iv = setInterval(() => { if (tick[which] !== t0) end(res); }, 25);
    const to = setTimeout(() => end(rej, Object.assign(new Error('pas de confirmation locale'), { code: 'local-timeout' })), 3000);
  });
  const RKEY = () => 'budget-retry:' + (S.user?.uid || '');
  const enc = v => v === DEL ? { __del: 1 } : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, enc(b)])) : v;
  const dec = v => v && typeof v === 'object' && !Array.isArray(v) ? (v.__del === 1 && Object.keys(v).length === 1 ? DEL : Object.fromEntries(Object.entries(v).map(([a, b]) => [a, dec(b)]))) : v;
  const readQ = () => { try { return JSON.parse(localStorage.getItem(RKEY()) || '[]'); } catch (e) { return []; } };
  const rescue = (kind, k, patch, e) => {
    const hard = ['permission-denied', 'invalid-argument', 'unauthenticated'].includes(e?.code);
    if (hard) { fail(e); throw e; }
    console.warn('écriture non confirmée, on réessaie après redémarrage', e);
    const q = readQ(); q.push({ kind, k, patch: enc(patch) });
    try { localStorage.setItem(RKEY(), JSON.stringify(q)); } catch (x) { /* rien à faire de plus */ }
    const last = Number(sessionStorage.getItem('budget-rescue-at') || 0);
    if (Date.now() - last < 60000) {
      openSheet(`<h2>Pas encore enregistré</h2><p>Cet appareil n'arrive pas à enregistrer pour l'instant. Ta saisie est gardée de côté.</p><p>Ferme complètement l'appli (balaye-la vers le haut), puis rouvre-la : elle sera enregistrée.</p><button class="btn primary" data-close>D'accord</button>`);
    } else {
      sessionStorage.setItem('budget-rescue-at', String(Date.now()));
      toast("Pas encore enregistré : l'appli redémarre pour le noter.");
      setTimeout(() => location.reload(), 1400);
    }
    throw e;
  };
  // au démarrage : ce qui n'avait pas pu être enregistré la dernière fois
  const replay = () => {
    const q = readQ(); if (!q.length) return;
    localStorage.removeItem(RKEY());
    for (const it of q) (it.kind === 'm' ? api.mergeMonth(it.k, dec(it.patch)) : api.mergeProfile(dec(it.patch))).then(() => {}, () => {});
    toast(q.length > 1 ? 'Tes derniers changements sont enregistrés.' : 'Ton dernier changement est enregistré.');
  };
  // rien ne change ? pas d'écriture, donc pas de confirmation à attendre
  const changes = (cur, patch) => Object.entries(patch).some(([k, v]) => {
    const has = cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, k);
    if (v === DEL) return has;
    if (v && typeof v === 'object' && !Array.isArray(v)) return !has || !cur[k] || typeof cur[k] !== 'object' || changes(cur[k], v);
    return !has || JSON.stringify(cur[k]) !== JSON.stringify(v);
  });

  const api = {
    auth, authM,
    start() {
      authM.getRedirectResult(auth).catch(e => console.warn(e));
      authM.onAuthStateChanged(auth, user => {
        unsub.forEach(u => u()); unsub = [];
        S.user = user; S.months = {}; S.profile = DEFAULT_PROFILE(); S.ready = false; S.pKnown = false; S.newUser = false;
        if (!user) { renderLogin(); return; }
        if (!isStandalone()) localStorage.setItem('budget-install-skip', '1');   // déjà connecté dans le navigateur : la page d'installation ne s'impose plus
        let gotP = false, gotM = false, pendP = false, pendM = false, lastP = null;
        const check = () => { if (gotP && gotM) { S.ready = true; onData(); setTimeout(replay, 300); } };
        // hasPendingWrites = des changements faits sur l'appareil ne sont pas encore arrivés sur le serveur
        const sync = () => setPending(pendP || pendM);
        const MD = { includeMetadataChanges: true };
        unsub.push(fsM.onSnapshot(fsM.doc(db, 'users', user.uid), MD, snap => {
          tick.p++;
          pendP = snap.metadata.hasPendingWrites; sync();
          // pas de profil sur le serveur (réponse du serveur, pas du cache) : quelqu'un qui vient de s'inscrire
          if (!snap.exists() && !snap.metadata.fromCache && !S.newUser) { S.newUser = true; lastP = null; }
          if ((snap.exists() || !snap.metadata.fromCache) && !S.pKnown) { S.pKnown = true; lastP = null; }
          const raw = JSON.stringify(snap.exists() ? snap.data() : {});
          if (gotP && raw === lastP) return;   // seul l'état de synchro a changé : pas besoin de tout redessiner
          lastP = raw;
          S.profile = Object.assign(DEFAULT_PROFILE(), snap.exists() ? snap.data() : {});
          if (S.newUser && !(snap.exists() && snap.data().debut)) S.profile.debut = todayK();
          gotP = true; S.ready ? onData() : check();
        }, fail));
        unsub.push(fsM.onSnapshot(fsM.collection(db, 'users', user.uid, 'mois'), MD, snap => {
          tick.m++;
          pendM = snap.metadata.hasPendingWrites; sync();
          if (gotM && snap.docChanges().length === 0) return;   // seul l'état de synchro a changé
          const months = {};
          snap.forEach(d => { months[d.id] = d.data(); });
          S.months = months;
          gotM = true; S.ready ? onData() : check();
        }, fail));
      });
    },
    mergeMonth(k, patch) {
      if (S.ready && !changes(S.months[k] || {}, patch)) return Promise.resolve();
      return confirmLocal('m', fsM.setDoc(fsM.doc(db, 'users', S.user.uid, 'mois', k), toFs(patch), { merge: true })).catch(e => rescue('m', k, patch, e));
    },
    mergeProfile(patch) {
      if (S.ready && !changes(S.profile, patch)) return Promise.resolve();
      return confirmLocal('p', fsM.setDoc(fsM.doc(db, 'users', S.user.uid), toFs(patch), { merge: true })).catch(e => rescue('p', null, patch, e));
    },
    // Déconnexion : on efface aussi la copie des données gardée sur l'appareil (utile sur un ordinateur partagé)
    // Si des opérations n'ont pas encore été envoyées (pas de réseau), on refuse : se déconnecter les effacerait.
    async signOut() {
      const sent = await Promise.race([
        fsM.waitForPendingWrites(db).then(() => true, () => false),
        new Promise(r => setTimeout(() => r(false), 4000))
      ]);
      if (!sent || S.pending) {
        openSheet(`<h2>Pas encore synchronisé</h2>
          <p>Certaines opérations sont seulement sur cet appareil : elles n'ont pas encore pu être envoyées, faute de réseau.</p>
          <p>Si tu te déconnectes maintenant, elles seront perdues. Attends que le réseau revienne et que le voyant passe au vert, puis réessaie.</p>
          <button class="btn primary" data-close>D'accord</button>`);
        return;
      }
      unsub.forEach(u => u()); unsub = [];
      await authM.signOut(auth);
      try { await fsM.terminate(db); await fsM.clearIndexedDbPersistence(db); } catch (e) { console.warn(e); }
      location.reload();
    }
  };
  return api;
}

/* --- opérations --- */
const setOp = (k, id, op) => {
  // une dépense en deux parts : l'objectif va sur les deux parts
  const cur = S.months[k]?.ops?.[id];
  if (cur?.l && op && Object.keys(op).length === 1 && 'g' in op) return store.mergeMonth(k, { ops: Object.fromEntries(linkIds(k, cur.l).map(i => [i, { g: op.g }])) });
  return store.mergeMonth(k, { ops: { [id]: op } });
};
// les parts d'une même dépense (même champ « l » = id de la 1re part), la 1re d'abord
function linkIds(k, l) { const ops = S.months[k]?.ops || {}; return Object.keys(ops).filter(i => ops[i].l === l).sort((a, b) => (a === l ? -1 : b === l ? 1 : (ops[a].c || 0) - (ops[b].c || 0))); }
// une liste à afficher : les parts reliées deviennent une seule ligne (montant total, nom de la 1re part)
function linkMerge(list) {
  const out = [], seen = {};
  for (const o of list) {
    if (o.kind !== 'op' || !o.l) { out.push(o); continue; }
    const g = seen[o.l];
    if (g) { g.parts.push(o); continue; }
    out.push(seen[o.l] = { parts: [o] });
  }
  return out.map(x => {
    if (!x.parts) return x;
    if (x.parts.length < 2) return x.parts[0];
    const ps = x.parts.sort((a, b) => (a.id === a.l ? -1 : b.id === b.l ? 1 : (a.c || 0) - (b.c || 0))), h = ps[0];
    return { ...h, v: ps.reduce((s, p) => s + p.v, 0), parts: ps, grp: h.l, pr: ps.some(p => p.pr), fut: ps.every(p => p.fut) };
  });
}
const partsTxt = o => o.parts.map(p => `${accOn() ? accName(accOf(p)) : (MODES[p.p] || '')} ${money(Math.abs(p.v))}`).join(' · ');
const partsDots = o => `<span class="dots2">${o.parts.slice(0, 2).map(p => `<i class="dot" style="background:${accOn() ? accColor(accOf(p)) : p.p === 'esp' ? 'var(--teal)' : 'var(--blue)'}"></i>`).join('')}</span>`;
function openOpOrLink(k, id) {
  const op = S.months[k]?.ops?.[id]; if (!op) return false;
  if (op.l && linkIds(k, op.l).length > 1) linkSheet(k, op.l); else opSheet({ k, id, op });
  return true;
}

const delOp = (k, id) => store.mergeMonth(k, { ops: { [id]: DEL } });

// f = tous les combien de mois (1 par défaut : les récurrents déjà saisis restent mensuels)
// f = nombre de mois entre deux passages (12 = chaque année, 24 = tous les 2 ans…)
const freqLabel = f => { f = f || 1; return f === 1 ? 'Tous les mois' : f === 12 ? 'Tous les ans' : f % 12 === 0 ? `Tous les ${f / 12} ans` : `Tous les ${f} mois`; };
const mdiff = (a, b) => { const [ya, ma] = kParts(a), [yb, mb] = kParts(b); return (yb - ya) * 12 + (mb - ma); };
function recActive(r, k) { return r.debut <= k && (!r.fin || k <= r.fin) && mdiff(r.debut, k) % (r.f || 1) === 0; }
function freqHtml(id, f) {
  f = f || 1; const yrs = f % 12 === 0; const n = yrs ? f / 12 : f;
  return `<div class="field"><span class="flbl">Fréquence</span><button type="button" class="mp-btn fqb" aria-label="Choisir la fréquence"><span>${esc(freqLabel(f))}</span><i>▾</i></button>
    <div class="stepper" id="${id}" data-unit="${yrs ? 'a' : 'm'}" hidden><input type="text" value="${n}" aria-label="Nombre" tabindex="-1"></div></div>`;
}
function freqGet(el) {
  const n = Math.max(1, Math.min(99, parseInt(el.querySelector('input').value, 10) || 1));
  return el.dataset.unit === 'a' ? n * 12 : n;
}
const freqHint = el => { const h = el.parentElement.querySelector('.fhint'); if (h) h.textContent = freqLabel(freqGet(el)); };
document.addEventListener('click', e => {
  const el = e.target.closest('.stepper'); if (!el) return;
  const st = e.target.closest('[data-st]'), u = e.target.closest('[data-u]');
  if (st) { const i = el.querySelector('input'); i.value = Math.max(1, Math.min(99, (parseInt(i.value, 10) || 1) + Number(st.dataset.st))); }
  if (u) { el.dataset.unit = u.dataset.u; el.querySelectorAll('[data-u]').forEach(b => b.classList.toggle('on', b === u)); }
  if (st || u) freqHint(el);
});
document.addEventListener('input', e => { const el = e.target.closest('.stepper'); if (el) freqHint(el); });
function recDay(r, k) { const [y, m] = kParts(k); return Math.min(r.j, daysIn(y, m)); }

// toutes les lignes d'un mois (saisies + récurrents), triées par jour
function monthOps(k, raw = false) {
  const mo = S.months[k] || {};
  const list = [];
  const skip = mo.skip || {};
  const tk = todayK(), td = now().getDate();
  // une opération datée dans le futur se comporte comme un récurrent à venir : pâle, comptée le jour venu
  // (une opération « prévu » garde sa règle : jaune jusqu'à ce qu'on la confirme)
  for (const [id, o] of Object.entries(mo.ops || {})) list.push({ id, ...o, kind: 'op', fut: !o.pr && (k > tk || (k === tk && o.j > td)) });
  for (const [rid, r] of Object.entries(S.profile.recurrents || {})) {
    if (!recActive(r, k) || skip[rid]) continue;
    const j = recDay(r, k);
    // un récurrent ne compte qu'à partir de son jour de passage : avant, il est « à venir » (pâle, hors des totaux réels)
    const fut = k > tk || (k === tk && j > td);
    list.push({ id: 'r:' + rid, rec: rid, kind: 'rec', j, m: r.m, v: r.v, p: r.p, a: r.a, t: '', c: 0, fut });
  }
  list.sort((a, b) => a.j - b.j || (a.kind === b.kind ? 0 : a.kind === 'rec' ? -1 : 1) || (a.t || '').localeCompare(b.t || '') || a.c - b.c);
  if (!raw) list.adds = addsIn(k);
  return list;
}

// total des récurrents d'une liste (net : gains − dépenses), par espèces / compte
function recTotals(list) {
  const r = { esp: 0, cb: 0 };
  for (const o of list) if (o.kind === 'rec' && !o.fut && !MOVE(o.p)) r[o.p === 'esp' ? 'esp' : 'cb'] += o.v;
  return r;
}
function totalsOf(list, withPrevu = false) {
  // un retrait (p:'ret', montant positif) enlève du compte et ajoute aux espèces : le total ne bouge pas
  // un dépôt (p:'depot') fait l'inverse : espèces en moins, compte en plus
  const t = { esp: { dep: 0, gain: 0, diff: 0 }, cb: { dep: 0, gain: 0, diff: 0 }, all: { dep: 0, gain: 0, diff: 0 }, ret: 0, depot: 0, vir: 0, add: { esp: 0, cb: 0, all: 0 } };
  // compte ajouté plus tard : son solde du jour arrive dans le mois de son ajout (ni gain ni perte)
  for (const a of list.adds || []) { t.add[a.e ? 'esp' : 'cb'] += a.v; t.add.all += a.v; }
  for (const o of list) {
    if ((o.pr || o.fut) && !withPrevu) continue;   // « prévu » ou récurrent pas encore passé : hors des totaux réels
    if (o.p === 'vir') { t.vir += Math.abs(o.v); continue; }   // virement entre deux comptes du même type : rien ne change ici   // « prévu » : pas encore arrivé, hors des totaux réels
    if (o.p === 'ret') { t.ret += Math.abs(o.v); continue; }
    if (o.p === 'depot') { t.depot += Math.abs(o.v); continue; }
    const p = o.p === 'esp' ? 'esp' : 'cb';
    if (o.v < 0) { t[p].dep += -o.v; t.all.dep += -o.v; } else { t[p].gain += o.v; t.all.gain += o.v; }
  }
  for (const x of ['esp', 'cb', 'all']) t[x].diff = t[x].gain - t[x].dep;
  t.esp.diff += t.ret - t.depot; t.cb.diff += t.depot - t.ret;
  return t;
}

// cumul des mois passés (solde de départ compris) avant le mois k
function cumulBefore(k) {
  const debut = S.profile.debut || '2027-01';
  if (k < debut) return { esp: 0, cb: 0 };
  let { esp, cb } = startBal();
  for (let m = debut; m < k; m = nextK(m)) { const t = totalsOf(monthOps(m)); esp += t.esp.diff + t.add.esp; cb += t.cb.diff + t.add.cb; }
  return { esp, cb };
}

// un montant trop long pour sa case : la police se réduit un peu, il n'est jamais coupé
function fitNums(root) {
  $$('.chartcard .three b, .tiles .tile .big', root).forEach(el => {
    el.style.fontSize = '';
    if (!el.clientWidth) return;
    let fs = parseFloat(getComputedStyle(el).fontSize);
    const min = fs * 0.6;
    while (el.scrollWidth > el.clientWidth + 0.5 && fs > min) { fs -= 1; el.style.fontSize = fs + 'px'; }
  });
}
window.addEventListener('resize', () => { const el = $('#infoPage'); if (el) requestAnimationFrame(() => fitNums(el)); });

/* ---------- typographie : espace insécable avant : ; ! ? € % » et après « (rien ne se retrouve seul à la ligne) ---------- */
const NBSP_TEST = / [:;!?€%»]|« /, NBSP_RE = / ([:;!?€%»])|(«) /g;
function fixNbsp(root) {
  if (root.nodeType === 3) { if (NBSP_TEST.test(root.data) && !root.parentNode?.closest?.('script,style,textarea')) root.data = root.data.replace(NBSP_RE, (m, a, b) => a ? '\u00a0' + a : b + '\u00a0'); return; }
  if (root.nodeType !== 1 || root.closest('script,style,textarea')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (NBSP_TEST.test(n.data)) n.data = n.data.replace(NBSP_RE, (m, a, b) => a ? '\u00a0' + a : b + '\u00a0');
}
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) fixNbsp(n); }).observe(document.body, { childList: true, subtree: true });
fixNbsp(document.body);

/* ---------- solde prévisionnel ----------
   = l'argent réel d'aujourd'hui, plus ou moins tout ce qui est noté d'aujourd'hui à la fin du mois regardé :
   récurrents et opérations à venir, prévus datés d'aujourd'hui ou plus tard. Un prévu dont la date est passée n'y compte plus
   (il attend dans la cloche). « Cumuler d'un mois à l'autre » (Réglages › Récurrents, activé par défaut) : un mois futur repart
   du prévisionnel du mois d'avant. Désactivé : chaque mois futur repart de l'argent réel et n'ajoute que ses propres éléments.
   Ne change jamais la cagnotte, le report, le solde fin de mois ni les totaux réels. */
const FC = { pv: true };   // « Retirer les prévus » : le temps de la session (remis par défaut au relancement)
// le choix est gardé dans le profil (comptes._opt, déjà autorisé par les règles) : il suit entre téléphone et ordinateur
const fcCumul = () => S.profile.comptes?._opt?.nc !== true;
const pvCounts = (o, k) => { const tk = todayK(); return !!o.pr && (k > tk || (k === tk && o.j >= now().getDate())); };
function fcMonth(k, withPv) {
  const list = monthOps(k);
  const keep = list.filter(o => !o.pr || (withPv && pvCounts(o, k)));
  keep.adds = list.adds;
  const t = totalsOf(keep, true);
  return { esp: t.esp.diff + t.add.esp, cb: t.cb.diff + t.add.cb, nPv: list.filter(o => pvCounts(o, k)).length, nFut: list.filter(o => o.fut).length, recOnly: list.every(o => !o.fut || o.kind === 'rec') };
}
function forecast(k, withPv = FC.pv) {
  const tk = todayK(), debut = S.profile.debut || '2027-01';
  const r = { esp: 0, cb: 0, nPv: 0, nFut: 0, recOnly: true };
  let from = k;
  if (fcCumul() && k > tk) from = tk < debut ? (k > debut ? debut : k) : tk;
  const cu = cumulBefore(from);
  r.esp = cu.esp; r.cb = cu.cb;
  for (let m = from; m <= k; m = nextK(m)) {
    const f = fcMonth(m, withPv);
    r.esp += f.esp; r.cb += f.cb; r.nPv += f.nPv; r.nFut += f.nFut; r.recOnly = r.recOnly && f.recOnly;
  }
  r.all = r.esp + r.cb;
  r.show = r.nPv + r.nFut > 0;
  return r;
}
const pvTogLabel = short => short ? (FC.pv ? 'Retirer' : 'Compter') : FC.pv ? 'Retirer les prévus' : 'Compter les prévus';
const pvTogHtml = short => `<button type="button" class="pvtog${short ? ' short' : ''}" data-pvtog ${short ? 'data-short="1" ' : ''}aria-pressed="${!FC.pv}" aria-label="${FC.pv ? 'Retirer les prévus du prévisionnel' : 'Compter les prévus dans le prévisionnel'}">${pvTogLabel(short)}</button>`;
const pvCountTxt = n => FC.pv ? `avec ${n} prévu${n > 1 ? 's' : ''}` : 'sans les prévus';
// « Retirer / Compter les prévus » : les montants glissent vers leur nouvelle valeur, rien d'autre ne bouge
function rollMoney(el, from, to) {
  if (!el) return;
  const fin = () => { el.textContent = money(to); if (el.tagName === 'TD') el.className = cls(to); };
  if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return fin();
  const t0 = performance.now(), D = 450, id = (el.__roll = (el.__roll || 0) + 1);
  const step = t => {
    if (el.__roll !== id || !el.isConnected) return;
    const x = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - x, 3);
    if (x < 1) { el.textContent = money(Math.round(from + (to - from) * e)); requestAnimationFrame(step); } else fin();
  };
  requestAnimationFrame(step);
}
// prévisionnel d'un seul compte, fin du mois k : mêmes règles que le prévisionnel (prévus retirés ou comptés, cumul des mois)
function accForecast(k, withPv = FC.pv) {
  const tk = todayK(), debut = S.profile.debut || '2027-01';
  let from = k;
  if (fcCumul() && k > tk) from = tk < debut ? (k > debut ? debut : k) : tk;
  const bal = {}; for (const a of accList()) bal[a.id] = addK(a) && addK(a) > k ? 0 : a.v || 0;
  for (let m = debut; m <= k; m = nextK(m)) for (const o of monthOps(m, true)) {
    if (m < from ? (o.pr || o.fut) : (o.pr && !(withPv && pvCounts(o, m)))) continue;
    if (MOVE(o.p)) { const v = Math.abs(o.v), f = accOf(o), t = accTo(o); if (f in bal) bal[f] -= v; if (t in bal) bal[t] += v; }
    else { const a = accOf(o); if (a in bal) bal[a] += o.v; }
  }
  return bal;
}
const fcAccList = k => accList().filter(a => !(addK(a) && addK(a) > k));
const fcAccId = k => { const l = fcAccList(k), v = localStorage.getItem('budget-fcacc'); return l.some(a => a.id === v) ? v : (l.some(a => a.id === accDefault(false)) ? accDefault(false) : l[0]?.id); };
function bindPvTog(root, k) {
  $$('[data-pvtog]', root).forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const hasP = !!$('[data-fcp]');
    const old = forecast(k), oldP = hasP ? forecast(prevK(k)) : null;
    FC.pv = !FC.pv;
    const nw = forecast(k), nwP = hasP ? forecast(prevK(k)) : null;
    for (const x of ['esp', 'cb', 'all']) {
      $$(`[data-fc="${x}"]`).forEach(el => rollMoney(el, old[x], nw[x]));
      if (hasP) $$(`[data-fcp="${x}"]`).forEach(el => rollMoney(el, oldP[x], nwP[x]));
    }
    $$('[data-fcac]').forEach(el => { const id = el.dataset.fcac; rollMoney(el, accForecast(k, !FC.pv)[id], accForecast(k)[id]); });
    $$('.pvlist').forEach(r => r.classList.toggle('off', !FC.pv));
    const swap = (el, txt) => { el.style.opacity = '0'; setTimeout(() => { el.textContent = txt; el.style.opacity = ''; }, 150); };
    $$('[data-pvnote]').forEach(n => swap(n, FC.pv ? 'Pas encore arrivés.' : 'Retirés du calcul.'));
    $$('[data-pvn]').forEach(n => swap(n, pvCountTxt(Number(n.dataset.pvn))));
    $$('[data-pvtog]').forEach(t => { swap(t, pvTogLabel(!!t.dataset.short)); t.setAttribute('aria-pressed', String(!FC.pv)); t.setAttribute('aria-label', FC.pv ? 'Retirer les prévus du prévisionnel' : 'Compter les prévus dans le prévisionnel'); });
  }));
}

/* ---------- cloche : les prévus dont la date est passée, pas encore réglés ---------- */
function overduePv() {
  const out = [], tk = todayK(), td = now().getDate(), debut = S.profile.debut || '2027-01';
  for (const [k, mo] of Object.entries(S.months || {})) {
    if (k > tk || k < debut) continue;
    for (const [id, o] of Object.entries(mo.ops || {})) if (o && o.pr && (k < tk || o.j < td)) out.push({ k, id, o });
  }
  return out.sort((a, b) => a.k.localeCompare(b.k) || a.o.j - b.o.j || (a.o.t || '').localeCompare(b.o.t || '') || (a.o.c || 0) - (b.o.c || 0));
}
function refreshBell() {
  const n = S.ready ? overduePv().length : 0;
  $$('.bellb').forEach(b => { b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n); });
  $$('a.bell').forEach(a => a.setAttribute('aria-label', n ? `Notifications : ${n} à régler` : 'Notifications'));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });

/* =========================================================
   « Mes comptes » (option) : plusieurs comptes et caisses d'espèces
   profile.comptes { id: { n: nom, e: espèces ?, v: solde de départ (centimes), o: ordre, d: compte par défaut de son type } }
   op.a = compte de l'opération ; mouvement : op.a = de, op.b = vers.
   op.p reste 'cb' / 'esp' / 'ret' / 'depot' / 'vir' (déduit du type des comptes) : les totaux Espèces / Compte ne changent pas.
   ========================================================= */
const ACC_COLORS = ['#2F6FD6', '#7A5AF8', '#0E9F8E', '#D97706', '#B45309', '#DB2777', '#4B5563', '#0284C7'];
function accList() {
  return Object.entries(S.profile.comptes || {}).filter(([id, a]) => id[0] !== '_' && a && typeof a === 'object').map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || String(a.n).localeCompare(String(b.n)));
}
// les comptes sont toujours visibles (v1.29 : plus d'interrupteur ; comptesOn et _opt enregistrés sont ignorés)
const accOn = () => accList().length > 0;
// chaque compte garde sa couleur (c), même si on change l'ordre
const accColor = id => { const c = S.profile.comptes?.[id]?.c; const i = c ?? accList().findIndex(a => a.id === id); return ACC_COLORS[Math.max(0, i) % ACC_COLORS.length]; };
const freeColor = () => { const used = accList().map(a => a.c); for (let i = 0; i < ACC_COLORS.length; i++) if (!used.includes(i)) return i; return accList().length % ACC_COLORS.length; };
const accIcon = a => (a && a.e ? '💶' : '💳');
const accName = id => S.profile.comptes?.[id]?.n || '';
const accDot = id => `<i class="adot" style="background:${accColor(id)}"></i>`;
// compte « par défaut » d'un type : celui qui reçoit les opérations notées avant l'option (ou sans compte)
function accDefault(cash) {
  const l = accList();
  return (l.find(a => !!a.e === cash && a.d) || l.find(a => !!a.e === cash) || l[0])?.id;
}
function accOf(o) { const c = S.profile.comptes || {}; return o.a && c[o.a] ? o.a : accDefault(o.p === 'esp' || o.p === 'depot'); }
function accTo(o) { const c = S.profile.comptes || {}; return o.b && c[o.b] ? o.b : accDefault(o.p === 'ret'); }
function moveKind(from, to) {
  const c = S.profile.comptes || {}; const fe = !!c[from]?.e, te = !!c[to]?.e;
  return fe === te ? 'vir' : fe ? 'depot' : 'ret';
}
// où est passée l'opération, en clair (pour les fiches et les infobulles)
function opWhere(o) {
  if (!accOn()) return MODES[o.p] || '';
  if (MOVE(o.p)) return `${accName(accOf(o))} → ${accName(accTo(o))}`;
  return accName(accOf(o));
}
function accBase(cash) { const l = accList().filter(a => !!a.e === cash); return (l.find(a => a.d) || l[0])?.id; }
const sensList = () => [[-1, 'Dépense'], [1, 'Gain'], ['ret', 'Retrait'], ['depot', 'Dépôt'], ['vir', 'Virement']];
// compte ajouté après le mois de départ : il compte à partir du jour de son ajout (a.s = 'AAAA-MM-JJ')
const addK = a => a.s && a.s.slice(0, 7) > (S.profile.debut || '2027-01') ? a.s.slice(0, 7) : null;
function addsIn(k) {
  return accList().filter(a => addK(a) === k).map(a => ({ id: a.id, n: a.n, e: !!a.e, v: a.v || 0, j: Number(a.s.slice(8, 10)) || 1 }));
}
// argent du départ : le point de départ, moins les comptes ajoutés plus tard (ils arrivent le jour de leur ajout)
function startBal() {
  let esp = S.profile.soldeEsp || 0, cb = S.profile.soldeCpt || 0;
  for (const a of accList()) if (addK(a)) { if (a.e) esp -= a.v || 0; else cb -= a.v || 0; }
  return { esp, cb };
}
// solde de chaque compte : départ + tout ce qui est noté jusqu'à la fin du mois endK (prévus exclus, comme la cagnotte)
function accBalances(endK = todayK()) {
  const bal = {}; for (const a of accList()) bal[a.id] = addK(a) && addK(a) > endK ? 0 : a.v || 0;
  const debut = S.profile.debut || '2027-01';
  for (let k = debut; k <= endK; k = nextK(k)) for (const o of monthOps(k, true)) {
    if (o.pr || o.fut) continue;
    if (MOVE(o.p)) { const v = Math.abs(o.v), f = accOf(o), t = accTo(o); if (f in bal) bal[f] -= v; if (t in bal) bal[t] += v; }
    else { const a = accOf(o); if (a in bal) bal[a] += o.v; }
  }
  return bal;
}
// enregistre des comptes ; le point de départ (espèces / compte) reste la somme des soldes de départ
function saveComptes(patch, extra = {}) {
  const next = deepMerge(JSON.parse(JSON.stringify(S.profile.comptes || {})), patch);
  let cpt = 0, espv = 0;
  for (const [id, a] of Object.entries(next)) { if (id[0] === '_') continue; if (a.e) espv += a.v || 0; else cpt += a.v || 0; }
  return store.mergeProfile({ comptes: patch, soldeCpt: cpt, soldeEsp: espv, ...extra });
}
// tout le monde a au moins « Compte courant » et « Espèces », avec le point de départ déjà noté.
// Identifiants fixes : si deux appareils les créent en même temps, ils écrivent la même chose (pas de doublon).
// Hors historique : ↶ ne peut pas les enlever.
function ensureBase() {
  if (!S.ready || !S.pKnown || accList().length || ensureBase.busy || !store?.applyRaw) return;
  ensureBase.busy = true;
  const c = { 'base-cb': { n: 'Compte courant', e: false, v: S.profile.soldeCpt || 0, o: 0, d: true, c: 0 }, 'base-esp': { n: 'Espèces', e: true, v: S.profile.soldeEsp || 0, o: 1, d: true, c: 3 } };
  const patch = { comptes: c };
  // quelqu'un qui vient de s'inscrire : son départ = ce mois-ci, et l'écran « Combien as-tu aujourd'hui ? » l'attend (_opt.ob)
  if (S.newUser) { patch.debut = S.profile.debut || todayK(); c._opt = { ob: 1 }; }
  Promise.resolve(store.applyRaw('p', null, patch)).catch(() => {}).finally(() => { ensureBase.busy = false; });
}
// un compte sert-il déjà quelque part ? (alors on ne peut ni le supprimer ni changer son type)
function accUsed(id) {
  for (const mo of Object.values(S.months)) for (const o of Object.values(mo.ops || {})) {
    if (accOf(o) === id || (MOVE(o.p) && accTo(o) === id)) return true;
  }
  for (const r of Object.values(S.profile.recurrents || {})) if (accOf(r) === id) return true;
  return false;
}
// les espèces de base éteintes ne sont plus proposées (sauf pour une opération déjà notée dessus)
const accOpts = () => accList().map(a => [a.id, `${accDot(a.id)}${esc(a.n)}`]);
// choix « Carte / Espèces », ou du compte quand l'option est activée
function payHtml(name, p, a) {
  if (!accOn()) return segHtml(name, [['cb', 'Carte'], ['esp', 'Espèces']], p === 'esp' ? 'esp' : 'cb');   // un instant, avant la création des comptes de base
  const last = localStorage.getItem('budget-acc');
  const sel = a && S.profile.comptes[a] ? a : p ? accOf({ p }) : (last && S.profile.comptes[last] ? last : accDefault(false));
  return segHtml(name, accOpts(), sel, 'accs');
}
function payGet(b) {
  const v = b.get(); if (!accOn()) return { p: v };
  return { p: S.profile.comptes[v]?.e ? 'esp' : 'cb', a: v };
}
// De / Vers pour un retrait, un dépôt ou un virement
function moveHtml(pfx) {
  return `<div class="mv" id="${pfx}Mv" hidden><div class="mvl">De</div>${segHtml(pfx + 'f', accOpts(), '', 'accs')}<div class="mvl">Vers</div>${segHtml(pfx + 't', accOpts(), '', 'accs')}</div>`;
}
function bindMove(root, pfx, onPick) {
  const f = bindSeg(root, pfx + 'f', onPick), t = bindSeg(root, pfx + 't', onPick);
  return {
    f, t,
    preset(kind, from, to) {
      const l = accList(), banks = l.filter(a => !a.e), cash = l.filter(a => a.e);
      const other = (x, pool) => (pool.find(a => a.id !== x) || l.find(a => a.id !== x) || l[0])?.id;
      if (!from) from = kind === 'depot' ? accDefault(true) : accDefault(false);
      if (!to) to = kind === 'ret' ? other(from, cash) : kind === 'depot' ? other(from, banks) : other(from, S.profile.comptes[from]?.e ? cash : banks);
      f.set(from); t.set(to);
    },
    kind: () => moveKind(f.get(), t.get()),
    same: () => f.get() === t.get()
  };
}

/* =========================================================
   Annuler / Rétablir (↶ ↷) : chaque modification garde de quoi revenir en arrière.
   Les écritures d'un même geste (ex. déplacer une opération d'un mois à l'autre) forment une seule étape.
   L'historique dure le temps de la session.
   ========================================================= */
const HIST = { undo: [], redo: [], cur: null, busy: false, MAX: 100 };
function inversePatch(cur, patch) {
  const inv = {};
  for (const [k, v] of Object.entries(patch)) {
    const has = cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, k);
    if (v !== DEL && v && typeof v === 'object' && !Array.isArray(v) && has && cur[k] && typeof cur[k] === 'object') inv[k] = inversePatch(cur[k], v);
    else inv[k] = has ? JSON.parse(JSON.stringify(cur[k])) : DEL;
  }
  return inv;
}
function withHistory(st) {
  const base = { mergeMonth: st.mergeMonth.bind(st), mergeProfile: st.mergeProfile.bind(st) };
  const record = (kind, k, patch) => {
    if (HIST.busy) return;
    const inv = kind === 'm' ? inversePatch(S.months[k] || {}, patch) : inversePatch(S.profile, patch);
    if (!HIST.cur) {
      HIST.cur = []; HIST.undo.push(HIST.cur); if (HIST.undo.length > HIST.MAX) HIST.undo.shift();
      HIST.redo = [];
      queueMicrotask(() => { HIST.cur = null; refreshHist(); });
    }
    HIST.cur.push({ kind, k, patch, inv });
  };
  st.mergeMonth = (k, patch) => { record('m', k, patch); return base.mergeMonth(k, patch); };
  st.mergeProfile = patch => { record('p', null, patch); return base.mergeProfile(patch); };
  st.applyRaw = (kind, k, patch) => kind === 'm' ? base.mergeMonth(k, patch) : base.mergeProfile(patch);
  return st;
}
function histStep(dir) {
  const from = dir < 0 ? HIST.undo : HIST.redo, to = dir < 0 ? HIST.redo : HIST.undo;
  const g = from.pop(); if (!g) return;
  HIST.busy = true;
  try {
    if (dir < 0) for (const e of [...g].reverse()) store.applyRaw(e.kind, e.k, e.inv);
    else for (const e of g) store.applyRaw(e.kind, e.k, e.patch);
  } finally { HIST.busy = false; }
  to.push(g);
  refreshHist();
  toast(dir < 0 ? 'Annulé' : 'Rétabli');
}
function refreshHist() {
  $$('header.top[data-hist]').forEach(h => {
    let w = h.querySelector('.hist');
    if (!w) {
      w = document.createElement('span'); w.className = 'hist';
      w.innerHTML = `<button type="button" data-h="-1" aria-label="Annuler" title="Annuler (Ctrl+Z)">${ICON.undo}</button><button type="button" data-h="1" aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)">${ICON.redo}</button>`;
      const acts = h.querySelector('.acts'); acts ? acts.prepend(w) : h.append(w);
    }
    w.querySelector('[data-h="-1"]').disabled = !HIST.undo.length;
    w.querySelector('[data-h="1"]').disabled = !HIST.redo.length;
  });
}
document.addEventListener('click', e => { const b = e.target.closest('.hist [data-h]'); if (b && !b.disabled) histStep(Number(b.dataset.h)); });
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  if (e.target.closest?.('input,textarea,select') || !$('#sheet').hidden) return;   // dans un champ : on laisse le Ctrl+Z du champ
  const key = e.key.toLowerCase();
  if (key === 'z' && !e.shiftKey) { e.preventDefault(); histStep(-1); }
  else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); histStep(1); }
});

/* =========================================================
   Petits outils d'interface
   ========================================================= */
let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  el.hidden = false;
  if (action) $('button', el).addEventListener('click', () => { el.hidden = true; action.fn(); });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? (action.ms || 6000) : 3000);
}

// position de la page quand une fenêtre s'ouvre : on y revient exactement en la fermant
let sheetPos = null;
function openSheet(html, mount) {
  const s = $('#sheet');
  if (s.hidden) sheetPos = { y: getY(), x: $('#tw')?.scrollLeft ?? null, view: location.hash };
  s.innerHTML = `<div class="backdrop"></div><div class="panel" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  s.hidden = false;
  $('#toast').hidden = true;
  $('.backdrop', s).addEventListener('click', closeSheet);
  $$('[data-close]', s).forEach(b => b.addEventListener('click', closeSheet));
  mount && mount($('.panel', s));
  const pn = $('.panel', s);
  dragToClose(pn, $('.backdrop', s), sheetDirty, closeSheet, s);
  timeHints(pn);
  fitSheet();
  sheetIn(pn);
  pn.addEventListener('click', () => setTimeout(fitSheet, 0));
}
// case d'heure vide : on montre « 00:00 » en gris, comme exemple (rien n'est enregistré tant qu'on ne choisit pas une heure)
function timeHints(root) {
  $$('input[type=time]', root || document).forEach(i => {
    let w = i.parentElement;
    if (!w.classList.contains('tph')) { w = document.createElement('span'); w.className = 'tph'; i.before(w); w.append(i); ['input', 'change', 'blur'].forEach(ev => i.addEventListener(ev, () => w.classList.toggle('empty', !i.value))); }
    w.classList.toggle('empty', !i.value);
  });
}
document.addEventListener('click', () => setTimeout(() => $$('.tph').forEach(w => w.classList.toggle('empty', !w.querySelector('input').value)), 0));
// roulette des heures, comme l'alarme de l'iPhone : heures à gauche du « : », minutes à droite, qui tournent en boucle
/* =========================================================
   Roulette : UN seul composant, réutilisé partout (jour, heure, date, mois, année, fréquence)
   - défilement natif de l'iPhone (élan), arrêt net sur une valeur (scroll-snap)
   - vertical uniquement : overflow-x hidden + touch-action pan-y ; rien ne bouge derrière (overscroll contain)
   - effet cylindre calculé par le navigateur pendant le défilement (animation-timeline), sinon calcul léger
     sur les seules lignes visibles (transform + opacity uniquement)
   - boucle : la liste est répétée ; on recentre seulement quand elle est arrêtée
   ========================================================= */
const RW_NATIVE = window.CSS && CSS.supports('animation-timeline: view()');
const RW_END = 'onscrollend' in window;
function Wheel(opts) {
  // opts : items [{v, t}], value, loop, align ('c'|'r'|'l'), wide, label, onChange(v), onCenterTap(v)
  const items = opts.items, n = items.length, loop = !!opts.loop;
  const reps = loop ? Math.max(3, Math.ceil(180 / n) | 1) : 1, mid = loop ? Math.floor(reps / 2) : 0;
  const el = document.createElement('div');
  el.className = 'rw-c' + (opts.align === 'r' ? ' r' : opts.align === 'l' ? ' l' : '') + (opts.wide ? ' wide' : '');
  el.tabIndex = 0; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', opts.label || '');
  let html = '';
  for (let r = 0; r < reps; r++) for (let i = 0; i < n; i++) html += `<div class="rw-i">${esc(String(items[i].t))}</div>`;
  el.innerHTML = html;
  const rows = el.children;
  // effet cylindre seulement sur les lignes autour du centre (une animation par ligne coûte cher à créer)
  const WIN = RW_NATIVE ? 14 : 0; let wa = -1, wb = -1, wc = -99;
  if (WIN) el.classList.add('win');
  const tilt = c => {
    if (!WIN || Math.abs(c - wc) < 4) return; wc = c;
    const a = Math.max(0, c - WIN), b = Math.min(rows.length - 1, c + WIN);
    if (wa >= 0) for (let j = wa; j <= wb; j++) if (j < a || j > b) rows[j].classList.remove('tl');
    for (let j = a; j <= b; j++) if (wa < 0 || j < wa || j > wb) rows[j].classList.add('tl');
    wa = a; wb = b;
  };
  let IH = 40, cur = -1, touching = false, idleT = 0, raf = 0, painted = [];
  const pos = () => Math.round(el.scrollTop / IH);
  const kOf = p => ((p % n) + n) % n;
  const value = () => items[kOf(pos())].v;
  const paint = () => {   // effet cylindre de secours
    const c = el.scrollTop / IH, a = Math.max(0, Math.floor(c) - 4), b = Math.min(rows.length - 1, Math.ceil(c) + 4);
    for (const r of painted) { r.style.transform = ''; r.style.opacity = ''; }
    painted = [];
    for (let j = a; j <= b; j++) {
      const d = j - c, r = rows[j];
      r.style.transform = `perspective(420px) translateZ(${-Math.min(80, Math.abs(d) * 17)}px) rotateX(${Math.max(-80, Math.min(80, -d * 19))}deg)`;
      r.style.opacity = String(Math.max(.12, 1 - Math.abs(d) * .26));
      painted.push(r);
    }
  };
  // retour au milieu de la liste répétée : seulement près d'un bout, et caché derrière une image simple
  // (les lignes d'arrivée n'ont leur relief qu'une ou deux images plus tard : sans elle, la roulette clignote)
  const recenter = () => {
    if (!loop || touching || el.classList.contains('frz')) return;
    const p = pos();
    if (Math.min(p, rows.length - 1 - p) >= 60 || Math.floor(p / n) === mid) return;
    const to = mid * n + kOf(p);
    if (!RW_NATIVE) { el.scrollTop = to * IH; paint(); return; }
    unhold(); hold(to * IH); el.scrollTop = to * IH; tilt(to); release();
  };
  const tick = () => {
    raf = 0; tilt(pos());
    if (!RW_NATIVE) paint();
    const k = kOf(pos());
    if (k !== cur) { cur = k; opts.onChange && opts.onChange(items[k].v); }
  };
  el.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(tick);
    if (!RW_END) { clearTimeout(idleT); idleT = setTimeout(recenter, 180); }
  }, { passive: true });
  if (RW_END) el.addEventListener('scrollend', recenter);
  el.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  el.addEventListener('touchend', () => { touching = false; if (!RW_END) { clearTimeout(idleT); idleT = setTimeout(recenter, 400); } }, { passive: true });
  el.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
  el.addEventListener('click', e => {
    const r = e.target.closest('.rw-i'); if (!r) return;
    const j = Array.prototype.indexOf.call(rows, r);
    if (j === pos()) { opts.onCenterTap && opts.onCenterTap(value()); return; }
    el.scrollTo({ top: j * IH, behavior: 'smooth' });
  });
  el.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); e.stopPropagation(); el.scrollTo({ top: (pos() + (e.key === 'ArrowDown' ? 1 : -1)) * IH, behavior: 'smooth' });
  });
  const set = (v, smooth) => {
    const k = Math.max(0, items.findIndex(x => x.v === v));
    let j = mid * n + k;
    if (smooth && loop) { const p = pos(); j = p - kOf(p) + k; if (j - p > n / 2) j -= n; if (p - j > n / 2) j += n; }
    el.scrollTo({ top: j * IH, behavior: smooth ? 'smooth' : 'auto' });
    if (!smooth) tick();
  };
  const mount = () => { IH = rows[0].offsetHeight || 40; set(opts.value, false); };
  // pendant que la fenêtre bouge : une image simple de la roulette (mêmes tailles, sans défilement ni relief)
  let frozen = [], thaw = 0;
  const unhold = () => {
    if (thaw) { cancelAnimationFrame(thaw); thaw = 0; }
    for (const r of frozen) { r.style.removeProperty('transform'); r.style.removeProperty('opacity'); r.style.removeProperty('visibility'); }
    frozen = [];
  };
  // les lignes visibles quand la liste est défilée à « st », dessinées sans attendre le navigateur
  const hold = st => {
    const H = el.clientHeight, pad = parseFloat(getComputedStyle(el).paddingTop) || 3 * IH, c = Math.round(st / IH);
    for (let j = Math.max(0, c - 5); j <= Math.min(rows.length - 1, c + 5); j++) {
      const p = Math.max(0, Math.min(1, (st + H - (pad + j * IH)) / (H + IH))), q = Math.abs(1 - 2 * p), r = rows[j];
      const ang = (-62 + 124 * p) * Math.PI / 180, k = 420 / (420 + 70 * q);
      r.style.setProperty('transform', `scale(${k.toFixed(4)},${(k * Math.cos(ang)).toFixed(4)})`, 'important');
      r.style.setProperty('opacity', (.1 + .9 * (1 - q)).toFixed(3), 'important'); r.style.setProperty('visibility', 'visible', 'important'); frozen.push(r);
    }
  };
  // l'image simple n'est retirée qu'une fois les animations de la vraie roulette appliquées
  const release = () => {
    const anims = el.getAnimations ? el.getAnimations({ subtree: true }) : [];
    let n = 0, t0 = performance.now();
    const ready = () => anims.every(a => a.playState === 'running' && a.currentTime !== null);
    const step = () => { thaw = 0; if (ready()) n++; if (n >= 2 || performance.now() - t0 > 400) return unhold(); thaw = requestAnimationFrame(step); };
    thaw = requestAnimationFrame(step);
  };
  const freeze = on => {
    if (!on && RW_NATIVE && frozen.length && el.classList.contains('frz')) {
      // vraie roulette rendue derrière l'image simple
      el.classList.remove('frz');
      release();
      const now = () => { el.removeEventListener('scroll', now); el.removeEventListener('pointerdown', now); el.removeEventListener('touchstart', now); unhold(); };
      el.addEventListener('scroll', now, { passive: true, once: true }); el.addEventListener('pointerdown', now, { passive: true, once: true }); el.addEventListener('touchstart', now, { passive: true, once: true });
      return;
    }
    unhold();
    if (!on) { el.classList.remove('frz'); if (!RW_NATIVE) paint(); return; }
    hold(el.scrollTop);
    el.classList.add('frz');
  };
  return { el, get: value, set, mount, freeze };
}
function wheelRow(cols, sep) {   // une ou plusieurs colonnes côte à côte : on glisse sur toute la largeur
  const box = document.createElement('div'); box.className = 'rw';
  cols.forEach((c, i) => { if (i && sep) { const x = document.createElement('div'); x.className = 'rw-sep'; x.textContent = sep; box.append(x); } box.append(c.el); });
  return box;
}
const rwRange = (a, b, f = x => x) => Array.from({ length: b - a + 1 }, (_, i) => ({ v: a + i, t: f(a + i) }));
const RW_YEARS = y0 => rwRange(Math.min(2000, y0), Math.max(2100, y0));
const RW_MONTHS = () => rwRange(1, 12, i => MOIS[i - 1]);

// ouverture / fermeture des fenêtres du bas : le même mouvement doux partout (téléphone)
const SHEET_IN = 500, SHEET_IN_E = 'cubic-bezier(.42,.12,.16,1)', SHEET_OUT = 400, SHEET_OUT_E = 'cubic-bezier(.3,0,.2,1)';
const SHEET_OFF = 'translateY(calc(100% + 40px))';
const phoneSheet = () => !window.matchMedia('(min-width:700px)').matches;
// pendant qu'une roulette monte ou descend, la fenêtre du dessous ne bouge plus (moins à redessiner)
const sheetCalm = on => document.documentElement.classList.toggle('shmov', on);
// la fenêtre, déjà construite sous l'écran, monte du bas (transition CSS, gérée par le système)
function sheetIn(pn, done) {
  if (!phoneSheet()) { done?.(); return; }
  const calm = !!pn.closest('#tpov');
  pn.classList.add('rise');   // l'iPhone ne dessine une zone qui défile qu'une fois à l'écran : figées, elles montent déjà dessinées
  pn.style.transition = 'none'; pn.style.transform = SHEET_OFF;
  void pn.offsetHeight;
  if (calm) sheetCalm(true);
  pn.style.transition = `transform ${SHEET_IN}ms ${SHEET_IN_E}`; pn.style.transform = 'translateY(0)';
  const end = () => { if (!pn.__end) return; clearTimeout(pn.__end); pn.__end = 0; pn.classList.remove('rise'); pn.style.transition = ''; pn.style.transform = ''; if (calm) sheetCalm(false); done?.(); };
  pn.__end = setTimeout(end, SHEET_IN + 60); pn.addEventListener('transitionend', end, { once: true });
}
// la fenêtre redescend depuis là où elle est ; pendant ce temps elle ne reçoit plus aucun toucher
function sheetOut(pn, done) {
  if (pn.__end) { clearTimeout(pn.__end); pn.__end = 0; }
  const calm = !!pn.closest('#tpov'), from = getComputedStyle(pn).transform;
  pn.style.transition = 'none'; pn.style.transform = from === 'none' ? 'translateY(0)' : from; void pn.offsetHeight;
  if (calm) sheetCalm(true);
  pn.style.transition = `transform ${SHEET_OUT}ms ${SHEET_OUT_E}`; pn.style.transform = SHEET_OFF;
  let t = 0; const end = () => { if (!t) return; clearTimeout(t); t = 0; if (calm) sheetCalm(false); done(); };
  t = setTimeout(end, SHEET_OUT + 60); pn.addEventListener('transitionend', end, { once: true });
}
const tpovOpen = () => $('#tpov:not(.closing)');
// fenêtre du bas qui porte une roulette (par-dessus tout, même au-dessus d'une autre fenêtre)
let rwLifted = false;
const kbHeight = () => { const vv = window.visualViewport; const m = vv ? Math.round(window.innerHeight - vv.height - vv.offsetTop) : 0; return m > 120 ? m : Math.round(window.innerHeight * .36); };
function kbLift(on) {   // saisie au clavier : la fenêtre monte juste au-dessus du clavier, d'un seul mouvement doux
  rwLifted = on;
  const pn = $('#tpov:not(.closing) .panel'); if (!pn || window.matchMedia('(min-width:700px)').matches) return;
  pn.style.transform = on ? `translateY(${-kbHeight()}px)` : '';
}
window.visualViewport?.addEventListener('resize', () => { if (rwLifted) kbLift(true); });
function pickOpen(title, build, inp) {
  if (tpovOpen()) return;
  const ov = document.createElement('div'); ov.id = 'tpov';
  ov.innerHTML = `<div class="backdrop"></div><div class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div>
    <div class="sbar"><button type="button" class="l" data-x>Annuler</button><h2>${esc(title)}</h2><button type="button" class="rt" data-ok>OK</button></div><div class="rwb"></div></div>`;
  document.body.append(ov);
  const wheels = [];
  const close = () => {
    if (ov.classList.contains('closing')) return;
    rwLifted = false;
    const pn = $('.panel', ov);
    if (phoneSheet() && !ov.dataset.dragged && pn) { wheels.forEach(w => w.freeze(true)); ov.classList.add('closing'); ov.style.pointerEvents = 'none'; ov.setAttribute('aria-hidden', 'true'); sheetOut(pn, () => ov.remove()); }
    else ov.remove();
    if (inp) { inp.focus({ preventScroll: true }); inp.blur(); }
  };
  const ok = build($('.rwb', ov), w => (wheels.push(w), w), close, $('[data-ok]', ov));
  wheels.forEach(w => w.mount());
  if (phoneSheet()) wheels.forEach(w => w.freeze(true));
  sheetIn($('.panel', ov), () => { if (!ov.classList.contains('closing')) wheels.forEach(w => w.freeze(false)); });
  wheels[0]?.el.focus({ preventScroll: true });
  $('.backdrop', ov).addEventListener('click', close); $('[data-x]', ov).addEventListener('click', close);
  $('[data-ok]', ov).addEventListener('click', () => { if ($('[data-ok]', ov).disabled) return; if (ok() !== false) close(); });
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); $('[data-ok]', ov).click(); }
  });
  dragToClose($('.panel', ov), $('.backdrop', ov), null, close, ov);
  return close;
}
const putVal = (inp, v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };

// heure (heures à gauche, minutes à droite, « Sans heure ») ou jour du mois (1 à 31, toucher le milieu = clavier)
function timeOpen(inp) {
  if (inp.classList.contains('din')) return dayOpen(inp);
  const v = /^\d\d:\d\d$/.test(inp.value) ? inp.value : hhmm(now());
  const [h0, m0] = v.split(':').map(Number);
  pickOpen('Heure', (b, W, close) => {
    const h = W(Wheel({ items: rwRange(0, 23, pad), value: h0, loop: true, align: 'r', label: 'Heures' }));
    const m = W(Wheel({ items: rwRange(0, 59, pad), value: m0, loop: true, align: 'l', label: 'Minutes' }));
    const none = document.createElement('button'); none.type = 'button'; none.className = 'tnone'; none.textContent = 'Sans heure';
    none.addEventListener('click', () => { close(); putVal(inp, ''); });
    b.append(wheelRow([h, m], ':'), none);
    return () => { putVal(inp, `${pad(h.get())}:${pad(m.get())}`); };
  }, inp);
}
function dayOpen(inp) {
  const d0 = Math.min(31, Math.max(1, parseInt(inp.value, 10) || 1));
  pickOpen('Jour du mois', (b, W) => {
    const hint = document.createElement('p'); hint.className = 'dhint'; hint.textContent = 'Touche le chiffre du milieu pour le taper.';
    let typed = null;
    const w = W(Wheel({ items: rwRange(1, 31), value: d0, loop: true, label: 'Jour du mois', onCenterTap: v => {
      const t = document.createElement('div'); t.className = 'dtype';
      t.innerHTML = `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${v}" aria-label="Jour du mois">`;
      row.replaceWith(t); typed = t.firstChild; typed.focus({ preventScroll: true }); typed.select(); kbLift(true);
      typed.addEventListener('input', () => { typed.value = typed.value.replace(/\D/g, '').slice(0, 2); });
      hint.textContent = 'Tape un jour de 1 à 31.';
    } }));
    const row = wheelRow([w]); b.append(row, hint);
    return () => {
      const d = typed ? parseInt(typed.value, 10) : w.get();
      if (!(d >= 1 && d <= 31)) { hint.textContent = 'Choisis un jour entre 1 et 31.'; hint.classList.add('bad'); return false; }
      putVal(inp, String(d));
    };
  }, inp);
}
document.addEventListener('click', e => { const i = e.target.closest('input.tin,input.din'); if (i) timeOpen(i); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('input.tin,input.din')) { e.preventDefault(); timeOpen(e.target); } });

// date d'une opération (jour + mois + année) : le champ garde la date 'AAAA-MM-JJ' et affiche « 21 déc. 2026 »
const dateShow = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); return m ? `${Number(m[3])} ${MOIS_C[Number(m[2]) - 1]} ${m[1]}` : ''; };
const VAL = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function wireDate(inp) {
  if (inp.__date) return; inp.__date = true;
  const nat = VAL.get.call(inp); let iso = /^\d{4}-\d\d-\d\d$/.test(nat) ? nat : (inp.getAttribute('value') || '');
  Object.defineProperty(inp, 'value', { configurable: true, get: () => iso, set: v => { iso = v || ''; VAL.set.call(inp, dateShow(iso)); } });
  inp.value = iso;
}
new MutationObserver(() => $$('input.dpin').forEach(wireDate)).observe(document.body, { childList: true, subtree: true });
function dateOpen(inp) {
  wireDate(inp);
  const t = now(), m0 = /^(\d{4})-(\d\d)-(\d\d)$/.exec(inp.value);
  const [y0, mo0, d0] = m0 ? [Number(m0[1]), Number(m0[2]), Number(m0[3])] : [t.getFullYear(), t.getMonth() + 1, t.getDate()];
  pickOpen('Date', (b, W) => {
    let d, m, y;
    const fix = () => { if (d && m && y) { const max = daysIn(y.get(), m.get()); if (d.get() > max) d.set(max, true); } };   // 31 février → 28
    const later = () => setTimeout(fix, 250);
    d = W(Wheel({ items: rwRange(1, 31), value: d0, loop: true, align: 'r', label: 'Jour', onChange: later }));
    m = W(Wheel({ items: RW_MONTHS(), value: mo0, loop: true, wide: true, label: 'Mois', onChange: later }));
    y = W(Wheel({ items: RW_YEARS(y0), value: y0, align: 'l', label: 'Année', onChange: later }));
    b.append(wheelRow([d, m, y]));
    return () => { const yy = y.get(), mm = m.get(); putVal(inp, `${yy}-${pad(mm)}-${pad(Math.min(d.get(), daysIn(yy, mm)))}`); };
  }, inp);
}
document.addEventListener('click', e => { const i = e.target.closest('input.dpin'); if (i) dateOpen(i); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('input.dpin')) { e.preventDefault(); dateOpen(e.target); } });

// fréquence « Tous les N mois / ans »
function freqOpen(st) {
  const inp = st.querySelector('input'), yrs = st.dataset.unit === 'a';
  const n0 = Math.max(1, Math.min(99, parseInt(inp.value, 10) || 1));
  pickOpen('Fréquence', (b, W) => {
    const hint = document.createElement('p'); hint.className = 'dhint';
    let n, u;
    const upd = () => { if (n && u) hint.textContent = freqLabel(u.get() === 'a' ? n.get() * 12 : n.get()); };
    n = W(Wheel({ items: rwRange(1, 99), value: n0, align: 'r', label: 'Nombre', onChange: upd }));
    u = W(Wheel({ items: [{ v: 'm', t: 'mois' }, { v: 'a', t: 'ans' }], value: yrs ? 'a' : 'm', align: 'l', label: 'Unité', onChange: upd }));
    const lbl = document.createElement('div'); lbl.className = 'rw-lbl';
    const x = document.createElement('span'); x.textContent = 'Tous les';
    lbl.append(x, wheelRow([n, u])); b.append(lbl, hint);
    return () => {
      st.dataset.unit = u.get(); putVal(inp, String(n.get()));
      const lb = st.parentElement.querySelector('.fqb span'); if (lb) lb.textContent = freqLabel(freqGet(st));
    };
  });
}
document.addEventListener('click', e => { const b = e.target.closest('.fqb'); if (b) freqOpen(b.parentElement.querySelector('.stepper')); });

// quelque chose a-t-il été tapé ou changé dans la fenêtre ?
function sheetDirty(pn) {
  return [...pn.querySelectorAll('input,textarea,select')].some(i => i.type === 'checkbox' || i.type === 'radio' ? i.checked !== i.defaultChecked
    : i.tagName === 'SELECT' ? [...i.options].some(o => o.selected !== o.defaultSelected) : i.type !== 'hidden' && i.type !== 'file' && i.value !== i.defaultValue);
}
// comme sur l'iPhone : on tire la fenêtre vers le bas (par la barre, le titre, ou partout quand elle est en haut) pour la fermer
function dragToClose(pn, bd, dirty, close, host) {
  // la fenêtre suit le doigt dès le premier mouvement vers le bas ; si le contenu est défilé, il remonte d'abord,
  // puis la fenêtre prend le relais ; au lâcher : fermeture ou retour doux selon la distance et la vitesse
  let y0 = null, x0 = 0, dy = 0, mode = null, samples = [], fromBar = false, scroller = null;
  const base = () => window.matchMedia('(min-width:700px)').matches && host.id === 'sheet' ? 'translateX(-50%) ' : '';
  const keepLift = () => host.id === 'tpov' && rwLifted ? -kbHeight() : 0;
  const place = (y, t) => {
    pn.style.transition = t ? `transform ${t}` : 'none';
    pn.style.transform = `${base()}translateY(${y + keepLift()}px)`;
    if (bd) { bd.style.transition = t ? `opacity ${t}` : 'none'; bd.style.opacity = String(Math.max(0, 1 - Math.max(0, y) / Math.max(320, pn.offsetHeight))); }
  };
  const back = () => {
    pn.style.transition = 'transform .3s cubic-bezier(.25,1.08,.5,1)'; pn.style.transform = keepLift() ? `${base()}translateY(${keepLift()}px)` : '';
    if (bd) { bd.style.transition = 'opacity .3s'; bd.style.opacity = ''; }
  };
  const scrollerOf = t => { for (let e = t; e && e !== pn; e = e.parentElement) { if (e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e; } return pn.scrollHeight > pn.clientHeight + 1 ? pn : null; };
  pn.addEventListener('touchstart', e => {
    const t = e.target;
    if (t.closest('input,textarea,select,.wheel,.wheels,.rw,.seg.accs,.cells,[contenteditable]') || pn.closest('.discard') || e.touches.length > 1) { y0 = null; return; }
    const top = pn.getBoundingClientRect().top;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; mode = null; samples = [[Date.now(), y0]];
    fromBar = y0 - top < 64 && !t.closest('button,a');
    scroller = fromBar ? null : scrollerOf(t);
  }, { passive: true });
  pn.addEventListener('touchmove', e => {
    if (y0 === null || mode === 'no') return;
    const y = e.touches[0].clientY, x = e.touches[0].clientX;
    samples.push([Date.now(), y]); if (samples.length > 6) samples.shift();
    if (mode === null) {
      const d = y - y0, dx = x - x0;
      if (Math.abs(d) < 3 && Math.abs(dx) < 3) return;
      if (Math.abs(dx) > Math.abs(d)) { mode = 'no'; return; }
      const atTop = !scroller || scroller.scrollTop <= 0;
      if (d > 0 && atTop && !(typing() && !fromBar)) { mode = 'drag'; y0 = y; }
      else if (d < 0 && fromBar) { mode = 'drag'; y0 = y; }
      else { mode = 'scroll'; }
    }
    if (mode === 'scroll') {   // relais : le contenu est revenu tout en haut et le doigt continue vers le bas
      if (scroller && scroller.scrollTop <= 0 && y > samples[samples.length - 2][1] && !typing()) { mode = 'drag'; y0 = y; } else return;
    }
    const d = y - y0;
    dy = d >= 0 ? d : -18 * (1 - 1 / (1 + -d / 90));   // vers le haut : légère résistance, comme sur l'iPhone
    place(dy);
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (y0 === null) return;
    const was = mode; y0 = null; mode = null;
    if (was !== 'drag') return;
    const a = samples[0], b = samples[samples.length - 1];
    const v = (b[1] - a[1]) / Math.max(16, b[0] - a[0]);   // vitesse des derniers instants (px/ms)
    const h = pn.offsetHeight;
    if (dy > Math.min(160, h * .35) || (dy > 24 && v > .55)) {
      if (dirty && dirty(pn)) { back(); askDiscard(host, close); return; }
      const dur = Math.max(.2, Math.min(.32, (h - dy) / Math.max(1.2, v) / 1000));
      place(h + 40, `${dur}s cubic-bezier(.3,.6,.4,1)`);
      host.style.pointerEvents = 'none';
      setTimeout(() => { host.style.pointerEvents = ''; host.dataset.dragged = '1'; close(); delete host.dataset.dragged; }, dur * 1000 - 10);
    } else back();
  };
  pn.addEventListener('touchend', end);
  pn.addEventListener('touchcancel', () => { if (y0 !== null && mode === 'drag') back(); y0 = null; mode = null; });
}
// petite question avant de perdre ce qui a été tapé
function askDiscard(host, close) {
  if (host.querySelector('.discard')) return;
  const d = document.createElement('div'); d.className = 'discard';
  d.innerHTML = `<div class="dbox" role="alertdialog" aria-label="Abandonner ?"><b>Abandonner ?</b><p>Ce que tu as tapé ne sera pas enregistré.</p><button type="button" class="btn danger" data-yes>Abandonner</button><button type="button" class="btn" data-no>Continuer</button></div>`;
  host.append(d);
  d.querySelector('[data-yes]').addEventListener('click', () => { d.remove(); close(); });
  d.querySelector('[data-no]').addEventListener('click', () => d.remove());
}
// réduit légèrement la fenêtre si elle dépasse la hauteur de l'écran : jamais besoin de la faire défiler
function fitSheet(force) {
  // fenêtre trop haute pour l'écran : la barre, le titre et la ligne de résumé restent fixes en haut, le reste défile dessous (taille normale)
  const pn = $('#sheet .panel'); if (!pn || pn.classList.contains('tall') || (typing() && pn.contains(document.activeElement))) return;
  pn.style.zoom = '';
  // hauteur vraiment visible (dans certains cadres, innerHeight est connu en retard ou trop grand)
  const pr = document.createElement('div'); pr.style.cssText = 'position:fixed;top:0;height:100dvh;width:0;visibility:hidden'; document.body.append(pr);
  const vis = Math.min(window.innerHeight, window.visualViewport ? window.visualViewport.height : 1e9, pr.offsetHeight || 1e9); pr.remove();
  if (!force && !pn.dataset.tall && pn.scrollHeight <= vis * 0.94 + 1) return;
  const head = document.createElement('div'); head.className = 'shead';
  const body = document.createElement('div'); body.className = 'sbody';
  const kids = [...pn.children].filter(c => !c.classList.contains('grab'));
  let i = 0;
  if (kids[i] && (kids[i].tagName === 'H2' || kids[i].classList.contains('sbar'))) { head.append(kids[i]); i++; while (kids[i] && kids[i].classList.contains('sub')) { head.append(kids[i]); i++; } }
  kids.slice(i).forEach(c => body.append(c));
  pn.append(head, body); pn.classList.add('tall');
}
// même principe pour chaque page de l'accueil
// place gardée pour le clavier sur la page de saisie : la plus grande hauteur déjà vue sur cet appareil (clavier lettres + suggestions),
// sinon une estimation. La disposition ne dépend donc pas de l'ouverture du clavier : rien ne bouge quand il s'ouvre ou se ferme.
const kbReserve = () => {
  if (window.__kbTest) return window.__kbTest;
  if (FINE()) return 0;
  const seen = Number(localStorage.getItem('budget-kbh')) || 0;
  return seen > 200 ? seen : Math.round(395 + Math.max(0, (window.screen?.height || window.innerHeight) - 844) * 0.11);   // 405 sur un écran de 932, 395 sur 844
};
// la hauteur réelle du clavier, quand l'iPhone la donne : on la retient (et on replace une seule fois si elle diffère)
window.visualViewport?.addEventListener('resize', () => {
  if (FINE()) return;
  const k = Math.round((window.__baseH || window.innerHeight) - window.visualViewport.height);
  if (k < 200 || k > window.innerHeight * 0.7) return;
  const seen = Number(localStorage.getItem('budget-kbh')) || 0;
  if (k > seen + 6 || !seen) {
    const cur = kbReserve(); localStorage.setItem('budget-kbh', String(k));
    // plus grand que prévu : on replace tout de suite (Ajouter ne doit jamais être caché) ; plus petit : la place prévue suffit, rien ne bouge
    if (k > cur + 6) layoutHome();
  }
});
function layoutHome() {
  const p1 = $('.home.p1'), stage = $('#stage'); if (!p1 || !stage) return;
  if (isDesk()) { stage.style.height = ''; stage.style.zoom = ''; return; }
  const pg = p1.parentElement, top = pg.getBoundingClientRect().top, pgH = pg.clientHeight;
  if (!pgH) return;
  // hauteur de l'écran sans clavier (si l'iPhone raccourcit la fenêtre pendant la saisie, on garde la hauteur d'avant)
  const typing = document.activeElement?.matches?.('input, textarea');
  const vh = typing && window.__baseH ? window.__baseH : (window.__baseH = window.innerHeight);
  const kb = kbReserve(), H = Math.max(240, Math.min(pgH, vh - kb - 10 - top));
  stage.style.zoom = 1; stage.style.height = H + 'px'; stage.classList.remove('tight');
  for (const v of ['--gt', '--ga', '--gm', '--gb']) stage.style.setProperty(v, '0px');
  const need = () => [...stage.children].reduce((t, c) => t + c.offsetHeight, 0);
  let n = need();
  if (H - n < 70) { stage.classList.add('tight'); n = need(); }   // peu de place : montant un peu plus petit
  // les espaces : en haut, montant → motif (petit), motif → choix (le plus grand), choix → Ajouter ; le reste en bas, au-dessus du clavier
  const W = { gt: 1.0, ga: 0.45, gm: 1.15, gb: 0.85, z: 0.55 }, C = { gt: [10, 120], ga: [8, 30], gm: [16, 110], gb: [14, 70] };
  const free = Math.max(0, H - n), sw = Object.values(W).reduce((x, y) => x + y, 0);
  let used = 0, z = 1;
  for (const [k, [lo, hi]] of Object.entries(C)) { const g = Math.min(hi, Math.max(lo, free * W[k] / sw)); stage.style.setProperty('--' + k, g.toFixed(1) + 'px'); used += g; }
  if (n + used > H) z = Math.max(0.82, H / (n + used));
  stage.dataset.kb = String(kb);
  stage.style.zoom = z.toFixed(3); stage.style.height = Math.floor(H / z) + 'px';
}
function fitPages() {
  if (isDesk()) { $$('#pager > .pg > *').forEach(m => { m.style.zoom = 1; m.style.minHeight = ''; m.classList.remove('tight'); }); return; }
  $$('#pager > .pg').forEach(pg => {
    const m = pg.firstElementChild; if (!m) return;
    m.style.zoom = 1; m.style.minHeight = ''; m.classList.remove('tight');
    if (m.classList.contains('p0')) return;
    let avail = pg.clientHeight; let h = m.scrollHeight; if (!avail) return;
    if (m.classList.contains('p1')) { m.style.minHeight = ''; layoutHome(); return; }   // la saisie a sa propre disposition
    // vraiment trop petit (ex. virement + autre date sur un petit iPhone) : on cache les épinglés le temps de la saisie
    if (h * 0.68 > avail && m.querySelector('.pins') && ($('#other:not([hidden])', m) || $('#hMv:not([hidden])', m))) { m.classList.add('tight'); h = m.scrollHeight; }
    const z = h > avail ? Math.max(0.68, avail / h) : 1;
    m.style.zoom = z.toFixed(3);
    m.style.minHeight = Math.floor(avail / z) + 'px';   // le reste de la hauteur se répartit entre les éléments
  });
}
window.__fit = () => fitPages();   // pour les essais (clavier simulé)
let fitT;
let lastW = window.innerWidth;
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !a.readOnly && !['checkbox', 'radio', 'button'].includes(a.type))); };
window.addEventListener('resize', () => {
  // sur iPhone (appli installée), ouvrir ou fermer le clavier change la hauteur de l'écran : on ne remet rien en page à ce moment-là,
  // sinon la fenêtre bouge sous le doigt et la case touchée ne réagit pas
  const sameW = window.innerWidth === lastW; lastW = window.innerWidth;
  if (sameW && (typing() || !$('#sheet').hidden)) return;
  clearTimeout(fitT); fitT = setTimeout(() => { if (window.__desk !== isDesk()) { window.__desk = isDesk(); if (S.ready && current.view !== 'login' && $('#sheet').hidden) return route(); } fitPages(); fitSheet(); fitRecap(); }, 120); });
// position de défilement de la page affichée (zone du tableau, sinon la page)
const scroller = () => document.querySelector('.tscroll');
const getY = () => scroller() ? scroller().scrollTop : window.scrollY;
const setY = (y, smooth) => { const sc = scroller(); (sc || window).scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' }); };
function closeSheet() {
  const s = $('#sheet');
  // elle redescend dans une copie qui ne reçoit plus rien ; la vraie est vidée tout de suite (une autre peut s'ouvrir aussitôt)
  const pn = !s.hidden && !s.dataset.dragged && phoneSheet() && $('.panel', s);
  if (pn) {
    const g = document.createElement('div'); g.id = 'sheet'; g.className = 'closing'; g.setAttribute('aria-hidden', 'true'); g.style.pointerEvents = 'none';
    g.append(pn); document.body.append(g); sheetOut(pn, () => g.remove());
  }
  s.hidden = true; s.innerHTML = '';
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();   // referme le clavier
  const pos = sheetPos; sheetPos = null;
  if (!pos || pos.view !== location.hash) return;
  // on remet la page où elle était (le clavier de l'iPhone et le tableau redessiné peuvent la déplacer)
  let touched = false; const stop = () => { touched = true; };
  const evs = ['touchstart', 'wheel', 'pointerdown', 'keydown'];
  evs.forEach(t => window.addEventListener(t, stop, { once: true, passive: true, capture: true }));
  setTimeout(() => evs.forEach(t => window.removeEventListener(t, stop, { capture: true })), 1000);
  const restore = () => { if (touched || location.hash !== pos.view || !$('#sheet').hidden) return; setY(pos.y); const tw = $('#tw'); if (tw && pos.x != null) tw.scrollLeft = pos.x; };
  restore(); requestAnimationFrame(restore); setTimeout(restore, 120); setTimeout(restore, 400);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden && !tpovOpen() && !$('#mpov')) closeSheet(); });

// bouton ± : le pavé numérique de l'iPhone n'a pas de touche « − »
document.addEventListener('click', e => {
  const b = e.target.closest('.pm'); if (!b) return;
  e.preventDefault();
  const i = b.parentElement.querySelector('input'); if (!i) return;
  const v = i.value.trim();
  i.value = /^[-−]/.test(v) ? v.replace(/^[-−]\s*/, '') : '-' + (v || '');
  i.dispatchEvent(new Event('input', { bubbles: true }));
  i.dispatchEvent(new Event('change', { bubbles: true }));
});
function segHtml(name, options, value, extra = '') {
  return `<div class="seg ${extra}" data-seg="${name}">` +
    options.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${l}</button>`).join('') + '</div>';
}
const PILL_SEL = '.seg:not(.accs):not(.pills), .vseg, #tabs';
const pillLast = new Map();   // dernière position de chaque pastille : elle part de là quand la page est redessinée
const pillKey = c => c.id || c.dataset.seg || c.className;
function syncPills() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const c of document.querySelectorAll(PILL_SEL)) {
    const on = c.querySelector(':scope > button.on'); let sp = c.querySelector(':scope > .sp');
    if (!on || !c.getClientRects().length) { if (sp) sp.style.opacity = '0'; continue; }
    c.classList.add('haspill');   // la boîte devient le repère des positions
    const r = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
    const k = pillKey(c);
    if (!sp) {
      sp = document.createElement('span'); sp.className = 'sp'; sp.setAttribute('aria-hidden', 'true');
      const from = pillLast.get(k) || r;
      sp.style.cssText = `width:${from.w}px;height:${from.h}px;transform:translate(${from.x}px,${from.y}px);transition:none`;
      c.prepend(sp); c.classList.add('haspill');
      void sp.offsetWidth;
    }
    const st = `${r.w}|${r.h}|${r.x}|${r.y}`;
    if (sp.dataset.st !== st) {
      sp.dataset.st = st; sp.style.transition = ''; sp.style.opacity = '';
      sp.style.width = r.w + 'px'; sp.style.height = r.h + 'px'; sp.style.transform = `translate(${r.x}px,${r.y}px)`;
    }
    pillLast.set(k, r);
  }
}
let pillRaf = 0;
const pillSoon = () => { if (!pillRaf) pillRaf = requestAnimationFrame(() => { pillRaf = 0; syncPills(); }); };
new MutationObserver(ms => { if (ms.some(m => m.type === 'childList' || (m.target.tagName === 'BUTTON' && m.target.parentElement?.matches?.(PILL_SEL)) || m.attributeName === 'hidden')) pillSoon(); })
  .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
window.addEventListener('resize', pillSoon);

// ---------- montants qui s'animent (chiffres qui défilent jusqu'à la valeur, 0,35 s) ----------
const NUM_SEL = '.three b, .tile .big, .mbar-main b, .card.rc .big, .rc .pg2 b, .rtot b, .rtot i, .rmini b, .rmini i, .card .big, .huge, .acc-tile b';
const numLast = new Map();
let numView = '';
// pendant qu'une page de l'accueil s'anime, une mise à jour des données attend la fin (sinon les barres repartent de zéro)
function holdPage(el, redraw) {
  const pg = el.closest('.pg');
  if (pg && pg.classList.contains('pin')) { (pg.__redo ||= new Set()).add(redraw); return true; }
  return false;
}
function pageIn(pgEl) {
  if (!pgEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  pgEl.classList.remove('pin', 'pre'); void pgEl.offsetWidth; pgEl.classList.add('pin');
  clearTimeout(pgEl.__pin); pgEl.__pin = setTimeout(() => { pgEl.classList.remove('pin'); const r = pgEl.__redo; pgEl.__redo = null; r && r.forEach(f => f()); }, 2000);
  animNums(false, pgEl);
}
const NUMF = {};
const numFmt = dec => NUMF[dec] || (NUMF[dec] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
function animNums(fresh, root) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const view = location.hash.split('/').slice(0, 2).join('/');
  if (!root && (fresh || view !== numView)) { numLast.clear(); numView = view; }
  const all = [...document.querySelectorAll(NUM_SEL)];
  all.forEach((el, i) => {
    if (root && !root.contains(el)) return;   // une page de l'accueil qui arrive : ses chiffres repartent de 0
    const txt = el.textContent, m = /([−+-]?)\s?(\d(?:[\d\u202f\u00a0 ]*\d)?)(,(\d+))?/.exec(txt);
    if (!m) return;
    const dec = m[4] ? m[4].length : 0, sign = m[1] === '−' || m[1] === '-' ? -1 : 1;
    const target = sign * Number(m[2].replace(/\D/g, '') + (dec ? '.' + m[4] : ''));
    const key = i + ':' + (el.className || el.tagName);
    const from = !root && numLast.has(key) ? numLast.get(key) : 0;
    numLast.set(key, target);
    if (from === target || el.__anim) return;
    const t0 = performance.now(), D = root ? 1100 : 350, minus = m[1] === '−' ? '−' : '-';
    const nfd = numFmt(dec);
    const fmt = v => { const a = nfd.format(Math.abs(v)); const sg = v < 0 ? minus : (m[1] === '+' && v > 0 ? '+' : ''); return txt.slice(0, m.index) + (sg ? sg + (m[0].charAt(1) === ' ' ? ' ' : '') : '') + a + txt.slice(m.index + m[0].length); };
    el.__anim = true; el.textContent = fmt(from);
    const step = now2 => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now2 - t0) / D), e = 1 - Math.pow(1 - k, root ? 4 : 3);
      if (k < 1) { el.textContent = fmt(from + (target - from) * e); requestAnimationFrame(step); }
      else { el.textContent = txt; el.__anim = false; }
    };
    requestAnimationFrame(step);
  });
}

function bindSeg(root, name, onChange) {
  const seg = $(`[data-seg="${name}"]`, root);
  const show = seg.classList.contains('accs') ? glide(seg) : () => {};
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === b));
    show(); onChange && onChange(b.dataset.v);
  });
  return {
    get: () => $('button.on', seg)?.dataset.v,
    set: v => { $$('button', seg).forEach(x => x.classList.toggle('on', x.dataset.v === String(v))); show(); }
  };
}
// liste de comptes sur une seule ligne qu'on glisse : fondu au bord s'il y a une suite, compte choisi toujours visible
function glide(seg) {
  const edges = () => { const max = seg.scrollWidth - seg.clientWidth; seg.classList.toggle('fl', seg.scrollLeft > 2); seg.classList.toggle('fr', seg.scrollLeft < max - 2); };
  const show = () => {
    const b = $('button.on', seg);
    if (b && seg.clientWidth) { const r = b.getBoundingClientRect(), w = seg.getBoundingClientRect();
      if (r.left < w.left + 4) seg.scrollLeft -= w.left + 28 - r.left; else if (r.right > w.right - 4) seg.scrollLeft += r.right - (w.right - 28); }
    edges();
  };
  seg.addEventListener('scroll', edges, { passive: true });
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!seg.isConnected) return ro.disconnect(); show(); }); ro.observe(seg); }
  requestAnimationFrame(show);
  return show;
}
function monthOptions(selected, from, to) {
  let html = '';
  for (let k = from; k <= to; k = nextK(k)) html += `<option value="${k}" ${k === selected ? 'selected' : ''}>${kLabel(k)}</option>`;
  return html;
}
/* --- petit sélecteur de mois : l'année avec deux flèches, puis les 12 mois en grille --- */
// La valeur ('YYYY-MM') est gardée dans un champ caché qui porte l'id : on la lit avec $('#id').value.
function mpHtml(id, value, min = '', max = '') {
  return `<div class="mp" data-min="${esc(min)}" data-max="${esc(max)}"><input type="hidden" id="${id}" value="${esc(value)}">
    <button type="button" class="mp-btn"><span>${esc(kLabel(value))}</span><i>▾</i></button>
    </div>`;
}
// toucher le bouton ouvre la roulette mois + année (comme le titre du tableau), dans sa propre couche :
// elle s'affiche par-dessus tout, même dans une fenêtre, et n'est jamais coupée.
function mpOpen(mp) {
  if (mp.classList.contains('mp1')) return monthOnly(mp);
  const inp = $('input', mp), min = mp.dataset.min || '', max = mp.dataset.max || '';
  const [y0, m0] = kParts(inp.value || todayK());
  pickOpen('Choisir un mois', (b, W, close, okBtn) => {
    const note = document.createElement('p'); note.className = 'mp-note'; note.hidden = true;
    let m, y;
    const cur = () => mkey(y.get(), m.get());
    const chk = () => {
      if (!m || !y) return;
      const k = cur(), off = (min && k < min) || (max && k > max);
      note.hidden = !off; note.textContent = off ? (min && k < min ? `Au plus tôt : ${kLabel(min)}` : `Au plus tard : ${kLabel(max)}`) : '';
      okBtn.disabled = !!off;
    };
    m = W(Wheel({ items: RW_MONTHS(), value: m0, loop: true, wide: true, align: 'r', label: 'Mois', onChange: chk }));
    y = W(Wheel({ items: RW_YEARS(y0), value: y0, align: 'l', label: 'Année', onChange: chk }));
    b.append(wheelRow([m, y]), note);
    return () => {
      const k = cur(); if ((min && k < min) || (max && k > max)) return false;
      inp.value = k; $('.mp-btn span', mp).textContent = kLabel(k);
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    };
  });
}
document.addEventListener('click', e => { const bt = e.target.closest('.mp .mp-btn'); if (bt) mpOpen(bt.closest('.mp')); });

function monthRange() {
  const t = todayK(); const [y] = kParts(t);
  const debut = S.profile.debut || '2027-01';
  const from = (debut < t ? debut : t).slice(0, 4) - 1 + '-01';
  return [from, `${Math.max(y, +debut.slice(0, 4)) + 3}-12`];
}

// voyant de synchro dans la barre du haut : vert = tout est enregistré en ligne, orange = en attente du réseau
function setPending(v) { if (S.pending !== v) { S.pending = v; refreshSync(); } }
function syncState() {
  if (S.mode !== 'firebase' || !S.user) return null;
  if (S.pending) return { c: 'wait', t: 'À synchroniser', d: "Des opérations sont enregistrées sur cet appareil et partiront dès que le réseau reviendra. Garde l'appli connectée d'ici là." };
  if (!S.online) return { c: 'off', t: 'Hors ligne', d: "Pas de réseau, mais tout ce qui était noté est déjà synchronisé. Tu peux continuer à noter." };
  return { c: 'ok', t: 'Synchronisé', d: 'Tout est enregistré en ligne et visible sur tes autres appareils.' };
}
function refreshSync() {
  const st = syncState();
  $$('.syncslot').forEach(h => {
    let b = h.querySelector('.sync');
    if (!st) { b?.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'sync';
      b.addEventListener('click', () => { const x = syncState(); if (x) toast(x.d); });
      h.append(b);
    }
    b.dataset.s = st.c; b.title = st.d;
    b.innerHTML = `<i></i><span>${esc(st.t)}</span>`;
  });
}

// icônes dessinées en plus (style iOS)
const SV = (d, w = 2) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
Object.assign(ICON, {
  updown: '<svg class="kar" viewBox="0 0 12 22" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="ku" d="M2.5 7.5 6 4l3.5 3.5"/><path class="kd" d="M2.5 14.5 6 18l3.5-3.5"/></g></svg>',
  plus: SV('<path d="M12 5v14M5 12h14"/>', 2.6),
  chevD: SV('<path d="m6 9 6 6 6-6"/>', 2.5),
  chevR: SV('<path d="m9 6 6 6-6 6"/>', 2.5),
  x: SV('<path d="M6 6l12 12M18 6 6 18"/>', 2.6),
  info: SV('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  home: SV('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  table: SV('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M3 15h18M9 10v10"/>'),
  chart: SV('<path d="M5 20V11M12 20V4M19 20v-6"/>', 2.4),
  repeat: SV('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'),
  star: SV('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  starF: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  clock: SV('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  swap: SV('<path d="M7 7h13l-4-4M17 17H4l4 4"/>'),
  wallet: SV('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>'),
  sun: SV('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  palette: SV('<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'),
  flag: SV('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  down: SV('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  up: SV('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  share: SV('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  phone: SV('<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>'),
  book: SV('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>'),
  user: SV('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  cal: SV('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  bank: SV('<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  cash: SV('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'),
  filter: SV('<path d="M4 7h16M7 12h10M10 17h4"/>', 2.2),
  check: SV('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2.4),
  link: SV('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4L11.4 6.2M14 10a4.5 4.5 0 0 0-6.4 0L5 12.6a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>', 2.1),
  sort: SV('<path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3"/>', 2.1),
  tools: SV('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>', 2.2),
  target: SV('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>', 2),
  spark: SV('<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14 3.5 12l6.6-2z"/>', 2),
  listck: SV('<path d="m4 6.5 1.6 1.6L8.5 5M4 12.5l1.6 1.6 2.9-3.1M4 18.5l1.6 1.6 2.9-3.1M12 7h8M12 13h8M12 19h8"/>', 2),
  arrowUp: SV('<path d="M12 19V5M6 11l6-6 6 6"/>', 2.4)
});

/* ---------- barre d'onglets flottante (Accueil, Tableau, Récap, Récurrents) ---------- */
const isDesk = () => window.matchMedia('(min-width: 900px)').matches;
window.__desk = isDesk();
const TABS = [['', 'Accueil', 'home'], ['tableau', 'Tableau', 'table'], ['recap', 'Récap', 'chart'], ['recurrents', 'Récurrents', 'repeat'], ['outils', 'Outils', 'tools']];
const lastK = () => { const k = sessionStorage.getItem('budget-k'); return /^\d{4}-\d{2}$/.test(k || '') ? k : todayK(); };
const setLastK = k => sessionStorage.setItem('budget-k', k);
function renderTabs(view) {
  let nav = $('#tabs');
  if (!nav) { nav = document.createElement('nav'); nav.id = 'tabs'; document.body.append(nav); }
  const show = view !== 'login' && S.ready;
  nav.hidden = !show; if (!show) return;
  nav.innerHTML = `<div class="brand">Mon budget</div>` + TABS.concat([['recherche', 'Rechercher', 'search', 1], ['reglages', 'Réglages', 'gear', 1]]).map(([v, l, i, x]) => `<button type="button" data-tab="${v}" class="${(view || '') === v ? 'on' : ''} ${x ? 'dsk' : ''}">${ICON[i]}<span>${l}</span></button>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('#tabs [data-tab]'); if (!b) return;
  const v = b.dataset.tab;
  const target = v === 'tableau' ? `#/tableau/${lastK()}` : v === 'recap' ? (sessionStorage.getItem('budget-rmode') === 'y' ? `#/recap/${lastK().slice(0, 4)}` : `#/recap/${lastK()}`) : `#/${v}`;
  if (v === '' && (location.hash === '' || location.hash === '#/' || location.hash === '#')) {   // déjà sur l'accueil : retour à la page de saisie
    const pg = $('#pager'); if (pg) pg.scrollTo({ left: homeX(), behavior: 'smooth' });
    setY(0, true);
    return;
  }
  if (location.hash === target) { setY(0, true); return; }
  NAVS.tab = true;   // un onglet ouvre toujours sa page depuis le début (Accueil = page de saisie)
  location.hash = target;
});
// retour en arrière (geste du bord gauche de l'iPhone, bouton retour) : on revient là où on était,
// même page de l'accueil, même position. Un onglet ou un lien repart du début.
const NAVS = { stack: [], pos: {}, prev: null, tab: false };
const homeX = () => { const pg = $('#pager'); return pg ? (window.__homeIdx || 0) * pg.clientWidth : 0; };
const normHash = h => (!h || h === '#' || h === '#/') ? '#/' : h;

function topBar(title, opts = {}) {
  return `<header class="top big"><div class="tt"><h1 class="large">${esc(title)}</h1></div><div class="acts">${opts.close ? `<a href="${opts.close === true ? '#/' : opts.close}" class="icb" aria-label="Fermer">${ICON.x}</a>` : ''}${opts.extra || ''}</div></header>${banner()}`;
}

/* ---------- titre de mois : glisser = suivant / précédent, toucher = roulette ---------- */
function bindSwipe(el, slide, tap, zone = el) {
  const name = () => el.querySelector('.large');
  let x0 = null, y0 = 0, t0 = 0, moved = false, swiped = 0, lastDx = 0;
  const reset = () => { const n = name(); if (!n) return; n.style.transition = ''; n.style.transform = ''; n.style.opacity = ''; };
  zone.addEventListener('touchstart', e => {
    // dans la zone élargie, les boutons, champs et listes qui se glissent gardent leur geste
    if (!el.contains(e.target) && e.target.closest('button,a,input,select,textarea,.seg,.vseg,.pop')) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); moved = false; lastDx = 0;
  }, { passive: true });
  zone.addEventListener('touchmove', e => {
    if (x0 === null) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!moved && Math.abs(dy) > Math.abs(dx)) return;
    lastDx = dx;
    if (Math.abs(dx) > 6) { moved = true; const n = name(); n.style.transition = 'none'; n.style.transform = `translateX(${dx * .6}px)`; n.style.opacity = 1 - Math.min(.7, Math.abs(dx) / 200); }
  }, { passive: true });
  zone.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0, dt = Math.max(1, Date.now() - t0); x0 = null;
    const horiz = Math.abs(dx) > Math.abs(dy) * 1.2;
    const fast = Math.abs(dx) > 24 && Math.abs(dx) / dt > 0.3;   // petit geste rapide
    const n = name(); n.style.transition = '';
    if (horiz && (Math.abs(dx) > 50 || fast)) { slide(dx < 0 ? 1 : -1); swiped = Date.now(); }
    else { reset(); if (moved) swiped = Date.now(); }
  });
  zone.addEventListener('touchcancel', () => {
    // iOS peut interrompre le geste (élan du défilement) : s'il était déjà bien horizontal, on change quand même de mois
    if (x0 !== null && moved && Math.abs(lastDx) > 40) { x0 = null; slide(lastDx < 0 ? 1 : -1); swiped = Date.now(); return; }
    x0 = null; reset();
  });
  el.addEventListener('click', () => { if (Date.now() - swiped > 250) tap(); });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); }
    if (e.key === 'ArrowRight') slide(1); if (e.key === 'ArrowLeft') slide(-1);
  });
}
// le nom du mois sort d'un côté, la nouvelle page s'affiche et le nouveau nom arrive de l'autre côté
function slideTo(el, dir, hash) {
  const n = el.querySelector('.large');
  // la nouvelle page s'affiche tout de suite et son titre arrive en glissant : aucun toucher n'est perdu pendant l'animation
  sessionStorage.setItem('budget-slide', String(dir)); location.hash = hash;
}
function slideIn(el) {
  const dir = Number(sessionStorage.getItem('budget-slide') || 0); sessionStorage.removeItem('budget-slide');
  if (!dir) return;
  const n = el.querySelector('.large');
  n.style.transition = 'none'; n.style.transform = `translateX(${dir * 60}px)`; n.style.opacity = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transition = ''; n.style.transform = ''; n.style.opacity = ''; }));
}
// roulette façon iPhone : mois + année (ou année seule)
function wheelSheet(k, yearOnly, done) {
  const [y0, m0] = kParts(k);
  pickOpen(yearOnly ? 'Choisir une année' : 'Choisir un mois', (b, W) => {
    const m = yearOnly ? null : W(Wheel({ items: RW_MONTHS(), value: m0, loop: true, wide: true, align: 'r', label: 'Mois' }));
    const y = W(Wheel({ items: RW_YEARS(y0), value: y0, align: yearOnly ? 'c' : 'l', label: 'Année' }));
    b.append(wheelRow(m ? [m, y] : [y]));
    return () => { const yy = y.get(), mm = m ? m.get() : m0; setTimeout(() => done(mkey(yy, mm)), 0); };
  });
}
function banner() {
  if (S.mode === 'local') return window.BUDGET_DEMO ? `<div class="banner">Version d'essai : rien n'est envoyé, tout reste sur cet appareil.</div>` : `<div class="banner">Mode essai : les données restent sur cet appareil (pas encore de synchro).</div>`;
  if (!S.online) return `<div class="banner off">Hors connexion : tu peux continuer à noter, tout se synchronisera au retour du réseau.</div>`;
  return '';
}

/* =========================================================
   Navigation
   ========================================================= */
let current = { view: null, update: null };
function route() {
  if (!S.ready) return;
  const nh = normHash(location.hash);
  let back = false;
  if (NAVS.prev && NAVS.prev !== nh) {
    NAVS.pos[NAVS.prev] = { y: getY(), x: $('#pager')?.scrollLeft ?? null };   // la position de la page qu'on quitte
    const st = NAVS.stack;
    if (!NAVS.tab && st.length >= 2 && st[st.length - 2] === nh) { st.pop(); back = true; }
    else { st.push(nh); if (st.length > 50) st.shift(); }
  } else if (!NAVS.stack.length) NAVS.stack.push(nh);
  if (NAVS.tab) delete NAVS.pos[nh];
  NAVS.tab = false; NAVS.prev = nh; S.navBack = back;
  closeSheet();
  if (!FINE()) dropFocus();   // changer de page libère la case active
  const h = location.hash.replace(/^#\/?/, '');
  const [view, arg] = h.split('/');
  const app = $('#app');
  const views = { '': viewHome, tableau: viewTable, recurrents: viewRecurrents, recap: viewRecap, reglages: viewSettings, recherche: viewSearch, depart: viewDepart, guide: viewGuide, notifications: viewNotifs, cumul: viewCumul, outils: viewTools };
  const fn = views[view] || viewHome;
  document.body.dataset.view = views[view] ? view || 'home' : 'home';
  if (current.view === view && app.__nav && $('[data-view]', app)) {   // même page (ex. récap) : on change juste ce qui doit changer
    app.__nav(arg);
    document.body.classList.remove('enter'); void document.body.offsetWidth; document.body.classList.add('enter');
    clearTimeout(route.ent); route.ent = setTimeout(() => document.body.classList.remove('enter'), 900);
    requestAnimationFrame(() => { animNums(true); syncPills(); });
    return;
  }
  app.__nav = null;
  current = { view, update: fn(app, arg) || null };
  document.body.classList.remove('enter'); void document.body.offsetWidth; document.body.classList.add('enter');
  clearTimeout(route.ent); route.ent = setTimeout(() => document.body.classList.remove('enter'), 900);
  requestAnimationFrame(() => { animNums(true); syncPills(); });
  timeHints(app);
  const was = back && NAVS.pos[nh];
  if (was) {
    const put = () => { const pg = $('#pager'); if (pg && was.x != null) pg.scrollTo({ left: was.x, behavior: 'instant' }); setY(was.y); };
    put(); requestAnimationFrame(put); setTimeout(put, 120);
  } else if (!S.keepScroll) window.scrollTo(0, 0);
  S.keepScroll = false;
  renderTabs(view === 'depart' || view === 'cumul' || view === 'guide' ? 'reglages' : views[view] ? view : '');
  refreshBell();
  refreshSync(); refreshHist();
  setTimeout(maybeGuide, 600);
}
function onData() {
  if (!S.ready) return;
  clearTimeout(onData.tp); onData.tp = setTimeout(() => maybeTip(), 1600);
  ensureBase();
  setTimeout(maybeOnboard, 0);
  if (current.view === null || current.view === 'login' || !$('#app [data-view]')) route();
  else { current.update && current.update(); requestAnimationFrame(() => animNums(false)); }
  refreshBell();
  refreshSync();
  clearTimeout(onData.g); onData.g = setTimeout(maybeGuide, 700);   // le guide attend que les données soient arrivées
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(maybeGuide, 700); });
// en quittant l'appli, aucune case ne reste active : au retour, l'iPhone ne rouvre pas le clavier tout seul
const dropFocus = () => { const a = document.activeElement; if (a && a !== document.body && a.matches?.('input,textarea,select,[contenteditable]')) a.blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) dropFocus(); });
window.addEventListener('pagehide', dropFocus);
window.addEventListener('blur', () => { if (!FINE()) dropFocus(); });
window.addEventListener('hashchange', route);
window.addEventListener('online', () => { S.online = true; onData(); });
window.addEventListener('offline', () => { S.online = false; onData(); });

/* =========================================================
   Accueil : la barre de saisie
   ========================================================= */
let GWK = null;   // le bouton dont la roulette est ouverte (son mot laisse la place à la roulette)
function glassWheel(anchor, items, idx, opts) {
  $('#gw')?.remove();
  const ROW = 44, n = items.length, VIS = Math.min(5, Math.max(3, 2 * n - 1)), H = VIS * ROW;
  const vv = window.visualViewport, vw = window.innerWidth, vh = vv ? vv.height : window.innerHeight, vt = vv ? vv.offsetTop : 0;
  // le mot du bouton : la roulette part de lui et revient exactement sur lui (même place, même taille)
  const wordEl = () => opts.wordEl?.() || (GWK && ($(`.knob[data-k="${GWK}"] .kt:not(.p):not(.n) .kg`) || $(`.knob[data-k="${GWK}"] .kt:not(.p):not(.n)`))) || anchor.querySelector('.kv') || anchor;
  // la taille réelle à l'écran : la page peut être légèrement réduite (zoom) pour tout faire tenir
  const zoomOf = el => { if (typeof el.currentCSSZoom === 'number') return el.currentCSSZoom; let z = 1; for (let a = el; a && a.nodeType === 1; a = a.parentElement) { const v = parseFloat(getComputedStyle(a).zoom); if (v > 0) z *= v; } return z; };
  const LEFT = opts.align === 'left';   // alignée à gauche : les mots partent du bord gauche du bouton
  const textEl = () => { const w = wordEl(); return w.querySelector?.('.kn') || w.querySelector?.('.fcn') || w; };
  const screenFS = () => { const t = textEl(); return (parseFloat(getComputedStyle(t).fontSize) || 15.5) * zoomOf(t); };
  const word = () => { const r = wordEl().getBoundingClientRect(); return [LEFT ? r.left : r.left + r.width / 2, r.top + r.height / 2]; };
  const kr = anchor.getBoundingClientRect();
  let [ax, ay] = word();
  const W = LEFT ? Math.max(120, vw - ax - 12) : Math.min(vw - 24, Math.max(kr.width + 40, 236));
  const cy = ay - (opts.hold ? 62 : 0);   // au doigt : le choix se lit au-dessus du doigt
  const top = Math.max(vt + 12, Math.min(vt + vh - H - 12, cy - H / 2));
  let left = LEFT ? ax : Math.max(12, Math.min(vw - W - 12, ax - W / 2));
  const pre = opts.pre ? `<small>${esc(opts.pre)}</small>` : '';
  const ov = document.createElement('div'); ov.id = 'gw';
  ov.innerHTML = `<div class="gwbg"></div><div class="gwpl" aria-hidden="true">${items.slice(1).map(() => '<i class="gwsep"></i>').join('')}<i class="gwmore up"></i><i class="gwmore dn"></i></div><div class="gw" role="listbox">${items.map((x, i) => `<div class="gwi ${x.c || ''}" role="option" data-i="${i}"><span>${x.dot ? `<i class="adot" style="background:${x.dot}"></i>` : ''}<b class="gwt">${esc(x.t)}</b></span></div>`).join('')}</div>`;
  document.body.append(ov);
  const gw = $('.gw', ov), rows = [...gw.children], bg = $('.gwbg', ov), pl = $('.gwpl', ov), seps = [...pl.querySelectorAll('.gwsep')], mUp = $('.gwmore.up', pl), mDn = $('.gwmore.dn', pl);
  Object.assign(gw.style, { left: left + 'px', top: top + 'px', width: W + 'px', height: H + 'px' });
  // les mots de la roulette ont la taille du mot du bouton : repliés, ils sont à l'échelle 1, donc identiques à lui
  const FS = screenFS(); let K = 18 / FS;
  gw.style.setProperty('--gwfs', FS + 'px');
  gw.style.setProperty('--gwfw', getComputedStyle(textEl()).fontWeight);   // même graisse que le mot du bouton
  const mw = Math.max(0, ...rows.map(r => r.lastChild.getBoundingClientRect().width));
  if (LEFT) { gw.classList.add('left'); if (mw > 0) K = Math.max(1, Math.min(K, (W - 6) / (mw * 1.1))); }
  else {   // centrée pile sur le mot du bouton (plus de décalage de côté), sauf si un nom ouvert sortirait de l'écran
    const room = Math.min(ax, vw - ax) - 8; if (mw > 0) K = Math.max(1, Math.min(K, room * 2 / (mw * 1.1)));   // trop large : un peu moins grand plutôt que décalé
    const need = mw * K * 1.1 / 2 + 8, cx = Math.max(need, Math.min(vw - need, ax));
    left = cx - W / 2; gw.style.left = left + 'px';
  }
  if (LEFT) {   // la pastille de la roulette a exactement la taille et l'écart de celle du bouton
    gw.classList.add('left');
  }
  { const PW = LEFT ? Math.min(vw - left + 16 - 8, Math.max(160, mw * K * 1.06 + 44)) : Math.min(vw - 24, Math.max(196, mw * K * 1.1 + 64));
    const px = LEFT ? left - 18 : Math.max(12, Math.min(vw - 12 - PW, left + W / 2 - PW / 2));
    Object.assign(pl.style, { left: px + 'px', top: (top - 8) + 'px', width: PW + 'px', height: (H + 16) + 'px' });
    pl.__x = px; pl.style.transformOrigin = `${(ax - px).toFixed(1)}px ${(ay - top + 8).toFixed(1)}px`; }
  // nom trop long : un peu plus petit, puis sur deux lignes
  if (!LEFT) rows.forEach(r => { const t = r.lastChild; if (t.scrollWidth > r.clientWidth - 24) { r.classList.add('sm'); if (t.scrollWidth > r.clientWidth - 24) r.classList.add('two'); } });
  // repliée, chaque mot a la taille du mot du bouton : il en sort et y rentre sans changer de taille
  let fit = [], offs = [];
  // repliée, le mot visé prend exactement la forme du mot du bouton : même taille, et mêmes lignes si le nom passe sur deux lignes
  let xf = -1;   // le mot visé est sur plusieurs lignes dans le bouton : fondu enchaîné au lieu d'un échange
  const MUL = [];
  const measure = (k, closing) => {
    const t = textEl(), z = zoomOf(t), ts = getComputedStyle(t), tfs = (parseFloat(ts.fontSize) || 15.5) * z;
    if (closing && rows[k] && !opts.wrapCopy) {   // même taille de police que le bouton ; l'échelle compense pour que rien ne saute au départ du repli
      const r = rows[k], f0 = parseFloat(getComputedStyle(r.querySelector('.gwt') || r.lastChild).fontSize) || 18, rf = parseFloat(getComputedStyle(r).fontSize) || f0;
      if (Math.abs(f0 - tfs) > 0.05) { r.style.fontSize = (rf * tfs / f0).toFixed(3) + 'px'; MUL[k] = f0 / tfs; }
    }
    fit = rows.map(r => tfs / (parseFloat(getComputedStyle(r.querySelector('.gwt') || r.lastChild).fontSize) || 18));
    offs = rows.map(r => { const t = r.querySelector('.gwt'), d = r.querySelector('.adot'); return t && d ? (t.offsetLeft - d.offsetLeft) / 2 : 0; });
    rows.forEach(r => { const g = r.querySelector('.gwt'); if (g) { g.style.width = g.style.whiteSpace = g.style.lineHeight = g.style.textAlign = ''; } });
    const g = rows[k]?.querySelector('.gwt'); if (!g) return;
    { const dot = wordEl().querySelector?.('.adot'); if (dot) { gw.style.setProperty('--gwdot', (dot.getBoundingClientRect().width / tfs).toFixed(4) + 'em'); gw.style.setProperty('--gwdm', ((parseFloat(getComputedStyle(dot).marginRight) || 0) * zoomOf(dot) / tfs).toFixed(4) + 'em'); } }   // en em : juste même si le nom est écrit plus petit
    const lh = parseFloat(ts.lineHeight), fs = parseFloat(ts.fontSize) || 15.5, rect = t.getBoundingClientRect();
    if (lh > 0) g.style.lineHeight = (lh / fs).toFixed(4) + 'em';   // même hauteur de ligne que le bouton
    xf = -1;
    if (!opts.wrapCopy && (t.closest?.('.kt')?.classList.contains('cut') || t.scrollWidth > t.clientWidth + 0.5)) {
      const gfs = parseFloat(getComputedStyle(g).fontSize) || FS, wb = (rect.width / (tfs / gfs)).toFixed(2) + 'px';
      Object.assign(g.style, { display: 'inline-block', verticalAlign: 'top', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', transition: 'none' });
      if (closing) {   // repli : le nom est déjà coupé, à la largeur du bouton, dès le départ
        g.style.maxWidth = wb;
      } else {         // ouverture : il part coupé, puis s'allonge
        g.style.maxWidth = wb; void g.offsetWidth;
        requestAnimationFrame(() => requestAnimationFrame(() => { g.style.transition = 'max-width .36s cubic-bezier(.2,.8,.2,1)'; g.style.maxWidth = (g.scrollWidth + 1) + 'px'; }));
      }
      return;
    }
    if (lh > 0 && rect.height > lh * z * 1.5 && !opts.wrapCopy) { xf = k; return; }
    if (lh > 0 && rect.height > lh * z * 1.5) {   // sur deux lignes dans le bouton : pareil dans la roulette
      const gfs = parseFloat(getComputedStyle(g).fontSize) || FS;
      Object.assign(g.style, { whiteSpace: 'normal', textAlign: ts.textAlign === 'left' ? 'left' : 'center', width: (rect.width / (tfs / gfs) + 0.5).toFixed(2) + 'px' });
    }
  };
  measure(idx);
  let pos = idx, cur = idx, done = false, anim = 0, s = 0, sAnim = 0, fold = null, CW = null;
  const lim = p => p < 0 ? p * 0.3 : p > n - 1 ? (n - 1) + (p - (n - 1)) * 0.3 : p;
  // s = 0 : la roulette est repliée sur le mot du bouton ; s = 1 : ouverte. Seuls les mots bougent, aucun fond.
  // l'état d'un mot pour une ouverture sv (0 à 1) et une position pv de la roulette
  const rowAt = (i, sv, pv) => {
    const d = i - pv, ad = Math.abs(d);
    if (ad > (VIS + 1) / 2) return { o: 0, tf: null };
    const c0 = ay - top, x0 = LEFT ? 0 : ax - (left + W / 2), c = c0 + (H / 2 - c0) * sv, dx = x0 * (1 - sv);
    const o = Math.max(0, 1 - ad * 0.34) * (ad < 0.5 ? 1 : Math.max(0, Math.min(1, (sv - 0.45) / 0.55)));
    const sc = (fit[i] || 1) * (1 - sv) + K * (MUL[i] || 1) * (1 + 0.1 * Math.max(0, 1 - ad) - Math.min(ad, 3) * 0.05) * sv;
    const ox = !LEFT && offs[i] ? offs[i] * ((fit[i] || 1) - sc) : 0;
    let tx = dx + ox;
    if (CW && CW[i]) {   // repli : le début du mot (la pastille) rejoint sa place plus tôt que le reste ; plus de glissement de côté à l'arrivée
      const sc1 = K * (MUL[i] || 1) * (1 + 0.1 * Math.max(0, 1 - ad) - Math.min(ad, 3) * 0.05), ox1 = offs[i] ? offs[i] * ((fit[i] || 1) - sc1) : 0;
      const Lo = ox1 - CW[i] * sc1 / 2, Lc = x0 - CW[i] * (fit[i] || 1) / 2;
      tx = Lc + (Lo - Lc) * sv * sv + CW[i] * sc / 2;
    }
    return { o, tf: `translate(${tx.toFixed(2)}px,${(c + d * ROW * sv - ROW / 2).toFixed(2)}px) scale(${sc.toFixed(4)})` };
  };
  const bgAt = sv => Math.min(1, sv * 1.15);
  // le verre : arrive après le départ des mots, repart avant qu'ils rentrent dans la bulle
  const plEdge = (sv, pv) => { const c0 = ay - top, c = c0 + (H / 2 - c0) * sv;
    return [Math.max(0, c - pv * ROW * sv - ROW / 2) - 8, Math.min(H, c + (n - 1 - pv) * ROW * sv + ROW / 2) + 8]; };
  const plAt = (sv, pv) => { const o = Math.max(0, Math.min(1, (sv - 0.18) / 0.62)), [t, b] = plEdge(sv, pv);
    return { o, tf: `scale(${(0.9 + 0.1 * Math.min(1, sv)).toFixed(4)})`, y: top + t, h: Math.max(ROW, b - t), or: `${(ax - pl.__x).toFixed(1)}px ${(ay - top - t).toFixed(1)}px` }; };
  // un trait entre deux choix, qui défile avec eux
  const sepAt = (i, sv, pv) => {
    const d = i + 0.5 - pv, ad = Math.abs(d), c0 = ay - top, c = c0 + (H / 2 - c0) * sv;
    const o = ad > (VIS - 1) / 2 + 0.05 ? 0 : Math.max(0, 1 - ad * 0.25);
    return { o, tf: `translateY(${(c + d * ROW * sv - plEdge(sv, pv)[0]).toFixed(2)}px)` };
  };
  const R = (VIS - 1) / 2, more = () => { mUp.classList.toggle('on', pos > R + 0.4); mDn.classList.toggle('on', (n - 1) - pos > R + 0.4); };
  const paint = () => {
    bg.style.opacity = bgAt(s).toFixed(3);
    { const p = plAt(s, pos); pl.style.opacity = p.o.toFixed(3); pl.style.transform = p.tf; pl.style.top = p.y.toFixed(2) + 'px'; pl.style.height = p.h.toFixed(2) + 'px'; pl.style.transformOrigin = p.or; }
    seps.forEach((e, i) => { const st = sepAt(i, s, pos); e.style.opacity = st.o.toFixed(3); e.style.transform = st.tf; });
    more();
    for (let i = 0; i < n; i++) {
      const r = rows[i], st = rowAt(i, s, pos);
      if (!st.tf) { r.style.opacity = 0; r.style.visibility = 'hidden'; continue; }
      r.style.visibility = ''; r.style.opacity = st.o.toFixed(3); r.style.transform = st.tf;
    }
    const k = Math.max(0, Math.min(n - 1, Math.round(pos)));
    if (k !== cur) { cur = k; navigator.vibrate?.(4); rows.forEach((r, i) => r.classList.toggle('on', i === k)); }
  };
  rows[idx]?.classList.add('on');
  const spread = (to, ms, then) => {
    cancelAnimationFrame(sAnim); const from = s, t0 = performance.now();
    const f = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4); s = from + (to - from) * e; paint(); if (k < 1) sAnim = requestAnimationFrame(f); else then && then(); };
    sAnim = requestAnimationFrame(f);
  };
  // ouverture et repli : calculés d'avance image par image, puis joués par le moteur d'animation du navigateur.
  // Ils restent fluides même si la page a du travail au même moment (redessiner un bouton, etc.).
  const ease = k => 1 - Math.pow(1 - k, 4);
  const settle = k => { const f = x => 1 - (1 + 6 * x) * Math.exp(-6 * x); return f(k) / f(1); };
  const foldTo = (to, ms, pT, then, ez = ease) => {
    stopFold();
    const from = s, pF = pos, N = 24, t0 = performance.now();
    const kf = rows.map(() => []), bk = [], pk = [], sk = seps.map(() => []);
    if (to === 0) { mUp.classList.remove('on'); mDn.classList.remove('on'); }
    for (let j = 0; j <= N; j++) {
      const k = j / N, e = ez(k), sv = from + (to - from) * e, pv = pT == null ? pF : pF + (pT - pF) * e;
      rows.forEach((r, i) => { const st = rowAt(i, sv, pv); let o = st.o; if (i === xf) o *= to === 0 ? (k < 0.62 ? 1 : Math.max(0, 1 - (k - 0.62) / 0.3)) : Math.min(1, k / 0.3);
        kf[i].push({ offset: k, opacity: o, transform: st.tf || 'translate(0,-999px)' }); });
      bk.push({ offset: k, opacity: bgAt(sv) });
      const p = plAt(sv, pv); pk.push({ offset: k, opacity: p.o, transform: p.tf, top: p.y.toFixed(2) + 'px', height: p.h.toFixed(2) + 'px', transformOrigin: p.or });
      seps.forEach((e, i) => { const st = sepAt(i, sv, pv); sk[i].push({ offset: k, opacity: st.o, transform: st.tf }); });
    }
    rows.forEach((r, i) => { if (kf[i].some(f => f.opacity > 0)) r.style.visibility = ''; });
    const anims = rows.map((r, i) => r.animate(kf[i], { duration: ms, easing: 'linear', fill: 'forwards' }));
    anims.push(pl.animate(pk, { duration: ms, easing: 'linear', fill: 'forwards' }));
    seps.forEach((e, i) => anims.push(e.animate(sk[i], { duration: ms, easing: 'linear', fill: 'forwards' })));
    anims.push(bg.animate(bk, { duration: ms, easing: 'linear', fill: 'forwards' }));
    const me = fold = { anims, t0, ms, from, to, pF, pT, ez };
    if (xf >= 0) {   // le mot du bouton (sur deux lignes) s'efface au départ / revient à l'arrivée, en même temps
      const src = $$('.gwsrc'); src.forEach(e => e.classList.add('gwxf'));
      if (to === 1) { src.forEach(e => e.classList.add('gwxo')); requestAnimationFrame(() => requestAnimationFrame(() => src.forEach(e => e.classList.remove('gwxo')))); }
      else setTimeout(() => { if (fold === me) $$('.gwsrc').forEach(e => e.classList.add('gwx')); }, ms * 0.62);
    }
    anims[anims.length - 1].finished.then(() => {
      if (fold !== me) return;
      fold = null; s = to; if (pT != null) pos = pT;
      if (then) return then();
      paint(); anims.forEach(a => a.cancel());   // la dernière image devient l'état normal, sans rien changer à l'écran
    }).catch(() => { /* annulée */ });
  };
  // un geste pendant l'ouverture : on reprend la main exactement où en est l'animation, puis on finit en douceur
  const stopFold = () => {
    if (!fold) return; const f = fold; fold = null;
    const e = f.ez(Math.min(1, (performance.now() - f.t0) / f.ms));
    s = f.from + (f.to - f.from) * e; if (f.pT != null) pos = f.pF + (f.pT - f.pF) * e;
    paint(); f.anims.forEach(a => a.cancel());
  };
  const takeOver = () => { if (!fold) return; const opening = fold.to === 1; stopFold(); if (opening && s < 1) spread(1, Math.max(140, 380 * (1 - s))); };
  paint();
  document.body.classList.add('gwon');
  foldTo(1, 380);
  const glide = (to, ms, then) => {
    takeOver(); cancelAnimationFrame(anim); const from = pos, t0 = performance.now();
    const f = now2 => { const k = Math.min(1, (now2 - t0) / ms), e = 1 - Math.pow(1 - k, 3); pos = from + (to - from) * e; paint(); if (k < 1) anim = requestAnimationFrame(f); else { anim = 0; then && then(); } };
    anim = requestAnimationFrame(f);
  };
  const close = pick => {
    if (done) return; done = true; cancelAnimationFrame(anim); cancelAnimationFrame(sAnim); stopFold();
    const wasGliding = !!anim;
    if (pick != null && pick !== idx) opts.onPick(pick);
    let pT = Math.max(0, Math.min(n - 1, pick != null ? pick : wasGliding ? tgt : Math.round(pos)));
    if (pick == null) { if (items[pT].defer) pT = calm(pT); if (pT !== live) { live = pT; idx = pT; opts.onPick(pT); } }   // ce qui rentre dans la bulle est ce qui est enregistré
    opts.redraw?.();   // le travail de la page d'abord (redessiner le bouton), avant que quoi que ce soit ne bouge
    measure(pT, 1); [ax, ay] = word();   // le mot a pu changer : la roulette se replie exactement sur lui, à sa taille
    document.body.classList.remove('gwon');
    $$('.gwsrc').forEach(k => k.classList.add('gwback'));   // la bulle revient pendant que le mot rentre
    ov.dataset.closing = '1';
    ov.style.pointerEvents = 'none';   // pendant qu'elle se replie, le doigt atteint déjà les boutons
    // arrivée : le mot de la roulette est pile sur celui du bouton, on échange les deux dans la même image
    const fin = () => {
      cancelAnimationFrame(sAnim); if (fold) { fold.anims.forEach(a => a.cancel()); fold = null; } if (!ov.isConnected) return; GWK = null;
      const src = $$('.gwsrc'); src.forEach(k => { k.classList.add('gwland'); k.classList.remove('gwsrc', 'gwback', 'gwx', 'gwxf', 'gwxo'); });
      ov.remove(); void document.body.offsetHeight;
      requestAnimationFrame(() => src.forEach(k => k.classList.remove('gwland')));
      opts.onClose?.();
    };
    ov.__finish = fin;
    CW = LEFT ? null : rows.map(r => r.querySelector(':scope>span')?.offsetWidth || 0);
    foldTo(0, 460, pT, fin, settle);
  };
  const opened = performance.now();
  // au doigt (rester appuyé) : on glisse sans lever le doigt, on relâche = choisi
  const DRAG = 30;
  let onK = idx, onT = performance.now();
  const api = {
    move(y) { if (done) return; takeOver(); cancelAnimationFrame(anim); pos = lim(idx - (y - opts.y0) / DRAG); paint(); const r = Math.round(pos); if (r !== onK) { onK = r; onT = performance.now(); } },
    release() {
      let k = Math.max(0, Math.min(n - 1, Math.round(pos)));
      if (items[k].defer && performance.now() - onT < 450) k = calm(k);   // relâché en passant : « Autre date » seulement si on s'y est arrêté
      ov.dataset.closing = '1'; ov.style.pointerEvents = 'none';
      close(k);
    }
  };
  // ouverte par un simple toucher : défiler (les mots suivent le doigt), toucher un choix, toucher à côté = fermer
  let d = null, live = idx;
  let tgt = idx;   // le choix visé (plusieurs flèches ou crans de molette à la suite)
  const calm = k => !items[k]?.defer ? k : (k + 1 < n && !items[k + 1].defer ? k + 1 : k - 1);   // le choix voisin, si on arrive sur « Autre date » sans le vouloir
  const pick = (k, fling) => { k = Math.max(0, Math.min(n - 1, k)); if (fling) k = calm(k); tgt = k; glide(k, 220, () => { if (k !== live && !items[k].defer) { live = k; opts.onPick(k); idx = k; } }); };   // « Autre date » : seulement quand on le choisit vraiment
  ov.addEventListener('pointerdown', e => {
    if (opts.hold && !done && performance.now() - opened < 400) return;
    e.preventDefault();
    if (!gw.contains(e.target) && !pl.contains(e.target)) { d = { out: true }; return; }
    takeOver(); cancelAnimationFrame(anim); d = { y0: e.clientY, p0: pos, moved: false, s: [[performance.now(), e.clientY]] };
    try { ov.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
  });
  ov.addEventListener('pointermove', e => {
    if (!d || d.out) return; const dy = e.clientY - d.y0; if (Math.abs(dy) > 5) d.moved = true;
    d.s.push([performance.now(), e.clientY]); if (d.s.length > 5) d.s.shift();
    pos = lim(d.p0 - dy / ROW); paint();
  });
  ov.addEventListener('pointerup', e => {
    const D = d; d = null; if (!D) return;
    if (D.out) { if (performance.now() - opened > 350) { cancelAnimationFrame(anim); close(null); } return; }
    if (!D.moved) { const k = s < 0.9 ? Math.round(pos) : Math.round(pos + (e.clientY - (top + H / 2)) / ROW); if (k < 0 || k > n - 1) return; if (k === Math.round(pos)) { cancelAnimationFrame(anim); return close(items[k].defer ? k : null); } return items[k].defer ? glide(k, 220, () => close(k)) : pick(k); }
    const [t0, y0] = D.s[0], v = (D.s[D.s.length - 1][1] - y0) / Math.max(1, performance.now() - t0);
    pick(Math.round(lim(pos - v * 140 / ROW)), true);
  });
  ov.addEventListener('wheel', e => { e.preventDefault(); if (opts.hold) return; d = null; pick(tgt + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });
  ov.addEventListener('contextmenu', e => e.preventDefault());
  if (!opts.hold) {
    gw.tabIndex = -1; if (FINE()) gw.focus({ preventScroll: true });   // téléphone : le clavier ouvert reste ouvert
    const onKey = e => {
      if (done) return document.removeEventListener('keydown', onKey, true);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); pick(tgt + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); const k = tgt; cancelAnimationFrame(anim); close(items[k]?.defer ? k : k === live ? null : k); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); }
    };
    document.addEventListener('keydown', onKey, true);
  }
  return api;
}

/* =========================================================
   Outils (5e onglet) : Analyser, Objectifs, Et si ?
   Objectifs gardés dans comptes._opt.obj (déjà permis par les règles) ;
   une dépense comptée dans un objectif porte son identifiant (op.g).
   ========================================================= */
var OBJS = (k = todayK()) => Object.entries(S.profile.comptes?._opt?.obj || {})
  .filter(([, o]) => o && o.n && (o.from || '0000-00') <= k).map(([id, o]) => ({ id, ...o })).sort((a, b) => (a.c || 0) - (b.c || 0));
var objSave = patch => Promise.resolve(store.applyRaw('p', null, { comptes: { _opt: { obj: patch } } }));
var objOps = (id, k = todayK()) => Object.entries(S.months[k]?.ops || {}).filter(([, o]) => o.g === id && !o.pr && o.v < 0).map(([oid, o]) => ({ oid, ...o })).sort((a, b) => a.j - b.j || a.c - b.c);
var objSpent = (id, k) => objOps(id, k).reduce((s, o) => s - o.v, 0);
var objLine = (o, k) => { const s = objSpent(o.id, k), r = o.max - s; return `${money(s)} sur ${money(o.max)}`.replace(/ (?=€)/g, '\u00a0') + (r >= 0 ? ` · il reste ${money(r)}` : ` · ${money(-r)} de trop`); };
// le motif tapé a déjà été compté dans un objectif (ou a servi à le créer) : il est proposé tout seul
function objMatch(m, k0 = todayK()) {
  m = (m || '').trim().toLowerCase(); if (!m) return '';
  const ob = OBJS(k0); if (!ob.length) return '';
  const hit = ob.find(o => (o.mots || []).includes(m)); if (hit) return hit.id;
  for (let k = k0, i = 0; i < 3; i++, k = prevK(k)) for (const o of Object.values(S.months[k]?.ops || {})) if (o.g && (o.m || '').trim().toLowerCase() === m && ob.some(x => x.id === o.g)) return o.g;
  return '';
}
var dayTxt = (k, j) => { const [y, m] = kParts(k); return `${cap(JOURS_C[wday(y, m, j)])} ${j} ${MOIS[m - 1].toLowerCase()}`; };
var toolHead = (title, back, extra = '') => `<header class="top big"><div class="tt">${back ? `<a href="#/outils" class="back">${ICON.chevR}<span>Outils</span></a>` : ''}<h1 class="large">${esc(title)}</h1></div><div class="acts"><span class="syncslot"></span>${extra}</div></header>${banner()}`;
// dépenses (sign -1) ou gains (1) réellement comptés dans le mois : opérations et récurrents passés, sans les mouvements entre comptes
function toolItems(k, sign, fut) {
  return monthOps(k, true).filter(o => !MOVE(o.p) && (fut || (!o.pr && !o.fut)) && Math.sign(o.v) === sign)
    .map(o => ({ id: o.id, m: o.m || 'Sans motif', v: Math.abs(o.v), j: o.j, rec: o.kind === 'rec', dot: accOn() ? accColor(accOf(o)) : '', g: o.g, fut: !!(o.pr || o.fut), pr: !!o.pr, l: o.kind === 'op' ? o.l : null }))
    .reduce((out, it) => { const h = it.l && out.find(x => x.l === it.l); if (h) { h.v += it.v; if (it.id === it.l) { h.id = it.id; h.m = it.m; } } else out.push(it); return out; }, []);
}
var tRow = (k, it, on) => `<button type="button" class="trow ${on ? 'on' : ''} ${it.fut ? 'fut' : ''}" data-tid="${esc(it.id)}" aria-pressed="${on}"><span class="ttx"><b>${esc(it.m)}</b><span>${it.dot ? `<i class="adot" style="background:${it.dot}"></i>` : ''}${esc(dayTxt(k, it.j))}${it.pr ? ' · prévu' : it.fut ? ' · à venir' : it.rec ? ' · récurrent' : ''}</span></span><span class="tv">${esc(money(it.v))}</span></button>`;
// le symbole € suit toujours le montant tapé (ou l'exemple gris quand la case est vide)
function eurIn(inp) {
  if (!inp || inp.parentElement.classList.contains('eurw')) return;
  const w = document.createElement('span'); w.className = 'eurw'; inp.before(w); w.append(inp);
  const e = document.createElement('span'); e.className = 'eur'; e.textContent = '€'; w.append(e);
  const cv = eurIn.cv || (eurIn.cv = document.createElement('canvas').getContext('2d'));
  const upd = () => {
    const cs = getComputedStyle(inp); e.style.font = cs.font; e.style.lineHeight = cs.lineHeight;
    cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const x = inp.offsetLeft + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth || 0) + cv.measureText(inp.value || inp.placeholder).width;
    e.style.left = Math.round(x + 4) + 'px'; e.classList.toggle('ph', !inp.value);
  };
  inp.addEventListener('input', upd); requestAnimationFrame(upd);
}
function monthOnly(mp) {
  const inp = $('input', mp), lo0 = mp.dataset.min || '', hi0 = mp.dataset.max || '';
  const back = (k, n) => { let [y, m] = kParts(k); m -= n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return mkey(y, m); };
  const lo = lo0 || back(hi0 || todayK(), 60), hi = hi0 || back(lo, -35);
  const items = []; for (let k = lo; k <= hi; k = nextK(k)) items.push({ v: k, t: kLabel(k) });
  let v0 = inp.value || mp.dataset.start || todayK(); if (v0 < lo) v0 = lo; if (v0 > hi) v0 = hi;
  pickOpen('Choisir un mois', (b, W) => {
    const w = W(Wheel({ items, value: v0, wide: true, label: 'Mois' }));
    b.append(wheelRow([w]));
    return () => { const k = w.get(); inp.value = k; const sp = $('.mp-btn span', mp); if (sp) sp.textContent = kLabel(k); inp.dispatchEvent(new Event('change', { bubbles: true })); };
  });
}
var TL = { k: null, sign: -1, desc: true, sel: new Set(), wi: 'dep', wsel: new Set(), wrec: new Set(), buy: '', bk: null, ok: null };

function viewTools(app, arg) {
  if (arg === 'analyser') return viewAnalyse(app);
  if (arg === 'objectifs') return viewObjs(app);
  if (arg === 'etsi') return viewWhatIf(app);
  const draw = () => {
    const k = todayK(), ob = OBJS(k), mo = MOIS[kParts(k)[1] - 1].toLowerCase();
    app.innerHTML = `<div data-view="outils" class="scr tools tmain">${toolHead('Outils', false)}
      <div class="list">
        <a class="row" href="#/outils/analyser">${ico('#007AFF', 'listck')}<span class="in"><span class="tx"><b>Analyser</b><span>Touche des dépenses, vois leur total</span></span><span class="chev">${ICON.chevR}</span></span></a>
        <a class="row" href="#/outils/objectifs">${ico('#34C759', 'target')}<span class="in"><span class="tx"><b>Objectifs</b><span>Un maximum par mois pour ce que tu choisis</span></span><span class="chev">${ICON.chevR}</span></span></a>
        <a class="row" href="#/outils/etsi">${ico('#FF9500', 'spark')}<span class="in"><span class="tx"><b>Et si ?</b><span>Teste une idée sans rien changer à tes chiffres</span></span><span class="chev">${ICON.chevR}</span></span></a>
      </div>
      ${ob.length ? `<div class="secth">Objectifs de ${mo}</div><div class="list objl">${ob.map(o => objRow(o, k)).join('')}</div>` : ''}
    </div>`;
  };
  app.addEventListener('click', e => { const r = e.target.closest('[data-obj]'); if (r) objSheet(r.dataset.obj); });
  draw(); return draw;
}
function objRow(o, k) {
  const s = objSpent(o.id, k), pc = Math.min(1, s / Math.max(1, o.max)), st = s > o.max ? 'over' : pc >= 0.8 ? 'near' : '';
  return `<button type="button" class="row objr ${st}" data-obj="${esc(o.id)}"><span class="in"><span class="tx"><b>${esc(o.n)}</b><span>${esc(objLine(o, k))}</span><span class="obar"><i style="width:${(pc * 100).toFixed(1)}%"></i></span></span><span class="chev">${ICON.chevR}</span></span></button>`;
}

/* ---------- Analyser ---------- */
function viewAnalyse(app) {
  if (!TL.k) TL.k = todayK();
  const debut = S.profile.debut || '2027-01';
  const draw = () => {
    const k = TL.k, all = toolItems(k, TL.sign, true), nf = all.filter(i => i.fut).length, items = (TL.fut ? all : all.filter(i => !i.fut)).sort((a, b) => TL.desc ? b.v - a.v : a.v - b.v);
    for (const id of [...TL.sel]) if (!items.some(i => i.id === id)) TL.sel.delete(id);
    const mo = MOIS[kParts(k)[1] - 1].toLowerCase();
    app.innerHTML = `<div data-view="outils" class="scr tools an">${toolHead('Analyser', true)}
      <div class="tbar">${mpHtml('tK', k, debut < k ? debut : k, todayK()).replace('class="mp"', 'class="mp mp1"')}${segHtml('tS', [[-1, 'Dépenses'], [1, 'Gains']], TL.sign, 'mini')}</div>
      <div class="tbar2"><span>${items.length} ${TL.sign < 0 ? 'dépense' : 'gain'}${items.length > 1 ? 's' : ''} en ${mo}${TL.fut && nf ? `, dont ${nf} à venir` : ''}</span><button type="button" class="tsort" id="tSort">${TL.desc ? 'Plus grands d’abord' : 'Plus petits d’abord'}${ICON.updown}</button></div>
      ${nf ? `<div class="tbar3"><button type="button" class="tfut ${TL.fut ? 'on' : ''}" id="tFut" aria-pressed="${!!TL.fut}">${TL.fut ? `Masquer ce qui est à venir` : `Voir aussi ce qui est à venir (${nf})`}</button></div>` : ''}
      ${items.length ? `<div class="list tlist">${items.map(it => tRow(k, it, TL.sel.has(it.id))).join('')}</div>` : `<div class="nempty small"><p>Aucun${TL.sign < 0 ? 'e dépense' : ' gain'} en ${mo}.</p></div>`}
      <div class="tsum" id="tSum"></div>
    </div>`;
    sum(items);
    $('#tK', app).addEventListener('change', e => { TL.k = e.target.value; TL.sel.clear(); draw(); });
    bindSeg(app, 'tS', v => { TL.sign = Number(v); TL.sel.clear(); draw(); });
    $('#tSort', app).addEventListener('click', () => { TL.desc = !TL.desc; draw(); });
    $('#tFut', app)?.addEventListener('click', () => { TL.fut = !TL.fut; if (!TL.fut) for (const i of all) if (i.fut) TL.sel.delete(i.id); draw(); });
    $$('.trow', app).forEach(r => r.addEventListener('click', () => {
      const id = r.dataset.tid, on = !TL.sel.has(id); on ? TL.sel.add(id) : TL.sel.delete(id);
      r.classList.toggle('on', on); r.setAttribute('aria-pressed', on); sum(items);
    }));
  };
  function sum(items) {
    const box = $('#tSum', app); if (!box) return;
    const pick = items.filter(i => TL.sel.has(i.id)), tot = pick.reduce((s, i) => s + i.v, 0), all = items.reduce((s, i) => s + i.v, 0);
    const word = TL.sign < 0 ? 'dépense' : 'gain';
    if (!pick.length) { box.className = 'tsum idle'; box.innerHTML = `<p class="tsh">Touche des lignes pour les additionner.</p>`; return; }
    const pc = all ? Math.round(tot / all * 100) : 0;
    box.className = 'tsum';
    box.innerHTML = `<div class="tsl"><b>${pick.length} ${word}${pick.length > 1 ? 's' : ''} : <span class="tst">${esc(money(tot))}</span></b>
        <span>${pc} % de tes ${word}s du mois · à ce rythme, ${esc(money(tot * 12))} par an</span></div>
      <div class="tsa"><button type="button" class="tclr" id="tClr">Tout désélectionner</button>${TL.sign < 0 ? '<button type="button" class="vpill tobj" id="tObj">En faire un objectif</button>' : ''}</div>`;
    $('#tClr', box).addEventListener('click', () => { TL.sel.clear(); $$('.trow.on', app).forEach(r => { r.classList.remove('on'); r.setAttribute('aria-pressed', false); }); sum(items); });
    $('#tObj', box)?.addEventListener('click', () => objNew(pick, TL.k));
  }
  draw();
  return () => { if (!$('#sheet') || $('#sheet').hidden) draw(); };
}

/* ---------- créer / voir un objectif ---------- */
function objNew(pick = [], k = todayK()) {
  const tot = pick.reduce((s, i) => s + i.v, 0), names = [...new Set(pick.map(i => i.m.trim()))];
  const lower = [...new Set(pick.map(i => i.m.trim().toLowerCase()))];
  const sugName = names.length === 1 && names[0] !== 'Sans motif' ? names[0] : '';
  const sugMax = tot ? Math.max(5, Math.floor(tot * 0.8 / 500) * 5) : '';
  const tk = todayK(), canNow = k === tk && pick.some(i => !i.rec), nOps = pick.filter(i => !i.rec).length;
  let other = '';
  const mLabel = x => { const [y, m] = kParts(x); return `${MOIS[m - 1]}${y !== Number(tk.slice(0, 4)) ? ' ' + y : ''}`; };
  openSheet(`<h2>Nouvel objectif</h2>
    ${pick.length ? `<p class="sub">${pick.length} dépense${pick.length > 1 ? 's' : ''} sélectionnée${pick.length > 1 ? 's' : ''} : ${esc(money(tot))}</p>` : ''}
    <div class="form objf">
      <label class="ofl"><span>Nom</span><input id="oN" type="text" value="${esc(sugName)}" placeholder="Repas livrés, sorties…" maxlength="40"></label>
      <label class="ofl"><span>Maximum par mois</span><input id="oM" type="text" inputmode="decimal" value="${sugMax}" placeholder="50"></label>
      <div class="ofl"><span>Commence</span>${segHtml('oF', [['now', 'Ce mois-ci'], ['other', 'Choisir un mois']], 'now', 'ofs')}</div>
    </div>
    <p class="hint" id="oH"></p>
    <div class="err" id="oErr"></div>
    <div class="btnrow"><button class="btn" data-close>Annuler</button><button class="btn primary" id="oOk">Créer</button></div>`, p => {
    const n = $('#oN', p), m = $('#oM', p); eurIn(m);
    const hint = v => { $('#oH', p).textContent = v === 'now' ? `Il compte dès maintenant${canNow ? `, avec ${nOps > 1 ? `les ${nOps} dépenses sélectionnées` : 'la dépense sélectionnée'}` : ''}, puis repart à zéro le 1er de chaque mois.` : `Il compte à partir du 1er ${mLabel(other).toLowerCase()}, puis repart à zéro chaque mois.`; };
    // « autre mois » : la roulette mois + année habituelle (un objectif se compte par mois entier)
    const mp = document.createElement('div'); mp.className = 'mp mp1'; mp.dataset.min = nextK(tk); mp.dataset.max = (() => { let x = tk; for (let i = 0; i < 36; i++) x = nextK(x); return x; })(); mp.hidden = true;
    mp.innerHTML = `<input type="hidden" value=""><button type="button" class="mp-btn"><span></span></button>`; p.append(mp);
    $('input', mp).addEventListener('change', e => { other = e.target.value; $('[data-seg="oF"] [data-v="other"]', p).textContent = mLabel(other); hint('other'); });
    // roulette refermée sans choisir (Annuler, fond, glisser) : on revient à « Ce mois-ci »
    const pickOther = () => { mpOpen(mp); const iv = setInterval(() => { if (tpovOpen()) return; clearInterval(iv); if (!other) { fsg.set('now'); hint('now'); } }, 150); };
    const fsg = bindSeg(p, 'oF', v => { if (v === 'other') { if (other) hint('other'); pickOther(); } else hint(v); });
    hint('now');
    setTimeout(() => (sugName ? m : n).focus({ preventScroll: true }), 320);
    $('#oOk', p).addEventListener('click', () => {
      const name = n.value.trim(), max = parseAmount(m.value) || 0;
      if (!name) { $('#oErr', p).textContent = 'Donne-lui un nom.'; n.focus(); return; }
      if (!(max > 0)) { $('#oErr', p).textContent = 'Indique un maximum.'; m.focus(); return; }
      const id = 'g' + newId(), from = fsg.get() === 'now' || !other ? tk : other;
      objSave({ [id]: { n: name, max, mots: lower.filter(x => x !== 'sans motif').slice(0, 20), from, c: Date.now() } }).then(() => {
        if (from === tk && canNow) for (const i of pick) if (!i.rec) setOp(k, i.id, { g: id });
        closeSheet(); TL.sel.clear();
        toast(from === tk ? `Objectif « ${name} » créé.` : `Objectif « ${name} » créé, à partir de ${mLabel(from).toLowerCase()}.`, { label: 'Voir', fn: () => { location.hash = '#/outils/objectifs'; } });
        if (location.hash.startsWith('#/outils')) route();
      });
    });
  });
}
function objSheet(id, k = todayK()) {
  const o = OBJS(k).find(x => x.id === id) || OBJS('9999-12').find(x => x.id === id); if (!o) return;
  const started = (o.from || '0') <= k;
  const ops = started ? objOps(id, k) : [];
  const free = started ? toolItems(k, -1).filter(i => !i.rec && !i.g) .sort((a, b) => b.j - a.j) : [];
  openSheet(`<h2>${esc(o.n)}</h2><p class="sub">${started ? `${esc(kLabel(k))} · ${esc(objLine(o, k))}` : `À partir de ${esc(kLabel(o.from).toLowerCase())}`}</p>
    <div class="form objf">
      <label class="ofl"><span>Nom</span><input id="oN" type="text" value="${esc(o.n)}" maxlength="40"></label>
      <label class="ofl"><span>Maximum par mois</span><input id="oM" type="text" inputmode="decimal" value="${esc((o.max / 100).toFixed(2).replace('.', ',').replace(',00', ''))}"></label>
      <label class="ofl"><span>À partir de</span><input id="oF" class="din" type="text" readonly value="${esc(kLabel(o.from || todayK()))}"></label>
    </div>
    ${started ? `<div class="secth">Comptées ce mois-ci</div>
    ${ops.length ? `<div class="list oops">${ops.map(x => `<div class="row"><span class="in"><span class="tx"><b>${esc(x.m || 'Sans motif')}</b><span>${esc(dayTxt(k, x.j))}</span></span><span class="tv">${esc(money(-x.v))}</span><button type="button" class="orm" data-orm="${esc(x.oid)}">Retirer</button></span></div>`).join('')}</div>`
      : `<p class="hint">Aucune pour l'instant.</p>`}
    ${free.length ? `<button type="button" class="oaddb" id="oAddB">${ICON.plus}<span>Ajouter des dépenses de ${esc(MOIS[kParts(k)[1] - 1].toLowerCase())}</span></button>` : ''}` : ''}
    <div class="btnrow"><button class="btn danger" id="oDel">Supprimer</button><button class="btn primary" id="oOk">Enregistrer</button></div>`, p => {
    $$('[data-orm]', p).forEach(b => b.addEventListener('click', () => { const oid = b.dataset.orm; setOp(k, oid, { g: DEL }); b.closest('.row').remove(); toast('Retirée de l’objectif.', { label: 'Annuler', fn: () => setOp(k, oid, { g: id }) }); }));
    eurIn($('#oM', p));
    let from = o.from || todayK();
    $('#oF', p).addEventListener('click', e => { e.preventDefault(); $('#oF', p).blur(); wheelSheet(from, false, k2 => { from = k2; $('#oF', p).value = kLabel(k2); }); });
    const keep = () => ({ n: $('#oN', p).value.trim() || o.n, max: parseAmount($('#oM', p).value) || o.max, from });
    $('#oAddB', p)?.addEventListener('click', () => { const v = keep(); objSave({ [id]: v }).then(() => objAddSheet(id, v.n, free, k)); });
    $('#oOk', p).addEventListener('click', () => { objSave({ [id]: keep() }).then(() => { closeSheet(); route(); }); });
    $('#oDel', p).addEventListener('click', () => {
      const keep = { n: o.n, max: o.max, mots: o.mots || [], from: o.from, c: o.c };
      objSave({ [id]: DEL }).then(() => { closeSheet(); route(); toast(`Objectif « ${o.n} » supprimé.`, { label: 'Annuler', fn: () => objSave({ [id]: keep }).then(route) }); });
    });
  });
}
function objAddSheet(id, name, free, k) {
  const add = new Set();
  openSheet(`<h2>Ajouter à « ${esc(name)} »</h2><p class="sub">Touche les dépenses de ${esc(MOIS[kParts(k)[1] - 1].toLowerCase())} à y compter.</p>
    <div class="list tlist">${free.map(it => tRow(k, it, false)).join('')}</div>
    <div class="btnrow"><button class="btn" id="aBack">Retour</button><button class="btn primary" id="aOk" disabled>Ajouter</button></div>`, p => {
    p.dataset.tall = '1';
    const ok = $('#aOk', p);
    $$('.trow', p).forEach(r => r.addEventListener('click', () => {
      const i = r.dataset.tid; add.has(i) ? add.delete(i) : add.add(i); r.classList.toggle('on', add.has(i));
      ok.disabled = !add.size; ok.textContent = add.size ? `Ajouter (${add.size})` : 'Ajouter';
    }));
    $('#aBack', p).addEventListener('click', () => objSheet(id, k));
    ok.addEventListener('click', () => {
      for (const i of add) setOp(k, i, { g: id });
      const n = add.size; route(); objSheet(id, k);
      toast(`${n} dépense${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} à « ${name} ».`, { label: 'Annuler', fn: () => { for (const i of add) setOp(k, i, { g: DEL }); } });
    });
  });
}
function viewObjs(app) {
  const draw = () => {
    const k = todayK(), ob = OBJS(k), mo = MOIS[kParts(k)[1] - 1].toLowerCase(), k2 = nextK(k), soon = OBJS(k2).filter(o => !ob.some(x => x.id === o.id));
    const soonHtml = soon.length ? `<div class="secth">À partir de ${MOIS[kParts(k2)[1] - 1].toLowerCase()}</div><div class="list objl">${soon.map(o => `<button type="button" class="row objr" data-obj="${esc(o.id)}"><span class="in"><span class="tx"><b>${esc(o.n)}</b><span>${esc(money(o.max))} maximum par mois</span></span><span class="chev">${ICON.chevR}</span></span></button>`).join('')}</div>` : '';
    app.innerHTML = `<div data-view="outils" class="scr tools">${toolHead('Objectifs', true, `<button type="button" class="icb blue" id="oNew" aria-label="Nouvel objectif">${ICON.plus}</button>`)}
      ${ob.length ? `<div class="secth">${cap(mo)}</div><div class="list objl">${ob.map(o => objRow(o, k)).join('')}</div>
        <p class="hint">Chaque objectif repart à zéro le 1er du mois. Touche-en un pour le modifier ou voir ses dépenses.</p>${soonHtml}`
      : soon.length ? soonHtml : `<div class="nempty small">${ICON.target}<p>Pas encore d'objectif.</p><p class="sm">Coche tes dépenses dans Analyser, puis touche « En faire un objectif ».</p><a class="vpill" href="#/outils/analyser">Analyser mes dépenses</a></div>`}
    </div>`;
    $('#oNew', app).addEventListener('click', () => objNew());
  };
  app.addEventListener('click', e => { const r = e.target.closest('[data-obj]'); if (r) objSheet(r.dataset.obj); });
  draw(); return draw;
}

/* ---------- Et si ? ---------- */
function viewWhatIf(app) {
  const tk = todayK(), td = now().getDate();
  if (!TL.buys) TL.buys = [];
  if (TL.wi === 'dep') TL.wi = 'rec';
  const fc = k => forecast(k).all;
  const mName = k => { const [y, m] = kParts(k); return `${MOIS[m - 1].toLowerCase()}${y !== Number(tk.slice(0, 4)) ? ' ' + y : ''}`; };
  const plusK = (k, n) => { for (let i = 0; i < n; i++) k = nextK(k); return k; };
  const recs = () => Object.entries(S.profile.recurrents || {}).filter(([, r]) => r.v < 0 && !MOVE(r.p) && [...Array(12).keys()].some(i => recActive(r, plusK(tk, i))));
  // l'écart d'un mois s'ajoute aux mois suivants quand le prévisionnel est cumulé (réglage habituel)
  const months = (from, n, diffOf, label) => {
    let acc = 0; const out = [];
    for (let i = 0, k = from; i < n; i++, k = nextK(k)) { const d = diffOf(k); acc = fcCumul() ? acc + d : d; out.push({ k, a: fc(k), b: fc(k) + acc }); }
    return out;
  };
  const tableSheet = (title, rows, colB) => openSheet(`<h2>${esc(title)}</h2><p class="sub">Ce qu'il te resterait à la fin de chaque mois.</p>
    <div class="list wtab"><div class="wrow wh"><span></span><span>Sans rien changer</span><span>${esc(colB)}</span></div>
    ${rows.map(r => `<div class="wrow"><span>${esc(cap(mName(r.k)))}</span><span class="wa">${esc(money(r.a))}</span><span class="wb ${r.b < 0 ? 'neg' : r.b > r.a ? 'pos' : ''}">${esc(money(r.b))}</span></div>`).join('')}</div>
    <div class="btnrow"><button class="btn primary" data-close>OK</button></div>`);
  const bubble = (on, html, clearTxt, idle) => on
    ? `<div class="tsum" id="wSum"><div class="tsl">${html}</div><div class="tsa"><button type="button" class="tclr" id="wClr">${clearTxt}</button><button type="button" class="tclr" id="wTab">Mois par mois</button></div></div>`
    : `<div class="tsum idle" id="wSum"><p class="tsh">${idle}</p></div>`;
  let tab = null;
  const draw = onlySum => {
    const mode = TL.wi; let body = '', sum = '';
    if (mode === 'dep') {
      const items = toolItems(tk, -1).sort((a, b) => b.v - a.v), pick = items.filter(i => TL.wsel.has(i.id)), tot = pick.reduce((s, i) => s + i.v, 0);
      body = `<h2 class="wq">Et si je ne les avais pas faites ?</h2><p class="wsub">Sélectionne des dépenses de ${esc(mName(tk))}.</p>
        ${items.length ? `<div class="list tlist">${items.map(it => tRow(tk, it, TL.wsel.has(it.id))).join('')}</div>` : '<p class="hint">Aucune dépense ce mois-ci.</p>'}`;
      sum = bubble(pick.length, `<b>Tu aurais <span class="tst">${esc(money(tot))}</span> de plus</b><span>Fin ${esc(mName(tk))} : ${esc(money(fc(tk) + tot))} au lieu de ${esc(money(fc(tk)))}</span>`, 'Tout désélectionner', 'Sélectionne des dépenses pour voir ce qu’il te resterait.');
      tab = () => tableSheet('Sans ces dépenses', months(tk, 6, k => k === tk ? tot : 0), 'Sans ces dépenses');
    } else if (mode === 'rec') {
      const L = recs(), on = L.filter(([id]) => TL.wrec.has(id));
      const diffOf = k => on.reduce((s, [, r]) => s + (recActive(r, k) && (k > tk || recDay(r, k) > td) ? -r.v : 0), 0);
      const rows = months(tk, 12, diffOf), y = rows.reduce((s, r) => s + diffOf(r.k), 0), last = rows[rows.length - 1];
      const word = on.length === 1 ? `« ${on[0][1].m || 'ce récurrent'} »` : `ces ${on.length} récurrents`;
      body = `<h2 class="wq">Et si j'arrête un récurrent ?</h2><p class="wsub">Sélectionne ceux que tu arrêterais à partir de maintenant.</p>
        ${L.length ? `<div class="list tlist">${L.map(([id, r]) => `<button type="button" class="trow ${TL.wrec.has(id) ? 'on' : ''}" data-rid="${esc(id)}" aria-pressed="${TL.wrec.has(id)}"><span class="ttx"><b>${esc(r.m || 'Sans motif')}</b><span>${esc(cap(freqLabel(r.f || 1)))}, le ${r.j}</span></span><span class="tv">${esc(money(-r.v))}</span></button>`).join('')}</div>` : '<p class="hint">Aucun récurrent de dépense.</p>'}`;
      sum = bubble(on.length, `<b>Sans ${esc(word)} : <span class="tst">${esc(money(y))}</span> de plus en un an</b><span>Fin ${esc(mName(last.k))} : ${esc(money(last.b))} au lieu de ${esc(money(last.a))}</span>`, 'Tout désélectionner', 'Sélectionne un récurrent pour voir ce que tu garderais.');
      tab = () => tableSheet(on.length === 1 ? `Sans ${on[0][1].m || 'ce récurrent'}` : `Sans ces ${on.length} récurrents`, rows, on.length === 1 ? `Sans ${on[0][1].m || 'lui'}` : 'Sans eux');
    } else {
      const B = TL.buys, tot = B.reduce((s, b) => s + b.v, 0);
      const lastK = B.reduce((m, b) => b.k > m ? b.k : m, tk), n = Math.max(6, (Number(lastK.slice(0, 4)) - Number(tk.slice(0, 4))) * 12 + Number(lastK.slice(5)) - Number(tk.slice(5)) + 3);
      const rows = months(tk, n, k => -B.filter(b => b.k === k).reduce((s, b) => s + b.v, 0));
      const low = rows.reduce((m, r) => r.b < m.b ? r : m, rows[0]), atLast = rows.find(r => r.k === lastK);
      body = `<h2 class="wq">Et si j'achète ça ?</h2><p class="wsub">Ajoute un ou plusieurs achats, chacun avec son mois.</p>
        ${B.length ? `<div class="list tlist buys">${B.map((b, i) => `<button type="button" class="trow" data-bi="${i}"><span class="ttx"><b>${esc(b.n || 'Achat')}</b><span>En ${esc(mName(b.k))}</span></span><span class="tv">${esc(money(b.v))}</span></button>`).join('')}</div>` : ''}
        <button type="button" class="oaddb" id="wAdd">${ICON.plus}<span>Ajouter un achat</span></button>`;
      sum = bubble(B.length, low.b < 0
        ? `<b class="bad">Il te manquerait <span class="tst">${esc(money(-low.b))}</span> fin ${esc(mName(low.k))}</b><span>${B.length} achat${B.length > 1 ? 's' : ''} : ${esc(money(tot))} en tout</span>`
        : `<b>Il te resterait <span class="tst">${esc(money(atLast.b))}</span> fin ${esc(mName(lastK))}</b><span>${B.length} achat${B.length > 1 ? 's' : ''} : ${esc(money(tot))} en tout · sans eux : ${esc(money(atLast.a))}</span>`, 'Tout effacer', 'Ajoute un achat pour voir ce qu’il te resterait.');
      tab = () => tableSheet(B.length === 1 ? `Avec ${B[0].n || 'cet achat'}` : `Avec ces ${B.length} achats`, rows, B.length === 1 ? 'Avec l’achat' : 'Avec les achats');
    }
    const bindSum = () => {
      $('#wTab', app)?.addEventListener('click', () => tab && tab());
      $('#wClr', app)?.addEventListener('click', () => { if (mode === 'dep') TL.wsel.clear(); else if (mode === 'rec') TL.wrec.clear(); else TL.buys = []; draw(); });
    };
    const old = $('#wSum', app);
    if (onlySum && old) { const was = !old.classList.contains('idle'); old.outerHTML = sum; const nw = $('#wSum', app); if (was && !nw.classList.contains('idle')) nw.style.animation = 'none'; bindSum(); return; }
    app.innerHTML = `<div data-view="outils" class="scr tools wi an">${toolHead('Et si ?', true)}
      ${segHtml('wM', [['rec', 'Récurrents'], ['buy', 'Achats']], mode, 'wseg')}
      ${body}<p class="hint wnote">Rien n'est enregistré : tes vrais chiffres ne bougent pas.</p>${sum}</div>`;
    bindSeg(app, 'wM', v => { TL.wi = v; draw(); });
    bindSum();
    $$('.trow[data-tid]', app).forEach(r => r.addEventListener('click', () => { const id = r.dataset.tid; TL.wsel.has(id) ? TL.wsel.delete(id) : TL.wsel.add(id); r.classList.toggle('on'); redrawSum(); }));
    $$('.trow[data-rid]', app).forEach(r => r.addEventListener('click', () => { const id = r.dataset.rid; TL.wrec.has(id) ? TL.wrec.delete(id) : TL.wrec.add(id); r.classList.toggle('on'); redrawSum(); }));
    $$('.trow[data-bi]', app).forEach(r => r.addEventListener('click', () => buySheet(Number(r.dataset.bi))));
    $('#wAdd', app)?.addEventListener('click', () => buySheet(-1));
  };
  // la liste ne bouge pas : seule la bulle change (le toucher se voit tout de suite sur la ligne)
  const redrawSum = () => draw(true);
  function buySheet(i) {
    const b = i >= 0 ? TL.buys[i] : { n: '', v: 0, k: nextK(tk) };
    openSheet(`<h2>${i >= 0 ? 'Modifier l’achat' : 'Un achat'}</h2>
      <div class="form objf">
        <label class="ofl"><span>Quoi (facultatif)</span><input id="bN" type="text" value="${esc(b.n)}" placeholder="Téléphone, vacances…" maxlength="40"></label>
        <label class="ofl"><span>Montant</span><input id="bV" type="text" inputmode="decimal" value="${b.v ? esc((b.v / 100).toFixed(2).replace('.', ',').replace(',00', '')) : ''}" placeholder="800"></label>
        <div class="ofl"><span>Mois</span>${mpHtml('bK', b.k, tk, '').replace('class="mp"', 'class="mp mp1"')}</div>
      </div><div class="err" id="bErr"></div>
      <div class="btnrow">${i >= 0 ? '<button class="btn danger" id="bDel">Retirer</button>' : '<button class="btn" data-close>Annuler</button>'}<button class="btn primary" id="bOk">${i >= 0 ? 'Enregistrer' : 'Ajouter'}</button></div>`, p => {
      eurIn($('#bV', p)); setTimeout(() => $(i >= 0 ? '#bV' : '#bN', p).focus({ preventScroll: true }), 320);
      $('#bOk', p).addEventListener('click', () => {
        const v = Math.abs(parseAmount($('#bV', p).value) || 0); if (!v) { $('#bErr', p).textContent = 'Indique un montant.'; $('#bV', p).focus(); return; }
        const nb = { n: $('#bN', p).value.trim(), v, k: $('#bK', p).value };
        if (i >= 0) TL.buys[i] = nb; else TL.buys.push(nb);
        TL.buys.sort((a, c) => a.k.localeCompare(c.k)); closeSheet(); draw();
      });
      $('#bDel', p)?.addEventListener('click', () => { TL.buys.splice(i, 1); closeSheet(); draw(); });
    });
  }
  draw();
  return () => { if ($('#sheet').hidden) draw(); };
}

/* ---------- v1.35 : objectif dans la fenêtre Ajouter / Modifier du tableau ---------- */
function opObjHtml(k, o) {
  const L = OBJS(k); if (!L.length) return '';
  const cur = o.g && L.some(x => x.id === o.g) ? o.g : '';
  return `<div class="fgw" id="fGw"><div class="mvl">Objectif</div>${segHtml('fg', [['', 'Sans objectif'], ...L.map(x => [x.id, esc(x.n)])], cur, 'accs')}</div>`;
}
// « À venir » vide : une phrase et un bouton
document.addEventListener('click', e => { if (e.target.closest('[data-gorec]')) { location.hash = '#/recurrents'; setTimeout(recAddSheet, 420); } });

/* ---------- v1.35 : guide allégé pour les nouveaux comptes ----------
   une seule bulle au début, puis une petite bulle par page, la première fois qu'on l'ouvre (une seule fois chacune) */
/* ---------- v1.43 : guide rapide au bon moment + guide détaillé ----------
   Guide rapide : une seule bulle à la fois, la première fois qu'on arrive au bon endroit, ou au bon moment
   (après quelques opérations, après une première modification…). Toucher n'importe où ferme.
   « En savoir plus » ouvre la bonne fiche du guide détaillé (Réglages › Guide de l'appli).
   TIPS_FOR : 'tous' = les comptes déjà utilisés les voient aussi une fois ; 'nouveaux' = seulement les nouveaux comptes. */
const TIPS_FOR = 'tous';
const tipKey = () => `budget-tips2:${S.user?.uid || 'local'}`;
const hasOps = () => Object.values(S.months).some(mo => Object.keys(mo.ops || {}).length);
const opsCount = () => Object.values(S.months).reduce((n, mo) => n + Object.keys(mo.ops || {}).length, 0);
const onHomePage = i => { const pg = $('#pager'); if (!pg) return false; if (isDesk()) return true; return Math.round(pg.scrollLeft / (pg.clientWidth || 1)) === i; };
const TIPS = [
  { id: 'home', view: 'home', sel: '#barForm', anchor: '#entry .okrow', ok: (h, st) => !hasOps() || st.replay, more: ['noter', 0], text: 'Note ta première dépense : tape le montant et le motif, puis touche Ajouter.' },
  { id: 'choix', view: 'home', sel: '#knobs', ok: (h, st) => (opsCount() >= 1 || st.replay) && onHomePage(window.__homeIdx || 1), more: ['noter', 1], text: 'Type, date, compte : touche un bouton pour voir tous les choix, ou reste appuyé et glisse pour aller plus vite.' },
  { id: 'pages', view: 'home', sel: '#dots', fit: 1, ok: (h, st) => (opsCount() >= 2 || st.replay) && onHomePage(window.__homeIdx || 1), text: 'Glisse vers la droite pour tes paiements à venir, vers la gauche pour tes repères du mois et tes comptes.' },
  { id: 'prevu', view: 'home', sel: '#entry .okrow', ok: (h, st) => (opsCount() >= 3 || st.replay) && onHomePage(window.__homeIdx || 1), more: ['noter', 2], text: "Pas encore payé ? Coche Prévu : il reste en jaune et ne compte pas tant que tu ne l'as pas confirmé. L'étoile le garde en haut de À venir." },
  { id: 'avenir', view: 'home', sel: '#upPage .uph', ok: () => onHomePage(0), more: ['avenir', 0], text: 'Ce qui va passer : tes récurrents et tes paiements prévus, mois par mois. Touche une ligne pour la confirmer ou la modifier.' },
  { id: 'reperes', view: 'home', sel: '#infoPage .chartcard', ok: () => onHomePage((window.__homeIdx || 1) + 1), text: 'Tes repères du mois : comparés au mois dernier, avec ce qu\'il reste à payer. Touche un jour du graphique pour voir ses montants.' },
  { id: 'tableau', view: 'tableau', sel: '#mt', more: ['tableau', 0], text: 'Ton mois, jour par jour. Touche une ligne pour la modifier. Glisse le nom du mois pour en changer, ou touche-le pour choisir.' },
  { id: 'recap', view: 'recap', sel: '#rseg', more: ['recap', 0], text: "Le bilan de ton mois ou de ton année : ce que tu as dépensé, gagné, et ce qu'il te reste." },
  { id: 'recurrents', view: 'recurrents', sel: '#recNew', more: ['recurrents', 0], text: 'Loyer, abonnements, salaire : note-les ici une seule fois. Ils s\'ajoutent tout seuls à tes mois.' },
  { id: 'outils', view: 'outils', sel: '[data-view="outils"] .list', ok: h => h === '#/outils', more: ['outils', 0], text: 'Regarde où part ton argent, fixe-toi un maximum par mois, ou teste une idée avant de te lancer.' },
  { id: 'reglages', view: 'reglages', inline: 1, more: ['comptes', 0], text: 'Touche un compte pour voir son historique ou mettre à jour son solde. Le guide complet est plus bas.' },
  { id: 'annuler', view: '*', sel: 'header.top .hist [data-h="-1"]', ok: () => { const b = [...$$('header.top .hist [data-h="-1"]')].pop(); return b && !b.disabled; }, more: ['noter', 3], text: 'Une erreur ? Cette flèche annule ta dernière action. Celle d\'à côté la refait.' }
];
let tipStill = 0, tipFinger = 0;   // dernier mouvement de page, doigt posé
for (const [ev, v] of [['touchstart', 1], ['touchend', 0], ['touchcancel', 0]]) document.addEventListener(ev, e => { tipFinger = v || e.touches.length; tipStill = performance.now(); }, { capture: true, passive: true });
let tipRest = '';   // une seule bulle par visite de page
function tipState() { try { return JSON.parse(localStorage.getItem(tipKey()) || 'null'); } catch { return null; } }
function maybeTip() {
  const st = tipState();
  if (!st || !st.on || $('#guide') || $('#onb') || !$('#sheet').hidden || tpovOpen() || $('#mpov')) return;
  const ae = document.activeElement; if (ae?.matches?.('input, textarea') && (!FINE() || ae.value)) return;   // on ne cache pas ce qu'on est en train de taper
  if (!$('#toast')?.hidden && $('#toast button')) { clearTimeout(maybeTip.r); maybeTip.r = setTimeout(maybeTip, 1200); return; }   // on laisse « Annuler » du message en bas
  if (document.body.classList.contains('enter')) { clearTimeout(maybeTip.r); maybeTip.r = setTimeout(maybeTip, 350); return; }   // la page finit d'arriver
  if (tipFinger || performance.now() - tipStill < 450) { clearTimeout(maybeTip.r); maybeTip.r = setTimeout(maybeTip, 500); return; }   // la page bouge encore : on attend qu'elle soit posée
  if (normHash(location.hash) !== NAVS.prev) return;   // on est déjà en train de partir vers une autre page
  const v = document.body.dataset.view, h = location.hash || '#/', here = v + '|' + h + '|' + ($('#pager') ? Math.round($('#pager').scrollLeft / ($('#pager').clientWidth || 1)) : '');
  if (tipRest === here) return;
  const tb = $('#tabs')?.getBoundingClientRect(), floor = !isDesk() && tb?.height ? tb.top + 2 : window.innerHeight;
  const vis = s => { const el = [...$$(s)].pop(); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left > -4 && r.right < window.innerWidth + 4 && r.top > 0 && r.bottom < floor; };   // la cible entière doit être visible, au-dessus du menu du bas
  const t = TIPS.find(x => !x.inline && !st.done.includes(x.id) && (x.view === v || x.view === '*') && (!x.ok || x.ok(h, st)) && vis(x.sel));
  if (!t) return;
  tipRest = here; const from = NAVS.prev;
  tipShow(t, from, () => tipDone(t.id));
}
function tipDone(id) {
  const s = tipState(); if (!s) return; if (!s.done.includes(id)) s.done.push(id);
  if (TIPS.every(x => s.done.includes(x.id))) { s.on = 0; delete s.replay; }
  localStorage.setItem(tipKey(), JSON.stringify(s));
}
/* conseil posé dans la page (Réglages) : il fait partie de la page et défile avec elle, donc rien à encadrer ni à placer */
function tipInline(id) {
  const st = tipState(), t = TIPS.find(x => x.id === id);
  if (!st || !st.on || st.done.includes(id)) return '';
  return `<div class="tipin" data-tip="${id}"><div class="tipin-c">${ICON.info}<div><p>${esc(t.text)}</p><div class="tipin-b"><button type="button" data-ti="more">En savoir plus</button><button type="button" data-ti="ok">OK</button></div></div></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-ti]'); if (!b) return;
  const el = b.closest('.tipin'), id = el.dataset.tip; tipDone(id);
  if (b.dataset.ti === 'more') { const m = TIPS.find(x => x.id === id).more; el.remove(); return guideGo(m[0], m[1]); }
  el.classList.add('out'); setTimeout(() => el.remove(), 520);   // il se replie en douceur
});
function tipShow(t, from, done) {
  const g = document.createElement('div'); g.id = 'guide'; g.className = 'tip tip2 wait';
  const more = t.more && GCH.find(c => c.id === t.more[0]);
  g.innerHTML = `<div class="hole"></div><div class="bub" role="dialog" aria-live="polite"><p class="gt"></p><div class="gb">${more ? '<button type="button" class="gmore">En savoir plus</button>' : ''}<button type="button" class="next">OK</button></div></div>`;
  $('.gt', g).textContent = t.text;
  document.body.append(g);
  const place = () => {
    const el = [...$$(t.sel)].pop(), hole = $('.hole', g), bub = $('.bub', g);
    if (!el || normHash(location.hash) !== from) return drop();   // la page a changé : la bulle n'a plus de sens ici
    let r = el.getBoundingClientRect();
    if (t.fit) {   // la cible prend toute la largeur : on entoure seulement ce qu'elle contient
      const k = [...el.children].map(x => x.getBoundingClientRect()).filter(x => x.width);
      if (k.length) { const L = Math.min(...k.map(x => x.left)) - 8, R = Math.max(...k.map(x => x.right)) + 8, T = Math.min(...k.map(x => x.top)), B = Math.max(...k.map(x => x.bottom)); r = { left: L, right: R, top: T, bottom: B, width: R - L, height: B - T }; }
    }
    const pad = r.width < 60 ? 8 : 6, rad = r.width < 60 || t.fit ? Math.max(t.fit ? 0 : r.width, r.height) / 2 + pad : 18;
    const hl = Math.max(7, r.left - pad), hr = Math.min(window.innerWidth - 7, r.right + pad);   // l'anneau reste entier dans l'écran
    hole.style.cssText = `left:${hl}px;top:${r.top - pad}px;width:${hr - hl}px;height:${r.height + pad * 2}px;border-radius:${rad}px`;
    const vh = window.innerHeight, w = Math.min(340, window.innerWidth - 32);
    bub.style.width = w + 'px'; const bh = bub.offsetHeight;   // largeur d'abord : la hauteur dépend du nombre de lignes
    const left = Math.max(16, Math.min(window.innerWidth - w - 16, r.left + r.width / 2 - w / 2));
    const an = (t.anchor && $(t.anchor))?.getBoundingClientRect() || r;
    let top = an.bottom + pad + 14, below = true;
    if (top + bh > vh - 16) { top = Math.max(16, r.top - pad - bh - 14); below = false; }
    if (top + bh > vh - 16 || (top < r.bottom && top + bh > r.top)) top = Math.max(16, Math.min(vh - bh - 16, r.top + 20));
    bub.style.cssText = `left:${left}px;top:${top}px;width:${w}px`;
    bub.classList.toggle('up', !below);
  };
  let gone = false; const t0 = performance.now();
  // page quittée : la bulle part tout de suite et reviendra à la prochaine visite (elle n'est pas comptée comme lue)
  function drop() { if (gone) return; gone = true; window.removeEventListener('resize', place); window.removeEventListener('hashchange', drop); g.remove(); tipRest = ''; }
  window.addEventListener('hashchange', drop);
  const end = go => {
    if (gone) return; gone = true; g.classList.add('out'); window.removeEventListener('resize', place); window.removeEventListener('hashchange', drop);
    setTimeout(() => { g.remove(); done(); if (go) guideGo(go[0], go[1]); }, 260);
  };
  g.addEventListener('click', e => {
    e.stopPropagation();
    if (performance.now() - t0 < 600 && !e.target.closest('.bub')) {   // le doigt visait un bouton quand la bulle est arrivée : on laisse passer ce toucher
      drop(); const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('a, button, label, input'); if (b) { b.click(); if (b.matches('input')) b.focus(); } return;
    }
    end(e.target.closest('.gmore') ? t.more : null);   // OK, ou toucher n'importe où
  });
  window.addEventListener('resize', place);
  // la page ne glisse pas sous la bulle ; si la cible bouge quand même (élan, bord de l'écran…), l'anneau la suit
  g.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  g.addEventListener('wheel', e => e.preventDefault(), { passive: false });
  let last = '';
  const follow = () => {
    if (gone) return;
    const el = [...$$(t.sel)].pop(); if (!el) return drop();
    const r = el.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join();
    if (last && k !== last) { if (r.bottom < 60 || r.top > window.innerHeight - 60) return drop(); place(); }
    last = k; requestAnimationFrame(follow);
  };
  requestAnimationFrame(() => { place(); follow(); requestAnimationFrame(() => g.classList.remove('wait')); });
}
// la page d'accueil change en glissant : une bulle peut attendre la page où elle a du sens
document.addEventListener('scroll', e => { tipStill = performance.now(); if (e.target?.id === 'pager' || e.target === document) { clearTimeout(maybeTip.t); maybeTip.t = setTimeout(maybeTip, 700); } }, true);
function tipsReplay() {
  localStorage.setItem(tipKey(), JSON.stringify({ on: 1, done: [], replay: 1 })); tipRest = '';
  toast('Les bulles vont revenir, une à la fois, sur chaque page.');
}

/* ---------- guide détaillé ---------- */
const GCH = [
  { id: 'noter', t: 'Noter une opération', s: 'Montant, motif, type, date et compte', c: '#007AFF', i: 'plus', cards: [
    { demo: 'saisie', h: 'Le montant et le motif', p: 'Sur la page du milieu de l\'accueil, tape le montant puis le motif, et touche Ajouter. C\'est noté, même sans réseau.', go: '#/' },
    { demo: 'choix', h: 'Type, date et compte', p: 'Touche Type pour choisir Dépense, Gain, Virement, Retrait ou Dépôt. Pour aller plus vite, reste appuyé sur le bouton, glisse, et relâche sur ton choix. Pareil pour la date et le compte.', go: '#/' },
    { demo: 'prevu', h: 'Prévu et épinglé', p: 'Pas encore payé ? Touche Prévu avant Ajouter : la ligne va dans À venir avec un point jaune, et ne compte pas tant que tu ne l\'as pas confirmée. Épingler la garde tout en haut de la liste.', go: '#/' },
    { demo: 'annuler', h: 'Modifier ou annuler', p: 'Dans le tableau, touche une ligne pour la modifier ou la supprimer. Une erreur ? La flèche en haut annule ta dernière action.', go: '#/tableau' }
  ] },
  { id: 'tableau', t: 'Le tableau', s: 'Vues, mois, totaux et recherche', c: '#FF9500', i: 'table', cards: [
    { demo: 'vues', h: 'Liste ou Tableau', p: 'Liste montre seulement les jours où il s\'est passé quelque chose. Tableau montre tous les jours, un par ligne. Touche le bouton en haut pour passer de l\'un à l\'autre.', go: '#/tableau' },
    { demo: 'mois', h: 'Changer de mois', p: 'Glisse le nom du mois vers la gauche pour le suivant, vers la droite pour le précédent. Touche-le pour choisir dans la roulette. « Aujourd\'hui » te ramène au jour même.', go: '#/tableau' },
    { demo: 'suite', h: 'Une journée bien remplie', p: 'Dans la vue Tableau, une pastille bleue indique combien d\'opérations sont cachées. Glisse la ligne du jour vers la gauche pour les voir, ou touche la pastille.', go: '#/tableau' },
    { demo: 'bas', h: 'Les totaux, toujours en bas', p: 'Touche-les pour voir le détail entre espèces et compte. Au-dessus, le prévisionnel montre ce qu\'il te restera à la fin du mois, avec ou sans tes paiements prévus.', go: '#/tableau' },
    { demo: 'cherche', h: 'Retrouver une opération', p: 'Touche la loupe et tape un motif, un montant ou une date. Tu peux chercher dans un mois, une année ou partout.', go: '#/recherche' }
  ] },
  { id: 'avenir', t: 'À venir et prévus', s: 'Ce qui va passer, confirmer un paiement', c: '#FF2D55', i: 'clock', cards: [
    { demo: 'avlist', h: 'La page À venir', p: 'Depuis l\'accueil, glisse vers la droite. Tu y trouves tout ce qui va passer, mois par mois. Touche l\'étoile d\'une ligne pour la garder en haut.', go: '#/@up' },
    { demo: 'confirmer', h: 'Confirmer un prévu', p: 'Quand le paiement a eu lieu, touche sa ligne puis « C\'est arrivé ». Il compte alors dans tes totaux et quitte la liste.', go: '#/@up' },
    { demo: 'cloche', h: 'Un prévu oublié ?', p: 'Si sa date est passée, il t\'attend dans la cloche, en haut de l\'accueil. Dis s\'il est passé, change sa date ou supprime-le.', go: '#/notifications' }
  ] },
  { id: 'recurrents', t: 'Les récurrents', s: 'Loyer, abonnements, salaire, fréquence', c: '#5856D6', i: 'repeat', cards: [
    { demo: 'recnew', h: 'Noter une seule fois', p: 'Loyer, abonnement, salaire : touche le + et remplis le motif, le montant et le jour. Il s\'ajoute tout seul à tes mois, et compte à partir de son jour de passage.', go: '#/recurrents' },
    { demo: 'freq', h: 'La fréquence', p: 'Tous les mois, tous les 3 mois, tous les ans : fais tourner les roulettes pour choisir.', go: '#/recurrents' },
    { demo: 'recmod', h: 'Un montant qui change', p: 'Touche un récurrent, tape le nouveau montant et choisis à partir de quel mois. Les mois d\'avant gardent l\'ancien. Au même endroit, tu peux aussi l\'arrêter.', go: '#/recurrents' }
  ] },
  { id: 'comptes', t: 'Comptes et virements', s: 'Livrets, espèces, mettre à jour un solde', c: '#34C759', i: 'bank', cards: [
    { demo: 'comptes', h: 'Tous tes comptes', p: 'Depuis l\'accueil, glisse deux fois vers la gauche. Touche un compte pour voir tout son historique. Pour en ajouter un, touche Gérer.', go: '#/@acc' },
    { demo: 'virement', h: 'Faire un virement', p: 'Il déplace l\'argent d\'un compte à l\'autre. Ce n\'est ni une dépense ni un gain : ta cagnotte ne change pas.', go: '#/@acc' },
    { demo: 'solde', h: 'Mettre à jour un solde', p: 'Le solde ne correspond pas à ta banque ? Touche le compte puis « Mettre à jour le solde », et tape le vrai montant. L\'appli ajoute la différence.', go: '#/@acc' },
    { demo: 'deux', h: 'Payer avec deux comptes', p: 'Une partie en espèces, le reste par carte ? Dans la roulette du compte, choisis « Deux comptes » et tape une seule part. L\'appli calcule l\'autre.', go: '#/' }
  ] },
  { id: 'outils', t: 'Objectifs et outils', s: 'Analyser, Objectifs, Et si ?', c: '#AF52DE', i: 'target', cards: [
    { demo: 'analyser', h: 'Analyser', p: 'Touche des dépenses pour les additionner. Tu vois leur part dans ton mois, et ce que ça ferait sur un an.', go: '#/outils/analyser' },
    { demo: 'objectif', h: 'Les objectifs', p: 'Fixe un maximum par mois pour ce que tu veux, puis choisis les dépenses qui comptent dedans. La barre avance, et passe à l\'orange quand tu t\'approches du maximum.', go: '#/outils/objectifs' },
    { demo: 'etsi', h: 'Et si ?', p: 'Touche les récurrents que tu arrêterais pour voir ce que tu garderais. Dans l\'onglet Achats, teste une dépense avant de la faire. Tes vrais chiffres ne bougent pas.', go: '#/outils/etsi' }
  ] },
  { id: 'recap', t: 'Récap et export', s: 'Bilan du mois, de l\'année, fichier Excel', c: '#30B0C7', i: 'chart', cards: [
    { demo: 'bilan', h: 'Le mois ou l\'année', p: 'Ce que tu as dépensé, ce que tu as gagné et ce qu\'il te reste. Touche Mois ou Année pour passer de l\'un à l\'autre.', go: '#/recap' },
    { demo: 'annee', h: 'Ton année d\'un coup d\'œil', p: 'En vert tes gains, en rouge tes dépenses. Touche un mois pour ouvrir son récap.', go: '#/recap@an' },
    { demo: 'export', h: 'Exporter en Excel', p: 'Dans le récap de l\'année, touche « Exporter » et choisis l\'année. Tu obtiens un fichier avec le récap, toutes tes opérations et un onglet par mois.', go: '#/recap@an' }
  ] }
];
function guideGo(ch, i) { sessionStorage.setItem('guide-at', String(i || 0)); location.hash = '#/guide/' + ch; }
function viewGuide(app, arg) {
  const ch = GCH.find(c => c.id === arg);
  if (!ch) {
    app.innerHTML = `<div data-view="guide" class="scr settings gindex">
      <header class="top big"><div class="tt"><a href="#/reglages" class="back">${ICON.chevR}<span>Réglages</span></a><h1 class="large">Guide de l'appli</h1></div><div class="acts"><span class="syncslot"></span></div></header>
      ${banner()}
      <p class="glead">Tout ce que l'appli sait faire, expliqué simplement, avec de petites démonstrations à toucher.</p>
      <div class="list">${GCH.map(c => `<a href="#/guide/${c.id}" class="row">${ico(c.c, c.i)}<span class="in"><span class="tx"><b>${esc(c.t)}</b><span>${esc(c.s)}</span></span><span class="chev">${ICON.chevR}</span></span></a>`).join('')}</div>
      <div class="secth">Petites bulles</div>
      <div class="list"><button type="button" class="row" id="tipsAgain">${ico('#FF9500', 'spark')}<span class="in"><span class="tx"><b>Revoir les petites bulles</b><span>Elles reviennent une à la fois, sur chaque page</span></span></span></button></div>
    </div>`;
    $('#tipsAgain').addEventListener('click', tipsReplay);
    return;
  }
  const at = Math.min(ch.cards.length - 1, Number(sessionStorage.getItem('guide-at') || 0)); sessionStorage.removeItem('guide-at');
  app.innerHTML = `<div data-view="guide" class="scr settings gchap">
    <header class="top big"><div class="tt"><a href="#/guide" class="back">${ICON.chevR}<span>Guide</span></a><h1 class="large">${esc(ch.t)}</h1></div><div class="acts"><span class="syncslot"></span></div></header>
    ${banner()}
    <div class="gcards" id="gcards">${ch.cards.map((c, i) => `<section class="gcard" data-i="${i}"><div class="gdemo" data-demo="${c.demo}"></div><div class="gtxt"><div class="gnum">${i + 1} sur ${ch.cards.length}</div><h2>${esc(c.h)}</h2><p>${esc(c.p)}</p></div><button type="button" class="gtry" data-go="${c.go}">Essayer dans l'appli ${ICON.chevR}</button></section>`).join('')}</div>
    <div class="gdots" id="gdots">${ch.cards.map((c, i) => `<button type="button" data-i="${i}" aria-label="Fiche ${i + 1}"${i === at ? ' class="on"' : ''}></button>`).join('')}</div>
  </div>`;
  const wrap = $('#gcards'), dots = $$('#gdots button');
  const cardW = () => wrap.children[0].getBoundingClientRect().width + parseFloat(getComputedStyle(wrap).columnGap || 0);
  const idx = () => Math.round(wrap.scrollLeft / cardW());
  let rq = 0, curI = at;
  wrap.addEventListener('scroll', () => { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; const i = idx(); if (i !== curI) { curI = i; dots.forEach((d, j) => d.classList.toggle('on', j === i)); } }); }, { passive: true });
  dots.forEach(d => d.addEventListener('click', () => wrap.scrollTo({ left: Number(d.dataset.i) * cardW(), behavior: 'smooth' })));
  if (at) { wrap.style.scrollBehavior = 'auto'; wrap.scrollLeft = at * cardW(); requestAnimationFrame(() => { wrap.scrollLeft = at * cardW(); wrap.style.scrollBehavior = ''; }); }
  app.addEventListener('click', e => {
    const b = e.target.closest('.gtry'); if (!b) return;
    const [h, pgN] = b.dataset.go.split('@'); location.hash = h;   // @up = page À venir, @acc = page des comptes
    if (pgN === 'an') setTimeout(() => $('#rseg [data-r="y"]:not(.on)')?.click(), 420);
    if (h === '#/') setTimeout(() => { const pg = $('#pager'), t = pgN && $(pgN === 'up' ? '#upPage' : '#accPage')?.closest('.pg'); if (pg && !isDesk()) pg.scrollTo({ left: t ? t.offsetLeft - pg.firstElementChild.offsetLeft : homeX(), behavior: 'smooth' }); }, 420);
  });
  // chaque démonstration démarre quand sa fiche est bien visible, et s'arrête quand on la quitte
  const io = new IntersectionObserver(es => { for (const e of es) { const d = $('.gdemo', e.target); if (!d.__demo) d.__demo = GDEMO[d.dataset.demo](d); d.__demo[e.isIntersecting && e.intersectionRatio > .6 ? 'play' : 'stop'](); } }, { root: wrap, threshold: [0, .6, 1] });
  $$('.gcard', wrap).forEach(c => io.observe(c));
  const mo = new MutationObserver(() => { if (!wrap.isConnected) { io.disconnect(); mo.disconnect(); $$('.gdemo').forEach(d => d.__demo?.stop()); } });
  mo.observe(app, { childList: true });
}

/* démonstrations : fausses données, seulement transform et opacity pendant les mouvements */
const gEur = c => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + '\u00a0€';
const GDEMO = {
  saisie(el) {
    el.innerHTML = `<div class="dm dms"><div class="dms-amt"><span class="dms-a">0,00 €</span><span class="dms-car"></span></div><div class="dms-mot">Motif</div><button type="button" class="dms-ok">Ajouter</button><div class="dms-list"></div><div class="dms-toast">Noté</div></div>`;
    const A = $('.dms-a', el), M = $('.dms-mot', el), ok = $('.dms-ok', el), L = $('.dms-list', el), T = $('.dms-toast', el);
    const EX = [['12,50', 'Boulangerie'], ['2,40', 'Café'], ['8,90', 'Pharmacie'], ['31,20', 'Courses']];
    let n = 0, tm = [], on = false, ready = false;
    const later = (f, ms) => tm.push(setTimeout(f, ms));
    const add = () => {
      if (!ready) return; ready = false; ok.classList.remove('wait'); ok.classList.add('hit');
      const [a, m] = EX[n % EX.length]; n++;
      const r = document.createElement('div'); r.className = 'dms-row in'; r.innerHTML = `<span>${m}</span><b>−${a} €</b>`;
      L.prepend(r); while (L.children.length > 3) L.lastChild.remove();
      requestAnimationFrame(() => requestAnimationFrame(() => r.classList.remove('in')));
      T.classList.add('on'); later(() => T.classList.remove('on'), 1100);
      A.textContent = '0,00 €'; A.classList.remove('full'); M.textContent = 'Motif'; M.classList.remove('full');
      later(() => ok.classList.remove('hit'), 300);
      later(type, 1500);
    };
    const type = () => {
      if (!on) return;
      const [a, m] = EX[n % EX.length]; let i = 0, j = 0;
      const ta = () => { if (!on) return; i++; A.textContent = a.slice(0, i) + ' €'; A.classList.add('full'); if (i < a.length) later(ta, 120); else later(tm2, 300); };
      const tm2 = () => { if (!on) return; j++; M.textContent = m.slice(0, j); M.classList.add('full'); if (j < m.length) later(tm2, 70); else { ready = true; ok.classList.add('wait'); later(add, 2600); } };
      ta();
    };
    ok.addEventListener('click', add);
    return { play() { if (on) return; on = true; later(type, 500); }, stop() { on = false; ready = false; tm.forEach(clearTimeout); tm = []; ok.classList.remove('wait'); } };
  },
  choix(el) {
    const K = [['Dépense', 'neg', '−12,50 €', 'Compte courant'], ['Gain', 'pos', '+12,50 €', 'Compte courant'], ['Virement', '', '12,50 €', 'Compte courant → Livret A'], ['Retrait', '', '12,50 €', 'Compte courant → Espèces'], ['Dépôt', '', '12,50 €', 'Espèces → Compte courant']];
    el.innerHTML = `<div class="dm dmc"><div class="dmc-box"><div class="dmc-band"></div><div class="dmc-w" tabindex="0" aria-label="Type">${K.map(k => `<div class="dmc-i">${k[0]}</div>`).join('')}</div></div><div class="dmc-p"><b class="dmc-v"></b><span class="dmc-a"></span></div><div class="dmc-hint">Fais tourner la roulette</div></div>`;
    const w = $('.dmc-w', el), items = $$('.dmc-i', el), V = $('.dmc-v', el), Ac = $('.dmc-a', el), hint = $('.dmc-hint', el);
    let cur = -1, rq = 0, touched = false, tm = [];
    const IH = 40;
    const upd = () => { rq = 0; const i = Math.max(0, Math.min(K.length - 1, Math.round(w.scrollTop / IH))); if (i === cur) return; cur = i; items.forEach((x, j) => x.classList.toggle('on', j === i)); V.textContent = K[i][2]; V.className = 'dmc-v ' + K[i][1]; Ac.textContent = K[i][3]; };
    w.addEventListener('scroll', () => { if (!rq) rq = requestAnimationFrame(upd); }, { passive: true });
    const touch = () => { touched = true; hint.classList.add('off'); };
    w.addEventListener('pointerdown', touch); w.addEventListener('touchstart', touch, { passive: true }); w.addEventListener('wheel', touch, { passive: true });
    items.forEach((x, j) => x.addEventListener('click', () => { touch(); w.scrollTo({ top: j * IH, behavior: 'smooth' }); }));
    requestAnimationFrame(upd);
    return { play() { if (touched) return; tm.push(setTimeout(() => !touched && w.scrollTo({ top: IH, behavior: 'smooth' }), 900), setTimeout(() => !touched && w.scrollTo({ top: 2 * IH, behavior: 'smooth' }), 2100), setTimeout(() => !touched && w.scrollTo({ top: 0, behavior: 'smooth' }), 3400)); },
      stop() { tm.forEach(clearTimeout); tm = []; } };
  }
};

/* ---------- démonstrations avec les vrais éléments de l'appli ----------
   Mêmes classes que les vraies pages (lignes, tuiles, boutons, bas du tableau…) : on ne montre rien qui n'existe pas.
   Un doigt joue la scène ; dès qu'on touche soi-même, il s'arrête et la démonstration répond comme l'appli. */
const gE = c => gEur(Math.abs(c)), gS = c => (c < 0 ? '-' : '+') + gE(c);
const gDot = c => `<i class="adot" style="background:${c}"></i>`;
const GCOL = { cc: '#2F6FD6', la: '#7A5AF8', pf: '#D97706' };
function gStage(el, cls, html, setup) {
  el.innerHTML = `<div class="dm gx ${cls}"></div><i class="gfing" aria-hidden="true"></i>`;
  const box = $('.gx', el), F = $('.gfing', el);
  const fit = () => { if (el.offsetWidth) box.style.zoom = Math.min(el.offsetWidth / 374, el.offsetHeight / 278).toFixed(4); };   // toujours la même mise en page qu'un vrai écran, à l'échelle de la fiche
  fit(); new ResizeObserver(fit).observe(el);
  let run = 0, on = false, touched = false, dirty = false, script = null, tms = [];
  const reset = () => { tms.forEach(clearTimeout); tms = []; box.innerHTML = html + '<div class="gtoast" role="status"></div>'; script = setup(api); dirty = false; };
  const near = (x, y) => { if (!F.classList.contains('on')) { F.style.transition = 'none'; pos(x + 26, y + 34); void F.offsetWidth; F.style.transition = ''; } };   // il apparaît près de sa cible
  const pos = (x, y) => { F.style.transform = `translate(${x}px,${y}px)`; };
  const at = t => { const r = t.getBoundingClientRect(), e = el.getBoundingClientRect(), k = e.width / (el.offsetWidth || 1); return [(r.left - e.left + r.width / 2) / k, (r.top - e.top + r.height / 2) / k]; };
  const api = {
    box, el, q: s => $(s, box), all: s => $$(s, box),
    later: (f, ms) => tms.push(setTimeout(f, ms)),
    wait: ms => { const me = run; return new Promise(r => setTimeout(() => { if (me === run) r(); }, ms)); },   // scène quittée : la suite n'arrive jamais
    async tap(s, w = 650) {
      const t = typeof s === 'string' ? $(s, box) : s; if (!t) return;
      const [x, y] = at(t); near(x, y); pos(x, y); F.classList.add('on'); await api.wait(620);
      F.classList.add('hit'); await api.wait(170); t.click(); await api.wait(140); F.classList.remove('hit'); await api.wait(w);
    },
    async drag(s, dx, dy, f, w = 700) {   // le doigt glisse pendant 0,6 s
      const t = $(s, box); if (!t) return; const [x, y] = at(t);
      near(x - dx / 2, y - dy / 2); pos(x - dx / 2, y - dy / 2); F.classList.add('on'); await api.wait(600); F.classList.add('hit', 'slide'); await api.wait(160);
      pos(x + dx / 2, y + dy / 2); f(); await api.wait(620); F.classList.remove('hit', 'slide', 'on'); await api.wait(w);
    },
    rest() { F.classList.remove('on', 'hit', 'slide'); },
    toast(m) { const T = $('.gtoast', box); T.textContent = m; T.classList.add('on'); clearTimeout(T.__t); T.__t = setTimeout(() => T.classList.remove('on'), 1700); tms.push(T.__t); }
  };
  const halt = () => { run++; on = false; api.rest(); };
  const mine = e => { if (e.isTrusted && !touched) { touched = true; halt(); } };
  el.addEventListener('click', mine, true);
  el.addEventListener('pointerdown', e => { if (e.target.closest?.('.gwh, .cells, .mt')) mine(e); }, true);   // roulettes et lignes à glisser : dès que le doigt se pose
  reset();
  return {
    async play() {
      if (on || touched) return; on = true; const me = ++run;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      while (me === run) { if (dirty) reset(); await api.wait(900); dirty = true; await script(); api.rest(); await api.wait(2200); }
    },
    stop() { halt(); touched = false; if (dirty) { dirty = false; reset(); } }
  };
}
// les lignes glissent à leur nouvelle place
function gMove(box, sel, key, f) {
  const a = new Map([...$$(sel, box)].map(x => [x.dataset[key], x.getBoundingClientRect().top])); f();
  const z = box.getBoundingClientRect().height / (box.offsetHeight || 1) || 1;
  for (const x of $$(sel, box)) {
    const o = a.get(x.dataset[key]), d = o == null ? null : (o - x.getBoundingClientRect().top) / z;
    if (d === null) x.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
    else if (Math.abs(d) > 1) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
// un montant qui défile jusqu'à sa nouvelle valeur
function gNum(el, from, to, fmt = gE) {
  const t0 = performance.now(), D = 700; const id = el.__g = (el.__g || 0) + 1;
  const st = t => { if (el.__g !== id || !el.isConnected) return; const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(st); };
  requestAnimationFrame(st);
}
const gSheet = (cls, html) => `<div class="gveil"></div><div class="gsh ${cls}"><div class="grab"></div>${html}</div>`;
const gOpen = (g, on) => { g.q('.gsh').classList.toggle('on', on); g.q('.gveil').classList.toggle('on', on); };
const gType = (g, el, txt, ms = 85) => { let i = 0; el.classList.add('full'); const k = () => { i++; el.textContent = txt.slice(0, i); if (i < txt.length) g.later(k, ms); }; k(); };
// une petite roulette, comme celles de l'appli
const gWheelHtml = (L, cls = '') => `<div class="gwh ${cls}"><div class="gwh-c" tabindex="0">${L.map(x => `<div class="gwh-i">${esc(x)}</div>`).join('')}</div></div>`;
function gWheel(root, i0, cb) {
  const c = $('.gwh-c', root), it = [...c.children], H = 36; let cur = -1, rq = 0;
  const upd = () => { rq = 0; const i = Math.max(0, Math.min(it.length - 1, Math.round(c.scrollTop / H))); if (i === cur) return; cur = i; it.forEach((x, j) => { x.classList.toggle('on', j === i); x.classList.toggle('nr', Math.abs(j - i) === 1); }); cb && cb(i); };
  c.addEventListener('scroll', () => { if (!rq) rq = requestAnimationFrame(upd); }, { passive: true });
  it.forEach((x, j) => x.addEventListener('click', () => c.scrollTo({ top: j * H, behavior: 'smooth' })));
  requestAnimationFrame(() => { c.scrollTop = i0 * H; upd(); });
  return { get: () => cur, to: i => c.scrollTo({ top: i * H, behavior: 'smooth' }) };
}
// une ligne de « À venir », exactement comme sur la page de gauche de l'accueil
const gUpRow = o => `<div class="row upc-item${o.s ? ' is-star' : ''}${o.pr ? ' is-pv' : ''}" data-id="${o.id}"><button type="button" class="upc-star" aria-label="${o.s ? 'Retirer des épinglés' : 'Épingler'}">${o.s ? ICON.starF : ICON.star}</button><span class="in"><button type="button" class="upc-main tx"><b>${o.m}</b><span>${o.d}${o.pr ? ' · prévu' : ''}${o.rec ? ' · récurrent' : ''}</span></button><span class="val ${o.pr ? 'pv' : o.v < 0 ? 'neg' : 'pos'}">${gS(o.v)}</span></span></div>`;
const gUpList = L => { const a = L.filter(o => o.s), b = L.filter(o => !o.s); return (a.length ? `<div class="secth">Épinglés</div><div class="list">${a.map(gUpRow).join('')}</div>` : '') + (b.length ? `<div class="secth">Janvier</div><div class="list">${b.map(gUpRow).join('')}</div>` : ''); };
const gRow = (m, s, v, x = '') => `<span class="in"><span class="tx"><b>${m}</b><span>${s}</span></span><span class="val ${v < 0 ? 'neg' : 'pos'}">${gS(v)}</span>${x}</span>`;
const gChev = () => `<span class="chev">${ICON.chevR}</span>`;
const gTrow = (o, on) => `<button type="button" class="trow${on ? ' on' : ''}" data-i="${o.i}"><span class="ttx"><b>${o.m}</b><span>${o.c ? gDot(o.c) : ''}${o.d}</span></span><span class="tv">${gE(o.v)}</span></button>`;

Object.assign(GDEMO, {
  /* l'accueil (bouton Prévu, Ajouter, Épingler), puis la vraie ligne dans « À venir » */
  prevu: el => gStage(el, 'g2', `<div class="gsc ghome"><div class="gamt">35,00 €</div><div class="gmot">Cadeau Léa</div><div class="e3">
      <div class="knobs plain">${[['Dépense', 'neg'], ['dim. 24 janv.', '']].map(([t, c]) => `<div class="knob"><span class="kv"><span class="ktrack"><span class="kt ${c}"><span class="kg"><span class="kn">${t}</span></span></span></span></span></div>`).join('')}</div>
      <div class="okrow"><label class="f3 pv"><input type="checkbox">${ICON.clock}<span>Prévu</span></label><button type="button" class="ok vpill">Ajouter</button><label class="f3 st"><input type="checkbox">${ICON.star}<span>Épingler</span></label></div></div></div>
    <div class="gsc gup off"><h2>À venir</h2><div class="gl upc"></div></div>`, g => {
    const H = g.q('.ghome'), U = g.q('.gup'), P = g.q('.pv input'), S = g.q('.st input');
    const back = () => { H.classList.remove('off'); U.classList.add('off'); P.checked = S.checked = false; };
    g.q('.vpill').addEventListener('click', () => {
      const n = { id: 'n', m: 'Cadeau Léa', d: 'dim. 24 janv. · dans 9 j', v: -3500, pr: P.checked, s: S.checked };
      const L = [{ id: 'l', m: 'Assurance auto', d: 'mar. 19 janv. · dans 4 j', v: -4800, rec: 1 }, n], draw = () => { g.q('.gl').innerHTML = gUpList(L); };
      draw(); H.classList.add('off'); U.classList.remove('off');
      g.q('.gl').onclick = e => { const r = e.target.closest('.upc-star')?.closest('.row'); if (!r) return; const o = L.find(x => x.id === r.dataset.id); o.s = !o.s; gMove(g.box, '.gup .row', 'id', draw); };
      g.later(back, 5200);
    });
    return async () => { await g.tap('.f3.pv', 500); await g.tap('.f3.st', 500); await g.tap('.vpill', 300); g.rest(); await g.wait(3300); };
  }),

  /* une ligne du tableau, la fenêtre Modifier, puis la flèche ↶ en haut */
  annuler: el => {
    const row = (id, m, w, v, c) => `<button type="button" class="row" data-id="${id}"><i class="dot" style="background:${c}"></i>${gRow(m, w, v)}</button>`;
    const O = { a: ['Café', 'Porte-monnaie', -240, GCOL.pf], b: ['Cinéma', 'Compte courant', -1150, GCOL.cc] };
    return gStage(el, 'gann', `<div class="ghd"><b>Décembre</b><span class="hist"><button type="button" class="gu" disabled aria-label="Annuler">${ICON.undo}</button><button type="button" class="gr" disabled aria-label="Rétablir">${ICON.redo}</button></span></div><div class="lh"><span>Lundi 14 décembre</span></div><div class="list gl"></div>
      ${gSheet('', `<h2>Modifier</h2><div class="gfld big"></div><div class="gfld" data-f="m"></div><div class="btnrow"><button type="button" class="btn gno">Annuler</button><button type="button" class="btn danger">Supprimer</button><button type="button" class="btn primary gno">Enregistrer</button></div>`)}`, g => {
      const L = g.q('.gl'), U = g.q('.gu'), Rd = g.q('.gr'); let on = ['a', 'b'], cur = null, last = null;
      const draw = () => { L.innerHTML = on.map(i => row(i, ...O[i])).join(''); U.disabled = on.length === 2 || !last; Rd.disabled = !(last && on.length === 2); }; draw();
      const go = f => gMove(g.box, '.gl .row', 'id', () => { f(); draw(); });
      L.addEventListener('click', e => { const r = e.target.closest('.row'); if (!r) return; cur = r.dataset.id; g.q('.gfld.big').textContent = gE(O[cur][2]).replace(/\s€/, ''); g.q('[data-f="m"]').textContent = O[cur][0]; gOpen(g, true); });
      g.all('.gno').forEach(b => b.addEventListener('click', () => gOpen(g, false)));
      g.q('.danger').addEventListener('click', () => { gOpen(g, false); g.later(() => { last = null; if (on.length < 2) { on = ['a', 'b']; } last = cur; go(() => { on = ['a', 'b'].filter(i => i !== cur); }); g.toast('Supprimé.'); }, 380); });
      U.addEventListener('click', () => go(() => { on = ['a', 'b']; }));
      Rd.addEventListener('click', () => go(() => { on = on.filter(i => i !== last); }));
      return async () => { await g.tap('[data-id="b"]', 900); await g.tap('.danger', 1500); await g.tap('.gu', 1500); };
    });
  },

  /* ----- le tableau ----- */
  vues: el => {
    const O = [[3, 'jeu.', 'Jeudi 3', 'Boulangerie', -420, GCOL.pf, 'Porte-monnaie'], [5, 'sam.', 'Samedi 5', 'Loyer', -65000, GCOL.cc, 'Récurrent · Compte courant'], [6, 'dim.', 'Dimanche 6', 'Courses', -5961, GCOL.cc, 'Compte courant']];
    const N = { 3: 'jeu.', 4: 'ven.', 5: 'sam.', 6: 'dim.', 7: 'lun.' };
    const num = v => (v < 0 ? '−' : '') + gE(v).replace(/\s€/, '');
    return gStage(el, 'gvues', `<div class="vseg" data-seg="gvue"><button type="button" data-v="t">Tableau</button><button type="button" data-v="l" class="on">Liste</button></div>
      <div class="gfade"><div class="gp" data-p="l">${O.map(o => `<div class="lday"><div class="lh"><span>${o[2]} décembre</span><span class="num">${gS(o[4])}</span></div><div class="list"><div class="row"><i class="dot" style="background:${o[5]}"></i>${gRow(o[3], o[6], o[4])}</div></div></div>`).join('')}</div>
      <div class="gp off" data-p="t">${[3, 4, 5, 6, 7].map(d => { const o = O.find(x => x[0] === d); return `<div class="dayrow${d % 2 ? '' : ' alt'}"><div class="dcol"><span>${N[d]}</span><b>${d}</b></div><div class="cw"><div class="cells">${o ? `<div class="op"><span class="m"><span>${o[3]}</span></span><span class="v neg"><i class="dot" style="background:${o[5]}"></i>${num(o[4])}</span></div>` : ''}</div></div><div class="tot">${o ? `<span class="neg">${num(o[4])}</span>` : '<span class="z">—</span>'}</div></div>`; }).join('')}</div></div>`, g => {
      const set = v => { g.all('.vseg button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); g.all('.gp').forEach(p => p.classList.toggle('off', p.dataset.p !== v)); };
      g.q('.vseg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(b.dataset.v); });
      return async () => { await g.tap('[data-v="t"]', 1900); await g.tap('[data-v="l"]', 1000); };
    });
  },
  mois: el => {
    const M = [['2026', 'Novembre', 77746, 186410], ['2026', 'Décembre', 83198, 2000], ['2027', 'Janvier', 71240, 190000], ['2027', 'Février', 69800, 190000]];
    return gStage(el, 'gmois', `<div class="mt"><span class="yr"><span></span>${ICON.chevD}</span><h1 class="large"></h1></div>
      <div class="gbar"><div class="mbar-main"><span><small>Pertes</small><b class="neg"></b></span><span><small>Gains</small><b class="pos"></b></span><span><small>Différence</small><b></b></span></div></div>
      ${gSheet('', `<div class="sbar"><span class="l"></span><h2>Mois</h2><button type="button" class="rt">OK</button></div>${gWheelHtml(M.map(m => m[1] + ' ' + m[0]))}`)}`, g => {
      let i = 1; const T = g.q('.large'), B = g.all('.mbar-main b'); let W = null;
      const draw = () => { const m = M[i], d = m[3] - m[2]; g.q('.yr span').textContent = m[0]; T.textContent = m[1]; B[0].textContent = gE(m[2]); B[1].textContent = gE(m[3]); B[2].textContent = (d < 0 ? '-' : '') + gE(d); B[2].className = d < 0 ? 'neg' : 'pos'; };
      const go = n => { const j = Math.max(0, Math.min(M.length - 1, i + n)); if (j === i) return; i = j; T.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-60 * n}px)`, opacity: 0 }], { duration: 170, easing: 'ease-in' }).onfinish = () => { draw(); T.animate([{ transform: `translateX(${60 * n}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); }; };
      draw(); const mt = g.q('.mt'); let x0 = null, moved = false;
      // le doigt sur le nom du mois : on garde le geste pour la démonstration, la fiche ne part pas
      mt.addEventListener('pointerdown', e => { x0 = e.clientX; moved = false; }); 
      mt.addEventListener('touchmove', e => { if (x0 !== null) { if (e.cancelable) e.preventDefault(); if (!moved && Math.abs(e.touches[0].clientX - x0) > 30) { moved = true; go(e.touches[0].clientX < x0 ? 1 : -1); } } }, { passive: false });
      mt.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && x0 !== null && !moved && Math.abs(e.clientX - x0) > 30) { moved = true; go(e.clientX < x0 ? 1 : -1); } });
      for (const ev of ['pointerup', 'touchend', 'touchcancel']) mt.addEventListener(ev, () => { x0 = null; });
      mt.addEventListener('click', () => { if (moved) { moved = false; return; } if (!W) W = gWheel(g.q('.gwh'), i); else W.to(i); gOpen(g, true); });
      g.q('.rt').addEventListener('click', () => { gOpen(g, false); const j = W.get(); if (j !== i) { i = j; draw(); } });
      return async () => { await g.drag('.mt', -110, 0, () => go(1)); await g.drag('.mt', 110, 0, () => go(-1)); await g.tap('.large', 700); W.to(3); await g.wait(1000); await g.tap('.rt', 500); };
    });
  },
  suite: el => {
    const O = [['Café', '−2,40', GCOL.pf], ['Courses', '−59,61', GCOL.cc], ['Pharmacie', '−6,16', GCOL.cc], ['Cinéma', '−11,50', GCOL.pf], ['Essence', '−45,26', GCOL.cc]];
    const op = o => `<div class="op"><span class="m"><span>${o[0]}</span></span><span class="v neg"><i class="dot" style="background:${o[2]}"></i>${o[1]}</span></div>`;
    const day = (d, n, L, t, m) => `<div class="dayrow${d % 2 ? '' : ' alt'}"><div class="dcol"><span>${n}</span><b>${d}</b></div><div class="cw${m ? ' hasmore more' : ''}"><div class="cells">${L.map(op).join('')}</div>${m ? `<button type="button" class="nx" aria-label="Voir la suite">+${m}${ICON.chevR}</button>` : ''}</div><div class="tot"><span class="${L.length ? 'neg' : 'z'}">${t}</span></div></div>`;
    return gStage(el, 'gsuite', `<div class="dayh"><div>Jour</div><div>Opérations</div><div class="tr">Total</div></div>${day(11, 'ven.', [O[2]], '−6,16')}${day(12, 'sam.', O, '−124,93', 2)}${day(13, 'dim.', [], '—')}${day(14, 'lun.', [O[4]], '−45,26')}`, g => {
      const c = g.q('.hasmore .cells'), w = g.q('.hasmore'), upd = () => w.classList.toggle('more', c.scrollLeft < c.scrollWidth - c.clientWidth - 8);
      c.addEventListener('scroll', upd, { passive: true });
      g.q('.nx').addEventListener('click', () => c.scrollTo({ left: c.scrollWidth, behavior: 'smooth' }));
      return async () => { await g.drag('.hasmore', -120, 0, () => c.scrollTo({ left: c.scrollWidth, behavior: 'smooth' }), 1500); await g.drag('.hasmore', 120, 0, () => c.scrollTo({ left: 0, behavior: 'smooth' }), 900); };
    });
  },
  bas: el => gStage(el, 'gbas', `<div class="gbk"><div class="lh"><span>Samedi 26 décembre</span><span class="num">-45,12 €</span></div><div class="list"><div class="row"><i class="dot" style="background:${GCOL.cc}"></i>${gRow('Courses', 'Compte courant · 18:20', -4512)}</div></div></div><div class="gbar"><div class="mbar-detail gdet"><table><thead><tr><th></th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead><tbody><tr><th>Pertes</th><td class="neg">22,70 €</td><td class="neg">409,30 €</td><td class="neg">432,00 €</td></tr><tr><th>Gains</th><td class="pos">20,00 €</td><td>0,00 €</td><td class="pos">20,00 €</td></tr><tr><th>Cagnotte</th><td class="pos">111,90 €</td><td class="pos">1 855,10 €</td><td class="pos">1 967,00 €</td></tr></tbody></table></div>
      <div class="mbar-pv"><i class="dot" style="background:var(--yellow)"></i><span class="pvt">Prévisionnel : <b>1 932,00 €</b> · <span class="gn">avec 1 prévu</span> · </span><button type="button" class="pvtog short">Retirer</button></div>
      <button type="button" class="mbar-main"><span><small>Pertes</small><b class="neg">432,00 €</b></span><span><small>Gains</small><b class="pos">20,00 €</b></span><span><small>Différence</small><b class="neg">-412,00 €</b></span><span><small>Cagnotte</small><b class="pos">1 967,00 €</b></span></button></div>`, g => {
    let pv = true; const B = g.q('.pvt b');
    g.q('.pvtog').addEventListener('click', () => { pv = !pv; g.q('.pvtog').textContent = pv ? 'Retirer' : 'Compter'; g.q('.gn').textContent = pv ? 'avec 1 prévu' : 'sans les prévus'; gNum(B, pv ? 196700 : 193200, pv ? 193200 : 196700); });
    g.q('.mbar-main').addEventListener('click', () => g.q('.gdet').classList.toggle('on'));
    return async () => { await g.tap('.pvtog', 1500); await g.tap('.pvtog', 1300); await g.tap('.mbar-main', 2300); await g.tap('.mbar-main', 600); };
  }),
  cherche: el => {
    const O = [['Loyer', 'Sam. 5 déc. 2026 · récurrent', -65000], ['Courses', 'Dim. 6 déc. 2026 · Compte courant', -5961], ['Courses', 'Mar. 22 déc. 2026 · Compte courant', -4512]], Q = [['cour', [1, 2]], ['650', [0]], ['6 déc', [1]]];
    return gStage(el, 'gch search', `<div class="sfield">${ICON.search}<span class="gq">Motif, montant ou date</span></div><div class="sres"></div>`, g => {
      const F = g.q('.gq'), R = g.q('.sres'); let n = 0;
      const run = () => { const [q, L] = Q[n++ % Q.length], s = L.reduce((a, i) => a - O[i][2], 0); R.classList.add('off'); gType(g, F, q, 130);
        g.later(() => { R.innerHTML = `<div class="sres-h"><span><b>${L.length}</b> résultat${L.length > 1 ? 's' : ''} · décembre 2026</span><span>Pertes <b class="neg">${gE(s)}</b></span></div><div class="list">${L.map(i => `<div class="row">${gRow(...O[i])}</div>`).join('')}</div>`; R.classList.remove('off'); }, q.length * 130 + 250); };
      g.q('.sfield').addEventListener('click', run);
      return async () => { for (let i = 0; i < 3; i++) { await g.tap('.sfield', 300); g.rest(); await g.wait(2500); } };
    });
  },

  /* ----- à venir ----- */
  avlist: el => gStage(el, 'gav upc', '<div class="gl"></div>', g => {
    const L = [{ id: 'a', m: 'Loyer', d: 'mar. 5 janv. · dans 9 j', v: -65000, rec: 1 }, { id: 'b', m: 'Vacances : 2e paiement', d: 'ven. 15 janv. · dans 19 j', v: -32000, pr: 1 }, { id: 'c', m: 'Salaire', d: 'jeu. 28 janv. · dans 32 j', v: 190000, rec: 1 }];
    const draw = () => { g.q('.gl').innerHTML = gUpList(L); }; draw();
    g.q('.gl').addEventListener('click', e => { const s = e.target.closest('.upc-star'); if (!s) return; const o = L.find(x => x.id === s.closest('.row').dataset.id); o.s = !o.s; gMove(g.box, '.row', 'id', draw); });
    return async () => { await g.tap('[data-id="b"] .upc-star', 1900); await g.tap('[data-id="b"] .upc-star', 1200); };
  }),
  confirmer: el => gStage(el, 'gav upc', `<div class="gl"></div>${gSheet('', `<h2>Modifier</h2><div class="gfld big">45,00</div><div class="gfld">Coiffeur</div><button type="button" class="btn confirm">✓ C'est arrivé : le compter</button><div class="btnrow"><button type="button" class="btn gno">Annuler</button><button type="button" class="btn primary gno">Enregistrer</button></div>`)}`, g => {
    let L; const init = () => { L = [{ id: 'a', m: 'Coiffeur', d: 'lun. 4 janv. · dans 2 j', v: -4500, pr: 1 }, { id: 'b', m: 'Loyer', d: 'mar. 5 janv. · dans 3 j', v: -65000, rec: 1 }, { id: 'c', m: 'Salaire', d: 'jeu. 28 janv. · dans 26 j', v: 190000, rec: 1 }]; };
    const draw = () => { g.q('.gl').innerHTML = gUpList(L); }; init(); draw();
    g.q('.gl').addEventListener('click', e => { if (e.target.closest('[data-id="a"] .upc-main')) gOpen(g, true); });
    g.all('.gno').forEach(b => b.addEventListener('click', () => gOpen(g, false)));
    g.q('.confirm').addEventListener('click', () => { gOpen(g, false); g.later(() => { gMove(g.box, '.row', 'id', () => { L = L.filter(o => o.id !== 'a'); draw(); }); g.toast('Confirmé : compté dans les totaux.'); }, 380); g.later(() => gMove(g.box, '.row', 'id', () => { init(); draw(); }), 4200); });
    return async () => { await g.tap('[data-id="a"] .upc-main', 900); await g.tap('.confirm', 400); g.rest(); await g.wait(3000); };
  }),
  cloche: el => gStage(el, 'g2', `<div class="gsc ghome gtop"><div class="ghd"><span><small>samedi 9 janvier</small><b>Mon budget</b></span><button type="button" class="icb bell">${ICON.bell}<span class="bellb">1</span></button></div></div>
    <div class="gsc gup off"><h2>Notifications</h2><div class="gn1"><div class="secth">Prévus à régler</div><div class="card nitem"><div class="nhead"><span class="tx"><b>Coiffeur</b><span>Vendredi 8 janvier · Compte courant</span></span><span class="val neg">-45,00 €</span></div><div class="nacts"><button type="button" data-n="ok">C'est passé</button><button type="button" data-n="date">Changer la date</button><button type="button" class="del" data-n="del">Supprimer</button></div></div></div><div class="nempty off">${ICON.bell}<p>Aucune notification</p></div></div>`, g => {
    const T = { ok: 'Compté dans les totaux.', date: 'Nouvelle date enregistrée.', del: 'Supprimé.' };
    const see = v => { g.q('.gtop').classList.toggle('off', v); g.q('.gup').classList.toggle('off', !v); };
    g.q('.bell').addEventListener('click', () => { g.q('.gn1').classList.remove('off'); g.q('.nempty').classList.add('off'); see(true); });
    g.q('.nacts').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; g.q('.gn1').classList.add('off'); g.later(() => g.q('.nempty').classList.remove('off'), 300); if (b.dataset.n !== 'date') g.toast(T[b.dataset.n]); g.later(() => see(false), 2600); });
    return async () => { await g.tap('.bell', 1300); await g.tap('[data-n="ok"]', 400); g.rest(); await g.wait(2600); };
  }),

  /* ----- les récurrents ----- */
  recnew: el => {
    const av = (l, m, d, v, id) => `<div class="row" data-id="${id}"><span class="av" style="background:${GCOL.cc}">${l}</span><span class="in"><span class="tx"><b>${m}</b><span>${d}</span></span><span class="val neg">${gS(v)}</span>${gChev()}</span></div>`;
    return gStage(el, 'grec', `<div class="ghd"><b>Récurrents</b><button type="button" class="icb blue">${ICON.plus}</button></div><div class="list gl"></div>
      ${gSheet('', `<div class="sbar"><button type="button" class="l">Annuler</button><h2>Nouveau récurrent</h2><button type="button" class="rt">Ajouter</button></div><label class="glb">Motif<span class="gfld" data-f="m"></span></label><div class="grow"><label class="glb">Montant<span class="gfld" data-f="v"></span></label><label class="glb">Le … de chaque mois<span class="gfld" data-f="j"></span></label></div>`)}`, g => {
      const base = av('L', 'Loyer', 'Le 5 · tous les mois', -65000, 'l'), f = k => g.q(`[data-f="${k}"]`); g.q('.gl').innerHTML = base; let full = false;
      g.q('.icb').addEventListener('click', () => { full = false; f('m').textContent = f('v').textContent = f('j').textContent = ''; gMove(g.box, '.gl .row', 'id', () => { g.q('.gl').innerHTML = base; }); gOpen(g, true); g.later(() => gType(g, f('m'), 'Salle de sport', 60), 600); g.later(() => gType(g, f('v'), '29,90'), 1600); g.later(() => { gType(g, f('j'), '12'); full = true; }, 2200); });
      g.q('.l').addEventListener('click', () => gOpen(g, false));
      g.q('.rt').addEventListener('click', () => { if (!full) return; gOpen(g, false); g.later(() => { gMove(g.box, '.gl .row', 'id', () => { g.q('.gl').innerHTML = base + av('S', 'Salle de sport', 'Le 12 · tous les mois', -2990, 's'); }); g.toast('Récurrent ajouté.'); }, 380); });
      return async () => { await g.tap('.icb', 200); g.rest(); await g.wait(2300); await g.tap('.rt', 400); g.rest(); await g.wait(1900); };
    });
  },
  freq: el => gStage(el, 'gfreq', `<div class="list"><div class="row"><span class="av" style="background:${GCOL.cc}">A</span><span class="in"><span class="tx"><b>Assurance auto</b><span class="gfq">Le 12 · tous les mois</span></span><span class="val neg">-48,00 €</span></span></div></div>
      <div class="gfw"><span>Tous les</span>${gWheelHtml(['1', '2', '3', '4', '5', '6'], 'n')}${gWheelHtml(['mois', 'ans'], 'u')}</div>`, g => {
    let A, B; const upd = () => { if (!A || !B) return; const n = A.get() + 1, a = B.get() === 1; g.q('.gfq').textContent = 'Le 12 · ' + freqLabel(a ? n * 12 : n).toLowerCase(); };
    A = gWheel(g.q('.gwh.n'), 0, () => upd()); B = gWheel(g.q('.gwh.u'), 0, () => upd());
    return async () => { await g.drag('.gwh.n', 0, -70, () => A.to(2), 1500); await g.drag('.gwh.n', 0, 70, () => A.to(0), 700); await g.drag('.gwh.u', 0, -36, () => B.to(1), 1700); };
  }),
  recmod: el => {
    const day = (t, v, id) => `<div class="lday" data-id="${id}"><div class="lh"><span>${t}</span></div><div class="list"><button type="button" class="row"><i class="dot" style="background:${GCOL.cc}"></i>${gRow('Loyer', 'Récurrent · Compte courant', v)}</button></div></div>`;
    return gStage(el, 'grmod', `<div class="gl">${day('Samedi 5 décembre', -65000, 'd')}${day('Mardi 5 janvier', -65000, 'j')}</div>
      ${gSheet('', `<h2>Loyer</h2><div class="grow"><label class="glb">Montant<span class="gfld" data-f="v">650,00</span></label><label class="glb">Appliquer à partir de<span class="gfld">Janvier 2027 <i>▾</i></span></label></div><button type="button" class="btn primary">Enregistrer la modification</button>`)}`, g => {
      const V = g.q('[data-f="v"]'), J = g.q('[data-id="j"] .val'); let c = 65000, full = false;
      g.q('.gl').addEventListener('click', e => { if (!e.target.closest('.row')) return; full = false; V.textContent = gE(c).replace(/\s€/, ''); gOpen(g, true); g.later(() => { gType(g, V, c === 65000 ? '680,00' : '650,00', 110); full = true; }, 900); });
      g.q('.btn').addEventListener('click', () => { gOpen(g, false); if (!full) return; const o = c; c = c === 65000 ? 68000 : 65000; g.later(() => { gNum(J, o, c, x => '-' + gE(x)); J.closest('.list').classList.add('flash'); g.later(() => J.closest('.list').classList.remove('flash'), 1800); }, 420); });
      return async () => { await g.tap('[data-id="j"] .row', 1500); await g.wait(500); await g.tap('.btn', 400); g.rest(); await g.wait(2400); };
    });
  },

  /* ----- comptes ----- */
  comptes: el => {
    const A = { cc: ['Compte courant', 'Banque', 185500, GCOL.cc, [['Courses', 'le 6 · Compte courant', -5961], ['Loyer', 'le 5 · récurrent', -65000], ['Vers Livret A', 'le 2 · virement', -10000]]], la: ['Livret A', 'Banque', 360300, GCOL.la, [['Depuis Compte courant', 'le 2 · virement', 10000], ['Intérêts', 'le 1 · Livret A', 5210]]]}, tot = 545800;
    return gStage(el, 'gacc', `<div class="card cag"><div class="ctitle">Cagnotte totale</div><div class="huge pos">${gE(tot)}</div><div class="split">${Object.values(A).map(a => `<i style="flex:${a[2]};background:${a[3]}"></i>`).join('')}</div></div>
      <div class="acc-grid">${Object.entries(A).map(([k, a]) => `<button type="button" class="acc-tile" data-a="${k}"><span class="n">${a[0]}</span><small>${a[1]}</small><b style="color:${a[3]}">${gE(a[2])}</b></button>`).join('')}</div>
      ${gSheet('ghist', '<h2></h2><div class="sub"></div><div class="card"><div class="list"></div></div>')}`, g => {
      g.q('.acc-grid').addEventListener('click', e => { const t = e.target.closest('.acc-tile'); if (!t) return; const a = A[t.dataset.a]; g.q('.gsh h2').innerHTML = gDot(a[3]) + a[0]; g.q('.gsh .sub').innerHTML = `${a[1]} · solde aujourd'hui <b class="pos">${gE(a[2])}</b>`; g.q('.gsh .list').innerHTML = a[4].map(o => `<div class="item"><span class="main"><span class="t">${o[0]}</span><span class="s">${o[1]}</span></span><span class="amt ${o[2] < 0 ? 'neg' : 'pos'}">${gS(o[2])}</span></div>`).join(''); gOpen(g, true); });
      const cl = () => gOpen(g, false); g.q('.gveil').addEventListener('click', cl); g.q('.gsh').addEventListener('click', cl);
      return async () => { await g.tap('[data-a="cc"]', 1900); cl(); await g.wait(700); await g.tap('[data-a="la"]', 1900); cl(); await g.wait(500); };
    });
  },
  virement: el => gStage(el, 'gvir', `<div class="acc-grid">${[['cc', 'Compte courant', 185500], ['la', 'Livret A', 360300]].map(a => `<div class="acc-tile" data-a="${a[0]}"><span class="n">${a[1]}</span><small>Banque</small><b style="color:${GCOL[a[0]]}">${gE(a[2])}</b></div>`).join('')}</div><div class="pills"><button type="button" class="pill">${ICON.swap}Virement</button></div>
      ${gSheet('', `<h2>Ajouter</h2><div class="gfld big"></div><div class="mv"><div class="mvl">De</div><div class="seg accs"><span class="gch1">${gDot(GCOL.cc)}Compte courant</span></div><div class="mvl">Vers</div><div class="seg accs"><span class="gch1">${gDot(GCOL.la)}Livret A</span></div></div><div class="btnrow"><button type="button" class="btn gno">Annuler</button><button type="button" class="btn primary">Enregistrer</button></div>`)}`, g => {
    let a = 185500, b = 360300, full = false; const V = g.q('.gfld'), A = g.q('[data-a="cc"] b'), B = g.q('[data-a="la"] b');
    g.q('.pill').addEventListener('click', () => { full = false; V.textContent = ''; gOpen(g, true); g.later(() => { gType(g, V, '100,00', 110); full = true; }, 700); });
    g.q('.gno').addEventListener('click', () => gOpen(g, false));
    g.q('.primary').addEventListener('click', () => { gOpen(g, false); if (!full) return; g.later(() => { gNum(A, a, a - 10000); gNum(B, b, b + 10000); a -= 10000; b += 10000; }, 420); });
    return async () => { await g.tap('.pill', 1700); await g.tap('.primary', 300); g.rest(); await g.wait(2300); };
  }),
  solde: el => gStage(el, 'gsol', `<div class="ghd c"><b>${gDot(GCOL.cc)}Compte courant</b><small>Banque · solde aujourd'hui <b class="pos gt">1 855,00 €</b></small></div><div class="list afix"><button type="button" class="row"><span class="in"><span class="tx"><b class="lnk">Mettre à jour le solde</b><span>Indique le vrai montant d'aujourd'hui</span></span>${gChev()}</span></button></div><div class="card ghl"><div class="list gl"></div></div>
      ${gSheet('', `<h2>${gDot(GCOL.cc)}Mettre à jour le solde</h2><label class="glb">Ce que dit ta banque<span class="gfld" data-f="v"></span></label><p class="hint"></p><div class="btnrow"><button type="button" class="btn gno">Retour</button><button type="button" class="btn primary">Ajouter la ligne</button></div>`)}`, g => {
    const it = (m, s, v, id) => `<div class="item" data-id="${id}"><span class="main"><span class="t">${m}</span><span class="s">${s}</span></span><span class="amt neg">${gS(v)}</span></div>`, base = it('Courses', 'le 22 · 18:20', -4512, 'a') + it('Restaurant', 'le 21 · 20:00', -3226, 'b');
    const V = g.q('[data-f="v"]'), H = g.q('.hint'), P = g.q('.primary'); let ok = false; const L = g.q('.gl'); L.innerHTML = base;
    g.q('.afix .row').addEventListener('click', () => { ok = false; P.disabled = true; V.textContent = ''; H.textContent = 'Tape le montant pour voir la ligne qui sera ajoutée.'; L.innerHTML = base; g.q('.gt').textContent = gE(185500); gOpen(g, true); g.later(() => gType(g, V, '1840,00', 90), 700); g.later(() => { ok = true; P.disabled = false; H.innerHTML = `Écart de <b class="neg">15,00 €</b>. Une ligne sera ajoutée aujourd'hui :<br><b>Dépenses oubliées</b> <b class="neg">-15,00 €</b>`; }, 1500); });
    g.q('.gno').addEventListener('click', () => gOpen(g, false));
    P.addEventListener('click', () => { if (!ok) return; gOpen(g, false); g.later(() => { gMove(g.box, '.item', 'id', () => { L.innerHTML = it('Dépenses oubliées', 'le 27 · Compte courant', -1500, 'n') + base; }); gNum(g.q('.gt'), 185500, 184000); }, 420); });
    return async () => { await g.tap('.afix .row', 2700); await g.tap('.primary', 300); g.rest(); await g.wait(2300); };
  }),
  deux: el => gStage(el, 'gdeux', `<div class="lday"><div class="lh"><span>Lundi 21 décembre</span></div><div class="list gl"></div></div><div class="gkn e3"><div class="knobs plain"><div class="knob" role="button" tabindex="0"><span class="kv"><span class="ktrack"><span class="kt two"><span class="kg"><span class="kn">Deux comptes</span></span></span></span></span></div></div></div>
      ${gSheet('', `<h2>Deux comptes</h2><div class="sub">Total : <b>40,00 €</b>. Tape la part du 1er compte, le reste va sur l'autre.</div><div class="gduo"><span class="gch1">${gDot(GCOL.pf)}Porte-monnaie</span><span class="gfld" data-f="v"></span><span class="gch1">${gDot(GCOL.cc)}Compte courant</span><span class="gfld gr">Reste : —</span></div><div class="btnrow"><button type="button" class="btn gno">Annuler</button><button type="button" class="btn primary">OK</button></div>`)}`, g => {
    const V = g.q('[data-f="v"]'), R = g.q('.gr'), L = g.q('.gl'), cin = `<div class="row" data-id="c"><i class="dot" style="background:${GCOL.pf}"></i>${gRow('Café', 'Porte-monnaie', -240)}</div>`; let ok = false; L.innerHTML = cin;
    g.q('.knob').addEventListener('click', () => { ok = false; V.textContent = ''; R.textContent = 'Reste : —'; L.innerHTML = cin; gOpen(g, true); g.later(() => gType(g, V, '15,00', 120), 700); g.later(() => { R.textContent = 'Reste : 25,00 €'; ok = true; }, 1450); });
    g.q('.gno').addEventListener('click', () => gOpen(g, false));
    g.q('.primary').addEventListener('click', () => { if (!ok) return; gOpen(g, false); g.later(() => gMove(g.box, '.gl .row', 'id', () => { L.innerHTML = cin + `<div class="row" data-id="r"><span class="dots2"><i class="dot" style="background:${GCOL.pf}"></i><i class="dot" style="background:${GCOL.cc}"></i></span>${gRow('Restaurant', 'Porte-monnaie 15,00 € · Compte courant 25,00 €', -4000).replace('<span>Porte', '<span class="wrap">Porte')}</div>`; }), 420); });
    return async () => { await g.tap('.knob', 2300); await g.tap('.primary', 300); g.rest(); await g.wait(2500); };
  }),

  /* ----- objectifs et outils ----- */
  analyser: el => {
    const O = [{ i: 0, m: 'Courses', d: 'Dim. 6 décembre', v: 5961, c: GCOL.cc }, { i: 1, m: 'Restaurant', d: 'Lun. 21 décembre', v: 3226, c: GCOL.cc }, { i: 2, m: 'Cinéma', d: 'Sam. 12 décembre', v: 1150, c: GCOL.pf }], all = 41200;
    return gStage(el, 'gan', `<div class="list tlist">${O.map(o => gTrow(o)).join('')}</div><div class="tsum idle"></div>`, g => {
      const sel = new Set(), S = g.q('.tsum');
      const sum = () => { const L = O.filter(o => sel.has(o.i)), t = L.reduce((s, o) => s + o.v, 0); S.classList.toggle('idle', !L.length); S.innerHTML = L.length ? `<div class="tsl"><b>${L.length} dépense${L.length > 1 ? 's' : ''} : <span class="tst">${gE(t)}</span></b><span>${Math.round(t / all * 100)} % de tes dépenses du mois · à ce rythme, ${gE(t * 12)} par an</span></div>` : '<p class="tsh">Touche des lignes pour les additionner.</p>'; };
      sum(); g.q('.tlist').addEventListener('click', e => { const r = e.target.closest('.trow'); if (!r) return; const i = +r.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); r.classList.toggle('on', sel.has(i)); sum(); });
      return async () => { await g.tap('[data-i="1"]', 900); await g.tap('[data-i="2"]', 1700); };
    });
  },
  objectif: el => {
    const O = [{ i: 0, m: 'Restaurant', d: 'Lun. 21 décembre', v: 3226, c: GCOL.cc }, { i: 1, m: 'Cinéma', d: 'Sam. 12 décembre', v: 1150, c: GCOL.pf }, { i: 2, m: 'Concert', d: 'Ven. 18 décembre', v: 4500, c: GCOL.cc }], max = 12000;
    return gStage(el, 'gob', `<div class="secth">Décembre</div><div class="list objl"><button type="button" class="row objr"><span class="in"><span class="tx"><b>Sorties</b><span class="gln"></span><span class="obar"><i></i></span></span>${gChev()}</span></button></div><p class="hint">Chaque objectif repart à zéro le 1er du mois.</p>
      ${gSheet('', `<h2>Ajouter à « Sorties »</h2><div class="list tlist">${O.map(o => gTrow(o)).join('')}</div><div class="btnrow"><button type="button" class="btn gno">Retour</button><button type="button" class="btn primary" disabled>Ajouter</button></div>`)}`, g => {
      const add = new Set(); let s = 0; const B = g.q('.obar i'), Ln = g.q('.gln'), P = g.q('.primary');
      const draw = () => { const r = max - s, k = s / max; B.style.width = Math.min(100, k * 100) + '%'; g.q('.objr').classList.toggle('near', k >= .8 && r >= 0); Ln.textContent = `${gE(s)} sur ${gE(max)} · il reste ${gE(r)}`; }; draw();
      const clr = () => { add.clear(); g.all('.trow').forEach(x => x.classList.remove('on')); P.disabled = true; P.textContent = 'Ajouter'; };
      g.q('.objr').addEventListener('click', () => { if (s) { s = 0; draw(); } clr(); gOpen(g, true); });
      g.q('.tlist').addEventListener('click', e => { const r = e.target.closest('.trow'); if (!r) return; const i = +r.dataset.i; add.has(i) ? add.delete(i) : add.add(i); r.classList.toggle('on', add.has(i)); P.disabled = !add.size; P.textContent = add.size ? `Ajouter (${add.size})` : 'Ajouter'; });
      g.q('.gno').addEventListener('click', () => gOpen(g, false));
      P.addEventListener('click', () => { const t = O.filter(o => add.has(o.i)).reduce((a, o) => a + o.v, 0); gOpen(g, false); g.later(() => { s = t; draw(); }, 420); });
      return async () => { await g.tap('.objr', 900); await g.tap('[data-i="0"]', 300); await g.tap('[data-i="2"]', 500); await g.tap('.primary', 300); g.rest(); await g.wait(2600); };
    });
  },
  etsi: el => {
    const O = [{ i: 0, m: 'Salle de sport', d: 'Tous les mois, le 12', v: 2990 }, { i: 1, m: 'Streaming', d: 'Tous les mois, le 3', v: 1399 }, { i: 2, m: 'Abonnement téléphone', d: 'Tous les mois, le 12', v: 1599 }];
    return gStage(el, 'gan', `<div class="list tlist">${O.map(o => gTrow(o)).join('')}</div><div class="tsum idle"></div>`, g => {
      const sel = new Set(), S = g.q('.tsum');
      const sum = () => { const L = O.filter(o => sel.has(o.i)), t = L.reduce((s, o) => s + o.v, 0) * 12; S.classList.toggle('idle', !L.length); S.innerHTML = L.length ? `<div class="tsl"><b>Sans ${L.length === 1 ? `« ${L[0].m} »` : `ces ${L.length} récurrents`} : <span class="tst">${gE(t)}</span> de plus en un an</b></div>` : '<p class="tsh">Sélectionne un récurrent pour voir ce que tu garderais.</p>'; };
      sum(); g.q('.tlist').addEventListener('click', e => { const r = e.target.closest('.trow'); if (!r) return; const i = +r.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); r.classList.toggle('on', sel.has(i)); sum(); });
      return async () => { await g.tap('[data-i="0"]', 1300); await g.tap('[data-i="1"]', 1700); };
    });
  },

  /* ----- récap et export ----- */
  bilan: el => gStage(el, 'gbil', `<div class="seg" data-seg="gbil"><button type="button" data-v="m" class="on">Mois</button><button type="button" data-v="y">Année</button></div><div class="gfade">
      <div class="gp" data-p="m"><div class="card rc"><div class="cap">Différence du mois</div><div class="big pos">1 187,60 €</div><div class="pg2"><div><span class="cap">Pertes</span><b class="neg">712,40 €</b></div><div><span class="cap">Gains</span><b class="pos">1 900,00 €</b></div></div></div><div class="list"><div class="row"><span class="in"><span class="tx"><b>Solde fin de mois</b></span><span class="val pos">1 967,00 €</span></span></div></div></div>
      <div class="gp off" data-p="y"><div class="card rc"><div class="cap">Épargné en 2026</div><div class="big pos">3 351,70 €</div><div class="legend"><span><i class="dot" style="background:var(--green)"></i>Gains 22 864,10 €</span><span><i class="dot" style="background:var(--red)"></i>Pertes 19 512,40 €</span></div><div class="pg2"><div><span class="cap">Solde</span><b class="pos">1 967,00 €</b></div><div><span class="cap">Espèces · compte</span><b class="sm">111,90 € · 1 855,10 €</b></div></div></div></div></div>`, g => {
    const set = v => { g.all('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); g.all('.gp').forEach(p => p.classList.toggle('off', p.dataset.p !== v)); const b = g.q(`[data-p="${v}"] .big`); gNum(b, 0, v === 'm' ? 118760 : 335170); };
    g.q('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(b.dataset.v); });
    return async () => { await g.tap('[data-v="y"]', 2000); await g.tap('[data-v="m"]', 1200); };
  }),
  annee: el => {
    const M = [['Août', 'Août', 1900, 1712], ['Sept.', 'Septembre', 1900, 1390], ['Oct.', 'Octobre', 1964, 887], ['Nov.', 'Novembre', 1900, 814], ['Déc.', 'Décembre', 620, 832]], mx = 1964;
    return gStage(el, 'g2 gannee', `<div class="gsc gy"><div class="gyt">2026</div><div class="list yl">${M.map((m, i) => { const d = (m[2] - m[3]) * 100; return `<button type="button" class="row${i === 4 ? ' now' : ''}" data-i="${i}"><span class="in"><span class="mn">${m[0]}</span><span class="yb"><i style="width:${m[2] / mx * 100}%;background:var(--green)"></i><i style="width:${m[3] / mx * 100}%;background:var(--red)"></i></span><span class="val ${d < 0 ? 'neg' : 'pos'}">${gS(d)}</span></span></button>`; }).join('')}</div></div>
      <div class="gsc gm off"><div class="gyt"></div><div class="card rc"><div class="cap">Différence du mois</div><div class="big"></div><div class="pg2"><div><span class="cap">Pertes</span><b class="neg"></b></div><div><span class="cap">Gains</span><b class="pos"></b></div></div></div></div>`, g => {
      const Y = g.q('.gy'), Mo = g.q('.gm'), back = () => { Y.classList.remove('off'); Mo.classList.add('off'); };
      g.q('.yl').addEventListener('click', e => { const r = e.target.closest('.row'); if (!r) return; const m = M[r.dataset.i], d = (m[2] - m[3]) * 100, b = g.q('.big'); g.q('.gm .gyt').textContent = m[1]; b.className = 'big ' + (d < 0 ? 'neg' : 'pos'); gNum(b, 0, d, x => (x < 0 ? '-' : '') + gE(x)); g.q('.gm .pg2 .neg').textContent = gE(m[3] * 100); g.q('.gm .pg2 .pos').textContent = gE(m[2] * 100); Y.classList.add('off'); Mo.classList.remove('off'); g.later(back, 3000); });
      return async () => { await g.tap('[data-i="2"]', 300); g.rest(); await g.wait(3000); };
    });
  },
  export: el => gStage(el, 'g2 gexp', `<div class="gsc ge1"><button type="button" class="pill">${ICON.down}Exporter 2026 en Excel</button></div><div class="gsc ge2 off"><div class="gxls"><div class="gxt"><b>Récap 2026</b><span>Opérations 2026</span><span>Janvier</span><span>Février</span></div><div class="gxg">${[['Mois', 'Dépenses', 'Gains', 'Différence'], ['Janvier', '1 512,40', '1 900,00', '387,60'], ['Février', '1 204,10', '1 900,00', '695,90'], ['Mars', '1 388,00', '1 950,00', '562,00'], ['Avril', '1 610,20', '1 900,00', '289,80']].map((r, i) => `<div class="gxr${i ? '' : ' h'}">${r.map((c, j) => `<span${i && j === 1 ? ' class="neg"' : i && j > 1 ? ' class="pos"' : ''}>${c}</span>`).join('')}</div>`).join('')}</div></div></div>
      ${gSheet('', `<div class="sbar"><button type="button" class="l">Annuler</button><h2>Exporter en Excel</h2><button type="button" class="rt">Exporter</button></div>${gWheelHtml(['2024', '2025', '2026', '2027', '2028'])}`)}`, g => {
    let W = null; const a = g.q('.ge1'), b = g.q('.ge2');
    g.q('.pill').addEventListener('click', () => { if (!W) W = gWheel(g.q('.gwh'), 2); gOpen(g, true); });
    g.q('.l').addEventListener('click', () => gOpen(g, false));
    g.q('.rt').addEventListener('click', () => { const y = 2024 + W.get(); g.q('.gxt').children[0].textContent = 'Récap ' + y; g.q('.gxt').children[1].textContent = 'Opérations ' + y; gOpen(g, false); g.later(() => { a.classList.add('off'); b.classList.remove('off'); }, 350); g.later(() => { b.classList.add('off'); a.classList.remove('off'); }, 4600); });
    return async () => { await g.tap('.pill', 1100); await g.tap('.rt', 300); g.rest(); await g.wait(4300); };
  })
});

/* v1.38 : place gardée sous les listes des Outils = hauteur réelle de la bulle du bas */
const sumRO = window.ResizeObserver ? new ResizeObserver(es => { for (const e of es) { const b = e.target, pg = b.closest('.tools'); if (!pg) continue; const r = b.getBoundingClientRect(); pg.style.setProperty('--sumh', Math.ceil(window.innerHeight - r.top + 16) + 'px'); } }) : null;
new MutationObserver(() => { $$('.tools .tsum').forEach(b => { if (!b.__ro && sumRO) { b.__ro = 1; sumRO.observe(b); } }); }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

/* v1.38 : page « À venir » : le haut de page (date, Mon budget, boutons, bandeau) est recopié en tête de la liste.
   La liste défile toute seule (défilement du système, rebond compris) : tout bouge d'un seul bloc, sans calcul pendant le geste.
   Sur la page À venir posée, la copie remplace le vrai haut ; pendant un glissement vers la saisie, le vrai haut revient. */

function viewHome(app) {
  const d = now();
  const ON = accOn(), accSig = JSON.stringify(ON ? accList().map(a => [a.id, a.n, a.e, a.o]) : 0);
  const NP = ON ? 3 : 2;
  app.innerHTML = `<div data-view="home" class="homeview">
    <div class="amb"></div>
    <header class="top home-top" data-nohist="1"><div class="tt"><div class="sub"><span id="dateLine">${esc(JOURS[d.getDay()])} ${d.getDate()} ${esc(MOIS[d.getMonth()].toLowerCase())}</span><span class="syncslot"></span></div><h1 class="large">Mon budget</h1></div>
      <div class="acts"><a href="#/notifications" aria-label="Notifications" class="icb bell">${ICON.bell}<span class="bellb" hidden></span></a><a href="#/recherche" aria-label="Rechercher" class="icb">${ICON.search}</a><a href="#/reglages" aria-label="Réglages" class="icb big">${ICON.gear}</a></div></header>
    ${banner()}
    <div class="pager" id="pager"><div class="pg"><main class="home p0" id="upPage"></main></div><div class="pg">
    <main class="home p1 h2"><div class="stage" id="stage">
      <form class="hero" id="barForm" autocomplete="off">
        <input id="montant" class="amt-in" type="text" inputmode="decimal" placeholder="0,00 €" enterkeyhint="next" aria-label="Montant">
        <input id="motif" class="motif-in" type="text" placeholder="Motif (courses, loyer…)" enterkeyhint="done" aria-label="Motif">
        <button type="submit" hidden></button>
      </form>
      <div class="e3" id="entry">
        <div class="knobs plain" id="knobs"></div>
        <div class="okrow"><label class="f3 pv" aria-label="Prévu : pas encore arrivé, ne compte pas tant que tu ne l'as pas confirmé"><input type="checkbox" id="hPr">${ICON.clock}<span>Prévu</span></label><button type="button" class="ok vpill off" id="btnOk" disabled>Ajouter</button><label class="f3 st" aria-label="Épingler dans « À venir »"><input type="checkbox" id="hStar">${ICON.star}<span>Épingler</span></label></div>
      </div>
    </div></main></div>
    <div class="pg"><main class="home p2" id="infoPage"></main></div>
    ${ON ? '<div class="pg"><main class="home accpage" id="accPage"></main></div>' : ''}
    </div>
    <div class="dots" id="dots" role="tablist">${['À venir', 'Saisie', 'Repères du mois', 'Mes comptes'].slice(0, NP + 1).map((l, i) => `<button type="button" class="${i === 1 ? 'on home' : ''}" role="tab" aria-label="${l}" data-pg="${i}"></button>`).join('')}</div></div>`;

  const input = $('#motif'), amt = $('#montant');
  // ----- l'état de la saisie -----
  const SENS = sensList();
  const ACCS = () => ON ? accList().map(a => ({ v: a.id, t: a.n, dot: accColor(a.id) })) : [{ v: 'cb', t: 'Carte' }, { v: 'esp', t: 'Espèces' }];
  const last = localStorage.getItem('budget-acc');
  const st = { kind: -1, acc: ON ? (last && S.profile.comptes[last] ? last : accDefault(false)) : (localStorage.getItem('budget-mode') || 'cb'), from: null, to: null, day: 0, obj: '', objHand: false };
  const noon = off => { const x = now(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() + off); return x; };
  const DAYS = []; for (let i = -400; i <= 400; i++) DAYS.push(i);
  const dayLabel = off => {
    if (off === 0) return "Aujourd'hui"; if (off === -1) return 'Hier'; if (off === -2) return 'Avant-hier'; if (off === 1) return 'Demain'; if (off === 2) return 'Après-demain';
    const x = noon(off); return `${JOURS_C[x.getDay()]} ${x.getDate()} ${MOIS_C[x.getMonth()]}${x.getFullYear() !== now().getFullYear() ? ' ' + x.getFullYear() : ''}`;
  };
  function presetMove(kind) {
    const l = accList(), banks = l.filter(a => !a.e), cash = l.filter(a => a.e);
    const other = (x, pool) => (pool.find(a => a.id !== x) || l.find(a => a.id !== x) || l[0])?.id;
    const from = kind === 'depot' ? accDefault(true) : accDefault(false);
    st.from = from; st.to = kind === 'ret' ? other(from, cash) : kind === 'depot' ? other(from, banks) : other(from, S.profile.comptes[from]?.e ? cash : banks);
  }
  // les boutons : un par thème ; glisser haut / bas = choix suivant ou précédent, toucher = la roulette avec tous les choix
  // le mois de la date choisie (les objectifs proposés sont ceux de ce mois-là)
  const selK = () => { const d = now(); if (st.day) d.setDate(d.getDate() + st.day); return mkey(d.getFullYear(), d.getMonth() + 1); };
  const objAuto = () => { if (!st.objHand && st.kind === -1) st.obj = objMatch(input.value, selK()); };
  function knobList() {
    // Type et Date toujours sur la 1re ligne ; dessous, le compte, ou De et Vers côte à côte : rien ne saute en changeant de type
    const L = [{ k: 'type', l: 'Type', items: SENS.map(([v, t]) => ({ v, t, c: v === -1 ? 'neg' : v === 1 ? 'pos' : 'mv' })), get: () => st.kind, set: v => { st.kind = v; if (MOVE(v)) presetMove(v); } }];
    // peu de jours, puis « Autre date… » en haut comme en bas ; une date choisie ailleurs reste affichée à sa place
    const near = [-2, -1, 0, 1, 2];
    if (!near.includes(st.day)) { near.push(st.day); near.sort((a, b) => a - b); }
    const other = { v: 'other', t: 'Autre date…', c: 'none', defer: true };
    L.push({ k: 'date', l: 'Date', items: [other].concat(near.map(v => ({ v, t: dayLabel(v) })), [other]), get: () => st.day, set: v => { if (v === 'other') setTimeout(otherDate, 260); else { st.day = v; objAuto(); } } });
    if (MOVE(st.kind) && ON) {
      // même compte des deux côtés : les deux s'échangent ; le type suit les comptes (c'est lui qui est enregistré)
      const syncKind = () => { if (st.from && st.to && st.from !== st.to) st.kind = moveKind(st.from, st.to); };
      L.push({ k: 'from', l: 'De', pre: 'De', items: ACCS(), get: () => st.from, set: v => { if (v === st.to && st.from) st.to = st.from; st.from = v; syncKind(); } });
      L.push({ k: 'to', l: 'Vers', pre: 'Vers', items: ACCS(), get: () => st.to, set: v => { if (v === st.from && st.to) st.from = st.to; st.to = v; syncKind(); } });
    } else L.push({ k: 'acc', l: 'Compte', items: ACCS().concat(ON && accList().length > 1 ? [{ v: '__2', t: 'Deux comptes', c: 'two' }] : []), get: () => st.acc, set: v => { if (v === '__2' && st.acc !== '__2') st.acc1 = st.acc; st.acc = v; if (v !== '__2') { localStorage.setItem('budget-acc', v); st.two = null; } } });
    const OB = st.kind === -1 ? OBJS(selK()) : [];
    if (OB.length) {
      if (st.obj && !OB.some(o => o.id === st.obj)) st.obj = '';
      L.push({ k: 'obj', l: 'Objectif', items: [{ v: '', t: 'Sans objectif', c: 'none' }].concat(OB.map(o => ({ v: o.id, t: o.n }))), get: () => st.obj, set: v => { st.obj = v; st.objHand = true; } });
    }
    return L;
  }
  let KN = [];
  const ktHtml = (it, cls = '', pre = '') => it ? `<span class="kt ${cls} ${it.c || ''} ${pre || it.dot ? 'hasdot' : ''}">${pre ? `<small>${pre}</small>` : ''}<span class="kg">${it.dot ? `<i class="adot" style="background:${it.dot}"></i>` : ''}<span class="kn">${esc(it.t)}</span></span></span>` : `<span class="kt ${cls}"></span>`;
  function drawKnobs() {
    KN = knobList();
    $('#knobs').innerHTML = KN.map(K => {
      const i = Math.max(0, K.items.findIndex(x => x.v === K.get()));
      return `<div class="knob" data-k="${K.k}" role="button" tabindex="0" aria-label="${esc(K.l)} : ${esc(K.items[i].t)}. Touche ou reste appuyé pour choisir.">
        <span class="kv"><span class="ktrack">${ktHtml(K.items[i - 1], 'p', K.pre)}${ktHtml(K.items[i], '', K.pre)}${ktHtml(K.items[i + 1], 'n', K.pre)}</span></span>${ICON.updown}</div>`;
    }).join('');
    $$('#knobs .knob').forEach((el, j) => { const i = KN[j].items.findIndex(x => x.v === KN[j].get()); el.classList.toggle('first', i <= 0); el.classList.toggle('last', i >= KN[j].items.length - 1); const on = !!GWK && GWK === KN[j].k && !!$('#gw'); el.classList.toggle('gwsrc', on); el.classList.toggle('gwback', on && !!$('#gw')?.dataset.closing); });
    fitKt();
    refresh();
  }
  function fitKt() {
    $$('#knobs .kt:not(.p):not(.n)').forEach(t => {
      const kn = $('.kn', t) || t, over = () => kn.scrollWidth > kn.clientWidth + 0.5 || t.scrollWidth > t.clientWidth + 0.5;
      const kb = t.closest('.knob'); kb.classList.remove('slim');
      t.style.fontSize = ''; t.classList.remove('wrap', 'cut');
      const f0 = parseFloat(getComputedStyle(t).fontSize) || 15.5, shrink = () => { let fs = f0; t.style.fontSize = ''; while (over() && fs > 13) { fs -= 0.5; t.style.fontSize = fs + 'px'; } };
      shrink();
      if (over()) { kb.classList.add('slim'); shrink(); }   // un peu plus de place : sans le petit signe
      if (over()) t.classList.add('cut');   // encore trop long : une seule ligne, finie par « … »
    });
  }
  // « Autre date » : la roulette de date habituelle
  function otherDate() {
    dropKb();   // le choix du jour s'ouvre en bas : le clavier ne doit pas le cacher
    const inp = document.createElement('input'); inp.className = 'dpin'; inp.value = isoDate(noon(st.day));
    inp.addEventListener('change', () => {
      const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(inp.value); if (!m) return;
      const t = noon(0), x = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
      st.day = Math.round((x - t) / 86400000); objAuto(); drawKnobs();
    });
    dateOpen(inp);
  }
  // rester appuyé (0,25 s) ou glisser : la roulette de verre s'ouvre, on glisse, on relâche = choisi.
  // Simple toucher : elle reste ouverte, on fait défiler ou on touche un choix ; toucher à côté ferme.
  (() => {
    const box = $('#knobs');
    let g = null;
    const kOf = el => [...box.children].indexOf(el);
    const openFor = (j, hold, y0) => {
      const K = KN[j], el = box.children[j];
      const i0 = Math.max(0, K.items.findIndex(x => x.v === K.get()));
      GWK = K.k; el.classList.add('gwsrc');
      return glassWheel(el, K.items, i0, { hold, y0, pre: K.pre, onClose: () => { refresh(); if (K.k === 'acc' && st.acc === '__2') twoSheet(); }, redraw: drawKnobs, onPick: i => { if (KN[j] === K || KN[j]?.k === K.k) KN[j].set(K.items[i].v); } });
    };
    box.addEventListener('contextmenu', e => { if (e.target.closest('.knob')) e.preventDefault(); });
    box.addEventListener('pointerdown', e => {
      let el = e.target.closest('.knob'); if (!el || (e.pointerType === 'mouse' && e.button)) return;
      const old = $('#gw'); if (old && !old.dataset.closing) return;
      if (old) { const j0 = kOf(el); old.__finish?.(); el = box.children[j0] || el; }   // une roulette qui se referme n'empêche pas le geste suivant
      e.preventDefault();
      el.classList.add('press'); try { el.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      g = { el, j: kOf(el), x0: e.clientX, y0: e.clientY, wheel: null, t: null, mouse: e.pointerType === 'mouse' };
      if (!g.mouse) g.t = setTimeout(() => { if (g && !g.wheel) { g.wheel = openFor(g.j, true, g.y0); navigator.vibrate?.(8); } }, 250);
    });
    box.addEventListener('pointermove', e => {
      if (!g) return;
      if (g.wheel) { g.wheel.move(e.clientY); return; }
      if (!g.mouse && Math.abs(e.clientY - g.y0) > 8) { clearTimeout(g.t); g.wheel = openFor(g.j, true, g.y0); g.wheel.move(e.clientY); }
    });
    const end = e => {
      if (!g) return;
      const G = g; g = null; clearTimeout(G.t); G.el.classList.remove('press');
      if (G.wheel) { G.wheel.release(); return; }
      if (e.type === 'pointercancel') return;
      openFor(G.j, false);   // simple toucher
    };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    box.addEventListener('keydown', e => { const el = e.target.closest('.knob'); if (!el) return;
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); openFor(kOf(el), false); } });
  })();

  let cents = null;
  const dropKb = () => { const a = document.activeElement; if (a === amt || a === input) a.blur(); };
  function refresh() {
    if (!document.contains(amt)) return;   // la page a changé entre-temps
    const raw = amt.value.trim();
    const a = parseAmount(raw);
    cents = a == null ? null : Math.abs(a);
    $('#btnOk').disabled = !(cents > 0 && !(MOVE(st.kind) && ON && st.from === st.to));
    $('#btnOk').classList.toggle('off', !(cents > 0 && !$('#btnOk').disabled));
  }
  amt.addEventListener('input', () => {
    const raw = amt.value.trim();
    if ((raw.startsWith('-') || raw.startsWith('−')) && st.kind !== -1) { st.kind = -1; drawKnobs(); }
    else if (raw.startsWith('+') && st.kind !== 1) { st.kind = 1; drawKnobs(); }
    refresh();
  });
  input.addEventListener('input', refresh);
  // motif déjà compté dans un objectif : l'objectif se choisit tout seul (on peut toujours le changer)
  input.addEventListener('input', () => { if (st.objHand || st.kind !== -1) return; const g = objMatch(input.value, selK()); if (g !== st.obj) { st.obj = g; if (!$('#gw')) drawKnobs(); } });
  // toucher le fond vide de la page de saisie : le clavier se ferme, c'est tout
  $('.home.p1').addEventListener('pointerdown', e => { if (!e.target.closest('input,.knob,.f3,.ok,button,a')) dropKb(); });
  let sw = null;
  $('.home.p1').addEventListener('touchstart', e => { const t = e.touches[0]; sw = e.touches.length === 1 && !e.target.closest('.knob') ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  $('.home.p1').addEventListener('touchmove', e => {
    if (!sw) return; const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) { sw = null; return; }   // c'est un changement de page
    if (dy > 40 && dy > Math.abs(dx) * 1.5) { sw = null; dropKb(); }
  }, { passive: true });
  // toucher un choix, une icône ou Valider ne ferme pas le clavier (et rien ne disparaît sous le doigt)
  const entry = $('#entry');
  entry.addEventListener('touchstart', e => { if (e.target.closest('.knob,.f3,.ok')) { e.preventDefault(); entry.classList.add('touch'); } }, { passive: false });
  let tdown = null;
  entry.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const t = e.target.closest('.f3,.ok'); if (t) { e.preventDefault(); tdown = t; } });
  entry.addEventListener('pointerup', e => {
    const t = tdown; tdown = null;
    setTimeout(() => entry.classList.remove('touch'), 60);
    if (!t || e.pointerType === 'mouse' || document.elementFromPoint(e.clientX, e.clientY)?.closest('.f3,.ok') !== t) return;
    if (t.classList.contains('ok')) return save();
    const cb = $('input', t); cb.checked = !cb.checked; cb.dispatchEvent(new Event('change', { bubbles: true }));
  });
  entry.addEventListener('pointercancel', () => { tdown = null; entry.classList.remove('touch'); refresh(); });
  // filet de sécurité : le clavier de l'iPhone s'est refermé mais la case garde le curseur → on la lâche
  let kbSeen = false;
  const onVV = () => {
    if (!document.contains(entry)) return window.visualViewport.removeEventListener('resize', onVV);
    if (FINE() || ![amt, input].includes(document.activeElement)) { kbSeen = false; return; }
    const kb = window.innerHeight - window.visualViewport.height;
    if (kb > 150) kbSeen = true; else if (kbSeen && kb < 80) { kbSeen = false; document.activeElement.blur(); }
  };
  window.visualViewport?.addEventListener('resize', onVV);

  // iOS ne doit jamais faire glisser la page pour montrer le champ : tout est déjà au-dessus du clavier
  const noShift = () => { if (FINE()) return; [0, 60, 320].forEach(t => setTimeout(() => { if (window.scrollY || document.scrollingElement?.scrollTop) window.scrollTo(0, 0); }, t)); };
  [amt, input].forEach(x => { x.addEventListener('focus', noShift); x.addEventListener('blur', () => { kbSeen = false; }); });
  // iOS fait monter la page pour « montrer » le champ pendant que le clavier sort, puis elle redescend : on l'empêche dès le toucher
  [amt, input].forEach(x => {
    let t0 = null;
    x.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = !FINE() && document.activeElement !== x && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
    x.addEventListener('touchend', e => {
      const a = t0; t0 = null; if (!a) return;
      const t = e.changedTouches[0]; if (Math.hypot(t.clientX - a.x, t.clientY - a.y) > 10) return;   // c'était un glissement
      e.preventDefault(); x.focus({ preventScroll: true });
      const n = x.value.length; try { x.setSelectionRange(n, n); } catch (err) { /* rien */ }
    }, { passive: false });
  });
  amt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.focus(); } });
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    if (cents > 0) return save();
    input.blur();   // sans montant, la coche ferme seulement le clavier
  });
  $('#barForm').addEventListener('submit', e => { e.preventDefault(); save(); });
  $('#btnOk').addEventListener('click', save);

  // deux comptes : on tape seulement la part du 1er compte, le reste va sur le 2e
  function twoSheet() {
    const accs = accList(), cash = accBase(true), main = accDefault(false);
    const tw = st.two || { a: cash && cash !== main ? cash : accs[0].id, b: main && main !== cash ? main : accs[1].id, part: null };
    const totIn = !(cents > 0);
    openSheet(`<h2>Deux comptes</h2>
      <div class="sub" id="tTot">${totIn ? 'Tape le total, puis la part du 1er compte.' : `Total : <b>${esc(money(cents))}</b>. Tape la part du 1er compte, le reste va sur l'autre.`}</div>
      <div class="form two">
        ${totIn ? `<label class="tw-l">Total<input id="t0" type="text" inputmode="decimal" placeholder="0,00" aria-label="Total"></label>` : ''}
        <div class="tw-r"><div class="tw-a">${segHtml('tA', accOpts(), tw.a, 'accs')}</div><input id="tP" type="text" inputmode="decimal" placeholder="0,00" aria-label="Part du 1er compte" value="${tw.part ? esc((tw.part / 100).toFixed(2).replace('.', ',')) : ''}"></div>
        <div class="tw-r"><div class="tw-a">${segHtml('tB', accOpts(), tw.b, 'accs')}</div><span class="tw-rest" id="tR">Reste : —</span></div>
        <div class="err" id="tErr"></div>
      </div>
      <div class="btnrow"><button class="btn" id="tNo">Annuler</button><button class="btn primary" id="tOk">OK</button></div>`, p => {
      const A = bindSeg(p, 'tA', () => { if (A.get() === B.get()) B.set(accs.find(x => x.id !== A.get()).id); calc(); }), B = bindSeg(p, 'tB', () => { if (A.get() === B.get()) A.set(accs.find(x => x.id !== B.get()).id); calc(); });
      const total = () => totIn ? Math.abs(parseAmount($('#t0', p).value) || 0) : cents;
      const calc = () => { const T = total(), P = Math.abs(parseAmount($('#tP', p).value) || 0), r = T - P; $('#tR', p).textContent = 'Reste : ' + (T && P && r > 0 ? money(r) : '—'); $('#tErr', p).textContent = T && P && r <= 0 ? 'La part doit être plus petite que le total.' : ''; return [T, P, r]; };
      $$('input', p).forEach(i => { i.addEventListener('input', calc); eurIn?.(i); });
      calc();
      setTimeout(() => $(totIn ? '#t0' : '#tP', p).focus({ preventScroll: true }), 80);
      const back = () => { if (!st.two) { st.acc = st.acc1 && st.acc1 !== '__2' ? st.acc1 : accDefault(false); drawKnobs(); } };
      $('#tNo', p).addEventListener('click', () => { closeSheet(); back(); });
      $('#tOk', p).addEventListener('click', () => {
        const [T, P, r] = calc();
        if (!T) { $('#tErr', p).textContent = 'Indique le total.'; return; }
        if (!P || r <= 0) { $('#tErr', p).textContent = 'Indique la part du 1er compte (plus petite que le total).'; return; }
        st.two = { a: A.get(), b: B.get(), part: P };
        if (totIn) { amt.value = (T / 100).toFixed(2).replace('.', ','); amt.dispatchEvent(new Event('input', { bubbles: true })); }
        closeSheet(); drawKnobs(); refresh();
      });
      p.__onClose = back;
    });
  }
  function save() {
    if ($('#btnOk').disabled) return;
    if (st.acc === '__2' && !MOVE(st.kind) && (!st.two || st.two.part >= cents)) return twoSheet();
    const kind = st.kind, isRet = MOVE(kind);
    const date = now(); if (st.day) date.setDate(date.getDate() + st.day);   // l'heure de maintenant, comme avant
    const v = isRet ? cents : cents * Number(kind);
    const k = mkey(date.getFullYear(), date.getMonth() + 1);
    const id = newId();
    const op = { j: date.getDate(), m: input.value.trim() || (kind === 'ret' ? 'Retrait' : kind === 'depot' ? 'Dépôt' : kind === 'vir' ? 'Virement' : ''), v, p: isRet ? kind : 'cb', t: hhmm(date), c: Date.now() };
    if (ON && isRet) { op.p = moveKind(st.from, st.to); op.a = st.from; op.b = st.to; }
    else if (ON) { op.p = S.profile.comptes[st.acc]?.e ? 'esp' : 'cb'; op.a = st.acc; }
    else { op.p = st.acc === 'esp' ? 'esp' : 'cb'; localStorage.setItem('budget-mode', op.p); }
    if ($('#hStar').checked) op.s = true;
    if ($('#hPr').checked) op.pr = true;
    const ob = kind === -1 && st.obj ? OBJS(k).find(o => o.id === st.obj) : null;
    if (ob) { op.g = ob.id; const mm = op.m.trim().toLowerCase(); if (mm && !(ob.mots || []).includes(mm)) objSave({ [ob.id]: { mots: (ob.mots || []).concat(mm).slice(-30) } }); }
    const ops2 = { [id]: op };
    if (st.acc === '__2' && st.two && !isRet) {   // deux parts reliées : chacune sur son compte
      const id2 = newId(), sg = Math.sign(v), tw = st.two;
      const pa = c => ({ p: S.profile.comptes[c]?.e ? 'esp' : 'cb', a: c });
      Object.assign(op, { v: sg * tw.part, ...pa(tw.a), l: id });
      ops2[id2] = { ...op, v: sg * (cents - tw.part), ...pa(tw.b), c: op.c + 1, l: id };
    }
    const when = { 0: "aujourd'hui", '-1': 'hier', '-2': 'avant-hier', 1: 'demain', 2: 'après-demain' }[st.day] || 'le ' + dayLabel(st.day);
    if (!FINE()) dropKb();   // sur téléphone, le clavier se ferme
    store.mergeMonth(k, { ops: ops2 }).then(() => toast(`Noté ${when} : ${op.m || 'sans motif'} ${isRet ? money(v) : signed(v)}${ops2[id].l ? ' · deux comptes' : ''}${ob ? ` · ${ob.n} : ${objLine(ob, k)}` : ''}`, { label: 'Annuler', fn: () => store.mergeMonth(k, { ops: Object.fromEntries(Object.keys(ops2).map(x => [x, DEL])) }) }), () => {});
    if (st.acc === '__2') st.acc = st.acc1 && st.acc1 !== '__2' ? st.acc1 : accDefault(false); st.two = null;
    input.value = ''; amt.value = ''; st.kind = -1; st.day = 0; st.obj = ''; st.objHand = false; $('#hStar').checked = false; $('#hPr').checked = false;
    drawKnobs(); refresh();
    if (FINE()) amt.focus({ preventScroll: true });
  }
  drawKnobs();
  bindPager(app);
  if (FINE()) setTimeout(() => amt.focus({ preventScroll: true }), 50);   // ordinateur seulement : sur téléphone, le clavier ne sort que si on touche une case
  return () => {
    if (accOn() !== ON || JSON.stringify(accOn() ? accList().map(a => [a.id, a.n, a.e, a.o]) : 0) !== accSig) return route();
    const b = $('.banner', app); const nb = banner();
    if ((b ? b.outerHTML : '') !== nb) { if (b) b.remove(); if (nb) $('.top', app).insertAdjacentHTML('afterend', nb); }
    drawUpPage();
    drawInfoPage();
    if (ON) drawAccPage();
    fitPages();
  };
}

/* ---------- accueil, page de gauche : tout « À venir » ---------- */
// une couleur CSS quelconque → [r, g, b]
const rgbOf = (() => { let pr; return c => { if (!pr) { pr = document.createElement('i'); pr.style.display = 'none'; document.body.append(pr); } pr.style.color = ''; pr.style.color = c; const m = getComputedStyle(pr).color.match(/[\d.]+/g) || [0, 0, 0]; return m.slice(0, 3).map(Number); }; })();
const relLum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// mêmes repères que le dégradé de .homeview .amb (part du fond, de 0 à 1)
const AMB_STOPS = [[0, 0], [40, .03], [85, .09], [130, .18], [175, .30], [220, .43], [265, .57], [310, .70], [355, .82], [395, .91], [430, .97], [460, 1]];
function upTint(el) {
  if (!el || matchMedia('(min-width:900px)').matches) return;
  const amb = el.closest('.homeview')?.querySelector('.amb'); if (!amb) return;
  let pb = amb.querySelector('.ambp'); if (!pb) { pb = document.createElement('i'); pb.className = 'ambp'; amb.append(pb); }
  const top = amb.getBoundingClientRect().top, S0 = pb.offsetHeight;
  const rs = getComputedStyle(document.documentElement), A = rgbOf(rs.getPropertyValue('--amb')), B = rgbOf(rs.getPropertyValue('--bg'));
  const W = [255, 255, 255], INK = rgbOf(rs.getPropertyValue('--ink'));
  const share = y => { y -= S0; if (y <= 0) return 0; for (let i = 1; i < AMB_STOPS.length; i++) { const [y1, f1] = AMB_STOPS[i], [y0, f0] = AMB_STOPS[i - 1]; if (y <= y1) return f0 + (f1 - f0) * (y - y0) / (y1 - y0); } return 1; };
  for (const t of el.querySelectorAll('.uph h2, .uph .upc-more, .upfull > .secth')) {
    const r = t.getBoundingClientRect(); if (!r.height) continue;
    const f = share(r.top + r.height / 2 - top);
    let c = '';
    if (f < 0.97) { const bg = A.map((v, i) => v + (B[i] - v) * f); c = contrast(W, bg) >= contrast(INK, bg) ? '#fff' : 'var(--ink)'; }
    else if (t.tagName === 'H2' || t.classList.contains('upc-more')) c = '';   // sur le fond uni : couleurs normales
    if (t.dataset.tint !== c) { t.dataset.tint = c; t.style.color = c; }
  }
}
function drawUpPage() {
  const el = $('#upPage'); if (!el) return;
  if (!el.__init) {
    el.__init = 1;
    el.innerHTML = `<div class="upscroll"><div class="uph"><h2>À venir</h2><button type="button" class="upc-more" id="upAll"></button></div><section class="upc upfull" id="upFull"></section></div>`;
    el.addEventListener('click', e => {
      if (e.target.closest('#upAll')) upcomingSheet('soon');
    });
    // fondus doux en haut et en bas : ils apparaissent peu à peu selon le défilement (0 = rien à cacher)
    const sc = $('.upscroll', el);
    const fade = () => {
      const t = Math.min(1, sc.scrollTop / 56), b = Math.min(1, Math.max(0, sc.scrollHeight - sc.clientHeight - sc.scrollTop) / 56);
      sc.style.setProperty('--ft', t.toFixed(3)); sc.style.setProperty('--fb', b.toFixed(3));
    };
    sc.addEventListener('scroll', () => { fade(); upTint(el); }, { passive: true }); el.__fade = () => { fade(); upTint(el); };
    const onRz = () => { if (!el.isConnected) return removeEventListener('resize', onRz); upTint(el); };
    addEventListener('resize', onRz);
  }
  { const u = upcomingItems(), n = u.pinned.length + u.todo.length + u.soon.length, b = $('#upAll', el); b.hidden = !n; b.textContent = `Voir tout (${n})`; }
  drawUpcoming($('#upFull', el), 'left');
  requestAnimationFrame(() => el.__fade?.());
}

/* le nom du compte dans « Prévisionnel » : toucher ou rester appuyé = la même roulette que l'accueil */
function bindFcAcc(btn, k) {
  if (!btn) return;
  const items = () => fcAccList(k).map(a => ({ v: a.id, t: a.n, dot: accColor(a.id) }));
  const setTo = id => {
    const cell = $('[data-fcac]'), old = cell ? accForecast(k)[cell.dataset.fcac] : 0, a = accList().find(x => x.id === id); if (!a) return;
    localStorage.setItem('budget-fcacc', id);
    btn.querySelector('.adot').style.background = accColor(id); btn.querySelector('.fcn').textContent = a.n;
    btn.setAttribute('aria-label', `Prévisionnel du compte ${a.n}. Touche ou reste appuyé pour choisir un autre compte.`);
    if (cell) { const v = accForecast(k)[id]; cell.dataset.fcac = id; cell.className = cls(v); rollMoney(cell, old, v); }
  };
  const open = (hold, y0) => {
    const L = items(), i0 = Math.max(0, L.findIndex(x => x.v === fcAccId(k)));
    btn.classList.add('gwsrc');
    return glassWheel(btn, L, i0, { hold, y0, align: 'left', wrapCopy: true, wordEl: () => btn, onPick: i => setTo(L[i].v) });
  };
  let g = null;
  btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return;
    const old = $('#gw'); if (old && !old.dataset.closing) return; if (old) old.__finish?.();
    e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
    btn.classList.add('press');
    g = { y0: e.clientY, wheel: null, t: null, mouse: e.pointerType === 'mouse' };
    if (!g.mouse) g.t = setTimeout(() => { if (g && !g.wheel) { g.wheel = open(true, g.y0); navigator.vibrate?.(8); } }, 250);
  });
  btn.addEventListener('pointermove', e => {
    if (!g) return;
    if (g.wheel) { g.wheel.move(e.clientY); return; }
    if (!g.mouse && Math.abs(e.clientY - g.y0) > 8) { clearTimeout(g.t); g.wheel = open(true, g.y0); g.wheel.move(e.clientY); }
  });
  const end = e => { if (!g) return; const G = g; g = null; clearTimeout(G.t); btn.classList.remove('press'); if (G.wheel) return G.wheel.release(); if (e.type !== 'pointercancel') open(false); };
  btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end);
  btn.addEventListener('keydown', e => { if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(false); } });
  btn.addEventListener('click', e => e.preventDefault());
}

/* ---------- accueil, page 2 : le mois jour par jour, les repères ---------- */
const barStyle = () => 'b-bloc';   // choisi par Joyna le 24/12
function drawInfoPage() {
  const el = $('#infoPage'); if (!el) return;
  const d = now(), td = d.getDate(), tk = todayK(), [y, m] = kParts(tk);
  const list = monthOps(tk);
  const t = totalsOf(list), tAll = totalsOf(list, true);
  const cu = cumulBefore(tk);
  const cag = cu.esp + cu.cb + t.all.diff + t.add.all;
  const fin = forecast(tk).all;
  const fut = list.filter(o => o.fut);
  // reste à payer : récurrents pas encore passés + dépenses prévues pas encore confirmées
  const aPayer = list.filter(o => (o.fut || o.pr) && o.v < 0 && !MOVE(o.p));
  const resteDep = aPayer.reduce((x, o) => x - o.v, 0);
  const nReste = aPayer.length;
  const pk = prevK(tk), [py, pm] = kParts(pk);
  const pDay = Math.min(td, daysIn(py, pm));
  const debut = S.profile.debut || '2027-01';
  const lastM = pk >= debut ? totalsOf(monthOps(pk).filter(o => o.j <= pDay)) : null;
  const sinceY = (yy, mm, dd) => {
    let sum = 0, any = false;
    for (let k = mkey(yy, 1); k <= mkey(yy, mm); k = nextK(k)) {
      if (k < debut) continue; any = true;
      let l = monthOps(k);
      if (k === mkey(yy, mm)) l = l.filter(o => o.j <= dd);
      sum += totalsOf(l).all.diff;
    }
    return any ? sum : null;
  };
  const ytd = sinceY(y, m, td), ly = sinceY(y - 1, m, Math.min(td, daysIn(y - 1, m)));
  const fromLbl = debut > mkey(y, 1) ? `depuis ${MOIS[kParts(debut)[1] - 1].toLowerCase()}` : 'depuis janvier';
  // le graphique : les mêmes totaux que la colonne « Total » du tableau (prévus et récurrents à venir exclus)
  const nd = daysIn(y, m);
  const days = Array.from({ length: nd }, (_, i) => totalsOf(list.filter(o => o.j === i + 1)).all);
  const mx = Math.max(1, ...days.map(x => Math.max(x.dep, x.gain)));
  const bh = v => v ? Math.max(2, v / mx * 100) : 0;
  const eur0 = c => money(c);   // les centimes, comme sur la page des comptes
  let cmp = '<div class="big">—</div><div class="cap">pas de mois précédent</div>', cmpTitle = 'Vs mois dernier';
  if (lastM) {
    cmpTitle = `Vs ${MOIS[pm - 1].toLowerCase()}`;
    const diff = t.all.dep - lastM.all.dep;
    const p = lastM.all.dep ? Math.round(diff / lastM.all.dep * 100) : null;
    cmp = `<div class="big ${diff > 0 ? 'neg' : 'pos'}">${p == null ? esc(eur0(t.all.dep)) : `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`}</div><div class="cap">${diff === 0 ? 'pareil' : `${esc(eur0(Math.abs(diff)))} de ${diff > 0 ? 'plus' : 'moins'}`}</div>`;
  }
  const lyPct = ly ? Math.round(((ytd || 0) - ly) / Math.abs(ly) * 100) : null;
  const html = `<div class="card chartcard">
      <div class="ctitle">${esc(MOIS[m - 1])}, jour par jour</div>
      <div class="three"><div><span class="cap">Dépensé</span><b class="neg">${esc(eur0(t.all.dep))}</b></div><div><span class="cap">Gagné</span><b class="pos">${esc(eur0(t.all.gain))}</b></div><div><span class="cap">Cagnotte</span><b>${esc(eur0(cag))}</b></div></div>
      <div class="chart ${barStyle()}" id="chart">${days.map((x, i) => `<button type="button" class="cd ${i + 1 > td ? 'f' : ''}" data-d="${i + 1}" aria-label="Le ${i + 1}" style="--i:${i}"><span class="up">${x.gain ? `<i style="height:${bh(x.gain)}%"></i>` : ''}</span><span class="dn">${x.dep ? `<i style="height:${bh(x.dep)}%"></i>` : ''}</span>${!x.gain && !x.dep ? '<em></em>' : ''}</button>`).join('')}</div>
      <div class="axis"><span>1</span><span>8</span><span>15</span><span>22</span><span>${nd}</span></div>
      <div class="tip" id="tip">Touche un jour pour voir ses montants</div>
    </div>
    <div class="tiles">
      <button type="button" class="tile" data-go="#/tableau/${tk}"><div class="k">${esc(cmpTitle)}</div><div class="cap">dépenses à la même date</div>${cmp}</button>
      <div class="tile"><div class="k">Fin de mois</div><div class="cap">estimation</div><div class="big b">${esc(eur0(fin))}</div><div class="cap">cagnotte prévue</div></div>
      <button type="button" class="tile" data-go="#/recurrents"><div class="k">Reste à payer</div><div class="cap">d'ici la fin du mois</div><div class="big o">${esc(eur0(resteDep))}</div><div class="cap">${nReste ? `${nReste} paiement${nReste > 1 ? 's' : ''}` : 'tout est passé'}</div></button>
      <button type="button" class="tile" data-go="#/recap/${y}"><div class="k">Épargné</div><div class="cap">${esc(fromLbl)}</div><div class="big t">${esc(eur0(ytd || 0))}</div><div class="cap">${lyPct == null ? 'pas encore de comparaison' : `${lyPct >= 0 ? '+' : '−'}${Math.abs(lyPct)} % vs ${y - 1}`}</div></button>
    </div>`;
  if (holdPage(el, drawInfoPage) || el.__html === html) { const up = $('#upcSoon', el); if (up) drawUpcoming(up, 'soon'); return; }
  el.__html = html; el.innerHTML = html;
  fitNums(el);
  $('#chart', el).addEventListener('click', e => {
    const b = e.target.closest('.cd'); if (!b) return;
    const dd = Number(b.dataset.d), x = days[dd - 1];
    $$('.cd', el).forEach(c => c.classList.toggle('sel', c === b));
    const lbl = `${JOURS[wday(y, m, dd)]} ${dd} ${MOIS[m - 1].toLowerCase()}`;
    $('#tip', el).innerHTML = `<b>${esc(lbl)}</b> · ` + (x.dep || x.gain ? `${x.dep ? `<span class="neg">−${esc(money(x.dep))}</span>` : ''}${x.dep && x.gain ? ' · ' : ''}${x.gain ? `<span class="pos">+${esc(money(x.gain))}</span>` : ''}` : (dd > td ? 'à venir' : 'rien ce jour-là'));
  });
}

/* ---------- accueil, page 3 : Mes comptes ---------- */
function drawAccPage() {
  const el = $('#accPage'); if (!el) return;
  const bal = accBalances(), l = accList();
  const total = l.reduce((x, a) => x + bal[a.id], 0);
  const pos = l.filter(a => bal[a.id] > 0), sumPos = pos.reduce((x, a) => x + bal[a.id], 0) || 1;
  const html = `<div class="card cag">
      <div class="ctitle">Cagnotte totale</div><div class="cap">aujourd'hui, sur ${l.length} compte${l.length > 1 ? 's' : ''}</div>
      <div class="huge ${total < 0 ? 'neg' : 'pos'}">${esc(money(total))}</div>
      <div class="split">${pos.map((a, i) => `<i style="flex:${bal[a.id]};background:${accColor(a.id)};--i:${i}"></i>`).join('')}</div>
      <div class="legend">${pos.map(a => `<span>${accDot(a.id)}${esc(a.n)} ${Math.round(bal[a.id] / sumPos * 100)} %</span>`).join('')}</div>
    </div>
    <div class="acc-grid">${l.map(a => `<button type="button" class="acc-tile" data-acc="${esc(a.id)}">
      <span class="n">${esc(a.n)}</span><small>${a.e ? 'Espèces' : 'Banque'}</small><b style="color:${bal[a.id] < 0 ? 'var(--red)' : accColor(a.id)}">${esc(money(bal[a.id]))}</b></button>`).join('')}</div>
    <div class="pills"><button type="button" class="pill" id="accVir">${ICON.swap}Virement</button><a class="pill" href="#/reglages/comptes">${ICON.wallet}Gérer</a></div>`;
  if (holdPage(el, drawAccPage) || el.__html === html) return;
  el.__html = html; el.innerHTML = html;
  $('#accVir', el).addEventListener('click', () => { const t0 = now(); opSheet({ k: todayK(), day: t0.getDate(), kind: 'vir' }); });
  $$('[data-acc]', el).forEach(b => b.addEventListener('click', () => accSheet(b.dataset.acc)));
}


/* ---------- accueil, 2e page : « Mes comptes » (on glisse vers la gauche, comme l'écran d'accueil d'un iPhone) ---------- */
function bindPager(app) {
  const pg = $('#pager', app), dots = $$('#dots button', app);
  const at = () => Math.round(pg.scrollLeft / Math.max(1, pg.clientWidth));
  // pages 2 et 3 : barres et chiffres attendent, cachés, puis se déploient en douceur quand la page est bien arrivée
  const pages = [...pg.children];
  const HOME = Math.max(0, pages.findIndex(x => x.querySelector('.p1'))); window.__homeIdx = HOME;
  if (!isDesk()) pg.scrollLeft = HOME * pg.clientWidth;
  if (!isDesk() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) pages.slice(HOME + 1).forEach(x => x.classList.add('pre'));
  const mark = () => {
    const i = at(); dots.forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); });
    if (isDesk()) return;
    const w = Math.max(1, pg.clientWidth);
    if (i !== HOME) dropFocus();   // on quitte la saisie : le clavier se ferme
    pages.forEach((x, j) => {
      if (j <= HOME) return;
      const vis = 1 - Math.min(1, Math.abs(pg.scrollLeft - j * w) / w);
      if (vis >= .6 && x.classList.contains('pre')) pageIn(x);
      else if (vis <= .02 && !x.classList.contains('pre') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) { x.classList.remove('pin'); x.classList.add('pre'); }
    });
  };
  pg.addEventListener('scroll', mark, { passive: true });
  dots.forEach(b => b.addEventListener('click', () => pg.scrollTo({ left: Number(b.dataset.pg) * pg.clientWidth, behavior: 'smooth' })));
  // sur ordinateur, les flèches du clavier changent aussi de page (hors des champs de saisie)
  const onKey = e => {
    if (!pg.isConnected) return document.removeEventListener('keydown', onKey);
    if (e.target.closest('input,textarea,select') || !$('#sheet').hidden) return;
    const n = dots.length - 1, i = at();
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') pg.scrollTo({ left: Math.max(0, Math.min(n, i + (e.key === 'ArrowRight' ? 1 : -1))) * pg.clientWidth, behavior: 'smooth' });
  };
  document.addEventListener('keydown', onKey);
  $('#infoPage').addEventListener('click', e => {
    if (e.target.closest('#upcAll')) return upcomingSheet('soon');
    const g = e.target.closest('[data-go]'); if (g) location.hash = g.dataset.go;
  });
  bindUpcoming($('#upFull') || drawUpPage() || $('#upFull'), 'left', true);
  drawUpPage();
  drawInfoPage();
  if ($('#accPage')) drawAccPage();
  fitPages();
  setTimeout(fitPages, 60);
}

/* ---------- accueil, page 2 : à venir et repères du mois ---------- */


/* ---------- accueil, page 3 : Mes comptes ---------- */

// fiche d'un compte : son solde et ses opérations du mois
// fiche d'un compte : solde, tout l'historique par mois (ou seulement les virements), toucher une ligne = la modifier.
// En bas : transformer en virement une opération notée en dépense (ou en gain) avant d'avoir ce compte.
function accSheet(id, k = todayK(), opts = {}) {
  const a = S.profile.comptes?.[id]; if (!a) return;
  const bal = accBalances(k)[id];
  const from = a.s ? a.s.slice(0, 7) : (S.profile.debut || '2027-01');
  let lastK = todayK();
  for (const mk of Object.keys(S.months)) if (mk > lastK) lastK = mk;
  const val = o => !MOVE(o.p) ? o.v : accOf(o) === id ? -Math.abs(o.v) : Math.abs(o.v);
  const groups = [];
  for (let mk = lastK; mk >= from; mk = prevK(mk)) {
    const ops = monthOps(mk, true).filter(o => accOf(o) === id || (MOVE(o.p) && accTo(o) === id)).reverse();
    if (ops.length) groups.push({ k: mk, ops });
  }
  const base = id === accBase(false) || id === accBase(true);
  const pref = localStorage.getItem('budget-accf:' + id) || (base ? 'all' : 'vir');
  const itemHtml = (mk, o) => `<button type="button" class="item ${o.pr || o.fut ? 'pale' : ''}" data-k="${mk}" data-id="${esc(o.id)}" data-mv="${MOVE(o.p) ? 1 : 0}">
      <span class="main"><span class="t">${o.pr ? '<i class="dot" style="background:var(--yellow);margin-right:6px"></i>' : ''}${esc(o.m || 'Sans motif')}</span><span class="s">le ${o.j}${MOVE(o.p) ? ' · ' + esc(`${accName(accOf(o))} → ${accName(accTo(o))}`) : o.kind === 'rec' ? ' · récurrent' : ''}${o.fut ? ' · à venir' : ''}</span></span>
      <span class="amt ${cls(val(o))}">${esc(signed(val(o)))}</span></button>`;
  const histHtml = f => {
    const gs = groups.map(g => ({ k: g.k, ops: f === 'vir' ? g.ops.filter(o => MOVE(o.p)) : g.ops })).filter(g => g.ops.length);
    if (!gs.length) return `<div class="empty">${f === 'vir' ? 'Aucun virement pour ce compte.' : 'Aucune opération pour ce compte.'}</div>`;
    return gs.map(g => `<div class="secth">${esc(kLabel(g.k))}</div><div class="card" style="margin:0"><div class="list">${g.ops.map(o => itemHtml(g.k, o)).join('')}</div></div>`).join('');
  };
  const when = k === todayK() ? "aujourd'hui" : `fin ${kLabel(k).toLowerCase()}`;
  openSheet(`<h2>${accDot(id)}${esc(a.n)}</h2>
    <div class="sub">${a.e ? 'Espèces' : 'Banque'} · solde ${esc(when)} <b class="${cls(bal)}">${esc(money(bal))}</b>${a.s ? ` · ajouté le ${esc(a.s.split('-').reverse().join('/'))}` : ''}</div>
    <div class="list afix"><button type="button" class="row" id="aFix"><span class="in"><span class="tx"><b class="lnk">Mettre à jour le solde</b><span class="wrap">Indique le vrai montant d'aujourd'hui</span></span><span class="chev">${ICON.chevR}</span></span></button></div>
    <div class="sub">${segHtml('aF', [['vir', 'Virements'], ['all', 'Tout']], pref, 'mini half')}</div>
    <div class="stack" id="aHist">${histHtml(pref)}</div>
    <div class="secth">Un virement noté en dépense ?</div>
    <div class="list"><button type="button" class="row" id="aConv"><span class="in"><span class="tx"><b class="lnk">Le retrouver et le changer en virement</b><span class="wrap">Une dépense ou un gain noté avant d'avoir ce compte</span></span><span class="chev">${ICON.chevR}</span></span></button></div>
    <div class="btnrow">${opts.settings ? '<button class="btn" id="aEdit">Modifier</button>' : ''}<button class="btn" data-close>Fermer</button></div>`, p => {
    bindSeg(p, 'aF', v => { localStorage.setItem('budget-accf:' + id, v); $('#aHist', p).innerHTML = histHtml(v); });
    $('#aHist', p).addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const mk = b.dataset.k, oid = b.dataset.id;
      if (oid.startsWith('r:')) return recOccurrenceSheet(mk, oid.slice(2));
      const op = S.months[mk]?.ops?.[oid]; if (op) opSheet({ k: mk, id: oid, op });
    });
    $('#aConv', p).addEventListener('click', () => convSheet(id, k, opts));
    $('#aFix', p).addEventListener('click', () => fixSheet(id, k, opts));
    $('#aEdit', p)?.addEventListener('click', () => accEditSheet(id));
  });
}
// mettre le solde d'aujourd'hui d'accord avec la banque (ou ce qu'on a vraiment en poche) :
// l'écart devient une opération normale du jour (visible, modifiable, supprimable, ↶), dans aucun objectif ;
// le point de départ et les mois passés ne bougent pas
function fixSheet(id, k, opts) {
  const a = S.profile.comptes?.[id]; if (!a) return;
  const tk = todayK(), cur = accBalances(tk)[id] || 0, cash = !!a.e;
  let neg = cur < 0;
  openSheet(`<h2>${accDot(id)}Mettre à jour le solde</h2>
    <p class="sub">${esc(a.n)} · dans l'appli aujourd'hui <b class="${cls(cur)}">${esc(money(cur))}</b></p>
    <div class="form objf">
      <label class="ofl"><span>${cash ? 'Ce que tu as vraiment' : 'Ce que dit ta banque'}</span><input id="fxV" type="text" inputmode="decimal" placeholder="${esc((Math.abs(cur) / 100).toFixed(2).replace('.', ','))}" aria-label="Vrai solde"></label>
      ${cash ? '' : `<div class="ofl"><span>Le compte est</span>${segHtml('fxS', [['p', 'En positif'], ['n', 'À découvert']], neg ? 'n' : 'p', 'ofs')}</div>`}
    </div>
    <p class="hint fxh" id="fxH">Tape le montant pour voir la ligne qui sera ajoutée.</p>
    <p class="hint">Un retrait ou un virement oublié ? Note-le plutôt comme tel : il ira sur le bon compte.</p>
    <div class="btnrow"><button class="btn" id="fxB">Retour</button><button class="btn primary" id="fxOk" disabled>Ajouter la ligne</button></div>`, p => {
    const inp = $('#fxV', p); eurIn(inp);
    let gap = null;
    const upd = () => {
      const raw = parseAmount(inp.value);
      if (raw == null || inp.value.trim() === '') { gap = null; $('#fxH', p).textContent = 'Tape le montant pour voir la ligne qui sera ajoutée.'; $('#fxOk', p).disabled = true; return; }
      const real = raw < 0 ? raw : neg ? -raw : raw;
      gap = real - cur;
      const h = $('#fxH', p);
      if (!gap) { h.innerHTML = `C'est déjà le bon solde.<br>Rien ne sera ajouté.`; $('#fxOk', p).disabled = false; $('#fxOk', p).textContent = 'Fermer'; return; }
      const m = gap < 0 ? 'Dépenses oubliées' : 'Gains oubliés';
      h.innerHTML = `Écart de <b class="${cls(gap)}">${esc(money(Math.abs(gap)))}</b>. Une ligne sera ajoutée aujourd'hui :<br><b>${esc(m)}</b>&nbsp;<b class="${cls(gap)}">${esc(signed(gap))}</b>`;
      $('#fxOk', p).disabled = false; $('#fxOk', p).textContent = 'Ajouter la ligne';
    };
    inp.addEventListener('input', upd);
    if (!cash) bindSeg(p, 'fxS', v => { neg = v === 'n'; upd(); });
    setTimeout(() => inp.focus({ preventScroll: true }), 320);
    $('#fxB', p).addEventListener('click', () => accSheet(id, k, opts));
    $('#fxOk', p).addEventListener('click', () => {
      if (gap == null) return;
      if (!gap) { toast('Le solde était déjà le bon : rien ajouté.'); return accSheet(id, k, opts); }
      const d = now(), oid = newId(), m = gap < 0 ? 'Dépenses oubliées' : 'Gains oubliés';
      const op = { j: d.getDate(), m, v: gap, p: cash ? 'esp' : 'cb', a: id, t: hhmm(d), c: Date.now() };
      store.mergeMonth(tk, { ops: { [oid]: op } }).then(() => toast(`Noté aujourd'hui : ${m} ${signed(gap)}`));
      accSheet(id, k, opts);
    });
  });
}
// retrouver une dépense (ou un gain) et en faire un virement vers (ou depuis) ce compte
function convSheet(id, k, opts) {
  const a = S.profile.comptes?.[id]; if (!a) return;
  const since = a.s || `${S.profile.debut || '2027-01'}-01`;
  const name = norm(a.n);
  const all = [];
  for (const [mk, mo] of Object.entries(S.months)) {
    if (mk < since.slice(0, 7)) continue;
    for (const [oid, o] of Object.entries(mo.ops || {})) {
      if (MOVE(o.p) || !o.v || accOf(o) === id) continue;
      if (`${mk}-${pad(o.j)}` < since) continue;
      all.push({ ...o, id: oid, k: mk, hit: name && norm(o.m).includes(name) ? 1 : 0 });
    }
  }
  all.sort((x, y) => y.hit - x.hit || (y.k + pad(y.j)).localeCompare(x.k + pad(x.j)) || (y.c || 0) - (x.c || 0));
  const list = q => {
    const nq = norm(q), cents = parseAmount(q);
    const r = all.filter(o => !nq || norm(o.m).includes(nq) || (cents != null && Math.abs(o.v) === Math.abs(cents)));
    if (!r.length) return `<div class="empty">${all.length ? 'Rien ne correspond.' : "Aucune dépense ni aucun gain depuis l'ajout de ce compte."}</div>`;
    return r.slice(0, 80).map(o => `<button type="button" class="item" data-k="${o.k}" data-id="${esc(o.id)}"><span class="main"><span class="t">${esc(o.m || 'Sans motif')}</span><span class="s">${o.j} ${esc(MOIS[kParts(o.k)[1] - 1].toLowerCase())} ${kParts(o.k)[0]} · ${esc(accOn() ? accName(accOf(o)) : MODES[o.p] || '')}</span></span><span class="amt ${cls(o.v)}">${esc(signed(o.v))}</span></button>`).join('');
  };
  openSheet(`<h2>Changer en virement</h2>
    <div class="sub">Depuis l'ajout de ${esc(a.n)} (${esc(since.split('-').reverse().join('/'))}) · les opérations qui citent « ${esc(a.n)} » en premier</div>
    <div class="sub"><input id="cQ" type="search" placeholder="Motif ou montant" aria-label="Rechercher" autocomplete="off"></div>
    <div class="card" style="margin:0"><div class="list" id="cL">${list('')}</div></div>
    <div class="btnrow"><button class="btn" id="cBack">Retour</button></div>`, p => {
    $('#cQ', p).addEventListener('input', e => { $('#cL', p).innerHTML = list(e.target.value); });
    $('#cBack', p).addEventListener('click', () => accSheet(id, k, opts));
    $('#cL', p).addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const mk = b.dataset.k, oid = b.dataset.id, o = S.months[mk]?.ops?.[oid]; if (!o) return;
      const out = o.v < 0, src = accOf(o);
      const f = out ? src : id, t = out ? id : src;
      openSheet(`<h2>${out ? `En faire un virement vers ${esc(a.n)} ?` : `En faire un virement depuis ${esc(a.n)} ?`}</h2>
        <div class="sub">${esc(o.m || 'Sans motif')} · ${esc(money(Math.abs(o.v)))} · le ${o.j} ${esc(MOIS[kParts(mk)[1] - 1].toLowerCase())}</div>
        <p class="hint" style="margin:0">${out ? `Ce n'est plus une dépense : l'argent passe de ${esc(accName(f) || 'ton compte')} à ${esc(a.n)}.` : `Ce n'est plus un gain : l'argent vient de ${esc(a.n)} vers ${esc(accName(t) || 'ton compte')}.`}</p>
        <div class="btnrow"><button class="btn" id="cNo">Retour</button><button class="btn primary" id="cYes">Changer en virement</button></div>`, q => {
        $('#cNo', q).addEventListener('click', () => convSheet(id, k, opts));
        $('#cYes', q).addEventListener('click', () => {
          const saved = JSON.parse(JSON.stringify(o));
          const undo = { ...saved, a: saved.a ?? DEL, b: saved.b ?? DEL };
          setOp(mk, oid, { p: moveKind(f, t), v: Math.abs(o.v), a: f, b: t }).then(() => {
            accSheet(id, k, opts);
            toast(`Changé en virement ${out ? 'vers' : 'depuis'} ${a.n}.`, { label: 'Annuler', fn: () => setOp(mk, oid, undo) });
          }, () => {});
        });
      });
    });
  });
}

/* =========================================================
   « À venir » : prochains paiements (opérations datées plus tard + récurrents) et épinglés ⭐
   ========================================================= */
let upcAll = false;
function upcomingItems() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const in30 = new Date(today.getFullYear(), today.getMonth() + 2, 0);   // fin du mois prochain
  const in1y = new Date(today); in1y.setFullYear(in1y.getFullYear() + 1);
  const lastK = mkey(in1y.getFullYear(), in1y.getMonth() + 1);
  const pinned = [], soon = [], seenRec = new Set();
  for (let k = todayK(); k <= lastK; k = nextK(k)) {
    const [y, m] = kParts(k);
    for (const o of monthOps(k)) {
      const date = new Date(y, m - 1, o.j);
      if (o.kind === 'op' ? date <= today : date < today) continue;   // une opération du jour est déjà faite
      const star = o.kind === 'rec' ? !!S.profile.recurrents?.[o.rec]?.s : !!o.s;
      const it = { ...o, k, date, star };
      if (star) {
        if (o.kind === 'rec') { if (seenRec.has(o.rec)) continue; seenRec.add(o.rec); }   // seulement la prochaine fois
        if (date <= in1y) pinned.push(it);
      } else if (date <= in30) soon.push(it);
    }
  }
  // prévus datés d'aujourd'hui : à confirmer (dès demain, ils passent dans la cloche)
  const todo = [];
  for (const [k, mo] of Object.entries(S.months)) {
    if (k > todayK()) continue;
    const [y, m] = kParts(k);
    for (const [id, o] of Object.entries(mo.ops || {})) {
      if (!o.pr) continue;
      const date = new Date(y, m - 1, o.j);
      if (date.getTime() === today.getTime()) todo.push({ id, ...o, kind: 'op', k, date, star: !!o.s, todo: true });
    }
  }
  todo.sort((a, b) => a.date - b.date);
  return { pinned, soon, todo };
}

function upcomingSheet(which) {
  openSheet(`<h2>${which === 'pins' ? 'Épinglés' : 'À venir'}</h2><section class="upc sheetlist" id="upcFull"></section><button class="btn" data-close>Fermer</button>`, p => {
    bindUpcoming($('#upcFull', p), which === 'pins' ? 'pins-all' : 'soon-all');
  });
}
function bindUpcoming(el, mode = 'all', noDraw = false) {
  el.addEventListener('click', e => {
    const all = e.target.closest('[data-all]'); if (all) return upcomingSheet(all.dataset.all);
    const st = e.target.closest('[data-star]'), op = e.target.closest('[data-open]');
    const b = st || op; if (!b) return;
    const id = b.dataset.star || b.dataset.open, k = b.dataset.k;
    if (id.startsWith('r:')) {
      const rid = id.slice(2), r = S.profile.recurrents?.[rid]; if (!r) return;
      if (st) { const was = !!r.s; store.mergeProfile({ recurrents: { [rid]: { s: !was } } });
        if (was) toast('Retiré des épinglés', { label: 'Annuler', ms: 8000, fn: () => { store.mergeProfile({ recurrents: { [rid]: { s: true } } }); if (el.closest('#sheet')) setTimeout(() => drawUpcoming(el, mode), 0); } });
        else toast('Épinglé : il reste en tête de « À venir ».'); }
      else recManageSheet(rid, r);
    } else {
      const o = S.months[k]?.ops?.[id]; if (!o) return;
      if (st) { const was = !!o.s; setOp(k, id, { ...o, s: !was });
        if (was) toast('Retiré des épinglés', { label: 'Annuler', ms: 8000, fn: () => { const o2 = S.months[k]?.ops?.[id]; if (o2) setOp(k, id, { ...o2, s: true }); if (el.closest('#sheet')) setTimeout(() => drawUpcoming(el, mode), 0); } });
        else toast('Épinglé dans « À venir ».'); }
      else opSheet({ k, id, op: o });
    }
    if (st && el.closest('#sheet')) setTimeout(() => drawUpcoming(el, mode), 0);
  });
  if (!noDraw) drawUpcoming(el, mode);
}

/* =========================================================
   Tableau du mois (même présentation que l'Excel)
   ========================================================= */
function viewTable(app, arg) {
  const k = /^\d{4}-\d{2}$/.test(arg || '') ? arg : todayK();
  const [y, m] = kParts(k);
  setLastK(k);
  let vue = localStorage.getItem('budget-vue') === 'liste' ? 'liste' : 'tableau';
  let barOpen = false;
  const ON = accOn();
  app.innerHTML = `<div data-view="table" class="tview">
    <div class="stick">
      <header class="top mhead" data-hist="1">
        <div class="mt" id="mt" role="button" tabindex="0" aria-label="Changer de mois : glisse pour le mois suivant ou précédent, touche pour choisir">
          <span class="yr">${y}${ICON.chevD}</span><h1 class="large">${esc(MOIS[m - 1])}</h1></div>
        <div class="acts"><span class="syncslot"></span><button type="button" class="icb blue" id="fabAdd" aria-label="Ajouter une opération">${ICON.plus}</button></div>
      </header>
      ${banner()}
      <div class="bar2">
        <div class="vseg" id="vue"><button type="button" data-v="tableau" class="${vue === 'tableau' ? 'on' : ''}">Tableau</button><button type="button" data-v="liste" class="${vue === 'liste' ? 'on' : ''}">Liste</button></div>
        <div class="hrow"><button type="button" class="tlink" id="goToday">Aujourd'hui</button><button type="button" class="tlink" id="tinfo" aria-label="Légende" aria-expanded="false">${ICON.info}</button></div>
      </div>
      <div class="pop" id="legend" hidden></div>
    </div>
    <div class="tscroll"><div id="restoreSlot"></div>
    <div id="tw"></div>
    <div class="monthsum" id="msum"></div></div>
    <div id="fade"></div>
    <div id="mbar"></div></div>`;
  const mt = $('#mt');
  // en changeant de mois, on reste au même endroit : même jour, ou le total du mois si on y était
  const keepPlace = () => {
    const top = $('.tscroll').getBoundingClientRect().top, sc = $('.tscroll');
    let a = null;
    if (sc.scrollTop < 4) a = null;
    else if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) a = { end: 1 };
    else {
      const ms = $('#msum'), r = [...$$('#tw [data-d]')].find(x => x.getBoundingClientRect().bottom > top + 1);
      if (!r || (ms && ms.getBoundingClientRect().top <= top + 1)) a = { sum: ms ? ms.getBoundingClientRect().top - top : 0 };
      else a = { d: Number(r.dataset.d), off: r.getBoundingClientRect().top - top };
    }
    if (a) sessionStorage.setItem('budget-place', JSON.stringify(a)); else sessionStorage.removeItem('budget-place');
  };
  const goK = nk => { keepPlace(); location.hash = `#/tableau/${nk}`; };
  bindSwipe(mt, dir => { keepPlace(); slideTo(mt, dir, `#/tableau/${dir > 0 ? nextK(k) : prevK(k)}`); }, () => wheelSheet(k, false, nk => { if (nk !== k) goK(nk); }), $('.stick'));
  slideIn(mt);
  $('#fabAdd').addEventListener('click', () => { const t0 = now(); opSheet({ k, day: k === todayK() ? t0.getDate() : 1 }); });
  $('#vue').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.dataset.v === vue) return;
    vue = b.dataset.v; localStorage.setItem('budget-vue', vue);
    $$('#vue button').forEach(x => x.classList.toggle('on', x === b));
    draw(); setY(0);
  });
  $('#goToday').addEventListener('click', () => {
    if (k !== todayK()) { sessionStorage.setItem('budget-today', '1'); location.hash = `#/tableau/${todayK()}`; return; }
    scrollToToday();
  });
  $('#tinfo').addEventListener('click', e => {
    e.stopPropagation();
    const p = $('#legend'); p.hidden = !p.hidden; $('#tinfo').setAttribute('aria-expanded', String(!p.hidden));
  });
  const legendEl = $('#legend');
  document.addEventListener('click', function closePop(e) {
    if (!legendEl?.isConnected) return document.removeEventListener('click', closePop);
    if (!e.target.closest('#legend')) $('#legend').hidden = true;
  });

  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amtTxt = o => MOVE(o.p) ? nf2.format(Math.abs(o.v) / 100) : (o.v < 0 ? '−' : '+') + nf2.format(Math.abs(o.v) / 100);
  const PCOL = { cb: 'var(--blue)', esp: 'var(--teal)', ret: 'var(--ink3)', depot: 'var(--ink3)', vir: 'var(--ink3)' };
  const dotOf = o => o.parts ? partsDots(o) : `<i class="dot" style="background:${ON ? accColor(accOf(o)) : PCOL[o.p] || 'var(--ink3)'}"></i>`;
  const where = o => o.parts ? partsTxt(o) : ON ? opWhere(o) : (MODES[o.p] || '');
  const opCls = (o, future) => (o.pr ? ' pr' : '') + (o.fut || (o.kind === 'rec' && future) ? ' fut' : '') + (o.kind === 'rec' ? ' rec' : '');
  const valCls = o => o.pr ? 'pv' : MOVE(o.p) ? 'ret' : cls(o.v);
  const titleOf = o => esc(`${o.m || 'Sans motif'} ${MOVE(o.p) ? money(o.v) : signed(o.v)} · ${where(o)}${o.t ? ' · ' + o.t : ''}${o.kind === 'rec' ? ' · récurrent' : ''}${o.pr ? ' · prévu, pas encore compté' : ''}`);

  function legendHtml() {
    const pv = `<div><i class="dot" style="background:var(--yellow)"></i>Prévu : pas encore compté</div><div><i class="dot" style="background:var(--ink3)"></i>Pâle : récurrent pas encore passé</div>`;
    if (ON) return accList().map(a => `<div>${accDot(a.id)}${esc(a.n)}</div>`).join('') + pv + `<div class="lsep">Glisse une ligne vers la gauche pour voir la suite du jour.</div>`;
    return `<div><i class="dot" style="background:var(--blue)"></i>Carte</div><div><i class="dot" style="background:var(--teal)"></i>Espèces</div><div><i class="dot" style="background:var(--ink3)"></i>Retrait, dépôt</div>${pv}<div class="lsep">Glisse une ligne vers la gauche pour voir la suite du jour.</div>`;
  }

  function draw() {
    const mo = S.months[k] || {};
    const list = monthOps(k);
    const nDays = daysIn(y, m);
    const byDay = Array.from({ length: nDays + 1 }, () => []);
    list.forEach(o => { if (o.j >= 1 && o.j <= nDays) byDay[o.j].push(o); });
    const todayIso = isoDate(now());
    $('#legend').innerHTML = legendHtml();
    const skipped = Object.keys(mo.skip || {}).filter(rid => S.profile.recurrents?.[rid]);
    $('#restoreSlot').innerHTML = skipped.length ? `<button type="button" class="restore" id="restore">${skipped.length} récurrent${skipped.length > 1 ? 's' : ''} retiré${skipped.length > 1 ? 's' : ''} ce mois-ci · rétablir</button>` : '';
    $('#restore')?.addEventListener('click', () => restoreSheet(k, skipped));

    const tw = $('#tw');
    if (vue === 'tableau') {
      let rows = `<div class="dayh"><div>Jour</div><div>Opérations</div><div class="tr">Total</div></div>`;
      for (let d = 1; d <= nDays; d++) {
        const ops0 = byDay[d], ops = linkMerge(ops0), iso = `${y}-${pad(m)}-${pad(d)}`, future = iso > todayIso;
        const t = totalsOf(ops0);
        const cells = ops.map(o => `<button type="button" class="op${opCls(o, future)}" data-id="${esc(o.id)}" title="${titleOf(o)}"><span class="m"><span>${esc(o.m || 'Sans motif')}</span></span><span class="v ${valCls(o)}${amtTxt(o).length > 8 ? ' lg' : ''}">${dotOf(o)}${esc(amtTxt(o))}</span></button>`).join('')
          + (ops.length < 3 ? `<button type="button" class="op addc" data-day="${d}" aria-label="Ajouter le ${d}"><span>+</span></button>` : '');
        const more = ops.length > 3 ? ops.length - 3 : 0;
        rows += `<div class="dayrow ${d % 2 ? '' : 'alt'} ${iso === todayIso ? 'today' : ''}" data-d="${d}">
          <button type="button" class="dcol" data-dayx="${d}" aria-label="Voir le ${d}"><span>${JOURS_C[wday(y, m, d)]}</span><b>${d}</b></button>
          <div class="cw ${more ? 'hasmore more' : ''}"><div class="cells">${cells}</div>${more ? `<button type="button" class="nx" aria-label="Voir la suite">+${more}${ICON.chevR}</button>` : ''}</div>
          <div class="tot">${t.all.dep ? `<span class="neg">−${esc(nf2.format(t.all.dep / 100))}</span>` : ''}${t.all.gain ? `<span class="pos">+${esc(nf2.format(t.all.gain / 100))}</span>` : ''}${!t.all.dep && !t.all.gain ? '<span class="z">—</span>' : ''}</div></div>`;
      }
      tw.className = 'tv';
      tw.innerHTML = rows;
      // pastille « +N » : elle compte ce qui reste caché à droite, et disparaît au bout de la ligne
      $$('.cw.hasmore', tw).forEach(cw => {
        const c = $('.cells', cw), nx = $('.nx', cw), ops = $$('.op', c);
        const upd = () => {
          // au bout de la ligne : plus rien de caché ; sinon on compte les cases coupées de plus de quelques pixels
          const atEnd = c.scrollLeft + c.clientWidth >= c.scrollWidth - 3;
          const right = c.getBoundingClientRect().right + 3;
          const hidden = atEnd ? 0 : ops.filter(o => !o.classList.contains('addc') && o.getBoundingClientRect().right > right).length;
          cw.classList.toggle('more', hidden > 0);
          nx.firstChild.textContent = '+' + hidden;
        };
        upd();
        c.addEventListener('scroll', upd, { passive: true });
        nx.addEventListener('click', e => { e.stopPropagation(); c.scrollBy({ left: c.clientWidth, behavior: 'smooth' }); });
      });
    } else {
      let html = '';
      for (let d = 1; d <= nDays; d++) {
        const ops0 = byDay[d]; if (!ops0.length) continue;
        const ops = linkMerge(ops0), iso = `${y}-${pad(m)}-${pad(d)}`, future = iso > todayIso;
        const t = totalsOf(ops0);
        html += `<div class="lday ${iso === todayIso ? 'today' : ''}" data-d="${d}"><button type="button" class="lh" data-dayx="${d}"><span>${esc(cap(JOURS[wday(y, m, d)]))} ${d} ${esc(MOIS[m - 1].toLowerCase())}</span>${t.all.dep || t.all.gain ? `<span class="num ${t.all.diff > 0 ? 'pos' : ''}">${esc(signed(t.all.diff))}</span>` : ''}</button>
          <div class="list">${ops.map(o => `<button type="button" class="row${opCls(o, future)}" data-id="${esc(o.id)}">${dotOf(o)}<span class="in"><span class="tx"><b class="wrap">${esc(o.m || 'Sans motif')}</b><span>${o.pr ? 'Prévu · ' : ''}${o.kind === 'rec' ? (o.fut ? 'Récurrent à venir · ' : 'Récurrent · ') : ''}${esc(where(o))}${o.t ? ' · ' + esc(o.t) : ''}</span></span><span class="val ${valCls(o)}">${esc(MOVE(o.p) ? money(o.v) : signed(o.v))}</span></span></button>`).join('')}</div></div>`;
      }
      tw.className = 'lv';
      tw.innerHTML = html || `<div class="emptyday"><p>Aucune opération en ${esc(MOIS[m - 1].toLowerCase())}.</p><button type="button" class="tlink" data-day="${k === todayK() ? now().getDate() : 1}">Ajouter une opération</button></div>`;
    }

    // récap du mois sous le tableau : Espèces | Compte | Total
    const t = totalsOf(list);
    const rc = recTotals(list);
    const cu = cumulBefore(k);
    const isStart = k === (S.profile.debut || '2027-01');
    const fin = { esp: cu.esp + t.esp.diff + t.add.esp, cb: cu.cb + t.cb.diff + t.add.cb };
    const nPv = list.filter(o => o.pr).length, nFut = list.filter(o => o.fut).length, futAll = list.every(o => !o.fut || o.kind === 'rec');
    // prévus : ceux d'aujourd'hui ou plus tard comptent dans le prévisionnel ; ceux dont la date est passée attendent dans la cloche
    // prévisionnel : les prévus d'aujourd'hui ou plus tard ; ceux dont la date est passée sont seulement dans la cloche
    const pvOn = list.filter(o => pvCounts(o, k));
    const tPv = totalsOf(pvOn, true), tFut = totalsOf(list.filter(o => o.fut), true);
    const fc = forecast(k);
    const finP = { esp: fc.esp, cb: fc.cb };
    const cell = v => `<td class="${cls(v)}">${esc(money(v))}</td>`;
    const depCell = v => `<td class="${v ? 'neg' : ''}">${esc(money(v))}</td>`;
    const fcCell = (x, v) => `<td class="${cls(v)}" data-fc="${x}">${esc(money(v))}</td>`;
    const gainCell = v => `<td class="${v ? 'pos' : ''}">${esc(money(v))}</td>`;
    const cumulRow = isStart && (ON || accList().length)
      ? `<tr><th>Solde de départ<div class="note">À changer dans Réglages › Point de départ.</div></th>${cell(cu.esp)}${cell(cu.cb)}${cell(cu.esp + cu.cb)}</tr>`
      : isStart
      ? `<tr><th>Solde de départ<div class="note">L'argent que tu avais au début. À remplir une seule fois.</div></th>
          <td><span class="pmw"><input inputmode="decimal" id="sEsp" value="${(S.profile.soldeEsp || 0) / 100}" aria-label="Solde de départ espèces"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></td>
          <td><span class="pmw"><input inputmode="decimal" id="sCpt" value="${(S.profile.soldeCpt || 0) / 100}" aria-label="Solde de départ compte"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></td>
          ${cell(cu.esp + cu.cb)}</tr>`
      : `<tr><th>Report des mois précédents</th>${cell(cu.esp)}${cell(cu.cb)}${cell(cu.esp + cu.cb)}</tr>`;
    $('#msum').innerHTML = `<div class="secth">Total de ${esc(MOIS[m - 1].toLowerCase())}</div><div class="card tcard"><table class="sum">
      <thead><tr><th></th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead>
      <tbody>
        <tr><th>Pertes</th>${depCell(t.esp.dep)}${depCell(t.cb.dep)}${depCell(t.all.dep)}</tr>
        <tr><th>Gains</th>${gainCell(t.esp.gain)}${gainCell(t.cb.gain)}${gainCell(t.all.gain)}</tr>
        <tr class="hl"><th>Différence du mois</th>${cell(t.esp.diff)}${cell(t.cb.diff)}${cell(t.all.diff)}</tr>
        ${cumulRow}
        ${(list.adds || []).map(a => `<tr><th>${esc(a.n)} ajouté le ${a.j}<div class="note">Son solde ce jour-là : ni gain ni perte.</div></th>${cell(a.e ? a.v : 0)}${cell(a.e ? 0 : a.v)}${cell(a.v)}</tr>`).join('')}
        <tr class="final"><th>Solde fin de mois</th>${cell(fin.esp)}${cell(fin.cb)}${cell(fin.esp + fin.cb)}</tr>
      </tbody></table></div>
      ${fc.show ? (() => {
        // l'addition se lit de haut en bas : point de départ + prévus + à venir = solde prévisionnel
        const fromPrev = fcCumul() && k > todayK() && k > (S.profile.debut || '2027-01');
        const p0 = fromPrev ? forecast(prevK(k)) : null;
        const pCell = (x, v) => `<td class="${cls(v)}" data-fcp="${x}">${esc(money(v))}</td>`;
        const first = fromPrev ? `<tr><th>Prévisionnel de ${esc(MOIS[kParts(prevK(k))[1] - 1].toLowerCase())}</th>${pCell('esp', p0.esp)}${pCell('cb', p0.cb)}${pCell('all', p0.all)}</tr>`
          : `<tr><th>Solde fin de mois</th>${cell(fin.esp)}${cell(fin.cb)}${cell(fin.esp + fin.cb)}</tr>`;
        return `<div class="secth">Prévisionnel</div><div class="card tcard"><table class="sum fcsum">
      <thead><tr><th></th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead>
      <tbody>
        ${first}
        ${pvOn.length ? `<tr class="pvrow pvlist ${FC.pv ? '' : 'off'}"><th>Prévus (${pvOn.length})<div class="note" data-pvnote>${FC.pv ? 'Pas encore arrivés.' : 'Retirés du calcul.'}</div></th>${cell(tPv.esp.diff)}${cell(tPv.cb.diff)}${cell(tPv.all.diff)}</tr>` : ''}
        ${nFut ? `<tr class="pvrow fut"><th>${futAll ? 'Récurrents à venir' : 'À venir'} (${nFut})<div class="note">Comptés le jour où ils passent.</div></th>${cell(tFut.esp.diff)}${cell(tFut.cb.diff)}${cell(tFut.all.diff)}</tr>` : ''}
        <tr class="pvrow final"><th>Solde prévisionnel${fc.nPv ? `<div class="pvl">${pvTogHtml()}</div>` : `<div class="note">Quand ${fc.recOnly ? 'les récurrents à venir passent' : 'les opérations à venir passent'}.</div>`}</th>${fcCell('esp', finP.esp)}${fcCell('cb', finP.cb)}${fcCell('all', finP.esp + finP.cb)}</tr>
        ${(() => { const id = fcAccId(k), a = id && S.profile.comptes?.[id] || accList().find(x => x.id === id); if (!a || fcAccList(k).length < 2) return ''; const v = accForecast(k)[id];
          return `<tr class="fcacc"><th colspan="3"><button type="button" class="fcab" data-fcab aria-label="Prévisionnel du compte ${esc(a.n)}. Touche ou reste appuyé pour choisir un autre compte.">${accDot(id)}<span class="fcn">${esc(a.n)}</span></button><div class="note">Sur ce compte, fin ${esc(MOIS[m - 1].toLowerCase())}.</div></th><td class="${cls(v)}" data-fcac="${esc(id)}">${esc(money(v))}</td></tr>`; })()}
      </tbody></table></div>`;
      })() : ''}
      <div class="secth">Détails</div><div class="card tcard"><table class="sum details">
      <thead><tr><th></th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead>
      <tbody>
        <tr class="recrow"><th>Total des récurrents<div class="note">Ceux déjà passés, compris dans les pertes et gains.</div></th>${cell(rc.esp)}${cell(rc.cb)}${cell(rc.esp + rc.cb)}</tr>
        <tr><th>Retraits<div class="note">Du compte vers les espèces.</div></th>${cell(t.ret)}${cell(-t.ret)}${cell(0)}</tr>
        <tr><th>Dépôts<div class="note">Des espèces vers le compte.</div></th>${cell(-t.depot)}${cell(t.depot)}${cell(0)}</tr>
        ${t.vir ? `<tr><th>Virements<div class="note">Entre deux comptes, ou deux caisses d'espèces.</div></th><td></td><td></td><td>${esc(money(t.vir))}</td></tr>` : ''}
      </tbody></table></div>
      ${ON ? `<div class="secth">Mes comptes, fin ${esc(MOIS[m - 1].toLowerCase())}</div><div class="list">${(() => { const b = accBalances(k); return accList().filter(a => !(addK(a) && addK(a) > k)).map(a => `<button type="button" class="row" data-acc="${esc(a.id)}">${accDot(a.id)}<span class="in"><span class="tx"><b>${esc(a.n)}</b></span><span class="val ${cls(b[a.id])}">${esc(money(b[a.id]))}</span><span class="chev">${ICON.chevR}</span></span></button>`).join(''); })()}</div>` : ''}
      <p class="hint">Les retraits et dépôts déplacent de l'argent entre le compte et les espèces : ils changent les colonnes Espèces et Compte, jamais le total.</p>`;
    $$('#msum [data-acc]').forEach(b => b.addEventListener('click', () => accSheet(b.dataset.acc, k)));
    bindPvTog($('#msum'), k);
    bindFcAcc($('#msum [data-fcab]'), k);
    const bindSolde = (id, field) => {
      const el = $('#' + id); if (!el) return;
      el.addEventListener('change', () => {
        const v = parseAmount(el.value || '0');
        if (v == null) { toast('Montant non reconnu.'); el.value = (S.profile[field] || 0) / 100; return; }
        store.mergeProfile({ [field]: v });
      });
    };
    bindSolde('sEsp', 'soldeEsp'); bindSolde('sCpt', 'soldeCpt');

    // résumé en verre au-dessus des onglets : Pertes · Gains · Différence · Cagnotte, détail au toucher
    const solde = fin.esp + fin.cb;
    $('#mbar').innerHTML = `
      <div class="mbar-detail" ${barOpen ? '' : 'hidden'}>
        <table><thead><tr><th></th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead><tbody>
          <tr><th>Pertes</th>${depCell(t.esp.dep)}${depCell(t.cb.dep)}${depCell(t.all.dep)}</tr>
          <tr><th>Gains</th>${gainCell(t.esp.gain)}${gainCell(t.cb.gain)}${gainCell(t.all.gain)}</tr>
          ${t.ret ? `<tr><th>Retraits</th>${cell(t.ret)}${cell(-t.ret)}${cell(0)}</tr>` : ''}
          ${t.depot ? `<tr><th>Dépôts</th>${cell(-t.depot)}${cell(t.depot)}${cell(0)}</tr>` : ''}
          <tr><th>Différence</th>${cell(t.esp.diff)}${cell(t.cb.diff)}${cell(t.all.diff)}</tr>
          <tr><th>Cagnotte</th>${cell(fin.esp)}${cell(fin.cb)}${cell(solde)}</tr>
        </tbody></table>
      </div>
      ${fc.nPv ? `<div class="mbar-pv"><i class="dot" style="background:var(--yellow)"></i><span class="pvt">Prévisionnel : <b data-fc="all">${esc(money(finP.esp + finP.cb))}</b> · <span data-pvn="${fc.nPv}">${pvCountTxt(fc.nPv)}</span> · </span>${pvTogHtml(true)}</div>` : ''}
      <button type="button" class="mbar-main" aria-expanded="${barOpen}" aria-label="Détail du mois">
        <span><small>Pertes</small><b class="${t.all.dep ? 'neg' : ''}">${esc(money(t.all.dep))}</b></span>
        <span><small>Gains</small><b class="${t.all.gain ? 'pos' : ''}">${esc(money(t.all.gain))}</b></span>
        <span><small>Différence</small><b class="${cls(t.all.diff)}">${esc(money(t.all.diff))}</b></span>
        <span><small>Cagnotte</small><b class="${cls(solde)}">${esc(money(solde))}</b></span>
      </button>`;
    $('#mbar .mbar-main').addEventListener('click', () => { barOpen = !barOpen; draw(); });
    bindPvTog($('#mbar'), k);
  }

  $('#tw').addEventListener('click', e => {
    const dayB = e.target.closest('[data-dayx]');
    if (dayB) return daySheet(k, Number(dayB.dataset.dayx));
    const add = e.target.closest('[data-day]');
    if (add) return opSheet({ k, day: Number(add.dataset.day) });
    const c = e.target.closest('[data-id]'); if (!c) return;
    const id = c.dataset.id;
    if (id.startsWith('r:')) return recOccurrenceSheet(k, id.slice(2));
    openOpOrLink(k, id);
  });
  const rowOf = d => $(`#tw [data-d="${d}"]`);
  const centerOn = el => {
    const sc = $('.tscroll'), box = sc.getBoundingClientRect();
    const y0 = el.getBoundingClientRect().top - box.top + sc.scrollTop - sc.clientHeight / 2 + 60;
    setY(Math.max(0, y0), true);
  };
  function scrollToToday() {
    let r = rowOf(now().getDate());
    if (!r && vue === 'liste') r = $$('#tw .lday').filter(x => Number(x.dataset.d) <= now().getDate()).pop() || $('#tw .lday');
    if (!r) return;
    centerOn(r);
    const fl = r.classList.contains('lday') ? ($('.list', r) || r) : r;   // vue Liste : seule la bulle du jour s'illumine
    fl.classList.remove('flash'); void fl.offsetWidth; fl.classList.add('flash');
    clearTimeout(fl.__fl); fl.__fl = setTimeout(() => fl.classList.remove('flash'), 2000);
  }
  draw();
  if (sessionStorage.getItem('budget-today')) { sessionStorage.removeItem('budget-today'); setTimeout(scrollToToday, 60); }
  else if (sessionStorage.getItem('budget-place')) {
    let a = null; try { a = JSON.parse(sessionStorage.getItem('budget-place')); } catch (e) { /* ignore */ }
    sessionStorage.removeItem('budget-place');
    const place = () => {
      if (!a) return;
      const sc = $('.tscroll'), top = sc.getBoundingClientRect().top;
      if (a.end) return setY(sc.scrollHeight);
      if (a.sum != null) { const ms = $('#msum'); if (ms) setY(sc.scrollTop + ms.getBoundingClientRect().top - top - a.sum); return; }
      const d = Math.min(a.d, daysIn(y, m));
      let r = rowOf(d);
      if (!r) { const all = $$('#tw [data-d]'); r = all.reduce((best, x) => !best || Math.abs(Number(x.dataset.d) - d) < Math.abs(Number(best.dataset.d) - d) ? x : best, null); }   // vue Liste : le jour le plus proche
      if (r) setY(sc.scrollTop + r.getBoundingClientRect().top - top - (r.dataset.d == d ? a.off : 0));
    };
    S.keepScroll = true; place(); requestAnimationFrame(place);
  }
  S.focusOp = f => {   // va sur une opération du tableau et la met en avant (comme « Aujourd'hui »)
    const cell = $(`#tw [data-id="${CSS.escape(f.id)}"]`), target = cell || rowOf(f.j); if (!target) return;
    centerOn(target);
    const cs = cell?.closest('.cells'); if (cs) cs.scrollLeft = cell.offsetLeft - cs.offsetLeft;
    target.classList.remove('flash1'); void target.offsetWidth; target.classList.add('flash1');
    clearTimeout(target.__f1); target.__f1 = setTimeout(() => target.classList.remove('flash1'), 2400);
  };
  const focus = sessionStorage.getItem('budget-focus');
  if (focus) {
    sessionStorage.removeItem('budget-focus');
    setTimeout(() => {
      const f = JSON.parse(focus);
      const cell = $(`#tw [data-id="${CSS.escape(f.id)}"]`);
      const target = cell || rowOf(f.j); if (!target) return;
      centerOn(target);
      const cs = cell?.closest('.cells');
      if (cs) cs.scrollLeft = cell.offsetLeft - cs.offsetLeft;
      target.classList.add('flash1');
      setTimeout(() => target.classList.remove('flash1'), 2400);
    }, 80);
  }
  return () => { if (document.activeElement?.closest?.('#msum input')) return; draw(); };
}

/* ---------- fenêtre : toutes les opérations d'un jour ---------- */
function daySheet(k, d) {
  const [y, m] = kParts(k);
  const ops0 = monthOps(k).filter(o => o.j === d);
  const t = totalsOf(ops0);
  const date = new Date(y, m - 1, d);
  const ON = accOn();
  // le compte d'une opération (pour un virement : les deux côtés)
  const accKey = o => ON ? accOf(o) : o.p === 'esp' ? 'esp' : 'cb';
  const accLbl = a => ON ? accName(a) : a === 'esp' ? 'Espèces' : 'Carte';
  const sides = o => !MOVE(o.p) ? [[accKey(o), o.v]] : ON ? [[accOf(o), -Math.abs(o.v)], [accTo(o), Math.abs(o.v)]] : o.p === 'ret' ? [['cb', -Math.abs(o.v)], ['esp', Math.abs(o.v)]] : [['esp', -Math.abs(o.v)], ['cb', Math.abs(o.v)]];
  const accs = [...new Set(ops0.flatMap(o => sides(o).map(s => s[0])))];
  const canSort = accs.length > 1;
  let mode = canSort && localStorage.getItem('budget-daysort') === 'acc' ? 'acc' : 'time';
  const rowHtml = (o, v, sub) => `<button type="button" class="item rowbtn ${o.pr ? 'pr' : ''} ${o.fut ? 'fut' : ''}" data-id="${esc(o.id)}">
      <span class="main"><span class="t">${o.pr ? '<i class="dot" style="background:var(--yellow);margin-right:6px"></i>' : ''}${esc(o.m || 'Sans motif')}</span><span class="s">${sub}</span></span>
      <span class="amt ${MOVE(o.p) && v == null ? 'ret' : cls(v ?? o.v)}">${esc(v == null ? (MOVE(o.p) ? money(o.v) : signed(o.v)) : signed(v))}</span></button>`;
  const timeHtml = () => { const L = linkMerge(ops0); return L.length ? `<div class="card" style="margin:0"><div class="list">${L.map(o => rowHtml(o, null, esc(`${o.pr ? 'Prévu · ' : ''}${o.parts ? partsTxt(o) : opWhere(o)}${o.t ? ' · ' + o.t : ''}`))).join('')}</div></div>` : '<div class="card" style="margin:0"><div class="list"><div class="empty">Aucune opération ce jour-là.</div></div></div>'; };
  const accHtml = () => accs.map(a => {
    const rows = ops0.flatMap(o => sides(o).filter(s => s[0] === a).map(s => [o, s[1]]));
    const tot = rows.reduce((s, [o, v]) => s + (o.pr || o.fut ? 0 : v), 0);
    return `<div class="dacc"><div class="dah">${ON ? accDot(a) : `<i class="dot" style="background:${a === 'esp' ? 'var(--teal)' : 'var(--blue)'}"></i>`}<b>${esc(accLbl(a))}</b><span class="${cls(tot)}">${esc(signed(tot))}</span></div>
      <div class="card" style="margin:0"><div class="list">${rows.map(([o, v]) => rowHtml(o, v, esc(`${o.pr ? 'Prévu · ' : ''}${MOVE(o.p) ? (v < 0 ? 'Vers ' + accLbl(ON ? accTo(o) : o.p === 'ret' ? 'esp' : 'cb') : 'De ' + accLbl(ON ? accOf(o) : o.p === 'ret' ? 'cb' : 'esp')) + ' · ' : o.l && linkIds(k, o.l).length > 1 ? 'Une partie de « ' + (S.months[k].ops[o.l]?.m || o.m) + ' » · ' : ''}${o.t || ''}`.replace(/ · $/, '')))).join('')}</div></div></div>`;
  }).join('');
  openSheet(`<div class="dsh"><h2>${esc(JOURS[date.getDay()])} ${d} ${esc(MOIS[m - 1].toLowerCase())}</h2>${canSort ? `<button type="button" class="fbtn dsort" id="dSort" aria-label="Trier" aria-haspopup="menu">${ICON.sort}</button>` : ''}</div>
    <div class="sub">Dépenses <b class="neg">${esc(money(t.all.dep))}</b> · Entrées <b class="pos">${esc(money(t.all.gain))}</b></div>
    <div id="dList"></div>
    <button class="btn primary" id="dAdd">+ Ajouter une opération ce jour</button>
    <button class="btn" data-close>Fermer</button>`, p => {
    const box = $('#dList', p);
    const draw = () => { box.innerHTML = mode === 'acc' ? accHtml() : timeHtml(); $('#dSort', p)?.classList.toggle('on', mode === 'acc'); };
    draw();
    $('#dAdd', p).addEventListener('click', () => opSheet({ k, day: d }));
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const id = b.dataset.id;
      if (id.startsWith('r:')) return recOccurrenceSheet(k, id.slice(2));
      openOpOrLink(k, id);
    });
    // le menu de tri : même petit menu que le filtre de la recherche
    const closeM = () => { $('#fmenu')?.remove(); document.removeEventListener('pointerdown', out, true); };
    const out = e => { if (!e.target.closest('#fmenu') && !e.target.closest('#dSort')) closeM(); };
    $('#dSort', p)?.addEventListener('click', () => {
      if ($('#fmenu')) return closeM();
      const mm = document.createElement('div'); mm.id = 'fmenu'; mm.setAttribute('role', 'menu'); mm.classList.add('dmenu');
      const r = $('#dSort', p).getBoundingClientRect();
      mm.style.top = `${Math.round(r.bottom + 8)}px`; mm.style.right = `${Math.round(window.innerWidth - r.right)}px`;
      const li = (v, l) => `<button type="button" class="fi" role="menuitemradio" aria-checked="${mode === v}" data-ds="${v}"><span class="ck">${mode === v ? ICON.check : ''}</span><span class="fl">${l}</span></button>`;
      mm.innerHTML = `<div class="fh">Trier :</div>${li('time', 'Par heure')}${li('acc', 'Par compte')}`;
      document.body.append(mm); document.addEventListener('pointerdown', out, true);
      requestAnimationFrame(() => mm.classList.add('in'));
      mm.addEventListener('click', e => { const b = e.target.closest('[data-ds]'); if (!b) return; mode = b.dataset.ds; localStorage.setItem('budget-daysort', mode); draw(); closeM(); });
    });
    const mo = new MutationObserver(() => { if (!p.isConnected) { closeM(); mo.disconnect(); } }); mo.observe(document.body, { childList: true, subtree: true });
  });
}


function restoreSheet(k, rids) {
  openSheet(`<h2>Récurrents retirés en ${esc(kLabel(k))}</h2>
    <div class="stack">${rids.map(rid => { const r = S.profile.recurrents[rid]; return `<div class="item"><div class="main"><div class="t">${esc(r.m)}</div><div class="s">${esc(signed(r.v))} · ${TAG[r.p]}</div></div><button class="btn small" data-r="${esc(rid)}">Rétablir</button></div>`; }).join('')}</div>
    <button class="btn" data-close>Fermer</button>`, p => {
    $$('[data-r]', p).forEach(b => b.addEventListener('click', () => { store.mergeMonth(k, { skip: { [b.dataset.r]: DEL } }); closeSheet(); toast('Rétabli pour ce mois.'); }));
  });
}

/* ---------- fenêtre : une dépense payée sur deux comptes ---------- */
function linkSheet(k, l) {
  const ids = linkIds(k, l), ops = S.months[k]?.ops || {}; if (ids.length < 2) { const op = ops[ids[0]]; if (op) opSheet({ k, id: ids[0], op }); return; }
  const h = ops[ids[0]], tot = ids.reduce((s, i) => s + ops[i].v, 0), [y, m] = kParts(k);
  openSheet(`<h2>${esc(h.m || 'Sans motif')}</h2>
    <div class="sub"><b class="${cls(tot)}">${esc(signed(tot))}</b> · ${esc(cap(JOURS[wday(y, m, h.j)]))} ${h.j} ${esc(MOIS[m - 1].toLowerCase())}${h.t ? ' · ' + esc(h.t) : ''}</div>
    <div class="secth lkh">Payé avec ${ids.length === 2 ? 'deux comptes' : ids.length + ' comptes'}</div>
    <div class="card" style="margin:0"><div class="list">${ids.map(i => { const o = ops[i]; return `<button type="button" class="row" data-pid="${esc(i)}">${accOn() ? accDot(accOf(o)) : ''}<span class="in"><span class="tx"><b>${esc(accOn() ? accName(accOf(o)) : MODES[o.p] || '')}</b><span>${esc(o.m || 'Sans motif')}</span></span><span class="val ${cls(o.v)}">${esc(signed(o.v))}</span><span class="chev">${ICON.chevR}</span></span></button>`; }).join('')}</div></div>
    <p class="hint lkhint">Touche une part pour la modifier.</p>
    <div class="btnrow"><button class="btn" id="lSplit">Séparer</button><button class="btn primary" data-close>OK</button></div>`, p => {
    $$('[data-pid]', p).forEach(b => b.addEventListener('click', () => { const o = S.months[k]?.ops?.[b.dataset.pid]; if (o) opSheet({ k, id: b.dataset.pid, op: o }); }));
    $('#lSplit', p).addEventListener('click', () => {
      store.mergeMonth(k, { ops: Object.fromEntries(ids.map(i => [i, { l: DEL }])) }); closeSheet();
      toast('Séparées : de nouveau deux dépenses.', { label: 'Annuler', fn: () => store.mergeMonth(k, { ops: Object.fromEntries(ids.map(i => [i, { l }])) }) });
    });
  });
}
// relier : la dépense ouverte + celle qu'on touche (les plus proches d'abord : même jour, puis le reste du mois)
function linkPick(k, id) {
  const ops = S.months[k]?.ops || {}, o = ops[id]; if (!o) return;
  const sg = Math.sign(o.v), [y, m] = kParts(k);
  // la plus probable d'abord : un mot du nom en commun, puis l'heure la plus proche
  const words = new Set((o.m || '').toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter(w => w.length > 2));
  const near = x => (x.m || '').toLowerCase().split(/[^a-zà-ÿ0-9]+/).some(w => w.length > 2 && words.has(w)) ? 1 : 0;
  const tmin = t => { const r = /^(\d\d):(\d\d)$/.exec(t || ''); return r ? +r[1] * 60 + +r[2] : null; };
  const mins = x => { const a = tmin(o.t), b = tmin(x.t); return a == null || b == null ? 9999 : Math.abs(a - b); };
  const cand = Object.entries(ops).filter(([i, x]) => i !== id && !MOVE(x.p) && Math.sign(x.v) === sg && !(x.l && linkIds(k, x.l).length > 1))
    .map(([i, x]) => ({ id: i, ...x })).sort((a, b) => (a.j === o.j ? 0 : 1) - (b.j === o.j ? 0 : 1) || Math.abs(a.j - o.j) - Math.abs(b.j - o.j) || near(b) - near(a) || mins(a) - mins(b));
  const same = cand.filter(x => x.j === o.j), other = cand.filter(x => x.j !== o.j);
  const row = x => `<button type="button" class="row" data-lk="${esc(x.id)}">${accOn() ? accDot(accOf(x)) : ''}<span class="in"><span class="tx"><b>${esc(x.m || 'Sans motif')}</b><span>${x.j !== o.j ? esc(cap(JOURS[wday(y, m, x.j)]).slice(0, 3) + '. ' + x.j) + ' · ' : ''}${esc(opWhere(x))}${x.t ? ' · ' + esc(x.t) : ''}</span></span><span class="val ${cls(x.v)}">${esc(signed(x.v))}</span></span></button>`;
  openSheet(`<h2>Relier à « ${esc(o.m || 'Sans motif')} »</h2>
    <div class="sub">${esc(signed(o.v))} · ${esc(opWhere(o))}. Touche l'autre partie de ${sg < 0 ? 'la dépense' : 'ce gain'}.</div>
    ${same.length ? `<div class="secth lkh">Le même jour</div><div class="card" style="margin:0"><div class="list">${same.map(row).join('')}</div></div>` : ''}
    ${other.length ? `<div class="secth lkh">Autres jours de ${esc(MOIS[m - 1].toLowerCase())}</div><div class="card" style="margin:0"><div class="list">${other.map(row).join('')}</div></div>` : ''}
    ${cand.length ? '' : `<div class="empty">Aucune autre ${sg < 0 ? 'dépense' : 'entrée'} en ${esc(MOIS[m - 1].toLowerCase())}.</div>`}
    <button class="btn" data-close>Annuler</button>`, p => {
    $$('[data-lk]', p).forEach(b => b.addEventListener('click', () => {
      const j = b.dataset.lk, x = ops[j], g = o.g || x?.g;
      const patch = { [id]: { l: id }, [j]: { l: id } }; if (g) { patch[id].g = g; patch[j].g = g; }
      store.mergeMonth(k, { ops: patch }); closeSheet();
      setTimeout(() => { if (location.hash.startsWith('#/tableau') && S.focusOp) S.focusOp({ id, j: o.j }); else { sessionStorage.setItem('budget-focus', JSON.stringify({ id, j: o.j })); location.hash = `#/tableau/${k}`; } }, 180);
      toast(`Reliées : ${o.m || 'sans motif'} ${signed(o.v + (x?.v || 0))}`, { label: 'Annuler', fn: () => store.mergeMonth(k, { ops: { [id]: { l: DEL }, [j]: { l: DEL } } }) });
    }));
  });
}

/* ---------- fenêtre : ajouter / modifier une opération ---------- */
function opSheet({ k, id, op, day, fromRec, kind: kind0 }) {
  const [y, m] = kParts(k);
  const o = op || { j: day || 1, m: '', v: -0, p: localStorage.getItem('budget-mode') || 'cb', t: id ? '' : hhmm(now()) };
  const dateVal = `${y}-${pad(m)}-${pad(o.j)}`;
  const isNew = !id;
  const wasToday = dateVal === isoDate(now());
  const ON = accOn();
  if (kind0) o.p = kind0;
  const SENS = fromRec ? [[-1, 'Dépense'], [1, 'Gain']] : ON ? sensList() : sensList().slice(0, 4);
  openSheet(`<h2>${isNew ? (fromRec ? 'Modifier pour ce mois-ci seulement' : 'Ajouter') : 'Modifier'}</h2>
    <div class="form">
      <div class="mm"><input id="fV" type="text" inputmode="decimal" value="${o.v ? esc((Math.abs(o.v) / 100).toFixed(2).replace('.', ',')) : ''}" placeholder="0,00 €" aria-label="Montant"><input id="fM" type="text" value="${esc(o.m)}" placeholder="Motif (courses, loyer…)" aria-label="Motif"></div>
      ${segHtml('fs', SENS, MOVE(o.p) ? o.p : o.v > 0 ? 1 : -1, 'sens')}
      ${ON ? payHtml('fp', MOVE(o.p) ? null : (id || fromRec) ? o.p : null, MOVE(o.p) ? null : o.a) : segHtml('fp', [['cb', 'Carte'], ['esp', 'Espèces']], MOVE(o.p) ? (localStorage.getItem('budget-mode') || 'cb') : o.p)}
      ${ON && !fromRec ? moveHtml('f') : ''}
      ${opObjHtml(k, o)}
      ${segHtml('fq', [['now', "Aujourd'hui"], ['other', 'Autre date']], wasToday ? 'now' : 'other', 'pills')}
      <div class="other" id="fOther" ${wasToday ? 'hidden' : ''}>
        <div class="drow"><span class="quick"><button type="button" data-back="1">Hier</button><button type="button" data-back="2">Avant-hier</button><button type="button" data-back="-1">Demain</button></span></div>
        <div class="drow dt"><input type="text" readonly inputmode="none" class="dpin" id="fD" placeholder="Choisir" aria-label="Date" value="${dateVal}"><input type="text" readonly inputmode="none" class="tin" placeholder="00:00" id="fT" aria-label="Heure" value="${esc(o.t || '')}"></div>
      </div>
      <div class="flags">
        ${fromRec ? '' : `<label class="chip pv" title="Prévu : pas encore arrivé, ne compte pas dans les totaux"><input type="checkbox" id="fPr" ${o.pr ? 'checked' : ''}>${ICON.clock}Prévu</label>`}
        <label class="chip" title="Épingler sur l'accueil"><input type="checkbox" id="fS" ${o.s ? 'checked' : ''}>${ICON.star}Épingler</label></div>
      <div class="err" id="fErr"></div>
    </div>
    ${o.pr && !isNew ? '<button class="btn confirm" id="fOkPr">✓ C\'est arrivé : le compter</button>' : ''}
    ${!isNew && !fromRec && !MOVE(o.p) && o.v ? (o.l && linkIds(k, o.l).length > 1 ? `<button type="button" class="btn lkbtn" id="fLkSee">${ICON.link}Une partie de « ${esc(S.months[k].ops[o.l]?.m || o.m || 'Sans motif')} » · voir les parts</button><button type="button" class="btn lkcut" id="fLkCut">Séparer les parts</button>` : `<button type="button" class="btn lkbtn" id="fLk">${ICON.link}Relier à ${o.v < 0 ? 'une autre dépense' : 'un autre gain'}</button>`) : ''}
    <div class="btnrow"><button class="btn" data-close>Annuler</button>${isNew ? '' : '<button class="btn danger" id="fDel">Supprimer</button>'}<button class="btn primary" id="fSave">Enregistrer</button></div>`, p => {
    const fpEl = $('[data-seg="fp"]', p);
    let lastKind = null;
    const showKind = v => {
      fpEl.hidden = MOVE(v);
      { const gw = $('#fGw', p); if (gw) gw.hidden = String(v) !== '-1'; }
      if (mv) { $('#fMv', p).hidden = !MOVE(v); if (MOVE(v) && v !== lastKind && (v !== mv.kind() || !mv.f.get())) mv.preset(v); }
      lastKind = v;
    };
    const fs = bindSeg(p, 'fs', showKind), fp = bindSeg(p, 'fp'), fg = $('#fGw', p) ? bindSeg(p, 'fg') : null;
    const mv = ON && !fromRec ? bindMove(p, 'f', () => { fs.set(mv.kind()); lastKind = mv.kind(); }) : null;
    if (mv && MOVE(o.p)) { mv.preset(o.p, id ? accOf(o) : null, id ? accTo(o) : null); lastKind = o.p; }
    showKind(fs.get());
    // date : « Aujourd'hui » ou « Autre date », comme sur l'accueil
    const fq = bindSeg(p, 'fq', v => {
      $('#fOther', p).hidden = v !== 'other';
      if (v === 'other' && (!$('#fD', p).value || $('#fD', p).value === isoDate(now()))) { const d2 = now(); d2.setDate(d2.getDate() - 1); $('#fD', p).value = isoDate(d2); if (!$('#fT', p).value) $('#fT', p).value = hhmm(now()); }
    });
    $$('#fOther [data-back]', p).forEach(b => b.addEventListener('click', () => {
      const d2 = now(); d2.setDate(d2.getDate() - Number(b.dataset.back)); $('#fD', p).value = isoDate(d2);
    }));
    $('#fV', p).addEventListener('input', e => { const s = e.target.value.trim(); if (s.startsWith('-') || s.startsWith('−')) fs.set(-1); else if (s.startsWith('+')) fs.set(1); });
    if (isNew) setTimeout(() => $(o.m ? '#fV' : '#fM', p).focus({ preventScroll: true }), 60);
    $$('input', p).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter' && i.type !== 'checkbox') { e.preventDefault(); $('#fSave', p).click(); } }));
    $('#fSave', p).addEventListener('click', () => {
      const a = parseAmount($('#fV', p).value);
      if (a == null || a === 0) { $('#fErr', p).textContent = 'Indique un montant, ex : 12,50'; return; }
      const isNow = fq.get() === 'now';
      const ds = isNow ? isoDate(now()) : $('#fD', p).value; if (!ds) { $('#fErr', p).textContent = 'Choisis une date.'; return; }
      const tm = isNow ? (id && wasToday && o.t ? o.t : hhmm(now())) : ($('#fT', p).value || '');
      const [ny, nm, nd] = ds.split('-').map(Number);
      const nk = mkey(ny, nm);
      const kind = fs.get(), isRet = MOVE(kind);
      if (mv && isRet && mv.same()) { $('#fErr', p).textContent = 'Choisis deux comptes différents.'; return; }
      const nop = { j: nd, m: $('#fM', p).value.trim() || (kind === 'ret' ? 'Retrait' : kind === 'depot' ? 'Dépôt' : kind === 'vir' ? 'Virement' : ''), v: isRet ? Math.abs(a) : Math.abs(a) * Number(kind), p: isRet ? kind : fp.get(), t: tm, c: op?.c || Date.now(), s: $('#fS', p).checked, pr: $('#fPr', p)?.checked ? true : DEL };
      if (mv && isRet) { nop.p = mv.kind(); nop.a = mv.f.get(); nop.b = mv.t.get(); }
      else if (ON && !isRet) { Object.assign(nop, payGet(fp)); nop.b = DEL; }
      if (fg) nop.g = String(kind) === '-1' && fg.get() ? fg.get() : DEL;
      else if (o.g) nop.g = String(kind) === '-1' ? o.g : DEL;
      const nid = id || newId();
      if (id && nk !== k) delOp(k, id);
      setOp(nk, nid, nop);
      if (fromRec) store.mergeMonth(k, { skip: { [fromRec]: true } });
      closeSheet();
      toast(isNew ? 'Ajouté.' : 'Modifié.');
    });
    $('#fLk', p)?.addEventListener('click', () => linkPick(k, id));
    $('#fLkSee', p)?.addEventListener('click', () => linkSheet(k, o.l));
    $('#fLkCut', p)?.addEventListener('click', () => { const l = o.l, ids = linkIds(k, l); if (ids.length < 2) return;
      store.mergeMonth(k, { ops: Object.fromEntries(ids.map(i => [i, { l: DEL }])) }); closeSheet();
      toast('Séparées : de nouveau deux dépenses.', { label: 'Annuler', fn: () => store.mergeMonth(k, { ops: Object.fromEntries(ids.map(i => [i, { l }])) }) }); });
    $('#fOkPr', p)?.addEventListener('click', () => {
      setOp(k, id, { pr: DEL }); closeSheet();
      toast('Confirmé : compté dans les totaux.', { label: 'Annuler', fn: () => setOp(k, id, { pr: true }) });
    });
    $('#fDel', p)?.addEventListener('click', () => {
      const saved = { ...op };
      delOp(k, id); closeSheet();
      toast('Supprimé.', { label: 'Annuler', fn: () => setOp(k, id, saved) });
    });
  });
}

/* ---------- fenêtre : clic sur un récurrent dans le tableau ---------- */
function recOccurrenceSheet(k, rid) {
  const r = S.profile.recurrents?.[rid]; if (!r) return;
  openSheet(`<h2>${esc(r.m)}</h2><div class="sub">${esc(signed(r.v))} · ${esc(opWhere(r))} · le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())}</div>
    <div class="stack">
      <button class="btn" id="rEdit">Modifier pour ${esc(kLabel(k))} seulement</button>
      <button class="btn" id="rSkip">Retirer de ${esc(kLabel(k))} seulement</button>
      <a class="btn" style="text-align:center;text-decoration:none" href="#/recurrents">Gérer les dépenses récurrentes</a>
      <button class="btn" data-close>Fermer</button>
    </div>`, p => {
    $('#rSkip', p).addEventListener('click', () => {
      store.mergeMonth(k, { skip: { [rid]: true } }); closeSheet();
      toast(`Retiré de ${kLabel(k)}.`, { label: 'Annuler', fn: () => store.mergeMonth(k, { skip: { [rid]: DEL } }) });
    });
    $('#rEdit', p).addEventListener('click', () => {
      opSheet({ k, op: { j: recDay(r, k), m: r.m, v: r.v, p: r.p, a: r.a, t: '' }, fromRec: rid });
    });
  });
}

/* =========================================================
   Page Récurrents
   ========================================================= */


function recManageSheet(id, r) {
  const [from, to] = monthRange();
  const t = todayK();
  const startDefault = r.debut > t ? r.debut : t;
  openSheet(`<h2>${esc(r.m)}</h2><div class="sub">${esc(signed(r.v))} · ${esc(opWhere(r))} · le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())} · depuis ${esc(kShort(r.debut))}</div>
    <label class="star card" style="margin:0"><input type="checkbox" id="eS" ${r.s ? 'checked' : ''}> Épingler dans « À venir » sur l'accueil</label>
    <div class="card"><h2>Modifier</h2>
      <div class="form">
        <label>Motif<input id="eM" type="text" value="${esc(r.m)}"></label>
        <div class="row"><label>Montant<input id="eV" type="text" inputmode="decimal" value="${esc((Math.abs(r.v) / 100).toFixed(2).replace('.', ','))}"></label>
          <label>Le … du mois<input id="eJ" type="text" readonly inputmode="none" class="din" value="${r.j}" aria-label="Jour du mois"></label></div>
        ${segHtml('es', [[-1, 'Dépense'], [1, 'Gain']], r.v > 0 ? 1 : -1, 'sens')}
        ${payHtml('ep', r.p, r.a)}
        ${freqHtml('eF', r.f)}
        <label>Appliquer à partir de</label>${mpHtml('eFrom', startDefault, r.debut)}
        <p style="margin:0">Les mois d'avant gardent l'ancien montant.</p>
        <div class="err" id="eErr"></div>
        <button class="btn primary" id="eSave">Enregistrer la modification</button>
      </div></div>
    <div class="card"><h2>Arrêter</h2>
      <div class="form">
        <label>Dernier mois où il compte</label>${mpHtml('eFin', r.fin || (t < r.debut ? r.debut : t), r.debut)}
        <p style="margin:0">Les mois passés ne bougent pas. Il disparaît seulement des mois suivants.</p>
        <button class="btn" id="eStop">Arrêter après ce mois</button>
      </div></div>
    <button class="btn danger" id="eDelAll">Supprimer complètement (même des mois passés)</button>
    <button class="btn" data-close>Fermer</button>`, p => {
    const es = bindSeg(p, 'es'), ep = bindSeg(p, 'ep');
    $('#eS', p).addEventListener('change', e => {
      store.mergeProfile({ recurrents: { [id]: { s: e.target.checked } } });
      toast(e.target.checked ? 'Épinglé dans « À venir ».' : 'Retiré des épinglés.');
    });
    $('#eSave', p).addEventListener('click', () => {
      const a = parseAmount($('#eV', p).value);
      if (a == null || a === 0) { $('#eErr', p).textContent = 'Montant non reconnu.'; return; }
      const nr = { m: $('#eM', p).value.trim() || r.m, v: Math.abs(a) * Number(es.get()), ...payGet(ep), j: Math.min(31, Math.max(1, parseInt($('#eJ', p).value, 10) || r.j)), f: freqGet($('#eF', p)), s: $('#eS', p).checked };
      const fromK = $('#eFrom', p).value;
      if (fromK <= r.debut) {
        store.mergeProfile({ recurrents: { [id]: nr } });           // aucun mois passé concerné
      } else {
        // même fréquence : on garde le même rythme (ex. un mois sur deux) ; nouvelle fréquence : elle démarre au mois choisi
        let start = fromK;
        if (nr.f === (r.f || 1)) while (mdiff(r.debut, start) % nr.f !== 0) start = nextK(start);
        const nid = newId();                                         // on coupe en deux : l'ancien s'arrête, le nouveau commence
        store.mergeProfile({ recurrents: { [id]: { fin: prevK(fromK) }, [nid]: { ...nr, debut: start, fin: r.fin && r.fin >= fromK ? r.fin : null } } });
      }
      closeSheet(); toast('Modifié à partir de ' + kLabel(fromK) + '.');
    });
    $('#eStop', p).addEventListener('click', () => {
      const fin = $('#eFin', p).value;
      store.mergeProfile({ recurrents: { [id]: { fin } } });
      closeSheet(); toast(`Arrêté après ${kLabel(fin)}.`, { label: 'Annuler', fn: () => store.mergeProfile({ recurrents: { [id]: { fin: r.fin ?? null } } }) });
    });
    $('#eDelAll', p).addEventListener('click', () => {
      const b = $('#eDelAll', p);
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirmer : supprimer de TOUS les mois'; return; }
      store.mergeProfile({ recurrents: { [id]: DEL } });
      closeSheet(); toast('Supprimé de tous les mois.', { label: 'Annuler', fn: () => store.mergeProfile({ recurrents: { [id]: r } }) });
    });
  });
}

/* =========================================================
   Récap de l'année
   ========================================================= */
function viewRecap(app, arg) {
  let yearMode, k, y, m;
  const parse = a => {
    yearMode = /^\d{4}$/.test(a || '');
    k = /^\d{4}-\d{2}$/.test(a || '') ? a : yearMode ? (lastK().slice(0, 4) === a ? lastK() : (a === todayK().slice(0, 4) ? todayK() : `${a}-12`)) : lastK();
    [y, m] = kParts(k);
    sessionStorage.setItem('budget-rmode', yearMode ? 'y' : 'm');
    if (!yearMode) setLastK(k);
  };
  parse(arg);
  app.innerHTML = `<div data-view="recap" class="rview">
    <header class="top mhead">
      <div class="mt" id="rt" role="button" tabindex="0" aria-label="${yearMode ? "Changer d'année" : 'Changer de mois'} : glisse ou touche pour choisir">
        <span class="yr">${yearMode ? 'Année entière' : y}${ICON.chevD}</span><h1 class="large">${yearMode ? y : esc(MOIS[m - 1])}</h1></div>
      <div class="acts"><span class="syncslot"></span></div>
    </header>
    ${banner()}
    <div class="bar2"><div class="vseg wide" id="rseg"><button type="button" data-r="m" class="${yearMode ? '' : 'on'}">Mois</button><button type="button" data-r="y" class="${yearMode ? 'on' : ''}">Année</button></div></div>
    <div class="rsc"><div class="rin" id="rc"></div></div></div>`;
  const rt = $('#rt');
  const go = kk => yearMode ? `#/recap/${kk.slice(0, 4)}` : `#/recap/${kk}`;
  bindSwipe(rt, dir => slideTo(rt, dir, yearMode ? `#/recap/${y + dir}` : go(dir > 0 ? nextK(k) : prevK(k))),
    () => wheelSheet(k, yearMode, nk => { const h = go(nk); if (h !== location.hash) location.hash = h; }), rt.closest('header'));
  slideIn(rt);
  // Mois / Année : réagit dès que le doigt touche (sans attendre la fin du toucher), et les boutons ne sont jamais recréés
  const pickR = b => {
    if (!b || (b.dataset.r === 'y') === yearMode) return;
    $$('#rseg [data-r]').forEach(x => x.classList.toggle('on', x === b));
    location.hash = b.dataset.r === 'y' ? `#/recap/${y}` : `#/recap/${k}`;
  };
  $('#rseg').addEventListener('pointerdown', e => { if (e.button === 0) pickR(e.target.closest('[data-r]')); });
  $('#rseg').addEventListener('click', e => { if (e.detail === 0) pickR(e.target.closest('[data-r]')); });   // clavier
  // changement de mois ou de mode sans redessiner la page : seuls le titre et les chiffres changent
  app.__nav = a => {
    const wasYear = yearMode, oldK = k; parse(a);
    rt.setAttribute('aria-label', `${yearMode ? "Changer d'année" : 'Changer de mois'} : glisse ou touche pour choisir`);
    $('.yr', rt).innerHTML = `${yearMode ? 'Année entière' : y}${ICON.chevD}`;
    $('h1', rt).textContent = yearMode ? y : MOIS[m - 1];
    $$('#rseg [data-r]').forEach(x => x.classList.toggle('on', (x.dataset.r === 'y') === yearMode));
    slideIn(rt);
    if (wasYear !== yearMode || oldK !== k) { $('.rsc').scrollTop = 0; draw(); }
  };
  const row = (label, val, opts = {}) => `<${opts.btn ? `button type="button" ${opts.btn}` : 'div'} class="row"><span class="in"><span class="tx"><b>${label}</b>${opts.sub ? `<span>${opts.sub}</span>` : ''}</span><span class="val ${opts.c || ''}">${val}</span>${opts.btn ? `<span class="chev">${ICON.chevR}</span>` : ''}</span></${opts.btn ? 'button' : 'div'}>`;

  function drawMonth(el = $('#rc')) {
    const list = monthOps(k);
    const t = totalsOf(list), rc = recTotals(list), cu = cumulBefore(k);
    const isStart = k === (S.profile.debut || '2027-01');
    const fin = { esp: cu.esp + t.esp.diff + t.add.esp, cb: cu.cb + t.cb.diff + t.add.cb };
    const fc = forecast(k), finP = fc.all;
    const ON = accOn();
    el.innerHTML = `<div class="card rc">
        <div class="cap">Différence du mois</div><div class="big ${cls(t.all.diff)}">${esc(money(t.all.diff))}</div>
        <div class="pg2"><div><span class="cap">Pertes</span><b class="neg">${esc(money(t.all.dep))}</b></div><div><span class="cap">Gains</span><b class="pos">${esc(money(t.all.gain))}</b></div></div>
      </div>
      <div class="secth">Solde</div><div class="list">
        ${row(isStart ? 'Solde de départ' : 'Report des mois précédents', esc(money(cu.esp + cu.cb)), { c: cls(cu.esp + cu.cb) })}
        ${(list.adds || []).map(a => row(`${esc(a.n)} ajouté`, esc(money(a.v)), { c: cls(a.v), sub: `le ${a.j} ${esc(MOIS[kParts(k)[1] - 1].toLowerCase())} · ni gain ni perte` })).join('')}
        ${row('Solde fin de mois', esc(money(fin.esp + fin.cb)), { c: cls(fin.esp + fin.cb), sub: `Espèces ${esc(money(fin.esp))}<br>Compte ${esc(money(fin.cb))}`, btn: ON ? 'data-kp="all"' : '' })}
        ${fc.show ? row('Solde prévisionnel', `<span data-fc="all">${esc(money(finP))}</span>`, { c: cls(finP), sub: [fc.nPv ? `${fc.nPv} prévu${fc.nPv > 1 ? 's' : ''}` : '', fc.nFut ? (fc.recOnly ? `${fc.nFut} récurrent${fc.nFut > 1 ? 's' : ''} à venir` : `${fc.nFut} à venir`) : ''].filter(Boolean).join(' · ') + (fc.nPv ? `<span class="pvl">${pvTogHtml()}</span>` : '') }) : ''}
      </div>
      <div class="secth">Détails</div><div class="list">
        ${row('Récurrents', esc(signed(rc.esp + rc.cb)), { c: cls(rc.esp + rc.cb), sub: 'déjà passés, compris dans les totaux' })}
        ${row('Retraits', esc(money(t.ret)), { sub: 'du compte vers les espèces' })}
        ${row('Dépôts', esc(money(t.depot)), { sub: 'des espèces vers le compte' })}
        ${t.vir ? row('Virements', esc(money(t.vir)), { sub: 'entre deux comptes' }) : ''}
      </div>
      <div class="pills"><a class="pill" href="#/tableau/${k}">${ICON.table}Voir le tableau</a></div>`;
    el.querySelector('[data-kp]')?.addEventListener('click', () => accDetailSheet(k, 'all'));
    bindPvTog(el, k);
  }

  function drawYear(el = $('#rc')) {
    const debut = S.profile.debut || '2027-01';
    const tot = { esp: { dep: 0, gain: 0, diff: 0 }, cb: { dep: 0, gain: 0, diff: 0 }, all: { dep: 0, gain: 0, diff: 0 }, ret: 0, depot: 0 };
    const months = [];
    let lastFin = null, lastKk = null, firstK = null, diffP = 0, addP = 0;
    for (let mm = 1; mm <= 12; mm++) {
      const kk = mkey(y, mm);
      const t = totalsOf(monthOps(kk));
      for (const x of ['esp', 'cb', 'all']) for (const f of ['dep', 'gain', 'diff']) tot[x][f] += t[x][f];
      tot.ret += t.ret; tot.depot += t.depot;
      const cu = cumulBefore(kk);
      const fin = { esp: cu.esp + t.esp.diff + t.add.esp, cb: cu.cb + t.cb.diff + t.add.cb };
      if (kk >= debut && kk <= todayK()) { lastFin = fin; lastKk = kk; if (!firstK) firstK = kk; diffP += t.all.diff; addP += t.add.all; }
      months.push({ kk, mm, t });
    }
    const lf = lastFin || cumulBefore(mkey(y, 1));
    const mx = Math.max(1, ...months.map(x => Math.max(x.t.all.dep, x.t.all.gain)));
    const ABR = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
    let explain = '';
    if (lastFin) {
      const st = cumulBefore(firstK), start = st.esp + st.cb;
      if (start || addP || diffP !== tot.all.diff) explain = `<p class="hint">Solde ${y === Number(todayK().slice(0, 4)) ? 'à ce jour' : 'en fin d\'année'} = argent du départ ${esc(money(start))} ${diffP >= 0 ? '+' : '−'} ${esc(money(Math.abs(diffP)))} ${diffP >= 0 ? 'gagnés' : 'dépensés en plus'}${addP ? ` + ${esc(money(addP))} de comptes ajoutés en cours d'année` : ''}${diffP !== tot.all.diff ? ' (la différence de l\'année compte aussi les mois à venir déjà remplis)' : ''}.</p>`;
    }
    el.innerHTML = `<div class="card rc">
        <div class="cap">Épargné en ${y}</div><div class="big ${cls(tot.all.diff)}">${esc(money(tot.all.diff))}</div>
        <div class="legend"><span><i class="dot" style="background:var(--green)"></i>Gains ${esc(money(tot.all.gain))}</span><span><i class="dot" style="background:var(--red)"></i>Pertes ${esc(money(tot.all.dep))}</span></div>
        <${accOn() ? 'button type="button" data-kp="all"' : 'div'} class="pg2"><div><span class="cap">Solde</span><b class="${cls(lf.esp + lf.cb)}">${esc(money(lf.esp + lf.cb))}</b></div><div><span class="cap">Espèces · compte</span><b class="sm">${esc(money(lf.esp))} · ${esc(money(lf.cb))}</b></div></${accOn() ? 'button' : 'div'}>
      </div>
      ${explain}
      <div class="list yl">${months.map(({ kk, mm, t }) => `<button type="button" class="row ${kk === todayK() ? 'now' : ''}" data-k="${kk}"><span class="in"><span class="mn">${ABR[mm - 1]}</span>
        <span class="yb"><i style="width:${t.all.gain / mx * 100}%;background:var(--green)"></i><i style="width:${t.all.dep / mx * 100}%;background:var(--red)"></i></span>
        <span class="val ${t.all.gain || t.all.dep ? cls(t.all.diff) : 'z'}">${t.all.gain || t.all.dep ? esc(signed(t.all.diff)) : '—'}</span></span></button>`).join('')}</div>
      <div class="pills"><button type="button" class="pill" id="xlsBtn">${ICON.down}Exporter ${y} en Excel</button></div>`;
    $$('[data-k]', el).forEach(b => b.addEventListener('click', () => { location.hash = `#/recap/${b.dataset.k}`; }));
    $('#xlsBtn').addEventListener('click', exportBtn(y));
    el.querySelector('[data-kp]')?.addEventListener('click', () => accDetailSheet(lastKk || prevK(mkey(y, 1)), 'all'));
  }
  function draw() {
    if (isDesk()) {
      const rc = $('#rc'); rc.style.zoom = 1;
      rc.innerHTML = `<div class="rcols"><section><div class="secth">${esc(MOIS[m - 1])} ${y}</div><div id="rcM"></div></section><section><div class="secth">Année ${y}</div><div id="rcY"></div></section></div>`;
      drawMonth($('#rcM')); drawYear($('#rcY'));
      return;
    }
    yearMode ? drawYear() : drawMonth(); fitRecap();
  }
  draw();
  setTimeout(fitRecap, 60);
  return draw;
}
// le récap tient dans l'écran sans défiler : on le réduit un peu si besoin (jamais sous 74 %)
function fitRecap() {
  const el = $('#rc'); if (!el) return;
  if (isDesk()) { el.style.zoom = 1; return; }
  el.style.zoom = 1;
  const tabs = $('#tabs');
  const bottom = tabs && !tabs.hidden ? tabs.getBoundingClientRect().top - 22 : window.innerHeight - 16;
  const avail = bottom - el.getBoundingClientRect().top, h = el.scrollHeight;
  if (avail > 0 && h > avail) el.style.zoom = Math.max(0.74, avail / h).toFixed(3);
}

// récap : détail des soldes par compte à la fin du mois endK
function accDetailSheet(endK, focus) {
  const bal = accBalances(endK), l = accList();
  const grp = (title, list) => { const sum = list.reduce((x, a) => x + bal[a.id], 0); return `<div class="card" style="margin:0"><h2>${title} <b class="${cls(sum)}" style="float:right">${esc(money(sum))}</b></h2><div class="list">${list.map(a => `<button type="button" class="item rowbtn" data-acc="${esc(a.id)}"><span class="main"><span class="t">${accDot(a.id)}${esc(a.n)}</span></span><span class="amt ${cls(bal[a.id])}">${esc(money(bal[a.id]))}</span></button>`).join('') || '<div class="empty">Aucun compte.</div>'}</div></div>`; };
  const banks = l.filter(a => !a.e), cash = l.filter(a => a.e);
  const parts = { cb: grp('Banque', banks), esp: grp('Espèces', cash) };
  const order = focus === 'esp' ? ['esp', 'cb'] : ['cb', 'esp'];
  const total = l.reduce((x, a) => x + bal[a.id], 0);
  openSheet(`<h2>Détail par compte</h2><div class="sub">Fin ${esc(kLabel(endK).toLowerCase())} · total <b class="${cls(total)}">${esc(money(total))}</b></div>
    <div class="stack">${order.map(x => parts[x]).join('')}</div><button class="btn" data-close>Fermer</button>`, p => {
    $$('[data-acc]', p).forEach(b => b.addEventListener('click', () => accSheet(b.dataset.acc, endK)));
  });
}

/* =========================================================
   Export Excel : récap de l'année, toutes les opérations, un onglet par mois
   ========================================================= */
function loadExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'lib/exceljs.min.js';
    sc.onload = () => res(window.ExcelJS);
    sc.onerror = () => rej(new Error('Bibliothèque Excel introuvable (connexion ?)'));
    document.head.appendChild(sc);
  });
}

async function exportExcel(y) {
  toast('Préparation du fichier Excel…');
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mon budget'; wb.created = new Date();
  const ON = accOn(), debut = S.profile.debut || '2027-01', tk = todayK();
  // couleurs sobres, lisibles à l'écran comme à l'impression
  const K = { ink: 'FF1C1C1E', ink2: 'FF6E6E73', line: 'FFD9D9DE', head: 'FFF2F2F7', band: 'FFF7F8FA', total: 'FFEDEEF2',
    red: 'FFC62828', green: 'FF2E7D32', move: 'FF5A6472', fut: 'FF8E8E93', pr: 'FFFFF4CC' };
  const FONT = 'Calibri';
  const EUR = '#,##0.00 "€";-#,##0.00 "€";"–"';
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const hair = { style: 'thin', color: { argb: K.line } };
  const f = (o = {}) => ({ name: FONT, size: 11, color: { argb: K.ink }, ...o });
  const money = (cell, cents, o = {}) => {
    cell.value = (cents || 0) / 100; cell.numFmt = EUR; cell.alignment = { horizontal: 'right', vertical: 'middle' };
    const col = o.color || (o.plain ? K.ink : cents < 0 ? K.red : cents > 0 ? K.green : K.ink2);
    cell.font = f({ color: { argb: col }, bold: !!o.bold, italic: !!o.italic });
  };
  const title = (ws, text, sub, span) => {
    ws.mergeCells(1, 1, 1, span); ws.mergeCells(2, 1, 2, span);
    const a = ws.getCell(1, 1); a.value = text; a.font = f({ size: 18, bold: true }); a.alignment = { vertical: 'middle' };
    const b = ws.getCell(2, 1); b.value = sub; b.font = f({ size: 10, color: { argb: K.ink2 } });
    ws.getRow(1).height = 30;
  };
  const header = (ws, r, labels, aligns = []) => {
    labels.forEach((t, i) => {
      const c = ws.getCell(r, i + 1); c.value = t;
      c.font = f({ bold: true, size: 10, color: { argb: K.ink2 } }); c.fill = fill(K.head);
      c.alignment = { horizontal: aligns[i] || 'left', vertical: 'middle', wrapText: true }; c.border = { bottom: hair };
    });
    ws.getRow(r).height = 22;
  };
  const stamp = `Mon budget · exporté le ${new Date().toLocaleDateString('fr-FR')}`;
  const typeOf = o => o.p === 'ret' ? 'Retrait' : o.p === 'depot' ? 'Dépôt' : o.p === 'vir' ? 'Virement' : o.v < 0 ? 'Dépense' : 'Gain';
  const whereOf = o => ON ? opWhere(o) : (o.p === 'esp' ? 'Espèces' : o.p === 'ret' ? 'Compte → Espèces' : o.p === 'depot' ? 'Espèces → Compte' : 'Carte / compte');
  const stateOf = o => [o.kind === 'rec' ? 'Récurrent' : '', o.pr ? 'Prévu, pas compté' : o.fut ? 'À venir, pas encore compté' : ''].filter(Boolean).join(' · ');
  const dateOf = (k, j) => { const [yy, mm] = kParts(k); return new Date(Date.UTC(yy, mm - 1, j)); };
  // une ligne d'opération (même forme dans les onglets des mois et dans « Opérations »)
  const opRow = (ws, r, k, o, band, withMonth) => {
    const [yy, mm] = kParts(k), cells = [];
    let c = 1;
    const put = (v, o2 = {}) => { const cell = ws.getCell(r, c++); cell.value = v; cell.font = f(o2.font || {}); cell.alignment = { vertical: 'middle', ...(o2.al || {}) }; cells.push(cell); return cell; };
    const d = put(dateOf(k, o.j), { al: { horizontal: 'left' } }); d.numFmt = 'dd/mm/yyyy';
    put(cap(JOURS[wday(yy, mm, o.j)]));
    if (withMonth) put(MOIS[mm - 1]);
    put(o.t || '', { al: { horizontal: 'center' } });
    put(o.m || 'Sans motif', { al: { wrapText: true } });
    put(whereOf(o));
    put(typeOf(o));
    const mv = ws.getCell(r, c++); cells.push(mv);
    const pale = o.pr || o.fut;
    money(mv, MOVE(o.p) ? Math.abs(o.v) : o.v, { color: pale ? K.fut : MOVE(o.p) ? K.move : undefined, italic: pale });
    put(stateOf(o), { font: { size: 10, color: { argb: K.ink2 }, italic: !!pale }, al: { indent: 2 } });
    cells.forEach(x => {
      if (o.pr) x.fill = fill(K.pr); else if (band) x.fill = fill(K.band);
      if (pale && x !== mv) x.font = { ...x.font, color: { argb: K.fut }, italic: true };
      x.border = { bottom: hair };
    });
  };
  const OPS_HEAD = ['Date', 'Jour', 'Heure', 'Motif', ON ? 'Compte' : 'Moyen', 'Type', 'Montant', 'Remarque'];
  const OPS_AL = ['left', 'left', 'center', 'left', 'left', 'left', 'right', 'left'];
  const opsWidths = ws => [12, 11, 8, 34, 30, 11, 15, 30].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // ---------- Récap de l'année ----------
  const rs = wb.addWorksheet(`Récap ${y}`, { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] });
  const RH = ['Mois', 'Dépenses', 'Gains', 'Différence', 'Retraits', 'Dépôts', 'Solde espèces', 'Solde compte', 'Solde total'];
  title(rs, `Année ${y}`, `${stamp} · seules les opérations passées et confirmées sont comptées`, RH.length);
  header(rs, 4, RH, ['left', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'right']);
  rs.getColumn(1).width = 14; for (let c = 2; c <= RH.length; c++) rs.getColumn(c).width = 15;
  const tot = { dep: 0, gain: 0, diff: 0, ret: 0, depot: 0 }; let last = null;
  const months = []; for (let m = 1; m <= 12; m++) if (mkey(y, m) >= debut) months.push(m);
  if (!months.length) { const c = rs.getCell(5, 1); c.value = `Ton point de départ est après ${y} : rien à exporter pour cette année.`; c.font = f({ italic: true, color: { argb: K.ink2 } }); }
  months.forEach((m, idx) => {
    const k = mkey(y, m), r = 5 + idx, row = rs.getRow(r);
    const a = row.getCell(1); a.value = MOIS[m - 1]; a.font = f({ bold: true }); a.border = { bottom: hair };
    const t = totalsOf(monthOps(k)), cu = cumulBefore(k), fin = { esp: cu.esp + t.esp.diff + t.add.esp, cb: cu.cb + t.cb.diff + t.add.cb };
    tot.dep += t.all.dep; tot.gain += t.all.gain; tot.diff += t.all.diff; tot.ret += t.ret; tot.depot += t.depot; last = fin;
    [[-t.all.dep], [t.all.gain], [t.all.diff], [t.ret, K.move], [t.depot, K.move], [fin.esp, null, 1], [fin.cb, null, 1], [fin.esp + fin.cb, null, 1, true]].forEach(([v, col, plain, bold], i) => {
      const c = row.getCell(i + 2); money(c, v, { color: col || undefined, plain: plain && v >= 0, bold }); c.border = { bottom: hair };
    });
    if (idx % 2) for (let c = 1; c <= RH.length; c++) row.getCell(c).fill = fill(K.band);
  });
  const TR = 5 + months.length;
  if (months.length) {
    const row = rs.getRow(TR);
    const a = row.getCell(1); a.value = `Total ${y}`; a.font = f({ bold: true });
    [[-tot.dep], [tot.gain], [tot.diff], [tot.ret, K.move], [tot.depot, K.move]].forEach(([v, col], i) => money(row.getCell(i + 2), v, { color: col, bold: true }));
    if (last) [last.esp, last.cb, last.esp + last.cb].forEach((v, i) => money(row.getCell(i + 7), v, { bold: true, plain: v >= 0 }));
    for (let c = 1; c <= RH.length; c++) { row.getCell(c).fill = fill(K.total); row.getCell(c).border = { top: { style: 'thin', color: { argb: K.ink2 } } }; }
    row.height = 22;
  }
  let r0 = TR + 2;
  if (ON && months.length) {   // solde de chaque compte à la fin de chaque mois
    const l = accList(), span = l.length + 2;
    const h = rs.getCell(r0, 1); h.value = 'Solde des comptes en fin de mois'; h.font = f({ bold: true, size: 13 });
    header(rs, r0 + 1, ['Mois', ...l.map(a => a.n), 'Total'], ['left', ...l.map(() => 'right'), 'right']);
    for (let c = RH.length + 1; c <= span; c++) rs.getColumn(c).width = 15;
    months.forEach((m, idx) => {
      const k = mkey(y, m), row = rs.getRow(r0 + 2 + idx);
      const a = row.getCell(1); a.value = MOIS[m - 1]; a.font = f({ bold: true }); a.border = { bottom: hair };
      const bal = accBalances(k); let sum = 0;
      l.forEach((acc, i) => { const c = row.getCell(i + 2); money(c, bal[acc.id], { plain: bal[acc.id] >= 0 }); c.border = { bottom: hair }; sum += bal[acc.id]; });
      const c = row.getCell(l.length + 2); money(c, sum, { plain: sum >= 0, bold: true }); c.border = { bottom: hair };
      if (idx % 2) for (let cc = 1; cc <= span; cc++) row.getCell(cc).fill = fill(K.band);
    });
    r0 += months.length + 3;
  }
  const note = rs.getCell(r0, 1);
  note.value = 'Les opérations « prévu » et celles datées dans le futur (récurrents compris) sont listées dans les onglets, en gris, mais ne comptent qu\'une fois arrivées ou confirmées.';
  note.font = f({ size: 10, italic: true, color: { argb: K.ink2 } }); rs.mergeCells(r0, 1, r0, RH.length); note.alignment = { wrapText: true, vertical: 'top' }; rs.getRow(r0).height = 30;

  // ---------- Toutes les opérations de l'année (pour trier et filtrer) ----------
  const os = wb.addWorksheet(`Opérations ${y}`, { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] });
  const OH = ['Date', 'Jour', 'Mois', 'Heure', 'Motif', ON ? 'Compte' : 'Moyen', 'Type', 'Montant', 'Remarque'];
  title(os, `Toutes les opérations ${y}`, `${stamp} · filtre ou trie avec les flèches des titres`, OH.length);
  header(os, 4, OH, ['left', 'left', 'left', 'center', 'left', 'left', 'left', 'right', 'left']);
  [12, 11, 11, 8, 34, 30, 11, 15, 30].forEach((w, i) => { os.getColumn(i + 1).width = w; });
  let orow = 5, oband = false, lastDay = '';
  for (let m = 1; m <= 12; m++) {
    const k = mkey(y, m); if (k < debut) continue;
    for (const o of monthOps(k)) { const dk = k + o.j; if (dk !== lastDay) { oband = !oband; lastDay = dk; } opRow(os, orow++, k, o, oband, true); }
  }
  if (orow === 5) { const c = os.getCell(5, 1); c.value = 'Aucune opération cette année.'; c.font = f({ italic: true, color: { argb: K.ink2 } }); }
  else os.autoFilter = { from: { row: 4, column: 1 }, to: { row: orow - 1, column: OH.length } };

  // ---------- Un onglet par mois ----------
  for (let m = 1; m <= 12; m++) {
    const k = mkey(y, m);
    if (k < debut) continue;
    const list = monthOps(k);
    const ws = wb.addWorksheet(MOIS[m - 1], { views: [{ showGridLines: false }] });
    title(ws, `${MOIS[m - 1]} ${y}`, stamp, OPS_HEAD.length);
    opsWidths(ws);
    // résumé du mois : Espèces | Compte | Total
    const t = totalsOf(list), cu = cumulBefore(k), fin = { esp: cu.esp + t.esp.diff + t.add.esp, cb: cu.cb + t.cb.diff + t.add.cb };
    const pv = list.filter(o => o.pr || o.fut), tx = totalsOf(pv, true), fc = forecast(k);
    const S0 = 4;
    const sh = [['', 'Espèces', 'Compte', 'Total']];
    const rows = [
      ['Dépenses', -t.esp.dep, -t.cb.dep, -t.all.dep],
      ['Gains', t.esp.gain, t.cb.gain, t.all.gain],
      ['Différence du mois', t.esp.diff, t.cb.diff, t.all.diff],
      ...(t.ret ? [['Retraits (compte → espèces)', t.ret, -t.ret, 0, 'move']] : []),
      ...(t.depot ? [['Dépôts (espèces → compte)', -t.depot, t.depot, 0, 'move']] : []),
      [k === debut ? 'Solde de départ' : 'Report des mois précédents', cu.esp, cu.cb, cu.esp + cu.cb, 'plain'],
      ...(list.adds || []).map(a => [`${a.n} ajouté le ${a.j} (son solde ce jour-là)`, a.e ? a.v : 0, a.e ? 0 : a.v, a.v, 'plain']),
      ['Solde fin de mois', fin.esp, fin.cb, fin.esp + fin.cb, 'fin'],
      ...(pv.length ? [[`À venir et prévus, pas encore comptés (${pv.length})`, tx.esp.diff, tx.cb.diff, tx.all.diff, 'fut']] : []),
      ...(fc.show ? [[fc.nPv && !FC.pv ? 'Solde prévisionnel (sans les prévus)' : 'Solde prévisionnel', fc.esp, fc.cb, fc.all, 'plain']] : []),
      ...(t.vir ? [[`Virements entre comptes (${list.filter(o => o.p === 'vir' && !o.pr && !o.fut).length}), total inchangé`, null, null, t.vir, 'move']] : [])
    ];
    // le résumé occupe Motif (libellé) puis Compte / Type / Montant
    const LC = 1, cols = [5, 6, 7];
    for (let r = S0; r <= S0 + rows.length; r++) ws.mergeCells(r, 1, r, 4);
    sh[0].forEach((v, i) => { const c = ws.getCell(S0, i === 0 ? LC : cols[i - 1]); c.value = v || 'Résumé du mois'; c.font = f({ bold: true, size: 10, color: { argb: K.ink2 } }); c.fill = fill(K.head); c.alignment = { horizontal: i ? 'right' : 'left', vertical: 'middle' }; c.border = { bottom: hair }; });
    rows.forEach((row, i) => {
      const r = S0 + 1 + i, kind = row[4];
      const l = ws.getCell(r, LC); l.value = row[0]; l.font = f({ bold: kind === 'fin', italic: kind === 'fut', color: { argb: kind === 'fut' ? K.fut : K.ink } }); l.border = { bottom: hair };
      row.slice(1, 4).forEach((v, j) => {
        const c = ws.getCell(r, cols[j]); c.border = { bottom: hair };
        if (v === null) return;
        money(c, v, { color: kind === 'move' ? K.move : kind === 'fut' ? K.fut : undefined, plain: (kind === 'plain' || kind === 'fin') && v >= 0, bold: kind === 'fin', italic: kind === 'fut' });
      });
      if (kind === 'fin') [LC, ...cols].forEach(c => { ws.getCell(r, c).fill = fill(K.total); });
    });
    // les opérations du mois
    const H = S0 + rows.length + 3;
    const lab = ws.getCell(H - 1, 1); lab.value = `Opérations (${list.length})`; lab.font = f({ bold: true, size: 13 });
    header(ws, H, OPS_HEAD, OPS_AL);
    let r = H + 1, band = false, ld = 0;
    for (const o of list) { if (o.j !== ld) { band = !band; ld = o.j; } opRow(ws, r++, k, o, band, false); }
    if (!list.length) { const c = ws.getCell(r, 1); c.value = 'Aucune opération ce mois-ci.'; c.font = f({ italic: true, color: { argb: K.ink2 } }); }
    else ws.autoFilter = { from: { row: H, column: 1 }, to: { row: r - 1, column: OPS_HEAD.length } };
    ws.views = [{ state: 'frozen', ySplit: H, showGridLines: false }];
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2 } };
  }
  rs.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 }; os.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `Mon budget ${y}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`Fichier « Mon budget ${y}.xlsx » téléchargé.`);
}
// Réglages : choisir l'année à la roulette, puis exporter
function exportSheet() {
  const y0 = Number((lastK() || todayK()).slice(0, 4));
  pickOpen('Exporter en Excel', (b, W, close, okBtn) => {
    okBtn.textContent = 'Exporter';
    const w = W(Wheel({ items: RW_YEARS(y0), value: y0, label: 'Année' }));
    const p = document.createElement('p'); p.className = 'dhint'; p.textContent = 'Un récap de l\'année, la liste de toutes les opérations et un onglet par mois.';
    b.append(wheelRow([w]), p);
    return () => { const yy = w.get(); setTimeout(() => exportBtn(yy)(), 0); };
  });
}
function exportBtn(y) {
  return async () => { try { await exportExcel(y); } catch (e) { console.error(e); toast("L'export n'a pas marché : " + e.message); } };
}

// texte sans accents ni majuscules (recherche)
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/* =========================================================
   Recherche : une seule barre (motif, montant ou date) + où chercher
   ========================================================= */
const MOIS_N = MOIS.map(n => norm(n));
const MOIS_ABR = { janv: 1, fev: 2, fevr: 2, avr: 4, juil: 7, sept: 9, oct: 10, nov: 11, dec: 12 };
function parseQuery(q) {
  const c = { text: [], amount: null, dec: false, day: null, month: null, year: null };
  let s = ' ' + norm(q).replace(/€/g, ' ').replace(/\s+/g, ' ') + ' ';
  // 15/07, 15-07-2026, 15.07.26
  s = s.replace(/\s(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?=\s)/, (all, d, m, y) => {
    if (+m < 1 || +m > 12 || +d < 1 || +d > 31) return all;
    c.day = +d; c.month = +m; if (y) c.year = y.length === 2 ? 2000 + +y : +y; return ' ';
  });
  // « 15 juillet 2026 », « juillet », « 1er mai »
  s = s.replace(/\s(?:(\d{1,2})(?:er)?\s)?([a-z]+)\.?(?:\s(\d{4}))?(?=\s)/g, (all, d, w, y) => {
    if (c.month) return all;
    let mi = MOIS_N.indexOf(w) + 1; if (!mi) mi = MOIS_ABR[w] || 0;
    if (!mi) return all;
    c.month = mi; if (d && +d >= 1 && +d <= 31) c.day = +d; if (y) c.year = +y; return ' ';
  });
  for (const tok of s.trim().split(' ').filter(Boolean)) {
    if (c.amount == null && /^[+-]?(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(tok)) {
      c.dec = /[.,]/.test(tok); c.amount = Math.round(Math.abs(parseFloat(tok.replace(',', '.'))) * 100);
      c.numTok = tok.replace(/^[+-]/, '');
    } else c.text.push(tok.replace(/^[+-]/, ''));
  }
  return c;
}
function searchMonths(scope, k, y) {
  if (scope === 'cur') return [todayK()];
  if (scope === 'month') return [k];
  if (scope === 'year') return Array.from({ length: 12 }, (_, i) => mkey(y, i + 1));
  // tout : du premier mois connu jusqu'à un an après aujourd'hui (pour les récurrents)
  const keys = Object.keys(S.months).filter(x => /^\d{4}-\d{2}$/.test(x)).sort();
  let from = [keys[0], S.profile.debut, todayK()].filter(Boolean).sort()[0];
  const [ty, tm] = kParts(todayK());
  let to = [keys[keys.length - 1], mkey(ty + 1, tm)].filter(Boolean).sort().pop();
  const out = []; for (let x = from; x <= to && out.length < 600; x = nextK(x)) out.push(x);
  return out;
}
function runSearch(q, scope, k, y, keep) {
  const c = parseQuery(q);
  if (!c.text.length && c.amount == null && !c.month && !keep) return null;
  const res = [];
  for (const mk of searchMonths(scope, k, y)) {
    const [yy, mm] = kParts(mk);
    if (c.year && c.year !== yy) continue;
    if (c.month && c.month !== mm) continue;
    for (const o of monthOps(mk)) {
      if (c.day && o.j !== c.day) continue;
      // un nombre cherche le montant… ou ce nombre écrit dans le motif (« Loyer 2 », « Op 12 »)
      if (c.amount != null) { const a = Math.abs(o.v); const okA = c.dec ? a === c.amount : Math.floor(a / 100) === c.amount / 100; if (!okA && !norm(o.m).includes(c.numTok)) continue; }
      if (c.text.length) { const t = norm(o.m); if (!c.text.every(w => t.includes(w))) continue; }
      if (keep && !keep(o)) continue;
      res.push({ ...o, k: mk, date: new Date(yy, mm - 1, o.j) });
    }
  }
  res.sort((a, b) => b.date - a.date || (b.c || 0) - (a.c || 0));
  return res;
}



/* =========================================================
   Thème : clair, sombre, ou comme l'appareil
   ========================================================= */

/* =========================================================
   Réglages
   ========================================================= */
function drawUpcoming(el, mode = 'all') {
  if (!el) return;
  const before = new Map($$('.upc-item', el).map(r => [r.dataset.id, r.getBoundingClientRect().top]));
  drawUpcoming0(el, mode);
  if (!before.size) return;
  const z = parseFloat(getComputedStyle(el.closest('main') || el).zoom) || 1;
  $$('.upc-item', el).forEach(r => {
    const y0 = before.get(r.dataset.id), y1 = r.getBoundingClientRect().top;
    if (y0 == null) r.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    else if (Math.abs(y0 - y1) > 1) r.animate([{ transform: `translateY(${(y0 - y1) / z}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
}
function drawUpcoming0(el, mode) {
  const { pinned, soon, todo } = upcomingItems();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayLbl = dt => {
    const n = Math.round((dt - today) / 86400000);
    const base = n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `${JOURS[dt.getDay()].slice(0, 3)}. ${dt.getDate()} ${MOIS_C[dt.getMonth()]}`;
    return n > 1 ? `${base} · dans ${n} j` : base;
  };
  const row = it => `<div class="row upc-item ${it.star ? 'is-star' : ''} ${it.pr ? 'is-pv' : ''}" data-id="${esc(it.id)}:${it.k}">
      <button type="button" class="upc-star" data-star="${esc(it.id)}" data-k="${it.k}" aria-label="${it.star ? 'Retirer des épinglés' : 'Épingler'}">${it.star ? ICON.starF : ICON.star}</button>
      <span class="in"><button type="button" class="upc-main tx" data-open="${esc(it.id)}" data-k="${it.k}">
        <b>${esc(it.m || 'Sans motif')}</b>
        <span>${it.todo ? "Prévu aujourd'hui · touche pour confirmer" : `${esc(dayLbl(it.date))}${it.pr ? ' · prévu' : ''}${it.kind === 'rec' ? ' · récurrent' : ''}`}</span></button>
      <span class="val ${it.pr ? 'pv' : MOVE(it.p) ? 'ret' : cls(it.v)}">${esc(MOVE(it.p) ? money(it.v) : signed(it.v))}</span></span></div>`;
  const MAX = 3;
  const head = (title, n, which) => `<div class="sect"><h3>${title}</h3>${n > MAX ? `<button type="button" class="upc-more" data-all="${which}">Voir tout (${n})</button>` : ''}</div>`;
  if (mode === 'pins') {   // accueil : les épinglés, 3 au plus
    el.hidden = !pinned.length;
    el.innerHTML = pinned.length ? `${head('Épinglés', pinned.length, 'pins')}<div class="list">${pinned.slice(0, MAX).map(row).join('')}</div>` : '';
    return;
  }
  if (mode === 'soon') {   // page 2 : les épinglés d'abord (2 au plus), puis prévus à confirmer + 30 prochains jours, 3 lignes
    const pins2 = pinned.slice(0, 2), items = [...pins2, ...todo, ...soon], total = pinned.length + todo.length + soon.length;
    el.innerHTML = head('À venir', total, 'soon') +
      `<div class="list">${items.length ? items.slice(0, MAX).map(row).join('') : '<div class="empty upe"><p>Rien de prévu pour l\'instant. Ton loyer, tes abonnements et tes paiements à venir s\'afficheront ici.</p><button type="button" class="tlink" data-gorec>Ajouter un récurrent</button></div>'}</div>`;
    return;
  }
  if (mode === 'left') {
    el.innerHTML = !pinned.length && !todo.length && !soon.length ? '<div class="empty upe"><p>Rien de prévu pour l\'instant. Ton loyer, tes abonnements et tes paiements à venir s\'afficheront ici.</p><button type="button" class="tlink" data-gorec>Ajouter un récurrent</button></div>' :
      (pinned.length ? `<div class="secth">Épinglés</div><div class="list">${pinned.map(row).join('')}</div>` : '') +
      (todo.length ? `<div class="secth">Prévus à confirmer</div><div class="list">${todo.map(row).join('')}</div>` : '') + byMonth(soon);
    return;
  }
  if (mode === 'soon-old') {
    const items = [...todo, ...soon];
    el.innerHTML = head('À venir', items.length, 'soon') +
      `<div class="list">${items.length ? items.slice(0, MAX).map(row).join('') : '<div class="empty upe"><p>Rien de prévu pour l\'instant. Ton loyer, tes abonnements et tes paiements à venir s\'afficheront ici.</p><button type="button" class="tlink" data-gorec>Ajouter un récurrent</button></div>'}</div>`;
    return;
  }
  el.innerHTML = (pinned.length ? `<div class="secth">Épinglés</div><div class="list">${pinned.map(row).join('')}</div>` : '') +
    (mode !== 'pins-all' && todo.length ? `<div class="secth">Prévus à confirmer</div><div class="list">${todo.map(row).join('')}</div>` : '') +
    (mode !== 'pins-all' ? byMonth(soon) : '');
  function byMonth(list) {   // un sous-titre par mois : le reste de ce mois-ci, puis le mois prochain
    const t = new Date(), groups = [[t.getFullYear(), t.getMonth()], [t.getFullYear() + (t.getMonth() === 11 ? 1 : 0), (t.getMonth() + 1) % 12]];
    return groups.map(([gy, gm]) => {
      const its = list.filter(it => it.date.getFullYear() === gy && it.date.getMonth() === gm);
      return `<div class="secth">${esc(MOIS[gm])}${gy !== t.getFullYear() ? ` ${gy}` : ''}</div><div class="list">${its.length ? its.map(row).join('') : '<div class="empty">Rien de prévu.</div>'}</div>`;
    }).join('');
  }
}

/* =========================================================
   Page Récurrents
   ========================================================= */
const AV_COLORS = ['#FF9500', '#5856D6', '#34C759', '#FF2D55', '#007AFF', '#AF52DE', '#30B0C7', '#A2845E'];
function viewRecurrents(app) {
  app.innerHTML = `<div data-view="rec" class="scr">
    <header class="top big"><div class="tt"><h1 class="large">Récurrents</h1></div><div class="acts"><span class="syncslot"></span><button type="button" class="icb blue" id="recNew" aria-label="Ajouter un récurrent">${ICON.plus}</button></div></header>
    ${banner()}
    <div id="recBody"></div></div>`;
  $('#recNew').addEventListener('click', recAddSheet);
  function draw() {
    const all = Object.entries(S.profile.recurrents || {});
    const t = todayK();
    const on = all.filter(([, r]) => !r.fin || r.fin >= t).sort((a, b) => a[1].j - b[1].j);
    const off = all.filter(([, r]) => r.fin && r.fin < t);
    const today = new Date(), dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const passed = on.filter(([id, r]) => recActive(r, t) && !((S.months[t] || {}).skip || {})[id] && Math.min(r.j, dim) <= today.getDate());   // « retiré ce mois-ci » ne compte pas
    const dep = passed.filter(([, r]) => r.v < 0).reduce((x, [, r]) => x - r.v, 0);
    const gain = passed.filter(([, r]) => r.v > 0).reduce((x, [, r]) => x + r.v, 0);
    const totDep = on.filter(([, r]) => r.v < 0).reduce((x, [, r]) => x - r.v, 0);   // simple somme des montants de la liste
    const totGain = on.filter(([, r]) => r.v > 0).reduce((x, [, r]) => x + r.v, 0);
    const line = ([id, r], ended) => {
      const col = accOn() ? accColor(accOf(r)) : AV_COLORS[[...(r.m || '?')].reduce((x, c) => x + c.charCodeAt(0), 0) % AV_COLORS.length];
      return `<button type="button" class="row" data-act="${ended ? 'resume' : 'edit'}" data-id="${esc(id)}"><span class="av" style="background:${col}">${esc((r.m || '?').trim().charAt(0).toUpperCase())}</span>
        <span class="in"><span class="tx"><b>${esc(r.m)}${r.s ? ` <span class="st">${ICON.starF}</span>` : ''}</b><span class="rs1">Le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())}</span>${(() => { const l2 = [accOn() ? esc(accName(accOf(r))) : '', ended || r.fin ? `${esc(kShort(r.debut))} → ${esc(kShort(r.fin))}` : ''].filter(Boolean).join(' · '); return l2 ? `<span class="rs2">${l2}</span>` : ''; })()}</span>
        <span class="val ${cls(r.v)}">${esc(signed(r.v))}</span>${ended ? '<span class="lnk">Reprendre</span>' : `<span class="chev">${ICON.chevR}</span>`}</span></button>`;
    };
    const deps = on.filter(([, r]) => r.v < 0), gains = on.filter(([, r]) => r.v > 0);
    $('#recBody').innerHTML = !all.length
      ? `<div class="card emptycard"><p><b>Aucun récurrent pour le moment.</b></p><p class="cap">Loyer, abonnements, salaire : note-les ici une seule fois et choisis la fréquence. Ils s'ajoutent tout seuls à tes mois.</p><button type="button" class="btn primary" id="recNew2">Ajouter un récurrent</button></div>`
      : `<i class="rsent"></i><div class="rbub"><div class="card rtin">
          <div class="rtot"><div class="rth">Total des récurrents</div>
          <div><span class="cap">Dépenses</span><b class="neg">${esc(money(totDep))}</b></div><div><span class="cap">Revenus</span><b class="pos">${esc(money(totGain))}</b></div>
          <div class="rpass"><span class="cap">Déjà passés ce mois-ci</span><i class="neg">${esc(money(dep))}</i></div><div class="rpass"><span class="cap">&nbsp;</span><i class="pos">${esc(money(gain))}</i></div></div>
          <div class="rmini" aria-hidden="true"><div><b class="neg">${esc(money(totDep))}</b><i class="neg">passé ${esc(money(dep))}</i></div><div><b class="pos">${esc(money(totGain))}</b><i class="pos">passé ${esc(money(gain))}</i></div></div>
        </div></div>
        <div class="rscroll">
        ${deps.length ? `<div class="secth">Dépenses</div><div class="list">${deps.map(x => line(x, false)).join('')}</div>` : ''}
        ${gains.length ? `<div class="secth">Revenus</div><div class="list">${gains.map(x => line(x, false)).join('')}</div>` : ''}
        ${off.length ? `<div class="secth">Terminés</div><div class="list">${off.map(x => line(x, true)).join('')}</div><p class="hint">Ils restent visibles dans les mois où ils comptaient.</p>` : ''}
        </div>`;
    $('#recNew2')?.addEventListener('click', recAddSheet);
    recBubble();
  }
  $('#recBody').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const r = S.profile.recurrents?.[b.dataset.id]; if (!r) return;
    if (b.dataset.act === 'edit') recManageSheet(b.dataset.id, r);
    if (b.dataset.act === 'resume') {
      store.mergeProfile({ recurrents: { [b.dataset.id]: { fin: null } } });
      toast('Repris : il compte de nouveau.');
    }
  });
  draw();
  return draw;
}
// Récurrents : en descendant, l'encadré des totaux rétrécit en bulle figée en haut (suit le doigt, comme un grand titre iOS)
const SCROLL_TL = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline: scroll()');
function recBubble() {
  const b = $('.rbub'); if (!b) return;
  const full = $('.rtot', b), mini = $('.rmini', b);
  const measure = () => {
    if (!b.isConnected) return;
    const H = full.offsetHeight, h = mini.offsetHeight;
    const put = (k, v) => { if (b.style.getPropertyValue(k) !== v) b.style.setProperty(k, v); };
    put('--H', H + 'px'); put('--h', h + 'px');
    const T = Math.round(parseFloat(getComputedStyle(b).top) + H - h) || 22;   // place de la bulle sous le haut de l'écran
    const y0 = $('.rsent').getBoundingClientRect().top + window.scrollY;   // place réelle de l'encadré (repère juste au-dessus), sans décoller la bulle
    put('--ra', Math.max(0, y0 - T) + 'px'); put('--rb', Math.max(1, y0 - T + H - h) + 'px');
    b.__r = [Math.max(0, y0 - T), Math.max(1, y0 - T + H - h)];
    scrub();
  };
  const anims = () => [b, $('.rtin', b), full, mini];
  const scrub = () => {   // sans « animation-timeline » : on fait avancer les mêmes animations à la main
    if (SCROLL_TL || !b.__r) return;
    const [a, z] = b.__r, pr = Math.min(1, Math.max(0, (window.scrollY - a) / (z - a)));
    for (const el of anims()) el.style.animationDelay = `${-pr}s`;
  };
  if (!SCROLL_TL) b.classList.add('js');
  measure(); requestAnimationFrame(measure);
  const live = () => { clearTimeout(recBubble.t); if (b.isConnected) b.classList.add('live'); };
  clearTimeout(recBubble.t); recBubble.live = live;
  if (recBubble.seen === b.closest('[data-view]') || window.scrollY > 0) live(); else recBubble.t = setTimeout(live, 700);
  recBubble.seen = b.closest('[data-view]');
  if (!recBubble.on) {
    for (const ev of ['touchstart', 'wheel', 'scroll', 'keydown']) window.addEventListener(ev, () => { const x = $('.rbub:not(.live)'); if (x && (ev !== 'scroll' || window.scrollY > 0)) recBubble.live(); }, { passive: true });
    recBubble.on = true;
    let raf = 0;
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; recBubble.scrub && recBubble.scrub(); }); }, { passive: true });
    window.addEventListener('resize', () => recBubble.measure && recBubble.measure());
  }
  recBubble.scrub = scrub; recBubble.measure = measure;
}
function recAddSheet() {
  openSheet(`<div class="sbar"><button type="button" class="l" data-close>Annuler</button><h2>Nouveau récurrent</h2><button type="button" class="rt" id="rAdd">Ajouter</button></div>
    <p class="sub">Abonnement, loyer, salaire… Il s'ajoute tout seul aux mois concernés, à partir du mois choisi.</p>
    <div class="form" id="recForm">
      <label>Motif<input id="rM" type="text" placeholder="Ex : Netflix"></label>
      <div class="row"><label>Montant<input id="rV" type="text" inputmode="decimal" placeholder="0,00"></label>
        <label>Le … de chaque mois<input id="rJ" type="text" readonly inputmode="none" class="din" value="1" aria-label="Jour du mois"></label></div>
      ${segHtml('rs', [[-1, 'Dépense'], [1, 'Gain']], -1, 'sens')}
      ${payHtml('rp', accOn() ? null : 'cb')}
      ${freqHtml('rF', 1)}
      <label>À partir de</label>${mpHtml('rD', todayK() < (S.profile.debut || '2027-01') ? S.profile.debut : todayK())}
      <label class="star"><input type="checkbox" id="rS"> Épingler dans « À venir » sur l'accueil</label>
      <div class="err" id="rErr"></div>
    </div>`, p => {
    const rs = bindSeg(p, 'rs'), rp = bindSeg(p, 'rp');
    setTimeout(() => $('#rM', p).focus({ preventScroll: true }), 60);
    $('#rAdd', p).addEventListener('click', () => {
      const a = parseAmount($('#rV', p).value);
      const j = Math.min(31, Math.max(1, parseInt($('#rJ', p).value, 10) || 1));
      if (!$('#rM', p).value.trim()) return void ($('#rErr', p).textContent = 'Indique un motif.');
      if (a == null || a === 0) return void ($('#rErr', p).textContent = 'Indique un montant, ex : 13,49');
      const id = newId();
      store.mergeProfile({ recurrents: { [id]: { m: $('#rM', p).value.trim(), v: Math.abs(a) * Number(rs.get()), ...payGet(rp), j, debut: $('#rD', p).value, fin: null, f: freqGet($('#rF', p)), s: $('#rS', p).checked } } });
      closeSheet(); toast('Récurrent ajouté.');
    });
  });
}

/* =========================================================
   Recherche : une seule barre (motif, montant ou date) + où chercher
   ========================================================= */
function viewSearch(app) {
  const st = { scope: sessionStorage.getItem('budget-sscope') || 'cur', k: todayK(), y: Number(todayK().slice(0, 4)) };
  app.innerHTML = `<div data-view="search" class="scr">${topBar('Rechercher', { close: true })}
    <div class="search">
      <div class="srow"><div class="sfield">${ICON.search}<input id="sq" type="search" placeholder="Motif, montant ou date" enterkeyhint="search" autocomplete="off" aria-label="Rechercher"><button type="button" class="clear" id="sqx" hidden aria-label="Effacer">${ICON.x}</button></div>
        <button type="button" class="fbtn" id="fBtn" aria-label="Filtrer" aria-haspopup="menu">${ICON.filter}<i id="fN"></i></button></div>
      ${segHtml('scope', [['cur', 'Ce mois'], ['month', 'Un mois'], ['year', 'Une année'], ['all', 'Tout']], st.scope, 'scope')}
      <div id="sMonth" class="sopt" hidden>${mpHtml('sK', st.k)}</div>
      <div id="sYear" class="sopt" hidden><button type="button" class="mp-btn" id="yBtn" aria-label="Choisir l'année"><span id="yLbl">${st.y}</span><i>▾</i></button></div>
      <p class="hint">Ex : « airbnb », « 45 » ou « 45,50 », « 15/07 » ou « 15 juillet ». Tu peux combiner : « courses juillet ».</p>
      <div id="sRes" class="sres"></div>
    </div></div>`;
  const q = $('#sq'), out = $('#sRes');
  // filtre façon Photos : comptes (plusieurs possibles) et type ; marche aussi sans rien taper
  let flt = { acc: [], type: [] };
  try { flt = Object.assign(flt, JSON.parse(sessionStorage.getItem('budget-sflt') || '{}')); } catch (e) { /* rien */ }
  const ON = accOn();
  const accChoices = () => ON ? accList().map(a => [a.id, a.n, accDot(a.id)]) : [['cb', 'Carte', ''], ['esp', 'Espèces', '']];
  const TYPES = [['dep', 'Dépenses'], ['gain', 'Gains'], ['vir', 'Virements'], ['pr', 'Prévus']];
  const valid = () => { const ids = accChoices().map(x => x[0]); flt.acc = flt.acc.filter(x => ids.includes(x)); };
  valid();
  const nF = () => flt.acc.length + flt.type.length;
  const keep = () => !nF() ? null : o => {
    if (flt.acc.length) {
      const sides = ON ? [accOf(o)].concat(MOVE(o.p) ? [accTo(o)] : []) : o.p === 'esp' ? ['esp'] : o.p === 'ret' || o.p === 'depot' ? ['cb', 'esp'] : ['cb'];
      if (!sides.some(x => flt.acc.includes(x))) return false;
    }
    if (flt.type.length) {
      const ty = MOVE(o.p) ? 'vir' : o.v < 0 ? 'dep' : 'gain';
      if (!flt.type.includes(ty) && !(o.pr && flt.type.includes('pr'))) return false;
    }
    return true;
  };
  const fsync = () => {
    sessionStorage.setItem('budget-sflt', JSON.stringify(flt));
    const n = nF(); $('#fBtn').classList.toggle('on', n > 0); $('#fN').textContent = n ? String(n) : '';
  };
  function closeMenu() { $('#fmenu')?.remove(); document.removeEventListener('pointerdown', outside, true); }
  function outside(e) { if (!e.target.closest('#fmenu') && !e.target.closest('#fBtn')) closeMenu(); }
  function openMenu(sub) {
    let m = $('#fmenu');
    if (!m) { m = document.createElement('div'); m.id = 'fmenu'; m.setAttribute('role', 'menu'); document.body.append(m); document.addEventListener('pointerdown', outside, true); }
    const r = $('#fBtn').getBoundingClientRect();
    m.style.top = `${Math.round(r.bottom + 8)}px`; m.style.right = `${Math.round(window.innerWidth - r.right)}px`;
    const li = (key, label, on, extra = '') => `<button type="button" class="fi" role="menuitemcheckbox" aria-checked="${on}" data-f="${key}"><span class="ck">${on ? ICON.check : ''}</span><span class="fl">${extra}${esc(label)}</span></button>`;
    if (sub) {
      m.innerHTML = `<button type="button" class="fi fback" data-f="back"><span class="ck">${ICON.chevR}</span><span class="fl"><b>Type</b></span></button><div class="fsep"></div>` +
        TYPES.map(([v, l]) => li('t:' + v, l, flt.type.includes(v))).join('');
    } else {
      const tl = flt.type.length ? TYPES.filter(t => flt.type.includes(t[0])).map(t => t[1]).join(', ') : 'Tous';
      m.innerHTML = `<div class="fh">Filtrer :</div>` + li('all', 'Toutes les opérations', !nF()) + `<div class="fsep"></div>` +
        accChoices().map(([id, n, dot]) => li('a:' + id, n, flt.acc.includes(id), dot)).join('') + `<div class="fsep"></div>` +
        `<button type="button" class="fi" data-f="type"><span class="ck"></span><span class="fl">Type<small>${esc(tl)}</small></span><span class="fgo">${ICON.chevR}</span></button>`;
    }
    m.classList.toggle('sub', !!sub);
    requestAnimationFrame(() => m.classList.add('in'));
  }
  $('#fBtn').addEventListener('click', () => { if ($('#fmenu')) closeMenu(); else { q.blur(); openMenu(false); } });
  if (viewSearch.fm) document.removeEventListener('click', viewSearch.fm);
  document.addEventListener('click', viewSearch.fm = function fm(e) {
    if (!$('[data-view="search"]', app)) { document.removeEventListener('click', fm); viewSearch.fm = null; closeMenu(); return; }
    const b = e.target.closest('#fmenu [data-f]'); if (!b) return;
    const f = b.dataset.f;
    if (f === 'type') return openMenu(true);
    if (f === 'back') return openMenu(false);
    if (f === 'all') { flt = { acc: [], type: [] }; fsync(); draw(); closeMenu(); return; }
    const [kind, v] = f.split(':'), arr = kind === 'a' ? flt.acc : flt.type;
    const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v);
    fsync(); draw(); openMenu(kind === 't');
  });
  window.addEventListener('hashchange', closeMenu, { once: true });
  fsync();
  bindSeg(app, 'scope', v => { st.scope = v; sessionStorage.setItem('budget-sscope', v); ui(); draw(); });
  const ui = () => { $('#sMonth').hidden = st.scope !== 'month'; $('#sYear').hidden = st.scope !== 'year'; $('#yLbl').textContent = st.y; };
  $('#sK').addEventListener('change', e => { st.k = e.target.value; draw(); });
  $('#yBtn').addEventListener('click', () => wheelSheet(mkey(st.y, 1), true, k => { st.y = Number(k.slice(0, 4)); ui(); draw(); }));
  let tm;
  q.value = S.navBack ? sessionStorage.getItem('budget-sq') || '' : ''; $('#sqx').hidden = !q.value;   // au retour, la recherche est encore là
  q.addEventListener('input', () => { sessionStorage.setItem('budget-sq', q.value); $('#sqx').hidden = !q.value; clearTimeout(tm); tm = setTimeout(draw, 120); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } });
  $('#sqx').addEventListener('click', () => { q.value = ''; sessionStorage.removeItem('budget-sq'); $('#sqx').hidden = true; draw(); q.focus(); });
  const where = () => (st.scope === 'cur' ? kLabel(todayK()).toLowerCase() : st.scope === 'month' ? kLabel(st.k).toLowerCase() : st.scope === 'year' ? String(st.y) : 'tout') + (nF() ? ` · filtre (${nF()})` : '');
  function draw() {
    const res = runSearch(q.value, st.scope, st.k, st.y, keep());
    if (res == null) { out.innerHTML = `<div class="empty">Tape un motif, un montant ou une date. Recherche dans : ${esc(where())}.</div>`; return; }
    if (!res.length) { out.innerHTML = `<div class="empty">Aucun résultat dans : ${esc(where())}.</div>`; return; }
    const t = totalsOf(res);
    const MAX = 300;
    out.innerHTML = `<div class="sres-h"><span><b>${res.length}</b> résultat${res.length > 1 ? 's' : ''} · ${esc(where())}</span>
        <span>Pertes <b class="neg">${esc(money(t.all.dep))}</b> · Gains <b class="pos">${esc(money(t.all.gain))}</b></span></div>
      <div class="list">${res.slice(0, MAX).map(o => `<button type="button" class="row" data-k="${o.k}" data-id="${esc(o.id)}" data-j="${o.j}">
        <span class="in"><span class="tx"><b class="wrap">${esc(o.m || 'Sans motif')}</b>
        <span>${esc(cap(JOURS_C[o.date.getDay()]))} ${o.date.getDate()} ${esc(MOIS_C[o.date.getMonth()])} ${o.date.getFullYear()} · ${o.pr ? 'prévu · ' : ''}${o.kind === 'rec' ? 'récurrent · ' : ''}${esc(opWhere(o))}</span></span>
        <span class="val ${o.pr ? 'pv' : MOVE(o.p) ? 'ret' : cls(o.v)}">${esc(MOVE(o.p) ? money(o.v) : signed(o.v))}</span></span></button>`).join('')}</div>
      ${res.length > MAX ? `<div class="empty">… et ${res.length - MAX} autres. Précise la recherche pour les voir.</div>` : ''}`;
  }
  out.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    sessionStorage.setItem('budget-focus', JSON.stringify({ id: b.dataset.id, j: Number(b.dataset.j) }));
    location.hash = `#/tableau/${b.dataset.k}`;
  });
  ui(); draw();
  if (FINE()) setTimeout(() => q.focus(), 50);
  return () => { valid(); fsync(); draw(); };
}

/* =========================================================
   Thème : clair, sombre, ou comme l'appareil ; couleur du haut de l'accueil
   ========================================================= */
const AMBS = [['lagon', 'Lagon', '#1E88A8'], ['corail', 'Corail', '#C4553A'], ['indigo', 'Indigo', '#4B4FC4'], ['prune', 'Prune', '#8A3F86'], ['foret', 'Forêt', '#2F7D4F'], ['graphite', 'Graphite', '#4A4A50']];
const ambOf = () => AMBS.find(a => a[0] === localStorage.getItem('budget-amb')) || AMBS[0];
const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const pref = localStorage.getItem('budget-theme') || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && darkMq && darkMq.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--amb', ambOf()[2]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#F2F2F7');
}
darkMq?.addEventListener?.('change', applyTheme);
applyTheme();

/* =========================================================
   Réglages (listes groupées, comme les réglages de l'iPhone)
   ========================================================= */
const ico = (bg, i) => `<span class="sqi" style="background:${bg}">${ICON[i]}</span>`;
function viewSettings(app, arg) {
  const shareUrl = location.href.split('#')[0];
  const who = S.mode === 'local' ? { n: window.BUDGET_DEMO ? "Version d'essai" : 'Mode essai', s: 'Sans compte · tout reste sur cet appareil', i: '?' }
    : { n: S.user?.displayName || S.user?.email || 'Mon compte', s: `${S.user?.providerData?.some(p => p.providerId === 'google.com') ? 'Connecté avec Google' : 'Connecté par e-mail'}${S.user?.displayName && S.user?.email ? ' · ' + S.user.email : ''}`, i: (S.user?.displayName || S.user?.email || '?').trim().charAt(0).toUpperCase() };
  const yNow = Number(todayK().slice(0, 4));
  app.innerHTML = `<div data-view="settings" class="scr settings">${topBar('Réglages', { close: true })}
    <div class="list prof"><div class="row"><span class="av big">${esc(who.i)}</span><span class="in"><span class="tx"><b>${esc(who.n)}</b><span>${esc(who.s)}</span></span><span class="syncslot"></span></span></div></div>
    ${window.BUDGET_DEMO ? `<div class="secth">Version d'essai</div><div class="list"><button type="button" class="row" id="demoReset">${ico('#8E8E93', 'repeat')}<span class="in"><span class="tx"><b>Remettre les exemples du début</b><span>Rien n'est envoyé : tout reste sur cet appareil.</span></span></span></button></div>` : ''}

    <div class="secth">Personnalisation</div>
    <div class="list">
      <div class="row">${ico('#5856D6', 'sun')}<span class="in"><span class="tx"><b>Apparence</b></span>${segHtml('theme', [['auto', 'Auto'], ['dark', 'Sombre'], ['light', 'Clair']], localStorage.getItem('budget-theme') || 'auto', 'mini theme')}</span></div>
      <div class="row col">${ico('var(--amb)', 'palette')}<span class="in"><span class="tx"><b>Couleur de l'accueil</b><span id="ambName">${esc(ambOf()[1])}</span></span></span></div>
      <div class="swatches" id="swatches">${AMBS.map(a => `<button type="button" class="sw ${a[0] === ambOf()[0] ? 'on' : ''}" data-amb="${a[0]}" style="background:${a[2]}" aria-label="${a[1]}"></button>`).join('')}</div>
    </div>

    <div class="secth">Mes comptes</div>
    ${tipInline('reglages')}<div class="list" id="accCard">
      <div id="accMgr"></div>
    </div>
    <p class="hint">Chaque opération est notée sur un compte. Glisse l'accueil vers la gauche pour voir le solde de chacun.</p>
    <div class="list">
      <div id="spDep">${spDepHtml()}</div>
      <a class="row" href="#/cumul">${ico('#FF2D55', 'repeat')}<span class="in"><span class="tx"><b>Récurrents</b><span>Solde prévisionnel</span></span><span class="chev">${ICON.chevR}</span></span></a>
    </div>

    <div class="secth">Fichiers</div>
    <div class="list">
      <button type="button" class="row" id="xlsGo">${ico('#30B0C7', 'down')}<span class="in"><span class="tx"><b>Exporter en Excel</b><span>Une année au choix : récap, opérations, un onglet par mois</span></span><span class="chev">${ICON.chevR}</span></span></button>
    </div>

    <div class="secth">L'appli</div>
    <div class="list">
      <a href="#/guide" class="row" id="guideAgain">${ico('#AF52DE', 'book')}<span class="in"><span class="tx"><b>Guide de l'appli</b><span>Tout ce que l'appli sait faire, avec des démonstrations</span></span><span class="chev">${ICON.chevR}</span></span></a>
      <button type="button" class="row" id="installBtn">${ico('#8E8E93', 'phone')}<span class="in"><span class="tx"><b>Installer sur le téléphone</b></span><span class="chev">${ICON.chevR}</span></span></button>
      <button type="button" class="row" id="shareBtn">${ico('#34C759', 'share')}<span class="in"><span class="tx"><b>Partager l'appli à un proche</b><span>Chacun a son propre tableau, séparé du tien</span></span><span class="chev">${ICON.chevR}</span></span></button>
    </div>

    ${S.mode === 'local' ? '' : `<div class="list mt"><button type="button" class="row danger" id="logout"><span class="in"><span class="tx"><b>Se déconnecter</b></span></span></button></div>
    <p class="hint">La déconnexion efface aussi la copie de tes données gardée sur cet appareil.</p>`}
    <div class="foot">Mon budget<span class="ver">${APP_VERSION}</span></div>
  </div>`;
  $('#logout')?.addEventListener('click', () => store.signOut());
  $('#xlsGo').addEventListener('click', exportSheet);
  $('#installBtn').addEventListener('click', installSheet);
  bindSeg(app, 'theme', v => { localStorage.setItem('budget-theme', v); applyTheme(); });
  $('#swatches').addEventListener('click', e => {
    const b = e.target.closest('[data-amb]'); if (!b) return;
    localStorage.setItem('budget-amb', b.dataset.amb); applyTheme();
    $$('#swatches .sw').forEach(x => x.classList.toggle('on', x === b));
    $('#ambName').textContent = ambOf()[1];
  });
  const bindDep = () => $('#depEdit')?.addEventListener('click', () => { location.hash = '#/depart'; });
  bindDep();
  $('#shareBtn').addEventListener('click', async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Mon budget', text: 'Une appli simple pour suivre ses dépenses', url: shareUrl });
      else { await navigator.clipboard.writeText(shareUrl); toast('Lien copié : ' + shareUrl); }
    } catch (e) { /* partage annulé */ }
  });
  $('#demoReset')?.addEventListener('click', () => { localStorage.removeItem(LOCAL_KEY); location.reload(); });
  function drawAcc() {
    $('#accMgr').innerHTML = accMgrHtml();
    $$('#accMgr [data-up]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const l = accList(), i = l.findIndex(a => a.id === b.dataset.up); if (i < 1) return;
      saveComptes({ [l[i].id]: { o: l[i - 1].o ?? i - 1 }, [l[i - 1].id]: { o: l[i].o ?? i } });
    }));
    $$('#accMgr [data-edit]').forEach(b => b.addEventListener('click', () => accSheet(b.dataset.edit, todayK(), { settings: true })));
    $('#accAdd')?.addEventListener('click', () => accEditSheet(null));
    $('#spDep').innerHTML = spDepHtml(); bindDep();
  }
  drawAcc();
  if (arg === 'comptes') {
    // la liste des comptes est entière à l'écran : rien ne bouge ; sinon la page s'ouvre juste assez bas, sans passer par le haut
    window.scrollTo(0, 0);
    const card = $('#accCard').getBoundingClientRect(), first = ($('.tipin', app) || $('#accCard').previousElementSibling).getBoundingClientRect();
    const top = parseFloat(getComputedStyle($('.top', app)).paddingTop) || 14, dock = isDesk() ? 0 : ($('#tabs')?.getBoundingClientRect().height || 0) + 40;
    const y = Math.min(card.bottom - (window.innerHeight - dock), first.top - top);
    if (y > 0) { window.scrollTo(0, y); S.keepScroll = true; }
  }
  return () => drawAcc();
}
function spDepHtml() {
  const st = startBal(), tot = st.esp + st.cb;
  return `<button type="button" class="row" id="depEdit">${ico('#FF9500', 'cal')}<span class="in"><span class="tx"><b>Point de départ</b><span>${esc(kLabel(S.profile.debut || '2027-01'))} · ${esc(money(tot))}</span></span><span class="chev">${ICON.chevR}</span></span></button>`;
}
// page « Point de départ » (ouverte depuis les Réglages) : le mois où l'on commence, et l'argent qu'on avait à ce moment-là.
// Pareil avec ou sans « Mes comptes ». Chaque changement est enregistré tout de suite : quitter la page ne perd rien.
function viewDepart(app) {
  const ON = accOn(), HAS = accList().length > 0;
  // avec des comptes (même Mes comptes désactivé) : ceux qui comptent au départ ; un compte ajouté plus tard a sa propre date
  const lines = () => HAS ? accList().filter(a => !addK(a)).map(a => ({ id: a.id, n: a.n, sub: a.e ? 'Espèces' : 'Banque', dot: accDot(a.id), v: a.v || 0 }))
    : [{ id: 'cb', n: 'Compte', sub: 'Carte, virements', dot: '', v: S.profile.soldeCpt || 0 }].concat([{ id: 'esp', n: 'Espèces', sub: 'Argent liquide', dot: '', v: S.profile.soldeEsp || 0 }]);
  const cents = v => esc((v / 100).toFixed(2).replace('.', ','));
  let leave = null, shown = '';
  const frame = () => JSON.stringify([S.online, S.profile.debut, lines().map(x => [x.id, x.n, x.sub, x.dot])]);
  // ce qui est écrit dans les cases est-il déjà ce qui est enregistré ?
  const upToDate = () => shown === frame() && lines().every(x => { const i = $(`.depart [data-dep="${x.id}"]`, app); return i && (i.value.trim() === '' ? 0 : parseAmount(i.value)) === x.v; });
  const draw = () => {
    const k = S.profile.debut || '2027-01'; shown = frame();
    app.innerHTML = `<div data-view="depart" class="scr settings depart">
      <header class="top big"><div class="tt"><a href="#/reglages" class="back">${ICON.chevR}<span>Réglages</span></a><h1 class="large">Point de départ</h1></div><div class="acts"><span class="syncslot"></span></div></header>
      ${banner()}
      <div class="secth">Tu commences quel mois ?</div>
      <div class="list"><div class="row">${ico('#FF9500', 'cal')}<span class="in"><span class="tx"><b>Début</b></span>${mpHtml('dK', k)}</span></div></div>
      <p class="hint">Les mois d'avant ne comptent pas dans tes totaux.</p>
      <div class="secth" id="dQ">Combien avais-tu au début de ${esc(kLabel(k).toLowerCase())} ?</div>
      <div class="list">${lines().map(x => `<div class="row"><span class="sqi ghost">${x.dot}</span><span class="in"><span class="tx"><b>${esc(x.n)}</b><span>${esc(x.sub)}</span></span><span class="pmw"><input inputmode="decimal" data-dep="${esc(x.id)}" value="${cents(x.v)}" aria-label="${esc(x.n)} au départ"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></span></div>`).join('')}
        <div class="row tot"><span class="sqi ghost"></span><span class="in"><span class="tx"><b>Total</b></span><b class="val" id="dTot"></b></span></div></div>
      <p class="hint" id="dErr">Le bouton ± met un montant en négatif. Tout est enregistré dès que tu changes un montant.</p>
    </div>`;
    const root = $('.depart', app);
    const read = () => { const out = {}; for (const i of $$('[data-dep]', root)) { const v = i.value.trim() === '' ? 0 : parseAmount(i.value); if (v == null) return { bad: i }; out[i.dataset.dep] = v; } return { out }; };
    const total = () => { const r = read(); $('#dTot', root).textContent = r.out ? money(Object.values(r.out).reduce((x, v) => x + v, 0)) : '…'; };
    let t = null;
    const save = (quiet) => {
      clearTimeout(t); const r = read();
      const er = $('#dErr', root);
      if (r.bad) { er.textContent = "Ce montant n'est pas lisible, ex : 1 250,50. Il n'est pas enregistré."; er.classList.add('bad'); return; }
      er.classList.remove('bad');
      const cur = Object.fromEntries(lines().map(x => [x.id, x.v]));
      if (Object.keys(r.out).every(id => r.out[id] === cur[id])) return;
      if (HAS) saveComptes(Object.fromEntries(Object.entries(r.out).map(([id, v]) => [id, { v }])));
      else store.mergeProfile('esp' in r.out ? { soldeCpt: r.out.cb, soldeEsp: r.out.esp } : { soldeCpt: r.out.cb });
      if (!quiet) toast('Enregistré.');
    };
    root.addEventListener('input', () => { total(); clearTimeout(t); t = setTimeout(() => save(true), 900); });
    root.addEventListener('change', e => { if (e.target.matches('[data-dep]')) save(); });
    root.addEventListener('click', e => { if (e.target.closest('.pm')) setTimeout(() => { total(); save(); }, 0); });
    $('#dK', root).addEventListener('change', e => { save(true); store.mergeProfile({ debut: e.target.value }); toast('Enregistré.'); });
    // en quittant la page (lien, onglet, retour) : on garde ce qui a été tapé
    if (leave) window.removeEventListener('hashchange', leave);
    leave = () => { window.removeEventListener('hashchange', leave); leave = null; clearTimeout(t); save(true); };
    window.addEventListener('hashchange', leave);
    // geste de retour : glisser depuis le bord gauche
    let x0 = null, y0 = 0;
    root.addEventListener('touchstart', e => { const x = e.touches[0].clientX; x0 = x < 28 ? x : null; y0 = e.touches[0].clientY; }, { passive: true });
    root.addEventListener('touchend', e => { if (x0 == null) return; const c = e.changedTouches[0]; if (c.clientX - x0 > 80 && Math.abs(c.clientY - y0) < 60) location.hash = '#/reglages'; x0 = null; }, { passive: true });
    total();
  };
  draw();
  return () => { if (!document.activeElement?.closest?.('.depart') && !upToDate()) draw(); };
}
// exemple : une phrase par ligne ; la police se réduit un peu pour tenir, et sur un écran trop étroit on ne coupe qu'après une virgule
function fitEx() {
  const p = $('#cumEx'); if (!p) return;
  const lines = $$('.exl', p);
  p.classList.remove('wrap');
  for (let fs = 13; fs >= 11; fs -= 0.5) {
    p.style.fontSize = fs + 'px';
    if (lines.every(l => l.scrollWidth <= p.clientWidth + 0.5)) return;
  }
  p.classList.add('wrap');
}
window.addEventListener('resize', () => requestAnimationFrame(fitEx));

// Réglages › Récurrents : une page de réglages (la liste des récurrents reste dans la barre du bas)
function viewCumul(app) {
  const draw = () => {
    const on = fcCumul();
    app.innerHTML = `<div data-view="cumul" class="scr settings cumul">
      <header class="top big"><div class="tt"><a href="#/reglages" class="back">${ICON.chevR}<span>Réglages</span></a><h1 class="large">Récurrents</h1></div><div class="acts"><span class="syncslot"></span></div></header>
      ${banner()}
      <div class="list mt"><div class="row"><span class="in"><span class="tx"><b>Cumuler d'un mois à l'autre</b><span class="wrap">Le solde prévisionnel de chaque mois tient compte des mois d'avant.</span></span><button type="button" class="toggle ${on ? 'on' : ''}" id="cumTog" role="switch" aria-checked="${on}" aria-label="Cumuler d'un mois à l'autre"></button></span></div></div>
      <p class="hint ex" id="cumEx">${['Exemple avec 1 000 € en janvier et 100 € de récurrents par mois :', 'Activé : janvier 1 000 €, février 900 €, mars 800 €, avril 700 €.', 'Désactivé : janvier 1 000 €, février 900 €, mars 900 €, avril 900 €.']
        .map(t => `<span class="exl">${esc(t.replace(/ /g, '\u00a0').replace(/,\u00a0/g, ', '))}</span>`).join('')}</p>
    </div>`;
    fitEx();
    $('#cumTog', app).addEventListener('click', e => {
      const b = e.currentTarget, nowOn = !b.classList.contains('on');
      b.classList.toggle('on', nowOn); b.setAttribute('aria-checked', String(nowOn));
      // hors de l'historique ↶ : c'est un réglage, pas une opération
      Promise.resolve(store.applyRaw('p', null, { comptes: { _opt: { nc: !nowOn } } }))
        .then(() => toast(nowOn ? 'Activé.' : 'Désactivé.'))
        .catch(() => { b.classList.toggle('on', !nowOn); b.setAttribute('aria-checked', String(!nowOn)); });
    });
  };
  draw();
  return () => { const b = $('#cumTog', app); if (b && b.classList.contains('on') !== fcCumul()) draw(); };
}

// page Notifications : les prévus dont la date est passée, à régler un par un
function viewNotifs(app) {
  let busy = 0;
  const dLabel = (k, j) => { const [y, m] = kParts(k); return `${cap(JOURS_C[wday(y, m, j)])} ${j} ${MOIS[m - 1].toLowerCase()}${y !== now().getFullYear() ? ' ' + y : ''}`; };
  const draw = () => {
    const items = overduePv();
    app.innerHTML = `<div data-view="notifications" class="scr notifs">${topBar('Notifications', { close: true })}
      ${items.length ? `<div class="secth">Prévus à régler</div><div class="nlist">${items.map(({ k, id, o }) => `<div class="card nitem" data-k="${esc(k)}" data-id="${esc(id)}">
          <div class="nhead"><span class="tx"><b class="wrap">${esc(o.m || 'Sans motif')}</b><span>${esc(dLabel(k, o.j))}${o.t ? ' · ' + esc(o.t) : ''} · ${esc(accOn() ? opWhere(o) : (MODES[o.p] || ''))}</span></span><span class="val ${MOVE(o.p) ? '' : cls(o.v)}">${esc(MOVE(o.p) ? money(o.v) : signed(o.v))}</span></div>
          <div class="nacts"><button type="button" data-na="ok">C'est passé</button><button type="button" data-na="date">Changer la date</button><button type="button" data-na="del" class="del">Supprimer</button></div>
        </div>`).join('')}</div>
        <p class="hint">Leur date est passée : dis s'ils ont eu lieu. Tant qu'ils ne sont pas réglés, ils ne comptent nulle part.</p>`
      : `<div class="nempty">${ICON.bell}<p>Aucune notification</p></div>`}
    </div>`;
  };
  // la ligne réglée se replie en douceur, puis on enregistre (la page se redessine sans elle)
  const fold = (el, then) => {
    busy++;
    const h = el.offsetHeight;
    el.style.height = h + 'px'; el.style.overflow = 'hidden';
    requestAnimationFrame(() => { el.classList.add('gone'); el.style.height = '0px'; });
    setTimeout(() => { busy--; then(); setTimeout(() => { if (!busy) draw(); }, 400); }, 340);
  };
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-na]'); if (!b) return;
    const el = b.closest('.nitem'), k = el.dataset.k, id = el.dataset.id;
    const op = S.months[k]?.ops?.[id]; if (!op) return;
    if (b.dataset.na === 'ok') fold(el, () => { setOp(k, id, { pr: DEL }); toast('Compté dans les totaux.', { label: 'Annuler', fn: () => setOp(k, id, { pr: true }) }); });
    else if (b.dataset.na === 'del') { const saved = { ...op }; fold(el, () => { delOp(k, id); toast('Supprimé.', { label: 'Annuler', fn: () => setOp(k, id, saved) }); }); }
    else {
      const [y, m] = kParts(k), iso = `${y}-${pad(m)}-${pad(op.j)}`;
      openSheet(`<h2>Changer la date</h2><p class="sub">${esc(op.m || 'Sans motif')} · ${esc(MOVE(op.p) ? money(op.v) : signed(op.v))}</p>
        <div class="form ndate"><div class="nquick"><button type="button" data-nd="0">Aujourd'hui</button><button type="button" data-nd="-1">Demain</button></div>
        <input type="text" readonly inputmode="none" class="dpin" id="nD" placeholder="Choisir" aria-label="Date" value="${iso}"></div>
        <div class="btnrow"><button class="btn" data-close>Annuler</button><button class="btn primary" id="nSave">Enregistrer</button></div>`, p => {
        $$('[data-nd]', p).forEach(x => x.addEventListener('click', () => { const d2 = now(); d2.setDate(d2.getDate() - Number(x.dataset.nd)); $('#nD', p).value = isoDate(d2); $('#nD', p).dispatchEvent(new Event('change', { bubbles: true })); }));
        $('#nSave', p).addEventListener('click', () => {
          const ds = $('#nD', p).value; if (!ds) return;
          closeSheet();
          if (ds === iso) return;
          const [ny, nm, nd] = ds.split('-').map(Number), nk = mkey(ny, nm);
          const save = () => {
            if (nk !== k) { delOp(k, id); setOp(nk, id, { ...op, j: nd }); } else setOp(k, id, { j: nd });
            toast('Date changée.', { label: 'Annuler', fn: () => { if (nk !== k) { delOp(nk, id); setOp(k, id, op); } else setOp(k, id, { j: op.j }); } });
          };
          if (ds >= isoDate(now())) fold(el, save); else save();
        });
      });
    }
  });
  draw();
  return () => { if (!busy) draw(); };
}

function accMgrHtml() {
  if (!accOn()) return '';
  const l = accList();
  return l.map((a, i) => `<div class="row acc-row" data-edit="${esc(a.id)}" role="button" tabindex="0"><span class="sqi ghost">${accDot(a.id)}</span><span class="in"><span class="tx"><b>${esc(a.n)}</b><span>${a.e ? 'Espèces' : 'Banque'} · départ ${esc(money(a.v))}</span></span>
      ${i ? `<button type="button" class="upb" data-up="${esc(a.id)}" aria-label="Monter ${esc(a.n)}">${ICON.arrowUp}</button>` : ''}<span class="chev">${ICON.chevR}</span></span></div>`).join('') +
    `<button type="button" class="row" id="accAdd"><span class="sqi ghost"></span><span class="in"><span class="tx"><b class="lnk">Ajouter un compte</b></span></span></button>`;
}

/* =========================================================
   Guide en 5 bulles (premier lancement, ou « Revoir le guide » dans Réglages)
   GUIDE_VERSION : à augmenter pour une mise à jour qui mérite le guide.
   GUIDE_EXISTING : true = le montrer aussi aux comptes déjà utilisés (sinon seulement aux nouveaux comptes).
   ========================================================= */
const GUIDE_VERSION = 1;
const GUIDE_EXISTING = true;
const GUIDE = [
  { hash: '#/', sel: '#barForm', text: 'Note ici chaque dépense ou gain : le montant, le motif, puis choisis le type, la date et le compte, et touche Ajouter.' },
  { hash: '#/', sel: '#dots', text: "Glisse vers la gauche pour voir tes repères du mois et tes comptes, vers la droite pour tes paiements à venir. Marque un paiement comme prévu : il reste en jaune et ne compte pas tant que tu ne l'as pas confirmé. Touche l'étoile pour épingler les plus importants." },
  { hash: '#/', sel: '#tabs [data-tab="recurrents"]', text: 'Loyer, abonnements, salaire : note-les ici une seule fois et choisis la fréquence. Ils s\'ajoutent tout seuls à tes mois.' },
  { hash: '#/reglages', sel: '#accCard', text: 'Tes comptes : compte courant, espèces, et ceux que tu ajoutes (livret, coffre…). Touche un compte pour voir son historique.' },
  { hash: () => `#/tableau/${todayK()}`, sel: '#mt', anchor: '.stick', text: 'Retrouve ici ton mois, jour par jour. Touche une case pour la modifier. Tes totaux restent affichés en bas.', text2: 'Glisse le nom du mois pour en changer, ou touche-le pour choisir.' }
];
// première utilisation (nouveaux inscrits seulement : _opt.ob posé à l'inscription) : combien il y a sur chaque compte aujourd'hui
// ob 1 = à montrer ; « Plus tard » → 2 = revient une seule fois, à la prochaine ouverture ; 0 = fini
const obKey = () => `budget-ob-later:${S.user?.uid || 'local'}`;
const obState = () => Number(S.profile.comptes?._opt?.ob || 0);
const obPending = () => S.ready && (obState() === 1 || obState() === 2) && !sessionStorage.getItem(obKey());
function maybeOnboard() {
  if (!obPending() || $('#onb') || !accList().length || !$('#app [data-view]') || document.body.dataset.view === 'login') return;
  $('#guide')?.remove();
  const ob = obState();
  const rowHtml = (id, a) => `<div class="row obrow" data-id="${esc(id)}" data-e="${a.e ? 1 : 0}" data-c="${a.c ?? 0}"><span class="sqi ghost"><i class="adot" style="background:${ACC_COLORS[(a.c ?? 0) % ACC_COLORS.length]}"></i></span><span class="in">
      <input class="obn" value="${esc(a.n || '')}" placeholder="${a.ph || 'Nom du compte'}" aria-label="Nom du compte" autocomplete="off">
      <span class="pmw"><input class="obv" inputmode="decimal" placeholder="0,00 €" aria-label="Montant sur ${esc(a.n || 'ce compte')}" autocomplete="off"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></span></div>`;
  const o = document.createElement('div'); o.id = 'onb'; o.className = 'onb';
  o.innerHTML = `<div class="onbin">
    <h1>Combien as-tu aujourd'hui ?</h1><p class="osub">Ta cagnotte partira de là.</p>
    <div class="list" id="obList">${accList().map(a => rowHtml(a.id, a)).join('')}
      <button type="button" class="row" id="obAdd"><span class="sqi ghost"></span><span class="in"><span class="tx"><b class="lnk">+ Ajouter un compte</b><span>Livret A, LDDS…</span></span></span></button></div>
    <p class="hint">Note ensuite seulement tes nouvelles dépenses, celles d'avant sont déjà comprises.</p>
    <p class="err" id="obErr"></p>
    <button type="button" class="btn primary" id="obGo">Commencer</button>
    <button type="button" class="tlink obl" id="obLater">Plus tard</button>
  </div>`;
  document.body.append(o);
  let added = 0;
  $('#obAdd', o).addEventListener('click', () => {
    const c = (freeColor() + added) % ACC_COLORS.length;
    $('#obAdd', o).insertAdjacentHTML('beforebegin', rowHtml('n' + added++, { n: '', e: false, c, ph: 'Livret A, LDDS…' }));
    const rows = $$('.obrow', o); rows[rows.length - 1].querySelector('.obn').focus();
  });
  const close = () => { o.classList.add('out'); setTimeout(() => { o.remove(); setTimeout(maybeGuide, 300); }, 260); };
  const step2 = () => {
    const R = [['Salaire', 1, 28], ['Loyer', -1, 5], ['Téléphone', -1, 10], ['Abonnements', -1, 10], ['Autre', -1, 1]];
    $('.onbin', o).innerHTML = `<h1>Qu'est-ce qui revient chaque mois ?</h1><p class="osub">Touche ce qui te concerne : ça s'ajoutera tout seul à tes mois. Tu pourras tout changer plus tard.</p>
      <div class="list" id="orList">${R.map(([n, s, j], i) => `<div class="orow" data-i="${i}" data-s="${s}"><button type="button" class="orh"><span class="tx"><b>${n}</b><span>${s > 0 ? 'Gain' : 'Dépense'}</span></span><span class="ock">${ICON.plus}</span></button>
        <div class="orf" hidden>${n === 'Autre' ? '<input class="orn" placeholder="Nom (assurance, sport…)" autocomplete="off" aria-label="Nom">' : ''}<div class="orr"><input class="orv" inputmode="decimal" placeholder="Montant" autocomplete="off" aria-label="Montant"><label class="orj">le<input class="din" type="text" readonly inputmode="none" value="${j}" aria-label="Jour du mois"></label></div></div></div>`).join('')}</div>
      <p class="err" id="orErr"></p>
      <button type="button" class="btn primary" id="orGo">Terminer</button>
      <button type="button" class="tlink obl" id="orSkip">Passer</button>`;
    o.scrollTop = 0;
    $$('.orh', o).forEach(b => b.addEventListener('click', () => {
      const r = b.closest('.orow'), on = !r.classList.contains('on'); r.classList.toggle('on', on); $('.orf', r).hidden = !on;
      if (on) setTimeout(() => ($('.orn', r) || $('.orv', r)).focus(), 60);
    }));
    $('#orSkip', o).addEventListener('click', close);
    $('#orGo', o).addEventListener('click', () => {
      const add = {}, tk = todayK(), td = now().getDate(); let bad = null;
      for (const r of $$('.orow.on', o)) {
        const raw = $('.orv', r).value.trim(); if (!raw) continue;
        const v = parseAmount(raw); if (v == null || !v) { bad = $('.orv', r); break; }
        const j = Math.min(31, Math.max(1, parseInt($('.din', r).value, 10) || 1));
        const n = ($('.orn', r)?.value.trim()) || R[r.dataset.i][0], a = accDefault(false);
        // déjà passé ce mois-ci : il est compris dans ce qu'on vient de noter, il commence le mois prochain
        add[newId()] = { m: n, v: Math.abs(v) * Number(r.dataset.s), p: 'cb', ...(a ? { a } : {}), j, debut: j <= td ? nextK(tk) : tk, fin: null, f: 1 };
      }
      if (bad) { $('#orErr', o).textContent = "Ce montant n'est pas lisible, ex : 650 ou 13,49."; bad.focus(); return; }
      if (Object.keys(add).length) { store.mergeProfile({ recurrents: add }); toast(Object.keys(add).length > 1 ? 'Récurrents ajoutés.' : 'Récurrent ajouté.'); }
      close();
    });
  };
  $('#obLater', o).addEventListener('click', () => {
    sessionStorage.setItem(obKey(), '1');
    store.applyRaw('p', null, { comptes: { _opt: { ob: ob === 1 ? 2 : 0 } } });
    close();
  });
  $('#obGo', o).addEventListener('click', () => {
    const cur = JSON.parse(JSON.stringify(S.profile.comptes || {})), patch = {};
    let i = accList().length, bad = null;
    for (const r of $$('.obrow', o)) {
      const raw = r.querySelector('.obv').value.trim(), v = raw === '' ? 0 : parseAmount(raw), n = r.querySelector('.obn').value.trim();
      if (v == null) { bad = r.querySelector('.obv'); break; }
      const id = r.dataset.id;
      if (cur[id]) { patch[id] = { v }; if (n) patch[id].n = n; }
      else if (n || v) { const nid = 'a' + newId(); patch[nid] = { n: n || 'Compte', e: false, v, o: i++, c: Number(r.dataset.c) || 0 }; }
    }
    if (bad) { $('#obErr', o).textContent = "Ce montant n'est pas lisible, ex : 1 250,50."; bad.focus(); return; }
    const next = deepMerge(cur, patch);
    let cpt = 0, espv = 0;
    for (const [id, a] of Object.entries(next)) { if (id[0] === '_') continue; if (a.e) espv += a.v || 0; else cpt += a.v || 0; }
    patch._opt = { ob: 0 };
    store.applyRaw('p', null, { comptes: patch, soldeCpt: cpt, soldeEsp: espv });
    step2();
  });
}
const guideKey = () => `budget-guide:${S.user?.uid || 'local'}`;
function maybeGuide() {
  if (obPending() || $('#onb') || $('#guide') || !S.ready || !$('#sheet').hidden || !$('#app [data-view]') || document.body.dataset.view === 'login') return;
  if (Number(localStorage.getItem(guideKey()) || 0) < GUIDE_VERSION) localStorage.setItem(guideKey(), String(GUIDE_VERSION));
  if (localStorage.getItem(tipKey()) === null) {
    const isNew = !hasOps();
    // nouveaux comptes : toutes les bulles ; comptes déjà utilisés : seulement si TIPS_FOR = 'tous' (sans « ta première dépense »)
    if (isNew || TIPS_FOR === 'tous') localStorage.setItem(tipKey(), JSON.stringify({ on: 1, done: isNew ? [] : ['home'] }));
  }
  maybeTip();
}
function startGuide(manual) {
  let i = 0;
  const g = document.createElement('div'); g.id = 'guide';
  g.innerHTML = `<div class="hole"></div><div class="bub" role="dialog" aria-live="polite"><div class="gn"></div><p class="gt"></p><p class="gt2"></p><div class="gb"><button type="button" class="skip">Passer</button><button type="button" class="next">Suivant</button></div></div>`;
  document.body.append(g);
  const end = () => { localStorage.setItem(guideKey(), String(GUIDE_VERSION)); g.remove(); window.removeEventListener('resize', place); if (location.hash !== '#/' && location.hash !== '') location.hash = '#/'; else { const pg = $('#pager'); if (pg) pg.scrollTo({ left: homeX() }); } };
  function place() {
    const st = GUIDE[i], el = $(st.sel), hole = $('.hole', g), bub = $('.bub', g);
    if (!el) { hole.style.cssText = 'opacity:0'; bub.style.cssText = 'left:16px;right:16px;top:30%'; return; }
    const r = el.getBoundingClientRect(), pad = 6;
    hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
    const bh = bub.offsetHeight, vh = window.innerHeight, w = Math.min(360, window.innerWidth - 32);
    const left = Math.max(16, Math.min(window.innerWidth - w - 16, r.left + r.width / 2 - w / 2));
    const an = (st.anchor && $(st.anchor) || el).getBoundingClientRect();
    if (isDesk() && r.right + w + 32 < window.innerWidth && r.left < 260) {   // cible dans le menu de gauche : bulle à sa droite
      bub.style.cssText = `left:${r.right + 18}px;top:${Math.max(16, Math.min(vh - bh - 16, r.top + r.height / 2 - bh / 2))}px;width:${w}px`;
      return;
    }
    let top = an.bottom + 12;
    if (top + bh > vh - 16) top = Math.max(16, r.top - bh - 14);
    if (top + bh > vh - 16 || (top < r.bottom && top + bh > r.top)) top = Math.max(16, Math.min(vh - bh - 16, r.top + 20));
    bub.style.cssText = `left:${left}px;top:${top}px;width:${w}px`;
  }
  function show() {
    const st = GUIDE[i], h = typeof st.hash === 'function' ? st.hash() : st.hash;
    $('.gn', g).textContent = `${i + 1} sur ${GUIDE.length}`;
    $('.gt', g).textContent = st.text;
    $('.gt2', g).textContent = st.text2 || ''; $('.gt2', g).hidden = !st.text2;
    $('.next', g).textContent = i === GUIDE.length - 1 ? "C'est parti" : 'Suivant';
    $('.skip', g).hidden = i === GUIDE.length - 1;
    g.classList.add('wait');
    const cur = location.hash || '#/';
    const go = () => setTimeout(() => { if (i === 0 || i === 1) { const pg = $('#pager'); if (pg) pg.scrollTo({ left: homeX() }); } window.scrollTo(0, 0); requestAnimationFrame(() => { place(); g.classList.remove('wait'); }); }, cur === h ? 60 : 380);
    if (cur !== h && !(h === '#/' && (cur === '#' || cur === ''))) location.hash = h;
    go();
  }
  $('.next', g).addEventListener('click', () => { if (i >= GUIDE.length - 1) return end(); i++; show(); });
  $('.skip', g).addEventListener('click', end);
  window.addEventListener('resize', place);
  show();
}


function accEditSheet(id) {
  const a = id ? S.profile.comptes[id] : { n: '', e: false, v: 0 };
  const used = id ? accUsed(id) : false;
  // ajouté après le mois de départ : on note ce qu'il y a dessus AUJOURD'HUI ; il compte à partir de ce jour, les mois d'avant ne bougent pas
  const later = id ? !!addK(a) : todayK() > (S.profile.debut || '2027-01');
  const since = id && a.s ? a.s : isoDate(now());
  const [sy, sm, sd] = since.split('-').map(Number);
  const vLabel = later ? (id ? `Solde le jour de son ajout (${sd} ${MOIS[sm - 1].toLowerCase()} ${sy})` : "Combien y a-t-il dessus aujourd'hui ?") : `Solde de départ (au 1er ${esc(kLabel(S.profile.debut || '2027-01').toLowerCase())})`;
  openSheet(`<h2>${id ? 'Modifier le compte' : 'Nouveau compte'}</h2>
    <div class="form">
      <label>Nom<input id="aN" type="text" value="${esc(a.n)}" placeholder="Ex : Livret A, Coffre"></label>
      ${segHtml('aE', [['0', 'Banque'], ['1', 'Espèces']], a.e ? '1' : '0')}
      ${used ? '<p class="hint" style="margin:0">Ce compte a déjà des opérations : son type ne peut plus changer.</p>' : ''}
      <label>${vLabel}<span class="pmw"><input id="aV" type="text" inputmode="decimal" value="${a.v ? esc((a.v / 100).toFixed(2).replace('.', ',')) : ''}" placeholder="0,00"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></label>
      <p class="hint" style="margin:0">${later ? 'Il compte à partir de ce jour-là : tes mois d\'avant ne bougent pas. ' : ''}Le clavier du téléphone n'a pas de signe moins : touche ± pour un solde négatif.</p>
      <div class="err" id="aErr"></div>
    </div>
    <button class="btn primary" id="aSave">Enregistrer</button>
    ${id ? '<button class="btn danger" id="aDel">Supprimer ce compte</button>' : ''}
    <button class="btn" data-close>Annuler</button>`, p => {
    const eSeg = bindSeg(p, 'aE', v => { if (used && v !== (a.e ? '1' : '0')) { eSeg.set(a.e ? '1' : '0'); toast('Ce compte a déjà des opérations : son type ne peut plus changer.'); } });
    if (!id) setTimeout(() => $('#aN', p).focus({ preventScroll: true }), 60);
    $('#aSave', p).addEventListener('click', () => {
      const n = $('#aN', p).value.trim(); if (!n) { $('#aErr', p).textContent = 'Donne un nom au compte.'; return; }
      const v = parseAmount($('#aV', p).value || '0'); if (v == null) { $('#aErr', p).textContent = 'Montant non reconnu, ex : 1 250,00'; return; }
      const nid = id || newId();
      const patch = { n, e: eSeg.get() === '1', v };
      if (!id) { patch.o = Math.max(-1, ...accList().map(x => x.o ?? 0)) + 1; patch.c = freeColor(); if (later) patch.s = since; }
      saveComptes({ [nid]: patch }); closeSheet(); toast(id ? 'Compte modifié.' : 'Compte ajouté.');
    });
    $('#aDel', p)?.addEventListener('click', () => {
      if (used) { $('#aErr', p).textContent = 'Ce compte a des opérations : on ne peut pas le supprimer (tu peux le renommer).'; return; }
      if (accList().length <= 1) { $('#aErr', p).textContent = 'Il faut garder au moins un compte.'; return; }
      const saved = { ...S.profile.comptes[id] };
      saveComptes({ [id]: DEL }); closeSheet(); toast('Compte supprimé.', { label: 'Annuler', fn: () => saveComptes({ [id]: saved }) });
    });
  });
}

/* =========================================================
   Connexion (mode synchronisé)
   ========================================================= */
const AUTH_ERR = {
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/missing-password': 'Indique un mot de passe.',
  'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
  'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail : choisis « Se connecter ».',
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
  'auth/user-not-found': 'Aucun compte avec cet e-mail : choisis « Créer un compte ».',
  'auth/too-many-requests': 'Trop d\'essais. Réessaie dans quelques minutes.',
  'auth/network-request-failed': 'Pas de connexion internet.',
  'auth/unauthorized-domain': 'Ce site n\'est pas encore autorisé dans Firebase (voir le guide, étape « domaines autorisés »).',
  'auth/popup-closed-by-user': ''
};
/* ---------- installer l'appli (écran d'accueil du téléphone) ---------- */
let BIP = null;   // Android : la vraie demande d'installation, quand Chrome la propose
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); BIP = e; document.dispatchEvent(new Event('bip')); });
window.addEventListener('appinstalled', () => { BIP = null; document.dispatchEvent(new Event('bip')); });
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installPlat() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) {
    if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua)) return 'ios-other';
    // le numéro « iPhone OS » du user agent est figé depuis iOS 26 : on lit « Version/NN » (Safari)
    const v = Number(/Version\/(\d+)/.exec(ua)?.[1] || 0);
    return v >= 27 ? 'ios27' : v >= 26 ? 'ios26' : 'ios18';
  }
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}
const IG = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`;
const INST_IC = {
  menu: IG('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  share: IG('<path d="M12 3.5v11M8.2 7.2 12 3.5l3.8 3.7"/><path d="M8.5 10H7a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 17 10h-1.5"/>'),
  more: IG('<path d="m7 10 5 5 5-5"/>'),
  add: IG('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
  dots: IG('<circle cx="5.5" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="18.5" cy="12" r=".9" fill="currentColor"/>'),
  kebab: IG('<circle cx="12" cy="5.5" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="18.5" r=".9" fill="currentColor"/>')
};
function installSteps(plat) {
  const st = (ic, txt, cls = '') => ({ ic, txt, cls });
  const L = {
    ios27: [st(INST_IC.menu, 'Touche les trois lignes, à gauche de l\'adresse.'), st(INST_IC.share, 'Touche « Partager ».'), st(INST_IC.more, 'Touche « En voir plus ».', 'round'), st(INST_IC.add, 'Touche « Sur l\'écran d\'accueil ».'), st('<span class="pillb">Ajouter</span>', 'Touche « Ajouter ».', 'pill')],
    ios26: [st(INST_IC.share, 'Touche « Partager ».<small>Tu ne le vois pas ? Touche d\'abord ••• à côté de l\'adresse.</small>'), st(INST_IC.more, 'Touche « En voir plus ».', 'round'), st(INST_IC.add, 'Touche « Sur l\'écran d\'accueil ».'), st('<span class="pillb">Ajouter</span>', 'Touche « Ajouter ».', 'pill')],
    ios18: [st(INST_IC.share, 'Touche « Partager », en bas de l\'écran.'), st(INST_IC.add, 'Touche « Sur l\'écran d\'accueil ».<small>Fais défiler la liste si tu ne le vois pas.</small>'), st('<span class="pillb">Ajouter</span>', 'Touche « Ajouter ».', 'pill')],
    android: [st(INST_IC.kebab, 'Touche ⋮ en haut à droite.'), st(INST_IC.add, 'Touche « Installer l\'appli » ou « Ajouter à l\'écran d\'accueil ».'), st('<span class="pillb">Installer</span>', 'Touche « Installer ».', 'pill')]
  }[plat];
  if (plat === 'ios-other') return `<p class="inst-note">Pour l'installer, ouvre cette page dans Safari, puis suis les étapes.</p><button type="button" class="btn" data-copylink>Copier le lien</button>`;
  if (!L) return '';
  return `<ol class="isteps">${L.map((x, i) => `<li><span class="in">${i + 1}</span><span class="ic ${x.cls}">${x.ic}</span><span class="it">${x.txt}</span></li>`).join('')}</ol>${plat.startsWith('ios2') ? '<p class="inst-note">Laisse « Ouvrir comme app web » activé.</p>' : ''}`;
}
function bindInstall(root, plat) {
  const draw = () => {
    const box = $('.inst-steps', root); if (!box) return;
    if (plat === 'android' && BIP) box.innerHTML = `<button type="button" class="btn primary" data-bip>Installer</button><p class="inst-note">Une icône Mon budget s'ajoute à ton écran d'accueil.</p>`;
    else box.innerHTML = installSteps(plat);
  };
  draw();
  const onBip = () => draw();
  document.addEventListener('bip', onBip);
  root.addEventListener('click', async e => {
    if (e.target.closest('[data-bip]') && BIP) { const ev = BIP; BIP = null; ev.prompt(); try { const r = await ev.userChoice; if (r.outcome === 'accepted') toast('Installé : ouvre Mon budget depuis ton écran d\'accueil.'); } catch (x) { /* annulé */ } draw(); }
    if (e.target.closest('[data-copylink]')) { try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast('Lien copié.'); } catch (x) { toast(location.href.split('#')[0]); } }
  });
  return () => document.removeEventListener('bip', onBip);
}
// première ouverture dans le navigateur d'un téléphone, avant la connexion (Safari et l'appli installée ne partagent pas leurs données)
const wantInstallPage = () => !isStandalone() && ['ios27', 'ios26', 'ios18', 'ios-other', 'android'].includes(installPlat()) && !localStorage.getItem('budget-install-skip');
function renderInstall() {
  current = { view: 'install', update: null };
  document.body.dataset.view = 'login';
  renderTabs('login');
  const plat = installPlat(), app = $('#app');
  app.innerHTML = `<div class="install" data-view="install">
    <div class="ihead"><img src="icons/icon-192.png" alt=""><div><h1>Installe Mon budget</h1><p>En plein écran, comme une vraie appli.</p></div></div>
    <div class="inst-steps"></div>
    <button type="button" class="tlink iskip" id="iSkip">Continuer sans installer</button>
  </div>`;
  const off = bindInstall($('.install', app), plat);
  $('#iSkip').addEventListener('click', () => { localStorage.setItem('budget-install-skip', '1'); off(); renderLogin(); });
}
function installSheet() {
  const plat = installPlat();
  if (isStandalone()) return openSheet(`<h2>Installer l'appli</h2><p class="sub">Mon budget est déjà installé sur cet appareil.</p><button class="btn" data-close>OK</button>`);
  if (plat === 'desktop') {
    openSheet(`<div class="sbar"><span></span><h2>Installer l'appli</h2><button type="button" class="rt" data-close>OK</button></div>
      <p class="sub">Ouvre ce lien sur ton téléphone, puis :</p>${segHtml('ip', [['ios27', 'iPhone'], ['android', 'Android']], 'ios27', 'mini half')}
      <div class="inst-steps"></div><p class="inst-note" id="ipOld">iPhone plus ancien : « Partager » en bas de l'écran, puis « Sur l'écran d'accueil ».</p>`, p => {
      const show = v => { $('.inst-steps', p).innerHTML = installSteps(v); $('#ipOld', p).hidden = v !== 'ios27'; };
      bindSeg(p, 'ip', show); show('ios27');
    });
    return;
  }
  openSheet(`<div class="sbar"><span></span><h2>Installer l'appli</h2><button type="button" class="rt" data-close>OK</button></div><div class="inst-steps"></div>`, p => bindInstall(p, plat));
}

function renderLogin() {
  if (wantInstallPage()) return renderInstall();
  current = { view: 'login', update: null };
  document.body.dataset.view = 'login';
  renderTabs('login');
  const app = $('#app');
  app.innerHTML = `<div class="login" data-view="login">
    <img src="icons/icon-192.png" alt="">
    <h1>Mon budget</h1>
    <p>Note tes dépenses en deux secondes. Les autres utilisateurs ne voient pas tes données, et tout se synchronise entre ton téléphone et ton ordinateur.</p>
    <button class="btn gbtn" id="gBtn"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuer avec Google</button>
    <div class="or">ou avec une adresse e-mail</div>
    <form id="mailForm">
      <input id="lEmail" type="email" autocomplete="email" placeholder="Adresse e-mail" required>
      <input id="lPass" type="password" autocomplete="current-password" placeholder="Mot de passe (6 caractères min.)" required>
      <button class="btn primary" id="lIn" type="submit">Se connecter</button>
      <button class="btn" id="lUp" type="button">Créer un compte</button>
      <div class="links"><button type="button" id="lReset">Mot de passe oublié ?</button></div>
    </form>
    <div class="err" id="lErr"></div>
  </div>`;
  const { auth, authM } = store;
  const err = e => { const m = AUTH_ERR[e.code]; $('#lErr').textContent = m === undefined ? 'Erreur : ' + (e.code || e.message) : m; };
  $('#gBtn').addEventListener('click', async () => {
    const provider = new authM.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try { await authM.signInWithPopup(auth, provider); }
    catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
        try { await authM.signInWithRedirect(auth, provider); } catch (e2) { err(e2); }
      } else err(e);
    }
  });
  $('#mailForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { await authM.signInWithEmailAndPassword(auth, $('#lEmail').value.trim(), $('#lPass').value); } catch (x) { err(x); }
  });
  $('#lUp').addEventListener('click', async () => {
    try { await authM.createUserWithEmailAndPassword(auth, $('#lEmail').value.trim(), $('#lPass').value); } catch (x) { err(x); }
  });
  $('#lReset').addEventListener('click', async () => {
    const email = $('#lEmail').value.trim();
    if (!email) { $('#lErr').textContent = 'Écris ton e-mail ci-dessus, puis touche à nouveau « Mot de passe oublié ».'; return; }
    try { await authM.sendPasswordResetEmail(auth, email); $('#lErr').textContent = ''; toast('E-mail de réinitialisation envoyé.'); } catch (x) { err(x); }
  });
}

/* =========================================================
   Démarrage
   ========================================================= */
async function boot() {
  const configured = firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId;
  try {
    if (configured) { S.mode = 'firebase'; store = await firebaseStore(); }
    else { S.mode = 'local'; store = localStore(); }
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="login"><h1>Connexion impossible</h1><p>L'appli n'a pas pu se charger (pas de réseau au premier lancement ?). Réessaie dans un instant.</p><button class="btn primary" id="retry">Réessayer</button></div>`;
    $('#retry').addEventListener('click', () => location.reload());
    return;
  }
  withHistory(store);
  store.start();
  if (!window.BUDGET_DEMO && 'serviceWorker' in navigator && (location.protocol === 'https:' || (location.hostname === 'localhost' && /swtest/.test(location.search)))) autoUpdate();
}
/* ---------- mise à jour automatique ----------
   À chaque ouverture et à chaque retour sur l'appli, on demande au site s'il y a une nouvelle version.
   Le service worker la télécharge EN ENTIER, puis prend la main ; la page se recharge alors toute seule,
   mais seulement à un moment tranquille : aucune fenêtre ouverte, rien en cours de saisie, tout synchronisé. */
function autoUpdate() {
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller;
  let reg = null, lastCheck = 0, waitingReload = false;
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }).catch(e => console.warn(e));
  const check = () => { if (reg && navigator.onLine && Date.now() - lastCheck > 30000) { lastCheck = Date.now(); reg.update().catch(() => {}); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); tryReload(); } });
  window.addEventListener('online', check);
  setInterval(check, 30 * 60000);   // appli laissée ouverte longtemps
  const calm = () => {
    if (!$('#sheet').hidden || tpovOpen() || $('#mpov') || $('#guide')) return false;   // une fenêtre est ouverte
    if (S.pending) return false;                                                          // des opérations pas encore envoyées
    const a = document.activeElement; if (a && a.matches?.('input,textarea,select')) return false;
    if ([...document.querySelectorAll('#montant,#motif,#sq,#msum input')].some(i => i.value && i.value.trim())) return false;   // quelque chose est tapé
    return true;
  };
  const tryReload = () => {
    if (!waitingReload) return;
    if (!calm()) return;
    const key = 'budget-reloaded-at', t = Number(sessionStorage.getItem(key)) || 0;
    if (Date.now() - t < 60000) return;   // jamais de rechargement en boucle
    sessionStorage.setItem(key, String(Date.now())); waitingReload = false;
    location.reload();
  };
  sw.addEventListener('controllerchange', () => {
    if (!hadController) return;   // tout premier lancement : rien à recharger
    waitingReload = true;
    setTimeout(tryReload, 300);
  });
  setInterval(tryReload, 1500);   // attend le bon moment (fenêtre fermée, saisie finie, synchro faite)
}
boot();
