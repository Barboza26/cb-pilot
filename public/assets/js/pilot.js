/* CB Pilot — interfaz del asistente de inteligencia artificial.
   Chats que responden en paralelo, Modo Tareas, vista previa de diseños HTML y planes con código de acceso.
   Las conversaciones se guardan SOLO en este dispositivo (localStorage); la IA responde desde /api/pilot/chat. */
(() => {
  "use strict";
  const A = window.PILOT_APP; if (!A) return;
  const { $, $$, esc } = A;
  const root = $("#pilot"); if (!root) return;
  const T = (es, en) => (A.lang === "en" ? en : es);
  const K = { chats: "cbpilot-chats", tasks: "cbpilot-tasks", pass: "cbpilot-pass", current: "cbpilot-current" };
  // Cada cuenta tiene su propio historial en el dispositivo; sin sesión se usa el historial de invitado.
  // Al cerrar sesión, los chats de la cuenta dejan de verse (vuelven al iniciar sesión otra vez).
  const keysFor = uid => ({ chats: uid ? "cbpilot-chats-u-" + uid : "cbpilot-chats", tasks: uid ? "cbpilot-tasks-u-" + uid : "cbpilot-tasks" });
  let owner = null; try { owner = JSON.parse(localStorage.getItem("cbpilot-owner")) || null; } catch {}
  Object.assign(K, keysFor(owner));
  const ICO = {
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    regen: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    up: '<path d="M7 10v11H4V10zM7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18 21H7"/>',
    down: '<path d="M17 14V3h3v11zM17 14l-4 8a3 3 0 0 1-3-3v-4H4.5a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 6 3h11"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    play: '<path d="M8 5v14l11-7z"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
    more: '<path d="M6 9l6 6 6-6"/>',
    speak: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    down: '<path d="M12 5v14M5 12l7 7 7-7"/>'
  };
  const icon = (k, s = 15) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
  // Pilo, la lapa copiloto: el emblema oficial (assets/img/pilo-emblema.svg). Las poses animadas llegan en la Fase 3.
  const PILO = `<img class="pilo __CLS__" src="/assets/img/pilo-emblema.svg" alt="" aria-hidden="true" draggable="false" width="128" height="128">`;
  const pilo = (cls = "") => PILO.replace("__CLS__", cls);
  // Bandera dibujada (los emojis de banderas no se ven en Windows: salen como «CR»). Proporción oficial 3:5, franjas 1:1:2:1:1.
  const CR_FLAG = '<svg class="cr-flag" viewBox="0 0 10 6" aria-hidden="true"><rect width="10" height="6" fill="#002B7F"/><rect y="1" width="10" height="4" fill="#fff"/><rect y="2" width="10" height="2" fill="#CE1126"/></svg>';

  // ---------------- Pilo: poses que reaccionan a lo que pasa (Fase 3) ----------------
  // saludar (inicio) · idea (mientras usted escribe) · pensar → procesar (mientras responde) · celebrar (respuesta lista)
  // aprobar (en reposo durante el chat) · descansar (sin actividad) · volar (cuando llega).
  const POSES = ["saludar", "idea", "pensar", "procesar", "celebrar", "aprobar", "descansar", "volar"];
  const poseSrc = p => `/assets/pilo/${p}.webp`;
  const POSE_ALT = { saludar: "Pilo saluda", idea: "Pilo tiene una idea", pensar: "Pilo está pensando", procesar: "Pilo está trabajando en su respuesta", celebrar: "Pilo celebra", aprobar: "Pilo le guiña el ojo", descansar: "Pilo está dormido", volar: "Pilo llega volando" };
  let pose = "volar", poseTimer = 0, arrived = false, arriving = false, idleTimer = 0;
  const poseImg = cls => `<img class="pilo pilo-pose ${cls}" data-pilo-pose src="${poseSrc(pose)}" alt="" draggable="false" width="512" height="512">`;
  function restPose() {
    if (running.has(current)) return pose === "pensar" ? "pensar" : "procesar";
    if ($("#pl-input")?.value.trim()) return "idea";
    return $("#pl-chat")?.classList.contains("is-empty") ? "saludar" : "aprobar";
  }
  /** Cambia la pose de Pilo (en el saludo y en el que va sentado sobre la caja de texto). Con ms, vuelve solo al reposo. */
  function setPose(p, ms = 0) {
    clearTimeout(poseTimer);
    poseTimer = ms ? setTimeout(() => { poseTimer = 0; setPose(restPose()); }, ms) : 0;
    if (p === pose) return;
    pose = p;
    document.querySelectorAll("[data-pilo-pose]").forEach(img => {
      img.src = poseSrc(p);
      img.setAttribute("aria-label", T(POSE_ALT[p] || "Pilo", "Pilo"));
      img.classList.remove("is-pop", "is-arriving"); void img.offsetWidth; img.classList.add("is-pop");
    });
    const dock = $("#pl-dock"); if (dock) dock.title = T(POSE_ALT[p] || "Pilo", "Pilo");
  }
  // Si nadie toca nada por 2 minutos, Pilo se duerme; cualquier tecla o toque lo despierta saludando.
  function wake() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!running.size && document.visibilityState === "visible") setPose("descansar"); }, 120000);
    if (pose === "descansar") setPose("saludar", 1600);
  }
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(ev => addEventListener(ev, wake, { passive: true }));
  // Las poses se precargan cuando el navegador está libre (no en modo Ahorro, para no gastar datos).
  function preloadPoses() { if (document.documentElement.hasAttribute("data-ahorro")) return; POSES.forEach(p => { const i = new Image(); i.decoding = "async"; i.src = poseSrc(p); }); }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // Leer en voz alta (voz del sistema, sin costo): el mismo botón lo detiene.
  let speaking = null;
  function speak(text, btn) {
    const synth = window.speechSynthesis; if (!synth) return;
    if (speaking === btn) { synth.cancel(); speaking = null; btn.classList.remove("is-on"); return; }
    synth.cancel(); document.querySelectorAll("[data-act=speak].is-on").forEach(x => x.classList.remove("is-on"));
    const clean = String(text).replace(/```[\s\S]*?```/g, " (bloque de código) ").replace(/[#*_`>|]/g, " ").replace(/\[(.*?)\]\(.*?\)/g, "$1").replace(/\s+/g, " ").trim().slice(0, 6000);
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = A.lang === "en" ? "en-US" : "es-CR";
    const v = synth.getVoices().find(x => x.lang?.toLowerCase().startsWith(A.lang === "en" ? "en" : "es"));
    if (v) u.voice = v;
    u.onend = u.onerror = () => { if (speaking === btn) { speaking = null; btn.classList.remove("is-on"); } };
    speaking = btn; btn.classList.add("is-on"); synth.speak(u);
  }

  // ---------------- Almacenamiento local ----------------
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch {
      if (k !== K.chats) return false;
      note(T("No se pudieron guardar sus chats en este dispositivo. Libere espacio; copie sus mensajes antes de cerrar la página.", "Your chats could not be saved on this device. Free space; copy your messages before closing the page."));
      return false;
    }
  }
  let chats = (Array.isArray(read(K.chats, [])) ? read(K.chats, []) : []).filter(c => c && c.id && Array.isArray(c.messages));
  let tasks = (Array.isArray(read(K.tasks, [])) ? read(K.tasks, []) : []).filter(t => t && t.id && t.prompt);
  let current = read(K.current, null), pass = read(K.pass, null);
  function switchOwner(uid) {
    if (uid === owner) return;
    running.forEach(c => c.abort()); running.clear();
    const next = keysFor(uid);
    // La primera vez que una cuenta entra en este dispositivo, se queda con los chats que había sin sesión.
    if (uid && localStorage.getItem(next.chats) === null) { write(next.chats, chats); write(next.tasks, tasks); write(keysFor(null).chats, []); write(keysFor(null).tasks, []); }
    owner = uid; write("cbpilot-owner", uid); Object.assign(K, next);
    chats = (Array.isArray(read(K.chats, [])) ? read(K.chats, []) : []).filter(c => c && c.id && Array.isArray(c.messages));
    tasks = (Array.isArray(read(K.tasks, [])) ? read(K.tasks, []) : []).filter(t => t && t.id && t.prompt);
    current = null; write(K.current, null);
    renderList(); renderThread(); if (typeof paintTasks === "function") paintTasks();
  }
  let info = null, view = "chat", query = "";
  let checkoutBusy = false;
  const running = new Map(); // id de chat o tarea → AbortController
  const saveChats = () => { chats.sort((a, b) => (b.updated || 0) - (a.updated || 0)); chats = chats.slice(0, 80); write(K.chats, chats); write(K.current, current); syncSoon(); };

  // ---------------- Chats en la cuenta («Guardar mis chats en mi cuenta»: encendido salvo que se apague) ----------------
  // Con la opción activa, los chats se suben cifrados a la cuenta y se bajan en los otros dispositivos.
  // Gana la versión más reciente de cada chat. Sin la opción, todo queda solo en este dispositivo.
  const syncOn = () => !!(user && user.syncChats);
  const SYNC_K = () => "cbpilot-sync-" + (user?.id || "");
  let syncTimer = 0, syncBusy = false, lastPull = 0, pendingDel = new Set(read("cbpilot-sync-del", []));
  function syncSoon(ms = 2500) { if (!syncOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(pushChats, ms); }
  async function pushChats() {
    if (!syncOn() || syncBusy || !navigator.onLine) return;
    syncBusy = true;
    try {
      const done = read(SYNC_K(), {});
      while (pendingDel.size) { const ids = [...pendingDel].slice(0, 100); await post("/api/chats/delete", { ids }); ids.forEach(id => pendingDel.delete(id)); write("cbpilot-sync-del", [...pendingDel]); }
      const dirty = chats.filter(c => c.messages.length && !running.has(c.id) && (done[c.id] || 0) < (c.updated || 0));
      for (let i = 0; i < dirty.length; i += 20) {
        const part = structuredClone(dirty.slice(i, i + 20));
        await post("/api/chats/save", { chats: part });
        part.forEach(c => { done[c.id] = c.updated || 0; });
        write(SYNC_K(), done);
      }
    } catch (e) { if (e.code === "sync_off") { user.syncChats = false; } else syncSoon(30000); }
    finally { syncBusy = false; }
  }
  async function pullChats(force) {
    if (!syncOn() || (!force && Date.now() - lastPull < 20000)) return;
    lastPull = Date.now();
    try {
      const r = await post2("/api/chats");
      const done = read(SYNC_K(), {}); let changed = false;
      for (const sc of r.chats || []) {
        if (pendingDel.has(sc.id)) continue;
        const i = chats.findIndex(c => c.id === sc.id);
        if (i === -1) { chats.push(sc); changed = true; }
        else if ((sc.updated || 0) > (chats[i].updated || 0) && !running.has(sc.id)) { chats[i] = sc; changed = true; }
        done[sc.id] = Math.max(done[sc.id] || 0, sc.updated || 0);
      }
      write(SYNC_K(), done);
      if (changed) { chats.sort((a, b) => (b.updated || 0) - (a.updated || 0)); write(K.chats, chats); renderList(); if (current && chatById(current)) renderThread(); }
      pushChats(); // lo que solo está en este dispositivo sube a la cuenta
    } catch { /* sin conexión: se reintenta al volver */ }
  }
  const post2 = async url => { const res = await fetch(url, { credentials: "same-origin" }); const d = await res.json().catch(() => ({})); if (!res.ok || d.ok === false) throw fail(d.error || "error", d.message || "Error"); return d; };
  const forgetChat = id => { if (syncOn()) { pendingDel.add(id); write("cbpilot-sync-del", [...pendingDel]); syncSoon(500); } };
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pullChats(); });
  const saveTasks = () => write(K.tasks, tasks.slice(0, 60));
  // Lo que quedó a medias al cerrar la página se marca como interrumpido.
  for (const c of chats) for (const m of c.messages) if (m.pending) { delete m.pending; if (!m.content) { m.error = "cut"; m.errorMsg = "La respuesta se interrumpió."; } }
  for (const t of tasks) if (t.status === "running") { t.status = "error"; t.error = "La tarea se interrumpió al cerrar la página."; }

  // ---------------- Markdown seguro (todo se escapa antes de dar formato) ----------------
  const safeUrl = u => { const v = String(u).replace(/&amp;/g, "&"); return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(v) ? v : null; };
  function inline(s) {
    const keep = [], hold = h => `\u0001${keep.push(h) - 1}\u0001`;
    s = s.replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${c}</code>`));
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, t, u) => { const url = safeUrl(u); return url ? hold(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${t}</a>`) : m; });
    s = s.replace(/\bhttps?:\/\/[^\s<\u0001]+[^\s<.,;:!?)\]'"*_\u0001]/g, u => { const url = safeUrl(u); return url ? hold(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${u}</a>`) : u; });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, "$1<em>$2</em>")
      .replace(/(^|[\s(])_([^_\s][^_\n]*?)_(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>")
      .replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    return s.replace(/\u0001(\d+)\u0001/g, (_, i) => keep[i]);
  }
  const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
  const TSEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  function list(items, from) {
    const base = items[from].indent, ord = items[from].ord;
    let html = ord ? `<ol${ord !== 1 ? ` start="${ord}"` : ""}>` : "<ul>", k = from;
    while (k < items.length && items[k].indent >= base) {
      if (items[k].indent > base) { const [sub, nk] = list(items, k); html = html.replace(/<\/li>$/, sub + "</li>"); k = nk; continue; }
      html += `<li>${inline(items[k].text)}</li>`; k++;
    }
    return [html + (ord ? "</ol>" : "</ul>"), k];
  }
  const cells = row => row.trim().replace(/^\||\|$/g, "").split("|").map(c => inline(c.trim()));
  function blocks(src) {
    const lines = esc(src).split("\n"); let out = "", i = 0;
    while (i < lines.length) {
      const l = lines[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)#*\s*$/))) { const h = Math.min(m[1].length + 1, 4); out += `<h${h}>${inline(m[2])}</h${h}>`; i++; continue; }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) { out += "<hr>"; i++; continue; }
      if (/^\s*&gt;/.test(l)) { const q = []; while (i < lines.length && /^\s*&gt;/.test(lines[i])) q.push(lines[i++].replace(/^\s*&gt;\s?/, "")); out += `<blockquote>${blocks(q.join("\n").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"))}</blockquote>`; continue; }
      if (l.includes("|") && i + 1 < lines.length && TSEP.test(lines[i + 1])) {
        const head = cells(l); i += 2; const rows = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
        out += `<div class="tbl"><table><thead><tr>${head.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
        continue;
      }
      if (LIST.test(l)) {
        const items = [];
        while (i < lines.length) {
          const x = lines[i].match(LIST);
          if (x) { items.push({ indent: x[1].replace(/\t/g, "  ").length, ord: /\d/.test(x[2]) ? parseInt(x[2], 10) || 1 : 0, text: x[3] }); i++; }
          else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) { items[items.length - 1].text += " " + lines[i].trim(); i++; }
          else if (!lines[i].trim() && i + 1 < lines.length && LIST.test(lines[i + 1])) i++;
          else break;
        }
        for (let k = 0; k < items.length;) { const [h, nk] = list(items, k); out += h; k = nk; }
        continue;
      }
      const p = [];
      while (i < lines.length && lines[i].trim() && !LIST.test(lines[i]) && !/^\s{0,3}#{1,6}\s/.test(lines[i]) && !/^\s*&gt;/.test(lines[i]) && !(lines[i].includes("|") && TSEP.test(lines[i + 1] || ""))) p.push(lines[i++]);
      if (!p.length) { p.push(lines[i++]); }
      out += `<p>${p.map(inline).join("<br>")}</p>`;
    }
    return out;
  }
  const isHtmlLang = l => /^(html?|xhtml|svg)$/i.test(l);
  function codeBlock(lang, code, open) {
    return `<div class="pl-code"><div class="pl-code-bar"><span>${esc(lang || "código")}</span>`
      + (isHtmlLang(lang) && !open ? `<button type="button" class="pl-run" data-act="preview">${icon("play", 13)}${T("Vista previa", "Preview")}</button>` : "")
      + `<button type="button" data-act="copy-code">${icon("copy", 13)}<span>${T("Copiar", "Copy")}</span></button></div><pre><code>${esc(code)}</code></pre></div>`;
  }
  // ---------------- Archivos descargables (Word, PDF, Excel, PowerPoint) ----------------
  // Pilo los entrega en un bloque ```cbdoc con JSON; aquí se muestran como tarjeta y docs.js arma el archivo en el navegador.
  const DOC_KIND = { word: ["📄", "Documento de Word", "Word document"], pdf: ["📕", "Documento PDF", "PDF document"], excel: ["📊", "Hoja de Excel", "Excel spreadsheet"], powerpoint: ["📽️", "Presentación de PowerPoint", "PowerPoint presentation"] };
  function parseDoc(code) {
    const tryParse = t => { try { return JSON.parse(t); } catch { return null; } };
    let d = tryParse(code);
    if (!d) { // saltos de línea sin escapar dentro de los textos: se arreglan sin tocar la estructura
      let out = "", str = false, esc2 = false;
      for (const ch of code) { if (str && !esc2 && (ch === "\n" || ch === "\r" || ch === "\t")) { out += ch === "\n" ? "\\n" : ch === "\t" ? "\\t" : ""; continue; } if (ch === '"' && !esc2) str = !str; esc2 = ch === "\\" && !esc2; out += ch; }
      d = tryParse(out);
    }
    return d && DOC_KIND[d.tipo] ? d : null;
  }
  const docBlocks = text => [...String(text).matchAll(/^[ \t]*```cbdoc[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm)].map(m => m[1]);
  function docCard(code, open, k) {
    if (open) return `<div class="pl-doc is-loading"><div class="pl-doc-h"><span class="pl-doc-ic" aria-hidden="true">📄</span><div><b>${T("Preparando su archivo…", "Preparing your file…")}</b><small>${T("Pilo está armando el documento", "Pilo is putting the document together")}</small></div></div></div>`;
    const d = parseDoc(code);
    if (!d) return codeBlock("json", code, false);
    const [ic, es, en] = DOC_KIND[d.tipo];
    let meta = "", prev = "", btns = "";
    const btn = (fmt, label, main) => `<button type="button" class="btn btn-sm ${main ? "btn-primary" : "btn-ghost"}" data-act="doc-dl" data-k="${k}" data-fmt="${fmt}">⬇ ${label}</button>`;
    if (d.tipo === "word" || d.tipo === "pdf") {
      const n = (String(d.contenido || "").match(/^#{1,3}\s/gm) || []).length;
      meta = n ? T(`${n} secciones`, `${n} sections`) : T("listo para descargar", "ready to download");
      prev = md(String(d.contenido || ""));
      btns = btn("word", "Word", d.tipo === "word") + btn("pdf", "PDF", d.tipo === "pdf");
    } else if (d.tipo === "excel") {
      const hs = Array.isArray(d.hojas) ? d.hojas : [], f = Array.isArray(hs[0]?.filas) ? hs[0].filas : [];
      meta = T(`${hs.length} ${hs.length === 1 ? "hoja" : "hojas"} · ${hs.reduce((a, h) => a + (h.filas?.length || 0), 0)} filas`, `${hs.length} sheet(s) · ${hs.reduce((a, h) => a + (h.filas?.length || 0), 0)} rows`);
      prev = f.length ? `<div class="pl-doc-tbl"><table>${f.slice(0, 12).map((r, i) => `<tr>${(Array.isArray(r) ? r : [r]).slice(0, 8).map(c => i ? `<td>${esc(String(c ?? ""))}</td>` : `<th>${esc(String(c ?? ""))}</th>`).join("")}</tr>`).join("")}</table></div>${f.length > 12 ? `<p class="muted">${T(`…y ${f.length - 12} filas más en el archivo.`, `…and ${f.length - 12} more rows in the file.`)}</p>` : ""}` : "";
      btns = btn("excel", "Excel", true);
    } else {
      const sl = Array.isArray(d.diapositivas) ? d.diapositivas : [];
      meta = T(`${sl.length + 1} diapositivas`, `${sl.length + 1} slides`);
      prev = `<ol>${sl.map(x => `<li>${esc(String(x.titulo || ""))}</li>`).join("")}</ol>`;
      btns = btn("powerpoint", "PowerPoint", true);
    }
    return `<div class="pl-doc"><div class="pl-doc-h"><span class="pl-doc-ic" aria-hidden="true">${ic}</span><div><b>${esc(String(d.nombre || T("Documento", "Document")))}</b><small>${T(es, en)} · ${meta}</small></div></div>
      <div class="pl-doc-b">${btns}</div>${prev ? `<details class="pl-doc-prev"><summary>${T("Ver contenido", "View content")}</summary><div class="md">${prev}</div></details>` : ""}</div>`;
  }
  async function downloadDoc(m, k, fmt, b) {
    const d = parseDoc(docBlocks(m.content)[k] || "");
    if (!d) return note(T("No pude leer ese documento. Pídale a Pilo que lo genere de nuevo.", "I couldn't read that document. Ask Pilo to generate it again."));
    const label = b.innerHTML; b.disabled = true; b.textContent = T("Preparando…", "Preparing…");
    try {
      if (!window.CBPILOT_DOCS) await new Promise((ok, bad) => { const s = document.createElement("script"); s.src = "/assets/js/docs.js"; s.onload = ok; s.onerror = bad; document.head.append(s); });
      await window.CBPILOT_DOCS.download(d, fmt, fmt === "pdf" ? md(String(d.contenido || "")) : "");
      setPose("celebrar", 1800);
    } catch (e) { console.error(e); note(T("No se pudo crear el archivo. Revise su conexión e intente de nuevo.", "The file couldn't be created. Check your connection and try again.")); }
    finally { b.disabled = false; b.innerHTML = label; }
  }
  function md(src, live) {
    let html = "", last = 0, m, k = 0;
    const re = /^[ \t]*```([\w+#.-]*)[^\n]*\n([\s\S]*?)(^[ \t]*```[ \t]*$|$(?![\s\S]))/gm;
    while ((m = re.exec(src))) {
      html += blocks(src.slice(last, m.index));
      html += m[1] === "cbdoc" ? docCard(m[2], !m[3], k++) : codeBlock(m[1], m[2].replace(/\n$/, ""), !m[3]);
      last = re.lastIndex;
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    html += blocks(src.slice(last));
    if (live) html = /<\/p>$/.test(html) ? html.replace(/<\/p>$/, '<span class="pl-cursor"></span></p>') : html + '<span class="pl-cursor"></span>';
    return html;
  }
  const lastHtml = text => { let m, found = null; const re = /```(?:html?|xhtml)[^\n]*\n([\s\S]*?)```/gi; while ((m = re.exec(text))) found = m[1]; return found; };

  // ---------------- Conexión con el servidor ----------------
  const fail = (code, message) => Object.assign(new Error(message), { code });
  async function post(url, body, signal, onEvent) {
    let res;
    try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal, credentials: "same-origin" }); }
    catch (e) { if (e.name === "AbortError") throw e; throw fail("offline", T("Sin conexión. Revise su internet e intente de nuevo.", "No connection. Check your internet and try again.")); }
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const d = await res.json().catch(() => ({}));
      if (!onEvent) { if (!res.ok || d.ok === false) throw fail(d.error || "error", d.message || "Error"); return d; }
      throw fail(d.error || "error", d.message || T("No pude responder. Intente de nuevo.", "I couldn't answer. Please try again."));
    }
    if (!ct.includes("ndjson") || !res.body) throw fail("offline", T("CB Pilot necesita su servidor en línea.", "CB Pilot needs its online server."));
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "", done = null;
    try { for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        let ev; try { ev = JSON.parse(line); } catch { continue; }
        if (ev.t === "error") throw fail(ev.code, ev.message);
        if (ev.t === "done") done = ev;
        onEvent(ev);
      }
    }
    buf += dec.decode();
    if (buf.trim()) { const ev = JSON.parse(buf); if (ev.t === "error") throw fail(ev.code, ev.message); if (ev.t === "done") done = ev; onEvent(ev); }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    if (!done) throw fail("cut", T("La respuesta se interrumpió. Pruebe de nuevo.", "The response was interrupted. Please try again."));
    return done;
  }
  /** Pide una respuesta completa: si el servidor corta por tiempo, pide la continuación sola. */
  async function ask(history, mode, signal, onText, onSources, extra = {}) {
    let text = "", cont = null, r, spent = 0;
    do {
      const seg = text;
      const body = cont ? { messages: history, partial: text, cont, mode, ...extra } : { messages: history, pass, mode, ...extra };
      r = await post("/api/pilot/chat", body, signal, ev => {
        if (ev.t === "d") { text += ev.v; onText(text); }
        else if (ev.t === "reset") { text = seg; onText(text); }
        else if (ev.t === "sources" && onSources) onSources(ev.items || []);
      });
      cont = r.cont;
      spent += r.spent || 0;
      if (info && typeof r.usedToday === "number") { info.usedToday = r.usedToday; info.usedMonth = r.usedMonth ?? info.usedMonth; renderPlan(); if (panel.open && panelKind === "cabina") refreshPanel(); }
    } while (cont && !signal.aborted);
    return { text, stop: r.stop, spent };
  }
  async function refreshStatus() {
    try { info = await post("/api/pilot/status", { pass }); if (pass && !info.passValid) { pass = null; write(K.pass, null); } }
    catch (e) { info = null; if (e.code === "offline") offline = e.message; }
    user = info?.user || null;
    if (info) switchOwner(user?.id || null); // solo con respuesta del servidor (sin conexión no se cambia de historial)
    if (syncOn()) pullChats();
    renderAcct(); renderPlan();
    if (info?.requireAccount && !user && !(panel.open && panelKind === "welcome")) openAuth("register", true); $("#pl-model").textContent = info ? info.label : "CB Pilot";
    if (!current || !chatById(current)?.messages.length) renderThread();
  }
  let offline = null, user = null;
  const firstName = () => (user?.name || "").trim().split(/\s+/)[0];
  const activeCount = () => running.size;
  const busy = () => document.body.classList.toggle("is-thinking", running.size > 0); // el fondo vivo se intensifica
  const limit = () => (info ? info.parallel : 2);

  // ---------------- Chats ----------------
  const chatById = id => chats.find(c => c.id === id);
  const titleFrom = t => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 52 ? s.slice(0, 50).trimEnd() + "…" : s; };
  function newChat() { const c = { id: uid(), title: T("Nuevo chat", "New chat"), created: Date.now(), updated: Date.now(), pinned: false, messages: [] }; chats.unshift(c); current = c.id; return c; }
  function openChat(id) { current = id; write(K.current, current); settings.assistant = chatById(id)?.assistant || "general"; syncPickers(); setView("chat"); renderList(); renderThread(true); closeSide(); $("#pl-input").focus({ preventScroll: true }); }

  function send(text) {
    text = text.trim();
    if (!text && !pend.length) return;
    if (pend.some(f => f.loading)) return note(T("Un segundito: todavía estoy leyendo sus archivos.", "One second: still reading your files."));
    if (!text) text = T("Mirá el archivo adjunto.", "Take a look at the attached file.");
    let chat = chatById(current);
    if (!chat) chat = newChat();
    if (running.has(chat.id)) return;
    if (activeCount() >= limit()) return note(T(`Su plan permite ${limit()} respuestas a la vez. Espere a que termine una o mejore su plan.`, `Your plan allows ${limit()} responses at once. Wait for one to finish or upgrade.`));
    const msg = { role: "user", content: text };
    if (pend.length) { msg.files = pend.map(f => ({ kind: f.kind, name: f.name, thumb: f.thumb || "" })); fileData.set(msg, pend.map(({ kind, name, media, data, text }) => ({ kind, name, media, data, text }))); pend = []; renderAtts(); }
    chat.assistant = settings.assistant;
    chat.messages.push(msg);
    if (chat.messages.length === 1) chat.title = titleFrom(text);
    chat.updated = Date.now(); saveChats();
    $("#pl-input").value = ""; grow();
    runChat(chat);
  }
  async function runChat(chat) {
    const msgs = chat.messages.filter(m => m.content);
    const lastUser = [...msgs].reverse().find(m => m.role === "user");
    // Los archivos viajan solo con el último mensaje; los anteriores se mencionan por nombre para no gastar de más.
    const history = msgs.map(m => ({ role: m.role, content: m.files?.length && m !== lastUser ? `${m.content}\n[${T("Adjuntó", "Attached")}: ${m.files.map(f => f.name).join(", ")}]` : m.content }));
    const extra = { style: settings.style, habla: settings.habla, assistant: chat.assistant || "general", attachments: fileData.get(lastUser) || [] };
    const bot = { role: "assistant", content: "", pending: true, assistant: extra.assistant };
    chat.messages.push(bot);
    const ac = new AbortController(); running.set(chat.id, ac); busy();
    renderList(); if (chat.id === current) { renderThread(true); setPose("pensar"); } syncComposer();
    try {
      const r = await ask(history, "chat", ac.signal, text => { bot.content = text; paint(chat.id); if (chat.id === current && pose === "pensar") setPose("procesar"); }, items => { bot.sources = items; }, extra);
      bot.stop = r.stop;
      if (r.spent && info?.perDay) bot.fuel = r.spent / info.perDay * 100; // % del combustible diario que gastó esta respuesta
    } catch (e) {
      if (e.name === "AbortError") bot.stop = "stopped";
      else { bot.error = e.code || "error"; bot.errorMsg = e.message; if (["quota", "free_paused", "budget"].includes(e.code)) refreshStatus(); if (e.code === "login_required") openAuth("register", true); }
    } finally {
      delete bot.pending; running.delete(chat.id); busy(); chat.updated = Date.now(); saveChats();
      renderList(); syncComposer();
      if (chat.id === current) { renderThread(); if (!bot.error) autoPreview(bot.content); setPose(bot.error ? "pensar" : bot.stop === "stopped" ? restPose() : "celebrar", bot.error ? 3000 : 2400); }
      if (!bot.error) $("#pl-live").textContent = T("Respuesta lista: ", "Response ready: ") + chat.title;
      pump();
    }
  }
  let paintQueued = new Set(), raf = 0;
  function paint(id) {
    paintQueued.add(id);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (paintQueued.has(current) && view === "chat") {
        const chat = chatById(current), el = $("#pl-thread .pl-msg.bot:last-child .pl-body");
        const m = chat && chat.messages[chat.messages.length - 1];
        if (m && m.pending && el) { const sc = $("#pl-scroll"), stick = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 140; el.innerHTML = md(m.content, true); if (stick) sc.scrollTop = sc.scrollHeight; }
      }
      if ([...paintQueued].some(id => tasks.some(t => t.id === id)) && view === "tasks") paintTasks();
      paintQueued.clear();
    });
  }

  // ---------------- Render: historial ----------------
  function renderList() {
    const box = $("#pl-list"), q = query.toLowerCase();
    const list = chats.filter(c => c.messages.length && (!q || c.title.toLowerCase().includes(q) || c.messages.some(m => m.content.toLowerCase().includes(q))));
    if (!list.length) { box.innerHTML = `<p class="pl-empty-list">${q ? T("Sin resultados.", "No results.") : T("Sus chats aparecen aquí. Se guardan solo en este dispositivo.", "Your chats appear here. They're stored only on this device.")}</p>`; return; }
    const day = 864e5, start = new Date().setHours(0, 0, 0, 0);
    const groups = [[T("Fijados", "Pinned"), c => c.pinned], [T("Hoy", "Today"), c => c.updated >= start], [T("Últimos 7 días", "Last 7 days"), c => c.updated >= start - 6 * day], [T("Anteriores", "Older"), () => true]];
    const used = new Set(); let html = "";
    for (const [label, test] of groups) {
      const g = list.filter(c => !used.has(c.id) && test(c)); if (!g.length) continue;
      g.forEach(c => used.add(c.id));
      html += `<div class="pl-group">${label}</div>` + g.map(c => `<div class="pl-item${c.id === current && view === "chat" ? " is-active" : ""}" data-id="${c.id}">
        <a href="#chat" data-act="open">${running.has(c.id) ? '<i class="pl-dot" aria-label="Respondiendo"></i>' : ""}<span>${esc(c.title)}</span></a>
        <div class="pl-acts"><button type="button" data-act="pin" aria-label="${c.pinned ? T("Desfijar", "Unpin") : T("Fijar", "Pin")}" title="${c.pinned ? T("Desfijar", "Unpin") : T("Fijar", "Pin")}">${icon("pin", 14)}</button><button type="button" data-act="rename" aria-label="${T("Renombrar", "Rename")}" title="${T("Renombrar", "Rename")}">${icon("edit", 14)}</button><button type="button" data-act="delete" aria-label="${T("Eliminar", "Delete")}" title="${T("Eliminar", "Delete")}">${icon("trash", 14)}</button></div></div>`).join("");
    }
    box.innerHTML = html;
  }

  // ---------------- Render: conversación ----------------
  // Ideas con sabor tico para el botón «Sorpréndame»
  const CHIPS = [
    ["🎨", "La landing de mi soda", "A landing for my diner", "Con vista previa en vivo", "With a live preview", "Diseñá una landing moderna para una soda típica en Cartago llamada «La Esquina de Doña Flor», con casados, gallo pinto, horario y botón de WhatsApp.", "Design a modern landing page for a traditional Costa Rican diner in Cartago called “La Esquina de Doña Flor”, with casados, gallo pinto, opening hours and a WhatsApp button."],
    ["📣", "Posts para mi emprendimiento", "Posts for my business", "Textos y hashtags con sabor tico", "Copy and hashtags with local flavor", "Escribí 5 posts para Instagram de una panadería en Heredia, con tono tico, emojis y hashtags.", "Write 5 Instagram posts for a bakery in Heredia, Costa Rica, with a friendly tone, emojis and hashtags."],
    ["🧾", "Facturación electrónica", "E-invoicing", "Explicado sencillo", "Explained simply", "Explicame en palabras sencillas qué necesito para empezar a facturar electrónicamente como emprendedor en Costa Rica.", "Explain in simple words what I need to start e-invoicing as a small business in Costa Rica."],
    ["🎪", "Vender más en la feria", "Sell more at the fair", "Precios, montaje e ideas", "Prices, booth and ideas", "Armame un plan para vender más en una feria de emprendedores este fin de semana: qué llevar, precios en colones y cómo atraer gente al puesto.", "Make me a plan to sell more at a local makers' fair this weekend: what to bring, prices in colones and how to attract people to my booth."],
    ["💻", "Ayuda con código", "Help with code", "Explicado con ejemplos", "Explained with examples", "Explicame paso a paso cómo usar fetch en JavaScript, con un ejemplo que pueda copiar.", "Explain step by step how to use fetch in JavaScript, with an example I can copy."],
    ["🌎", "Inglés para turistas", "English for tourists", "Atendé clientes de afuera", "Serve foreign customers", "Traducí al inglés estos mensajes para atender turistas en mi tour de rafting en Turrialba: bienvenida, precios y qué deben llevar.", "Translate into Spanish these messages for tourists on my rafting tour in Turrialba, Costa Rica: welcome, prices and what to bring."]
  ];


  function hello() {
    const warn = offline || (info && !info.available ? info.reason : "");
    return `<div class="pl-hello"><div class="pl-pilo">${poseImg("pilo-hero" + (arrived || arriving ? "" : (arriving = true, " is-arriving")))}</div>
      <span class="pl-badge">${CR_FLAG} ${T("Hecho en Costa Rica", "Made in Costa Rica")}</span>
      <h2>${user ? T(`¡Pura vida, <span class='grad'>${esc(firstName())}</span>!`, `Pura vida, <span class='grad'>${esc(firstName())}</span>!`) : T("¡Pura <span class='grad'>vida</span>!", "Pura <span class='grad'>vida</span>!")}</h2>
      <p class="pl-sub">${T("Soy Pilo, su copiloto de IA", "I'm Pilo, your AI copilot")}</p>
      <p class="pl-lead">${T("Le ayudo a conversar, aprender, crear, programar y sacar adelante sus proyectos.", "I help you chat, learn, create, code and move your projects forward.")}</p>
      ${warn ? `<p class="form-msg" role="status">${esc(warn)}</p>` : ""}</div>`;
  }
  // Fuentes de la base de conocimiento que se consultaron para responder.
  const sourcesHTML = list => `<div class="pl-srcs"><span>${T("Fuentes consultadas", "Sources")}</span>${list.map(x => {
    const url = x.url && safeUrl(x.url);
    return url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>` : `<b>${esc(x.title)}</b>`;
  }).join("")}</div>`;
  function msgHTML(m, i, chat, { isLast, lastUser }) {
    if (m.role === "user") {
      const canEdit = lastUser && !running.has(chat.id);
      const files = m.files?.length ? `<div class="pl-ufiles">${m.files.map(f => f.thumb ? `<img src="${esc(f.thumb)}" alt="${esc(f.name)}" title="${esc(f.name)}">` : `<span class="pl-fchip">${fileIcon(f.kind)} ${esc(f.name)}</span>`).join("")}</div>` : "";
      return `<div class="pl-msg user" data-i="${i}">${files}<div class="pl-bubble">${esc(m.content)}</div>${canEdit ? `<div class="pl-tools"><button type="button" data-act="edit">${icon("edit")}${T("Editar", "Edit")}</button></div>` : ""}</div>`;
    }
    const live = m.pending && running.has(chat.id);
    let body = m.content ? md(m.content, live) : live ? '<span class="pl-typing" aria-label="Escribiendo"><i></i><i></i><i></i></span>' : "";
    if (m.error) body += `<p class="form-msg pl-retry" role="alert">${esc(m.errorMsg || "Error")}</p>`;
    if (!live && m.sources?.length) body += sourcesHTML(m.sources);
    let tools = "";
    if (!live) {
      const b = (act, ic, label, extra = "") => `<button type="button" data-act="${act}"${extra}>${icon(ic)}<span>${label}</span></button>`;
      if (m.content) tools += b("copy", "copy", T("Copiar", "Copy"));
      if (m.content && "speechSynthesis" in window) tools += b("speak", "speak", T("Escuchar", "Listen"));
      if (m.error && ["quota", "free_paused"].includes(m.error)) tools += b("plans", "pin", T("Ver planes", "See plans"));
      if (isLast) tools += b("regen", "regen", m.error ? T("Reintentar", "Retry") : T("Regenerar", "Regenerate"));
      if (isLast && m.content && !m.error && (m.stop === "max_tokens" || m.stop === null)) tools += b("continue", "more", T("Continuar", "Continue"));
      if (m.content && lastHtml(m.content)) tools += b("preview-last", "play", T("Vista previa", "Preview"));
      if (m.fuel) tools += `<span class="pl-fuelchip" title="${T("Combustible que gastó esta respuesta: entre más larga, más gasta", "Fuel this response used: the longer, the more it uses")}">⛽ ${fmtPct(m.fuel)}</span>`;
      if (m.content) tools += `<button type="button" data-act="rate" data-v="up" aria-label="${T("Buena respuesta", "Good response")}" aria-pressed="${m.rating === "up"}">${icon("up")}</button><button type="button" data-act="rate" data-v="down" aria-label="${T("Mala respuesta", "Bad response")}" aria-pressed="${m.rating === "down"}">${icon("down")}</button>`;
    }
    return `<div class="pl-msg bot${live ? " is-live" : ""}${m.error ? " error" : ""}" data-i="${i}"><span class="pl-ava" aria-hidden="true">${pilo()}</span><div class="pl-who">Pilo${m.assistant && m.assistant !== "general" && ASSIST[m.assistant] ? ` · ${esc(T(ASSIST[m.assistant][1], ASSIST[m.assistant][2]))}` : ""}</div><div class="pl-body md">${body}</div>${tools ? `<div class="pl-tools">${tools}</div>` : ""}</div>`;
  }
  function renderThread(toBottom) {
    const chat = chatById(current), box = $("#pl-thread");
    $("#pl-title").textContent = chat && chat.messages.length ? chat.title : "CB Pilot";
    $("#pl-chat").classList.toggle("is-empty", !chat || !chat.messages.length);
    if (!chat || !chat.messages.length) { box.innerHTML = hello(); syncComposer(); if (arrived) setPose(restPose()); return; }
    const n = chat.messages.length, lastUser = chat.messages.map(m => m.role).lastIndexOf("user");
    box.innerHTML = chat.messages.map((m, i) => msgHTML(m, i, chat, { isLast: i === n - 1, lastUser: i === lastUser })).join("");
    if (toBottom) { const sc = $("#pl-scroll"); sc.style.scrollBehavior = "auto"; sc.scrollTop = sc.scrollHeight; sc.style.scrollBehavior = ""; }
    syncComposer(); if (arrived && !poseTimer) setPose(restPose());
  }
  function syncComposer() {
    const busy = running.has(current), btn = $("#pl-send");
    btn.classList.toggle("is-stop", busy);
    btn.innerHTML = icon(busy ? "stop" : "send", 20);
    btn.setAttribute("aria-label", busy ? T("Detener", "Stop") : T("Enviar", "Send"));
  }
  const grow = () => { const t = $("#pl-input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 220) + "px"; placeToBottom(); };
  const placeToBottom = () => { const v = $("#pl-chat"), sc = $("#pl-scroll"); if (v && sc) v.style.setProperty("--compH", (v.clientHeight - sc.offsetTop - sc.clientHeight) + "px"); };
  addEventListener("resize", () => placeToBottom());
  function note(text, ok = false) {
    const box = $("#pl-thread"); const p = document.createElement("p");
    p.className = "form-msg" + (ok ? " ok" : ""); p.setAttribute("role", "status"); p.textContent = text;
    box.append(p); setTimeout(() => p.remove(), 6000);
    const sc = $("#pl-scroll"); sc.scrollTop = sc.scrollHeight;
  }

  // ---------------- Modo Tareas ----------------
  // Rutas: paquetes de tareas con nombres de lugares de Costa Rica.
  const PACKS = [
    [T("🌋 Ruta Arenal · Lance su negocio", "🌋 Arenal route · Launch your business"), [T("Proponé 10 nombres y 5 eslóganes para [mi negocio]", "Suggest 10 names and 5 slogans for [my business]"), T("Escribí la propuesta de valor de [mi negocio] en 3 versiones", "Write [my business]'s value proposition in 3 versions"), T("Armá un plan de lanzamiento de 30 días para [mi negocio] en Costa Rica", "Make a 30-day launch plan for [my business] in Costa Rica")]],
    [T("🌿 Ruta Monteverde · Sus redes", "🌿 Monteverde route · Your socials"), [T("Escribí 10 ideas de posts para Instagram para [mi negocio], con texto y hashtags", "Write 10 Instagram post ideas for [my business], with copy and hashtags"), T("Redactá 5 textos cortos para estados de WhatsApp de [mi negocio]", "Write 5 short WhatsApp status texts for [my business]"), T("Proponé un calendario de contenido de 2 semanas para [mi negocio]", "Propose a 2-week content calendar for [my business]")]],
    [T("🏖️ Ruta Manuel Antonio · Su web", "🏖️ Manuel Antonio route · Your website"), [T("Redactá la portada de la web de [mi negocio]: título, subtítulo y 3 beneficios", "Write the homepage of [my business]: headline, subheadline and 3 benefits"), T("Escribí la sección «Sobre nosotros» de [mi negocio]", "Write the “About us” section for [my business]"), T("Creá 8 preguntas frecuentes con respuesta para [mi negocio]", "Create 8 FAQs with answers for [my business]")]],
    [T("💰 Ruta Limón · Ventas", "💰 Limón route · Sales"), [T("Escribí un mensaje de WhatsApp para responder a un cliente que pregunta precios de [mi negocio]", "Write a WhatsApp reply for a customer asking about prices at [my business]"), T("Creá una promoción para [mi negocio] con 3 variantes de texto y precios en colones", "Create a promotion for [my business] with 3 copy variants and prices in colones"), T("Escribí un mensaje de agradecimiento para clientes que pagaron por SINPE en [mi negocio]", "Write a thank-you message for customers who paid via SINPE at [my business]")]],
    [T("📚 Ruta Cartago · Estudio", "📚 Cartago route · Study"), [T("Resumí en 10 puntos clave el tema: [tema]", "Summarize in 10 key points: [topic]"), T("Creá un plan de estudio de 7 días sobre [tema]", "Create a 7-day study plan about [topic]"), T("Hacé 10 preguntas de práctica con respuestas sobre [tema]", "Write 10 practice questions with answers about [topic]")]]
  ];

  function renderPacks() { $("#pl-packs").innerHTML = PACKS.map((p, i) => `<button type="button" data-pack="${i}">${esc(p[0])}</button>`).join(""); hint(); }
  function hint() { $("#pl-task-hint").textContent = T(`Hasta ${limit()} tareas a la vez en su plan · máximo 10 por envío`, `Up to ${limit()} tasks at once on your plan · max 10 per batch`); }
  function launch(text) {
    const lines = text.split("\n").map(s => s.replace(/^\s*([-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
    if (!lines.length) return;
    if (lines.length > 10) return taskMsg(T("Máximo 10 tareas por envío.", "Max 10 tasks per batch."));
    if (lines.some(l => /\[(mi negocio|tema|my business|topic)\]/i.test(l))) return taskMsg(T("Reemplace [mi negocio] o [tema] por su caso real antes de lanzar.", "Replace [my business] or [topic] with your real case before launching."));
    const t0 = Date.now();
    tasks.unshift(...lines.map((prompt, i) => ({ id: uid(), prompt, status: "queued", content: "", created: t0, seq: t0 * 100 + i })));
    $("#pl-task-input").value = ""; saveTasks(); paintTasks(); pump();
  }
  function taskMsg(text) { const h = $("#pl-task-hint"); h.textContent = text; h.style.color = "#fca5a5"; setTimeout(() => { h.style.color = ""; hint(); }, 5000); }
  function pump() {
    const queued = tasks.filter(t => t.status === "queued").sort((a, b) => (a.seq || a.created) - (b.seq || b.created)); // en el orden en que se escribieron
    for (const t of queued) { if (activeCount() >= limit()) break; runTask(t); }
  }
  async function runTask(t) {
    const ac = new AbortController(); running.set(t.id, ac); busy();
    t.status = "running"; t.content = ""; delete t.error; saveTasks(); paintTasks();
    try { const r = await ask([{ role: "user", content: t.prompt }], "task", ac.signal, text => { t.content = text; paint(t.id); }, items => { t.sources = items; }, { habla: settings.habla }); t.status = "done"; t.stop = r.stop; }
    catch (e) { t.status = "error"; t.error = e.name === "AbortError" ? T("Cancelada.", "Cancelled.") : e.message; if (e.code === "quota") tasks.filter(x => x.status === "queued").forEach(x => { x.status = "error"; x.error = e.message; }); }
    finally { running.delete(t.id); busy(); saveTasks(); paintTasks(); renderList(); pump(); }
  }
  const STATE = { queued: ["En pista", "On runway"], running: ["En vuelo", "In flight"], done: ["Aterrizó ✓", "Landed ✓"], error: ["Error", "Error"] };
  function paintTasks() {
    const board = $("#pl-board");
    if (!tasks.length) { board.innerHTML = `<p class="pl-board-empty">${T("Todavía no hay misiones en la torre. Escriba varias arriba (una por línea) o elija una ruta.", "No missions in the tower yet. Write several above (one per line) or pick a route.")}</p>`; return; }
    const open = new Set($$(".pl-tcard.is-open", board).map(c => c.dataset.id));
    board.innerHTML = tasks.map(t => {
      const b = (act, ic, label) => `<button type="button" data-act="${act}">${icon(ic)}<span>${label}</span></button>`;
      let tools = "";
      if (t.status === "running" || t.status === "queued") tools = b("t-cancel", "trash", T("Cancelar", "Cancel"));
      else {
        if (t.content) tools += b("t-toggle", "more", open.has(t.id) ? T("Ver menos", "Less") : T("Ver todo", "Expand")) + b("t-copy", "copy", T("Copiar", "Copy")) + b("t-chat", "chat", T("Abrir como chat", "Open as chat"));
        if (t.content && lastHtml(t.content)) tools += b("t-preview", "play", T("Vista previa", "Preview"));
        if (t.status === "error") tools += b("t-retry", "regen", T("Reintentar", "Retry"));
        tools += b("t-delete", "trash", T("Quitar", "Remove"));
      }
      const live = t.status === "running";
      return `<article class="pl-tcard${live ? " is-running" : ""}${t.status === "error" ? " is-error" : ""}${open.has(t.id) ? " is-open" : ""}" data-id="${t.id}">
        <div class="pl-tcard-top"><h4>${esc(t.prompt)}</h4><span class="pl-state ${t.status}">${T(...STATE[t.status])}</span></div>
        ${t.content ? `<div class="md">${md(t.content, live)}</div>` : live ? '<span class="pl-typing"><i></i><i></i><i></i></span>' : ""}
        ${t.error ? `<p class="form-msg">${esc(t.error)}</p>` : ""}
        ${!live && t.sources?.length ? sourcesHTML(t.sources) : ""}
        <div class="pl-tools">${tools}</div></article>`;
    }).join("");
  }

  // ---------------- Vista previa ----------------
  let canvasHtml = "";
  function openPreview(html) {
    canvasHtml = html; $("#pl-frame").srcdoc = html;
    $("#pl-canvas").hidden = false; root.classList.add("has-canvas");
  }
  function closePreview() { $("#pl-canvas").hidden = true; root.classList.remove("has-canvas"); $("#pl-frame").srcdoc = ""; }
  function autoPreview(text) { const h = lastHtml(text); if (h && /<(html|body|!doctype|section|main)/i.test(h) && innerWidth > 1180) openPreview(h); }

  // ---------------- Planes ----------------
  const planName = k => (k === "gratis" ? T("Gratis", "Free") : info?.plans?.[k]?.name || k);
  // Medidor de combustible estilo tablero de avión: muestra cuánto uso le queda hoy.
  function fuelGauge(left) {
    const len = 113.1, ang = -90 + left * 1.8;
    return `<div class="pl-fuel${left <= 20 ? " is-low" : ""}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${left}" aria-label="${T("Combustible de hoy", "Today's fuel")}">
      <svg viewBox="0 0 86 50" aria-hidden="true"><defs><linearGradient id="pl-fuel-grad" x1="0" x2="1"><stop offset="0" stop-color="#ef4444"/><stop offset=".35" stop-color="#f59e0b"/><stop offset="1" style="stop-color:rgb(var(--a2))"/></linearGradient></defs>
        <path class="g-bg" d="M7 44a36 36 0 0 1 72 0" fill="none" stroke-width="7" stroke-linecap="round"/>
        <path class="g-val" d="M7 44a36 36 0 0 1 72 0" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${(len * (100 - left) / 100).toFixed(1)}"/>
        <g class="g-needle" style="transform:rotate(${ang}deg)"><path d="M43 44V14" stroke="var(--strong)" stroke-width="2.4" stroke-linecap="round"/></g><circle cx="43" cy="44" r="4" fill="var(--strong)"/>
        <text x="4" y="50" font-size="7" fill="var(--gray)" font-family="monospace">E</text><text x="77" y="50" font-size="7" fill="var(--gray)" font-family="monospace">F</text></svg>
      <div class="pl-fuel-txt"><small>${T("Combustible", "Fuel")}</small><b>${left} %</b><span>${T("para hoy", "for today")}</span></div></div>`;
  }
  function renderPlan() {
    const box = $("#pl-plan");
    if (!info) { box.innerHTML = `<small>${esc(offline || T("Conectando…", "Connecting…"))}</small>`; return; }
    const pct = info.perDay ? Math.min(100, Math.round(info.usedToday / info.perDay * 100)) : 0;
    const mpct = info.perMonth ? Math.min(100, Math.round(info.usedMonth / info.perMonth * 100)) : null;
    const left = 100 - pct, low = left <= 20;
    const cta = info.plan === "gratis" ? T("Mejorar", "Upgrade") : daysLeft() !== null && daysLeft() <= 5 ? T("Renovar", "Renew") : T("Mi plan", "My plan");
    box.innerHTML = `<button type="button" class="pl-fuelrow${low ? " is-low" : ""}" data-open-cabina title="${T("Combustible de hoy: ver la Cabina de mando", "Today's fuel: open the Cockpit")}">
        <span class="pl-fr-top"><span class="pl-badge ${info.plan}">${esc(planName(info.plan))}</span><span class="pl-fr-txt">⛽ <b>${left} %</b> ${T("hoy", "today")}</span></span>
        <span class="pl-fr-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${left}" aria-label="${T("Combustible de hoy", "Today's fuel")}"><i style="width:${left}%"></i></span>
      </button>
      ${expiryHTML()}
      <button type="button" class="pl-upgrade" data-act="plans">${info.plan === "gratis" ? "✦ " : ""}${cta}</button>`;
    hint(); expiryNote();
  }
  const crc = n => "₡" + Number(n).toLocaleString(A.lang === "en" ? "en-US" : "es-CR");
  // Vencimiento del plan pagado: aviso en el menú los últimos 5 días y una nota al abrir la app (una vez por día).
  const daysLeft = () => info?.plan && info.plan !== "gratis" && info.expiresAt ? Math.max(0, Math.ceil((Date.parse(info.expiresAt) - Date.now()) / 864e5)) : null;
  const expiryText = d => d <= 0 ? T("Su plan vence hoy.", "Your plan expires today.") : d === 1 ? T("Su plan vence mañana.", "Your plan expires tomorrow.") : T(`Su plan vence en ${d} días.`, `Your plan expires in ${d} days.`);
  function expiryHTML() { const d = daysLeft(); return d !== null && d <= 5 ? `<p class="pl-expiry" role="status">⏳ ${expiryText(d)}</p>` : ""; }
  function expiryNote() {
    const d = daysLeft(); if (d === null || d > 5) return;
    const key = "cbpilot-aviso-vence", today = new Date().toDateString();
    if (read(key, "") === today) return; write(key, today);
    setTimeout(() => note(expiryText(d) + " " + T("Puede renovarlo en Planes y se le suman 30 días.", "You can renew it in Plans and 30 days are added."), true), 1200);
  }
  function openPlans() {
    const p = info?.plans || {}, cur = info?.plan || "gratis";
    const times = k => String(Math.round(((p[k]?.perDay || 1) / (p.gratis?.perDay || 1)) * 10) / 10).replace(".", A.lang === "en" ? "." : ",");
    const FEAT = {
      gratis: [T("Pilot Flash: rápido y eficiente", "Pilot Flash: fast and efficient"), T("Uso diario incluido, se renueva cada día", "Daily usage included, renews every day"), T("2 respuestas o tareas a la vez", "2 responses or tasks at once"), T("Vista previa de diseños HTML", "HTML design preview"), T("Historial privado en su dispositivo", "Private history on your device")],
      pro: [T("Pilot Pro: respuestas más inteligentes", "Pilot Pro: smarter answers"), T(`${times("pro")}× más uso diario que Gratis`, `${times("pro")}× more daily usage than Free`), T("4 respuestas o tareas a la vez", "4 responses or tasks at once"), T("Respuestas más largas y más memoria", "Longer answers and more memory"), T("Ideal para trabajo y estudio diario", "Ideal for daily work and study")],
      max: [T("Pilot Max: el modelo más potente", "Pilot Max: the most powerful model"), T(`${times("max")}× más uso diario que Gratis`, `${times("max")}× more daily usage than Free`), T("6 respuestas o tareas a la vez", "6 responses or tasks at once"), T("Razonamiento profundo para tareas complejas", "Deep reasoning for complex tasks"), T("Memoria más amplia de la conversación", "Largest conversation memory")]
    };
    const card = k => {
      const price = k === "gratis" ? `${crc(0)} <small>${T("para siempre", "forever")}</small>` : p[k]?.price ? `${crc(p[k].price)} <small>${T("/ mes", "/ month")}</small>` : `<small>${T("Precio por WhatsApp", "Price on WhatsApp")}</small>`;
      const wa = `https://wa.me/${info?.whatsapp || ""}?text=${encodeURIComponent(T(`Hola, quiero el plan ${p[k]?.name || k} de CB Pilot.`, `Hi, I want the CB Pilot ${p[k]?.name || k} plan.`))}`;
      const online = info?.payOnline?.[k] && p[k]?.price;
      const cta = k === "gratis" ? (k === cur ? `<button class="btn btn-ghost" type="button" disabled>${T("Su plan actual", "Your current plan")}</button>` : "")
        : online ? `<button class="btn btn-primary" type="button" data-act="pay" data-plan="${k}">${k === cur ? T("Sumar 30 días", "Add 30 days") : T(`Pagar ${crc(p[k].price)} al mes`, `Pay ${crc(p[k].price)} per month`)}</button><small class="pl-paynote">${T("Tarjeta o SINPE Móvil · pago seguro con ONVO", "Card or SINPE Móvil · secure payment by ONVO")}</small>`
        : k === cur ? `<button class="btn btn-ghost" type="button" disabled>${T("Su plan actual", "Your current plan")}</button>` : `<a class="btn btn-primary" href="${wa}" target="_blank" rel="noopener noreferrer">${T("Quiero", "I want")} ${esc(p[k]?.name || k)}</a>`;
      return `<div class="pl-pcard${k === "pro" ? " is-best" : ""}${k === cur ? " is-current" : ""}">${k === "pro" ? `<span class="pl-ribbon">${T("Recomendado", "Recommended")}</span>` : ""}<h3>${esc(planName(k))}</h3><div class="pl-price">${price}</div><ul>${FEAT[k].map(f => `<li>${esc(f)}</li>`).join("")}</ul>${cta}</div>`;
    };
    $("#pl-plans-body").innerHTML = `<div class="pl-dialog-head"><div><span class="eyebrow">CB Pilot</span><h2 id="pl-plans-title">${T("Elija su <span class='grad'>plan</span>", "Choose your <span class='grad'>plan</span>")}</h2></div><button type="button" class="pl-icon" data-close aria-label="${T("Cerrar", "Close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <div class="pl-plans">${["gratis", "pro", "max"].map(card).join("")}</div>
      <p class="muted">${info?.payOnline?.pro || info?.payOnline?.max ? T("Pague con tarjeta o SINPE Móvil y su plan se activa al instante en su cuenta, por 30 días.", "Pay by card or SINPE Móvil and your plan activates instantly on your account, for 30 days.") : T("Paga por SINPE Móvil y le enviamos un código de acceso para activar su plan en cualquier dispositivo.", "Pay via SINPE Móvil and we'll send you an access code to activate your plan on any device.")}</p>
      <p class="muted">${user ? T("Al activar un código con su sesión iniciada, el plan queda en su cuenta y lo usa en todos sus dispositivos.", "When you activate a code while signed in, the plan is saved to your account and works on all your devices.") : T("Consejo: <button type='button' class='pl-link' data-act='auth'>cree una cuenta gratis</button> para usar su plan en todos sus dispositivos.", "Tip: <button type='button' class='pl-link' data-act='auth'>create a free account</button> to use your plan on all your devices.")}</p>
      ${user && info?.plan !== "gratis" && info?.expiresAt ? `<p class="form-msg ok">${T("Plan", "Plan")} ${esc(planName(info.plan))} ${T("activo en su cuenta hasta", "active on your account until")} ${new Date(info.expiresAt).toLocaleDateString(A.lang === "en" ? "en-US" : "es-CR")}.</p>` : ""}
      ${info?.passValid ? `<p class="form-msg ok">${T("Plan", "Plan")} ${esc(planName(info.plan))} ${T("activo hasta", "active until")} ${new Date(info.expiresAt).toLocaleDateString(A.lang === "en" ? "en-US" : "es-CR")}. <button type="button" class="pl-link" data-act="logout">${T("Quitar el código de este dispositivo", "Remove the code from this device")}</button></p>` : ""}
      <form class="pl-activate" id="pl-activate"><div class="field"><label for="pl-code">${T("¿Ya tiene un código?", "Already have a code?")}</label><input id="pl-code" placeholder="CBP-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false" required></div><button class="btn btn-primary" type="submit">${T("Activar", "Activate")}</button></form><div id="pl-act-msg"></div>`;
    const dlg = $("#pl-plans"); if (!dlg.open) dlg.showModal();
  }

  // ---------------- Vista y paneles ----------------
  function setView(v) {
    view = v; $("#pl-chat").hidden = v !== "chat"; $("#pl-tasks").hidden = v !== "tasks";
    $$(".pl-nav [data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    if (v === "tasks") { $("#pl-title").textContent = T("Torre de control", "Control tower"); paintTasks(); }
    else renderThread();
    renderList();
  }
  const side = $("#pl-side"), scrim = $("#pl-scrim");
  // Panel lateral: en celular y tablet se desliza encima del chat; en computadora empuja el chat con una transición suave
  // y recuerda si se dejó abierto o cerrado.
  const isMobile = () => matchMedia("(max-width:900px)").matches;
  const SIDE_K = "cbpilot-panel";
  function openSide(user = true) {
    root.classList.remove("side-closed"); side.inert = false; side.classList.add("is-open");
    scrim.classList.toggle("is-on", isMobile());
    $("#pl-side-open").setAttribute("aria-expanded", "true");
    if (!isMobile() && user) write(SIDE_K, "open");
    if (user) setTimeout(() => $("#pl-side-close").focus({ preventScroll: true }), 50);
  }
  function closeSide(user) {
    // En computadora, abrir un chat o una sección no cierra el panel: solo el botón lo cierra.
    if (!isMobile() && user !== true && side.classList.contains("is-open")) return;
    root.classList.add("side-closed"); side.classList.remove("is-open"); side.inert = true; scrim.classList.remove("is-on");
    $("#pl-side-open").setAttribute("aria-expanded", "false");
    if (!isMobile() && user === true) write(SIDE_K, "closed");
  }
  if (!isMobile() && read(SIDE_K, "open") === "open") openSide(false); else closeSide(true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isMobile() && side.classList.contains("is-open") && !document.querySelector("dialog[open]")) { closeSide(true); $("#pl-side-open").focus(); }
    // Atajo como en ChatGPT: Ctrl/Cmd + Shift + S abre o cierra el panel
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); side.classList.contains("is-open") ? closeSide(true) : openSide(); }
  });
  matchMedia("(max-width:900px)").addEventListener("change", () => { if (!isMobile() && read(SIDE_K, "open") === "open") openSide(false); else { root.classList.add("side-closed"); side.classList.remove("is-open"); side.inert = true; scrim.classList.remove("is-on"); } });

  // ---------------- Caja de texto: modo, asistente, adjuntos y voz ----------------
  const settings = { style: read("cbpilot-style", "rapido") === "detallado" ? "detallado" : "rapido", assistant: "general", habla: ["tico", "neutro", "formal"].includes(read("cbpilot-habla", "tico")) ? read("cbpilot-habla", "tico") : "tico" };
  const MODES = { rapido: ["✈️", "Crucero", "Cruise", "Rápido y directo al grano", "Fast and to the point"], detallado: ["🚀", "Turbo", "Turbo", "Más completo y profundo", "Deeper and more complete"] };
  const ASSIST = {
    general: ["✦", "General", "General", "Para todo", "For anything"],
    web: ["🎨", "Diseñador web", "Web designer", "Páginas completas con vista previa", "Full pages with live preview"],
    code: ["💻", "Programador", "Developer", "Código completo y explicado", "Complete, explained code"],
    marketing: ["📣", "Marketing y redes", "Marketing & social", "Posts, campañas y estrategia", "Posts, campaigns and strategy"],
    tutor: ["📚", "Profe", "Tutor", "Explica paso a paso", "Explains step by step"],
    writer: ["✍️", "Redactor", "Writer", "Textos, correos y guiones", "Copy, emails and scripts"]
  };
  // Mundos: hoy cambian la paleta y la iluminación; los paisajes animados llegan en las próximas fases.
  const WORLDS = [
    ["original", "CB Pilot Original", "CB Pilot Original", "La cabina tecnológica de CeBe Studio: azul profundo y luz eléctrica.", "CeBe Studio's tech cockpit: deep blue and electric light."],
    ["selva", "Selva costarricense", "Costa Rican rainforest", "Verdes profundos de la selva con destellos de sol.", "Deep rainforest greens with sun glints."],
    ["arenal", "Volcán Arenal", "Arenal Volcano", "Crepúsculo azul con brasas cálidas del volcán.", "Blue dusk with the volcano's warm embers."],
    ["caribe", "Caribe costarricense", "Costa Rican Caribbean", "Turquesa del mar y luz de arena.", "Sea turquoise and sandy light."],
    ["pacifico", "Atardecer del Pacífico", "Pacific sunset", "Naranjas, rosados y violetas del atardecer.", "Sunset oranges, pinks and violets."],
    ["bandera", "Bandera de Costa Rica", "Costa Rican flag", "Azul, blanco y rojo de la bandera, en franjas suaves.", "The flag's blue, white and red in soft bands."]
  ];
  function syncPickers() {
    const m = MODES[settings.style], a = ASSIST[settings.assistant] || ASSIST.general;
    $("#pl-mode").innerHTML = `<span aria-hidden="true">${m[0]}</span>${esc(T(m[1], m[2]))}`;
    $("#pl-mode").setAttribute("aria-label", T("Modo de respuesta: ", "Response mode: ") + T(m[1], m[2]));
    $("#pl-assist").innerHTML = `<span aria-hidden="true">${a[0]}</span>${esc(T(a[1], a[2]))}`;
    $("#pl-assist").setAttribute("aria-label", T("Asistente: ", "Assistant: ") + T(a[1], a[2]));
    $("#pl-assist").classList.toggle("is-on", settings.assistant !== "general");
  }

  // Menú emergente (modo, asistente, apariencia)
  const menu = $("#pl-menu"); let menuFor = null;
  function closeMenu() { menu.hidden = true; menuFor?.setAttribute("aria-expanded", "false"); menuFor = null; }
  function openMenu(btn, html, onClick) {
    if (menuFor === btn) return closeMenu();
    closeMenu(); menuFor = btn; btn.setAttribute("aria-expanded", "true");
    menu.innerHTML = html; menu.hidden = false; menu.onclick = e => { const it = e.target.closest("[data-v]"); if (it) onClick(it.dataset.v, it); };
    const r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
    menu.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8) + "px";
    menu.querySelector("[aria-checked=true], [data-v]")?.focus();
  }
  const item = (v, [ic, es, en, des, den], on) => `<button type="button" class="pl-mi" role="menuitemradio" aria-checked="${on}" data-v="${v}"><span class="pl-mi-ic" aria-hidden="true">${ic}</span><span><b>${esc(T(es, en))}</b><small>${esc(T(des, den))}</small></span></button>`;
  $("#pl-mode").addEventListener("click", e => openMenu(e.currentTarget, `<p class="pl-mh">${T("Modo de respuesta", "Response mode")}</p>` + Object.entries(MODES).map(([k, v]) => item(k, v, k === settings.style)).join(""), v => { settings.style = v; write("cbpilot-style", v); syncPickers(); closeMenu(); }));
  $("#pl-assist").addEventListener("click", e => openMenu(e.currentTarget, `<p class="pl-mh">${T("Asistente", "Assistant")}</p>` + Object.entries(ASSIST).map(([k, v]) => item(k, v, k === settings.assistant)).join(""), v => {
    settings.assistant = v; const c = chatById(current); if (c && !running.has(c.id)) { c.assistant = v; saveChats(); }
    syncPickers(); closeMenu(); $("#pl-input").focus();
  }));
  // (un botón que se volvió a dibujar dentro del menú ya no está en la página: no cuenta como "clic afuera")
  document.addEventListener("click", e => { if (menuFor && e.target.isConnected && !menu.contains(e.target) && !menuFor.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && menuFor) { const b = menuFor; closeMenu(); b.focus(); } });
  addEventListener("resize", closeMenu);

  // Adjuntos: las fotos se achican en el navegador; PDF y archivos de texto se leen aquí y viajan con el mensaje.
  let pend = [];
  const fileData = new WeakMap(); // datos completos del adjunto (no se guardan en el historial)
  const TEXT_EXT = /\.(txt|md|markdown|csv|json|js|mjs|ts|tsx|jsx|py|html?|css|xml|sql|java|php|c|cpp|h|cs|rb|go|rs|yml|yaml|ini|log)$/i;
  function fileIcon(kind) { return kind === "image" ? "🖼️" : kind === "pdf" ? "📄" : "📝"; }
  function renderAtts() {
    const box = $("#pl-atts"); box.hidden = !pend.length;
    box.innerHTML = pend.map((f, i) => `<span class="pl-att${f.loading ? " is-loading" : ""}">${f.thumb ? `<img src="${esc(f.thumb)}" alt="">` : `<i aria-hidden="true">${fileIcon(f.kind)}</i>`}<span>${esc(f.name)}</span><button type="button" data-rm="${i}" aria-label="${T("Quitar", "Remove")} ${esc(f.name)}">×</button></span>`).join("");
  }
  const readAs = (file, how) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r[how](file); });
  async function shrink(file, max, q) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", q);
    } finally { URL.revokeObjectURL(url); }
  }
  async function addFiles(list) {
    for (const file of [...list]) {
      if (pend.length >= 5) { note(T("Máximo 5 archivos por mensaje.", "Max 5 files per message.")); break; }
      const isImg = /^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(file.type), isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (!isImg && !isPdf && !TEXT_EXT.test(file.name) && !file.type.startsWith("text/")) { note(T(`«${file.name}»: por ahora acepto fotos, PDF y archivos de texto o código.`, `“${file.name}”: I accept photos, PDF and text or code files for now.`)); continue; }
      if (isPdf && file.size > 4 * 1024 * 1024) { note(T(`«${file.name}» pesa más de 4 MB.`, `“${file.name}” is over 4 MB.`)); continue; }
      const f = { kind: isImg ? "image" : isPdf ? "pdf" : "text", name: file.name.slice(-80), loading: true };
      pend.push(f); renderAtts();
      try {
        if (isImg) { const big = await shrink(file, 1568, .86); f.media = "image/jpeg"; f.data = big.split(",")[1]; f.thumb = await shrink(file, 160, .7); }
        else if (isPdf) f.data = String(await readAs(file, "readAsDataURL")).split(",")[1];
        else { const t = String(await readAs(file, "readAsText")); f.text = t.slice(0, 150000); if (t.length > 150000) note(T(`«${file.name}» es muy largo: uso los primeros 150 000 caracteres.`, `“${file.name}” is long: using the first 150,000 characters.`)); }
        delete f.loading;
      } catch { pend = pend.filter(x => x !== f); note(T(`No pude leer «${file.name}».`, `Couldn't read “${file.name}”.`)); }
      renderAtts();
    }
  }
  $("#pl-attach").addEventListener("click", () => $("#pl-file").click());
  $("#pl-file").addEventListener("change", e => { addFiles(e.target.files); e.target.value = ""; });
  $("#pl-atts").addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (b) { pend.splice(+b.dataset.rm, 1); renderAtts(); } });
  $("#pl-input").addEventListener("paste", e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
  const chatView = $("#pl-chat"), drop = $("#pl-drop"); let dragN = 0;
  chatView.addEventListener("dragenter", e => { if ([...e.dataTransfer.types].includes("Files")) { dragN++; drop.hidden = false; } });
  chatView.addEventListener("dragleave", () => { if (--dragN <= 0) { dragN = 0; drop.hidden = true; } });
  chatView.addEventListener("dragover", e => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  chatView.addEventListener("drop", e => { e.preventDefault(); dragN = 0; drop.hidden = true; if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

  // Dictado por voz (si el navegador lo permite; en Brave suele estar bloqueado)
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  if (Rec) {
    const mic = $("#pl-mic"); mic.hidden = false;
    mic.addEventListener("click", () => {
      if (rec) return rec.stop();
      const input = $("#pl-input"), base = input.value ? input.value.replace(/\s*$/, " ") : "";
      rec = new Rec(); rec.lang = A.lang === "en" ? "en-US" : "es-CR"; rec.interimResults = true; rec.continuous = true;
      rec.onresult = ev => { input.value = base + [...ev.results].map(r => r[0].transcript).join(""); grow(); };
      rec.onerror = ev => { if (ev.error === "not-allowed" || ev.error === "service-not-allowed" || ev.error === "network") note(T("El dictado por voz no está disponible en este navegador (en Brave suele estar bloqueado). Pruebe en Chrome o Edge.", "Voice dictation isn't available in this browser (Brave usually blocks it). Try Chrome or Edge.")); };
      rec.onend = () => { rec = null; mic.classList.remove("is-rec"); mic.setAttribute("aria-pressed", "false"); };
      try { rec.start(); mic.classList.add("is-rec"); mic.setAttribute("aria-pressed", "true"); } catch { rec = null; }
    });
  }

  // ---------------- Acciones rápidas (con la conversación vacía) ----------------
  const QUICK = [["attach", "📎", "Analizar archivo", "Analyze a file"], ["doc", "📄", "Crear documento", "Write a document"], ["code", "💻", "Ayuda con código", "Help with code"], ["web", "🎨", "Diseñar una página", "Design a page"], ["biz", "💡", "Ideas de negocio", "Business ideas"], ["luck", "🎲", "Sorpréndame", "Surprise me"]];
  function renderQuick() { $("#pl-quick").innerHTML = QUICK.map(([k, ic, es, en]) => `<button type="button" class="pl-qa" data-q="${k}"><span aria-hidden="true">${ic}</span>${esc(T(es, en))}</button>`).join(""); }
  function setAssistant(v) { settings.assistant = v; const c = chatById(current); if (c && !running.has(c.id)) { c.assistant = v; saveChats(); } syncPickers(); }
  function prefill(text) { const t = $("#pl-input"); t.value = text; grow(); t.focus(); t.setSelectionRange(text.length, text.length); }
  $("#pl-quick").addEventListener("click", e => {
    const b = e.target.closest("[data-q]"); if (!b) return;
    const k = b.dataset.q;
    if (k === "attach") return $("#pl-file").click();
    if (k === "doc") { setAssistant("writer"); prefill(T("Hágame un documento de Word sobre ", "Make me a Word document about ")); }
    if (k === "code") { setAssistant("code"); prefill(""); }
    if (k === "web") { setAssistant("web"); prefill(T("Diseñe una landing page para ", "Design a landing page for ")); }
    if (k === "luck") { const c = CHIPS[Math.floor(Math.random() * CHIPS.length)]; setAssistant("general"); prefill(T(c[5], c[6])); }
    if (k === "biz") { setAssistant("marketing"); prefill(T("Deme ideas para hacer crecer mi negocio de ", "Give me ideas to grow my business of ")); }
  });

  // ---------------- Paneles: mundos, cabina de mando, configuración y bienvenida ----------------
  const panel = $("#pl-panel"); let panelKind = null;
  const closeX = `<button type="button" class="pl-icon pl-auth-x" data-close aria-label="${T("Cerrar", "Close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;
  const seg3 = (key, cur, opts) => `<div class="pl-seg3" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([v, label]) => `<button type="button" data-set="${key}:${v}" aria-pressed="${cur === v}">${label}</button>`).join("")}</div>`;
  const ahorroOn = () => !!window.CBPILOT_THEME?.ahorro;
  const fmtPct = n => (n < 0.1 ? "<0,1" : n < 10 ? n.toFixed(1) : Math.round(n).toString()).replace(".", A.lang === "en" ? "." : ",") + " %";
  function ringGauge(left) {
    const c = 2 * Math.PI * 62;
    return `<svg viewBox="0 0 150 150" aria-hidden="true"><circle cx="75" cy="75" r="62" fill="none" stroke="rgba(148,163,184,.2)" stroke-width="12"/>
      <circle cx="75" cy="75" r="62" fill="none" stroke="${left <= 20 ? "#ef4444" : "rgb(var(--a2))"}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - left / 100)).toFixed(1)}" transform="rotate(-90 75 75)"/></svg>`;
  }
  const PANELS = {
    worlds() {
      const ac = window.CBPILOT_THEME?.accent || "original";
      return `<div class="pl-ph"><div><span class="eyebrow">CB Pilot</span><h2 id="pl-panel-title">${T("Explorar mundos", "Explore worlds")}</h2><p>${T("Elija el ambiente de su cabina. Todos están incluidos en todos los planes.", "Pick your cockpit's ambience. All of them are included in every plan.")}</p></div>${closeX}</div>
        <div class="pl-worlds">${WORLDS.map(([k, es, en, des, den]) => `<button type="button" class="pl-world" data-world="${k}" aria-pressed="${ac === k}"><span class="wp wp-${k}">${ac === k ? `<span class="tag">${T("Activo", "Active")}</span>` : ""}<img src="/assets/img/pilo-emblema.svg" alt=""></span><span class="wb"><b>${esc(T(es, en))}</b><small>${esc(T(des, den))}</small></span></button>`).join("")}</div>
        <div class="pl-sec pl-erupcion"><div class="pl-row"><div><h3>🌋 ${T("Volcán Arenal en erupción", "Arenal Volcano erupting")}</h3><p>${T("Cambia el mundo Volcán Arenal a los colores de la lava y la ceniza.", "Switches the Arenal Volcano world to lava and ash colors.")}</p></div><button type="button" class="pl-switchbtn" role="switch" aria-checked="${!!window.CBPILOT_THEME?.erupcion}" data-set="erupcion:toggle" aria-label="${T("Volcán Arenal en erupción", "Arenal Volcano erupting")}"></button></div></div>
        <p class="muted">${T("Cada mundo tiene sus propios colores y luces que se mueven despacio. Puede cambiarlo cuando quiera: la conversación no se pierde.", "Each world has its own colors and slowly moving lights. Switch anytime: your conversation stays.")}</p>`;
    },
    cabina() {
      const pct = info?.perDay ? Math.min(100, Math.round(info.usedToday / info.perDay * 100)) : null;
      const mpct = info?.perMonth ? Math.min(100, Math.round(info.usedMonth / info.perMonth * 100)) : null;
      const lastFuel = [...(chatById(current)?.messages || [])].reverse().find(m => m.fuel)?.fuel;
      const mode = (k, cls, icon, es, en, des, den, on) => `<button type="button" class="pl-mode ${cls}" aria-pressed="${on}" data-set="${k}"><span class="mi" aria-hidden="true">${icon}</span><b>${esc(T(es, en))}</b><small>${esc(T(des, den))}</small>${on ? `<span class="st">${T("Activo", "On")}</span>` : ""}</button>`;
      return `<div class="pl-ph"><div><span class="eyebrow">${T("Copiloto", "Copilot")}</span><h2 id="pl-panel-title">${T("Cabina de mando", "Cockpit")}</h2><p>${T("Es el tablero de su copiloto: aquí ve cuánto combustible le queda hoy y elige cómo quiere que responda Pilo.", "Your copilot's dashboard: see how much fuel you have left today and choose how Pilo answers.")}</p></div>${closeX}</div>
        <div class="pl-cab">
          <div class="pl-ring">${pct === null ? `<p class="muted">${esc(offline || T("Sin conexión con el servidor: no hay datos de uso.", "No server connection: no usage data."))}</p>` : `${ringGauge(100 - pct)}<span class="rv">${100 - pct} %</span><small>${T("de combustible para hoy", "fuel left today")}</small>`}
            ${info ? `<span class="pl-badge ${esc(info.plan)}">${T("Plan", "Plan")} ${esc(planName(info.plan))}</span>` : ""}</div>
          <div class="pl-sec"><h3>⛽ ${T("¿Qué es el combustible?", "What is fuel?")}</h3>
            <p class="pl-explain">${T("Es el uso de inteligencia artificial que incluye su plan para hoy. <b>Cada respuesta gasta según su tamaño</b>: un saludo o una respuesta corta gasta muy poquito; una página larga, un documento o una respuesta con archivos gasta más. Se recarga solo a medianoche (hora de Costa Rica).", "It's the AI usage your plan includes for today. <b>Each response uses fuel according to its size</b>: a greeting or short answer uses very little; a long page, a document or an answer with files uses more. It refills by itself at midnight (Costa Rica time).")}</p>
            <div class="pl-stats">
              <div class="pl-stat"><small>${T("Usado hoy", "Used today")}</small><b>${pct === null ? "—" : pct + " %"}</b></div>
              <div class="pl-stat"><small>${T("Última respuesta", "Last response")}</small><b>${lastFuel ? "⛽ " + fmtPct(lastFuel) : "—"}</b></div>
              <div class="pl-stat"><small>${T("Uso del mes", "Monthly usage")}</small><b>${mpct === null ? T("Sin límite", "No limit") : mpct + " %"}</b></div>
            </div>
            <p class="pl-tip">${T("Consejo: debajo de cada respuesta aparece cuánto gastó (por ejemplo «⛽ 1,2 %»).", "Tip: below each response you'll see how much it used (e.g. “⛽ 1.2%”).")}</p></div>
          <div class="pl-sec"><h3>✈️ ${T("Modo de vuelo: cómo responde Pilo", "Flight mode: how Pilo answers")}</h3>
            <div class="pl-modes pl-modes-2">
              ${mode("style:rapido", "m-crucero", "✈️", "Crucero", "Cruise", "Respuestas directas y al grano. Gastan menos combustible. Ideal para el día a día.", "Direct, to-the-point answers. They use less fuel. Great for everyday use.", settings.style === "rapido")}
              ${mode("style:detallado", "m-turbo", "🚀", "Turbo", "Turbo", "Respuestas más completas y pensadas a fondo. Como son más largas, gastan más combustible y pueden tardar un poco más.", "More complete, deeply reasoned answers. Since they're longer, they use more fuel and may take a bit longer.", settings.style === "detallado")}
            </div>
            <p class="pl-tip">${T("También puede cambiarlo en la caja de texto, con el botón Crucero / Turbo.", "You can also change it from the message box, with the Cruise / Turbo button.")}</p></div>
          <div class="pl-sec"><div class="pl-row"><div><h3>🌱 ${T("Modo Ahorro (de su dispositivo)", "Saver mode (your device)")}</h3><p>${T("Apaga animaciones y paisajes en movimiento para cuidar la batería y los datos del celular. No cambia las respuestas ni el combustible.", "Turns off animations and moving landscapes to save battery and data. It doesn't change answers or fuel.")}</p></div><button type="button" class="pl-switchbtn" role="switch" aria-checked="${ahorroOn()}" data-set="ahorro:toggle" aria-label="${T("Modo Ahorro", "Saver mode")}"></button></div></div>
          <div class="pl-sec"><h3>🛩️ ${T("Su plan", "Your plan")}</h3>
            <div class="pl-stats">
              <div class="pl-stat"><small>${T("Inteligencia que usa", "AI it uses")}</small><b>${esc(info?.label || "—")}</b></div>
              <div class="pl-stat"><small>${T("Respuestas a la vez", "Answers at once")}</small><b>${info?.parallel ?? "—"}</b></div>
            </div>
            <p class="pl-tip">${T("«Respuestas a la vez» es cuántos chats o misiones de la Torre de control pueden estar respondiendo al mismo tiempo.", "“Answers at once” is how many chats or Control tower missions can be answering at the same time.")}</p>
            <button type="button" class="btn btn-primary btn-sm" data-act="plans">${info?.plan === "gratis" ? T("✦ Más combustible: ver planes", "✦ More fuel: see plans") : T("Ver planes", "View plans")}</button>
          </div></div>`;
    },
    settings() {
      const th = window.CBPILOT_THEME?.theme || "dark";
      return `<div class="pl-ph"><div><span class="eyebrow">CB Pilot</span><h2 id="pl-panel-title">${T("Configuración", "Settings")}</h2><p>${T("Se guarda en este dispositivo.", "Saved on this device.")}</p></div>${closeX}</div>
        <div class="pl-sec"><h3>${T("Apariencia", "Appearance")}</h3>${seg3("theme", th, [["dark", T("🌙 Oscuro", "🌙 Dark")], ["light", T("☀️ Claro", "☀️ Light")], ["system", T("💻 Sistema", "💻 System")]])}
          <div class="pl-row"><p>${T("Mundo actual", "Current world")}: <b>${esc(T(...(WORLDS.find(w => w[0] === (window.CBPILOT_THEME?.accent || "original")) || WORLDS[0]).slice(1, 3)))}</b></p><button type="button" class="btn btn-ghost btn-sm" data-open="worlds">${T("Explorar mundos", "Explore worlds")}</button></div></div>
        <div class="pl-sec"><h3>${T("Cómo habla Pilo", "How Pilo talks")}</h3>${seg3("habla", settings.habla, [["tico", CR_FLAG + " Tico"], ["neutro", T("🌎 Neutro", "🌎 Neutral")], ["formal", "👔 Formal"]])}
          <p class="muted">${T("En documentos legales, cartas o textos profesionales siempre usa un tono formal.", "Legal documents, letters and professional texts always use a formal tone.")}</p></div>
        <div class="pl-sec"><div class="pl-row"><div><h3>${T("Modo Ahorro", "Saver mode")}</h3><p>${T("Menos animaciones y efectos. Recomendado en celulares con poca batería.", "Fewer animations and effects. Recommended on phones with low battery.")}</p></div><button type="button" class="pl-switchbtn" role="switch" aria-checked="${ahorroOn()}" data-set="ahorro:toggle" aria-label="${T("Modo Ahorro", "Saver mode")}"></button></div></div>
        <div class="pl-sec"><h3>${T("Idioma de la interfaz", "Interface language")}</h3>${seg3("lang", A.lang, [["es", "Español"], ["en", "English"]])}</div>
        <div class="pl-sec"><div class="pl-row"><div><h3>☁️ ${T("Guardar mis chats en mi cuenta", "Save my chats to my account")}</h3><p>${user ? T("Sus conversaciones aparecen en todos los dispositivos donde inicie sesión. Se guardan cifradas; las fotos y archivos no se suben. Si lo desactiva, se borran de la cuenta (no de este dispositivo).", "Your conversations show up on every device where you sign in. They're stored encrypted; photos and files aren't uploaded. Turning it off deletes them from your account (not from this device).") : T("Inicie sesión para ver sus conversaciones en todos sus dispositivos.", "Sign in to see your conversations on all your devices.")}</p></div>${user ? `<button type="button" class="pl-switchbtn" role="switch" aria-checked="${syncOn()}" data-set="sync:toggle" aria-label="${T("Guardar mis chats en mi cuenta", "Save my chats to my account")}"></button>` : `<button type="button" class="btn btn-ghost btn-sm" data-act="auth">${T("Iniciar sesión", "Sign in")}</button>`}</div></div>
        <div class="pl-sec"><h3>${T("Datos", "Data")}</h3><div class="pl-row"><p>${syncOn() ? T("Sus chats están en este dispositivo y en su cuenta.", "Your chats are on this device and in your account.") : T("Sus chats y tareas se guardan en este dispositivo.", "Your chats and tasks are stored on this device.")}</p><button type="button" class="btn btn-ghost btn-sm pl-danger" data-act="wipe">${T("Borrar historial", "Delete history")}</button></div>
          <div class="pl-row"><p>${user ? esc(user.email) : T("Sin sesión iniciada", "Not signed in")}</p><button type="button" class="btn btn-ghost btn-sm" data-act="${user ? "account" : "auth"}">${user ? T("Mi cuenta", "My account") : T("Iniciar sesión", "Sign in")}</button></div></div>`;
    },
    welcome() {
      const st = (k, icon, es, en, sample) => `<button type="button" class="pl-style" data-set="habla:${k}" aria-pressed="${settings.habla === k}"><b>${icon} ${esc(T(es, en))}</b><em>${esc(sample)}</em></button>`;
      return `<div class="pl-welcome-pilo">${pilo("pilo-hero")}</div>
        <div class="pl-ph" style="justify-content:center;text-align:center;padding:0"><div><h2 id="pl-panel-title">${T("¡Pura vida! Soy Pilo", "Pura vida! I'm Pilo")}</h2><p>${T("Su copiloto de IA. Antes de despegar: ¿cómo prefiere que le hable?", "Your AI copilot. Before takeoff: how would you like me to talk?")}</p></div></div>
        <div class="pl-styles">${st("tico", CR_FLAG, "Tico amigable", "Friendly Tico", T("«¡Pura vida! Con mucho gusto le ayudo con eso.»", "“Pura vida! Happy to help you with that.”"))}${st("neutro", "🌎", "Español neutro", "Neutral Spanish", T("«¡Hola! Con gusto te ayudo con eso.»", "“Hi! I'm glad to help you with that.”"))}${st("formal", "👔", "Formal", "Formal", T("«Buenos días. Será un placer asistirle.»", "“Good morning. It will be a pleasure to assist you.”"))}</div>
        <p class="muted" style="text-align:center">${T("Puede cambiarlo cuando quiera en Configuración.", "You can change it anytime in Settings.")}</p>
        <button type="button" class="btn btn-primary" data-act="welcome-done">${T("✈️ Despegar", "✈️ Take off")}</button>`;
    }
  };
  function openPanel(kind) {
    panelKind = kind; $("#pl-panel-body").innerHTML = PANELS[kind]();
    if (!panel.open) panel.showModal();
  }
  const refreshPanel = () => { if (panel.open && panelKind) $("#pl-panel-body").innerHTML = PANELS[panelKind](); };
  panel.addEventListener("cancel", e => { if (panelKind === "welcome") { e.preventDefault(); } });
  panel.addEventListener("click", async e => {
    if (panelKind !== "welcome" && (e.target === panel || e.target.closest("[data-close]"))) return panel.close();
    const w = e.target.closest("[data-world]");
    if (w) { window.CBPILOT_THEME?.set("accent", w.dataset.world); return refreshPanel(); }
    const o = e.target.closest("[data-open]"); if (o) return openPanel(o.dataset.open);
    const st = e.target.closest("[data-set]");
    if (st) {
      const [k, v] = st.dataset.set.split(":");
      if (k === "theme") window.CBPILOT_THEME?.set("theme", v);
      if (k === "habla") { settings.habla = v; write("cbpilot-habla", v); }
      if (k === "style") { settings.style = v; write("cbpilot-style", v); syncPickers(); }
      if (k === "ahorro") window.CBPILOT_THEME?.set("ahorro", ahorroOn() ? "0" : "1");
      if (k === "sync" && user) {
        const on = !syncOn();
        if (!on && !confirm(T("¿Dejar de guardar sus chats en la cuenta? Se borrarán de la cuenta; en este dispositivo se quedan.", "Stop saving chats to your account? They'll be deleted from your account; they stay on this device."))) return;
        try { const r = await post("/api/account/profile", { syncChats: on }); user = r.user; if (on) { write(SYNC_K(), {}); await pullChats(true); note(T("Listo: sus chats se guardan en su cuenta.", "Done: your chats are saved to your account."), true); } else note(T("Listo: sus chats ya no se guardan en la cuenta.", "Done: your chats are no longer saved to your account."), true); }
        catch (e) { note(e.message); }
      }
      if (k === "erupcion") {
        const on = !window.CBPILOT_THEME?.erupcion;
        window.CBPILOT_THEME?.set("erupcion", on ? "1" : "0");
        if (on && window.CBPILOT_THEME?.accent !== "arenal") window.CBPILOT_THEME?.set("accent", "arenal"); // al activarla se ve de una vez
      }
      if (k === "lang") A.setLang(v);
      return refreshPanel();
    }
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act;
    if (act === "welcome-done") { write("cbpilot-welcomed", 1); panel.close(); $("#pl-input").focus(); if (info?.requireAccount && !user) openAuth("register", true); }
    if (act === "plans") { panel.close(); openPlans(); }
    if (act === "account") { panel.close(); openAccount(); }
    if (act === "auth") { panel.close(); openAuth("login"); }
    if (act === "wipe" && confirm(T("¿Borrar todos los chats y tareas de este dispositivo? No se puede deshacer.", "Delete all chats and tasks on this device? This can't be undone."))) {
      running.forEach(c => c.abort()); chats.forEach(c => forgetChat(c.id)); chats = []; tasks = []; current = null; saveChats(); saveTasks(); renderList(); renderThread(); paintTasks(); panel.close();
      note(T("Listo: el historial de este dispositivo se borró.", "Done: this device's history was deleted."), true);
    }
  });
  $$("[data-open]").forEach(b => b.addEventListener("click", () => { closeSide(); openPanel(b.dataset.open); }));
  $("#pl-theme-btn").addEventListener("click", () => openPanel("worlds"));
  $("#pl-dark-btn").addEventListener("click", () => { const d = document.documentElement.dataset.theme === "light"; window.CBPILOT_THEME?.set("theme", d ? "dark" : "light"); });

  // ---------------- Cuenta del cliente ----------------
  const initials = n => (n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  function renderAcct() {
    const box = $("#pl-acct");
    if (!info) { box.innerHTML = ""; return; }
    box.innerHTML = user
      ? `<button type="button" class="pl-me" id="pl-me" aria-haspopup="menu" aria-expanded="false"><span class="pl-avatar" aria-hidden="true">${esc(initials(user.name))}</span><span class="pl-me-txt"><b>${esc(user.name)}</b><small>${esc(user.email)}</small></span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>`
      : `<button type="button" class="btn btn-primary btn-sm pl-login" data-auth="login">${T("Iniciar sesión", "Sign in")}</button><button type="button" class="pl-link pl-signup" data-auth="register">${T("o crear una cuenta gratis", "or create a free account")}</button>`;
  }
  $("#pl-acct").addEventListener("click", e => {
    const a = e.target.closest("[data-auth]"); if (a) return openAuth(a.dataset.auth);
    const me = e.target.closest("#pl-me"); if (!me) return;
    openMenu(me, `<p class="pl-mh">${esc(user.email)}</p>${item("account", ["👤", "Mi cuenta", "My account", "Perfil, plan y contraseña", "Profile, plan and password"], false)}${item("plans", ["✦", "Planes", "Plans", "Mejorar o activar un código", "Upgrade or activate a code"], false)}${item("logout", ["↩", "Cerrar sesión", "Sign out", "En este dispositivo", "On this device"], false)}`, async v => {
      closeMenu();
      if (v === "account") openAccount(); else if (v === "plans") openPlans(); else await logout();
    });
  });
  async function logout() {
    await post("/api/account/logout", {}).catch(() => {});
    user = null; await refreshStatus(); renderThread();
    $("#pl-live").textContent = T("Cerraste sesión.", "Signed out.");
  }

  // Iniciar sesión / crear cuenta. "forced" = el dueño pide cuenta para usar CB Pilot (no se puede cerrar).
  let authForced = false;
  function openAuth(mode = "login", forced = false) {
    authForced = forced;
    const reg = mode === "register", dlg = $("#pl-auth");
    $("#pl-auth-body").innerHTML = `<div class="pl-auth-head"><img class="pl-auth-orb" src="/assets/img/pilo-emblema.svg" alt="" width="64" height="64">
        <h2 id="pl-auth-title">${reg ? T("Cree su cuenta", "Create your account") : T("Bienvenido de vuelta", "Welcome back")}</h2>
        <p class="muted">${forced ? T("Para usar CB Pilot necesita una cuenta. Es gratis.", "You need an account to use CB Pilot. It's free.") : reg ? T("Gratis. Su plan y su uso lo acompañan en todos sus dispositivos.", "Free. Your plan and usage follow you on every device.") : T("Entre para usar su plan en este dispositivo.", "Sign in to use your plan on this device.")}</p>
        ${forced ? "" : `<button type="button" class="pl-icon pl-auth-x" data-close aria-label="${T("Cerrar", "Close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`}</div>
      <div class="pl-tabs" role="tablist"><button type="button" role="tab" aria-selected="${!reg}" data-tab="login">${T("Iniciar sesión", "Sign in")}</button><button type="button" role="tab" aria-selected="${reg}" data-tab="register">${T("Crear cuenta", "Create account")}</button></div>
      <form id="pl-auth-form" class="pl-auth-form" novalidate>
        ${reg ? `<div class="field"><label for="au-name">${T("Nombre", "Name")}</label><input id="au-name" autocomplete="name" required maxlength="80"></div>` : ""}
        <div class="field"><label for="au-email">${T("Correo", "Email")}</label><input id="au-email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="au-pw">${T("Contraseña", "Password")}${reg ? ` <small class="muted">${T("(mínimo 8 caracteres)", "(at least 8 characters)")}</small>` : ""}</label>
          <div class="pl-pw"><input id="au-pw" type="password" autocomplete="${reg ? "new-password" : "current-password"}" required minlength="${reg ? 8 : 1}"><button type="button" class="pl-pw-eye" data-eye aria-label="${T("Mostrar contraseña", "Show password")}">👁</button></div></div>
        <div id="au-msg"></div>
        <button class="btn btn-primary" type="submit">${reg ? T("Crear cuenta", "Create account") : T("Entrar", "Sign in")}</button>
        ${reg ? `<p class="muted pl-auth-legal">${T("Al crear su cuenta acepta los <a href='/terminos/' target='_blank'>términos</a> y la <a href='/privacidad/' target='_blank'>privacidad</a>.", "By creating an account you accept the <a href='/terminos/' target='_blank'>terms</a> and <a href='/privacidad/' target='_blank'>privacy policy</a>.")}</p>` : info?.mailOn ? `<p class="muted pl-auth-legal"><button type="button" class="pl-link" data-forgot>${T("¿Olvidó su contraseña?", "Forgot your password?")}</button></p>` : `<p class="muted pl-auth-legal">${T("¿Olvidó su contraseña? Escríbanos por", "Forgot your password? Message us on")} <a href="https://wa.me/${esc(info?.whatsapp || "")}" target="_blank" rel="noopener noreferrer">WhatsApp</a>.</p>`}
      </form>`;
    dlg.dataset.mode = mode;
    if (!dlg.open) dlg.showModal();
    $(reg ? "#au-name" : "#au-email").focus();
  }
  // Recuperar contraseña: «forgot» pide el correo; «reset» (al abrir el enlace del correo) pide la contraseña nueva.
  function openRecovery(mode, token = "") {
    const dlg = $("#pl-auth"), reset = mode === "reset";
    $("#pl-auth-body").innerHTML = `<div class="pl-auth-head"><img class="pl-auth-orb" src="/assets/img/pilo-emblema.svg" alt="" width="64" height="64">
        <h2 id="pl-auth-title">${reset ? T("Contraseña nueva", "New password") : T("Recuperar contraseña", "Reset password")}</h2>
        <p class="muted">${reset ? T("Escriba su contraseña nueva. Al guardarla se cierra la sesión en sus otros dispositivos.", "Type your new password. Saving it signs you out on your other devices.") : T("Le enviamos un enlace a su correo para crear una contraseña nueva.", "We'll email you a link to create a new password.")}</p>
        <button type="button" class="pl-icon pl-auth-x" data-close aria-label="${T("Cerrar", "Close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <form id="pl-auth-form" class="pl-auth-form" novalidate data-token="${esc(token)}">
        ${reset ? `<div class="field"><label for="au-pw">${T("Contraseña nueva", "New password")} <small class="muted">${T("(mínimo 8 caracteres)", "(at least 8 characters)")}</small></label><div class="pl-pw"><input id="au-pw" type="password" autocomplete="new-password" required minlength="8"><button type="button" class="pl-pw-eye" data-eye aria-label="${T("Mostrar contraseña", "Show password")}">👁</button></div></div>`
          : `<div class="field"><label for="au-email">${T("Correo de su cuenta", "Your account email")}</label><input id="au-email" type="email" autocomplete="email" required></div>`}
        <div id="au-msg"></div>
        <button class="btn btn-primary" type="submit">${reset ? T("Guardar contraseña", "Save password") : T("Enviar enlace", "Send link")}</button>
        ${reset ? "" : `<p class="muted pl-auth-legal"><button type="button" class="pl-link" data-tab="login">${T("Volver a iniciar sesión", "Back to sign in")}</button></p>`}
      </form>`;
    authForced = false; dlg.dataset.mode = mode;
    if (!dlg.open) dlg.showModal();
    $(reset ? "#au-pw" : "#au-email").focus();
  }
  $("#pl-auth").addEventListener("cancel", e => { if (authForced) e.preventDefault(); });
  $("#pl-auth").addEventListener("click", e => {
    const dlg = e.currentTarget;
    if (!authForced && (e.target === dlg || e.target.closest("[data-close]"))) return dlg.close();
    const tab = e.target.closest("[data-tab]"); if (tab) return openAuth(tab.dataset.tab, authForced);
    if (e.target.closest("[data-forgot]")) return openRecovery("forgot");
    const eye = e.target.closest("[data-eye]"); if (eye) { const i = $("#au-pw"); i.type = i.type === "password" ? "text" : "password"; }
  });
  $("#pl-auth").addEventListener("submit", async e => {
    e.preventDefault();
    const mode = e.currentTarget.dataset.mode, reg = mode === "register", btn = e.target.querySelector("[type=submit]"), box = $("#au-msg");
    if (mode === "forgot" || mode === "reset") {
      btn.disabled = true;
      try {
        if (mode === "forgot") {
          await post("/api/account/forgot", { email: $("#au-email").value });
          box.innerHTML = `<p class="form-msg ok" role="status">${T("Si hay una cuenta con ese correo, le llegó un enlace (vale 30 minutos). Revise también la carpeta de spam.", "If there's an account with that email, a link is on its way (valid for 30 minutes). Check your spam folder too.")}</p>`;
        } else {
          const r = await post("/api/account/reset", { token: e.target.dataset.token, password: $("#au-pw").value });
          user = r.user; $("#pl-auth").close(); await refreshStatus(); renderThread();
          note(T(`¡Listo, ${firstName()}! Su contraseña nueva quedó guardada.`, `Done, ${firstName()}! Your new password is saved.`), true);
        }
      } catch (err) { box.innerHTML = `<p class="form-msg" role="alert">${esc(err.message)}</p>`; btn.disabled = false; }
      return;
    }
    const body = { email: $("#au-email").value, password: $("#au-pw").value };
    if (reg) body.name = $("#au-name").value;
    btn.disabled = true;
    try {
      const r = await post(reg ? "/api/account/register" : "/api/account/login", body);
      user = r.user; authForced = false; $("#pl-auth").close(); lastPull = 0; // refreshStatus cambia al historial de la cuenta y la sincroniza
      await refreshStatus(); renderThread();
      note(reg ? T(`¡Bienvenido, ${firstName()}! Su cuenta está lista.`, `Welcome, ${firstName()}! Your account is ready.`) : T(`¡Hola de nuevo, ${firstName()}!`, `Welcome back, ${firstName()}!`), true);
    } catch (err) { box.innerHTML = `<p class="form-msg" role="alert">${esc(err.message)}</p>`; btn.disabled = false; }
  });

  // Mi cuenta: perfil, plan, contraseña y eliminar la cuenta.
  function openAccount() {
    if (!user) return openAuth("login");
    const pct = info?.perDay ? Math.min(100, Math.round(info.usedToday / info.perDay * 100)) : 0;
    const exp = info?.plan !== "gratis" && info?.expiresAt ? new Date(info.expiresAt).toLocaleDateString(A.lang === "en" ? "en-US" : "es-CR", { dateStyle: "long" }) : "";
    $("#pl-account-body").innerHTML = `<div class="pl-acc-head"><span class="pl-avatar pl-avatar-lg" aria-hidden="true">${esc(initials(user.name))}</span><div><h2 id="pl-account-title">${esc(user.name)}</h2><p class="muted">${esc(user.email)}</p></div>
        <button type="button" class="pl-icon pl-auth-x" data-close aria-label="${T("Cerrar", "Close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <section class="pl-acc-card"><div class="pl-plan-row"><span class="pl-badge ${esc(info?.plan || "gratis")}">${T("Plan", "Plan")} ${esc(planName(info?.plan || "gratis"))}</span><button type="button" class="btn btn-ghost btn-sm" data-act="plans">${info?.plan === "gratis" ? T("✦ Mejorar plan", "✦ Upgrade") : T("Ver planes", "View plans")}</button></div>
        ${exp ? `<p class="muted">${T("Activo hasta el", "Active until")} ${esc(exp)}</p>` : ""}
        ${fuelGauge(100 - pct)}
        <p class="muted">${T(`Miembro desde ${new Date(user.createdAt).toLocaleDateString("es-CR", { month: "long", year: "numeric" })}.`, `Member since ${new Date(user.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}.`)}</p></section>
      <form class="pl-acc-card" id="acc-profile"><h3>${T("Perfil", "Profile")}</h3><div class="field"><label for="acc-name">${T("Nombre", "Name")}</label><input id="acc-name" value="${esc(user.name)}" maxlength="80" required></div><div class="acc-msg"></div><button class="btn btn-primary btn-sm" type="submit">${T("Guardar", "Save")}</button></form>
      <form class="pl-acc-card" id="acc-password"><h3>${T("Contraseña", "Password")}</h3><div class="fields"><div class="field"><label for="acc-cur">${T("Actual", "Current")}</label><input id="acc-cur" type="password" autocomplete="current-password" required></div><div class="field"><label for="acc-new">${T("Nueva (mínimo 8)", "New (min. 8)")}</label><input id="acc-new" type="password" autocomplete="new-password" minlength="8" required></div></div>
        <p class="muted">${T("Al cambiarla se cierra la sesión en sus otros dispositivos.", "Changing it signs you out on your other devices.")}</p><div class="acc-msg"></div><button class="btn btn-primary btn-sm" type="submit">${T("Cambiar contraseña", "Change password")}</button></form>
      <section class="pl-acc-card"><h3>${T("Privacidad", "Privacy")}</h3><p class="muted">${(user?.syncChats ? T("Sus chats se guardan cifrados en su cuenta (lo puede apagar en Configuración). Su cuenta también guarda su nombre, correo, plan y uso.", "Your chats are saved encrypted in your account (you can turn it off in Settings). Your account also stores your name, email, plan and usage.") : T("Sus chats se guardan solo en este dispositivo. Su cuenta guarda su nombre, correo, plan y uso.", "Your chats are stored only on this device. Your account stores your name, email, plan and usage."))}</p>
        <div class="pl-acc-row"><button type="button" class="btn btn-ghost btn-sm" data-act="logout">${T("Cerrar sesión", "Sign out")}</button><button type="button" class="btn btn-ghost btn-sm pl-danger" data-act="delete">${T("Eliminar mi cuenta", "Delete my account")}</button></div>
        <form id="acc-delete" hidden><div class="field"><label for="acc-del">${T("Para confirmar, escriba su contraseña", "To confirm, enter your password")}</label><input id="acc-del" type="password" autocomplete="current-password" required></div><div class="acc-msg"></div><button class="btn btn-primary btn-sm pl-danger-btn" type="submit">${T("Eliminar definitivamente", "Delete permanently")}</button></form></section>`;
    const dlg = $("#pl-account"); if (!dlg.open) dlg.showModal();
  }
  const accMsg = (form, text, ok) => { form.querySelector(".acc-msg").innerHTML = `<p class="form-msg${ok ? " ok" : ""}" role="status">${esc(text)}</p>`; };
  $("#pl-account").addEventListener("click", async e => {
    const dlg = e.currentTarget;
    if (e.target === dlg || e.target.closest("[data-close]")) return dlg.close();
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "plans") { dlg.close(); openPlans(); }
    if (b.dataset.act === "logout") { dlg.close(); await logout(); }
    if (b.dataset.act === "delete") { const f = $("#acc-delete"); f.hidden = !f.hidden; if (!f.hidden) $("#acc-del").focus(); }
  });
  $("#pl-account").addEventListener("submit", async e => {
    e.preventDefault(); const f = e.target, btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      if (f.id === "acc-profile") { const r = await post("/api/account/profile", { name: $("#acc-name").value }); user = r.user; renderAcct(); renderThread(); openAccount(); accMsg($("#acc-profile"), T("Guardado.", "Saved."), true); return; }
      if (f.id === "acc-password") { await post("/api/account/password", { current: $("#acc-cur").value, next: $("#acc-new").value }); f.reset(); accMsg(f, T("Contraseña cambiada.", "Password changed."), true); }
      if (f.id === "acc-delete") { await post("/api/account/delete", { password: $("#acc-del").value }); $("#pl-account").close(); user = null; await refreshStatus(); renderThread(); note(T("Su cuenta fue eliminada.", "Your account was deleted."), true); return; }
    } catch (err) { accMsg(f, err.message); }
    btn.disabled = false;
  });

  // ---------------- Eventos ----------------
  $("#pl-form").addEventListener("submit", e => { e.preventDefault(); if (running.has(current)) running.get(current).abort(); else send($("#pl-input").value); });
  $("#pl-input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) { e.preventDefault(); $("#pl-form").requestSubmit(); } });
  $("#pl-input").addEventListener("input", () => { grow(); if (!running.has(current) && pose !== "celebrar") setPose(restPose()); });
  $("#pl-new").addEventListener("click", () => { const c = chatById(current); if (!c || c.messages.length) newChat(); settings.assistant = "general"; syncPickers(); setView("chat"); closeSide(); $("#pl-input").focus(); });
  $("#pl-search").addEventListener("input", e => { query = e.target.value.trim(); renderList(); });
  $$(".pl-nav [data-view]").forEach(b => b.addEventListener("click", () => { setView(b.dataset.view); closeSide(); }));
  $("#pl-side-open").addEventListener("click", () => openSide());
  // Botón «ir al final» cuando se sube en una conversación larga
  { const sc = $("#pl-scroll"), tb = $("#pl-tobottom");
    sc.addEventListener("scroll", () => { tb.hidden = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 280; }, { passive: true });
    tb.addEventListener("click", () => sc.scrollTo({ top: sc.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })); }
  // Atajo: Ctrl/Cmd + Shift + O = conversación nueva (como en ChatGPT)
  document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); $("#pl-new").click(); } });
  $("#pl-side-close").addEventListener("click", () => { closeSide(true); $("#pl-side-open").focus({ preventScroll: true }); });
  scrim.addEventListener("click", () => closeSide(true));
  $("#pl-plans-open").addEventListener("click", openPlans);
  $("#pl-plan").addEventListener("click", e => { if (e.target.closest("[data-act=plans]")) { closeSide(); openPlans(); } if (e.target.closest("[data-open-cabina]")) { closeSide(); openPanel("cabina"); } });
  $("#pl-canvas-close").addEventListener("click", closePreview);
  $$(".pl-seg [data-size]").forEach(b => b.addEventListener("click", () => { $$(".pl-seg [data-size]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); $("#pl-canvas").classList.toggle("is-mobile", b.dataset.size === "mobile"); }));
  $("#pl-canvas-dl").addEventListener("click", () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([canvasHtml], { type: "text/html" })); a.download = "cb-pilot-diseno.html"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { if (isMobile() && side.classList.contains("is-open")) closeSide(true); else if (!$("#pl-canvas").hidden && !$("#pl-plans").open) closePreview(); } });

  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); }
    const s = btn.querySelector("span") || btn, old = s.textContent; s.textContent = T("¡Copiado!", "Copied!"); setTimeout(() => { s.textContent = old; }, 1500);
  }

  $("#pl-list").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return; e.preventDefault();
    const id = b.closest("[data-id]").dataset.id, c = chatById(id); if (!c) return;
    if (b.dataset.act === "open") openChat(id);
    else if (b.dataset.act === "pin") { c.pinned = !c.pinned; saveChats(); renderList(); }
    else if (b.dataset.act === "rename") { const t = prompt(T("Nuevo nombre del chat", "New chat name"), c.title); if (t && t.trim()) { c.title = titleFrom(t); saveChats(); renderList(); if (id === current) renderThread(); } }
    else if (b.dataset.act === "delete" && confirm(T("¿Eliminar este chat? No se puede deshacer.", "Delete this chat? This can't be undone."))) {
      running.get(id)?.abort(); chats = chats.filter(x => x.id !== id); forgetChat(id); if (current === id) current = null; saveChats(); renderList(); renderThread();
    }
  });

  $("#pl-thread").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const chat = chatById(current), msgEl = b.closest("[data-i]"), m = chat && msgEl ? chat.messages[+msgEl.dataset.i] : null;
    switch (b.dataset.act) {
      case "doc-dl": return downloadDoc(m, +b.dataset.k, b.dataset.fmt, b);
      case "copy-code": return copy(b.closest(".pl-code").querySelector("code").textContent, b);
      case "preview": return openPreview(b.closest(".pl-code").querySelector("code").textContent);
      case "preview-last": return openPreview(lastHtml(m.content));
      case "copy": return copy(m.content, b);
      case "speak": return speak(m.content, b);
      case "plans": return openPlans();
      case "rate": m.rating = m.rating === b.dataset.v ? null : b.dataset.v; saveChats(); return renderThread();
      case "regen":
        if (running.has(chat.id)) return;
        if (activeCount() >= limit()) return note(T(`Su plan permite ${limit()} respuestas a la vez.`, `Your plan allows ${limit()} responses at once.`));
        if (chat.messages[chat.messages.length - 1].role === "assistant") chat.messages.pop();
        return runChat(chat);
      case "continue": return send(T("Continuá", "Continue"));
      case "edit": {
        if (running.has(chat.id)) return;
        let k = chat.messages.length - 1; while (k >= 0 && chat.messages[k].role !== "user") k--;
        const text = chat.messages[k].content; chat.messages.splice(k);
        saveChats(); renderThread(); const t = $("#pl-input"); t.value = text; grow(); t.focus();
      }
    }
  });

  $("#pl-plans").addEventListener("click", async e => {
    if (e.target === e.currentTarget || e.target.closest("[data-close]")) return e.currentTarget.close();
    if (e.target.closest("[data-act=logout]")) { pass = null; write(K.pass, null); await refreshStatus(); openPlans(); }
    if (e.target.closest("[data-act=auth]")) { e.currentTarget.close(); openAuth("register"); }
    const pay = e.target.closest("[data-act=pay]");
    if (pay) {
      if (checkoutBusy) return;
      // El plan queda en la cuenta: hace falta iniciar sesión antes de pagar.
      if (!user) { e.currentTarget.close(); return openAuth("register"); }
      checkoutBusy = true;
      const label = pay.textContent; pay.disabled = true; pay.textContent = T("Abriendo pago seguro…", "Opening secure payment…");
      try { const r = await post("/api/pay/checkout", { plan: pay.dataset.plan }); location.href = r.url; }
      catch (err) { checkoutBusy = false; pay.disabled = false; pay.textContent = label; const m = document.createElement("p"); m.className = "form-msg"; m.setAttribute("role", "alert"); m.textContent = err.message; pay.after(m); setTimeout(() => m.remove(), 7000); }
    }
  });
  $("#pl-plans").addEventListener("submit", async e => {
    if (e.target.id !== "pl-activate") return; e.preventDefault();
    const box = $("#pl-act-msg"), btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      const r = await post("/api/pilot/activate", { code: $("#pl-code").value });
      if (r.pass) { pass = r.pass; write(K.pass, pass); } // sin cuenta: el plan queda en este dispositivo
      await refreshStatus(); openPlans();
      $("#pl-act-msg").innerHTML = `<p class="form-msg ok" role="status">${T("¡Listo! Su plan", "Done! Your")} ${esc(info?.planName || r.plan)} ${T("ya está activo.", "plan is active.")}</p>`;
    } catch (err) { box.innerHTML = `<p class="form-msg" role="alert">${esc(err.message)}</p>`; btn.disabled = false; }
  });

  $("#pl-packs").addEventListener("click", e => { const b = e.target.closest("[data-pack]"); if (!b) return; const t = $("#pl-task-input"); t.value = (t.value.trim() ? t.value.trim() + "\n" : "") + PACKS[+b.dataset.pack][1].join("\n"); t.focus(); });
  $("#pl-task-form").addEventListener("submit", e => { e.preventDefault(); launch($("#pl-task-input").value); });
  $("#pl-task-clear").addEventListener("click", () => { tasks = tasks.filter(t => t.status === "running" || t.status === "queued"); saveTasks(); paintTasks(); });
  $("#pl-board").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest("[data-id]"), t = tasks.find(x => x.id === card.dataset.id); if (!t) return;
    switch (b.dataset.act) {
      case "t-toggle": card.classList.toggle("is-open"); b.querySelector("span").textContent = card.classList.contains("is-open") ? T("Ver menos", "Less") : T("Ver todo", "Expand"); break;
      case "t-copy": copy(t.content, b); break;
      case "t-preview": openPreview(lastHtml(t.content)); break;
      case "t-cancel": if (running.has(t.id)) running.get(t.id).abort(); else { tasks = tasks.filter(x => x !== t); saveTasks(); paintTasks(); } break;
      case "t-delete": tasks = tasks.filter(x => x !== t); saveTasks(); paintTasks(); break;
      case "t-retry": t.status = "queued"; delete t.error; saveTasks(); paintTasks(); pump(); break;
      case "t-chat": {
        const c = { id: uid(), title: titleFrom(t.prompt), created: Date.now(), updated: Date.now(), pinned: false, messages: [{ role: "user", content: t.prompt }, { role: "assistant", content: t.content }] };
        chats.unshift(c); saveChats(); openChat(c.id);
      }
    }
  });

  A.onLang(() => { renderQuick(); refreshPanel(); syncPickers(); renderAcct(); renderAtts(); renderList(); renderPlan(); renderPacks(); if (view === "tasks") { $("#pl-title").textContent = T("Torre de control", "Control tower"); paintTasks(); } else renderThread(); syncComposer(); });

  // ---------------- Inicio ----------------
  // Despegue: la animación de bienvenida se ve una vez por sesión del navegador.
  try { if (sessionStorage.getItem("cbpilot-despegue")) $("#pl-splash")?.remove(); else { sessionStorage.setItem("cbpilot-despegue", "1"); setTimeout(() => $("#pl-splash")?.remove(), 2000); } } catch { $("#pl-splash")?.remove(); }
  // App instalable (y sin conexión, abre lo último guardado). Solo en https o en la computadora local.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !/claude|claudeusercontent/.test(location.hostname)) {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
  addEventListener("offline", () => note(T("Se quedó sin internet. Puede leer sus chats; para que Pilo responda hace falta conexión.", "You're offline. You can read your chats; Pilo needs a connection to answer.")));
  addEventListener("online", () => { pullChats(true); syncSoon(0); note(T("Conexión recuperada.", "Back online."), true); refreshStatus(); });
  // Enlace del correo para crear contraseña nueva (?clave=...)
  const clave = new URLSearchParams(location.search).get("clave");
  if (clave) { history.replaceState(null, "", location.pathname + location.hash); setTimeout(() => openRecovery("reset", clave), 400); }
  // Vuelta desde la página de pago de ONVO: el plan se activa cuando ONVO avisa (puede tardar unos segundos).
  const pago = new URLSearchParams(location.search).get("pago");
  if (pago) {
    history.replaceState(null, "", location.pathname + location.hash);
    if (pago === "cancelado") setTimeout(() => note(T("El pago se canceló. No se le cobró nada.", "Payment was cancelled. You were not charged.")), 600);
    else {
      const before = info?.plan || "gratis";
      let tries = 0;
      const check = async () => {
        await refreshStatus();
        if (info?.plan && info.plan !== "gratis" && (info.plan !== before || tries > 0 && info.expiresAt)) { note(T(`¡Pago recibido! Su plan ${planName(info.plan)} ya está activo.`, `Payment received! Your ${planName(info.plan)} plan is active.`), true); setPose("celebrar", 2500); return; }
        if (++tries < 8) setTimeout(check, 3000);
        else note(T("Recibimos su pago y lo estamos confirmando. Si en unos minutos su plan no aparece, escríbanos por WhatsApp.", "We received your payment and are confirming it. If your plan doesn't show up in a few minutes, message us on WhatsApp."), true);
      };
      setTimeout(check, 1500);
    }
  }
  const q = new URLSearchParams(location.search).get("q");
  if (q) { $("#pl-input").value = q.slice(0, 2000); grow(); }
  // Cada vez que se abre la app empieza en una conversación nueva; las anteriores siguen en el menú.
  current = null; write(K.current, null);
  // Si la app se queda abierta en segundo plano (celular, pestaña) y se vuelve después de 20 minutos, empieza en una conversación nueva.
  let hiddenAt = 0;
  const backToNew = () => { if (!current || running.has(current) || !chatById(current)?.messages.length) return; current = null; write(K.current, null); setView("chat"); renderList(); renderThread(); };
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt > 20 * 60e3) backToNew(); });
  addEventListener("pageshow", e => { if (e.persisted) backToNew(); });
  settings.assistant = chatById(current)?.assistant || "general";
  syncPickers(); renderQuick(); renderPacks(); renderList(); renderPlan();
  setView(location.hash === "#tareas" ? "tasks" : "chat");
  renderThread(true);
  // Llegada: Pilo entra volando y aterriza saludando (sin animación si el sistema pide reducir movimiento).
  setTimeout(() => { arrived = true; setPose(restPose()); wake(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1300);
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(preloadPoses);
  refreshStatus().then(() => { pump(); if (!read("cbpilot-welcomed", 0) && !$("#pl-auth").open) openPanel("welcome"); });
})();
