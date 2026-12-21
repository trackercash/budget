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
const MOVE = p => p === 'ret' || p === 'depot' || p === 'vir';   // mouvements d'argent entre comptes (total inchangé)
const TAG = { cb: '💳', esp: '💶', ret: '🏧', depot: '🏦', vir: '↔️' };
const DEFAULT_COLS = 12;
// icônes dessinées (elles prennent la couleur du texte : claires ou sombres selon le thème)
const ICON = {
  redo: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.2 18.3A8 8 0 1 1 14.4 4.4" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/><path d="M13.6 4.4H19.6V10.2" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  undo: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(24 0) scale(-1 1)"><path d="M17.2 18.3A8 8 0 1 1 14.4 4.4" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/><path d="M13.6 4.4H19.6V10.2" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g></svg>',
  gear: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></g></svg>',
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
  let s = String(str).replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-').replace(',', '.');
  if (!/^[+-]?\d+(\.\d{0,2})?$/.test(s)) return null;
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
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } };
  const publish = () => {
    S.months = data.months;
    S.profile = Object.assign(DEFAULT_PROFILE(), data.profile);
    S.ready = true;
    onData();
  };
  return {
    start() { publish(); },
    mergeMonth(k, patch) { data.months[k] = deepMerge(data.months[k] || {}, patch); save(); publish(); },
    mergeProfile(patch) { deepMerge(data.profile, patch); save(); publish(); },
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

  const api = {
    auth, authM,
    start() {
      authM.getRedirectResult(auth).catch(e => console.warn(e));
      authM.onAuthStateChanged(auth, user => {
        unsub.forEach(u => u()); unsub = [];
        S.user = user; S.months = {}; S.profile = DEFAULT_PROFILE(); S.ready = false;
        if (!user) { renderLogin(); return; }
        let gotP = false, gotM = false, pendP = false, pendM = false, lastP = null;
        const check = () => { if (gotP && gotM) { S.ready = true; onData(); } };
        // hasPendingWrites = des changements faits sur l'appareil ne sont pas encore arrivés sur le serveur
        const sync = () => setPending(pendP || pendM);
        const MD = { includeMetadataChanges: true };
        unsub.push(fsM.onSnapshot(fsM.doc(db, 'users', user.uid), MD, snap => {
          pendP = snap.metadata.hasPendingWrites; sync();
          const raw = JSON.stringify(snap.exists() ? snap.data() : {});
          if (gotP && raw === lastP) return;   // seul l'état de synchro a changé : pas besoin de tout redessiner
          lastP = raw;
          S.profile = Object.assign(DEFAULT_PROFILE(), snap.exists() ? snap.data() : {});
          gotP = true; S.ready ? onData() : check();
        }, fail));
        unsub.push(fsM.onSnapshot(fsM.collection(db, 'users', user.uid, 'mois'), MD, snap => {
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
      fsM.setDoc(fsM.doc(db, 'users', S.user.uid, 'mois', k), toFs(patch), { merge: true }).catch(fail);
    },
    mergeProfile(patch) {
      fsM.setDoc(fsM.doc(db, 'users', S.user.uid), toFs(patch), { merge: true }).catch(fail);
    },
    // Déconnexion : on efface aussi la copie des données gardée sur l'appareil (utile sur un ordinateur partagé)
    // Si des opérations n'ont pas encore été envoyées (pas de réseau), on refuse : se déconnecter les effacerait.
    async signOut() {
      const sent = await Promise.race([
        fsM.waitForPendingWrites(db).then(() => true, () => false),
        new Promise(r => setTimeout(() => r(false), 4000))
      ]);
      if (!sent || S.pending) {
        openSheet(`<h2>🟠 Pas encore synchronisé</h2>
          <p>Certaines opérations sont seulement sur cet appareil : elles n'ont pas encore pu être envoyées, faute de réseau.</p>
          <p>Si tu te déconnectes maintenant, elles seront perdues. Attends que le réseau revienne et que le voyant passe au vert 🟢, puis réessaie.</p>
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
const setOp = (k, id, op) => store.mergeMonth(k, { ops: { [id]: op } });
const delOp = (k, id) => store.mergeMonth(k, { ops: { [id]: DEL } });

// f = tous les combien de mois (1 par défaut : les récurrents déjà saisis restent mensuels)
// f = nombre de mois entre deux passages (12 = chaque année, 24 = tous les 2 ans…)
const freqLabel = f => { f = f || 1; return f === 1 ? 'Tous les mois' : f === 12 ? 'Tous les ans' : f % 12 === 0 ? `Tous les ${f / 12} ans` : `Tous les ${f} mois`; };
const mdiff = (a, b) => { const [ya, ma] = kParts(a), [yb, mb] = kParts(b); return (yb - ya) * 12 + (mb - ma); };
function recActive(r, k) { return r.debut <= k && (!r.fin || k <= r.fin) && mdiff(r.debut, k) % (r.f || 1) === 0; }
function freqHtml(id, f) {
  f = f || 1; const yrs = f % 12 === 0; const n = yrs ? f / 12 : f;
  return `<div class="field"><span class="flbl">Fréquence</span><div class="stepper" id="${id}" data-unit="${yrs ? 'a' : 'm'}">
    <span>Tous les</span>
    <button type="button" class="stb" data-st="-1" aria-label="Moins">−</button>
    <input type="number" inputmode="numeric" min="1" max="99" value="${n}" aria-label="Nombre">
    <button type="button" class="stb" data-st="1" aria-label="Plus">+</button>
    <div class="seg mini"><button type="button" data-u="m" class="${yrs ? '' : 'on'}">mois</button><button type="button" data-u="a" class="${yrs ? 'on' : ''}">ans</button></div>
  </div><small class="fhint">${esc(freqLabel(f))}</small></div>`;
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
function monthOps(k) {
  const mo = S.months[k] || {};
  const list = [];
  for (const [id, o] of Object.entries(mo.ops || {})) list.push({ id, ...o, kind: 'op' });
  const skip = mo.skip || {};
  const tk = todayK(), td = now().getDate();
  for (const [rid, r] of Object.entries(S.profile.recurrents || {})) {
    if (!recActive(r, k) || skip[rid]) continue;
    const j = recDay(r, k);
    // un récurrent ne compte qu'à partir de son jour de passage : avant, il est « à venir » (pâle, hors des totaux réels)
    const fut = k > tk || (k === tk && j > td);
    list.push({ id: 'r:' + rid, rec: rid, kind: 'rec', j, m: r.m, v: r.v, p: r.p, a: r.a, t: '', c: 0, fut });
  }
  list.sort((a, b) => a.j - b.j || (a.kind === b.kind ? 0 : a.kind === 'rec' ? -1 : 1) || (a.t || '').localeCompare(b.t || '') || a.c - b.c);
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
  const t = { esp: { dep: 0, gain: 0, diff: 0 }, cb: { dep: 0, gain: 0, diff: 0 }, all: { dep: 0, gain: 0, diff: 0 }, ret: 0, depot: 0, vir: 0 };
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
  if (k <= debut) return k === debut ? { esp: S.profile.soldeEsp || 0, cb: S.profile.soldeCpt || 0 } : { esp: 0, cb: 0 };
  let esp = S.profile.soldeEsp || 0, cb = S.profile.soldeCpt || 0;
  for (let m = debut; m < k; m = nextK(m)) { const t = totalsOf(monthOps(m)); esp += t.esp.diff; cb += t.cb.diff; }
  return { esp, cb };
}

/* =========================================================
   « Mes comptes » (option) : plusieurs comptes et caisses d'espèces
   profile.comptes { id: { n: nom, e: espèces ?, v: solde de départ (centimes), o: ordre, d: compte par défaut de son type } }
   op.a = compte de l'opération ; mouvement : op.a = de, op.b = vers.
   op.p reste 'cb' / 'esp' / 'ret' / 'depot' / 'vir' (déduit du type des comptes) : les totaux Espèces / Compte ne changent pas.
   ========================================================= */
const ACC_COLORS = ['#2F6FD6', '#7A5AF8', '#0E9F8E', '#D97706', '#B45309', '#DB2777', '#4B5563', '#0284C7'];
function accList() {
  return Object.entries(S.profile.comptes || {}).map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || String(a.n).localeCompare(String(b.n)));
}
const accOn = () => !!S.profile.comptesOn && accList().length > 0;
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
  if (!accOn()) return `${TAG[o.p] || ''} ${MODES[o.p] || ''}`;
  if (MOVE(o.p)) return `${TAG[o.p]} ${accName(accOf(o))} → ${accName(accTo(o))}`;
  return `${TAG[o.p] || ''} ${accName(accOf(o))}`;
}
// solde de chaque compte : départ + tout ce qui est noté jusqu'à la fin du mois endK (prévus exclus, comme la cagnotte)
function accBalances(endK = todayK()) {
  const bal = {}; for (const a of accList()) bal[a.id] = a.v || 0;
  const debut = S.profile.debut || '2027-01';
  for (let k = debut; k <= endK; k = nextK(k)) for (const o of monthOps(k)) {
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
  for (const a of Object.values(next)) { if (a.e) espv += a.v || 0; else cpt += a.v || 0; }
  store.mergeProfile({ comptes: patch, soldeCpt: cpt, soldeEsp: espv, ...extra });
}
function setAccOn(on) {
  if (on && !accList().length) {
    const a = newId(), b = newId() + 'e';
    saveComptes({ [a]: { n: 'Compte courant', e: false, v: S.profile.soldeCpt || 0, o: 0, d: true, c: 0 }, [b]: { n: 'Espèces', e: true, v: S.profile.soldeEsp || 0, o: 1, d: true, c: 3 } }, { comptesOn: true });
  } else store.mergeProfile({ comptesOn: on });
}
// un compte sert-il déjà quelque part ? (alors on ne peut ni le supprimer ni changer son type)
function accUsed(id) {
  for (const mo of Object.values(S.months)) for (const o of Object.values(mo.ops || {})) {
    if (accOf(o) === id || (MOVE(o.p) && accTo(o) === id)) return true;
  }
  for (const r of Object.values(S.profile.recurrents || {})) if (accOf(r) === id) return true;
  return false;
}
const accOpts = () => accList().map(a => [a.id, `${accDot(a.id)}${esc(a.n)}`]);
// choix « Carte / Espèces », ou du compte quand l'option est activée
function payHtml(name, p, a) {
  if (!accOn()) return segHtml(name, [['cb', '💳 Carte bancaire'], ['esp', '💶 Espèces']], p === 'esp' ? 'esp' : 'cb');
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
  $$('header.top').forEach(h => {
    let w = h.querySelector('.hist');
    if (!w) {
      w = document.createElement('span'); w.className = 'hist';
      w.innerHTML = `<button type="button" data-h="-1" aria-label="Annuler" title="Annuler (Ctrl+Z)">${ICON.undo}</button><button type="button" data-h="1" aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)">${ICON.redo}</button>`;
      const h1 = h.querySelector('h1'); h1 ? h1.after(w) : h.append(w);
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
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3000);
}

// position de la page quand une fenêtre s'ouvre : on y revient exactement en la fermant
let sheetPos = null;
function openSheet(html, mount) {
  const s = $('#sheet');
  if (s.hidden) sheetPos = { y: window.scrollY, x: $('#tw')?.scrollLeft ?? null, view: location.hash };
  s.innerHTML = `<div class="backdrop"></div><div class="panel" role="dialog" aria-modal="true">${html}</div>`;
  s.hidden = false;
  $('#toast').hidden = true;
  $('.backdrop', s).addEventListener('click', closeSheet);
  $$('[data-close]', s).forEach(b => b.addEventListener('click', closeSheet));
  mount && mount($('.panel', s));
  const pn = $('.panel', s);
  fitSheet();
  pn.addEventListener('click', () => setTimeout(fitSheet, 0));
}
// réduit légèrement la fenêtre si elle dépasse la hauteur de l'écran : jamais besoin de la faire défiler
function fitSheet() {
  const pn = $('#sheet .panel'); if (!pn) return;
  pn.style.zoom = 1;
  const avail = window.innerHeight * 0.96, h = pn.scrollHeight;
  if (h > avail) pn.style.zoom = Math.max(0.7, avail / h).toFixed(3);
}
// même principe pour chaque page de l'accueil
function fitPages() {
  $$('#pager > .pg').forEach(pg => {
    const m = pg.firstElementChild; if (!m) return;
    m.style.zoom = 1; m.style.minHeight = ''; m.classList.remove('tight');
    const avail = pg.clientHeight; let h = m.scrollHeight; if (!avail) return;
    // vraiment trop petit (ex. virement + autre date sur un petit iPhone) : on cache les épinglés le temps de la saisie
    if (h * 0.68 > avail && m.querySelector('.pins') && ($('#other:not([hidden])', m) || $('#hMv:not([hidden])', m))) { m.classList.add('tight'); h = m.scrollHeight; }
    const z = h > avail ? Math.max(0.68, avail / h) : 1;
    m.style.zoom = z.toFixed(3);
    m.style.minHeight = Math.floor(avail / z) + 'px';   // le reste de la hauteur se répartit entre les éléments
  });
}
let fitT;
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => { fitPages(); fitSheet(); }, 120); });
function closeSheet() {
  const s = $('#sheet'); s.hidden = true; s.innerHTML = '';
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();   // referme le clavier
  const pos = sheetPos; sheetPos = null;
  if (!pos || pos.view !== location.hash) return;
  // on remet la page où elle était (le clavier de l'iPhone et le tableau redessiné peuvent la déplacer)
  const restore = () => { if (location.hash !== pos.view || !$('#sheet').hidden) return; window.scrollTo(0, pos.y); const tw = $('#tw'); if (tw && pos.x != null) tw.scrollLeft = pos.x; };
  restore(); requestAnimationFrame(restore); setTimeout(restore, 120); setTimeout(restore, 400);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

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
function bindSeg(root, name, onChange) {
  const seg = $(`[data-seg="${name}"]`, root);
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === b));
    onChange && onChange(b.dataset.v);
  });
  return {
    get: () => $('button.on', seg)?.dataset.v,
    set: v => $$('button', seg).forEach(x => x.classList.toggle('on', x.dataset.v === String(v)))
  };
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
    <div class="mp-panel" hidden></div></div>`;
}
function mpDraw(mp, year) {
  const val = $('input', mp).value, min = mp.dataset.min, max = mp.dataset.max;
  mp.dataset.year = year;
  $('.mp-panel', mp).innerHTML = `<div class="mp-head"><button type="button" class="mp-y" data-d="-1" aria-label="Année précédente">‹</button><b>${year}</b><button type="button" class="mp-y" data-d="1" aria-label="Année suivante">›</button></div>
    <div class="mp-grid">${MOIS_C.map((n, i) => { const k = mkey(year, i + 1); const off = (min && k < min) || (max && k > max);
      return `<button type="button" class="mp-m ${k === val ? 'on' : ''} ${k === todayK() ? 'now' : ''}" data-k="${k}" ${off ? 'disabled' : ''}>${n.replace('.', '')}</button>`; }).join('')}</div>`;
}
document.addEventListener('click', e => {
  const mp = e.target.closest('.mp');
  $$('.mp-panel:not([hidden])').forEach(pn => { if (!mp || !mp.contains(pn)) pn.hidden = true; });
  if (!mp) return;
  if (e.target.closest('.mp-btn')) {
    const pn = $('.mp-panel', mp); pn.hidden = !pn.hidden;
    if (!pn.hidden) mpDraw(mp, Number($('input', mp).value.slice(0, 4)));
  } else if (e.target.closest('.mp-y')) {
    mpDraw(mp, Number(mp.dataset.year) + Number(e.target.closest('.mp-y').dataset.d));
  } else if (e.target.closest('.mp-m')) {
    const k = e.target.closest('.mp-m').dataset.k, inp = $('input', mp);
    inp.value = k; $('.mp-btn span', mp).textContent = kLabel(k); $('.mp-panel', mp).hidden = true;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
});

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
  $$('header.top').forEach(h => {
    let b = h.querySelector('.sync');
    if (!st) { b?.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'sync';
      b.addEventListener('click', () => { const x = syncState(); if (x) toast(x.d); });
      const h1 = h.querySelector('h1'); h1 ? h1.after(b) : h.append(b);
    }
    b.dataset.s = st.c; b.title = st.d;
    b.innerHTML = `<i></i><span>${esc(st.t)}</span>`;
  });
}

function topBar(title, back = true) {
  return `<header class="top">${back ? '<a href="#/" aria-label="Accueil">‹ Accueil</a>' : ''}<h1>${esc(title)}</h1></header>${banner()}`;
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
  closeSheet();
  const h = location.hash.replace(/^#\/?/, '');
  const [view, arg] = h.split('/');
  const app = $('#app');
  const views = { '': viewHome, tableau: viewTable, recurrents: viewRecurrents, recap: viewRecap, reglages: viewSettings, recherche: viewSearch };
  const fn = views[view] || viewHome;
  current = { view, update: fn(app, arg) || null };
  window.scrollTo(0, 0);
  refreshSync(); refreshHist();
}
function onData() {
  if (!S.ready) return;
  if (current.view === null || current.view === 'login' || !$('#app [data-view]')) route();
  else current.update && current.update();
  refreshSync();
}
window.addEventListener('hashchange', route);
window.addEventListener('online', () => { S.online = true; onData(); });
window.addEventListener('offline', () => { S.online = false; onData(); });

/* =========================================================
   Accueil : la barre de saisie
   ========================================================= */
function viewHome(app) {
  const d = now();
  const lastMode = localStorage.getItem('budget-mode') || 'cb';
  const ON = accOn(), accSig = JSON.stringify(ON ? accList().map(a => [a.id, a.n, a.e, a.o]) : 0);
  const SENS = [[-1, '− Dépense'], [1, '+ Gain'], ['ret', '🏧 Retrait'], ['depot', '🏦 Dépôt']].concat(ON ? [['vir', '↔️ Virement']] : []);
  const NP = ON ? 3 : 2;
  app.innerHTML = `<div data-view="home" class="homeview">
    <header class="top"><h1>Mon budget</h1>
      <a href="#/recherche" aria-label="Rechercher" class="ic">${ICON.search}</a><a href="#/recurrents">Récurrents</a><a href="#/reglages" aria-label="Réglages" class="ic">${ICON.gear}</a></header>
    ${banner()}
    <div class="pager" id="pager"><div class="pg">
    <main class="home p1">
      <div class="date-line" id="dateLine">${esc(cap(JOURS[d.getDay()]))} ${d.getDate()} ${esc(MOIS[d.getMonth()].toLowerCase())} ${d.getFullYear()}</div>
      <form class="fields mm" id="barForm" autocomplete="off">
        <div class="bar"><input id="motif" type="text" placeholder="Motif" enterkeyhint="next" aria-label="Motif"></div>
        <div class="bar amount"><input id="montant" type="text" inputmode="decimal" placeholder="Montant" enterkeyhint="done" aria-label="Montant"><span class="eur">€</span></div>
        <button type="submit" hidden></button>
      </form>
      ${segHtml('sens', SENS, -1, ON ? 'sens five' : 'sens four')}
      ${payHtml('mode', ON ? null : lastMode)}
      ${ON ? moveHtml('h') : ''}
      ${segHtml('quand', [['now', "📅 Aujourd'hui"], ['other', '🗓️ Autre date']], 'now')}
      <div class="other" id="other" hidden>
        <div class="drow"><span class="quick"><button type="button" data-back="1">Hier</button><button type="button" data-back="2">Avant-hier</button><button type="button" data-back="-1">Demain</button></span><input type="date" id="oDate" aria-label="Date"></div>
        <div class="flags"><input type="time" id="oTime" aria-label="Heure">
          <label class="chip pv" title="Prévu : pas encore arrivé, ne compte pas tant que tu ne l'as pas confirmé"><input type="checkbox" id="hPr">🟡 Prévu</label>
          <label class="chip" title="Épingler sur l'accueil"><input type="checkbox" id="hStar">⭐ Épingler</label></div>
      </div>
      <div class="preview" id="preview">Écris le motif et le montant.</div>
      <button type="button" class="btn primary ok" id="btnOk" disabled>Valider</button>
      <section class="upc pins" id="pins"></section>
      <div class="home-links"><a href="#/tableau">📅 Tableau</a><a href="#/recap">📊 Récap</a></div>
    </main></div>
    <div class="pg"><main class="home p2" id="infoPage"></main></div>
    ${ON ? '<div class="pg"><main class="home accpage" id="accPage"></main></div>' : ''}
    </div>
    <div class="dots" id="dots" role="tablist">${['Saisie', 'À venir', 'Mes comptes'].slice(0, NP).map((l, i) => `<button type="button" class="${i ? '' : 'on'}" role="tab" aria-label="${l}" data-pg="${i}"></button>`).join('')}</div></div>`;

  const input = $('#motif'), amt = $('#montant'), prev = $('#preview');
  const modeSeg = $('[data-seg="mode"]', app);
  const sens = bindSeg(app, 'sens', () => refresh());
  const mode = bindSeg(app, 'mode', v => { localStorage.setItem(ON ? 'budget-acc' : 'budget-mode', v); refresh(); });
  const mv = ON ? bindMove(app, 'h', () => { sens.set(mv.kind()); refresh(); }) : null;
  let lastKind = '-1';
  const quand = bindSeg(app, 'quand', v => {
    $('#other').hidden = v !== 'other';
    if (v === 'other' && !$('#oDate').value) { const d2 = now(); d2.setDate(d2.getDate() - 1); $('#oDate').value = isoDate(d2); $('#oTime').value = hhmm(now()); }
    refresh();
  });
  let cents = null;

  function chosenDate() {
    if (quand.get() !== 'other') return now();
    const ds = $('#oDate').value; if (!ds) return null;
    const [y, m, dd] = ds.split('-').map(Number);
    const [hh, mi] = ($('#oTime').value || '12:00').split(':').map(Number);
    return new Date(y, m - 1, dd, hh, mi);
  }
  function whenLabel(date) {
    if (!date) return '';
    const diff = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
    return diff === 0 ? "aujourd'hui" : diff === -1 ? 'hier' : diff === 1 ? 'demain' : `le ${date.getDate()}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
  function refresh() {
    const raw = amt.value.trim();
    if (raw.startsWith('-') || raw.startsWith('−')) sens.set(-1);
    else if (raw.startsWith('+')) sens.set(1);
    const a = parseAmount(raw);
    cents = a == null ? null : Math.abs(a);
    const kind = sens.get(), isRet = MOVE(kind);
    modeSeg.hidden = isRet;
    if (mv) {
      $('#hMv').hidden = !isRet;
      if (isRet && kind !== lastKind && (kind !== mv.kind() || !mv.f.get())) mv.preset(kind);   // on vient de choisir Retrait / Dépôt / Virement
    }
    lastKind = kind;
    setTimeout(fitPages, 0);
    const date = chosenDate();
    const ok = cents != null && cents > 0 && !!date && !(mv && isRet && mv.same());
    $('#btnOk').disabled = !ok;
    if (!raw && !input.value.trim()) { prev.innerHTML = kind === 'ret' ? 'Retrait : l\'argent passe du compte aux espèces.' : kind === 'depot' ? 'Dépôt : les espèces passent sur le compte.' : 'Écris le motif et le montant.'; return; }
    if (!(cents > 0)) { prev.innerHTML = raw ? 'Montant non reconnu, ex : <b>4,50</b>' : 'Ajoute le montant.'; return; }
    if (!date) { prev.innerHTML = 'Choisis une date.'; return; }
    const motif = input.value.trim();
    const w = ' · ' + esc(whenLabel(date));
    if (mv && isRet) {
      if (mv.same()) { prev.innerHTML = 'Choisis deux comptes différents.'; return; }
      prev.innerHTML = `${TAG[kind]} ${kind === 'ret' ? 'Retrait' : kind === 'depot' ? 'Dépôt' : 'Virement'} de <b>${esc(money(cents))}</b> : ${esc(accName(mv.f.get()))} → ${esc(accName(mv.t.get()))}${motif ? ' · ' + esc(motif) : ''}${w}`;
      return;
    }
    if (mv) {
      const v = cents * Number(kind), ac = mode.get();
      prev.innerHTML = `${v < 0 ? 'Dépense' : 'Gain'} de <b class="${cls(v)}">${esc(money(Math.abs(v)))}</b>${motif ? ' · ' + esc(motif) : ''} · ${accDot(ac)}${esc(accName(ac))}${w}`;
      return;
    }
    if (kind === 'ret') { prev.innerHTML = `🏧 Retrait de <b>${esc(money(cents))}</b> : compte −, espèces +${motif ? ' · ' + esc(motif) : ''}${w}`; return; }
    if (kind === 'depot') { prev.innerHTML = `🏦 Dépôt de <b>${esc(money(cents))}</b> : espèces −, compte +${motif ? ' · ' + esc(motif) : ''}${w}`; return; }
    const v = cents * Number(sens.get());
    prev.innerHTML = `${v < 0 ? 'Dépense' : 'Gain'} de <b class="${cls(v)}">${esc(money(Math.abs(v)))}</b>` +
      `${motif ? ' · ' + esc(motif) : ''} · ${TAG[mode.get()]} ${esc(MODES[mode.get()])}${w}`;
  }
  input.addEventListener('input', refresh);
  amt.addEventListener('input', refresh);
  ['#oDate', '#oTime'].forEach(s => $(s).addEventListener('input', refresh));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); amt.focus(); } });
  $('#barForm').addEventListener('submit', e => { e.preventDefault(); save(); });
  $('#btnOk').addEventListener('click', save);

  function save() {
    if ($('#btnOk').disabled) return;
    const date = chosenDate(); if (!date) return;
    const kind = sens.get(), isRet = MOVE(kind);
    const v = isRet ? cents : cents * Number(kind);
    const k = mkey(date.getFullYear(), date.getMonth() + 1);
    const id = newId();
    const op = { j: date.getDate(), m: input.value.trim() || (kind === 'ret' ? 'Retrait' : kind === 'depot' ? 'Dépôt' : kind === 'vir' ? 'Virement' : ''), v, p: isRet ? kind : mode.get(), t: hhmm(date), c: Date.now() };
    if (mv) {
      if (isRet) { op.p = mv.kind(); op.a = mv.f.get(); op.b = mv.t.get(); }
      else Object.assign(op, payGet(mode));
    }
    if (quand.get() === 'other' && $('#hStar').checked) op.s = true;
    if (quand.get() === 'other' && $('#hPr').checked) op.pr = true;
    setOp(k, id, op);
    toast(`Noté ${whenLabel(date)} : ${op.m || 'sans motif'} ${isRet ? money(v) : signed(v)}`, { label: 'Annuler', fn: () => delOp(k, id) });
    input.value = ''; amt.value = ''; sens.set(-1); quand.set('now'); $('#other').hidden = true; $('#hStar').checked = false; $('#hPr').checked = false; $('#oDate').value = '';
    refresh(); input.focus();
  }
  $$('#other [data-back]').forEach(b => b.addEventListener('click', () => {
    const d2 = now(); d2.setDate(d2.getDate() - Number(b.dataset.back)); $('#oDate').value = isoDate(d2); refresh();
  }));
  bindUpcoming($('#pins'), 'pins');
  bindPager(app);
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  return () => {
    // l'option « Mes comptes » ou la liste des comptes a changé : on redessine l'accueil
    if (accOn() !== ON || JSON.stringify(accOn() ? accList().map(a => [a.id, a.n, a.e, a.o]) : 0) !== accSig) return route();
    const b = $('.banner', app); const nb = banner();
    if ((b ? b.outerHTML : '') !== nb) { if (b) b.remove(); if (nb) $('.top', app).insertAdjacentHTML('afterend', nb); }
    drawUpcoming($('#pins'), 'pins');
    drawInfoPage();
    if (ON) drawAccPage();
    fitPages();
  };
}


