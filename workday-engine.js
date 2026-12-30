/**
 * Job Genie - Workday, page by page
 *
 * Apply for me runs apply-engine.js on every page; on a Workday
 * application (*.myworkdayjobs.com, *.myworkdaysite.com) the wizard pages
 * are handed to this engine instead of the general form filler, because
 * Workday's fields are not ordinary inputs:
 *   - dropdowns are a button and a listbox, not a <select>;
 *   - "How did you hear", the phone country code, school, field of study
 *     and skills are search lists, some of them nested (a category, then
 *     the item);
 *   - dates are separate month / day / year boxes that only take
 *     keystrokes;
 *   - many buttons sit under a transparent "click_filter" layer that is
 *     what actually receives the click;
 *   - choosing the country redraws the address and phone fields, and
 *     anything typed before that is lost.
 * Every write is read back, and a value that did not stick is reported.
 *
 * Each call does one page: work out which step it is from what is on the
 * screen (never from its position), fill it, press Save and Continue, and
 * report. On Review it presses Submit only under Job Genie's rule (the
 * page completely clean and submitting switched on), never otherwise.
 *
 * Answers come from your Job Genie profile and saved answers, through the
 * same form filler every other site uses. Questions about criminal
 * records, relatives, non-competes and the like, and the equal
 * opportunity questions, are only ever answered from what you saved:
 * otherwise left for you, or "decline to answer" for the EEO ones.
 *
 * Adapted from the Workday engine you wrote (claude-extension-standalone,
 * src/workday: selectors, dom, controls, steps, detect, i18n), with its
 * element names cross-checked against what SpeedyApply uses on live
 * Workday sites, which added menuItem, inputError, formField-schoolItem,
 * formField-field-of-study and the CV-upload start page.
 *
 * window.JGWorkday
 */
