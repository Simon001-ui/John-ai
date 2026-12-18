/* =========================================================
   John AI — logique de l'interface
   Aucune clé API ici : tout passe par le relais Apps Script.
   ========================================================= */
(function () {
  "use strict";

  var KEYS = {
    convs: "johnai.conversations.v2",
    active: "johnai.active.v2",
    relay: "johnai.relay.v2",
    theme: "johnai.theme.v2"
  };

  // Relais John AI déployé (Google Apps Script). Sert de valeur par défaut :
  // chaque visiteur peut la remplacer dans Paramètres.
  var DEFAULT_RELAY = "https://script.google.com/macros/s/AKfycbxtulrVW8rbXntsNO42eArF0yvwuhQyK_3i7iGSO0D2tS1XknfOsTtqb7spoCzcGO2-Qg/exec";

  var VIEW_META = {
    chat: { title: "Discussion", subtitle: "Posez votre question à John AI" },
    history: { title: "Historique", subtitle: "Vos discussions enregistrées" },
    about: { title: "À propos", subtitle: "John AI, par Simon NKA" },
    privacy: { title: "Confidentialité", subtitle: "Vos données, clairement" },
    contact: { title: "Contact", subtitle: "Écrire au créateur" },
    share: { title: "Partager", subtitle: "Faire découvrir John AI" },
    settings: { title: "Paramètres", subtitle: "Connexion et apparence" }
  };

  var state = {
    conversations: [],
    activeId: null,
    relayUrl: "",
    theme: "light",
    view: "chat",
    busy: false
  };

  var el = {};

  /* ---------------- utilitaires ---------------- */

  function $(id) { return document.getElementById(id); }
  function uid() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove("show"); }, 2600);
  }

  function formatDate(ts) {
    var d = new Date(ts);
    var today = new Date();
    var same = d.toDateString() === today.toDateString();
    var time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    if (same) return "Aujourd'hui, " + time;
    var yesterday = new Date(today.getTime() - 86400000);
    if (d.toDateString() === yesterday.toDateString()) return "Hier, " + time;
    return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) + ", " + time;
  }

  /* ---------------- stockage ---------------- */

  function safeParse(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }

  function load() {
    state.conversations = safeParse(localStorage.getItem(KEYS.convs), []);
    if (!Array.isArray(state.conversations)) state.conversations = [];
    state.activeId = localStorage.getItem(KEYS.active) || null;
    var savedRelay = localStorage.getItem(KEYS.relay);
    state.relayUrl = savedRelay === null ? DEFAULT_RELAY : savedRelay;
    state.theme = localStorage.getItem(KEYS.theme) || "light";
  }

  function saveConvs() {
    try {
      localStorage.setItem(KEYS.convs, JSON.stringify(state.conversations.slice(0, 60)));
      localStorage.setItem(KEYS.active, state.activeId || "");
    } catch (e) {
      toast("Stockage local plein : effacez d'anciennes discussions.");
    }
  }

  /* ---------------- thème ---------------- */

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(KEYS.theme, theme);
    var icon = $("themeIcon");
    if (icon) icon.querySelector("use").setAttribute("href", theme === "dark" ? "#i-sun" : "#i-moon");
    var meta = $("metaThemeColor");
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0e2c44" : "#0b6fd6");
    var light = $("themeLight"), dark = $("themeDark");
    if (light) light.classList.toggle("is-active", theme === "light");
    if (dark) dark.classList.toggle("is-active", theme === "dark");
  }

  /* ---------------- conversations ---------------- */

  function activeConv() {
    for (var i = 0; i < state.conversations.length; i++) {
      if (state.conversations[i].id === state.activeId) return state.conversations[i];
    }
    return null;
  }

  function ensureConv() {
    var conv = activeConv();
    if (conv) return conv;
    conv = { id: uid(), title: "Nouvelle discussion", created: Date.now(), updated: Date.now(), messages: [] };
    state.conversations.unshift(conv);
    state.activeId = conv.id;
    saveConvs();
    renderSidebar();
    return conv;
  }

  function newConversation() {
    var empty = activeConv();
    if (empty && empty.messages.length === 0) {
      setView("chat");
      closeSidebar();
      el.input.focus();
      return;
    }
    var conv = { id: uid(), title: "Nouvelle discussion", created: Date.now(), updated: Date.now(), messages: [] };
    state.conversations.unshift(conv);
    state.activeId = conv.id;
    saveConvs();
    renderSidebar();
    renderMessages();
    setView("chat");
    closeSidebar();
    el.input.focus();
  }

  function deleteConversation(id) {
    state.conversations = state.conversations.filter(function (c) { return c.id !== id; });
    if (state.activeId === id) state.activeId = state.conversations[0] ? state.conversations[0].id : null;
    saveConvs();
    renderSidebar();
    renderMessages();
    renderHistory();
  }

  function renameConversation(id) {
    var conv = null;
    for (var i = 0; i < state.conversations.length; i++) if (state.conversations[i].id === id) conv = state.conversations[i];
    if (!conv) return;
    var name = window.prompt("Nouveau nom de la discussion :", conv.title);
    if (name === null) return;
    name = name.trim();
    if (!name) return;
    conv.title = name.slice(0, 60);
    saveConvs();
    renderSidebar();
    renderHistory();
  }

  function titleFrom(text) {
    var t = text.replace(/\s+/g, " ").trim();
    if (t.length > 46) t = t.slice(0, 46).replace(/\s+\S*$/, "") + "…";
    return t || "Nouvelle discussion";
  }

  /* ---------------- rendu latéral ---------------- */

  function renderSidebar() {
    el.convList.innerHTML = "";
    if (!state.conversations.length) {
      var p = document.createElement("p");
      p.className = "empty-hint";
      p.textContent = "Aucune discussion pour le moment. Touchez « Nouvelle discussion » pour commencer.";
      el.convList.appendChild(p);
      return;
    }
    state.conversations.forEach(function (conv) {
      var row = document.createElement("div");
      row.className = "conv-item" + (conv.id === state.activeId ? " is-active" : "");
      row.setAttribute("role", "button");
      row.tabIndex = 0;

      var icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("class", "icon");
      var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#i-chat");
      icon.appendChild(use);

      var title = document.createElement("span");
      title.className = "conv-title";
      title.textContent = conv.title;

      var actions = document.createElement("span");
      actions.className = "conv-actions";

      var renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.setAttribute("aria-label", "Renommer");
      renameBtn.innerHTML = '<svg class="icon"><use href="#i-edit"></use></svg>';
      renameBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        renameConversation(conv.id);
      });

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.setAttribute("aria-label", "Supprimer");
      delBtn.innerHTML = '<svg class="icon"><use href="#i-trash"></use></svg>';
      delBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        deleteConversation(conv.id);
      });

      actions.appendChild(renameBtn);
      actions.appendChild(delBtn);

      row.appendChild(icon);
      row.appendChild(title);
      row.appendChild(actions);

      function open() {
        state.activeId = conv.id;
        saveConvs();
        renderSidebar();
        renderMessages();
        setView("chat");
        closeSidebar();
      }
      row.addEventListener("click", open);
      row.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); }
      });

      el.convList.appendChild(row);
    });
  }

  function renderHistory() {
    el.historyList.innerHTML = "";
    if (!state.conversations.length) {
      var p = document.createElement("p");
      p.className = "hist-empty";
      p.textContent = "Aucune discussion enregistrée pour l'instant.";
      el.historyList.appendChild(p);
      return;
    }
    state.conversations.forEach(function (conv) {
      var item = document.createElement("div");
      item.className = "hist-item";
      item.setAttribute("role", "button");
      item.tabIndex = 0;

      var icon = document.createElement("svg");
      icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("class", "icon");
      var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#i-chat");
      icon.appendChild(use);

      var main = document.createElement("div");
      main.className = "hist-main";
      var strong = document.createElement("strong");
      strong.textContent = conv.title;
      var span = document.createElement("span");
      span.textContent = conv.messages.length + " message" + (conv.messages.length > 1 ? "s" : "") + " · " + formatDate(conv.updated || conv.created);
      main.appendChild(strong);
      main.appendChild(span);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "hist-del";
      del.setAttribute("aria-label", "Supprimer cette discussion");
      del.innerHTML = '<svg class="icon"><use href="#i-trash"></use></svg>';
      del.addEventListener("click", function (ev) {
        ev.stopPropagation();
        deleteConversation(conv.id);
      });

      item.appendChild(icon);
      item.appendChild(main);
      item.appendChild(del);

      function open() {
        state.activeId = conv.id;
        saveConvs();
        renderSidebar();
        renderMessages();
        setView("chat");
      }
      item.addEventListener("click", open);
      item.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); open(); }
      });

      el.historyList.appendChild(item);
    });
  }

  /* ---------------- markdown ---------------- */

  function inlineFormat(text) {
    var out = escapeHtml(text);
    var codes = [];
    out = out.replace(/`([^`\n]+)`/g, function (m, code) {
      codes.push(code);
      return "\u0000CODE" + (codes.length - 1) + "\u0000";
    });
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    out = out.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/\u0000CODE(\d+)\u0000/g, function (m, i) {
      return "<code>" + codes[Number(i)] + "</code>";
    });
    return out;
  }

  function renderMarkdown(src) {
    var text = String(src || "").replace(/\r\n/g, "\n");
    var blocks = [];
    var holder = "\u0001BLOCK";

    text = text.replace(/```([A-Za-z0-9_+-]*)\n?([\s\S]*?)```/g, function (m, lang, code) {
      blocks.push({ lang: lang || "code", code: code.replace(/\n$/, "") });
      return holder + (blocks.length - 1) + "\u0001";
    });

    var lines = text.split("\n");
    var html = [];
    var list = null;
    var para = [];

    function flushPara() {
      if (para.length) {
        html.push("<p>" + inlineFormat(para.join(" ")) + "</p>");
        para = [];
      }
    }
    function closeList() {
      if (list) { html.push("</" + list + ">"); list = null; }
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var t = line.trim();

      if (!t) { flushPara(); closeList(); continue; }

      var blockRef = t.match(/^\u0001BLOCK(\d+)\u0001$/);
      if (blockRef) {
        flushPara(); closeList();
        var b = blocks[Number(blockRef[1])];
        html.push(
          '<div class="code-block"><div class="code-head"><span>' + escapeHtml(b.lang) +
          '</span><button type="button" class="copy-code"><svg class="icon"><use href="#i-copy"></use></svg>Copier</button></div>' +
          "<pre><code>" + escapeHtml(b.code) + "</code></pre></div>"
        );
        continue;
      }

      var h = t.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); closeList();
        var level = Math.min(h[1].length + 2, 4);
        html.push("<h" + level + ">" + inlineFormat(h[2]) + "</h" + level + ">");
        continue;
      }

      var ul = t.match(/^[-*•]\s+(.*)$/);
      if (ul) {
        flushPara();
        if (list !== "ul") { closeList(); html.push("<ul>"); list = "ul"; }
        html.push("<li>" + inlineFormat(ul[1]) + "</li>");
        continue;
      }

      var ol = t.match(/^\d+[.)]\s+(.*)$/);
      if (ol) {
        flushPara();
        if (list !== "ol") { closeList(); html.push("<ol>"); list = "ol"; }
        html.push("<li>" + inlineFormat(ol[1]) + "</li>");
        continue;
      }

      closeList();
      para.push(t);
    }
    flushPara();
    closeList();
    return html.join("");
  }

  /* ---------------- messages ---------------- */

  function renderMessages() {
    var conv = activeConv();
    el.messages.innerHTML = "";
    var has = conv && conv.messages.length > 0;
    el.welcome.style.display = has ? "none" : "flex";

    if (!has) return;

    conv.messages.forEach(function (m) {
      appendMessageNode(m.role, m.content, false);
    });
    scrollBottom();
  }

  function appendMessageNode(role, content, animate) {
    var wrap = document.createElement("div");
    wrap.className = "msg " + (role === "user" ? "user" : "bot");

    var avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = role === "user" ? "M" : "J";

    var col = document.createElement("div");
    col.style.maxWidth = "100%";

    var bubble = document.createElement("div");
    bubble.className = "bubble";
    if (role === "user") {
      bubble.textContent = content;
    } else {
      bubble.innerHTML = renderMarkdown(content);
    }
    col.appendChild(bubble);

    var tools = document.createElement("div");
    tools.className = "msg-tools";
    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.innerHTML = '<svg class="icon"><use href="#i-copy"></use></svg>Copier';
    copyBtn.addEventListener("click", function () {
      copyText(content, "Message copié.");
    });
    tools.appendChild(copyBtn);
    col.appendChild(tools);

    wrap.appendChild(avatar);
    wrap.appendChild(col);
    el.messages.appendChild(wrap);

    bubble.querySelectorAll(".copy-code").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pre = btn.closest(".code-block").querySelector("pre");
        copyText(pre ? pre.textContent : "", "Code copié.");
      });
    });

    if (animate) scrollBottom();
    return wrap;
  }

  function scrollBottom() {
    var v = el.views;
    window.requestAnimationFrame(function () { v.scrollTop = v.scrollHeight; });
  }

  function copyText(text, okMsg) {
    function done() { toast(okMsg); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("Copie impossible sur ce navigateur."); }
      document.body.removeChild(ta);
    }
  }

  function showTyping() {
    var wrap = document.createElement("div");
    wrap.className = "msg bot";
    wrap.id = "typingRow";
    wrap.innerHTML = '<div class="avatar">J</div><div class="bubble" style="padding:10px 14px"><div class="typing"><span></span><span></span><span></span></div></div>';
    el.messages.appendChild(wrap);
    scrollBottom();
  }

  function hideTyping() {
    var t = $("typingRow");
    if (t) t.remove();
  }

  /* ---------------- relais ---------------- */

  function relayConfigured() {
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/.test(state.relayUrl) ||
           /^https:\/\/.+/.test(state.relayUrl);
  }

  function updateRelayUi() {
    var ok = relayConfigured();
    el.relayWarning.hidden = ok;
    el.statusDot.className = "dot " + (ok ? "ok" : "off");
    el.statusText.textContent = ok ? "Relais configuré" : "Relais non configuré";
    el.relayInput.value = state.relayUrl;
    el.relayState.className = "relay-state " + (ok ? "ok" : "bad");
    el.relayState.textContent = ok
      ? "URL enregistrée dans ce navigateur : " + state.relayUrl
      : "Aucune URL enregistrée. John AI ne peut pas répondre sans relais.";
  }

  function callRelay(messages) {
    return new Promise(function (resolve, reject) {
      if (!relayConfigured()) {
        reject(new Error("Le relais n'est pas configuré. Ouvrez les paramètres et collez l'URL du relais."));
        return;
      }

      var controller = ("AbortController" in window) ? new AbortController() : null;
      var timer = setTimeout(function () { if (controller) controller.abort(); }, 45000);

      fetch(state.relayUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ messages: messages }),
        redirect: "follow",
        signal: controller ? controller.signal : undefined
      }).then(function (res) {
        if (!res.ok) throw new Error("Le relais a répondu avec le code " + res.status + ".");
        return res.text();
      }).then(function (raw) {
        clearTimeout(timer);
        var data = null;
        try { data = JSON.parse(raw); } catch (e) {
          throw new Error("Réponse illisible du relais. Vérifiez que le déploiement renvoie bien du JSON.");
        }
        if (data && data.error) throw new Error(String(data.error));
        var answer = data && (data.reply || data.answer ||
          (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content));
        if (!answer) throw new Error("Le relais n'a renvoyé aucun texte exploitable.");
        resolve(String(answer).trim());
      }).catch(function (err) {
        clearTimeout(timer);
        if (err && err.name === "AbortError") {
          reject(new Error("Le relais n'a pas répondu à temps. Réessayez."));
          return;
        }
        var msg = err && err.message ? err.message : "Erreur réseau inconnue.";
        if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
          msg = "Impossible de joindre le relais (réseau ou autorisation de déploiement). Vérifiez que le déploiement est accessible à « Tout le monde ».";
        }
        reject(new Error(msg));
      });
    });
  }

  /* ---------------- envoi ---------------- */

  function send(text) {
    var content = String(text || "").trim();
    if (!content || state.busy) return;

    var conv = ensureConv();
    conv.messages.push({ role: "user", content: content, ts: Date.now() });
    if (conv.messages.length === 1) conv.title = titleFrom(content);
    conv.updated = Date.now();
    saveConvs();

    el.input.value = "";
    autosize();
    updateSendState();
    renderMessages();
    renderSidebar();

    state.busy = true;
    showTyping();

    var history = conv.messages.slice(-12).map(function (m) {
      return { role: m.role === "user" ? "user" : "assistant", content: m.content };
    });

    var system = {
      role: "system",
      content: "Tu es John AI, assistant francophone créé par Simon NKA. Réponds en français, de façon claire et structurée, avec des exemples concrets et du code quand c'est utile. Reste concis et honnête : si tu ne sais pas, dis-le."
    };

    callRelay([system].concat(history)).then(function (answer) {
      hideTyping();
      conv.messages.push({ role: "assistant", content: answer, ts: Date.now() });
      conv.updated = Date.now();
      saveConvs();
      appendMessageNode("assistant", answer, true);
      scrollBottom();
    }).catch(function (err) {
      hideTyping();
      var msg = "**Réponse indisponible.**\n\n" + (err && err.message ? err.message : "Erreur inconnue.") +
        "\n\nVérifiez l'URL du relais dans les paramètres, puis réessayez.";
      conv.messages.push({ role: "assistant", content: msg, ts: Date.now(), error: true });
      conv.updated = Date.now();
      saveConvs();
      appendMessageNode("assistant", msg, true);
      scrollBottom();
    }).then(function () {
      state.busy = false;
      updateSendState();
    });
  }

  /* ---------------- saisie ---------------- */

  function autosize() {
    el.input.style.height = "auto";
    el.input.style.height = Math.min(el.input.scrollHeight, 150) + "px";
  }

  function updateSendState() {
    var has = el.input.value.trim().length > 0;
    el.sendBtn.disabled = !has || state.busy;
  }

  /* ---------------- navigation ---------------- */

  function setView(name) {
    if (!VIEW_META[name]) name = "chat";
    state.view = name;
    ["chat", "history", "about", "privacy", "contact", "share", "settings"].forEach(function (v) {
      var node = $("view-" + v);
      if (node) node.classList.toggle("is-active", v === name);
    });
    document.querySelectorAll(".nav-item").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-view") === name);
    });
    var meta = VIEW_META[name];
    el.topTitle.textContent = meta.title;
    el.topSubtitle.textContent = meta.subtitle;
    if (name === "history") renderHistory();
    if (name === "share") refreshShare();
    if (name === "settings") updateRelayUi();
    if (name === "chat") scrollBottom();
    el.views.scrollTop = 0;
  }

  function openSidebar() {
    el.sidebar.classList.add("open");
    el.scrim.hidden = false;
  }
  function closeSidebar() {
    el.sidebar.classList.remove("open");
    el.scrim.hidden = true;
  }

  function refreshShare() {
    var url = location.href.split("#")[0];
    el.shareUrl.value = url;
    var text = "Découvrez John AI, l'assistant francophone créé par Simon NKA.";
    el.shareWhatsapp.href = "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
    el.shareFacebook.href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
    el.shareX.href = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(url);
  }

  /* ---------------- initialisation ---------------- */

  function cacheEls() {
    el.sidebar = $("sidebar");
    el.scrim = $("scrim");
    el.convList = $("convList");
    el.messages = $("messages");
    el.welcome = $("welcome");
    el.views = $("views");
    el.input = $("input");
    el.sendBtn = $("sendBtn");
    el.composer = $("composer");
    el.toast = $("toast");
    el.topTitle = $("topTitle");
    el.topSubtitle = $("topSubtitle");
    el.historyList = $("historyList");
    el.shareUrl = $("shareUrl");
    el.shareWhatsapp = $("shareWhatsapp");
    el.shareFacebook = $("shareFacebook");
    el.shareX = $("shareX");
    el.relayInput = $("relayInput");
    el.relayState = $("relayState");
    el.relayWarning = $("relayWarning");
    el.statusDot = $("statusDot");
    el.statusText = $("statusText");
  }

  function bind() {
    $("menuBtn").addEventListener("click", openSidebar);
    $("closeSidebarBtn").addEventListener("click", closeSidebar);
    el.scrim.addEventListener("click", closeSidebar);

    $("newChatBtn").addEventListener("click", newConversation);
    $("topNewChat").addEventListener("click", newConversation);

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setView(btn.getAttribute("data-view"));
        closeSidebar();
      });
    });

    $("themeToggle").addEventListener("click", function () {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });
    $("themeLight").addEventListener("click", function () { applyTheme("light"); });
    $("themeDark").addEventListener("click", function () { applyTheme("dark"); });

    el.composer.addEventListener("submit", function (ev) {
      ev.preventDefault();
      send(el.input.value);
    });

    el.input.addEventListener("input", function () {
      autosize();
      updateSendState();
    });

    el.input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        send(el.input.value);
      }
    });

    document.querySelectorAll("#suggestions .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        send(chip.getAttribute("data-prompt") || chip.textContent);
      });
    });

    $("configureBtn").addEventListener("click", function () { setView("settings"); });

    $("saveRelayBtn").addEventListener("click", function () {
      var url = el.relayInput.value.trim();
      if (url && !/^https:\/\//.test(url)) {
        toast("L'URL doit commencer par https://");
        return;
      }
      state.relayUrl = url;
      localStorage.setItem(KEYS.relay, url);
      updateRelayUi();
      toast(url ? "Relais enregistré." : "URL retirée.");
    });

    $("removeRelayBtn").addEventListener("click", function () {
      state.relayUrl = "";
      localStorage.removeItem(KEYS.relay);
      updateRelayUi();
      toast("URL du relais retirée.");
    });

    $("copyLinkBtn").addEventListener("click", function () {
      copyText(el.shareUrl.value, "Lien copié.");
    });

    $("nativeShareBtn").addEventListener("click", function () {
      var url = el.shareUrl.value;
      if (navigator.share) {
        navigator.share({ title: "John AI", text: "L'assistant francophone de Simon NKA.", url: url })
          .catch(function () {});
      } else {
        copyText(url, "Partage non disponible : lien copié.");
      }
    });

    $("clearAllBtn").addEventListener("click", function () {
      if (!state.conversations.length) { toast("Aucune discussion à effacer."); return; }
      if (!window.confirm("Effacer toutes les discussions enregistrées dans ce navigateur ?")) return;
      state.conversations = [];
      state.activeId = null;
      saveConvs();
      renderSidebar();
      renderMessages();
      renderHistory();
      toast("Historique effacé.");
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") closeSidebar();
    });
  }

  function init() {
    cacheEls();
    load();
    applyTheme(state.theme);
    bind();
    renderSidebar();
    renderMessages();
    renderHistory();
    updateRelayUi();
    updateSendState();
    setView("chat");
    el.input.focus();

    if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("service-worker.js").catch(function () {});
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