/* ---------- accueil, 2e page : « Mes comptes » (on glisse vers la gauche, comme l'écran d'accueil d'un iPhone) ---------- */
function bindPager(app) {
  const pg = $('#pager', app), dots = $$('#dots button', app);
  const at = () => Math.round(pg.scrollLeft / Math.max(1, pg.clientWidth));
  const mark = () => { const i = at(); dots.forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); }); };
  pg.addEventListener('scroll', mark, { passive: true });
  dots.forEach(b => b.addEventListener('click', () => pg.scrollTo({ left: Number(b.dataset.pg) * pg.clientWidth, behavior: 'smooth' })));
  // sur ordinateur, les flèches du clavier changent aussi de page (hors des champs de saisie)
  const onKey = e => {
    if (!$('#pager')) return document.removeEventListener('keydown', onKey);
    if (e.target.closest('input,textarea,select') || !$('#sheet').hidden) return;
    const n = dots.length - 1, i = at();
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') pg.scrollTo({ left: Math.max(0, Math.min(n, i + (e.key === 'ArrowRight' ? 1 : -1))) * pg.clientWidth, behavior: 'smooth' });
  };
  document.addEventListener('keydown', onKey);
  $('#infoPage').addEventListener('click', e => {
    if (e.target.closest('#upcAll')) return upcomingSheet('soon');
    const g = e.target.closest('[data-go]'); if (g) location.hash = g.dataset.go;
  });
  bindUpcoming($('#infoPage'), 'soon', true);
  drawInfoPage();
  if ($('#accPage')) drawAccPage();
  fitPages();
  setTimeout(fitPages, 60);
}

