// Quote Flow State Management
let currentStep = 1;
let currentFacadeStep = 1;
let currentRoofStep = 1;
let autocompleteInitialized = false;

// Load heavy third-party scripts only when they are needed (speed):
// Google Maps when someone starts typing an address, PDF libraries when
// someone downloads a quote.
const HANK_MAPS_SRC = 'https://maps.googleapis.com/maps/api/js?key=AIzaSyCtoM346Xm-ZO5WuaW_tVLsES1auomzu1g&libraries=places&callback=initAutocomplete';
const HANK_PDF_SRCS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'
];
const hankScriptLoads = {};
function loadScriptOnce(src) {
  if (!hankScriptLoads[src]) {
    hankScriptLoads[src] = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src="' + src + '"]');
      if (existing && existing.dataset.loaded === '1') return resolve();
      const s = existing || document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => { s.dataset.loaded = '1'; resolve(); };
      s.onerror = () => { delete hankScriptLoads[src]; reject(new Error('Failed to load ' + src)); };
      if (!existing) document.head.appendChild(s);
    });
  }
  return hankScriptLoads[src];
}
function ensureMaps() {
  if (typeof google !== 'undefined' && google.maps && google.maps.places) { initAutocomplete(); return; }
  loadScriptOnce(HANK_MAPS_SRC).catch((e) => console.error(e));
}
const HANK_QUOTE_TEMPLATE_SRC = '/js/quote-template.js';
function ensureQuoteTemplate() {
  return loadScriptOnce(HANK_QUOTE_TEMPLATE_SRC);
}
function ensurePdfLibs() {
  return Promise.all(HANK_PDF_SRCS.map(loadScriptOnce).concat(ensureQuoteTemplate()));
}


// Modal and Tab Management
function openToolModal() {
  // Fetch the quote template in the background so the preview opens instantly later.
  ensureQuoteTemplate().catch(() => {});
  document.getElementById('toolModal').classList.add('is-active');
  resetToSelection();
}

function resetToSelection() {
  const contents = document.querySelectorAll('.tab-content');
  contents.forEach(content => content.classList.remove('active'));
  document.getElementById('selection-screen').classList.add('active');
}

function startQuote(type) {
  const contents = document.querySelectorAll('.tab-content');
  contents.forEach(content => content.classList.remove('active'));
  
  if (type === 'window') {
    document.getElementById('tab-0').classList.add('active');
    resetQuoteFlow(0);
  } else if (type === 'facade') {
    document.getElementById('tab-1').classList.add('active');
    resetQuoteFlow(1);
  } else if (type === 'roof') {
    document.getElementById('tab-2').classList.add('active');
    resetQuoteFlow(2);
  }
}

function resetQuoteFlow(tabIndex) {
    if (tabIndex === 0) {
        currentStep = 1;
        document.querySelectorAll('#tab-0 .quote-step').forEach(step => step.classList.remove('active'));
        document.querySelector('#tab-0 .quote-step[data-step="1"]').classList.add('active');
        // Reset inputs
        document.getElementById('address-input').value = '';
        document.getElementById('floors-input').value = '';
        document.getElementById('building-type').value = '';
        document.getElementById('estimate-method').value = '';
        document.getElementById('window-count-input').value = '';
        document.getElementById('sqft-input').value = '';
        document.querySelectorAll('#tab-0 .option-button').forEach(btn => btn.classList.remove('selected'));
    } else if (tabIndex === 1) {
        currentFacadeStep = 1;
        document.querySelectorAll('#tab-1 .quote-step').forEach(step => step.classList.remove('active'));
        document.querySelector('#tab-1 .quote-step[data-step="1"]').classList.add('active');
        // Reset inputs
        document.getElementById('facade-address-input').value = '';
        document.getElementById('facade-floors-input').value = '';
        document.getElementById('facade-building-type').value = '';
        document.getElementById('facade-surface-type').value = '';
        document.getElementById('facade-size-type').value = '';
        document.getElementById('facade-sqft-input').value = '';
        document.getElementById('facade-issue').value = '';
        document.querySelectorAll('#tab-1 .option-button').forEach(btn => btn.classList.remove('selected'));
    } else if (tabIndex === 2) {
        currentRoofStep = 1;
        document.querySelectorAll('#tab-2 .quote-step').forEach(step => step.classList.remove('active'));
        document.querySelector('#tab-2 .quote-step[data-step="1"]').classList.add('active');
        // Reset inputs
        document.getElementById('roof-address-input').value = '';
        document.getElementById('roof-building-type').value = '';
        document.getElementById('roof-pitch').value = '';
        document.getElementById('roof-material').value = '';
        document.getElementById('roof-size-type').value = '';
        document.getElementById('roof-sqft-input').value = '';
        document.getElementById('roof-condition').value = '';
        document.querySelectorAll('#tab-2 .option-button').forEach(btn => btn.classList.remove('selected'));
    }
}

