/**
 * СтелсПотолок — script.js
 * Includes: security, validation, calculator, timer, modal, scroll animations
 */

'use strict';

/* ============================================================
   SECURITY HELPERS
   ============================================================ */

/**
 * Sanitize string — strip HTML tags and dangerous characters
 * Prevents XSS when inserting user input into the DOM
 */
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .trim();
}

/**
 * Validate phone — allow only digits, spaces, +, -, (, )
 */
function isValidPhone(phone) {
  return /^[\d\s\+\-$$$$]{7,20}$/.test(phone.trim());
}

/**
 * Validate name — allow letters (including Cyrillic), spaces, hyphens
 */
function isValidName(name) {
  return /^[a-zA-Zа-яА-ЯёЁ\s\-]{2,60}$/.test(name.trim());
}

/**
 * Rate limiter — prevent form spam (max N submissions per window)
 */
const rateLimiter = (function () {
  const MAX = 3;
  const WINDOW_MS = 60 * 1000; // 1 minute
  let submissions = [];

  return {
    check: function () {
      const now = Date.now();
      submissions = submissions.filter(t => now - t < WINDOW_MS);
      if (submissions.length >= MAX) return false;
      submissions.push(now);
      return true;
    }
  };
})();

/**
 * CSRF-like token — simple session token stored in sessionStorage
 * Verified before form submission
 */
const csrfToken = (function () {
  const KEY = 'sp_csrf';
  function generate() {
    const arr = new Uint8Array(16);
    window.crypto.getRandomValues(arr);
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let token = sessionStorage.getItem(KEY);
  if (!token) { token = generate(); sessionStorage.setItem(KEY, token); }
  return { get: () => token };
})();

/* ============================================================
   NAVBAR — scroll effect & burger menu
   ============================================================ */
(function initNavbar() {
  const navbar = document.getElementById('navbar');
  const burgerBtn = document.getElementById('burgerBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const mobLinks = document.querySelectorAll('.mob-link');

  // Scroll effect
  window.addEventListener('scroll', function () {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });

  // Burger toggle
  burgerBtn.addEventListener('click', function () {
    const isOpen = !mobileMenu.hidden;
    mobileMenu.hidden = isOpen;
    burgerBtn.classList.toggle('open', !isOpen);
    burgerBtn.setAttribute('aria-expanded', String(!isOpen));
  });

  // Close on link click
  mobLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      mobileMenu.hidden = true;
      burgerBtn.classList.remove('open');
      burgerBtn.setAttribute('aria-expanded', 'false');
    });
  });

  // Close on outside click
  document.addEventListener('click', function (e) {
    if (!navbar.contains(e.target) && !mobileMenu.hidden) {
      mobileMenu.hidden = true;
      burgerBtn.classList.remove('open');
      burgerBtn.setAttribute('aria-expanded', 'false');
    }
  });
})();

/* ============================================================
   CALCULATOR
   ============================================================ */
function updateArea(val) {
  const safeVal = Math.min(Math.max(parseInt(val, 10) || 5, 5), 100);
  const areaEl = document.getElementById('areaVal');
  if (areaEl) areaEl.textContent = safeVal + ' м²';
  calcPrice();
}

function calcPrice() {
  const typeEl = document.getElementById('ceilType');
  const areaEl = document.getElementById('areaRange');
  const lightEl = document.getElementById('lightType');
  const resultEl = document.getElementById('resultPrice');

  if (!typeEl || !areaEl || !lightEl || !resultEl) return;

  const pricePerM2 = parseFloat(typeEl.value) || 9;
  const area = Math.min(Math.max(parseInt(areaEl.value, 10) || 20, 5), 100);
  const lightCost = parseFloat(lightEl.value) || 0;

  const total = Math.round(pricePerM2 * area + lightCost);
  resultEl.innerHTML = '<span>от </span>' + total + ' <span>руб</span>';
}

/* ============================================================
   MODAL
   ============================================================ */
function openModal() {
  const overlay = document.getElementById('modalOverlay');
  if (!overlay) return;
  overlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  // Focus trap — focus first input
  setTimeout(function () {
    const firstInput = overlay.querySelector('input');
    if (firstInput) firstInput.focus();
  }, 100);
}

function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  if (!overlay) return;
  overlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';

  // Reset form
  setTimeout(function () {
    const formWrap = document.getElementById('modalFormWrap');
    const successMsg = document.getElementById('modalSuccess');
    if (formWrap) formWrap.style.display = '';
    if (successMsg) successMsg.style.display = 'none';
    ['mName', 'mPhone'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) { el.value = ''; el.classList.remove('error'); }
    });
    const sel = document.getElementById('mService');
    if (sel) sel.selectedIndex = 0;
  }, 300);
}

// Close on overlay click
document.addEventListener('DOMContentLoaded', function () {
  const overlay = document.getElementById('modalOverlay');
  if (overlay) {
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
  }

  // Close on Escape
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });
});

/* ============================================================
   FORM VALIDATION & SUBMISSION
   ============================================================ */