/* ---------- accueil, page 2 : à venir et repères du mois ---------- */
function drawInfoPage() {
  const el = $('#infoPage'); if (!el) return;
  const d = now(), td = d.getDate(), tk = todayK(), [y, m] = kParts(tk);
  const list = monthOps(tk);
  const t = totalsOf(list), tAll = totalsOf(list, true);
  const cu = cumulBefore(tk);
  const cag = cu.esp + cu.cb + t.all.diff;                 // cagnotte d'aujourd'hui
  const fin = cu.esp + cu.cb + tAll.all.diff;              // fin de mois estimée : + récurrents restants ± prévus
  const fut = list.filter(o => o.fut), pv = list.filter(o => o.pr);
  const resteDep = fut.filter(o => o.v < 0 && !MOVE(o.p)).reduce((x, o) => x - o.v, 0);
  const resteGain = fut.filter(o => o.v > 0 && !MOVE(o.p)).reduce((x, o) => x + o.v, 0);
  // même date le mois dernier
  const pk = prevK(tk), [py, pm] = kParts(pk);
  const pDay = Math.min(td, daysIn(py, pm));
  const debut = S.profile.debut || '2027-01';
  const lastM = pk >= debut ? totalsOf(monthOps(pk).filter(o => o.j <= pDay)) : null;
  const pct = (a, b) => (b ? Math.round((a - b) / b * 100) : null);
  // depuis le début de l'année (ou depuis le premier mois suivi)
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
  const cmpLine = (cur, old, word) => old == null ? '' : `<div class="s">${word} ${esc(money(old))} ${old !== 0 ? `<b class="${cur > old ? 'pos' : cur < old ? 'neg' : ''}">(${cur >= old ? '+' : '−'}${esc(money(Math.abs(cur - old)))})</b>` : ''}</div>`;
  const depCmp = lastM ? (() => { const p = pct(t.all.dep, lastM.all.dep); return `<div class="s">Mois dernier au ${pDay} : ${esc(money(lastM.all.dep))}${p == null ? '' : ` <b class="${p > 0 ? 'neg' : p < 0 ? 'pos' : ''}">${p > 0 ? '+' : ''}${p} %</b>`}</div>`; })() : '<div class="s">Pas de mois précédent à comparer.</div>';
  el.innerHTML = `<h2 class="pg-h">${esc(MOIS[m - 1])} ${y}, au ${td}</h2>
    <div class="kp3">
      <div><small>Dépensé</small><b class="${t.all.dep ? 'neg' : ''}">${esc(money(t.all.dep))}</b></div>
      <div><small>Gagné</small><b class="${t.all.gain ? 'pos' : ''}">${esc(money(t.all.gain))}</b></div>
      <div><small>Cagnotte</small><b class="${cls(cag)}">${esc(money(cag))}</b></div>
    </div>
    <div class="tiles">
      <button type="button" class="tile" data-go="#/tableau/${tk}"><div class="k">📉 Dépenses vs mois dernier</div><div class="v ${t.all.dep ? 'neg' : ''}">${esc(money(t.all.dep))}</div>${depCmp}</button>
      <div class="tile"><div class="k">🔮 Fin de mois estimée</div><div class="v ${cls(fin)}">${esc(money(fin))}</div><div class="s">Cagnotte ${esc(money(cag))}${resteDep || resteGain ? ` · récurrents ${esc(signed(resteGain - resteDep))}` : ''}${pv.length ? ` · prévus ${esc(signed(totalsOf(pv, true).all.diff))}` : ''}</div></div>
      <button type="button" class="tile" data-go="#/recurrents"><div class="k">⏳ Reste à payer ce mois</div><div class="v ${resteDep ? 'neg' : ''}">${esc(money(resteDep))}</div><div class="s">${fut.length ? `${fut.length} récurrent${fut.length > 1 ? 's' : ''} pas encore passé${fut.length > 1 ? 's' : ''}${resteGain ? ` · à recevoir ${esc(money(resteGain))}` : ''}` : 'Tous les récurrents du mois sont passés.'}</div></button>
      <button type="button" class="tile" data-go="#/recap/${y}"><div class="k">🌱 Épargné ${esc(fromLbl)}</div><div class="v ${cls(ytd || 0)}">${esc(money(ytd || 0))}</div>${ly == null ? `<div class="s">L'an dernier : pas encore de données.</div>` : cmpLine(ytd || 0, ly, "L'an dernier à la même date :")}</div></button>
    </div>
    <section class="upc soon" id="upcSoon"></section>`;
  drawUpcoming($('#upcSoon'), 'soon');
}

/* ---------- accueil, page 3 : Mes comptes ---------- */
function drawAccPage() {
  const el = $('#accPage'); if (!el) return;
  const bal = accBalances(), l = accList();
  let bank = 0, cash = 0; for (const a of l) { if (a.e) cash += bal[a.id]; else bank += bal[a.id]; }
  el.innerHTML = `<h2 class="pg-h">Mes comptes</h2>
    <div class="acc-total"><small>Cagnotte totale, aujourd'hui</small><b class="${cls(bank + cash)}">${esc(money(bank + cash))}</b>
      <span><span>💳 Banque <b>${esc(money(bank))}</b></span><span>💶 Espèces <b>${esc(money(cash))}</b></span></span></div>
    <div class="acc-grid">${l.map(a => `<button type="button" class="acc-tile" data-acc="${esc(a.id)}" style="--acc:${accColor(a.id)}">
      <span class="n">${accDot(a.id)}${esc(a.n)}</span><b class="${cls(bal[a.id])}">${esc(money(bal[a.id]))}</b><small>${a.e ? '💶 Espèces' : '💳 Banque'}</small></button>`).join('')}</div>
    <div class="btnrow"><button type="button" class="btn primary" id="accVir">↔️ Virement</button><a class="btn ib" href="#/reglages/comptes">${ICON.gear}Gérer</a></div>
    <p class="hint">Un virement, un retrait ou un dépôt ne change pas la cagnotte totale.</p>`;
  $('#accVir', el).addEventListener('click', () => { const t0 = now(); opSheet({ k: todayK(), day: t0.getDate(), kind: 'vir' }); });
  $$('[data-acc]', el).forEach(b => b.addEventListener('click', () => accSheet(b.dataset.acc)));
}
// fiche d'un compte : son solde et ses opérations du mois
function accSheet(id, k = todayK()) {
  const a = S.profile.comptes?.[id]; if (!a) return;
  const bal = accBalances(k)[id];
  const ops = monthOps(k).filter(o => accOf(o) === id || (MOVE(o.p) && accTo(o) === id)).reverse();
  const val = o => !MOVE(o.p) ? o.v : accOf(o) === id ? -Math.abs(o.v) : Math.abs(o.v);
  let inn = 0, out = 0; for (const o of ops) { if (o.pr) continue; const v = val(o); if (v > 0) inn += v; else out -= v; }
  openSheet(`<h2>${accDot(id)}${esc(a.n)}</h2>
    <div class="sub">${a.e ? '💶 Espèces' : '💳 Banque'} · solde fin ${esc(kLabel(k).toLowerCase())} <b class="${cls(bal)}">${esc(money(bal))}</b></div>
    <div class="sub">${esc(kLabel(k))} : entrées <b class="pos">${esc(money(inn))}</b> · sorties <b class="neg">${esc(money(out))}</b></div>
    <div class="card" style="margin:0"><div class="list">${ops.length ? ops.map(o => `<div class="item">
      <div class="main"><div class="t">${o.pr ? '🟡 ' : ''}${o.kind === 'rec' ? '↻ ' : ''}${esc(o.m || 'Sans motif')}</div><div class="s">le ${o.j}${MOVE(o.p) ? ' · ' + esc(opWhere(o)) : ''}</div></div>
      <span class="amt ${cls(val(o))}">${esc(signed(val(o)))}</span></div>`).join('') : '<div class="empty">Aucune opération ce mois-ci.</div>'}</div></div>
    <div class="row2"><button class="btn" id="aPrev">‹ ${esc(kShort(prevK(k)))}</button>${k < todayK() ? `<button class="btn" id="aNext">${esc(kShort(nextK(k)))} ›</button>` : ''}</div>
    <button class="btn" data-close>Fermer</button>`, p => {
    $('#aPrev', p).addEventListener('click', () => accSheet(id, prevK(k)));
    $('#aNext', p)?.addEventListener('click', () => accSheet(id, nextK(k)));
  });
}

/* =========================================================
   « À venir » : prochains paiements (opérations datées plus tard + récurrents) et épinglés ⭐
   ========================================================= */
let upcAll = false;
function upcomingItems() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const in30 = new Date(today); in30.setDate(in30.getDate() + 30);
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
  // prévus dont la date est passée (ou aujourd'hui) : à confirmer
  const todo = [];
  for (const [k, mo] of Object.entries(S.months)) {
    if (k > todayK()) continue;
    const [y, m] = kParts(k);
    for (const [id, o] of Object.entries(mo.ops || {})) {
      if (!o.pr) continue;
      const date = new Date(y, m - 1, o.j);
      if (date <= today) todo.push({ id, ...o, kind: 'op', k, date, star: !!o.s, todo: true });
    }
  }
  todo.sort((a, b) => a.date - b.date);
  return { pinned, soon, todo };
}
function drawUpcoming(el, mode = 'all') {
  if (!el) return;
  const { pinned, soon, todo } = upcomingItems();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayLbl = dt => {
    const n = Math.round((dt - today) / 86400000);
    const base = n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `${JOURS[dt.getDay()].slice(0, 3)}. ${dt.getDate()} ${MOIS_C[dt.getMonth()]}`;
    return n > 1 ? `${base} · dans ${n} j` : base;
  };
  const row = it => `<div class="upc-item ${it.star ? 'is-star' : ''}">
      <button type="button" class="upc-star" data-star="${esc(it.id)}" data-k="${it.k}" aria-label="${it.star ? 'Retirer des épinglés' : 'Épingler'}">${it.star ? '⭐' : '☆'}</button>
      <button type="button" class="upc-main" data-open="${esc(it.id)}" data-k="${it.k}">
        <span class="t">${it.pr ? '🟡 ' : ''}${it.kind === 'rec' ? '↻ ' : ''}${esc(it.m || 'Sans motif')}</span>
        <span class="s">${it.todo ? `Prévu le ${it.date.getDate()} ${esc(MOIS_C[it.date.getMonth()])} · touche pour confirmer` : esc(dayLbl(it.date))}</span></button>
      <span class="amt ${MOVE(it.p) ? 'ret' : cls(it.v)}">${esc(MOVE(it.p) ? money(it.v) : signed(it.v))}</span></div>`;
  const MAX = 3;
  if (mode === 'pins') {   // accueil : les épinglés, 3 au plus
    el.hidden = !pinned.length;
    el.innerHTML = pinned.length ? `<div class="upc-head"><h2>⭐ Épinglés</h2>${pinned.length > MAX ? `<button type="button" class="upc-more" data-all="pins">Voir tout (${pinned.length})</button>` : ''}</div>${pinned.slice(0, MAX).map(row).join('')}` : '';
    return;
  }
  if (mode === 'soon') {   // page 2 : prévus à confirmer + 30 prochains jours, 3 au plus
    const items = [...todo, ...soon];
    el.innerHTML = `<div class="upc-head"><h2>À venir</h2>${items.length > MAX ? `<button type="button" class="upc-more" data-all="soon">Voir tout (${items.length})</button>` : ''}</div>` +
      (items.length ? items.slice(0, MAX).map(row).join('') : '<div class="empty">Rien de prévu dans les 30 prochains jours.</div>');
    return;
  }
  el.innerHTML = (mode !== 'soon-all' && pinned.length ? `<div class="upc-group"><div class="upc-h">⭐ Épinglés</div>${pinned.map(row).join('')}</div>` : '') +
    (mode !== 'pins-all' && todo.length ? `<div class="upc-group"><div class="upc-h">🟡 Prévus à confirmer</div>${todo.map(row).join('')}</div>` : '') +
    (mode !== 'pins-all' ? `<div class="upc-group"><div class="upc-h">30 prochains jours</div>${soon.length ? soon.map(row).join('') : '<div class="empty">Rien de prévu.</div>'}</div>` : '');
}
function upcomingSheet(which) {
  openSheet(`<h2>${which === 'pins' ? '⭐ Épinglés' : 'À venir'}</h2><section class="upc sheetlist" id="upcFull"></section><button class="btn" data-close>Fermer</button>`, p => {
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
      if (st) { store.mergeProfile({ recurrents: { [rid]: { s: !r.s } } }); toast(r.s ? 'Retiré des épinglés.' : 'Épinglé : il sera toujours affiché dans « À venir ».'); }
      else recManageSheet(rid, r);
    } else {
      const o = S.months[k]?.ops?.[id]; if (!o) return;
      if (st) { setOp(k, id, { ...o, s: !o.s }); toast(o.s ? 'Retiré des épinglés.' : 'Épinglé dans « À venir ».'); }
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
  // vue compacte : autant de cases par jour que la largeur le permet (3 sur téléphone, jusqu'à 12 sur ordinateur)
  const visFor = () => Math.max(3, Math.floor((($('#tw')?.clientWidth || window.innerWidth) - 44 - 50 - 96) / 110));
  let VIS = 3, lastNarrow = null, slid = false;
  const isNarrow = () => ($('#tw')?.clientWidth || window.innerWidth) < 760;
  const savedVue = localStorage.getItem('budget-vue');
  let compact = savedVue ? savedVue === 'compacte' : true;   // compacte par défaut : rien à faire glisser
  let barOpen = false;
  app.innerHTML = `<div data-view="table">${topBar(kLabel(k))}
    <div class="monthbar">
      <div class="yearnav"><a href="#/tableau/${y - 1}-${pad(m)}">‹ ${y - 1}</a><span class="y">${y}</span><a href="#/tableau/${y + 1}-${pad(m)}">${y + 1} ›</a></div>
      <div class="chips">${MOIS.map((n, i) => { const kk = mkey(y, i + 1); return `<a href="#/tableau/${kk}" class="${kk === k ? 'on' : ''} ${kk === todayK() ? 'today' : ''}">${n}</a>`; }).join('')}</div>
    </div>
    <div class="tools" id="tools"></div>
    <div class="tablewrap" id="tw"></div>
    <div class="monthsum" id="msum"></div>
    <button type="button" class="fab" id="fabAdd">+ Ajouter</button>
    <div class="mbar" id="mbar"></div></div>`;
  $('#fabAdd').addEventListener('click', () => {
    const t0 = now();
    opSheet({ k, day: k === todayK() ? t0.getDate() : 1 });
  });
  setTimeout(() => { $('.chips a.on', app)?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 0);

  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ON = accOn();
  const cellHtml = (o, future) => {
    const extra = (o.kind === 'rec' ? ' rec' : '') + (o.kind === 'rec' && future ? ' prevu' : '') + (o.pr ? ' pv' : '');
    const title = esc(`${o.m || ''} ${MOVE(o.p) ? money(o.v) : signed(o.v)} · ${ON ? opWhere(o) : MODES[o.p] || ''}${o.t ? ' · ' + o.t : ''}${o.kind === 'rec' ? ' · récurrent' : ''}${o.pr ? ' · prévu, pas encore compté' : ''}`);
    // « Mes comptes » : un petit trait de la couleur du compte, et son nom en vue complète
    const ac = ON ? accOf(o) : null;
    const edge = ON ? ` style="--acc:${accColor(ac)}"` : '';
    const an = !ON ? '' : !MOVE(o.p) && S.profile.comptes?.[ac]?.d ? '' : MOVE(o.p) ? `<small class="an">${esc(accName(ac))} → ${esc(accName(accTo(o)))}</small>` : `<small class="an">${esc(accName(ac))}</small>`;
    if (compact) return [   // téléphone : le type (💳 💶 🏧) passe à côté du motif pour que le montant tienne en entier
      `<td class="c${extra}${ON ? ' accx' : ''}" data-id="${esc(o.id)}" title="${title}"${edge}><span class="tag">${TAG[o.p] || ''}</span>${o.kind === 'rec' ? '↻' : ''}${esc(o.m || '')}</td>`,
      `<td class="c amt ${MOVE(o.p) ? 'ret' : cls(o.v)}${extra}${ON ? ' accx' : ''}" data-id="${esc(o.id)}" title="${title}"${edge}>${esc(nf2.format(o.v / 100))}</td>`
    ];
    return [
      `<td class="c${extra}${ON ? ' accx' : ''}" data-id="${esc(o.id)}" title="${title}"${edge}>${o.kind === 'rec' ? '↻ ' : ''}${esc(o.m || '')}${an}</td>`,
      `<td class="c amt ${MOVE(o.p) ? 'ret' : cls(o.v)}${extra}${ON ? ' accx' : ''}" data-id="${esc(o.id)}" title="${title}"${edge}><span class="tag">${TAG[o.p] || ''}</span>${esc(money(o.v))}</td>`
    ];
  };

  function draw() {
    const mo = S.months[k] || {};
    const list = monthOps(k);
    const nDays = daysIn(y, m);
    const byDay = Array.from({ length: nDays + 1 }, () => []);
    list.forEach(o => { if (o.j >= 1 && o.j <= nDays) byDay[o.j].push(o); });
    const maxCount = Math.max(0, ...byDay.map(a => a.length));
    // les cases s'ajoutent toutes seules : dès qu'un jour est plein, une case vide de plus apparaît au bout
    const base = mo.cols || DEFAULT_COLS;
    const cols = Math.max(base, maxCount >= base ? maxCount + 1 : 0);
    const todayIso = isoDate(now());
    VIS = Math.min(visFor(), cols);
    // vue complète sur un écran étroit : jours et totaux plus serrés, figés, et les 12 cases défilent au milieu
    const narrow = !compact && isNarrow(); lastNarrow = isNarrow();

    // outils : vue, colonnes, récurrents retirés ce mois-ci
    const skipped = Object.keys(mo.skip || {}).filter(rid => S.profile.recurrents?.[rid]);
    $('#tools').innerHTML = `<button type="button" id="goToday">📍 Aujourd'hui</button><div class="seg mini" id="vue"><button type="button" class="${compact ? 'on' : ''}" data-v="compacte"><span class="vw">Vue c</span><span class="vn">C</span>ompacte</button><button type="button" class="${compact ? '' : 'on'}" data-v="complete"><span class="vw">Vue c</span><span class="vn">C</span>omplète<span class="vw"> (${cols} cases)</span></button></div>` +
      (skipped.length ? `<button type="button" id="restore">${skipped.length} récurrent(s) retiré(s) ce mois-ci · rétablir</button>` : '') +
      (ON ? `<span class="legend">${accList().map(a => `${accDot(a.id)}${esc(a.n)}`).join(' · ')} · ↔️ virement · ↻ récurrent</span>`
        : `<span class="legend">💳 carte · 💶 espèces · 🏧 retrait · 🏦 dépôt · ↻ récurrent</span>`);
    $('#vue').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      compact = b.dataset.v === 'compacte'; localStorage.setItem('budget-vue', b.dataset.v); draw();
    });
    $('#goToday').addEventListener('click', () => {
      if (k !== todayK()) { sessionStorage.setItem('budget-today', '1'); location.hash = `#/tableau/${todayK()}`; return; }
      scrollToToday();
    });
    $('#restore')?.addEventListener('click', () => restoreSheet(k, skipped));

    let rows = '';
    for (let d = 1; d <= nDays; d++) {
      const ops = byDay[d];
      const c = d % 2 ? 'g' : 'b';
      const iso = `${y}-${pad(m)}-${pad(d)}`;
      const future = iso > todayIso;
      let motifs = '', amts = '';
      if (compact) {
        const shown = ops.length <= VIS ? ops : ops.slice(0, VIS - 1);
        shown.forEach(o => { const [a, b] = cellHtml(o, future); motifs += a; amts += b; });
        if (ops.length > VIS) motifs += `<td class="c more" rowspan="2" data-more="${d}">+${ops.length - shown.length}<small>voir tout</small></td>`;
        else for (let i = ops.length; i < VIS; i++) { motifs += `<td class="c" data-day="${d}"></td>`; amts += `<td class="c amt" data-day="${d}"></td>`; }
      } else {
        for (let i = 0; i < cols; i++) {
          const o = ops[i];
          if (o) { const [a, b] = cellHtml(o, future); motifs += a; amts += b; }
          else { motifs += `<td class="c" data-day="${d}"></td>`; amts += `<td class="c amt" data-day="${d}"></td>`; }
        }
      }
      const t = totalsOf(ops);
      const dep = `<span class="${t.all.dep ? 'neg' : 'zero'}">${t.all.dep ? '−' + esc(money(t.all.dep)) : esc(money(0))}</span>`;
      const gain = `<span class="${t.all.gain ? 'pos' : 'zero'}">${t.all.gain ? '+' + esc(money(t.all.gain)) : esc(money(0))}</span>`;
      rows += `<tr class="motif ${iso === todayIso ? 'today' : ''}">` +
        (d === 1 && !compact && !narrow ? `<td class="mois" rowspan="${nDays * 2}">${esc(MOIS[m - 1].toUpperCase())}</td>` : '') +
        `<th class="day ${c}" rowspan="2" data-dayx="${d}"><span class="dn">${cap(JOURS[wday(y, m, d)])}</span><span class="dc">${JOURS_C[wday(y, m, d)]}</span><b>${d}</b></th><th class="lbl ${c}">Motif</th>${motifs}` +
        (compact
          ? `<td class="tot1 ${c}" title="Total dépenses le ${d}">${dep}</td></tr><tr class="mont"><th class="lbl ${c}">Montant</th>${amts}<td class="tot1 ${c}" title="Total entrées le ${d}">${gain}</td></tr>`
          : `<th class="tot ${c}">TOTAL DÉPENSES LE ${d}</th><th class="tot ${c}">TOTAL ENTRÉES LE ${d}</th></tr>` +
            `<tr class="mont"><th class="lbl ${c}">Montant</th>${amts}` +
            `<td class="tot v ${c} ${t.all.dep ? 'neg' : ''}">${esc(money(t.all.dep))}</td><td class="tot v ${c} ${t.all.gain ? 'pos' : ''}">${esc(money(t.all.gain))}</td></tr>`);
    }
    const tw = $('#tw'); const sx = tw.scrollLeft;
    const colgroup = compact ? `<colgroup><col class="w-day"><col class="w-lbl">${'<col>'.repeat(VIS)}<col class="w-tot"></colgroup>` : '';
    const head = compact ? `<thead><tr><th colspan="2"></th><th colspan="${VIS}" class="h-ops">Opérations (montants en €)</th><th class="tot1 h">Total<br>du jour</th></tr></thead>` : '';
    tw.innerHTML = `<table class="grid ${compact ? 'compact' : ''} ${narrow ? 'narrow' : ''} ${slid && !compact ? 'slid' : ''}">${colgroup}${head}<tbody>${rows}</tbody></table>`;
    tw.scrollLeft = compact ? 0 : sx;

    // récap du mois : Espèces | Compte | Total
    const t = totalsOf(list);
    const rc = recTotals(list);
    const cu = cumulBefore(k);
    const isStart = k === (S.profile.debut || '2027-01');
    const fin = { esp: cu.esp + t.esp.diff, cb: cu.cb + t.cb.diff };
    const nPv = list.filter(o => o.pr).length, nFut = list.filter(o => o.fut).length;
    const tPv = totalsOf(list.filter(o => o.pr), true), tFut = totalsOf(list.filter(o => o.fut), true);
    const tp = totalsOf(list, true);
    const finP = { esp: cu.esp + tp.esp.diff, cb: cu.cb + tp.cb.diff };
    const cell = v => `<td class="${cls(v)}">${esc(money(v))}</td>`;
    const depCell = v => `<td class="${v ? 'neg' : ''}">${esc(money(v))}</td>`;
    const gainCell = v => `<td class="${v ? 'pos' : ''}">${esc(money(v))}</td>`;
    const cumulRow = isStart && accOn()
      ? `<tr><th>Solde de départ<div class="note">Somme des soldes de départ de tes comptes (Réglages › Mes comptes).</div></th>${cell(cu.esp)}${cell(cu.cb)}${cell(cu.esp + cu.cb)}</tr>`
      : isStart
      ? `<tr><th>Solde de départ<div class="note">L'argent que tu avais au début. À remplir une seule fois.</div></th>
          <td><span class="pmw"><input inputmode="decimal" id="sEsp" value="${(S.profile.soldeEsp || 0) / 100}" aria-label="Solde de départ espèces"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></td>
          <td><span class="pmw"><input inputmode="decimal" id="sCpt" value="${(S.profile.soldeCpt || 0) / 100}" aria-label="Solde de départ compte"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></td>
          ${cell(cu.esp + cu.cb)}</tr>`
      : `<tr><th>Report des mois précédents</th>${cell(cu.esp)}${cell(cu.cb)}${cell(cu.esp + cu.cb)}</tr>`;
    $('#msum').innerHTML = `<table class="sum">
      <thead><tr><th style="text-align:left">TOTAL MOIS</th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead>
      <tbody>
        <tr><th>Pertes</th>${depCell(t.esp.dep)}${depCell(t.cb.dep)}${depCell(t.all.dep)}</tr>
        <tr><th>Gains</th>${gainCell(t.esp.gain)}${gainCell(t.cb.gain)}${gainCell(t.all.gain)}</tr>
        <tr class="hl"><th>Différence du mois</th>${cell(t.esp.diff)}${cell(t.cb.diff)}${cell(t.all.diff)}</tr>
        ${cumulRow}
        <tr class="final"><th>Solde fin de mois</th>${cell(fin.esp)}${cell(fin.cb)}${cell(fin.esp + fin.cb)}</tr>
        ${nPv ? `<tr class="pvrow"><th>🟡 Prévus (${nPv})<div class="note">Pas encore arrivés, pas comptés au-dessus.</div></th>${cell(tPv.esp.diff)}${cell(tPv.cb.diff)}${cell(tPv.all.diff)}</tr>` : ''}
        ${nFut ? `<tr class="pvrow fut"><th>↻ Récurrents à venir (${nFut})<div class="note">Comptés le jour où ils passent.</div></th>${cell(tFut.esp.diff)}${cell(tFut.cb.diff)}${cell(tFut.all.diff)}</tr>` : ''}
        ${nPv || nFut ? `<tr class="pvrow final"><th>Solde prévisionnel<div class="note">${nPv ? 'Si les prévus arrivent et que' : 'Quand'} les récurrents à venir passent.</div></th>${cell(finP.esp)}${cell(finP.cb)}${cell(finP.esp + finP.cb)}</tr>` : ''}
      </tbody></table>
      <table class="sum details">
      <thead><tr><th style="text-align:left">DÉTAILS</th><th>Espèces</th><th>Compte</th><th>Total</th></tr></thead>
      <tbody>
        <tr class="recrow"><th>↻ Total des récurrents<div class="note">Ceux déjà passés, compris dans les pertes et gains.</div></th>${cell(rc.esp)}${cell(rc.cb)}${cell(rc.esp + rc.cb)}</tr>
        <tr><th>🏧 Retraits<div class="note">Du compte vers les espèces.</div></th>${cell(t.ret)}${cell(-t.ret)}${cell(0)}</tr>
        <tr><th>🏦 Dépôts<div class="note">Des espèces vers le compte.</div></th>${cell(-t.depot)}${cell(t.depot)}${cell(0)}</tr>
        ${t.vir ? `<tr><th>↔️ Virements<div class="note">Entre deux comptes, ou deux caisses d'espèces.</div></th><td></td><td></td><td>${esc(money(t.vir))}</td></tr>` : ''}
      </tbody></table>
      ${accOn() ? `<div class="accsum"><b>Mes comptes, fin ${esc(kLabel(k).toLowerCase())}</b>${(() => { const b = accBalances(k); return accList().map(a => `<span>${accDot(a.id)}${esc(a.n)} <b class="${cls(b[a.id])}">${esc(money(b[a.id]))}</b></span>`).join(''); })()}</div>` : ''}
      <p class="sumnote">Les retraits et dépôts déplacent de l'argent entre le compte et les espèces : ils changent les colonnes Espèces et Compte (déjà pris en compte dans la différence du mois), jamais le total.</p>`;
    const bindSolde = (id, field) => {
      const el = $('#' + id); if (!el) return;
      el.addEventListener('change', () => {
        const v = parseAmount(el.value || '0');
        if (v == null) { toast('Montant non reconnu.'); el.value = (S.profile[field] || 0) / 100; return; }
        store.mergeProfile({ [field]: v });
      });
    };
    bindSolde('sEsp', 'soldeEsp'); bindSolde('sCpt', 'soldeCpt');

    // barre figée en bas : Pertes · Gains · Solde, détail au toucher
    const solde = fin.esp + fin.cb;
    $('#fabAdd').hidden = barOpen;
    $('#mbar').innerHTML = `
      <div class="mbar-detail" ${barOpen ? '' : 'hidden'}>
        <table><thead><tr><th></th><th>💶 Espèces</th><th>💳 Compte</th><th>Total</th></tr></thead><tbody>
          <tr><th>Pertes</th>${depCell(t.esp.dep)}${depCell(t.cb.dep)}${depCell(t.all.dep)}</tr>
          <tr><th>Gains</th>${gainCell(t.esp.gain)}${gainCell(t.cb.gain)}${gainCell(t.all.gain)}</tr>
          ${t.ret ? `<tr><th>Retraits</th>${cell(t.ret)}${cell(-t.ret)}${cell(0)}</tr>` : ''}
          ${t.depot ? `<tr><th>Dépôts</th>${cell(-t.depot)}${cell(t.depot)}${cell(0)}</tr>` : ''}
          <tr><th>Différence du mois</th>${cell(t.esp.diff)}${cell(t.cb.diff)}${cell(t.all.diff)}</tr>
          <tr><th>Cagnotte totale</th>${cell(fin.esp)}${cell(fin.cb)}${cell(solde)}</tr>
        </tbody></table>
      </div>
      ${nPv ? `<div class="mbar-pv">🟡 Prévisionnel : <b>${esc(money(finP.esp + finP.cb))}</b> · ${nPv} prévu${nPv > 1 ? 's' : ''}</div>` : ''}
      <button type="button" class="mbar-main" aria-expanded="${barOpen}">
        <span><small>Pertes</small><b class="${t.all.dep ? 'neg' : ''}">${esc(money(t.all.dep))}</b></span>
        <span><small>Gains</small><b class="${t.all.gain ? 'pos' : ''}">${esc(money(t.all.gain))}</b></span>
        <span><small>Différence du mois</small><b class="${cls(t.all.diff)}">${esc(money(t.all.diff))}</b></span>
        <span><small>Cagnotte totale</small><b class="${cls(solde)}">${esc(money(solde))}</b></span>
        <i>${barOpen ? '▾' : '▴'}</i>
      </button>`;
    $('#mbar .mbar-main').addEventListener('click', () => { barOpen = !barOpen; draw(); });
    $('#fabAdd').style.bottom = `${$('#mbar').offsetHeight + 12}px`;   // toujours juste au-dessus de la barre du bas
  }

  // vue complète : quand on glisse vers la droite, « LE 12 » devient « 12 » pour laisser la place aux cases
  $('#tw').addEventListener('scroll', () => {
    const tw = $('#tw'), tb = tw.querySelector('table.grid'); if (!tb || compact) return;
    const want = slid ? tw.scrollLeft > 4 : tw.scrollLeft > 40;
    if (want === slid) return;
    const day = tb.querySelector('.day'); const w0 = day.offsetWidth;
    slid = want; tb.classList.toggle('slid', slid);
    const dw = w0 - day.offsetWidth;          // la colonne a rétréci (ou grandi) de dw pixels
    if (slid) tw.scrollLeft = Math.max(5, tw.scrollLeft - dw);   // on compense pour que les cases ne sautent pas
  }, { passive: true });
  $('#tw').addEventListener('click', e => {
    const dayTh = e.target.closest('[data-dayx]');
    if (dayTh) return daySheet(k, Number(dayTh.dataset.dayx));
    const td = e.target.closest('td.c'); if (!td) return;
    if (td.dataset.more) return daySheet(k, Number(td.dataset.more));
    if (td.dataset.day) return opSheet({ k, day: Number(td.dataset.day) });
    const id = td.dataset.id;
    if (id.startsWith('r:')) return recOccurrenceSheet(k, id.slice(2));
    const op = S.months[k]?.ops?.[id]; if (op) opSheet({ k, id, op });
  });
  function scrollToToday() {
    const tr = $('#tw tr.today'); if (!tr) return;
    const y0 = tr.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2 + 30;
    window.scrollTo({ top: Math.max(0, y0), behavior: 'smooth' });
    $('#tw').scrollTo({ left: 0, behavior: 'smooth' });
    [tr, tr.nextElementSibling].forEach(r => { r?.classList.remove('flash'); void r?.offsetWidth; r?.classList.add('flash'); });
  }
  draw();
  if (sessionStorage.getItem('budget-today')) { sessionStorage.removeItem('budget-today'); setTimeout(scrollToToday, 60); }
  const focus = sessionStorage.getItem('budget-focus');
  if (focus) {
    sessionStorage.removeItem('budget-focus');
    setTimeout(() => {
      const f = JSON.parse(focus);
      const cells = $$(`#tw td.c[data-id="${CSS.escape(f.id)}"]`);
      const row = $(`#tw th.day[data-dayx="${f.j}"]`)?.parentElement;
      const target = cells[0] || row; if (!target) return;
      const y0 = target.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2 + 30;
      window.scrollTo({ top: Math.max(0, y0) });
      if (cells[0]) { const tw = $('#tw'); const r = cells[0].getBoundingClientRect(); tw.scrollLeft += r.left - tw.getBoundingClientRect().left - tw.clientWidth / 2 + r.width / 2; }
      const fl = cells.length ? cells : [row, row?.nextElementSibling];
      fl.forEach(c => c?.classList.add('flash1'));
      setTimeout(() => fl.forEach(c => c?.classList.remove('flash1')), 2400);
    }, 80);
  }
  // si la fenêtre change de taille (rotation du téléphone, fenêtre agrandie), on recalcule le nombre de cases
  let rz;
  const onResize = () => { clearTimeout(rz); rz = setTimeout(() => { if (!$('#tw')) return window.removeEventListener('resize', onResize); if ((compact && visFor() !== VIS) || (!compact && isNarrow() !== lastNarrow)) draw(); }, 150); };
  window.addEventListener('resize', onResize);
  return () => { if (document.activeElement?.closest?.('#msum input')) return; draw(); };
}

