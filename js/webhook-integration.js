/**
 * Webhook Integration for Make.com and LeadConnector
 * Captures form submissions and sends to both webhooks with retry logic
 */

// Submissions go through our server-side proxy (/api/lead-submit), which enforces
// spam checks (honeypot, timing, reCAPTCHA, disposable-email, rate limit) and
// forwards to Make.com / LeadConnector. The webhook URLs are no longer exposed
// in the browser bundle.
const LEAD_ENDPOINT = '/api/lead-submit';
const WEBHOOKS = { proxy: LEAD_ENDPOINT };

// Form ID generation for LeadConnector workflow conditions
// Generate unique form IDs for each submission
function generateFormId(formType) {
  const prefix = {
    contact: 'contact',
    newsletter: 'newsletter',
    caseStudy: 'casestudy'
  }[formType] || 'form';

  return `${prefix}_${generateUniqueId()}`;
}

// Configuration
const CONFIG = {
  maxRetries: 3,
  retryDelay: 1000, // ms
  timeout: 5000, // ms
  successMessageDuration: 5000 // ms
};

/**
 * Send data to a webhook with retry logic
 */
async function sendToWebhook(url, data, retries = 0) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CONFIG.timeout);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return { success: true, status: response.status };
  } catch (error) {
    console.error(`Webhook error (attempt ${retries + 1}):`, error);

    // Retry logic
    if (retries < CONFIG.maxRetries) {
      await new Promise(resolve => setTimeout(resolve, CONFIG.retryDelay * (retries + 1)));
      return sendToWebhook(url, data, retries + 1);
    }

    throw error;
  }
}

/**
 * Detect form type based on form element
 */
function detectFormType(formElement) {
  const formId = formElement.id || '';
  const formName = formElement.name || '';

  if (formId.includes('newsletter') || formName.includes('Newsletter')) {
    return 'newsletter';
  } else if (formId.includes('case-study') || formName.includes('case-study')) {
    return 'caseStudy';
  } else if (formId === 'email-form' || formName.includes('contact')) {
    return 'contact';
  }

  return 'contact'; // Default to contact
}

/**
 * Prepare form data in Webflow webhook format
 */
function prepareFormData(formElement) {
  const formData = new FormData(formElement);
  const data = {};

  for (let [key, value] of formData.entries()) {
    // Skip honeypot field
    if (key === 'website') {
      continue;
    }

    const input = formElement.querySelector(`[name="${key}"]`);

    if (input && input.type === 'checkbox') {
      if (!data.hasOwnProperty(key)) {
        data[key] = input.checked ? 'true' : 'false';
      }
    } else if (value) {
      data[key] = value;
    }
  }

  // Get form metadata from data attributes or use defaults
  const pageUrl = window.location.href;
  const publishedPath = window.location.pathname;
  const formName = formElement.dataset.name || formElement.name || formElement.id || 'Email Form';

  // Get Webflow IDs from data attributes (Webflow adds these)
  const siteId = formElement.dataset.wfSite || '688cca40da41a37b7554f7ae';
  const pageId = formElement.dataset.wfPageId || '688cca40da41a37b7554f8c3';
  const formElementId = formElement.dataset.wfElementId || formElement.id;
  
  // Detect form type and generate unique formId
  const formType = detectFormType(formElement);
  const formId = generateFormId(formType);

  const payload = {
    formId: formId,
    data: data,
    name: formName,
    siteId: siteId,
    submittedAt: new Date().toISOString(),
    id: generateUniqueId(),
    formElementId: formElementId,
    pageId: pageId,
    publishedPath: publishedPath,
    pageUrl: pageUrl,
    schema: []
  };

  return payload;
}

/**
 * Generate unique ID for submissions
 */
function generateUniqueId() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

/**
 * Show success message
 */
function showSuccessMessage(formElement) {
  // Find the Webflow success div
  const successDiv = formElement.parentElement?.querySelector('.w-form-done');
  if (successDiv) {
    successDiv.style.display = 'block';
    const feedback = successDiv.querySelector('[data-hank-feedback]');
    if (feedback && window.__hankLastSubmissionId) {
      // Keep the thank-you box open so they can answer the follow-up question.
      setupThankYouQuestion(feedback, window.__hankLastSubmissionId);
      return;
    }
    if (feedback) feedback.style.display = 'none';
    setTimeout(() => {
      successDiv.style.display = 'none';
    }, CONFIG.successMessageDuration);
  }
}