function closeToolModal() {
  document.getElementById('toolModal').classList.remove('is-active');
}

function switchTab(index) {
  const contents = document.querySelectorAll('.tab-content');
  
  contents.forEach((content, i) => {
    content.classList.remove('active');
  });
  
  if (index === 0) document.getElementById('tab-0').classList.add('active');
  else if (index === 1) document.getElementById('tab-1').classList.add('active');
  else if (index === 2) document.getElementById('tab-2').classList.add('active');
}

// Quote Flow Management
function nextStep(step) {
  // Validation for Step 1 (Address)
  if (step === 1) {
    const address = document.getElementById('address-input').value;
    if (!address || address.trim().length < 5) {
      alert('Please enter a valid property address to continue.');
      return;
    }
  }

  const currentStepElement = document.querySelector(`#tab-0 .quote-step[data-step="${step}"]`);
  let nextStepNum = step + 1;

  // Conditional Logic for Step 4 -> 5/6/7
  if (step === 4) {
    const method = document.getElementById('estimate-method').value;
    if (method === 'count') nextStepNum = 5;
    else if (method === 'sqft') nextStepNum = 6;
    else if (method === 'not_sure') nextStepNum = 8; // Go to form intake (Step 8)
  } else if (step === 5 || step === 6) {
    nextStepNum = 7;
  }

  const nextStepElement = document.querySelector(`#tab-0 .quote-step[data-step="${nextStepNum}"]`);
  
  if (nextStepElement) {
    currentStepElement.classList.remove('active');
    nextStepElement.classList.add('active');
    currentStep = nextStepNum;
    
    if (nextStepNum === 9 && document.getElementById('estimate-method').value === 'not_sure') {
        document.getElementById('estimate-result').style.display = 'none';
        document.getElementById('not-sure-result').style.display = 'block';
    }
  }
}

function prevStep(step) {
  const currentStepElement = document.querySelector(`#tab-0 .quote-step[data-step="${step}"]`);
  let prevStepNum = step - 1;

  // Reverse Conditional Logic
  if (step === 7) {
    const method = document.getElementById('estimate-method').value;
    if (method === 'count') prevStepNum = 5;
    else if (method === 'sqft') prevStepNum = 6;
  } else if (step === 5 || step === 6) {
    prevStepNum = 4;
  }

  const prevStepElement = document.querySelector(`#tab-0 .quote-step[data-step="${prevStepNum}"]`);
  
  if (prevStepElement) {
    currentStepElement.classList.remove('active');
    prevStepElement.classList.add('active');
    currentStep = prevStepNum;
  }
}