/* ---------- fenêtre : toutes les opérations d'un jour ---------- */
function daySheet(k, d) {
  const [y, m] = kParts(k);
  const ops = monthOps(k).filter(o => o.j === d);
  const t = totalsOf(ops);
  const date = new Date(y, m - 1, d);
  openSheet(`<h2>${esc(JOURS[date.getDay()])} ${d} ${esc(MOIS[m - 1].toLowerCase())}</h2>
    <div class="sub">Dépenses <b class="neg">${esc(money(t.all.dep))}</b> · Entrées <b class="pos">${esc(money(t.all.gain))}</b></div>
    <div class="card" style="margin:0"><div class="list">${ops.length ? ops.map(o => `<button type="button" class="item rowbtn" data-id="${esc(o.id)}">
      <span class="main"><span class="t">${o.pr ? '🟡 ' : ''}${o.kind === 'rec' ? '↻ ' : ''}${esc(o.m || 'Sans motif')}</span><span class="s">${o.pr ? 'Prévu · ' : ''}${esc(opWhere(o))}${o.t ? ' · ' + esc(o.t) : ''}</span></span>
      <span class="amt ${MOVE(o.p) ? 'ret' : cls(o.v)}">${esc(MOVE(o.p) ? money(o.v) : signed(o.v))}</span></button>`).join('') : '<div class="empty">Aucune opération ce jour-là.</div>'}</div></div>
    <button class="btn primary" id="dAdd">+ Ajouter une opération ce jour</button>
    <button class="btn" data-close>Fermer</button>`, p => {
    $('#dAdd', p).addEventListener('click', () => opSheet({ k, day: d }));
    $$('[data-id]', p).forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.id;
      if (id.startsWith('r:')) return recOccurrenceSheet(k, id.slice(2));
      const op = S.months[k]?.ops?.[id]; if (op) opSheet({ k, id, op });
    }));
  });
}


