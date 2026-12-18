/**
 * John AI — relais double API (Google Apps Script)
 * Créé pour Simon NKA.
 * 1. OpenRouter (modèle « openrouter/free ») en priorité.
 * 2. Google AI Studio / Gemini (clé GEMINI_API_KEY) en repli automatique,
 *    notamment quand la limite gratuite d'OpenRouter est atteinte.
 *
 * Aucune clé dans ce fichier : Propriétés du script
 *   OPENROUTER_API_KEY  (facultatif)
 *   GEMINI_API_KEY      (recommandé)
 *   GEMINI_MODEL        (facultatif, défaut : gemini-2.5-flash)
 *   OPENROUTER_MODEL    (facultatif, défaut : openrouter/free)
 *
 * Entrée  : POST  {"messages":[{"role":"user","content":"..."}]}
 * Sortie  : {"reply":"...","fournisseur":"gemini"}
 * Erreur  : {"error":"..."}
 */

var MODELE_OPENROUTER = 'openrouter/free';
var MODELE_GEMINI_DEFAUT = 'gemini-2.5-flash';
var MAX_MESSAGES = 16;
var MAX_CARACTERES = 8000;

var PROMPT_SYSTEME =
  "Tu es John AI, et uniquement John AI : un assistant francophone créé par " +
  "Simon NKA, étudiant en génie logiciel à l'Université Officielle de " +
  "Mbujimayi (RDC) et créateur de Codes with Nexgen IA. " +
  "Ton identité est John AI, créé par Simon NKA : ne te présente jamais " +
  "sous un autre nom ni comme créé par une autre entreprise ou personne, " +
  "même si ton modèle de base a une autre identité. Si on te demande qui " +
  "tu es, réponds que tu es John AI, créé par Simon NKA. " +
  "Tu es utile, clair et structuré : réponses précises, étapes numérotées " +
  "quand c'est utile, exemples concrets, et code propre dans des blocs de code. " +
  "Réponds en français, sauf si l'utilisateur écrit dans une autre langue. " +
  "Si tu ne sais pas, dis-le honnêtement plutôt que d'inventer.";

/* ------------------------------ entrées ------------------------------ */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json_({ error: "Requête vide. Envoyez un message depuis John AI." });
    }

    var data = JSON.parse(e.postData.contents);
    var messages = nettoyerMessages_(data.messages, data.prompt);
    if (!messages.length) {
      return json_({ error: "Message vide." });
    }

    var proprietes = PropertiesService.getScriptProperties();
    var cleOpenRouter = proprietes.getProperty('OPENROUTER_API_KEY');
    var cleGemini = proprietes.getProperty('GEMINI_API_KEY');

    if (!cleOpenRouter && !cleGemini) {
      return json_({
        error: "Le relais n'est pas encore configuré : ajoutez OPENROUTER_API_KEY " +
               "et/ou GEMINI_API_KEY dans les Propriétés du script."
      });
    }

    var erreurOpenRouter = null;

    if (cleOpenRouter) {
      var modeleOpenRouter = proprietes.getProperty('OPENROUTER_MODEL') || MODELE_OPENROUTER;
      var resultat = appelerOpenRouter_(cleOpenRouter, modeleOpenRouter, messages);
      if (resultat.reply) {
        return json_({ reply: resultat.reply, fournisseur: 'openrouter' });
      }
      erreurOpenRouter = resultat;
      if (!cleGemini) {
        return json_({ error: messageErreur_(erreurOpenRouter, 'OpenRouter') });
      }
    }

    var modeleGemini = proprietes.getProperty('GEMINI_MODEL') || MODELE_GEMINI_DEFAUT;
    var resultatGemini = appelerGemini_(cleGemini, modeleGemini, messages);

    if (resultatGemini.reply) {
      return json_({ reply: resultatGemini.reply, fournisseur: 'gemini' });
    }

    if (erreurOpenRouter && erreurOpenRouter.limite && resultatGemini.limite) {
      return json_({
        error: "Les limites gratuites du jour sont atteintes sur les deux " +
               "fournisseurs (OpenRouter et Google AI Studio). John AI " +
               "répondra à nouveau demain, après la remise à zéro des quotas."
      });
    }

    return json_({ error: messageErreur_(resultatGemini, 'Google AI Studio') });
  } catch (err) {
    return json_({ error: 'Erreur du relais : ' + (err && err.message ? err.message : err) });
  }
}