/**
 * Generic form submit handler
 * @param {string} nameId - input id for name
 * @param {string} phoneId - input id for phone
 * @param {string} hpId - honeypot input id
 * @param {string} wrapId - form wrapper id to hide
 * @param {string} successId - success message id to show
 */
function handleFormSubmit(nameId, phoneId, hpId, wrapId, successId) {
  // Honeypot check — bots fill hidden fields
  const hp = document.getElementById(hpId);
  if (hp && hp.value.trim() !== '') {
    console.warn('Bot detected via honeypot.');
    return false;
  }

  // Rate limit check
  if (!rateLimiter.check()) {
    alert('Слишком много заявок. Пожалуйста, подождите минуту.');
    return false;
  }

  const nameEl = document.getElementById(nameId);
  const phoneEl = document.getElementById(phoneId);
  if (!nameEl || !phoneEl) return false;

  const name = sanitize(nameEl.value);
  const phone = sanitize(phoneEl.value);

  let valid = true;

  // Validate name
  if (!isValidName(name)) {
    nameEl.classList.add('error');
    nameEl.focus();
    valid = false;
  } else {
    nameEl.classList.remove('error');
  }

  // Validate phone
  if (!isValidPhone(phone)) {
    phoneEl.classList.add('error');
    if (valid) phoneEl.focus();
    valid = false;
  } else {
    phoneEl.classList.remove('error');
  }

  if (!valid) return false;

  // CSRF token check (would be sent to server in real implementation)
  const token = csrfToken.get();
  if (!token) {
    console.error('CSRF token missing.');
    return false;
  }

  // Simulate successful submission
  const wrap = document.getElementById(wrapId);
  const success = document.getElementById(successId);
  if (wrap) wrap.style.display = 'none';
  if (success) success.style.display = 'block';

  // In production: send data via fetch with CSRF token
  // fetch('/api/submit', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
  //   body: JSON.stringify({ name, phone, csrf: token })
  // });

  return false; // prevent default form submit
}

function submitForm() {
  handleFormSubmit('cName', 'cPhone', 'hp_website', 'formWrap', 'successMsg');
}

function submitModal() {
  handleFormSubmit('mName', 'mPhone', 'mhp', 'modalFormWrap', 'modalSuccess');
}

/* ============================================================
   COUNTDOWN TIMER
   ============================================================ */
(function initTimer() {
  // Set deadline to end of current month
  const now = new Date();
  const deadline = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0);

  function pad(n) { return String(n).padStart(2, '0'); }

  function tick() {
    const diff = deadline - Date.now();
    if (diff <= 0) {
      ['d1', 'h1', 'm1'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.textContent = '00';
      });
      return;
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);

    const d1 = document.getElementById('d1');
    const h1 = document.getElementById('h1');
    const m1 = document.getElementById('m1');
    if (d1) d1.textContent = pad(days);
    if (h1) h1.textContent = pad(hours);
    if (m1) m1.textContent = pad(mins);
  }

  tick();
  setInterval(tick, 60000);
})();

/* ============================================================
   SCROLL ANIMATIONS (IntersectionObserver)
   ============================================================ */
(function initScrollAnimations() {
  // Add fade-in class to animatable elements
  const targets = document.querySelectorAll(
    '.adv-card, .catalog-card, .review-card, .promo-card, .step, .cert-list li, .portfolio-item'
  );
  targets.forEach(function (el) { el.classList.add('fade-in'); });

  if (!('IntersectionObserver' in window)) {
    // Fallback: show all immediately
    targets.forEach(function (el) { el.classList.add('visible'); });
    return;
  }

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  targets.forEach(function (el) { observer.observe(el); });
})();

/* ============================================================
   FOOTER YEAR
   ============================================================ */
(function setFooterYear() {
  const el = document.getElementById('footerYear');
  if (el) el.textContent = new Date().getFullYear();
})();

/* ============================================================
   PHONE INPUT MASK
   ============================================================ */
(function initPhoneMask() {
  const phoneInputs = document.querySelectorAll('input[type="tel"]');
  phoneInputs.forEach(function (input) {
    input.addEventListener('input', function () {
      // Allow only digits, +, -, spaces, parentheses
      this.value = this.value.replace(/[^\d\s\+\-$$$$]/g, '');
    });
    input.addEventListener('keydown', function (e) {
      // Block script injection attempts
      if (e.key === '<' || e.key === '>' || e.key === '"' || e.key === "'") {
        e.preventDefault();
      }
    });
  });
})();

/* ============================================================
   DISABLE RIGHT-CLICK ON IMAGES (optional content protection)
   ============================================================ */
(function disableImageRightClick() {
  document.querySelectorAll('img').forEach(function (img) {
    img.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    img.setAttribute('draggable', 'false');
  });
})();

/* ============================================================
   CONSOLE WARNING (deter casual tampering)
   ============================================================ */
(function consoleWarning() {
  const style = 'color:#c9a84c;font-size:18px;font-weight:bold;';
  console.log('%c⚠ Внимание!', style);
  console.log('%cЭта консоль предназначена для разработчиков. Не вставляйте сюда незнакомый код.', 'color:#888;font-size:13px;');
})();