function restoreSheet(k, rids) {
  openSheet(`<h2>Récurrents retirés en ${esc(kLabel(k))}</h2>
    <div class="stack">${rids.map(rid => { const r = S.profile.recurrents[rid]; return `<div class="item"><div class="main"><div class="t">${esc(r.m)}</div><div class="s">${esc(signed(r.v))} · ${TAG[r.p]}</div></div><button class="btn small" data-r="${esc(rid)}">Rétablir</button></div>`; }).join('')}</div>
    <button class="btn" data-close>Fermer</button>`, p => {
    $$('[data-r]', p).forEach(b => b.addEventListener('click', () => { store.mergeMonth(k, { skip: { [b.dataset.r]: DEL } }); closeSheet(); toast('Rétabli pour ce mois.'); }));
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
  const SENS = fromRec ? [[-1, '− Dépense'], [1, '+ Gain']] : [[-1, '− Dépense'], [1, '+ Gain'], ['ret', '🏧 Retrait'], ['depot', '🏦 Dépôt']].concat(ON ? [['vir', '↔️ Virement']] : []);
  openSheet(`<h2>${isNew ? (fromRec ? 'Modifier pour ce mois-ci seulement' : 'Ajouter') : 'Modifier'}</h2>
    <div class="form">
      <div class="mm"><input id="fM" type="text" value="${esc(o.m)}" placeholder="Motif" aria-label="Motif"><input id="fV" type="text" inputmode="decimal" value="${o.v ? esc((Math.abs(o.v) / 100).toFixed(2).replace('.', ',')) : ''}" placeholder="Montant €" aria-label="Montant"></div>
      ${segHtml('fs', SENS, MOVE(o.p) ? o.p : o.v > 0 ? 1 : -1, fromRec ? 'sens' : ON ? 'sens five' : 'sens four')}
      ${ON ? payHtml('fp', MOVE(o.p) ? null : (id || fromRec) ? o.p : null, MOVE(o.p) ? null : o.a) : segHtml('fp', [['cb', '💳 Carte bancaire'], ['esp', '💶 Espèces']], MOVE(o.p) ? (localStorage.getItem('budget-mode') || 'cb') : o.p)}
      ${ON && !fromRec ? moveHtml('f') : ''}
      ${segHtml('fq', [['now', "📅 Aujourd'hui"], ['other', '🗓️ Autre date']], wasToday ? 'now' : 'other')}
      <div class="other" id="fOther" ${wasToday ? 'hidden' : ''}>
        <div class="drow"><span class="quick"><button type="button" data-back="1">Hier</button><button type="button" data-back="2">Avant-hier</button><button type="button" data-back="-1">Demain</button></span><input type="date" id="fD" aria-label="Date" value="${dateVal}"></div>
      </div>
      <div class="flags"><input type="time" id="fT" aria-label="Heure" value="${esc(o.t || '')}" ${wasToday ? 'hidden' : ''}>
        ${fromRec ? '' : `<label class="chip pv" title="Prévu : pas encore arrivé, ne compte pas dans les totaux"><input type="checkbox" id="fPr" ${o.pr ? 'checked' : ''}>🟡 Prévu</label>`}
        <label class="chip" title="Épingler sur l'accueil"><input type="checkbox" id="fS" ${o.s ? 'checked' : ''}>⭐ Épingler</label></div>
      <div class="err" id="fErr"></div>
    </div>
    ${o.pr && !isNew ? '<button class="btn confirm" id="fOkPr">✓ C\'est arrivé : le compter</button>' : ''}
    <div class="btnrow"><button class="btn" data-close>Annuler</button>${isNew ? '' : '<button class="btn danger" id="fDel">Supprimer</button>'}<button class="btn primary" id="fSave">Enregistrer</button></div>`, p => {
    const fpEl = $('[data-seg="fp"]', p);
    let lastKind = null;
    const showKind = v => {
      fpEl.hidden = MOVE(v);
      if (mv) { $('#fMv', p).hidden = !MOVE(v); if (MOVE(v) && v !== lastKind && (v !== mv.kind() || !mv.f.get())) mv.preset(v); }
      lastKind = v;
    };
    const fs = bindSeg(p, 'fs', showKind), fp = bindSeg(p, 'fp');
    const mv = ON && !fromRec ? bindMove(p, 'f', () => { fs.set(mv.kind()); lastKind = mv.kind(); }) : null;
    if (mv && MOVE(o.p)) { mv.preset(o.p, id ? accOf(o) : null, id ? accTo(o) : null); lastKind = o.p; }
    showKind(fs.get());
    // date : « Aujourd'hui » ou « Autre date », comme sur l'accueil
    const fq = bindSeg(p, 'fq', v => {
      $('#fOther', p).hidden = v !== 'other'; $('#fT', p).hidden = v !== 'other';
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
      if (ON) {
        if (mv && isRet) { nop.p = mv.kind(); nop.a = mv.f.get(); nop.b = mv.t.get(); }
        else { Object.assign(nop, payGet(fp)); nop.b = DEL; }
      }
      const nid = id || newId();
      if (id && nk !== k) delOp(k, id);
      setOp(nk, nid, nop);
      if (fromRec) store.mergeMonth(k, { skip: { [fromRec]: true } });
      closeSheet();
      toast(isNew ? 'Ajouté.' : 'Modifié.');
    });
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
  openSheet(`<h2>↻ ${esc(r.m)}</h2><div class="sub">${esc(signed(r.v))} · ${esc(opWhere(r))} · le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())}</div>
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
function viewRecurrents(app) {
  app.innerHTML = `<div data-view="rec">${topBar('Dépenses récurrentes')}
    <div class="page rec-grid">
      <div class="card"><h2>Ajouter un récurrent</h2>
        <p>Abonnement, loyer, salaire… Il s'ajoute tout seul aux mois concernés, à partir du mois choisi.</p>
        <div class="form" id="recForm">
          <label>Motif<input id="rM" type="text" placeholder="Ex : Netflix"></label>
          <div class="row"><label>Montant<input id="rV" type="text" inputmode="decimal" placeholder="0,00"></label>
            <label>Le … de chaque mois<input id="rJ" type="number" min="1" max="31" inputmode="numeric" value="1"></label></div>
          ${segHtml('rs', [[-1, '− Dépense'], [1, '+ Gain']], -1, 'sens')}
          ${payHtml('rp', accOn() ? null : 'cb')}
          ${freqHtml('rF', 1)}
          <label>À partir de</label>${mpHtml('rD', todayK() < (S.profile.debut || '2027-01') ? S.profile.debut : todayK())}
          <label class="star"><input type="checkbox" id="rS"> ⭐ Épingler dans « À venir » sur l'accueil</label>
          <div class="err" id="rErr"></div>
          <button class="btn primary" id="rAdd" type="button">Ajouter</button>
        </div>
      </div>
      <div class="card"><h2>En cours</h2><div class="list" id="recOn"></div></div>
      <div class="card"><h2>Terminés</h2><p>Ils restent visibles dans les mois où ils comptaient.</p><div class="list" id="recOff"></div></div>
    </div></div>`;
  const [from, to] = monthRange();
  const rs = bindSeg(app, 'rs'), rp = bindSeg(app, 'rp');
  $('#rAdd').addEventListener('click', () => {
    const a = parseAmount($('#rV').value);
    const j = Math.min(31, Math.max(1, parseInt($('#rJ').value, 10) || 1));
    if (!$('#rM').value.trim()) return void ($('#rErr').textContent = 'Indique un motif.');
    if (a == null || a === 0) return void ($('#rErr').textContent = 'Indique un montant, ex : 13,49');
    const id = newId();
    store.mergeProfile({ recurrents: { [id]: { m: $('#rM').value.trim(), v: Math.abs(a) * Number(rs.get()), ...payGet(rp), j, debut: $('#rD').value, fin: null, f: freqGet($('#rF')), s: $('#rS').checked } } });
    $('#rM').value = ''; $('#rV').value = ''; $('#rErr').textContent = ''; $('#rS').checked = false; $('#rF').parentElement.outerHTML = freqHtml('rF', 1);
    toast('Récurrent ajouté.');
  });

  function draw() {
    const all = Object.entries(S.profile.recurrents || {});
    const t = todayK();
    const on = all.filter(([, r]) => !r.fin || r.fin >= t).sort((a, b) => a[1].j - b[1].j);
    const off = all.filter(([, r]) => r.fin && r.fin < t);
    const line = ([id, r], ended) => `<div class="item"><div class="main"><div class="t">${r.s ? '⭐ ' : ''}${esc(r.m)}</div>
      <div class="s">${accOn() ? accDot(accOf(r)) + esc(accName(accOf(r))) : TAG[r.p]} le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())} · ${ended || r.fin ? `${esc(kShort(r.debut))} → ${esc(kShort(r.fin))}` : `depuis ${esc(kShort(r.debut))}`}</div></div>
      <div class="amt ${cls(r.v)}">${esc(signed(r.v))}</div>
      <button class="btn small" data-act="${ended ? 'resume' : 'edit'}" data-id="${esc(id)}">${ended ? 'Reprendre' : 'Gérer'}</button></div>`;
    $('#recOn').innerHTML = on.length ? on.map(x => line(x, false)).join('') : '<div class="empty">Aucun pour le moment.</div>';
    $('#recOff').innerHTML = off.length ? off.map(x => line(x, true)).join('') : '<div class="empty">Aucun.</div>';
  }
  app.addEventListener('click', e => {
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

function recManageSheet(id, r) {
  const [from, to] = monthRange();
  const t = todayK();
  const startDefault = r.debut > t ? r.debut : t;
  openSheet(`<h2>${esc(r.m)}</h2><div class="sub">${esc(signed(r.v))} · ${esc(opWhere(r))} · le ${r.j} · ${esc(freqLabel(r.f).toLowerCase())} · depuis ${esc(kShort(r.debut))}</div>
    <label class="star card" style="margin:0"><input type="checkbox" id="eS" ${r.s ? 'checked' : ''}> ⭐ Épingler dans « À venir » sur l'accueil</label>
    <div class="card"><h2>Modifier</h2>
      <div class="form">
        <label>Motif<input id="eM" type="text" value="${esc(r.m)}"></label>
        <div class="row"><label>Montant<input id="eV" type="text" inputmode="decimal" value="${esc((Math.abs(r.v) / 100).toFixed(2).replace('.', ','))}"></label>
          <label>Le … du mois<input id="eJ" type="number" min="1" max="31" value="${r.j}"></label></div>
        ${segHtml('es', [[-1, '− Dépense'], [1, '+ Gain']], r.v > 0 ? 1 : -1, 'sens')}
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
  const y = /^\d{4}$/.test(arg || '') ? Number(arg) : Number(todayK().slice(0, 4));
  app.innerHTML = `<div data-view="recap">${topBar('Récap ' + y)}
    <div class="monthbar"><div class="yearnav"><a href="#/recap/${y - 1}">‹ ${y - 1}</a><span class="y">${y}</span><a href="#/recap/${y + 1}">${y + 1} ›</a></div></div>
    <div class="page wide"><div id="rc"></div><button class="btn" id="xlsBtn" style="width:100%;margin-top:14px">⬇︎ Exporter ${y} en Excel</button></div></div>`;
  $('#xlsBtn').addEventListener('click', exportBtn(y));
  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = c => nf2.format((c || 0) / 100);
  const dep = v => `<td class="${v ? 'neg' : ''}">${esc(num(v))}</td>`;
  const gain = v => `<td class="${v ? 'pos' : ''}">${esc(num(v))}</td>`;
  const dif = v => `<td class="${cls(v)}">${esc(num(v))}</td>`;
  const trio = (x, grp) => `<td class="grp ${x.gain ? 'pos' : ''}">${esc(num(x.gain))}</td>${dep(x.dep)}${dif(x.diff)}`;

  // carte d'un mois (téléphone)
  const card = (title, link, t, fin) => (link && !t.all.gain && !t.all.dep && !t.ret && !t.depot)
    ? `<a class="mempty" href="${link}"><span>${esc(title)}</span><span>aucune opération · solde ${esc(money(fin.esp + fin.cb))} ›</span></a>`
    : `<div class="mcard">
      <div class="mh">${link ? `<a href="${link}">${esc(title)} ›</a>` : `<b>${esc(title)}</b>`}
        ${fin ? `<span>Solde <b class="${cls(fin.esp + fin.cb)}">${esc(money(fin.esp + fin.cb))}</b></span>` : ''}</div>
      <table class="mini"><thead><tr><th></th><th>Gains</th><th>Dépenses</th><th>Diff.</th></tr></thead><tbody>
        <tr><th>💶 Espèces</th>${gain(t.esp.gain)}${dep(t.esp.dep)}${dif(t.esp.diff)}</tr>
        <tr><th>💳 Compte</th>${gain(t.cb.gain)}${dep(t.cb.dep)}${dif(t.cb.diff)}</tr>
        <tr class="t"><th>Total</th>${gain(t.all.gain)}${dep(t.all.dep)}${dif(t.all.diff)}</tr>
      </tbody></table>
      ${t.ret || t.depot || fin ? `<div class="ms">${t.ret || t.depot ? `${t.ret ? `🏧 Retraits : ${esc(money(t.ret))}` : ''}${t.ret && t.depot ? ' · ' : ''}${t.depot ? `🏦 Dépôts : ${esc(money(t.depot))}` : ''} (déjà comptés dans les diff.)` : ''}${(t.ret || t.depot) && fin ? '<br>' : ''}${fin ? `Fin de mois : espèces <b class="${cls(fin.esp)}">${esc(money(fin.esp))}</b> · compte <b class="${cls(fin.cb)}">${esc(money(fin.cb))}</b>` : ''}</div>` : ''}
    </div>`;

  function draw() {
    let rows = '', cards = '';
    const tot = { esp: { dep: 0, gain: 0, diff: 0 }, cb: { dep: 0, gain: 0, diff: 0 }, all: { dep: 0, gain: 0, diff: 0 }, ret: 0, depot: 0 };
    let lastFin = null, lastK = null, firstK = null, diffP = 0;
    const debut = S.profile.debut || '2027-01';
    for (let m = 1; m <= 12; m++) {
      const k = mkey(y, m);
      const t = totalsOf(monthOps(k));
      for (const x of ['esp', 'cb', 'all']) for (const f of ['dep', 'gain', 'diff']) tot[x][f] += t[x][f];
      tot.ret += t.ret; tot.depot += t.depot;
      const cu = cumulBefore(k);
      const fin = { esp: cu.esp + t.esp.diff, cb: cu.cb + t.cb.diff };
      if (k >= debut && k <= todayK()) { lastFin = fin; lastK = k; if (!firstK) firstK = k; diffP += t.all.diff; }
      rows += `<tr class="${k === todayK() ? 'now' : ''}"><th><a href="#/tableau/${k}">${MOIS[m - 1]}</a></th>${trio(t.esp)}${trio(t.cb)}${trio(t.all)}<td class="grp ret">${esc(num(t.ret))}</td><td class="ret">${esc(num(t.depot))}</td>
        <td class="grp ${cls(fin.esp)}">${esc(num(fin.esp))}</td>${dif(fin.cb)}<td class="${cls(fin.esp + fin.cb)}"><b>${esc(num(fin.esp + fin.cb))}</b></td></tr>`;
      cards += card(MOIS[m - 1], `#/tableau/${k}`, t, fin);
    }
    const lf = lastFin || cumulBefore(mkey(y, 1));
    // explication simple : solde final = argent du départ + ce qui a été gagné (ou perdu) sur la période
    const explain = () => {
      if (!lastFin) return '';
      const st = cumulBefore(firstK), start = st.esp + st.cb, end = lf.esp + lf.cb;
      const yearDiff = tot.all.diff;
      if (!start && diffP === yearDiff) return '';
      const from = firstK === debut ? `ton point de départ en ${kLabel(debut).toLowerCase()}` : `ce que tu avais fin ${y - 1}`;
      const per = lastK === mkey(y, 12) && firstK === mkey(y, 1) ? `en ${y}` : `de ${MOIS[kParts(firstK)[1] - 1].toLowerCase()} à ${MOIS[kParts(lastK)[1] - 1].toLowerCase()} ${y}`;
      const won = diffP >= 0 ? `${esc(money(diffP))} gagnés ${per}` : `${esc(money(-diffP))} dépensés en plus ${per}`;
      const later = yearDiff !== diffP ? `<br>La différence de l'année (${esc(money(yearDiff))}) compte aussi les mois à venir déjà remplis (récurrents, dates futures).` : '';
      return `<div class="explain">ℹ️ <b>Pourquoi le total n'est pas égal à la différence de l'année ?</b><br>
        Le total compte aussi l'argent que tu avais avant : ${esc(money(start))} (${esc(from)}) ${diffP >= 0 ? '+' : '−'} ${won} = <b>${esc(money(end))}</b>.${later}</div>`;
    };
    $('#rc').innerHTML = `
      <div class="kpis ${accOn() ? 'tap' : ''}">
        <${accOn() ? 'button type="button" data-kp="esp"' : 'div'} class="kpi"><div class="k">💶 Espèces</div><div class="v ${cls(lf.esp)}">${esc(money(lf.esp))}</div></${accOn() ? 'button' : 'div'}>
        <${accOn() ? 'button type="button" data-kp="cb"' : 'div'} class="kpi"><div class="k">💳 Compte</div><div class="v ${cls(lf.cb)}">${esc(money(lf.cb))}</div></${accOn() ? 'button' : 'div'}>
        <${accOn() ? 'button type="button" data-kp="all"' : 'div'} class="kpi"><div class="k">Total</div><div class="v ${cls(lf.esp + lf.cb)}">${esc(money(lf.esp + lf.cb))}</div></${accOn() ? 'button' : 'div'}>
      </div>
      <p class="hint">Soldes ${y === Number(todayK().slice(0, 4)) ? 'à ce jour (fin du mois en cours)' : 'en fin d\'année'}. Montants en euros.${accOn() ? ' Touche un solde pour le détail par compte.' : ''}</p>
      ${explain()}
      <div class="recapwrap desk"><table class="recap">
        <colgroup><col class="cm">${'<col>'.repeat(14)}</colgroup>
        <thead><tr><th rowspan="2">Mois</th><th colspan="3" class="grp">💶 Espèces</th><th colspan="3" class="grp">💳 Compte</th><th colspan="3" class="grp">Total</th><th rowspan="2" class="grp">🏧 Retraits</th><th rowspan="2">🏦 Dépôts</th><th colspan="3" class="grp">Solde fin de mois</th></tr>
        <tr><th class="grp">Gains</th><th>Dépenses</th><th>Diff.</th><th class="grp">Gains</th><th>Dépenses</th><th>Diff.</th><th class="grp">Gains</th><th>Dépenses</th><th>Diff.</th><th class="grp">Espèces</th><th>Compte</th><th>Total</th></tr></thead>
        <tbody>${rows}<tr class="total"><th>Année ${y}</th>${trio(tot.esp)}${trio(tot.cb)}${trio(tot.all)}<td class="grp ret">${esc(num(tot.ret))}</td><td class="ret">${esc(num(tot.depot))}</td><td class="grp ${cls(lf.esp)}">${esc(num(lf.esp))}</td>${dif(lf.cb)}<td class="${cls(lf.esp + lf.cb)}"><b>${esc(num(lf.esp + lf.cb))}</b></td></tr></tbody>
      </table></div>
      <div class="cards mob">${card('Année ' + y, '', tot, lf)}${cards}</div>`;
    const endK = lastK || prevK(mkey(y, 1));
    $$('#rc [data-kp]').forEach(b => b.addEventListener('click', () => accDetailSheet(endK, b.dataset.kp)));
  }
  draw();
  return draw;
}

// récap : détail des soldes par compte à la fin du mois endK
function accDetailSheet(endK, focus) {
  const bal = accBalances(endK), l = accList();
  const grp = (title, list) => { const sum = list.reduce((x, a) => x + bal[a.id], 0); return `<div class="card" style="margin:0"><h2>${title} <b class="${cls(sum)}" style="float:right">${esc(money(sum))}</b></h2><div class="list">${list.map(a => `<button type="button" class="item rowbtn" data-acc="${esc(a.id)}"><span class="main"><span class="t">${accDot(a.id)}${esc(a.n)}</span></span><span class="amt ${cls(bal[a.id])}">${esc(money(bal[a.id]))}</span></button>`).join('') || '<div class="empty">Aucun compte.</div>'}</div></div>`; };
  const banks = l.filter(a => !a.e), cash = l.filter(a => a.e);
  const parts = { cb: grp('💳 Banque', banks), esp: grp('💶 Espèces', cash) };
  const order = focus === 'esp' ? ['esp', 'cb'] : ['cb', 'esp'];
  const total = l.reduce((x, a) => x + bal[a.id], 0);
  openSheet(`<h2>Détail par compte</h2><div class="sub">Fin ${esc(kLabel(endK).toLowerCase())} · total <b class="${cls(total)}">${esc(money(total))}</b></div>
    <div class="stack">${order.map(x => parts[x]).join('')}</div><button class="btn" data-close>Fermer</button>`, p => {
    $$('[data-acc]', p).forEach(b => b.addEventListener('click', () => accSheet(b.dataset.acc, endK)));
  });
}

/* =========================================================
   Export Excel (même présentation que le tableau d'origine)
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
  wb.creator = 'Mon budget';
  const C = { slate: 'FFD6DCE4', green: 'FFE2EFDA', blue: 'FFDDEBF7', red: 'FFC00000', pos: 'FF00B050', ret: 'FF44546A', grey: 'FFF1F4F8' };
  const EUR = '#,##0.00\\ "€";-#,##0.00\\ "€"';
  const thin = { style: 'thin', color: { argb: 'FFB4BCC8' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const colorOf = v => (v < 0 ? C.red : v > 0 ? C.pos : undefined);
  const setMoney = (cell, cents, forceColor) => {
    cell.value = (cents || 0) / 100; cell.numFmt = EUR;
    const col = forceColor || colorOf(cents);
    const f = { ...(cell.font || {}) }; delete f.color; if (col) f.color = { argb: col };
    cell.font = f;
  };

  for (let m = 1; m <= 12; m++) {
    const k = mkey(y, m);
    const ws = wb.addWorksheet(`${MOIS[m - 1]} ${y}`, { views: [{ state: 'frozen', xSplit: 3 }] });
    const nDays = daysIn(y, m);
    const list = monthOps(k);
    const byDay = Array.from({ length: nDays + 1 }, () => []);
    list.forEach(o => { if (o.j >= 1 && o.j <= nDays) byDay[o.j].push(o); });
    const cols = Math.max((S.months[k] || {}).cols || DEFAULT_COLS, ...byDay.map(a => a.length));
    const first = 4, totD = first + cols, totE = totD + 1;
    ws.getColumn(1).width = 11; ws.getColumn(2).width = 9; ws.getColumn(3).width = 10;
    for (let c = first; c < totD; c++) ws.getColumn(c).width = 20;
    ws.getColumn(totD).width = 22; ws.getColumn(totE).width = 22;

    ws.mergeCells(1, 1, nDays * 2, 1);
    const a1 = ws.getCell(1, 1);
    a1.value = MOIS[m - 1].toUpperCase();
    a1.font = { size: 48 }; a1.alignment = { textRotation: 90, vertical: 'middle', horizontal: 'center' };
    a1.fill = fill(C.slate); a1.border = border;

    for (let d = 1; d <= nDays; d++) {
      const r = d * 2 - 1, bg = fill(d % 2 ? C.green : C.blue);
      ws.mergeCells(r, 2, r + 1, 2);
      const b = ws.getCell(r, 2); b.value = `${cap(JOURS[wday(y, m, d)])} ${d}`; b.fill = bg; b.border = border; b.alignment = { vertical: 'middle', horizontal: 'center' };
      [['Motif', r], ['Montant', r + 1]].forEach(([txt, rr]) => { const c = ws.getCell(rr, 3); c.value = txt; c.fill = bg; c.border = border; c.alignment = { horizontal: 'center' }; });
      for (let i = 0; i < cols; i++) {
        const o = byDay[d][i];
        const cm = ws.getCell(r, first + i), cv = ws.getCell(r + 1, first + i);
        cm.border = border; cv.border = border; cv.numFmt = EUR;
        if (!o) continue;
        cm.value = `${TAG[o.p] || ''} ${o.kind === 'rec' ? '↻ ' : ''}${o.m || ''}${o.pr ? ' (prévu)' : ''}`.trim();
        if (o.pr) { cm.fill = fill('FFFFF2CC'); cv.fill = fill('FFFFF2CC'); }
        setMoney(cv, o.v, MOVE(o.p) ? C.ret : undefined);
        cv.alignment = { horizontal: 'right' };
      }
      const t = totalsOf(byDay[d]);
      const hd = ws.getCell(r, totD), he = ws.getCell(r, totE), vd = ws.getCell(r + 1, totD), ve = ws.getCell(r + 1, totE);
      hd.value = `TOTAL DEPENSES LE ${d}`; he.value = `TOTAL ENTREES LE ${d}`;
      [hd, he, vd, ve].forEach(c => { c.fill = bg; c.border = border; c.alignment = { horizontal: 'center' }; });
      setMoney(vd, t.all.dep, t.all.dep ? C.red : undefined); setMoney(ve, t.all.gain);
    }

    // récap du mois : Espèces | Compte | Total
    const t = totalsOf(list), cu = cumulBefore(k), rc = recTotals(list);
    const isStart = k === (S.profile.debut || '2027-01');
    const fin = { esp: cu.esp + t.esp.diff, cb: cu.cb + t.cb.diff };
    const L = totD - 1, base = nDays * 2 + 2;
    const rowsSum = [
      ['TOTAL MOIS', 'Espèces', 'Compte', 'Total'],
      ['Pertes', [t.esp.dep, C.red], [t.cb.dep, C.red], [t.all.dep, C.red]],
      ['Gains', t.esp.gain, t.cb.gain, t.all.gain],
      ['Total des récurrents (déjà compris)', rc.esp, rc.cb, rc.esp + rc.cb],
      ['Retraits (compte → espèces)', t.ret, -t.ret, 0],
      ['Dépôts (espèces → compte)', -t.depot, t.depot, 0],
      ['Différence du mois', t.esp.diff, t.cb.diff, t.all.diff],
      [isStart ? 'Solde de départ' : 'Report des mois précédents', cu.esp, cu.cb, cu.esp + cu.cb],
      ['Solde fin de mois', fin.esp, fin.cb, fin.esp + fin.cb]
    ];
    rowsSum.forEach((row, i) => {
      row.forEach((val, j) => {
        const c = ws.getCell(base + i, L + j);
        c.border = border;
        if (i === 0 || j === 0) { c.value = val; c.font = { bold: true }; if (i === 0) c.fill = fill(C.slate); return; }
        if (Array.isArray(val)) setMoney(c, val[0], val[0] ? val[1] : undefined); else setMoney(c, val);
        if (i === rowsSum.length - 1) { c.font = { ...c.font, bold: true }; c.fill = fill(C.grey); }
      });
    });
  }

  // feuille Récap
  const rs = wb.addWorksheet(`Récap ${y}`, { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] });
  const head1 = ['Mois', 'Espèces', '', '', 'Compte', '', '', 'Total', '', '', 'Retraits', 'Dépôts', 'Solde fin de mois', '', ''];
  const head2 = ['', 'Gains', 'Dépenses', 'Diff.', 'Gains', 'Dépenses', 'Diff.', 'Gains', 'Dépenses', 'Diff.', 'compte → espèces', 'espèces → compte', 'Espèces', 'Compte', 'Total'];
  rs.addRow(head1); rs.addRow(head2);
  [[1, 1, 2, 1], [1, 2, 1, 4], [1, 5, 1, 7], [1, 8, 1, 10], [1, 13, 1, 15]].forEach(([r1, c1, r2, c2]) => rs.mergeCells(r1, c1, r2, c2));
  [1, 2].forEach(r => rs.getRow(r).eachCell({ includeEmpty: true }, c => { c.font = { bold: true }; c.fill = fill(C.slate); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = border; }));
  rs.getColumn(1).width = 14; for (let c = 2; c <= 15; c++) rs.getColumn(c).width = 13;
  const tot = { esp: { dep: 0, gain: 0, diff: 0 }, cb: { dep: 0, gain: 0, diff: 0 }, all: { dep: 0, gain: 0, diff: 0 }, ret: 0, depot: 0 };
  for (let m = 1; m <= 12; m++) {
    const k = mkey(y, m), t = totalsOf(monthOps(k)), cu = cumulBefore(k);
    const fin = { esp: cu.esp + t.esp.diff, cb: cu.cb + t.cb.diff };
    for (const x of ['esp', 'cb', 'all']) for (const f of ['dep', 'gain', 'diff']) tot[x][f] += t[x][f];
    tot.ret += t.ret; tot.depot += t.depot;
    const vals = [t.esp.gain, t.esp.dep, t.esp.diff, t.cb.gain, t.cb.dep, t.cb.diff, t.all.gain, t.all.dep, t.all.diff, t.ret, t.depot, fin.esp, fin.cb, fin.esp + fin.cb];
    const row = rs.addRow([MOIS[m - 1]]);
    vals.forEach((v, i) => { const c = row.getCell(i + 2); setMoney(c, v, i === 9 || i === 10 ? C.ret : ([1, 4, 7].includes(i) && v ? C.red : undefined)); c.border = border; });
    row.getCell(1).border = border; row.getCell(1).font = { bold: true };
  }
  const tv = [tot.esp.gain, tot.esp.dep, tot.esp.diff, tot.cb.gain, tot.cb.dep, tot.cb.diff, tot.all.gain, tot.all.dep, tot.all.diff, tot.ret, tot.depot];
  const colFor = (i, v) => i === 9 || i === 10 ? C.ret : ([1, 4, 7].includes(i) ? (v ? C.red : undefined) : undefined);
  const tr = rs.addRow([`Année ${y}`]);
  tv.forEach((v, i) => { const c = tr.getCell(i + 2); setMoney(c, v, colFor(i, v)); c.font = { ...c.font, bold: true }; c.fill = fill(C.grey); c.border = border; });
  tr.getCell(1).font = { bold: true }; tr.getCell(1).fill = fill(C.grey); tr.getCell(1).border = border;

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `Mon budget ${y}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`Fichier « Mon budget ${y}.xlsx » téléchargé.`);
}
function exportBtn(y) {
  return async () => { try { await exportExcel(y); } catch (e) { console.error(e); toast("L'export n'a pas marché : " + e.message); } };
}

/* =========================================================
   Import d'un tableau Excel (modèle « un onglet par mois, LE 1 à LE 31, lignes Motif / Montant »)
   ========================================================= */
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// valeur lisible d'une cellule ExcelJS : nombre, texte, résultat d'une formule, texte enrichi…
function xv(cell) {
  let v = cell && cell.value;
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) v = v.result;
    else if (v.richText) v = v.richText.map(r => r.text).join('');
    else if ('text' in v) v = v.text;
    else if (v.error) return null;
    else if ('formula' in v || 'sharedFormula' in v) return null;   // formule jamais calculée
  }
  if (typeof v === 'string') { v = v.trim(); return v === '' ? null : v; }
  return v;
}
const IMPORT_PREFIX = 'xl-';   // identifiant des opérations importées : réimporter remplace au lieu de doubler

function parseWorkbook(wb) {
  const res = { months: {}, issues: [], start: null };
  const sheets = [];
  wb.eachSheet(ws => {
    const m = /^\s*([^\d]+?)\s+(\d{4})\s*$/.exec(ws.name || '');
    const mi = m ? MOIS.findIndex(n => norm(n) === norm(m[1])) : -1;
    if (!m || mi < 0) { res.issues.push(`Onglet « ${ws.name} » ignoré : son nom n'est pas un mois (ex. « Janvier 2026 »).`); return; }
    sheets.push({ ws, k: mkey(Number(m[2]), mi + 1) });
  });
  sheets.sort((a, b) => a.k.localeCompare(b.k));
  for (const { ws, k } of sheets) {
    const [y, m] = kParts(k); const nd = daysIn(y, m); const lab = kLabel(k);
    const ops = {}; let n = 0, dep = 0, gain = 0;
    // repère la ligne « LE 1 » (normalement la ligne 1, colonne B)
    let r0 = null;
    for (let r = 1; r <= 10 && r0 == null; r++) { const t = norm(xv(ws.getCell(r, 2))); if (t === 'le 1' || /^[a-z]+\.? ?1$/.test(t)) r0 = r; }
    if (r0 == null) { res.issues.push(`${lab} : modèle non reconnu (pas de « LE 1 » en colonne B), onglet ignoré.`); continue; }
    for (let d = 1; d <= 31; d++) {
      const rm = r0 + (d - 1) * 2, ra = rm + 1;
      for (let c = 4; c <= 15; c++) {   // colonnes D à O
        const mo = xv(ws.getCell(rm, c)), am = xv(ws.getCell(ra, c));
        if (mo == null && am == null) continue;
        const ref = ws.getCell(ra, c).address;
        let cents = null;
        if (typeof am === 'number') cents = Math.round(am * 100);
        else if (typeof am === 'string') cents = parseAmount(am);
        if (cents == null) {
          res.issues.push(`${lab}, le ${d} (case ${ref}) : « ${mo == null ? '' : String(mo)} » sans montant lisible${am != null ? ` (« ${String(am)} »)` : ''}, ignoré.`);
          continue;
        }
        if (cents === 0) continue;
        let j = d;
        if (d > nd) { j = nd; res.issues.push(`${lab} : « ${mo == null ? 'sans motif' : String(mo)} » noté le ${d}, mois de ${nd} jours, placé le ${nd}.`); }
        const id = `${IMPORT_PREFIX}${k}-${pad(d)}-${pad(c)}`;
        ops[id] = { j, m: mo == null ? '' : String(mo).slice(0, 80), v: cents, p: 'cb', c: (y * 10000 + m * 100 + d) * 100 + c };
        n++; if (cents < 0) dep -= cents; else gain += cents;
      }
    }
    // totaux et report notés dans l'Excel, pour comparer
    const num = (ref) => { const v = xv(ws.getCell(ref)); return typeof v === 'number' ? Math.round(v * 100) : null; };
    const xl = { dep: num('P64'), gain: num('Q64'), cumul: num('Q68'), fin: num('Q69') };
    res.months[k] = { ops, n, dep, gain, xl };
    if (!res.start) res.start = { k, cumul: xl.cumul };
  }
  return res;
}

function importSheet() {
  openSheet(`<h2>Importer un tableau Excel</h2>
    <p class="sub">Pour reprendre un tableau tenu dans Excel avec le même modèle : un onglet par mois (« Janvier 2026 »…), les jours LE 1 à LE 31, une ligne Motif et une ligne Montant.</p>
    <p class="sub">Tu verras d'abord un aperçu. Rien n'est ajouté avant que tu valides.</p>
    <input type="file" id="xlFile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    <div id="xlOut"></div>
    <button class="btn" data-close>Fermer</button>`, p => {
    $('#xlFile', p).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      const out = $('#xlOut', p); out.innerHTML = '<p class="sub">Lecture du fichier…</p>';
      try {
        const ExcelJS = await loadExcelJS();
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await f.arrayBuffer());
        showImportPreview(out, parseWorkbook(wb));
      } catch (err) { console.error(err); out.innerHTML = `<p class="err">Ce fichier n'a pas pu être lu (${esc(err.message)}). Vérifie que c'est bien un fichier .xlsx.</p>`; }
    });
  });
}

