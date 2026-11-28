/**
 * Job Genie - "Your application went in", in every way a site says it
 *
 * One list, used wherever Job Genie decides an application was submitted:
 * the follow-up waits for it (followup-runner.js), Apply for me finishes on
 * it (apply-engine.js), and a thank-you page is not tailored (content.js).
 *
 * [Company], [Job Title] and a name can sit anywhere in a phrase, so each
 * phrase allows a short stretch of words where they go. English first,
 * then the German, French, Dutch, Spanish, Italian and Portuguese a
 * European site shows.
 *
 * Text only counts when it was not on the page before you applied: a job
 * advert often ends "Thank you for your interest in [Company]". That rule
 * lives with the callers, which compare before and after.
 *
 * globalThis.ApplicationConfirmed / module.exports
 */
(function (root) {
  'use strict';
  // Up to six words for a company, a job title or a first name.
  const W = "(?:[\\w&'’.,()/+-]+\\s+){0,6}?";
  const PHRASES = [
    // "Thank you" variants
    'thank(?:s| you)(?:\\s*,?\\s*' + W + ')?\\s*(?:!|,|\\.)?\\s*for (?:applying|your application|submitting(?: your application)?|your submission|your recent application|applying with us)',
    'thank(?:s| you)\\s*!?\\s*your application',
    'thank(?:s| you)\\s*!?\\s*we(?:\'ve|’ve| have)? received',
    // "Received" and confirmation variants
    'application (?:has been |was |is )?(?:successfully )?(?:received|submitted|sent|complete(?:d)?)\\b',
    'application (?:successfully )?(?:received|submitted)',
    '(?:your|the) application (?:has been|was|is) (?:successfully )?(?:received|submitted|sent|complete|in)\\b',
    'your application ' + W + '(?:has been|was) (?:successfully )?(?:received|submitted|sent)',
    'we(?:\'ve|’ve| have)? (?:successfully )?(?:received|got) your (?:application|submission|cv|resume|résumé)',
    'we received your application',
    '(?:job )?application (?:confirmation|acknowledg(?:e)?ment)',
    '(?:confirmation|acknowledg(?:e)?ment|receipt) of your application',
    'your application is (?:in|on its way|complete)\\b',
    'got it\\s*!?\\s*your application',
    'success\\s*!?\\s*your application',
    'submission (?:received|successful|complete)',
    'successfully (?:submitted|applied|sent)',
    'you(?:\'ve|’ve| have)? (?:successfully )?applied (?:for|to)\\b',
    'you(?:\'ve|’ve| have) (?:successfully )?applied\\b',
    // German
    '(?:vielen )?dank (?:für|fuer) (?:ihre|deine) bewerbung',
    '(?:ihre|deine) bewerbung (?:ist|wurde) (?:erfolgreich )?(?:eingegangen|übermittelt|uebermittelt|versendet|abgeschickt|gesendet)',
    'bewerbung (?:erfolgreich )?(?:eingegangen|übermittelt|versendet|erhalten)',
    'wir haben (?:ihre|deine) bewerbung (?:erhalten|bekommen)',
    'eingangsbestätigung',
    // French
    'merci (?:pour|de) (?:votre|ta) candidature',
    '(?:votre|ta) candidature (?:a (?:bien )?été|a bien ete) (?:envoyée|envoyee|reçue|recue|transmise|enregistrée|enregistree)',
    'nous avons (?:bien )?reçu (?:votre|ta) candidature',
    'candidature (?:envoyée|reçue|transmise|enregistrée)',
    // Dutch
    'bedankt voor (?:je|uw|jouw) sollicitatie',
    '(?:je|uw|jouw) sollicitatie is (?:succesvol )?(?:ontvangen|verzonden|verstuurd|ingediend)',
    'we hebben (?:je|uw|jouw) sollicitatie ontvangen',
    // Spanish
    'gracias por (?:tu|su) (?:solicitud|candidatura|postulación|postulacion)',
    'gracias por (?:postularte|postular|aplicar)',
    '(?:tu|su) (?:solicitud|candidatura|postulación) (?:ha sido|fue) (?:enviada|recibida)',
    'hemos recibido (?:tu|su) (?:solicitud|candidatura|postulación)',
    // Italian
    'grazie per (?:la tua|la sua|aver inviato la) candidatura',
    '(?:la tua|la sua) candidatura è stata (?:inviata|ricevuta)',
    'abbiamo ricevuto la (?:tua|sua) candidatura',
    // Portuguese
    'obrigad[oa] por (?:se candidatar|sua candidatura|a sua candidatura)',
    '(?:sua|a sua) candidatura foi (?:enviada|recebida)',
    'recebemos (?:sua|a sua) candidatura',
  ];
  // SAID ON A JOB ADVERT TOO. Careers pages end with "Thank you for your
  // interest in Acme", and the next job a tool opens after Submit may say
  // it in a heading. These count only as the page's answer to your Submit
  // (the same page changing), never on a page opened after it.
  const WEAK = [
    'thank(?:s| you)(?:\\s*,?\\s*' + W + ')?\\s*(?:!|,|\\.)?\\s*for (?:your interest in|considering|choosing)',
    '(?:vielen )?dank (?:für|fuer) (?:ihr|dein) interesse',
    'merci (?:pour|de) (?:votre|ton) (?:intérêt|interet)',
    'bedankt voor (?:je|uw|jouw) interesse',
    'gracias por (?:tu|su) (?:interés|interes)',
  ];
  const STRONG = new RegExp(PHRASES.join('|'), 'i');
  const TEXT = new RegExp(PHRASES.concat(WEAK).join('|'), 'i');
  // The address a site sends you to after Submit.
  // Workday ends a sent application at /jobTasks/completed/application.
  const URL_RE = /\/(?:thank-?you|thanks|confirmation|confirmed|application-(?:submitted|complete|success|received)|submitted|success|applied|danke|merci|bedankt|gracias|jobTasks\/completed\/application)(?:[/?#.]|$)/i;
  // A Lever form can send you on to the employer's own site with the new
  // application's id in the address: that is a received application,
  // though the page there says nothing about it.
  const QUERY_RE = /[?&]LeverAppId=[\w-]{6,}/i;

  function test(text) { return TEXT.test(String(text || '')); }
  function testStrong(text) { return STRONG.test(String(text || '')); }
  /** The address of a page that confirms a sent application (path or query). */
  function testUrl(url) {
    let u = null;
    try { u = new URL(String(url)); } catch (e) {}
    if (!u) return URL_RE.test(String(url || '')) || QUERY_RE.test(String(url || ''));
    return URL_RE.test(u.pathname) || QUERY_RE.test(u.search);
  }

  const api = { PHRASES, WEAK, TEXT, STRONG, URL: URL_RE, QUERY: QUERY_RE, SOURCE: TEXT.source, STRONG_SOURCE: STRONG.source, URL_SOURCE: URL_RE.source, test, testStrong, testUrl };
  root.ApplicationConfirmed = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
