/*
 * Hank Robotics conversion and AI-visit tracking for Google Analytics 4.
 * GA4 (G-LQWP6DPEV3) is loaded by Google Tag Manager; this file only sends events.
 *
 * Events:
 *   phone_click     click on any tel: link            (key event)
 *   email_click     click on any mailto: link
 *   whatsapp_click  click on a WhatsApp link           (key event)
 *   generate_lead   a lead saved by the site's API: contact form, cost
 *                   calculator or Hank AI chat, with lead_source (key event)
 *   form_submit     any other form submit; newsletter_signup for subscribes
 *   ai_referral     visit that came from an AI assistant (ChatGPT, Perplexity,
 *                   Gemini, Copilot, Claude...), once per session, with ai_source
 */
(function () {
  'use strict';

  function send(name, params) {
    try {
      params = params || {};
      params.page_path = location.pathname;
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, params);
      } else {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push(Object.assign({ event: name }, params));
      }
    } catch (e) { /* never break the page */ }
  }

  // AI assistant visits
  var AI_SOURCES = [
    ['chatgpt', /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$|(^|\.)openai\.com$/],
    ['perplexity', /(^|\.)perplexity\.ai$/],
    ['gemini', /(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/],
    ['copilot', /(^|\.)copilot\.microsoft\.com$|(^|\.)copilot\.cloud\.microsoft$|(^|\.)edgeservices\.bing\.com$/],
    ['claude', /(^|\.)claude\.ai$/],
    ['meta_ai', /(^|\.)meta\.ai$/],
    ['you', /(^|\.)you\.com$/],
    ['poe', /(^|\.)poe\.com$/],
    ['deepseek', /(^|\.)deepseek\.com$/],
    ['grok', /(^|\.)grok\.com$|(^|\.)x\.ai$/]
  ];

  function aiSourceFrom(value, allowPrefix) {
    if (!value) return '';
    var host = String(value).toLowerCase();
    try { if (host.indexOf('://') > -1) host = new URL(host).hostname; } catch (e) {}
    for (var i = 0; i < AI_SOURCES.length; i++) {
      if (AI_SOURCES[i][1].test(host) || (allowPrefix && host.indexOf(AI_SOURCES[i][0]) === 0)) return AI_SOURCES[i][0];
    }
    return '';
  }

  try {
    var params = new URLSearchParams(location.search);
    var source = aiSourceFrom(params.get('utm_source'), true) || aiSourceFrom(document.referrer);
    if (source && !sessionStorage.getItem('hank_ai_ref')) {
      sessionStorage.setItem('hank_ai_ref', source);
      send('ai_referral', { ai_source: source, landing_page: location.pathname });
    }
  } catch (e) {}

  // Calls, emails, WhatsApp
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var text = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (/^tel:/i.test(href)) {
      send('phone_click', { phone_number: href.replace(/^tel:/i, ''), link_text: text });
    } else if (/^mailto:/i.test(href)) {
      send('email_click', { email: href.replace(/^mailto:/i, '').split('?')[0], link_text: text });
    } else if (/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(href)) {
      send('whatsapp_click', { link_text: text });
    }
  }, true);

  // Leads: counted only when the site's own lead API answers OK, so failed or
  // invalid submissions never count. Covers contact forms, the cost calculator
  // and the Hank AI chat lead capture.
  var LEAD_ENDPOINTS = [
    [/\/api\/contact\/submit/i, 'contact_form'],
    [/\/api\/property-cleaning-tools\/submit/i, 'cost_calculator'],
    [/\/api\/chat\/lead(\?|$)/i, 'hank_ai_chat']
  ];
  if (typeof window.fetch === 'function' && !window.__hankFetchTracked) {
    window.__hankFetchTracked = true;
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var p = origFetch.apply(this, arguments);
      if (method === 'POST') {
        for (var i = 0; i < LEAD_ENDPOINTS.length; i++) {
          if (LEAD_ENDPOINTS[i][0].test(url)) {
            var leadSource = LEAD_ENDPOINTS[i][1];
            p.then(function (res) {
              if (res && res.ok) send('generate_lead', { lead_source: leadSource });
            }).catch(function () {});
            break;
          }
        }
      }
      return p;
    };
  }

  // Every other form submit is logged as form_submit (not a key event)
  if (/^\/admin/i.test(location.pathname)) return;
  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var id = form.id || form.getAttribute('name') || form.getAttribute('data-name') || 'form';
    if (/search/i.test(id) || form.getAttribute('role') === 'search') return;
    send(/subscribe|newsletter/i.test(id) ? 'newsletter_signup' : 'form_submit', { form_id: id });
  }, true);
})();