function showImportPreview(out, R) {
  const keys = Object.keys(R.months);
  if (!keys.length) { out.innerHTML = `<p class="err">Aucun mois reconnu dans ce fichier.</p>${R.issues.map(i => `<p class="sub">${esc(i)}</p>`).join('')}`; return; }
  const total = keys.reduce((s, k) => s + R.months[k].n, 0);
  const ok = (a, b) => b == null ? '' : a === b ? ' <span class="pos">✓</span>' : ` <span class="neg">≠ Excel ${esc(money(b))}</span>`;
  const rows = keys.map(k => { const M = R.months[k]; return `<tr><th>${esc(kShort(k))}</th><td>${M.n}</td><td>${esc(money(M.dep))}${ok(M.dep, M.xl.dep)}</td><td>${esc(money(M.gain))}${ok(M.gain, M.xl.gain)}</td></tr>`; }).join('');
  const allOk = keys.every(k => { const M = R.months[k]; return (M.xl.dep == null || M.xl.dep === M.dep) && (M.xl.gain == null || M.xl.gain === M.gain); });
  // déjà présent dans l'appli pour ces mois (hors anciens imports)
  const own = keys.reduce((s, k) => s + Object.keys(S.months[k]?.ops || {}).filter(id => !id.startsWith(IMPORT_PREFIX)).length, 0);
  const prev = keys.reduce((s, k) => s + Object.keys(S.months[k]?.ops || {}).filter(id => id.startsWith(IMPORT_PREFIX)).length, 0);
  const recs = Object.entries(S.profile.recurrents || {}).filter(([, r]) => keys.some(k => recActive(r, k)));
  const st = R.start;
  const last = keys[keys.length - 1];
  out.innerHTML = `
    <div class="card" style="margin:10px 0"><h2>Aperçu</h2>
      <p><b>${total}</b> opérations trouvées sur ${keys.length} mois${allOk ? ', et les totaux sont identiques à ceux de l\'Excel ✓' : ''}.</p>
      <table class="sum imp"><thead><tr><th>Mois</th><th>Op.</th><th>Pertes</th><th>Gains</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="sub">Tout est importé en 💳 carte, car le modèle Excel ne sépare pas espèces et carte. Tu pourras changer une opération en la touchant dans le tableau.</p>
      ${R.issues.length ? `<details open><summary>${R.issues.length} remarque(s)</summary>${R.issues.map(i => `<p class="sub">• ${esc(i)}</p>`).join('')}</details>` : ''}
      ${st && st.cumul != null ? `<label class="star"><input type="checkbox" id="xlStart" checked> Point de départ : ${esc(kLabel(st.k).toLowerCase())}, avec ${esc(money(st.cumul))} (le « cumul » noté dans l'Excel, mis sur le compte)</label>` : ''}
      ${recs.length ? `<label class="star"><input type="checkbox" id="xlSkip" checked> Ne pas ajouter tes ${recs.length} dépense(s) récurrente(s) à ces mois (elles sont déjà dans l'Excel)</label>` : ''}
      ${prev ? `<p class="sub">Un import précédent sera remplacé (${prev} opérations), sans doublon.</p>` : ''}
      ${own ? `<p class="sub">Les ${own} opération(s) déjà notée(s) dans l'appli sur ces mois sont gardées.</p>` : ''}
      ${R.months[last].xl.fin != null ? `<p class="sub">Solde fin ${esc(kLabel(last).toLowerCase())} dans l'Excel : <b>${esc(money(R.months[last].xl.fin))}</b>.</p>` : ''}
      <button class="btn primary" id="xlGo">Importer ${total} opérations</button>
    </div>`;
  $('#xlGo', out).addEventListener('click', () => {
    for (const k of keys) {
      const old = Object.keys(S.months[k]?.ops || {}).filter(id => id.startsWith(IMPORT_PREFIX) && !R.months[k].ops[id]);
      const ops = Object.assign({}, R.months[k].ops); old.forEach(id => { ops[id] = DEL; });
      const patch = { ops };
      if ($('#xlSkip', out)?.checked) { patch.skip = {}; recs.forEach(([id, r]) => { if (recActive(r, k)) patch.skip[id] = true; }); if (!Object.keys(patch.skip).length) delete patch.skip; }
      store.mergeMonth(k, patch);
    }
    if (st && st.cumul != null && $('#xlStart', out)?.checked) store.mergeProfile({ debut: st.k, soldeCpt: st.cumul, soldeEsp: 0 });
    closeSheet();
    toast(`${total} opérations importées.`);
    location.hash = `#/tableau/${last}`;
  });
}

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
    if (c.amount == null && /^[+-]?\d+(?:[.,]\d{1,2})?$/.test(tok)) {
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
function runSearch(q, scope, k, y) {
  const c = parseQuery(q);
  if (!c.text.length && c.amount == null && !c.month) return null;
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
      res.push({ ...o, k: mk, date: new Date(yy, mm - 1, o.j) });
    }
  }
  res.sort((a, b) => b.date - a.date || (b.c || 0) - (a.c || 0));
  return res;
}

