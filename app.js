/* ============================================================
   John AI v2 — application de discussion
   Créé par Simon NKA.

   CONFIGURATION
   -------------
   Collez ici l'URL /exec de votre relais Google Apps Script
   pour connecter tous les visiteurs automatiquement, OU laissez
   vide : chaque utilisateur pourra coller l'URL dans les
   Paramètres de l'application (enregistrée dans son navigateur).

   IMPORTANT : ne mettez JAMAIS de clé API dans ce fichier.
   La clé OpenRouter reste côté serveur, dans les propriétés
   du script Apps Script. Voir README.md du projet.
   ============================================================ */
const DEFAULT_RELAY_URL = "https://script.google.com/macros/s/AKfycbzh-4Q3Rx-2Icd78eh4f9oXuSZ8hkBzJIEtSMHIl2AKEWxcbnZ7pEgDGFKWhV3LjTAoWw/exec";

/* ---------------- État et stockage local ---------------- */
const LS = {
  conversations: "johnai-conversations",
  activeId: "johnai-active-id",
  endpoint: "johnai-relay-url",
  theme: "johnai-theme",
};

let conversations = loadJSON(LS.conversations, []);
let activeId = localStorage.getItem(LS.activeId) || null;
let sending = false;

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function saveConversations() {
  try {
    localStorage.setItem(LS.conversations, JSON.stringify(conversations));
    if (activeId) localStorage.setItem(LS.activeId, activeId);
    else localStorage.removeItem(LS.activeId);
  } catch (e) {
    toast("Stockage local plein : pensez à effacer d'anciennes discussions.");
  }
}

function getEndpoint() {
  return (localStorage.getItem(LS.endpoint) || DEFAULT_RELAY_URL || "").trim();
}

function activeConversation() {
  return conversations.find((c) => c.id === activeId) || null;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------------- Éléments du DOM ---------------- */
const $ = (id) => document.getElementById(id);
const els = {
  sidebar: $("sidebar"), scrim: $("scrim"), convList: $("convList"), convEmpty: $("convEmpty"),
  messages: $("messages"), hero: $("hero"), chatScroll: $("chatScroll"),
  composer: $("composer"), input: $("input"), sendBtn: $("sendBtn"),
  setupNotice: $("setupNotice"), statusDot: $("statusDot"), statusText: $("statusText"),
  viewTitle: $("viewTitle"), viewSubtitle: $("viewSubtitle"),
  endpointInput: $("endpointInput"), endpointState: $("endpointState"),
  historyList: $("historyList"), toast: $("toast"),
};

/* ---------------- Thème ---------------- */
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(LS.theme, theme); } catch (e) {}
  document.querySelectorAll("[data-theme-choice]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.themeChoice === theme);
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0b1520" : "#ffffff");
}
$("themeBtn").addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  setTheme(current === "dark" ? "light" : "dark");
});
document.querySelectorAll("[data-theme-choice]").forEach((b) => {
  b.addEventListener("click", () => setTheme(b.dataset.themeChoice));
});
setTheme(document.documentElement.getAttribute("data-theme") || "light");

/* ---------------- Navigation entre vues ---------------- */
const VIEW_META = {
  chat: ["John AI", "Votre assistant IA francophone"],
  history: ["Historique", "Vos discussions enregistrées sur cet appareil"],
  about: ["À propos", "Découvrez John AI et son créateur"],
  privacy: ["Confidentialité", "Comment vos données sont traitées"],
  contact: ["Contact", "Écrire au créateur de John AI"],
  share: ["Partager", "Faites découvrir John AI"],
  settings: ["Paramètres", "Connexion API et apparence"],
};

function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("is-active"));
  $("view-" + name).classList.add("is-active");
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("is-active", n.dataset.view === name);
  });
  const meta = VIEW_META[name] || VIEW_META.chat;
  els.viewTitle.textContent = meta[0];
  els.viewSubtitle.textContent = meta[1];
  if (name === "history") renderHistoryPage();
  if (name === "settings") renderSettings();
  if (name === "share") renderShare();
  closeSidebar();
}
document.querySelectorAll(".nav-item").forEach((n) => {
  n.addEventListener("click", () => showView(n.dataset.view));
});
$("setupBtn").addEventListener("click", () => showView("settings"));

/* ---------------- Barre latérale mobile ---------------- */
function openSidebar() {
  els.sidebar.classList.add("is-open");
  els.scrim.hidden = false;
}
function closeSidebar() {
  els.sidebar.classList.remove("is-open");
  els.scrim.hidden = true;
}
$("menuBtn").addEventListener("click", openSidebar);
$("sidebarClose").addEventListener("click", closeSidebar);
els.scrim.addEventListener("click", closeSidebar);