/**
 * Thank-you question: "What almost stopped you from reaching out?"
 * Answers are added to the same contact submission (admin panel).
 */
function setupThankYouQuestion(box, submissionId) {
  box.style.display = 'block';
  const input = box.querySelector('textarea');
  const button = box.querySelector('button');
  const done = box.querySelector('[data-hank-feedback-done]');
  if (!input || !button || button.dataset.wired) return;
  button.dataset.wired = '1';
  button.addEventListener('click', async (ev) => {
    ev.preventDefault();
    const answer = input.value.trim();
    if (!answer) { input.focus(); return; }
    button.disabled = true;
    try {
      await fetch('/api/contact/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback_for: submissionId, feedback: answer })
      });
    } catch (e) {}
    (window.dataLayer = window.dataLayer || []).push({ event: 'thankyou_feedback' });
    input.style.display = 'none';
    button.style.display = 'none';
    if (done) done.style.display = 'block';
  });
}

/**
 * Show error message
 */
function showErrorMessage(formElement) {
  // Find the Webflow error div
  const errorDiv = formElement.parentElement?.querySelector('.w-form-fail');
  if (errorDiv) {
    errorDiv.style.display = 'block';
    setTimeout(() => {
      errorDiv.style.display = 'none';
    }, CONFIG.successMessageDuration);
  }
}

/**
 * Verify reCAPTCHA token
 */
async function verifyRecaptcha(token) {
  try {
    // Note: Server-side verification is recommended for production
    // This is a client-side check to ensure token exists
    if (!token || token.length === 0) {
      throw new Error('reCAPTCHA verification failed');
    }
    return true;
  } catch (error) {
    console.error('reCAPTCHA error:', error);
    return false;
  }
}

/**
 * Check honeypot field (spam protection)
 */
function checkHoneypot(formElement) {
  const honeypot = formElement.querySelector('input[name="website"]');
  if (honeypot && honeypot.value.trim() !== '') {
    // Honeypot was filled - likely a bot
    console.warn('Honeypot triggered - spam submission detected');
    return false;
  }
  return true;
}

/**
 * Handle form submission
 */
async function handleFormSubmit(e) {
  e.preventDefault();
  e.stopPropagation();

  const formElement = e.target;

  // Honeypot check
  if (!checkHoneypot(formElement)) {
    // Silently fail - don't reveal that we caught a bot
    showSuccessMessage(formElement);
    formElement.reset();
    return;
  }

  // Check reCAPTCHA if present.
  // grecaptcha is loaded async+defer from google.com, so it is undefined while
  // the script is still in flight and stays undefined whenever an ad blocker or
  // privacy extension blocks it. Referencing it bare threw a ReferenceError out
  // of this async handler before the try block below, after preventDefault had
  // already run - so the contact form silently did nothing: no webhook, no
  // error message. Only this form has a widget, which is why every other form
  // on the site kept working.
  // The server re-verifies and forwards regardless (see api/lead-submit.js), so
  // an unavailable widget must never block the submit.
  let recaptchaToken = '';
  const recaptchaElement = formElement.querySelector('.g-recaptcha');
  if (recaptchaElement && typeof grecaptcha !== 'undefined') {
    let widgetReady = true;
    try {
      recaptchaToken = grecaptcha.getResponse() || '';
    } catch (err) {
      // Thrown when no widget has rendered yet ("No reCAPTCHA clients exist").
      widgetReady = false;
      console.warn('reCAPTCHA not rendered; submitting without a token', err);
    }
    // Only block when the widget is genuinely there and the user skipped it.
    if (widgetReady && !recaptchaToken) {
      alert('Please complete the reCAPTCHA verification');
      return;
    }
  }

  const fullPayload = prepareFormData(formElement);

  console.log('Form submitted:', {
    formId: formElement.id,
    formName: formElement.name,
    payload: fullPayload
  });

  // Disable submit button
  const submitButton = formElement.querySelector('[type="submit"]');
  const originalButtonText = submitButton?.value;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.value = 'Sending...';
  }

  try {
    // Store contact submission in Supabase if it's a contact form
    const formType = detectFormType(formElement);
    if (formType === 'contact') {
      await storeContactSubmission(fullPayload.data, { pageUrl: fullPayload.pageUrl });
    }

    // Send to our server-side proxy. Spam checks (honeypot, timing, reCAPTCHA,
    // disposable email, rate limit) are enforced there — a bot can't skip them.
    const honeypotEl = formElement.querySelector('input[name="website"]');
    const leadResp = await sendToWebhook(LEAD_ENDPOINT, {
      payload: fullPayload,
      honeypot: honeypotEl ? honeypotEl.value : '',
      elapsedMs: Date.now() - (Number(formElement.dataset.loadTs) || 0),
      recaptchaToken
    });

    if (leadResp && leadResp.success) {
      console.log(' Form data sent to webhooks successfully');
      showSuccessMessage(formElement);

      // Reset form and reCAPTCHA
      formElement.reset();
      if (typeof grecaptcha !== 'undefined' && recaptchaElement) {
        grecaptcha.reset();
      }
    } else {
      throw new Error(`Both webhooks failed`);
    }
  } catch (error) {
    console.error('❌ Webhook error:', error);
    showErrorMessage(formElement);
  } finally {
    // Re-enable submit button
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.value = originalButtonText;
    }
  }
}