function viewSearch(app) {
  const st = { scope: sessionStorage.getItem('budget-sscope') || 'cur', k: todayK(), y: Number(todayK().slice(0, 4)) };
  app.innerHTML = `<div data-view="search">${topBar('Rechercher')}
    <div class="page search">
      <div class="bar"><input id="sq" type="search" placeholder="Motif, montant ou date" enterkeyhint="search" autocomplete="off" aria-label="Rechercher"><button type="button" class="clear" id="sqx" hidden aria-label="Effacer">×</button></div>
      <p class="hint">Ex : « airbnb », « 45 » ou « 45,50 », « 15/07 » ou « 15 juillet ». Tu peux combiner : « courses juillet ».</p>
      ${segHtml('scope', [['cur', 'Ce mois'], ['month', 'Un mois'], ['year', 'Une année'], ['all', 'Tout']], st.scope, 'mini scope')}
      <div id="sMonth" hidden>${mpHtml('sK', st.k)}</div>
      <div id="sYear" class="yearnav" hidden><button type="button" id="yPrev" aria-label="Année précédente">‹</button><span class="y" id="yLbl">${st.y}</span><button type="button" id="yNext" aria-label="Année suivante">›</button></div>
      <div id="sRes" class="card sres"></div>
    </div></div>`;
  const q = $('#sq'), out = $('#sRes');
  const scope = bindSeg(app, 'scope', v => { st.scope = v; sessionStorage.setItem('budget-sscope', v); ui(); draw(); });
  const ui = () => { $('#sMonth').hidden = st.scope !== 'month'; $('#sYear').hidden = st.scope !== 'year'; $('#yLbl').textContent = st.y; };
  $('#sK').addEventListener('change', e => { st.k = e.target.value; draw(); });
  $('#yPrev').addEventListener('click', () => { st.y--; ui(); draw(); });
  $('#yNext').addEventListener('click', () => { st.y++; ui(); draw(); });
  let tm;
  q.addEventListener('input', () => { $('#sqx').hidden = !q.value; clearTimeout(tm); tm = setTimeout(draw, 120); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } });
  $('#sqx').addEventListener('click', () => { q.value = ''; $('#sqx').hidden = true; draw(); q.focus(); });
  const where = () => st.scope === 'cur' ? kLabel(todayK()).toLowerCase() : st.scope === 'month' ? kLabel(st.k).toLowerCase() : st.scope === 'year' ? String(st.y) : 'tout';
  function draw() {
    const res = runSearch(q.value, st.scope, st.k, st.y);
    if (res == null) { out.innerHTML = `<div class="empty">Tape un motif, un montant ou une date. Recherche dans : ${esc(where())}.</div>`; return; }
    if (!res.length) { out.innerHTML = `<div class="empty">Aucun résultat dans : ${esc(where())}.</div>`; return; }
    const t = totalsOf(res);
    const MAX = 300;
    out.innerHTML = `<div class="sres-h"><span><b>${res.length}</b> résultat${res.length > 1 ? 's' : ''} · ${esc(where())}</span>
        <span>Pertes <b class="neg">${esc(money(t.all.dep))}</b> · Gains <b class="pos">${esc(money(t.all.gain))}</b></span></div>
      <div class="list">${res.slice(0, MAX).map(o => `<button type="button" class="item rowbtn" data-k="${o.k}" data-id="${esc(o.id)}" data-j="${o.j}">
        <span class="main"><span class="t">${o.pr ? '🟡 ' : ''}${o.kind === 'rec' ? '↻ ' : ''}${esc(o.m || 'Sans motif')}</span>
        <span class="s">${esc(cap(JOURS_C[o.date.getDay()]))} ${o.date.getDate()} ${esc(MOIS_C[o.date.getMonth()])} ${o.date.getFullYear()} · ${esc(opWhere(o))}</span></span>
        <span class="amt ${MOVE(o.p) ? 'ret' : cls(o.v)}">${esc(MOVE(o.p) ? money(o.v) : signed(o.v))}</span></button>`).join('')}</div>
      ${res.length > MAX ? `<div class="empty">… et ${res.length - MAX} autres. Précise la recherche pour les voir.</div>` : ''}`;
  }
  out.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    sessionStorage.setItem('budget-focus', JSON.stringify({ id: b.dataset.id, j: Number(b.dataset.j) }));
    location.hash = `#/tableau/${b.dataset.k}`;
  });
  ui(); draw();
  setTimeout(() => q.focus(), 50);
  return () => draw();
}

