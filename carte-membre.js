/* Carte de membre dans « Ma situation » : le jeune voit et télécharge SA carte (données préparées par le bureau dans espace/{uid}.carte). */
(() => {
const CARTE_W = 1012, CARTE_H = 638, imgCache = {};
const chargeImg = src => imgCache[src] || (imgCache[src] = new Promise(ok => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; }));
const de = v => /^[AEIOUYÉÈÊaeiouyéèê]/.test(v || "") ? "d'" : "de ";
const fmtDate = s => { if (!s) return ""; const [y, m, j] = String(s).slice(0, 10).split("-"); return `${j}/${m}/${y}`; };
function lignes(g, t, max){ const W = String(t).split(" "), L = []; let l = ""; W.forEach(w => { const e = l ? l + " " + w : w; if (g.measureText(e).width > max && l) { L.push(l); l = w; } else l = e; }); if (l) L.push(l); return L; }
function rrect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function couvre(g, im, x, y, w, h, fy){ const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k; g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) * (fy ?? .5), sw, sh, x, y, w, h); }
const FONT = "Roboto, 'Source Sans 3', Arial, sans-serif";
function ajuste(g, t, poids, taille, min, max){ let z = taille; g.font = `${poids} ${z}px ${FONT}`; while (z > min && g.measureText(t).width > max) { z -= 1; g.font = `${poids} ${z}px ${FONT}`; } return z; }
/* design n° 1 (retenu par Valdez le 25/12/2026), écritures ajustées ; le design n° 2 est gardé dans sources/carte-v2-design.py */
async function dessinerCarteD(d, avecPhoto){
  const j = { id:d.jeuneId || d.id, nom:d.carte.nom, prenoms:d.carte.prenoms }, C = d.carte;
  const [plage, logoI, ph] = await Promise.all([chargeImg("photos/plage-assomlan-1.jpg"), chargeImg("logo/logo-512.png"), avecPhoto ? chargeImg(C.photo || null) : null]);
  const NAVY = "#0F2B45", OCRE = "#E6A04A", LAG = "#0D5C63", v = C.village || "Assomlan", W = CARTE_W, H = CARTE_H, M = 40;
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const ombre = (g, on) => { g.shadowColor = on ? "rgba(0,0,0,.55)" : "transparent"; g.shadowBlur = on ? 6 : 0; g.shadowOffsetY = on ? 2 : 0; };
  const ecrit = (g, t, x, y, font, col, ls) => { g.font = font; g.fillStyle = col; g.letterSpacing = ls || "0px"; g.fillText(t, x, y); g.letterSpacing = "0px"; };
  /* ===== recto ===== */
  const r = mk(), g = r.getContext("2d");
  g.fillStyle = NAVY; g.fillRect(0, 0, W, H);
  if (plage) couvre(g, plage, 0, 0, W, H, .55);
  let gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "rgba(15,43,69,.95)"); gr.addColorStop(.62, "rgba(15,43,69,.85)"); gr.addColorStop(1, "rgba(15,43,69,.6)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  /* en-tête : logo et titre centrés sur une même ligne */
  const HY = 96;
  if (logoI) { g.save(); g.beginPath(); g.arc(M + 58, HY, 60, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill(); g.clip(); g.drawImage(logoI, M - 2, HY - 60, 120, 120); g.restore(); }
  g.textBaseline = "alphabetic"; ombre(g, true);
  const titre = `JEUNESSE ${(de(v) + v).toUpperCase()}`, xt = M + 138; ajuste(g, titre, 800, 40, 28, W - xt - 230); g.fillStyle = "#fff"; g.fillText(titre, xt, HY - 4);
  ecrit(g, "TRAVAIL — HONNEUR — UNITÉ", xt + 1, HY + 30, `700 20px ${FONT}`, OCRE, "1.5px");
  g.textAlign = "right"; ecrit(g, "CARTE DE MEMBRE", W - M, HY - 4, `700 20px ${FONT}`, "rgba(255,255,255,.92)", "2px");
  if ((C.mandat || "")) ecrit(g, `Mandat ${(C.mandat || "")}`, W - M, HY + 30, `500 19px ${FONT}`, "rgba(255,255,255,.75)"); g.textAlign = "left";
  ombre(g, false);
  g.fillStyle = OCRE; g.fillRect(M, 176, W - 2 * M, 4);
  /* zone identité, entre le filet (180) et le pied (H - 76) */
  const zTop = 208, zBas = H - 76 - 28, FB = 76;
  let x = M;
  if (avecPhoto) { const pw = 214, phh = zBas - zTop, px = M, py = zTop;
    g.fillStyle = "#fff"; rrect(g, px - 6, py - 6, pw + 12, phh + 12, 16); g.fill();
    g.save(); rrect(g, px, py, pw, phh, 11); g.clip();
    if (ph) couvre(g, ph, px, py, pw, phh, .3); else { g.fillStyle = LAG; g.fillRect(px, py, pw, phh); g.fillStyle = "#fff"; g.font = `700 92px ${FONT}`; g.textAlign = "center"; g.fillText(((j.prenoms || " ")[0] + (j.nom || " ")[0]).toUpperCase(), px + pw / 2, py + phh / 2 + 32); g.textAlign = "left"; }
    g.restore(); x = M + pw + 40; }
  const maxW = W - x - M;
  /* mise en page à blanc pour centrer verticalement le bloc de texte */
  const bloc = () => {
    const out = []; let y = 0;
    const nom = (j.nom || "").toUpperCase(); let zn = ajuste(g, nom, 900, 50, 34, maxW), Ln = g.measureText(nom).width > maxW ? lignes(g, nom, maxW).slice(0, 2) : [nom];
    Ln.forEach((l, i) => { y += i ? zn + 4 : zn * .78; out.push(["t", l, y, `900 ${zn}px ${FONT}`, "#fff"]); });
    const pre = j.prenoms || ""; const zp = ajuste(g, pre, 500, 34, 24, maxW), Lp = g.measureText(pre).width > maxW ? lignes(g, pre, maxW).slice(0, 2) : [pre];
    y += 14; Lp.forEach((l, i) => { y += i ? zp + 2 : zp * .95; out.push(["t", l, y, `500 ${zp}px ${FONT}`, "rgba(255,255,255,.95)"]); });
    const fct = (C.fonction || "Membre").toUpperCase(); let fz = 24, fl; g.letterSpacing = "1px";
    for (;;) { g.font = `700 ${fz}px ${FONT}`; fl = lignes(g, fct, maxW - 36); if (fl.length <= 2 || fz <= 17) break; fz--; }
    fl = fl.slice(0, 3); const fw = Math.min(maxW, Math.max(...fl.map(l => g.measureText(l).width)) + 36), fh = fl.length * (fz + 7) + 20; g.letterSpacing = "0px";
    y += 22; out.push(["f", fl, y, fw, fh, fz]); y += fh;
    y += 38; out.push(["s", y]); return { out, h:y + 4 };
  };
  const B = bloc(), y0 = zTop + Math.max(0, (zBas - zTop - B.h) / 2);
  ombre(g, true);
  B.out.forEach(o => {
    if (o[0] === "t") ecrit(g, o[1], x, y0 + o[2], o[3], o[4]);
    else if (o[0] === "f") { ombre(g, false); g.fillStyle = OCRE; rrect(g, x, y0 + o[2], o[3], o[4], 8); g.fill(); o[1].forEach((l, i) => ecrit(g, l, x + 18, y0 + o[2] + 10 + o[5] + i * (o[5] + 7), `700 ${o[5]}px ${FONT}`, NAVY, "1px")); ombre(g, true); }
    else { ecrit(g, "SITUATION", x, y0 + o[1], `700 18px ${FONT}`, OCRE, "2px"); ecrit(g, C.situation || "—", x + 140, y0 + o[1], `500 26px ${FONT}`, "#fff"); }
  });
  ombre(g, false);
  /* pied */
  g.fillStyle = "rgba(8,22,36,.92)"; g.fillRect(0, H - FB, W, FB); g.fillStyle = OCRE; g.fillRect(0, H - FB, W, 3);
  g.textBaseline = "middle"; const ym = H - FB / 2 + 2;
  ecrit(g, "N° DE MEMBRE", M, ym, `600 18px ${FONT}`, "rgba(255,255,255,.75)", "1.5px");
  ecrit(g, j.id, M + 168, ym + 1, `700 30px 'JetBrains Mono', monospace`, "#fff");
  if ((C.valide || "")) { g.textAlign = "right"; ecrit(g, fmtDate((C.valide || "")), W - M, ym, `700 24px ${FONT}`, "#fff"); const wv = g.measureText(fmtDate((C.valide || ""))).width; ecrit(g, "VALABLE JUSQU'AU", W - M - wv - 16, ym, `600 18px ${FONT}`, "rgba(255,255,255,.75)", "1.5px"); g.textAlign = "left"; }
  g.textBaseline = "alphabetic";
  /* ===== verso ===== */
  const vs = mk(), h = vs.getContext("2d");
  h.fillStyle = NAVY; h.fillRect(0, 0, W, H);
  if (plage) { h.globalAlpha = .22; couvre(h, plage, 0, 0, W, H, .55); h.globalAlpha = 1; }
  const LR = 124, LX = W - M - LR - 6, LY = 262;
  if (logoI) { h.save(); h.beginPath(); h.arc(LX, LY, LR + 6, 0, Math.PI * 2); h.fillStyle = "#fff"; h.fill(); h.beginPath(); h.arc(LX, LY, LR, 0, Math.PI * 2); h.clip(); h.drawImage(logoI, LX - LR, LY - LR, 2 * LR, 2 * LR); h.restore(); }
  const tw = LX - LR - 40 - M - 10;
  ecrit(h, "CARTE DE MEMBRE", M, 78, `800 30px ${FONT}`, "#fff", "1px");
  ecrit(h, (C.mandat || "") ? `MANDAT ${(C.mandat || "")}` : "", M + 1, 112, `700 19px ${FONT}`, OCRE, "2px");
  h.fillStyle = "rgba(255,255,255,.3)"; h.fillRect(M, 134, tw, 2);
  h.font = `400 24px ${FONT}`; let yy = 178;
  [`Cette carte atteste que son titulaire est membre recensé de la jeunesse ${de(v) + v}.`, "Elle est personnelle et ne peut être prêtée.", `En cas de perte, merci de la remettre au bureau de la jeunesse ${de(v) + v}.`].forEach(p => { h.font = `400 24px ${FONT}`; lignes(h, p, tw).forEach(l => { ecrit(h, l, M, yy, `400 24px ${FONT}`, "rgba(255,255,255,.95)"); yy += 33; }); yy += 12; });
  ecrit(h, "Le Président de la jeunesse", M, 468, `500 21px ${FONT}`, "rgba(255,255,255,.85)");
  h.strokeStyle = "rgba(255,255,255,.6)"; h.lineWidth = 2; h.beginPath(); h.moveTo(M, 538); h.lineTo(M + 340, 538); h.stroke();
  h.fillStyle = OCRE; h.fillRect(0, H - 62, W, 62); h.textAlign = "center"; h.textBaseline = "middle";
  ecrit(h, `Travail — Honneur — Unité · ${v}, Côte d'Ivoire`, W / 2, H - 30, `700 24px ${FONT}`, NAVY); h.textAlign = "left"; h.textBaseline = "alphabetic";
  return { recto:r, verso:vs };
}

const charge = src => new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`) && window.jspdf) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
const telecharge = (blob, nom) => { const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
let derniere = "";
async function afficher(d){
  const z = document.getElementById("vCarte"); if (!z) return;
  if (!d || !d.carte) { z.hidden = true; z.innerHTML = ""; derniere = ""; return; }
  const k = JSON.stringify(d.carte); if (k === derniere) return; derniere = k;
  const c = await dessinerCarteD(d, true), id = d.jeuneId || "carte";
  z.hidden = false;
  z.innerHTML = `<section class="card"><h2>Ma carte de membre</h2><p>Votre carte, établie par le bureau à partir de votre fiche de recensement. Pour corriger une information, adressez-vous au bureau.</p>
    <div class="kc-m"><img alt="Recto de ma carte de membre"><img alt="Verso de ma carte de membre"></div>
    <div class="kc-b"><button type="button" id="kcImg">Télécharger l'image</button><button type="button" id="kcPdf" class="sec">Télécharger le PDF</button></div><p class="msg" id="kcMsg" role="status"></p></section>`;
  const I = z.querySelectorAll(".kc-m img"); I[0].src = c.recto.toDataURL("image/jpeg", .9); I[1].src = c.verso.toDataURL("image/jpeg", .9);
  document.getElementById("kcImg").onclick = () => { const o = document.createElement("canvas"); o.width = CARTE_W; o.height = CARTE_H * 2 + 30; const g = o.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, o.width, o.height); g.drawImage(c.recto, 0, 0); g.drawImage(c.verso, 0, CARTE_H + 30); o.toBlob(b => telecharge(b, `Ma-carte-de-membre-${id}.png`), "image/png"); };
  document.getElementById("kcPdf").onclick = async () => { const m = document.getElementById("kcMsg"); try { m.textContent = "Préparation du PDF…"; if (!window.jspdf) await charge("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
      const doc = new window.jspdf.jsPDF({ unit:"mm", format:"a4" }), CW = 85.6, CH = 54; doc.setFontSize(13); doc.text("Ma carte de membre", 15, 20); doc.setFontSize(9); doc.setTextColor(90); doc.text("Imprimer à 100 % (taille réelle), découper, coller recto et verso dos à dos.", 15, 27);
      doc.addImage(c.recto.toDataURL("image/jpeg", .92), "JPEG", 15, 40, CW, CH); doc.addImage(c.verso.toDataURL("image/jpeg", .92), "JPEG", 210 - 15 - CW, 40, CW, CH);
      telecharge(new Blob([doc.output("arraybuffer")], { type:"application/pdf" }), `Ma-carte-de-membre-${id}.pdf`); m.textContent = ""; } catch(e) { m.textContent = "Le PDF n'a pas pu être préparé. Vérifiez la connexion Internet."; } };
}
if (window.firebase && firebase.apps && firebase.apps.length) {
  let off = null;
  firebase.auth().onAuthStateChanged(u => { if (off) { off(); off = null; } if (!u) { afficher(null); return; } off = firebase.firestore().doc("espace/" + u.uid).onSnapshot(s => afficher(s.exists ? s.data() : null), () => afficher(null)); });
}
})();
