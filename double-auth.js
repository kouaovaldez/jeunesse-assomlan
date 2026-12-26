/* Double authentification pour TOUS les comptes (demande de Valdez, 26/12/2026).
   Code à 6 chiffres d'une application d'authentification (TOTP), vérifié par Google (Firebase Identity Platform).
   - DA.connexion(auth, email, mdp) : connexion qui demande le code si le compte l'a activé ;
   - DA.exiger({ user, ident, deconnexion, fini }) : impose l'activation au compte qui ne l'a pas encore.
   Pour ne bloquer personne à la mise en ligne : « Plus tard » reste possible jusqu'au DA_OBLIGATOIRE inclus,
   et un compte que Firebase n'a pas encore marqué « vérifié » (commande Cloud Shell du président) n'est jamais bloqué. */
(function(){
  const DA_OBLIGATOIRE = "2027-01-05";
  const API = "https://identitytoolkit.googleapis.com/v2/accounts/";
  const cle = () => (window.FIREBASE_CONFIG || {}).apiKey || "";
  async function rest(m, corps){
    const r = await fetch(API + m + "?key=" + encodeURIComponent(cle()), { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error && j.error.message) || "Erreur " + r.status); e.code = "mfa/" + e.message; throw e; }
    return j;
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const auj = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const B = "font:600 16px system-ui,sans-serif;min-height:44px;padding:8px 16px;border-radius:10px;cursor:pointer;";
  const BP = B + "border:0;background:#0D5C63;color:#fff", BS = B + "border:1px solid #D3DEDD;background:#fff;color:#13252B";
  function fenetre(html){
    const d = document.createElement("div"); d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
    d.style.cssText = "position:fixed;inset:0;background:rgba(8,20,30,.72);display:grid;place-items:center;z-index:99999;padding:16px;overflow:auto";
    d.innerHTML = `<div style="background:#fff;color:#13252B;border-radius:16px;padding:22px;max-width:440px;width:100%;display:grid;gap:12px;text-align:left;hyphens:manual;-webkit-hyphens:manual;font:16px/1.45 system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.35)">${html}</div>`;
    document.body.appendChild(d); return d;
  }
  function demanderCode(message){
    return new Promise(res => {
      const d = fenetre(`<form style="display:grid;gap:12px"><b style="font-size:1.2rem">Code de connexion</b><span>Ouvrez votre application d'authentification et saisissez le code à 6 chiffres de « Jeunesse d'Assomlan ».</span>
        <input inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-label="Code à 6 chiffres" style="font:24px monospace;letter-spacing:.2em;padding:10px;border:1px solid #D3DEDD;border-radius:10px;min-height:44px;text-align:center">
        <span class="m" role="alert" style="color:#A3261A;font-weight:600">${esc(message || "")}</span>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button type="button" class="n" style="${BS}">Annuler</button><button style="${BP}">Valider</button></div></form>`);
      const f = d.querySelector("form"), i = d.querySelector("input"); i.focus();
      const fin = v => { d.remove(); res(v); };
      d.querySelector(".n").onclick = () => fin(null);
      d.addEventListener("keydown", e => { if (e.key === "Escape") fin(null); });
      f.onsubmit = e => { e.preventDefault(); const v = i.value.replace(/\D/g, ""); if (v.length === 6) fin(v); };
    });
  }
  async function connexion(auth, email, mdp){
    try { return await auth.signInWithEmailAndPassword(email, mdp); }
    catch(e) {
      if (!e || e.code !== "auth/multi-factor-auth-required" || !e.resolver) throw e;
      const h = e.resolver.hints.find(x => x.factorId === "totp") || e.resolver.hints[0];
      let msg = "";
      for (let essai = 0; essai < 5; essai++) {
        const code = await demanderCode(msg); if (!code) throw { code:"auth/annule" };
        try { return await e.resolver.resolveSignIn({ factorId:"totp", _process:(a, s) => rest("mfaSignIn:finalize", { mfaPendingCredential:s.credential, mfaEnrollmentId:h.uid, totpVerificationInfo:{ verificationCode:code } }) }); }
        catch(x) { const t = String((x && (x.code || x.message)) || ""); if (/PENDING_CREDENTIAL|expired/i.test(t)) throw x; msg = "Code incorrect. Attendez le code suivant et réessayez."; }
      }
      throw { code:"auth/too-many-requests" };
    }
  }
  const actif = u => !!(u && u.multiFactor && (u.multiFactor.enrolledFactors || []).some(f => f.factorId === "totp"));
  const ERR = t => /UNVERIFIED_EMAIL/.test(t) ? "pasPret" : /OPERATION_NOT_ALLOWED/.test(t) ? "pasPret" : /requires-recent-login|CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/i.test(t) ? "reconnexion" : /INVALID_CODE|code/i.test(t) ? "code" : "autre";
  function exiger({ user, ident, deconnexion, fini }){
    if (!user || !user.multiFactor || actif(user) || document.getElementById("daFen")) return;
    const report = auj() <= DA_OBLIGATOIRE, dateFr = new Date(DA_OBLIGATOIRE + "T12:00:00").toLocaleDateString("fr-FR", { day:"numeric", month:"long", year:"numeric" });
    let info = null;
    const d = fenetre(`<div id="daFen" style="display:grid;gap:12px"><style>#daFen p,#daFen li,#daFen span{text-align:left!important;hyphens:manual!important;-webkit-hyphens:manual!important}</style>
      <b style="font-size:1.25rem">Activez votre code de connexion</b>
      <p style="margin:0;text-align:left">Pour protéger la plateforme, chaque compte doit maintenant entrer avec son mot de passe <b>et</b> un code à 6 chiffres donné par une application sur votre téléphone. ${report ? `C'est obligatoire à partir du ${esc(dateFr)}.` : "C'est obligatoire pour continuer."}</p>
      <ol style="margin:0;padding-left:20px;display:grid;gap:4px"><li>Installez <b>Google Authenticator</b> (gratuit) sur votre téléphone.</li><li>Cliquez sur « Commencer », puis dans l'application touchez « + » et « Scanner un code QR ».</li><li>Saisissez le code à 6 chiffres affiché par l'application.</li></ol>
      <div id="daEtape"></div>
      <p id="daMsg" role="alert" style="margin:0;color:#A3261A;font-weight:600"></p>
      <div id="daBtns" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button type="button" id="daOut" style="${BS}">Se déconnecter</button>${report ? `<button type="button" id="daPlus" style="${BS}">Plus tard</button>` : ""}<button type="button" id="daGo" style="${BP}">Commencer</button></div></div>`);
    const $ = i => d.querySelector("#" + i), msg = t => { $("daMsg").textContent = t || ""; };
    const fermer = () => { d.remove(); if (fini) fini(); };
    $("daOut").onclick = () => { d.remove(); if (deconnexion) deconnexion(); };
    if ($("daPlus")) $("daPlus").onclick = fermer;
    const pasPret = () => { $("daEtape").innerHTML = `<p style="margin:0;padding:10px 12px;border-radius:10px;background:#FFF4E0">Votre compte n'est pas encore prêt pour le code : le président de la jeunesse doit d'abord lancer la commande de vérification des comptes. Vous pouvez continuer en attendant ; le site vous le proposera à la prochaine connexion.</p>`;
      $("daBtns").innerHTML = `<button type="button" id="daOk" style="${BP}">Continuer</button>`; $("daOk").onclick = fermer; msg(""); };
    $("daGo").onclick = async () => {
      $("daGo").disabled = true; msg("");
      try {
        const s = await user.multiFactor.getSession();
        info = (await rest("mfaEnrollment:start", { idToken:s.credential, totpEnrollmentInfo:{} })).totpSessionInfo;
        const iss = "Jeunesse d'Assomlan", url = `otpauth://totp/${encodeURIComponent(iss + ":" + (ident || "compte"))}?secret=${info.sharedSecretKey}&issuer=${encodeURIComponent(iss)}&algorithm=SHA1&digits=6&period=30`;
        $("daEtape").innerHTML = `<div style="display:grid;gap:10px;justify-items:center;text-align:center"><div id="daQr" style="background:#fff;padding:8px;border:1px solid #D3DEDD;border-radius:10px"></div>
          <a href="${url}" style="color:#0D5C63;font-weight:600">Sur ce téléphone : ouvrir dans l'application</a>
          <span style="font-size:.9rem">Ou saisissez la clé à la main (gardez-la aussi sur papier, en lieu sûr) :<br><b style="font:600 1rem monospace;letter-spacing:.05em;word-break:break-all">${esc(info.sharedSecretKey.replace(/(.{4})/g, "$1 ").trim())}</b></span></div>
          <form id="daF" style="display:grid;gap:8px;margin-top:10px"><label style="display:grid;gap:4px;font-weight:600">Code affiché par l'application<input id="daCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required style="font:24px monospace;letter-spacing:.2em;padding:10px;border:1px solid #D3DEDD;border-radius:10px;min-height:44px;text-align:center"></label>
          <label style="display:grid;gap:4px;font-weight:600">Nom de l'appareil<input id="daNom" value="Mon téléphone" maxlength="40" style="font:16px system-ui;padding:10px;border:1px solid #D3DEDD;border-radius:10px;min-height:44px"></label></form>`;
        if (window.QRCode) new QRCode($("daQr"), { text:url, width:200, height:200 }); else $("daQr").textContent = "Code QR indisponible : utilisez la clé ci-dessous.";
        $("daGo").textContent = "Activer"; $("daGo").disabled = false; $("daCode").focus();
        $("daF").onsubmit = e => { e.preventDefault(); $("daGo").click(); };
        $("daGo").onclick = async () => {
          const code = $("daCode").value.replace(/\D/g, ""); if (code.length !== 6) return msg("Saisissez les 6 chiffres.");
          $("daGo").disabled = true; msg("");
          try {
            await user.multiFactor.enroll({ factorId:"totp", _process:(a, s, dn) => rest("mfaEnrollment:finalize", { idToken:s.credential, displayName:dn, totpVerificationInfo:{ sessionInfo:info.sessionInfo, verificationCode:code } }) }, $("daNom").value.trim() || "Mon téléphone");
            try { await user.reload(); } catch(x) {}
            $("daEtape").innerHTML = `<p style="margin:0;padding:10px 12px;border-radius:10px;background:#E4F3EC"><b>C'est activé.</b> À chaque connexion, le site vous demandera le code de l'application. Si vous changez de téléphone, la clé notée sur papier suffit pour retrouver le code.</p>`;
            $("daBtns").innerHTML = `<button type="button" id="daOk" style="${BP}">Continuer</button>`; $("daOk").onclick = fermer; d.querySelector("ol").remove();
          } catch(x) { const k = ERR(String((x && (x.message || x.code)) || "")); $("daGo").disabled = false; msg(k === "code" ? "Code incorrect : attendez le code suivant et réessayez." : k === "reconnexion" ? "Par sécurité, déconnectez-vous puis reconnectez-vous, et recommencez." : "Erreur : " + (x && (x.message || x.code))); }
        };
      } catch(x) { const k = ERR(String((x && (x.message || x.code)) || "")); $("daGo").disabled = false;
        if (k === "pasPret") pasPret(); else msg(k === "reconnexion" ? "Par sécurité, déconnectez-vous puis reconnectez-vous, et recommencez." : "Erreur : " + (x && (x.message || x.code))); }
    };
  }
  window.DA = { connexion, exiger, actif, demanderCode, rest, DA_OBLIGATOIRE };
})();
