/*
 * Hank Robotics conversion and AI-visit tracking for Google Analytics 4.
 * GA4 (G-LQWP6DPEV3) is loaded by Google Tag Manager; this file only sends events.
 *
 * Events:
 *   phone_click     click on any tel: link            (key event)
 *   email_click     click on any mailto: link
 *   whatsapp_click  click on a WhatsApp link           (key event)
 *   chat_lead       the Hank AI chat saved a lead (key event)
 *
 * Contact forms (contact_form_submit) and the cost calculator (quote_* and
 * quote_complete) are already tracked by the "Hank - dataLayer events" tag in
 * Tag Manager (GTM-KQK26PKG), so this file does not count them again.
 *   ai_referral     visit that came from an AI assistant (ChatGPT, Perplexity,
 *                   Gemini, Copilot, Claude...), once per session, with ai_source
 */
(function () {
  'use strict';

  // GA4 is loaded once, by Tag Manager (GTM-KQK26PKG). Events go to the
  // dataLayer as custom events; the "CE - Hank leads" trigger forwards them to
  // GA4 through the "GA4 - Hank lead events" tag.
  var framed = false;
  try { framed = window.self !== window.top; } catch (e) { framed = true; }

  function send(name, params) {
    try {
      params = params || {};
      var target = window;
      if (framed) {
        // Inside the chat widget (/gpt.html on another page) no tags load,
        // so report through the page around it.
        try { target = window.parent; params.from_chat_widget = true; } catch (e) { return; }
      }
      params.page_path = target.location.pathname;
      target.dataLayer = target.dataLayer || [];
      target.dataLayer.push(Object.assign({ event: name }, params));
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

  // Hank AI chat leads: counted only when /api/chat/lead answers OK
  if (typeof window.fetch === 'function' && !window.__hankFetchTracked) {
    window.__hankFetchTracked = true;
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var p = origFetch.apply(this, arguments);
      if (method === 'POST' && /\/api\/chat\/lead(\?|$)/i.test(url)) {
        p.then(function (res) { if (res && res.ok) send('chat_lead', {}); }).catch(function () {});
      }
      return p;
    };
  }
})();