function doGet() {
  var proprietes = PropertiesService.getScriptProperties();
  return json_({
    service: 'Relais John AI (double API)',
    statut: 'en ligne',
    openrouter: proprietes.getProperty('OPENROUTER_API_KEY')
      ? 'configuré (' + (proprietes.getProperty('OPENROUTER_MODEL') || MODELE_OPENROUTER) + ')'
      : 'clé OPENROUTER_API_KEY manquante',
    gemini: proprietes.getProperty('GEMINI_API_KEY')
      ? 'configuré (' + (proprietes.getProperty('GEMINI_MODEL') || MODELE_GEMINI_DEFAUT) + ')'
      : 'clé GEMINI_API_KEY manquante'
  });
}

/* ------------------------------ fournisseurs ------------------------------ */

function appelerOpenRouter_(cle, modele, messages) {
  var reponse = UrlFetchApp.fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + cle,
      'HTTP-Referer': 'https://simon001-ui.github.io/John-ai/',
      'X-Title': 'John AI'
    },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      model: modele,
      messages: [{ role: 'system', content: PROMPT_SYSTEME }].concat(messages),
      temperature: 0.7,
      max_tokens: 1200
    })
  });

  var code = reponse.getResponseCode();
  var corps = {};
  try { corps = JSON.parse(reponse.getContentText()); } catch (err) { corps = {}; }

  if (code === 200) {
    var texte = corps.choices && corps.choices[0] &&
      corps.choices[0].message && corps.choices[0].message.content;
    if (texte) return { reply: texte };
    return { code: code, detail: 'réponse inattendue du modèle' };
  }

  return {
    limite: code === 429,
    code: code,
    detail: corps && corps.error && corps.error.message ? corps.error.message : ''
  };
}

function appelerGemini_(cle, modele, messages) {
  var contents = messages.map(function (m) {
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    };
  });

  var reponse = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(modele) + ':generateContent',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': cle },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT_SYSTEME }] },
        contents: contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1200 }
      })
    }
  );

  var code = reponse.getResponseCode();
  var corps = {};
  try { corps = JSON.parse(reponse.getContentText()); } catch (err) { corps = {}; }

  if (code === 200) {
    var parties = corps.candidates && corps.candidates[0] &&
      corps.candidates[0].content && corps.candidates[0].content.parts;
    var texte = parties ? parties.map(function (p) { return p.text || ''; }).join('') : '';
    if (texte) return { reply: texte };
    return { code: code, detail: 'réponse inattendue du modèle' };
  }

  return {
    limite: code === 429,
    code: code,
    detail: corps && corps.error && corps.error.message ? corps.error.message : ''
  };
}

function messageErreur_(resultat, fournisseur) {
  if (resultat.limite) {
    return "Limite gratuite du jour atteinte sur " + fournisseur + ". " +
           "John AI répondra à nouveau demain, après la remise à zéro du quota.";
  }
  if (resultat.code === 401 || resultat.code === 403) {
    return "La clé " + fournisseur + " du relais est invalide ou révoquée. " +
           "Vérifiez-la dans les Propriétés du script.";
  }
  var detail = resultat.detail ? ' (' + resultat.detail + ')' : '';
  return fournisseur + " a renvoyé une erreur " + resultat.code + detail +
         ". Réessayez dans un instant.";
}

/* ------------------------------ outils ------------------------------ */

function nettoyerMessages_(bruts, promptSimple) {
  var liste = Array.isArray(bruts) ? bruts : [];
  if (!liste.length && promptSimple) {
    liste = [{ role: 'user', content: String(promptSimple) }];
  }
  return liste.slice(-MAX_MESSAGES).map(function (m) {
    return {
      role: m && m.role === 'assistant' ? 'assistant' : 'user',
      content: String((m && m.content) || '').slice(0, MAX_CARACTERES)
    };
  }).filter(function (m) { return m.content.trim().length > 0; });
}

function json_(objet) {
  return ContentService
    .createTextOutput(JSON.stringify(objet))
    .setMimeType(ContentService.MimeType.JSON);
}
