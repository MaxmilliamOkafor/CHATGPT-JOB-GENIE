/**
 * Job Genie - your search list
 *
 * The job titles and places you search every day, in one place, so the
 * Daily Job Search page and "Apply for me" search for the same jobs.
 * Applied once over the saved search; after that your edits are kept and
 * "Load my saved list" brings this back.
 *
 * window.MySearchList / self.MySearchList
 */
(function (root) {
  'use strict';
  const TITLES = 'Risk Analyst, Risk Manager, GRC, GRC Analyst, IT Risk Analyst, Cyber Risk, Cyber GRC, Operational Risk, Operational Resilience, ICT Risk, Model Risk, Model Governance, AI Governance, AI Risk, AI Compliance, Responsible AI, AI Assurance, AI Policy, AI Auditor, EU AI Act, ISO 42001, DORA, NIS2, Business Continuity, Third Party Risk, TPRM, Vendor Risk, Supplier Risk, Outsourcing Risk, Compliance Analyst, Compliance Manager, Compliance Officer, Regulatory Compliance, Regulatory Technology, RegTech, Regulatory Reporting, Security Compliance, Security Governance, Information Security Officer, ISMS, ISO 27001, SOC 2, Security Awareness, Trust and Safety, IT Governance, IT Audit, IT Auditor, Internal Audit, Controls Analyst, Controls Testing, SOX, Assurance, AML, KYC, Financial Crime, Sanctions, Transaction Monitoring, Fraud Analyst, Fraud Strategy, Payments Risk, Screening Analyst, Data Governance, Data Steward, Data Quality Analyst, Data Protection Officer, DPO, Data Privacy Analyst, Privacy Analyst, Privacy Program Manager, Records Management, Master Data, CSRD, ESG Reporting, Cloud Governance, Cloud Compliance, FinOps Analyst, Business Analyst, Business Systems Analyst, Systems Analyst, Business Process Analyst, Process Improvement, Reporting Analyst, SQL Analyst, Operations Analyst, Business Operations, Operations Specialist, Operations Manager, IT Operations Manager, Product Operations, Revenue Operations, Customer Success Operations, Service Delivery, Service Delivery Manager, IT Service Manager, Incident Manager, Problem Manager, Change Manager, Change Analyst, Transformation Manager, Project Manager, IT Project Manager, Program Manager, Programme Manager, Technical Program Manager, Project Coordinator, PMO Analyst, PMO Lead, Scrum Master, Delivery Manager, Product Owner, Product Manager, Customer Success Manager, Technical Customer Success, Technical Account Manager, Account Manager, Client Manager, Client Services Manager, Partner Manager, Onboarding Specialist, Onboarding Manager, Customer Onboarding, Implementation Specialist, Implementation Consultant, Implementation Manager, Functional Consultant, Technology Consultant, Solutions Consultant, Presales Consultant, Solutions Engineer, Sales Engineer, Value Engineer, Enablement Manager, AI Adoption, Digital Adoption, Advisory, Risikomanagement, Risikomanager, Informationssicherheit, Informationssicherheitsbeauftragter, Datenschutz, Datenschutzbeauftragter, IT-Revisor, Interne Revision, Regulatorik, Projektleiter, Projektmanager, IT-Berater, Berater, Prozessmanager, Anforderungsmanager, Kundenbetreuer, Governance Spezialist, Analyste Risques, Chef de Projet, Conformité, Gestion des Risques, Consultant Fonctionnel';
  // "Remote" is the Remote box, so it is not repeated as a place.
  const PLACES = 'London, Manchester, Edinburgh, Cambridge, Oxford, Bristol, Leeds, Birmingham, Glasgow, Reading, Belfast, Milton Keynes, Zurich, Zürich, Geneva, Genève, Basel, Zug, Lausanne, Bern, Berlin, Munich, München, Frankfurt, Hamburg, Cologne, Köln, Düsseldorf, Stuttgart, Amsterdam, Rotterdam, The Hague, Eindhoven, Dublin, Luxembourg, Brussels, Paris, Stockholm, Copenhagen, Oslo, Helsinki, Vienna, Wien, Barcelona, Madrid, Lisbon, Milan, Warsaw, Kraków, Prague, Tallinn, Vilnius, Hybrid, Remote Europe, Remote UK';
  const K = { settings: 'dailyJobSearchSettings', preset: 'dailyJobSearchPreset', applied: 'dailyJobSearchMyListV1' };

  /** Put the list in the saved search, once. Returns the saved search. */
  async function applyOnce() {
    const got = await chrome.storage.local.get([K.settings, K.preset, K.applied]);
    if (got[K.applied]) return got[K.settings] || null;
    const next = Object.assign({}, got[K.settings] || {}, { keywords: TITLES, extraLocations: PLACES, scopes: ['remote', 'any'] });
    const write = { [K.settings]: next, [K.preset]: { keywords: TITLES, extraLocations: PLACES }, [K.applied]: true };
    if (got[K.preset]) write[K.preset + 'Backup'] = got[K.preset];
    await chrome.storage.local.set(write);
    return next;
  }

  // "PAST 24 HOURS" HID MOST OF THE JOBS. A posting a company put up two
  // days ago is still open and still new to you, and the one-day window
  // dropped it. The old default moves to the past week, once; a window you
  // picked yourself is kept, and you can still choose 24 hours.
  async function widenWindowOnce() {
    const got = await chrome.storage.local.get([K.settings]);
    const cur = got[K.settings];
    if (!cur || (cur.windowWidenedV1 && cur.levelSetV1 && cur.engineSetV1 && cur.workdaySetV1)) return cur || null;
    const next = Object.assign({}, cur);
    if (!cur.windowWidenedV1) {
      next.windowWidenedV1 = true;
      if (!next.time || next.time === '24hours') next.time = 'week';
    }
    // Intern and junior/graduate jobs are well below your level and read
    // as overqualified: left out by default, once. Untick them on the page
    // to see them again.
    if (!cur.levelSetV1) {
      next.levelSetV1 = true;
      const lv = Array.isArray(next.excludeSeniority) ? next.excludeSeniority.slice() : [];
      for (const k of ['intern', 'junior']) if (lv.indexOf(k) === -1) lv.push(k);
      next.excludeSeniority = lv;
    }
    // DuckDuckGo for your searches, as you chose, once. Pick another
    // engine on the page and it stays.
    if (!cur.engineSetV1) {
      next.engineSetV1 = true;
      next.engine = 'duckduckgo';
    }
    // Workday searched too, once: most of the large employers you listed
    // post there. Untick it on the page and it stays off.
    if (!cur.workdaySetV1) {
      next.workdaySetV1 = true;
      const pl = Array.isArray(next.platforms) && next.platforms.length ? next.platforms.slice() : ['greenhouse', 'lever', 'ashby', 'rippling'];
      if (pl.indexOf('workday') === -1) pl.push('workday');
      next.platforms = pl;
    }
    await chrome.storage.local.set({ [K.settings]: next });
    return next;
  }

  root.MySearchList = { TITLES, PLACES, applyOnce, widenWindowOnce, KEYS: K };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MySearchList;
})(typeof self !== 'undefined' ? self : globalThis);