/* ---------------- État de connexion ---------------- */
function renderConnection() {
  const connected = Boolean(getEndpoint());
  els.setupNotice.hidden = connected;
  els.statusDot.className = "status-dot " + (connected ? "on" : "off");
  els.statusText.textContent = connected
    ? "Connecté au relais IA"
    : "Non connecté — voir Paramètres";
}

/* ---------------- Conversations ---------------- */
function newConversation() {
  activeId = null;
  saveConversations();
  renderConvList();
  renderMessages();
  showView("chat");
  els.input.focus();
}
$("newChatBtn").addEventListener("click", newConversation);
$("topNewBtn").addEventListener("click", newConversation);

function ensureConversation(firstMessage) {
  let conv = activeConversation();
  if (!conv) {
    conv = {
      id: uid(),
      title: firstMessage.slice(0, 60) || "Nouvelle discussion",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    conversations.unshift(conv);
    activeId = conv.id;
  }
  return conv;
}

function openConversation(id) {
  activeId = id;
  saveConversations();
  renderConvList();
  renderMessages();
  showView("chat");
}

function renameConversation(id) {
  const conv = conversations.find((c) => c.id === id);
  if (!conv) return;
  const title = window.prompt("Nouveau titre de la discussion :", conv.title);
  if (title && title.trim()) {
    conv.title = title.trim().slice(0, 80);
    saveConversations();
    renderConvList();
    renderHistoryPage();
  }
}

function deleteConversation(id) {
  const conv = conversations.find((c) => c.id === id);
  if (!conv) return;
  if (!window.confirm("Supprimer la discussion « " + conv.title + " » ?")) return;
  conversations = conversations.filter((c) => c.id !== id);
  if (activeId === id) activeId = null;
  saveConversations();
  renderConvList();
  renderMessages();
  renderHistoryPage();
  toast("Discussion supprimée.");
}

function renderConvList() {
  els.convList.innerHTML = "";
  els.convEmpty.style.display = conversations.length ? "none" : "block";
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const conv of sorted) {
    const item = document.createElement("div");
    item.className = "conv-item" + (conv.id === activeId ? " is-active" : "");
    item.setAttribute("role", "button");
    item.tabIndex = 0;
    item.innerHTML =
      '<svg><use href="#i-chat"/></svg>' +
      '<span class="conv-title"></span>' +
      '<span class="conv-actions">' +
      '<button data-act="rename" aria-label="Renommer"><svg><use href="#i-edit"/></svg></button>' +
      '<button data-act="delete" aria-label="Supprimer"><svg><use href="#i-trash"/></svg></button>' +
      "</span>";
    item.querySelector(".conv-title").textContent = conv.title;
    item.title = conv.title;
    item.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.act;
      if (act === "rename") renameConversation(conv.id);
      else if (act === "delete") deleteConversation(conv.id);
      else openConversation(conv.id);
    });
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter") openConversation(conv.id);
    });
    els.convList.appendChild(item);
  }
}

function renderHistoryPage() {
  els.historyList.innerHTML = "";
  if (!conversations.length) {
    els.historyList.innerHTML =
      '<p class="history-empty">Aucune discussion enregistrée pour l\'instant.</p>';
    return;
  }
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const conv of sorted) {
    const btn = document.createElement("button");
    btn.className = "history-item";
    const date = new Date(conv.updatedAt).toLocaleDateString("fr-FR", {
      day: "numeric", month: "long", year: "numeric",
    });
    btn.innerHTML =
      '<svg><use href="#i-chat"/></svg>' +
      '<span class="history-meta"><strong></strong><small>' +
      conv.messages.length + " message(s) · " + date + "</small></span>";
    btn.querySelector("strong").textContent = conv.title;
    btn.addEventListener("click", () => openConversation(conv.id));
    els.historyList.appendChild(btn);
  }
}

$("clearHistoryBtn").addEventListener("click", () => {
  if (!conversations.length) { toast("L'historique est déjà vide."); return; }
  if (!window.confirm("Effacer toutes les discussions enregistrées sur cet appareil ?")) return;
  conversations = [];
  activeId = null;
  saveConversations();
  renderConvList();
  renderMessages();
  renderHistoryPage();
  toast("Historique effacé.");
});

/* ---------------- Rendu Markdown léger ---------------- */
function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function renderInline(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, '<code class="inline">$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return html;
}

