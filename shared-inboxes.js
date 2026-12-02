/**
 * Job Genie - Shared inboxes a follow-up never goes to
 *
 * A note about your application sent to billing@, support@ or all-staff@
 * is read by the wrong people, forwarded as spam, and teaches the
 * employer's mail filter that you send junk. It goes to a person, or to
 * an inbox the employer runs for hiring (careers@, jobs@, recruiting@,
 * talent@, hr@, people@).
 *
 * The list is the address's first word: "support", "support-eu" and
 * "support.uk" are all support. A hiring word anywhere in it wins
 * ("sales.recruiting@" is a recruiting inbox). Short codes count only
 * as the whole address: "ar@" is accounts, "ar.smith@" is a person.
 *
 * globalThis.SharedInboxes = { isShared, isHiring, why }
 */
(function (root) {
  'use strict';

  // Inboxes for hiring: always allowed.
  const HIRING = new Set(['careers', 'career', 'jobs', 'job', 'recruiting', 'recruitment', 'recruit', 'recruiter', 'recruiters',
    'talent', 'talentacquisition', 'ta', 'hr', 'humanresources', 'people', 'peopleops', 'hiring', 'apply', 'applications',
    'application', 'resumes', 'resume', 'cv', 'cvs', 'internships', 'internship', 'graduates', 'graduate', 'earlycareers', 'campus']);

  // [the group a person would recognise, its first words]
  const GROUPS = [
    ['an address nobody reads', ['noreply', 'donotreply', 'dontreply', 'mailerdaemon', 'mailer', 'daemon', 'postmaster', 'bounce', 'bounces',
      'unsubscribe', 'subscribe', 'notifications', 'notification', 'notify', 'alerts', 'alert', 'updates', 'automated', 'system', 'robot']],
    ['the support desk', ['support', 'help', 'helpdesk', 'servicedesk', 'service', 'services', 'customerservice', 'customerservices',
      'customercare', 'care', 'success', 'customersuccess', 'cs', 'feedback', 'complaints', 'complaint', 'enquiry', 'faq']],
    ['money and buying', ['billing', 'invoice', 'invoices', 'invoicing', 'accounts', 'accountspayable', 'accountsreceivable', 'ap', 'ar',
      'payments', 'payment', 'finance', 'accounting', 'tax', 'procurement', 'purchasing', 'vendors', 'vendor', 'suppliers', 'supplier', 'payroll']],
    ['legal, privacy or security', ['legal', 'compliance', 'privacy', 'dpo', 'gdpr', 'dataprotection', 'security', 'infosec', 'soc', 'cert',
      'trust', 'abuse', 'fraud', 'ethics', 'whistleblowing', 'counsel']],
    ['accessibility requests', ['accessibility', 'accessible', 'accommodation', 'accommodations', 'accomodations', 'disability', 'ada', 'a11y']],
    ['press, marketing or sales', ['press', 'media', 'pr', 'news', 'newsroom', 'newsletter', 'marketing', 'sales', 'partners', 'partner',
      'partnerships', 'affiliates', 'affiliate', 'investors', 'investor', 'ir', 'events', 'event', 'sponsorship', 'sponsors', 'social',
      'community', 'advertising', 'ads', 'bizdev', 'business']],
    ['orders and deliveries', ['orders', 'order', 'shop', 'store', 'returns', 'shipping', 'delivery', 'deliveries', 'logistics',
      'bookings', 'booking', 'reservations', 'reservation', 'tickets', 'ticket']],
    ['the whole company', ['all', 'allstaff', 'everyone', 'staff', 'employees', 'company', 'office', 'reception', 'facilities', 'frontdesk']],
    ['IT and systems', ['admin', 'administrator', 'root', 'sysadmin', 'webmaster', 'hostmaster', 'it', 'ithelp', 'devops', 'ops', 'noc',
      'dns', 'domains', 'ssl', 'licensing', 'licenses']],
  ];
  const GROUP_OF = new Map();
  for (const [label, words] of GROUPS) for (const w of words) GROUP_OF.set(w, label);

  function words(email) {
    const local = String(email || '').toLowerCase().trim().split('@')[0].replace(/\+.*$/, '');
    return { joined: local.replace(/[._-]+/g, ''), parts: local.split(/[._-]+/).filter(Boolean) };
  }

  /** A hiring inbox: careers@, jobs@, recruiting@, talent@, hr@, people@... */
  function isHiring(email) {
    const w = words(email);
    return HIRING.has(w.joined) || w.parts.some((p) => HIRING.has(p));
  }

  /** Which kind of shared inbox this is, or '' for a person or a hiring inbox. */
  function why(email) {
    if (!/@/.test(String(email || ''))) return '';
    if (isHiring(email)) return '';
    const w = words(email);
    // A short code is only the whole address: "ar@" is accounts, but
    // "ar.smith@" is a person.
    const first = w.parts[0] || '';
    return GROUP_OF.get(w.joined) || (w.parts.length > 1 && first.length >= 4 ? GROUP_OF.get(first) || '' : '');
  }

  function isShared(email) { return !!why(email); }

  const api = { isShared, isHiring, why };
  root.SharedInboxes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