// Facade Quote Flow Management
function nextFacadeStep(step) {
  // Validation for Step 1 (Address)
  if (step === 1) {
    const address = document.getElementById('facade-address-input').value;
    if (!address || address.trim().length < 5) {
      alert('Please enter a valid property address to continue.');
      return;
    }
  }

  const currentStepElement = document.querySelector(`#tab-1 .quote-step[data-step="${step}"]`);
  let nextStepNum = step + 1;

  // Conditional Logic for Not Sure size
  if (step === 5) {
    const sizeType = document.getElementById('facade-size-type').value;
    if (sizeType === 'not_sure') {
      nextStepNum = 8; // Go to form intake (Step 8)
    }
  }

  const nextStepElement = document.querySelector(`#tab-1 .quote-step[data-step="${nextStepNum}"]`);
  
  if (nextStepElement) {
    currentStepElement.classList.remove('active');
    nextStepElement.classList.add('active');
    currentFacadeStep = nextStepNum;
    
    if (nextStepNum === 9 && document.getElementById('facade-size-type').value === 'not_sure') {
        document.getElementById('facade-estimate-result').style.display = 'none';
        document.getElementById('facade-not-sure-result').style.display = 'block';
    }
  }
}

function prevFacadeStep(step) {
  const currentStepElement = document.querySelector(`#tab-1 .quote-step[data-step="${step}"]`);
  let prevStepNum = step - 1;

  const prevStepElement = document.querySelector(`#tab-1 .quote-step[data-step="${prevStepNum}"]`);
  
  if (prevStepElement) {
    currentStepElement.classList.remove('active');
    prevStepElement.classList.add('active');
    currentFacadeStep = prevStepNum;
  }
}

// Roof Quote Flow Management
function nextRoofStep(step) {
  // Validation for Step 1 (Address)
  if (step === 1) {
    const address = document.getElementById('roof-address-input').value;
    if (!address || address.trim().length < 5) {
      alert('Please enter a valid property address to continue.');
      return;
    }
  }

  const currentStepElement = document.querySelector(`#tab-2 .quote-step[data-step="${step}"]`);
  let nextStepNum = step + 1;

  // Conditional Logic for Not Sure size
  if (step === 5) {
    const sizeType = document.getElementById('roof-size-type').value;
    if (sizeType === 'not_sure') {
      nextStepNum = 8; // Go to results or form (Step 8 is results in roof flow)
    }
  }

  const nextStepElement = document.querySelector(`#tab-2 .quote-step[data-step="${nextStepNum}"]`);
  
  if (nextStepElement) {
    currentStepElement.classList.remove('active');
    nextStepElement.classList.add('active');
    currentRoofStep = nextStepNum;
    
    if (nextStepNum === 8 && document.getElementById('roof-size-type').value === 'not_sure') {
        document.getElementById('roof-estimate-result').style.display = 'none';
        document.getElementById('roof-not-sure-result').style.display = 'block';
    }
  }
}

function prevRoofStep(step) {
  const currentStepElement = document.querySelector(`#tab-2 .quote-step[data-step="${step}"]`);
  let prevStepNum = step - 1;

  const prevStepElement = document.querySelector(`#tab-2 .quote-step[data-step="${prevStepNum}"]`);
  
  if (prevStepElement) {
    currentStepElement.classList.remove('active');
    prevStepElement.classList.add('active');
    currentRoofStep = prevStepNum;
  }
}

function initAutocomplete() {
  if (autocompleteInitialized) return;
  
  const addressInput = document.getElementById('address-input');
  const facadeAddressInput = document.getElementById('facade-address-input');
  const roofAddressInput = document.getElementById('roof-address-input');
  
  // Check if we are still using a placeholder
  const scriptTag = document.querySelector('script[src*="maps.googleapis.com"]');
  if (scriptTag && (scriptTag.src.includes('YOUR_API_KEY_HERE') || scriptTag.src.includes('YOUR-REAL-KEY-HERE'))) {
    console.warn('Google Maps Autocomplete waiting for real API key.');
    // Enable typing fallback
    const setupFallback = (input, btnId) => {
        if (!input) return;
        input.addEventListener('input', () => {
            const nextBtn = document.getElementById(btnId);
            if (nextBtn && input.value.trim().length > 5) nextBtn.disabled = false;
        });
    };
    setupFallback(addressInput, 'btn-next-1');
    setupFallback(facadeAddressInput, 'facade-btn-next-1');
    setupFallback(roofAddressInput, 'roof-btn-next-1');
    return;
  }

  if (typeof google === 'undefined' || !google.maps || !google.maps.places) {
    // If not loaded yet, retry in 100ms
    setTimeout(initAutocomplete, 100);
    return;
  }

  try {
    const setupAutocomplete = (input, btnId) => {
        if (!input) return;
        const autocomplete = new google.maps.places.Autocomplete(input, {
            types: ['address']
        });
        autocomplete.addListener('place_changed', () => {
            const nextBtn = document.getElementById(btnId);
            if (nextBtn) nextBtn.disabled = false;
        });
        input.addEventListener('input', () => {
            const nextBtn = document.getElementById(btnId);
            if (nextBtn && input.value.trim().length > 5) nextBtn.disabled = false;
        });
    };

    setupAutocomplete(addressInput, 'btn-next-1');
    setupAutocomplete(facadeAddressInput, 'facade-btn-next-1');
    setupAutocomplete(roofAddressInput, 'roof-btn-next-1');
    
    autocompleteInitialized = true;
  } catch (e) {
    console.error('Autocomplete init error:', e);
  }
}