/* =========================================================
   Thème : clair, sombre, ou comme l'appareil
   ========================================================= */
const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const pref = localStorage.getItem('budget-theme') || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && darkMq && darkMq.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1B2330' : '#44546A');
}
darkMq?.addEventListener?.('change', applyTheme);
applyTheme();

/* =========================================================
   Réglages
   ========================================================= */
function viewSettings(app, arg) {
  const [from, to] = monthRange();
  const shareUrl = location.href.split('#')[0];
  app.innerHTML = `<div data-view="settings">${topBar('Réglages')}
    <div class="page">
      ${window.BUDGET_DEMO ? `<div class="card"><h2>Version d'essai</h2><p>Cette version contient des exemples pour essayer. Rien n'est envoyé : tout reste sur cet appareil.</p><button class="btn small" id="demoReset">Remettre les exemples du début</button></div>` : ''}
      <div class="card"><h2>Mon compte</h2>
        ${S.mode === 'local' ? '<p>Mode essai (sans compte). Les données sont seulement sur cet appareil.</p>'
          : `<p>Compte : <b>${esc(S.user?.email || S.user?.displayName || '')}</b>.</p><button class="btn small" id="logout">Se déconnecter</button><p>La déconnexion efface aussi la copie de tes données gardée sur cet appareil.</p>`}
      </div>
      <div class="card"><h2>Apparence</h2>
        <p>Le mode sombre est plus doux pour les yeux le soir. « Automatique » suit le réglage du téléphone ou de l'ordinateur.</p>
        ${segHtml('theme', [['auto', 'Automatique'], ['light', '☀️ Clair'], ['dark', '🌙 Sombre']], localStorage.getItem('budget-theme') || 'auto')}
      </div>
      <div class="card" id="accCard"><h2>Mes comptes</h2>
        <p>En option : suis à part chacun de tes comptes (compte courant, Livret A, LDDS…) et tes espèces (porte-monnaie, coffre…). Chaque opération est notée sur un compte, et l'accueil gagne une 2<sup>e</sup> page avec le solde de chacun : glisse l'écran vers la gauche.</p>
        ${segHtml('accOn', [['0', 'Désactivé'], ['1', 'Activé']], accOn() ? '1' : '0')}
        <div id="accMgr"></div>
      </div>
      <div class="card"><h2>Point de départ</h2>
        <p>À régler une seule fois, au début : le mois où l'appli commence à compter, et l'argent que tu as à ce moment-là. Les soldes de chaque mois partent de là et se reportent tout seuls d'un mois à l'autre.</p>
        <div class="form">
          <label>Premier mois suivi</label>${mpHtml('sDebut', S.profile.debut || '2027-01')}
          <div id="spDep">${spDepHtml()}</div>
        </div>
      </div>
      <div class="card"><h2>Sauvegarde Excel</h2>
        <p>Télécharge une année dans un fichier Excel pour garder une copie : un onglet par mois, présenté comme le tableau de l'appli, et un onglet récapitulatif.</p>
        <div class="form"><div class="row"><select id="xlsYear">${[0, 1, 2, 3].map(i => { const yy = Number(todayK().slice(0, 4)) + 1 - i; return `<option ${yy === Number(todayK().slice(0, 4)) ? 'selected' : ''}>${yy}</option>`; }).join('')}</select>
        <button class="btn small" id="xlsGo">Exporter</button></div></div>
      </div>
      <div class="card"><h2>Importer un tableau Excel</h2>
        <p>Tu tenais tes comptes dans Excel avec le même modèle (un onglet par mois, LE 1 à LE 31, Motif et Montant) ? Importe-le pour retrouver tout ton historique ici. Un aperçu s'affiche avant d'ajouter quoi que ce soit.</p>
        <button class="btn small" id="xlImp">Importer mon Excel</button>
      </div>
      <div class="card"><h2>Installer l'appli sur le téléphone</h2>
        <p><b>iPhone</b> : ouvre ce lien dans Safari, touche le bouton Partager (carré avec une flèche), puis « Sur l'écran d'accueil ».</p>
        <p><b>Android</b> : ouvre ce lien dans Chrome, touche le menu ⋮, puis « Ajouter à l'écran d'accueil » ou « Installer l'application ».</p>
      </div>
      <div class="card"><h2>Partager l'appli à un proche</h2>
        <p>Envoie-lui ce lien. Il se connecte avec son propre compte Google (ou son e-mail) et obtient un tableau vierge, totalement séparé du tien.</p>
        <div class="form"><input readonly value="${esc(shareUrl)}" id="shareUrl"><button class="btn small" id="shareBtn">Partager le lien</button></div>
      </div>
    </div></div>`;
  $('#logout')?.addEventListener('click', () => store.signOut());
  $('#xlsGo').addEventListener('click', () => exportBtn(Number($('#xlsYear').value))());
  $('#xlImp').addEventListener('click', importSheet);
  bindSeg(app, 'theme', v => { localStorage.setItem('budget-theme', v); applyTheme(); });
  $('#sDebut').addEventListener('change', e => store.mergeProfile({ debut: e.target.value }));
  const bindNum = (id, field) => $('#' + id).addEventListener('change', e => {
    const v = parseAmount(e.target.value || '0'); if (v == null) return toast('Montant non reconnu.');
    store.mergeProfile({ [field]: v }); toast('Enregistré.');
  });
  const bindDep = () => { if ($('#sE')) { bindNum('sE', 'soldeEsp'); bindNum('sC', 'soldeCpt'); } };
  bindDep();
  const accSegCtl = bindSeg(app, 'accOn', v => { if ((v === '1') === accOn()) return; setAccOn(v === '1'); toast(v === '1' ? 'Mes comptes activé : glisse l\'accueil vers la gauche pour les voir.' : 'Mes comptes désactivé. Tes comptes restent enregistrés.'); });
  $('#shareBtn').addEventListener('click', async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Mon budget', text: 'Une appli simple pour suivre ses dépenses', url: shareUrl });
      else { await navigator.clipboard.writeText(shareUrl); toast('Lien copié.'); }
    } catch (e) { /* partage annulé */ }
  });
  $('#demoReset')?.addEventListener('click', () => { localStorage.removeItem(LOCAL_KEY); location.reload(); });
  function drawAcc() {
    accSegCtl.set(accOn() ? '1' : '0');
    $('#accMgr').innerHTML = accMgrHtml();
    $$('#accMgr [data-up]').forEach(b => b.addEventListener('click', () => {
      const l = accList(), i = l.findIndex(a => a.id === b.dataset.up); if (i < 1) return;
      saveComptes({ [l[i].id]: { o: l[i - 1].o ?? i - 1 }, [l[i - 1].id]: { o: l[i].o ?? i } });
    }));
    $$('#accMgr [data-edit]').forEach(b => b.addEventListener('click', () => accEditSheet(b.dataset.edit)));
    $('#accAdd')?.addEventListener('click', () => accEditSheet(null));
    const dep = $('#spDep'); const html = spDepHtml();
    if (accOn() || dep.dataset.on !== String(accOn())) { dep.innerHTML = html; dep.dataset.on = String(accOn()); bindDep(); }
  }
  $('#spDep').dataset.on = String(accOn());
  drawAcc();
  if (arg === 'comptes') setTimeout(() => $('#accCard')?.scrollIntoView({ block: 'start' }), 30);
  return () => { if (!document.activeElement?.closest?.('#spDep')) drawAcc(); };
}
function spDepHtml() {
  if (accOn()) return `<p style="margin:0">Argent au départ : espèces <b>${esc(money(S.profile.soldeEsp))}</b> · banque <b>${esc(money(S.profile.soldeCpt))}</b>. C'est la somme des soldes de départ de tes comptes (ci-dessus, « Mes comptes »).</p>`;
  return `<div class="row"><label>Argent en espèces au départ<span class="pmw"><input id="sE" inputmode="decimal" value="${(S.profile.soldeEsp || 0) / 100}"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></label>
          <label>Argent sur le compte au départ<span class="pmw"><input id="sC" inputmode="decimal" value="${(S.profile.soldeCpt || 0) / 100}"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></label></div>`;
}
function accMgrHtml() {
  if (!accOn()) return accList().length ? `<p class="hint">Tes ${accList().length} comptes restent enregistrés : réactive l'option pour les retrouver.</p>` : '';
  const l = accList();
  return `<div class="list accmgr">${l.map((a, i) => `<div class="item">
      <div class="main"><div class="t">${accDot(a.id)}${esc(a.n)}</div><div class="s">${a.e ? '💶 Espèces' : '💳 Banque'} · départ ${esc(money(a.v))}</div></div>
      ${i ? `<button class="btn small" data-up="${esc(a.id)}" aria-label="Monter ${esc(a.n)}">↑</button>` : ''}
      <button class="btn small" data-edit="${esc(a.id)}">Modifier</button></div>`).join('')}</div>
    <button class="btn small" id="accAdd" style="margin-top:10px">+ Ajouter un compte</button>
    <p class="hint">L'ordre est celui de l'accueil et des boutons de saisie. Le solde de départ est l'argent sur le compte au ${esc(kLabel(S.profile.debut || '2027-01').toLowerCase().replace(/^/, '1er '))}.</p>`;
}
function accEditSheet(id) {
  const a = id ? S.profile.comptes[id] : { n: '', e: false, v: 0 };
  const used = id ? accUsed(id) : false;
  openSheet(`<h2>${id ? 'Modifier le compte' : 'Nouveau compte'}</h2>
    <div class="form">
      <label>Nom<input id="aN" type="text" value="${esc(a.n)}" placeholder="Ex : Livret A, Coffre"></label>
      ${segHtml('aE', [['0', '💳 Banque'], ['1', '💶 Espèces']], a.e ? '1' : '0')}
      ${used ? '<p class="hint" style="margin:0">Ce compte a déjà des opérations : son type ne peut plus changer.</p>' : ''}
      <label>Solde de départ (au 1er ${esc(kLabel(S.profile.debut || '2027-01').toLowerCase())})<span class="pmw"><input id="aV" type="text" inputmode="decimal" value="${a.v ? esc((a.v / 100).toFixed(2).replace('.', ',')) : ''}" placeholder="0,00"><button type="button" class="pm" aria-label="Changer le signe (plus ou moins)">±</button></span></label>
      <p class="hint" style="margin:0">Le clavier du téléphone n'a pas de signe moins : touche ± pour un solde négatif.</p>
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
      if (!id) { patch.o = Math.max(-1, ...accList().map(x => x.o ?? 0)) + 1; patch.c = freeColor(); }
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
function renderLogin() {
  current = { view: 'login', update: null };
  const app = $('#app');
  app.innerHTML = `<div class="login" data-view="login">
    <img src="icons/icon-192.png" alt="">
    <h1>Mon budget</h1>
    <p>Note tes dépenses en deux secondes. Ton tableau est privé et se synchronise entre ton téléphone et ton ordinateur.</p>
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
  if (!window.BUDGET_DEMO && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  }
}
boot();
