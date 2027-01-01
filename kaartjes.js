/* ---------- Kaartjesmaker ----------
   Tekent speelkaartjes (voorkant met QR-code, achterkant met antwoord) op A4 en maakt er een PDF van.

   LET OP: er zijn al kaartjes met QR-codes gedrukt. Dit bestand maakt de QR-code niet zelf, maar gebruikt
   qrSegmenten() en maakSvg() uit index.html. Houd dat zo: dan is een QR-code op een kaartje altijd gelijk aan
   een QR-code van de knop "QR-code maken". */
(() => {
  // Alle maten in millimeters, opgemeten uit de Canva-kaartjes.
  const A4 = { b: 210, h: 297 };
  const K = { b: 99.5, h: 136.9, kop: 13.9, rand: 7.5, boog: 27.8, hoek: 10, lijn: 0.3 };
  const QR = { maat: 18.6, inzet: 0.4 };
  const LETTER = 5, REGEL = 6.7;                   // grootte en regelafstand van de tekst
  const ROOD = "#c9302c", GROEN = "#00bf63", INKT = "#000000", LIJNKLEUR = "#222222";

  // Templates voor een nieuw kaartje: alleen een titel en een kleur. Alles blijft daarna aan te passen.
  const TEMPLATES = [
    { titel: "Oplichting",  kleur: "#e5cb1f" },
    { titel: "Neprelaties", kleur: "#e3a225" },
    { titel: "AI",          kleur: "#458f42" }
  ];
  const NIVEAUS = [["tent", "Makkelijk"], ["huis", "Gemiddeld"], ["gebouw", "Moeilijk"]];

  // Het niveau (plaatje linksboven) staat los van het onderwerp; de tent (makkelijk) is de standaard.
  const leeg = template => ({
    template: !!template, titel: template ? template.titel : "", kleur: template ? template.kleur : "#443089", niveau: "tent",
    koptekst: "", teken: "", vraag: "", antwoord: "", goed: false, uitleg: "", klein: "", plaatje: "", plaatjeAchter: ""
  });

  // Kaartjes die al eerder bewaard zijn hebben nog geen "template"-veld: herken ze aan titel en kleur.
  const vanTemplate = k => k.template ?? TEMPLATES.some(t => t.titel.toLowerCase() === k.titel.toLowerCase() && t.kleur === k.kleur);

  const KOPTEKST = "ANTWOORD!";                   // standaardtekst boven de achterkant

  const SLEUTEL = "pz-kaartjes-v1";
  let kaartjes = [], nu = 0, eigenIconen = [], opmaak = { rond: true, spiegel: true, marge: 0 };
  try {
    const b = JSON.parse(localStorage.getItem(SLEUTEL));
    if (b) { kaartjes = b.kaartjes || []; eigenIconen = b.iconen || []; opmaak = Object.assign(opmaak, b.opmaak); }
  } catch (e) {}

  /* ---------- scherm ---------- */
  const doos = document.getElementById("kaartmaker");
  doos.innerHTML = `
    <section id="k-start" class="start hidden"><h2>Maak je eigen speelkaartjes</h2><p>Met een QR-code die de vraag en het antwoord voorleest.</p>
      <ol class="stappen"><li>Kies een onderwerp</li><li>Vul de vakken in</li><li>Download en print</li></ol>
      <div class="templates"></div><button type="button" class="stil k-open">Bewaarde kaartjes openen</button></section>
    <div id="k-werk">
    <nav class="strook" id="k-strook" aria-label="Je kaartjes"></nav>
    <p class="uitleg">Klik op een gestippeld vak om het in te vullen.</p>
    <div class="paar">
      <figure><figcaption><b>Voorkant</b> de vraag</figcaption><div class="papier" id="k-voor"><canvas></canvas><div></div></div></figure>
      <figure><figcaption><b>Achterkant</b> het antwoord</figcaption><div class="papier" id="k-achter"><canvas></canvas><div></div></div></figure>
    </div>
    <p id="k-status" class="status" role="status"></p>
    <div id="k-meld" class="warn hidden" role="status"></div>
    <details id="k-bladen"><summary>Printvoorbeeld en instellingen</summary>
      <label class="vink"><input type="checkbox" id="k-rond"> Twee ronde hoeken</label>
      <label class="vink"><input type="checkbox" id="k-spiegel"> Achterkanten spiegelen (voor dubbelzijdig printen)</label>
      <label for="k-marge">Witruimte langs de papierrand</label>
      <select id="k-marge"><option value="0">Geen: strak in de hoek</option><option value="5">5 mm: als je printer de rand afsnijdt</option></select>
      <div id="k-vellen" class="vellen"></div>
    </details>
    <button type="button" id="k-pdf" class="hoofdknop">&#11015; Download PDF (A4)</button>
    <p class="hint midden">Vier kaartjes per A4. Print op <strong>100%</strong>, dubbelzijdig omslaan over de lange zijde.
    Je kaartjes worden alleen op dit apparaat bewaard.</p>
    <div class="bestanden"><button type="button" id="k-opslaan" class="stil">Kaartjes opslaan als bestand</button><button type="button" class="stil k-open">Bestand openen</button></div>
    <p class="hint midden">Zo neem je ze mee naar een ander apparaat of deel je ze met een collega.</p>
    </div>
    <input type="file" id="k-bestand" accept=".json,application/json" class="hidden">
    <dialog id="k-nieuwvenster" aria-labelledby="k-nieuwkop">
      <div class="venster-kop"><h3 id="k-nieuwkop">Kies een template</h3><button type="button" id="k-annuleer">Annuleren</button></div>
      <p class="hint">Je kunt daarna alles nog aanpassen.</p><div class="templates"></div>
    </dialog>
    <dialog id="k-venster" aria-labelledby="k-kop">
      <div class="venster-kop"><h3 id="k-kop"></h3><button type="button" id="k-dicht">Klaar</button></div>
      <div id="k-inhoud"></div>
    </dialog>`;
  const el = id => document.getElementById("k-" + id);
  const meld = t => { el("meld").textContent = t; el("meld").classList.toggle("hidden", !t); };

  function bewaar() {
    try { localStorage.setItem(SLEUTEL, JSON.stringify({ kaartjes, opmaak, iconen: eigenIconen })); return true; }
    catch (e) { meld("De browser kan niet alles bewaren (te veel of te grote plaatjes). Download de PDF voordat je de pagina sluit."); return false; }
  }

  /* ---------- plaatjes ---------- */
  const geladen = new Map();
  function laad(src) {
    if (!geladen.has(src)) geladen.set(src, new Promise((ok, fout) => {
      const i = new Image();
      i.onload = () => ok(i); i.onerror = () => fout(new Error("plaatje onleesbaar"));
      i.src = src;
    }));
    return geladen.get(src);
  }

  const qrBewaard = new Map();
  function qrVoor(k) {
    const v = k.vraag.replace(/\s+/g, " ").trim();
    const a = [k.antwoord, k.uitleg, k.klein].map(t => t.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ");
    if (!v || !a) return null;
    const sleutel = JSON.stringify([v, a, k.kleur]);
    if (!qrBewaard.has(sleutel)) {
      const svg = maakSvg(qrSegmenten(v, a), k.kleur);
      qrBewaard.set(sleutel, { n: +svg.match(/data-n="(\d+)"/)[1], url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) });
    }
    return qrBewaard.get(sleutel);
  }

  // Wat er nog mist voordat er een QR-code op het kaartje kan ("" als alles er is).
  const ontbreekt = k => [!k.vraag.trim() && "de vraag", !(k.antwoord + k.uitleg + k.klein).trim() && "het antwoord"].filter(Boolean).join(" en ");

  /* ---------- tekenen (de context staat in millimeters) ---------- */
  const font = (g, maat, vet) => { g.font = `${vet ? 700 : 400} ${maat}px "KaartLetter", sans-serif`; };

  function regels(g, tekst, breedte) {
    const uit = [];
    for (const alinea of tekst.trim().split("\n")) {
      let r = "";
      for (let woord of alinea.split(/\s+/)) {
        if (r && g.measureText(r + " " + woord).width <= breedte) { r += " " + woord; continue; }
        if (r) uit.push(r);
        while (woord.length > 1 && g.measureText(woord).width > breedte) {       // heel lang woord: afbreken
          let n = woord.length - 1;
          while (n > 1 && g.measureText(woord.slice(0, n)).width > breedte) n--;
          uit.push(woord.slice(0, n)); woord = woord.slice(n);
        }
        r = woord;
      }
      uit.push(r);
    }
    return tekst.trim() ? uit : [];
  }

  // Verklein de letters tot de tekst in de hoogte past.
  function passend(g, tekst, breedte, hoogte, vet, maat = LETTER) {
    for (;;) {
      font(g, maat, vet);
      const r = regels(g, tekst, breedte), stap = maat * REGEL / LETTER;
      if (r.length * stap <= hoogte || maat <= 2.4) return { r, maat, stap, h: r.length * stap };
      maat -= 0.15;
    }
  }

  function schrijf(g, blok, x, y, vet, kleur, uitlijning = "center") {
    font(g, blok.maat, vet);
    g.fillStyle = kleur; g.textAlign = uitlijning; g.textBaseline = "middle";
    blok.r.forEach((r, n) => g.fillText(r, x, y + (n + 0.5) * blok.stap));
  }

  function inVak(g, img, x, y, b, h) {
    const s = Math.min(b / img.width, h / img.height);
    g.drawImage(img, x + (b - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  }

  // Omtrek van de kaart. Voorkant: ronde hoeken rechtsboven en linksonder; achterkant gespiegeld.
  function omtrek(g, achter) {
    const r = opmaak.rond ? K.hoek : 0;
    const [lb, rb, ro, lo] = achter && opmaak.spiegel ? [r, 0, r, 0] : [0, r, 0, r];
    g.beginPath();
    g.moveTo(lb, 0);
    g.arcTo(K.b, 0, K.b, K.h, rb);
    g.arcTo(K.b, K.h, 0, K.h, ro);
    g.arcTo(0, K.h, 0, 0, lo);
    g.arcTo(0, 0, K.b, 0, lb);
    g.closePath();
  }

  function lijn(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function kwart(g, x, y, van, tot) {
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, K.boog, van, tot); g.closePath();
    g.fillStyle = "#fff"; g.fill();
    g.beginPath(); g.arc(x, y, K.boog, van, tot); g.stroke();
  }

  async function voorkant(g, k, zones) {
    const zone = (soort, x, y, b, h) => { if (zones) zones.push({ soort, x, y, b, h }); };
    g.save(); omtrek(g, false); g.clip();
    g.fillStyle = "#fff"; g.fillRect(0, 0, K.b, K.h);
    g.fillStyle = k.kleur; g.fillRect(0, K.kop, K.b, K.h - K.kop);
    g.fillStyle = "#fff"; g.fillRect(K.rand, K.kop, K.b - 2 * K.rand, K.h - K.kop - K.rand);
    g.strokeStyle = LIJNKLEUR; g.lineWidth = K.lijn;
    g.strokeRect(K.rand, K.kop, K.b - 2 * K.rand, K.h - K.kop - K.rand);
    lijn(g, 0, K.kop, K.b, K.kop);

    // titel: naast de boog linksboven
    let maat = LETTER, x = 51.5;
    font(g, maat);
    if (g.measureText(k.titel).width > 46) x = 60.5;
    const ruimte = opmaak.rond ? 62 : 68;
    while (g.measureText(k.titel).width > ruimte && maat > 2.4) font(g, maat -= 0.15);
    g.fillStyle = INKT; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(k.titel, x, K.kop / 2);

    // vraag en plaatje
    const plaatje = k.plaatje ? await laad(k.plaatje).catch(() => null) : null;
    const tekst = passend(g, k.vraag, 74, plaatje ? 52 : 82, false);
    if (tekst.r.length === 1) schrijf(g, tekst, K.b / 2, 26.7, false, INKT);
    else schrijf(g, tekst, 13.6, 26.7, false, INKT, "left");
    if (plaatje) {
      const boven = 26.7 + Math.max(tekst.h, REGEL) + 3;
      inVak(g, plaatje, 13, boven, K.b - 26, 110 - boven);          // blijft vrij van de boog met de QR-code
    }
    const vraagH = Math.max(tekst.h, (plaatje ? 1 : 2) * REGEL), onderVraag = 26.7 + vraagH + (plaatje ? 0.5 : 2);
    zone("titel", 30, 1.6, opmaak.rond ? 57 : 66, 10.8);
    zone("niveau", 1.3, 1.3, 24.4, 24.4);
    zone("vraag", 12, 24.6, 75.5, onderVraag - 24.6);
    const py = onderVraag + 1.5;
    if (plaatje || 108 - py >= 10) zone("plaatje", 12, py, 75.5, (plaatje ? 110.5 : 108) - py);
    else zone("plaatje", 12, py, 60.5, 128 - py);                 // lange vraag: naast de QR-code langs
    zone("kleur", 0, 30, 7.5, 92);
    zone("kleur", 92, 30, 7.5, 76);
    zone("kleur", 12, 129.4, 56, 7.5);
    zone("qr", 73.8, 111.2, 24.4, 24.4);

    // bogen met niveauplaatje en QR-code
    kwart(g, 0, 0, 0, Math.PI / 2);
    kwart(g, K.b, K.h, Math.PI, 1.5 * Math.PI);
    const picto = k.niveau.startsWith("picto-") && k.niveau.slice(6);
    const eigen = picto && vormVan(picto) ? { url: pictoUrl([picto]) } : eigenIconen.find(i => i.id === k.niveau);
    const eigenPlaatje = eigen ? await laad(eigen.url).catch(() => null) : null;
    if (eigenPlaatje) inVak(g, eigenPlaatje, 1.8, 2.2, 17, 17);
    else {
      const naam = KAART_ONDERDELEN.iconen[k.niveau] ? k.niveau : "tent";
      const vak = { tent: [1.4, 3.8, 20.9], huis: [2.9, 3.7, 15.8], gebouw: [1.2, 2.5, 17.2] }[naam];
      const icoon = await laad(KAART_ONDERDELEN.iconen[naam]);
      g.drawImage(icoon, vak[0], vak[1], vak[2], vak[2] * icoon.height / icoon.width);
    }
    const qr = qrVoor(k);
    if (qr) g.drawImage(await laad(qr.url), K.b - QR.maat - QR.inzet, K.h - QR.maat - QR.inzet, QR.maat, QR.maat);
    g.restore();
    g.strokeStyle = LIJNKLEUR; g.lineWidth = K.lijn; omtrek(g, false); g.stroke();
  }

  async function achterkant(g, k, zones) {
    const zone = (soort, x, y, b, h) => { if (zones) zones.push({ soort, x, y, b, h }); };
    g.fillStyle = "#fff"; omtrek(g, true); g.fill();
    g.strokeStyle = LIJNKLEUR; g.lineWidth = K.lijn; omtrek(g, true); g.stroke();
    lijn(g, 0, K.kop, K.b, K.kop);
    const koptekst = (k.koptekst || "").trim() || KOPTEKST;
    let maat = LETTER;
    font(g, maat);
    while (g.measureText(koptekst).width > 74 && maat > 2.4) font(g, maat -= 0.15);
    g.fillStyle = INKT; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(koptekst, K.b / 2, K.kop / 2, 74);

    // eigen teken, of anders het uitroepteken in driehoek
    const teken = k.teken ? await laad(k.teken).catch(() => null) : null;
    if (teken) inVak(g, teken, K.b / 2 - 14.4, 21.8, 28.8, 24.4);
    else {
      g.strokeStyle = INKT; g.lineWidth = 0.4;
      g.beginPath(); g.moveTo(K.b / 2, 21.8); g.lineTo(K.b / 2 + 14.4, 46.2); g.lineTo(K.b / 2 - 14.4, 46.2); g.closePath(); g.stroke();
      g.fillStyle = INKT;
      g.beginPath(); g.moveTo(K.b / 2 - 1, 30); g.lineTo(K.b / 2 + 1, 30); g.lineTo(K.b / 2 + 0.55, 39); g.lineTo(K.b / 2 - 0.55, 39); g.fill();
      g.beginPath(); g.arc(K.b / 2, 41.7, 1.15, 0, 2 * Math.PI); g.fill();
    }

    const plaatje = k.plaatjeAchter ? await laad(k.plaatjeAchter).catch(() => null) : null;
    const klein = passend(g, k.klein, 80, 12, false, 3.5);
    // Met een plaatje houden antwoord, uitleg en kleine tekst altijd hun eigen plek, ook als ze nog leeg zijn.
    const onder = klein.r.length ? K.h - 5 - klein.h : plaatje ? K.h - 10 : K.h - 4;
    const kop = passend(g, k.antwoord, 76, 16, true);
    const uitleg = passend(g, k.uitleg, 74, plaatje ? 30 : onder - 52 - kop.h - 5, false);
    const kopH = plaatje ? Math.max(kop.h, REGEL) : kop.h, tussen = plaatje ? 3 : 5;
    const totaal = plaatje ? kopH + tussen + Math.max(uitleg.h, 2 * REGEL) : kop.h + (uitleg.h ? 5 + uitleg.h : 0);
    // zonder plaatje op de vaste plek uit het ontwerp; bij veel tekst schuift alles omhoog
    const y = plaatje ? onder - totaal - 1 : Math.max(50, Math.min(79, onder - totaal));
    if (plaatje) inVak(g, plaatje, 12, 50, K.b - 24, Math.max(10, y - 53));
    schrijf(g, kop, K.b / 2, y, true, k.goed ? GROEN : ROOD);
    schrijf(g, uitleg, K.b / 2, y + kopH + tussen, false, INKT);
    schrijf(g, klein, K.b / 2, onder, false, INKT);
    // Klikvakken: van boven naar beneden, altijd met minstens 1,2 mm ertussen.
    const lucht = 1.2, tekstboven = y + kopH + tussen;
    const u0 = tekstboven - 1, a1 = Math.min(u0 - lucht, y + Math.max(kop.h, REGEL) + 0.3), a0 = Math.min(y - 0.3, a1 - 7);
    const kleinBoven = klein.r.length ? onder + 0.3 : K.h - 9;
    const kleinKnop = !klein.r.length && tekstboven + uitleg.h > kleinBoven - lucht;     // de uitleg staat op die plek
    const u1 = Math.min(Math.max(u0 + 14, tekstboven + uitleg.h), kleinKnop ? K.h - 2 : kleinBoven - (klein.r.length ? 0.8 : lucht));
    // Is er geen ruimte meer voor een vak, dan komt er een klein knopje in de marge.
    const knopje = (soort, y) => { if (zones) zones.push({ soort, x: 1.5, y, b: 9, h: 9, knopje: true }); };
    zone("koptekst", 12, 1.6, 75.5, 10.8);
    zone("teken", K.b / 2 - 15.5, 20.5, 31, 27);
    if (a0 - lucht - 49 >= 7) zone("plaatjeAchter", 12, 49, 75.5, a0 - lucht - 49);
    else knopje("plaatjeAchter", 50);
    zone("antwoord", 12, a0, 75.5, a1 - a0);
    zone("uitleg", 12, u0, 75.5, u1 - u0);
    if (kleinKnop) knopje("klein", K.h - 22);
    else zone("klein", 12, kleinBoven, 75.5, klein.r.length ? Math.min(klein.h, K.h - kleinBoven - 0.5) : 7.5);
  }

  // Eén A4 tekenen: vier kaartjes tegen elkaar in de hoek, zodat je zo min mogelijk hoeft te knippen.
  async function vel(canvas, vier, achter, dpi) {
    canvas.width = Math.round(A4.b / 25.4 * dpi);
    canvas.height = Math.round(A4.h / 25.4 * dpi);
    const g = canvas.getContext("2d", { alpha: false });
    g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(canvas.width / A4.b, 0, 0, canvas.height / A4.h, 0, 0);
    for (let n = 0; n < vier.length; n++) {
      const kolom = n % 2, rij = Math.floor(n / 2), m = +opmaak.marge;
      let x = m + kolom * K.b;
      if (achter && opmaak.spiegel) x = A4.b - m - (kolom + 1) * K.b;
      g.save(); g.translate(x, m + rij * K.h);
      await (achter ? achterkant : voorkant)(g, vier[n]);
      g.restore();
    }
  }

  /* ---------- PDF ---------- */
  async function beeld(canvas) {
    if (window.CompressionStream) {                    // zonder kwaliteitsverlies
      const p = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      const rgb = new Uint8Array(canvas.width * canvas.height * 3);
      for (let i = 0, j = 0; i < p.length; i += 4) { rgb[j++] = p[i]; rgb[j++] = p[i + 1]; rgb[j++] = p[i + 2]; }
      const s = new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"));
      return { filter: "FlateDecode", data: new Uint8Array(await new Response(s).arrayBuffer()) };
    }
    const b = atob(canvas.toDataURL("image/jpeg", 0.95).split(",")[1]);
    return { filter: "DCTDecode", data: Uint8Array.from(b, c => c.charCodeAt(0)) };
  }

  async function maakPdf() {
    const DPI = 400, pt = [595.28, 841.89];
    const canvas = document.createElement("canvas"), bladen = [];
    for (let i = 0; i < kaartjes.length; i += 4)
      for (const achter of [false, true]) {
        await vel(canvas, kaartjes.slice(i, i + 4), achter, DPI);
        bladen.push(Object.assign(await beeld(canvas), { b: canvas.width, h: canvas.height }));
      }
    const delen = [], plek = [];
    let lengte = 0;
    const voeg = d => { const u = typeof d === "string" ? new TextEncoder().encode(d) : d; delen.push(u); lengte += u.length; };
    const object = (nr, kop, stroom) => {
      plek[nr] = lengte;
      voeg(`${nr} 0 obj\n${kop}\n`);
      if (stroom !== undefined) { voeg("stream\n"); voeg(stroom); voeg("\nendstream\n"); }
      voeg("endobj\n");
    };
    voeg("%PDF-1.5\n");
    object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
    object(2, `<< /Type /Pages /Count ${bladen.length} /Kids [${bladen.map((_, n) => `${3 + n * 3} 0 R`).join(" ")}] >>`);
    bladen.forEach((s, n) => {
      const p = 3 + n * 3, teken = `q ${pt[0]} 0 0 ${pt[1]} 0 0 cm /I Do Q`;
      object(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt[0]} ${pt[1]}] /Resources << /XObject << /I ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
      object(p + 1, `<< /Length ${teken.length} >>`, teken);
      object(p + 2, `<< /Type /XObject /Subtype /Image /Width ${s.b} /Height ${s.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${s.filter} /Length ${s.data.length} >>`, s.data);
    });
    const xref = lengte, aantal = plek.length;
    voeg(`xref\n0 ${aantal}\n0000000000 65535 f \n`);
    for (let i = 1; i < aantal; i++) voeg(String(plek[i]).padStart(10, "0") + " 00000 n \n");
    voeg(`trailer\n<< /Size ${aantal} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(delen, { type: "application/pdf" });
  }

  const PRULLENBAK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z"/></svg>';

  // De stippellijn om een klikvak. Bij het niveau en de QR-code volgt hij de kwartcirkel van het kaartje.
  function rand(soort) {
    const vorm = soort === "niveau" ? "M0 0H100C100 55 55 100 0 100Z" : soort === "qr" ? "M100 100H0C0 45 45 0 100 0Z" : "";
    return vorm ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${vorm}" vector-effect="non-scaling-stroke"/></svg>`
      : '<svg aria-hidden="true"><rect width="100%" height="100%" rx="9"/></svg>';
  }
  const VERF = '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a9 9 0 0 0 0 18c.8 0 1.5-.7 1.5-1.5 0-.4-.2-.7-.4-1-.2-.3-.4-.6-.4-1 0-.8.7-1.500 1.500-1.500H16a5 5 0 0 0 5-5c0-4.400-4-8-9-8zM6.500 12a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm3-4a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm5 0a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm3 4a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3z"/></svg></i>';

  /* ---------- het klikbare kaartje: voor- en achterkant van één kaartje ---------- */
  let open = null, ronde = 0, wachtTimer;

  const NAMEN = {
    titel: "Titel en onderwerp", niveau: "Niveau", vraag: "Vraag", plaatje: "Plaatje bij de vraag", kleur: "Kleur van de rand",
    qr: "QR-code", koptekst: "Tekst bovenaan", teken: "Waarschuwingsteken", antwoord: "Kort antwoord", uitleg: "Uitleg", klein: "Kleine tekst onderaan", plaatjeAchter: "Plaatje bij het antwoord"
  };
  // Tekst in een vak dat nog leeg is (alleen op het scherm, niet in de PDF).
  const LEEG = { titel: "Titel", vraag: "+ Vraag", plaatje: "+ Plaatje", qr: "QR", antwoord: "+ Antwoord", uitleg: "+ Uitleg", klein: "+ Kleine tekst", plaatjeAchter: "+ Plaatje" };
  // Deze velden leest de QR-code voor; op het scherm krijgen ze een luidsprekertje.
  const GELEZEN = ["vraag", "antwoord", "uitleg", "klein"];
  const SPEAKER = '<svg class="speaker" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  // Regeltje bovenin het venster, zodat dit niet op het kaartje zelf hoeft te staan.
  const UITLEG = { vraag: "", antwoord: "", uitleg: "", klein: "Optioneel. ", plaatje: "Optioneel.", plaatjeAchter: "Optioneel." };

  function teken() {
    clearTimeout(wachtTimer);
    wachtTimer = setTimeout(doeTeken, 60);
  }

  // Eén kant van één kaartje op een eigen canvas, met de plekken waar je kunt klikken.
  async function kaartBeeld(k, achter, breed) {
    const c = document.createElement("canvas");
    c.width = Math.round(breed); c.height = Math.round(breed * K.h / K.b);
    const g = c.getContext("2d"), vakken = [];
    g.setTransform(c.width / K.b, 0, 0, c.width / K.b, 0, 0);
    await (achter ? achterkant : voorkant)(g, k, vakken);
    return { c, vakken };
  }
  function toonOp(doek, c) {
    doek.width = c.width; doek.height = c.height;
    doek.getContext("2d").drawImage(c, 0, 0);
  }

  async function doeTeken() {
    const dit = ++ronde, i = nu, k = kaartjes[i];
    el("start").classList.toggle("hidden", !!k);
    el("werk").classList.toggle("hidden", !k);
    if (!k) return;
    const dicht = Math.min(2, window.devicePixelRatio || 1);
    for (const [naam, achter] of [["voor", false], ["achter", true]]) {
      const papier = el(naam);
      const { c, vakken } = await kaartBeeld(k, achter, (papier.clientWidth || 340) * dicht);
      if (dit !== ronde) return;
      toonOp(papier.firstElementChild, c);
      zetVakken(papier.lastElementChild, vakken, i);
    }
    await tekenStrook(dit);
    if (el("bladen").open) await tekenBladen(dit);
    if (dit !== ronde) return;
    const mist = ontbreekt(k), status = el("status");
    status.textContent = mist ? `Voor de QR-code nog invullen: ${mist}.` : "\u2713 De QR-code staat op dit kaartje.";
    status.classList.toggle("klaar", !mist);
    const qr = qrVoor(k);
    meld(qr && qr.n > 57 ? "Let op: dit kaartje heeft veel tekst, daardoor is de QR-code heel fijn. Maak de tekst korter, of test hem na het printen met je telefoon." :
      location.protocol === "file:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ?
        "Let op: deze pagina draait op je eigen computer. Deel geen kaartjes die je hier maakt: de QR-code werkt niet op andere telefoons." : "");
  }

  // Rijtje kleine kaartjes met nummers, om te wisselen.
  async function tekenStrook(dit) {
    const strook = el("strook");
    if (strook.children.length !== kaartjes.length + 1) {
      strook.replaceChildren(...kaartjes.map((_, n) => {
        const b = maak("button", { type: "button", className: "duim" }, [maak("canvas"), maak("span", { textContent: n + 1 })]);
        b.onclick = () => { nu = n; teken(); };
        const bak = knop("", () => verwijder(n), "prullenbak");
        bak.innerHTML = PRULLENBAK;
        bak.title = "Verwijderen";
        bak.setAttribute("aria-label", `Kaartje ${n + 1} verwijderen`);
        return maak("div", { className: "duimvak" }, [b, bak]);
      }), knop("+ Nieuw", nieuw, "duim plus"));
      strook.dataset.vers = "1";
    }
    const alle = strook.dataset.vers === "1";
    for (let n = 0; n < kaartjes.length; n++) {
      const b = strook.children[n].firstElementChild;
      b.setAttribute("aria-current", n === nu);
      b.setAttribute("aria-label", `Kaartje ${n + 1}: ${kaartjes[n].vraag || "nog leeg"}`);
      if (!alle && n !== nu) continue;
      const { c } = await kaartBeeld(kaartjes[n], false, 150);
      if (dit !== ronde) return;
      toonOp(b.firstElementChild, c);
    }
    strook.dataset.vers = "";
    const b = strook.children[nu];                // het gekozen kaartje in beeld schuiven, zonder de pagina te verschuiven
    if (b.offsetLeft < strook.scrollLeft || b.offsetLeft + b.offsetWidth > strook.scrollLeft + strook.clientWidth)
      strook.scrollLeft = b.offsetLeft - strook.clientWidth / 2;
  }

  // De A4-bladen zoals ze in de PDF komen, met op het scherm het kaartnummer erbij.
  async function tekenBladen(dit) {
    const uit = [];
    for (let i = 0; i < kaartjes.length; i += 4)
      for (const achter of [false, true]) {
        const c = document.createElement("canvas"), vier = kaartjes.slice(i, i + 4);
        await vel(c, vier, achter, 60);
        if (dit !== ronde) return;
        const g = c.getContext("2d"), m = +opmaak.marge;
        g.setTransform(c.width / A4.b, 0, 0, c.height / A4.h, 0, 0);
        vier.forEach((_, n) => {
          const x = achter && opmaak.spiegel ? A4.b - m - (n % 2 + 1) * K.b : m + (n % 2) * K.b;
          const y = m + Math.floor(n / 2) * K.h;
          g.fillStyle = "rgba(68,48,137,.9)"; g.beginPath(); g.arc(x + K.b / 2, y + K.h * .82, 9, 0, 2 * Math.PI); g.fill();
          g.fillStyle = "#fff"; font(g, 10, true); g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(i + n + 1, x + K.b / 2, y + K.h * .82);
        });
        uit.push(maak("figure", {}, [c, maak("figcaption", { textContent: `Blad ${i / 4 + 1}, ${achter ? "achterkanten" : "voorkanten"}` })]));
      }
    el("vellen").replaceChildren(...uit);
  }

  function zetVakken(houder, vakken, i) {
    const actief = document.activeElement;
    const focus = actief && houder.contains(actief) ? actief.dataset.vak : null;
    houder.innerHTML = "";
    const teller = {};
    for (const v of vakken) {
      const k = kaartjes[i];
      const vol = v.soort === "qr" ? !!qrVoor(k) : ["niveau", "kleur", "koptekst", "teken"].includes(v.soort) ? true : !!k[v.soort];
      const b = maak("button", { type: "button", className: `vak ${v.soort}${vol ? " vol" : ""}${v.knopje ? " knopje" : ""}`, title: NAMEN[v.soort] });
      b.dataset.vak = `${i}-${v.soort}-${teller[v.soort] = (teller[v.soort] || 0) + 1}`;
      Object.assign(b.style, { left: v.x / K.b * 100 + "%", top: v.y / K.h * 100 + "%", width: v.b / K.b * 100 + "%", height: v.h / K.h * 100 + "%" });
      if (v.soort === "kleur") {
        if (teller.kleur === 1) b.innerHTML = VERF;
      } else if (v.knopje) {
        b.textContent = "+";
        b.title = NAMEN[v.soort];
      } else {
        b.innerHTML = rand(v.soort);
        if (!vol) {
          const label = maak("span", { textContent: LEEG[v.soort] });
          if (GELEZEN.includes(v.soort)) label.insertAdjacentHTML("beforeend", SPEAKER);
          b.append(label);
        }
      }
      if (open && open.i === i && open.soort === v.soort) b.classList.add("actief");
      b.setAttribute("aria-label", NAMEN[v.soort] + (GELEZEN.includes(v.soort) ? " (wordt voorgelezen)" : ""));
      b.onclick = () => openVak(i, v.soort);
      if (["plaatje", "plaatjeAchter", "teken"].includes(v.soort)) {       // een foto erop slepen mag ook
        b.ondragover = e => e.preventDefault();
        b.ondrop = e => { e.preventDefault(); zetPlaatje(i, v.soort, e.dataTransfer.files[0]); };
      }
      houder.appendChild(b);
      if (focus === b.dataset.vak && !el("venster").open) b.focus();
    }
  }

  function nieuw() { el("nieuwvenster").showModal(); }
  function voegToe(template) {
    if (el("nieuwvenster").open) el("nieuwvenster").close();
    kaartjes.push(leeg(template)); nu = kaartjes.length - 1;
    bewaar(); teken();
  }
  for (const houder of doos.querySelectorAll(".templates"))
    for (const t of [...TEMPLATES, null]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "template" + (t ? "" : " blanco");
      if (t) b.style.setProperty("--kleur", t.kleur);
      b.textContent = t ? t.titel : "Leeg kaartje";
      b.onclick = () => voegToe(t);
      houder.appendChild(b);
    }
  el("annuleer").onclick = () => el("nieuwvenster").close();

  /* ---------- het bewerkvenster: alleen wat bij het aangeklikte vak hoort ---------- */
  function maak(soort, eigenschappen, kinderen = []) {
    const e = Object.assign(document.createElement(soort), eigenschappen);
    e.append(...kinderen);
    return e;
  }
  const knop = (tekst, klik, klas = "") => maak("button", { type: "button", className: klas, onclick: klik }, [tekst]);

  function wijzig(velden) {
    Object.assign(kaartjes[open.i], velden);
    bewaar(); teken();
  }
  function tekstveld(veld, label, regels) {
    const t = maak(regels ? "textarea" : "input", { id: "k-veld", value: kaartjes[open.i][veld] });
    if (regels) t.rows = regels; else t.type = "text";
    t.oninput = () => wijzig({ [veld]: t.value });
    return [maak("label", { htmlFor: "k-veld", textContent: label }), t];
  }
  // Rij knoppen waarvan er één gekozen is.
  function keuzes(opties, gekozen, kies, klas) {
    const rij = maak("div", { className: "keuzes " + (klas || "") });
    for (const [waarde, inhoud, naam] of opties) {
      const b = knop("", () => { kies(waarde); for (const x of rij.children) x.setAttribute("aria-pressed", x === b); });
      b.append(...inhoud);
      if (naam) b.setAttribute("aria-label", naam);
      b.setAttribute("aria-pressed", waarde === gekozen);
      rij.append(b);
    }
    return rij;
  }
  
  // Een eigen niveau-icoon blijft bewaard, zodat je het bij elk kaartje kunt kiezen.
  async function voegIcoonToe(bestand) {
    if (!bestand || !open) return;
    let url;
    try { url = await verklein(bestand, 400, "image/png"); } catch (e) { meld("Dit plaatje kan niet worden geopend. Kies een JPG of PNG."); return; }
    const id = "eigen-" + Date.now();
    eigenIconen.push({ id, url });
    wijzig({ niveau: id }); vulVenster();
  }

  async function zetPlaatje(i, veld, bestand) {
    if (!bestand) return;
    // Het teken houdt zijn doorzichtige achtergrond, foto's worden JPG.
    try { kaartjes[i][veld] = await (veld === "teken" ? verklein(bestand, 600, "image/png") : verklein(bestand)); } catch (e) { meld("Dit plaatje kan niet worden geopend. Kies een JPG of PNG."); return; }
    bewaar(); teken();
    if (open && open.i === i && open.soort === veld) vulVenster();
  }

  const EDITORS = {
    titel: () => tekstveld("titel", "Titel bovenaan"),
    niveau(k) {
      const opties = [
        ...NIVEAUS.map(([n, t]) => [n, [maak("img", { src: KAART_ONDERDELEN.iconen[n], alt: "" }), t]]),
        ...eigenIconen.map((i, n) => [i.id, [maak("img", { src: i.url, alt: "" }), `Eigen ${n + 1}`]])
      ];
      const invoer = maak("input", { type: "file", accept: "image/*", className: "hidden" });
      invoer.onchange = () => voegIcoonToe(invoer.files[0]);
      const uit = [keuzes(opties, k.niveau, n => { wijzig({ niveau: n }); vulVenster(); }, "groot"), invoer,
        knop("+ Eigen moeilijkheidsicoon toevoegen", () => invoer.click(), "breed"),
        maak("p", { className: "hint", textContent: "Het beste werkt een zwart plaatje met een witte of doorzichtige achtergrond." }),
        pictoLijst("Of gebruik een pictogram", [k.niveau.slice(6)], naam => { wijzig({ niveau: "picto-" + naam }); vulVenster(); })];
      if (eigenIconen.some(i => i.id === k.niveau)) uit.push(knop("Dit eigen icoon verwijderen", async () => {
        if (!await venster("Dit icoon verwijderen? Kaartjes die het gebruiken krijgen weer de tent.", "Verwijderen")) return;
        eigenIconen = eigenIconen.filter(i => i.id !== k.niveau);
        for (const x of kaartjes) if (x.niveau === k.niveau) x.niveau = "tent";
        el("strook").replaceChildren();
        bewaar(); teken(); vulVenster();
      }, "breed"));
      return uit;
    },
    kleur(k) {
      const eigen = maak("input", { type: "color", id: "k-veld", value: k.kleur });
      const opties = TEMPLATES.map(o => {
        const stip = maak("i", { className: "stip" }); stip.style.background = o.kleur;
        return [o.kleur, [stip, o.titel]];
      });
      const rij = keuzes(opties, k.kleur, w => { eigen.value = w; wijzig({ kleur: w }); });
      eigen.oninput = () => { wijzig({ kleur: eigen.value }); for (const x of rij.children) x.setAttribute("aria-pressed", "false"); };
      return [rij, maak("div", { className: "kleurrij" }, [maak("label", { htmlFor: "k-veld", textContent: "Eigen kleur" }), eigen])];
    },
    vraag: () => tekstveld("vraag", "Wat is de vraag?", 4),
    antwoord(k) {
      return [...tekstveld("antwoord", "Kort antwoord (bijv. Nee!)"),
        keuzes([[false, ["Rood (fout)"]], [true, ["Groen (goed)"]]], k.goed, w => wijzig({ goed: w }), "goedfout")];
    },
    uitleg: () => tekstveld("uitleg", "Waarom is dat het antwoord?", 4),
    klein: () => tekstveld("klein", "Kleine tekst onderaan"),
    koptekst(k) {
      const t = maak("input", { id: "k-veld", type: "text", value: k.koptekst || KOPTEKST, placeholder: KOPTEKST, maxLength: 40 });
      t.oninput = () => wijzig({ koptekst: t.value === KOPTEKST ? "" : t.value });
      return [maak("label", { htmlFor: "k-veld", textContent: "Tekst boven de antwoordkant" }), t,
        knop(`Standaard terugzetten (${KOPTEKST})`, () => { wijzig({ koptekst: "" }); vulVenster(); }, "breed")];
    },
    teken(k) {
      const uit = plaatjeKiezer(k, "teken", "Standaard teken terugzetten");
      uit.unshift(maak("p", { className: "hint", textContent: k.teken ? "Je gebruikt een eigen teken." : "Nu staat het standaard waarschuwingsteken op het kaartje." }));
      return uit;
    },
    plaatje: k => plaatjeKiezer(k, "plaatje"),
    plaatjeAchter: k => plaatjeKiezer(k, "plaatjeAchter"),
    qr(k) {
      const v = k.vraag.trim(), a = [k.antwoord, k.uitleg, k.klein].map(t => t.trim()).filter(Boolean).join(" ");
      const uit = [maak("p", { className: "hint", textContent: "De QR-code komt vanzelf op het kaartje. De telefoon leest voor:" }),
        maak("p", {}, [maak("strong", { textContent: "Vraag: " }), v || "(nog leeg)"]),
        maak("p", {}, [maak("strong", { textContent: "Antwoord: " }), a || "(nog leeg)"])];
      if (v && a) uit.push(knop("\u25B6 Test de code", () =>
        window.open(qrSegmenten(v.replace(/\s+/g, " "), a.replace(/\s+/g, " ")).map(s => s[0]).join(""), "_blank"), "breed"));
      else uit.push(maak("p", { className: "hint", textContent: "Vul eerst de vraag (voorkant) en het antwoord (achterkant) in." }));
      return uit;
    }
  };

  // Zelfgetekende pictogrammen (viewBox 0 0 100 100), dus geen licentie van anderen nodig.
  const PICTOGRAMMEN = [
    ["Geld", '<circle cx="50" cy="50" r="40"/><path d="M66 34C50 22 33 34 33 50S50 78 66 66M22 44h30M22 57h28"/>'],
    ["Telefoon", '<rect x="28" y="8" width="44" height="84" rx="9"/><path d="M43 80h14"/>'],
    ["Bericht", '<path d="M10 20h80v50H44L24 87V70H10z"/><path d="M28 38h44M28 53h28"/>'],
    ["Hulp vragen", '<circle cx="31" cy="27" r="13"/><circle cx="69" cy="27" r="13"/><path d="M9 88V68q0-18 22-18t22 18v20M47 88V68q0-18 22-18t22 18v20"/>'],
    ["Stop", '<path d="M32 8h36l24 24v36L68 92H32L8 68V32z" fill="#c9302c" stroke="#c9302c"/><path d="M27 50h46" stroke="#fff" stroke-width="13"/>'],
    ["Goed", '<circle cx="50" cy="50" r="41" fill="#14803c" stroke="#14803c"/><path d="M29 52l15 15 28-31" stroke="#fff" stroke-width="11"/>'],
    ["Vraag", '<circle cx="50" cy="50" r="41"/><path d="M37 39q0-14 13-14t13 13q0 8-8 12t-5 12"/><path d="M50 75v1" stroke-width="10"/>'],
    ["Wachtwoord", '<rect x="18" y="43" width="64" height="48" rx="7"/><path d="M31 43V29q0-20 19-20t19 20v14M50 61v13"/>'],
    ["Verliefd", '<path d="M50 88C20 66 8 50 8 33q0-20 21-20 14 0 21 13 7-13 21-13 21 0 21 20c0 17-12 33-42 55z" fill="#c9302c" stroke="#c9302c"/>'],
    ["Robot", '<rect x="18" y="30" width="64" height="56" rx="10"/><path d="M50 30V14M8 50v16M92 50v16M36 70h28"/><circle cx="50" cy="11" r="4"/><circle cx="36" cy="51" r="5"/><circle cx="64" cy="51" r="5"/>'],
    ["Foto", '<rect x="8" y="18" width="84" height="64" rx="7"/><circle cx="33" cy="39" r="8"/><path d="M14 76l26-24 16 15 13-12 18 18"/>'],
    ["Klikken", '<path d="M38 35l44 18-19 7-7 19z" fill="#000"/><path d="M27 10v13M8 29h13M12 11l10 10M47 13l-8 10M12 48l10-8"/>'],
    ["Pinpas", '<rect x="7" y="22" width="86" height="58" rx="8"/><path d="M7 39h86" stroke-width="12"/><path d="M19 66h20"/>'],
    ["E-mail", '<rect x="8" y="22" width="84" height="58" rx="6"/><path d="M11 27l39 30 39-30"/>'],
    ["Pas op", '<path d="M50 9l43 78H7z" fill="#ffd21f"/><path d="M50 38v21M50 73v1" stroke-width="9"/>'],
    ["Wachten", '<circle cx="50" cy="50" r="41"/><path d="M50 25v26l17 10"/>'],
    ["Huis", '<path d="M8 50L50 13l42 37M19 43v45h62V43M41 88V62h18v26"/>'],
    ["Blij", '<circle cx="50" cy="50" r="41"/><path d="M31 59q19 24 38 0M36 37v4M64 37v4"/>'],
    ["Verdrietig", '<circle cx="50" cy="50" r="41"/><path d="M31 70q19-22 38 0M36 37v4M64 37v4"/>'],
    ["Computer", '<rect x="16" y="18" width="68" height="47" rx="5"/><path d="M5 80h90"/>'],
    ["Cadeau", '<path d="M15 45h70v43H15zM9 31h82v14H9zM50 31v57M50 31C27 31 27 10 40 13q9 3 10 18 1-15 10-18c13-3 13 18-10 18"/>'],
    ["Kijken", '<path d="M6 50q44-52 88 0-44 52-88 0z"/><circle cx="50" cy="50" r="12" fill="#000"/>'],
    ["Praten", '<path d="M50 14c24 0 42 13 42 31S74 76 50 76q-7 0-13-1L17 88l6-20Q8 58 8 45c0-18 18-31 42-31z"/><path d="M31 45v1M50 45v1M69 45v1" stroke-width="10"/>'],
    ["Ster", '<path d="M50 8l12 27 30 3-22 20 6 30-26-15-26 15 6-30L8 38l30-3z" fill="#ffd21f"/>'],
    ["Bankbiljet", '<rect x="6" y="27" width="88" height="46" rx="5"/><circle cx="50" cy="50" r="12"/><path d="M17 50h4M79 50h4"/>'],
    ["Chatten", '<path d="M8 14h54v36H34L20 62V50H8z"/><path d="M68 34h24v36H80v12L66 70H42V58"/><path d="M22 32h1M35 32h1M48 32h1" stroke-width="9"/>'],
    ["Bellen", '<path d="M24 10l16 22-10 11q10 20 28 28l11-10 22 16-9 13q-8 8-22 3C35 82 17 63 9 39q-5-14 3-22z"/><path d="M58 22q17 3 20 20M62 7q27 5 31 31"/>'],
    ["Persoon", '<circle cx="50" cy="30" r="20"/><path d="M14 90v-8q0-26 36-26t36 26v8z"/>'],
    ["Vrienden", '<circle cx="50" cy="25" r="13"/><circle cx="18" cy="36" r="10"/><circle cx="82" cy="36" r="10"/><path d="M29 85V68q0-19 21-19t21 19v17M6 85V68q0-14 16-14M94 85V68q0-14-16-14"/>'],
    ["Adres", '<path d="M50 67C38 52 29 42 29 30a21 21 0 0 1 42 0c0 12-9 22-21 37z"/><circle cx="50" cy="30" r="7"/><path d="M24 62L8 91h84L76 62"/>'],
    ["Kleding", '<path d="M32 13L9 28l11 19 10-5v45h40V42l10 5 11-19-23-15q-18 15-36 0z"/>'],
    ["Kruis", '<path d="M18 18l64 64M82 18L18 82" stroke="#c9302c" stroke-width="16"/>'],
    ["Geheim", '<circle cx="50" cy="50" r="41"/><path d="M34 36v3M66 36v3M32 60l36 18M68 60L32 78"/>'],
    ["Boos", '<path d="M18 40q22 0 22-22M60 18q0 22 22 22M82 60q-22 0-22 22M40 82q0-22-22-22" stroke="#c9302c" stroke-width="10"/>'],
    ["Drinken", '<path d="M16 22h68L50 58zM50 58v29M32 88h36M60 38l18-30"/>'],
    ["Film", '<rect x="12" y="40" width="76" height="46" rx="4"/><path d="M12 40L9 24l73-14 3 15zM29 21l10 12M52 16l10 13M27 58h46M27 71h46"/>'],
    ["Verjaardag", '<rect x="15" y="51" width="70" height="36" rx="6"/><path d="M15 64q9 10 18 0t17 0 18 0 17 0M50 51V33"/><path d="M50 12q9 11 0 16-9-5 0-16z" fill="#ffd21f"/>'],
    ["Schoen", '<path d="M8 40q17 9 28-7l14 19q10 10 28 12 16 3 16 15H8z"/><path d="M42 42l-9 8M50 52l-9 7M8 68h86"/>'],
    ["Microfoon", '<rect x="35" y="8" width="30" height="51" rx="15" fill="#000"/><path d="M22 45q0 29 28 29t28-29M50 74v17M33 91h34"/>'],
    ["Stem", '<path d="M8 44v12M20 32v36M32 18v64M44 38v24M56 10v80M68 30v40M80 22v56M92 44v12"/>'],
    ["Video", '<rect x="7" y="21" width="86" height="58" rx="15" fill="#c9302c" stroke="#c9302c"/><path d="M41 36v28l25-14z" fill="#fff" stroke="#fff"/>'],
    ["Boek", '<path d="M50 24Q32 10 8 18v63q24-7 42 7 18-14 42-7V18q-24-8-42 6zM50 24v63M19 35l20 3M19 51l20 3M61 38l20-3M61 54l20-3"/>'],
    ["Slim AI", '<path d="M30 90V72Q14 59 14 42 16 10 50 10q33 2 34 34l8 15h-8v15H66v16"/><circle cx="38" cy="33" r="5"/><circle cx="62" cy="43" r="5"/><circle cx="38" cy="56" r="5"/><path d="M43 34l14 8M57 46l-14 8"/>'],
    ["Nep of echt", '<circle cx="42" cy="42" r="31"/><path d="M64 65l26 26" stroke-width="12"/><path d="M31 34q0-11 11-11t11 10q0 6-7 9t-4 9M42 61v1"/>']
  ];

  // Kant-en-klaar, gebaseerd op de situaties op de bestaande kaartjes. Het eerste pictogram komt op het scherm.
  const COMBINATIES = [
    ["Prijs betalen", "telefoon", ["Bankbiljet", "Cadeau"]],
    ["Klik op de link", "telefoon", ["Klikken", "Pas op"]],
    ["Onbekend nummer", "telefoon", ["Bellen", "Vraag"]],
    ["Geld vragen", "telefoon", ["Chatten", "Bankbiljet", "Vraag"]],
    ["Online winkel", "telefoon", ["Schoen", "Bankbiljet"]],
    ["Lieve berichtjes", "telefoon", ["Chatten", "Verliefd", "Verliefd"]],
    ["Boos worden", "telefoon", ["Chatten", "Verliefd", "Boos"]],
    ["Geheim houden", "telefoon", ["Chatten", "Verliefd", "Geheim"]],
    ["Adres delen", "telefoon", ["Adres", "Vraag"]],
    ["Blote foto", "telefoon", ["Kleding", "Kruis"]],
    ["Wachtwoord", "telefoon", ["Wachtwoord", "Vraag"]],
    ["Afspreken", "telefoon", ["Persoon", "Drinken", "Blij"]],
    ["Geen vrienden", "telefoon", ["Vrienden", "Kruis"]],
    ["Nagemaakte stem", "telefoon", ["Stem", "Microfoon", "Vraag"]],
    ["Filmpje echt?", "laptop", ["Video", "Nep of echt"]],
    ["Huiswerk met AI", "laptop", ["Slim AI", "Boek"]]
  ];
  const MAX_PICTO = 4;
  const vormVan = naam => (PICTOGRAMMEN.find(p => p[0] === naam) || [])[1];
  // Speelse opstellingen per aantal: [links, boven, grootte, draaiing]. "hoog" is voor de voorkant,
  // "breed" voor de antwoordkant, want daar is het vak lager.
  const OPSTELLING = {
    hoog: {
      2: [[0, 0, 115, -14], [85, 80, 115, 14]],                                          // schuin onder elkaar
      3: [[55, 0, 105, 0], [0, 95, 105, -15], [110, 95, 105, 15]],                       // driehoek
      4: [[0, 12, 105, -15], [115, 0, 90, 12], [10, 125, 90, 14], [105, 105, 110, -10]]  // losjes gestrooid
    },
    breed: {
      2: [[0, 0, 105, -14], [100, 35, 105, 14]],
      3: [[0, 80, 115, -16], [92, 0, 125, 0], [195, 80, 115, 16]],                       // driehoek
      4: [[0, 70, 115, -16], [80, 0, 115, 10], [172, 72, 115, -10], [250, 2, 115, 16]]  // golfje
    }
  };
  // Een telefoon of laptop om het eerste pictogram heen. "plek" is waar dat pictogram op het scherm komt,
  // "rond" zijn de plekken voor de andere pictogrammen: [links, boven, grootte, draaiing].
  const SCHERMEN = {
    telefoon: {
      vorm: '<rect x="4" y="4" width="112" height="202" rx="18" fill="#000"/><rect x="13" y="24" width="94" height="154" fill="#fff" stroke="none"/><path d="M50 15h20" stroke="#fff" stroke-width="5"/><circle cx="60" cy="192" r="7" stroke="#fff" stroke-width="3"/>',
      vak: [0, 0, 120, 210], plek: [19, 60, 82, 0],
      rond: [[-92, 22, 82, -14], [130, 45, 82, 14], [-84, 125, 76, 10]]
    },
    laptop: {
      vorm: '<rect x="22" y="6" width="166" height="118" rx="10" stroke-width="10"/><path d="M4 142h202l-18-18H22z"/>',
      vak: [0, 0, 210, 148], plek: [60, 21, 90, 0],
      rond: [[-85, 35, 82, -13], [212, 25, 82, 13], [-75, -55, 72, 10]]
    }
  };
  const stukje = (naam, [x, y, maat, draai]) =>
    `<g transform="translate(${x} ${y}) scale(${maat / 100}) rotate(${draai} 50 50) translate(7 7) scale(.86)">${vormVan(naam)}</g>`;

  function pictoUrl(namen, vorm = "hoog", scherm = "") {
    const n = namen.length, s = SCHERMEN[scherm];
    let inhoud, vakken;
    if (s) {
      // Een kruis komt niet ernaast maar over het scherm heen, zoals op de bestaande kaartjes.
      let vrij = 0;
      const plekken = namen.map((naam, i) => i === 0 || naam === "Kruis" ? s.plek : s.rond[vrij++]);
      inhoud = s.vorm + namen.map((naam, i) => stukje(naam, plekken[i])).join("");
      vakken = [s.vak, ...s.rond.slice(0, vrij).map(([x, y, maat]) => [x, y, maat, maat])];
    } else if (n === 1) {
      inhoud = vormVan(namen[0]); vakken = [[0, 0, 100, 100]];
    } else {
      const plekken = OPSTELLING[vorm][n];
      inhoud = namen.map((naam, i) => stukje(naam, plekken[i])).join("");
      vakken = plekken.map(([x, y, maat]) => [x, y, maat, maat]);
    }
    const rand = s || n > 1 ? 6 : 0;
    const x0 = Math.min(...vakken.map(v => v[0])) - rand, y0 = Math.min(...vakken.map(v => v[1])) - rand;
    const b = Math.max(...vakken.map(v => v[0] + v[2])) + rand - x0, h = Math.max(...vakken.map(v => v[1] + v[3])) + rand - y0;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" data-picto="${namen.join(",")}" data-scherm="${scherm}" width="${b * 3}" height="${h * 3}" viewBox="${x0} ${y0} ${b} ${h}" fill="none" stroke="#000" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${inhoud}</svg>`);
  }
  // Wat zit er in dit plaatje? (leeg bij een eigen foto)
  function pictoInfo(url) {
    const tekst = url.startsWith("data:image/svg+xml") ? decodeURIComponent(url) : "";
    const m = tekst.match(/data-picto="([^"]*)"/), s = tekst.match(/data-scherm="([^"]*)"/);
    return { namen: m ? m[1].split(",").filter(vormVan) : [], scherm: s ? s[1] : "" };
  }

  // Uitklaplijst met pictogrammen. Blijft open zolang dit venster open is.
  function pictoLijst(titel, gekozen, kies) {
    const rij = maak("div", { className: "keuzes picto" });
    for (const [naam] of PICTOGRAMMEN) {
      const b = knop("", () => kies(naam));
      b.append(maak("img", { src: pictoUrl([naam]), alt: "" }), naam);
      b.setAttribute("aria-pressed", gekozen.includes(naam));
      rij.append(b);
    }
    return uitklap("lijstOpen", titel, rij);
  }
  function uitklap(onthoud, titel, inhoud) {
    const d = maak("details", { open: !!open[onthoud] }, [maak("summary", { textContent: titel }), inhoud]);
    d.ontoggle = () => { if (open) open[onthoud] = d.open; };
    return d;
  }

  function plaatjeKiezer(k, veld, weghalen = "Plaatje weghalen") {
    const i = open.i;
    const invoer = maak("input", { type: "file", accept: "image/*", className: "hidden" });
    invoer.onchange = () => zetPlaatje(i, veld, invoer.files[0]);
    const kies = knop("", () => invoer.click(), "kiezer");
    if (k[veld]) kies.append(maak("img", { src: k[veld], alt: "" }), "Ander plaatje kiezen");
    else kies.append("Kies een plaatje", maak("small", { textContent: "of sleep het hierheen" }));
    kies.ondragover = e => e.preventDefault();
    kies.ondrop = e => { e.preventDefault(); zetPlaatje(i, veld, e.dataTransfer.files[0]); };
    const uit = [invoer, kies];
    if (k[veld]) uit.push(knop(weghalen, () => { wijzig({ [veld]: "" }); vulVenster(); }, "breed"));
    if (veld !== "teken") {
      const vorm = veld === "plaatje" ? "hoog" : "breed";
      const info = pictoInfo(k[veld]), gekozen = info.namen;
      const scherm = gekozen.length ? info.scherm : open.scherm || "";
      const zet = (namen, op) => { open.scherm = op; wijzig({ [veld]: namen.length ? pictoUrl(namen, vorm, op) : "" }); vulVenster(); };

      const combis = maak("div", { className: "keuzes picto combi" });
      for (const [naam, op, namen] of COMBINATIES) {
        const url = pictoUrl(namen, vorm, op);
        const b = knop("", () => zet(namen, op));
        b.append(maak("img", { src: url, alt: "" }), naam);
        b.setAttribute("aria-pressed", k[veld] === url);
        combis.append(b);
      }
      const lijst = pictoLijst("Of gebruik een pictogram", gekozen, naam =>
        zet(gekozen.includes(naam) ? gekozen.filter(x => x !== naam) : [...gekozen, naam].slice(-MAX_PICTO), scherm));
      lijst.querySelector("summary").after(
        keuzes([["", ["Los"]], ["telefoon", ["Op telefoon"]], ["laptop", ["Op laptop"]]], scherm, op => zet(gekozen, op)),
        maak("p", { className: "hint", textContent: `Kies er tot ${MAX_PICTO}. Op een scherm komt de eerste erin, de rest eromheen.` }));
      uit.unshift(maak("p", { className: "hint", textContent: "Kies een eigen plaatje:" }));
      uit.push(uitklap("combiOpen", "Of kies een kant-en-klare combinatie", combis), lijst);
    }
    return uit;
  }

  // De velden van "Volgende": eerst de voorkant, dan de achterkant, van boven naar beneden.
  const VOLGORDE = ["titel", "niveau", "kleur", "vraag", "plaatje", "plaatjeAchter", "antwoord", "uitleg"];

  function vulVenster() {
    el("kop").textContent = `${NAMEN[open.soort]} \u00b7 kaartje ${open.i + 1}`;
    const scroll = el("venster").scrollTop;
    el("inhoud").replaceChildren(...EDITORS[open.soort](kaartjes[open.i]));
    el("kop").classList.toggle("schuin", open.soort === "klein");
    const gelezen = GELEZEN.includes(open.soort);
    if (gelezen || UITLEG[open.soort]) {
      const regel = maak("p", { className: "hint regel", textContent: (UITLEG[open.soort] || "") + (gelezen ? "Wordt voorgelezen door de QR-code." : "") });
      if (gelezen) regel.insertAdjacentHTML("afterbegin", SPEAKER);
      el("inhoud").prepend(regel);
    }
    if (gelezen) el("inhoud").append(
      maak("p", { className: "hint", textContent: "Tip: gebruik korte zinnen en makkelijke woorden. Stel één vraag tegelijk." }),
      maak("p", { className: "hint", textContent: "Let op: gebruik geen namen of persoonlijke informatie van cliënten. Iedereen die de QR-code scant, kan dit horen." }));
    const volgende = open.route[open.route.indexOf(open.soort) + 1];
    if (volgende)
      el("inhoud").append(knop(`Volgende: ${NAMEN[volgende].toLowerCase()} \u2192`, () => openVak(open.i, volgende, open.route), "breed volgende"));
    el("venster").scrollTop = scroll;
  }

  // Vaste onderdelen van het ontwerp: eerst vragen, zolang de standaard er nog staat.
  const BEVESTIG = {
    koptekst: `Weet je zeker dat je de tekst "${KOPTEKST}" wilt aanpassen?`,
    teken: "Weet je zeker dat je het waarschuwingsteken wilt aanpassen?"
  };

  // Begin je verderop in het lijstje, dan gaat "Volgende" eerst naar nr. 1 en daarna de rest af (zonder je startveld).
  // Bij een template staan titel en kleur al goed, dus die slaat "Volgende" dan over.
  const routeVanaf = (k, start) => VOLGORDE.includes(start)
    ? [start, ...VOLGORDE.filter(s => s !== start && !(vanTemplate(k) && (s === "titel" || s === "kleur")))] : [];

  async function openVak(i, soort, route = routeVanaf(kaartjes[i], soort)) {
    if (BEVESTIG[soort] && !kaartjes[i][soort] && !await venster(BEVESTIG[soort], "Ja, aanpassen")) return;
    nu = i; open = { i, soort, route };
    vulVenster();
    if (!el("venster").open) el("venster").showModal();
    const veld = document.getElementById("k-veld");
    if (veld && veld.type !== "color") veld.focus();
    teken();
    // het aangeklikte vak boven het venster houden
    const vak = doos.querySelector(`[data-vak^="${i}-${soort}-"]`);
    document.body.style.paddingBottom = el("venster").offsetHeight + "px";
    if (vak) {
      const r = vak.getBoundingClientRect(), vrij = window.innerHeight - el("venster").offsetHeight;
      if (r.bottom > vrij || r.top < 0) window.scrollBy(0, r.top - Math.max(10, (vrij - r.height) / 2));
    }
  }

  el("venster").addEventListener("close", () => { open = null; document.body.style.paddingBottom = ""; teken(); });
  el("venster").addEventListener("click", e => { if (e.target === el("venster")) el("venster").close(); });
  el("dicht").onclick = () => el("venster").close();
  async function verwijder(i) {
    if (!await venster(`Kaartje ${i + 1} verwijderen?`, "Verwijderen")) return;
    kaartjes.splice(i, 1);
    if (i < nu) nu--;
    nu = Math.max(0, Math.min(nu, kaartjes.length - 1));
    el("strook").replaceChildren();               // nummers opnieuw opbouwen
    bewaar();
    if (el("venster").open) el("venster").close(); else teken();
  }

  // Foto's verkleinen, zodat ze in het geheugen van de browser passen.
  async function verklein(bestand, max = 1200, soort = "image/jpeg") {
    const url = URL.createObjectURL(bestand);
    try {
      const img = await new Promise((ok, fout) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fout; i.src = url; });
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round((img.width || 600) * s); c.height = Math.round((img.height || 600) * s);
      const g = c.getContext("2d");
      if (soort === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL(soort, 0.9);
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- knoppen onder het kaartje ---------- */
  el("rond").checked = opmaak.rond; el("spiegel").checked = opmaak.spiegel; el("marge").value = opmaak.marge;
  for (const v of ["rond", "spiegel", "marge"]) el(v).onchange = () => {
    opmaak[v] = v === "marge" ? +el(v).value : el(v).checked;
    bewaar(); teken();
  };
  let breedte = 0;
  new ResizeObserver(() => { const b = el("voor").clientWidth; if (b && b !== breedte) { breedte = b; teken(); } }).observe(el("voor"));
  el("bladen").addEventListener("toggle", teken);
  el("pdf").onclick = async () => {
    const leeg = kaartjes.map((k, n) => ontbreekt(k) ? n + 1 : 0).filter(Boolean);
    if (leeg.length && !await venster(`Nog zonder QR-code: kaartje ${leeg.join(", ")}. Toch downloaden?`, "Toch downloaden")) return;
    el("pdf").disabled = true; el("pdf").textContent = "PDF maken...";
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await maakPdf());
      a.download = "kaartjes.pdf";
      a.click();
    } catch (e) { console.error(e); meld("De PDF maken is niet gelukt. Probeer het op een computer."); }
    el("pdf").disabled = false; el("pdf").innerHTML = "&#11015; Download PDF (A4)";
  };

  /* ---------- opslaan en openen: om kaartjes te delen ---------- */
  function bewaarBestand(blob, naam) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = naam;
    a.click();
  }
  el("opslaan").onclick = () =>
    bewaarBestand(new Blob([JSON.stringify({ soort: SLEUTEL, kaartjes, iconen: eigenIconen })], { type: "application/json" }), "kaartjes.json");

  // Alleen bekende velden overnemen: het bestand kan van iemand anders komen.
  const plaatjeUit = w => typeof w === "string" && w.startsWith("data:image/") ? w : "";
  function kaartUit(b) {
    const k = leeg();
    for (const veld of ["titel", "koptekst", "vraag", "antwoord", "uitleg", "klein", "niveau"])
      if (typeof b[veld] === "string") k[veld] = b[veld];
    if (/^#[0-9a-f]{6}$/i.test(b.kleur)) k.kleur = b.kleur;
    k.goed = b.goed === true;
    k.template = typeof b.template === "boolean" ? b.template : undefined;
    for (const veld of ["plaatje", "plaatjeAchter", "teken"]) k[veld] = plaatjeUit(b[veld]);
    return k;
  }
  async function openBestand(bestand) {
    if (!bestand) return;
    let nieuwe, iconen;
    try {
      const b = JSON.parse(await bestand.text());
      if (b.soort !== SLEUTEL) throw new Error("ander soort bestand");
      nieuwe = b.kaartjes.map(kaartUit);
      iconen = (b.iconen || []).filter(i => typeof i.id === "string" && plaatjeUit(i.url) && !eigenIconen.some(x => x.id === i.id));
    } catch (e) { venster("Dit bestand kan niet worden geopend. Kies een bestand dat je hier hebt opgeslagen."); return; }
    if (!nieuwe.length) return;
    nu = kaartjes.length;                          // erbij zetten, niets overschrijven
    kaartjes.push(...nieuwe);
    eigenIconen.push(...iconen.map(i => ({ id: i.id, url: i.url })));
    el("strook").replaceChildren();
    bewaar(); teken();
  }
  el("bestand").onchange = () => { openBestand(el("bestand").files[0]); el("bestand").value = ""; };
  for (const b of doos.querySelectorAll(".k-open")) b.onclick = () => el("bestand").click();

  Promise.all(Object.entries(KAART_ONDERDELEN.letters).map(([gewicht, url]) =>
    new FontFace("KaartLetter", `url(${url})`, { weight: gewicht }).load().then(f => document.fonts.add(f))))
    .catch(() => {})
    .then(teken);
})();
