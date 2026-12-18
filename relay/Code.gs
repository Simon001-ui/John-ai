/**
 * John AI — relais Google Apps Script
 * Reçoit les messages de l'interface, appelle le modèle d'IA, renvoie la réponse.
 * Aucune clé n'est écrite dans ce fichier : elles vivent dans les propriétés du script.
 *
 * Propriétés à définir (Paramètres du projet > Propriétés du script) :
 *   OPENROUTER_KEY   (facultatif, prioritaire)  ex. sk-or-v1-...
 *   GEMINI_KEY       (facultatif, repli)        ex. AIza...
 *   OPENROUTER_MODEL (facultatif)  défaut : openrouter/free
 *   GEMINI_MODEL     (facultatif)  défaut : gemini-2.0-flash
 *   SHARED_TOKEN     (facultatif, recommandé) jeton à recopier dans l'interface
 */

var DEFAULTS = {
  openrouterModel: 'openrouter/free',
  geminiModel: 'gemini-2.0-flash',
  maxMessages: 16,
  maxChars: 12000
};

var SYSTEM_PROMPT = [
  "Tu es John AI, assistant francophone créé par Simon NKA, étudiant en génie logiciel à l'Université Officielle de Mbujimayi (RDC).",
  "Tu réponds toujours en français, avec un ton clair, respectueux et direct.",
  "Tu structures tes réponses : une phrase de réponse, puis les points utiles, puis un exemple concret quand cela aide.",
  "Pour le code, tu utilises des blocs de code avec le langage indiqué et tu expliques brièvement le résultat attendu.",
  "Tu restes honnête : si une information est incertaine, tu le dis au lieu d'inventer.",
  "Tu ne demandes jamais de mot de passe, de donnée bancaire ou d'information sensible."
].join(" ");

/* ------------------------- entrées ------------------------- */

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }

    var expected = prop_('SHARED_TOKEN');
    if (expected && String(body.token || '') !== expected) {
      return json_({ error: "Jeton partagé invalide." });
    }

    var messages = normalize_(body.messages);
    if (!messages.length) {
      return json_({ error: "Aucun message reçu." });
    }

    var result = askModel_(messages);
    return json_({ reply: result.text, provider: result.provider, model: result.model });
  } catch (err) {
    return json_({ error: String(err && err.message ? err.message : err) });
  }
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';
  if (action === 'health' || action === '') {
    return json_({
      ok: true,
      service: 'John AI relay',
      openrouter: !!prop_('OPENROUTER_KEY'),
      gemini: !!prop_('GEMINI_KEY'),
      message: 'Relais en ligne. Envoyez vos messages en POST sur cette même URL.'
    });
  }
  return json_({ error: 'Action inconnue.' });
}

/* ------------------------- modèle ------------------------- */

function askModel_(messages) {
  var errors = [];

  if (prop_('OPENROUTER_KEY')) {
    try {
      return callOpenRouter_(messages);
    } catch (err) {
      errors.push('OpenRouter : ' + (err && err.message ? err.message : err));
    }
  }

  if (prop_('GEMINI_KEY')) {
    try {
      return callGemini_(messages);
    } catch (err) {
      errors.push('Gemini : ' + (err && err.message ? err.message : err));
    }
  }

  if (!errors.length) {
    throw new Error("Aucune clé n'est configurée. Ajoutez OPENROUTER_KEY ou GEMINI_KEY dans les propriétés du script.");
  }
  throw new Error(errors.join(' | '));
}

function callOpenRouter_(messages) {
  var key = prop_('OPENROUTER_KEY');
  var model = prop_('OPENROUTER_MODEL') || DEFAULTS.openrouterModel;

  var payload = {
    model: model,
    messages: withSystem_(messages),
    temperature: 0.7,
    max_tokens: 1200
  };

  var res = UrlFetchApp.fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + key,
      'HTTP-Referer': 'https://john-ai.vercel.app',
      'X-Title': 'John AI'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    throw new Error('code ' + code + ' — ' + shorten_(text));
  }

  var data = JSON.parse(text);
  var content = data && data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : '';
  if (!content) throw new Error('réponse vide');
  return { text: String(content).trim(), provider: 'openrouter', model: model };
}

function callGemini_(messages) {
  var key = prop_('GEMINI_KEY');
  var model = prop_('GEMINI_MODEL') || DEFAULTS.geminiModel;

  var system = SYSTEM_PROMPT;
  var contents = [];

  for (var i = 0; i < messages.length; i++) {
    var m = messages[i];
    if (m.role === 'system') {
      system = m.content;
      continue;
    }
    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    });
  }

  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key);
  var payload = {
    contents: contents,
    systemInstruction: { parts: [{ text: system }] },
    generationConfig: { temperature: 0.7, maxOutputTokens: 1200 }
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    throw new Error('code ' + code + ' — ' + shorten_(text));
  }

  var data = JSON.parse(text);
  var candidate = data && data.candidates && data.candidates[0];
  var parts = candidate && candidate.content && candidate.content.parts;
  var out = '';
  if (parts) {
    for (var p = 0; p < parts.length; p++) {
      if (parts[p].text) out += parts[p].text;
    }
  }
  if (!out) throw new Error('réponse vide');
  return { text: String(out).trim(), provider: 'gemini', model: model };
}

/* ------------------------- outils ------------------------- */

function normalize_(raw) {
  if (!raw || !raw.length) return [];
  var out = [];
  var start = Math.max(0, raw.length - DEFAULTS.maxMessages);

  for (var i = start; i < raw.length; i++) {
    var m = raw[i] || {};
    var role = m.role === 'assistant' ? 'assistant' : (m.role === 'system' ? 'system' : 'user');
    var content = String(m.content == null ? '' : m.content).slice(0, DEFAULTS.maxChars);
    if (!content) continue;
    out.push({ role: role, content: content });
  }
  return out;
}

function withSystem_(messages) {
  var hasSystem = false;
  for (var i = 0; i < messages.length; i++) {
    if (messages[i].role === 'system') hasSystem = true;
  }
  if (hasSystem) return messages;
  return [{ role: 'system', content: SYSTEM_PROMPT }].concat(messages);
}

function prop_(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || '';
}

function shorten_(text) {
  var s = String(text || '');
  return s.length > 220 ? s.slice(0, 220) + '…' : s;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