// Option Selection Logic
document.addEventListener('click', (e) => {
  const button = e.target.closest('.option-button');
  if (!button) return;

  const stepContainer = button.closest('.quote-step');
  if (!stepContainer) return;

  const grid = button.closest('.options-grid') || button.parentElement;
  const hiddenInput = stepContainer.querySelector('input[type="hidden"]') || stepContainer.querySelector('input');
  const isFacade = button.closest('#tab-1') !== null;
  const isRoof = button.closest('#tab-2') !== null;
  
  // Clear selection in this grid only
  grid.querySelectorAll('.option-button').forEach(btn => btn.classList.remove('selected'));
  button.classList.add('selected');
  
  if (hiddenInput) {
    const val = button.getAttribute('data-value');
    hiddenInput.value = val;
    
    // Specific logic for facade size manual entry
    if (isFacade && hiddenInput.id === 'facade-size-type') {
      const manualInput = document.getElementById('facade-manual-sqft');
      if (manualInput) {
        manualInput.style.display = val === 'manual' ? 'block' : 'none';
      }
    }

    // Specific logic for roof size manual entry
    if (isRoof && hiddenInput.id === 'roof-size-type') {
      const manualInput = document.getElementById('roof-manual-sqft');
      if (manualInput) {
        manualInput.style.display = val === 'manual' ? 'block' : 'none';
      }
    }

    // Find the next button in this step and enable it
    const nextBtn = stepContainer.querySelector('.btn-next');
    if (nextBtn) {
      nextBtn.disabled = false;
    }
  }
});

document.addEventListener('DOMContentLoaded', () => {
  // Init autocomplete if google is already loaded
  if (typeof google !== 'undefined' && google.maps && google.maps.places) {
    initAutocomplete();
  }
  // Otherwise load Google Maps the first time someone uses an address box,
  // and let typing enable the Next button even before Maps arrives.
  [['address-input', 'btn-next-1'], ['facade-address-input', 'facade-btn-next-1'], ['roof-address-input', 'roof-btn-next-1']].forEach(([id, btnId]) => {
    const input = document.getElementById(id);
    if (!input) return;
    ['focus', 'pointerdown'].forEach((ev) => input.addEventListener(ev, ensureMaps, { once: true }));
    input.addEventListener('input', () => {
      const nextBtn = document.getElementById(btnId);
      if (nextBtn && input.value.trim().length > 5) nextBtn.disabled = false;
    });
  });
});