/**
 * Initialize webhook integration
 */
function initWebhookIntegration() {
  // Find all forms that need webhook integration
  // Target contact form and all newsletter forms with various naming patterns
  const forms = document.querySelectorAll(
    '#email-form, form[name*="wf-form"], form[id*="wf-form"], form[id*="contact"], form[id*="newsletter"], form[name*="Newsletter"], form[name*="subscribe"]'
  );

  console.log(`Initializing webhook integration for ${forms.length} form(s)`);

  forms.forEach(form => {
    // Skip if already has listener (check for our custom attribute)
    if (form.hasAttribute('data-webhook-attached')) {
      return;
    }
    
    // Add marker to prevent duplicate listeners
    form.setAttribute('data-webhook-attached', 'true');

    // Spam protection: inject a hidden honeypot field + record page-load time.
    // Bots that auto-fill every field trip the honeypot; instant submits trip the timer.
    if (!form.querySelector('input[name="website"]')) {
      const hp = document.createElement('input');
      hp.type = 'text';
      hp.name = 'website';
      hp.tabIndex = -1;
      hp.setAttribute('autocomplete', 'off');
      hp.setAttribute('aria-hidden', 'true');
      hp.style.cssText = 'position:absolute!important;left:-9999px!important;top:auto;width:1px;height:1px;opacity:0;pointer-events:none;';
      form.appendChild(hp);
    }
    form.dataset.loadTs = String(Date.now());

    // Add listener
    form.addEventListener('submit', handleFormSubmit);
    console.log(`Webhook integration attached to form: ${form.id || form.name}`);
  });
}

/**
 * Test webhook connectivity
 */
async function testWebhooks() {
  console.log('Testing webhooks...');

  const testData = {
    test: true,
    timestamp: new Date().toISOString(),
    message: 'Testing webhook connectivity'
  };

  for (const [name, url] of Object.entries(WEBHOOKS)) {
    try {
      const result = await sendToWebhook(url, testData, 0);
      console.log(`✅ ${name.toUpperCase()} endpoint: Connected (${result.status})`);
    } catch (error) {
      console.error(`❌ ${name.toUpperCase()} endpoint: Failed - ${error.message}`);
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWebhookIntegration);
} else {
  initWebhookIntegration();
}

/**
 * Store contact form submission via API
 */
async function storeContactSubmission(formData, metadata = {}) {
  try {
    const submissionData = {
      name: formData['Full-Name'] || '',
      email: formData['Email'] || '',
      phone: formData['Your phone'] || '',
      address: formData['Property Address'] || '',
      message: formData['Message'] || '',
      recaptcha_token: formData['g-recaptcha-response'] || '',
      page_url: metadata.pageUrl || window.location.href,
      submitted_at: new Date().toISOString()
    };

    const response = await fetch('/api/contact/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(submissionData)
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('API submission error:', errorData);
      return false;
    }

    console.log('✅ Contact submission stored');
    try {
      const body = await response.json();
      if (body && body.data && body.data.id) window.__hankLastSubmissionId = body.data.id;
    } catch (e) {}
    return true;
  } catch (error) {
    console.error('Error storing contact submission:', error);
    return false;
  }
}

window.webhookIntegration = {
  testWebhooks,
  sendToWebhook,
  WEBHOOKS,
  CONFIG,
  storeContactSubmission
};

console.log('Webhook integration loaded. Run testWebhooks() to verify connectivity.');