(function (global) {
  'use strict';
  if (global.JGWorkdayDom) return;

  const C = () => global.AutofillCore;

  // ── WORKDAY ELEMENT NAMES (data-automation-id), newest first ───────────
  const AID = {
    jobTitle: ['jobPostingHeader'],
    applyButton: ['adventureButton', 'applyButton', 'jobPostingApplyButton'],
    autofillWithResume: ['autofillWithResume'],
    applyManually: ['applyManually'],
    useLastApplication: ['useMyLastApplication'],
    resumePage: ['quickApplyPage', 'applyFlowAutoFillPage'],
    signInWithEmail: ['SignInWithEmailButton', 'signInWithEmailButton'],
    clickFilter: ['click_filter'],
    progressActive: ['progressBarActiveStep'],
    progressBar: ['progressBar'],
    pageHeader: ['pageHeader'],
    next: ['pageFooterNextButton', 'bottom-navigation-next-button'],
    errorBanner: ['errorBanner', 'errorSection'],
    errorMessage: ['errorMessage', 'inputAlert', 'inputError'],
    spinner: ['loadingSpinner', 'wd-LoadingPanel'],
    searchBox: ['searchBox'],
    promptOption: ['promptOption', 'promptLeafNode'],
    selectedItem: ['selectedItem', 'selectedItemList', 'menuItem'],
    fileInput: ['file-upload-input-ref'],
    fileUploaded: ['file-upload-successful', 'file-upload-item'],
    fileDelete: ['delete-file'],
    addButton: ['add-button', 'Add', 'addButton'],
    deleteBlock: ['panel-set-delete-button'],
    source: ['sourceDropdown', 'formField-sourceDropdown', 'formField-source', 'formField-sourcePrompt', 'formField-source--source'],
    previousWorker: ['previousWorker', 'formField-candidateIsPreviousWorker'],
    country: ['countryDropdown', 'formField-countryDropdown', 'formField-country'],
    firstName: ['legalNameSection_firstName', 'formField-legalName--firstName'],
    lastName: ['legalNameSection_lastName', 'formField-legalName--lastName'],
    address1: ['addressSection_addressLine1', 'formField-address--addressLine1'],
    address2: ['addressSection_addressLine2', 'formField-address--addressLine2'],
    city: ['addressSection_city', 'formField-address--city'],
    region: ['addressSection_countryRegion', 'formField-address--countryRegion'],
    postal: ['addressSection_postalCode', 'formField-address--postalCode'],
    phoneType: ['phone-device-type', 'formField-phoneNumber--phoneType'],
    phoneCode: ['countryPhoneCode', 'formField-phoneNumber--countryPhoneCode'],
    phoneNumber: ['phone-number', 'formField-phoneNumber--phoneNumber'],
    email: ['email'],
    workSection: ['workExperienceSection', 'workExperience'],
    eduSection: ['educationSection', 'education'],
    langSection: ['languageSection', 'languagesSection', 'languages'],
    webSection: ['websiteSection', 'websitePanelSet', 'websites'],
    skills: ['formField-skills', 'skillsSection'],
    linkedin: ['linkedinQuestion', 'formField-linkedInAccount'],
    jobTitleF: ['jobTitle', 'formField-jobTitle'],
    companyF: ['company', 'formField-companyName'],
    locationF: ['location', 'formField-location'],
    currentlyF: ['currentlyWorkHere', 'formField-currentlyWorkHere'],
    descriptionF: ['description', 'formField-roleDescription'],
    startDateF: ['formField-startDate', 'formField-firstYearAttended'],
    endDateF: ['formField-endDate', 'formField-lastYearAttended'],
    schoolF: ['school', 'formField-schoolName', 'formField-school', 'formField-schoolItem'],
    degreeF: ['degree', 'formField-degree'],
    fieldF: ['fieldOfStudy', 'formField-fieldOfStudy', 'formField-field-of-study'],
    gpaF: ['gradeAverage', 'formField-gradeAverage', 'gpa'],
    langF: ['language', 'formField-language'],
    nativeF: ['nativeLanguage', 'formField-nativeLanguage'],
    urlF: ['url', 'formField-url'],
    dateMonth: ['dateSectionMonth-input'],
    dateDay: ['dateSectionDay-input'],
    dateYear: ['dateSectionYear-input'],
    gender: ['gender', 'formField-gender'],
    ethnicity: ['ethnicityDropdown', 'formField-ethnicity', 'formField-ethnicityMulti'],
    hispanic: ['hispanicOrLatino', 'formField-hispanicOrLatino'],
    veteran: ['veteranStatus', 'formField-veteranStatus'],
    agreement: ['agreementCheckbox', 'formField-acceptTermsAndAgreements'],
    selfIdName: ['name', 'formField-name'],
    selfIdDate: ['dateSignedOn', 'formField-dateSignedOn'],
    disability: ['selfIdentifiedDisabilityData', 'disabilityStatus', 'formField-disabilityStatus'],
  };
  const sel = (key) => AID[key].map((id) => '[data-automation-id="' + id + '"]').join(',');

  // THE NEWER WORKDAY DESIGN (2024 on, e.g. NVIDIA) names many fields by
  // id and name instead: "#name--legalName--firstName",
  // "#phoneNumber--phoneNumber", input[name="companyName"]. Element names
  // as SpeedyApply reads them on live sites.
  const IDS = {
    source: ['#source--source'], country: ['#country--country'],
    firstName: ['#name--legalName--firstName'], lastName: ['#name--legalName--lastName'],
    address1: ['#address--addressLine1'], address2: ['#address--addressLine2'], city: ['#address--city'],
    region: ['#address--countryRegion'], postal: ['#address--postalCode'],
    phoneType: ['#phoneNumber--phoneType'], phoneCode: ['#phoneNumber--countryPhoneCode'], phoneNumber: ['#phoneNumber--phoneNumber'],
    phoneExt: ['#phoneNumber--extension', '[data-automation-id="phone-extension"]'],
    email: ['input[name="emailAddress"]'],
    jobTitleF: ['input[name="jobTitle"]'], companyF: ['input[name="companyName"]'], locationF: ['input[name="location"]'],
    currentlyF: ['input[name="currentlyWorkHere"]'], descriptionF: ['textarea[name="roleDescription"]'],
    schoolF: ['input[name="schoolName"]'], degreeF: ['button[name="degree"]'], gpaF: ['input[name="gradeAverage"]'],
    linkedin: ['input[name="linkedInAccount"]'], urlF: ['input[name="url"]'],
    gender: ['button[name="gender"]'], ethnicity: ['button[name="ethnicity"]'], hispanic: ['button[name="hispanicOrLatino"]'],
    veteran: ['button[name="veteranStatus"]'], agreement: ['input[name="acceptTermsAndAgreements"]'],
  };
  /** Every way a field is named: its Workday name, then its id or name. */
  const anyOf = (key) => [AID[key] ? sel(key) : '', (IDS[key] || []).join(',')].filter(Boolean).join(',');

  // ── WORDING IN SEVERAL LANGUAGES (from your i18n.ts) ───────────────────
  const rx = (parts) => new RegExp(parts.join('|'), 'iu');
  // A choice that opens by saying it is so ("I am a protected veteran, but I choose not to self-identify the
  // classifications") is a claim, not a way of not answering (Pinpoint, 29 Dec 2026).
  const saysNothing = (re) => new RegExp("^(?!\\s*(?:yes\\b|i(?:['’]| a)m an?\\s|i have an?\\s|i identify as\\s|i belong\\s))[\\s\\S]*?(?:" + re.source + ")", re.flags);
  const LABEL = {
    firstName: rx(['^(legal )?first name', 'given name', '^vorname', '^prénom', '^nombre( de pila)?$', '^(primeiro )?nome$', '^voornaam', '^imię']),
    lastName: rx(['^(legal )?last name', 'family name', 'surname', '^nachname', '^familienname', '^nom( de famille)?$', '^apellido', '^sobrenome', '^cognome', '^achternaam', '^nazwisko']),
    address1: rx(['address line 1', 'street', 'straße', 'adresszeile 1', 'adresse ligne 1', 'dirección (línea )?1', 'endereço', 'indirizzo', 'adresregel 1', 'ulica']),
    address2: rx(['address line 2', 'adresszusatz', 'adresszeile 2', "complément d'adresse", 'línea 2', 'adresregel 2']),
    city: rx(['^city', 'town', '^stadt', '^ort$', '^ville', '^ciudad', '^cidade', '^città', '^plaats', '^stad', '^miasto']),
    region: rx(['\\bstate\\b', 'province', 'county', 'region', 'bundesland', 'grafschaft', '^région', 'provincia', '^estado$', 'regione', 'provincie', 'województwo']),
    postal: rx(['postal', 'zip', 'post ?code', 'postleitzahl', '^plz', 'code postal', 'código postal', 'codice postale', 'postcode', 'kod pocztowy', 'eircode']),
    country: rx(['^country$', '^country\\b(?!.*phone)', '^land$', '^pays', '^país', '^paese', '^kraj']),
    phoneNumber: rx(['phone number', 'mobile number', 'telephone', 'telefonnummer', 'numéro de téléphone', 'número de teléfono', 'número de telefone', 'numero di telefono', 'telefoonnummer', 'numer telefonu']),
    phoneType: rx(['phone device type', 'phone type', 'gerätetyp', "type d'appareil", 'tipo de (dispositivo|teléfono|telefone)', 'tipo di (dispositivo|telefono)', 'apparaattype', 'typ urządzenia']),
    phoneCode: rx(['country phone code', 'country code', 'ländervorwahl', 'landesvorwahl', 'indicatif', 'código (de país|do país)', 'prefisso', 'landcode', 'kod kraju']),
    phoneExt: rx(['extension', '^ext\\.?$', 'durchwahl', 'poste', 'extensión', 'ramal', 'interno', 'toestel', 'numer wewnętrzny']),
    source: rx(['how did you hear', 'referral source', '^source$', 'wie haben sie .* erfahren', 'comment avez-vous (connu|entendu)', 'cómo (te enteraste|se enteró)', 'como (soube|ficou sabendo)', 'come (hai|ha) saputo', 'hoe (heb je|bent u) .* (gehoord|gevonden)', 'jak dowiedział']),
    previousWorker: rx(['previously (been )?(worked|employed)', 'former (employee|worker)', 'current or former', 'ever worked for', 'bereits (bei|für) .* gearbeitet', 'déjà travaillé', 'trabajado anteriormente', 'trabalhou anteriormente', 'lavorato in precedenza', 'eerder gewerkt', 'wcześniej pracował']),
    // Your own address only: "What was your work email?" (a past job at
    // Citi, 25 Dec 2026) got your personal Gmail by this label.
    email: /^(?!.*\b(?:was your|work|business|corporate|company|office|previous|former|past|referr\w*|manager|supervisor|reference|recruiter)\b).*(?:e-?mail|correo|courriel)/iu,
    linkedin: /linkedin/iu,
    jobTitleF: rx(['job title', 'position title', 'berufsbezeichnung', 'stellenbezeichnung', 'intitulé du poste', 'título del puesto', 'título do cargo', 'qualifica', 'functietitel', 'stanowisko']),
    companyF: rx(['company', 'employer', 'unternehmen', 'arbeitgeber', 'entreprise', 'employeur', 'empresa', 'azienda', 'bedrijf', 'werkgever', 'pracodawca']),
    locationF: rx(['^location', 'standort', '^lieu', 'ubicación', 'localização', 'località', 'locatie', 'lokalizacja']),
    currentlyF: rx(['currently work here', 'current(ly)? employ', 'derzeit', 'actuellement', 'actualmente', 'attualmente', 'momenteel', 'obecnie']),
    descriptionF: rx(['role description', 'description', 'responsibilities', 'beschreibung', 'tätigkeit', 'descripción', 'descrição', 'descrizione', 'omschrijving', 'opis']),
    schoolF: rx(['school', 'university', 'institution', 'hochschule', 'universität', 'schule', 'école', 'université', 'escuela', 'universidad', 'escola', 'universidade', 'scuola', 'università', 'universiteit', 'uczelnia']),
    degreeF: rx(['^degree', 'abschluss', 'diplôme', 'titulación', 'grau', 'titolo di studio', 'graad', 'stopień']),
    fieldF: rx(['field of study', 'major', 'discipline', 'studienfach', 'fachrichtung', "domaine d'études", 'campo de estudio', 'área de estudo', 'campo di studio', 'studierichting', 'kierunek']),
    gender: rx(['gender', '^sex$', 'geschlecht', 'genre', 'sexe', 'género', 'sexo', 'gênero', 'genere', 'geslacht', 'płeć']),
    hispanic: rx(['hispanic', 'latino', 'hispano', 'hispânico']),
    ethnicity: rx(['ethnic', 'race', 'ethnie', 'herkunft', 'etnia', 'raza', 'raça', 'etnicità', 'etniciteit', 'pochodzenie']),
    veteran: rx(['veteran', 'military', 'militär', 'vétéran', 'veterano', 'militare', 'veteraan', 'weteran']),
    disability: rx(['disabilit', 'behinderung', 'handicap', 'discapacidad', 'deficiência', 'disabilità', 'beperking', 'niepełnosprawn', 'check one of the boxes', 'kreuzen sie']),
    selfIdName: rx(['^(your )?name$', '^nom$', '^nombre$', '^nome$', '^naam$', '^imię']),
    selfIdDate: rx(['^date', 'datum', 'fecha', '^data']),
  };

  const STEP = [
    [rx(['self.?identif', 'disabilit', 'selbstidentifi', 'behinderung', 'auto-?identification', 'autoidentificación', 'autoidentificação', 'autoidentificazione', 'zelfidentificatie', 'niepełnosprawn']), 'selfIdentify'],
    [rx(['voluntary', 'disclosure', 'equal (employment )?opportunit', '\\beeo\\b', 'diversity', 'freiwillige angaben', 'chancengleichheit', 'informations facultatives', 'déclarations volontaires', 'divulgaciones voluntarias', 'divulgações voluntárias', 'dichiarazioni volontarie', 'vrijwillige', 'dobrowolne']), 'voluntaryDisclosures'],
    [rx(['^review', 'überprüfen', '^prüfen', 'zusammenfassung', '^vérifier', 'révision', 'récapitulatif', '^revisar', 'revisión', 'revisão', '^rivedi', 'revisione', 'riepilogo', 'controleren', 'overzicht', 'przegląd', 'podsumowanie']), 'review'],
    [rx(['my information', 'personal (information|details)', 'contact (information|details)', 'meine (informationen|angaben|daten)', 'persönliche (angaben|daten)', 'mes informations', 'informations personnelles', 'mi información', 'información personal', 'minhas informações', 'le mie informazioni', 'mijn gegevens', 'moje informacje']), 'myInformation'],
    [rx(['my experience', '^experience', 'work history', 'meine (erfahrung|berufserfahrung)', '^erfahrung', 'mon expérience', 'mi experiencia', 'minha experiência', 'la mia esperienza', 'mijn ervaring', 'moje doświadczenie']), 'myExperience'],
    [rx(['question', 'additional information', 'screening', 'application details', 'fragen', 'zusätzliche informationen', 'informations complémentaires', 'preguntas', 'información adicional', 'perguntas', 'domande', 'vragen', 'pytania']), 'questions'],
  ];
  const SUBMIT_RX = rx(['^submit$', 'send application', '^absenden$', '^einreichen$', 'bewerbung (senden|abschicken)', '^soumettre$', '^envoyer', '^enviar', '^presentar', '^submeter', '^invia', '^verzenden$', '^indienen$', '^versturen$', '^wyślij$', '^prześlij$']);
  const NEXT_RX = rx(['^(save and continue|next|continue)$', '^(speichern und (fortfahren|weiter)|weiter|fortfahren)$', '^(enregistrer et continuer|suivant|continuer)$', '^(guardar y continuar|siguiente|continuar)$', '^(salvar e continuar|próximo|avançar)$', '^(salva e continua|avanti|continua)$', '^(opslaan en doorgaan|volgende|doorgaan)$', '^(zapisz i kontynuuj|dalej|kontynuuj)$']);
  const ADD_RX = rx(['^add( another)?$', '^hinzufügen$', '^weitere hinzufügen$', '^ajouter', '^(añadir|agregar)', '^adicionar', '^aggiungi', '^toevoegen$', '^nog een toevoegen$', '^dodaj']);
  const DELETE_RX = rx(['^(delete|remove)$', '^(löschen|entfernen)$', '^supprimer$', '^(eliminar|borrar|quitar)$', '^(excluir|remover)$', '^(elimina|rimuovi)$', '^verwijderen$', '^usuń$']);
  const MANUAL_RX = rx(['^apply manually$', '^manuell bewerben$', '^postuler manuellement$', '^(postular|solicitar) manualmente$', '^candidatar(-se)? manualmente$', '^candidati manualmente$', '^handmatig solliciteren$', '^aplikuj ręcznie$']);
  const DECLINE_RX = saysNothing(rx(['decline', 'not wish', 'prefer not', "don'?t wish", 'do not want', 'choose not', 'not to (answer|disclose|self.?identify)', 'rather not',
    'keine angabe', 'möchte (ich )?(keine angabe|nicht)', 'nicht angeben', 'ne (souhaite|veux) pas', 'préfère ne pas', 'prefiero no', 'no deseo', 'prefiro não', 'não desejo',
    'preferisco non', 'non desidero', 'wil (ik )?(niet|liever niet)', 'zeg ik liever niet', 'wolę nie', 'nie chcę']));
  // Never answered except from what you saved yourself.
  const SENSITIVE_RX = rx(['convict', 'criminal', 'felony', 'misdemeanou?r', 'offen[cs]e', 'arrest', 'non-?compete', 'non-?solicit', 'restrictive covenant',
    'relative', 'related to', 'family member', 'conflict of interest', 'government official', 'politically exposed', 'attest', 'certify', 'signature',
    'drug test', 'terminated', 'dismissed', 'disciplin', 'vorstraf', 'strafrechtlich', 'verurteilt', 'wettbewerbsverbot', 'verwandt', 'interessenkonflikt',
    'unterschrift', 'gekündigt', 'casier judiciaire', 'condamn', 'non-concurrence', 'conflit d\'intérêts', 'antecedentes penales', 'condenad', 'conflicto de interés',
    'precedenti penali', 'condannat', 'strafblad', 'veroordeeld', 'concurrentiebeding', 'karaln', 'skazan']);
  const OPTION_SYNONYMS = [
    [/^(ja|oui|si|sí|sim|sì|tak)$/iu, 'yes'],
    [/^(nein|non|não|nao|nee|nie)$/iu, 'no'],
    [/\b(mobil|mobiltelefon|handy|portable|móvil|movil|celular|cellulare|mobiel|komórkowy)\b/giu, 'mobile'],
    [/\b(festnetz|fixe|fijo|fixo|fisso|vast|stacjonarny)\b/giu, 'landline'],
  ];
  const COUNTRY_ALIASES = {
    'united kingdom': ['vereinigtes königreich', 'vereinigten königreich', 'großbritannien', 'royaume-uni', 'reino unido', 'regno unito', 'verenigd koninkrijk', 'wielka brytania'],
    'united states': ['vereinigte staaten von amerika', 'vereinigte staaten', 'états-unis', 'etats-unis', 'estados unidos', 'stati uniti', 'verenigde staten', 'stany zjednoczone'],
    germany: ['deutschland', 'allemagne', 'alemania', 'alemanha', 'germania', 'duitsland', 'niemcy'],
    france: ['frankreich', 'francia', 'frança', 'frankrijk', 'francja'],
    spain: ['spanien', 'espagne', 'españa', 'espanha', 'spagna', 'spanje', 'hiszpania'],
    italy: ['italien', 'italie', 'italia', 'itália', 'italië', 'włochy'],
    netherlands: ['niederlande', 'pays-bas', 'países bajos', 'países baixos', 'paesi bassi', 'nederland', 'holandia'],
    ireland: ['irland', 'irlande', 'irlanda', 'ierland', 'irlandia'],
    switzerland: ['schweiz', 'suisse', 'suiza', 'suíça', 'svizzera', 'zwitserland', 'szwajcaria'],
    austria: ['österreich', 'autriche', 'áustria', 'oostenrijk'],
    belgium: ['belgien', 'belgique', 'bélgica', 'belgio', 'belgië', 'belgia'],
    poland: ['polen', 'pologne', 'polonia', 'polônia', 'polska'],
    canada: ['kanada', 'canadá'],
    sweden: ['schweden', 'suède', 'suecia', 'suécia', 'svezia', 'zweden', 'szwecja'],
    denmark: ['dänemark', 'danemark', 'dinamarca', 'danimarca', 'denemarken', 'dania'],
    norway: ['norwegen', 'norvège', 'noruega', 'norvegia', 'noorwegen', 'norwegia'],
    portugal: ['portogallo', 'portugalia'],
    luxembourg: ['luxemburg', 'luxemburgo', 'lussemburgo'],
  };

  // ── PAGE HELPERS ───────────────────────────────────────────────────────
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Never another tool's panel (AutofillCore.isForeignUi).
  const notForeign = (e) => { try { return !(global.AutofillCore && global.AutofillCore.isForeignUi && global.AutofillCore.isForeignUi(e)); } catch (err) { return true; } };
  const qa = (s, root) => { try { return Array.from((root || document).querySelectorAll(s)).filter(notForeign); } catch (e) { return []; } };
  const q = (s, root) => { try { return (root || document).querySelector(s); } catch (e) { return null; } };
  const text = (el) => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();

  function isVisible(el) {
    if (!el || !(el instanceof Element)) return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function byAid(key, root) {
    for (const id of AID[key]) {
      const hit = qa('[data-automation-id="' + id + '"]', root).find(isVisible);
      if (hit) return hit;
    }
    return null;
  }
  const anyAid = (key, root) => qa(sel(key), root).some(isVisible);

  async function waitFor(fn, timeoutMs, everyMs) {
    const end = Date.now() + (timeoutMs || 8000);
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(everyMs || 100);
    }
  }

  /** Settled: no spinner, and nothing in the page changed for `quiet` ms. */
  async function waitStable(quiet, timeout) {
    const start = Date.now();
    let last = Date.now();
    const obs = new MutationObserver(() => { last = Date.now(); });
    try { obs.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true }); } catch (e) {}
    try {
      for (;;) {
        const busy = anyAid('spinner') || qa('[role="progressbar"]').some((e) => isVisible(e) && !e.closest(sel('progressBar')));
        if (!busy && Date.now() - last >= (quiet || 600)) return;
        if (Date.now() - start > (timeout || 20000)) return;
        await sleep(100);
      }
    } finally { obs.disconnect(); }
  }

  const containerOf = (el) => (el && el.closest('[data-automation-id^="formField-"]')) || el;

  function labelOf(el) {
    const c = containerOf(el);
    let t = text(c && c.querySelector('legend, label'));
    if (!t) {
      const ids = String(el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      t = ids.map((id) => text(document.getElementById(id))).join(' ');
    }
    if (!t) t = el.getAttribute('aria-label') || '';
    if (!t && el.id) { try { t = text(document.querySelector('label[for="' + CSS.escape(el.id) + '"]')); } catch (e) {} }
    return t.replace(/\*/g, '').trim();
  }
  function isRequired(c) {
    if (/\*/.test(text(c.querySelector('legend, label')))) return true;
    return !!c.querySelector('[aria-required="true"], [required]');
  }

  /** A field by its Workday name, then by its label, inside `root`. */
  function field(key, root) {
    if (AID[key]) { const hit = byAid(key, root); if (hit) return hit; }
    for (const s of IDS[key] || []) {
      const el = qa(s, root).find((e) => isVisible(e) || isVisible(e.parentElement));
      if (el) return el;
    }
    const re = LABEL[key];
    if (!re) return null;
    for (const c of qa('[data-automation-id^="formField-"]', root)) {
      if (isVisible(c) && re.test(labelOf(c))) return c;
    }
    return null;
  }

  /**
   * A click as a person makes it: the full pointer sequence on whatever is
   * on top at the element's centre. Workday puts a transparent click_filter
   * over many buttons, and that layer is what listens.
   */
  async function humanClick(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
    await sleep(25);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    let target = document.elementFromPoint(x, y) || el;
    const filter = clickFilterOf(el);
    if (!(el.contains(target) || target === filter)) target = filter || el;
    const opts = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
    try { target.dispatchEvent(new PointerEvent('pointerover', opts)); target.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch (e) {}
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    try { target.focus && target.focus(); } catch (e) {}
    try { target.dispatchEvent(new PointerEvent('pointerup', opts)); } catch (e) {}
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('click', opts));
  }
  function clickFilterOf(el) {
    // The filter over THIS button: beside a second button (Create Account next to
    // Sign In) the first one found belongs to the other (30 Dec 2026).
    if (!el || !el.parentElement) return null;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return qa(sel('clickFilter'), el.parentElement).find((f) => {
      const c = f.getBoundingClientRect();
      return isVisible(f) && x >= c.left && x <= c.right && y >= c.top && y <= c.bottom;
    }) || null;
  }
  function buttonByText(re, root) {
    return qa('button, [role="button"], a', root).find((b) => isVisible(b) && re.test(text(b) || b.getAttribute('aria-label') || '')) || null;
  }

  // ── MATCHING AN OPTION ─────────────────────────────────────────────────
  const COUNTRY_RE = Object.entries(COUNTRY_ALIASES).flatMap(([canon, aliases]) =>
    aliases.map((a) => [new RegExp('(^|[^\\p{L}])' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[^\\p{L}]|$)', 'giu'), '$1' + canon]));
  const DEGREE_SYN = [
    [/\b(usa|u\.s\.a?\.?|united states of america)\b/g, 'united states'],
    [/\b(uk|u\.k\.|great britain|britain)\b/g, 'united kingdom'],
    [/\bcell( phone)?\b/g, 'mobile'],
    [/\b(bachelor'?s?|bsc|b\.sc\.?|ba|b\.a\.?|beng|b\.eng\.?|licence|licenciatura|grado|laurea triennale|licencjat|bacharelado)\b/g, 'bachelor'],
    [/\b(master'?s?|msc|m\.sc\.?|ma|m\.a\.?|meng|mba|máster|maîtrise|mestrado|laurea magistrale|magister)\b/g, 'master'],
    [/\b(phd|ph\.d\.?|doctorate|doktor|doctorat|doctorado|doutorado|dottorato)\b/g, 'doctor'],
  ];
  function norm(s) {
    let t = String(s || '').toLowerCase().normalize('NFKC').replace(/[’']/g, "'").trim();
    for (const [re, rep] of COUNTRY_RE) t = t.replace(re, rep);
    for (const [re, rep] of OPTION_SYNONYMS) t = t.replace(re, rep);
    for (const [re, rep] of DEGREE_SYN) t = t.replace(re, rep);
    t = t.normalize('NFD').replace(/\p{M}+/gu, '');
    return t.replace(/[^\p{L}\p{N}+ ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  // A COUNTRY YOU NEVER NAMED (McKesson, 6 Dec 2026): "EU Citizen" picked
  // "EU Citizen (Lithuania)", the first of one option per country. An
  // option that adds a country in brackets is only close when you named it.
  const COUNTRY_IN_BRACKETS = /\((?:austria|belgium|bulgaria|croatia|cyprus|czech(?:ia| republic)?|denmark|estonia|finland|france|germany|greece|hungary|ireland|italy|latvia|lithuania|luxembourg|malta|netherlands|poland|portugal|romania|slovakia|slovenia|spain|sweden|united kingdom|uk|united states|usa|us|canada|india|china|brazil|mexico|nigeria|switzerland|norway|iceland)\)\s*$/i;
  function similarity(a, b) {
    const x = norm(a), y = norm(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    for (const [w, o] of [[a, b], [b, a]]) {
      const m = COUNTRY_IN_BRACKETS.exec(String(o || ''));
      if (m && !new RegExp(m[0].replace(/[()\s]/g, '').replace(/[.*+?^${}|[\]\\]/g, '\\$&'), 'i').test(String(w || ''))
        && norm(String(o).replace(COUNTRY_IN_BRACKETS, '')).length) {
        const rest = norm(String(o).replace(COUNTRY_IN_BRACKETS, ''));
        // "White (Ireland)" for "White" on an Irish form is still the same
        // answer when every option carries the form's own country: only a
        // citizenship-like option is held back.
        if (/citizen|national|passport|resident/i.test(rest)) return 0.4;
      }
    }
    // "Non EU Citizen" is the opposite of "EU Citizen", never close to it.
    const neg = (v) => /^(?:non|not|no)\b|\bnon[- ]/i.test(String(v || '').trim());
    if (neg(a) !== neg(b) && (y.includes(x) || x.includes(y))) return 0.3;
    // "AWS" is "Amazon Web Services (AWS)", its own short form, before it
    // is "AWS Lambda", which only starts with it.
    const alias = (s) => norm((String(s || '').match(/\(([^()]{2,30})\)\s*$/) || [])[1] || '');
    if ((alias(b) && alias(b) === x) || (alias(a) && alias(a) === y)) return 0.95;
    if (y.startsWith(x) || x.startsWith(y)) return 0.92;
    if (y.includes(x) || x.includes(y)) return 0.85;
    const tx = new Set(x.split(' ')), ty = new Set(y.split(' '));
    let inter = 0;
    tx.forEach((t) => { if (ty.has(t)) inter++; });
    return inter / Math.max(tx.size, ty.size);
  }
  function bestMatch(els, wanted, min) {
    let best = null, score = 0;
    for (const el of els) {
      const s = similarity(wanted, text(el));
      if (s > score) { score = s; best = el; }
    }
    return score >= (min == null ? 0.6 : min) ? best : null;
  }

  // ── FIELD FILLERS ──────────────────────────────────────────────────────
  function kindOf(el) {
    if (el.matches('input[type="file"]') || q('input[type="file"]', el)) return 'file';
    if (el.matches(sel('dateMonth') + ',' + sel('dateYear')) || q(sel('dateYear'), el) || q(sel('dateMonth'), el)) return 'date';
    if (q(sel('searchBox'), el) || q('[data-uxi-widget-type="multiselect"], input[data-uxi-widget-type="selectinput"]', el) || q(sel('selectedItem'), el)) return 'multiselect';
    if (el.matches('button[aria-haspopup="listbox"]') || q('button[aria-haspopup="listbox"]', el)) return 'dropdown';
    if (el.matches('input[type="radio"], [role="radio"]') || q('input[type="radio"], [role="radio"]', el)) return 'radio';
    const boxes = el.matches('input[type="checkbox"]') ? [el] : qa('input[type="checkbox"], [role="checkbox"]', el);
    if (boxes.length > 1) return 'checkboxGroup';
    if (boxes.length === 1) return 'checkbox';
    if (el.matches('textarea') || q('textarea', el)) return 'textarea';
    if (el.matches('input') || q('input:not([type="hidden"])', el)) return 'text';
    return 'none';
  }
  function inputIn(el) {
    if (el.matches('input, textarea')) return el;
    return q('textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])', el);
  }
  function setNative(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    try { el.focus(); } catch (e) {}
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function blur(el) {
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('blur'));
    try { el.blur(); } catch (e) {}
  }

  // WHAT YOU CHANGE STAYS CHANGED. A value Job Genie wrote is marked; if
  // the box later holds something else, you edited it while the page was
  // being filled, and it is not written over.
  const editedByYou = (el, now) => !!(el && el.dataset && el.dataset.jgWrote != null && el.dataset.jgWrote !== now);
  async function setText(target, value) {
    const el = inputIn(target);
    if (!el || el.disabled || el.readOnly) return false;
    const max = Number(el.getAttribute('maxlength')) || 0;
    const v = max > 0 ? String(value).slice(0, max) : String(value);
    if (el.value === v) return true;
    if (editedByYou(el, el.value)) return true;
    setNative(el, v);
    blur(el);
    await sleep(40);
    if (el.value === v) { try { el.dataset.jgWrote = v; } catch (e) {} }
    return el.value === v;
  }

  function dropdownButton(t) { return t.matches('button[aria-haspopup="listbox"]') ? t : q('button[aria-haspopup="listbox"]', t); }
  function dropdownValue(t) {
    const v = text(dropdownButton(t));
    return /^(select one|select|auswählen|bitte auswählen|sélectionner|seleccionar|selecione|seleziona|selecteer|wybierz)$/i.test(v) ? '' : v;
  }
  function openListbox(btn) {
    const ctl = btn && btn.getAttribute('aria-controls');
    if (ctl) { const byId = document.getElementById(ctl); if (isVisible(byId) && byId.matches('[role="listbox"]')) return byId; }
    const f = btn && btn.closest('[data-automation-id^="formField-"]');
    const local = f ? qa('[role="listbox"]', f).find(isVisible) : null;
    if (local) return local;
    return qa('[role="listbox"]').filter(isVisible).find((l) => !l.closest('[data-automation-id^="formField-"]') || l.closest('[data-automation-id^="formField-"]') === f) || null;
  }
  async function closeListbox(btn) {
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await sleep(80);
    if (openListbox(btn)) { await humanClick(btn); await sleep(80); }
  }
  // The list of the box before is still fading out when the next opens
  // (Workday, 6 Dec 2026: the export-control question read the Workday-
  // system choices): wait until no other list shows.
  const otherListGone = (btn) => waitFor(() => !qa('[role="listbox"]').some((l) => isVisible(l) && l.id !== (btn.getAttribute('aria-controls') || '#')), 1500, 100);
  async function dropdownOptions(t) {
    const btn = dropdownButton(t);
    if (!btn) return [];
    if (btn.getAttribute('aria-expanded') !== 'true') await otherListGone(btn);
    if (!openListbox(btn)) await humanClick(btn);
    await waitFor(() => openListbox(btn), 3000);
    const list = openListbox(btn);
    const out = list ? qa('[role="option"]', list).map(text).filter((o) => o && !/^select one$/i.test(o)) : [];
    await closeListbox(btn);
    return out;
  }
  async function selectDropdown(t, wanted, min) {
    const btn = dropdownButton(t);
    if (!btn) return false;
    const cur = dropdownValue(t);
    if (cur && (wanted === 'decline' ? DECLINE_RX.test(cur) : similarity(wanted, cur) >= 0.92)) return true;
    if (cur && editedByYou(btn, cur)) return true;
    if (btn.getAttribute('aria-expanded') !== 'true') await otherListGone(btn);
    if (!openListbox(btn)) await humanClick(btn);
    const list = await waitFor(() => openListbox(btn), 4000);
    if (!list) return false;
    const opts = qa('[role="option"]', list).filter((o) => text(o) && !/^select one$/i.test(text(o)));
    const match = wanted === 'decline' ? opts.find((o) => DECLINE_RX.test(text(o))) || null : bestMatch(opts, wanted, min);
    if (!match) { await closeListbox(btn); return false; }
    await humanClick(match);
    await sleep(120);
    await waitStable(150, 4000);
    if (!dropdownValue(t)) { try { match.click(); } catch (e) {} await sleep(150); }
    if (!dropdownValue(t)) await keyboardPick(btn, opts, match);
    const got = dropdownValue(t);
    if (got) { try { btn.dataset.jgWrote = got; } catch (e) {} }
    return !!got;
  }

  /**
   * An option that ignores the click (Mastercard, iCIMS): focus the box,
   * Down arrow to the option, Enter, as a person does with the keyboard.
   */
  async function keyboardPick(btn, opts, match) {
    const key = (el, k, code) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: code || k, keyCode: k === 'Enter' ? 13 : 40, bubbles: true, cancelable: true }));
    try { btn.focus(); } catch (e) {}
    if (!openListbox(btn)) { key(btn, 'ArrowDown'); await sleep(200); }
    const list = await waitFor(() => openListbox(btn), 2000);
    if (!list) return false;
    const live = qa('[role="option"]', list).filter((o) => text(o));
    const at = live.findIndex((o) => o === match || text(o) === text(match));
    if (at < 0) return false;
    const target = document.activeElement && list.contains(document.activeElement) ? document.activeElement : btn;
    for (let i = 0; i <= at; i++) { key(target, 'ArrowDown'); await sleep(40); }
    const active = document.getElementById(btn.getAttribute('aria-activedescendant') || list.getAttribute('aria-activedescendant') || '');
    if (active && active !== live[at]) { try { live[at].focus(); } catch (e) {} }
    key(document.activeElement || target, 'Enter');
    await sleep(150);
    await waitStable(250, 3000);
    return !!dropdownValue(btn.closest('[data-automation-id^="formField-"]') || btn);
  }

  // WHAT IS SELECTED, NOT WHAT IS OFFERED (McKesson, 6 Dec 2026): the open
  // search list's rows are "menuItem"s too, and "Imperial College" in the
  // list counted as already chosen. Only the "items selected" list counts.
  const pills = (t) => {
    const inList = qa('[data-automation-id="selectedItemList"] [data-automation-id="selectedItem"]', t);
    const found = inList.length ? inList : qa('[data-automation-id="selectedItem"]', t).filter((e) => !e.closest('[role="listbox"]:not([data-automation-id="selectedItemList"])'));
    return found.length ? found : qa('[data-automation-id="selectedItemList"] [data-automation-id="menuItem"]', t);
  };
  const selectedItems = (t) => pills(t).map(text).filter((v, i, a) => v && a.indexOf(v) === i);
  // A pill already chosen in another box ("Ireland (+353)" in the phone
  // code) is no option of the open list (Workday, 6 Dec 2026).
  const visibleOptions = () => qa(sel('promptOption')).filter((o) => isVisible(o) && !o.closest('[data-automation-id="selectedItemList"], [data-automation-id="selectedItem"]'));

  async function scrollChoices(input) {
    const opts = promptChoices(input);
    const any = opts[opts.length - 1];
    let box = any && any.parentElement;
    while (box && box !== document.body && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box || box === document.body || box.scrollTop + box.clientHeight >= box.scrollHeight - 2) return null;
    box.scrollTop = Math.min(box.scrollHeight, box.scrollTop + Math.max(48, box.clientHeight - 24));
    box.dispatchEvent(new Event('scroll', { bubbles: true }));
    await sleep(350);
    return settledChoices(input, promptChoices(input));
  }

  async function settledChoices(input, first) {
    let cur = first || [];
    for (let i = 0; i < 8 && cur.length; i++) {
      await sleep(150);
      const next = promptChoices(input);
      if (next.length === cur.length) return next;
      cur = next;
    }
    return cur;
  }

  // The list that belongs to this search box: Workday ties them together
  // by data-uxi-multiselect-id (a popup anchored to it, or the active list
  // of its widget); otherwise whatever list is open.
  function promptChoices(input) {
    const id = input && input.getAttribute && input.getAttribute('data-uxi-multiselect-id');
    const roots = id ? qa('[data-uxi-popup-anchor="' + id + '"], [data-associated-widget="' + id + '"] [data-automation-id="activeListContainer"]').filter(isVisible) : [];
    const found = roots.length ? [].concat(...roots.map((r) => qa(sel('promptOption'), r))) : visibleOptions();
    return found.filter((o, i) => found.indexOf(o) === i && (isVisible(o) || isVisible(o.closest('[role="option"]'))));
  }
  // On live sites each choice is a row with a checkbox or radio before its
  // text, and that box is what selects it.
  function choiceBox(opt) {
    const row = opt.closest('[role="option"]') || opt.parentElement;
    return row ? q('input[type="checkbox"], input[type="radio"]', row) : null;
  }
  function pressEnter(el) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      try { el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); } catch (e) {}
    }
  }
  async function choose(opt) {
    const box = choiceBox(opt);
    const on = () => !!(box && (box.checked || box.getAttribute('aria-checked') === 'true'));
    await humanClick(box || opt);
    await sleep(150);
    if (box && !on()) { try { box.click(); } catch (e) {} await sleep(120); }
    if (box && !on()) { await humanClick(opt); await sleep(150); }
    return on();
  }

  /**
   * A search list (source, phone code, school, skills...): the word typed
   * and Enter pressed, then the matching result ticked, walking nested
   * lists (a category, then the item) one level at a time. opts.min: how
   * close a result must be; opts.fallbackFirst: take the first result when
   * none is close.
   */
  /** The list is still loading: Workday's spinner, or its "Searching..." row. */
  const listLoading = () => anyAid('spinner') || qa('[role="option"], ' + sel('promptOption')).some((o) => isVisible(o) && /^(searching|loading|wird gesucht|recherche|buscando|carregando|caricamento|laden|szukanie)\b/i.test(text(o)));

  /**
   * opts.via: categories to open when the word itself is not offered, for
   * the folder-style lists ("How did you hear": Social Media, then
   * LinkedIn). Tried only after the search found nothing close.
   */
  // Which way of adding a choice this site takes (Enter, a click, the
  // option's own tick, the leaf row), kept for the tab's session.
  const PICK_KEY = 'jgWdPickWay';
  const pickWay = () => { try { return sessionStorage.getItem(PICK_KEY) || ''; } catch (e) { return ''; } };
  const learnWay = (w) => { try { sessionStorage.setItem(PICK_KEY, w); } catch (e) {} };
  async function multiselectPick(t, wanted, o) {
    const min = (o && o.min) != null ? o.min : 0.6;
    const via = (o && o.via) || [];
    // A STRICT TEST FOR WHAT COUNTS AS THE ONE WANTED (Skills, McKesson,
    // 13 Dec 2026): by likeness alone "FASTA" passed for FastAPI, "SAP
    // Frontend" for Frontend and JavaScript for Java (0.85 to 0.92).
    const accept = (o && typeof o.accept === 'function') ? o.accept : null;
    const same = (s, at) => accept ? accept(wanted, s) : similarity(wanted, s) >= at;
    const only = (opts) => accept ? opts.filter((x) => accept(wanted, typeof x === 'string' ? x : text(x))) : opts;
    if (wanted && selectedItems(t).some((s) => same(s, 0.85))) return true;
    const input = q(sel('searchBox'), t) || q('input[data-uxi-widget-type="selectinput"]', t) || q('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])', t);
    if (!input) return false;
    const beforeItems = selectedItems(t);
    const before = beforeItems.length;
    // ADDED MEANS THE RIGHT ONE WAS ADDED (McKesson, 6 Dec 2026): the Enter
    // that runs the search added the list's first row, "Universidade
    // Federal de Ouro Preto", for "Imperial College London", and any new
    // pill counted as done. A new pill must be the one wanted (or the
    // option chosen for it); a wrong one is taken off again.
    let chosenLabel = '';
    const fits = (s) => !wanted || (accept ? accept(wanted, s) : similarity(wanted, s) >= Math.min(min, 0.6)) || (chosenLabel && similarity(chosenLabel, s) >= 0.85);
    const fresh = () => selectedItems(t).filter((s, i, a) => a.indexOf(s) === i && !beforeItems.includes(s));
    const added = () => (!!wanted && selectedItems(t).some((s) => same(s, 0.85))) || fresh().some(fits);
    const dropWrong = async () => {
      for (const pill of pills(t)) {
        const name = text(pill);
        if (!name || beforeItems.includes(name) || fits(name)) continue;
        await removePill(pill);
      }
    };
    const done = async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // A word left in the search box is read by Workday as an
      // unfinished choice, and the page will not save.
      if (input.value) setNative(input, '');
      blur(input);
      await sleep(80);
    };
    await humanClick(input);
    setNative(input, wanted);
    pressEnter(input);
    await sleep(120);
    let usedVia = false;
    const opened = new Set();
    for (let depth = 0; depth < 5; depth++) {
      // Read the list once it has finished loading, not the first rows of it.
      await waitFor(() => !listLoading(), 6000);
      let options = (await waitFor(() => { const v = promptChoices(input); return v.length ? v : null; }, 4000)) || [];
      // The rows arrive a few at a time (Workday's own list, 6 Dec 2026:
      // four of six read, "Socially" missed): read until the count holds.
      options = await settledChoices(input, options);
      if (!options.length && via.length && !usedVia && depth === 0) {
        // The search found nothing: the whole list, to walk its folders.
        setNative(input, '');
        await humanClick(input);
        await waitFor(() => !listLoading(), 6000);
        options = (await waitFor(() => { const v = promptChoices(input); return v.length ? v : null; }, 3000)) || [];
        options = await settledChoices(input, options);
      }
      if (!options.length) break;
      // The Enter that ran the search may already have added it: a second
      // Enter would untick it again.
      if (added()) { await done(); return true; }
      await dropWrong();
      let match = wanted ? bestMatch(only(options), wanted, min) : null;
      let folder = false;
      // Folders inside folders (Workday's own list, 6 Dec 2026: Socially,
      // then Social Media, then LinkedIn): each level opens once.
      if (!match) {
        for (const v of via) { if (opened.has(v)) continue; if ((match = bestMatch(options, v, 0.8))) { opened.add(v); usedVia = folder = true; break; } }
      }
      // Long lists draw only the rows in their box: scroll it, a page at a
      // time, before giving up (Workday's own site, 6 Dec 2026).
      for (let k = 0; !match && k < 8; k++) {
        const more = await scrollChoices(input);
        if (!more) break;
        options = more;
        match = wanted ? bestMatch(only(options), wanted, min) : null;
        if (!match) { for (const v of via) { if (opened.has(v)) continue; if ((match = bestMatch(options, v, 0.8))) { opened.add(v); usedVia = folder = true; break; } } }
      }
      if (!match && o && o.fallbackFirst) match = options.find((x) => !(o.avoid && o.avoid(typeof x === 'string' ? x : text(x)))) || null;
      if (!match) break;
      chosenLabel = typeof match === 'string' ? match : text(match);
      // THE SEARCH, THEN ENTER (Skills, "How did you hear"): Workday adds
      // the result it highlights when Enter is pressed in the search box,
      // which is how a person adds a skill; a click on the result's tick
      // box is not always taken. Down arrow moves the highlight to the
      // match first. A folder is opened by its click, below.
      // SPEED (Max, 7 Dec 2026: "Workday needs to be lightning fast"): the
      // way that added the last choice on this site is tried first, so only
      // the first pick of a site pays for the ones that do not take there.
      if (!folder && pickWay() && pickWay() !== 'enter') {
        const w = pickWay();
        const target = w === 'leaf'
          ? (match.closest('[role="option"]') || match).querySelector('[data-automation-id="promptLeafNode"]')
          : w === 'click' ? ((match.matches && match.matches(sel('promptOption'))) ? match : (q(sel('promptOption'), match.closest('[role="option"]') || match) || match)) : match;
        if (target) {
          if (w === 'choose') await choose(target); else await humanClick(target);
          if (await waitFor(added, 1200, 60)) { await done(); return true; }
        }
        if (added()) { await done(); return true; }
      }
      if (!folder) {
        const at = options.indexOf(match);
        for (let i = 0; i < at; i++) { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true, cancelable: true })); await sleep(20); }
        pressEnter(input);
        if (await waitFor(added, 1000, 60)) { learnWay('enter'); await done(); return true; }
      }
      // A ticked radio is not a choice until Workday shows it as selected
      // (McKesson, 6 Dec 2026: the box ticked, no pill, the page refused to
      // save). The option's own text takes a click the way a person's does.
      // A folder ("Social Media") is opened by its click; the next round reads
      // what it holds.
      // A FOLDER THAT WAS AN ANSWER (Citi, 25 Dec 2026): "104 Job Board
      // (Taiwan)" looked like the "Job Board" folder, its click ticked it,
      // and it counted as done. A pill from a folder click counts only when
      // it is what was wanted; anything else is taken off again.
      if (folder) {
        chosenLabel = '';
        await choose(match); await sleep(200);
        if (fresh().length) {
          const want = (x) => !!wanted && (accept ? accept(wanted, x) : similarity(wanted, x) >= Math.min(min, 0.6));
          if (fresh().some(want)) { await done(); return true; }
          await dropWrong();
          opened.add(text(match));
        }
        continue;
      }
      // The list is redrawn by the arrow keys and Enter, and often twice over
      // (McKesson, 6 Dec 2026): the option is found again, on the page and
      // visible, right before the click.
      const fresh2 = promptChoices(input).filter((o) => o.isConnected && isVisible(o));
      const again = bestMatch(fresh2, chosenLabel || wanted, 0.85) || (match.isConnected ? match : null);
      if (again) match = again;
      const label = (match.matches && match.matches(sel('promptOption'))) ? match : (q(sel('promptOption'), match.closest('[role="option"]') || match) || match);
      await humanClick(label);
      if (await waitFor(added, 1200, 60)) { learnWay('click'); await done(); return true; }
      if (!label.isConnected || !isVisible(label)) { setNative(input, wanted); pressEnter(input); await sleep(600); continue; }
      await choose(match);
      if (await waitFor(added, 1200, 60)) { learnWay('choose'); await done(); return true; }
      const leaf = (match.closest('[role="option"]') || match).querySelector('[data-automation-id="promptLeafNode"]');
      if (leaf) { await humanClick(leaf); if (await waitFor(added, 1200, 60)) { learnWay('leaf'); await done(); return true; } }
    }
    await dropWrong();
    await done();
    return !!wanted && selectedItems(t).some((s) => same(s, 0.6));
  }

  // A pill is cleared as Workday says ("press delete to clear value"): its
  // own focus and the Delete key, then its DELETE_charm, then Backspace.
  async function removePill(pill) {
    const name = text(pill);
    const gone = () => !pill.isConnected || text(pill) !== name;
    const key = (k, code) => { for (const type of ['keydown', 'keyup']) pill.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, keyCode: code, which: code, bubbles: true, cancelable: true })); };
    try { pill.focus(); } catch (e) {}
    key('Delete', 46); await sleep(300);
    if (gone()) return true;
    const x = q('[data-automation-id="DELETE_charm"], [data-automation-id*="DELETE" i]', pill);
    if (x) { for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) x.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window })); await sleep(300); }
    if (gone()) return true;
    try { pill.focus(); } catch (e) {}
    key('Backspace', 8); await sleep(300);
    return gone();
  }

  /** Takes off every selected pill that keep() rejects (a wrong school left from before). */
  async function unpick(t, keep) {
    for (const pill of pills(t)) {
      const name = text(pill);
      if (!name || keep(name)) continue;
      await removePill(pill);
    }
    return !selectedItems(t).some((n) => !keep(n));
  }

  const radios = (t) => qa('input[type="radio"], [role="radio"]', t);
  function optionLabel(input) {
    if (input.id) { try { const l = document.querySelector('label[for="' + CSS.escape(input.id) + '"]'); if (l) return text(l); } catch (e) {} }
    return text(input.closest('label')) || input.getAttribute('aria-label') || text(input.parentElement);
  }
  function radioValue(t) {
    const r = radios(t).find((x) => x.checked || x.getAttribute('aria-checked') === 'true');
    return r ? optionLabel(r) : '';
  }
  async function selectRadio(t, wanted) {
    let best = null, score = 0;
    for (const r of radios(t)) {
      const l = optionLabel(r);
      const s = wanted === 'decline' ? (DECLINE_RX.test(l) ? 1 : 0) : similarity(wanted, l);
      if (s > score) { score = s; best = r; }
    }
    if (!best || score < 0.6) return false;
    if (best.checked) return true;
    await humanClick(best);
    await sleep(80);
    // A hidden radio under a styled circle: pressed directly, then by its label.
    if (!best.checked && best.getAttribute('aria-checked') !== 'true') { try { best.click(); } catch (e) {} await sleep(80); }
    if (!best.checked && best.getAttribute('aria-checked') !== 'true' && best.id) {
      try { const l = document.querySelector('label[for="' + CSS.escape(best.id) + '"]'); if (l) { l.click(); await sleep(80); } } catch (e) {}
    }
    return radioValue(t) === optionLabel(best);
  }
  async function setCheckbox(t, on) {
    const box = t.matches('input[type="checkbox"], [role="checkbox"]') ? t : q('input[type="checkbox"], [role="checkbox"]', t);
    if (!box) return false;
    const isOn = () => box.checked || box.getAttribute('aria-checked') === 'true';
    if (isOn() === !!on) return true;
    // THE TERMS BOX (McKesson, 6 Dec 2026): after going back through the
    // pages it showed unticked while Workday still held it as ticked, so
    // one click only unticked it in Workday's eyes and 80 ms was too soon
    // to read it. Each try now waits for the box to settle, then the
    // native click is tried, and a tick only counts once it holds.
    const settled = async () => {
      for (let i = 0; i < 8; i++) { if (isOn() === !!on) break; await sleep(100); }
      if (isOn() !== !!on) return false;
      await sleep(400);
      return isOn() === !!on;
    };
    for (const how of ['human', 'native', 'human']) {
      if (how === 'human') await humanClick(box);
      else { try { box.focus(); box.click(); } catch (e) {} }
      if (await settled()) return true;
    }
    return isOn() === !!on;
  }
  async function checkInGroup(t, wanted) {
    const scored = qa('input[type="checkbox"], [role="checkbox"]', t)
      .map((b) => { const l = optionLabel(b); return { b, s: wanted === 'decline' ? (DECLINE_RX.test(l) ? 1 : 0) : similarity(wanted, l) }; })
      .sort((a, b) => b.s - a.s);
    if (!scored[0] || scored[0].s < 0.5) return false;
    return setCheckbox(scored[0].b, true);
  }

  async function typeDigits(el, digits) {
    for (const ch of String(digits)) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, code: 'Digit' + ch, keyCode: 48 + Number(ch), bubbles: true, cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: ch, code: 'Digit' + ch, keyCode: 48 + Number(ch), charCode: 48 + Number(ch), bubbles: true, cancelable: true }));
      try { el.dispatchEvent(new InputEvent('beforeinput', { data: ch, inputType: 'insertText', bubbles: true, cancelable: true })); } catch (e) {}
      el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, code: 'Digit' + ch, bubbles: true }));
      await sleep(30);
    }
  }
  /**
   * Whatever a date box already holds ("12/" from an earlier try, the
   * text behind "Invalid Date") is selected and cleared first: digits
   * typed after it are added to it, and the date stays invalid.
   */
  function clearBox(el) {
    if (!String(el.value || '')) return;
    try { el.select(); } catch (e) {}
    setNative(el, '');
  }
  /** One date box: digits as keystrokes, then the value setter if they did not take. */
  async function setSegment(seg, value) {
    const clean = () => String(seg.value || seg.getAttribute('aria-valuenow') || '').replace(/^0+/, '');
    const want = String(value).replace(/^0+/, '');
    if (clean() === want) return true;
    await humanClick(seg);
    clearBox(seg);
    await typeDigits(seg, value);
    if (clean() !== want) setNative(seg, String(value));
    await sleep(60);
    return clean() === want;
  }
  /**
   * A date in one box (MM/YYYY): the digits only, as a person types them
   * ("012023"). Typing the slash is what Workday rejects ("Invalid Date:
   * 12/"). Only a box that took no keystrokes gets the whole date written
   * in, slash included, as its value.
   */
  async function setSingleDate(t, parts) {
    const el = inputIn(t);
    if (!el || el.disabled || el.readOnly) return false;
    const digits = parts.join('');
    const has = () => String(el.value || '').replace(/\D/g, '') === digits;
    if (has()) return true;
    await humanClick(el);
    clearBox(el);
    await typeDigits(el, digits);
    await sleep(60);
    if (!has()) { clearBox(el); setNative(el, parts.join('/')); }
    blur(el);
    await sleep(40);
    return has();
  }
  /** `ymd` is "YYYY", "YYYY-MM" or "YYYY-MM-DD". */
  async function setDate(t, ymd) {
    const [y, m, d] = String(ymd).split('-');
    const month = q(sel('dateMonth'), t), day = q(sel('dateDay'), t), year = q(sel('dateYear'), t);
    if (!month && !year) {
      const native = q('input[type="date"], input[type="month"]', t) || (t.matches && t.matches('input[type="date"], input[type="month"]') ? t : null);
      if (native) return setText(native, native.type === 'month' ? [y, m].filter(Boolean).join('-') : [y, m, d].filter(Boolean).join('-'));
      return setSingleDate(t, [m, d, y].filter(Boolean));
    }
    let ok = true;
    if (month && m) ok = (await setSegment(month, m)) && ok;
    if (day && d) ok = (await setSegment(day, d)) && ok;
    if (year && y) ok = (await setSegment(year, y)) && ok;
    if (year) blur(year);
    return ok;
  }
  function dateValue(t) {
    const y = (q(sel('dateYear'), t) || {}).value || '';
    const m = (q(sel('dateMonth'), t) || {}).value || '';
    return [y, m].filter(Boolean).join('-');
  }

  /** Workday's own complaint under one field ("Invalid Date", "Enter a valid format"). */
  const fieldErrors = (c) => qa(sel('errorMessage'), c).filter(isVisible).map(text).filter(Boolean);

  const uploadedNames = (root) => qa(sel('fileUploaded'), root).filter(isVisible).map(text);
  function fileFrom(f) {
    const bin = atob(String(f.base64).split(',').pop());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const type = f.mime || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    return new File([bytes], f.name, { type, lastModified: Date.now() });
  }
  async function uploadFile(input, f) {
    const file = fileFrom(f);
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    // The whole name (6 Dec 2026): your CV and letter both start
    // "Maxmilliam_Okafor_…", so 12 letters took one for the other.
    const stem = file.name.replace(/\.[a-z]+$/i, '').toLowerCase();
    // The file's name shown anywhere in its section counts as uploaded
    // (the newer design does not use the old "upload successful" names).
    const area = input.closest('[data-fkit-id], section, fieldset, [data-automation-id^="formField-"]') || document.body;
    return !!(await waitFor(() => uploadedNames().some((n) => n.toLowerCase().includes(stem))
      || (area !== document.body && text(area).toLowerCase().includes(stem)), 20000, 250));
  }

  function readValue(c) {
    switch (kindOf(c)) {
      case 'text': case 'textarea': return (inputIn(c) || {}).value || '';
      case 'dropdown': return dropdownValue(c);
      case 'multiselect': return selectedItems(c).join(', ');
      case 'radio': return radioValue(c);
      case 'checkbox': { const b = q('input[type="checkbox"], [role="checkbox"]', c) || c; return b.checked || b.getAttribute('aria-checked') === 'true' ? 'true' : ''; }
      case 'checkboxGroup': return qa('input[type="checkbox"], [role="checkbox"]', c).filter((b) => b.checked || b.getAttribute('aria-checked') === 'true').map(optionLabel).join(', ');
      case 'date': return dateValue(c);
      case 'file': return uploadedNames(c.parentElement || c).join(', ');
      default: return '';
    }
  }
  async function optionsOf(c) {
    switch (kindOf(c)) {
      case 'dropdown': return dropdownOptions(c);
      case 'radio': return radios(c).map(optionLabel);
      case 'checkboxGroup': return qa('input[type="checkbox"], [role="checkbox"]', c).map(optionLabel);
      case 'checkbox': return ['Yes', 'No'];
      default: return [];
    }
  }
  async function writeValue(c, answer) {
    switch (kindOf(c)) {
      case 'text': case 'textarea': return setText(c, answer);
      case 'dropdown': return selectDropdown(c, answer);
      case 'multiselect': return multiselectPick(c, answer);
      case 'radio': return selectRadio(c, answer);
      case 'checkbox': return setCheckbox(c, /^(true|yes|y|1|checked|ja|oui|sí|si|sim|sì)$/i.test(String(answer).trim()));
      case 'checkboxGroup': return checkInGroup(c, answer);
      case 'date': return setDate(c, answer);
      default: return false;
    }
  }

  // Exposed for the page steps (workday-steps.js) and the tests.
  global.JGWorkdayDom = {
    AID, IDS, anyOf, sel, LABEL, STEP, SUBMIT_RX, NEXT_RX, ADD_RX, DELETE_RX, MANUAL_RX, DECLINE_RX, SENSITIVE_RX,
    sleep, qa, q, text, isVisible, byAid, anyAid, waitFor, waitStable, containerOf, labelOf, isRequired, field,
    humanClick, clickFilterOf, buttonByText, norm, similarity, bestMatch,
    kindOf, setText, selectDropdown, dropdownValue, dropdownOptions, multiselectPick, selectedItems, promptChoices, choiceBox, editedByYou,
    unpick, selectRadio, radioValue, setCheckbox, checkInGroup, setDate, dateValue, fieldErrors, uploadedNames, uploadFile,
    readValue, optionsOf, writeValue, removePill, C,
  };
})(typeof window !== 'undefined' ? window : globalThis);