// Pricing Calculation for Window Cleaning
function calculateEstimate() {
  const floors = parseInt(document.getElementById('floors-input').value) || 1;
  const method = document.getElementById('estimate-method').value;
  const lastCleaned = document.getElementById('last-cleaned').value;
  
  let basePrice = 0;
  const isHighRise = floors >= 5;

  if (method === 'count') {
    const windowCount = parseInt(document.getElementById('window-count-input').value) || 0;
    const pricePerWindow = isHighRise ? 20 : 10;
    basePrice = windowCount * pricePerWindow;
  } else if (method === 'sqft') {
    const sqft = parseInt(document.getElementById('sqft-input').value) || 0;
    const pricePerSqft = isHighRise ? 0.30 : 0.15;
    basePrice = sqft * pricePerSqft;
  }

  // Multipliers
  const multipliers = {
    '6months': 0.9,
    '1year': 1.0,
    '2years': 1.1,
    '4years': 1.2,
    'not_sure': 1.1
  };
  
  const multiplier = multipliers[lastCleaned] || 1.1;
  const finalBasePrice = basePrice * multiplier;

  const lowEstimate = finalBasePrice * 0.9;
  const highEstimate = finalBasePrice * 1.25;

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  });

  document.getElementById('price-range').innerText = `${formatter.format(lowEstimate)} – ${formatter.format(highEstimate)}`;
  
  // Store submission in Supabase
  storeToolSubmission('window', {
    first_name: document.getElementById('first-name')?.value || '',
    last_name: document.getElementById('last-name')?.value || '',
    email: document.getElementById('email')?.value || '',
    phone: document.getElementById('phone')?.value || '',
    company_name: document.getElementById('company-name')?.value || '',
    address: document.getElementById('address-input')?.value || '',
    floors: floors,
    building_type: document.getElementById('building-type')?.value || '',
    estimate_method: method,
    window_count: method === 'count' ? parseInt(document.getElementById('window-count-input')?.value || '0') : null,
    sqft: method === 'sqft' ? parseInt(document.getElementById('sqft-input')?.value || '0') : null,
    last_cleaned: lastCleaned,
    text_updates: document.getElementById('text-updates')?.checked || false,
    low_estimate: lowEstimate,
    high_estimate: highEstimate
  });

  nextStep(8);
}

// Pricing Calculation for Facade Cleaning
function calculateFacadeEstimate() {
  const floors = parseInt(document.getElementById('facade-floors-input')?.value || '1') || 1;
  const sizeType = document.getElementById('facade-size-type')?.value || 'medium';
  const lastCleaned = document.getElementById('facade-last-cleaned')?.value || '1year';
  
  let sqft = 0;
  if (sizeType === 'manual') {
    sqft = parseInt(document.getElementById('facade-sqft-input')?.value || '0') || 0;
  } else {
    const sizes = {
      'small': 5000,
      'medium': 30000,
      'large': 100000,
      'very_large': 225000,
      'complex': 400000
    };
    sqft = sizes[sizeType] || 0;
  }

  let rate = 0.20; // 1-4 floors
  if (floors >= 5 && floors <= 10) rate = 0.30;
  else if (floors > 10) rate = 0.30;

  let basePrice = sqft * rate;

  // Multipliers
  const multipliers = {
    '6months': 0.9,
    '1year': 1.0,
    '2years': 1.1,
    '4years': 1.2,
    'not_sure': 1.1
  };
  
  const multiplier = multipliers[lastCleaned] || 1.1;
  const finalBasePrice = basePrice * multiplier;

  const lowEstimate = finalBasePrice * 0.9;
  const highEstimate = finalBasePrice * 1.3;

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  });

  const priceRangeEl = document.getElementById('facade-price-range');
  if (priceRangeEl) priceRangeEl.innerText = `${formatter.format(lowEstimate)} – ${formatter.format(highEstimate)}`;
  
  // Store submission in Supabase
  storeToolSubmission('facade', {
    first_name: document.getElementById('facade-first-name')?.value || '',
    last_name: document.getElementById('facade-last-name')?.value || '',
    email: document.getElementById('facade-email')?.value || '',
    phone: document.getElementById('facade-phone')?.value || '',
    company_name: document.getElementById('facade-company-name')?.value || '',
    address: document.getElementById('facade-address-input')?.value || '',
    floors: floors,
    building_type: document.getElementById('facade-building-type')?.value || '',
    surface_type: document.getElementById('facade-surface-type')?.value || '',
    size_type: sizeType,
    sqft: sqft,
    last_cleaned: lastCleaned,
    text_updates: document.getElementById('facade-text-updates')?.checked || false,
    low_estimate: lowEstimate,
    high_estimate: highEstimate
  });

  nextFacadeStep(8);
}

