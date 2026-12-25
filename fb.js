/* Jeunesse d'Assomlan : liaison de la plateforme avec Firebase (Firestore + Authentication).
   Remplace la base de donnees de Claude quand le site est heberge hors de claude.ai. */
(() => {
"use strict";
const CFG = window.FIREBASE_CONFIG;
if (!CFG || !window.firebase) return;
const DOMAINE = "jeunesse-assomlan.app";
const app = firebase.initializeApp(CFG);
const auth = firebase.auth(), fs = firebase.firestore();
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

/* ---- encodage : chaque document est garde en JSON (Firestore refuse les tableaux imbriques) ---- */
const enc = d => { const o = { _j:JSON.stringify(d) }; if (d && d.t != null) o.t = d.t; return o; };
const dec = raw => { if (!raw) return undefined; if (typeof raw._j === "string") { try { return JSON.parse(raw._j); } catch(e) { return {}; } } return raw; };
const docSnap = s => ({ id:s.id, exists:s.exists, data:() => dec(s.data()) });
const colSnap = (docs, fromCache) => ({ docs:docs.map(docSnap), size:docs.length, empty:!docs.length, metadata:{ fromCache:!!fromCache } });
const segs = p => p.split("/").filter(Boolean);

/* ---- ecoutes : rattachees a la connexion, detachees a la deconnexion ---- */
const ecoutes = new Set();
let user = null, pret = false, amorce = null;
function brancher(e){
  if (e.off) { e.off(); e.off = null; }
  if (!pret) return;
  if (!user) { // avant connexion : vues vides ; un compte fictif fait afficher l'ecran de connexion
    if (e.kind === "col") { const fake = e.path === "comptes" && amorce ? [{ id:"_", exists:true, data:() => ({ _j:JSON.stringify({ id:"_", identifiant:"\u0000", nom:"", role:"utilisateur", actif:false }) }) }] : [];
      setTimeout(() => e.cb(colSnap(fake, false)), 0); }
    else setTimeout(() => e.cb({ id:segs(e.path).pop(), exists:false, data:() => undefined, metadata:{ fromCache:false } }), 0);
    return;
  }
  const ref = e.kind === "col" ? e.q(fs.collection(e.path)) : fs.doc(e.path);
  e.off = ref.onSnapshot(s => e.cb(e.kind === "col" ? colSnap(s.docs, s.metadata.fromCache) : docSnap(s)), err => e.err && e.err(err));
}
const rebrancher = () => ecoutes.forEach(brancher);

function query(path, steps){
  const q = r => steps.reduce((r, [m, a]) => r[m](...a), r);
  const mk = st => ({
    where:(...a) => mk([...st, ["where", a]]), orderBy:(...a) => mk([...st, ["orderBy", a]]), limit:(...a) => mk([...st, ["limit", a]]),
    async get(){ const s = await st.reduce((r, [m, a]) => r[m](...a), fs.collection(path)).get(); return colSnap(s.docs, s.metadata.fromCache); },
    onSnapshot(cb, err){ const e = { kind:"col", path, cb, err, q:r => st.reduce((r, [m, a]) => r[m](...a), r) }; ecoutes.add(e); brancher(e); return () => { ecoutes.delete(e); if (e.off) e.off(); }; },
    doc:id => docRef(path + "/" + id),
    async add(d){ if (!user) return { id:"" }; const r = await fs.collection(path).add(enc(d)); return { id:r.id }; }
  });
  return mk(steps);
}
function docRef(path){
  return {
    id:segs(path).pop(),
    async get(){ return docSnap(await fs.doc(path).get()); },
    async set(d){ await apresEcriture(path, d); },
    async update(p){ await fs.runTransaction(async t => { const s = await t.get(fs.doc(path)); t.set(fs.doc(path), enc({ ...(dec(s.data()) || {}), ...p })); }); },
    async delete(){ await fs.doc(path).delete(); },
    onSnapshot(cb, err){ const e = { kind:"doc", path, cb, err }; ecoutes.add(e); brancher(e); return () => { ecoutes.delete(e); if (e.off) e.off(); }; },
    async acquire({ holder, ttlMs }){
      let ok = false;
      await fs.runTransaction(async t => { const r = fs.doc(path), s = await t.get(r), d = dec(s.data()) || {};
        if (!d.until || d.until < Date.now() || d.holder === holder) { t.set(r, enc({ holder, until:Date.now() + (ttlMs || 8000) })); ok = true; } });
      return { acquired:ok };
    }
  };
}

/* ---- comptes : chaque compte de la plateforme a son compte Firebase ---- */
let mdpEnAttente = null; // { hash, pwd } : dernier mot de passe choisi dans la plateforme
const emailDe = async ident => { try { const s = await fs.doc("annuaire/" + ident).get(); if (s.exists && s.data().email) return s.data(); } catch(e) {} return { email:ident + "@" + DOMAINE }; };
let second = null;
const appSeconde = () => second || (second = firebase.initializeApp(CFG, "creation"));
async function creerAuth(ident, pwd){
  const a = appSeconde().auth();
  let email = ident + "@" + DOMAINE, cred;
  try { cred = await a.createUserWithEmailAndPassword(email, pwd); }
  catch(e) { if (e.code !== "auth/email-already-in-use") throw e; email = ident + "." + Date.now().toString(36) + "@" + DOMAINE; cred = await a.createUserWithEmailAndPassword(email, pwd); }
  const uid = cred.user.uid; await a.signOut(); return { email, uid };
}
async function apresEcriture(path, d){
  const [col, id] = segs(path);
  if (col === "comptes" && d && d.identifiant) await synchroCompte(d);
  await fs.doc(path).set(enc(d));
}
async function synchroCompte(c){
  const nouveauMdp = mdpEnAttente && mdpEnAttente.hash === c.hash ? mdpEnAttente.pwd : null;
  if (!user) { // configuration initiale : le premier compte devient le president
    if (!nouveauMdp) throw { message:"Configuration impossible : mot de passe introuvable." };
    if (c.identifiant !== window.IDENTIFIANT_FONDATEUR) throw { message:"La mise en service est réservée à l'identifiant « " + window.IDENTIFIANT_FONDATEUR + " »." };
    const email = c.identifiant + "@" + DOMAINE;
    let cred;
    try { cred = await auth.createUserWithEmailAndPassword(email, nouveauMdp); }
    catch(e) { if (e.code !== "auth/email-already-in-use") throw e; cred = await auth.signInWithEmailAndPassword(email, nouveauMdp); } // nouvel essai apres un echec
    user = cred.user;
    await fs.doc("membres/" + user.uid).set({ compte:c.id });
    await fs.doc("public/amorce").set({ le:new Date().toISOString() });
    await fs.doc("annuaire/" + c.identifiant).set({ email, uid:user.uid });
    amorce = true; mdpEnAttente = null; rebrancher(); return;
  }
  const an = await fs.doc("annuaire/" + c.identifiant).get(), info = an.exists ? an.data() : null;
  const estMoi = info && info.uid === user.uid;
  if (nouveauMdp) {
    mdpEnAttente = null;
    if (estMoi) { await user.updatePassword(nouveauMdp); }
    else { const n = await creerAuth(c.identifiant, nouveauMdp);
      if (info && info.uid) await fs.doc("membres/" + info.uid).delete().catch(() => {});
      await fs.doc("annuaire/" + c.identifiant).set(n);
      if (c.actif !== false) await fs.doc("membres/" + n.uid).set({ compte:c.id }); return; }
  }
  if (info && info.uid && !estMoi) { // suspension et reactivation
    if (c.actif === false) await fs.doc("membres/" + info.uid).delete().catch(() => {});
    else await fs.doc("membres/" + info.uid).set({ compte:c.id });
  }
}

/* ---- API exposee a la plateforme ---- */
const attendre = ok => new Promise(res => { let n = 0; const t = setInterval(() => { if (ok() || ++n > 150) { clearInterval(t); res(); } }, 100); });
window.FB = {
  /* Espace « Ma situation » des jeunes : compte Firebase SANS document membres (aucun accès aux registres). */
  async creerAccesJeune(ident, pwd){
    if (!user) throw { message:"Connectez-vous d'abord." };
    ident = String(ident || "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,40}$/.test(ident)) throw { message:"Identifiant invalide : lettres minuscules, chiffres, point ou tiret (3 caractères au moins)." };
    const a = await fs.doc("annuaire/" + ident).get();
    if (a.exists) throw { message:"Cet identifiant est déjà pris." };
    const n = await creerAuth(ident, pwd);
    await fs.doc("annuaire/" + ident).set({ email:n.email, uid:n.uid, jeune:true });
    return n.uid;
  },
  async reinitAccesJeune(ident, ancienUid, pwd){ /* nouveau mot de passe = nouveau compte Firebase, l'ancien est coupé */
    if (!user) throw { message:"Connectez-vous d'abord." };
    const n = await creerAuth(ident, pwd);
    await fs.doc("annuaire/" + ident).set({ email:n.email, uid:n.uid, jeune:true });
    if (ancienUid) await fs.doc("espace/" + ancienUid).delete().catch(() => {});
    return n.uid;
  },
  async majEspace(uid, d){ if (!user) return; await fs.doc("espace/" + uid).set(d); },
  noterMdp(pwd, h){ mdpEnAttente = { pwd, hash:h.hash }; },
  async login(ident, pwd, pret2){
    try {
      if (user) { await auth.signOut(); user = null; }
      const { email } = await emailDe(ident);
      const cred = await auth.signInWithEmailAndPassword(email, pwd);
      user = cred.user;
      const m = await fs.doc("membres/" + user.uid).get();
      if (!m.exists) { await auth.signOut(); user = null; rebrancher(); return false; }
      rebrancher(); if (pret2) await attendre(pret2); return true;
    } catch(e) { return false; }
  },
  async logout(){ try { await auth.signOut(); } catch(e) {} location.reload(); },
  async importer(fichierJSON){ /* transfert des donnees de l'ancienne plateforme */
    if (!user) throw { message:"Connectez-vous d'abord." };
    const data = JSON.parse(await fichierJSON.text()); let n = 0;
    for (const [col, docs] of Object.entries(data)) {
      if (["membres", "annuaire", "public"].includes(col)) continue;
      for (const { id, data:d } of docs) { if (col === "comptes" && d.role === "president" && [...(await fs.collection("comptes").get()).docs].some(s => (dec(s.data()) || {}).identifiant === d.identifiant)) continue;
        if (col === "journal") await fs.collection("journal").doc(id).set(enc(d)); else await fs.doc(col + "/" + id).set(enc(d)); n++; }
    }
    return n;
  }
};
window.FBCL = { async use(name){ if (name !== "db") return null; return { collection:p => query(p, []), doc:p => docRef(p) }; } };

auth.onAuthStateChanged(async u => {
  if (u) { try { const m = await fs.doc("membres/" + u.uid).get(); user = m.exists ? u : null; } catch(e) { user = null; } }
  else user = null;
  if (amorce === null) { try { amorce = (await fs.doc("public/amorce").get()).exists; } catch(e) { amorce = true; } }
  pret = true; rebrancher();
});
})();