function renderMarkdown(text) {
  const parts = String(text).split(/```/);
  let html = "";
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      // Bloc de code : première ligne = langage éventuel
      const lines = part.replace(/^\n/, "").split("\n");
      if (lines.length && /^[a-zA-Z0-9+#-]+$/.test(lines[0].trim())) lines.shift();
      const code = lines.join("\n").replace(/\n$/, "");
      html +=
        '<div class="code-block">' +
        '<button class="code-copy" type="button"><svg><use href="#i-copy"/></svg>Copier</button>' +
        "<pre><code>" + escapeHtml(code) + "</code></pre></div>";
      return;
    }
    const blocks = part.split(/\n{2,}/);
    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      const lines = trimmed.split("\n");
      if (/^#{1,3}\s/.test(lines[0])) {
        html += "<h3>" + renderInline(lines[0].replace(/^#{1,3}\s/, "")) + "</h3>";
        if (lines.length > 1) html += "<p>" + lines.slice(1).map(renderInline).join("<br>") + "</p>";
      } else if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
        html += "<ul>" + lines.map((l) => "<li>" + renderInline(l.replace(/^\s*[-*•]\s+/, "")) + "</li>").join("") + "</ul>";
      } else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
        html += "<ol>" + lines.map((l) => "<li>" + renderInline(l.replace(/^\s*\d+[.)]\s+/, "")) + "</li>").join("") + "</ol>";
      } else {
        html += "<p>" + lines.map(renderInline).join("<br>") + "</p>";
      }
    }
  });
  return html;
}

/* ---------------- Affichage des messages ---------------- */
function scrollToBottom() {
  requestAnimationFrame(() => {
    els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  });
}

function messageElement(msg) {
  const wrap = document.createElement("div");
  if (msg.role === "user") {
    wrap.className = "msg msg-user";
    wrap.innerHTML =
      '<span class="msg-avatar" aria-hidden="true">V</span>' +
      '<div class="msg-body"><div class="msg-bubble"></div></div>';
    wrap.querySelector(".msg-bubble").textContent = msg.content;
  } else if (msg.role === "error") {
    wrap.className = "msg msg-error";
    wrap.innerHTML =
      '<span class="msg-avatar" aria-hidden="true">J</span>' +
      '<div class="msg-body"><div class="msg-name">John AI</div>' +
      '<div class="msg-bubble-error"></div></div>';
    wrap.querySelector(".msg-bubble-error").textContent = msg.content;
  } else {
    wrap.className = "msg msg-assistant";
    wrap.innerHTML =
      '<span class="msg-avatar" aria-hidden="true">J</span>' +
      '<div class="msg-body"><div class="msg-name">John AI</div>' +
      '<div class="msg-text"></div>' +
      '<div class="msg-actions"><button type="button" class="copy-msg">' +
      '<svg><use href="#i-copy"/></svg>Copier la réponse</button></div></div>';
    wrap.querySelector(".msg-text").innerHTML = renderMarkdown(msg.content);
    wrap.querySelector(".copy-msg").addEventListener("click", () => copyText(msg.content));
  }
  // Boutons de copie des blocs de code
  wrap.querySelectorAll(".code-copy").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.parentElement.querySelector("code").textContent;
      copyText(code, btn);
    });
  });
  return wrap;
}

function renderMessages() {
  const conv = activeConversation();
  els.messages.innerHTML = "";
  const hasMessages = conv && conv.messages.length > 0;
  els.hero.style.display = hasMessages ? "none" : "block";
  if (hasMessages) {
    for (const msg of conv.messages) els.messages.appendChild(messageElement(msg));
  }
  scrollToBottom();
}

function showTyping() {
  const wrap = document.createElement("div");
  wrap.className = "msg msg-assistant";
  wrap.id = "typingMsg";
  wrap.innerHTML =
    '<span class="msg-avatar" aria-hidden="true">J</span>' +
    '<div class="msg-body"><div class="msg-name">John AI</div>' +
    '<div class="typing" aria-label="John AI écrit"><span></span><span></span><span></span></div></div>';
  els.messages.appendChild(wrap);
  scrollToBottom();
}
function hideTyping() {
  const t = $("typingMsg");
  if (t) t.remove();
}

/* ---------------- Copie et toast ---------------- */
async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const original = btn.innerHTML;
      btn.innerHTML = '<svg><use href="#i-check"/></svg>Copié';
      setTimeout(() => { btn.innerHTML = original; }, 1600);
    } else {
      toast("Copié dans le presse-papiers.");
    }
  } catch (e) {
    toast("Copie impossible sur cet appareil.");
  }
}

let toastTimer = null;
function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 3200);
}

/* ---------------- Appel API via le relais ---------------- */
async function askJohnAI(history) {
  const endpoint = getEndpoint();
  if (!endpoint) {
    throw new Error(
      "John AI n'est pas encore connecté. Ouvrez les Paramètres et collez l'URL de votre relais Google Apps Script pour générer de vraies réponses."
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      // text/plain évite le pré-contrôle CORS qu'Apps Script ne gère pas.
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ messages: history }),
      signal: controller.signal,
    });
  } catch (e) {
    if (e.name === "AbortError") {
      throw new Error("Le modèle met trop de temps à répondre. Réessayez dans un instant.");
    }
    throw new Error(
      "Impossible de joindre le relais. Vérifiez votre connexion Internet et l'URL enregistrée dans les Paramètres."
    );
  } finally {
    clearTimeout(timeout);
  }

  let data;
  try {
    data = await response.json();
  } catch (e) {
    throw new Error(
      "Le relais a renvoyé une réponse illisible. Vérifiez que l'URL se termine par /exec et que le déploiement est bien en accès « Tout le monde »."
    );
  }
  if (data.error) throw new Error(data.error);
  if (!data.reply) throw new Error("Réponse vide du modèle. Réessayez.");
  return data.reply;
}

/* ---------------- Envoi d'un message ---------------- */
async function sendMessage(text) {
  const content = text.trim();
  if (!content || sending) return;

  const conv = ensureConversation(content);
  conv.messages.push({ role: "user", content });
  conv.updatedAt = Date.now();
  saveConversations();
  renderConvList();
  renderMessages();

  sending = true;
  updateSendButton();
  showTyping();

  // Contexte envoyé au modèle : les 12 derniers échanges réels.
  const history = conv.messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content }));

  try {
    const reply = await askJohnAI(history);
    conv.messages.push({ role: "assistant", content: reply });
  } catch (e) {
    conv.messages.push({ role: "error", content: e.message });
  } finally {
    conv.updatedAt = Date.now();
    saveConversations();
    hideTyping();
    sending = false;
    updateSendButton();
    renderMessages();
    els.input.focus();
  }
}

/* ---------------- Compositeur ---------------- */
function autoResize() {
  els.input.style.height = "auto";
  els.input.style.height = Math.min(els.input.scrollHeight, 160) + "px";
}
function updateSendButton() {
  els.sendBtn.disabled = sending || !els.input.value.trim();
}
els.input.addEventListener("input", () => { autoResize(); updateSendButton(); });
els.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    els.composer.requestSubmit();
  }
});
els.composer.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = els.input.value;
  els.input.value = "";
  autoResize();
  updateSendButton();
  sendMessage(text);
});
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => sendMessage(chip.dataset.prompt));
});

/* ---------------- Paramètres ---------------- */
function renderSettings() {
  els.endpointInput.value = getEndpoint();
  updateEndpointState();
}
function updateEndpointState() {
  const endpoint = getEndpoint();
  if (!endpoint) {
    els.endpointState.textContent = "État : non connecté. John AI ne peut pas encore générer de réponses.";
    els.endpointState.className = "setting-state warn";
  } else if (/script\.google\.com\/macros\/s\/.+\/exec/.test(endpoint)) {
    els.endpointState.textContent = "État : URL de relais Apps Script enregistrée. Envoyez un message pour tester.";
    els.endpointState.className = "setting-state ok";
  } else {
    els.endpointState.textContent = "État : URL enregistrée, mais elle ne ressemble pas à une URL Apps Script /exec. Vérifiez-la.";
    els.endpointState.className = "setting-state warn";
  }
}
$("saveEndpointBtn").addEventListener("click", () => {
  const value = els.endpointInput.value.trim();
  if (value && !/^https:\/\//i.test(value)) {
    toast("L'URL doit commencer par https://");
    return;
  }
  if (value) localStorage.setItem(LS.endpoint, value);
  else localStorage.removeItem(LS.endpoint);
  renderConnection();
  updateEndpointState();
  toast(value ? "URL du relais enregistrée." : "URL retirée.");
});
$("clearEndpointBtn").addEventListener("click", () => {
  localStorage.removeItem(LS.endpoint);
  els.endpointInput.value = "";
  renderConnection();
  updateEndpointState();
  toast("URL du relais retirée.");
});

/* ---------------- Partager ---------------- */
function renderShare() {
  const url = window.location.href.split("#")[0];
  $("shareUrl").value = url;
  const text = encodeURIComponent("Découvrez John AI, l'assistant IA francophone créé par Simon NKA : ");
  const encoded = encodeURIComponent(url);
  $("waShare").href = "https://wa.me/?text=" + text + encoded;
  $("fbShare").href = "https://www.facebook.com/sharer/sharer.php?u=" + encoded;
  $("xShare").href = "https://twitter.com/intent/tweet?text=" + text + "&url=" + encoded;
}
$("copyLinkBtn").addEventListener("click", () => copyText($("shareUrl").value));
$("nativeShareBtn").addEventListener("click", async () => {
  const url = $("shareUrl").value;
  if (navigator.share) {
    try {
      await navigator.share({
        title: "John AI",
        text: "Découvrez John AI, l'assistant IA francophone créé par Simon NKA.",
        url,
      });
    } catch (e) { /* partage annulé */ }
  } else {
    copyText(url);
  }
});

/* ---------------- Démarrage ---------------- */
renderConnection();
renderConvList();
renderMessages();
updateSendButton();
autoResize();

if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  });
}