// Pricing Calculation for Roof Washing
function calculateRoofEstimate() {
  const buildingType = document.getElementById('roof-building-type')?.value || 'residential';
  const pitch = document.getElementById('roof-pitch')?.value || 'medium';
  const material = document.getElementById('roof-material')?.value || 'asphalt';
  const sizeType = document.getElementById('roof-size-type')?.value || 'medium';
  const condition = document.getElementById('roof-condition')?.value || 'dirt';
  
  let sqft = 0;
  if (sizeType === 'manual') {
    sqft = parseInt(document.getElementById('roof-sqft-input')?.value || '0') || 0;
  } else {
    const sizes = {
      'small': 1800,
      'medium': 3500,
      'large': 10000,
      'commercial_large': 25000
    };
    sqft = sizes[sizeType] || 0;
  }

  // Base Rate (per sq ft)
  let rate = 0.35; // Asphalt residential
  if (material === 'tile') rate = 0.55;
  if (material === 'metal') rate = 0.45;
  if (material === 'tpo') rate = 0.30;
  
  // Pitch Multiplier
  const pitchMultipliers = {
    'flat': 0.9,
    'low': 1.0,
    'medium': 1.15,
    'steep': 1.4
  };
  
  // Condition Multiplier
  const conditionMultipliers = {
    'dirt': 1.0,
    'moss': 1.25,
    'stains': 1.3,
    'maintenance': 0.9
  };

  let basePrice = sqft * rate;
  const finalBasePrice = basePrice * (pitchMultipliers[pitch] || 1) * (conditionMultipliers[condition] || 1);

  const lowEstimate = finalBasePrice * 0.9;
  const highEstimate = finalBasePrice * 1.3;

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  });

  const priceRangeEl = document.getElementById('roof-price-range');
  if (priceRangeEl) priceRangeEl.innerText = `${formatter.format(lowEstimate)} – ${formatter.format(highEstimate)}`;
  
  // Store submission in Supabase
  storeToolSubmission('roof', {
    first_name: document.getElementById('roof-first-name')?.value || '',
    last_name: document.getElementById('roof-last-name')?.value || '',
    email: document.getElementById('roof-email')?.value || '',
    phone: document.getElementById('roof-phone')?.value || '',
    address: document.getElementById('roof-address-input')?.value || '',
    building_type: buildingType,
    roof_pitch: pitch,
    roof_material: material,
    size_type: sizeType,
    sqft: sqft,
    condition: condition,
    low_estimate: lowEstimate,
    high_estimate: highEstimate
  });

  nextRoofStep(7);
}

// PDF and Email Functionality
// getQuoteHTML() lives in js/quote-template.js and is loaded on demand.

async function showPreview(type) {
  try { await ensureQuoteTemplate(); } catch (e) { console.error(e); alert('Sorry, the quote preview could not load. Please check your connection and try again.'); return; }
  let prefix = '';
  if (type === 'facade') prefix = 'facade-';
  if (type === 'roof') prefix = 'roof-';
  
  const firstName = document.getElementById(prefix + 'first-name')?.value || '';
  const lastName = document.getElementById(prefix + 'last-name')?.value || '';
  const address = document.getElementById(prefix + 'address-input')?.value || 'N/A';
  const priceRange = document.getElementById(prefix + 'price-range')?.innerText || '';
  
  const details = [];
  if (type === 'window') {
    const bType = document.getElementById('building-type')?.value || 'Commercial';
    const floors = document.getElementById('floors-input')?.value || '1';
    details.push(`Full exterior window cleaning for ${bType} building`);
    details.push(`Detailed frame cleaning included`);
    details.push(`Number of floors: ${floors}`);
  } else if (type === 'facade') {
    const bType = document.getElementById('facade-building-type')?.value || 'Commercial';
    const floors = document.getElementById('facade-floors-input')?.value || '1';
    details.push(`Full exterior facade cleaning`);
    details.push(`Building Type: ${bType}`);
    details.push(`Number of floors: ${floors}`);
  } else if (type === 'roof') {
    const bType = document.getElementById('roof-building-type')?.value || 'Property';
    const material = document.getElementById('roof-material')?.value || 'Roof';
    details.push(`Professional soft wash roof cleaning`);
    details.push(`Roof Material: ${material}`);
    details.push(`Building Type: ${bType}`);
  }

  const data = {
    propertyAddress: address,
    clientName: `${firstName} ${lastName}`.trim() || 'Valued Client',
    dateStr: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    quoteId: 'EST-' + Math.floor(1000 + Math.random() * 9000),
    priceRange: priceRange,
    typeTitle: type === 'window' ? 'Window Cleaning' : (type === 'facade' ? 'Facade Cleaning' : 'Roof Washing'),
    details: details
  };

  const modal = document.getElementById('previewModal');
  const previewContent = document.getElementById('previewContent');
  
  // 1. Show modal first
  modal.classList.add('is-active');
  
  // 2. Set layout
  previewContent.style.flexDirection = 'column';
  previewContent.style.alignItems = 'center';
  previewContent.style.justifyContent = 'flex-start'; // Ensure starts at top
  previewContent.style.gap = '0';
  previewContent.innerHTML = getQuoteHTML(data);

  // 3. Wait for layout to be ready
  setTimeout(() => {
    const containers = Array.from(previewContent.querySelectorAll('.quote-page'));
    const baseWidth = 794; // 210mm at 96dpi
    const baseHeight = 1123; // 297mm at 96dpi
    
    // Use actual clientWidth for accurate scaling
    const containerWidth = previewContent.clientWidth;
    const availableWidth = Math.max(200, containerWidth - 80);
    const scale = Math.max(0.1, Math.min(1, availableWidth / baseWidth));

    containers.forEach((container) => {
      // Apply scale
      container.style.transform = `scale(${scale})`;
      container.style.transformOrigin = 'top center';
      
      // Use negative margin to remove the extra space created by scale
      // This prevents clipping while maintaining proper page stacking
      const scaledHeight = baseHeight * scale;
      const verticalGap = 40; // Spacing between pages
      const marginAdjustment = -(baseHeight - scaledHeight) + verticalGap;
      
      container.style.marginBottom = `${marginAdjustment}px`;
      container.style.display = 'block';
      container.style.boxShadow = '0 10px 30px rgba(0,0,0,0.3)';
    });
  }, 300); // 300ms timeout for better layout stability

  const downloadBtn = document.getElementById('previewDownloadBtn');
  downloadBtn.onclick = () => downloadPDF(type);
}

function closePreview() {
  document.getElementById('previewModal').classList.remove('is-active');
}

async function downloadPDF(type) {
  await ensurePdfLibs();
  const { jsPDF } = window.jspdf;
  let prefix = '';
  if (type === 'facade') prefix = 'facade-';
  if (type === 'roof') prefix = 'roof-';
  
  const fileName = `Hank-Robotics-${type}-quote.pdf`;
  
  const firstName = document.getElementById(prefix + 'first-name')?.value || '';
  const lastName = document.getElementById(prefix + 'last-name')?.value || '';
  const address = document.getElementById(prefix + 'address-input')?.value || 'N/A';
  const priceRange = document.getElementById(prefix + 'price-range')?.innerText || '';
  
  // Re-collect details for PDF
  const details = [];
  if (type === 'window') {
    const bType = document.getElementById('building-type')?.value || 'Commercial';
    const floors = document.getElementById('floors-input')?.value || '1';
    details.push(`Full exterior window cleaning for ${bType} building`);
    details.push(`Number of floors: ${floors}`);
  } else if (type === 'facade') {
    const bType = document.getElementById('facade-building-type')?.value || 'Commercial';
    const floors = document.getElementById('facade-floors-input')?.value || '1';
    details.push(`Full exterior facade cleaning`);
    details.push(`Number of floors: ${floors}`);
  } else if (type === 'roof') {
    const bType = document.getElementById('roof-building-type')?.value || 'Property';
    const material = document.getElementById('roof-material')?.value || 'Roof';
    details.push(`Professional soft wash roof cleaning`);
    details.push(`Roof Material: ${material}`);
    details.push(`Building Type: ${bType}`);
  }

  const data = {
    propertyAddress: address,
    clientName: `${firstName} ${lastName}`.trim() || 'Valued Client',
    dateStr: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    quoteId: 'EST-' + Math.floor(1000 + Math.random() * 9000),
    priceRange: priceRange,
    typeTitle: type === 'window' ? 'Window Cleaning' : (type === 'facade' ? 'Facade Cleaning' : 'Roof Washing'),
    details: details
  };

  const container = document.createElement('div');
  container.style.width = '210mm';
  container.style.position = 'absolute';
  container.style.left = '-9999px';
  container.style.top = '0';
  document.body.appendChild(container);
  
  container.innerHTML = getQuoteHTML(data, true);

  // Wait for fonts to be ready
  await document.fonts.ready;

  setTimeout(async () => {
    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pages = container.querySelectorAll('.quote-page');
      
      for (let i = 0; i < pages.length; i++) {
        const canvas = await html2canvas(pages[i], {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: pages[i].style.backgroundColor || '#000'
        });
        
        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      }
      
      pdf.save(fileName);
      document.body.removeChild(container);
    } catch (error) {
      console.error('PDF Error:', error);
      document.body.removeChild(container);
    }
  }, 100);
}

/**
 * Store tool form submission via API
 */
async function storeToolSubmission(type, data) {
  try {
    const submissionData = {
      type: type,
      ...data,
      page_url: window.location.href,
      submitted_at: new Date().toISOString()
    };

    const response = await fetch('/api/property-cleaning-tools/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(submissionData)
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Tool API submission error:', errorData);
      return false;
    }

    console.log('Tool submission recorded successfully');
    return true;
  } catch (error) {
    console.error('Error in storeToolSubmission:', error);
    return false;
  }
}

function emailQuote(type) {
  const email = type === 'window' ? document.getElementById('email').value : document.getElementById('facade-email').value;
  const priceRange = type === 'window' ? document.getElementById('price-range').innerText : document.getElementById('facade-price-range').innerText;
  
  if (!email) {
    alert('Please ensure your email is entered in the contact information step.');
    return;
  }

  // Simulate sending email
  const btn = event.currentTarget;
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i data-lucide="loader-2" class="spin" style="width: 18px; height: 18px; margin-right: 8px;"></i>Sending...';
  lucide.createIcons();

  setTimeout(() => {
    btn.innerHTML = '<i data-lucide="check" style="width: 18px; height: 18px; margin-right: 8px;"></i>Sent!';
    lucide.createIcons();
    alert(`Your quote of ${priceRange} has been sent to ${email}`);
    
    setTimeout(() => {
      btn.disabled = false;
      btn.innerHTML = originalText;
      lucide.createIcons();
    }, 3000);
  }, 1500);
}

// Global Export
window.initAutocomplete = initAutocomplete;
window.openToolModal = openToolModal;
window.closeToolModal = closeToolModal;
window.switchTab = switchTab;
window.startQuote = startQuote;
window.nextStep = nextStep;
window.prevStep = prevStep;
window.nextFacadeStep = nextFacadeStep;
window.prevFacadeStep = prevFacadeStep;
window.nextRoofStep = nextRoofStep;
window.prevRoofStep = prevRoofStep;
window.calculateEstimate = calculateEstimate;
window.calculateFacadeEstimate = calculateFacadeEstimate;
window.calculateRoofEstimate = calculateRoofEstimate;
window.downloadPDF = downloadPDF;
window.showPreview = showPreview;
window.closePreview = closePreview;
window.emailQuote = emailQuote;
